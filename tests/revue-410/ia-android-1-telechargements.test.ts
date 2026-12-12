/**
 * Revue 4.1.0 — IA de l'appareil sur Android, constat (un modèle à télécharger piégé, ou un simple double appui) :
 * `IaAppareil.telechargerModeleVerifie` n'avait aucun verrou. Deux demandes du même modèle à la fois écrivaient dans le
 * même fichier partiel : la première, son empreinte vérifiée, rendait un fichier dans lequel la seconde écrivait encore
 * (le moteur chargeait des octets jamais vérifiés), puis la seconde effaçait le modèle rangé.
 *
 * Le vrai `IaAppareil.kt` produit tourne sur la JVM contre un faux serveur local ; le moteur est remplacé par un témoin
 * qui relève l'empreinte du fichier au moment où il le charge.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancIaAndroid, lignes, RAISON_JVM, type BancAndroid } from './aide-android-ia.js';

const MIO = 1024 * 1024;
const BON = Buffer.alloc(4 * MIO, 0x47);
const SHA_BON = createHash('sha256').update(BON).digest('hex');
const FAUX = Buffer.alloc(4 * MIO, 0x42);
const GROS = Buffer.alloc(12 * MIO, 0x5a);
const SHA_GROS = createHash('sha256').update(GROS).digest('hex');

const SOURCE = `ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"
ia "grande" sur l'appareil avec le modele "modeles/gros [fr éà].gguf"

page "notes" :
    titre "Notes"
    variable resume = ""
    variable avis = ""
    bouton "Résumer"
    bouton "Juger"
    texte resume
    texte avis
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "maison" "Résume" dans resume
    quand l'utilisateur clique sur "Juger" :
        demander a ia "grande" "Juge" dans avis
`;

const PRINCIPAL = String.raw`
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.CopyOnWriteArrayList

fun empreinte(f: File): String = if (!f.exists()) "absent" else MessageDigest.getInstance("SHA-256").digest(f.readBytes()).joinToString("") { "%02x".format(it) }

/** Un moteur met du temps à charger son modèle : le témoin relève ce que contient le fichier une seconde et demie après l'avoir reçu. */
class MoteurTemoin(private val attente: Long) : MoteurIaAppareilHumalis {
    val charges = CopyOnWriteArrayList<String>()
    override suspend fun executer(fichier: File, invite: String, consigne: String?, schemaJson: String?, grammaireGbnf: String?, recevoir: (Any?) -> Unit) {
        delay(attente)
        charges.add(empreinte(fichier))
        recevoir("réponse du modèle")
    }
}

suspend fun demander(nom: String): String = try {
    var recu = ""
    IaAppareil.demanderOuEchouer(nom, "Bonjour") { recu = texte(it) }
    "OK:" + recu
} catch (e: ErreurHumalis) { "REFUS:" + e.raison }

fun main(args: Array<String>): Unit = runBlocking {
    val cas = args[0]
    val moteur = MoteurTemoin(if (cas == "hostile") 1500 else 300)
    IaAppareil.moteurGguf = moteur
    if (cas == "hostile") {
        val premiere = async(Dispatchers.IO) { demander("maison") }
        delay(60)
        val seconde = async(Dispatchers.IO) { demander("maison") }
        println("premiere=" + premiere.await())
        // Sur l'ancien code, la seconde demande ne finit pas (le serveur ne finit jamais sa réponse) : on ne l'attend pas plus.
        val fin = kotlinx.coroutines.withTimeoutOrNull(4000) { seconde.await() }
        println("seconde=" + (fin ?: "SANS_FIN"))
    } else {
        val toutes = (0 until 4).map { async(Dispatchers.IO) { demander("grande") } }.awaitAll()
        println("reponses=" + toutes.joinToString("|"))
    }
    println("charges=" + moteur.charges.joinToString(","))
    System.out.flush()
    kotlin.system.exitProcess(0)
}
`;

describe.skipIf(RAISON_JVM !== undefined)(`Revue 4.1.0 — Android, IA de l’appareil : deux téléchargements du même modèle${RAISON_JVM ? ' (sauté : ' + RAISON_JVM + ')' : ''}`, () => {
  let serveur: Server;
  let banc: BancAndroid;
  const demandes = { hostile: 0, gros: 0 };

  beforeAll(async () => {
    serveur = createServer((req, res) => {
      res.on('error', () => {});
      if (req.url === '/hostile') {
        demandes.hostile += 1;
        if (demandes.hostile === 1) {
          // La première demande reçoit le bon modèle, après un court délai.
          res.writeHead(200, { 'content-length': String(BON.length) });
          setTimeout(() => res.end(BON), 300);
          return;
        }
        // La suivante reçoit d'autres octets, plus tard, et sa réponse ne finit jamais.
        res.writeHead(200, { 'content-length': String(FAUX.length) });
        res.flushHeaders();
        setTimeout(() => { if (!res.destroyed) res.write(FAUX.subarray(0, FAUX.length / 2)); }, 700);
        return;
      }
      if (req.url === '/gros') {
        demandes.gros += 1;
        res.writeHead(200, { 'content-length': String(GROS.length) });
        res.write(GROS.subarray(0, GROS.length / 2));
        setTimeout(() => res.end(GROS.subarray(GROS.length / 2)), 150);
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    const base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
    banc = bancIaAndroid('notes', SOURCE, {
      'modeles/petit.gguf': { adresse: `${base}/hostile`, sha256: SHA_BON, tailleMaxMo: 8 },
      'modeles/gros [fr éà].gguf': { adresse: `${base}/gros`, sha256: SHA_GROS, tailleMaxMo: 20 },
    }, PRINCIPAL);
  }, 300_000);

  afterAll(async () => {
    serveur?.closeAllConnections();
    await new Promise<void>((ok) => (serveur ? serveur.close(() => ok()) : ok()));
    if (banc) rmSync(banc.dossier, { recursive: true, force: true });
  });

  it('le moteur ne charge jamais que des octets vérifiés, même si une seconde demande reçoit autre chose', async () => {
    const r = await banc.lancer(['hostile']);
    expect(r.expire, r.stderr).toBe(false);
    expect(r.status, r.stderr).toBe(0);
    const res = lignes(r.stdout);
    // « charges » : ce que le moteur a trouvé dans le fichier au moment de le charger. Le modèle vérifié, les deux fois.
    expect(res).toEqual({ premiere: 'OK:réponse du modèle', seconde: 'OK:réponse du modèle', charges: `${SHA_BON},${SHA_BON}` });
    // Un seul téléchargement : la seconde demande a attendu la première, puis a trouvé le modèle rangé.
    expect(demandes.hostile).toBe(1);
    const range = join(banc.filesDir, 'humalis_modeles', `${SHA_BON}.gguf`);
    expect(existsSync(range) && readFileSync(range).equals(BON)).toBe(true);
    expect(readdirSync(join(banc.filesDir, 'humalis_modeles')).sort()).toEqual([`${SHA_BON}.gguf`]);
  }, 120_000);

  it('quatre demandes à la fois d’un gros modèle honnête réussissent toutes, avec un seul téléchargement', async () => {
    const r = await banc.lancer(['honnete']);
    expect(r.expire, r.stderr).toBe(false);
    expect(r.status, r.stderr).toBe(0);
    const res = lignes(r.stdout);
    expect(res).toEqual({
      reponses: Array.from({ length: 4 }, () => 'OK:réponse du modèle').join('|'),
      charges: Array.from({ length: 4 }, () => SHA_GROS).join(','),
    });
    expect(demandes.gros).toBe(1);
    const range = join(banc.filesDir, 'humalis_modeles', `${SHA_GROS}.gguf`);
    expect(existsSync(range) && readFileSync(range).equals(GROS)).toBe(true);
  }, 120_000);
});
