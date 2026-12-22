import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { avertissements, erreurs, programme } from './analyse/aide.js';
import { pageJouable } from './aide-page-web.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

/**
 * « ouvrir la session avec reponse » : la session qu'une API rend dans une réponse ordinaire (« rester connecté », un code, une
 * inscription). Et ce que l'ouverture d'une session doit au compte d'avant : rien de lui ne reste, ses jetons d'abord.
 */
const SOURCES = (base: string, champs = ['token : texte', 'refreshToken : texte']) => [
  'source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '>donnee note :', '>>id : texte', '>route "notes" :', '>>creer note',
  'source "acces" :', `>adresse "${base}"`, '>enveloppe "data"', '>erreur dans "message"', '>essais 0', '>donnee ouverture :', ...champs.map((c) => `>>${c}`), '>>email : texte', '>route "entrer" :', '>>creer ouverture',
];
const page = (base: string, corps: string[], champs?: string[]) => programme(...SOURCES(base, champs), 'page "accueil" :', '>variable reponse = rien', '>variable vu = ""', '>titre "A"', '>si utilisateur est connecte :', '>>texte "là"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', ...corps, '>texte vu');
const ENTRER = ['>>essayer :', '>>>envoyer requete vers "entrer" de la source "acces" avec email = "x" dans reponse', '>>>ouvrir la session avec reponse', '>>>afficher "ouverte"', '>>si erreur :', '>>>afficher "{raison}"'];
const URL_FIXE = 'https://api.exemple.org';

describe('ouvrir la session avec … — la phrase', () => {
  it('se lit dans un événement, avec une source qui donne la session', () => {
    expect([erreurs(page(URL_FIXE, ENTRER)), avertissements(page(URL_FIXE, ENTRER))]).toEqual([[], []]);
  });
  it('sans session, sans jeton déclaré ou hors d’un événement : une phrase le dit', () => {
    expect(erreurs(page(URL_FIXE, ENTRER).replace('    session astratra\n', '')).join()).toMatch(/ouvrir la session/);
    expect(erreurs(page(URL_FIXE, ENTRER, ['jeton : texte'])).join()).toMatch(/la donnée « ouverture » n'a pas de champ « token »/);
    expect(avertissements(page(URL_FIXE, ENTRER, ['token : texte'])).join()).toMatch(/refreshToken/);
    expect(erreurs(programme(...SOURCES(URL_FIXE), 'page "a" :', '>variable r = rien', '>titre "A"', '>ouvrir la session avec r')).length).toBeGreaterThan(0);
    expect(erreurs(page(URL_FIXE, ['>>ouvrir la session avec "abc"'])).join()).toMatch(/attend la réponse/);
  });
});

describe('ouvrir la session avec … — sur le web', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('les cookies de la réponse font la session : elle est relue, et les jetons sortent de la variable', async () => {
    let connecte = true;
    const p = await pageJouable(page('http://localhost', ENTRER), (_m, chemin) => (chemin === '/auth/me' ? (connecte ? { corps: { data: { id: 'b' } } } : { statut: 401, corps: {} }) : { corps: { data: { token: 'jeton-b', refreshToken: 'suite-b' } } }));
    expect(await p.jouer('quandCliqueEntrer')).toEqual(['info ouverte']);
    // La seconde lecture demande à qui est le jeton reçu : personne n'avait encore lu la session.
    expect(p.recus.map(([, c]) => c)).toEqual(['/entrer', '/auth/me', '/auth/me']);
    connecte = false;
    expect(await p.jouer('quandCliqueEntrer')).toEqual(["info La session n'a pas pu s'ouvrir."]);
    expect(p.page).toMatch(/token: ''|"token": ''|, 'token', ''|\['token'\]/);
  });
  it('une réponse de forme inconnue perd ses vrais noms, et garde le reste', async () => {
    const libre = programme('source "api" :', '>adresse "http://localhost"', '>session astratra', 'page "accueil" :', '>variable reponse = rien', '>variable garde = rien', '>titre "A"', '>texte "{reponse.email}"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>envoyer requete vers "/entrer" avec email = "x" dans reponse', '>>changer garde par reponse', '>>ouvrir la session avec reponse');
    const p = await pageJouable(libre, (_m, chemin) => ({ corps: chemin === '/auth/me' ? { data: { id: 'b' } } : { token: 'jeton-b', refreshToken: 'suite-b', email: 'x' } }));
    await p.jouer('quandCliqueEntrer');
    expect([p.valeur('reponse'), p.valeur('garde')]).toEqual([{ email: 'x' }, { token: 'jeton-b', refreshToken: 'suite-b', email: 'x' }]);
  });
  /** A est connecté ; l'API répond pour B. Le navigateur ne montre pas ses cookies : le jeton de la réponse dit à qui elle est. */
  it('une session restée celle du compte d’avant n’est pas un succès', async () => {
    let cookie = 'a';
    const entetes: (string | null)[] = [];
    const jouer = async (arrivee: string, jeton: string) => {
      cookie = 'a';
      const p = await pageJouable(page('http://localhost', ENTRER), (_m, chemin, _c, h) => {
        if (chemin === '/entrer') { cookie = arrivee; return { corps: { data: { token: jeton, refreshToken: '' } } }; }
        const porteur = h?.get('authorization') ?? null;
        entetes.push(porteur);
        return { corps: { data: { id: porteur ? porteur.slice(-1) : cookie } } };
      });
      await p.preparer();
      return p.jouer('quandCliqueEntrer');
    };
    // Le cookie de B n'est pas passé : la session est encore celle d'A.
    expect(await jouer('a', 'jeton-b')).toEqual(["info La session n'a pas pu s'ouvrir."]);
    // B, puis A de nouveau : la réponse et la session sont le même compte.
    expect(await jouer('b', 'jeton-b')).toEqual(['info ouverte']);
    expect(await jouer('a', 'jeton-a')).toEqual(['info ouverte']);
    expect(entetes.filter(Boolean)).toEqual(['Bearer jeton-b', 'Bearer jeton-a']);
  });
});

describe('ouvrir la session avec … — les jetons ne restent pas dans la page', () => {
  const ordre = (source: string) => {
    const actions = JSON.stringify(compiler(source).application!.ecrans[0]!.gestionnaires);
    return { vides: [...actions.matchAll(/"(token|refreshToken)"/g)].map((m) => [m[1], m.index]) as [string, number][], ouverture: actions.indexOf('"ouvertureSession"'), actions };
  };
  it('ils sortent de la variable avant l’ouverture : ratée, rien ne reste non plus', () => {
    const { vides, ouverture } = ordre(page(URL_FIXE, ENTRER));
    expect(vides.map(([nom]) => nom)).toEqual(['token', 'refreshToken']);
    for (const [, place] of vides) expect(place).toBeLessThan(ouverture);
  });
  it('même quand la forme de la réponse n’est pas connue', () => {
    const libre = programme('source "api" :', `>adresse "${URL_FIXE}"`, '>session astratra', 'page "accueil" :', '>variable reponse = rien', '>titre "A"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>envoyer requete vers "/entrer" avec email = "x" dans reponse', '>>ouvrir la session avec reponse');
    expect(erreurs(libre)).toEqual([]);
    const { actions, ouverture } = ordre(libre);
    expect(actions.indexOf('"retraitJetons"')).toBeGreaterThan(0);
    expect(actions.indexOf('"retraitJetons"')).toBeLessThan(ouverture);
    const application = compiler(libre).application! as never, o = { nom: 'Essai', source: 'a.humalis' } as never;
    const page_ = (f: Map<string, unknown>, fin: string) => String([...f].find(([n]) => n.endsWith(fin))![1]);
    expect(page_(genererProjetApple(application, o).fichiers, 'PageAccueil.swift')).toContain('reponse = reponse.map(Session.sansJetons)');
    expect(page_(genererProjetAndroid(application, o).fichiers, 'PageAccueil.kt')).toContain('reponse = Session.sansJetons(reponse)');
    expect(page_(genererProjetWindows(application, o).fichiers, 'PageAccueil.cs')).toContain('Session.SansJetons(');
  });
});

describe('ouvrir la session avec … — les applications', () => {
  const app = (base: string) => compiler(page(base, ENTRER)).application!;
  const o = { nom: 'Essai', source: 'a.humalis' } as never;
  const tout = (f: Map<string, unknown>, fin: string) => [...f].filter(([n]) => n.endsWith(fin)).map(([, c]) => String(c)).join('\n');
  it('chaque projet donne la réponse à sa session', () => {
    expect(tout(genererProjetApple(app(URL_FIXE), o).fichiers, '.swift')).toMatch(/try await Session\.commun\.ouvrirAvecReponse\(/);
    expect(tout(genererProjetAndroid(app(URL_FIXE), o).fichiers, '.kt')).toMatch(/reponse = avecChamp\(reponse, listOf\("token"\), ""\)[\s\S]*Session\.ouvrirAvecReponse\(sessionRecue/);
    expect(tout(genererProjetWindows(app(URL_FIXE), o).fichiers, '.cs')).toMatch(/await Session\.OuvrirAvecReponse\(sessionRecue/);
  });

  let api: Server, base = '', expires = new Set<string>();
  beforeAll(async () => {
    // Chaque compte a ses jetons : « jeton-a » (court) et « suite-a » (long). « /expirer/x » fait finir le jeton court.
    api = createServer((req, res) => {
      let corps = '';
      req.on('data', (m) => { corps += m; }).on('end', () => {
        const repondre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(d)); };
        const compte = /^Bearer jeton-(\w)(\d*)$/.exec(req.headers.authorization ?? ''), adresse = req.url!;
        if (adresse.startsWith('/expirer/')) { expires.add(adresse.at(-1)!); return repondre(200, { data: {} }); }
        const permis = compte !== null && !(expires.has(compte[1]!) && compte[2] === '');
        if (adresse === '/auth/me') return permis ? repondre(200, { data: { id: compte[1] } }) : repondre(401, { message: 'Non' });
        if (adresse === '/auth/refresh') { const s = /suite-(\w)/.exec(corps)?.[1]; return s ? repondre(200, { data: { token: `jeton-${s}2`, refreshToken: `suite-${s}` } }) : repondre(401, {}); }
        return permis ? repondre(200, { data: { id: compte[1] } }) : repondre(401, { message: 'Non' });
      });
    });
    await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
    base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  });
  beforeEach(() => { expires = new Set(); });
  afterAll(() => { api.close(); });

  /** A reste connecté ; B ouvre une session courte ; le jeton de B finit : personne, jamais A. Une réponse sans jeton ne change rien. Puis B reste connecté. */
  const ATTENDU = ['a', 'b', 'refus', 'sans suite', "La session n'a pas pu s'ouvrir.", 'b', 'b', 'b2'];

  it.skipIf(!avecDotnet)('C# : le compte d’avant ne revient jamais', async () => {
    expect(await lancerCs(app(base), `
Configuration.Serveur = "${base}";
async System.Threading.Tasks.Task<string> Qui() { try { return V.T(V.Champ(V.Champ(await Serveur.Appel("/qui", source: Sources.Api with { Enveloppe = "" }), "data"), "id")); } catch (ErreurHumalis) { return "refus"; } }
await Session.Ouvrir(V.FicheDe(("token", "jeton-a"), ("refreshToken", "suite-a")));
Console.WriteLine("§" + Session.IdCompte);
await Session.OuvrirAvecReponse(V.FicheDe(("token", "jeton-b")));
Console.WriteLine("§" + Session.IdCompte);
await Serveur.Appel("/expirer/b", source: Sources.Acces);
Console.WriteLine("§" + await Qui());
Console.WriteLine("§" + (Coffre.Lire("humalis.renouvellement") ?? "sans suite"));
try { await Session.OuvrirAvecReponse(V.FicheDe(("email", "x"))); } catch (ErreurHumalis e) { Console.WriteLine("§" + e.Message); }
Console.WriteLine("§" + (Session.IdCompte ?? "personne"));
await Session.OuvrirAvecReponse(V.FicheDe(("token", "jeton-b"), ("refreshtoken", "suite-b")));
Console.WriteLine("§" + Session.IdCompte);
Console.WriteLine("§" + (Coffre.Lire("humalis.jeton") ?? "")[6..]);`)).toEqual(ATTENDU);
  }, 240_000);

  it.skipIf(!avecSwift)('Swift : le compte d’avant ne revient jamais', async () => {
    expect(await jouerSwift(app(base), `
func dire(_ t: String) { print("§" + t) }
@MainActor func qui() -> String { Session.commun.connecte ? (Session.commun.compteGarde ?? "?") : "personne" }
let source = SourceHumalis(nom: "api", adresse: "${base}", enveloppe: "data", session: true, essais: 0)
@MainActor func appeler() async -> String { do { return try await Serveur.commun.appel("/qui", comme: ValeurHumalis.self, source: source)?["id"].enTexte ?? "rien" } catch { return "refus" } }
await Session.commun.ouvrirSession(.fiche(["data": .fiche(["token": .texte("jeton-a"), "refreshToken": .texte("suite-a")])]))
dire(qui())
try await Session.commun.ouvrirAvecReponse(.fiche(["token": .texte("jeton-b")]))
dire(qui())
try await Serveur.commun.appelSansReponse("/expirer/b", source: Sources.acces)
dire(await appeler())
dire(Coffre.lire("humalis.renouvellement").flatMap { String(data: $0, encoding: .utf8) } ?? "sans suite")
do { try await Session.commun.ouvrirAvecReponse(.fiche(["email": .texte("x")])) } catch { dire(raisonDe(error)) }
dire(qui())
try await Session.commun.ouvrirAvecReponse(.fiche(["token": .texte("jeton-b"), "refreshtoken": .texte("suite-b")]))
dire(qui())
dire(String((Session.commun.jeton ?? "").dropFirst(6)))`)).toEqual(ATTENDU);
  }, 300_000);

  it.skipIf('raison' in jvm)('Kotlin : le compte d’avant ne revient jamais', async () => {
    expect(await jouerKotlin(app(base), base, `
    fun ecrit(t: String) = println("§" + t)
    fun qui() = if (Session.connecte) (Session.compteGarde ?: "?") else "personne"
    suspend fun appeler() = try { texte(champ(Serveur.appel("/qui", source = Sources.api.copy(enveloppe = "data")), "id")) } catch (e: ErreurHumalis) { "refus" }
    Session.ouvrir(mapOf("token" to "jeton-a", "refreshToken" to "suite-a"))
    ecrit(qui())
    Session.ouvrirAvecReponse(mapOf("token" to "jeton-b"))
    ecrit(qui())
    Serveur.appel("/expirer/b", source = Sources.acces)
    ecrit(appeler())
    ecrit(Coffre.lire("humalis.renouvellement") ?: "sans suite")
    try { Session.ouvrirAvecReponse(mapOf("email" to "x")) } catch (e: ErreurHumalis) { ecrit(e.raison) }
    ecrit(qui())
    Session.ouvrirAvecReponse(mapOf("token" to "jeton-b", "refreshtoken" to "suite-b"))
    ecrit(qui())
    ecrit((Session.jeton ?: "").drop(6))`)).toEqual(ATTENDU);
  }, 300_000);
});
