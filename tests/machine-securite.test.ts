import { describe, it, expect } from 'vitest';
import { createHash, createHmac, generateKeyPairSync, sign } from 'node:crypto';
import { Machine } from '../src/machine/machine.js';
import { lireApiExterne } from '../src/cibles/serveur/api-externe.js';
import { lireCbor } from '../src/machine/serveur/securite.js';
import { programme } from './analyse/aide.js';

// « humalis lancer » : la double authentification et les clés d'accès, sur le contrat du serveur produit. La clé
// d'accès est fabriquée ici comme le ferait un appareil (CBOR, COSE, signature ES256), puis vérifiée par la machine.

const ADRESSE = 'http://localhost:5173';
const SOURCE = programme(
  'serveur "s" :', '>connexion par cle d\'acces', '>double authentification', '>donnee note :', '>>titre : texte', '>route "notes" :', '>>connecte peut lire note',
  '', 'page "a" :', '>titre "A"',
);

async function demarrer() {
  const machine = new Machine({ adresse: () => ADRESSE, lireApiExterne, journal: () => undefined });
  await machine.charger(SOURCE);
  const [essai] = machine.serveur!.comptesDEssai;
  const appeler = async (methode: string, chemin: string, corps?: unknown, jeton?: string) => {
    const r = await machine.traiter({ methode, chemin, requete: new URLSearchParams(), entetes: { ...(jeton ? { authorization: `Bearer ${jeton}` } : {}), cookie: 'astratra_csrf=essai', 'x-csrf-token': 'essai' }, corps });
    return { statut: r.statut, corps: typeof r.corps === 'string' && r.corps ? JSON.parse(r.corps) : r.corps };
  };
  return { machine, essai: essai!, appeler };
}

/** Le code à six chiffres d'un secret en base 32, au moment donné (RFC 6238). */
function code(base32: string, maintenant = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of base32) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const secret = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(Math.floor(maintenant / 30000)));
  const h = createHmac('sha1', secret).update(compteur).digest();
  return String(h.readUInt32BE(h[h.length - 1]! & 0x0f) & 0x7fffffff).slice(-6).padStart(6, '0');
}

/** Un encodeur CBOR minimal : ce qu'un appareil envoie. */
function cbor(v: unknown): Buffer {
  const tete = (genre: number, n: number) => (n < 24 ? Buffer.from([(genre << 5) | n]) : n < 256 ? Buffer.from([(genre << 5) | 24, n]) : Buffer.from([(genre << 5) | 25, n >> 8, n & 255]));
  if (typeof v === 'number') return v >= 0 ? tete(0, v) : tete(1, -1 - v);
  if (typeof v === 'string') return Buffer.concat([tete(3, Buffer.byteLength(v)), Buffer.from(v)]);
  if (Buffer.isBuffer(v)) return Buffer.concat([tete(2, v.length), v]);
  if (v instanceof Map) return Buffer.concat([tete(5, v.size), ...[...v].flatMap(([k, x]) => [cbor(k), cbor(x)])]);
  throw new Error('type non prévu');
}

describe('la machine : double authentification', () => {
  it('active le code, le demande à la connexion, refuse un faux code, accepte un code de secours une fois', async () => {
    const { machine, essai, appeler } = await demarrer();
    try {
      const connexion = await appeler('POST', '/auth/login', { email: essai.email, password: essai.motDePasse });
      const jeton = connexion.corps.data.token as string;
      expect((await appeler('GET', '/auth/double', undefined, jeton)).corps).toEqual({ actif: false, codesRestants: 0, motDePasseRequis: true });
      expect((await appeler('POST', '/auth/double/activer', { motDePasse: 'faux' }, jeton)).statut).toBe(403);
      const { secret, uri } = (await appeler('POST', '/auth/double/activer', { motDePasse: essai.motDePasse }, jeton)).corps;
      expect(uri).toMatch(/^otpauth:\/\/totp\/s:/);
      expect((await appeler('POST', '/auth/double/confirmer', { code: '000000' === code(secret) ? '111111' : '000000' }, jeton)).statut).toBe(401);
      const { codesSecours } = (await appeler('POST', '/auth/double/confirmer', { code: code(secret) }, jeton)).corps;
      expect(codesSecours).toHaveLength(10);

      // Le mot de passe juste ne suffit plus : une étape, pas de session.
      const etape = (await appeler('POST', '/auth/login', { email: essai.email, password: essai.motDePasse })).corps.data;
      expect(etape.etape).toBe('code');
      expect(etape.token).toBeUndefined();
      expect((await appeler('POST', '/auth/double/verifier', { jeton: etape.jeton, code: 'abcd-1234' })).statut).toBe(401);
      const fini = await appeler('POST', '/auth/double/verifier', { jeton: etape.jeton, code: codesSecours[0] });
      expect(fini.statut).toBe(200);
      expect(fini.corps.data.user.email).toBe(essai.email);
      // Un code de secours ne sert qu'une fois.
      const encore = (await appeler('POST', '/auth/login', { email: essai.email, password: essai.motDePasse })).corps.data;
      expect((await appeler('POST', '/auth/double/verifier', { jeton: encore.jeton, code: codesSecours[0] })).statut).toBe(401);
    } finally {
      machine.arreter();
    }
  });
});

describe('la machine : clés d’accès', () => {
  it('enregistre une clé, s’y connecte, refuse une signature fausse et une autre origine', async () => {
    const { machine, essai, appeler } = await demarrer();
    try {
      const jeton = (await appeler('POST', '/auth/login', { email: essai.email, password: essai.motDePasse })).corps.data.token as string;
      const options = (await appeler('POST', '/auth/cle-acces/inscription/options', { motDePasse: essai.motDePasse }, jeton)).corps;
      expect(options.rp.id).toBe('localhost');

      const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
      const jwk = publicKey.export({ format: 'jwk' });
      const id = Buffer.from('cle-de-test-0001');
      const cose = cbor(new Map<unknown, unknown>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x!, 'base64url')], [-3, Buffer.from(jwk.y!, 'base64url')]]));
      const rpId = createHash('sha256').update('localhost').digest();
      const longueur = Buffer.from([id.length >> 8, id.length & 255]);
      const authInscription = Buffer.concat([rpId, Buffer.from([0x45]), Buffer.alloc(4), Buffer.alloc(16), longueur, id, cose]);
      expect((lireCbor(cbor(new Map([['authData', authInscription]]))).valeur as Map<string, Buffer>).get('authData')!.length).toBe(authInscription.length);
      const client = (type: string, challenge: string, origin = ADRESSE) => Buffer.from(JSON.stringify({ type, challenge, origin })).toString('base64url');
      const inscription = await appeler('POST', '/auth/cle-acces/inscription/verifier', {
        reponse: { id: id.toString('base64url'), rawId: id.toString('base64url'), type: 'public-key', response: { clientDataJSON: client('webauthn.create', options.challenge), attestationObject: cbor(new Map<unknown, unknown>([['fmt', 'none'], ['attStmt', new Map()], ['authData', authInscription]])).toString('base64url') } },
        nom: 'Essai',
      }, jeton);
      expect(inscription.corps).toEqual({ verifie: true });
      expect((await appeler('GET', '/auth/cle-acces', undefined, jeton)).corps.map((c: { nom: string }) => c.nom)).toEqual(['Essai']);

      const signer = async (compteur: number, origine = ADRESSE, faux = false) => {
        const debut = (await appeler('POST', '/auth/cle-acces/connexion/options', {})).corps;
        const authData = Buffer.concat([rpId, Buffer.from([0x05]), Buffer.from([0, 0, 0, compteur])]);
        const clientData = client('webauthn.get', debut.options.challenge, origine);
        let signature = sign('sha256', Buffer.concat([authData, createHash('sha256').update(Buffer.from(clientData, 'base64url')).digest()]), privateKey);
        if (faux) signature = sign('sha256', Buffer.from('autre chose'), privateKey);
        return appeler('POST', '/auth/cle-acces/connexion/verifier', { ceremonie: debut.ceremonie, reponse: { id: id.toString('base64url'), response: { clientDataJSON: clientData, authenticatorData: authData.toString('base64url'), signature: signature.toString('base64url') } } });
      };
      const bonne = await signer(1);
      expect(bonne.statut).toBe(200);
      expect(bonne.corps.data.user.email).toBe(essai.email);
      expect((await signer(2, 'https://ailleurs.exemple')).statut).toBe(401);
      expect((await signer(3, ADRESSE, true)).statut).toBe(401);
      // Un compteur qui recule : la clé a peut-être été copiée.
      expect((await signer(1)).statut).toBe(401);
    } finally {
      machine.arreter();
    }
  });
});
