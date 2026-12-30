/**
 * Le multijoueur sur Windows : Humalis/Salons.cs. Le même comportement que le module JavaScript du moteur
 * (src/cibles/commun/salons-js.ts) : une connexion à la fois (ClientWebSocket de .NET), la reprise après une coupure,
 * la file des événements jusqu'à l'accusé du serveur, et le lissage des autres joueurs
 * (src/cibles/commun/salons-interpolation.ts, recopié ici).
 */
import type { TypeValeur } from '../../ri/types.js';

/** Une fiche de valeurs par défaut en C# (0, "", faux, [], fiches). */
export function defautsCs(type: TypeValeur | undefined): string {
  if (!type || type.genre !== 'fiche') return 'new Fiche()';
  const champ = (t: TypeValeur): string => {
    switch (t.genre) {
      case 'nombre': return '0.0';
      case 'texte': return '""';
      case 'booleen': return 'false';
      case 'liste': return 'new Liste()';
      case 'fiche': return defautsCs(t);
      default: return '(object?)null';
    }
  };
  return `V.FicheDe(${type.champs.map((c) => `(${JSON.stringify(c.nom)}, ${champ(c.type)})`).join(', ')})`;
}

export const SALONS_CS = String.raw`// Produit par Humalis : les salons du multijoueur, servis par le serveur Humalis (/humalis/salons/<nom>).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>Un événement reçu du salon : son nom, sa fiche, son expéditeur (« serveur » quand c'est le serveur).</summary>
public sealed record EvenementSalon(string Nom, object? Donnees, string Expediteur);

public static class SalonHumalis
{
    private const double Retard = 100;
    private const double Remontee = 0.5;
    private const int TailleEtat = 4 * 1024;
    private const int TailleEvenement = 16 * 1024;
    private static readonly int[] Relances = { 500, 1000, 2000 };
    private static readonly HashSet<int> Definitifs = new() { 1008, 1009, 4001, 4002, 4003, 4004, 4005 };

    private static readonly Signal connecte = new(false);
    private static readonly Signal tic = new(0);
    private static readonly Signal code = new("");
    private static readonly List<Action<EvenementSalon>> ecouteurs = new();

    private static ClientWebSocket? socket;
    private static string? nom;
    private static string? jeton;
    private static int cadence = 20;
    private static string? refus;
    private static TaskCompletionSource? attente;
    private static bool fini = true;
    private static long recu;
    private static long numero;
    private static readonly List<(long s, string texte)> file = new();
    private static string? etatPartage;
    private static string dernierPartage = "";
    private static double dernierEnvoi;
    private static int essais;
    private static double decalage = double.PositiveInfinity;
    private static double affiche = double.NegativeInfinity;
    private static readonly Dictionary<string, List<(double h, Fiche d)>> tampons = new();
    private static readonly Dictionary<string, Fiche> infos = new();
    private static readonly List<string> ordre = new();
    private static CancellationTokenSource? envoi;
    private static CancellationTokenSource? relance;

    static SalonHumalis()
    {
        Session.SessionFermee += Quitter;
    }

    /// <summary>Faux avant l'entrée, pendant une reconnexion, après « quitter le salon ».</summary>
    public static bool Connecte => connecte.Lire() is true;
    /// <summary>Le code du salon où l'on est (6 caractères).</summary>
    public static string Code => code.Lire() as string ?? "";
    /// <summary>Dans « quand un evenement … arrive » : la fiche reçue et son expéditeur.</summary>
    public static object? Evenement { get; private set; } = new Fiche();
    public static string Expediteur { get; private set; } = "";

    private static double Maintenant() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    private static double? Nombre(object? v) => v switch { double d => d, int i => i, long l => l, decimal m => (double)m, _ => null };

    /// <summary>Entre deux états : x, y, z au prorata du temps, rotation par le plus court chemin ; le reste, l'état d'avant.</summary>
    public static Fiche Interpoler(List<(double h, Fiche d)> e, double t)
    {
        if (e.Count == 0) return new Fiche();
        var i = e.Count - 1;
        while (i >= 0 && e[i].h > t) i--;
        if (i < 0) return new Fiche(e[0].d);
        var a = e[i];
        if (i + 1 >= e.Count || e[i + 1].h <= a.h) return new Fiche(a.d);
        var b = e[i + 1];
        var f = (t - a.h) / (b.h - a.h);
        var r = new Fiche(a.d);
        foreach (var cle in new[] { "x", "y", "z" })
        {
            if (Nombre(a.d.GetValueOrDefault(cle)) is { } va && Nombre(b.d.GetValueOrDefault(cle)) is { } vb) r[cle] = va + (vb - va) * f;
        }
        if (Nombre(a.d.GetValueOrDefault("rotation")) is { } ra && Nombre(b.d.GetValueOrDefault("rotation")) is { } rb)
        {
            var ecart = (((rb - ra) % 360) + 540) % 360 - 180;
            r["rotation"] = ra + ecart * f;
        }
        return r;
    }

    private static Uri Adresse(string salon)
    {
        if (string.IsNullOrEmpty(salon) || salon.Contains('\0') || salon.Contains('/') || salon.Contains('\\') || salon is "." or "..")
            throw new ErreurHumalis("Nom de salon invalide.");
        var b = Serveur.Base;
        if (b.StartsWith("https://")) b = "wss://" + b[8..];
        else if (b.StartsWith("http://")) b = "ws://" + b[7..];
        return new Uri(b + "/humalis/salons/" + Uri.EscapeDataString(salon));
    }

    private static void EnvoyerTexte(string texte)
    {
        if (jeton is null || socket is not { State: WebSocketState.Open } s) return;
        _ = s.SendAsync(Encoding.UTF8.GetBytes(texte), WebSocketMessageType.Text, true, CancellationToken.None);
    }

    private static void Remettre()
    {
        envoi?.Cancel();
        relance?.Cancel();
        envoi = null;
        relance = null;
        socket = null;
        jeton = null;
        code.Ecrire("");
        refus = null;
        recu = 0;
        numero = 0;
        file.Clear();
        etatPartage = null;
        dernierPartage = "";
        essais = 0;
        decalage = double.PositiveInfinity;
        affiche = double.NegativeInfinity;
        tampons.Clear();
        infos.Clear();
        ordre.Clear();
        connecte.Ecrire(false);
        tic.Ecrire((tic.Valeur as int? ?? 0) + 1);
    }

    private static void Ouvrir(Fiche demande)
    {
        if (nom is null) return;
        var s = new ClientWebSocket();
        s.Options.SetRequestHeader("x-humalis-mobile", "1");
        if (Session.Jeton is { } j) s.Options.SetRequestHeader("Authorization", "Bearer " + j);
        socket = s;
        demande["t"] = "entrer";
        _ = Lire(s, V.EnJson(demande));
    }

    private static async Task Lire(ClientWebSocket s, string entree)
    {
        var code = 1006;
        var raison = "";
        try
        {
            await s.ConnectAsync(Adresse(nom!), CancellationToken.None);
            await s.SendAsync(Encoding.UTF8.GetBytes(entree), WebSocketMessageType.Text, true, CancellationToken.None);
            const int MaxMessageOctets = 4 * 1024 * 1024;
            var tampon = new byte[64 * 1024];
            while (s.State == WebSocketState.Open)
            {
                using var message = new System.IO.MemoryStream();
                WebSocketReceiveResult r;
                var depasse = false;
                do
                {
                    r = await s.ReceiveAsync(tampon, CancellationToken.None);
                    if (r.MessageType == WebSocketMessageType.Close) break;
                    if (message.Length + r.Count > MaxMessageOctets)
                    {
                        depasse = true;
                        try { s.Abort(); } catch (Exception) { }
                        break;
                    }
                    message.Write(tampon, 0, r.Count);
                } while (!r.EndOfMessage);
                if (depasse) break;
                if (r.MessageType == WebSocketMessageType.Close)
                {
                    code = (int?)r.CloseStatus ?? 1005;
                    raison = r.CloseStatusDescription ?? "";
                    break;
                }
                if (s != socket) return;
                Recevoir(V.LireJson(Encoding.UTF8.GetString(message.ToArray())));
            }
        }
        catch (Exception) { }
        Fermeture(s, code, raison);
    }

    private static void Accuser(object? a)
    {
        if (Nombre(a) is { } n) file.RemoveAll(x => x.s <= n);
    }

    private static void Recevoir(object? valeur)
    {
        if (valeur is not Fiche m) return;
        switch (m.GetValueOrDefault("t") as string)
        {
            case "entre":
                jeton = m.GetValueOrDefault("jeton") as string;
                code.Ecrire(m.GetValueOrDefault("code") as string ?? "");
                cadence = Math.Max(1, (int)(Nombre(m.GetValueOrDefault("cadence")) ?? 20));
                essais = 0;
                if (recu == 0) recu = (long)(Nombre(m.GetValueOrDefault("s")) ?? 0);
                Accuser(m.GetValueOrDefault("a"));
                foreach (var (_, texte) in file) EnvoyerTexte(texte);
                connecte.Ecrire(true);
                envoi?.Cancel();
                var arret = new CancellationTokenSource();
                envoi = arret;
                _ = Envoyer(arret.Token);
                var a = attente;
                attente = null;
                a?.TrySetResult();
                break;
            case "etats":
                if (Nombre(m.GetValueOrDefault("h")) is not { } h) return;
                var ecart = Maintenant() - h;
                decalage = ecart < decalage ? ecart : Math.Min(ecart, decalage + Remontee);
                var presents = new List<string>();
                if (m.GetValueOrDefault("j") is Liste joueurs)
                {
                    foreach (var j in joueurs)
                    {
                        if (j is not Fiche joueur || joueur.GetValueOrDefault("id") is not string id) continue;
                        presents.Add(id);
                        if (!tampons.TryGetValue(id, out var liste)) tampons[id] = liste = new();
                        liste.Add((h, joueur.GetValueOrDefault("d") as Fiche ?? new Fiche()));
                        if (liste.Count > 64) liste.RemoveRange(0, liste.Count - 64);
                        infos[id] = V.FicheDe(("id", id), ("nom", joueur.GetValueOrDefault("nom")), ("latence", joueur.GetValueOrDefault("latence")), ("connecte", joueur.GetValueOrDefault("connecte")));
                    }
                }
                foreach (var id in infos.Keys.Where(k => !presents.Contains(k)).ToList()) { infos.Remove(id); tampons.Remove(id); }
                ordre.Clear();
                ordre.AddRange(presents);
                Accuser(m.GetValueOrDefault("a"));
                tic.Ecrire((tic.Valeur as int? ?? 0) + 1);
                break;
            case "ev":
                if (Nombre(m.GetValueOrDefault("s")) is not { } s || s <= recu) return;
                recu = (long)s;
                var ev = new EvenementSalon(m.GetValueOrDefault("n") as string ?? "", m.GetValueOrDefault("d") ?? new Fiche(), m.GetValueOrDefault("de") as string ?? "");
                foreach (var ecouteur in ecouteurs.ToList()) ecouteur(ev);
                break;
            case "ping":
                EnvoyerTexte(V.EnJson(V.FicheDe(("t", "pong"), ("h", m.GetValueOrDefault("h")))));
                break;
            case "refus":
                refus = m.GetValueOrDefault("raison") as string;
                break;
        }
    }

    private static void Fermeture(ClientWebSocket s, int code, string raison)
    {
        if (s != socket) return;
        socket = null;
        connecte.Ecrire(false);
        var definitif = fini || refus is not null || Definitifs.Contains(code) || jeton is null;
        if (definitif)
        {
            var message = refus ?? (jeton is not null ? (raison.Length > 0 ? raison : "le salon a fermé la connexion") : "le serveur des salons ne répond pas");
            var a = attente;
            attente = null;
            Remettre();
            nom = null;
            fini = true;
            a?.TrySetException(new ErreurHumalis(message));
            return;
        }
        // Une coupure : on revient avec le jeton, 0,5 s puis 1 s, 2 s, puis toutes les 5 s (le serveur garde la place 15 s).
        var delai = essais < Relances.Length ? Relances[essais] : 5000;
        essais++;
        var arret = new CancellationTokenSource();
        relance = arret;
        _ = Revenir(delai, arret.Token);
    }

    private static async Task Revenir(int delai, CancellationToken arret)
    {
        try { await Task.Delay(delai, arret); } catch (OperationCanceledException) { return; }
        if (jeton is { } j) Ouvrir(V.FicheDe(("reprise", V.FicheDe(("jeton", j), ("recu", (double)recu)))));
    }

    private static async Task Envoyer(CancellationToken arret)
    {
        while (!arret.IsCancellationRequested)
        {
            try { await Task.Delay(1000 / cadence, arret); } catch (OperationCanceledException) { return; }
            if (etatPartage is not { } etat) continue;
            var t = Maintenant();
            if (etat == dernierPartage && t - dernierEnvoi < 1000) continue;
            dernierPartage = etat;
            dernierEnvoi = t;
            EnvoyerTexte("{\"t\":\"etat\",\"d\":" + etat + "}");
        }
    }

    private static Task Entrer(string salon, Fiche demande)
    {
        if (nom is not null) Quitter();
        nom = salon;
        fini = false;
        var suite = new TaskCompletionSource();
        attente = suite;
        Ouvrir(demande);
        return suite.Task;
    }

    /// <summary>« rejoindre le salon "circuit" » (le premier salon ouvert qui a de la place), « … avec code c ».</summary>
    public static Task Rejoindre(string salon, object? codeSalon = null) =>
        Entrer(salon, codeSalon is null ? V.FicheDe(("mode", "ouvert")) : V.FicheDe(("mode", "code"), ("code", V.T(codeSalon))));

    /// <summary>« creer un salon "circuit" dans c » : un salon privé ; son code se lit ensuite dans « Code ».</summary>
    public static Task Creer(string salon) => Entrer(salon, V.FicheDe(("mode", "creer")));

    public static void Quitter()
    {
        if (nom is null) return;
        fini = true;
        var s = socket;
        if (s is { State: WebSocketState.Open } && jeton is not null)
        {
            _ = s.SendAsync(Encoding.UTF8.GetBytes("{\"t\":\"quitter\"}"), WebSocketMessageType.Text, true, CancellationToken.None)
                .ContinueWith(_ => s.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "", CancellationToken.None));
        }
        Remettre();
        nom = null;
    }

    /// <summary>« partager v avec le salon » : la dernière fiche part à la cadence du salon.</summary>
    public static void Partager(object? valeur)
    {
        if (nom is null) throw new ErreurHumalis("« partager … avec le salon » : rejoignez un salon d'abord.");
        if (valeur is not Fiche) throw new ErreurHumalis("« partager … avec le salon » attend une fiche.");
        var texte = V.EnJson(valeur);
        if (Encoding.UTF8.GetByteCount(texte) > TailleEtat) throw new ErreurHumalis("la fiche partagée dépasse 4 Kio : partagez seulement ce que les autres doivent voir.");
        etatPartage = texte;
    }

    /// <summary>« envoyer evenement "x" avec v au salon » : fiable et dans l'ordre (gardé jusqu'à l'accusé du serveur).</summary>
    public static void Envoyer(string evenement, object? valeur = null)
    {
        if (nom is null) throw new ErreurHumalis("« envoyer evenement … au salon » : rejoignez un salon d'abord.");
        numero++;
        var texte = V.EnJson(V.FicheDe(("t", "ev"), ("n", evenement), ("d", valeur ?? new Fiche()), ("s", (double)numero)));
        if (Encoding.UTF8.GetByteCount(texte) > TailleEvenement) throw new ErreurHumalis("l'événement « " + evenement + " » dépasse 16 Kio.");
        file.Add((numero, texte));
        EnvoyerTexte(texte);
    }

    /// <summary>Les autres joueurs, lissés à l'instant affiché ; chaque fiche complétée par ses valeurs par défaut.</summary>
    public static Liste Joueurs(Fiche defauts)
    {
        tic.Lire();
        var resultat = new Liste();
        if (double.IsInfinity(decalage)) return resultat;
        affiche = Math.Max(affiche, Maintenant() - decalage - Retard);
        var t = affiche;
        foreach (var id in ordre)
        {
            if (!infos.TryGetValue(id, out var info)) continue;
            var tampon = tampons.GetValueOrDefault(id) ?? new();
            while (tampon.Count > 2 && tampon[1].h <= t - 1000) tampon.RemoveAt(0);
            var fiche = new Fiche(defauts);
            foreach (var (cle, v) in Interpoler(tampon, t)) fiche[cle] = v;
            foreach (var (cle, v) in info) fiche[cle] = v;
            resultat.Add(fiche);
        }
        return resultat;
    }

    /// <summary>Une page écoute les événements tant qu'elle est ouverte (Dispose : la page se ferme).</summary>
    public static IDisposable Ecouter(Action<EvenementSalon> ecouteur)
    {
        ecouteurs.Add(ecouteur);
        return new Fin(() => ecouteurs.Remove(ecouteur));
    }

    /// <summary>Avant chaque gestionnaire : la fiche et l'expéditeur qu'il lit.</summary>
    public static void Recevant(EvenementSalon ev)
    {
        Evenement = ev.Donnees;
        Expediteur = ev.Expediteur;
    }

    private sealed class Fin(Action fin) : IDisposable
    {
        public void Dispose() => fin();
    }
}
`;
