/**
 * Optimisation mathématique :
 * - HiGHS 1.16.1 (licence MIT, https://github.com/ERGO-Code/HiGHS, variante sans HiPO) : sources officielles
 *   téléchargées une fois dans le cache Humalis (HUMALIS_CACHE), vérifiées par leur empreinte SHA-256, puis
 *   compilées en bibliothèque statique (`libhighs.a`) pour la cible C natif.
 * - Paquet npm officiel `highs` 1.16.0 (licence MIT, WebAssembly) : archive vérifiée par SHA-256, utilisée par les
 *   programmes Node (`--cible programme` et `humalis lancer`).
 * - Enveloppe C mince `humalis-optim.h` et `humalis-optim.c` : interface stable appelée par le C produit.
 *
 * Aucun téléchargement ne se fait en silence si `HUMALIS_HORS_LIGNE=1` ou `{ horsLigne: true }` est actif : une
 * erreur claire en français indique ce qui manque dans le cache.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { arch, cpus, homedir, platform } from 'node:os';
import { join } from 'node:path';
import { TRANCHES_APPLE, contientTranches, type TrancheApple } from './xcframework-apple.js';

export const VERSION_HIGHS = '1.16.1';
export const ADRESSE_HIGHS = `https://github.com/ERGO-Code/HiGHS/archive/refs/tags/v${VERSION_HIGHS}.tar.gz`;
export const EMPREINTE_HIGHS = '91c2c1ff3e062590f37fbc3e8f37d4107bae6e663fab63e1093bb3d209266a3b';

export const VERSION_HIGHS_NPM = '1.16.0';
export const ADRESSE_HIGHS_NPM = `https://registry.npmjs.org/highs/-/highs-${VERSION_HIGHS_NPM}.tgz`;
export const EMPREINTE_HIGHS_NPM = '633fafdf73e751d83c804ed5ae780404a340b82741e5af099a6e5a9ef3b19af3';

export interface OptionsPreparationOptim {
  /** Dossier de cache Humalis (sinon HUMALIS_CACHE ou le dossier des caches du système). */
  cache?: string;
  /** Refuse tout téléchargement réseau si le fichier n'est pas déjà dans le cache avec la bonne empreinte. */
  horsLigne?: boolean;
  /** Journalisation optionnelle des téléchargements et constructions. */
  dire?: (message: string) => void;
}

export interface InstallationHighsNative {
  dossierInstall: string;
  dossierInclude: string;
  dossierLib: string;
  bibliotheque: string;
}

export interface PaquetHighsNpm {
  dossier: string;
  mjs: string;
  js: string;
  wasm: string;
}

/** Le dossier des caches de Humalis. */
export function dossierCacheOptim(override?: string): string {
  if (override) return override;
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

export function empreinteSha256(fichier: string): string {
  return createHash('sha256').update(readFileSync(fichier)).digest('hex');
}

function estHorsLigne(options?: OptionsPreparationOptim): boolean {
  if (options?.horsLigne !== undefined) return options.horsLigne;
  const v = process.env.HUMALIS_HORS_LIGNE;
  return v === '1' || v === 'true' || v === 'oui';
}

export function telechargerEtVerifierOptim(
  adresse: string,
  destination: string,
  shaAttendu: string,
  libelle: string,
  options?: OptionsPreparationOptim,
): void {
  if (existsSync(destination)) {
    const actuel = empreinteSha256(destination);
    if (actuel === shaAttendu) return;
    rmSync(destination, { force: true });
    if (estHorsLigne(options)) {
      throw new Error(`l'archive en cache de ${libelle} n'a pas l'empreinte SHA-256 attendue et le mode hors ligne interdit de la retélécharger.`);
    }
  }
  if (estHorsLigne(options)) {
    throw new Error(`${libelle} est absent du cache et le mode hors ligne (HUMALIS_HORS_LIGNE=1) interdit de le télécharger depuis ${adresse}.`);
  }
  mkdirSync(join(destination, '..'), { recursive: true });
  (options?.dire ?? (() => {}))(`Téléchargement de ${libelle}, une seule fois…`);
  try {
    execFileSync('curl', ['-sSfL', '-o', destination, adresse], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch {
    rmSync(destination, { force: true });
    throw new Error(`${libelle} n'a pas pu être téléchargé depuis ${adresse} : vérifiez la connexion, puis recompilez.`);
  }
  const calculee = empreinteSha256(destination);
  if (calculee !== shaAttendu) {
    rmSync(destination, { force: true });
    throw new Error(`l'archive de ${libelle} téléchargée n'a pas l'empreinte SHA-256 attendue (attendu ${shaAttendu}, reçu ${calculee}) : elle a été écartée.`);
  }
}

/**
 * Télécharge (si absent), vérifie par SHA-256 et extrait les sources de HiGHS 1.16.1 (variante MIT).
 * Retourne le chemin du dossier des sources extraites.
 */
export function preparerSourcesHighs(options?: OptionsPreparationOptim): string {
  const parent = join(dossierCacheOptim(options?.cache), 'highs');
  const dossierSources = join(parent, `HiGHS-${VERSION_HIGHS}`);
  if (!existsSync(join(dossierSources, 'highs', 'interfaces', 'highs_c_api.h'))) {
    const archive = join(parent, `HiGHS-${VERSION_HIGHS}.tar.gz`);
    telechargerEtVerifierOptim(
      ADRESSE_HIGHS,
      archive,
      EMPREINTE_HIGHS,
      `sources HiGHS ${VERSION_HIGHS} (variante MIT)`,
      options,
    );
    mkdirSync(parent, { recursive: true });
    execFileSync('tar', ['-xzf', archive, '-C', parent], { stdio: 'ignore' });
  }
  return dossierSources;
}

/**
 * Télécharge (si absent), vérifie par SHA-256 et extrait le paquet npm officiel `highs` 1.16.0 (WebAssembly, MIT).
 */
export function preparerHighsNpm(options?: OptionsPreparationOptim): PaquetHighsNpm {
  const parent = join(dossierCacheOptim(options?.cache), 'highs');
  const racine = join(parent, `npm-${VERSION_HIGHS_NPM}`);
  const dossier = join(racine, 'package');
  const mjs = join(dossier, 'build', 'highs.mjs');
  const js = join(dossier, 'build', 'highs.js');
  const wasm = join(dossier, 'build', 'highs.wasm');
  if (!existsSync(mjs) || !existsSync(wasm)) {
    const archive = join(parent, `highs-${VERSION_HIGHS_NPM}.tgz`);
    telechargerEtVerifierOptim(
      ADRESSE_HIGHS_NPM,
      archive,
      EMPREINTE_HIGHS_NPM,
      `paquet npm highs ${VERSION_HIGHS_NPM} (WebAssembly, licence MIT)`,
      options,
    );
    mkdirSync(racine, { recursive: true });
    execFileSync('tar', ['-xzf', archive, '-C', racine], { stdio: 'ignore' });
  }
  return { dossier, mjs, js, wasm };
}

/**
 * Cherche une installation native existante de HiGHS (`HUMALIS_HIGHS_C`, `HIGHS_C`, ou le cache Humalis).
 * Ne lance pas de compilation si elle manque.
 */
export function trouverLibHighsNative(options?: { cache?: string }): InstallationHighsNative | undefined {
  const candidats: string[] = [];
  if (process.env.HUMALIS_HIGHS_C) candidats.push(process.env.HUMALIS_HIGHS_C);
  if (process.env.HIGHS_C) candidats.push(process.env.HIGHS_C);
  candidats.push(join(dossierCacheOptim(options?.cache), 'highs', `install-${VERSION_HIGHS}-${platform()}-${arch()}`));

  for (const dossierInstall of candidats) {
    const dossierInclude = join(dossierInstall, 'include', 'highs');
    const entete = join(dossierInclude, 'interfaces', 'highs_c_api.h');
    for (const sousLib of ['lib', 'lib64']) {
      const dossierLib = join(dossierInstall, sousLib);
      const bibStatique = join(dossierLib, 'libhighs.a');
      const bibDyn = join(dossierLib, platform() === 'darwin' ? 'libhighs.dylib' : 'libhighs.so');
      if (existsSync(entete) && existsSync(bibStatique)) {
        return { dossierInstall, dossierInclude, dossierLib, bibliotheque: bibStatique };
      }
      if (existsSync(entete) && existsSync(bibDyn)) {
        return { dossierInstall, dossierInclude, dossierLib, bibliotheque: bibDyn };
      }
    }
  }
  return undefined;
}

/**
 * Construit (une seule fois par plateforme) et installe `libhighs.a` (variante MIT pure, sans HiPO) dans le cache Humalis.
 */
export function preparerLibHighsNative(options?: OptionsPreparationOptim): InstallationHighsNative {
  const existante = trouverLibHighsNative(options);
  if (existante) return existante;

  const sources = preparerSourcesHighs(options);
  const parent = join(dossierCacheOptim(options?.cache), 'highs');
  const tag = `${VERSION_HIGHS}-${platform()}-${arch()}`;
  const dossierBuild = join(parent, `build-${tag}`);
  const dossierInstall = join(parent, `install-${tag}`);
  mkdirSync(dossierBuild, { recursive: true });
  mkdirSync(dossierInstall, { recursive: true });

  const dire = options?.dire ?? (() => {});
  dire(`Construction de HiGHS ${VERSION_HIGHS} (bibliothèque statique MIT, une seule fois)…`);
  const emplois = Math.max(1, Math.min(4, cpus().length));
  try {
    execFileSync(
      'cmake',
      [
        '-S', sources,
        '-B', dossierBuild,
        '-DCMAKE_BUILD_TYPE=Release',
        `-DCMAKE_INSTALL_PREFIX=${dossierInstall}`,
        '-DHIPO=OFF',
        '-DZLIB=OFF',
        '-DBUILD_SHARED_LIBS=OFF',
        '-DBUILD_TESTING=OFF',
        '-DBUILD_EXAMPLES=OFF',
        '-DBUILD_CXX_EXE=OFF',
        '-DFORTRAN=OFF',
        '-DCSHARP=OFF',
        '-DPYTHON_BUILD_SETUP=OFF',
        '-DFAST_BUILD=ON',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
    execFileSync(
      'cmake',
      ['--build', dossierBuild, '--target', 'install', '-j', String(emplois)],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
  } catch (err) {
    const detail = err instanceof Error && 'stderr' in err ? String((err as { stderr?: unknown }).stderr ?? '') : String(err);
    throw new Error(`la construction native de HiGHS ${VERSION_HIGHS} a échoué (vérifiez cmake et le compilateur C++) : ${detail.slice(0, 600)}`);
  }

  const installee = trouverLibHighsNative(options);
  if (!installee) {
    throw new Error(`HiGHS ${VERSION_HIGHS} a été construit mais libhighs.a ou highs_c_api.h est introuvable dans ${dossierInstall}.`);
  }
  return installee;
}

/**
 * Lit les fichiers WebAssembly locaux de `highs` 1.16.0 (`highs.mjs` et `highs.wasm`) depuis le cache vérifié
 * (SHA-256 épinglé) pour les embarquer dans un site web, une application bureau ou un serveur produit.
 */
export function lireHighsWeb(options?: OptionsPreparationOptim): Map<string, Buffer> {
  const pkg = preparerHighsNpm(options);
  return new Map<string, Buffer>([
    ['highs.mjs', readFileSync(pkg.mjs)],
    ['highs.wasm', readFileSync(pkg.wasm)],
  ]);
}

/** Notice de licence tierce pour les projets qui lient HiGHS (variante MIT). */
export function licencesTiercesHighs(cible: 'node' | 'c' | 'web' | 'serveur' | 'mobile' | 'windows'): string {
  const paquet = cible === 'c' || cible === 'mobile' || cible === 'windows'
    ? `HiGHS ${VERSION_HIGHS} (https://github.com/ERGO-Code/HiGHS, variante MIT sans HiPO)`
    : `highs ${VERSION_HIGHS_NPM} (WebAssembly, https://www.npmjs.com/package/highs, basé sur HiGHS)`;
  return `# Licences tierces (optimisation)

Ce projet emploie ${paquet}, distribué sous licence MIT.

\`\`\`
MIT License

Copyright (c) 2026 HiGHS

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
\`\`\`
`;
}

// ─── Enveloppe C mince : humalis-optim.h et humalis-optim.c ──────────────

export const HUMALIS_OPTIM_H = `/* Produit par Humalis : enveloppe C mince d'optimisation sur HiGHS ${VERSION_HIGHS} (licence MIT). */
#ifndef HUMALIS_OPTIM_H
#define HUMALIS_OPTIM_H

#include <stddef.h>

#if defined(_WIN32)
#  if defined(HUMALIS_OPTIM_EXPORTS)
#    define HUMALIS_OPTIM_API __declspec(dllexport)
#  else
#    define HUMALIS_OPTIM_API __declspec(dllimport)
#  endif
#else
#  define HUMALIS_OPTIM_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

/** Statut normalisé Humalis d'une résolution. */
typedef enum {
  HO_STATUT_OPTIMAL = 0,       /* "optimal" */
  HO_STATUT_REALISABLE = 1,    /* "realisable" */
  HO_STATUT_IMPOSSIBLE = 2,    /* "impossible" */
  HO_STATUT_NON_BORNE = 3,     /* "non borne" */
  HO_STATUT_TEMPS_DEPASSE = 4, /* "temps depasse" */
  HO_STATUT_ERREUR = 5         /* erreur de modèle, d'entrée ou interne */
} HOStatut;

/** Sens de l'objectif. */
typedef enum {
  HO_SENS_AUCUN = 0,     /* faisabilité seule */
  HO_SENS_MINIMISER = 1, /* minimiser */
  HO_SENS_MAXIMISER = -1 /* maximiser */
} HOSens;

/** Type d'une variable de décision. */
typedef enum {
  HO_VAR_CONTINUE = 0,
  HO_VAR_ENTIERE = 1,
  HO_VAR_BOOLEENNE = 2 /* entière dans [0, 1] */
} HOVarType;

typedef struct HOModele HOModele;

typedef struct {
  HOStatut statut;
  int a_solution;
  int a_objectif;
  double objectif;
  double ecart;
  double duree;
  int nb_variables;
  double *valeurs;  /* tableau de taille nb_variables si a_solution != 0, sinon NULL */
  char **noms;      /* noms des variables pour ho_resoudre_fichier_modele, sinon NULL */
  char erreur[512]; /* raison en français si statut == HO_STATUT_ERREUR */
} HOResultat;

/** Version du solveur HiGHS lié (ex. "1.16.1"). */
HUMALIS_OPTIM_API const char *ho_version_highs(void);

/** Crée un modèle linéaire / en nombres entiers vide. */
HUMALIS_OPTIM_API HOModele *ho_creer(void);

/** Libère le modèle. */
HUMALIS_OPTIM_API void ho_detruire(HOModele *m);

/** Fixe le sens de l'objectif et son terme constant. */
HUMALIS_OPTIM_API void ho_objectif(HOModele *m, HOSens sens, double constante);

/**
 * Ajoute une variable de décision (utiliser -INFINITY / +INFINITY pour une borne absente).
 * Retourne l'indice de la colonne (>= 0), ou -1 si erreur ou plafond dépassé.
 */
HUMALIS_OPTIM_API int ho_ajouter_variable(HOModele *m, double borne_basse, double borne_haute, double cout, HOVarType type);

/** Ajoute delta au coefficient d'objectif de la colonne col. Retourne 0 en cas de succès, -1 sinon. */
HUMALIS_OPTIM_API int ho_ajouter_cout(HOModele *m, int col, double delta);

/**
 * Ajoute une contrainte linéaire : borne_basse <= sum(coeffs[k] * x[indices[k]]) <= borne_haute.
 * Les indices répétés sont fusionnés automatiquement. Retourne 0 en cas de succès, -1 sinon.
 */
HUMALIS_OPTIM_API int ho_ajouter_contrainte(HOModele *m, int nb_termes, const int *indices, const double *coeffs, double borne_basse, double borne_haute);

/**
 * Résout le modèle avec HiGHS.
 * delai_secondes <= 0 utilise 30.0 s par défaut.
 * deterministe != 0 fixe threads=1 et random_seed=42.
 */
HUMALIS_OPTIM_API HOResultat ho_resoudre(HOModele *m, double delai_secondes, int deterministe);

/**
 * Résout un fichier modèle .lp ou .mps (chemin relatif uniquement, pas de "..", taille bornée).
 * taille_max_octets == 0 utilise 10 Mo par défaut.
 */
HUMALIS_OPTIM_API HOResultat ho_resoudre_fichier_modele(const char *chemin, double delai_secondes, size_t taille_max_octets, int deterministe);

/** Libère la mémoire portée par un HOResultat. */
HUMALIS_OPTIM_API void ho_liberer_resultat(HOResultat *res);

/** Libellé Humalis du statut ("optimal", "realisable", "impossible", "non borne", "temps depasse"). */
HUMALIS_OPTIM_API const char *ho_libelle_statut(HOStatut statut);

/** Variantes par pointeur opaque pour P/Invoke (Windows C#) et ponts FFI. */
HUMALIS_OPTIM_API HOResultat *ho_resoudre_ptr(HOModele *m, double delai_secondes, int deterministe);
HUMALIS_OPTIM_API HOResultat *ho_resoudre_fichier_modele_ptr(const char *chemin, double delai_secondes, size_t taille_max_octets, int deterministe);
HUMALIS_OPTIM_API int ho_res_statut(const HOResultat *res);
HUMALIS_OPTIM_API int ho_res_a_solution(const HOResultat *res);
HUMALIS_OPTIM_API int ho_res_a_objectif(const HOResultat *res);
HUMALIS_OPTIM_API double ho_res_objectif(const HOResultat *res);
HUMALIS_OPTIM_API double ho_res_ecart(const HOResultat *res);
HUMALIS_OPTIM_API double ho_res_duree(const HOResultat *res);
HUMALIS_OPTIM_API int ho_res_nb_variables(const HOResultat *res);
HUMALIS_OPTIM_API double ho_res_valeur(const HOResultat *res, int idx);
HUMALIS_OPTIM_API const char *ho_res_nom(const HOResultat *res, int idx);
HUMALIS_OPTIM_API const char *ho_res_erreur(const HOResultat *res);
HUMALIS_OPTIM_API void ho_res_detruire(HOResultat *res);

#ifdef __cplusplus
}
#endif

#endif
`;

export const HUMALIS_OPTIM_C_WINDOWS = `/* Produit par Humalis : enveloppe C mince d'optimisation sur HiGHS ${VERSION_HIGHS} (licence MIT). */
#include "humalis-optim.h"
#include "interfaces/highs_c_api.h"

#include <ctype.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#if defined(_WIN32)
#  if !defined(S_ISREG)
#    define S_ISREG(m) (((m) & _S_IFMT) == _S_IFREG)
#  endif
#else
#  include <limits.h>
#  include <unistd.h>
#endif

#define HO_MAX_VARS 500000
#define HO_MAX_ROWS 1000000
#define HO_TAILLE_MAX_FICHIER_DEFAUT (10u * 1024u * 1024u)

struct HOModele {
  void *highs;
  HOSens sens;
  double constante;
  int nb_vars;
  int nb_rows;
  int cap_types;
  HOVarType *types;
  double *couts;
  int a_entier;
  char erreur[512];
};

static double ho_norm_zero(double v) {
  return (v == 0.0) ? 0.0 : v;
}

static void ho_copier_erreur(char dest[512], const char *msg) {
  if (!msg) {
    dest[0] = '\\0';
    return;
  }
  snprintf(dest, 512, "%s", msg);
}

const char *ho_version_highs(void) {
  return Highs_version();
}

const char *ho_libelle_statut(HOStatut statut) {
  switch (statut) {
    case HO_STATUT_OPTIMAL: return "optimal";
    case HO_STATUT_REALISABLE: return "realisable";
    case HO_STATUT_IMPOSSIBLE: return "impossible";
    case HO_STATUT_NON_BORNE: return "non borne";
    case HO_STATUT_TEMPS_DEPASSE: return "temps depasse";
    default: return "erreur";
  }
}

HOModele *ho_creer(void) {
  HOModele *m = (HOModele *)calloc(1, sizeof(HOModele));
  if (!m) return NULL;
  m->highs = Highs_create();
  if (!m->highs) {
    free(m);
    return NULL;
  }
  Highs_setBoolOptionValue(m->highs, "output_flag", 0);
  m->sens = HO_SENS_AUCUN;
  m->constante = 0.0;
  return m;
}

void ho_detruire(HOModele *m) {
  if (!m) return;
  if (m->highs) Highs_destroy(m->highs);
  free(m->types);
  free(m->couts);
  free(m);
}

void ho_objectif(HOModele *m, HOSens sens, double constante) {
  if (!m || !m->highs) return;
  m->sens = sens;
  m->constante = constante;
  HighsInt hs = (sens == HO_SENS_MAXIMISER) ? kHighsObjSenseMaximize : kHighsObjSenseMinimize;
  Highs_changeObjectiveSense(m->highs, hs);
  Highs_changeObjectiveOffset(m->highs, sens == HO_SENS_AUCUN ? 0.0 : constante);
  for (int i = 0; i < m->nb_vars; i++) {
    Highs_changeColCost(m->highs, (HighsInt)i, sens == HO_SENS_AUCUN ? 0.0 : m->couts[i]);
  }
}

int ho_ajouter_cout(HOModele *m, int col, double delta) {
  if (!m || !m->highs) return -1;
  if (col < 0 || col >= m->nb_vars || isnan(delta) || isinf(delta)) {
    ho_copier_erreur(m->erreur, "indice de variable ou coefficient d'objectif invalide.");
    return -1;
  }
  m->couts[col] += delta;
  if (m->sens != HO_SENS_AUCUN) {
    Highs_changeColCost(m->highs, (HighsInt)col, m->couts[col]);
  }
  return 0;
}

int ho_ajouter_variable(HOModele *m, double borne_basse, double borne_haute, double cout, HOVarType type) {
  if (!m || !m->highs) return -1;
  if (m->nb_vars >= HO_MAX_VARS) {
    ho_copier_erreur(m->erreur, "le modele depasse le plafond de variables autorise.");
    return -1;
  }
  double inf = Highs_getInfinity(m->highs);
  double lb = isinf(borne_basse) && borne_basse < 0 ? -inf : borne_basse;
  double ub = isinf(borne_haute) && borne_haute > 0 ? inf : borne_haute;
  if (type == HO_VAR_BOOLEENNE) {
    if (lb < 0.0) lb = 0.0;
    if (ub > 1.0) ub = 1.0;
  }
  if (isnan(lb) || isnan(ub) || isnan(cout)) {
    ho_copier_erreur(m->erreur, "une borne ou un coefficient de variable vaut NaN.");
    return -1;
  }
  if (m->nb_vars >= m->cap_types) {
    int ncap = m->cap_types ? m->cap_types * 2 : 16;
    HOVarType *nt = (HOVarType *)realloc(m->types, (size_t)ncap * sizeof(HOVarType));
    double *nc = (double *)realloc(m->couts, (size_t)ncap * sizeof(double));
    if (!nt || !nc) {
      if (nt) m->types = nt;
      if (nc) m->couts = nc;
      ho_copier_erreur(m->erreur, "memoire insuffisante.");
      return -1;
    }
    m->types = nt;
    m->couts = nc;
    m->cap_types = ncap;
  }
  HighsInt st = Highs_addVar(m->highs, lb, ub);
  if (st == kHighsStatusError) {
    ho_copier_erreur(m->erreur, "impossible d'ajouter une variable au modele HiGHS.");
    return -1;
  }
  int idx = m->nb_vars++;
  m->types[idx] = type;
  m->couts[idx] = cout;
  if (m->sens != HO_SENS_AUCUN && cout != 0.0) {
    Highs_changeColCost(m->highs, (HighsInt)idx, cout);
  }
  if (type == HO_VAR_ENTIERE || type == HO_VAR_BOOLEENNE) {
    Highs_changeColIntegrality(m->highs, (HighsInt)idx, kHighsVarTypeInteger);
    m->a_entier = 1;
  }
  return idx;
}

int ho_ajouter_contrainte(HOModele *m, int nb_termes, const int *indices, const double *coeffs, double borne_basse, double borne_haute) {
  if (!m || !m->highs) return -1;
  if (m->nb_rows >= HO_MAX_ROWS) {
    ho_copier_erreur(m->erreur, "le modele depasse le plafond de contraintes autorise.");
    return -1;
  }
  if (isnan(borne_basse) || isnan(borne_haute)) {
    ho_copier_erreur(m->erreur, "une borne de contrainte vaut NaN.");
    return -1;
  }
  double inf = Highs_getInfinity(m->highs);
  double lb = isinf(borne_basse) && borne_basse < 0 ? -inf : borne_basse;
  double ub = isinf(borne_haute) && borne_haute > 0 ? inf : borne_haute;

  /* Fusion des indices répétés dans la même contrainte (ex. x + 2*x <= 9). */
  HighsInt *u_idx = NULL;
  double *u_val = NULL;
  int n_uniques = 0;
  if (nb_termes > 0) {
    u_idx = (HighsInt *)malloc((size_t)nb_termes * sizeof(HighsInt));
    u_val = (double *)malloc((size_t)nb_termes * sizeof(double));
    if (!u_idx || !u_val) {
      free(u_idx);
      free(u_val);
      ho_copier_erreur(m->erreur, "memoire insuffisante.");
      return -1;
    }
    for (int i = 0; i < nb_termes; i++) {
      int col = indices[i];
      double v = coeffs[i];
      if (col < 0 || col >= m->nb_vars || isnan(v) || isinf(v)) {
        free(u_idx);
        free(u_val);
        ho_copier_erreur(m->erreur, "indice de variable ou coefficient invalide dans une contrainte.");
        return -1;
      }
      int trouve = -1;
      for (int j = 0; j < n_uniques; j++) {
        if (u_idx[j] == (HighsInt)col) {
          trouve = j;
          break;
        }
      }
      if (trouve >= 0) {
        u_val[trouve] += v;
      } else {
        u_idx[n_uniques] = (HighsInt)col;
        u_val[n_uniques] = v;
        n_uniques++;
      }
    }
    /* Retire les coefficients annulés. */
    int w = 0;
    for (int j = 0; j < n_uniques; j++) {
      if (u_val[j] != 0.0) {
        u_idx[w] = u_idx[j];
        u_val[w] = u_val[j];
        w++;
      }
    }
    n_uniques = w;
  }

  HighsInt st = Highs_addRow(m->highs, lb, ub, (HighsInt)n_uniques, u_idx, u_val);
  free(u_idx);
  free(u_val);
  if (st == kHighsStatusError) {
    ho_copier_erreur(m->erreur, "impossible d'ajouter une contrainte au modele HiGHS.");
    return -1;
  }
  m->nb_rows++;
  return 0;
}

static void ho_configurer_options(void *highs, double delai_secondes, int deterministe) {
  Highs_setBoolOptionValue(highs, "output_flag", 0);
  double limite = (delai_secondes > 0.0 && isfinite(delai_secondes)) ? delai_secondes : 30.0;
  Highs_setDoubleOptionValue(highs, "time_limit", limite);
  if (deterministe) {
    Highs_setIntOptionValue(highs, "threads", 1);
    Highs_setIntOptionValue(highs, "random_seed", 42);
  }
}

/*
 * taille_nom : taille du tampon des noms quand lire_noms != 0. Highs_getColName copie le nom par strcpy, sans borne,
 * et les lecteurs .lp/.mps de HiGHS acceptent des noms de toute longueur : un nom ne peut pas dépasser le fichier lu,
 * donc l'appelant donne le plafond de taille du fichier plus un.
 */
static HOResultat ho_extraire_resultat(void *highs, int a_objectif, const HOVarType *types, int lire_noms, int est_mip, size_t taille_nom) {
  HOResultat res;
  memset(&res, 0, sizeof(res));
  HighsInt ms = Highs_getModelStatus(highs);
  res.duree = ho_norm_zero(Highs_getRunTime(highs));
  if (res.duree < 0.0 || !isfinite(res.duree)) res.duree = 0.0;

  /* Si le presolve répond UnboundedOrInfeasible, on relance sans presolve pour trancher proprement. */
  if (ms == kHighsModelStatusUnboundedOrInfeasible) {
    Highs_setStringOptionValue(highs, "presolve", "off");
    Highs_run(highs);
    ms = Highs_getModelStatus(highs);
  }

  HighsInt primal_status = kHighsSolutionStatusNone;
  Highs_getIntInfoValue(highs, "primal_solution_status", &primal_status);
  int a_sol = (primal_status == kHighsSolutionStatusFeasible);

  if (ms == kHighsModelStatusOptimal) {
    res.statut = HO_STATUT_OPTIMAL;
    res.a_solution = 1;
    res.ecart = 0.0;
  } else if (ms == kHighsModelStatusInfeasible) {
    res.statut = HO_STATUT_IMPOSSIBLE;
    res.a_solution = 0;
    return res;
  } else if (ms == kHighsModelStatusUnbounded) {
    res.statut = HO_STATUT_NON_BORNE;
    res.a_solution = 0;
    return res;
  } else if (ms == kHighsModelStatusUnboundedOrInfeasible) {
    res.statut = HO_STATUT_IMPOSSIBLE;
    res.a_solution = 0;
    return res;
  } else if (ms == kHighsModelStatusTimeLimit || ms == kHighsModelStatusIterationLimit ||
             ms == kHighsModelStatusSolutionLimit || ms == kHighsModelStatusInterrupt ||
             ms == kHighsModelStatusHighsInterrupt || ms == kHighsModelStatusObjectiveBound ||
             ms == kHighsModelStatusObjectiveTarget) {
    if (a_sol) {
      res.statut = HO_STATUT_REALISABLE;
      res.a_solution = 1;
      double gap = 0.0;
      if (est_mip && Highs_getDoubleInfoValue(highs, "mip_gap", &gap) != kHighsStatusError && isfinite(gap) && gap >= 0.0) {
        res.ecart = gap;
      } else {
        res.ecart = 0.0;
      }
    } else {
      res.statut = HO_STATUT_TEMPS_DEPASSE;
      res.a_solution = 0;
      return res;
    }
  } else if (ms == kHighsModelStatusModelEmpty) {
    res.statut = HO_STATUT_OPTIMAL;
    res.a_solution = 1;
    res.ecart = 0.0;
  } else {
    res.statut = HO_STATUT_ERREUR;
    snprintf(res.erreur, sizeof(res.erreur), "le solveur HiGHS s'est arrete avec le statut %d.", (int)ms);
    return res;
  }

  if (a_objectif) {
    res.a_objectif = 1;
    res.objectif = ho_norm_zero(Highs_getObjectiveValue(highs));
  }

  int n = (int)Highs_getNumCol(highs);
  res.nb_variables = n;
  if (n > 0 && res.a_solution) {
    res.valeurs = (double *)calloc((size_t)n, sizeof(double));
    if (!res.valeurs) {
      res.statut = HO_STATUT_ERREUR;
      ho_copier_erreur(res.erreur, "memoire insuffisante pour lire la solution.");
      res.a_solution = 0;
      return res;
    }
    Highs_getSolution(highs, res.valeurs, NULL, NULL, NULL);
    for (int i = 0; i < n; i++) {
      double v = res.valeurs[i];
      if (types && (types[i] == HO_VAR_ENTIERE || types[i] == HO_VAR_BOOLEENNE)) {
        v = round(v);
      }
      res.valeurs[i] = ho_norm_zero(v);
    }
    if (lire_noms) {
      if (taille_nom < 512) taille_nom = 512;
      char *buf = (char *)malloc(taille_nom);
      res.noms = buf ? (char **)calloc((size_t)n, sizeof(char *)) : NULL;
      if (res.noms) {
        for (int i = 0; i < n; i++) {
          buf[0] = '\\0';
          if (Highs_getColName(highs, (HighsInt)i, buf) != kHighsStatusError && buf[0] != '\\0') {
            size_t len = strlen(buf);
            res.noms[i] = (char *)malloc(len + 1);
            if (res.noms[i]) memcpy(res.noms[i], buf, len + 1);
          } else {
            char fallback[32];
            snprintf(fallback, sizeof(fallback), "x%d", i + 1);
            size_t len = strlen(fallback);
            res.noms[i] = (char *)malloc(len + 1);
            if (res.noms[i]) memcpy(res.noms[i], fallback, len + 1);
          }
        }
      }
      free(buf);
    }
  }
  return res;
}

HOResultat ho_resoudre(HOModele *m, double delai_secondes, int deterministe) {
  HOResultat res;
  memset(&res, 0, sizeof(res));
  if (!m || !m->highs) {
    res.statut = HO_STATUT_ERREUR;
    ho_copier_erreur(res.erreur, "modele d'optimisation invalide.");
    return res;
  }
  if (m->erreur[0] != '\\0') {
    res.statut = HO_STATUT_ERREUR;
    ho_copier_erreur(res.erreur, m->erreur);
    return res;
  }
  ho_configurer_options(m->highs, delai_secondes, deterministe);
  HighsInt st = Highs_run(m->highs);
  if (st == kHighsStatusError) {
    res.statut = HO_STATUT_ERREUR;
    ho_copier_erreur(res.erreur, "erreur lors de la resolution par HiGHS.");
    return res;
  }
  return ho_extraire_resultat(m->highs, m->sens != HO_SENS_AUCUN, m->types, 0, m->a_entier, 0);
}

static int ho_chemin_sain(const char *chemin, char erreur[512]) {
  if (!chemin || chemin[0] == '\\0') {
    ho_copier_erreur(erreur, "le chemin du fichier modele est vide.");
    return 0;
  }
  if (chemin[0] == '/' || chemin[0] == '\\\\' || (isalpha((unsigned char)chemin[0]) && chemin[1] == ':')) {
    ho_copier_erreur(erreur, "« resoudre fichier modele » n'accepte qu'un chemin relatif au projet, jamais un chemin absolu.");
    return 0;
  }
  const char *p = chemin;
  while (*p) {
    const char *deb = p;
    while (*p && *p != '/' && *p != '\\\\') p++;
    size_t len = (size_t)(p - deb);
    if (len == 2 && deb[0] == '.' && deb[1] == '.') {
      ho_copier_erreur(erreur, "« resoudre fichier modele » interdit de remonter hors du projet avec « .. ».");
      return 0;
    }
    if (*p) p++;
  }
  const char *point = strrchr(chemin, '.');
  if (!point) {
    ho_copier_erreur(erreur, "« resoudre fichier modele » n'accepte que les fichiers .lp ou .mps.");
    return 0;
  }
  char ext[8];
  size_t elen = strlen(point);
  if (elen >= sizeof(ext)) {
    ho_copier_erreur(erreur, "« resoudre fichier modele » n'accepte que les fichiers .lp ou .mps.");
    return 0;
  }
  for (size_t i = 0; i <= elen; i++) ext[i] = (char)tolower((unsigned char)point[i]);
  if (strcmp(ext, ".lp") != 0 && strcmp(ext, ".mps") != 0) {
    ho_copier_erreur(erreur, "« resoudre fichier modele » n'accepte que les fichiers .lp ou .mps.");
    return 0;
  }
  return 1;
}

HOResultat ho_resoudre_fichier_modele(const char *chemin, double delai_secondes, size_t taille_max_octets, int deterministe) {
  HOResultat res;
  memset(&res, 0, sizeof(res));
  if (!ho_chemin_sain(chemin, res.erreur)) {
    res.statut = HO_STATUT_ERREUR;
    return res;
  }
  size_t limite = taille_max_octets > 0 ? taille_max_octets : HO_TAILLE_MAX_FICHIER_DEFAUT;
  struct stat st;
  if (stat(chemin, &st) != 0) {
    res.statut = HO_STATUT_ERREUR;
    snprintf(res.erreur, sizeof(res.erreur), "fichier modele introuvable : « %s ».", chemin);
    return res;
  }
  if (!S_ISREG(st.st_mode)) {
    res.statut = HO_STATUT_ERREUR;
    snprintf(res.erreur, sizeof(res.erreur), "« %s » n'est pas un fichier ordinaire.", chemin);
    return res;
  }
  if (st.st_size <= 0) {
    res.statut = HO_STATUT_ERREUR;
    snprintf(res.erreur, sizeof(res.erreur), "le fichier modele « %s » est vide.", chemin);
    return res;
  }
  if ((size_t)st.st_size > limite) {
    res.statut = HO_STATUT_ERREUR;
    snprintf(res.erreur, sizeof(res.erreur), "le fichier modele « %s » depasse la taille maximale autorisee (%zu octets).", chemin, limite);
    return res;
  }
#ifndef _WIN32
  {
    char racine[PATH_MAX];
    char reel[PATH_MAX];
    if (realpath(".", racine) && realpath(chemin, reel)) {
      size_t lr = strlen(racine);
      int dans_racine = (strncmp(reel, racine, lr) == 0) && (reel[lr] == '/' || reel[lr] == '\\0' || (lr == 1 && racine[0] == '/'));
      if (!dans_racine) {
        res.statut = HO_STATUT_ERREUR;
        ho_copier_erreur(res.erreur, "« resoudre fichier modele » refuse un lien symbolique sortant hors du projet.");
        return res;
      }
    }
  }
#endif
  {
    FILE *fp = fopen(chemin, "rb");
    if (!fp) {
      res.statut = HO_STATUT_ERREUR;
      snprintf(res.erreur, sizeof(res.erreur), "impossible d'ouvrir le fichier modele : « %s ».", chemin);
      return res;
    }
    unsigned char buf[4096];
    size_t lu;
    int contient_nul = 0;
    int non_blanc = 0;
    while ((lu = fread(buf, 1, sizeof(buf), fp)) > 0) {
      for (size_t i = 0; i < lu; i++) {
        if (buf[i] == 0) { contient_nul = 1; break; }
        if (buf[i] > 32) non_blanc = 1;
      }
      if (contient_nul) break;
    }
    fclose(fp);
    if (contient_nul) {
      res.statut = HO_STATUT_ERREUR;
      ho_copier_erreur(res.erreur, "le fichier modele contient des octets nuls et n'est pas un fichier texte .lp/.mps valide.");
      return res;
    }
    if (!non_blanc) {
      res.statut = HO_STATUT_ERREUR;
      snprintf(res.erreur, sizeof(res.erreur), "le fichier modele « %s » est vide.", chemin);
      return res;
    }
  }
  void *highs = Highs_create();
  if (!highs) {
    res.statut = HO_STATUT_ERREUR;
    ho_copier_erreur(res.erreur, "impossible d'initialiser HiGHS.");
    return res;
  }
  ho_configurer_options(highs, delai_secondes, deterministe);
  HighsInt r = Highs_readModel(highs, chemin);
  if (r == kHighsStatusError) {
    Highs_destroy(highs);
    res.statut = HO_STATUT_ERREUR;
    snprintf(res.erreur, sizeof(res.erreur), "fichier modele invalide ou illisible par HiGHS : « %s ».", chemin);
    return res;
  }
  if (Highs_getNumCol(highs) > HO_MAX_VARS || Highs_getNumRow(highs) > HO_MAX_ROWS) {
    Highs_destroy(highs);
    res.statut = HO_STATUT_ERREUR;
    snprintf(res.erreur, sizeof(res.erreur), "le fichier modele « %s » depasse le plafond autorise (%d variables / %d contraintes).", chemin, HO_MAX_VARS, HO_MAX_ROWS);
    return res;
  }
  HighsInt run_st = Highs_run(highs);
  if (run_st == kHighsStatusError) {
    Highs_destroy(highs);
    res.statut = HO_STATUT_ERREUR;
    ho_copier_erreur(res.erreur, "erreur lors de la resolution du fichier modele par HiGHS.");
    return res;
  }
  if (limite > (size_t)-2) limite = (size_t)-2;
  res = ho_extraire_resultat(highs, 1, NULL, 1, 1, limite + 1);
  Highs_destroy(highs);
  return res;
}

void ho_liberer_resultat(HOResultat *res) {
  if (!res) return;
  free(res->valeurs);
  res->valeurs = NULL;
  if (res->noms) {
    for (int i = 0; i < res->nb_variables; i++) free(res->noms[i]);
    free(res->noms);
    res->noms = NULL;
  }
  res->nb_variables = 0;
}

HOResultat *ho_resoudre_ptr(HOModele *m, double delai_secondes, int deterministe) {
  HOResultat *p = (HOResultat *)calloc(1, sizeof(HOResultat));
  if (!p) return NULL;
  *p = ho_resoudre(m, delai_secondes, deterministe);
  return p;
}

HOResultat *ho_resoudre_fichier_modele_ptr(const char *chemin, double delai_secondes, size_t taille_max_octets, int deterministe) {
  HOResultat *p = (HOResultat *)calloc(1, sizeof(HOResultat));
  if (!p) return NULL;
  *p = ho_resoudre_fichier_modele(chemin, delai_secondes, taille_max_octets, deterministe);
  return p;
}

int ho_res_statut(const HOResultat *res) { return res ? (int)res->statut : (int)HO_STATUT_ERREUR; }
int ho_res_a_solution(const HOResultat *res) { return res ? res->a_solution : 0; }
int ho_res_a_objectif(const HOResultat *res) { return res ? res->a_objectif : 0; }
double ho_res_objectif(const HOResultat *res) { return res ? res->objectif : 0.0; }
double ho_res_ecart(const HOResultat *res) { return res ? res->ecart : 0.0; }
double ho_res_duree(const HOResultat *res) { return res ? res->duree : 0.0; }
int ho_res_nb_variables(const HOResultat *res) { return res ? res->nb_variables : 0; }
double ho_res_valeur(const HOResultat *res, int idx) { return (res && res->valeurs && idx >= 0 && idx < res->nb_variables) ? res->valeurs[idx] : 0.0; }
const char *ho_res_nom(const HOResultat *res, int idx) { return (res && res->noms && idx >= 0 && idx < res->nb_variables && res->noms[idx]) ? res->noms[idx] : ""; }
const char *ho_res_erreur(const HOResultat *res) { return res ? res->erreur : "resultat nul"; }
void ho_res_detruire(HOResultat *res) {
  if (!res) return;
  ho_liberer_resultat(res);
  free(res);
}
`;

/** La même enveloppe ailleurs que sous Windows, où realpath et PATH_MAX se demandent en C11 strict (Linux). La DLL de Windows garde la sienne. */
export const HUMALIS_OPTIM_C = `#if defined(__linux__) && !defined(_XOPEN_SOURCE)
#define _XOPEN_SOURCE 700
#endif
#include <limits.h>
${HUMALIS_OPTIM_C_WINDOWS}`;

// ─── Construction Apple XCFramework & Android NDK de HiGHS 1.16.1 ──

/** Cherche `Highs.xcframework` déjà préparé dans le cache Humalis (ou `HUMALIS_HIGHS_XCFRAMEWORK`). */
export function trouverHighsXcframework(options?: { cache?: string; tranches?: readonly TrancheApple[] | undefined }): string | undefined {
  const choisi = process.env.HUMALIS_HIGHS_XCFRAMEWORK;
  if (choisi && existsSync(join(choisi, 'Info.plist'))) return choisi;
  const garde = join(dossierCacheOptim(options?.cache), 'highs', `Highs-${VERSION_HIGHS}.xcframework`);
  return contientTranches(garde, options?.tranches) ? garde : undefined;
}

/**
 * Compile HiGHS 1.16.1 (variante MIT, sans HiPO) en `Highs.xcframework` pour Apple (iPhone et iPad,
 * simulateur, Mac) dans le cache Humalis.
 */
export function preparerHighsXcframework(
  options?: OptionsPreparationOptim & { tranches?: readonly TrancheApple[] },
): string {
  const existant = trouverHighsXcframework(options);
  if (existant) return existant;
  if (platform() !== 'darwin') {
    throw new Error('la construction de Highs.xcframework exige macOS avec Xcode.');
  }
  const sources = preparerSourcesHighs(options);
  const parent = join(dossierCacheOptim(options?.cache), 'highs');
  const destination = join(parent, `Highs-${VERSION_HIGHS}.xcframework`);
  const tranches = options?.tranches ?? TRANCHES_APPLE;
  const dire = options?.dire ?? (() => {});
  const jobs = String(Math.max(1, Math.min(cpus().length, 6)));

  const argsXcf: string[] = ['-create-xcframework'];
  for (const tranche of tranches) {
    const buildDir = join(parent, `build-apple-${VERSION_HIGHS}-${tranche}`);
    const installDir = join(parent, `install-apple-${VERSION_HIGHS}-${tranche}`);
    const lib = join(installDir, 'lib', 'libhighs.a');
    const inc = join(installDir, 'include', 'highs');
    if (!existsSync(lib) || !existsSync(join(inc, 'interfaces', 'highs_c_api.h'))) {
      dire(`Compilation de HiGHS ${VERSION_HIGHS} (MIT) pour Apple (${tranche})…`);
      const cmakeArgs = [
        '-S', sources,
        '-B', buildDir,
        '-DCMAKE_BUILD_TYPE=Release',
        `-DCMAKE_INSTALL_PREFIX=${installDir}`,
        '-DBUILD_SHARED_LIBS=OFF',
        '-DBUILD_TESTING=OFF',
        '-DBUILD_CXX_EXE=OFF',
        '-DBUILD_EXAMPLES=OFF',
        '-DFAST_BUILD=ON',
        '-DFORTRAN=OFF',
        '-DCSHARP=OFF',
        '-DPYTHON=OFF',
        '-DHIPO=OFF',
        '-DZLIB=OFF',
        '-DCMAKE_OSX_ARCHITECTURES=arm64',
      ];
      if (tranche === 'iphonesimulator') {
        const sdk = execFileSync('xcrun', ['--sdk', 'iphonesimulator', '--show-sdk-path'], { encoding: 'utf8' }).trim();
        cmakeArgs.push(
          '-DCMAKE_SYSTEM_NAME=iOS',
          `-DCMAKE_OSX_SYSROOT=${sdk}`,
          '-DCMAKE_OSX_DEPLOYMENT_TARGET=17.0',
          '-DCMAKE_C_FLAGS=-target arm64-apple-ios17.0-simulator',
          '-DCMAKE_CXX_FLAGS=-target arm64-apple-ios17.0-simulator',
        );
      } else if (tranche === 'iphoneos') {
        const sdk = execFileSync('xcrun', ['--sdk', 'iphoneos', '--show-sdk-path'], { encoding: 'utf8' }).trim();
        cmakeArgs.push(
          '-DCMAKE_SYSTEM_NAME=iOS',
          `-DCMAKE_OSX_SYSROOT=${sdk}`,
          '-DCMAKE_OSX_DEPLOYMENT_TARGET=17.0',
        );
      } else {
        cmakeArgs.push('-DCMAKE_OSX_DEPLOYMENT_TARGET=14.0');
      }
      execFileSync('cmake', cmakeArgs, { stdio: 'pipe' });
      execFileSync('cmake', ['--build', buildDir, '--target', 'install', '-j', jobs], { stdio: 'pipe' });
      rmSync(buildDir, { recursive: true, force: true });
    }
    argsXcf.push('-library', lib, '-headers', inc);
  }
  argsXcf.push('-output', destination);
  rmSync(destination, { recursive: true, force: true });
  execFileSync('xcodebuild', argsXcf, { stdio: 'pipe' });
  return destination;
}

/** Trouve le dossier Android NDK (`ANDROID_NDK_HOME`, `ANDROID_NDK_ROOT`, ou `~/Library/Android/sdk/ndk/*`). */
export function trouverNdkAndroid(): string | undefined {
  for (const v of [process.env.ANDROID_NDK_HOME, process.env.ANDROID_NDK_ROOT]) {
    if (v && existsSync(join(v, 'build', 'cmake', 'android.toolchain.cmake'))) return v;
  }
  const sdkDirs = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    join(homedir(), 'Library', 'Android', 'sdk'),
    join(homedir(), 'Android', 'Sdk'),
  ].filter((x): x is string => Boolean(x));
  for (const sdk of sdkDirs) {
    const ndkRoot = join(sdk, 'ndk');
    if (!existsSync(ndkRoot)) continue;
    try {
      const versions = readdirSync(ndkRoot).sort().reverse();
      for (const ver of versions) {
        const cand = join(ndkRoot, ver);
        if (existsSync(join(cand, 'build', 'cmake', 'android.toolchain.cmake'))) return cand;
      }
    } catch {}
  }
  return undefined;
}

/** Compile HiGHS 1.16.1 (variante MIT) en `libhighs.a` pour une ABI Android NDK dans le cache Humalis. */
export function preparerHighsAndroidNdk(
  abi: 'arm64-v8a' | 'x86_64' = 'arm64-v8a',
  options?: OptionsPreparationOptim & { ndk?: string },
): InstallationHighsNative {
  const parent = join(dossierCacheOptim(options?.cache), 'highs');
  const installDir = join(parent, `android-${VERSION_HIGHS}`, abi);
  const inc = join(installDir, 'include', 'highs');
  const libDir = join(installDir, 'lib');
  const lib = join(libDir, 'libhighs.a');
  if (existsSync(lib) && existsSync(join(inc, 'interfaces', 'highs_c_api.h'))) {
    return { dossierInstall: installDir, dossierInclude: inc, dossierLib: libDir, bibliotheque: lib };
  }
  const ndk = options?.ndk ?? trouverNdkAndroid();
  if (!ndk) {
    throw new Error('Android NDK est introuvable (définissez ANDROID_NDK_HOME).');
  }
  const sources = preparerSourcesHighs(options);
  const buildDir = join(parent, `build-android-${VERSION_HIGHS}-${abi}`);
  const jobs = String(Math.max(1, Math.min(cpus().length, 6)));
  (options?.dire ?? (() => {}))(`Compilation de HiGHS ${VERSION_HIGHS} (MIT) pour Android NDK (${abi})…`);
  execFileSync('cmake', [
    '-S', sources,
    '-B', buildDir,
    `-DCMAKE_TOOLCHAIN_FILE=${join(ndk, 'build', 'cmake', 'android.toolchain.cmake')}`,
    `-DANDROID_ABI=${abi}`,
    '-DANDROID_PLATFORM=android-26',
    '-DCMAKE_BUILD_TYPE=Release',
    `-DCMAKE_INSTALL_PREFIX=${installDir}`,
    '-DBUILD_SHARED_LIBS=OFF',
    '-DBUILD_TESTING=OFF',
    '-DBUILD_CXX_EXE=OFF',
    '-DBUILD_EXAMPLES=OFF',
    '-DFAST_BUILD=ON',
    '-DFORTRAN=OFF',
    '-DCSHARP=OFF',
    '-DPYTHON=OFF',
    '-DHIPO=OFF',
    '-DZLIB=OFF',
  ], { stdio: 'pipe' });
  execFileSync('cmake', ['--build', buildDir, '--target', 'install', '-j', jobs], { stdio: 'pipe' });
  rmSync(buildDir, { recursive: true, force: true });
  return { dossierInstall: installDir, dossierInclude: inc, dossierLib: libDir, bibliotheque: lib };
}

