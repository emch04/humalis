import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { atelierHorsLigne } from './aide-si-hors-ligne.js';
import { CLASSE_CS, fichiersCs, PAGE_CS } from './aide-page-cs.js';

/** Le serveur tombe pendant l'usage, sur Windows : le vrai transport produit, devant un vrai serveur qu'on arrête. */
const cas = JSON.parse(readFileSync(new URL('./donnees/etat-serveur.json', import.meta.url), 'utf8')) as { pas: unknown[] }[];
let s: ServeurCoupe;
beforeEach(async () => { s = await serveurCoupe(); });
afterEach(async () => { await s.couper().catch(() => {}); });
const app = () => pourLaCible(compiler(atelier(s.base)).application!, 'windows');
const AVIS = String.raw`
string Avis() { var l = System.Linq.Enumerable.ToList(System.Linq.Enumerable.Where(System.Linq.Enumerable.Distinct(Messages.Dits), t => t.Contains("ne répond pas") && Messages.EstMontre(t, "info"))); return l.Count + " avis" + (l.Count > 0 && l[0].Contains("Données du") ? ", daté" : ""); }
long Ici() => Environment.TickCount64;
await OuvrirCompte("ada");
`;
const jouer = (programme: string, commandes: Record<string, () => unknown> = {}, application = app()) => lancerCs(application, `Configuration.Serveur = "${s.base}";\n${PAGE_CS}\n${AVIS}\n${programme}\nEnvironment.Exit(0);\n${CLASSE_CS}`, fichiersCs(application), {
  couper: s.couper, rallumer: s.rallumer, neuf: s.neuf, muet: () => { s.suite.muet = true; }, parler: () => { s.suite.muet = false; }, lent: () => { s.suite.lenteur = 1400; }, renommer: () => { s.compte('ada').nom = 'Neuve'; }, relais: () => { s.suite.relais = 502; }, ...commandes,
});

describe.skipIf(!avecDotnet)('sur Windows', () => {
  it('la même règle que sur le web', async () => {
    const lues = await lancerCs(app(), `
foreach (var c in V.L(V.LireJson(${JSON.stringify(JSON.stringify(cas))})))
{
    var r = new RegleHorsLigne();
    var bons = new System.Collections.Generic.List<bool>();
    foreach (var p in V.L(V.Champ(c, "pas")))
    {
        var t = (long)V.N(V.Champ(p, "t"));
        switch (V.T(V.Champ(p, "fait")))
        {
            case "echec": r.Echec(t); break;
            case "question": r.Poser(); r.Echec(t, question: true); break;
            case "reussite": r.Reussite(t); break;
            case "absent": r.Reseau(false, t); break;
            case "present": r.Reseau(true, t); break;
            case "demander": r.Demander(t); break;
            default: r.Montrer(t); break;
        }
        bons.Add(r.HorsLigne == (V.Champ(p, "horsLigne") is true) && r.Affiche == (V.Champ(p, "affiche") is true) && r.Prochaine == (V.Champ(p, "prochaine") is null ? null : (long?)V.N(V.Champ(p, "prochaine"))));
    }
    Console.WriteLine("§" + (bons.TrueForAll(b => b) ? "oui" : "NON " + V.T(V.Champ(c, "nom")) + string.Join(" ", bons)));
}
Environment.Exit(0);`, fichiersCs(app()));
    expect(lues).toEqual(cas.map(() => 'oui'));
  }, 240_000);

  it('une panne se voit en cinq secondes, la page garde ce qu’elle montrait, et se relit une fois au retour, envois d’abord', async () => {
    const lues = await jouer(`
var p = new Page(); await p.Charger(); Dire(p.Vue);
await Demander("couper"); await Attendre(2100);
var d = Ici(); await p.Charger(); Dire("montrée en moins de 0,5 s : " + (Ici() - d < 500) + ", " + Avis());
while (!EtatDuServeur.HorsLigne) await Attendre(50);
Dire("hors ligne entre 3,5 et 6 s : " + (Ici() - d is > 3500 and < 6000)); for (var i = 0; i < 40 && Avis() == "0 avis"; i++) await Attendre(50); Dire(Avis());
d = Ici(); var q = new Page(); await q.Charger(); Dire("autre page : " + q.Vue + ", tout de suite : " + (Ici() - d < 300));
Dire(await q.Changer("Lin")); await Demander("neuf"); await Demander("rallumer");
while (EtatDuServeur.HorsLigne) await Attendre(50);
await Attendre(900); Dire(q.Vue + ", il reste " + EnvoisDesSources.Attendent + ", " + Avis());
await Demander("ordre");`, {
      ordre: () => { expect(s.recus.map((r) => r.methode)[0]).toBe('PATCH'); expect(s.recus.filter((r) => r.methode === 'GET' && r.adresse === '/profil')).toHaveLength(2); expect(s.questions.length).toBeLessThanOrEqual(2); },
    });
    expect(lues).toEqual(['ada au départ, 3 non lues, a1 a2 a3', 'montrée en moins de 0,5 s : True, 0 avis', 'hors ligne entre 3,5 et 6 s : True', '1 avis, daté', 'autre page : ada au départ, 3 non lues, a1 a2 a3, tout de suite : True', 'fait', 'Lin, 3 non lues, a1 a2 a3, il reste 0, 0 avis']);
  }, 240_000);

  it('un petit trou ne se voit pas ; muet, il est hors ligne ; lent, il ne l’est pas ; un relais compte comme une panne', async () => {
    const lues = await jouer(`
var p = new Page(); await p.Charger(); await Attendre(2100);
await Demander("couper"); await p.Charger(); await Attendre(1300); await Demander("renommer"); await Demander("rallumer"); await Attendre(3500);
Dire("trou : " + p.Vue + ", " + Avis());
await Demander("lent"); var l = new Page(); await Attendre(2100); await l.Charger(); await Attendre(4500); Dire("lent : hors ligne " + EtatDuServeur.HorsLigne + ", " + Avis());
await Demander("muet"); await Attendre(2100); var d = Ici(); var m = new Page(); await m.Charger();
while (!EtatDuServeur.HorsLigne) await Attendre(50);
Dire("muet : moins de 20 s " + (Ici() - d < 20_000)); for (var i = 0; i < 40 && Avis() == "0 avis"; i++) await Attendre(50); Dire(Avis());
await Demander("parler"); await EtatDuServeur.InterrogerLesCoupes(); await Attendre(5200); Dire("revenu : " + Avis());
await Demander("relais"); await p.Charger(); while (!EtatDuServeur.HorsLigne) await Attendre(50); Dire("relais : hors ligne");`);
    expect(lues).toEqual(['trou : Neuve, 3 non lues, a1 a2 a3, 0 avis', 'lent : hors ligne False, 0 avis', 'muet : moins de 20 s True', '1 avis, daté', 'revenu : 0 avis', 'relais : hors ligne']);
  }, 240_000);

  it('aucune interface réseau : tout de suite ; un autre compte ne voit rien', async () => {
    const lues = await jouer(`
var p = new Page(); await p.Charger();
await Demander("couper"); EtatDuServeur.Reseau(false); Dire("hors ligne " + EtatDuServeur.HorsLigne);
Dire(await p.Changer("Lin")); await Session.SeDeconnecter(); await OuvrirCompte("bob");
var q = new Page(); await q.Charger(); Dire("bob ne voit rien d'elle : " + (!q.Vue.Contains("Lin") && !q.Vue.Contains("ada")));
await Demander("rallumer"); EtatDuServeur.Reseau(true); await Attendre(1500); await OuvrirCompte("bob"); var r = new Page(); await r.Charger(); Dire("bob voit " + r.Vue);`);
    expect(lues).toEqual(['hors ligne True', 'fait', "bob ne voit rien d'elle : True", 'bob voit bob au départ, 3 non lues, a1 a2 a3']);
    expect(s.faits).toEqual([]);
  }, 240_000);

  it('« si hors ligne » et « derniere lecture » : la page le sait, et plus aucun message ne s’affiche', async () => {
    const lues = await jouer(`
Dire(HorsLigneHumalis.Oui ? "hors ligne" : "en ligne");
var p = new Page(); await p.Charger(); var lue = HorsLigneHumalis.DerniereLecture; Dire("lu à la minute : " + (lue?[..16] == V.Maintenant()[..16]));
await Demander("couper"); await Attendre(2100); await p.Charger(); while (!HorsLigneHumalis.Oui) await Attendre(50); await Attendre(300);
Dire("hors ligne : " + HorsLigneHumalis.Oui + ", " + Avis()); Dire("la dernière lecture reste : " + (HorsLigneHumalis.DerniereLecture == lue));
// La page se relit au retour, lentement : la réponse arrive après la sortie, et ne doit rien réécrire.
await Demander("lent"); await Demander("rallumer"); while (HorsLigneHumalis.Oui) await Attendre(50); Dire("de retour : " + !HorsLigneHumalis.Oui); await Attendre(200);
await Session.SeDeconnecter(); await Attendre(3500); Dire("sortie : " + (HorsLigneHumalis.DerniereLecture ?? "rien"));`, {}, pourLaCible(compiler(atelierHorsLigne(s.base)).application!, 'windows'));
    expect(lues).toEqual(['en ligne', 'lu à la minute : True', 'hors ligne : True, 0 avis', 'la dernière lecture reste : True', 'de retour : True', 'sortie : rien']);
  }, 240_000);
});
