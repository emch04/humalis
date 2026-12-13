/**
 * La signature d'un micrologiciel pour la mise à jour à distance (« mettre a jour depuis "…" signee par "…" »).
 *
 * Le format hybride HMUP (version 1), que la carte (carte-esp32.c) vérifie avant d'installer quoi que ce soit ; tous les
 * nombres en gros-boutiste :
 *
 *   0   4  « HMUP »
 *   4   1  version du format (1)
 *   5   1  nombre de signatures (2)
 *   6   2  longueur de l'en-tête (46)
 *   8   4  numéro de version du micrologiciel (1 et plus) : la carte refuse un numéro plus petit que le sien (anti-retour)
 *   12  4  longueur du micrologiciel
 *   16  15 par signature : algorithme (1 = ECDSA P-256 sur SHA-256, r‖s ; 2 = ML-DSA-65), longueur de la signature (2
 *          octets), identifiant de la clé (12 octets : le début de l'empreinte SHA-256 de la clé publique, comme l'enveloppe)
 *   46     le micrologiciel, puis les signatures, dans l'ordre de l'en-tête (64 puis 3 309 octets)
 *
 * Les deux signatures portent sur le même message : « humalis-micrologiciel », un octet nul, l'en-tête, le micrologiciel.
 * ECDSA signe son empreinte SHA-256 ; ML-DSA-65 le signe tout entier (ML-DSA pur, FIPS 204), avec l'étiquette en contexte.
 * Ce que la carte accepte (format, algorithmes, ordre, clés) vient de la clé écrite dans le programme, jamais du fichier :
 * un fichier qui annonce autre chose est refusé.
 *
 * Le format classique : le micrologiciel suivi de sa signature ECDSA (64 octets). Il ne sert plus qu'à la
 * dernière mise à jour des cartes déjà livrées, vers un micrologiciel qui connaît le format hybride (« --classique »).
 *
 * La clé privée reste sur la machine qui construit ; aucune primitive n'est écrite ici : node:crypto (OpenSSL) signe.
 */
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPERE_VERSION } from './mise-a-jour-carte.js';

const LONGUEUR_SIGNATURE = 64;

/**
 * Le numéro qu'un micrologiciel porte (« humalis compile … --version 3 »), lu dans le binaire ; undefined s'il n'en
 * porte pas. La carte s'en sert comme plancher de l'anti-retour : le fichier signé doit porter le même numéro.
 */
export function versionDuMicrologiciel(micrologiciel: Buffer): number | undefined {
  const i = micrologiciel.indexOf(REPERE_VERSION, 0, 'latin1');
  if (i < 0) return undefined;
  const m = /^[1-9][0-9]{0,9}/.exec(micrologiciel.subarray(i + REPERE_VERSION.length, i + REPERE_VERSION.length + 11).toString('latin1'));
  return m ? Number(m[0]) : undefined;
}
export const ETIQUETTE_MICROLOGICIEL = 'humalis-micrologiciel';
export const VERSION_HMUP = 1;
export const LONGUEUR_ENTETE_HMUP = 16 + 15 * 2;
/** Les algorithmes du format, dans l'ordre exigé par la carte : identifiant sur le fil, longueur de la signature. */
export const ALGORITHMES_HMUP = [
  { nom: 'ES256', id: 1, longueur: 64 },
  { nom: 'ML-DSA-65', id: 2, longueur: 3309 },
] as const;
const LONGUEUR_SIGNATURES = ALGORITHMES_HMUP.reduce((s, a) => s + a.longueur, 0);
/** Au-delà, ce n'est plus un micrologiciel d'ESP32 (la flash la plus grande fait 16 Mo). */
const LONGUEUR_MAX = 16 * 1024 * 1024;

const estEcdsa = (cle: KeyObject) => cle.asymmetricKeyType === 'ec' && cle.asymmetricKeyDetails?.namedCurve === 'prime256v1';
const estMlDsa = (cle: KeyObject) => cle.asymmetricKeyType === 'ml-dsa-65';

/** Une clé P-256, sinon une erreur qui le dit. */
function clePrivee(pem: string): KeyObject {
  const cle = createPrivateKey(pem);
  if (!estEcdsa(cle)) throw new Error('la clé de signature est une clé ECDSA P-256 (humalis signer cles <dossier> en crée une).');
  return cle;
}

function clePriveeMlDsa(pem: string): KeyObject {
  const cle = createPrivateKey(pem);
  if (!estMlDsa(cle)) throw new Error('la seconde clé de signature est une clé ML-DSA-65 (humalis signer cles <dossier> en crée une).');
  return cle;
}

function clePublique(pem: string): KeyObject {
  const cle = createPublicKey(pem);
  if (!estEcdsa(cle)) throw new Error('la clé publique est une clé ECDSA P-256.');
  return cle;
}

/** Le début de l'empreinte SHA-256 de la clé publique (SPKI, DER) : 12 octets, ceux de l'identifiant de l'enveloppe. */
export const identifiantDeCle = (cle: KeyObject): Buffer => createHash('sha256').update(cle.export({ type: 'spki', format: 'der' })).digest().subarray(0, 12);

/**
 * Le texte de la clé publique (le contenu de cle-publique.pem, sur une ligne ou plusieurs) : la clé ECDSA P-256, puis la
 * clé ML-DSA-65 pour le format hybride. Une clé ECDSA seule : l'ancien format, pour un projet pas encore passé à l'hybride.
 */
export function lireClesPubliques(texte: string): { ecdsa: KeyObject; mlDsa?: KeyObject } {
  const blocs = [...texte.matchAll(/-----BEGIN PUBLIC KEY-----([\s\S]*?)-----END PUBLIC KEY-----/g)].map((m) => m[1]!.replace(/\s/g, ''));
  if (blocs.length === 0 || blocs.length > 2) throw new Error('le texte de la clé publique contient la clé ECDSA P-256, puis la clé ML-DSA-65 : deux clés au plus.');
  const cles = blocs.map((b64) => createPublicKey({ key: Buffer.from(b64, 'base64'), format: 'der', type: 'spki' }));
  if (!estEcdsa(cles[0]!)) throw new Error('la première clé du texte est la clé ECDSA P-256.');
  if (cles.length === 2 && !estMlDsa(cles[1]!)) throw new Error('la seconde clé du texte est la clé ML-DSA-65.');
  return cles.length === 2 ? { ecdsa: cles[0]!, mlDsa: cles[1]! } : { ecdsa: cles[0]! };
}

/**
 * Crée les clés dans `dossier` : cle-privee.pem (ECDSA P-256) et cle-privee-ml-dsa.pem (ML-DSA-65), lisibles par leur
 * seul propriétaire, et cle-publique.pem (les deux clés publiques, à écrire dans le fichier Humalis). Ne remplace jamais
 * une clé existante : un dossier d'avant les signatures hybrides (la paire ECDSA seule) est complété, et sa clé ECDSA reste, car les cartes
 * déjà livrées vérifient avec elle la dernière mise à jour classique.
 */
export function creerClesDeSignature(dossier: string): { privee: string; priveeMlDsa: string; publique: string; completee: boolean } {
  const privee = join(dossier, 'cle-privee.pem');
  const priveeMlDsa = join(dossier, 'cle-privee-ml-dsa.pem');
  const publique = join(dossier, 'cle-publique.pem');
  if (existsSync(priveeMlDsa)) throw new Error(`« ${priveeMlDsa} » existe déjà : une clé n'est jamais remplacée (les cartes livrées vérifient avec l'ancienne).`);
  const ancienne = existsSync(privee) && existsSync(publique);
  if (ancienne) {
    // Un dossier d'avant les signatures hybrides : la paire ECDSA est là, et sa clé publique seule.
    const texte = readFileSync(publique, 'utf8');
    const cles = lireClesPubliques(texte);
    if (cles.mlDsa) throw new Error(`« ${publique} » contient déjà une clé ML-DSA-65 sans sa clé privée : rien n'est changé.`);
    if (!createPublicKey(clePrivee(readFileSync(privee, 'utf8'))).equals(cles.ecdsa)) throw new Error(`« ${privee} » et « ${publique} » ne sont pas de la même paire : rien n'est changé.`);
  } else {
    for (const f of [privee, publique]) if (existsSync(f)) throw new Error(`« ${f} » existe déjà : une clé n'est jamais remplacée (les cartes livrées vérifient avec l'ancienne).`);
  }
  mkdirSync(dossier, { recursive: true });
  const pq = generateKeyPairSync('ml-dsa-65');
  writeFileSync(priveeMlDsa, pq.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
  const publiquePq = pq.publicKey.export({ type: 'spki', format: 'pem' }) as string;
  if (ancienne) {
    const texte = readFileSync(publique, 'utf8');
    appendFileSync(publique, (texte.endsWith('\n') ? '' : '\n') + publiquePq);
  } else {
    const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    writeFileSync(privee, ec.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
    writeFileSync(publique, (ec.publicKey.export({ type: 'spki', format: 'pem' }) as string) + publiquePq, { flag: 'wx' });
  }
  return { privee, priveeMlDsa, publique, completee: ancienne };
}

/** Le message que les deux signatures couvrent : l'étiquette, un octet nul, l'en-tête et le micrologiciel. */
const messageSigne = (enteteEtMicrologiciel: Buffer): Buffer => Buffer.concat([Buffer.from(`${ETIQUETTE_MICROLOGICIEL}\0`, 'latin1'), enteteEtMicrologiciel]);

/** Le fichier hybride HMUP : l'en-tête, le micrologiciel, la signature ECDSA, puis la signature ML-DSA-65. */
export function signerMicrologicielHybride(micrologiciel: Buffer, options: { privee: string; priveeMlDsa: string; version: number }): Buffer {
  const { version } = options;
  if (!Number.isInteger(version) || version < 1 || version > 0xffffffff) throw new Error('le numéro de version est un entier, au moins 1 (et moins de 4 294 967 296).');
  if (micrologiciel.length === 0) throw new Error('le micrologiciel est vide.');
  if (micrologiciel.length > LONGUEUR_MAX) throw new Error('le micrologiciel dépasse 16 Mo.');
  const ec = clePrivee(options.privee);
  const pq = clePriveeMlDsa(options.priveeMlDsa);
  const entete = Buffer.alloc(LONGUEUR_ENTETE_HMUP);
  entete.write('HMUP', 0, 'latin1');
  entete[4] = VERSION_HMUP;
  entete[5] = ALGORITHMES_HMUP.length;
  entete.writeUInt16BE(LONGUEUR_ENTETE_HMUP, 6);
  entete.writeUInt32BE(version, 8);
  entete.writeUInt32BE(micrologiciel.length, 12);
  [createPublicKey(ec), createPublicKey(pq)].forEach((cle, i) => {
    const a = ALGORITHMES_HMUP[i]!;
    entete[16 + 15 * i] = a.id;
    entete.writeUInt16BE(a.longueur, 17 + 15 * i);
    identifiantDeCle(cle).copy(entete, 19 + 15 * i);
  });
  const corps = Buffer.concat([entete, micrologiciel]);
  const message = messageSigne(corps);
  const sigEc = sign('sha256', message, { key: ec, dsaEncoding: 'ieee-p1363' });
  const sigPq = sign(null, message, { key: pq, context: Buffer.from(ETIQUETTE_MICROLOGICIEL, 'latin1') });
  return Buffer.concat([corps, sigEc, sigPq]);
}

export type RaisonDuRefusHmup =
  | 'format'
  | 'version-du-format'
  | 'algorithme'
  | 'cle-inconnue'
  | 'longueur'
  | 'version-ancienne'
  | 'deja-installee'
  | 'signature-ecdsa'
  | 'signature-ml-dsa'
  | 'cle-classique-seule';

/**
 * Juge un fichier comme la carte, dans le même ordre : l'en-tête d'abord (format, algorithmes et clés attendus, longueur,
 * anti-retour), puis les deux signatures. `versionGardee` : le numéro que la carte garde (0 si elle n'en a pas encore).
 */
export function verifierHmup(fichier: Buffer, textePublic: string, versionGardee = 0): { valide: true; version: number; micrologiciel: Buffer } | { valide: false; raison: RaisonDuRefusHmup } {
  const refus = (raison: RaisonDuRefusHmup) => ({ valide: false as const, raison });
  const cles = lireClesPubliques(textePublic);
  if (!cles.mlDsa) return refus('cle-classique-seule');
  const L = LONGUEUR_ENTETE_HMUP;
  if (fichier.length < 6 || fichier.toString('latin1', 0, 4) !== 'HMUP') return refus('format');
  if (fichier[4] !== VERSION_HMUP) return refus('version-du-format');
  if (fichier.length < L || fichier[5] !== ALGORITHMES_HMUP.length || fichier.readUInt16BE(6) !== L) return refus('format');
  const version = fichier.readUInt32BE(8);
  if (version === 0) return refus('format');
  const attendues = [cles.ecdsa, cles.mlDsa];
  for (let i = 0; i < ALGORITHMES_HMUP.length; i++) {
    const a = ALGORITHMES_HMUP[i]!;
    if (fichier[16 + 15 * i] !== a.id || fichier.readUInt16BE(17 + 15 * i) !== a.longueur) return refus('algorithme');
  }
  for (let i = 0; i < ALGORITHMES_HMUP.length; i++) {
    if (!fichier.subarray(19 + 15 * i, 31 + 15 * i).equals(identifiantDeCle(attendues[i]!))) return refus('cle-inconnue');
  }
  const longueur = fichier.readUInt32BE(12);
  if (longueur === 0 || longueur > LONGUEUR_MAX || fichier.length !== L + longueur + LONGUEUR_SIGNATURES) return refus('longueur');
  if (version < versionGardee) return refus('version-ancienne');
  if (version === versionGardee) return refus('deja-installee');
  const message = messageSigne(fichier.subarray(0, L + longueur));
  const sigEc = fichier.subarray(L + longueur, L + longueur + 64);
  const sigPq = fichier.subarray(L + longueur + 64);
  if (!verify('sha256', message, { key: cles.ecdsa, dsaEncoding: 'ieee-p1363' }, sigEc)) return refus('signature-ecdsa');
  if (!verify(null, message, { key: cles.mlDsa, context: Buffer.from(ETIQUETTE_MICROLOGICIEL, 'latin1') }, sigPq)) return refus('signature-ml-dsa');
  return { valide: true, version, micrologiciel: fichier.subarray(L, L + longueur) };
}

/** Le format classique : le micrologiciel suivi de sa signature (r puis s, 64 octets). */
export function signerMicrologiciel(micrologiciel: Buffer, pemPrivee: string): Buffer {
  const signature = sign('sha256', micrologiciel, { key: clePrivee(pemPrivee), dsaEncoding: 'ieee-p1363' });
  return Buffer.concat([micrologiciel, signature]);
}

/** Vérifie un fichier classique comme le fait la carte. */
export function verifierMicrologiciel(signe: Buffer, pemPublique: string): boolean {
  if (signe.length <= LONGUEUR_SIGNATURE) return false;
  const corps = signe.subarray(0, signe.length - LONGUEUR_SIGNATURE);
  const signature = signe.subarray(signe.length - LONGUEUR_SIGNATURE);
  return verify('sha256', corps, { key: clePublique(pemPublique), dsaEncoding: 'ieee-p1363' }, signature);
}

/** Le point public non compressé (65 octets : 0x04, X, Y), celui que la carte importe. */
export function pointPublic(pemPublique: string): Buffer {
  const jwk = clePublique(pemPublique).export({ format: 'jwk' });
  return Buffer.concat([Buffer.from([0x04]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]);
}
