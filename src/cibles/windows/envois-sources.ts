/**
 * « … hors ligne » vers une source, sur Windows : la file, chiffrée et rangée par compte, et ce que chaque envoi a changé à
 * l'écran (src/ri/envois-gardes.ts). Les retouches suivent src/cibles/commun/retouches-js.ts.
 */
import type { Application, FormeGardee } from '../../ri/types.js';
import { JOURS_ENVOIS_GARDES } from '../envois-gardes.js';
import { MORCEAU_INTERDIT, motifDAdresse } from '../commun/adresses.js';

const chaine = (t: string): string => JSON.stringify(t);
export const formeCs = (f: FormeGardee): string => (Array.isArray(f) ? `new FormeHumalis(${chaine(f[0])}, true)` : `new FormeHumalis(${chaine(f)})`);

export const envoisSourcesCs = (application: Application, sourceCs: (nom: string) => string): string => `// Produit par Humalis : les envois « hors ligne » vers une source, gardés avec ce qu'ils ont changé à l'écran.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.NetworkInformation;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>La forme d'une réponse : une fiche d'une donnée, ou la liste de ces fiches.</summary>
public sealed record FormeHumalis(string Sorte, bool Liste = false)
{
    /// <summary>Les champs de chaque donnée qui contiennent d'autres fiches.</summary>
    public static readonly Dictionary<string, Dictionary<string, FormeHumalis>> Champs = new()
    {${Object.entries(application.envoisGardes!.formes).filter(([, c]) => Object.keys(c).length).map(([nom, c]) => `\n        [${chaine(nom)}] = new() { ${Object.entries(c).map(([n, f]) => `[${chaine(n)}] = ${formeCs(f)}`).join(', ')} },`).join('')}
    };
    /// <summary>Les seules adresses qui partent de la file, « * » étant un morceau : une file retouchée ne peut rien envoyer d'autre.</summary>
    public static readonly (Source source, string methode, string adresse)[] Permis =
    {${application.envoisGardes!.permis.map((p) => `\n        (${sourceCs(p.source)}, ${chaine(p.methode)}, ${chaine(`\\A${motifDAdresse(p.adresse)}\\z`)}),`).join('')}
    };
    public const string Interdit = ${chaine(MORCEAU_INTERDIT.replace('$', '\\z'))};
}
${ENVOIS_SOURCES}`;

const ENVOIS_SOURCES = String.raw`
/// <summary>Une lecture : la forme de sa réponse, et les variables qu'elle remplit.</summary>
public sealed record PoseHumalis(FormeHumalis Forme, params (string repere, string[] chemin)[] Variables);

/// <summary>L'écran d'avant, pour les variables qu'un événement change.</summary>
public sealed class PhotoHumalis
{
    private readonly Dictionary<string, object?> gardees = new();
    public object? this[string repere] => gardees.GetValueOrDefault(repere);
    public void Prendre(string repere, object? valeur) => gardees[repere] = valeur is null ? null : V.LireJson(V.EnJson(valeur));
}

/// <summary>
/// Ce qu'un envoi a changé à l'écran. « t », « id », « c » : une fiche connue ; « r » : retirée ; « k », « n », « c » : une fiche sans
/// identifiant dans la réponse « k » ; « a », « fin » : une fiche ajoutée ; « e » : une liste de fiches sans identifiant, entière.
/// </summary>
public static class RetouchesHumalis
{
    private static string? Identifiant(object? v) => v is Fiche f && f.GetValueOrDefault("id") is { } id && V.T(id) is { Length: > 0 } ? (id is double n ? V.TexteNombreJs(n) : V.T(id)) : null;
    private static bool Pareils(object? a, object? b) => ReferenceEquals(a, b) || V.EnJson(a) == V.EnJson(b);

    /// <summary>Aucune de ces fiches n'a d'identifiant : rien ne dit laquelle a changé, la liste se garde entière.</summary>
    private static bool SansIdentifiants(object? v) => v is Liste { Count: > 0 } l && l.All(x => Identifiant(x) is null);

    public static List<Fiche> Differences(FormeHumalis forme, object? avant, object? apres, (string cle, string[] chemin)? lecture)
    {
        var trouvees = new List<Fiche>();
        void Comparer(FormeHumalis f, object? a, object? b, string[]? chemin)
        {
            if (f.Liste)
            {
                if (a is not Liste la || b is not Liste lb) return;
                if (SansIdentifiants(la))
                {
                    if (chemin is not null && lecture is { } lu && !Pareils(la, lb)) trouvees.Add(V.FicheDe(("k", lu.cle), ("n", new Liste(chemin)), ("e", lb)));
                    return;
                }
                var anciennes = new Dictionary<string, object?>();
                var ordre = new List<string>();
                foreach (var x in la) if (Identifiant(x) is { } id) { if (!anciennes.ContainsKey(id)) ordre.Add(id); anciennes[id] = x; }
                var presentes = lb.Select(Identifiant).Where(id => id is not null).ToHashSet();
                var vue = false;
                foreach (var x in lb)
                {
                    if (Identifiant(x) is { } id && anciennes.TryGetValue(id, out var ancienne)) { vue = true; Comparer(new FormeHumalis(f.Sorte), ancienne, x, null); }
                    else if (chemin is not null && lecture is { } lue && x is Fiche && !la.Any(y => Pareils(x, y))) trouvees.Add(V.FicheDe(("k", lue.cle), ("n", new Liste(chemin)), ("a", x), ("fin", vue || la.Count == 0)));
                }
                foreach (var id in ordre) if (!presentes.Contains(id)) trouvees.Add(V.FicheDe(("t", f.Sorte), ("id", id), ("r", true)));
                return;
            }
            if (a is not Fiche fa || b is not Fiche fb) return;
            var champs = new Fiche();
            foreach (var (nom, valeur) in fb)
            {
                var deja = fa.GetValueOrDefault(nom);
                if (FormeHumalis.Champs.GetValueOrDefault(f.Sorte)?.GetValueOrDefault(nom) is { } dedans && deja is not null && valeur is not null && !SansIdentifiants(deja)) Comparer(dedans, deja, valeur, chemin?.Append(nom).ToArray());
                else if (!Pareils(deja, valeur)) champs[nom] = valeur;
            }
            if (champs.Count == 0) return;
            if (Identifiant(fb) is { } connu) trouvees.Add(V.FicheDe(("t", f.Sorte), ("id", connu), ("c", champs)));
            else if (chemin is not null && lecture is { } lue) trouvees.Add(V.FicheDe(("k", lue.cle), ("n", new Liste(chemin)), ("c", champs)));
        }
        Comparer(forme, avant, apres, lecture?.chemin);
        return trouvees;
    }

    private static Fiche Meler(Fiche v, object? c)
    {
        var neuve = new Fiche(v);
        if (c is Fiche champs) foreach (var (nom, x) in champs) neuve[nom] = x;
        return neuve;
    }

    /// <summary>La réponse « cle » avec les retouches, dans l'ordre. Elle-même ne change pas.</summary>
    public static object? Poser(FormeHumalis forme, object? valeur, string cle, IEnumerable<Fiche> retouches)
    {
        static object? Passer(FormeHumalis f, object? v, Fiche r)
        {
            var (t, id) = (r.GetValueOrDefault("t") as string, r.GetValueOrDefault("id") as string);
            if (f.Liste) return v is not Liste l ? v : new Liste(l.Where(x => !(r.GetValueOrDefault("r") is true && f.Sorte == t && Identifiant(x) == id)).Select(x => Passer(new FormeHumalis(f.Sorte), x, r)));
            if (v is not Fiche fiche) return v;
            var neuve = Meler(fiche, f.Sorte == t && Identifiant(fiche) == id ? r.GetValueOrDefault("c") : null);
            foreach (var (nom, dedans) in FormeHumalis.Champs.GetValueOrDefault(f.Sorte) ?? new()) if (neuve.GetValueOrDefault(nom) is { } lu) neuve[nom] = Passer(dedans, lu, r);
            return neuve;
        }
        static object? AuBout(object? v, string[] chemin, Fiche r)
        {
            if (chemin.Length > 0)
            {
                if (v is not Fiche f || f.GetValueOrDefault(chemin[0]) is not { } lu) return v;
                var neuve = Meler(f, null);
                neuve[chemin[0]] = AuBout(lu, chemin[1..], r);
                return neuve;
            }
            if (r.GetValueOrDefault("c") is Fiche c) return v is Fiche fiche ? Meler(fiche, c) : v;
            if (r.GetValueOrDefault("e") is Liste e) return v is Liste ? e : v;
            if (r.GetValueOrDefault("a") is not Fiche a || v is not Liste l || l.Any(x => Pareils(x, a) || (Identifiant(a) is { } id && Identifiant(x) == id))) return v;
            return r.GetValueOrDefault("fin") is true ? new Liste(l.Append(a)) : new Liste(l.Prepend(a));
        }
        foreach (var r in retouches)
        {
            if (r.GetValueOrDefault("k") is not string k) valeur = Passer(forme, valeur, r);
            else if (k == cle) valeur = AuBout(valeur, V.L(r.GetValueOrDefault("n")).Select(V.T).ToArray(), r);
        }
        return valeur;
    }
}

/// <summary>Une page qui sait relire ce qu'elle montre, après un refus.</summary>
public interface ILecturesSuivies { Task RelireApresRefus(); }

public static class EnvoisDesSources
{
    /// <summary>Ce qui est arrivé à un envoi : parti, coupé, à refaire (le serveur a répondu qu'il ne pouvait pas), ou refusé.</summary>
    public enum Sorte { Parti, Coupure, Attend, Refus }
    public sealed record Issue(Sorte Quoi, string Raison = "", bool Compte = false, ErreurHumalis? Erreur = null);

    private const string CleDuCoffre = "humalis.envois-sources";
    private static readonly TimeSpan Duree = TimeSpan.FromDays(${JOURS_ENVOIS_GARDES});
    private const int EssaisMax = 8;
    private static string Attendra => "Pas de réseau : ce sera envoyé dès que la connexion revient.";
    /// <summary>Le serveur ne répond déjà plus, d'après les lectures des pages (LecturesGardees).</summary>
    public static Func<bool> Muet { get; set; } = () => false;
    private static readonly double[] Attentes = { 5, 15, 30, 60, 300 };

    /// <summary>La réponse qui a rempli chaque variable : une fiche sans identifiant se retrouve par elle.</summary>
    private static readonly Dictionary<string, (string cle, string[] chemin)> lectures = new();
    /// <summary>Ce que l'ordinateur garde par compte : « file », ce qui attend ; « parties », les retouches envoyées, pour les réponses lues avant elles.</summary>
    private static readonly Dictionary<string, Fiche> connus = new();
    private static Task<(Dictionary<string, Issue> issues, bool coupe)>? depart;
    private static bool relance, branche;
    private static int echecs;
    /// <summary>Une relecture après un refus : elle écrit même dans une variable qu'un événement a redemandée depuis.</summary>
    public static bool Relecture { get; private set; }
    private static readonly List<WeakReference<ILecturesSuivies>> pages = new();

    private static string Compte => Session.IdCompte ?? "";
    private static double Maintenant => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    // ─── Un fichier par compte, chiffré et scellé avec son nom : ni lisible, ni retouchable, ni donné à un autre compte ───

    private static string Fichier(string compte) => Path.Combine(Memoire.Dossier, "envois", Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(compte))));
    private static byte[]? CleDuFichier(bool creer)
    {
        if (Coffre.Lire(CleDuCoffre) is { Length: > 0 } gardee) return Convert.FromBase64String(gardee);
        if (!creer) return null;
        var neuve = RandomNumberGenerator.GetBytes(32);
        Coffre.Ecrire(CleDuCoffre, Convert.ToBase64String(neuve));
        return neuve;
    }
    private static Fiche Registre(string compte)
    {
        if (connus.TryGetValue(compte, out var connu)) return connu;
        var lu = new Fiche();
        try
        {
            var chemin = Fichier(compte);
            if (File.Exists(chemin) && CleDuFichier(false) is { } secrete)
            {
                var octets = File.ReadAllBytes(chemin);
                var clair = new byte[octets.Length - 28];
                using var aes = new AesGcm(secrete, 16);
                aes.Decrypt(octets.AsSpan(0, 12), octets.AsSpan(28), octets.AsSpan(12, 16), clair, Encoding.UTF8.GetBytes(Path.GetFileName(chemin)));
                lu = V.LireJson(Encoding.UTF8.GetString(clair)) as Fiche ?? lu;
            }
        }
        catch (Exception) { }
        // Écrit pendant que l'heure de l'ordinateur avançait : l'envoi date d'aujourd'hui, et n'attend pas plus que la plus longue pause.
        var maintenant = Maintenant;
        foreach (var e in V.L(lu.GetValueOrDefault("file")).OfType<Fiche>())
        {
            e["cree"] = Math.Min(V.N(e.GetValueOrDefault("cree")), maintenant);
            if (V.N(e.GetValueOrDefault("pasAvant")) > maintenant + 1000 * Attentes[^1]) e["pasAvant"] = 0.0;
        }
        lu["parties"] = new Liste(V.L(lu.GetValueOrDefault("parties")).Where(p => V.N(V.Champ(p, "quand")) <= maintenant));
        return connus[compte] = lu;
    }
    /// <summary>Les comptes supprimés d'ici : un envoi encore en route ne fait rien revenir sur l'ordinateur.</summary>
    private static readonly HashSet<string> supprimes = new();
    private static bool Ranger(string compte, IEnumerable<Fiche> file, IEnumerable<object?> parties)
    {
        if (supprimes.Contains(compte)) return false;
        var registre = V.FicheDe(("file", new Liste(file)), ("parties", new Liste(parties)));
        connus[compte] = registre;
        try
        {
            var chemin = Fichier(compte);
            if (V.L(registre["file"]).Count == 0 && V.L(registre["parties"]).Count == 0) { File.Delete(chemin); return true; }
            Directory.CreateDirectory(Path.GetDirectoryName(chemin)!);
            var clair = Encoding.UTF8.GetBytes(V.EnJson(registre));
            var octets = new byte[clair.Length + 28];
            RandomNumberGenerator.Fill(octets.AsSpan(0, 12));
            using var aes = new AesGcm(CleDuFichier(true)!, 16);
            aes.Encrypt(octets.AsSpan(0, 12), clair, octets.AsSpan(28), octets.AsSpan(12, 16), Encoding.UTF8.GetBytes(Path.GetFileName(chemin)));
            File.WriteAllBytes(chemin + ".neuf", octets);
            File.Move(chemin + ".neuf", chemin, true);
            return true;
        }
        catch (Exception) { return false; }
    }
    private static List<Fiche> LaFile(string compte) => V.L(Registre(compte).GetValueOrDefault("file")).OfType<Fiche>().ToList();
    private static Liste Parties(string compte) => V.L(Registre(compte).GetValueOrDefault("parties"));

    /// <summary>Au lancement : le retour du réseau et une personne reconnue vident la file.</summary>
    public static async Task Demarrer()
    {
        if (branche) return;
        branche = true;
        // Le contenu d'un compte ne reste pas en mémoire après lui.
        Session.SessionFermee += () => { lectures.Clear(); connus.Clear(); };
        // Le compte n'existe plus : ce qui attendait en son nom ne partira jamais.
        Session.QuandCompteSupprime.Add(compte => { Ranger(compte, new List<Fiche>(), new List<object?>()); supprimes.Add(compte); return Task.CompletedTask; });
        var revenu = 0;
        NetworkChange.NetworkAvailabilityChanged += (_, e) => { if (e.IsAvailable) revenu++; };
        var (qui, reseau) = ("", -1);
        while (true)
        {
            if ((Compte, revenu) != (qui, reseau))
            {
                (qui, reseau) = (Compte, revenu);
                await Reessayer();
            }
            await Task.Delay(1000);
        }
    }
    public static async Task Reessayer() { echecs = 0; await Vider(); }

    private static Source? Permis(Fiche e)
    {
        var adresse = V.T(e.GetValueOrDefault("adresse"));
        if (System.Text.RegularExpressions.Regex.IsMatch(adresse.Split('?')[0], FormeHumalis.Interdit)) return null;
        foreach (var p in FormeHumalis.Permis)
            if (p.source.Nom == V.T(e.GetValueOrDefault("source")) && p.methode == V.T(e.GetValueOrDefault("methode")) && System.Text.RegularExpressions.Regex.IsMatch(adresse, p.adresse)) return p.source;
        return null;
    }

    private static void PlusTard()
    {
        if (relance) return;
        relance = true;
        var attente = Attentes[Math.Min(echecs, Attentes.Length - 1)];
        UI.Lancer(async () => { await Task.Delay(TimeSpan.FromSeconds(attente)); relance = false; await Vider(); });
    }

    /// <summary>Dans l'ordre, pour la personne connectée. « neuf » : l'envoi que son événement attend ; un refus lui revient au lieu d'un message.</summary>
    private static async Task<(Dictionary<string, Issue> issues, bool coupe)> Vider(string? neuf = null)
    {
        if (depart is { } enCours) return await enCours;
        var tache = ViderMaintenant(neuf);
        // Finie tout de suite (rien n'attend) : elle ne bloque pas la suivante.
        depart = tache.IsCompleted ? null : tache;
        try { return await tache; } finally { if (ReferenceEquals(depart, tache)) depart = null; }
    }
    private static async Task<(Dictionary<string, Issue> issues, bool coupe)> ViderMaintenant(string? neuf)
    {
        var ici = Compte;
        var issues = new Dictionary<string, Issue>();
        while (Compte == ici)
        {
            var toute = LaFile(ici);
            var frais = toute.Where(e => Maintenant - V.N(e.GetValueOrDefault("cree")) < Duree.TotalMilliseconds).ToList();
            if (frais.Count < toute.Count) Messages.Afficher("Des envois trop anciens ont été effacés.", "avertissement", persistant: true);
            var bons = frais.Where(e => Permis(e) is not null).ToList();
            if (bons.Count < toute.Count) Ranger(ici, bons, Parties(ici));
            if (bons.Count == 0) break;
            var (e, source) = (bons[0], Permis(bons[0])!);
            // Le serveur a répondu qu'il ne pouvait pas : on lui laisse le temps, et les lectures continuent.
            var pause = V.N(e.GetValueOrDefault("pasAvant")) - Maintenant;
            if (pause > 0 && pause <= 1000 * Attentes[^1]) { PlusTard(); break; }
            // Une source à session n'envoie rien sans la personne qui a fait le geste.
            if (source.Session && ici.Length == 0) break;
            var numero = V.T(e["numero"]);
            var issue = await Serveur.TenterEnvoi(e, source);
            issues[numero] = issue;
            if (issue.Quoi == Sorte.Coupure) { echecs++; PlusTard(); return (issues, true); }
            var restants = LaFile(ici);
            if (restants.All(x => V.T(x["numero"]) != numero)) continue;
            var essais = V.N(e.GetValueOrDefault("essais")) + (issue.Compte ? 1 : 0);
            if (issue.Quoi == Sorte.Attend && numero != neuf && essais < EssaisMax)
            {
                var plusTard = Maintenant + 1000 * Attentes[Math.Min((int)essais, Attentes.Length - 1)];
                Ranger(ici, restants.Select(x => V.T(x["numero"]) == numero ? new Fiche(x) { ["essais"] = essais, ["pasAvant"] = plusTard } : x), Parties(ici));
                echecs++;
                PlusTard();
                return (issues, false);
            }
            echecs = 0;
            var parties = Parties(ici).Where(p => Maintenant - V.N(V.Champ(p, "quand")) < Duree.TotalMilliseconds);
            if (issue.Quoi == Sorte.Parti) parties = parties.Append(V.FicheDe(("source", source.Nom), ("quand", Maintenant), ("retouches", e.GetValueOrDefault("retouches"))));
            Ranger(ici, restants.Where(x => V.T(x["numero"]) != numero), parties.TakeLast(100).ToList());
            if (issue.Quoi != Sorte.Parti)
            {
                if (numero != neuf) Messages.Afficher("Un envoi gardé a été refusé : " + issue.Raison, "erreur");
                RelireLesPages();
            }
        }
        return (issues, false);
    }

    /// <summary>« … hors ligne » : l'envoi est d'abord gardé, puis tenté. Il lève sa raison si le serveur le refuse.</summary>
    public static async Task Envoyer(Source source, string methode, string adresse, Fiche? envoi = null, string? id = null, params (FormeHumalis forme, string repere, object? avant, object? apres)[] ecran)
    {
        try
        {
            var (sure, ici) = (AdresseHumalis.Sure(adresse, id).TrimStart('/'), Compte);
            if (source.Session && ici.Length == 0) throw new ErreurHumalis("Connectez-vous pour continuer.");
            var retouches = ecran.SelectMany(x => RetouchesHumalis.Differences(x.forme, x.avant, x.apres, lectures.TryGetValue(x.repere, out var lue) ? lue : null));
            var numero = Guid.NewGuid().ToString();
            var attendaient = LaFile(ici);
            // Une copie : ce que la page change ensuite n'est pas dans cet envoi.
            var neuf = (Fiche)V.LireJson(V.EnJson(V.FicheDe(("numero", numero), ("source", source.Nom), ("methode", methode), ("adresse", sure), ("corps", envoi), ("retouches", new Liste(retouches)), ("cree", Maintenant))))!;
            if (!Ranger(ici, attendaient.Append(neuf), Parties(ici)))
            {
                connus.Remove(ici);
                throw new ErreurHumalis("Cet envoi n'a pas pu être gardé sur cet appareil.");
            }
            // D'autres attendent déjà, ou le serveur se tait depuis un moment : la suite de l'événement n'attend pas.
            if (attendaient.Count > 0 || Muet())
            {
                if (attendaient.Count == 0) Messages.Afficher(Attendra, "info");
                UI.Lancer(async () => await Vider());
                return;
            }
            while (depart is { } enCours) await enCours;
            var issue = (await Vider(numero)).issues.GetValueOrDefault(numero);
            if (issue is null || issue.Quoi == Sorte.Parti) return;
            if (issue.Quoi == Sorte.Refus) throw issue.Erreur ?? new ErreurHumalis(issue.Raison);
            if (issue.Quoi == Sorte.Attend && LaFile(ici).All(x => V.T(x["numero"]) != numero)) throw new ErreurHumalis(issue.Raison);
            Messages.Afficher(Attendra, "info");
        }
        catch (ErreurHumalis)
        {
            RelireLesPages();
            throw;
        }
    }
    public static async Task<bool> EnvoyerReussi(Source source, string methode, string adresse, Fiche? envoi = null, string? id = null, params (FormeHumalis forme, string repere, object? avant, object? apres)[] ecran)
    {
        try { await Envoyer(source, methode, adresse, envoi, id, ecran); return true; }
        catch (ErreurHumalis e) { Messages.Afficher(e.Message, "erreur"); return false; }
    }

    /// <summary>Avant une lecture d'une source : ce qui attend part d'abord, sinon l'ancienne valeur reviendrait un instant à l'écran.</summary>
    public static async Task AvantDeLire(Source? source)
    {
        if (source is null || LaFile(Compte).All(e => V.T(e.GetValueOrDefault("source")) != source.Nom)) return;
        if ((await Vider()).coupe) throw new ErreurHumalis("Pas de connexion au serveur. Vérifiez le réseau, puis réessayez.", sansReseau: true);
    }

    /// <summary>La réponse telle que l'écran doit la montrer. « lueA » : quand elle a été demandée ; ce qui est parti après, elle ne le connaît pas.</summary>
    public static object? Retoucher(object? valeur, PoseHumalis? pose, string cle, Source? source, DateTime lueA)
    {
        if (pose is null || source is null || valeur is null) return valeur;
        foreach (var (repere, chemin) in pose.Variables) lectures[repere] = (cle, chemin);
        var (ici, depuis) = (Compte, (double)new DateTimeOffset(DateTime.SpecifyKind(lueA, DateTimeKind.Utc)).ToUnixTimeMilliseconds());
        var partis = Parties(ici).Where(p => V.T(V.Champ(p, "source")) == source.Nom && V.N(V.Champ(p, "quand")) >= depuis && V.N(V.Champ(p, "quand")) <= Maintenant).SelectMany(p => V.L(V.Champ(p, "retouches")));
        var attendent = LaFile(ici).Where(e => V.T(e.GetValueOrDefault("source")) == source.Nom).SelectMany(e => V.L(e.GetValueOrDefault("retouches")));
        var retouches = partis.Concat(attendent).OfType<Fiche>().ToList();
        return retouches.Count == 0 ? valeur : RetouchesHumalis.Poser(pose.Forme, valeur, cle, retouches);
    }

    public static void Suivre(ILecturesSuivies page)
    {
        pages.RemoveAll(p => !p.TryGetTarget(out var la) || ReferenceEquals(la, page));
        pages.Add(new WeakReference<ILecturesSuivies>(page));
    }
    /// <summary>Un refus : l'écran montrait ce que le serveur n'a pas voulu.</summary>
    private static void RelireLesPages() => UI.Lancer(async () =>
    {
        foreach (var p in pages.ToArray()) if (p.TryGetTarget(out var page)) { Relecture = true; try { await page.RelireApresRefus(); } finally { Relecture = false; } }
    });
}
`;

const changer = (texte: string, avant: string | RegExp, apres: string | ((trouve: string) => string), ou: string): string => {
  const neuf = texte.replaceAll(avant instanceof RegExp ? new RegExp(avant.source, 'g') : avant, (t: string) => (typeof apres === 'string' ? apres : apres(t)));
  if (neuf === texte) throw new Error(`${ou} a changé : « ${String(avant).trim().slice(0, 70)} » n'y est plus (envois gardés).`);
  return neuf;
};

/** Serveur.cs : l'envoi gardé, classé sans rien demander à la personne ; une lecture passe après ce qui attend, et porte ses retouches. */
export function serveurCsAvecEnvois(code: string): string {
  const c = (t: string, a: string | RegExp, b: string | ((l: string) => string)) => changer(t, a, b, 'Serveur.cs');
  let t = c(code, /public static async Task<object\?> Appel\([^\n]*\)\n/, (l) => `${l.trimEnd().slice(0, -1)}, PoseHumalis? pose = null)\n`);
  t = c(t, /public static async Task<\(bool ok, object\? valeur\)> Lire\([^\n]*\)\n/, (l) => `${l.trimEnd().slice(0, -1)}, PoseHumalis? pose = null)\n`);
  // Avec « et rend un son », la même lecture porte un paramètre de plus.
  t = c(t, /await Appel\(adresse, null, envoi, id, source, filtres, dans, (?:rend, )?suivi\);/, (l) => l.replace(');', ', pose: pose);'));
  t = c(t, "            // Une valeur hors de ses limites n'est pas envoyée : la raison s'affiche comme un refus du serveur.\n", (l) => `            if (verbe == "GET") await EnvoisDesSources.AvantDeLire(source);\n            var demandeeA = DateTime.UtcNow;\n${l}`);
  t = c(t, 'return source?.Noms is { } noms ? noms.Recus(recue) : recue;', 'return EnvoisDesSources.Retoucher(source?.Noms is { } noms ? noms.Recus(recue) : recue, pose, uri.AbsoluteUri + dans, source, demandeeA);');
  return c(t, '    /// <summary>Une coupure ne prouve pas que la session est ouverte.</summary>\n', String.raw`    /// <summary>Un envoi de la file : parti, refusé, ou à refaire.</summary>
    public static async Task<EnvoisDesSources.Issue> TenterEnvoi(Fiche e, Source source)
    {
        try
        {
            var uri = Adresse(V.T(e.GetValueOrDefault("adresse")), null, source, null);
            var (reponse, corps) = await Lancer(() =>
            {
                var r = Requete(uri, V.T(e.GetValueOrDefault("methode")), e.GetValueOrDefault("corps") as Fiche, source);
                r.Headers.TryAddWithoutValidation("Idempotency-Key", V.T(e.GetValueOrDefault("numero")));
                return r;
            }, source);
            var code = (int)reponse.StatusCode;
            if (code is >= 200 and < 300) return new(PageDePortail.Est(corps) ? EnvoisDesSources.Sorte.Coupure : EnvoisDesSources.Sorte.Parti);
            var dit = V.T(Suivre(V.LireJson(corps), source.ErreurDans));
            // Le relais répond à la place du serveur : il n'est pas là. Un 503 avec une phrase vient bien de lui.
            if (code is 502 or 504 or >= 520 and <= 530 || (code == 503 && dit.Length == 0)) return new(EnvoisDesSources.Sorte.Coupure);
            var erreur = await RefusDe(corps, code, source);
            return code switch
            {
                401 or 429 or 503 => new(EnvoisDesSources.Sorte.Attend, erreur.Message),
                409 or >= 500 => new(EnvoisDesSources.Sorte.Attend, erreur.Message, Compte: true),
                _ => new(EnvoisDesSources.Sorte.Refus, erreur.Message, Erreur: erreur),
            };
        }
        // La session est ouverte, et l'API refuse autre chose : c'est son dernier mot.
        catch (ErreurHumalis x) { return x.SansReseau || (x.Statut is null && x.Message == PasDeReponse) ? new(EnvoisDesSources.Sorte.Coupure) : new(EnvoisDesSources.Sorte.Refus, x.Message, Erreur: x); }
        // La session s'est fermée pendant l'envoi : il attend cette personne.
        catch (OperationCanceledException) { return new(EnvoisDesSources.Sorte.Coupure); }
    }

    /// <summary>Une coupure ne prouve pas que la session est ouverte.</summary>
`);
}

/** Dans un chargement : ses lectures, prêtes à se refaire. */
export const LECTURES_FAITES_CS = `        /// <summary>Chaque lecture de ce chargement, à refaire quand un envoi « hors ligne » est refusé, ou au retour du serveur : ce qui était montré n'est pas la vérité.</summary>
        private readonly List<Func<Task>> faites = new();
        public async Task RelireApresRefus()
        {
            foreach (var une in faites.ToArray()) await une();
            await Rejouer();
        }
        private void Retenir(string genre, Func<Task<Retour>> refaire, string cle, Action<object?> poser) => faites.Add(async () =>
        {
            var partie = numero;
            var retour = await refaire();
            if (partie != numero || retour.Valeur is null) return;
            neuves.Add(cle);
            if (genre == "rejouer") change = true; else poser(retour.Valeur);
        });
`;

/** LecturesGardees.cs : la réponse gardée reste celle du serveur ; elle se montre avec les retouches, et l'envoi passe avant elle. */
export function lecturesCsAvecEnvois(code: string): string {
  const c = (t: string, a: string | RegExp, b: string | ((l: string) => string)) => changer(t, a, b, 'LecturesGardees.cs');
  let t = c(code, '    private static void Garder(string cle, object? valeur, int partie)\n', `    /// <summary>La même, telle que l'écran doit la montrer.</summary>
    private static async Task<Lue?> Relire(string cle, PoseHumalis? pose, Source? source) =>
        await Relire(cle) is { } lue ? new Lue(EnvoisDesSources.Retoucher(lue.Valeur, pose, cle, source, lue.LueA), lue.LueA) : null;

    private static void Garder(string cle, object? valeur, int partie, DateTime demandeeA)
`);
  t = c(t, '    static LecturesGardees() => Session.SessionFermee += ToutOublier;', '    static LecturesGardees()\n    {\n        Session.SessionFermee += ToutOublier;\n        EnvoisDesSources.Muet = () => Attendu;\n    }');
  t = c(t, 'var lue = new Lue(valeur, DateTime.UtcNow);', 'var lue = new Lue(valeur, demandeeA);');
  t = c(t, 'string? dans, EtatRequete? suivi)\n    {\n        var partie = epoque;', 'string? dans, EtatRequete? suivi, PoseHumalis? pose = null)\n    {\n        var partie = epoque;');
  t = c(t, '            var lue = await Serveur.Appel(adresse, id: id, source: source, filtres: filtres, dans: dans, suivi: suivi,', '            await EnvoisDesSources.AvantDeLire(source);\n            var demandeeA = DateTime.UtcNow;\n            var lue = await Serveur.Appel(adresse, id: id, source: source, filtres: filtres, dans: dans, suivi: suivi,');
  t = c(t, 'else Garder(cle, lue, partie); }\n            return new Retour(lue, null, introuvable);', 'else Garder(cle, lue, partie, demandeeA); }\n            return new Retour(EnvoisDesSources.Retoucher(lue, pose, cle ?? "", source, demandeeA), null, introuvable);');
  t = c(t, 'public static async Task<object?> Appel(string adresse, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null)', 'public static async Task<object?> Appel(string adresse, string? id = null, Source? source = null, IEnumerable<(string, object?)>? filtres = null, string? dans = null, EtatRequete? suivi = null, PoseHumalis? pose = null)');
  t = c(t, 'await Demander(cle, adresse, id, source, filtres, dans, suivi);', 'await Demander(cle, adresse, id, source, filtres, dans, suivi, pose);');
  t = c(t, '!Coupure(erreur) || await Relire(cle) is not { } gardee', '!Coupure(erreur) || await Relire(cle, pose, source) is not { } gardee');
  t = c(t, 'EtatRequete? suivi = null, bool horsLigne = false)\n', 'EtatRequete? suivi = null, bool horsLigne = false, PoseHumalis? pose = null)\n');
  t = c(t, 'return (true, await Appel(adresse, id, source, filtres, dans, suivi));', 'return (true, await Appel(adresse, id, source, filtres, dans, suivi, pose));');
  t = c(t, 'bool horsLigne = false, bool essai = false)', 'bool horsLigne = false, bool essai = false, PoseHumalis? pose = null)');
  t = c(t, 'var gardee = cle is null ? null : await Relire(cle);', `if (cle is not null && !rejeu) Retenir(genre, () => Demander(cle, adresse, id, source, filtres, dans, null, pose), cle, poser);
            var gardee = cle is null ? null : await Relire(cle, pose, source);`);
  t = c(t, 'recue = await Appel(adresse, id, source, filtres, dans, suivi);', 'recue = await Appel(adresse, id, source, filtres, dans, suivi, pose);');
  t = c(t, 'await LecturesGardees.Lire(adresse, id, source, filtres, dans, suivi, horsLigne);', 'await LecturesGardees.Lire(adresse, id, source, filtres, dans, suivi, horsLigne, pose);');
  // Les relectures derrière la page (la sonde, elle, ne montre rien).
  t = c(t, '() => Demander(cle, adresse, id, source, filtres, dans, null)', '() => Demander(cle, adresse, id, source, filtres, dans, null, pose)');
  t = c(t, 'var demande = Demander(cle, adresse, id, source, filtres, dans, null);', 'var demande = Demander(cle, adresse, id, source, filtres, dans, null, pose);');
  t = c(t, '        await Calme();\n', '        await Calme();\n        // Ce qui attend part d\'abord.\n        try { await EnvoisDesSources.AvantDeLire(source); } catch (ErreurHumalis) { interrompu = true; return gardee?.Valeur; }\n        var demandeeA = DateTime.UtcNow;\n');
  t = c(t, 'else Garder(cle, lue, partie);\n            return lue;', 'else Garder(cle, lue, partie, demandeeA);\n            return lue;');
  // Après un refus, les lectures du chargement se refont.
  t = c(t, 'public sealed class Chargement\n', 'public sealed class Chargement : ILecturesSuivies\n');
  return c(t, '            neuves.Clear();\n            perdues.Clear();\n        }\n', `            neuves.Clear();
            perdues.Clear();
            faites.Clear();
            EnvoisDesSources.Suivre(this);
        }

${LECTURES_FAITES_CS}`);
}
