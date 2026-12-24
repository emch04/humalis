/**
 * Revue 4.1.0 — Android, une fiche venue d'ailleurs qui désigne un fichier (la piste 1 de la relecture de l'IA native).
 * « envoyer fichier », « avec l'image », « transcrire », « recadrer » et « lire tableau » ouvraient le « chemin » d'une fiche
 * tel quel : une fiche écrite par un autre compte, reçue du serveur puis donnée à « envoyer fichier », faisait partir un
 * fichier privé de l'application (vu sur un vrai Android 14, avec les deux formes d'envoi).
 *
 * Les vraies fonctions produites (`Lectures.kt`, `Serveur.imageIa`, `Serveur.televerserOuEchouer`) tournent sur la JVM.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { compiler } from '../../src/compilateur.js';
import { OUTILS_JVM, RAISON_JVM, lignes } from './aide-android-ia.js';

const SOURCE = `source "boutique" :
    adresse "https://exemple.fr"

page "piece" :
    titre "Pièce"
    variable piece = rien
    fichier "Choisir" dans piece accepte images
    bouton "Envoyer"
    bouton "Recadrer"
    quand l'utilisateur clique sur "Envoyer" :
        envoyer fichier piece vers "depot" de la source "boutique"
    quand l'utilisateur clique sur "Recadrer" :
        recadrer piece
`;

const produire = () => {
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const projet = genererProjetAndroid(r.application!, { nom: 'piece', source: 'piece.humalis' });
  return (fin: string) => [...projet.fichiers.entries()].find(([k]) => k.endsWith('/' + fin))?.[1] as string | undefined;
};

/** Une fonction membre du fichier produit, de son en-tête à son accolade fermante. */
const fonction = (code: string, entete: string) => {
  const debut = code.indexOf('    ' + entete);
  expect(debut, entete).toBeGreaterThan(0);
  return code.slice(debut, code.indexOf('\n    }\n', debut) + 7);
};

const bouchons = (serveur: string) => `
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext

class Contexte(val filesDir: File, val cacheDir: File)
object Messages { fun afficher(texte: String, genre: String) {} }
object Appli { lateinit var contexte: Contexte }
class Noms { fun recus(v: Any?) = v }
class SourceHumalis { val enveloppe: String? = null; val noms = Noms() }
fun lireReponse(corps: String, enveloppe: String?): Any? = lireJson(corps)
class Reponse(val code: Int, val corps: String)
object Session { val fins = 0; fun verifierEncoreLa(depart: Int) {} }
object Serveur {
    val envois = mutableListOf<String>()
    private fun adresseComplete(a: String, id: String?, s: SourceHumalis?, f: List<Pair<String, String>>) = a
    private suspend fun entetesDe(u: String, m: String, s: SourceHumalis?) = emptyMap<String, String>()
    private suspend fun refusDe(r: Reponse, s: SourceHumalis?) = ErreurHumalis("refus")
    private fun suivre(v: Any?, c: String?) = v
    private fun lireJson(t: String): Any? = t
    private fun envoyerOctets(url: String, entetes: Map<String, String>, contenu: File, mime: String, corpsBrut: Boolean, limite: String, debut: ByteArray, fin: ByteArray, progression: ((Double) -> Unit)?, methode: String): Reponse {
        envois.add(contenu.readText() + "|" + String(debut).substringAfter("\\r\\n").trimEnd().replace("\\r\\n", "~"))
        return Reponse(200, "ok")
    }
${fonction(serveur, 'private fun enTeteSur')
    .replace(/^ {4}private fun enTeteSur\(t: String\) = (.+)\n[\s\S]*$/, '    private fun enTeteSur(t: String) = $1\n')}
${fonction(serveur, 'suspend fun televerserOuEchouer')}
${fonction(serveur, 'fun imageIa')}
}

object PreuveRecente {
    val combien = 0
    fun demandee(code: Int, corps: String, s: SourceHumalis?) = false
    fun assurer(depuis: Int) {}
}
fun essayer(f: () -> Any?): String = try { f().toString() } catch (e: ErreurHumalis) { "REFUS:" + e.raison }
fun envoyer(chemin: String, nom: String = "a.png", mime: String = "image/png"): String {
    Serveur.envois.clear()
    val r = essayer { runBlocking { Serveur.televerserOuEchouer(fiche("chemin" to chemin, "nom" to nom, "mime" to mime), "depot") } }
    return if (Serveur.envois.isEmpty()) r else Serveur.envois.joinToString()
}
fun joindre(v: Any?): String = essayer { String(java.util.Base64.getDecoder().decode(Serveur.imageIa(v)["donnees"] as String)) + "|" + Serveur.imageIa(v)["type"] }

fun main(args: Array<String>) {
    val r = File(args[0])
    Appli.contexte = Contexte(File(r, "files"), File(r, "cache"))
    val prives = mapOf(
        "prive" to File(r, "files/secret.txt").path, "agents" to File(r, "files/humalis_agents/journal.json").path,
        "reglages" to File(r, "shared_prefs/reglages.xml").path, "autre_cache" to File(r, "cache/http/reponse").path,
        "remonte" to File(r, "cache/humalis/../../files/secret.txt").path, "lien" to File(r, "cache/humalis/lien.png").path,
        "dossier" to File(r, "cache/humalis").path, "voisin" to File(r, "cache/humalis-autre/x.png").path,
        "adresse" to "file://" + File(r, "files/secret.txt").path, "contenu" to "content://contacts/1", "relatif" to "secret.txt", "nul" to "a\\u0000b",
    )
    for ((nom, chemin) in prives) {
        println("envoi_" + nom + "=" + envoyer(chemin))
        println("image_" + nom + "=" + joindre(fiche("chemin" to chemin, "mime" to "image/png")))
        println("uri_" + nom + "=" + joindre(fiche("uri" to chemin, "mime" to "image/png")))
        println("texte_" + nom + "=" + joindre(chemin))
    }
    val photo = File(r, "cache/humalis/photo [2026] été.png").path
    println("ok_envoi=" + envoyer(photo, "été [2026].png"))
    println("ok_recu=" + envoyer(File(r, "cache/humalis-recus/reçu.jpg").path))
    println("ok_image=" + joindre(fiche("chemin" to photo, "mime" to "image/png")))
    println("ok_apercu=" + joindre("file://" + photo))
    println("ok_data=" + joindre("data:image/png;base64," + java.util.Base64.getEncoder().encodeToString("dessin".toByteArray())))
    FichiersGardes.retenir(File(r, "files/vue/mon export.pdf"))
    println("ok_retenu=" + envoyer(File(r, "files/vue/mon export.pdf").path, "x.pdf", "application/pdf"))
    println("entete=" + envoyer(photo, "a\\"\\r\\nX-Faux: 1\\r\\n\\r\\nb.png", "image/png\\r\\nX-Faux: 2"))
    println("gros=" + joindre(fiche("chemin" to File(r, "cache/humalis/grosse.png").path, "mime" to "image/png")))
    println("rien=" + envoyer(""))
}
`;

describe('Revue 4.1.0 — Android : le projet produit', () => {
  it('« recadrer » seul emporte aussi le lecteur que Captures.kt emploie (sinon le projet ne se construit pas)', () => {
    const lire = produire();
    expect(lire('Captures.kt')).toContain('LecteurHumalis(');
    expect(lire('Lecteurs.kt')).toContain('fun LecteurHumalis(');
  });

  it('aucune ouverture directe du « chemin » d’une fiche ne reste', () => {
    const lire = produire();
    expect(lire('Captures.kt')).toContain('FichiersGardes.ouvrir(chemin)');
    expect(lire('Captures.kt')).not.toMatch(/File\(chemin\)\.exists/);
    expect(lire('Serveur.kt')).not.toMatch(/java\.io\.File\(chemin/);
    expect(lire('Serveur.kt')).not.toMatch(/contentResolver\.openInputStream/);
  });
});

describe.skipIf(RAISON_JVM !== undefined)(`Revue 4.1.0 — Android : une fiche ne rouvre que les fichiers gardés par l’application${RAISON_JVM ? ' (sauté : ' + RAISON_JVM + ')' : ''}`, () => {
  let dossier = '';
  let res: Record<string, string> = {};

  beforeAll(() => {
    if ('raison' in OUTILS_JVM) return;
    const lire = produire();
    const gardes = lire('Lectures.kt')!;
    const paquet = /^package (.+)$/m.exec(gardes)![1]!;
    dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-r410-android-gardes-'));
    const a = (nom: string, contenu: string | Buffer) => { mkdirSync(join(dossier, 'appareil', nom, '..'), { recursive: true }); writeFileSync(join(dossier, 'appareil', nom), contenu); };
    a('files/secret.txt', 'SECRET');
    a('files/humalis_agents/journal.json', 'SECRET');
    a('shared_prefs/reglages.xml', 'SECRET');
    a('cache/http/reponse', 'SECRET');
    a('cache/humalis-autre/x.png', 'SECRET');
    a('cache/humalis/photo [2026] été.png', 'photo');
    a('cache/humalis-recus/reçu.jpg', 'recu');
    a('cache/humalis/grosse.png', Buffer.alloc(5 * 1024 * 1024 + 1, 7));
    a('files/vue/mon export.pdf', 'export');
    spawnSync('ln', ['-s', join(dossier, 'appareil/files/secret.txt'), join(dossier, 'appareil/cache/humalis/lien.png')]);

    writeFileSync(join(dossier, 'StubsAndroid.kt'), 'package android.util\nobject Base64 { const val NO_WRAP = 2\n    @JvmStatic fun encodeToString(b: ByteArray, o: Int): String = java.util.Base64.getEncoder().encodeToString(b) }\n');
    for (const nom of ['Valeurs.kt', 'Formats.kt', 'Lectures.kt']) writeFileSync(join(dossier, nom), lire(nom)!);
    writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}\n${bouchons(lire('Serveur.kt')!)}`);
    const comp = spawnSync(OUTILS_JVM.commande, [...OUTILS_JVM.options, '-cp', OUTILS_JVM.dependances.join(delimiter), '-d', 'essai.jar', 'StubsAndroid.kt', 'Valeurs.kt', 'Formats.kt', 'Lectures.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 240_000 });
    expect(comp.status, comp.stderr).toBe(0);
    const p = spawnSync(OUTILS_JVM.java, ['-cp', ['essai.jar', ...OUTILS_JVM.dependances].join(delimiter), `${paquet}.EssaiKt`, join(dossier, 'appareil')], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
    expect(p.status, p.stderr).toBe(0);
    res = lignes(p.stdout);
  }, 300_000);

  afterAll(() => { if (dossier) rmSync(dossier, { recursive: true, force: true }); });

  it('aucun fichier privé ne part, par aucun des chemins', () => {
    expect(Object.entries(res).filter(([, v]) => v.includes('SECRET'))).toEqual([]);
    for (const [cle, valeur] of Object.entries(res)) {
      if (cle.startsWith('envoi_')) expect([cle, valeur]).toEqual([cle, "REFUS:Le fichier n'a pas pu être lu."]);
      if (/^(image|uri|texte)_/.test(cle)) expect([cle, valeur]).toEqual([cle, 'REFUS:Aucune image à joindre.']);
    }
    expect(Object.keys(res).filter((c) => /^(envoi|image|uri|texte)_/.test(c))).toHaveLength(48);
  });

  it('l’usage normal reste : photo, fichier reçu, aperçu, dessin, fichier d’une vue écrite à la main', () => {
    expect(res.ok_envoi).toBe('photo|Content-Disposition: form-data; name="fichier"; filename="été [2026].png"~Content-Type: image/png');
    expect(res.ok_recu).toMatch(/^recu\|/);
    expect(res.ok_image).toBe('photo|image/png');
    expect(res.ok_apercu).toBe('photo|image/png');
    expect(res.ok_data).toBe('dessin|image/png');
    expect(res.ok_retenu).toMatch(/^export\|/);
    expect(res.gros).toBe("REFUS:L'image dépasse 5 Mo.");
    expect(res.rien).toBe("REFUS:Choisissez d'abord un fichier.");
  });

  it('un nom de fichier ou un type ne s’ajoute pas aux en-têtes du formulaire', () => {
    expect(res.entete).toBe('photo|Content-Disposition: form-data; name="fichier"; filename="a%22%0D%0AX-Faux: 1%0D%0A%0D%0Ab.png"~Content-Type: image/png%0D%0AX-Faux: 2');
  });
});
