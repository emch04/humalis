/**
 * Les clés des mises à jour des applications Mac et Windows (« mises a jour depuis "https://…" »).
 *
 * Une paire Ed25519, lue par Sparkle (Mac) comme par NetSparkle (Windows) : la même signature sert aux deux. La clé
 * publique va dans le projet, à côté du fichier principal ; l'application n'installe que ce qui est signé par l'autre
 * moitié, la clé privée, qui reste chez la personne qui publie. Aucune primitive n'est écrite ici : node:crypto (OpenSSL).
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** À côté du fichier principal du programme. */
export const FICHIER_CLE_PUBLIQUE = 'mises-a-jour.pub';
export const FICHIER_CLE_PRIVEE = 'mises-a-jour.cle';

/** Une clé publique : 32 octets en base64, sur une ligne. Rend undefined si le texte n'en est pas une. */
export function lireClePublique(texte: string): string | undefined {
  const cle = texte.trim();
  return /^[A-Za-z0-9+/]{43}=$/.test(cle) && Buffer.from(cle, 'base64').toString('base64') === cle ? cle : undefined;
}

/** La clé publique d'une clé privée écrite par « creerClesApplication ». */
export function publiqueDe(privee: string): string {
  const graine = Buffer.from(privee.trim(), 'base64');
  if (graine.length !== 32) throw new Error('la clé privée des mises à jour est abîmée : 32 octets en base64 sont attendus.');
  const cle = createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), graine]), format: 'der', type: 'pkcs8' });
  return createPublicKey(cle).export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');
}

/** Crée la paire dans un dossier. Une clé déjà là n'est jamais remplacée : les applications installées ne connaissent qu'elle. */
export function creerClesApplication(dossier: string): { privee: string; publique: string; dejaLa: boolean } {
  const privee = join(dossier, FICHIER_CLE_PRIVEE);
  const publique = join(dossier, FICHIER_CLE_PUBLIQUE);
  if (existsSync(privee)) {
    writeFileSync(publique, `${publiqueDe(readFileSync(privee, 'utf8'))}\n`);
    return { privee, publique, dejaLa: true };
  }
  mkdirSync(dossier, { recursive: true });
  const graine = generateKeyPairSync('ed25519').privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32).toString('base64');
  writeFileSync(privee, `${graine}\n`, { mode: 0o600, flag: 'wx' });
  writeFileSync(publique, `${publiqueDe(graine)}\n`);
  return { privee, publique, dejaLa: false };
}
