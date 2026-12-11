/**
 * Essais de la Zone 7, étape Y6 :
 * - `en fonction de x de f` (et plusieurs variables `en fonction de x et y de f`) en Node et C natif,
 *   avec pont vers la Zone 2 (`transformer … avec`, `resoudre equation differentielle`) ;
 * - cibles web et bureau (Electron) : SymEngine WASM dans un Web Worker dédié (zéro CDN, CSP `wasm-unsafe-eval`),
 *   vérifié dans un vrai Chromium (Playwright) avec interface cliquable pendant un calcul symbolique et
 *   concordance exacte avec Node et C ;
 * - vrai serveur produit compilé (`tsc`) et lancé (mémoire, SQLite, PostgreSQL) : `worker_threads`,
 *   droits de route (`@astratra/security`), concordance exacte, non-blocage HTTP et file bornée (`503`).
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { verifierSymboliquePourLaCible } from '../src/cibles/symbolique-refus.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { lireSymboliqueWasm } from '../src/cibles/commun/symbolique-natif.js';
import { executerNodeEtC } from './outils-symbolique.js';
import { playwright } from './aide-godot-rendu.js';
import { BASES, surBase } from './aide-bases.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

function ecrireProjet(dossier: string, fichiers: Map<string, string>): void {
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, octetsAEcrire(contenu));
  }
}

const SOURCE_PAGE_WEB_SYM = `type point_courbe :
    abscisse : texte
    ordonnee : nombre

page "calculatrice" :
    titre "Calculatrice symbolique"
    variable texte_formule = "x^3 - 3*x + 1"
    variable clics = 0
    variable en_cours = faux
    variable resume = "pret"
    variable resume_long = "attente"
    variable points (liste de point_courbe) = [point_courbe avec abscisse "0" et ordonnee 1]
    champ texte_formule avec indice "Formule"
    texte "Compteur : {clics}"
    texte "Resultat : {resume}"
    texte "Long : {resume_long}"
    graphique en courbe points avec etiquette abscisse et valeur ordonnee et description "Courbe numérique de la formule étudiée."
    bouton "Compter"
    bouton "Etudier"
    bouton "Calcul lourd" avec desactive si en_cours
    si en_cours :
        texte "Calcul en cours..."
    quand l'utilisateur clique sur "Compter" :
        changer clics par clics + 1
    quand l'utilisateur clique sur "Etudier" :
        symbole x
        variable f = lire formule texte_formule
        variable df = derivee de f par rapport a x
        variable d2f = derivee d'ordre 2 de f par rapport a x
        variable fact = factoriser df
        variable racines = resoudre equation df est egal a 0 pour x
        variable aire = integrale de f par rapport a x de 0 a 2
        variable dl = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 5
        variable lim = limite de (sinus de x / x) quand x tend vers 0
        variable ltx = en latex de df
        variable fn = en fonction de x de f
        variable xs = [-2, -1, 0, 1, 2]
        variable ys = transformer xs avec fn
        changer points par [point_courbe avec abscisse "-2" et ordonnee element 1 de ys, point_courbe avec abscisse "-1" et ordonnee element 2 de ys, point_courbe avec abscisse "0" et ordonnee element 3 de ys, point_courbe avec abscisse "1" et ordonnee element 4 de ys, point_courbe avec abscisse "2" et ordonnee element 5 de ys]
        changer resume par "DF={df}|D2={d2f}|FACT={fact}|RAC={joindre racines avec ","}|AIRE={aire}|DL={dl}|LIM={lim}|LTX={ltx}|YS={joindre ys avec ","}"
    quand l'utilisateur clique sur "Calcul lourd" :
        changer en_cours par vrai
        symbole x
        variable acc = lire formule "0"
        pour chaque k de 1 a 16 :
            variable g = derivee d'ordre 8 de (sinus de (puissance de x par 2) * exponentielle de x) par rapport a x
            variable v = evaluer g avec x = 0
            changer acc par acc + v
        changer resume_long par "FINI:{acc}"
        changer en_cours par faux
`;

const SOURCE_SERVEUR_SYM = `serveur "labo" :
    roles chercheur et lecteur
    donnee etude :
        formule_texte : texte
        derivee_texte : texte
        latex_texte : texte
        racines_texte : texte
        integrale_texte : texte
        valeur_point : nombre
        statut : texte
    route "etudes" :
        connecte peut lire etude
        connecte peut creer etude
        seul chercheur peut faire "analyser" sur etude :
            symbole x
            calcul f = lire formule etude.formule_texte
            calcul df = derivee de f par rapport a x
            calcul fact = factoriser df
            calcul racines = resoudre equation df est egal a 0 pour x
            calcul aire = integrale de f par rapport a x de 0 a 2
            calcul y2 = evaluer f avec x = 2
            changer etude.derivee_texte par "{df} | {fact}"
            changer etude.latex_texte par en latex de df
            changer etude.racines_texte par joindre racines avec ","
            changer etude.integrale_texte par "{aire}"
            changer etude.valeur_point par y2
            changer etude.statut par "ok"
        seul chercheur peut faire "calcul_long" sur etude :
            symbole x
            calcul f1 = derivee d'ordre 11 de (sinus de (puissance de x par 2 + x) * exponentielle de (x / 2) + cosinus de (puissance de x par 3)) par rapport a x
            calcul v = evaluer f1 avec x = 0
            changer etude.valeur_point par v
            changer etude.statut par "fini"
`;

// Ces essais compilent et lancent du C et du WebAssembly : seuls, 1,6 à 4,9 s chacun ; dans la suite complète, en
// parallèle, ils dépassaient le délai de 5 s par défaut (finitions du 11 déc.).
describe('Zone 7 — Y6 : en fonction de, web/bureau (Web Worker WASM) et serveur (worker_threads)', { timeout: 60_000 }, () => {
  it('1. « en fonction de » (1 et 2 variables) + pont Zone 2 (transformer, EDO) : résultats identiques en Node et C', () => {
    const source = `
programme :
    symbole x, y
    variable f = puissance de x par 3 - 3 * x + 1
    variable fn = en fonction de x de f
    variable xs = [-2, -1, 0, 1, 2]
    variable ys = transformer xs avec fn
    afficher "ys={joindre ys avec ","}"

    variable g = puissance de x par 2 + 2 * x * y + 3 * y
    variable gn = en fonction de x et y de g
    afficher "gn={gn(2, 5)}"

    variable energie = (1 / 2) * puissance de x par 2
    variable force_formule = -1 * (derivee de energie par rapport a x)
    variable force = en fonction de x de force_formule
    variable traj = resoudre equation differentielle (t et etat donne [element 2 de etat, force(element 1 de etat)]) depuis [1, 0] de 0 a 2 avec pas 0,5
    variable dernier = element (nombre de traj) de traj
    variable pos_fin = (arrondi de ((element 1 de dernier.y) * 10000)) / 10000
    variable vit_fin = (arrondi de ((element 2 de dernier.y) * 10000)) / 10000
    afficher "edo={pos_fin}|{vit_fin}"

    essayer :
        variable libre = en fonction de x de (x + y)
        afficher libre(1)
    si erreur :
        afficher "libre_refuse=oui"
`;
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const lignes = node.stdout.trim().split('\n');
    expect(lignes).toContain('ys=-1,3,1,-1,3');
    expect(lignes).toContain('gn=39');
    // Oscillateur harmonique x'' = -x, x(0) = 1, x'(0) = 0 -> x(2) = cos(2) ≈ -0.4161, x'(2) = -sin(2) ≈ -0.9093
    const ligneEdo = lignes.find((l) => l.startsWith('edo='))!;
    expect(ligneEdo).toBeDefined();
    const [pos, vit] = ligneEdo.slice(4).split('|').map((s) => Number(s.replace(',', '.')));
    expect(Math.abs(pos! - Math.cos(2))).toBeLessThan(1e-3);
    expect(Math.abs(vit! - (-Math.sin(2)))).toBeLessThan(1e-3);
    expect(lignes).toContain('libre_refuse=oui');
  });

  it('2. Génère les projets web et bureau avec SymEngine WASM local en Web Worker (zéro CDN) et CSP wasm-unsafe-eval', () => {
    const res = compiler(SOURCE_PAGE_WEB_SYM);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierSymboliquePourLaCible(res.application!, 'web')).toEqual([]);
    expect(verifierSymboliquePourLaCible(res.application!, 'desktop')).toEqual([]);

    const symboliqueWeb = lireSymboliqueWasm({ horsLigne: true });
    const web = genererProjetMoteur(res.application!, {
      nom: 'calc-web',
      source: 'calc.humalis',
      symboliqueWeb,
    });
    expect(web.has('src/humalis/symbolique.js')).toBe(true);
    expect(web.has('public/humalis/symbolique/travailleur.js')).toBe(true);
    expect(web.has('public/humalis/symbolique/humalis-symbolique.mjs')).toBe(true);
    expect(web.has('public/humalis/symbolique/humalis-symbolique.wasm')).toBe(true);
    expect(web.has('LICENCES-TIERCES.md')).toBe(true);
    expect(web.get('LICENCES-TIERCES.md')).toContain('SymEngine');
    expect(web.get('LICENCES-TIERCES.md')).toContain('MIT');
    expect(web.get('public/_headers')).toContain("'wasm-unsafe-eval'");
    expect(web.get('public/_headers')).toContain("worker-src 'self' blob:");
    expect(web.get('src/humalis/symbolique.js')).not.toMatch(/https?:\/\//);
    expect(web.get('public/humalis/symbolique/travailleur.js')).not.toMatch(/https?:\/\//);
    expect(web.get('src/couches/calculatrice.js')).toContain('await symDeriveeHumalis(');

    const bureau = genererProjetDesktop(res.application!, {
      nom: 'calc-bureau',
      source: 'calc.humalis',
      symboliqueWeb,
    });
    expect(bureau.has('src/humalis/symbolique.js')).toBe(true);
    expect(bureau.has('public/humalis/symbolique/travailleur.js')).toBe(true);
    expect(bureau.has('public/humalis/symbolique/humalis-symbolique.wasm')).toBe(true);

    // Une page sans calcul symbolique n'embarque rien.
    const simple = compiler('page "accueil" :\n    titre "Bonjour"\n');
    const webSimple = genererProjetMoteur(simple.application!, { nom: 'simple', source: 'simple.humalis' });
    expect(webSimple.has('src/humalis/symbolique.js')).toBe(false);
    expect(webSimple.has('public/humalis/symbolique/travailleur.js')).toBe(false);
  });

  it.skipIf(!playwright())('3. Playwright Chromium : SymEngine tourne en Web Worker, résultats exacts identiques à Node/C et interface cliquable', async () => {
    // Référence exacte Node et C sur la même étude.
    const refSource = `
programme :
    symbole x
    variable f = lire formule "x^3 - 3*x + 1"
    variable df = derivee de f par rapport a x
    variable d2f = derivee d'ordre 2 de f par rapport a x
    variable fact = factoriser df
    variable racines = resoudre equation df est egal a 0 pour x
    variable aire = integrale de f par rapport a x de 0 a 2
    variable dl = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 5
    variable lim = limite de (sinus de x / x) quand x tend vers 0
    variable ltx = en latex de df
    variable fn = en fonction de x de f
    variable ys = transformer [-2, -1, 0, 1, 2] avec fn
    afficher "DF={df}|D2={d2f}|FACT={fact}|RAC={joindre racines avec ","}|AIRE={aire}|DL={dl}|LIM={lim}|LTX={ltx}|YS={joindre ys avec ","}"
`;
    const ref = executerNodeEtC(refSource);
    expect(ref.node.statut, ref.node.stderr).toBe(0);
    expect(ref.c.statut, ref.c.stderr).toBe(0);
    expect(ref.c.stdout).toBe(ref.node.stdout);
    const attendu = ref.node.stdout.trim();

    const pw = playwright()!;
    const res = compiler(SOURCE_PAGE_WEB_SYM);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const symboliqueWeb = lireSymboliqueWasm({ horsLigne: true });
    const fichiers = genererProjetMoteur(res.application!, {
      nom: 'calc-chromium',
      source: 'calc.humalis',
      symboliqueWeb,
    });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-sym-y6-chromium-'));
    ecrireProjet(dossier, fichiers);

    const serveur = createServer((req, resHttp) => {
      const url = (req.url ?? '/').split('?')[0]!;
      let chemin: string;
      if (url === '/' || url === '/index.html') chemin = join(dossier, 'index.html');
      else if (url.startsWith('/humalis/')) chemin = join(dossier, 'public', url.slice(1));
      else chemin = join(dossier, url.slice(1));
      try {
        const octets = readFileSync(chemin);
        const type = chemin.endsWith('.wasm')
          ? 'application/wasm'
          : chemin.endsWith('.js') || chemin.endsWith('.mjs')
            ? 'text/javascript; charset=utf-8'
            : chemin.endsWith('.css')
              ? 'text/css; charset=utf-8'
              : chemin.endsWith('.html')
                ? 'text/html; charset=utf-8'
                : 'application/octet-stream';
        resHttp.writeHead(200, { 'content-type': type });
        resHttp.end(octets);
      } catch {
        resHttp.writeHead(404);
        resHttp.end('introuvable');
      }
    });

    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
    const { port } = serveur.address() as { port: number };
    const navigateur = await pw.chromium.launch({ headless: true });
    try {
      const page = await navigateur.newPage();
      const erreurs: string[] = [];
      const journaux: string[] = [];
      page.on('pageerror', (e: Error) => erreurs.push(e.message));
      page.on('console', (m: { type: () => string; text: () => string }) => {
        if (m.type() === 'error') journaux.push(m.text());
      });

      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });

      // 1) Étude complète de x^3 - 3*x + 1 : doit concorder exactement avec Node et C.
      await page.getByRole('button', { name: 'Etudier' }).click();
      try {
        await page.waitForFunction(() => document.body.innerText.includes('DF='), { timeout: 30_000 });
      } catch (e) {
        const body = await page.locator('body').innerText();
        throw new Error(`Timeout Etudier. erreurs=${JSON.stringify(erreurs)} console=${JSON.stringify(journaux)} body=${JSON.stringify(body)}`, { cause: e });
      }
      const texteEtude = (await page.locator('body').innerText()).replace(/[\u00a0\u202f]/g, ' ');
      expect(texteEtude).toContain(`Resultat : ${attendu}`);
      // Le graphique en courbe a bien un SVG rendu.
      expect(await page.locator('svg').count()).toBeGreaterThan(0);

      // 2) Calcul lourd dans le Web Worker : pendant qu'il tourne, on clique sur « Compter ».
      const btnLourd = page.getByRole('button', { name: 'Calcul lourd' });
      const btnCompter = page.getByRole('button', { name: 'Compter' });
      await btnLourd.click();
      for (let i = 1; i <= 5; i++) {
        await btnCompter.click();
        await page.waitForFunction((n: number) => document.body.innerText.replace(/[\u00a0\u202f]/g, ' ').includes(`Compteur : ${n}`), i, { timeout: 5_000 });
      }
      await page.waitForFunction(() => document.body.innerText.replace(/[\u00a0\u202f]/g, ' ').includes('Long : FINI:'), { timeout: 30_000 });
      const texteFinal = (await page.locator('body').innerText()).replace(/[\u00a0\u202f]/g, ' ');
      expect(texteFinal).toContain('Compteur : 5');
      expect(texteFinal).toContain('Long : FINI:-52864');
      expect(erreurs).toEqual([]);
    } finally {
      await navigateur.close();
      await new Promise<void>((ok) => serveur.close(() => ok()));
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});

const SCENARIO_SERVEUR = `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';

const secret = 'Essai-Sym-Y6-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'chercheur@labo.test', role: 'chercheur', passwordHash });
await usersStore.create({ email: 'lecteur@labo.test', role: 'lecteur', passwordHash });
const stockages = { etude: creerStockageMemoire() };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const qui = async (email) => ({ ...json, authorization: 'Bearer ' + (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email, password: secret }) })).json()).data.token });
const appel = async (methode, chemin, entetes, corps) => {
  const t0 = performance.now();
  const reponse = await fetch(base + chemin, { method: methode, headers: entetes, body: corps === undefined ? undefined : JSON.stringify(corps) });
  return { statut: reponse.status, ms: Math.round(performance.now() - t0), corps: await reponse.json().catch(() => null) };
};

const [chercheur, visiteur] = await Promise.all([qui('chercheur@labo.test'), qui('lecteur@labo.test')]);
const cree = await appel('POST', '/api/etudes', chercheur, {
  formuleTexte: 'x^3 - 3*x + 1',
  deriveeTexte: '',
  latexTexte: '',
  racinesTexte: '',
  integraleTexte: '',
  valeurPoint: 0,
  statut: 'nouveau',
});
if (cree.statut !== 201) throw new Error('POST /api/etudes a échoué : ' + JSON.stringify(cree));
const id = cree.corps.id;

const r = {};
// 1. Droits de route : anonyme -> 401, visiteur -> 403, chercheur -> 200.
r.anonyme = await appel('PATCH', '/api/etudes/faire/analyser/' + id, json, {});
r.visiteur = await appel('PATCH', '/api/etudes/faire/analyser/' + id, visiteur, {});
r.chercheur = await appel('PATCH', '/api/etudes/faire/analyser/' + id, chercheur, {});

// 2. Non-blocage HTTP pendant un calcul symbolique lourd dans worker_threads.
const promLong = appel('PATCH', '/api/etudes/faire/calcul-long/' + id, chercheur, {});
await new Promise((ok) => setTimeout(ok, 50));
const pings = [];
for (let k = 0; k < 3; k++) {
  pings.push(await appel('GET', '/api/etudes', chercheur));
  await new Promise((ok) => setTimeout(ok, 40));
}
r.long = await promLong;
r.pings = pings.map((p) => ({ statut: p.statut, ms: p.ms }));

// 3. File bornée : HUMALIS_SYMBOLIQUE_FILS=1, HUMALIS_SYMBOLIQUE_FILE_MAX=1 -> rafale de 8 appels simultanés.
const idsRafale = [];
for (let k = 0; k < 8; k++) {
  const f = await appel('POST', '/api/etudes', chercheur, {
    formuleTexte: 'x^2 + ' + k,
    deriveeTexte: '',
    latexTexte: '',
    racinesTexte: '',
    integraleTexte: '',
    valeurPoint: 0,
    statut: 'nouveau',
  });
  idsRafale.push(f.corps.id);
}
process.env.HUMALIS_SYMBOLIQUE_FILS = '1';
process.env.HUMALIS_SYMBOLIQUE_FILE_MAX = '1';
const rafale = await Promise.all(idsRafale.map((fid) => appel('PATCH', '/api/etudes/faire/calcul-long/' + fid, chercheur, {})));
r.rafaleStatuts = rafale.map((x) => x.statut);
r.apresRafale = await appel('GET', '/api/etudes', chercheur);

ecoute.close();
ecoute.closeAllConnections();
console.log(JSON.stringify(r));
`;

describe.each(BASES)('Zone 7 — Y6 : vrai serveur produit (%s)', (_nom, base) => {
  it('exécute SymEngine WASM dans worker_threads, respecte les droits de route, concorde avec Node/C, ne bloque pas HTTP et borne la file', () => {
    const { application, diagnostics } = compiler(SOURCE_SERVEUR_SYM);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = dossierDEssai('humalis-sym-y6-serveur');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });

    const symboliqueWeb = lireSymboliqueWasm({ horsLigne: true });
    const fichiers = genererProjetServeur(application!.serveurs[0]!, {
      nom: 'labo',
      source: 'labo.humalis',
      symboliqueWeb,
    });
    expect(fichiers.has('src/humalis/symbolique.mjs')).toBe(true);
    expect(fichiers.has('symbolique/humalis-symbolique.wasm')).toBe(true);
    expect(fichiers.get('.env.exemple')).toContain('HUMALIS_SYMBOLIQUE_FILS=');
    expect(fichiers.get('.env.exemple')).toContain('HUMALIS_SYMBOLIQUE_FILE_MAX=');
    expect(fichiers.get('.env.exemple')).toContain('HUMALIS_SYMBOLIQUE_DELAI_MAX=');
    ecrireProjet(dossier, fichiers);

    writeFileSync(join(dossier, 'scenario.mjs'), surBase(SCENARIO_SERVEUR, base));
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    const sortie = execFileSync('node', ['scenario.mjs'], {
      cwd: dossier,
      encoding: 'utf8',
      timeout: 180_000,
      env: { ...process.env },
    });
    const r = JSON.parse(sortie.trim().split('\n').at(-1)!);

    expect(r.anonyme.statut).toBe(401);
    expect(r.visiteur.statut).toBe(403);
    expect(r.chercheur.statut).toBe(200);
    expect(r.chercheur.corps.statut).toBe('ok');
    expect(r.chercheur.corps.deriveeTexte).toBe('-3 + 3*x^2 | 3*(1 + x)*(-1 + x)');
    expect(r.chercheur.corps.latexTexte).toBe('-3 + 3 x^2');
    expect(r.chercheur.corps.racinesTexte).toBe('-1,1');
    expect(r.chercheur.corps.integraleTexte).toBe('0');
    expect(r.chercheur.corps.valeurPoint).toBe(3);

    expect(r.long.statut).toBe(200);
    expect(r.pings.every((p: { statut: number; ms: number }) => p.statut === 200 && p.ms < 500)).toBe(true);

    // File bornée : au moins 1 rejet 503 sur la rafale de 6 et au moins 2 acceptés en 200, serveur toujours sain ensuite.
    expect(r.rafaleStatuts.filter((s: number) => s === 200).length).toBeGreaterThanOrEqual(2);
    expect(r.rafaleStatuts.filter((s: number) => s === 503).length).toBeGreaterThanOrEqual(1);
    expect(r.apresRafale.statut).toBe(200);
  }, 240_000);
});
