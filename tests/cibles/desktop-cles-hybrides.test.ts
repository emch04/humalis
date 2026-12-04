import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, createPublicKey, generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { compiler } from '../../src/compilateur.js';
import { genererProjetDesktop } from '../../src/cibles/desktop/projet.js';

/**
 * C6 du plan post-quantique : la clé d'accès de l'application de bureau sur Mac devient hybride. Le gardien Swift
 * garde une clé P-256 de la Secure Enclave et, sous macOS 26 ou plus, une clé ML-DSA-65 née elle aussi dans la Secure
 * Enclave ; le processus principal présente la seconde dans l'extension « astratraPq » que @astratra/security 1.17.0
 * vérifie (les deux signatures exigées pour une clé hybride).
 *
 * Ici, le vrai code produit du processus principal (electron/cles.ts) tourne dans Node, avec un module « electron »
 * simulé et un gardien simulé qui parle le même protocole que le Swift (des clés de node:crypto à la place de la
 * Secure Enclave). Les deux signatures sont vérifiées à part, selon le protocole du pack. Avec
 * HUMALIS_PACK_SECURITE=<dossier packages/security d'Astratra>, elles le sont aussi par le vrai createWebauthnService.
 * Le gardien Swift lui-même (Touch ID, Secure Enclave) se vérifie en construisant l'application (voir LISEZMOI).
 */
const SOURCE = `serveur "api" :
    connexion par cle d'acces
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note

page "compte" :
    titre "Compte"
    bouton "Clé"
    quand l'utilisateur clique sur "Clé" :
        se connecter par cle d'acces
    bouton "Ajouter"
    quand l'utilisateur clique sur "Ajouter" :
        ajouter cle d'acces
`;
const CONTEXTE_CREATION = 'astratra-webauthn-pq-v1 create';
const CONTEXTE_CONNEXION = 'astratra-webauthn-pq-v1 get';
const sha256 = (d: Buffer | string) => createHash('sha256').update(d).digest();
const b64 = (o: Buffer) => o.toString('base64url');

/** Le gardien simulé : le même dialogue JSON que electron/natif/cles-mac.swift. */
const GARDIEN = `#!/usr/bin/env node
const c = require('node:crypto');
const [, , action, , option] = process.argv;
const lire = () => new Promise((ok) => { let t = ''; process.stdin.on('data', (m) => (t += m)); process.stdin.on('end', () => ok(t)); });
const prive = (k) => k.export({ type: 'pkcs8', format: 'der' }).toString('base64');
const ouvrir = (b) => c.createPrivateKey({ key: Buffer.from(b, 'base64'), format: 'der', type: 'pkcs8' });
(async () => {
  if (action === 'creer') {
    const ec = c.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const j = ec.publicKey.export({ format: 'jwk' });
    const r = { cle: prive(ec.privateKey), publique: Buffer.concat([Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64') };
    if (option !== '--hybride' || process.env.GARDIEN_CLASSIQUE) return process.stdout.write(JSON.stringify(r));
    const pq = c.generateKeyPairSync('ml-dsa-65');
    r.clePq = prive(pq.privateKey);
    r.publiquePq = Buffer.from(pq.publicKey.export({ format: 'jwk' }).pub, 'base64url').toString('base64');
    process.stdout.write(JSON.stringify(r) + '\\n');
    const { donnees } = JSON.parse(await lire());
    process.stdout.write(JSON.stringify({ signaturePq: c.sign(null, Buffer.from(donnees, 'base64'), { key: ouvrir(r.clePq), context: Buffer.from('${CONTEXTE_CREATION}') }).toString('base64') }));
  } else {
    const lu = JSON.parse(await lire());
    const donnees = Buffer.from(lu.donnees, 'base64');
    const r = { signature: c.sign('sha256', donnees, ouvrir(lu.cle)).toString('base64') };
    if (lu.clePq && !process.env.GARDIEN_SANS_PQ) r.signaturePq = c.sign(null, donnees, { key: ouvrir(lu.clePq), context: Buffer.from('${CONTEXTE_CONNEXION}') }).toString('base64');
    process.stdout.write(JSON.stringify(r));
  }
})();
`;

const ELECTRON_SIMULE = `export const handlers = new Map();
export const app = { isPackaged: false, getPath: () => process.env.DOSSIER_DONNEES };
export const BrowserWindow = { fromWebContents: () => null };
export const dialog = { showMessageBox: async () => ({ response: 0 }) };
export const ipcMain = { handle: (nom, f) => handlers.set(nom, f) };
`;

/** CBOR, juste ce qu'il faut pour relire un objet d'attestation et une clé COSE. */
function lireCbor(o: Buffer, i = 0): [unknown, number] {
  const majeur = o[i]! >> 5;
  const petit = o[i]! & 31;
  let n = petit;
  let p = i + 1;
  if (petit === 24) (n = o[p]!), (p += 1);
  else if (petit === 25) (n = o.readUInt16BE(p)), (p += 2);
  else if (petit === 26) (n = o.readUInt32BE(p)), (p += 4);
  if (majeur === 0) return [n, p];
  if (majeur === 1) return [-1 - n, p];
  if (majeur === 2) return [o.subarray(p, p + n), p + n];
  if (majeur === 3) return [o.subarray(p, p + n).toString('utf8'), p + n];
  const carte = new Map<unknown, unknown>();
  for (let k = 0; k < n; k++) {
    const [cle, q] = lireCbor(o, p);
    const [valeur, r] = lireCbor(o, q);
    carte.set(cle, valeur);
    p = r;
  }
  return [carte, p];
}

/** La clé publique P-256 que l'objet d'attestation annonce. */
function cleDeLAttestation(attestation: Buffer) {
  const donnees = (lireCbor(attestation)[0] as Map<string, Buffer>).get('authData')!;
  const longueur = donnees.readUInt16BE(53);
  const cose = lireCbor(donnees, 55 + longueur)[0] as Map<number, unknown>;
  expect(cose.get(3)).toBe(-7);
  return createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64(cose.get(-2) as Buffer), y: b64(cose.get(-3) as Buffer) }, format: 'jwk' });
}

const clePq = (publique: Buffer) => createPublicKey({ key: { kty: 'AKP', alg: 'ML-DSA-65', pub: b64(publique) }, format: 'jwk' } as never);

describe('C6 : la clé d’accès de bureau hybride (Mac, ES256 + ML-DSA-65)', () => {
  const { application } = compiler(SOURCE);
  const fichiers = genererProjetDesktop(application!, { nom: 'carnet', source: 'carnet.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-cles-hybrides-'));
  let handlers: Map<string, (evenement: unknown, options: unknown) => Promise<Record<string, any>>>;
  const evenement = { sender: {} };
  const optionsInscription = (pq: boolean) => ({
    challenge: b64(randomBytes(32)), rp: { id: 'exemple.cd', name: 'Carnet' }, user: { id: b64(Buffer.from('u1')), name: 'awa@exemple.cd' },
    ...(pq ? { extensions: { astratraPq: { version: 1, algorithms: ['ML-DSA-65'] } } } : {}),
  });

  beforeAll(async () => {
    mkdirSync(join(dossier, 'electron'), { recursive: true });
    mkdirSync(join(dossier, 'natif'), { recursive: true });
    mkdirSync(join(dossier, 'donnees'), { recursive: true });
    writeFileSync(join(dossier, 'natif', 'humalis-cles'), GARDIEN);
    chmodSync(join(dossier, 'natif', 'humalis-cles'), 0o755);
    writeFileSync(join(dossier, 'electron', 'electron-simule.mjs'), ELECTRON_SIMULE);
    const js = stripTypeScriptTypes(fichiers.get('electron/cles.ts')!);
    writeFileSync(join(dossier, 'electron', 'cles.mjs'), js.replace("from 'electron'", "from './electron-simule.mjs'"));
    process.env.DOSSIER_DONNEES = join(dossier, 'donnees');
    const module = await import(pathToFileURL(join(dossier, 'electron', 'cles.mjs')).href);
    const simule = await import(pathToFileURL(join(dossier, 'electron', 'electron-simule.mjs')).href);
    module.ouvrirLesCles('Carnet', () => true);
    handlers = simule.handlers;
  });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it.runIf(process.platform === 'darwin')('création hybride : la clé ML-DSA-65 prouve sa possession sur l’attestation et le défi ; connexion : deux signatures sur les mêmes octets', async () => {
    const options = optionsInscription(true);
    const creee = await handlers.get('humalis:cles:creer')!(evenement, options);
    expect(creee.ok, JSON.stringify(creee)).toBe(true);
    const r = creee.reponse;
    const pq = r.clientExtensionResults.astratraPq;
    expect(pq.alg).toBe('ML-DSA-65');
    const publiquePq = Buffer.from(pq.publicKey, 'base64url');
    expect(publiquePq.length).toBe(1952);
    const attestation = Buffer.from(r.response.attestationObject, 'base64url');
    const client = Buffer.from(r.response.clientDataJSON, 'base64url');
    expect(JSON.parse(client.toString())).toMatchObject({ type: 'webauthn.create', challenge: options.challenge, origin: 'https://exemple.cd' });
    expect(verify(null, Buffer.concat([attestation, sha256(client)]), { key: clePq(publiquePq), context: Buffer.from(CONTEXTE_CREATION) } as never, Buffer.from(pq.signature, 'base64url'))).toBe(true);
    const cleEc = cleDeLAttestation(attestation);

    const defi = b64(randomBytes(32));
    const signee = await handlers.get('humalis:cles:signer')!(evenement, { challenge: defi, rpId: 'exemple.cd', allowCredentials: [] });
    expect(signee.ok, JSON.stringify(signee)).toBe(true);
    const s = signee.reponse;
    const signe = Buffer.concat([Buffer.from(s.response.authenticatorData, 'base64url'), sha256(Buffer.from(s.response.clientDataJSON, 'base64url'))]);
    expect(verify('sha256', signe, cleEc, Buffer.from(s.response.signature, 'base64url'))).toBe(true);
    expect(s.clientExtensionResults.astratraPq.alg).toBe('ML-DSA-65');
    expect(verify(null, signe, { key: clePq(publiquePq), context: Buffer.from(CONTEXTE_CONNEXION) } as never, Buffer.from(s.clientExtensionResults.astratraPq.signature, 'base64url'))).toBe(true);
    // Le contexte sépare la connexion de la création : la signature de connexion ne vaut pas preuve d'enregistrement.
    expect(verify(null, signe, { key: clePq(publiquePq), context: Buffer.from(CONTEXTE_CREATION) } as never, Buffer.from(s.clientExtensionResults.astratraPq.signature, 'base64url'))).toBe(false);
    // La clé hybride ne se présente jamais seule : un gardien qui ne rend pas la seconde signature fait échouer.
    process.env.GARDIEN_SANS_PQ = '1';
    try {
      const seule = await handlers.get('humalis:cles:signer')!(evenement, { challenge: defi, rpId: 'exemple.cd', allowCredentials: [] });
      expect(seule.ok).toBe(false);
    } finally {
      delete process.env.GARDIEN_SANS_PQ;
    }
    rmSync(join(dossier, 'donnees', 'cles-acces'), { recursive: true, force: true });
  });

  it.runIf(process.platform === 'darwin')('un serveur qui ne propose pas l’extension, ou un Mac sans ML-DSA (avant macOS 26) : une clé classique, sans extension', async () => {
    const classique = await handlers.get('humalis:cles:creer')!(evenement, optionsInscription(false));
    expect(classique.ok).toBe(true);
    expect(classique.reponse.clientExtensionResults).toEqual({});
    rmSync(join(dossier, 'donnees', 'cles-acces'), { recursive: true, force: true });
    process.env.GARDIEN_CLASSIQUE = '1';
    try {
      const sansPq = await handlers.get('humalis:cles:creer')!(evenement, optionsInscription(true));
      expect(sansPq.ok).toBe(true);
      expect(sansPq.reponse.clientExtensionResults).toEqual({});
      const defi = b64(randomBytes(32));
      const signee = await handlers.get('humalis:cles:signer')!(evenement, { challenge: defi, rpId: 'exemple.cd', allowCredentials: [] });
      expect(signee.ok).toBe(true);
      expect(signee.reponse.clientExtensionResults).toEqual({});
    } finally {
      delete process.env.GARDIEN_CLASSIQUE;
      rmSync(join(dossier, 'donnees', 'cles-acces'), { recursive: true, force: true });
    }
  });

  const PACK = process.env.HUMALIS_PACK_SECURITE;
  it.runIf(process.platform === 'darwin' && Boolean(PACK))('le vrai createWebauthnService (1.17.0) enregistre la clé hybride et exige ses deux signatures', async () => {
    const { createRequire } = await import('node:module');
    const pack = createRequire(join(PACK!, 'package.json'))('./src');
    const magasin = pack.createMemoryWebauthnStore();
    const service = pack.createWebauthnService(magasin, { allowedOrigins: ['https://exemple.cd'], recoveryCodeSecret: 's' });
    const requete = { headers: { origin: 'https://exemple.cd' } };
    const options = await service.getRegistrationOptions(requete, 'u1', 'awa@exemple.cd');
    const creee = await handlers.get('humalis:cles:creer')!(evenement, options);
    expect(creee.ok, JSON.stringify(creee)).toBe(true);
    await service.verifyRegistration('u1', creee.reponse, 'Mac');
    expect((await magasin.getCredentialsForUser('u1'))[0].pqAlg).toBe('ML-DSA-65');
    const connexion = await service.getAuthenticationOptions(requete, 'u1');
    const signee = await handlers.get('humalis:cles:signer')!(evenement, connexion);
    await expect(service.verifyAuthentication('u1', signee.reponse)).resolves.toBe(true);
    // Un défi neuf, la réponse de l'application, sans sa signature ML-DSA : refusée (aucune rétrogradation).
    const encore = await handlers.get('humalis:cles:signer')!(evenement, await service.getAuthenticationOptions(requete, 'u1'));
    await expect(service.verifyAuthentication('u1', { ...encore.reponse, clientExtensionResults: {} })).rejects.toMatchObject({ statusCode: 401 });
    // Témoin : la même réponse, entière, sur un défi neuf.
    const temoin = await handlers.get('humalis:cles:signer')!(evenement, await service.getAuthenticationOptions(requete, 'u1'));
    await expect(service.verifyAuthentication('u1', temoin.reponse)).resolves.toBe(true);
  });

  it('le processus principal passe le contrôle des types du projet produit (strict, NodeNext, types de Node)', () => {
    // La vraie construction (tsc -p tsconfig.electron.json) avait trouvé deux fautes que l'exécution ne voyait pas.
    const ici = mkdtempSync(join(tmpdir(), 'humalis-cles-types-'));
    try {
      mkdirSync(join(ici, 'electron'));
      writeFileSync(join(ici, 'electron', 'cles.ts'), fichiers.get('electron/cles.ts')!);
      // Electron seul est remplacé par ses déclarations utiles ici ; Node garde ses vrais types.
      writeFileSync(join(ici, 'electron', 'electron.d.ts'), "declare namespace NodeJS { interface Process { resourcesPath: string } }\ndeclare module 'electron' {\n  export const app: { isPackaged: boolean; getPath(nom: string): string };\n  export type IpcMainInvokeEvent = { sender: unknown; senderFrame?: { url: string } | null };\n  export const ipcMain: { handle(canal: string, f: (evenement: IpcMainInvokeEvent, ...args: any[]) => unknown): void };\n  export class BrowserWindow { static fromWebContents(contenu: unknown): BrowserWindow | null; getNativeWindowHandle(): Buffer }\n  export const dialog: { showMessageBox(...args: any[]): Promise<{ response: number }> };\n}\n");
      const config = JSON.parse(fichiers.get('tsconfig.electron.json')!);
      writeFileSync(join(ici, 'tsconfig.json'), JSON.stringify({ compilerOptions: { ...config.compilerOptions, noEmit: true, typeRoots: [join(process.cwd(), 'node_modules', '@types')] }, include: ['electron/cles.ts', 'electron/electron.d.ts'] }));
      writeFileSync(join(ici, 'package.json'), JSON.stringify({ type: 'module' }));
      symlinkSync(join(process.cwd(), 'node_modules'), join(ici, 'node_modules'));
      execFileSync(join(process.cwd(), 'node_modules', '.bin', 'tsc'), ['-p', ici], { encoding: 'utf8', stdio: 'pipe' });
    } catch (erreur) {
      throw new Error(String((erreur as { stdout?: unknown }).stdout ?? erreur));
    } finally {
      rmSync(ici, { recursive: true, force: true });
    }
  });

  it('le gardien Swift : P-256 et, sous macOS 26 ou plus, ML-DSA-65 dans la Secure Enclave, une seule demande Touch ID', () => {
    const swift = fichiers.get('electron/natif/cles-mac.swift')!;
    expect(swift).toContain('SecureEnclave.P256.Signing.PrivateKey(accessControl:');
    expect(swift).toContain('if #available(macOS 26, *)');
    expect(swift).toContain('SecureEnclave.MLDSA65.PrivateKey(accessControl:');
    expect(swift).toContain('SecureEnclave.MLDSA65.PrivateKey(dataRepresentation:');
    expect(swift).toContain(`"${CONTEXTE_CREATION}"`);
    expect(swift).toContain(`"${CONTEXTE_CONNEXION}"`);
    expect(swift).toContain('evaluateAccessControl(');
    // Aucune clé ML-DSA hors de la Secure Enclave, aucune primitive écrite ici.
    expect(swift).not.toMatch(/MLDSA65\.PrivateKey\(\)|seedRepresentation/);
    void generateKeyPairSync;
  });
});
