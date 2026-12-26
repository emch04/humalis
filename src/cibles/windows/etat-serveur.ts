/**
 * « pages gardees sur l'appareil », sur Windows : quand le serveur n'est plus atteint, l'application passe seule hors ligne, et relit
 * seule la page ouverte à son retour. La règle est celle de src/cibles/commun/etat-serveur-js.ts.
 */
import { parleHorsLigne, type PhrasesHorsLigne } from '../../ri/hors-ligne.js';
import { LECTURES_FAITES_CS } from './envois-sources.js';

const ETAT_SERVEUR_CS = String.raw`// Produit par Humalis : le serveur est-il joignable ?
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.NetworkInformation;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>Quand l'application est hors ligne, et quand la question se repose. Les heures sont en millisecondes.</summary>
public sealed class RegleHorsLigne
{
    private const long Groupe = 800, Fenetre = 30_000, Tenue = 5000;
    private const int Suite = 3;
    private static readonly long[] Poses = { 1000, 3000 }, Relances = { 5000, 15_000, 30_000 };
    private int posees;
    private long? change;

    public bool HorsLigne { get; private set; }
    /// <summary>Ce que l'écran en dit : il tient au moins cinq secondes.</summary>
    public bool Affiche { get; private set; }
    /// <summary>L'heure de la prochaine question ; rien quand tout va bien, ou pendant une question.</summary>
    public long? Prochaine { get; private set; }
    public List<long> Echecs { get; private set; } = new();
    public bool EnQuestion { get; private set; }

    public void Poser() => (EnQuestion, Prochaine) = (true, null);

    /// <summary>Un appel, ou la question, est resté sans réponse du serveur.</summary>
    public void Echec(long t, bool question = false)
    {
        if (question) EnQuestion = false;
        if (HorsLigne)
        {
            if (question) Prochaine = t + Relances[Math.Min(posees++, Relances.Length - 1)];
        }
        else
        {
            long? dernier = Echecs.Count > 0 ? Echecs[^1] : null;
            Echecs = Echecs.Where(e => t - e <= Fenetre).ToList();
            if (dernier is not { } d || t - d >= Groupe) Echecs.Add(t);
            if (Echecs.Count >= Suite) Couper(t);
            else if (question || (Prochaine is null && !EnQuestion)) Prochaine = t + Poses[Math.Min(posees++, Poses.Length - 1)];
        }
        Montrer(t);
    }

    private void Couper(long t)
    {
        HorsLigne = true;
        Echecs = new();
        posees = 1;
        if (!EnQuestion) Prochaine = t + Relances[0];
    }

    /// <summary>Le serveur a répondu, même par un refus. Vrai si quelque chose avait manqué.</summary>
    public bool Reussite(long t)
    {
        var revenu = HorsLigne || Echecs.Count > 0;
        (HorsLigne, Echecs, posees, Prochaine, EnQuestion) = (false, new(), 0, null, false);
        Montrer(t);
        return revenu;
    }

    /// <summary>Ce que dit le système : son « il y a du réseau » n'est pas une preuve, la question part.</summary>
    public void Reseau(bool present, long t)
    {
        if (present) { Demander(t); return; }
        if (!HorsLigne) Couper(t);
        Montrer(t);
    }

    public void Demander(long t)
    {
        if ((HorsLigne || Echecs.Count > 0) && !EnQuestion) Prochaine = t;
        Montrer(t);
    }

    public void Montrer(long t) { if (Affiche != HorsLigne && (change is not { } c || t - c >= Tenue)) (Affiche, change) = (HorsLigne, t); }

    /// <summary>Dans combien de temps l'affichage pourra suivre ; rien s'il est juste.</summary>
    public long? Retard(long t) => Affiche == HorsLigne ? null : Math.Max(0, (change ?? t) + Tenue - t);
}

/// <summary>Un serveur suivi : celui de l'application, ou une API avec la session du compte.</summary>
public sealed class EtatDuServeur
{
    private static readonly Dictionary<string, EtatDuServeur> suivis = new();
    private static readonly object verrou = new();
    private static bool ecoute, sansReseau;
    private static EtatDuServeur[] Tous { get { lock (verrou) return suivis.Values.ToArray(); } }
    public static bool HorsLigne => Tous.Any(s => s.regle.HorsLigne);
    public static bool Affiche => Tous.Any(s => s.regle.Affiche);
    /// <summary>La fenêtre est à l'écran : réduite, l'application ne demande rien.</summary>
    public static Func<bool> Devant { get; set; } = () => true;

    public static EtatDuServeur? De(Source? source)
    {
        if (source is not null && !source.Session) return null;
        EtatDuServeur neuf;
        lock (verrou)
        {
            if (suivis.TryGetValue(source?.Nom ?? "", out var deja)) return deja;
            suivis[source?.Nom ?? ""] = neuf = new EtatDuServeur(source);
        }
        Ecouter();
        if (sansReseau) { neuf.regle.Reseau(false, Maintenant); neuf.Planifier(); }
        return neuf;
    }

    private static long Maintenant => Environment.TickCount64;

    private static void Ecouter()
    {
        if (ecoute) return;
        ecoute = true;
        sansReseau = !NetworkInterface.GetIsNetworkAvailable();
        // L'événement arrive hors du fil de la fenêtre : un compteur le ramène ici.
        var fil = SynchronizationContext.Current;
        NetworkChange.NetworkAvailabilityChanged += (_, e) => { if (fil is null) Reseau(e.IsAvailable); else fil.Post(_ => Reseau(e.IsAvailable), null); };
    }

    public static void Reseau(bool present)
    {
        sansReseau = !present;
        foreach (var s in Tous)
        {
            var etait = s.regle.HorsLigne;
            s.regle.Reseau(present, Maintenant);
            if (!etait && s.regle.HorsLigne) s.Couper();
            s.Planifier();
        }
    }

    /// <summary>La personne revient sur la fenêtre : la question part sans attendre.</summary>
    public static void RevenueDevant() { foreach (var s in Tous) { s.regle.Demander(Maintenant); s.Planifier(); } }
    public static async Task InterrogerLesCoupes() { foreach (var s in Tous) if (s.regle.HorsLigne) await s.Interroger(); }
    private static ErreurHumalis SansReponse() => new("Pas de connexion au serveur. Vérifiez le réseau, puis réessayez.", sansReseau: true);

    private readonly Source? source;
    private readonly RegleHorsLigne regle = new();
    private CancellationTokenSource? minuteur;
    private Task<bool>? question;
    /// <summary>Les lectures en route (à abandonner si le serveur est hors ligne), et celles qui attendent de savoir.</summary>
    private readonly List<TaskCompletionSource> enRoute = new();
    private readonly List<TaskCompletionSource<bool>> attentes = new();
    private EtatDuServeur(Source? source) => this.source = source;

    public bool Coupe => regle.HorsLigne;

    /// <summary>Chaque appel dit s'il a eu une réponse. Une lecture attend le verdict au lieu d'insister : un petit trou ne se voit pas.</summary>
    public async Task<T> Suivre<T>(bool lecture, Func<Task<T>> faire, Func<T, bool> muet)
    {
        async Task<(T recu, bool manque)> Noter()
        {
            T recu;
            try { recu = await faire(); }
            catch (ErreurHumalis e) when (e.SansReseau) { Echec(); throw; }
            var manque = muet(recu);
            if (manque) Echec(); else Reussite();
            return (recu, manque);
        }
        if (!lecture) return (await Noter()).recu;
        for (var refaite = false; ; refaite = true)
        {
            if (regle.HorsLigne) throw SansReponse();
            try
            {
                var (recu, manque) = await OuAbandon(Noter);
                if (!manque) return recu;
                await Verdict();
                if (refaite) return recu;
            }
            catch (ErreurHumalis e) when (e.SansReseau)
            {
                await Verdict();
                if (refaite) throw;
            }
        }
    }

    private async Task<T> OuAbandon<T>(Func<Task<T>> faire)
    {
        var abandon = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        lock (enRoute) enRoute.Add(abandon);
        using var silence = new CancellationTokenSource();
        // Muette depuis deux secondes et demie : la question dit si le serveur est lent, ou absent.
        async Task Guetter() { try { await Task.Delay(2500, silence.Token); await Interroger(); } catch (OperationCanceledException) { } }
        UI.Lancer(Guetter);
        try
        {
            var travail = faire();
            if (await Task.WhenAny(travail, abandon.Task) == travail) return await travail;
            // Abandonnée : ce qu'elle dira plus tard ne compte plus.
            _ = travail.ContinueWith(t => _ = t.Exception, TaskScheduler.Default);
            throw SansReponse();
        }
        finally { silence.Cancel(); lock (enRoute) enRoute.Remove(abandon); }
    }

    /// <summary>Attend de savoir : rend la main si le serveur répond, lève « sans réseau » s'il est hors ligne.</summary>
    public async Task Verdict()
    {
        TaskCompletionSource<bool> attente;
        lock (regle)
        {
            if (regle.HorsLigne) throw SansReponse();
            if (regle.Echecs.Count == 0) return;
            attente = new(TaskCreationOptions.RunContinuationsAsynchronously);
            lock (attentes) attentes.Add(attente);
        }
        if (!await attente.Task) throw SansReponse();
    }

    private void Repondre(bool revenu)
    {
        TaskCompletionSource<bool>[] attendent;
        lock (attentes) { attendent = attentes.ToArray(); attentes.Clear(); }
        foreach (var a in attendent) a.TrySetResult(revenu);
    }

    private void Echec(bool question = false)
    {
        lock (regle)
        {
            var etait = regle.HorsLigne;
            regle.Echec(Maintenant, question);
            if (!etait && regle.HorsLigne) Couper();
        }
        Planifier();
    }

    private void Couper()
    {
        TaskCompletionSource[] routes;
        lock (enRoute) { routes = enRoute.ToArray(); enRoute.Clear(); }
        foreach (var r in routes) r.TrySetResult();
        Repondre(false);
    }

    private void Reussite()
    {
        Func<Task>[]? relire = null;
        lock (regle)
        {
            var etait = regle.HorsLigne;
            // Les pages à relire se choisissent maintenant : une page ouverte après lit déjà le serveur.
            if (regle.Reussite(Maintenant)) relire = etait ? LecturesGardees.PagesARelire() : Array.Empty<Func<Task>>();
        }
        if (relire is not null) UI.Lancer(async () =>
        {
            // Ce qui attend part d'abord, puis la page ouverte se relit, une fois.
            VIDER
            if (regle.HorsLigne) return;
            Repondre(true);
            foreach (var page in relire) await page();
        });
        Planifier();
    }

    /// <summary>Une petite question au serveur. N'importe quelle réponse de sa part suffit, même « connecte-toi ».</summary>
    public Task<bool> Interroger()
    {
        lock (regle)
        {
            if (regle.EnQuestion && question is { IsCompleted: false }) return question;
            regle.Poser();
            return question = Faire();
        }
        async Task<bool> Faire()
        {
            await Task.Yield();
            var repond = await Serveur.Repond(source);
            if (repond) Reussite(); else if (regle.EnQuestion) Echec(question: true);
            return repond;
        }
    }

    /// <summary>La prochaine question, et l'affichage qui suit quand il a assez duré.</summary>
    private void Planifier()
    {
        minuteur?.Cancel();
        minuteur = null;
        LecturesGardees.EtatChange();
        var t = Maintenant;
        var attentes = new[] { regle.Prochaine is { } p ? Math.Max(0, p - t) : (long?)null, regle.Retard(t) }.OfType<long>().ToArray();
        if (attentes.Length == 0) return;
        var jeton = (minuteur = new CancellationTokenSource()).Token;
        UI.Lancer(async () =>
        {
            try { await Task.Delay((int)attentes.Min(), jeton); } catch (OperationCanceledException) { return; }
            var ici = Maintenant;
            regle.Montrer(ici);
            if (regle.Prochaine is not { } prochaine || prochaine > ici) Planifier();
            // Rien derrière une fenêtre réduite : la question repart quand la personne revient.
            else if (Devant()) await Interroger();
            else LecturesGardees.EtatChange();
        });
    }
}
`;

const changer = (texte: string, avant: string, apres: string, ou: string): string => {
  if (!texte.includes(avant)) throw new Error(`${ou} a changé : « ${avant.trim().slice(0, 70)} » n'y est plus (état du serveur).`);
  return texte.replace(avant, () => apres);
};

const HORS_LIGNE_CS = `
/// <summary>« hors ligne » et « derniere lecture », tels que l'écran les montre.</summary>
public static class HorsLigneHumalis
{
    private const string Cle = "humalis:derniere-lecture";
    private static readonly Signal etat = new(false), lecture = new(Memoire.Lire(Cle) as string);
    public static bool Oui => etat.Lire() is true;
    /// <summary>À la minute, la même sur toutes les pages, et encore connue à la prochaine ouverture ; effacée avec la session.</summary>
    public static string? DerniereLecture => lecture.Lire() as string;

    internal static void Suivre() => etat.Ecrire(EtatDuServeur.Affiche);
    /// <summary>Une lecture partie avant la sortie peut répondre après elle : elle est à la personne d'avant, et ne se note plus.</summary>
    internal static int Session { get; private set; }
    internal static void Lue(int partie)
    {
        if (partie != Session) return;
        var instant = V.Maintenant();
        if (lecture.Valeur is string avant && string.CompareOrdinal(avant, 0, instant, 0, 16) == 0) return;
        lecture.Ecrire(instant);
        Memoire.Ecrire(Cle, instant);
    }
    internal static void Oublier()
    {
        Session++;
        lecture.Ecrire(null);
        Memoire.Ecrire(Cle, null);
    }
}
`;

export const etatServeurCs = (envois: boolean, phrases: PhrasesHorsLigne): string => (parleHorsLigne(phrases) ? ETAT_SERVEUR_CS + HORS_LIGNE_CS : ETAT_SERVEUR_CS).replace('            VIDER\n', () => (envois ? '            await EnvoisDesSources.Reessayer();\n' : ''));

/** Serveur.cs : chaque appel d'un serveur suivi passe par son état ; la question est la plus petite lecture qui existe. */
export function serveurCsAvecEtat(code: string, phrases: PhrasesHorsLigne): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'Serveur.cs');
  let t = c(code, '    private static async Task<(HttpResponseMessage reponse, string corps)> Lancer(Func<HttpRequestMessage> fabriquer, Source? source)\n    {\n', `    private static async Task<(HttpResponseMessage reponse, string corps)> Lancer(Func<HttpRequestMessage> fabriquer, Source? source)
    {
        if (EtatDuServeur.De(source) is not { } etat) return await LancerSeul(fabriquer, source, false);
        using var modele = fabriquer();
        ${parleHorsLigne(phrases) ? 'var partie = HorsLigneHumalis.Session;\n        var recu =' : 'return'} await etat.Suivre(modele.Method == HttpMethod.Get, () => LancerSeul(fabriquer, source, true), r => RelaisMuet((int)r.reponse.StatusCode, r.corps, source));
${parleHorsLigne(phrases) ? '        if (modele.Method == HttpMethod.Get && recu.reponse.IsSuccessStatusCode && modele.RequestUri?.AbsolutePath.EndsWith("/auth/me") != true) HorsLigneHumalis.Lue(partie);\n        return recu;\n' : ''}    }

    /// <summary>Un relais répond à la place du serveur : il n'est pas là. Un 503 avec une phrase vient bien de lui.</summary>
    private static bool RelaisMuet(int code, string? corps, Source? source)
    {
        if (code is 502 or 504 or >= 520 and <= 530) return true;
        if (code != 503) return false;
        try { return V.T(Suivre(V.LireJson(corps ?? ""), source?.ErreurDans ?? "erreur")).Length == 0; } catch (Exception) { return true; }
    }

    /// <summary>« Es-tu là ? » : trois secondes, sans jeton ni rien garder.</summary>
    internal static async Task<bool> Repond(Source? source)
    {
        try
        {
            using var requete = new HttpRequestMessage(HttpMethod.Get, Adresse("/auth/me", null, source, null));
            using var annulation = new System.Threading.CancellationTokenSource(TimeSpan.FromSeconds(3));
            using var reponse = await http.SendAsync(requete, annulation.Token);
            var lue = await reponse.Content.ReadAsStringAsync(annulation.Token);
            return !RelaisMuet((int)reponse.StatusCode, lue, source) && !(reponse.IsSuccessStatusCode && PageDePortail.Est(lue));
        }
        catch (Exception) { return false; }
    }

    private static async Task<(HttpResponseMessage reponse, string corps)> LancerSeul(Func<HttpRequestMessage> fabriquer, Source? source, bool suivi)
    {
`);
  t = c(t, 'if (requete.Method == HttpMethod.Get && essais < (source?.Essais ?? 0) && (int)reponse.StatusCode is 429 or 502 or 503 or 504)', 'if (requete.Method == HttpMethod.Get && essais < (source?.Essais ?? 0) && (int)reponse.StatusCode is 429 or 502 or 503 or 504 && !(suivi && RelaisMuet((int)reponse.StatusCode, reponse.StatusCode == HttpStatusCode.ServiceUnavailable ? await reponse.Content.ReadAsStringAsync(annulation.Token) : null, source)))');
  return c(t, '                if (essais < (source?.Essais ?? 0))\n                {', '                if (essais < (source?.Essais ?? 0) && !suivi)\n                {');
}

/** LecturesGardees.cs : hors ligne, ce qui est gardé tout de suite ; le message suit l'état ; la page ouverte se relit au retour. */
export function lecturesCsAvecEtat(code: string, envois: boolean, phrases: PhrasesHorsLigne): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'LecturesGardees.cs');
  let t = envois ? code : avecLecturesFaites(code);
  t = c(t, '        var ouvert = avis is not null && Messages.EstMontre(avis, "info") ? avis : null;\n', '        // Pas encore affiché : ce qui est gardé se montre, sans message.\n        if (EtatDuServeur.HorsLigne && !EtatDuServeur.Affiche) { aDire = (true, lueA ?? aDire.date); return; }\n        var ouvert = avis is not null && Messages.EstMontre(avis, "info") ? avis : null;\n');
  t = c(t, '        Messages.Afficher(texte, "info", persistant: true);\n        Veiller();', '        Messages.Afficher(texte, "info", persistant: true);\n        avisDeCoupure = EtatDuServeur.HorsLigne;\n        Veiller();');
  t = c(t, '    private static bool guet;\n', `    /// <summary>Une lecture a manqué pendant que l'affichage tenait encore : elle se dira quand il changera.</summary>
    private static (bool oui, DateTime? date) aDire;
    private static bool avisDeCoupure;
    internal static void EtatChange()
    {
${parleHorsLigne(phrases) ? '        HorsLigneHumalis.Suivre();\n' : ''}        if (EtatDuServeur.Affiche) { if (aDire.oui) { var date = aDire.date; aDire = default; DireHorsLigne(date); } }
        else if (!EtatDuServeur.HorsLigne) { aDire = default; if (avisDeCoupure) EffacerAvis(); }
    }
    private static void EffacerAvis()
    {
        var texte = avis;
        (avis, ditA, avisDeCoupure) = (null, DateTime.MinValue, false);
        if (texte is not null) Messages.Retirer(texte, "info");
    }

    /// <summary>Les pages ouvertes, et ce qu'il faut relire au retour du serveur : ce qui a manqué, sinon tout le chargement.</summary>
    private static readonly List<WeakReference<Chargement>> ouvertes = new();
    private static void Ouvrir(Chargement page)
    {
        lock (ouvertes) { ouvertes.RemoveAll(p => !p.TryGetTarget(out var deja) || ReferenceEquals(deja, page)); ouvertes.Add(new(page)); }
    }
    internal static Func<Task>[] PagesARelire()
    {
        coupes.Clear();
        sonde = null;
        lock (ouvertes) return ouvertes.Select(p => p.TryGetTarget(out var page) ? page : null).OfType<Chargement>().Select(p => (Func<Task>)p.AuRetour).ToArray();
    }

    private static bool guet;
`);
  // La question remplace la lecture refaite : elle ne sert plus qu'à un serveur qui répond par une erreur.
  t = c(t, 'if (Attendu && sonde is { } essayer &&', 'if (Attendu && !EtatDuServeur.HorsLigne && sonde is { } essayer &&');
  t = c(t, '        if (!Attendu) return;\n        var texte = avis;\n        (avis, ditA, sonde) = (null, DateTime.MinValue, null);\n        if (texte is not null) Messages.Retirer(texte, "info");\n', '        if (!Attendu || EtatDuServeur.HorsLigne) return;\n        sonde = null;\n        if (!EtatDuServeur.Affiche) EffacerAvis();\n');
  // Un geste sans rien de gardé : la personne insiste, la question part tout de suite.
  t = c(t, '        var cle = Cle(adresse, id, source, filtres, dans);\n        var retour = await Demander(', '        var cle = Cle(adresse, id, source, filtres, dans);\n        if (EtatDuServeur.De(source) is { Coupe: true } etat && (cle is null || await Relire(cle) is null)) await etat.Interroger();\n        var retour = await Demander(');
  t = c(t, '            numero++;\n            attendues = 0;\n', '            numero++;\n            page = Routeur.Page;\n            Ouvrir(this);\n            attendues = 0;\n');
  if (phrases.condition) t = c(t, '        // Pas encore affiché : ce qui est gardé se montre, sans message.\n', '        // Dit par le programme : « si hors ligne ».\n        if (EtatDuServeur.HorsLigne) return;\n        // Pas encore affiché : ce qui est gardé se montre, sans message.\n');
  if (parleHorsLigne(phrases)) t = c(t, '        epoque++;\n', '        epoque++;\n        HorsLigneHumalis.Oublier();\n');
  return c(t, '        private async Task Rejouer()\n', `        internal async Task AuRetour()
        {
            if (!ReferenceEquals(page, Routeur.Page)) return;
            if (perdues.Count > 0) await Reprendre(); else await RelireApresRefus();
        }

        private async Task Rejouer()
`);
}

/** Sans envoi « hors ligne » dans l'application, rien d'autre ne retient les lectures d'un chargement. */
function avecLecturesFaites(code: string): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'LecturesGardees.cs');
  const t = c(code, '            neuves.Clear();\n            perdues.Clear();\n        }\n', `            neuves.Clear();
            perdues.Clear();
            faites.Clear();
        }

${LECTURES_FAITES_CS}`);
  return c(t, 'var gardee = cle is null ? null : await Relire(cle);', `if (cle is not null && !rejeu) Retenir(genre, () => Demander(cle, adresse, id, source, filtres, dans, null), cle, poser);
            var gardee = cle is null ? null : await Relire(cle);`);
}

/** EnvoisSources.cs : hors ligne, la file attend le retour ; et une lecture attend le verdict avec elle. */
export function envoisCsAvecEtat(code: string): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'EnvoisSources.cs');
  let t = c(code, 'Reessayer() { echecs = 0; await Vider(); }', 'Reessayer() { echecs = 0; await EtatDuServeur.InterrogerLesCoupes(); await Vider(); }');
  t = c(t, '            var issue = await Serveur.TenterEnvoi(e, source);\n', '            if (EtatDuServeur.De(source) is { Coupe: true }) return (issues, true);\n            var issue = await Serveur.TenterEnvoi(e, source);\n');
  return c(t, 'if ((await Vider()).coupe) throw', 'if (!(await Vider()).coupe) return;\n        if (EtatDuServeur.De(source) is { } etat) await etat.Verdict();\n        else throw');
}
