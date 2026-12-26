import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { jouerKotlin, jvm } from './aide-serveur-natif.js';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { atelierHorsLigne } from './aide-si-hors-ligne.js';
import { PAGE_KOTLIN } from './aide-page-kotlin.js';

/** Le serveur tombe pendant l'usage, sur Android : le vrai transport produit, sur une JVM, devant un vrai serveur qu'on arrête. */
const cas = JSON.parse(readFileSync(new URL('./donnees/etat-serveur.json', import.meta.url), 'utf8')) as { pas: unknown[] }[];
let s: ServeurCoupe;
beforeEach(async () => { s = await serveurCoupe(); });
afterEach(async () => { await s.couper().catch(() => {}); });
const app = () => pourLaCible(compiler(atelier(s.base)).application!, 'android');
const AVIS = `
    fun avis(): String { val l = Messages.enCours.map { it.texte }.filter { "ne répond pas" in it }; return l.size.toString() + " avis" + (if (l.firstOrNull()?.contains("Données du") == true) ", daté" else "") }
    fun ici() = System.nanoTime() / 1_000_000
    ouvrirCompte("ada")
`;
const jouer = (programme: string, commandes: Record<string, () => unknown> = {}, application = app()) => jouerKotlin(application, s.base, PAGE_KOTLIN + AVIS + programme, {
  couper: s.couper, rallumer: s.rallumer, neuf: s.neuf, muet: () => { s.suite.muet = true; }, parler: () => { s.suite.muet = false; }, lent: () => { s.suite.lenteur = 1400; }, renommer: () => { s.compte('ada').nom = 'Neuve'; }, relais: () => { s.suite.relais = 502; }, ...commandes,
});

describe.skipIf('raison' in jvm)('sur Android', () => {
  it('la même règle que sur le web', async () => {
    const lues = await jouerKotlin(app(), s.base, `
    for (c in liste(lireJson(${JSON.stringify(JSON.stringify(cas)).replaceAll('$', '\\$')}))) {
        val r = RegleHorsLigne()
        val bons = liste(champ(c, "pas")).map { p ->
            val t = nombre(champ(p, "t")).toLong()
            when (texte(champ(p, "fait"))) {
                "echec" -> r.echec(t)
                "question" -> { r.poser(); r.echec(t, question = true) }
                "reussite" -> r.reussite(t)
                "absent" -> r.reseau(false, t)
                "present" -> r.reseau(true, t)
                "demander" -> r.demander(t)
                else -> r.montrer(t)
            }
            r.horsLigne == champ(p, "horsLigne") && r.affiche == champ(p, "affiche") && r.prochaine == champ(p, "prochaine")?.let { nombre(it).toLong() }
        }
        println("§" + if (bons.all { it }) "oui" else "NON " + texte(champ(c, "nom")) + bons)
    }`);
    expect(lues).toEqual(cas.map(() => 'oui'));
  }, 240_000);

  it('une panne se voit en cinq secondes, la page garde ce qu’elle montrait, et se relit une fois au retour, envois d’abord', async () => {
    const lues = await jouer(`
    val p = Page(); p.charger(); ecrit(p.vue)
    demander("couper"); attendre(2100)
    var d = ici(); p.charger(); ecrit("montrée en moins de 0,5 s : " + (ici() - d < 500) + ", " + avis())
    while (!EtatDuServeur.horsLigne) attendre(50)
    ecrit("hors ligne entre 3,5 et 6 s : " + (ici() - d in 3500..6000)); repeat(40) { if (avis() == "0 avis") attendre(50) }; ecrit(avis())
    d = ici(); val q = Page(); q.charger(); ecrit("autre page : " + q.vue + ", tout de suite : " + (ici() - d < 300))
    ecrit(q.changer("Lin")); demander("neuf"); demander("rallumer")
    while (EtatDuServeur.horsLigne) attendre(50)
    attendre(900); ecrit(q.vue + ", il reste " + EnvoisDesSources.attendent + ", " + avis())
    demander("ordre")`, {
      ordre: () => { expect(s.recus.map((r) => r.methode)[0]).toBe('PATCH'); expect(s.recus.filter((r) => r.methode === 'GET' && r.adresse === '/profil')).toHaveLength(2); expect(s.questions.length).toBeLessThanOrEqual(2); },
    });
    expect(lues).toEqual(['ada au départ, 3 non lues, a1 a2 a3', 'montrée en moins de 0,5 s : true, 0 avis', 'hors ligne entre 3,5 et 6 s : true', '1 avis, daté', 'autre page : ada au départ, 3 non lues, a1 a2 a3, tout de suite : true', 'fait', 'Lin, 3 non lues, a1 a2 a3, il reste 0, 0 avis']);
  }, 240_000);

  it('un petit trou ne se voit pas ; muet, il est hors ligne ; lent, il ne l’est pas ; un relais compte comme une panne', async () => {
    const lues = await jouer(`
    val p = Page(); p.charger(); attendre(2100)
    demander("couper"); p.charger(); attendre(1300); demander("renommer"); demander("rallumer"); attendre(3500)
    ecrit("trou : " + p.vue + ", " + avis())
    demander("lent"); val l = Page(); attendre(2100); l.charger(); attendre(4500); ecrit("lent : hors ligne " + EtatDuServeur.horsLigne + ", " + avis())
    demander("muet"); attendre(2100); val d = ici(); val m = Page(); m.charger()
    while (!EtatDuServeur.horsLigne) attendre(50)
    ecrit("muet : moins de 20 s " + (ici() - d < 20_000)); repeat(40) { if (avis() == "0 avis") attendre(50) }; ecrit(avis())
    demander("parler"); EtatDuServeur.interrogerLesCoupes(); attendre(5200); ecrit("revenu : " + avis())
    demander("relais"); p.charger(); while (!EtatDuServeur.horsLigne) attendre(50); ecrit("relais : hors ligne")`);
    expect(lues).toEqual(['trou : Neuve, 3 non lues, a1 a2 a3, 0 avis', 'lent : hors ligne false, 0 avis', 'muet : moins de 20 s true', '1 avis, daté', 'revenu : 0 avis', 'relais : hors ligne']);
  }, 240_000);

  it('aucune interface réseau : tout de suite ; un autre compte ne voit rien', async () => {
    const lues = await jouer(`
    val p = Page(); p.charger()
    demander("couper"); EtatDuServeur.reseau(false); ecrit("hors ligne " + EtatDuServeur.horsLigne)
    ecrit(p.changer("Lin")); Session.seDeconnecter(); ouvrirCompte("bob")
    val q = Page(); q.charger(); ecrit("bob ne voit rien d'elle : " + ("Lin" !in q.vue && "ada" !in q.vue))
    demander("rallumer"); EtatDuServeur.reseau(true); attendre(1500); ouvrirCompte("bob"); val r = Page(); r.charger(); ecrit("bob voit " + r.vue)`);
    expect(lues).toEqual(['hors ligne true', 'fait', "bob ne voit rien d'elle : true", 'bob voit bob au départ, 3 non lues, a1 a2 a3']);
    expect(s.faits).toEqual([]);
  }, 240_000);

  it('« si hors ligne » et « derniere lecture » : la page le sait, et plus aucun message ne s’affiche', async () => {
    const lues = await jouer(`
    val h = HorsLigneHumalis
    ecrit(if (h.oui) "hors ligne" else "en ligne")
    val p = Page(); p.charger(); val lue = h.derniereLecture; ecrit("lu à la minute : " + (lue?.take(16) == maintenant().take(16)))
    demander("couper"); attendre(2100); p.charger(); while (!h.oui) attendre(50); attendre(300)
    ecrit("hors ligne : " + h.oui + ", " + avis()); ecrit("la dernière lecture reste : " + (h.derniereLecture == lue))
    // La page se relit au retour, lentement : la réponse arrive après la sortie, et ne doit rien réécrire.
    demander("lent"); demander("rallumer"); while (h.oui) attendre(50); ecrit("de retour : " + !h.oui); attendre(200)
    Session.seDeconnecter(); attendre(3500); ecrit("sortie : " + (h.derniereLecture ?: "rien"))`, {}, pourLaCible(compiler(atelierHorsLigne(s.base)).application!, 'android'));
    expect(lues).toEqual(['en ligne', 'lu à la minute : true', 'hors ligne : true, 0 avis', 'la dernière lecture reste : true', 'de retour : true', 'sortie : rien']);
  }, 240_000);
});
