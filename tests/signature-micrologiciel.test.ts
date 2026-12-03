import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ETIQUETTE_MICROLOGICIEL,
  LONGUEUR_ENTETE_HMUP,
  creerClesDeSignature,
  lireClesPubliques,
  pointPublic,
  signerMicrologiciel,
  signerMicrologicielHybride,
  verifierHmup,
  verifierMicrologiciel,
} from '../src/embarque/signature.js';
import { dossierDEssai } from './aide-installation.js';

// La mise à jour à distance (« mettre a jour depuis … signee par … »).
// - Format hybride (HMUP, PQ1) : un en-tête (version du format, numéro de version du micrologiciel, algorithmes,
//   identifiants des clés), le micrologiciel, puis deux signatures, ECDSA P-256 et ML-DSA-65, toutes deux exigées.
// - Format classique (avant PQ1) : le micrologiciel suivi de sa signature ECDSA (64 octets) ; il ne sert plus qu'à la
//   dernière mise à jour des cartes déjà livrées, vers un micrologiciel qui connaît le format hybride.
// verifierHmup juge un fichier comme la carte (carte-esp32.c) : les mêmes règles, dans le même ordre.

const racine = dossierDEssai('signature-micrologiciel');
mkdirSync(racine, { recursive: true });

const micrologiciel = Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 7) & 0xff));
const lireCles = (dossier: string) => ({
  privee: readFileSync(join(dossier, 'cle-privee.pem'), 'utf8'),
  priveeMlDsa: readFileSync(join(dossier, 'cle-privee-ml-dsa.pem'), 'utf8'),
  publique: readFileSync(join(dossier, 'cle-publique.pem'), 'utf8'),
});

describe('les clés de signature', () => {
  it('crée les deux paires : les privées lisibles par leur seul propriétaire, les deux clés publiques dans un fichier', () => {
    const dossier = mkdtempSync(join(racine, 'cles-'));
    const { privee, priveeMlDsa, publique, completee } = creerClesDeSignature(dossier);
    expect(completee).toBe(false);
    const texte = readFileSync(publique, 'utf8');
    expect(texte.match(/-----BEGIN PUBLIC KEY-----/g)).toHaveLength(2);
    expect(readFileSync(privee, 'utf8')).toMatch(/^-----BEGIN PRIVATE KEY-----\n/);
    expect(readFileSync(priveeMlDsa, 'utf8')).toMatch(/^-----BEGIN PRIVATE KEY-----\n/);
    for (const f of [privee, priveeMlDsa]) expect(statSync(f).mode & 0o777).toBe(0o600);
    const cles = lireClesPubliques(texte);
    expect(cles.ecdsa.asymmetricKeyDetails?.namedCurve).toBe('prime256v1');
    expect(cles.mlDsa?.asymmetricKeyType).toBe('ml-dsa-65');
    // Une seconde fois : les clés existantes ne sont jamais écrasées (une carte déjà livrée garde sa clé publique).
    expect(() => creerClesDeSignature(dossier)).toThrow(/existe déjà/);
  });

  it('un dossier d’avant PQ1 (clé ECDSA seule) est complété : la clé ECDSA reste, la clé ML-DSA-65 s’ajoute', () => {
    const dossier = mkdtempSync(join(racine, 'ancien-'));
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const ancienPrive = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    const ancienPublic = publicKey.export({ type: 'spki', format: 'pem' }) as string;
    writeFileSync(join(dossier, 'cle-privee.pem'), ancienPrive, { mode: 0o600 });
    writeFileSync(join(dossier, 'cle-publique.pem'), ancienPublic);
    const { completee } = creerClesDeSignature(dossier);
    expect(completee).toBe(true);
    const cles = lireCles(dossier);
    expect(cles.privee).toBe(ancienPrive);
    expect(cles.publique.startsWith(ancienPublic)).toBe(true);
    const lues = lireClesPubliques(cles.publique);
    expect(lues.ecdsa.export({ type: 'spki', format: 'pem' })).toBe(ancienPublic);
    expect(lues.mlDsa?.asymmetricKeyType).toBe('ml-dsa-65');
  });

  it('le texte de la clé publique : sur une ligne ou plusieurs, la clé ECDSA d’abord ; rien d’autre n’est accepté', () => {
    const { publique } = creerClesDeSignature(mkdtempSync(join(racine, 'texte-')));
    const texte = readFileSync(publique, 'utf8');
    expect(lireClesPubliques(texte.trim().split('\n').join(' ')).mlDsa).toBeDefined();
    const [ec, pq] = texte.split(/(?=-----BEGIN PUBLIC KEY-----)/) as [string, string];
    expect(lireClesPubliques(ec).mlDsa).toBeUndefined();
    expect(() => lireClesPubliques(pq)).toThrow(/ECDSA P-256/);
    expect(() => lireClesPubliques(pq + ec)).toThrow(/ECDSA P-256/);
    expect(() => lireClesPubliques(ec + ec)).toThrow(/ML-DSA-65/);
    expect(() => lireClesPubliques(texte + ec)).toThrow(/deux clés/);
    expect(() => lireClesPubliques('-----BEGIN PUBLIC KEY----- AAAA -----END PUBLIC KEY-----')).toThrow();
  });
});

describe('le format hybride HMUP', () => {
  const dossier = mkdtempSync(join(racine, 'hmup-'));
  creerClesDeSignature(dossier);
  const cles = lireCles(dossier);
  const autres = (() => {
    const d = mkdtempSync(join(racine, 'autres-'));
    creerClesDeSignature(d);
    return lireCles(d);
  })();
  const signe = signerMicrologicielHybride(micrologiciel, { ...cles, version: 7 });
  const L = LONGUEUR_ENTETE_HMUP;
  const kid = (pem: string) => createHash('sha256').update(createPublicKey(pem).export({ type: 'spki', format: 'der' })).digest().subarray(0, 12);
  const [ecPem, pqPem] = cles.publique.split(/(?=-----BEGIN PUBLIC KEY-----)/) as [string, string];

  it('l’en-tête : HMUP, format 1, deux signatures, sa longueur, la version, la longueur du micrologiciel, puis chaque algorithme', () => {
    expect(L).toBe(46);
    expect(signe.subarray(0, 4).toString('latin1')).toBe('HMUP');
    expect(signe[4]).toBe(1);
    expect(signe[5]).toBe(2);
    expect(signe.readUInt16BE(6)).toBe(L);
    expect(signe.readUInt32BE(8)).toBe(7);
    expect(signe.readUInt32BE(12)).toBe(micrologiciel.length);
    expect([signe[16], signe.readUInt16BE(17)]).toEqual([1, 64]);
    expect(signe.subarray(19, 31).equals(kid(ecPem))).toBe(true);
    expect([signe[31], signe.readUInt16BE(32)]).toEqual([2, 3309]);
    expect(signe.subarray(34, 46).equals(kid(pqPem))).toBe(true);
    expect(signe.subarray(L, L + micrologiciel.length).equals(micrologiciel)).toBe(true);
    expect(signe.length).toBe(L + micrologiciel.length + 64 + 3309);
  });

  it('les deux signatures portent sur l’étiquette du micrologiciel, l’en-tête et le micrologiciel', () => {
    const message = Buffer.concat([Buffer.from(`${ETIQUETTE_MICROLOGICIEL}\0`, 'latin1'), signe.subarray(0, L + micrologiciel.length)]);
    const sigEc = signe.subarray(L + micrologiciel.length, L + micrologiciel.length + 64);
    const sigPq = signe.subarray(L + micrologiciel.length + 64);
    expect(ETIQUETTE_MICROLOGICIEL).toBe('humalis-micrologiciel');
    expect(verify('sha256', message, { key: ecPem, dsaEncoding: 'ieee-p1363' }, sigEc)).toBe(true);
    expect(verify(null, message, { key: pqPem, context: Buffer.from(ETIQUETTE_MICROLOGICIEL) }, sigPq)).toBe(true);
  });

  it('une bonne mise à jour passe, plus récente que celle de la carte', () => {
    expect(verifierHmup(signe, cles.publique)).toEqual({ valide: true, version: 7, micrologiciel });
    expect(verifierHmup(signe, cles.publique, 6).valide).toBe(true);
  });

  it('une version plus ancienne est refusée ; la même version aussi (déjà installée)', () => {
    expect(verifierHmup(signe, cles.publique, 8)).toEqual({ valide: false, raison: 'version-ancienne' });
    expect(verifierHmup(signe, cles.publique, 7)).toEqual({ valide: false, raison: 'deja-installee' });
    expect(() => signerMicrologicielHybride(micrologiciel, { ...cles, version: 0 })).toThrow(/au moins 1/);
    expect(() => signerMicrologicielHybride(micrologiciel, { ...cles, version: 2 ** 32 })).toThrow(/version/);
  });

  it('la signature ML-DSA retirée, nulle ou d’une autre clé : refusée', () => {
    expect(verifierHmup(signe.subarray(0, signe.length - 3309), cles.publique)).toEqual({ valide: false, raison: 'longueur' });
    const nulle = Buffer.from(signe);
    nulle.fill(0, signe.length - 3309);
    expect(verifierHmup(nulle, cles.publique)).toEqual({ valide: false, raison: 'signature-ml-dsa' });
    const autre = signerMicrologicielHybride(micrologiciel, { ...cles, priveeMlDsa: autres.priveeMlDsa, version: 7 });
    expect(verifierHmup(Buffer.concat([signe.subarray(0, signe.length - 3309), autre.subarray(autre.length - 3309)]), cles.publique)).toEqual({ valide: false, raison: 'signature-ml-dsa' });
  });

  it('la signature ECDSA retirée, nulle ou d’une autre clé : refusée', () => {
    const corps = signe.subarray(0, L + micrologiciel.length);
    expect(verifierHmup(Buffer.concat([corps, signe.subarray(signe.length - 3309)]), cles.publique)).toEqual({ valide: false, raison: 'longueur' });
    const nulle = Buffer.from(signe);
    nulle.fill(0, L + micrologiciel.length, L + micrologiciel.length + 64);
    expect(verifierHmup(nulle, cles.publique)).toEqual({ valide: false, raison: 'signature-ecdsa' });
    const autre = signerMicrologicielHybride(micrologiciel, { ...cles, privee: autres.privee, version: 7 });
    const melange = Buffer.from(signe);
    autre.copy(melange, L + micrologiciel.length, L + micrologiciel.length, L + micrologiciel.length + 64);
    expect(verifierHmup(melange, cles.publique)).toEqual({ valide: false, raison: 'signature-ecdsa' });
  });

  it('l’en-tête réécrit est refusé : version relevée, longueur, format, algorithmes, clés, nombre de signatures', () => {
    const avec = (pos: number, octets: number[] | Buffer) => {
      const f = Buffer.from(signe);
      Buffer.from(octets).copy(f, pos);
      return verifierHmup(f, cles.publique, 7);
    };
    // La version relevée pour passer l’anti-retour : la signature ne tient plus.
    expect(avec(8, [0, 0, 0, 9])).toEqual({ valide: false, raison: 'signature-ecdsa' });
    expect(avec(0, Buffer.from('HMUQ'))).toEqual({ valide: false, raison: 'format' });
    expect(avec(4, [2])).toEqual({ valide: false, raison: 'version-du-format' });
    expect(avec(4, [0])).toEqual({ valide: false, raison: 'version-du-format' });
    expect(avec(5, [1])).toEqual({ valide: false, raison: 'format' });
    expect(avec(6, [0, 47])).toEqual({ valide: false, raison: 'format' });
    expect(avec(12, [0, 0, 0x13, 0x87])).toEqual({ valide: false, raison: 'longueur' });
    expect(avec(16, [3])).toEqual({ valide: false, raison: 'algorithme' });
    expect(avec(31, [1])).toEqual({ valide: false, raison: 'algorithme' });
    expect(avec(17, [0, 65])).toEqual({ valide: false, raison: 'algorithme' });
    expect(avec(32, [0x0c, 0xec])).toEqual({ valide: false, raison: 'algorithme' });
    expect(avec(19, Buffer.alloc(12))).toEqual({ valide: false, raison: 'cle-inconnue' });
    expect(avec(34, Buffer.alloc(12))).toEqual({ valide: false, raison: 'cle-inconnue' });
    // Les deux entrées échangées (ML-DSA d’abord) : l’ordre vient de la carte, pas du fichier.
    const echange = Buffer.from(signe);
    signe.copy(echange, 16, 31, 46);
    signe.copy(echange, 31, 16, 31);
    expect(verifierHmup(echange, cles.publique)).toEqual({ valide: false, raison: 'algorithme' });
  });

  it('une version à zéro, un micrologiciel vide, un fichier trop court : refusés', () => {
    const zero = Buffer.from(signe);
    zero.writeUInt32BE(0, 8);
    expect(verifierHmup(zero, cles.publique)).toEqual({ valide: false, raison: 'format' });
    const vide = Buffer.from(signe);
    vide.writeUInt32BE(0, 12);
    expect(verifierHmup(vide, cles.publique)).toEqual({ valide: false, raison: 'longueur' });
    for (const n of [0, 3, 4, 20, L - 1, L]) expect(verifierHmup(signe.subarray(0, n), cles.publique).valide).toBe(false);
    expect(verifierHmup(Buffer.concat([signe, Buffer.from([0])]), cles.publique)).toEqual({ valide: false, raison: 'longueur' });
  });

  it('aucune rétrogradation : un fichier classique, même bien signé par la même clé ECDSA, est refusé par une carte hybride', () => {
    const classique = signerMicrologiciel(micrologiciel, cles.privee);
    expect(verifierMicrologiciel(classique, ecPem)).toBe(true);
    expect(verifierHmup(classique, cles.publique)).toEqual({ valide: false, raison: 'format' });
    // Une clé ECDSA seule ne vérifie jamais le format hybride : la carte n’a pas de quoi vérifier ML-DSA.
    expect(verifierHmup(signe, ecPem)).toEqual({ valide: false, raison: 'cle-classique-seule' });
  });

  it('la séparation des domaines : une signature du micrologiciel seul, ou ML-DSA sans l’étiquette en contexte, ne vaut pas', () => {
    const corps = signe.subarray(0, L + micrologiciel.length);
    const message = Buffer.concat([Buffer.from(`${ETIQUETTE_MICROLOGICIEL}\0`, 'latin1'), corps]);
    const sansContexte = sign(null, message, cles.priveeMlDsa);
    const sansEtiquette = sign(null, corps, { key: cles.priveeMlDsa, context: Buffer.from(ETIQUETTE_MICROLOGICIEL) });
    const ecSeul = sign('sha256', micrologiciel, { key: cles.privee, dsaEncoding: 'ieee-p1363' });
    const sigEc = signe.subarray(L + micrologiciel.length, L + micrologiciel.length + 64);
    expect(verifierHmup(Buffer.concat([corps, sigEc, sansContexte]), cles.publique)).toEqual({ valide: false, raison: 'signature-ml-dsa' });
    expect(verifierHmup(Buffer.concat([corps, sigEc, sansEtiquette]), cles.publique)).toEqual({ valide: false, raison: 'signature-ml-dsa' });
    expect(verifierHmup(Buffer.concat([corps, ecSeul, signe.subarray(signe.length - 3309)]), cles.publique)).toEqual({ valide: false, raison: 'signature-ecdsa' });
  });

  it('signer demande les deux clés privées, de la bonne famille', () => {
    expect(() => signerMicrologicielHybride(micrologiciel, { ...cles, priveeMlDsa: cles.privee, version: 1 })).toThrow(/ML-DSA-65/);
    expect(() => signerMicrologicielHybride(micrologiciel, { ...cles, privee: cles.priveeMlDsa, version: 1 })).toThrow(/P-256/);
    expect(() => signerMicrologicielHybride(Buffer.alloc(0), { ...cles, version: 1 })).toThrow(/vide/);
  });

  it('fuzzing : quatre mille fichiers altérés au hasard ne passent jamais, et ne lèvent jamais', () => {
    const petit = signerMicrologicielHybride(Buffer.alloc(300, 0x41), { ...cles, version: 3 });
    let graine = 2026;
    const hasard = (n: number) => {
      graine = (graine * 1103515245 + 12345) % 2147483648;
      return graine % n;
    };
    for (let i = 0; i < 4000; i++) {
      let f = Buffer.from(petit);
      const genre = hasard(5);
      if (genre === 0) f[hasard(L)] = hasard(256); // l’en-tête surtout
      else if (genre === 1) f[hasard(f.length)] ^= 1 << hasard(8);
      else if (genre === 2) f = f.subarray(0, hasard(f.length));
      else if (genre === 3) f = Buffer.concat([f, Buffer.alloc(1 + hasard(8), hasard(256))]);
      else {
        const p = hasard(f.length);
        f = Buffer.concat([f.subarray(0, p), f.subarray(p + 1 + hasard(4))]);
      }
      if (!f.equals(petit)) expect(verifierHmup(f, cles.publique, 0).valide).toBe(false);
    }
    for (const n of [0, 1, 4, 16, 46, 100]) expect(verifierHmup(Buffer.alloc(n, 0xff), cles.publique).valide).toBe(false);
  }, 120_000);
});

describe('le format classique (dernière mise à jour des cartes déjà livrées)', () => {
  it('signe, vérifie, et refuse un micrologiciel modifié ou signé par une autre clé', () => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const autre = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const privee = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    const publique = publicKey.export({ type: 'spki', format: 'pem' }) as string;
    const signe = signerMicrologiciel(micrologiciel, privee);
    expect(signe.length).toBe(micrologiciel.length + 64);
    expect(signe.subarray(0, micrologiciel.length).equals(micrologiciel)).toBe(true);
    expect(verifierMicrologiciel(signe, publique)).toBe(true);
    const abime = Buffer.from(signe);
    abime[100] = abime[100]! ^ 1;
    expect(verifierMicrologiciel(abime, publique)).toBe(false);
    expect(verifierMicrologiciel(signe, autre.publicKey.export({ type: 'spki', format: 'pem' }) as string)).toBe(false);
  });

  it('la clé publique se lit comme sur la carte : 91 octets, le point non compressé à partir du 27e', () => {
    const { publique } = creerClesDeSignature(mkdtempSync(join(racine, 'point-')));
    const ec = readFileSync(publique, 'utf8').split(/(?=-----BEGIN PUBLIC KEY-----)/)[0]!;
    const point = pointPublic(ec);
    expect(point.length).toBe(65);
    expect(point[0]).toBe(0x04);
    const der = Buffer.from(ec.replace(/-----[^-]+-----/g, '').replace(/\s/g, ''), 'base64');
    expect(der.length).toBe(91);
    expect(der.subarray(26).equals(point)).toBe(true);
  });

  it('refuse une clé qui n’est pas P-256', () => {
    const rsa = spawnSync('openssl', ['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048'], { encoding: 'utf8' });
    if (rsa.status !== 0) return;
    expect(() => signerMicrologiciel(Buffer.from('x'), rsa.stdout)).toThrow(/P-256/);
  });
});

describe('« humalis signer »', () => {
  const cli = new URL('../dist/cli.js', import.meta.url).pathname;
  const lancer = (...args: string[]) => spawnSync(process.execPath, [cli, 'signer', ...args], { encoding: 'utf8' });
  it.skipIf(!existsSync(cli))('crée les deux paires, puis signe un micrologiciel construit en hybride, avec son numéro de version', () => {
    const dossier = mkdtempSync(join(racine, 'cli-'));
    const cles = lancer('cles', join(dossier, 'cles'));
    expect(cles.status, cles.stderr).toBe(0);
    expect(cles.stdout).toContain('cle-publique.pem');
    expect(cles.stdout).toContain('cle-privee-ml-dsa.pem');
    writeFileSync(join(dossier, 'station.bin'), Buffer.alloc(3000, 0x5a));
    const r = lancer(join(dossier, 'station.bin'), '--cle', join(dossier, 'cles', 'cle-privee.pem'), '--version', '3');
    expect(r.status, r.stderr).toBe(0);
    const publique = readFileSync(join(dossier, 'cles', 'cle-publique.pem'), 'utf8');
    expect(verifierHmup(readFileSync(join(dossier, 'station.signe.bin')), publique)).toMatchObject({ valide: true, version: 3 });
    // Le dossier des clés suffit aussi.
    const d = lancer(join(dossier, 'station.bin'), '--cle', join(dossier, 'cles'), '--version', '4', '--sortie', join(dossier, 'v4.bin'));
    expect(d.status, d.stderr).toBe(0);
    expect(verifierHmup(readFileSync(join(dossier, 'v4.bin')), publique, 3)).toMatchObject({ valide: true, version: 4 });
    // Sans numéro de version, sans clé, ou avec un numéro faux : refusé.
    expect(lancer(join(dossier, 'station.bin'), '--cle', join(dossier, 'cles', 'cle-privee.pem')).status).toBe(2);
    expect(lancer(join(dossier, 'station.bin')).status).toBe(2);
    expect(lancer(join(dossier, 'station.bin'), '--cle', join(dossier, 'cles'), '--version', 'trois').status).toBe(2);
    expect(lancer(join(dossier, 'station.bin'), '--cle', join(dossier, 'cles'), '--version', '0').status).toBe(2);
  }, 120_000);

  it.skipIf(!existsSync(cli))('« --classique » : l’ancien format, pour la dernière mise à jour des cartes déjà livrées', () => {
    const dossier = mkdtempSync(join(racine, 'cli-classique-'));
    expect(lancer('cles', join(dossier, 'cles')).status).toBe(0);
    writeFileSync(join(dossier, 'station.bin'), Buffer.alloc(3000, 0x5a));
    const r = lancer(join(dossier, 'station.bin'), '--cle', join(dossier, 'cles', 'cle-privee.pem'), '--classique');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toMatch(/déjà livrées/);
    const ec = readFileSync(join(dossier, 'cles', 'cle-publique.pem'), 'utf8').split(/(?=-----BEGIN PUBLIC KEY-----)/)[0]!;
    expect(verifierMicrologiciel(readFileSync(join(dossier, 'station.signe.bin')), ec)).toBe(true);
    expect(lancer(join(dossier, 'station.bin'), '--cle', join(dossier, 'cles'), '--classique', '--version', '2').status).toBe(2);
  }, 120_000);

  it.skipIf(!existsSync(cli))('un dossier sans clé ML-DSA-65 : le signer hybride le dit et renvoie vers « humalis signer cles »', () => {
    const dossier = mkdtempSync(join(racine, 'cli-sans-'));
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    mkdirSync(join(dossier, 'cles'));
    writeFileSync(join(dossier, 'cles', 'cle-privee.pem'), privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    writeFileSync(join(dossier, 'station.bin'), Buffer.alloc(100, 1));
    const r = lancer(join(dossier, 'station.bin'), '--cle', join(dossier, 'cles', 'cle-privee.pem'), '--version', '1');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('humalis signer cles');
  }, 120_000);
});
