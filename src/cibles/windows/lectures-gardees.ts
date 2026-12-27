/**
 * « pages gardees sur l'appareil », sur Windows : ce que les pages ont lu reste sur l'ordinateur, chiffré, pour ce compte seulement.
 * Une page déjà lue, ou préparée d'avance, se montre dès sa première image ; le serveur répond derrière.
 */
import type { Action, Application } from '../../ri/types.js';
import { Ecrivain } from '../web/ecrivain.js';

export const LECTURES_GARDEES_CS = String.raw`// Produit par Humalis : « pages gardees sur l'appareil ».
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.NetworkInformation;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;

namespace Humalis;

public static class LecturesGardees
{
    private sealed record Lue(object? Valeur, DateTime LueA);
    private sealed record Retour(object? Valeur, ErreurHumalis? Erreur, string? Introuvable);

    private const string CleDuCoffre = "humalis.lectures";
    private const int Entrees = 400, UneEntree = 2_000_000;
    private const long OctetsEnTout = 40_000_000;

    private static readonly Dictionary<string, Lue> memoire = new();
    private static readonly Queue<string> ordre = new();
    // Les fichiers, l'un après l'autre : un effacement passe toujours après les écritures déjà demandées.
    private static Task fichiers = Task.CompletedTask;
    private static readonly object verrou = new();
    /// <summary>Change à chaque session fermée : une réponse demandée avant ne se garde plus.</summary>
    private static volatile int epoque;
    /// <summary>Le dernier envoi réussi : ce qui a été lu avant est à vérifier.</summary>
    private static DateTime dernierEnvoi = DateTime.MinValue;
    private static int enCours;
    private static DateTime derniereDemande = DateTime.MinValue, ditA = DateTime.MinValue;
    /// <summary>Le message « le serveur ne répond pas », tant qu'il est à l'écran, et s'il dit déjà une date.</summary>
    private static string? avis;
    private static bool avisDate;

    static LecturesGardees() => Session.SessionFermee += ToutOublier;

    private static string Dossier => Path.Combine(Memoire.Dossier, "lectures");

    private static Task<T> ALaSuite<T>(Func<T> faire)
    {
        lock (verrou)
        {
            var suite = fichiers.ContinueWith(_ => faire(), TaskScheduler.Default);
            fichiers = suite;
            return suite;
        }
    }

    /// <summary>Un envoi a réussi : ce qui est gardé a pu changer.</summary>
    public static void EnvoiReussi() => dernierEnvoi = DateTime.UtcNow;

    /// <summary>« relire apres … » : le temps pendant lequel ce qui est gardé suffit, sans rien redemander.</summary>
    public static TimeSpan Fraicheur = TimeSpan.FromSeconds(2);
    private static DateTime neufDepuis = DateTime.MinValue;
    /// <summary>« relire la page » : ce qui a été lu avant ne suffit plus.</summary>
    public static void DemanderDuNeuf() => neufDepuis = DateTime.UtcNow;
    private static bool Fraiche(DateTime lueA) => lueA > neufDepuis && DateTime.UtcNow - lueA < Fraicheur;

    /// <summary>Le compte, l'adresse entière et ses filtres ; rien sans personne connectée.</summary>
    private static string? Cle(string adresse, string? id, Source? source, IEnumerable<(string, object?)>? filtres, string? dans)
    {
        if (Session.IdCompte is not { Length: > 0 } compte) return null;
        var tout = string.Join("\n", compte, source?.Nom, Serveur.AdresseDeLecture(adresse, id, source, filtres), dans, Langues.Actuelle);
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(tout)));
    }

    /// <summary>La clé des fichiers, elle-même au coffre de Windows : effacée, plus rien ne se relit.</summary>
    private static byte[]? CleDesFichiers(bool creer)
    {
        if (Coffre.Lire(CleDuCoffre) is { Length: > 0 } gardee) return Convert.FromBase64String(gardee);
        if (!creer) return null;
        var neuve = RandomNumberGenerator.GetBytes(32);
        Coffre.Ecrire(CleDuCoffre, Convert.ToBase64String(neuve));
        return neuve;
    }

    private static void Retenir(string cle, Lue lue)
    {
        if (!memoire.ContainsKey(cle)) ordre.Enqueue(cle);
        memoire[cle] = lue;
        if (ordre.Count > 200) memoire.Remove(ordre.Dequeue());
    }

    /// <summary>La réponse gardée ; en mémoire, elle est là sans attendre.</summary>
    private static async Task<Lue?> Relire(string cle)
    {
        if (memoire.TryGetValue(cle, out var deja)) return deja;
        var partie = epoque;
        var lue = await ALaSuite<Lue?>(() =>
        {
            try
            {
                var chemin = Path.Combine(Dossier, cle);
                if (!File.Exists(chemin) || CleDesFichiers(false) is not { } secrete) return null;
                var octets = File.ReadAllBytes(chemin);
                var clair = new byte[octets.Length - 28];
                using var aes = new AesGcm(secrete, 16);
                // Le nom du fichier est vérifié avec son contenu : une réponse ne se fait pas passer pour une autre.
                aes.Decrypt(octets.AsSpan(0, 12), octets.AsSpan(28), octets.AsSpan(12, 16), clair, Encoding.UTF8.GetBytes(cle));
                var lueA = new DateTime(BitConverter.ToInt64(clair, 0), DateTimeKind.Utc);
                if (DateTime.UtcNow - lueA > TimeSpan.FromDays(30)) { File.Delete(chemin); return null; }
                File.SetLastWriteTimeUtc(chemin, DateTime.UtcNow);
                return new Lue(V.LireJson(Encoding.UTF8.GetString(clair, 8, clair.Length - 8)), lueA);
            }
            catch (Exception) { return null; }
        });
        if (lue is null || partie != epoque) return null;
        Retenir(cle, lue);
        return lue;
    }

    private static void Garder(string cle, object? valeur, int partie)
    {
        if (partie != epoque) return;
        var lue = new Lue(valeur, DateTime.UtcNow);
        Retenir(cle, lue);
        var json = V.EnJson(valeur);
        _ = ALaSuite(() =>
        {
            try
            {
                if (partie != epoque) return false;
                Directory.CreateDirectory(Dossier);
                var chemin = Path.Combine(Dossier, cle);
                if (json.Length > UneEntree) { File.Delete(chemin); return false; }
                var clair = BitConverter.GetBytes(lue.LueA.Ticks).Concat(Encoding.UTF8.GetBytes(json)).ToArray();
                var octets = new byte[clair.Length + 28];
                RandomNumberGenerator.Fill(octets.AsSpan(0, 12));
                using var aes = new AesGcm(CleDesFichiers(true)!, 16);
                aes.Encrypt(octets.AsSpan(0, 12), clair, octets.AsSpan(28), octets.AsSpan(12, 16), Encoding.UTF8.GetBytes(cle));
                File.WriteAllBytes(chemin + ".neuf", octets);
                if (partie != epoque) File.Delete(chemin + ".neuf"); else File.Move(chemin + ".neuf", chemin, true);
                return true;
            }
            // Un disque plein coûte la page gardée, jamais la page.
            catch (Exception) { return false; }
        });
    }

    private static void Oublier(string cle)
    {
        memoire.Remove(cle);
        _ = ALaSuite(() => { try { File.Delete(Path.Combine(Dossier, cle)); } catch (Exception) { } return true; });
    }

    /// <summary>La session se ferme, ou le compte change : la clé d'abord, les fichiers ensuite.</summary>
    private static void ToutOublier()
    {
        epoque++;
        memoire.Clear();
        vaines.Clear();
        coupes.Clear();
        sonde = null;
        ordre.Clear();
        dernierEnvoi = DateTime.MinValue;
        Coffre.Effacer(CleDuCoffre);
        _ = ALaSuite(() => { Coffre.Effacer(CleDuCoffre); try { if (Directory.Exists(Dossier)) Directory.Delete(Dossier, true); } catch (Exception) { } return true; });
    }

    /// <summary>Les moins lues partent d'abord.</summary>
    private static void Menage() => _ = ALaSuite(() =>
    {
        try
        {
            if (!Directory.Exists(Dossier)) return true;
            var (rang, total) = (0, 0L);
            foreach (var f in new DirectoryInfo(Dossier).GetFiles().OrderByDescending(f => f.LastWriteTimeUtc))
            {
                total += f.Length;
                if (rang++ >= Entrees || total > OctetsEnTout || f.Name.EndsWith(".neuf")) f.Delete();
            }
        }
        catch (Exception) { }
        return true;
    });

    /// <summary>Pas de réseau, ou un serveur en panne : ce qui est gardé vaut mieux que rien.</summary>
    private static bool Coupure(ErreurHumalis e) => e.SansReseau || e.Statut >= 500;

    /// <summary>
    /// Un seul message, qui dit de quand datent les données et reste jusqu'au retour du serveur. Sans date : rien n'était gardé.
    /// Fermé par la personne, il ne revient pas avant une minute.
    /// </summary>
    private static void DireHorsLigne(DateTime? lueA)
    {
        var ouvert = avis is not null && Messages.EstMontre(avis, "info") ? avis : null;
        var texte = "Le serveur ne répond pas." + (lueA is { } quand ? " Données du " + quand.ToLocalTime().ToString("g") + "." : "");
        if (ouvert is not null && (ouvert == texte || (lueA is null && avisDate))) return;
        if (ouvert is null && DateTime.UtcNow - ditA < TimeSpan.FromMinutes(1)) return;
        ditA = DateTime.UtcNow;
        if (ouvert is not null) Messages.Retirer(ouvert, "info");
        (avis, avisDate) = (texte, lueA is not null);
        Messages.Afficher(texte, "info", persistant: true);
        Veiller();
    }

    private static bool guet;
    private static bool Attendu => avis is not null || coupes.Count > 0;
    private static void Veiller() { if (!guet) UI.Lancer(Guetter); }
    /// <summary>La dernière lecture coupée : c'est elle qu'on refait pour savoir si le serveur répond.</summary>
    private static Func<Task>? sonde;
    private static readonly HashSet<Chargement> coupes = new();

    /// <summary>
    /// Tant que le serveur ne répond pas, une lecture de temps en temps, sans attendre un geste : toutes les trois secondes la première
    /// minute, puis dix, puis trente.
    /// </summary>
    private static async Task Guetter()
    {
        guet = true;
        try
        {
            for (var n = 0; Attendu; n++)
            {
                await Task.Delay(TimeSpan.FromSeconds(n < 20 ? 3 : n < 45 ? 10 : 30));
                if (Attendu && sonde is { } essayer && NetworkInterface.GetIsNetworkAvailable()) await essayer();
            }
        }
        finally { guet = false; }
    }

    /// <summary>Une lecture sans rien de gardé a échoué sur une coupure : le même message, au lieu d'un deuxième.</summary>
    public static bool CoupureDite(ErreurHumalis e)
    {
        if (!Coupure(e)) return false;
        DireHorsLigne(null);
        return true;
    }

    /// <summary>Le serveur a répondu : le message s'en va.</summary>
    public static void ServeurRevenu()
    {
        if (!Attendu) return;
        var texte = avis;
        (avis, ditA, sonde) = (null, DateTime.MinValue, null);
        if (texte is not null) Messages.Retirer(texte, "info");
        // La page ouverte se met à jour, sans geste.
        var attendent = coupes.ToArray();
        coupes.Clear();
        foreach (var c in attendent) UI.Lancer(c.Reprendre);
    }

    /// <summary>Une lecture que le serveur fait vraiment ; sa réponse se garde, un droit retiré l'efface.</summary>
    private static async Task<Retour> Demander(string? cle, string adresse, string? id, Source? source, IEnumerable<(string, object?)>? filtres, string? dans, EtatRequete? suivi)
    {
        var partie = epoque;
        var prive = false;
        string? introuvable = null;
        enCours++;
        try
        {
            var lue = await Serveur.Appel(adresse, id: id, source: source, filtres: filtres, dans: dans, suivi: suivi, prive: p => prive = p, introuvable: raison => introuvable = raison);
            if (cle is not null) { if (prive || lue is null || introuvable is not null) Oublier(cle); else Garder(cle, lue, partie); }
            return new Retour(lue, null, introuvable);
        }
        catch (ErreurHumalis e)
        {
            if (cle is not null && e.Statut is 401 or 403 or 404 or 410) Oublier(cle!);
            if (Coupure(e)) sonde = () => Demander(cle, adresse, id, source, filtres, dans, null);
            return new Retour(null, e, null);
        }
        finally
        {
            enCours--;
            derniereDemande = DateTime.UtcNow;
        }
    }

    /// <summary>Une lecture faite par un geste : le serveur d'abord ; ce qui est gardé seulement s'il ne répond pas.</summary>
    public static async Task<object?> Appel(string adresse, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null)
    {
        var cle = Cle(adresse, id, source, filtres, dans);
        var retour = await Demander(cle, adresse, id, source, filtres, dans, suivi);
        if (retour.Erreur is not { } erreur) return retour.Valeur;
        if (cle is null || !Coupure(erreur) || await Relire(cle) is not { } gardee) throw erreur;
        DireHorsLigne(gardee.LueA);
        suivi?.Changer("repos");
        return gardee.Valeur;
    }

    public static async Task<(bool ok, object? valeur)> Lire(string adresse, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null, bool horsLigne = false)
    {
        try { return (true, await Appel(adresse, id, source, filtres, dans, suivi)); }
        catch (ErreurHumalis e)
        {
            if (suivi is null && !(horsLigne && e.SansReseau) && !CoupureDite(e)) Messages.Afficher(e.Message, "erreur");
            return (false, null);
        }
    }

    /// <summary>Les lectures d'un chargement de page.</summary>
    public sealed class Chargement
    {
        private int numero, attendues;
        private bool change, rejeu;
        private Func<Task>? rejouer;
        private readonly HashSet<string> neuves = new();

        /// <summary>Le chargement part, ou repart avec les réponses neuves.</summary>
        public void Commencer(Func<Task> encore)
        {
            rejouer = encore;
            if (rejeu) return;
            numero++;
            attendues = 0;
            change = false;
            neuves.Clear();
            perdues.Clear();
        }

        /// <summary>Les lectures que la coupure a manquées, à refaire au retour du serveur ; et la page qui les attend.</summary>
        private readonly List<Func<Task>> perdues = new();
        private object? page;

        private void Perdre(string genre, string cle, object? montree, Func<Task<Retour>> refaire, EtatRequete? suivi, Action<object?> poser)
        {
            // La suite d'une lecture « peindre » envoie quelque chose : elle ne part pas toute seule.
            if (genre == "peindre") return;
            page = Routeur.Page;
            coupes.Add(this);
            Veiller();
            perdues.Add(async () =>
            {
                var partie = numero;
                var retour = await refaire();
                if (partie != numero || retour.Erreur is not null || retour.Introuvable is not null || !ReferenceEquals(page, Routeur.Page)) return;
                neuves.Add(cle);
                suivi?.Changer("repos");
                if (retour.Valeur is null || Calcul.Pareil(retour.Valeur, montree)) return;
                if (genre == "rejouer") change = true; else poser(retour.Valeur);
            });
        }

        /// <summary>Le serveur est revenu : la page encore ouverte relit ce qui lui a manqué.</summary>
        internal async Task Reprendre()
        {
            var aRefaire = perdues.ToArray();
            perdues.Clear();
            if (!ReferenceEquals(page, Routeur.Page)) return;
            await Task.WhenAll(aRefaire.Select(f => f()));
            await Rejouer();
        }

        private async Task Rejouer()
        {
            if (attendues != 0 || !change || rejouer is null) return;
            change = false;
            rejeu = true;
            try { await rejouer(); } finally { rejeu = false; }
        }

        /// <summary>
        /// Ce qui est gardé tout de suite, le serveur derrière. « montrer » : la variable change si la réponse a changé ; « rejouer » : la suite
        /// s'en est servie, tout le chargement se refait avec les réponses neuves ; « peindre » : la suite attend le serveur.
        /// </summary>
        public async Task Lire(string genre, string adresse, Action<object?> poser, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null, bool horsLigne = false, bool essai = false)
        {
            var cle = Cle(adresse, id, source, filtres, dans);
            var gardee = cle is null ? null : await Relire(cle);
            if (cle is null || gardee is null)
            {
                object? recue;
                if (essai) recue = await Appel(adresse, id, source, filtres, dans, suivi);
                else
                {
                    var (ok, valeur) = await LecturesGardees.Lire(adresse, id, source, filtres, dans, suivi, horsLigne);
                    if (!ok)
                    {
                        if (cle is not null && sonde is not null) Perdre(genre, cle, null, () => Demander(cle, adresse, id, source, filtres, dans, null), suivi, poser);
                        return;
                    }
                    recue = valeur;
                }
                if (cle is not null) neuves.Add(cle);
                if (recue is not null) poser(recue);
                return;
            }
            var aVerifier = gardee.LueA < dernierEnvoi;
            // Deux composants qui lisent la même chose ensemble ne la demandent qu'une fois.
            if (neuves.Contains(cle) || (!aVerifier && Fraiche(gardee.LueA)))
            {
                neuves.Add(cle);
                suivi?.Changer("repos");
                poser(gardee.Valeur);
                return;
            }
            if (genre == "peindre")
            {
                suivi?.Changer("repos");
                poser(gardee.Valeur);
            }
            var demande = Demander(cle, adresse, id, source, filtres, dans, null);
            // Après un envoi, ou quand la suite envoie quelque chose, la réponse du serveur vaut mieux : elle a le temps d'arriver.
            if (genre == "peindre") await demande;
            else if (aVerifier) await Task.WhenAny(demande, Task.Delay(400));
            if ((genre == "peindre" || aVerifier) && demande.IsCompleted)
            {
                var vite = await demande;
                neuves.Add(cle);
                if (vite.Erreur is null && vite.Introuvable is null)
                {
                    suivi?.Changer("repos");
                    if (vite.Valeur is not null && (genre != "peindre" || !Calcul.Pareil(vite.Valeur, gardee.Valeur))) poser(vite.Valeur);
                }
                else if (vite.Erreur is { } coupee && Coupure(coupee))
                {
                    DireHorsLigne(gardee.LueA);
                    Perdre(genre, cle, gardee.Valeur, () => Demander(cle, adresse, id, source, filtres, dans, null), suivi, poser);
                    suivi?.Changer("repos");
                    poser(gardee.Valeur);
                }
                else
                {
                    Refuser(vite, gardee, suivi, poser);
                    if (essai && vite.Erreur is not null) throw vite.Erreur;
                }
                return;
            }
            suivi?.Changer("repos");
            poser(gardee.Valeur);
            attendues++;
            var partie = numero;
            UI.Lancer(() => Derriere(genre, cle, gardee, demande, () => Demander(cle, adresse, id, source, filtres, dans, null), suivi, poser, partie));
        }

        private async Task Derriere(string genre, string cle, Lue gardee, Task<Retour> demande, Func<Task<Retour>> refaire, EtatRequete? suivi, Action<object?> poser, int partie)
        {
            var retour = await demande;
            if (partie != numero) return;
            neuves.Add(cle);
            attendues--;
            if (retour.Erreur is { } e && Coupure(e)) { DireHorsLigne(gardee.LueA); Perdre(genre, cle, gardee.Valeur, refaire, null, poser); }
            else if (retour.Erreur is not null || retour.Introuvable is not null) Refuser(retour, gardee, suivi, poser);
            else if (retour.Valeur is not null && !Calcul.Pareil(retour.Valeur, gardee.Valeur)) { if (genre == "rejouer") change = true; else poser(retour.Valeur); }
            await Rejouer();
        }

        /// <summary>Un droit retiré, une fiche supprimée : ce qui était montré s'en va, et la page dit pourquoi.</summary>
        private static void Refuser(Retour retour, Lue gardee, EtatRequete? suivi, Action<object?> poser)
        {
            poser(gardee.Valeur is System.Collections.IList ? V.ListeDe() : null);
            var raison = retour.Erreur?.Message ?? retour.Introuvable ?? "";
            if (suivi is not null) suivi.Changer(retour.Introuvable is not null ? "introuvable" : "erreur", raison);
            else if (raison.Length > 0) Messages.Afficher(raison, "erreur");
        }
    }

    // ─── Les pages préparées d'avance ───

    private static bool interrompu, demarree;

    /// <summary>Une page qui se charge passe devant : une préparation attend deux secondes de calme.</summary>
    private static async Task Calme()
    {
        while (enCours > 0 || DateTime.UtcNow - derniereDemande < TimeSpan.FromSeconds(2)) await Task.Delay(250);
    }

    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
    private struct EtatBatterie { public byte Secteur, Drapeau, Niveau, Economie; public int Reste, Plein; }
    [System.Runtime.InteropServices.DllImport("kernel32.dll"), System.Runtime.InteropServices.DefaultDllImportSearchPaths(System.Runtime.InteropServices.DllImportSearchPath.System32)]
    private static extern bool GetSystemPowerStatus(out EtatBatterie etat);

    /// <summary>Ni sans réseau, ni en économie d'énergie, ni batterie presque vide.</summary>
    private static bool Moment()
    {
        if (!NetworkInterface.GetIsNetworkAvailable()) return false;
        try { return !GetSystemPowerStatus(out var b) || (b.Economie == 0 && (b.Secteur != 0 || b.Niveau is >= 15)); }
        catch (Exception e) when (e is DllNotFoundException or EntryPointNotFoundException) { return true; }
    }

    private static readonly Dictionary<string, DateTime> vaines = new();

    /// <summary>Une lecture d'une page préparée : ce qui est encore frais ne se redemande pas.</summary>
    public static async Task<object?> Preparer(string adresse, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null)
    {
        if (Cle(adresse, id, source, filtres, dans) is not { } cle) return null;
        var gardee = await Relire(cle);
        if (gardee is not null && gardee.LueA >= dernierEnvoi && DateTime.UtcNow - gardee.LueA < TimeSpan.FromMinutes(15)) return gardee.Valeur;
        // Une réponse que le serveur réserve (« no-store ») ou refuse ne se garde pas : la redemander à chaque page ne servirait à rien.
        if (vaines.TryGetValue(cle, out var vaine) && vaine >= dernierEnvoi && DateTime.UtcNow - vaine < TimeSpan.FromMinutes(15)) return gardee?.Valeur;
        if (interrompu) return gardee?.Valeur;
        await Calme();
        if (!Moment()) { interrompu = true; return gardee?.Valeur; }
        var partie = epoque;
        var prive = false;
        try
        {
            var lue = await Serveur.Appel(adresse, id: id, source: source, filtres: filtres, dans: dans, prive: p => prive = p);
            // Réservée (« no-store »), vide ou introuvable : rien ne se garde, et ce qui l'était d'avant s'en va.
            if (prive || lue is null) { Oublier(cle); vaines[cle] = DateTime.UtcNow; } else Garder(cle, lue, partie);
            return lue;
        }
        catch (ErreurHumalis e)
        {
            if (Coupure(e)) interrompu = true; else { if (e.Statut is 401 or 403 or 404 or 410) Oublier(cle); vaines[cle] = DateTime.UtcNow; }
            return gardee?.Valeur;
        }
    }

    /// <summary>Les pages de « preparer », dans l'ordre : à l'ouverture, au retour du réseau, quand une variable dont elles dépendent change, et tous les quarts d'heure.</summary>
    public static async Task Demarrer(Func<Task>[] pages, Func<object?[]> reperes)
    {
        if (demarree) return;
        demarree = true;
        Menage();
        var reseau = 0;
        NetworkChange.NetworkAvailabilityChanged += (_, e) => { if (e.IsAvailable) reseau++; };
        var (vus, faiteA) = ("", DateTime.MinValue);
        while (true)
        {
            var lus = string.Join("\n", reperes().Select(V.T).Append(Session.IdCompte).Append(reseau.ToString()));
            if (Session.IdCompte is not null && (lus != vus || DateTime.UtcNow - faiteA > TimeSpan.FromMinutes(15)))
            {
                (vus, faiteA, interrompu) = (lus, DateTime.UtcNow, false);
                foreach (var page in pages)
                {
                    if (interrompu) break;
                    // Une page qui ne se prépare pas s'ouvrira comme d'habitude.
                    try { await page(); } catch (Exception) { }
                }
            }
            await Task.Delay(2000);
        }
    }
}
`;

/** Ce que « pages gardees » change dans Serveur.cs : l'adresse d'une lecture, une réponse privée, et l'envoi qui rend les lectures à vérifier. */
export function serveurCsAvecLectures(code: string): string {
  const changer = (texte: string, avant: string | RegExp, apres: (trouve: string) => string): string => {
    const neuf = texte.replace(avant, (t) => apres(t));
    if (neuf === texte) throw new Error(`Serveur.cs a changé : « ${String(avant).trim().slice(0, 60)} » n'y est plus (lectures gardées).`);
    return neuf;
  };
  let t = changer(code, /public static async Task<object\?> Appel\([^\n]*\)\n/, (l) => `${l.trimEnd().slice(0, -1)}, Action<bool>? prive = null, Action<string>? introuvable = null)\n`);
  t = changer(t, '                suivi?.Changer("introuvable");\n                return null;\n            }\n            if (code == 401', () => '                introuvable?.Invoke("");\n                suivi?.Changer("introuvable");\n                return null;\n            }\n            if (code == 401');
  t = changer(t, "            // Une réponse qu'aucune variable n'attend n'est pas lue", (l) => `            // « Cache-Control: no-store » : rien de cette réponse ne reste sur l'ordinateur.\n            prive?.Invoke(reponse.Headers.CacheControl?.NoStore == true);\n${l}`);
  t = changer(t, '    private static Uri Adresse(string adresse, string? id,', (l) => `    internal static string AdresseDeLecture(string adresse, string? id, Source? source, IEnumerable<(string cle, object? valeur)>? filtres) => Adresse(adresse, id, source, filtres).AbsoluteUri;\n\n${l}`);
  t = changer(t, '                return (reponse, await reponse.Content.ReadAsStringAsync(annulation.Token));', (l) => `                if (requete.Method != HttpMethod.Get && reponse.IsSuccessStatusCode) LecturesGardees.EnvoiReussi();\n                if ((int)reponse.StatusCode < 500) LecturesGardees.ServeurRevenu();\n${l}`);
  t = changer(t, 'if (suivi is null && !(horsLigne && e.SansReseau)) Messages.Afficher(e.Message, "erreur");', () => 'if (suivi is null && !(horsLigne && e.SansReseau) && !LecturesGardees.CoupureDite(e)) Messages.Afficher(e.Message, "erreur");');
  // Une personne déjà connue voit ses pages tout de suite ; la réponse du serveur compte dès qu'elle arrive.
  return changer(t, 'Task.Delay(TimeSpan.FromSeconds(3))', () => 'Task.Delay(1)');
}

/** Preparations.cs : les pages de « preparer », sans écran, sur des copies des variables. */
export function preparationsCs(application: Application, espace: string, lire: (nom: string) => string | undefined, ecrire: (e: Ecrivain, actions: Action[], page: string) => void): string {
  const e = new Ecrivain();
  const pages = application.preparations ?? [];
  const partages = new Set(application.partages.map((p) => p.nom));
  const reperes = [...new Set(pages.flatMap((p) => p.actions.flatMap((a) => (a.type === 'locale' && a.valeur.type === 'variable' && ['texte', 'nombre', 'booleen'].includes(a.typeValeur.genre) ? [a.valeur.nom] : []))))].filter((nom) => partages.has(nom));
  e.ligne('// Produit par Humalis : les pages préparées d’avance, sans écran (« preparer »).');
  for (const u of ['System', 'System.Collections.Generic', 'System.Linq', 'System.Threading.Tasks', 'Humalis']) e.ligne(`using ${u};`);
  e.ligne();
  e.ligne(`namespace ${espace};`);
  e.ligne();
  e.ligne('public static class Preparations');
  e.ligne('{');
  e.indenter(() => {
    e.ligne(`public static readonly Func<Task>[] Pages = { ${pages.map((_, i) => `Page${i + 1}`).join(', ')} };`);
    e.ligne(`public static object?[] Reperes() => new object?[] { ${reperes.map((nom) => lire(nom)).join(', ')} };`);
    pages.forEach((p, i) => {
      e.ligne();
      e.ligne(`/// <summary>« ${p.page.replace(/[<&>]/g, ' ')} »</summary>`);
      e.ligne(`private static async Task Page${i + 1}()`);
      e.ligne('{');
      e.indenter(() => { ecrire(e, p.actions, p.page); });
      e.ligne('}');
    });
  });
  e.ligne('}');
  return e.texte();
}
