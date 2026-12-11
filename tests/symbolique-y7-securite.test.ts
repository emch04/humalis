/**
 * Essais de la Zone 7, étape Y7 : sécurité, plafonds, fuzzing du lecteur de formules
 * et essais d'attaque (Node WASM, C natif et serveur produit).
 *
 * Attaques vérifiées (doivent échouer proprement et vite, sans crash ni blocage) :
 * - `(x + 1)^100000` dans developper, factoriser, simplifier, resoudre equation ;
 * - `2^(2^100)`, `(3/2)^100000`, `(2^5000)^5000` et substitution `2^(2^100)` ;
 * - formule de 1 Mo (`1_000_000` caractères) ;
 * - imbrication de 500 niveaux de parenthèses ;
 * - plus de 64 symboles distincts ;
 * - fuzzing déterministe (500 entrées adversariales) sur TS `validerSyntaxeFormuleTexte`,
 *   WASM `hs_lire_formule` et C natif `hs_lire_formule` ;
 * - plafond de durée sur serveur produit (`HUMALIS_SYMBOLIQUE_DELAI_MAX`) avec reprise saine ;
 * - absence totale d'`eval` / `new Function` dans les runtimes produits.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { validerSyntaxeFormuleTexte } from '../src/analyse/symbolique.js';
import { SYMBOLIQUE_WEB_JS, TRAVAILLEUR_SYMBOLIQUE_WEB_JS } from '../src/cibles/commun/symbolique-web.js';
import { symboliqueServeurMjs } from '../src/cibles/serveur/symbolique.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import {
  HUMALIS_SYMBOLIQUE_H,
  lireSymboliqueWasm,
  preparerEnveloppeSymEngine,
  trouverSymboliqueWasm,
} from '../src/cibles/commun/symbolique-natif.js';
import { executerNodeEtC } from './outils-symbolique.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

function ecrireProjet(dossier: string, fichiers: Map<string, string>): void {
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, octetsAEcrire(contenu));
  }
}

/** Générateur pseudo-aléatoire déterministe (xorshift32) pour le fuzzing reproductible. */
function genererEntreesFuzz(nb: number): string[] {
  let etat = 0x5f3759df;
  const suivant = () => {
    etat ^= etat << 13;
    etat ^= etat >>> 17;
    etat ^= etat << 5;
    return (etat >>> 0) / 4294967296;
  };
  const alphabet = [
    'x', 'y', 'z', 't', '0', '1', '2', '9', '+', '-', '*', '/', '^', '(', ')', ',', '.', ' ',
    'sin(', 'cos(', 'tan(', 'exp(', 'ln(', 'sqrt(', 'abs(', 'pi', 'e', 'infini',
    '***', '///', '^^^', '(((', ')))', ';', '\n', '\t', '$', '`', '"', "'", '\\', '@', '#',
    'eval(1)', 'process.exit(1)', '__proto__', '<script>', '1e999999', '99999999999999999999',
    'α', 'é', '∑', '∞', 'π', '\x00', '\x07', '()', '(-)', '+-+', '1/0', '0/0', '2^2^2^2^2',
  ];

  const cas: string[] = [
    '',
    '   ',
    '(',
    ')',
    '()',
    '((()))',
    'x^',
    '^x',
    'x + * y',
    'x**2',
    '1 / 0',
    'x / (1 - 1)',
    '2^(2^100)',
    '2^2^100',
    '(x+1)^100000',
    '(3/2)^100000',
    '('.repeat(65) + 'x' + ')'.repeat(65),
    '('.repeat(500) + 'x' + ')'.repeat(500),
    'x+'.repeat(5000) + 'x',
    'a0+a1+a2',
    Array.from({ length: 70 }, (_, i) => `v${i}`).join('+'),
    'sin()',
    'sin(x, y)',
    'foo(x)',
    'eval("1+1")',
    'x; system("id")',
    'x\x00+1',
    '1..2',
    '1,2,3',
    '-'.repeat(80) + 'x',
    '+'.repeat(80) + 'x',
    'sin('.repeat(70) + 'x' + ')'.repeat(70),
    '0^0',
    '(-1)^(1/2)',
    'ln(0)',
    'sqrt(-1)',
    'tan(pi/2)',
    'infini - infini',
    '0 * infini',
    '1/infini',
  ];

  while (cas.length < nb) {
    const longueur = 1 + Math.floor(suivant() * 28);
    let s = '';
    for (let i = 0; i < longueur; i++) {
      s += alphabet[Math.floor(suivant() * alphabet.length)];
    }
    cas.push(s);
  }
  return cas;
}

describe('Zone 7 — Y7 : sécurité, plafonds, fuzzing et essais d’attaque', () => {
  it('1. Zéro eval / new Function dans les runtimes symboliques (web, travailleur et serveur)', () => {
    for (const [nom, code] of [
      ['SYMBOLIQUE_WEB_JS', SYMBOLIQUE_WEB_JS],
      ['TRAVAILLEUR_SYMBOLIQUE_WEB_JS', TRAVAILLEUR_SYMBOLIQUE_WEB_JS],
      ['symboliqueServeurMjs', symboliqueServeurMjs()],
    ] as const) {
      expect(code, nom).not.toMatch(/\beval\s*\(/);
      expect(code, nom).not.toMatch(/\bnew\s+Function\b/);
    }
  });

  it('2. Attaques classiques échouent proprement et vite (< 3 s) en Node (WASM) et en C natif', () => {
    const source = `
programme :
    symbole x, y

    # Attaque 1 : (x + 1)^100000 dans developper, factoriser, simplifier, resoudre equation
    variable grand_poly = puissance de (x + 1) par 100000
    essayer :
        variable d1 = developper grand_poly
        afficher "echec_dev={d1}"
    si erreur :
        afficher "atk_dev=bloque"

    essayer :
        variable f1 = factoriser grand_poly
        afficher "echec_fact={f1}"
    si erreur :
        afficher "atk_fact=bloque"

    essayer :
        variable s1 = simplifier grand_poly
        afficher "simp_compact={s1}"
    si erreur :
        afficher "simp_compact=bloque"

    essayer :
        variable r1 = resoudre equation grand_poly est egal a 0 pour x
        afficher "echec_res={joindre r1 avec ","}"
    si erreur :
        afficher "atk_res=bloque"

    # Attaque 2 : 2^(2^100), (3/2)^100000, (2^5000)^5000 et substitution 2^(2^100)
    essayer :
        variable e1 = lire formule "2^(2^100)"
        afficher "echec_tour1={e1}"
    si erreur :
        afficher "atk_tour_lire=bloque"

    variable deux (formule) = 2
    essayer :
        variable e2 = puissance de deux par (puissance de deux par 100)
        afficher "echec_tour2={e2}"
    si erreur :
        afficher "atk_tour_op=bloque"

    essayer :
        variable e3 = lire formule "(3/2)^100000"
        afficher "echec_rat={e3}"
    si erreur :
        afficher "atk_rat=bloque"

    essayer :
        variable base_sub = puissance de x par y
        variable gros_exp = puissance de 2 par 100
        variable e4 = substituer x par 2 et y par gros_exp dans base_sub
        afficher "echec_sub={e4}"
    si erreur :
        afficher "atk_sub=bloque"

    # Attaque 3 : formule de 1 Mo (construite dynamiquement)
    variable bloc = "x+x+x+x+x+x+x+x+x+x+"
    variable gros = bloc
    pour chaque k de 1 a 16 :
        changer gros par "{gros}{gros}"
    essayer :
        variable m1 = lire formule "{gros}x"
        afficher "echec_1mo={m1}"
    si erreur :
        afficher "atk_1mo=bloque"

    # Attaque 4 : imbrication de 500 niveaux
    variable ouvr = "("
    variable ferm = ")"
    pour chaque k de 1 a 9 :
        changer ouvr par "{ouvr}{ouvr}"
        changer ferm par "{ferm}{ferm}"
    essayer :
        variable p500 = lire formule "{ouvr}x{ferm}"
        afficher "echec_500={p500}"
    si erreur :
        afficher "atk_500=bloque"

    # Attaque 5 : plus de 64 symboles distincts
    variable beaucoup = "v0"
    pour chaque k de 1 a 70 :
        changer beaucoup par "{beaucoup}+v{k}"
    essayer :
        variable s70 = lire formule beaucoup
        afficher "echec_70sym={s70}"
    si erreur :
        afficher "atk_70sym=bloque"

    # Vérifie qu'après toutes les attaques le moteur reste parfaitement sain.
    variable ok = derivee de (puissance de x par 3) par rapport a x
    afficher "sain={ok}"
`;
    const t0 = performance.now();
    const { node, c } = executerNodeEtC(source);
    const dureeMs = performance.now() - t0;

    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);
    // Compilation + exécution Node + C doivent rester largement rapides (les attaques elles-mêmes prennent quelques ms).
    expect(dureeMs).toBeLessThan(20_000);

    const lignes = node.stdout.trim().split('\n');
    for (const attendu of [
      'atk_dev=bloque',
      'atk_fact=bloque',
      'atk_res=bloque',
      'atk_tour_lire=bloque',
      'atk_tour_op=bloque',
      'atk_rat=bloque',
      'atk_sub=bloque',
      'atk_1mo=bloque',
      'atk_500=bloque',
      'atk_70sym=bloque',
      'sain=3*x^2',
    ]) {
      expect(lignes).toContain(attendu);
    }
    // `simplifier` ne doit jamais développer (x+1)^100000 : soit il le garde compact en O(1), soit il le refuse.
    const ligneSimp = lignes.find((l) => l.startsWith('simp_compact='));
    expect(ligneSimp === 'simp_compact=(1 + x)^100000' || ligneSimp === 'simp_compact=bloque').toBe(true);
  }, 60_000);

  it('3. Refuse aussi à la compilation les littéraux hors plafonds (1 Mo, 500 niveaux, 70 symboles, ordre > 20/30)', () => {
    const unMo = 'x+'.repeat(500_000) + 'x';
    const prof500 = '('.repeat(500) + 'x' + ')'.repeat(500);
    const syms70 = Array.from({ length: 70 }, (_, i) => `v${i}`).join('+');

    expect(validerSyntaxeFormuleTexte(unMo)).toMatch(/longueur maximale|4 096/);
    expect(validerSyntaxeFormuleTexte(prof500)).toMatch(/profondément imbriquée|64/);
    expect(validerSyntaxeFormuleTexte(syms70)).toMatch(/trop de symboles|64/);

    const r1 = compiler(`programme :\n    variable f = lire formule "${prof500}"\n    afficher f\n`);
    expect(r1.diagnostics.some((d) => d.gravite === 'erreur' && /64/.test(d.message))).toBe(true);

    const r2 = compiler(`programme :\n    symbole x\n    variable d = derivee d'ordre 21 de x par rapport a x\n    afficher d\n`);
    expect(r2.diagnostics.some((d) => d.gravite === 'erreur' && /20/.test(d.message))).toBe(true);

    const r3 = compiler(`programme :\n    symbole x\n    variable s = serie de x par rapport a x a l'ordre 31\n    afficher s\n`);
    expect(r3.diagnostics.some((d) => d.gravite === 'erreur' && /30/.test(d.message))).toBe(true);
  });

  it('4. Fuzzing déterministe (500 entrées adversariales) sur TS, WASM et C natif : zéro crash, erreurs propres et rapides', async () => {
    const entrees = genererEntreesFuzz(500);

    // 4a) Validateur TypeScript : jamais d'exception non gérée.
    const tTs = performance.now();
    let validesTs = 0;
    for (const s of entrees) {
      const err = validerSyntaxeFormuleTexte(s);
      if (err === undefined) validesTs++;
      else expect(typeof err).toBe('string');
    }
    expect(performance.now() - tTs).toBeLessThan(2_000);
    expect(validesTs).toBeGreaterThan(0);

    // 4b) Module WebAssembly `hs_lire_formule` : zéro trap WASM, zéro fuite de handles.
    const paquet = trouverSymboliqueWasm();
    expect(paquet).toBeDefined();
    const { default: creerModule } = await import(pathToFileURL(paquet!.mjs).href);
    const mod = await creerModule();
    const tWasm = performance.now();
    mod._hs_fixer_delai_ms(1000);
    let okWasm = 0;
    let errWasm = 0;
    for (const s of entrees) {
      const len = mod.lengthBytesUTF8(s) + 1;
      const ptr = mod._malloc(len);
      mod.stringToUTF8(s, ptr, len);
      const h = mod._hs_lire_formule(ptr);
      mod._free(ptr);
      if (h !== 0) {
        okWasm++;
        const pTxt = mod._hs_en_texte(h);
        if (pTxt !== 0) mod._hs_liberer_texte(pTxt);
        mod._hs_liberer(h);
      } else {
        errWasm++;
        const pErr = mod._hs_derniere_erreur();
        expect(mod.UTF8ToString(pErr).length).toBeGreaterThan(0);
      }
    }
    expect(performance.now() - tWasm).toBeLessThan(5_000);
    expect(okWasm).toBeGreaterThan(0);
    expect(errWasm).toBeGreaterThan(100);

    // 4c) Même corpus en C natif : compile et exécute directement sur l'enveloppe C++ liée à libsymengine.a.
    const cxx = '/usr/bin/clang++';
    const envSym = preparerEnveloppeSymEngine({ horsLigne: true });
    const dir = mkdtempSync(join(tmpdir(), 'humalis-sym-y7-fuzz-'));
    try {
      writeFileSync(join(dir, 'humalis-symbolique.h'), HUMALIS_SYMBOLIQUE_H, 'utf8');
      // Écrit le corpus avec longueur explicite pour tester aussi les octets NUL (tronqués au premier NUL en C).
      const corpusPath = join(dir, 'corpus.txt');
      writeFileSync(corpusPath, entrees.map((e) => Buffer.from(e, 'utf8').toString('hex')).join('\n') + '\n', 'utf8');
      writeFileSync(
        join(dir, 'fuzz.cpp'),
        `#include "humalis-symbolique.h"
#include <cstdio>
#include <fstream>
#include <string>

static int hexval(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
  if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
  return 0;
}

int main(int argc, char **argv) {
  hs_fixer_delai_ms(1000);
  std::ifstream in(argv[1]);
  std::string ligne;
  int ok = 0, err = 0;
  while (std::getline(in, ligne)) {
    std::string raw;
    for (size_t i = 0; i + 1 < ligne.size(); i += 2) {
      raw.push_back(static_cast<char>((hexval(ligne[i]) << 4) | hexval(ligne[i + 1])));
    }
    HSFormule *f = hs_lire_formule(raw.c_str());
    if (f) {
      ++ok;
      char *t = hs_en_texte(f);
      if (t) hs_liberer_texte(t);
      hs_liberer(f);
    } else {
      ++err;
    }
  }
  // Vérifie aussi 1 Mo en C natif directement.
  std::string unMo;
  unMo.reserve(1000010);
  for (int i = 0; i < 500000; ++i) unMo += "x+";
  unMo += "x";
  HSFormule *gros = hs_lire_formule(unMo.c_str());
  if (gros) { hs_liberer(gros); return 2; }
  std::printf("OK=%d ERR=%d UNMO=bloque\\n", ok, err);
  return 0;
}
`,
      );
      execFileSync(
        cxx,
        ['-O2', '-std=c++17', `-I${dir}`, join(dir, 'fuzz.cpp'), envSym.objetWrapper, ...envSym.drapeauxLien, '-o', join(dir, 'fuzz')],
        { stdio: 'pipe' },
      );
      const tC = performance.now();
      const out = execFileSync(join(dir, 'fuzz'), [corpusPath], { encoding: 'utf8', timeout: 10_000 });
      expect(performance.now() - tC).toBeLessThan(5_000);
      expect(out.trim()).toBe(`OK=${okWasm} ERR=${errWasm} UNMO=bloque`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('5. Serveur produit : attaques rejetées proprement et vite (400/408), worker terminé sur délai, serveur reste sain', () => {
    const source = `serveur "securite-sym" :
    roles analyste
    donnee calcul_sym :
        formule_texte : texte
        resultat : texte
    route "calculs" :
        connecte peut lire calcul_sym
        connecte peut creer calcul_sym
        connecte peut faire "evaluer_formule" sur calcul_sym :
            symbole x
            calcul f = lire formule calcul_sym.formule_texte
            calcul d = developper f
            changer calcul_sym.resultat par "{d}"
        connecte peut faire "calcul_lent" sur calcul_sym :
            symbole x
            calcul d = derivee d'ordre 14 de ((sinus de (puissance de x par 2 + x) * exponentielle de (x / 2)) / (2 + cosinus de (puissance de x par 3 + x))) par rapport a x
            changer calcul_sym.resultat par "{d}"
`;
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = dossierDEssai('humalis-sym-y7-secu-serveur');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });

    const symboliqueWeb = lireSymboliqueWasm({ horsLigne: true });
    const fichiers = genererProjetServeur(application!.serveurs[0]!, {
      nom: 'securite-sym',
      source: 'securite-sym.humalis',
      symboliqueWeb,
    });
    ecrireProjet(dossier, fichiers);

    const scenario = `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';

const secret = 'Essai-Y7-Secu-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'alice@labo.test', role: 'analyste', passwordHash });
const stockages = { calculSym: creerStockageMemoire() };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const tok = (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: 'alice@labo.test', password: secret }) })).json()).data.token;
const auth = { ...json, authorization: 'Bearer ' + tok };

const appel = async (methode, chemin, corps) => {
  const t0 = performance.now();
  const rep = await fetch(base + chemin, { method: methode, headers: auth, body: corps === undefined ? undefined : JSON.stringify(corps) });
  return { statut: rep.status, ms: Math.round(performance.now() - t0), corps: await rep.json().catch(() => null) };
};

const testerAttaque = async (formule) => {
  const c = await appel('POST', '/api/calculs', { formuleTexte: formule, resultat: '' });
  if (c.statut !== 201) return { phase: 'post', statut: c.statut, ms: c.ms };
  const a = await appel('PATCH', '/api/calculs/faire/evaluer-formule/' + c.corps.id, {});
  return { phase: 'action', statut: a.statut, ms: a.ms };
};

const r = {};
r.poly100k = await testerAttaque('(x+1)^100000');
r.tour = await testerAttaque('2^(2^100)');
r.prof500 = await testerAttaque('('.repeat(500) + 'x' + ')'.repeat(500));
r.unMo = await testerAttaque('x+'.repeat(500000) + 'x');

// Plafond de durée strict : 0.05 s -> doit échouer vite (408 ou 400) puis la requête normale suivante passe en 200.
process.env.HUMALIS_SYMBOLIQUE_DELAI_MAX = '0.05';
const cLent = await appel('POST', '/api/calculs', { formuleTexte: 'x', resultat: '' });
r.delaiDepasse = await appel('PATCH', '/api/calculs/faire/calcul-lent/' + cLent.corps.id, {});

// Reprise saine après toutes les attaques et le timeout.
process.env.HUMALIS_SYMBOLIQUE_DELAI_MAX = '5';
const cOk = await appel('POST', '/api/calculs', { formuleTexte: '(x+1)^2', resultat: '' });
r.sain = await appel('PATCH', '/api/calculs/faire/evaluer-formule/' + cOk.corps.id, {});

ecoute.close();
ecoute.closeAllConnections();
console.log(JSON.stringify(r));
`;
    writeFileSync(join(dossier, 'scenario.mjs'), scenario);
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    const sortie = execFileSync('node', ['scenario.mjs'], {
      cwd: dossier,
      encoding: 'utf8',
      timeout: 120_000,
    });
    const r = JSON.parse(sortie.trim().split('\n').at(-1)!);

    for (const cle of ['poly100k', 'tour', 'prof500', 'unMo'] as const) {
      expect(r[cle].statut, cle).toBeGreaterThanOrEqual(400);
      expect(r[cle].statut, cle).toBeLessThan(500);
      expect(r[cle].ms, cle).toBeLessThan(3_000);
    }
    expect([400, 408]).toContain(r.delaiDepasse.statut);
    expect(r.delaiDepasse.ms).toBeLessThan(3_000);
    expect(r.sain.statut).toBe(200);
    expect(r.sain.corps.resultat).toBe('1 + 2*x + x^2');
  }, 180_000);
});
