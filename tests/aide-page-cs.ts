import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import type { Application } from '../src/ri/types.js';

const POUR_ESSAI = `    public static int Attendent => LaFile(Compte).Count;
    /// <summary>L'essai commencé pendant la coupure a fini : le suivant trouvera le serveur.</summary>
    public static async Task AuRepos() { while (depart is { } enCours) await enCours; }
    public static void OublierPourEssai() { lectures.Clear(); connus.Clear(); }
    /// <summary>L'heure de l'ordinateur avançait d'autant quand la file a été écrite.</summary>
    public static void AvancerPourEssai(double ms)
    {
        var m = Maintenant + ms;
        Ranger(Compte, LaFile(Compte).Select(e => new Fiche(e) { ["cree"] = m, ["essais"] = 1.0, ["pasAvant"] = m }).ToList(), Parties(Compte).Select(p => (object?)new Fiche((Fiche)p!) { ["quand"] = m }).ToList());
        OublierPourEssai();
    }
    public static void AjouterPourEssai(string methode, string adresse) => Ranger(Compte, LaFile(Compte).Append(V.FicheDe(("numero", Guid.NewGuid().ToString()), ("source", "atelier"), ("methode", methode), ("adresse", adresse), ("retouches", new Liste()), ("cree", Maintenant))), Parties(Compte));
`;
export const fichiersCs = (application: Application, retoucher: (code: string) => string = (c) => c) => {
  const f = genererProjetWindows(application, { nom: 'Essai', source: 'a.humalis' } as never).fichiers, prendre = (nom: string) => String([...f].find(([c]) => c.endsWith(`/${nom}`))![1]);
  const pareil = /public static bool Pareil\([\s\S]*?\n {4}\}\n/.exec(prendre('Reactif.cs'))![0];
  return { 'LecturesGardees.cs': prendre('LecturesGardees.cs'), 'EtatServeur.cs': prendre('EtatServeur.cs'), 'Calcul.cs': `using System;\nusing System.Collections;\nusing System.Collections.Generic;\nusing System.Linq;\nnamespace Humalis;\npublic static class Calcul\n{\n    ${pareil}}\n`, 'EnvoisSources.cs': retoucher(prendre('EnvoisSources.cs')).replace(/\npublic static class EnvoisDesSources\n\{\n/, (m) => m + POUR_ESSAI) };
};
/** La page de l'essai : les lectures et les envois tels que le compilateur les écrit. */
export const PAGE_CS = String.raw`
void Dire(string t) => Console.WriteLine("§" + t);
System.Threading.Tasks.Task Attendre(int ms) => System.Threading.Tasks.Task.Delay(ms);
/// Sans bloquer le fil de la page : dans l'application, les réponses continuent d'arriver pendant ce temps.
System.Threading.Tasks.Task Demander(string quoi) { Console.WriteLine("§§" + quoi); return System.Threading.Tasks.Task.Run(Console.ReadLine); }
async System.Threading.Tasks.Task OuvrirCompte(string x) => await Session.Ouvrir(V.FicheDe(("token", "jeton-" + x), ("refreshToken", "suite-" + x)));
`;
export const CLASSE_CS = String.raw`
sealed class Page
{
    public object? compte, compteur, lignes = new Liste(); public System.Collections.Generic.List<string> vues = new();
    readonly LecturesGardees.Chargement c = new();
    public async System.Threading.Tasks.Task Charger()
    {
        c.Commencer(Charger);
        await c.Lire("montrer", "/profil", x => { compte = x; vues.Add(V.T(V.Champ(V.Champ(x, "profil"), "nom"))); }, source: Sources.Atelier, pose: new PoseHumalis(new FormeHumalis("dossier"), ("compte", new string[] { })));
        await c.Lire("montrer", "/non-lues", x => compteur = x, source: Sources.Atelier, pose: new PoseHumalis(new FormeHumalis("compteur"), ("compteur", new string[] { })));
        await c.Lire("rejouer", "/avis", x => lignes = V.Champ(x, "avis"), source: Sources.Atelier, pose: new PoseHumalis(new FormeHumalis("lot"), ("accueil.lot", new string[] { }), ("lignes", new string[] { "avis" })));
    }
    public async System.Threading.Tasks.Task<string> Changer(string nom)
    {
        var e = new PhotoHumalis(); e.Prendre("compte", compte);
        compte = new Fiche((Fiche)compte!) { ["profil"] = new Fiche((Fiche)V.Champ(compte, "profil")!) { ["nom"] = nom } };
        try { await EnvoisDesSources.Envoyer(Sources.Atelier, "PATCH", "profil", V.FicheDe(("nom", nom)), null, (new FormeHumalis("dossier"), "compte", e["compte"], compte)); return "fait"; } catch (ErreurHumalis x) { return "refus : " + x.Message; }
    }
    public async System.Threading.Tasks.Task LireAvis(string id)
    {
        var e = new PhotoHumalis(); e.Prendre("lignes", lignes); e.Prendre("compteur", compteur);
        lignes = new Liste(System.Linq.Enumerable.Select(V.L(lignes), x => V.T(V.Champ(x, "id")) == id ? new Fiche((Fiche)x!) { ["lue"] = true } : x));
        compteur = new Fiche((Fiche)compteur!) { ["nonlues"] = V.N(V.Champ(compteur, "nonlues")) - 1 };
        await EnvoisDesSources.EnvoyerReussi(Sources.Atelier, "POST", AdresseHumalis.Avec(new[] { "avis/", "/lue" }, id), V.FicheDe(), null, (new FormeHumalis("avis", true), "lignes", e["lignes"], lignes), (new FormeHumalis("compteur"), "compteur", e["compteur"], compteur));
    }
    public async System.Threading.Tasks.Task Retirer(string id)
    {
        var e = new PhotoHumalis(); e.Prendre("lignes", lignes);
        lignes = new Liste(System.Linq.Enumerable.Where(V.L(lignes), x => V.T(V.Champ(x, "id")) != id));
        await EnvoisDesSources.EnvoyerReussi(Sources.Atelier, "DELETE", "avis/:id", null, id, (new FormeHumalis("avis", true), "lignes", e["lignes"], lignes));
    }
    public string Vue => V.T(V.Champ(V.Champ(compte, "profil"), "nom")) + ", " + (int)V.N(V.Champ(compteur, "nonlues")) + " non lues, " + string.Join(" ", System.Linq.Enumerable.Select(V.L(lignes), x => V.T(V.Champ(x, "id")) + (V.Champ(x, "lue") is true ? " lue" : "")));
}
`;
