// Revue de sécurité de la 4.0.0, zone 10. Un authentificateur simulé, pour jouer une vraie cérémonie de clé d'accès contre
// le serveur produit : une clé P-256 (WebAuthn, attestation « none ») et, s'il est hybride, une clé ML-DSA-65 présentée
// dans l'extension « astratraPq », avec les contextes du pack (@astratra/security, webauthn.js).
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
const sha256 = (d) => createHash('sha256').update(d).digest();
export const b64 = (o) => Buffer.from(o).toString('base64url');
const tete = (majeur, n) => (n < 24 ? Buffer.from([(majeur << 5) | n]) : n < 256 ? Buffer.from([(majeur << 5) | 24, n]) : Buffer.from([(majeur << 5) | 25, n >> 8, n & 255]));
const cbor = (v) => {
  if (typeof v === 'number') return v >= 0 ? tete(0, v) : tete(1, -1 - v);
  if (Buffer.isBuffer(v)) return Buffer.concat([tete(2, v.length), v]);
  if (typeof v === 'string') return Buffer.concat([tete(3, Buffer.byteLength(v)), Buffer.from(v)]);
  if (v instanceof Map) return Buffer.concat([tete(5, v.size), ...[...v].flatMap(([k, x]) => [cbor(k), cbor(x)])]);
  throw new Error('cbor');
};
export const CONTEXTES = { create: Buffer.from('astratra-webauthn-pq-v1 create'), get: Buffer.from('astratra-webauthn-pq-v1 get') };
export function authentificateur({ hybride = true, origine = 'https://site.essai.test', rp = 'site.essai.test' } = {}) {
  const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pq = hybride ? generateKeyPairSync('ml-dsa-65') : null;
  const id = randomBytes(20);
  const jwk = ec.publicKey.export({ format: 'jwk' });
  let compteur = 0;
  const client = (type, defi) => Buffer.from(JSON.stringify({ type, challenge: defi, origin: origine, crossOrigin: false }));
  const moi = {
    id: b64(id), ec, pq, origine,
    pqPublique: pq ? Buffer.from(pq.publicKey.export({ format: 'jwk' }).pub, 'base64url') : null,
    signerPq: (octets, contexte) => sign(null, octets, { key: pq.privateKey, context: contexte }),
    /** La réponse d'enregistrement ; « modifier » retouche avant l'envoi. */
    enregistrer(options, { avecPq = hybride, idImpose } = {}) {
      const identifiant = idImpose ? Buffer.from(idImpose, 'base64url') : id;
      const cose = cbor(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, 'base64url')], [-3, Buffer.from(jwk.y, 'base64url')]]));
      const longueur = Buffer.alloc(2); longueur.writeUInt16BE(identifiant.length);
      const authData = Buffer.concat([sha256(rp), Buffer.from([0x45]), Buffer.alloc(4), Buffer.alloc(16), longueur, identifiant, cose]);
      const attestation = cbor(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]));
      const clientDataJSON = client('webauthn.create', options.challenge);
      return {
        id: b64(identifiant), rawId: b64(identifiant), type: 'public-key', authenticatorAttachment: 'platform',
        response: { clientDataJSON: b64(clientDataJSON), attestationObject: b64(attestation), transports: ['internal'] },
        clientExtensionResults: avecPq ? { astratraPq: { alg: 'ML-DSA-65', publicKey: b64(moi.pqPublique), signature: b64(moi.signerPq(Buffer.concat([attestation, sha256(clientDataJSON)]), CONTEXTES.create)) } } : {},
      };
    },
    /** La réponse de connexion. */
    connecter(options, { avecPq = hybride, compte, contexte = CONTEXTES.get } = {}) {
      compteur += 1;
      const n = Buffer.alloc(4); n.writeUInt32BE(compteur);
      const authenticatorData = Buffer.concat([sha256(rp), Buffer.from([0x05]), n]);
      const clientDataJSON = client('webauthn.get', options.challenge);
      const signes = Buffer.concat([authenticatorData, sha256(clientDataJSON)]);
      return {
        id: b64(id), rawId: b64(id), type: 'public-key', authenticatorAttachment: 'platform',
        response: { clientDataJSON: b64(clientDataJSON), authenticatorData: b64(authenticatorData), signature: b64(sign('sha256', signes, ec.privateKey)), ...(compte ? { userHandle: b64(Buffer.from(compte)) } : {}) },
        clientExtensionResults: avecPq ? { astratraPq: { alg: 'ML-DSA-65', signature: b64(moi.signerPq(signes, contexte)) } } : {},
      };
    },
  };
  return moi;
}
