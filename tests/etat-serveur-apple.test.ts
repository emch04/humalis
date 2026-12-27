import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { avecSwift, jouerSwift } from './aide-serveur-natif.js';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { atelierHorsLigne } from './aide-si-hors-ligne.js';
import { PAGE_SWIFT } from './aide-page-swift.js';

/** Le serveur tombe pendant l'usage, sur iPhone, iPad et Mac : le vrai transport produit, devant un vrai serveur qu'on arrête. */
const CAS = readFileSync(new URL('./donnees/etat-serveur.json', import.meta.url), 'utf8');
let s: ServeurCoupe;
beforeEach(async () => { s = await serveurCoupe(); });
afterEach(async () => { await s.couper().catch(() => {}); });
const app = () => pourLaCible(compiler(atelier(s.base)).application!, 'apple');
const AVIS = '@MainActor func avis() -> String { let l = Messages.commun.liste.map(\\.texte).filter { $0.contains("ne répond pas") }; return "\\(l.count) avis" + (l.first?.contains("Données du") == true ? ", daté" : "") }\nfunc depuis(_ d: Date) -> Double { Date().timeIntervalSince(d) }';
const jouer = (programme: string, commandes: Record<string, () => unknown> = {}, application = app()) => jouerSwift(application, `${PAGE_SWIFT}\n${AVIS}\nEnvoisDesSources.commun.demarrer()\nawait ouvrirCompte("ada")\n${programme}`, {
  couper: s.couper, rallumer: s.rallumer, neuf: s.neuf, muet: () => { s.suite.muet = true; }, parler: () => { s.suite.muet = false; }, lent: () => { s.suite.lenteur = 1400; }, renommer: () => { s.compte('ada').nom = 'Neuve'; }, relais: () => { s.suite.relais = 502; }, ...commandes,
});

describe.skipIf(!avecSwift)('sur Apple', () => {
  it('la même règle que sur le web', async () => {
    const cas = JSON.parse(CAS) as { pas: unknown[] }[];
    const lues = await jouerSwift(app(), `
struct Pas: Decodable { var t: Double; var fait: String; var horsLigne: Bool; var affiche: Bool; var prochaine: Double? }
struct Cas: Decodable { var nom: String; var pas: [Pas] }
for c in try! JSONDecoder().decode([Cas].self, from: Data(${JSON.stringify(JSON.stringify(cas))}.utf8)) {
    var r = RegleHorsLigne()
    let bons = c.pas.map { p -> Bool in
        switch p.fait {
        case "echec": r.echec(p.t)
        case "question": r.poser(); r.echec(p.t, question: true)
        case "reussite": _ = r.reussite(p.t)
        case "absent": r.reseau(false, p.t)
        case "present": r.reseau(true, p.t)
        case "demander": r.demander(p.t)
        default: r.montrer(p.t)
        }
        return r.horsLigne == p.horsLigne && r.affiche == p.affiche && r.prochaine == p.prochaine
    }
    print("§\\(bons.allSatisfy { $0 } ? "oui" : "NON \\(c.nom) \\(bons)")")
}`);
    expect(lues).toEqual(cas.map(() => 'oui'));
  }, 240_000);

  it('une panne se voit en cinq secondes, la page garde ce qu’elle montrait, et se relit une fois au retour, envois d’abord', async () => {
    const lues = await jouer(`
let p = Page(); await p.charger(); dire(p.vue)
await demander("couper")
try? await Task.sleep(for: .seconds(2.1))
var d = Date(); await p.charger(); dire("montrée en moins de 0,5 s : \\(depuis(d) < 0.5), \\(avis())")
while !EtatDuServeur.horsLigne { await attendre(50) }
dire("hors ligne entre 3,5 et 6 s : \\(depuis(d) > 3.5 && depuis(d) < 6)"); for _ in 0..<40 where avis() == "0 avis" { await attendre(50) }; dire(avis())
d = Date(); let q = Page(); await q.charger(); dire("autre page : " + q.vue + ", tout de suite : \\(depuis(d) < 0.3)")
dire(await q.changer("Lin")); await demander("neuf"); await demander("rallumer")
while EtatDuServeur.horsLigne { await attendre(50) }
await attendre(700); for _ in 0..<40 where avis() != "0 avis" { await attendre(50) }; dire(q.vue + ", il reste \\(EnvoisDesSources.commun.attendent), \\(avis())")
await demander("ordre")`, {
      ordre: () => { expect(s.recus.map((r) => r.methode)[0]).toBe('PATCH'); expect(s.recus.filter((r) => r.methode === 'GET' && r.adresse === '/profil')).toHaveLength(2); expect(s.questions.length).toBeLessThanOrEqual(2); },
    });
    expect(lues).toEqual(['ada au départ, 3 non lues, a1 a2 a3', 'montrée en moins de 0,5 s : true, 0 avis', 'hors ligne entre 3,5 et 6 s : true', '1 avis, daté', 'autre page : ada au départ, 3 non lues, a1 a2 a3, tout de suite : true', 'fait', 'Lin, 3 non lues, a1 a2 a3, il reste 0, 0 avis']);
  }, 240_000);

  it('un petit trou ne se voit pas ; muet, il est hors ligne ; lent, il ne l’est pas ; un relais compte comme une panne', async () => {
    const lues = await jouer(`
let p = Page(); await p.charger(); await attendre(2100)
await demander("couper"); await p.charger(); await attendre(1300); await demander("renommer"); await demander("rallumer"); await attendre(3500)
dire("trou : " + p.vue + ", \\(avis())")
await demander("lent"); let l = Page(); await attendre(2100); await l.charger(); await attendre(4500); dire("lent : hors ligne \\(EtatDuServeur.horsLigne), \\(avis())")
await demander("muet"); await attendre(2100); let d = Date(); let m = Page(); await m.charger()
while !EtatDuServeur.horsLigne { await attendre(50) }
dire("muet : moins de 20 s \\(depuis(d) < 20)"); for _ in 0..<40 where avis() == "0 avis" { await attendre(50) }; dire(avis())
await demander("parler"); await EtatDuServeur.interrogerLesCoupes(); await attendre(5200); dire("revenu : \\(avis())")
await demander("relais"); await p.charger(); while !EtatDuServeur.horsLigne { await attendre(50) }; dire("relais : hors ligne")`);
    expect(lues).toEqual(['trou : Neuve, 3 non lues, a1 a2 a3, 0 avis', 'lent : hors ligne false, 0 avis', 'muet : moins de 20 s true', '1 avis, daté', 'revenu : 0 avis', 'relais : hors ligne']);
  }, 240_000);

  it('aucune interface réseau : tout de suite ; un autre compte ne voit rien', async () => {
    const lues = await jouer(`
let p = Page(); await p.charger()
await demander("couper"); EtatDuServeur.reseau(false); dire("hors ligne \\(EtatDuServeur.horsLigne)")
dire(await p.changer("Lin")); await Session.commun.seDeconnecter(); await ouvrirCompte("bob")
let q = Page(); await q.charger(); dire("bob voit " + q.vue)
await demander("rallumer"); EtatDuServeur.reseau(true); await attendre(1500); await ouvrirCompte("bob"); let r = Page(); await r.charger(); dire("bob voit " + r.vue)`);
    expect(lues).toEqual(['hors ligne true', 'fait', 'bob voit rien, -1 non lues, ', 'bob voit bob au départ, 3 non lues, a1 a2 a3']);
    expect(s.faits).toEqual([]);
  }, 240_000);

  it('« si hors ligne » et « derniere lecture » : la page le sait, et plus aucun message ne s’affiche', async () => {
    const lues = await jouer(`
let h = HorsLigneHumalis.commun
dire(h.oui ? "hors ligne" : "en ligne")
let p = Page(); await p.charger(); let lue = h.derniereLecture; dire("lu à la minute : \\(lue?.prefix(16) == maintenant().prefix(16))")
await demander("couper"); await attendre(2100); await p.charger(); while !h.oui { await attendre(50) }; await attendre(300)
dire("hors ligne : \\(h.oui), \\(avis())"); dire("la dernière lecture reste : \\(h.derniereLecture == lue)")
// La page se relit au retour, lentement : la réponse arrive après la sortie, et ne doit rien réécrire.
await demander("lent"); await demander("rallumer"); while h.oui { await attendre(50) }; dire("de retour : \\(!h.oui)"); await attendre(200)
await Session.commun.seDeconnecter(); await attendre(3500); dire("sortie : " + (h.derniereLecture ?? "rien"))`, {}, pourLaCible(compiler(atelierHorsLigne(s.base)).application!, 'apple'));
    expect(lues).toEqual(['en ligne', 'lu à la minute : true', 'hors ligne : true, 0 avis', 'la dernière lecture reste : true', 'de retour : true', 'sortie : rien']);
  }, 240_000);
});
