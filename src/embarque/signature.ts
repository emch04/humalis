/**
 * La signature d'un micrologiciel pour la mise à jour à distance (« mettre a jour depuis "…" signee par "…" »).
 *
 * Le fichier servi à la carte est le micrologiciel suivi de sa signature : 64 octets, r puis s (ECDSA P-256 sur
 * SHA-256). La carte (carte-esp32.c) vérifie cette signature avec la clé publique écrite dans le fichier Humalis avant
 * d'installer quoi que ce soit ; la clé privée reste sur la machine qui construit.
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LONGUEUR_SIGNATURE = 64;

/** Une clé P-256, sinon une erreur qui le dit. */
function clePrivee(pem: string): KeyObject {
  const cle = createPrivateKey(pem);
  if (cle.asymmetricKeyType !== 'ec' || cle.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
    throw new Error('la clé de signature est une clé ECDSA P-256 (humalis signer cles <dossier> en crée une).');
  }
  return cle;
}

function clePublique(pem: string): KeyObject {
  const cle = createPublicKey(pem);
  if (cle.asymmetricKeyType !== 'ec' || cle.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
    throw new Error('la clé publique est une clé ECDSA P-256.');
  }
  return cle;
}

/**
 * Crée une paire de clés dans `dossier` : cle-privee.pem (lisible par son seul propriétaire) et cle-publique.pem (à
 * écrire dans le fichier Humalis). Ne remplace jamais une clé existante : les cartes déjà livrées gardent la leur.
 */
export function creerClesDeSignature(dossier: string): { privee: string; publique: string } {
  const privee = join(dossier, 'cle-privee.pem');
  const publique = join(dossier, 'cle-publique.pem');
  for (const f of [privee, publique]) if (existsSync(f)) throw new Error(`« ${f} » existe déjà : une clé n'est jamais remplacée (les cartes livrées vérifient avec l'ancienne).`);
  mkdirSync(dossier, { recursive: true });
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  writeFileSync(privee, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
  writeFileSync(publique, publicKey.export({ type: 'spki', format: 'pem' }), { flag: 'wx' });
  return { privee, publique };
}

/** Le micrologiciel suivi de sa signature (r puis s, 64 octets). */
export function signerMicrologiciel(micrologiciel: Buffer, pemPrivee: string): Buffer {
  const signature = sign('sha256', micrologiciel, { key: clePrivee(pemPrivee), dsaEncoding: 'ieee-p1363' });
  return Buffer.concat([micrologiciel, signature]);
}

/** Vérifie un fichier signé comme le fait la carte. */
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
