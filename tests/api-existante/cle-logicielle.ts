import { createHash, createSign, generateKeyPairSync, randomBytes, type KeyObject } from 'node:crypto';

/**
 * Une clé d'accès logicielle : elle répond à navigator.credentials comme le ferait un appareil, avec une vraie clé P-256.
 * Les packs Astratra vérifient pour de vrai ce qu'elle signe (origine, domaine, défi, compteur).
 */
const sha256 = (d: Buffer | string) => createHash('sha256').update(d).digest();
const octets = (v: ArrayBuffer | Uint8Array) => Buffer.from(v instanceof Uint8Array ? v : new Uint8Array(v));
const tampon = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

function cbor(v: unknown): Buffer {
  const tete = (majeur: number, n: number) => (n < 24 ? Buffer.from([(majeur << 5) | n]) : n < 256 ? Buffer.from([(majeur << 5) | 24, n]) : Buffer.from([(majeur << 5) | 25, n >> 8, n & 255]));
  if (typeof v === 'number') return v >= 0 ? tete(0, v) : tete(1, -1 - v);
  if (typeof v === 'string') return Buffer.concat([tete(3, Buffer.byteLength(v)), Buffer.from(v)]);
  if (v instanceof Uint8Array) return Buffer.concat([tete(2, v.length), v]);
  const paires = [...(v as Map<unknown, unknown>)];
  return Buffer.concat([tete(5, paires.length), ...paires.flatMap(([c, x]) => [cbor(c), cbor(x)])]);
}

export function creerAppareil(origine: string) {
  const cles = new Map<string, { privee: KeyObject; compteur: number; utilisateur: Buffer }>();
  const appareil = {
    cles,
    /** « annuler » : la personne ferme la fenêtre du système. */
    annuler: false,
    /** La clé n'est plus sur cet appareil : créer marche, signer se ferme sans réponse. */
    annulerSignature: false,
    demandes: [] as string[],
    /** Un identifiant dont la forme en base64url contient « -- » (un filtre le prendrait pour du SQL). */
    tirets: false,
    async create({ publicKey: o }: any) {
      appareil.demandes.push('creer');
      if (appareil.annuler) throw Object.assign(new Error('annulée'), { name: 'NotAllowedError' });
      // Une vraie clé sur quelques dizaines contient « -- » : ici, seulement quand l'essai le demande.
      for (;;) {
        const neuve = appareil.naitre(o);
        if (Buffer.from(neuve.response.attestationObject).toString('base64url').includes('--') === appareil.tirets) return neuve;
        cles.delete(neuve.id);
      }
    },
    naitre(o: any) {
      const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
      const id = appareil.tirets ? Buffer.concat([Buffer.from([0xfb, 0xef, 0xbe, 0xfb]), randomBytes(16)]) : randomBytes(16);
      cles.set(id.toString('base64url'), { privee: privateKey, compteur: 1, utilisateur: octets(o.user.id) });
      const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
      const cose = cbor(new Map<unknown, unknown>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, 'base64url')], [-3, Buffer.from(jwk.y, 'base64url')]]));
      const longueur = Buffer.alloc(2);
      longueur.writeUInt16BE(id.length);
      const donnees = Buffer.concat([sha256(o.rp.id), Buffer.from([0x45, 0, 0, 0, 1]), Buffer.alloc(16), longueur, id, cose]);
      const client = Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: octets(o.challenge).toString('base64url'), origin: origine, crossOrigin: false }));
      const attestation = cbor(new Map<unknown, unknown>([['fmt', 'none'], ['attStmt', new Map()], ['authData', donnees]]));
      return { id: id.toString('base64url'), rawId: tampon(id), type: 'public-key', authenticatorAttachment: 'platform', getClientExtensionResults: () => ({}), response: { clientDataJSON: tampon(client), attestationObject: tampon(attestation), getTransports: () => ['internal'] } };
    },
    async get({ publicKey: o }: any) {
      appareil.demandes.push('signer');
      if (appareil.annuler || appareil.annulerSignature) throw Object.assign(new Error('annulée'), { name: 'NotAllowedError' });
      const permises = (o.allowCredentials ?? []).map((c: any) => octets(c.id).toString('base64url'));
      const id = [...cles.keys()].find((c) => permises.length === 0 || permises.includes(c));
      if (!id) throw Object.assign(new Error('aucune clé'), { name: 'NotAllowedError' });
      const cle = cles.get(id)!;
      cle.compteur++;
      const compteur = Buffer.alloc(4);
      compteur.writeUInt32BE(cle.compteur);
      const donnees = Buffer.concat([sha256(o.rpId), Buffer.from([0x05]), compteur]);
      const client = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: octets(o.challenge).toString('base64url'), origin: origine, crossOrigin: false }));
      const signature = createSign('sha256').update(Buffer.concat([donnees, sha256(client)])).sign(cle.privee);
      return { id, rawId: tampon(Buffer.from(id, 'base64url')), type: 'public-key', authenticatorAttachment: 'platform', getClientExtensionResults: () => ({}), response: { clientDataJSON: tampon(client), authenticatorData: tampon(donnees), signature: tampon(signature), userHandle: tampon(cle.utilisateur) } };
    },
  };
  return appareil;
}
