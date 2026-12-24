import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { formeKotlin } from '../src/cibles/android/envois-sources.js';
import { jouerKotlin, jvm } from './aide-serveur-natif.js';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { PAGE_KOTLIN } from './aide-page-kotlin.js';

/** « … hors ligne » vers une source, sur Android : le vrai transport et la vraie file, devant un serveur qu'on coupe. */
const { formes, cas } = JSON.parse(readFileSync(new URL('./donnees/retouches.json', import.meta.url), 'utf8')) as { formes: Record<string, Record<string, string | [string]>>; cas: unknown[] };
let s: ServeurCoupe;
beforeAll(async () => { s = await serveurCoupe(); });
afterAll(async () => { await s.couper().catch(() => {}); });
beforeEach(() => { s.neuf(); s.comptes.clear(); s.perimes.clear(); Object.assign(s.suite, { perdre: 0, refuser: undefined, lenteur: 0 }); });
const app = () => pourLaCible(compiler(atelier(s.base)).application!, 'android');

const jouer = (programme: string, commandes: Record<string, () => unknown> = {}) => jouerKotlin(app(), s.base, PAGE_KOTLIN + programme, { couper: s.couper, rallumer: s.rallumer, ...commandes });
const envois = () => s.recus.filter((r) => r.methode !== 'GET').map((r) => `${r.compte} ${r.methode} ${r.adresse}`);

describe.skipIf('raison' in jvm)('sur Android', () => {
  it('les mêmes retouches que sur le web', async () => {
    const lues = await jouerKotlin(app(), s.base, `
    fun forme(v: Any?) = if (v is List<*>) FormeHumalis(texte(v[0]), true) else FormeHumalis(texte(v))
    for (c in liste(lireJson(${JSON.stringify(JSON.stringify(cas)).replaceAll('$', '\\$')}))) {
        val trouvees = RetouchesHumalis.differences(forme(champ(c, "forme")), champ(c, "avant"), champ(c, "apres"), LectureDeVariable("lecture", liste(champ(c, "chemin")).map { texte(it) }))
        @Suppress("UNCHECKED_CAST") val retouches = (liste(champ(c, "retouches")) + liste(champ(c, "ensuite"))) as List<Map<String, Any?>>
        val posees = liste(champ(c, "poser")).all { RetouchesHumalis.poser(forme(champ(it, "forme")), champ(it, "valeur"), texte(champ(it, "cle")), retouches) == champ(it, "rend") }
        println("§" + (if (trouvees == champ(c, "retouches")) "oui" else "NON " + trouvees) + " " + (if (posees) "oui" else "NON"))
    }`, {}, (code) => code.replace(/CHAMPS_GARDES: Map<String, Map<String, FormeHumalis>> = mapOf\([\s\S]*?\n\)/, `CHAMPS_GARDES: Map<String, Map<String, FormeHumalis>> = mapOf(${Object.entries(formes).filter(([, c]) => Object.keys(c).length).map(([n, c]) => `"${n}" to mapOf(${Object.entries(c).map(([k, f]) => `"${k}" to ${formeKotlin(f)}`).join(', ')})`).join(', ')})`));
    expect(lues).toEqual(cas.map(() => 'oui oui'));
  }, 240_000);

  it('coupé : l’écran change, tout est gardé, et part avant la relecture au retour, app fermée entre-temps', async () => {
    expect(await jouer(`
    ouvrirCompte("ada")
    val p = Page(); p.charger(); ecrit(p.vue)
    demander("couper")
    ecrit(p.changer("Un")); ecrit(p.changer("Lin")); p.lireAvis("a1"); p.retirer("a2")
    ecrit(p.vue); ecrit(Messages.dits.filter { it.startsWith("Pas de") }.joinToString("|"))
    val q = Page(); q.charger(); ecrit("rouverte : " + q.vue)
    EnvoisDesSources.oublierPourEssai()
    val r = Page(); r.charger(); ecrit("mémoire vide : " + r.vue)
    demander("rallumer")
    EnvoisDesSources.reessayer()
    val t = Page(); t.charger(); attendre(300); ecrit("au retour : " + t.vue + ", vues " + t.vues.distinct().joinToString(">"))
    ecrit("il reste " + EnvoisDesSources.attendent)`)).toEqual([
      'ada au départ, 3 non lues, a1 a2 a3', 'fait', 'fait', 'Lin, 2 non lues, a1 lue a3', 'Pas de réseau : ce sera envoyé dès que la connexion revient.',
      'rouverte : Lin, 2 non lues, a1 lue a3', 'mémoire vide : Lin, 2 non lues, a1 lue a3', 'au retour : Lin, 1 non lues, a1 lue a3, vues Lin', 'il reste 0',
    ]);
    expect(s.faits).toEqual(['ada PATCH /profil Un', 'ada PATCH /profil Lin', 'ada POST /avis/a1/lue', 'ada DELETE /avis/a2']);
    expect(s.recus.slice(s.recus.findIndex((r) => r.methode === 'PATCH')).map((r) => r.methode).slice(0, 4)).toEqual(['PATCH', 'PATCH', 'POST', 'DELETE']);
  }, 240_000);

  it('réponse perdue, refus immédiat, refus au retour, relais 502 et erreur 500', async () => {
    const lues = await jouer(`
    ouvrirCompte("ada")
    val p = Page(); p.charger()
    demander("perdre"); p.lireAvis("a1"); EnvoisDesSources.reessayer(); attendre(200); ecrit(p.vue)
    demander("refuser"); ecrit(p.changer("Mauvais")); attendre(300); ecrit(p.vue)
    demander("relais"); ecrit(p.changer("Lin")); ecrit("il reste " + EnvoisDesSources.attendent); EnvoisDesSources.reessayer(); ecrit("il reste " + EnvoisDesSources.attendent)
    demander("portail"); ecrit(p.changer("Lin")); ecrit("il reste " + EnvoisDesSources.attendent); EnvoisDesSources.reessayer(); ecrit("il reste " + EnvoisDesSources.attendent)
    demander("couper"); ecrit(p.changer("Refusé")); val q = Page(); q.charger(); ecrit(q.vue); demander("rallumerEtRefuser")
    EnvoisDesSources.reessayer(); attendre(400); ecrit(q.vue); ecrit(Messages.dits.filter { it.startsWith("Un envoi") }.joinToString("|"))
    demander("cinqCents"); ecrit(p.changer("Erreur")); attendre(300); ecrit("il reste " + EnvoisDesSources.attendent)`, {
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
    ouvrirCompte("ada")
    val p = Page(); p.charger()
    demander("couper"); ecrit(p.changer("Lin"))
    Session.seDeconnecter(); ecrit("sorti, il reste " + EnvoisDesSources.attendent)
    demander("rallumer")
    ouvrirCompte("bob"); EnvoisDesSources.reessayer()
    val q = Page(); q.charger(); ecrit("bob voit " + q.vue)
    demander("rienDAda")
    Session.seDeconnecter(); ouvrirCompte("ada"); EnvoisDesSources.reessayer()
    val r = Page(); r.charger(); ecrit("ada revient : " + r.vue)
    demander("couper"); r.changer("Zoé"); demander("perimer"); demander("rallumer")
    EnvoisDesSources.reessayer(); ecrit("jeton renouvelé, il reste " + EnvoisDesSources.attendent)
    demander("couper"); r.changer("Eve")
    val f = File(Appli.contexte.noBackupFilesDir, "humalis-envois").listFiles()!!.first()
    val o = f.readBytes(); ecrit("lisible : " + String(o, Charsets.ISO_8859_1).contains("Eve")); o[o.size / 2] = (o[o.size / 2].toInt() xor 1).toByte(); f.writeBytes(o)
    EnvoisDesSources.oublierPourEssai(); demander("rallumer"); EnvoisDesSources.reessayer(); ecrit("file retouchée, il reste " + EnvoisDesSources.attendent)
    for ((m, a) in listOf("DELETE" to "compte", "POST" to "avis/a1/lue/../../cles", "POST" to "avis/../lue", "PATCH" to "//ailleurs/profil", "POST" to "avis/a1?x=/lue")) EnvoisDesSources.ajouterPourEssai(m, a)
    EnvoisDesSources.reessayer(); ecrit("hors de la liste blanche, il reste " + EnvoisDesSources.attendent)`, {
      rienDAda: () => { expect(envois()).toEqual([]); }, perimer: () => { s.perimes.add('ada'); },
    });
    expect(lues).toEqual([
      'fait', 'sorti, il reste 0', 'bob voit bob au départ, 3 non lues, a1 a2 a3', 'ada revient : Lin, 3 non lues, a1 a2 a3', 'jeton renouvelé, il reste 0',
      'lisible : false', 'file retouchée, il reste 0', 'hors de la liste blanche, il reste 0',
    ]);
    expect(s.faits).toEqual(['ada PATCH /profil Lin', 'ada PATCH /profil Zoé']);
  }, 240_000);

  it('attaques : adresse déguisée, heure de l’appareil en avance d’un an, compte supprimé', async () => {
    const lues = await jouer(`
    ouvrirCompte("ada")
    val p = Page(); p.charger()
    for (a in listOf("avis/%2e%2e", "avis/%2E.", "avis/.%2e", "avis/.\\t.", "avis/A%2F..%2F..%2Fcompte", "avis/a%2f..", "avis/%00", "avis/%20..", "avis/a#b")) EnvoisDesSources.ajouterPourEssai("DELETE", a)
    EnvoisDesSources.reessayer(); ecrit("déguisées, il reste " + EnvoisDesSources.attendent); demander("rien")
    demander("couper"); p.changer("Lin"); EnvoisDesSources.avancerPourEssai(31536000000.0); demander("rallumer")
    EnvoisDesSources.reessayer(); ecrit("heure juste, il reste " + EnvoisDesSources.attendent)
    demander("ailleurs"); EnvoisDesSources.avancerPourEssai(31536000000.0); val q = Page(); q.charger(); attendre(200); ecrit("relue : " + q.vue)
    fun gardes() = File(Appli.contexte.noBackupFilesDir, "humalis-envois").listFiles()!!.size
    demander("couper"); q.changer("Secret"); ecrit("gardés " + gardes()); demander("rallumer")
    Session.supprimerMonCompte(null); ecrit("compte supprimé, gardés " + gardes())`, {
      rien: () => { expect(envois()).toEqual([]); }, ailleurs: () => { s.compte('ada').nom = 'Ailleurs'; },
    });
    expect(lues).toEqual(['déguisées, il reste 0', 'heure juste, il reste 0', 'relue : Ailleurs, 3 non lues, a1 a2 a3', 'gardés 1', 'compte supprimé, gardés 0']);
    expect(s.faits).toEqual(['ada PATCH /profil Lin']);
  }, 240_000);
});
