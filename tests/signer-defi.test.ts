import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « signer defi.options avec cle d'acces dans signature » : le défi qu'un serveur envoie (des options WebAuthn) est signé par une
 * clé d'accès de l'appareil (Face ID, Touch ID, Windows Hello, une clé physique) ; la réponse WebAuthn arrive dans la variable,
 * telle que le serveur la vérifie, pour repartir dans un envoi. Un refus ou une annulation est une erreur qu'« essayer » rattrape.
 */
const SOURCE = ['source "atelier" :', '>adresse "https://api.exemple.org"', '>session astratra', '>donnee ordre :', '>>action : texte', '>>options : dictionnaire', '>route "actions/defi" :', '>>creer ordre', '>route "actions/signer" :', '>>creer ordre', ''];
const PAGE = (corps: string[]) => programme(...SOURCE, 'page "serveur" :', '>variable defi = rien', '>variable signature = rien', '>titre "Serveur"', '>si utilisateur est connecte :', '>>texte "Bienvenue"', '>bouton "Redémarrer"', '>quand l\'utilisateur clique sur "Redémarrer" :', ...corps.map((l) => `>>${l}`));
const ESSAI = PAGE(['envoyer requete vers "actions/defi" de la source "atelier" avec action = "redemarrer" dans defi', 'essayer :', '>signer defi.options avec cle d\'acces dans signature', '>envoyer requete vers "actions/signer" de la source "atelier" avec reponse = signature', '>afficher reussite "Signé"', 'si erreur :', '>afficher erreur "Refusé : {raison}"']);
const SANS_ESSAI = PAGE(['si defi est different de rien :', '>signer defi.options avec cle d\'acces dans signature', '>afficher "Suite"']);
const app = (s: string) => compiler(s).application!;
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');
const options = { nom: 'Essai', source: 'a.humalis' };

afterEach(() => vi.unstubAllGlobals());

describe('signer un défi avec une clé d’accès — l’analyse', () => {
  it('passe dans un événement', () => {
    expect(erreurs(ESSAI)).toEqual([]);
    expect(erreurs(SANS_ESSAI)).toEqual([]);
  });
  it('hors d’un événement : refusé', () => {
    expect(erreurs(programme(...SOURCE, 'page "p" :', '>variable defi = rien', '>variable s = rien', '>titre "P"', '>signer defi avec cle d\'acces dans s')).join('\n')).toContain('« signer … avec cle d\'acces » ne s\'utilise que dans un événement');
  });
  it('la variable qui reçoit la signature doit exister', () => {
    expect(erreurs(PAGE(['si defi est different de rien :', '>signer defi.options avec cle d\'acces dans inconnue'])).join('\n')).toContain('inconnue');
  });
  it('sans session ni clés d’accès dans le projet : une erreur qui dit quoi ajouter', () => {
    expect(erreurs(programme('page "p" :', '>variable d = rien', '>variable s = rien', '>titre "P"', '>bouton "X"', '>quand l\'utilisateur clique sur "X" :', '>>signer d avec cle d\'acces dans s')).join('\n')).toContain('« signer … avec cle d\'acces » demande');
  });
  it('mal écrite : une phrase qui dit comment l’écrire', () => {
    expect(compiler(PAGE(['signer defi.options dans signature'])).diagnostics.map((d) => d.message).join('\n')).toContain('signer defi.options avec cle d\'acces dans signature');
  });
});

describe('le web : le vrai code de la clé d’accès, exécuté', () => {
  const charger = async () => {
    const f = genererProjetMoteur(app(ESSAI), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-signer-'));
    writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
    writeFileSync(join(dossier, 'compte-securise.js'), f.get('src/humalis/compte-securise.js') as string);
    const module = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'compte-securise.js')).href)) as { creerCompteSecurise: (o: unknown) => { signerDefi: (o: unknown, essai?: boolean) => Promise<unknown> } };
    const dits: string[] = [];
    return { f, dits, securite: module.creerCompteSecurise({ base: '', credentials: 'include', entetes: () => ({}), relire: async () => {}, dire: (m: string) => dits.push(m) }) };
  };
  const octets = (...v: number[]) => new Uint8Array(v).buffer;

  it('le défi part en octets, la réponse revient en base64url, comme le serveur la vérifie', async () => {
    let recu: any;
    vi.stubGlobal('PublicKeyCredential', class {});
    vi.stubGlobal('navigator', { credentials: { get: async (o: any) => { recu = o; return { id: 'Y2xl', rawId: octets(99, 108, 101), type: 'public-key', authenticatorAttachment: 'platform', response: { clientDataJSON: octets(1, 2), authenticatorData: octets(3), signature: octets(251, 255), userHandle: octets(4) }, getClientExtensionResults: () => ({}) }; } } });
    const { securite } = await charger();
    const signee = await securite.signerDefi({ challenge: 'AQID', rpId: 'exemple.org', allowCredentials: [{ id: 'Y2xl', type: 'public-key' }], userVerification: 'required', timeout: 60000 }) as any;
    expect([...new Uint8Array(recu.publicKey.challenge)]).toEqual([1, 2, 3]);
    expect([...new Uint8Array(recu.publicKey.allowCredentials[0].id)]).toEqual([99, 108, 101]);
    expect(recu.publicKey.rpId).toBe('exemple.org');
    expect(signee.id).toBe('Y2xl');
    expect(signee.response).toEqual({ clientDataJSON: 'AQI', authenticatorData: 'Aw', signature: '-_8', userHandle: 'BA' });
  });
  it('un défi décrit par une donnée du programme garde les noms que le navigateur attend : domaine, clés permises, vérification', async () => {
    let recu: any;
    vi.stubGlobal('PublicKeyCredential', class {});
    vi.stubGlobal('navigator', { credentials: { get: async (o: any) => { recu = o; throw new DOMException('non', 'NotAllowedError'); } } });
    const { securite } = await charger();
    // Ce que la page a vraiment en main : la réponse de l'API, passée par les noms du programme.
    await securite.signerDefi({ challenge: 'AQID', rpid: 'exemple.org', allowcredentials: [{ id: 'Y2xl', type: 'public-key', transports: ['internal'] }], userverification: 'required', timeout: 60000 });
    expect(recu.publicKey).toMatchObject({ rpId: 'exemple.org', userVerification: 'required', timeout: 60000, allowCredentials: [{ type: 'public-key', transports: ['internal'] }] });
    expect(Object.keys(recu.publicKey).filter((nom) => /^(rpid|allowcredentials|userverification)$/.test(nom))).toEqual([]);
  });
  it('annulée par la personne : une erreur dans « essayer », un message sinon', async () => {
    vi.stubGlobal('PublicKeyCredential', class {});
    vi.stubGlobal('navigator', { credentials: { get: async () => { throw new DOMException('annulé', 'NotAllowedError'); } } });
    const { securite, dits } = await charger();
    await expect(securite.signerDefi({ challenge: 'AQID' }, true)).rejects.toThrow('La signature a été annulée.');
    expect(await securite.signerDefi({ challenge: 'AQID' })).toBe(false);
    expect(dits).toEqual(['La signature a été annulée.']);
  });
  it('un défi sans « challenge » ou un appareil sans clé d’accès : refusé avant la fenêtre', async () => {
    const { securite } = await charger();
    await expect(securite.signerDefi(null, true)).rejects.toThrow('il lui manque « challenge »');
    vi.stubGlobal('navigator', {});
    await expect(securite.signerDefi({ challenge: 'AQID' }, true)).rejects.toThrow("Cet appareil ne gère pas les clés d'accès.");
  });
  it('la page : la signature dans la variable, puis l’envoi ; un refus passe à « si erreur »', async () => {
    const { f } = await charger();
    const page = f.get('src/couches/serveur.js') as string;
    expect(page).toMatch(/const (\$signee\d+) = await utilisateur\.signerDefi\(defi\.v\?\.options, true\);\n\s+signature\.v = \1;/);
    expect(tout(genererProjetMoteur(app(SANS_ESSAI), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' }), /couches\/serveur\.js$/)).toMatch(/const (\$signee\d+) = await utilisateur\.signerDefi\(defi\.v\?\.options\);\n\s+if \(\1 === false\) return;/);
  });
});

describe('Apple, Android et Windows : la signature du système', () => {
  it('Apple', () => {
    const swift = tout(genererProjetApple(app(ESSAI) as never, options).fichiers, /\.swift$/);
    expect(swift).toMatch(/static func signerDefi\(_ recues: ValeurHumalis\) async throws -> ValeurHumalis \{\s+let options = nomsDuDefi\(recues\)/);
    expect(swift).toMatch(/signature = try await CompteSecuriseHumalis\.signerDefi\(/);
    expect(tout(genererProjetApple(app(SANS_ESSAI) as never, options).fichiers, /\.swift$/)).toMatch(/guard let (signee\d+) = await CompteSecuriseHumalis\.signerDefiOuDire\(/);
  });
  it('Android', () => {
    const kt = tout(genererProjetAndroid(app(ESSAI) as never, options).fichiers, /\.kt$/);
    expect(kt).toMatch(/suspend fun signerDefi\(recues: Any\?\): Any\? \{\s+val options = nomsDuDefi\(recues\)/);
    expect(kt).toMatch(/signature = signerDefi\(/);
    expect(tout(genererProjetAndroid(app(SANS_ESSAI) as never, options).fichiers, /\.kt$/)).toMatch(/val (signee\d+) = signerDefiOuDire\([^\n]*\) \?: return/);
  });
  it('Windows', () => {
    const cs = tout(genererProjetWindows(app(ESSAI) as never, options).fichiers, /\.cs$/);
    expect(cs).toMatch(/public static async Task<object\?> SignerDefi\(object\? recues, bool dansUnEssai = false\)\s+\{\s+var options = NomsDuDefi\(recues\);/);
    expect(cs).toMatch(/var (hSignee\d+) = await CompteSecurise\.SignerDefi\([^\n]*, true\);/);
  });
});
