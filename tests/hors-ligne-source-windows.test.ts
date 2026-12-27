import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { formeCs } from '../src/cibles/windows/envois-sources.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { CLASSE_CS, fichiersCs, PAGE_CS } from './aide-page-cs.js';

/** « … hors ligne » vers une source, sur Windows : le vrai transport et la vraie file, devant un serveur qu'on coupe. */
const { formes, cas } = JSON.parse(readFileSync(new URL('./donnees/retouches.json', import.meta.url), 'utf8')) as { formes: Record<string, Record<string, string | [string]>>; cas: unknown[] };
let s: ServeurCoupe;
beforeAll(async () => { s = await serveurCoupe(); });
afterAll(async () => { await s.couper().catch(() => {}); });
beforeEach(() => { s.neuf(); s.comptes.clear(); s.perimes.clear(); Object.assign(s.suite, { perdre: 0, refuser: undefined, lenteur: 0 }); });
const app = () => pourLaCible(compiler(atelier(s.base)).application!, 'windows');
const fichiers = (retoucher?: (code: string) => string) => fichiersCs(app(), retoucher);

const jouer = (programme: string, commandes: Record<string, () => unknown> = {}) => lancerCs(app(), `Configuration.Serveur = "${s.base}";\n${PAGE_CS}\n${programme}\nEnvironment.Exit(0);\n${CLASSE_CS}`, fichiers(), { couper: s.couper, rallumer: s.rallumer, ...commandes });
const envois = () => s.recus.filter((r) => r.methode !== 'GET').map((r) => `${r.compte} ${r.methode} ${r.adresse}`);

describe.skipIf(!avecDotnet)('sur Windows', () => {
  it('les mêmes retouches que sur le web', async () => {
    const lues = await lancerCs(app(), `
FormeHumalis Forme(object? v) => v is Liste l ? new FormeHumalis(V.T(l[0]), true) : new FormeHumalis(V.T(v));
foreach (var c in V.L(V.LireJson(${JSON.stringify(JSON.stringify(cas))})))
{
    var trouvees = RetouchesHumalis.Differences(Forme(V.Champ(c, "forme")), V.Champ(c, "avant"), V.Champ(c, "apres"), ("lecture", System.Linq.Enumerable.ToArray(System.Linq.Enumerable.Select(V.L(V.Champ(c, "chemin")), V.T))));
    var retouches = System.Linq.Enumerable.ToList(System.Linq.Enumerable.OfType<Fiche>(System.Linq.Enumerable.Concat(V.L(V.Champ(c, "retouches")), V.L(V.Champ(c, "ensuite")))));
    var posees = System.Linq.Enumerable.All(V.L(V.Champ(c, "poser")), p => Calcul.Pareil(RetouchesHumalis.Poser(Forme(V.Champ(p, "forme")), V.Champ(p, "valeur"), V.T(V.Champ(p, "cle")), retouches), V.Champ(p, "rend")));
    Console.WriteLine("§" + (Calcul.Pareil(new Liste(trouvees), V.L(V.Champ(c, "retouches"))) ? "oui" : "NON " + V.EnJson(new Liste(trouvees))) + " " + (posees ? "oui" : "NON"));
}`, fichiers((code) => code.replace(/FormeHumalis>> Champs = new\(\)\n {4}\{[\s\S]*?\n {4}\};/, `FormeHumalis>> Champs = new()\n    { ${Object.entries(formes).filter(([, c]) => Object.keys(c).length).map(([n, c]) => `["${n}"] = new() { ${Object.entries(c).map(([k, f]) => `["${k}"] = ${formeCs(f)}`).join(', ')} }`).join(', ')} };`)));
    expect(lues).toEqual(cas.map(() => 'oui oui'));
  }, 240_000);

  it('coupé : l’écran change, tout est gardé, et part avant la relecture au retour, app fermée entre-temps', async () => {
    expect(await jouer(`
await OuvrirCompte("ada");
var p = new Page(); await p.Charger(); Dire(p.Vue);
await Demander("couper");
Dire(await p.Changer("Un")); Dire(await p.Changer("Lin")); await p.LireAvis("a1"); await p.Retirer("a2");
Dire(p.Vue); Dire(string.Join("|", Messages.Dits.FindAll(m => m.StartsWith("Pas de réseau"))));
var q = new Page(); await q.Charger(); Dire("rouverte : " + q.Vue);
EnvoisDesSources.OublierPourEssai();
var r = new Page(); await r.Charger(); Dire("mémoire vide : " + r.Vue);
await EnvoisDesSources.AuRepos(); await Demander("rallumer");
await EnvoisDesSources.Reessayer();
var t = new Page(); await t.Charger(); await Attendre(300); Dire("au retour : " + t.Vue + ", vues " + string.Join(">", System.Linq.Enumerable.Distinct(t.vues)));
Dire("il reste " + EnvoisDesSources.Attendent);`)).toEqual([
      'ada au départ, 3 non lues, a1 a2 a3', 'fait', 'fait', 'Lin, 2 non lues, a1 lue a3', 'Pas de réseau : ce sera envoyé dès que la connexion revient.',
      'rouverte : Lin, 2 non lues, a1 lue a3', 'mémoire vide : Lin, 2 non lues, a1 lue a3', 'au retour : Lin, 1 non lues, a1 lue a3, vues Lin', 'il reste 0',
    ]);
    expect(s.faits).toEqual(['ada PATCH /profil Un', 'ada PATCH /profil Lin', 'ada POST /avis/a1/lue', 'ada DELETE /avis/a2']);
    expect(s.recus.slice(s.recus.findIndex((r) => r.methode === 'PATCH')).map((r) => r.methode).slice(0, 4)).toEqual(['PATCH', 'PATCH', 'POST', 'DELETE']);
  }, 240_000);

  it('réponse perdue, refus immédiat, refus au retour, relais 502 et erreur 500', async () => {
    const lues = await jouer(`
await OuvrirCompte("ada");
var p = new Page(); await p.Charger();
await Demander("perdre"); await p.LireAvis("a1"); await EnvoisDesSources.Reessayer(); await Attendre(200); Dire(p.Vue);
await Demander("refuser"); Dire(await p.Changer("Mauvais")); await Attendre(300); Dire(p.Vue);
await Demander("relais"); Dire(await p.Changer("Lin")); Dire("il reste " + EnvoisDesSources.Attendent); await EnvoisDesSources.Reessayer(); Dire("il reste " + EnvoisDesSources.Attendent);
await Demander("portail"); Dire(await p.Changer("Lin")); Dire("il reste " + EnvoisDesSources.Attendent); await EnvoisDesSources.Reessayer(); Dire("il reste " + EnvoisDesSources.Attendent);
await Demander("couper"); Dire(await p.Changer("Refusé")); var q = new Page(); await q.Charger(); Dire(q.Vue); await Demander("rallumerEtRefuser");
await EnvoisDesSources.Reessayer(); await Attendre(400); Dire(q.Vue); Dire(string.Join("|", Messages.Dits.FindAll(m => m.StartsWith("Un envoi"))));
await Demander("cinqCents"); Dire(await p.Changer("Erreur")); await Attendre(300); Dire("il reste " + EnvoisDesSources.Attendent);`, {
      perdre: () => { s.suite.perdre = 1; }, refuser: () => { s.suite.refuser = [[422, { message: 'Ce nom est interdit' }]]; }, relais: () => { s.suite.refuser = [[502, 'Bad Gateway']]; }, portail: () => { s.suite.refuser = [[200, '<!DOCTYPE html><html><title>Wi-Fi</title></html>']]; },
      rallumerEtRefuser: async () => { s.suite.refuser = [[403, { message: 'Tu n’as plus ce droit.' }]]; await s.rallumer(); }, cinqCents: () => { s.suite.refuser = [[500, {}]]; },
    });
    expect(lues).toEqual([
      'ada au départ, 2 non lues, a1 lue a2 a3', 'refus : Ce nom est interdit.', 'ada au départ, 2 non lues, a1 lue a2 a3', 'fait', 'il reste 1', 'il reste 0', 'fait', 'il reste 1', 'il reste 0',
      'fait', 'Refusé, 2 non lues, a1 lue a2 a3', 'Lin, 2 non lues, a1 lue a2 a3', 'Un envoi gardé a été refusé : Tu n’as plus ce droit.', expect.stringMatching(/^refus : /), 'il reste 0',
    ]);
    const post = s.recus.filter((r) => r.methode === 'POST');
    expect(post).toHaveLength(2);
    expect(new Set(post.map((r) => r.cle)).size).toBe(1);
    expect(s.faits).toEqual(['ada POST /avis/a1/lue', 'ada PATCH /profil Lin', 'ada PATCH /profil Lin']);
  }, 240_000);

  it('attaques : autre compte, jeton expiré, file retouchée', async () => {
    const lues = await jouer(`
await OuvrirCompte("ada");
var p = new Page(); await p.Charger();
await Demander("couper"); Dire(await p.Changer("Lin"));
await Session.SeDeconnecter(); Dire("sorti, il reste " + EnvoisDesSources.Attendent);
await Demander("rallumer");
await OuvrirCompte("bob"); await EnvoisDesSources.Reessayer();
var q = new Page(); await q.Charger(); Dire("bob voit " + q.Vue);
await Demander("rienDAda");
await Session.SeDeconnecter(); await OuvrirCompte("ada"); await EnvoisDesSources.Reessayer();
var r = new Page(); await r.Charger(); Dire("ada revient : " + r.Vue);
await Demander("couper"); await r.Changer("Zoé"); await Demander("perimer"); await Demander("rallumer");
await EnvoisDesSources.Reessayer(); Dire("jeton renouvelé, il reste " + EnvoisDesSources.Attendent);
await Demander("couper"); await r.Changer("Eve");
var f = System.IO.Directory.GetFiles(System.IO.Path.Combine(Memoire.Dossier, "envois"))[0];
var o = System.IO.File.ReadAllBytes(f); Dire("lisible : " + System.Text.Encoding.Latin1.GetString(o).Contains("Eve")); o[o.Length / 2] ^= 1; System.IO.File.WriteAllBytes(f, o);
EnvoisDesSources.OublierPourEssai(); await Demander("rallumer"); await EnvoisDesSources.Reessayer(); Dire("file retouchée, il reste " + EnvoisDesSources.Attendent);
foreach (var (m, a) in new[] { ("DELETE", "compte"), ("POST", "avis/a1/lue/../../cles"), ("POST", "avis/../lue"), ("PATCH", "//ailleurs/profil"), ("POST", "avis/a1?x=/lue") }) EnvoisDesSources.AjouterPourEssai(m, a);
await EnvoisDesSources.Reessayer(); Dire("hors de la liste blanche, il reste " + EnvoisDesSources.Attendent);`, {
      rienDAda: () => { expect(envois()).toEqual([]); }, perimer: () => { s.perimes.add('ada'); },
    });
    expect(lues).toEqual([
      'fait', 'sorti, il reste 0', 'bob voit bob au départ, 3 non lues, a1 a2 a3', 'ada revient : Lin, 3 non lues, a1 a2 a3', 'jeton renouvelé, il reste 0',
      'lisible : False', 'file retouchée, il reste 0', 'hors de la liste blanche, il reste 0',
    ]);
    expect(s.faits).toEqual(['ada PATCH /profil Lin', 'ada PATCH /profil Zoé']);
  }, 240_000);

  it('attaques : adresse déguisée, heure de l’appareil en avance d’un an, compte supprimé', async () => {
    const lues = await jouer(`
await OuvrirCompte("ada");
_ = EnvoisDesSources.Demarrer();
var p = new Page(); await p.Charger();
foreach (var a in new[] { "avis/%2e%2e", "avis/%2E.", "avis/.%2e", "avis/.\\t.", "avis/A%2F..%2F..%2Fcompte", "avis/a%2f..", "avis/%00", "avis/%20..", "avis/a#b" }) EnvoisDesSources.AjouterPourEssai("DELETE", a);
await EnvoisDesSources.Reessayer(); Dire("déguisées, il reste " + EnvoisDesSources.Attendent); await Demander("rien");
await Demander("couper"); await p.Changer("Lin"); EnvoisDesSources.AvancerPourEssai(31536000000.0); await Demander("rallumer");
await EnvoisDesSources.Reessayer(); Dire("heure juste, il reste " + EnvoisDesSources.Attendent);
await Demander("ailleurs"); EnvoisDesSources.AvancerPourEssai(31536000000.0); var q = new Page(); await q.Charger(); await Attendre(200); Dire("relue : " + q.Vue);
int Gardes() => System.IO.Directory.GetFiles(System.IO.Path.Combine(Memoire.Dossier, "envois")).Length;
await Demander("couper"); await q.Changer("Secret"); Dire("gardés " + Gardes()); await Demander("rallumer");
await Session.SupprimerMonCompte(null); Dire("compte supprimé, gardés " + Gardes());`, {
      rien: () => { expect(envois()).toEqual([]); }, ailleurs: () => { s.compte('ada').nom = 'Ailleurs'; },
    });
    expect(lues).toEqual(['déguisées, il reste 0', 'heure juste, il reste 0', 'relue : Ailleurs, 3 non lues, a1 a2 a3', 'gardés 1', 'compte supprimé, gardés 0']);
    expect(s.faits).toEqual(['ada PATCH /profil Lin']);
  }, 240_000);
});
