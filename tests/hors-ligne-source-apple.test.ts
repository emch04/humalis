import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { avecSwift, jouerSwift } from './aide-serveur-natif.js';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';

/** « … hors ligne » vers une source, sur iPhone, iPad et Mac : le vrai transport et la vraie file, devant un serveur qu'on coupe. */
const CAS = JSON.parse(readFileSync(new URL('./donnees/retouches.json', import.meta.url), 'utf8'));
let s: ServeurCoupe;
beforeAll(async () => { s = await serveurCoupe(); });
afterAll(async () => { await s.couper().catch(() => {}); });
beforeEach(() => { s.neuf(); s.comptes.clear(); s.perimes.clear(); Object.assign(s.suite, { perdre: 0, refuser: undefined, lenteur: 0 }); });
const app = () => pourLaCible(compiler(atelier(s.base)).application!, 'apple');

/** La page de l'essai : les lectures et les envois tels que le compilateur les écrit. */
export const PAGE_SWIFT = String.raw`
struct Personne: Codable, Equatable { var id = ""; var nom = "" }
struct Dossier: Codable, Equatable { var profil = Personne() }
struct Avis: Codable, Equatable { var id = ""; var titre = ""; var lue = false }
struct Lot: Codable, Equatable { var avis: [Avis] = [] }
struct Compteur: Codable, Equatable { var nonlues: Double = 0 }
func dire(_ t: String) { print("§" + t) }
func attendre(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
@MainActor func ouvrirCompte(_ x: String) async { await Session.commun.ouvrirSession(.fiche(["data": .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)])])) }
@MainActor final class Page {
    var compte: Dossier? = nil, compteur: Compteur? = nil, lignes: [Avis] = [], vues: [String] = []
    let c = LecturesGardees.Chargement()
    func charger() async {
        c.commencer { [self] in await charger() }
        if let lue = await c.lire("montrer", "/profil", comme: Dossier.self, pose: PoseHumalis(.fiche("dossier"), [("compte", [])]), source: Sources.atelier, plusTard: { [self] in compte = $0; vues.append($0.profil.nom) }) { compte = lue; vues.append(lue.profil.nom) }
        if let lue = await c.lire("montrer", "/non-lues", comme: Compteur.self, pose: PoseHumalis(.fiche("compteur"), [("compteur", [])]), source: Sources.atelier, plusTard: { [self] in compteur = $0 }) { compteur = lue }
        if let lue = await c.lire("rejouer", "/avis", comme: Lot.self, pose: PoseHumalis(.fiche("lot"), [("accueil.lot", []), ("lignes", ["avis"])]), source: Sources.atelier, plusTard: { [self] in lignes = $0.avis }) { lignes = lue.avis }
    }
    func changer(_ nom: String) async -> String {
        var ecran1 = PhotoHumalis()
        ecran1.prendre("compte", compte)
        compte?.profil.nom = nom
        do { try await EnvoisDesSources.commun.envoyer(Sources.atelier, "PATCH", "profil", envoi: ["nom": .texte(nom)], ecran: [(.fiche("dossier"), "compte", ecran1["compte"], ValeurHumalis(compte))]); return "fait" } catch { return "refus : " + raisonDe(error) }
    }
    func lireAvis(_ id: String) async {
        var ecran2 = PhotoHumalis()
        ecran2.prendre("lignes", lignes); ecran2.prendre("compteur", compteur)
        lignes = lignes.map { $0.id == id ? Avis(id: id, titre: $0.titre, lue: true) : $0 }
        compteur?.nonlues -= 1
        _ = await EnvoisDesSources.commun.envoyerReussi(Sources.atelier, "POST", adresseAvec(["avis/", "/lue"], id), envoi: [:], ecran: [(.liste("avis"), "lignes", ecran2["lignes"], ValeurHumalis(lignes)), (.fiche("compteur"), "compteur", ecran2["compteur"], ValeurHumalis(compteur))])
    }
    func retirer(_ id: String) async {
        var ecran3 = PhotoHumalis()
        ecran3.prendre("lignes", lignes)
        lignes.removeAll { $0.id == id }
        _ = await EnvoisDesSources.commun.envoyerReussi(Sources.atelier, "DELETE", "avis/:id", id: id, ecran: [(.liste("avis"), "lignes", ecran3["lignes"], ValeurHumalis(lignes))])
    }
    var vue: String { "\(compte?.profil.nom ?? "rien"), \(Int(compteur?.nonlues ?? -1)) non lues, " + lignes.map { $0.id + ($0.lue ? " lue" : "") }.joined(separator: " ") }
}
/** Ce que l'essai demande au serveur : le couper, le rallumer. */
@MainActor func demander(_ quoi: String) async { print("§§" + quoi); fflush(stdout); _ = readLine() }
`;
const jouer = (programme: string, commandes: Record<string, () => unknown> = {}) => jouerSwift(app(), `${PAGE_SWIFT}\nEnvoisDesSources.commun.demarrer()\n${programme}`, { couper: s.couper, rallumer: s.rallumer, ...commandes });
const envois = () => s.recus.filter((r) => r.methode !== 'GET').map((r) => `${r.compte} ${r.methode} ${r.adresse}${r.corps?.nom !== undefined ? ` ${r.corps.nom}` : ''}`);

describe.skipIf(!avecSwift)('sur Apple', () => {
  it('les mêmes retouches que sur le web', async () => {
    const { formes, cas } = CAS;
    const lues = await jouerSwift(pourLaCible(compiler(atelier(s.base)).application!, 'apple'), `
struct Cas: Decodable { var nom: String; var forme: ValeurHumalis; var chemin: [String]?; var avant: ValeurHumalis; var apres: ValeurHumalis; var retouches: [RetoucheHumalis]; var ensuite: [RetoucheHumalis]?; var poser: [Pose]; struct Pose: Decodable { var forme: ValeurHumalis; var cle: String; var valeur: ValeurHumalis; var rend: ValeurHumalis } }
func forme(_ v: ValeurHumalis) -> FormeHumalis { if case .liste(let l) = v { return .liste(l[0].enTexte) }; return .fiche(v.enTexte) }
let cas = try! JSONDecoder().decode([Cas].self, from: Data(${JSON.stringify(JSON.stringify(cas)).replace(/\\u/g, '\\u')}.utf8))
for c in cas {
    let trouvees = RetoucheHumalis.differences(forme(c.forme), c.avant, c.apres, (cle: "lecture", chemin: c.chemin ?? []))
    let posees = c.poser.allSatisfy { RetoucheHumalis.poser(forme($0.forme), $0.valeur, $0.cle, c.retouches + (c.ensuite ?? [])) == $0.rend }
    print("§\\(trouvees == c.retouches ? "oui" : "NON \\(trouvees)") \\(posees ? "oui" : "NON")")
}`, {}, (code) => code.replace(/static let champs: \[String: \[String: FormeHumalis\]\] = \[[\s\S]*?\n {4}\]/, `static let champs: [String: [String: FormeHumalis]] = [${Object.entries(formes as Record<string, Record<string, string | string[]>>).map(([n, c]) => `"${n}": [${Object.entries(c).map(([k, f]) => `"${k}": ${Array.isArray(f) ? `.liste("${f[0]}")` : `.fiche("${f}")`}`).join(', ') || ':'}]`).join(', ')}]`));
    expect(lues).toEqual((cas as unknown[]).map(() => 'oui oui'));
  }, 240_000);

  it('coupé : l’écran change, tout est gardé, et part avant la relecture au retour, app fermée entre-temps', async () => {
    expect(await jouer(`
await ouvrirCompte("ada")
let p = Page(); await p.charger(); dire(p.vue)
await demander("couper")
dire(await p.changer("Un")); dire(await p.changer("Lin")); await p.lireAvis("a1"); await p.retirer("a2")
dire(p.vue); dire(Messages.commun.liste.map(\\.texte).filter { $0.hasPrefix("Pas de") }.joined(separator: "|"))
let q = Page(); await q.charger(); dire("rouverte : " + q.vue)
EnvoisDesSources.commun.oublierPourEssai()
let r = Page(); await r.charger(); dire("mémoire vide : " + r.vue)
await demander("rallumer")
await EnvoisDesSources.commun.reessayer()
let t = Page(); await t.charger(); await attendre(300); dire("au retour : " + t.vue + ", vues " + t.vues.joined(separator: ">"))
dire("il reste \\(EnvoisDesSources.commun.attendent)")`)).toEqual([
      'ada au départ, 3 non lues, a1 a2 a3', 'fait', 'fait', 'Lin, 2 non lues, a1 lue a3', 'Pas de réseau : ce sera envoyé dès que la connexion revient.',
      'rouverte : Lin, 2 non lues, a1 lue a3', 'mémoire vide : Lin, 2 non lues, a1 lue a3', 'au retour : Lin, 1 non lues, a1 lue a3, vues Lin', 'il reste 0',
    ]);
    expect(s.faits).toEqual(['ada PATCH /profil Un', 'ada PATCH /profil Lin', 'ada POST /avis/a1/lue', 'ada DELETE /avis/a2']);
    // Aucune lecture n'est passée avant les quatre envois, une fois le serveur revenu.
    const apres = s.recus.slice(s.recus.findIndex((r) => r.methode === 'PATCH')).map((r) => r.methode);
    expect(apres.slice(0, 4)).toEqual(['PATCH', 'PATCH', 'POST', 'DELETE']);
  }, 240_000);

  it('réponse perdue, refus immédiat, refus au retour, relais 502 et erreur 500', async () => {
    const lues = await jouer(`
await ouvrirCompte("ada")
let p = Page(); await p.charger()
await demander("perdre"); await p.lireAvis("a1"); await EnvoisDesSources.commun.reessayer(); await attendre(200); dire(p.vue)
await demander("refuser"); dire(await p.changer("Mauvais")); await attendre(300); dire(p.vue)
await demander("relais"); dire(await p.changer("Lin")); dire("il reste \\(EnvoisDesSources.commun.attendent)"); await EnvoisDesSources.commun.reessayer(); dire("il reste \\(EnvoisDesSources.commun.attendent)")
await demander("couper"); dire(await p.changer("Refusé")); let q = Page(); await q.charger(); dire(q.vue); await demander("rallumerEtRefuser")
await EnvoisDesSources.commun.reessayer(); await attendre(400); dire(q.vue); dire(Messages.commun.liste.map(\\.texte).filter { $0.hasPrefix("Un envoi") }.joined(separator: "|"))
await demander("cinqCents"); dire(await p.changer("Erreur")); await attendre(300); dire("il reste \\(EnvoisDesSources.commun.attendent)")`, {
      perdre: () => { s.suite.perdre = 1; }, refuser: () => { s.suite.refuser = [[422, { message: 'Ce nom est interdit' }]]; }, relais: () => { s.suite.refuser = [[502, 'Bad Gateway']]; },
      rallumerEtRefuser: async () => { s.suite.refuser = [[403, { message: 'Tu n’as plus ce droit.' }]]; await s.rallumer(); }, cinqCents: () => { s.suite.refuser = [[500, {}]]; },
    });
    expect(lues).toEqual([
      'ada au départ, 2 non lues, a1 lue a2 a3', 'refus : Ce nom est interdit.', 'ada au départ, 2 non lues, a1 lue a2 a3', 'fait', 'il reste 1', 'il reste 0',
      'fait', 'Refusé, 2 non lues, a1 lue a2 a3', 'Lin, 2 non lues, a1 lue a2 a3', 'Un envoi gardé a été refusé : Tu n’as plus ce droit.', "refus : Le serveur n'a pas répondu.", 'il reste 0',
    ]);
    const post = s.recus.filter((r) => r.methode === 'POST');
    expect(post).toHaveLength(2);
    expect(new Set(post.map((r) => r.cle)).size).toBe(1);
    expect(s.faits).toEqual(['ada POST /avis/a1/lue', 'ada PATCH /profil Lin']);
  }, 240_000);

  it('attaques : autre compte, jeton expiré, file retouchée', async () => {
    const lues = await jouer(`
await ouvrirCompte("ada")
let p = Page(); await p.charger()
await demander("couper"); dire(await p.changer("Lin"))
await Session.commun.seDeconnecter(); dire("sorti, il reste \\(EnvoisDesSources.commun.attendent)")
await demander("rallumer")
await ouvrirCompte("bob"); await EnvoisDesSources.commun.reessayer()
let q = Page(); await q.charger(); dire("bob voit " + q.vue)
await demander("rienDAda")
await Session.commun.seDeconnecter(); await ouvrirCompte("ada"); await EnvoisDesSources.commun.reessayer()
let r = Page(); await r.charger(); dire("ada revient : " + r.vue)
await demander("couper"); _ = await r.changer("Zoé"); await demander("perimer"); await demander("rallumer")
await EnvoisDesSources.commun.reessayer(); dire("jeton renouvelé, il reste \\(EnvoisDesSources.commun.attendent)")
await demander("couper"); _ = await r.changer("Eve")
let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
let f = FileManager.default.enumerator(at: d, includingPropertiesForKeys: nil)!.compactMap { $0 as? URL }.filter { $0.deletingLastPathComponent().lastPathComponent == "humalis-envois" }
var o = try! Data(contentsOf: f[0]); dire("lisible : \\(o.range(of: Data("Eve".utf8)) != nil)"); o[o.count / 2] ^= 1; try! o.write(to: f[0])
EnvoisDesSources.commun.oublierPourEssai(); await demander("rallumer"); await EnvoisDesSources.commun.reessayer(); dire("file retouchée, il reste \\(EnvoisDesSources.commun.attendent)")
for (m, a) in [("DELETE", "compte"), ("POST", "avis/a1/lue/../../cles"), ("POST", "avis/../lue"), ("PATCH", "//ailleurs/profil"), ("POST", "avis/a1?x=/lue")] { EnvoisDesSources.commun.ajouterPourEssai(m, a) }
await EnvoisDesSources.commun.reessayer(); dire("hors de la liste blanche, il reste \\(EnvoisDesSources.commun.attendent)")`, {
      rienDAda: () => { expect(envois()).toEqual([]); }, perimer: () => { s.perimes.add('ada'); },
    });
    expect(lues).toEqual([
      'fait', 'sorti, il reste 0', 'bob voit bob au départ, 3 non lues, a1 a2 a3', 'ada revient : Lin, 3 non lues, a1 a2 a3', 'jeton renouvelé, il reste 0',
      'lisible : false', 'file retouchée, il reste 0', 'hors de la liste blanche, il reste 0',
    ]);
    expect(s.faits).toEqual(['ada PATCH /profil Lin', 'ada PATCH /profil Zoé']);
  }, 240_000);
});
