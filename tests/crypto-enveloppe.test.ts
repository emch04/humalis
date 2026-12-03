import { describe, expect, it } from 'vitest';
import { createHash, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { ALGORITHMES, creerEnveloppe, entreeSignee, idDeCle, type ReglagesEnveloppe } from '../src/crypto/enveloppe.js';

/**
 * L'enveloppe signée du compilateur (PQ0, agilité) : le même format que le jumeau du pack de sécurité et que la
 * signature entre services du code produit. Les essais d'attaque d'abord : ancien format, rotation, « alg » changé,
 * « kid » inconnu ou révoqué, en-tête tronqué, version abaissée, usage échangé, signature retirée, fuzzing.
 */
const paire = () => generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const b64 = (valeur: unknown) => Buffer.from(JSON.stringify(valeur)).toString('base64url');
const lire = (partie: string) => JSON.parse(Buffer.from(partie, 'base64url').toString('utf8')) as Record<string, unknown>;
const A = paire();
const B = paire();
const reglages = (en: Partial<ReglagesEnveloppe> = {}): ReglagesEnveloppe => ({
  usage: 'service',
  politique: 'classique',
  algorithmes: ['ES256'],
  clesDeSignature: { ES256: A.privateKey },
  clesDeVerification: [{ alg: 'ES256', cle: A.publicKey }, { alg: 'ES256', cle: B.publicKey }],
  ...en,
});

/** Un vecteur signé par le jumeau du pack de sécurité (createEnvelope) : les deux lisent le même format. */
const VECTEUR = {
  usage: 'service',
  publicKey: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEE4Xw8Mb89E+LPdMKs17JOqFePKMx\njvh6ogDC21JTiBYPnc+K3S1k5TQTG1KwLIfaQuRAi4zKn4/v6Q33HmaFXQ==\n-----END PUBLIC KEY-----\n',
  body: '{"de":"catalogue","vers":"commandes","numero":"vecteur-1"}',
  envelope:
    'eyJ2IjoxLCJ1Ijoic2VydmljZSIsImFsZyI6WyJFUzI1NiJdLCJraWQiOlsiTTV5N0M3LVV6TUhSV0IxUCJdfQ.eyJkZSI6ImNhdGFsb2d1ZSIsInZlcnMiOiJjb21tYW5kZXMiLCJudW1lcm8iOiJ2ZWN0ZXVyLTEifQ.6JkAM3szmlvPZuOHKsmpvkUhcYAXEtvMN_7R-ie-EHUabncxK8itm_A6G0sPEV1qa3cXX2SWkPt2ZO9g17fT3g',
};

describe("l'enveloppe : le format", () => {
  it('en-tête signé (v, u, alg, kid), corps, une signature par algorithme', () => {
    const env = creerEnveloppe(reglages());
    const scelle = env.sceller('{"de":"catalogue"}');
    const [entete, corps, signature, ...reste] = scelle.split('.') as [string, string, string, ...string[]];
    expect(reste).toEqual([]);
    expect(lire(entete)).toEqual({ v: 1, u: 'service', alg: ['ES256'], kid: [idDeCle(A.publicKey)] });
    expect(Buffer.from(corps, 'base64url').toString()).toBe('{"de":"catalogue"}');
    expect(Buffer.from(signature, 'base64url')).toHaveLength(64);
    const ouvert = env.ouvrir(scelle);
    expect(ouvert.valide && ouvert.corps.toString()).toBe('{"de":"catalogue"}');
  });

  it("l'identifiant d'une clé est l'empreinte SHA-256 tronquée de sa clé publique", () => {
    const attendu = createHash('sha256').update(createPublicKey(A.publicKey).export({ type: 'spki', format: 'der' })).digest('base64url').slice(0, 16);
    expect(idDeCle(A.publicKey)).toBe(attendu);
    expect(idDeCle(A.privateKey)).toBe(attendu);
  });

  it('lit le vecteur signé par le jumeau du pack de sécurité', () => {
    const env = creerEnveloppe({ usage: 'service', politique: 'classique', algorithmes: ['ES256'], clesDeVerification: [{ alg: 'ES256', cle: VECTEUR.publicKey }] });
    const ouvert = env.ouvrir(VECTEUR.envelope);
    expect(ouvert.valide && ouvert.corps.toString()).toBe(VECTEUR.body);
  });

  it('le registre est fermé, la politique hybride attend un algorithme post-quantique, la transition une date de fin', () => {
    expect(Object.keys(ALGORITHMES)).toEqual(['ES256', 'ML-DSA-65']);
    expect(() => creerEnveloppe(reglages({ algorithmes: ['HS256'] }))).toThrow(/registre/);
    expect(() => creerEnveloppe(reglages({ algorithmes: ['none'] }))).toThrow(/registre/);
    expect(() => creerEnveloppe(reglages({ algorithmes: [] }))).toThrow(/au moins un/);
    expect(() => creerEnveloppe(reglages({ politique: 'hybride' }))).toThrow(/post-quantique/);
    expect(() => creerEnveloppe(reglages({ algorithmes: ['ML-DSA-65'] }))).toThrow(/classiques/);
    expect(() => creerEnveloppe(reglages({ politique: 'transition' }))).toThrow(/date de fin/);
    expect(() => creerEnveloppe(reglages({ usage: 'Service Interne' }))).toThrow(/usage/);
  });
});

describe("l'enveloppe : essais d'attaque", () => {
  const env = creerEnveloppe(reglages());
  const scelle = env.sceller('corps');
  const [entete, corps, signature] = scelle.split('.') as [string, string, string];

  it('un corps changé est refusé', () => {
    expect(env.ouvrir([entete, Buffer.from('autre').toString('base64url'), signature].join('.'))).toEqual({ valide: false, raison: 'signature' });
  });

  it('« alg » changé est refusé, même un nom connu', () => {
    for (const alg of [['ES384'], ['HS256'], ['none'], [], ['ES256', 'ES256'], 'ES256']) {
      expect(env.ouvrir([b64({ ...lire(entete), alg }), corps, signature].join('.')).valide).toBe(false);
    }
    expect(env.ouvrir([b64({ ...lire(entete), alg: ['ES384'] }), corps, signature].join('.'))).toEqual({ valide: false, raison: 'algorithme' });
  });

  it('« kid » inconnu est refusé ; une autre clé connue ne tient pas la signature', () => {
    expect(env.ouvrir([b64({ ...lire(entete), kid: ['AAAAAAAAAAAAAAAA'] }), corps, signature].join('.'))).toEqual({ valide: false, raison: 'cle-inconnue' });
    expect(env.ouvrir([b64({ ...lire(entete), kid: [idDeCle(B.publicKey)] }), corps, signature].join('.'))).toEqual({ valide: false, raison: 'signature' });
  });

  it('une clé révoquée est refusée, même encore réglée', () => {
    const revoque = creerEnveloppe(reglages({ clesDeSignature: undefined, clesRevoquees: [idDeCle(A.publicKey)] }));
    expect(revoque.ouvrir(scelle)).toEqual({ valide: false, raison: 'cle-revoquee' });
    expect(() => creerEnveloppe(reglages({ clesRevoquees: [idDeCle(A.publicKey)] }))).toThrow(/révoquée/);
  });

  it('un en-tête tronqué, une partie manquante ou en trop sont refusés', () => {
    for (const faux of [
      [entete.slice(0, 10), corps, signature].join('.'),
      [entete.slice(0, -1), corps, signature].join('.'),
      [entete, corps].join('.'),
      entete,
      '',
      [entete, corps, signature, signature].join('.'),
      [entete, corps, ''].join('.'),
      [entete + '=', corps, signature].join('.'),
      [entete, corps, signature.slice(0, 40)].join('.'),
    ]) {
      expect(env.ouvrir(faux).valide).toBe(false);
    }
  });

  it('une version abaissée, un autre usage ou un champ de plus dans l’en-tête sont refusés', () => {
    expect(env.ouvrir([b64({ ...lire(entete), v: 0 }), corps, signature].join('.'))).toEqual({ valide: false, raison: 'version' });
    const jeton = creerEnveloppe(reglages({ usage: 'jeton' })).sceller('corps');
    expect(env.ouvrir(jeton)).toEqual({ valide: false, raison: 'usage' });
    const [e, c, s] = jeton.split('.') as [string, string, string];
    expect(env.ouvrir([b64({ ...lire(e), u: 'service' }), c, s].join('.'))).toEqual({ valide: false, raison: 'signature' });
    expect(env.ouvrir([b64({ ...lire(entete), politique: 'classique' }), corps, signature].join('.'))).toEqual({ valide: false, raison: 'mal-formee' });
  });

  it("une signature DER (au lieu de r‖s) est refusée, même juste", () => {
    const der = sign('sha256', entreeSignee('service', entete, corps), { key: A.privateKey, dsaEncoding: 'der' }).toString('base64url');
    expect(env.ouvrir([entete, corps, der].join('.'))).toEqual({ valide: false, raison: 'signature' });
  });

  it('fuzzing : dix mille enveloppes altérées au hasard ne passent jamais, et ne lèvent jamais', () => {
    let graine = 13;
    const hasard = (n: number) => {
      graine = (graine * 1103515245 + 12345) % 2147483648;
      return graine % n;
    };
    const alphabet = 'eyJ0.AZaz09_-=+/!{}"é\u0000';
    for (let i = 0; i < 10000; i++) {
      const lettres = scelle.split('');
      for (let j = 0, n = 1 + hasard(4); j < n; j++) {
        const genre = hasard(3);
        const pos = hasard(lettres.length + 1);
        if (genre === 0) lettres.splice(pos, 1);
        else if (genre === 1) lettres.splice(pos, 0, alphabet[hasard(alphabet.length)]!);
        else lettres[Math.min(pos, lettres.length - 1)] = alphabet[hasard(alphabet.length)]!;
      }
      const essai = lettres.join('');
      if (essai !== scelle) expect(env.ouvrir(essai).valide).toBe(false);
    }
    for (const autre of [null, undefined, 42, {}, [], Buffer.from(scelle)]) expect(env.ouvrir(autre).valide).toBe(false);
  });
});

describe("l'enveloppe : rotation et transition", () => {
  it('rotation sans coupure : la nouvelle clé signe, la vérification connaît les deux, puis l’ancienne se retire', () => {
    const avant = creerEnveloppe(reglages()).sceller('avant');
    const pendant = creerEnveloppe(reglages({ clesDeSignature: { ES256: B.privateKey } }));
    expect(pendant.ouvrir(avant).valide).toBe(true);
    const apres = pendant.sceller('après');
    const fin = creerEnveloppe(reglages({ clesDeSignature: undefined, clesDeVerification: [{ alg: 'ES256', cle: B.publicKey }] }));
    expect(fin.ouvrir(apres).valide).toBe(true);
    expect(fin.ouvrir(avant)).toEqual({ valide: false, raison: 'cle-inconnue' });
  });

  it("l'ancien format n'est lu qu'en transition, avant la date de fin, avec les seules clés marquées anciennes", () => {
    let maintenant = Date.parse('2027-01-01T00:00:00Z');
    const cles = [{ alg: 'ES256', cle: A.publicKey, ancienne: true }, { alg: 'ES256', cle: B.publicKey }];
    const transition = creerEnveloppe(reglages({ politique: 'transition', transitionJusqua: '2027-03-01T00:00:00Z', clesDeVerification: cles, maintenant: () => maintenant }));
    expect(transition.clesAnciennes().map((c) => c.id)).toEqual([idDeCle(A.publicKey)]);
    maintenant = Date.parse('2027-03-01T00:00:01Z');
    expect(transition.clesAnciennes()).toEqual([]);
    expect(creerEnveloppe(reglages({ clesDeVerification: cles })).clesAnciennes()).toEqual([]);
    const revoque = creerEnveloppe(reglages({ politique: 'transition', transitionJusqua: '2099-01-01', clesDeSignature: undefined, clesDeVerification: cles, clesRevoquees: [idDeCle(A.publicKey)] }));
    expect(revoque.clesAnciennes()).toEqual([]);
  });
});

/**
 * PQ1 : ML-DSA-65 (FIPS 204) entre dans le registre, avec la politique « hybride » : une signature classique (ES256) et
 * une post-quantique (ML-DSA-65), toutes deux exigées. ML-DSA suit la RFC 9964 (ML-DSA pur, contexte vide) : la
 * séparation des domaines est déjà dans ce qui est signé (étiquette et usage).
 */
describe("l'enveloppe hybride (ES256 + ML-DSA-65) : essais d'attaque", () => {
  const pq = () => generateKeyPairSync('ml-dsa-65', { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const P = pq();
  const Q = pq();
  const hybride = (en: Partial<ReglagesEnveloppe> = {}): ReglagesEnveloppe => ({
    usage: 'service',
    politique: 'hybride',
    algorithmes: ['ES256', 'ML-DSA-65'],
    clesDeSignature: { ES256: A.privateKey, 'ML-DSA-65': P.privateKey },
    clesDeVerification: [{ alg: 'ES256', cle: A.publicKey }, { alg: 'ML-DSA-65', cle: P.publicKey }, { alg: 'ML-DSA-65', cle: Q.publicKey }],
    ...en,
  });
  const env = creerEnveloppe(hybride());
  const scelle = env.sceller('corps');
  const [entete, corps, sigEc, sigPq] = scelle.split('.') as [string, string, string, string];

  it('deux signatures, dans l’ordre réglé : 64 octets (ES256), 3 309 octets (ML-DSA-65)', () => {
    expect(lire(entete)).toEqual({ v: 1, u: 'service', alg: ['ES256', 'ML-DSA-65'], kid: [idDeCle(A.publicKey), idDeCle(P.publicKey)] });
    expect(Buffer.from(sigEc, 'base64url')).toHaveLength(64);
    expect(Buffer.from(sigPq, 'base64url')).toHaveLength(3309);
    const ouvert = env.ouvrir(scelle);
    expect(ouvert.valide && ouvert.corps.toString()).toBe('corps');
    expect(ouvert.valide && ouvert.algorithmes).toEqual(['ES256', 'ML-DSA-65']);
  });

  it('la politique hybride demande les deux familles ; une clé de la mauvaise famille est refusée', () => {
    expect(() => creerEnveloppe(hybride({ algorithmes: ['ES256'] }))).toThrow(/post-quantique/);
    expect(() => creerEnveloppe(hybride({ algorithmes: ['ML-DSA-65'], clesDeVerification: [] }))).toThrow(/classique/);
    expect(() => creerEnveloppe(hybride({ clesDeSignature: { ES256: A.privateKey, 'ML-DSA-65': B.privateKey } }))).toThrow(/ML-DSA-65/);
    expect(() => creerEnveloppe(hybride({ clesDeVerification: [{ alg: 'ES256', cle: P.publicKey }] }))).toThrow(/P-256/);
  });

  it('la signature ML-DSA retirée est refusée, même avec l’en-tête réécrit en « classique »', () => {
    expect(env.ouvrir([entete, corps, sigEc].join('.'))).toEqual({ valide: false, raison: 'mal-formee' });
    const classique = b64({ ...lire(entete), alg: ['ES256'], kid: [idDeCle(A.publicKey)] });
    expect(env.ouvrir([classique, corps, sigEc].join('.'))).toEqual({ valide: false, raison: 'mal-formee' });
    expect(env.ouvrir([classique, corps, sigEc, sigPq].join('.'))).toEqual({ valide: false, raison: 'algorithme' });
    // Une enveloppe classique, vraiment signée par la même clé ES256 : jamais acceptée par une vérification hybride.
    const vraie = creerEnveloppe(reglages()).sceller('corps');
    expect(env.ouvrir(vraie).valide).toBe(false);
  });

  it('chaque signature fausse seule est refusée : ES256 ou ML-DSA-65', () => {
    const autreEc = creerEnveloppe(hybride({ clesDeSignature: { ES256: B.privateKey, 'ML-DSA-65': P.privateKey } })).sceller('corps').split('.')[2]!;
    const autrePq = creerEnveloppe(hybride({ clesDeSignature: { ES256: A.privateKey, 'ML-DSA-65': Q.privateKey } })).sceller('corps').split('.')[3]!;
    expect(env.ouvrir([entete, corps, autreEc, sigPq].join('.'))).toEqual({ valide: false, raison: 'signature' });
    expect(env.ouvrir([entete, corps, sigEc, autrePq].join('.'))).toEqual({ valide: false, raison: 'signature' });
    const zero = Buffer.alloc(3309).toString('base64url');
    expect(env.ouvrir([entete, corps, sigEc, zero].join('.'))).toEqual({ valide: false, raison: 'signature' });
    const courte = Buffer.from(sigPq, 'base64url').subarray(0, 3308).toString('base64url');
    expect(env.ouvrir([entete, corps, sigEc, courte].join('.'))).toEqual({ valide: false, raison: 'signature' });
    // Les signatures échangées, ou l’ordre des algorithmes inversé dans l’en-tête : refusés.
    expect(env.ouvrir([entete, corps, sigPq, sigEc].join('.')).valide).toBe(false);
    expect(env.ouvrir([b64({ ...lire(entete), alg: ['ML-DSA-65', 'ES256'] }), corps, sigPq, sigEc].join('.'))).toEqual({ valide: false, raison: 'algorithme' });
  });

  it('une signature ML-DSA d’un autre contexte (ou préhachée) ne vaut pas : ML-DSA pur, contexte vide', () => {
    const entree = entreeSignee('service', entete, corps);
    const avecContexte = sign(null, entree, { key: P.privateKey, context: Buffer.from('service') }).toString('base64url');
    expect(env.ouvrir([entete, corps, sigEc, avecContexte].join('.'))).toEqual({ valide: false, raison: 'signature' });
    const sansContexte = sign(null, entree, P.privateKey).toString('base64url');
    expect(env.ouvrir([entete, corps, sigEc, sansContexte].join('.')).valide).toBe(true);
  });

  it('fuzzing : deux mille enveloppes hybrides altérées ne passent jamais, et ne lèvent jamais', () => {
    let graine = 7;
    const hasard = (n: number) => {
      graine = (graine * 1103515245 + 12345) % 2147483648;
      return graine % n;
    };
    const alphabet = 'eyJ0.AZaz09_-=';
    for (let i = 0; i < 2000; i++) {
      const lettres = scelle.split('');
      const pos = hasard(lettres.length);
      const genre = hasard(3);
      if (genre === 0) lettres.splice(pos, 1);
      else if (genre === 1) lettres.splice(pos, 0, alphabet[hasard(alphabet.length)]!);
      else lettres[pos] = alphabet[hasard(alphabet.length)]!;
      const essai = lettres.join('');
      if (essai !== scelle) expect(env.ouvrir(essai).valide).toBe(false);
    }
  });
});
