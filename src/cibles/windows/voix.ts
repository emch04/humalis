/**
 * Parler en direct avec une IA sur Windows : Humalis/Voix.cs (la conversation) et Humalis/VoixSon.cs (le micro et le
 * haut-parleur). Le même comportement que le module du web (src/cibles/commun/voix-web.ts) : le protocole
 * d'@astratra/live, une conversation à la fois, le micro demandé d'abord. Le son passe par AudioGraph, présent dans
 * Windows 10 et 11, avec l'annulation d'écho du système. Humalis/Sons.cs suit les sons en cours.
 */
export const VOIX_CS = String.raw`// Produit par Humalis : parler en direct avec une IA (protocole d'@astratra/live).
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>Les calculs de la conversation, sans son ni réseau.</summary>
public static class CalculsVoixHumalis
{
    public const int MicroHz = 16000;
    public const int VoixHz = 24000;
    public const int MessageMax = 256 * 1024;
    public const double AttenteMax = 300;
    public const int TexteMax = 4000;
    public const int EcritMax = 2000;
    public const int OuvertureMax = 20000;
    public const double SeuilInterruption = 0.35;

    public static double Niveau(short[] sons)
    {
        if (sons.Length == 0) return 0;
        var somme = 0.0;
        foreach (var s in sons) somme += s / 32768.0 * (s / 32768.0);
        return Math.Min(1, Math.Sqrt(somme / sons.Length) * 5);
    }

    /// <summary>
    /// Le micro entend la voix de l'IA. Pendant qu'elle parle, et un instant après, seul passe ce qui est nettement plus
    /// fort (la personne qui lui coupe la parole) ; le reste part en silence. Sans annulation d'écho, tout part en silence.
    /// </summary>
    public static short[] FiltrerEcho(short[] sons, bool parle, double depuisLaFin, bool annulation)
    {
        if (!parle && depuisLaFin >= (annulation ? 400 : 700)) return sons;
        return annulation && Niveau(sons) >= SeuilInterruption ? sons : new short[sons.Length];
    }

    public static byte[] EnOctets(short[] sons)
    {
        var octets = new byte[sons.Length * 2];
        for (var i = 0; i < sons.Length; i++)
        {
            octets[i * 2] = (byte)sons[i];
            octets[i * 2 + 1] = (byte)(sons[i] >> 8);
        }
        return octets;
    }

    /// <summary>Un son reçu ; rien s'il est abîmé (il est alors sauté, sans arrêter la conversation).</summary>
    public static short[]? EnSons(byte[] octets)
    {
        if (octets.Length == 0 || octets.Length % 2 != 0) return null;
        var sons = new short[octets.Length / 2];
        for (var i = 0; i < sons.Length; i++) sons[i] = (short)(octets[i * 2] | octets[i * 2 + 1] << 8);
        return sons;
    }

    /// <summary>La fin de ce qui est dit : au plus 320 caractères, coupés sur un mot.</summary>
    public static string FinDuTexte(string texte)
    {
        var propre = Regex.Replace(texte, @"\s+", " ").Trim();
        if (propre.Length <= 320) return propre;
        var fin = propre[^320..];
        var espace = fin.IndexOf(' ');
        return "…" + (espace is >= 0 and < 37 ? fin[(espace + 1)..] : fin);
    }

    /// <summary>L'appareil n'a pas de réseau : aucun chemin vers le serveur, ou son nom introuvable.</summary>
    public static bool SansReseau(Exception? erreur)
    {
        for (var e = erreur; e is not null; e = e.InnerException)
            if (e is SocketException { SocketErrorCode: SocketError.NetworkUnreachable or SocketError.NetworkDown or SocketError.HostUnreachable or SocketError.HostNotFound or SocketError.TryAgain or SocketError.NoData }) return true;
        return false;
    }

    /// <summary>Pourquoi la conversation finit : la raison du serveur d'abord, puis le code de fermeture.</summary>
    public static string Fin(int code, string raison, bool prete, bool horsLigne = false) => raison switch
    {
        "IDLE" => "silence",
        "CALL_LIMIT" => "limite",
        "QUOTA_EXHAUSTED" or "DAILY_LIMIT" or "GROUP_LIMIT" => "quota",
        not "" => "indisponible",
        _ => code == 1000 ? "raccroche" : code == 1011 || code is >= 4000 and < 5000 ? "indisponible" : prete || horsLigne ? "reseau" : "indisponible",
    };
}

/// <summary>Le micro et le haut-parleur d'une conversation.</summary>
public interface IMoteurVoixHumalis
{
    /// <summary>« » quand le micro écoute, sinon la fin à donner (« micro refuse », « indisponible »).</summary>
    Task<string> Demarrer(Action<short[]> surMicro);
    void Jouer(short[] sons);
    void Vider();
    void Arreter();
    bool Parle { get; }
    double NiveauVoix { get; }
    bool Annulation { get; }
    bool Perdu { get; }
}

/// <summary>« parler en direct avec … » : une seule conversation à la fois dans l'application.</summary>
public static class ConversationHumalis
{
    public static readonly Signal MicroCoupe = new(false);
    public static Func<IMoteurVoixHumalis> Moteur = () => new SonDirectHumalis();
    private static EchangeHumalis? enCours;
    private static bool suitLaPersonne;

    /// <summary>La conversation finit avec la page qui l'a ouverte, sauf « partout ».</summary>
    public static readonly IDisposable DeLaPage = new Fermeture();
    private sealed class Fermeture : IDisposable { public void Dispose() { if (!suitLaPersonne) Raccrocher(); } }

    public static void Parler(Source source, string adresse, (string cle, object? valeur)[] parametres, Action<object?> surEtat, bool partout = false)
    {
        if (enCours is { Fini: false }) return;
        suitLaPersonne = partout;
        MicroCoupe.Ecrire(false);
        enCours = new EchangeHumalis(source, adresse, parametres, surEtat, Moteur());
        _ = enCours.Demarrer();
    }

    /// <summary>Une conversation tient le micro.</summary>
    public static bool Active => enCours is { Fini: false };
    public static void Raccrocher() => enCours?.Terminer("raccroche");
    public static void CouperMicro() => enCours?.Micro(true);
    public static void ActiverMicro() => enCours?.Micro(false);
    public static void CouperParole() => enCours?.CouperParole();
    public static void Ecrire(string texte) => enCours?.EcrirePendant(texte);

    /// <summary>L'hôte est toujours celui de la source ; un jeton ne va jamais dans l'adresse.</summary>
    public static Uri? Adresse(Source source, string adresse, IEnumerable<(string cle, object? valeur)> parametres)
    {
        string sure;
        try { sure = AdresseHumalis.Sure(adresse); } catch (ErreurHumalis) { return null; }
        var texteBase = source.Adresse.TrimEnd('/');
        if (!Uri.TryCreate(texteBase, UriKind.Absolute, out var depart) || depart.Scheme is not ("http" or "https")) return null;
        if (!Uri.TryCreate(texteBase + "/" + sure.TrimStart('/'), UriKind.Absolute, out var uri)) return null;
        if (uri.Host != depart.Host || uri.Port != depart.Port || uri.Scheme != depart.Scheme || uri.UserInfo.Length > 0) return null;
        var valeurs = parametres.Select(p => (p.cle, texte: V.T(p.valeur))).Where(p => p.texte.Length > 0).ToList();
        var langueDite = Regex.IsMatch(uri.Query, "[?&]lang=") || valeurs.Any(p => p.cle == "lang");
        if (!langueDite) valeurs.Add(("lang", Langues.Actuelle));
        var requete = string.Join("&", valeurs.Select(p => Uri.EscapeDataString(p.cle) + "=" + Uri.EscapeDataString(p.texte)));
        var complete = new UriBuilder(uri) { Scheme = depart.Scheme == "https" ? "wss" : "ws", Port = depart.Port, Fragment = "" };
        complete.Query = string.Join("&", new[] { uri.Query.TrimStart('?'), requete }.Where(t => t.Length > 0));
        return complete.Uri;
    }
}

internal sealed class EchangeHumalis
{
    // Une redirection n'est jamais suivie : elle porterait la session ailleurs.
    private static readonly HttpMessageInvoker http = new(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false });

    private readonly Source source;
    private readonly string adresse;
    private readonly (string cle, object? valeur)[] parametres;
    private readonly Action<object?> surEtat;
    private readonly IMoteurVoixHumalis son;
    private readonly SynchronizationContext? ecran = SynchronizationContext.Current;
    private readonly CancellationTokenSource arret = new();
    private readonly SemaphoreSlim envois = new(1, 1);

    private string etat = "connexion", entendu = "", dit = "", fin = "", raison = "";
    private double niveau, niveauMicro, duree;
    private long? depuis;
    private string publiee = "";
    private ClientWebSocket? socket;
    private bool prete, muet, ignorer, renouvelee;
    private long finParole = long.MinValue / 2;
    private string texteEntendu = "", texteDit = "";
    private bool nouvelEntendu = true, nouveauDit = true;

    public bool Fini => fin != "";

    public EchangeHumalis(Source source, string adresse, (string cle, object? valeur)[] parametres, Action<object?> surEtat, IMoteurVoixHumalis son)
    {
        this.source = source;
        this.adresse = adresse;
        this.parametres = parametres;
        this.surEtat = surEtat;
        this.son = son;
    }

    private void SurEcran(Action action)
    {
        if (ecran is null) action();
        else ecran.Post(_ => action(), null);
    }

    private void Publier()
    {
        var cle = string.Join("\u0001", etat, entendu, dit, niveau.ToString(System.Globalization.CultureInfo.InvariantCulture), duree.ToString(System.Globalization.CultureInfo.InvariantCulture), fin);
        if (cle == publiee) return;
        publiee = cle;
        surEtat(V.FicheDe(("etat", etat), ("entendu", entendu), ("dit", dit), ("niveau", niveau), ("duree", duree), ("fin", fin)));
    }

    public async Task Demarrer()
    {
        Publier();
        string refus;
        try { refus = await son.Demarrer(sons => SurEcran(() => SurMicro(sons))); }
        catch (Exception) { refus = "indisponible"; }
        // Raccroché pendant que le micro s'ouvrait : il se referme.
        if (Fini) { son.Arreter(); return; }
        if (refus != "") { Terminer(refus); return; }
        _ = Battre();
        await Ouvrir();
    }

    /// <summary>Les secondes entières depuis l'ouverture.</summary>
    private void Compter() { if (depuis is { } d) duree = Math.Floor((Environment.TickCount64 - d) / 1000.0); }

    private string Voix() => son.Parle ? "parle" : "ecoute";

    private async Task Battre()
    {
        while (!Fini)
        {
            await Task.Delay(100);
            if (Fini) return;
            if (son.Perdu) { Terminer("indisponible"); return; }
            if (!prete) continue;
            // La conversation est celle d'une personne : elle ne survit pas à sa connexion.
            if (partie is not null && Session.Jeton is null) { Terminer("raccroche"); return; }
            if (etat is "ecoute" or "parle") etat = Voix();
            niveau = Math.Round(etat == "parle" ? son.NiveauVoix : muet ? 0 : niveauMicro, 2);
            niveauMicro *= 0.6;
            Compter();
            Publier();
        }
    }

    /// <summary>Le compte qui a ouvert la conversation : elle ne se rouvre pas avec un autre.</summary>
    private string? partie;

    private async Task Ouvrir()
    {
        while (!Fini)
        {
            if (ConversationHumalis.Adresse(source, adresse, parametres) is not { } uri) { Terminer("indisponible"); return; }
            var s = new ClientWebSocket();
            socket = s;
            var (code, horsLigne) = await Suivre(s, uri);
            s.Dispose();
            if (Fini) return;
            if (code == 4401 && source.Session && !renouvelee && raison == "")
            {
                renouvelee = true;
                prete = false;
                socket = null;
                var neuve = false;
                try { neuve = await Session.JetonNeuf(partie) is not null; } catch (Exception) { }
                if (neuve) continue;
            }
            Terminer(CalculsVoixHumalis.Fin(code, raison, prete, horsLigne));
            return;
        }
    }

    /// <summary>Une connexion, de son ouverture à sa fermeture : le code de fermeture, et si l'appareil était sans réseau.</summary>
    private async Task<(int code, bool horsLigne)> Suivre(ClientWebSocket s, Uri uri)
    {
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(arret.Token);
        limite.CancelAfter(CalculsVoixHumalis.OuvertureMax);
        try
        {
            s.Options.CollectHttpResponseDetails = true;
            s.Options.KeepAliveInterval = TimeSpan.FromSeconds(20);
            var entetes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) { ["Accept-Language"] = Langues.Actuelle };
            foreach (var (nom, valeur) in source.Entetes ?? Array.Empty<(string, string)>()) entetes[nom] = valeur;
            if (source.Session)
            {
                entetes["x-humalis-mobile"] = "1";
                partie = Session.Jeton is { } jeton ? "Bearer " + jeton : null;
                if (partie is not null) entetes["Authorization"] = partie;
            }
            else if (source.Jeton is { } cle) entetes[source.PlaceJeton is { } place && place.StartsWith("entete:") ? place[7..] : "Authorization"] = source.PlaceJeton is { } p && p.StartsWith("entete:") ? cle : "Bearer " + cle;
            foreach (var (nom, valeur) in entetes) s.Options.SetRequestHeader(nom, valeur);
            await s.ConnectAsync(uri, http, limite.Token);

            var tampon = new byte[16 * 1024];
            var recu = new MemoryStream();
            while (true)
            {
                // Tant que le serveur n'a pas dit « ready », l'ouverture garde sa limite.
                var lu = await s.ReceiveAsync(tampon, prete ? arret.Token : limite.Token);
                if (Fini) return (1000, false);
                if (lu.MessageType == WebSocketMessageType.Close)
                {
                    try { await s.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, null, arret.Token); } catch (Exception) { }
                    return ((int)(s.CloseStatus ?? 0), false);
                }
                recu.Write(tampon, 0, lu.Count);
                if (lu.MessageType == WebSocketMessageType.Binary || recu.Length > CalculsVoixHumalis.MessageMax) return (4000, false);
                if (!lu.EndOfMessage) continue;
                var texte = Encoding.UTF8.GetString(recu.GetBuffer(), 0, (int)recu.Length);
                recu.SetLength(0);
                Recevoir(texte);
                if (Fini) return (1000, false);
            }
        }
        catch (OperationCanceledException) { return (4000, false); }
        catch (Exception e)
        {
            var statut = (int)s.HttpStatusCode;
            return (statut >= 400 && !prete ? 4000 + statut : 0, CalculsVoixHumalis.SansReseau(e));
        }
    }

    private void Envoyer(params (string nom, object? valeur)[] champs)
    {
        if (socket is { State: WebSocketState.Open } s) _ = Ecrire(s, V.EnJson(V.FicheDe(champs)));
    }

    /// <summary>Un envoi à la fois, dans l'ordre : le sémaphore sert les demandes comme elles arrivent.</summary>
    private async Task Ecrire(ClientWebSocket s, string texte)
    {
        await envois.WaitAsync();
        try { await s.SendAsync(Encoding.UTF8.GetBytes(texte), WebSocketMessageType.Text, true, CancellationToken.None); }
        catch (Exception) { }
        finally { envois.Release(); }
    }

    private void SurMicro(short[] sons)
    {
        niveauMicro = Math.Max(niveauMicro * 0.6, CalculsVoixHumalis.Niveau(sons));
        if (!prete || muet || Fini) return;
        var t = Environment.TickCount64;
        var parle = son.Parle;
        if (parle) finParole = t;
        var filtres = CalculsVoixHumalis.FiltrerEcho(sons, parle, t - finParole, son.Annulation);
        Envoyer(("type", "audio"), ("data", Convert.ToBase64String(CalculsVoixHumalis.EnOctets(filtres))));
    }

    private void Recevoir(string brut)
    {
        if (Fini || V.LireJson(brut) is not Fiche m) return;
        string Lu(string cle) => V.Champ(m, cle) as string ?? "";
        static string Garder(string t) => t.Length > CalculsVoixHumalis.TexteMax ? t[^CalculsVoixHumalis.TexteMax..] : t;
        switch (Lu("type"))
        {
            case "ready":
                prete = true;
                depuis ??= Environment.TickCount64;
                if (muet) Envoyer(("type", "mute"));
                etat = Voix();
                break;
            case "audio":
                if (ignorer || !prete) return;
                byte[] octets;
                try { octets = Convert.FromBase64String(Lu("data")); } catch (FormatException) { return; }
                if (CalculsVoixHumalis.EnSons(octets) is not { } sons) return;
                son.Jouer(sons);
                etat = "parle";
                break;
            case "interrupted":
                son.Vider();
                ignorer = false;
                nouveauDit = true;
                etat = "ecoute";
                break;
            case "heard":
                ignorer = false;
                texteEntendu = Garder((nouvelEntendu ? "" : texteEntendu) + Lu("text"));
                nouvelEntendu = false;
                nouveauDit = true;
                entendu = CalculsVoixHumalis.FinDuTexte(texteEntendu);
                break;
            case "said":
                if (ignorer) return;
                texteDit = Garder((nouveauDit ? "" : texteDit) + Lu("text"));
                nouveauDit = false;
                nouvelEntendu = true;
                dit = CalculsVoixHumalis.FinDuTexte(texteDit);
                break;
            case "turn":
                ignorer = false;
                nouvelEntendu = true;
                nouveauDit = true;
                if (etat == "reflechit") etat = Voix();
                break;
            case "tool":
                etat = "reflechit";
                break;
            case "tool_done":
                etat = Voix();
                break;
            case "switching":
                etat = "connexion";
                break;
            case "end":
            case "error":
                if (Lu("reason") is { Length: > 0 } dite) raison = dite;
                break;
            default:
                return;
        }
        Publier();
    }

    public void Micro(bool coupe)
    {
        if (Fini || coupe == muet) return;
        muet = coupe;
        if (prete) Envoyer(("type", coupe ? "mute" : "unmute"));
        ConversationHumalis.MicroCoupe.Ecrire(coupe);
    }

    public void CouperParole()
    {
        if (Fini || !prete || !son.Parle) return;
        son.Vider();
        ignorer = true;
        etat = "ecoute";
        Publier();
    }

    /// <summary>« ecrire … pendant l'appel » : comme si c'était dit. Rien ne part avant l'ouverture, ni après la fin.</summary>
    public void EcrirePendant(string texte)
    {
        var mots = texte.Trim();
        if (mots.Length > CalculsVoixHumalis.EcritMax) mots = mots[..CalculsVoixHumalis.EcritMax];
        if (mots == "" || !prete || Fini) return;
        Envoyer(("type", "text"), ("text", mots));
        ignorer = false;
        nouvelEntendu = nouveauDit = true;
        entendu = CalculsVoixHumalis.FinDuTexte(mots);
        dit = "";
        if (etat == "ecoute") etat = "reflechit";
        Publier();
    }

    public void Terminer(string pourquoi)
    {
        if (Fini) return;
        fin = pourquoi;
        etat = "fini";
        niveau = 0;
        Compter();
        son.Arreter();
        _ = Fermer(socket);
        socket = null;
        Publier();
    }

    private async Task Fermer(ClientWebSocket? s)
    {
        if (s is { State: WebSocketState.Open })
        {
            await Ecrire(s, "{\"type\":\"end\"}");
            using var limite = new CancellationTokenSource(2000);
            try { await s.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, null, limite.Token); } catch (Exception) { }
        }
        arret.Cancel();
    }
}
`;

export const VOIX_SON_CS = String.raw`// Produit par Humalis : le micro et le haut-parleur d'une conversation en direct (AudioGraph de Windows).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using WinRT;
using global::Windows.Foundation;
using global::Windows.Media;
using global::Windows.Media.Audio;
using global::Windows.Media.Capture;
using global::Windows.Media.Devices;
using global::Windows.Media.Effects;
using global::Windows.Media.MediaProperties;
using global::Windows.Media.Render;

namespace Humalis;

[ComImport]
[Guid("5B0D3235-4DBA-4D44-865E-8F1D0E4FD04D")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IOctetsDuSonHumalis
{
    void GetBuffer(out IntPtr tampon, out uint place);
}

internal sealed class SonDirectHumalis : IMoteurVoixHumalis
{
    private readonly object verrou = new();
    private readonly Queue<short[]> attente = new();
    private int place;
    private long restants;
    private double niveauVoix;
    private long derniereVoix = long.MinValue / 2;
    private readonly List<short> paquet = new(1600);
    private AudioGraph? graphe;
    private AudioFrameOutputNode? micro;
    private AudioFrameInputNode? voix;
    private Action<short[]>? surMicro;
    private volatile bool arrete;

    public bool Annulation { get; private set; }
    public bool Perdu { get; private set; }
    public bool Parle { get { lock (verrou) return restants > 0 || Environment.TickCount64 - derniereVoix < 60; } }
    public double NiveauVoix { get { lock (verrou) return niveauVoix; } }

    private static AudioEncodingProperties Mono(uint cadence)
    {
        var p = AudioEncodingProperties.CreatePcm(cadence, 1, 32);
        p.Subtype = MediaEncodingSubtypes.Float;
        return p;
    }

    /// <summary>Le système retire-t-il vraiment la voix du haut-parleur de ce que le micro entend ?</summary>
    private static bool AnnulationDuSysteme()
    {
        try
        {
            var effets = AudioEffectsManager.CreateAudioCaptureEffectsManager(MediaDevice.GetDefaultAudioCaptureId(AudioDeviceRole.Communications), MediaCategory.Communications).GetAudioCaptureEffects();
            return effets.Any(e => e.AudioEffectType == AudioEffectType.AcousticEchoCancellation);
        }
        catch (Exception) { return false; }
    }

    public async Task<string> Demarrer(Action<short[]> recevoir)
    {
        surMicro = recevoir;
        var creation = await AudioGraph.CreateAsync(new AudioGraphSettings(AudioRenderCategory.Communications));
        if (creation.Status != AudioGraphCreationStatus.Success) return "indisponible";
        var g = creation.Graph;
        graphe = g;
        // Raccroché pendant l'ouverture.
        if (arrete) { g.Dispose(); return "indisponible"; }
        var entree = await g.CreateDeviceInputNodeAsync(MediaCategory.Communications);
        if (entree.Status != AudioDeviceNodeCreationStatus.Success) return Rendre(entree.Status == AudioDeviceNodeCreationStatus.AccessDenied ? "micro refuse" : "indisponible");
        var sortie = await g.CreateDeviceOutputNodeAsync();
        if (sortie.Status != AudioDeviceNodeCreationStatus.Success) return Rendre("indisponible");
        if (arrete) return Rendre("indisponible");
        Annulation = AnnulationDuSysteme();
        micro = g.CreateFrameOutputNode(Mono(CalculsVoixHumalis.MicroHz));
        entree.DeviceInputNode.AddOutgoingConnection(micro);
        voix = g.CreateFrameInputNode(Mono(CalculsVoixHumalis.VoixHz));
        voix.AddOutgoingConnection(sortie.DeviceOutputNode);
        voix.QuantumStarted += DonnerVoix;
        g.QuantumStarted += PrendreMicro;
        g.UnrecoverableErrorOccurred += (_, _) => Perdu = true;
        g.Start();
        return "";
    }

    private string Rendre(string raison)
    {
        Arreter();
        return raison;
    }

    private void PrendreMicro(AudioGraph g, object rien)
    {
        if (arrete || micro is not { } noeud) return;
        try
        {
            using var trame = noeud.GetFrame();
            using var tampon = trame.LockBuffer(AudioBufferAccessMode.Read);
            var nombre = (int)(tampon.Length / sizeof(float));
            if (nombre == 0) return;
            using var acces = tampon.CreateReference();
            acces.As<IOctetsDuSonHumalis>().GetBuffer(out var octets, out _);
            var lus = new float[nombre];
            Marshal.Copy(octets, lus, 0, nombre);
            foreach (var x in lus)
            {
                paquet.Add((short)Math.Clamp(x * 32767, -32768, 32767));
                if (paquet.Count < 1600) continue;
                var sons = paquet.ToArray();
                paquet.Clear();
                surMicro?.Invoke(sons);
            }
        }
        catch (Exception) { Perdu = !arrete; }
    }

    private void DonnerVoix(AudioFrameInputNode noeud, FrameInputNodeQuantumStartedEventArgs demande)
    {
        var nombre = demande.RequiredSamples;
        if (arrete || nombre <= 0) return;
        try
        {
            var sons = new float[nombre];
            var reels = Prendre(sons);
            using var trame = new AudioFrame((uint)(nombre * sizeof(float)));
            using (var tampon = trame.LockBuffer(AudioBufferAccessMode.Write))
            using (var acces = tampon.CreateReference())
            {
                acces.As<IOctetsDuSonHumalis>().GetBuffer(out var octets, out _);
                Marshal.Copy(sons, 0, octets, nombre);
            }
            noeud.AddFrame(trame);
            var somme = 0.0;
            for (var i = 0; i < reels; i++) somme += sons[i] * sons[i];
            lock (verrou)
            {
                niveauVoix = reels > 0 ? Math.Min(1, Math.Sqrt(somme / reels) * 5) : 0;
                if (reels > 0) derniereVoix = Environment.TickCount64;
            }
        }
        catch (Exception) { Perdu = !arrete; }
    }

    /// <summary>Les sons suivants de la file ; le silence complète.</summary>
    private int Prendre(float[] sons)
    {
        lock (verrou)
        {
            var i = 0;
            while (i < sons.Length && attente.TryPeek(out var debut))
            {
                sons[i++] = debut[place++] / 32768f;
                restants--;
                if (place < debut.Length) continue;
                attente.Dequeue();
                place = 0;
            }
            return i;
        }
    }

    public void Jouer(short[] sons)
    {
        lock (verrou)
        {
            if (arrete || restants > CalculsVoixHumalis.AttenteMax * CalculsVoixHumalis.VoixHz) return;
            attente.Enqueue(sons);
            restants += sons.Length;
        }
    }

    public void Vider()
    {
        lock (verrou)
        {
            attente.Clear();
            place = 0;
            restants = 0;
            niveauVoix = 0;
            derniereVoix = long.MinValue / 2;
        }
        try { voix?.DiscardQueuedFrames(); } catch (Exception) { }
    }

    public void Arreter()
    {
        if (arrete) return;
        arrete = true;
        Vider();
        var g = graphe;
        graphe = null;
        if (g is null) return;
        try { g.Stop(); } catch (Exception) { }
        g.Dispose();
    }
}
`;

export const SONS_CS = String.raw`// Produit par Humalis : les sons en cours (« un son joue », « arreter le son »).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows.Media;

namespace Humalis;

public static class SonsHumalis
{
    public static readonly Signal Joue = new(false);
    private static readonly Dictionary<MediaPlayer, Action?> enCours = new();

    /// <summary>Un son qui commence ; « rendre » le libère quand il est arrêté avant sa fin.</summary>
    public static void Suivre(MediaPlayer lecteur, Action? rendre = null)
    {
        if (!enCours.ContainsKey(lecteur))
        {
            lecteur.MediaEnded += Fini;
            lecteur.MediaFailed += Fini;
        }
        enCours[lecteur] = rendre;
        Joue.Ecrire(true);
    }

    private static void Fini(object? lecteur, EventArgs _)
    {
        if (lecteur is MediaPlayer l) Oublier(l);
    }

    private static void Oublier(MediaPlayer lecteur)
    {
        lecteur.MediaEnded -= Fini;
        lecteur.MediaFailed -= Fini;
        enCours.Remove(lecteur);
        if (enCours.Count == 0) Joue.Ecrire(false);
    }

    public static void Arreter()
    {
        foreach (var (lecteur, rendre) in enCours.ToList())
        {
            Oublier(lecteur);
            lecteur.Stop();
            lecteur.Close();
            rendre?.Invoke();
        }
    }
}
`;

/** « un son joue », « arreter le son » : chaque son des lecteurs de l'application est suivi (Sons.cs). */
export function avecSonsSuivisCs(code: string, suivis: boolean): string {
  if (!suivis) return code;
  return code
    // Le son 3d ne dit pas quand un son finit : le lecteur ordinaire le remplace.
    .replace('        if (depuis is not null && SonSpatial?.Invoke(source, volume, depuis) == true) return;\n', '')
    .replace('        joueurs.Add(joueur);\n', '        joueurs.Add(joueur);\n        SonsHumalis.Suivre(joueur, () => joueurs.Remove(joueur));\n')
    .replace('            lecteur.Play();\n', '            lecteur.Play();\n            SonsHumalis.Suivre(lecteur);\n');
}
