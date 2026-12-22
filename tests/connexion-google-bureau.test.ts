import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { RETOUR_LOCAL_SWIFT } from '../src/cibles/apple/retour-local.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { jouer } from './aide-serveur-produit.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « se connecter avec google » dans une application Mac ou Windows : le navigateur du système, un retour sur 127.0.0.1 à un
 * port libre, un défi PKCE et un « state ». Le code part au serveur, qui l'échange chez Google et vérifie le jeton avec le
 * pack de sécurité. Aucune phrase nouvelle.
 */
const SERVEUR = ['serveur "carnet" :', '>connexion google', '>donnee note :', '>>nom : texte', '>route "notes" :', '>>seul admin peut lire note', ''];
const SOURCE = programme(...SERVEUR, 'page "accueil" :', '>titre "Connexion"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>se connecter avec google');
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const application = compiler(SOURCE).application!;
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');

describe('les projets produits', () => {
  it('Mac : l’écoute locale, et son droit dans le bac à sable ; sans Google, ni l’un ni l’autre', () => {
    expect(erreurs(SOURCE)).toEqual([]);
    const { fichiers } = genererProjetApple(application, options);
    expect(tout(fichiers, /Connexions\.swift$/)).toContain('final class RetourLocalHumalis');
    expect(tout(fichiers, /\.entitlements$/)).toContain('com.apple.security.network.server');
    const sans = genererProjetApple(compiler(programme('page "accueil" :', '>titre "A"')).application!, options).fichiers;
    expect(tout(sans, /\.entitlements$/)).not.toContain('com.apple.security.network.server');
  });
  it('Windows : la phrase n’est plus refusée', () => {
    const r = genererProjetWindows(application, options);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(tout(r.fichiers as never, /\.cs$/)).toContain('ConnexionGoogleHumalis.SeConnecter()');
  });
  it('le secret du client de bureau reste sur le serveur', () => {
    const serveur = genererProjetServeur(application.serveurs[0]!, { nom: 'b', source: 'b.humalis' } as never);
    expect(serveur.get('.env.exemple')).toContain('GOOGLE_CLIENT_SECRET_BUREAU=');
    expect(tout(genererProjetApple(application, options).fichiers, /\.swift$/) + tout(genererProjetWindows(application, options).fichiers as never, /\.cs$/)).not.toContain('SECRET_BUREAU');
  });
});

describe('Mac : l’écoute locale, exécutée avec un faux navigateur', () => {
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le code revient avec la preuve ; un autre programme ne peut ni entrer, ni faire échouer', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-google-mac-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import AppKit
import CryptoKit
import Network
enum ErreurHumalis: Error { case refus(String) }
${RETOUR_LOCAL_SWIFT}
/** Une adresse demandée comme le ferait un navigateur : son statut, et sa page. */
@Sendable func demander(_ adresse: String) async -> (Int, String) {
    guard let url = URL(string: adresse), let (donnees, reponse) = try? await URLSession.shared.data(from: url) else { return (0, "") }
    return ((reponse as? HTTPURLResponse)?.statusCode ?? 0, String(decoding: donnees, as: UTF8.self))
}
func lire(_ page: URL) -> [String: String] { Dictionary(uniqueKeysWithValues: (URLComponents(url: page, resolvingAgainstBaseURL: false)?.queryItems ?? []).map { ($0.name, $0.value ?? "") }) }
actor Notes { var lignes: [String] = []; func noter(_ l: String) { lignes.append(l) } }
let notes = Notes()
@MainActor func echec(_ faire: @MainActor () async throws -> Void) async -> String {
    do { try await faire(); return "aucune erreur" } catch ErreurHumalis.refus(let m) { return m } catch { return "\\(error)" }
}
RetourLocalHumalis.ouvrir = { page in
    let p = lire(page), retour = p["redirect_uri"]!
    await notes.noter("page \\(page.host()!) \\(p["client_id"]!) \\(p["code_challenge_method"]!) \\(p["code_challenge"]!) \\(p["nonce"]!) \\(retour)")
    Task {
        await notes.noter("icône \\(await demander(retour + "/favicon.ico").0)")
        await notes.noter("faux \\(await demander(retour + "/?code=vole&state=autre").0)")
        await notes.noter("vrai \\(await demander(retour + "/?code=le-code%2F1&state=" + p["state"]!))")
    }
    return true
}
let rendu = try await RetourLocalHumalis.code(identifiant: "id-bureau")
try await Task.sleep(for: .milliseconds(600))
for l in await notes.lignes { print(l) }
print("rendu \\(rendu.code) \\(rendu.preuve) \\(rendu.nonce) \\(rendu.retour)")
print("fermée \\(await demander(rendu.retour + "/?code=x&state=y").0)")
let sansNonce = Notes()
RetourLocalHumalis.ouvrir = { page in let p = lire(page); await sansNonce.noter(p["nonce"] ?? "sans nonce"); Task { _ = await demander(p["redirect_uri"]! + "/?code=c2&state=" + p["state"]!) }; return true }
print("accord \\(try await RetourLocalHumalis.code(identifiant: "i", avecNonce: false).code) \\(await sansNonce.lignes)")
RetourLocalHumalis.ouvrir = { page in let p = lire(page); Task { _ = await demander(p["redirect_uri"]! + "/?error=access_denied&state=" + p["state"]!) }; return true }
print("refus \\(await echec { _ = try await RetourLocalHumalis.code(identifiant: "i") })")
RetourLocalHumalis.ouvrir = { _ in false }
print("navigateur \\(await echec { _ = try await RetourLocalHumalis.code(identifiant: "i") })")
RetourLocalHumalis.ouvrir = { _ in true }
let premiere = Task { await echec { _ = try await RetourLocalHumalis.code(identifiant: "i") } }
try await Task.sleep(for: .milliseconds(300))
RetourLocalHumalis.delai = 1
print("délai \\(await echec { _ = try await RetourLocalHumalis.code(identifiant: "i") })")
print("relancée \\(await premiere.value)")
`);
      const construit = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), 'main.swift', '-o', 'essai'], { cwd: d, encoding: 'utf8' });
      expect(construit.status, construit.stderr).toBe(0);
      const r = spawnSync(join(d, 'essai'), { encoding: 'utf8', timeout: 60_000 });
      const lignes = r.stdout.trim().split('\n');
      const [, hote, client, methode, defi, nonce, retour] = lignes[0]!.split(' ');
      expect([hote, client, methode]).toEqual(['accounts.google.com', 'id-bureau', 'S256']);
      expect(retour).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(lignes[1]).toBe('icône 404');
      expect(lignes[2]).toBe('faux 400');
      expect(lignes[3]).toMatch(/^vrai \(200, .*revenir à l.{1,2}application/);
      const [, code, preuve, nonceRendu, retourRendu] = lignes[4]!.split(' ');
      expect([code, nonceRendu, retourRendu]).toEqual(['le-code/1', nonce, retour]);
      expect(createHash('sha256').update(preuve!).digest('base64url')).toBe(defi);
      expect(preuve!.length).toBeGreaterThanOrEqual(43);
      expect(lignes.slice(5)).toEqual([
        'fermée 0',
        'accord c2 ["sans nonce"]',
        'refus La connexion avec Google a été annulée.',
        "navigateur Le navigateur n'a pas pu s'ouvrir pour la connexion avec Google.",
        "délai La connexion avec Google n'a pas abouti à temps (la fenêtre a peut-être été fermée) : rien n'est parti.",
        'relancée La connexion avec Google a été annulée.',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});

describe('le serveur produit, avec un faux Google', () => {
  it('échange le code, vérifie le jeton signé, et n’ouvre la session que d’un compte connu', () => {
    const r = jouer(SOURCE, 'google-bureau', () => SCENARIO, 'memoire');
    expect(r.reglage!.corps).toMatchObject({ clientIdBureau: 'id-bureau' });
    expect(JSON.stringify(r.reglage)).not.toContain('le-secret');
    expect(r.recu!.corps).toEqual({ client_id: 'id-bureau', client_secret: 'le-secret', code: 'bon', code_verifier: 'v'.repeat(43), redirect_uri: 'http://127.0.0.1:50123', grant_type: 'authorization_code' });
    expect(r.connu!.statut).toBe(200);
    expect(JSON.stringify(r.connu!.corps)).toMatch(/"token":"[^"]+"/);
    // Inconnu, autre nonce, autre public, signature d'un autre, refus de Google, Google muet.
    const CAS = ['inconnu', 'nonce', 'public', 'signature', 'refuse', 'mauvais-secret', 'panne', 'muet'];
    expect(CAS.map((n) => r[n]!.statut)).toEqual([403, 401, 401, 401, 401, 401, 502, 502]);
    // Le journal dit la cause ; la personne ne voit qu'un refus. Ni le secret, ni la preuve, ni une fausse ligne de journal.
    const journal = (n: string) => (r[n] as unknown as { journal: string[] }).journal;
    expect(journal('mauvais-secret')).toEqual(["Connexion Google : l'échange du code a été refusé (401 invalid_client). The provided client secret is invalid. [faux] ligne … … Vérifiez GOOGLE_CLIENT_ID_BUREAU et GOOGLE_CLIENT_SECRET_BUREAU."]);
    expect(journal('refuse')).toEqual(["Connexion Google : l'échange du code a été refusé (400 invalid_grant)."]);
    expect(journal('panne')).toEqual(["Connexion Google : l'échange du code a été refusé (502)."]);
    expect(journal('muet')).toEqual(["Connexion Google : Google n'a pas répondu à l'échange du code (Error)."]);
    for (const n of ['nonce', 'public', 'signature']) expect(journal(n).join()).toMatch(/^Connexion Google : le jeton d'identité n'a pas passé le contrôle \([\w-]+\)\.$/);
    expect(journal('inconnu')).toEqual([]);
    expect(JSON.stringify(r['mauvais-secret']!.corps)).not.toMatch(/invalid_client|secret/);
    // Un retour ailleurs que sur cet ordinateur, une preuve trop courte, un champ absent : rien ne part chez Google.
    expect(['ailleurs', 'courte', 'sansNonce'].map((n) => r[n]!.statut)).toEqual([400, 400, 400]);
    expect(r.appels!.corps).toEqual({ apres: r.appels!.corps.avant, avant: r.appels!.corps.avant });
    expect(r.sansReglage!.statut).toBe(503);
  }, 300_000);
});

const SCENARIO = String.raw`import { createSign, generateKeyPairSync } from 'node:crypto';
const vraie = generateKeyPairSync('rsa', { modulusLength: 2048 }), autre = generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const signer = (corps, cle = vraie.privateKey) => { const t = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' }) + '.' + b64({ iss: 'https://accounts.google.com', aud: 'id-bureau', sub: 'g-1', email_verified: true, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600, nonce: 'n'.repeat(43), ...corps }); return t + '.' + createSign('RSA-SHA256').update(t).sign(cle, 'base64url'); };
const jetons = {
  bon: () => signer({ email: 'admin@exemple.cd' }), inconnu: () => signer({ email: 'personne@exemple.cd', sub: 'g-2' }), nonce: () => signer({ email: 'admin@exemple.cd', nonce: 'autre' }),
  public: () => signer({ email: 'admin@exemple.cd', aud: 'une-autre-application' }), signature: () => signer({ email: 'admin@exemple.cd' }, autre.privateKey),
};
const recus = [], journal = []; let appels = 0;
console.warn = (...mots) => { journal.push(mots.join(' ')); };
const reponse = (corps, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'content-type': 'application/json' } });
const vrai = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const u = String(url);
  if (u === 'https://oauth2.googleapis.com/token') {
    appels++;
    const f = Object.fromEntries(new URLSearchParams(options.body)); recus.push(f);
    if (f.code === 'muet') throw new Error('coupé');
    if (f.code === 'mauvais-secret') return reponse({ error: 'invalid_client', error_description: 'The provided client secret is invalid.\n[faux] ligne le-secret ' + f.code_verifier }, 401);
    if (f.code === 'panne') return new Response('<html>502</html>', { status: 502, headers: { 'content-type': 'text/html' } });
    return jetons[f.code] ? reponse({ id_token: jetons[f.code]() }) : reponse({ error: 'invalid_grant' }, 400);
  }
  if (u.startsWith('https://www.googleapis.com/oauth2/')) return reponse({ keys: [{ ...vraie.publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig', alg: 'RS256' }] });
  return vrai(url, options);
};
const { createMemoryUsersStore } = await import('@astratra/saas-kit');
const { hashPassword } = await import('@astratra/security');
const { creerServeur } = await import('./dist/src/serveur.js');
const { creerStockageMemoire } = await import('./dist/src/humalis/stockage.js');
process.env.HUMALIS_LIMITE_CONNEXION = '1000';
const usersStore = createMemoryUsersStore();
await usersStore.create({ email: 'admin@exemple.cd', role: 'admin', passwordHash: await hashPassword('Essai-Solide-2026!') });
const ouvrir = async (googleBureau) => {
  const ecoute = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { note: creerStockageMemoire() }, googleBureau: () => googleBureau }).listen(0);
  await new Promise((pret) => ecoute.once('listening', pret));
  const base = 'http://127.0.0.1:' + ecoute.address().port;
  const csrf = /astratra_csrf=([^;]+)/.exec((await fetch(base + '/auth/google')).headers.getSetCookie().join(';'))[1];
  return async (methode, chemin, corps) => {
    const lu = await fetch(base + chemin, { method: methode, headers: { 'content-type': 'application/json', cookie: 'astratra_csrf=' + csrf, 'x-csrf-token': csrf }, ...(corps ? { body: JSON.stringify(corps) } : {}) });
    return { statut: lu.status, corps: await lu.json().catch(() => null) };
  };
};
const appel = await ouvrir({ id: 'id-bureau', secret: 'le-secret' });
const envoi = { codeVerifier: 'v'.repeat(43), redirectUri: 'http://127.0.0.1:50123', nonce: 'n'.repeat(43) };
const r = { reglage: await appel('GET', '/auth/google') };
r.connu = await appel('POST', '/auth/google/echange', { ...envoi, code: 'bon' });
r.recu = { statut: 0, corps: recus[0] };
for (const code of ['inconnu', 'nonce', 'public', 'signature', 'refuse', 'mauvais-secret', 'panne', 'muet']) {
  const deja = journal.length;
  r[code] = await appel('POST', '/auth/google/echange', { ...envoi, code });
  r[code].journal = journal.slice(deja).filter((l) => l.startsWith('Connexion Google'));
}
const avant = appels;
// Un second serveur : le premier compte déjà dix tentatives de connexion.
const suite = await ouvrir({ id: 'id-bureau', secret: 'le-secret' });
r.ailleurs = await suite('POST', '/auth/google/echange', { ...envoi, code: 'bon', redirectUri: 'http://attaquant.exemple:80' });
r.courte = await suite('POST', '/auth/google/echange', { ...envoi, code: 'bon', codeVerifier: 'v' });
r.sansNonce = await suite('POST', '/auth/google/echange', { ...envoi, code: 'bon', nonce: undefined });
r.appels = { statut: 0, corps: { avant, apres: appels } };
r.sansReglage = await (await ouvrir({}))('POST', '/auth/google/echange', { ...envoi, code: 'bon' });
console.log(JSON.stringify(r));
process.exit(0);
`;
