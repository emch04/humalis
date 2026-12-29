/**
 * Optimisation combinatoire, tournées et ordonnancement :
 * - Google OR-Tools 9.15 (licence Apache 2.0, https://github.com/google/or-tools) :
 *   archive C++ officielle précompilée téléchargée une fois dans le cache Humalis (HUMALIS_CACHE),
 *   vérifiée par son empreinte SHA-256 épinglée.
 * - Enveloppe C mince `humalis-ortools.h` (API `extern "C"`) + implémentation `humalis-ortools.cpp`
 *   couvrant CP-SAT, Routing et Ordonnancement par intervalles.
 * - Exécutable auxiliaire natif `humalis-ortools-cli` compilé une fois dans le cache pour la cible
 *   programme Node (`--cible programme` et `humalis lancer`), garantissant une exécution 100 % identique
 *   entre Node et C natif sans dépendance WebAssembly communautaire.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { arch, platform } from 'node:os';
import { join } from 'node:path';
import {
  dossierCacheOptim,
  telechargerEtVerifierOptim,
  type OptionsPreparationOptim,
} from './optim-natif.js';

export const VERSION_ORTOOLS = '9.15.6755';
export const TAG_ORTOOLS = 'v9.15';

export interface ArchiveOrTools {
  nomArchive: string;
  dossierExtrait: string;
  url: string;
  sha256: string;
}

const ARCHIVES_ORTOOLS: Record<string, ArchiveOrTools> = {
  'darwin-arm64': {
    nomArchive: `or-tools_arm64_macOS-26.2_cpp_v${VERSION_ORTOOLS}.tar.gz`,
    dossierExtrait: `or-tools_arm64_macOS-26.2_cpp_v${VERSION_ORTOOLS}`,
    url: `https://github.com/google/or-tools/releases/download/${TAG_ORTOOLS}/or-tools_arm64_macOS-26.2_cpp_v${VERSION_ORTOOLS}.tar.gz`,
    sha256: 'de0400a45939a66ee13cd8360c230e830fc5e03a6ed5a8a8b60f58a39e4a67bc',
  },
  'darwin-x64': {
    nomArchive: `or-tools_x86_64_macOS-26.2_cpp_v${VERSION_ORTOOLS}.tar.gz`,
    dossierExtrait: `or-tools_x86_64_macOS-26.2_cpp_v${VERSION_ORTOOLS}`,
    url: `https://github.com/google/or-tools/releases/download/${TAG_ORTOOLS}/or-tools_x86_64_macOS-26.2_cpp_v${VERSION_ORTOOLS}.tar.gz`,
    sha256: 'd2d36482727520ccaff979eba16f53e6b2cabf40b6fd1126e4d3b34fad2fe851',
  },
  'linux-x64': {
    // AlmaLinux 8 (glibc 2.28) : la même archive tourne sur Debian, Ubuntu et l'image node:24-slim ; celle d'Ubuntu 24.04, non.
    nomArchive: `or-tools_x86_64_AlmaLinux-8.10_cpp_v${VERSION_ORTOOLS}.tar.gz`,
    dossierExtrait: `or-tools_x86_64_AlmaLinux-8.10_cpp_v${VERSION_ORTOOLS}`,
    url: `https://github.com/google/or-tools/releases/download/${TAG_ORTOOLS}/or-tools_x86_64_AlmaLinux-8.10_cpp_v${VERSION_ORTOOLS}.tar.gz`,
    sha256: 'c43b473b0d141cee253659e8e9e9f46255b7a5edd3839abe7bf4c42a7910a1e9',
  },
  'linux-arm64': {
    nomArchive: `or-tools_aarch64_AlmaLinux-8.10_cpp_v${VERSION_ORTOOLS}.tar.gz`,
    dossierExtrait: `or-tools_aarch64_AlmaLinux-8.10_cpp_v${VERSION_ORTOOLS}`,
    url: `https://github.com/google/or-tools/releases/download/${TAG_ORTOOLS}/or-tools_aarch64_AlmaLinux-8.10_cpp_v${VERSION_ORTOOLS}.tar.gz`,
    sha256: '422320008143611479b05216f3fa4dce65ca9d1a4751a070ecbe3a2ef1ebea4b',
  },
};

export interface InstallationOrToolsNative {
  dossierInstall: string;
  dossierInclude: string;
  dossierLib: string;
  bibliotheque: string;
}

export interface EnveloppeOrToolsPrete {
  installation: InstallationOrToolsNative;
  objetWrapper: string;
  binaireCli: string;
  dossierCache: string;
  drapeauxLien: string[];
}

export function archiveOrToolsPlateforme(plat = platform(), architecture = arch()): ArchiveOrTools | undefined {
  return ARCHIVES_ORTOOLS[`${plat}-${architecture}`];
}

/** Toutes les archives officielles, par système et processeur. */
export const archivesOrTools = (): Readonly<Record<string, ArchiveOrTools>> => ARCHIVES_ORTOOLS;

/** Cherche une installation native existante d'OR-Tools (`HUMALIS_ORTOOLS_C`, `ORTOOLS_C`, ou le cache Humalis). */
export function trouverOrToolsNatif(options?: { cache?: string }): InstallationOrToolsNative | undefined {
  const candidats: string[] = [];
  if (process.env.HUMALIS_ORTOOLS_C) candidats.push(process.env.HUMALIS_ORTOOLS_C);
  if (process.env.ORTOOLS_C) candidats.push(process.env.ORTOOLS_C);
  const spec = archiveOrToolsPlateforme();
  if (spec) {
    candidats.push(join(dossierCacheOptim(options?.cache), 'ortools', spec.dossierExtrait));
  }

  for (const dossierInstall of candidats) {
    const dossierInclude = join(dossierInstall, 'include');
    const entete = join(dossierInclude, 'ortools', 'sat', 'cp_model.h');
    for (const sousLib of ['lib', 'lib64']) {
      const dossierLib = join(dossierInstall, sousLib);
      const lib = join(dossierLib, platform() === 'darwin' ? 'libortools.dylib' : 'libortools.so');
      if (existsSync(entete) && existsSync(lib)) {
        return { dossierInstall, dossierInclude, dossierLib, bibliotheque: lib };
      }
    }
  }
  return undefined;
}

/** Télécharge (si absent), vérifie par SHA-256 et extrait OR-Tools 9.15 dans le cache Humalis. */
export function preparerOrToolsNatif(options?: OptionsPreparationOptim): InstallationOrToolsNative {
  const existante = trouverOrToolsNatif(options);
  if (existante) return existante;

  const spec = archiveOrToolsPlateforme();
  if (!spec) {
    throw new Error(`aucune archive C++ officielle OR-Tools ${VERSION_ORTOOLS} n'est configurée pour ${platform()}-${arch()} (définissez HUMALIS_ORTOOLS_C).`);
  }

  const parent = join(dossierCacheOptim(options?.cache), 'ortools');
  const archive = join(parent, spec.nomArchive);
  telechargerEtVerifierOptim(
    spec.url,
    archive,
    spec.sha256,
    `Google OR-Tools ${VERSION_ORTOOLS} (C++, licence Apache 2.0)`,
    options,
  );
  mkdirSync(parent, { recursive: true });
  execFileSync('tar', ['-xzf', archive, '-C', parent], { stdio: 'ignore' });

  const installee = trouverOrToolsNatif(options);
  if (!installee) {
    throw new Error(`OR-Tools ${VERSION_ORTOOLS} a été extrait mais libortools ou cp_model.h est introuvable dans ${join(parent, spec.dossierExtrait)}.`);
  }
  return installee;
}

/** Drapeaux de liaison C++ pour lier un programme contre OR-Tools 9.15. */
export function drapeauxLienOrTools(inst: InstallationOrToolsNative): string[] {
  const cppLib = platform() === 'darwin' ? '-lc++' : '-lstdc++';
  const rpath = platform() === 'win32' ? [] : [`-Wl,-rpath,${inst.dossierLib}`];
  return [
    `-L${inst.dossierLib}`,
    '-lortools',
    '-lprotobuf',
    '-labsl_log_internal_message',
    '-labsl_log_internal_check_op',
    '-labsl_raw_logging_internal',
    '-labsl_strings',
    '-labsl_time',
    ...rpath,
    cppLib,
  ];
}

/**
 * Compile (une seule fois par empreinte des sources de l'enveloppe) `humalis-ortools.o` (pour lier les programmes C natifs
 * en moins d'une seconde) et `humalis-ortools-cli` (pour la cible programme Node).
 */
export function preparerEnveloppeOrTools(options?: OptionsPreparationOptim): EnveloppeOrToolsPrete {
  const inst = preparerOrToolsNatif(options);
  const empreinte = createHash('sha256')
    .update(HUMALIS_ORTOOLS_H)
    .update('\0')
    .update(HUMALIS_ORTOOLS_CPP)
    .update('\0')
    .update(HUMALIS_ORTOOLS_CLI_CPP)
    .update('\0')
    .update(inst.dossierInstall)
    .digest('hex')
    .slice(0, 12);

  const dossierCache = join(dossierCacheOptim(options?.cache), 'ortools', `enveloppe-${empreinte}-${platform()}-${arch()}`);
  const entete = join(dossierCache, 'humalis-ortools.h');
  const sourceWrap = join(dossierCache, 'humalis-ortools.cpp');
  const sourceCli = join(dossierCache, 'humalis-ortools-cli.cpp');
  const objetWrapper = join(dossierCache, 'humalis-ortools.o');
  const binaireCli = join(dossierCache, platform() === 'win32' ? 'humalis-ortools-cli.exe' : 'humalis-ortools-cli');
  const drapeauxLien = drapeauxLienOrTools(inst);

  if (existsSync(objetWrapper) && existsSync(binaireCli)) {
    return { installation: inst, objetWrapper, binaireCli, dossierCache, drapeauxLien };
  }

  mkdirSync(dossierCache, { recursive: true });
  writeFileSync(entete, HUMALIS_ORTOOLS_H);
  writeFileSync(sourceWrap, HUMALIS_ORTOOLS_CPP);
  writeFileSync(sourceCli, HUMALIS_ORTOOLS_CLI_CPP);

  const cxx = process.env.CXX || (platform() === 'darwin' ? 'clang++' : 'c++');
  const dire = options?.dire ?? (() => {});
  dire(`Compilation de l'enveloppe OR-Tools ${VERSION_ORTOOLS} (une seule fois)…`);

  try {
    if (!existsSync(objetWrapper)) {
      execFileSync(
        cxx,
        ['-O2', '-std=c++17', '-DOR_PROTO_DLL=', `-I${dossierCache}`, `-I${inst.dossierInclude}`, '-c', sourceWrap, '-o', objetWrapper],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
    }
    if (!existsSync(binaireCli)) {
      execFileSync(
        cxx,
        ['-O2', '-std=c++17', `-I${dossierCache}`, sourceCli, objetWrapper, ...drapeauxLien, '-o', binaireCli],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
    }
  } catch (err) {
    const detail = err instanceof Error && 'stderr' in err ? String((err as { stderr?: unknown }).stderr ?? '') : String(err);
    throw new Error(`la compilation de l'enveloppe OR-Tools ${VERSION_ORTOOLS} a échoué : ${detail.slice(0, 800)}`);
  }

  return { installation: inst, objetWrapper, binaireCli, dossierCache, drapeauxLien };
}

/** Notice de licence tierce Apache 2.0 pour les projets qui lient OR-Tools. */
export function licencesTiercesOrTools(): string {
  return `# Licences tierces (OR-Tools)

Ce projet emploie Google OR-Tools ${VERSION_ORTOOLS} (https://github.com/google/or-tools), distribué sous licence Apache 2.0.

\`\`\`
Copyright 2010-2026 Google LLC

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
\`\`\`
`;
}

// ─── Enveloppe C mince : humalis-ortools.h ──────────────────────────────

export const HUMALIS_ORTOOLS_H = `/* Produit par Humalis : enveloppe C mince sur Google OR-Tools ${VERSION_ORTOOLS} (licence Apache 2.0). */
#ifndef HUMALIS_ORTOOLS_H
#define HUMALIS_ORTOOLS_H

#include <stddef.h>
#include <stdint.h>

#if defined(_WIN32)
#  if defined(HUMALIS_ORTOOLS_EXPORTS)
#    define HUMALIS_ORTOOLS_API __declspec(dllexport)
#  else
#    define HUMALIS_ORTOOLS_API __declspec(dllimport)
#  endif
#else
#  define HUMALIS_ORTOOLS_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

/** Statut normalisé Humalis d'une résolution OR-Tools. */
typedef enum {
  HO_OR_OPTIMAL = 0,       /* "optimal" (ou "trouve" pour les tournées) */
  HO_OR_REALISABLE = 1,    /* "realisable" */
  HO_OR_IMPOSSIBLE = 2,    /* "impossible" */
  HO_OR_TEMPS_DEPASSE = 3, /* "temps depasse" */
  HO_OR_ERREUR = 4         /* erreur d'entrée ou interne */
} HOOrStatut;

/** Opérateur de comparaison d'une condition CP-SAT réifiée. */
typedef enum {
  HO_CP_LE = 0, /* <= */
  HO_CP_GE = 1, /* >= */
  HO_CP_EQ = 2, /* == */
  HO_CP_NE = 3, /* != */
  HO_CP_LT = 4, /* <  */
  HO_CP_GT = 5  /* >  */
} HOCpOp;

/** Version d'OR-Tools liée. */
HUMALIS_ORTOOLS_API const char *ho_version_ortools(void);

/** Libellé Humalis du statut CP-SAT / emploi du temps. */
HUMALIS_ORTOOLS_API const char *ho_or_libelle_statut(HOOrStatut statut);

/** Libellé Humalis du statut de tournées ("trouve", "impossible", "temps depasse"). */
HUMALIS_ORTOOLS_API const char *ho_tournees_libelle_statut(HOOrStatut statut);

/* ─── 1. Programmation par contraintes CP-SAT (O2 + O4 affectations) ─── */

typedef struct HOCpSat HOCpSat;

typedef struct {
  HOOrStatut statut;
  int a_solution;
  int a_objectif;
  double objectif;
  double ecart;
  double duree;
  int nb_variables;
  int64_t *valeurs;
  char erreur[512];
} HOCpResultat;

HUMALIS_ORTOOLS_API HOCpSat *ho_cpsat_creer(void);
HUMALIS_ORTOOLS_API void ho_cpsat_detruire(HOCpSat *m);

/** Ajoute une variable entière [borne_basse, borne_haute] (ou booléenne [0, 1]). Retourne l'indice >= 0, ou -1. */
HUMALIS_ORTOOLS_API int ho_cpsat_ajouter_var(HOCpSat *m, int64_t borne_basse, int64_t borne_haute, int est_booleen);

/** Ajoute borne_basse <= sum(coeffs[k] * x[vars[k]]) <= borne_haute. Utiliser INT64_MIN / INT64_MAX pour une borne absente. */
HUMALIS_ORTOOLS_API int ho_cpsat_ajouter_lineaire(HOCpSat *m, int nb_termes, const int *vars, const int64_t *coeffs, int64_t borne_basse, int64_t borne_haute);

/**
 * Ajoute « tous differents » sur nb_exprs expressions linéaires.
 * La k-ième expression (0 <= k < nb_exprs) est : constantes[k] + sum_{j=offsets[k]..offsets[k+1]-1} coeffs[j] * x[vars[j]].
 */
HUMALIS_ORTOOLS_API int ho_cpsat_ajouter_tous_differents(HOCpSat *m, int nb_exprs, const int *offsets, const int *vars, const int64_t *coeffs, const int64_t *constantes);

/** Littéraux booléens réifiés (retournent un identifiant >= 0, ou -1 en cas d'erreur). */
HUMALIS_ORTOOLS_API int ho_cpsat_lit_var_bool(HOCpSat *m, int var_id);
HUMALIS_ORTOOLS_API int ho_cpsat_lit_constante(HOCpSat *m, int valeur);
HUMALIS_ORTOOLS_API int ho_cpsat_lit_comparaison(HOCpSat *m, int nb_termes, const int *vars, const int64_t *coeffs, int64_t rhs, HOCpOp op);
HUMALIS_ORTOOLS_API int ho_cpsat_lit_non(HOCpSat *m, int lit);
HUMALIS_ORTOOLS_API int ho_cpsat_lit_et(HOCpSat *m, int nb_lits, const int *lits);
HUMALIS_ORTOOLS_API int ho_cpsat_lit_ou(HOCpSat *m, int nb_lits, const int *lits);

/** Ajoute « si lit_si alors lit_alors ». */
HUMALIS_ORTOOLS_API int ho_cpsat_ajouter_implication(HOCpSat *m, int lit_si, int lit_alors);

/** Ajoute borne_basse <= sum(lits[k]) <= borne_haute (au moins / au plus / exactement k parmi ...). */
HUMALIS_ORTOOLS_API int ho_cpsat_ajouter_cardinalite(HOCpSat *m, int nb_lits, const int *lits, int64_t borne_basse, int64_t borne_haute);

/** Fixe l'objectif : sens = 0 (aucun), 1 (minimiser), -1 (maximiser). L'objectif est divisé par echelle (> 0) à la sortie. */
HUMALIS_ORTOOLS_API int ho_cpsat_objectif(HOCpSat *m, int sens, int nb_termes, const int *vars, const int64_t *coeffs, int64_t constante, double echelle);

HUMALIS_ORTOOLS_API HOCpResultat ho_cpsat_resoudre(HOCpSat *m, double delai_secondes, int deterministe);
HUMALIS_ORTOOLS_API void ho_cpsat_liberer_resultat(HOCpResultat *res);

/* ─── 2. Tournées de véhicules — OR-Tools Routing ───────────────── */

typedef struct {
  int nb_noeuds;
  int depot;                   /* indice 0-based dans [0, nb_noeuds - 1] */
  int nb_vehicules;
  const int64_t *distances;    /* nb_noeuds * nb_noeuds, mis à l'échelle par echelle_distance */
  double echelle_distance;
  const int64_t *durees;       /* optionnel (NULL => identique à distances) */
  double echelle_duree;
  const int64_t *demandes;     /* optionnel (NULL => pas de capacité), taille nb_noeuds */
  const int64_t *capacites;    /* optionnel (NULL => pas de capacité), taille nb_vehicules */
  int a_fenetres;              /* 0 ou 1 */
  const int64_t *fenetre_debut;/* taille nb_noeuds si a_fenetres != 0 */
  const int64_t *fenetre_fin;  /* taille nb_noeuds si a_fenetres != 0 */
  int64_t duree_service;       /* durée de service sur chaque client (hors dépôt), même échelle que durees */
  int sans_retour_au_depot;    /* 0 ou 1 */
  int64_t cout_fixe_vehicule;  /* coût fixe par véhicule utilisé (même échelle que distances), 0 si absent */
  double delai_secondes;
  int deterministe;
} HOTourneesSpec;

typedef struct {
  int vehicule;     /* 1-based */
  int nb_etapes;
  int *indices;     /* indices 0-based des nœuds visités (dans l'ordre) */
  double distance;
  int64_t charge;
  double *horaires; /* heure d'arrivée à chaque étape (NULL si pas de fenêtres/durées) */
} HOTourneeRoute;

typedef struct {
  HOOrStatut statut;
  int a_solution;
  double distance_totale;
  double duree;
  int nb_tournees;
  HOTourneeRoute *tournees;
  char erreur[512];
} HOTourneesResultat;

HUMALIS_ORTOOLS_API HOTourneesResultat ho_tournees_resoudre(const HOTourneesSpec *spec);
HUMALIS_ORTOOLS_API void ho_tournees_liberer(HOTourneesResultat *res);

/* ─── 3. Emploi du temps — CP-SAT Intervalles & NoOverlap ───────── */

typedef enum {
  HO_EDT_AUCUN = 0,
  HO_EDT_MIN_DUREE_TOTALE = 1,
  HO_EDT_MIN_RETARDS = 2
} HOEdtObjectif;

typedef struct {
  int nb_taches;
  int64_t horizon;
  const int64_t *durees;        /* taille nb_taches */
  const int *ressources;        /* taille nb_taches, -1 si aucune, sinon 0..nb_ressources-1 */
  int nb_ressources;
  const int64_t *debut_min;     /* optionnel (NULL => 0) */
  const int64_t *fin_max;       /* optionnel (NULL => horizon ; échéance si HO_EDT_MIN_RETARDS) */
  int nb_ordres;
  const int *ordre_avant;       /* taille nb_ordres */
  const int *ordre_apres;       /* taille nb_ordres */
  int nb_indispos;
  const int *indispo_ressource; /* taille nb_indispos */
  const int64_t *indispo_debut; /* taille nb_indispos */
  const int64_t *indispo_fin;   /* taille nb_indispos */
  HOEdtObjectif objectif;
  double delai_secondes;
  int deterministe;
} HOEdtSpec;

typedef struct {
  HOOrStatut statut;
  int a_solution;
  int64_t duree_totale;
  int64_t retard_total;
  double duree;
  int nb_taches;
  int64_t *debuts;
  int64_t *fins;
  char erreur[512];
} HOEdtResultat;

HUMALIS_ORTOOLS_API HOEdtResultat ho_edt_resoudre(const HOEdtSpec *spec);
HUMALIS_ORTOOLS_API void ho_edt_liberer(HOEdtResultat *res);

/** Point d'entrée JSON unique pour P/Invoke (Windows C#) : exécute CP-SAT, tournées ou emploi du temps. */
HUMALIS_ORTOOLS_API char *ho_ortools_executer_json(const char *requete_json);
HUMALIS_ORTOOLS_API void ho_ortools_liberer_texte(char *texte);

#ifdef __cplusplus
}
#endif

#endif
`;

// ─── Implémentation C++ : humalis-ortools.cpp ───────────────────────────

export const HUMALIS_ORTOOLS_CPP = `/* Produit par Humalis : implémentation C++ de l'enveloppe OR-Tools ${VERSION_ORTOOLS} (Apache 2.0). */
#include "humalis-ortools.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <limits>
#include <numeric>
#include <unordered_map>
#include <vector>

#include "ortools/constraint_solver/routing.h"
#include "ortools/constraint_solver/routing_enums.pb.h"
#include "ortools/constraint_solver/routing_index_manager.h"
#include "ortools/constraint_solver/routing_parameters.h"
#include "ortools/sat/cp_model.h"
#include "ortools/sat/cp_model_solver.h"
#include "ortools/sat/sat_parameters.pb.h"

namespace {

constexpr int HO_OR_MAX_VARS = 200000;
constexpr int HO_OR_MAX_CONSTRAINTS = 500000;
constexpr int HO_OR_MAX_NOEUDS = 2000;
constexpr int HO_OR_MAX_TACHES = 10000;
constexpr int HO_OR_MAX_VEHICULES = 100000;
/*
 * Plus grande valeur absolue acceptée pour une donnée de tournée ou d'emploi du temps (2^44, environ 1,7e13) : les sommes,
 * produits et différences de cette enveloppe (au plus 100 000 termes, facteur au plus 2 002) restent alors loin de la
 * limite des entiers 64 bits. Au-delà, la donnée est refusée au lieu de déborder (comportement indéfini en C++).
 */
constexpr int64_t HO_OR_MAX_VALEUR = (int64_t)1 << 44;
/*
 * Une heure de fenêtre ne fait que s'ajouter à la durée totale (au plus 2^55) : 2^56 suffit. Une fin « sans limite » comme
 * 1 000 000 000, multipliée par un million quand les durées ont des décimales, reste donc acceptée.
 */
constexpr int64_t HO_OR_MAX_HEURE = (int64_t)1 << 56;

bool hors_plage(int64_t v) {
  return v < -HO_OR_MAX_VALEUR || v > HO_OR_MAX_VALEUR;
}

bool tableau_hors_plage(const int64_t *t, int64_t n, int64_t plafond = HO_OR_MAX_VALEUR) {
  if (!t) return false;
  for (int64_t i = 0; i < n; i++) {
    if (t[i] < -plafond || t[i] > plafond) return true;
  }
  return false;
}

void copier_erreur(char dest[512], const char *msg) {
  if (!msg) {
    dest[0] = '\\0';
    return;
  }
  std::snprintf(dest, 512, "%s", msg);
}

double norm_zero(double v) {
  return (v == 0.0) ? 0.0 : v;
}

}  // namespace

struct HOCpSat {
  operations_research::sat::CpModelBuilder cp;
  std::vector<operations_research::sat::IntVar> vars;
  std::vector<int> est_booleen;
  std::vector<operations_research::sat::BoolVar> lits;
  int nb_contraintes = 0;
  int sens = 0;
  double echelle_obj = 1.0;
  char erreur[512] = {0};
};

extern "C" {

const char *ho_version_ortools(void) {
  return "${VERSION_ORTOOLS}";
}

const char *ho_or_libelle_statut(HOOrStatut statut) {
  switch (statut) {
    case HO_OR_OPTIMAL: return "optimal";
    case HO_OR_REALISABLE: return "realisable";
    case HO_OR_IMPOSSIBLE: return "impossible";
    case HO_OR_TEMPS_DEPASSE: return "temps depasse";
    default: return "erreur";
  }
}

const char *ho_tournees_libelle_statut(HOOrStatut statut) {
  switch (statut) {
    case HO_OR_OPTIMAL:
    case HO_OR_REALISABLE: return "trouve";
    case HO_OR_IMPOSSIBLE: return "impossible";
    case HO_OR_TEMPS_DEPASSE: return "temps depasse";
    default: return "erreur";
  }
}

/* ─── CP-SAT ─────────────────────────────────────────────────────────── */

HOCpSat *ho_cpsat_creer(void) {
  return new (std::nothrow) HOCpSat();
}

void ho_cpsat_detruire(HOCpSat *m) {
  delete m;
}

int ho_cpsat_ajouter_var(HOCpSat *m, int64_t borne_basse, int64_t borne_haute, int est_booleen) {
  if (!m) return -1;
  if ((int)m->vars.size() >= HO_OR_MAX_VARS) {
    copier_erreur(m->erreur, "le modele CP-SAT depasse le plafond de variables autorise.");
    return -1;
  }
  if (est_booleen) {
    borne_basse = 0;
    borne_haute = 1;
  }
  if (borne_basse > borne_haute) {
    copier_erreur(m->erreur, "les bornes d'une variable entiere sont inversees.");
    return -1;
  }
  int id = (int)m->vars.size();
  m->vars.push_back(m->cp.NewIntVar(operations_research::Domain(borne_basse, borne_haute)));
  m->est_booleen.push_back(est_booleen ? 1 : 0);
  return id;
}

static bool construire_expr(HOCpSat *m, int nb_termes, const int *vars, const int64_t *coeffs, int64_t constante, operations_research::sat::LinearExpr &out) {
  out = operations_research::sat::LinearExpr(constante);
  if (nb_termes <= 0) return true;
  if (!vars || !coeffs) {
    copier_erreur(m->erreur, "termes lineaires manquants dans CP-SAT.");
    return false;
  }
  std::unordered_map<int, int64_t> agg;
  agg.reserve((size_t)nb_termes);
  for (int i = 0; i < nb_termes; i++) {
    int v = vars[i];
    if (v < 0 || v >= (int)m->vars.size()) {
      copier_erreur(m->erreur, "indice de variable invalide dans CP-SAT.");
      return false;
    }
    int64_t somme = 0;
    if (__builtin_add_overflow(agg[v], coeffs[i], &somme)) {
      copier_erreur(m->erreur, "coefficient trop grand dans une expression CP-SAT.");
      return false;
    }
    agg[v] = somme;
  }
  for (const auto &kv : agg) {
    if (kv.second != 0) {
      out += m->vars[kv.first] * kv.second;
    }
  }
  return true;
}

int ho_cpsat_ajouter_lineaire(HOCpSat *m, int nb_termes, const int *vars, const int64_t *coeffs, int64_t borne_basse, int64_t borne_haute) {
  if (!m) return -1;
  if (m->nb_contraintes >= HO_OR_MAX_CONSTRAINTS) {
    copier_erreur(m->erreur, "le modele CP-SAT depasse le plafond de contraintes autorise.");
    return -1;
  }
  operations_research::sat::LinearExpr expr;
  if (!construire_expr(m, nb_termes, vars, coeffs, 0, expr)) return -1;
  m->cp.AddLinearConstraint(expr, operations_research::Domain(borne_basse, borne_haute));
  m->nb_contraintes++;
  return 0;
}

int ho_cpsat_ajouter_tous_differents(HOCpSat *m, int nb_exprs, const int *offsets, const int *vars, const int64_t *coeffs, const int64_t *constantes) {
  if (!m) return -1;
  if (nb_exprs <= 1) return 0;
  if (!offsets || !constantes) {
    copier_erreur(m->erreur, "arguments invalides pour « tous differents ».");
    return -1;
  }
  std::vector<operations_research::sat::LinearExpr> exprs;
  exprs.reserve((size_t)nb_exprs);
  for (int k = 0; k < nb_exprs; k++) {
    int deb = offsets[k];
    int fin = offsets[k + 1];
    operations_research::sat::LinearExpr e;
    if (!construire_expr(m, fin - deb, vars ? vars + deb : nullptr, coeffs ? coeffs + deb : nullptr, constantes[k], e)) {
      return -1;
    }
    exprs.push_back(std::move(e));
  }
  m->cp.AddAllDifferent(exprs);
  m->nb_contraintes++;
  return 0;
}

int ho_cpsat_lit_var_bool(HOCpSat *m, int var_id) {
  if (!m || var_id < 0 || var_id >= (int)m->vars.size()) {
    if (m) copier_erreur(m->erreur, "indice de variable booleenne invalide.");
    return -1;
  }
  operations_research::sat::BoolVar b = m->cp.NewBoolVar();
  m->cp.AddEquality(m->vars[var_id], 1).OnlyEnforceIf(b);
  m->cp.AddEquality(m->vars[var_id], 0).OnlyEnforceIf(b.Not());
  int id = (int)m->lits.size();
  m->lits.push_back(b);
  return id;
}

int ho_cpsat_lit_constante(HOCpSat *m, int valeur) {
  if (!m) return -1;
  int id = (int)m->lits.size();
  m->lits.push_back(valeur ? m->cp.TrueVar() : m->cp.FalseVar());
  return id;
}

int ho_cpsat_lit_comparaison(HOCpSat *m, int nb_termes, const int *vars, const int64_t *coeffs, int64_t rhs, HOCpOp op) {
  if (!m) return -1;
  operations_research::sat::LinearExpr expr;
  if (!construire_expr(m, nb_termes, vars, coeffs, 0, expr)) return -1;
  /*
   * La condition est le domaine des valeurs de l'expression qui la rendent vraie ; sa négation est le complément de ce
   * domaine. Aucun « rhs + 1 » ni « rhs - 1 » qui déborderait aux extrémités des entiers 64 bits.
   */
  const int64_t min64 = std::numeric_limits<int64_t>::min();
  const int64_t max64 = std::numeric_limits<int64_t>::max();
  operations_research::Domain vrai;
  switch (op) {
    case HO_CP_LE: vrai = operations_research::Domain(min64, rhs); break;
    case HO_CP_LT: vrai = rhs == min64 ? operations_research::Domain() : operations_research::Domain(min64, rhs - 1); break;
    case HO_CP_GE: vrai = operations_research::Domain(rhs, max64); break;
    case HO_CP_GT: vrai = rhs == max64 ? operations_research::Domain() : operations_research::Domain(rhs + 1, max64); break;
    case HO_CP_EQ: vrai = operations_research::Domain(rhs); break;
    case HO_CP_NE: vrai = operations_research::Domain(rhs).Complement(); break;
    default:
      copier_erreur(m->erreur, "operateur de comparaison CP-SAT inconnu.");
      return -1;
  }
  operations_research::sat::BoolVar b = m->cp.NewBoolVar();
  m->cp.AddLinearConstraint(expr, vrai).OnlyEnforceIf(b);
  m->cp.AddLinearConstraint(expr, vrai.Complement()).OnlyEnforceIf(b.Not());
  int id = (int)m->lits.size();
  m->lits.push_back(b);
  return id;
}

int ho_cpsat_lit_non(HOCpSat *m, int lit) {
  if (!m || lit < 0 || lit >= (int)m->lits.size()) return -1;
  int id = (int)m->lits.size();
  m->lits.push_back(m->lits[lit].Not());
  return id;
}

int ho_cpsat_lit_et(HOCpSat *m, int nb_lits, const int *lits) {
  if (!m) return -1;
  if (nb_lits <= 0) return ho_cpsat_lit_constante(m, 1);
  if (nb_lits == 1) return lits[0];
  std::vector<operations_research::sat::BoolVar> pos;
  std::vector<operations_research::sat::BoolVar> neg;
  pos.reserve((size_t)nb_lits);
  neg.reserve((size_t)nb_lits);
  for (int i = 0; i < nb_lits; i++) {
    if (lits[i] < 0 || lits[i] >= (int)m->lits.size()) return -1;
    pos.push_back(m->lits[lits[i]]);
    neg.push_back(m->lits[lits[i]].Not());
  }
  operations_research::sat::BoolVar b = m->cp.NewBoolVar();
  m->cp.AddBoolAnd(pos).OnlyEnforceIf(b);
  m->cp.AddBoolOr(neg).OnlyEnforceIf(b.Not());
  int id = (int)m->lits.size();
  m->lits.push_back(b);
  return id;
}

int ho_cpsat_lit_ou(HOCpSat *m, int nb_lits, const int *lits) {
  if (!m) return -1;
  if (nb_lits <= 0) return ho_cpsat_lit_constante(m, 0);
  if (nb_lits == 1) return lits[0];
  std::vector<operations_research::sat::BoolVar> pos;
  std::vector<operations_research::sat::BoolVar> neg;
  pos.reserve((size_t)nb_lits);
  neg.reserve((size_t)nb_lits);
  for (int i = 0; i < nb_lits; i++) {
    if (lits[i] < 0 || lits[i] >= (int)m->lits.size()) return -1;
    pos.push_back(m->lits[lits[i]]);
    neg.push_back(m->lits[lits[i]].Not());
  }
  operations_research::sat::BoolVar b = m->cp.NewBoolVar();
  m->cp.AddBoolOr(pos).OnlyEnforceIf(b);
  m->cp.AddBoolAnd(neg).OnlyEnforceIf(b.Not());
  int id = (int)m->lits.size();
  m->lits.push_back(b);
  return id;
}

int ho_cpsat_ajouter_implication(HOCpSat *m, int lit_si, int lit_alors) {
  if (!m || lit_si < 0 || lit_si >= (int)m->lits.size() || lit_alors < 0 || lit_alors >= (int)m->lits.size()) {
    if (m) copier_erreur(m->erreur, "litteral invalide dans une implication CP-SAT.");
    return -1;
  }
  m->cp.AddImplication(m->lits[lit_si], m->lits[lit_alors]);
  m->nb_contraintes++;
  return 0;
}

int ho_cpsat_ajouter_cardinalite(HOCpSat *m, int nb_lits, const int *lits, int64_t borne_basse, int64_t borne_haute) {
  if (!m) return -1;
  operations_research::sat::LinearExpr somme(0);
  for (int i = 0; i < nb_lits; i++) {
    if (lits[i] < 0 || lits[i] >= (int)m->lits.size()) {
      copier_erreur(m->erreur, "litteral invalide dans une contrainte de cardinalite.");
      return -1;
    }
    somme += m->lits[lits[i]];
  }
  m->cp.AddLinearConstraint(somme, operations_research::Domain(borne_basse, borne_haute));
  m->nb_contraintes++;
  return 0;
}

int ho_cpsat_objectif(HOCpSat *m, int sens, int nb_termes, const int *vars, const int64_t *coeffs, int64_t constante, double echelle) {
  if (!m) return -1;
  m->sens = sens;
  m->echelle_obj = (echelle > 0.0 && std::isfinite(echelle)) ? echelle : 1.0;
  if (sens == 0) return 0;
  operations_research::sat::LinearExpr expr;
  if (!construire_expr(m, nb_termes, vars, coeffs, constante, expr)) return -1;
  if (sens < 0) {
    m->cp.Maximize(expr);
  } else {
    m->cp.Minimize(expr);
  }
  return 0;
}

HOCpResultat ho_cpsat_resoudre(HOCpSat *m, double delai_secondes, int deterministe) {
  HOCpResultat res;
  std::memset(&res, 0, sizeof(res));
  if (!m) {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "modele CP-SAT invalide.");
    return res;
  }
  if (m->erreur[0] != '\\0') {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, m->erreur);
    return res;
  }

  operations_research::sat::SatParameters params;
  double limite = (delai_secondes > 0.0 && std::isfinite(delai_secondes)) ? delai_secondes : 30.0;
  params.set_max_time_in_seconds(limite);
  if (deterministe) {
    params.set_num_search_workers(1);
    params.set_random_seed(42);
  }

  const auto response = operations_research::sat::SolveWithParameters(m->cp.Build(), params);
  res.duree = norm_zero(response.wall_time());
  if (res.duree < 0.0 || !std::isfinite(res.duree)) res.duree = 0.0;

  using operations_research::sat::CpSolverStatus;
  switch (response.status()) {
    case CpSolverStatus::OPTIMAL:
      res.statut = HO_OR_OPTIMAL;
      res.a_solution = 1;
      res.ecart = 0.0;
      break;
    case CpSolverStatus::FEASIBLE:
      res.statut = (m->sens == 0) ? HO_OR_OPTIMAL : HO_OR_REALISABLE;
      res.a_solution = 1;
      if (m->sens != 0) {
        double o = response.objective_value();
        double b = response.best_objective_bound();
        res.ecart = std::fabs(o - b) / std::max(1.0, std::fabs(o));
      }
      break;
    case CpSolverStatus::INFEASIBLE:
      res.statut = HO_OR_IMPOSSIBLE;
      return res;
    case CpSolverStatus::UNKNOWN:
      res.statut = HO_OR_TEMPS_DEPASSE;
      return res;
    case CpSolverStatus::MODEL_INVALID:
    default:
      res.statut = HO_OR_ERREUR;
      std::snprintf(res.erreur, sizeof(res.erreur), "modele CP-SAT invalide : %s", response.solution_info().c_str());
      return res;
  }

  if (m->sens != 0) {
    res.a_objectif = 1;
    res.objectif = norm_zero(response.objective_value() / m->echelle_obj);
  }
  int n = (int)m->vars.size();
  res.nb_variables = n;
  if (n > 0) {
    res.valeurs = (int64_t *)std::calloc((size_t)n, sizeof(int64_t));
    if (!res.valeurs) {
      res.statut = HO_OR_ERREUR;
      res.a_solution = 0;
      copier_erreur(res.erreur, "memoire insuffisante pour lire la solution CP-SAT.");
      return res;
    }
    for (int i = 0; i < n; i++) {
      res.valeurs[i] = operations_research::sat::SolutionIntegerValue(response, m->vars[i]);
    }
  }
  return res;
}

void ho_cpsat_liberer_resultat(HOCpResultat *res) {
  if (!res) return;
  std::free(res->valeurs);
  res->valeurs = nullptr;
  res->nb_variables = 0;
}

/* ─── Tournées de véhicules (OR-Tools Routing) ───────────────────────── */

HOTourneesResultat ho_tournees_resoudre(const HOTourneesSpec *spec) {
  HOTourneesResultat res;
  std::memset(&res, 0, sizeof(res));
  if (!spec || !spec->distances || spec->nb_noeuds <= 0 || spec->nb_vehicules <= 0) {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "specification de tournees invalide.");
    return res;
  }
  if (spec->nb_noeuds > HO_OR_MAX_NOEUDS) {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "le nombre d'arrets depasse le plafond autorise.");
    return res;
  }
  if (spec->depot < 0 || spec->depot >= spec->nb_noeuds) {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "l'indice du depot est hors de la matrice de distances.");
    return res;
  }
  if (spec->nb_vehicules > HO_OR_MAX_VEHICULES) {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "le nombre de vehicules depasse le plafond autorise.");
    return res;
  }
  {
    const int64_t nn = (int64_t)spec->nb_noeuds;
    if (tableau_hors_plage(spec->distances, nn * nn) || tableau_hors_plage(spec->durees, nn * nn) ||
        tableau_hors_plage(spec->demandes, nn) || tableau_hors_plage(spec->capacites, spec->nb_vehicules) ||
        (spec->a_fenetres && (tableau_hors_plage(spec->fenetre_debut, nn, HO_OR_MAX_HEURE) || tableau_hors_plage(spec->fenetre_fin, nn, HO_OR_MAX_HEURE))) ||
        hors_plage(spec->duree_service) || hors_plage(spec->cout_fixe_vehicule)) {
      res.statut = HO_OR_ERREUR;
      copier_erreur(res.erreur, "une distance, une duree, une demande, une capacite ou une fenetre de la tournee est demesuree.");
      return res;
    }
  }

  auto t0 = std::chrono::steady_clock::now();
  const int n = spec->nb_noeuds;
  const int nv = spec->nb_vehicules;
  const int depot = spec->depot;
  const double ech_dist = (spec->echelle_distance > 0.0 && std::isfinite(spec->echelle_distance)) ? spec->echelle_distance : 1.0;
  const double ech_dur = (spec->echelle_duree > 0.0 && std::isfinite(spec->echelle_duree)) ? spec->echelle_duree : ech_dist;
  const int64_t *durees = spec->durees ? spec->durees : spec->distances;

  // Vérifications rapides d'infaisabilité évidente (capacités ou fenêtres inversées).
  if (spec->demandes && spec->capacites) {
    int64_t total_demande = 0;
    int64_t max_demande = 0;
    for (int i = 0; i < n; i++) {
      if (i == depot) continue;
      if (spec->demandes[i] < 0) {
        res.statut = HO_OR_ERREUR;
        copier_erreur(res.erreur, "une demande de client ne peut pas etre negative.");
        return res;
      }
      total_demande += spec->demandes[i];
      if (spec->demandes[i] > max_demande) max_demande = spec->demandes[i];
    }
    int64_t total_cap = 0;
    int64_t max_cap = 0;
    for (int v = 0; v < nv; v++) {
      if (spec->capacites[v] < 0) {
        res.statut = HO_OR_ERREUR;
        copier_erreur(res.erreur, "une capacite de vehicule ne peut pas etre negative.");
        return res;
      }
      total_cap += spec->capacites[v];
      if (spec->capacites[v] > max_cap) max_cap = spec->capacites[v];
    }
    if (total_demande > total_cap || max_demande > max_cap) {
      res.statut = HO_OR_IMPOSSIBLE;
      res.duree = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
      return res;
    }
  }
  if (spec->a_fenetres) {
    for (int i = 0; i < n; i++) {
      if (spec->fenetre_debut[i] > spec->fenetre_fin[i]) {
        res.statut = HO_OR_IMPOSSIBLE;
        res.duree = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
        return res;
      }
    }
  }

  // Tournée ouverte (« sans retour au depot ») : on ajoute un nœud puits de coût 0.
  const bool ouvert = spec->sans_retour_au_depot != 0;
  const int n_interne = ouvert ? n + 1 : n;
  const int noeud_fin = ouvert ? n : depot;

  std::vector<operations_research::RoutingIndexManager::NodeIndex> starts(
      nv, operations_research::RoutingIndexManager::NodeIndex(depot));
  std::vector<operations_research::RoutingIndexManager::NodeIndex> ends(
      nv, operations_research::RoutingIndexManager::NodeIndex(noeud_fin));

  operations_research::RoutingIndexManager manager(n_interne, nv, starts, ends);
  operations_research::RoutingModel routing(manager);

  const int dist_cb = routing.RegisterTransitCallback([&](int64_t from_index, int64_t to_index) -> int64_t {
    int from = manager.IndexToNode(from_index).value();
    int to = manager.IndexToNode(to_index).value();
    if (from >= n || to >= n) return 0;
    return spec->distances[from * n + to];
  });
  routing.SetArcCostEvaluatorOfAllVehicles(dist_cb);

  if (spec->cout_fixe_vehicule > 0) {
    routing.SetFixedCostOfAllVehicles(spec->cout_fixe_vehicule);
  }

  // Capacités.
  if (spec->demandes && spec->capacites) {
    const int dem_cb = routing.RegisterUnaryTransitCallback([&](int64_t from_index) -> int64_t {
      int from = manager.IndexToNode(from_index).value();
      if (from >= n || from == depot) return 0;
      return spec->demandes[from];
    });
    std::vector<int64_t> caps(spec->capacites, spec->capacites + nv);
    routing.AddDimensionWithVehicleCapacity(dem_cb, 0, caps, true, "Capacite");
  }

  // Fenêtres horaires et durées.
  bool avec_temps = (spec->a_fenetres != 0) || (spec->durees != nullptr) || (spec->duree_service > 0);
  if (avec_temps) {
    int64_t horizon = 0;
    if (spec->a_fenetres) {
      for (int i = 0; i < n; i++) {
        if (spec->fenetre_fin[i] > horizon) horizon = spec->fenetre_fin[i];
      }
    }
    int64_t max_dur = 0;
    for (int i = 0; i < n * n; i++) {
      if (durees[i] > max_dur) max_dur = durees[i];
    }
    int64_t borne_temps = std::max<int64_t>(horizon + (max_dur + spec->duree_service) * (int64_t)(n + 2) + 1000, 1000000);

    const int temps_cb = routing.RegisterTransitCallback([&](int64_t from_index, int64_t to_index) -> int64_t {
      int from = manager.IndexToNode(from_index).value();
      int to = manager.IndexToNode(to_index).value();
      if (from >= n || to >= n) return 0;
      int64_t service = (from == depot) ? 0 : spec->duree_service;
      return service + durees[from * n + to];
    });
    routing.AddDimension(temps_cb, borne_temps, borne_temps, false, "Temps");
    const auto &time_dim = routing.GetDimensionOrDie("Temps");

    if (spec->a_fenetres) {
      for (int i = 0; i < n; i++) {
        if (i == depot) continue;
        int64_t idx = manager.NodeToIndex(operations_research::RoutingIndexManager::NodeIndex(i));
        time_dim.CumulVar(idx)->SetRange(spec->fenetre_debut[i], spec->fenetre_fin[i]);
      }
      int64_t dep_deb = spec->fenetre_debut[depot];
      int64_t dep_fin = spec->fenetre_fin[depot] > 0 ? spec->fenetre_fin[depot] : borne_temps;
      for (int v = 0; v < nv; v++) {
        time_dim.CumulVar(routing.Start(v))->SetRange(dep_deb, dep_fin);
        if (!ouvert) {
          time_dim.CumulVar(routing.End(v))->SetRange(dep_deb, dep_fin);
        }
      }
    }
    for (int v = 0; v < nv; v++) {
      routing.AddVariableMinimizedByFinalizer(time_dim.CumulVar(routing.Start(v)));
      routing.AddVariableMinimizedByFinalizer(time_dim.CumulVar(routing.End(v)));
    }
  }

  operations_research::RoutingSearchParameters search_params = operations_research::DefaultRoutingSearchParameters();
  search_params.set_first_solution_strategy(operations_research::FirstSolutionStrategy::PATH_CHEAPEST_ARC);
  search_params.set_local_search_metaheuristic(operations_research::LocalSearchMetaheuristic::AUTOMATIC);
  double limite = (spec->delai_secondes > 0.0 && std::isfinite(spec->delai_secondes)) ? spec->delai_secondes : 30.0;
  int64_t limite_s = (int64_t)std::floor(limite);
  int32_t limite_ns = (int32_t)std::llround((limite - (double)limite_s) * 1e9);
  if (limite_s == 0 && limite_ns <= 0) limite_ns = 1000000;
  search_params.mutable_time_limit()->set_seconds(limite_s);
  search_params.mutable_time_limit()->set_nanos(limite_ns);

  const operations_research::Assignment *solution = routing.SolveWithParameters(search_params);
  if (!solution && routing.status() != operations_research::RoutingSearchStatus::ROUTING_FAIL_TIMEOUT &&
      routing.status() != operations_research::RoutingSearchStatus::ROUTING_INFEASIBLE) {
    // Second essai rapide avec PARALLEL_CHEAPEST_INSERTION (utile sur fenêtres horaires serrées).
    double ecoule = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    double reste = limite - ecoule;
    if (reste > 0.05) {
      search_params.set_first_solution_strategy(operations_research::FirstSolutionStrategy::PARALLEL_CHEAPEST_INSERTION);
      int64_t rs = (int64_t)std::floor(reste);
      int32_t rns = (int32_t)std::llround((reste - (double)rs) * 1e9);
      search_params.mutable_time_limit()->set_seconds(rs);
      search_params.mutable_time_limit()->set_nanos(rns);
      solution = routing.SolveWithParameters(search_params);
    }
  }

  res.duree = norm_zero(std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count());

  if (!solution) {
    if (routing.status() == operations_research::RoutingSearchStatus::ROUTING_FAIL_TIMEOUT) {
      res.statut = HO_OR_TEMPS_DEPASSE;
    } else {
      res.statut = HO_OR_IMPOSSIBLE;
    }
    return res;
  }

  res.statut = (routing.status() == operations_research::RoutingSearchStatus::ROUTING_OPTIMAL) ? HO_OR_OPTIMAL : HO_OR_REALISABLE;
  res.a_solution = 1;
  res.nb_tournees = nv;
  res.tournees = (HOTourneeRoute *)std::calloc((size_t)nv, sizeof(HOTourneeRoute));
  if (!res.tournees) {
    res.statut = HO_OR_ERREUR;
    res.a_solution = 0;
    copier_erreur(res.erreur, "memoire insuffisante pour les tournees.");
    return res;
  }

  const auto *time_dim = avec_temps ? &routing.GetDimensionOrDie("Temps") : nullptr;
  int64_t dist_totale_brute = 0;

  for (int v = 0; v < nv; v++) {
    HOTourneeRoute &tr = res.tournees[v];
    tr.vehicule = v + 1;
    std::vector<int> noeuds;
    std::vector<double> hrs;
    int64_t dist_v = 0;
    int64_t charge_v = 0;

    int64_t index = routing.Start(v);
    while (!routing.IsEnd(index)) {
      int node = manager.IndexToNode(index).value();
      int64_t next_index = solution->Value(routing.NextVar(index));
      int next_node = manager.IndexToNode(next_index).value();
      if (node < n) {
        noeuds.push_back(node);
        if (time_dim) hrs.push_back(norm_zero((double)solution->Min(time_dim->CumulVar(index)) / ech_dur));
        if (spec->demandes && node != depot) charge_v += spec->demandes[node];
        if (next_node < n) dist_v += spec->distances[node * n + next_node];
      }
      index = next_index;
    }
    // Dernier nœud (retour au dépôt si tournée fermée).
    if (!ouvert) {
      int end_node = manager.IndexToNode(index).value();
      if (end_node < n) {
        noeuds.push_back(end_node);
        if (time_dim) hrs.push_back(norm_zero((double)solution->Min(time_dim->CumulVar(index)) / ech_dur));
      }
    }

    dist_totale_brute += dist_v;
    tr.distance = norm_zero((double)dist_v / ech_dist);
    tr.charge = charge_v;
    tr.nb_etapes = (int)noeuds.size();
    if (tr.nb_etapes > 0) {
      tr.indices = (int *)std::malloc((size_t)tr.nb_etapes * sizeof(int));
      if (tr.indices) std::memcpy(tr.indices, noeuds.data(), (size_t)tr.nb_etapes * sizeof(int));
      if (time_dim) {
        tr.horaires = (double *)std::malloc((size_t)tr.nb_etapes * sizeof(double));
        if (tr.horaires) std::memcpy(tr.horaires, hrs.data(), (size_t)tr.nb_etapes * sizeof(double));
      }
    }
  }
  res.distance_totale = norm_zero((double)dist_totale_brute / ech_dist);
  return res;
}

void ho_tournees_liberer(HOTourneesResultat *res) {
  if (!res) return;
  if (res->tournees) {
    for (int i = 0; i < res->nb_tournees; i++) {
      std::free(res->tournees[i].indices);
      std::free(res->tournees[i].horaires);
    }
    std::free(res->tournees);
  }
  res->tournees = nullptr;
  res->nb_tournees = 0;
}

/* ─── Emploi du temps (CP-SAT IntervalVar + AddNoOverlap) ────────────── */

HOEdtResultat ho_edt_resoudre(const HOEdtSpec *spec) {
  HOEdtResultat res;
  std::memset(&res, 0, sizeof(res));
  if (!spec || spec->nb_taches < 0 || spec->horizon < 0) {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "specification d'emploi du temps invalide.");
    return res;
  }
  if (spec->nb_taches > HO_OR_MAX_TACHES) {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "le nombre de taches depasse le plafond autorise.");
    return res;
  }
  /* Une ressource sert au moins à une tâche ou à une indisponibilité : au-delà, la liste par ressource serait démesurée. */
  if (spec->nb_ressources > spec->nb_taches + std::max(0, spec->nb_indispos)) {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "le nombre de ressources depasse le nombre de taches et d'indisponibilites.");
    return res;
  }
  if (hors_plage(spec->horizon) || tableau_hors_plage(spec->durees, spec->nb_taches) ||
      tableau_hors_plage(spec->debut_min, spec->nb_taches) || tableau_hors_plage(spec->fin_max, spec->nb_taches) ||
      (spec->nb_indispos > 0 && (tableau_hors_plage(spec->indispo_debut, spec->nb_indispos) || tableau_hors_plage(spec->indispo_fin, spec->nb_indispos)))) {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "une duree, une date ou l'horizon de l'emploi du temps est demesure.");
    return res;
  }
  if (spec->nb_taches == 0) {
    res.statut = HO_OR_OPTIMAL;
    res.a_solution = 1;
    res.duree_totale = 0;
    return res;
  }

  operations_research::sat::CpModelBuilder cp;
  const int n = spec->nb_taches;
  const int64_t H = spec->horizon;

  std::vector<operations_research::sat::IntVar> starts;
  std::vector<operations_research::sat::IntVar> ends;
  std::vector<std::vector<operations_research::sat::IntervalVar>> par_ressource(std::max(0, spec->nb_ressources));
  starts.reserve((size_t)n);
  ends.reserve((size_t)n);

  bool impossible_direct = false;
  for (int i = 0; i < n; i++) {
    int64_t dur = spec->durees[i];
    if (dur < 0) {
      res.statut = HO_OR_ERREUR;
      copier_erreur(res.erreur, "la duree d'une tache ne peut pas etre negative.");
      return res;
    }
    int64_t dmin = spec->debut_min ? std::max<int64_t>(0, spec->debut_min[i]) : 0;
    int64_t fmax = H;
    if (spec->fin_max && spec->objectif != HO_EDT_MIN_RETARDS) {
      fmax = std::min<int64_t>(H, spec->fin_max[i]);
    }
    if (dmin + dur > fmax || fmax < 0) {
      impossible_direct = true;
      break;
    }
    auto s = cp.NewIntVar(operations_research::Domain(dmin, fmax - dur));
    auto e = cp.NewIntVar(operations_research::Domain(dmin + dur, fmax));
    auto iv = cp.NewIntervalVar(s, dur, e);
    starts.push_back(s);
    ends.push_back(e);
    int r = spec->ressources ? spec->ressources[i] : -1;
    if (r >= 0 && r < (int)par_ressource.size()) {
      par_ressource[r].push_back(iv);
    }
  }

  if (impossible_direct) {
    res.statut = HO_OR_IMPOSSIBLE;
    return res;
  }

  // Indisponibilités fixes sur les ressources.
  for (int k = 0; k < spec->nb_indispos; k++) {
    int r = spec->indispo_ressource[k];
    int64_t deb = spec->indispo_debut[k];
    int64_t fin = spec->indispo_fin[k];
    if (fin <= deb) continue;
    if (r >= 0 && r < (int)par_ressource.size()) {
      auto fixe = cp.NewFixedSizeIntervalVar(cp.NewConstant(deb), fin - deb);
      par_ressource[r].push_back(fixe);
    }
  }

  // Non-chevauchement par ressource.
  for (auto &ivs : par_ressource) {
    if (ivs.size() > 1) cp.AddNoOverlap(ivs);
  }

  // Précédences.
  for (int k = 0; k < spec->nb_ordres; k++) {
    int a = spec->ordre_avant[k];
    int b = spec->ordre_apres[k];
    if (a < 0 || a >= n || b < 0 || b >= n) {
      res.statut = HO_OR_ERREUR;
      copier_erreur(res.erreur, "indice de tache invalide dans une contrainte d'ordre.");
      return res;
    }
    cp.AddLessOrEqual(ends[a], starts[b]);
  }

  // Objectif.
  operations_research::sat::IntVar makespan = cp.NewIntVar(operations_research::Domain(0, H));
  cp.AddMaxEquality(makespan, ends);

  operations_research::sat::LinearExpr somme_retards(0);
  if (spec->objectif == HO_EDT_MIN_DUREE_TOTALE) {
    cp.Minimize(makespan);
  } else if (spec->objectif == HO_EDT_MIN_RETARDS) {
    for (int i = 0; i < n; i++) {
      int64_t ech = spec->fin_max ? spec->fin_max[i] : H;
      auto retard = cp.NewIntVar(operations_research::Domain(0, std::max<int64_t>(0, H - ech)));
      cp.AddGreaterOrEqual(retard, ends[i] - ech);
      somme_retards += retard;
    }
    cp.Minimize(somme_retards);
  }

  operations_research::sat::SatParameters params;
  double limite = (spec->delai_secondes > 0.0 && std::isfinite(spec->delai_secondes)) ? spec->delai_secondes : 30.0;
  params.set_max_time_in_seconds(limite);
  if (spec->deterministe) {
    params.set_num_search_workers(1);
    params.set_random_seed(42);
  }

  const auto response = operations_research::sat::SolveWithParameters(cp.Build(), params);
  res.duree = norm_zero(response.wall_time());
  if (res.duree < 0.0 || !std::isfinite(res.duree)) res.duree = 0.0;

  using operations_research::sat::CpSolverStatus;
  if (response.status() == CpSolverStatus::OPTIMAL) {
    res.statut = HO_OR_OPTIMAL;
    res.a_solution = 1;
  } else if (response.status() == CpSolverStatus::FEASIBLE) {
    res.statut = (spec->objectif == HO_EDT_AUCUN) ? HO_OR_OPTIMAL : HO_OR_REALISABLE;
    res.a_solution = 1;
  } else if (response.status() == CpSolverStatus::INFEASIBLE) {
    res.statut = HO_OR_IMPOSSIBLE;
    return res;
  } else if (response.status() == CpSolverStatus::UNKNOWN) {
    res.statut = HO_OR_TEMPS_DEPASSE;
    return res;
  } else {
    res.statut = HO_OR_ERREUR;
    copier_erreur(res.erreur, "erreur interne CP-SAT sur l'emploi du temps.");
    return res;
  }

  res.nb_taches = n;
  res.debuts = (int64_t *)std::calloc((size_t)n, sizeof(int64_t));
  res.fins = (int64_t *)std::calloc((size_t)n, sizeof(int64_t));
  if (!res.debuts || !res.fins) {
    std::free(res.debuts);
    std::free(res.fins);
    res.debuts = nullptr;
    res.fins = nullptr;
    res.statut = HO_OR_ERREUR;
    res.a_solution = 0;
    copier_erreur(res.erreur, "memoire insuffisante pour l'emploi du temps.");
    return res;
  }
  int64_t max_fin = 0;
  int64_t ret_tot = 0;
  for (int i = 0; i < n; i++) {
    res.debuts[i] = operations_research::sat::SolutionIntegerValue(response, starts[i]);
    res.fins[i] = operations_research::sat::SolutionIntegerValue(response, ends[i]);
    if (res.fins[i] > max_fin) max_fin = res.fins[i];
    if (spec->objectif == HO_EDT_MIN_RETARDS) {
      int64_t ech = spec->fin_max ? spec->fin_max[i] : H;
      if (res.fins[i] > ech) ret_tot += (res.fins[i] - ech);
    }
  }
  res.duree_totale = max_fin;
  res.retard_total = ret_tot;
  return res;
}

void ho_edt_liberer(HOEdtResultat *res) {
  if (!res) return;
  std::free(res->debuts);
  std::free(res->fins);
  res->debuts = nullptr;
  res->fins = nullptr;
  res->nb_taches = 0;
}

}  // extern "C"
`;

// ─── Exécutable CLI JSON (pour la cible programme Node) ──────────────────

export const HUMALIS_ORTOOLS_CLI_CPP = `/* Produit par Humalis : passerelle CLI JSON vers humalis-ortools (Google OR-Tools ${VERSION_ORTOOLS}). */
#include "humalis-ortools.h"

#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <limits>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

struct JVal {
  enum Type { NUL, BOOL, NUM, STR, ARR, OBJ } type = NUL;
  bool b = false;
  double num = 0.0;
  int64_t i64 = 0;
  bool est_entier = false;
  std::string str;
  std::vector<JVal> arr;
  std::map<std::string, JVal> obj;

  bool has(const std::string &k) const { return type == OBJ && obj.find(k) != obj.end(); }
  const JVal &at(const std::string &k) const {
    static const JVal vide;
    if (type != OBJ) return vide;
    auto it = obj.find(k);
    return it == obj.end() ? vide : it->second;
  }
  int64_t as_i64(int64_t def = 0) const {
    if (type != NUM) return def;
    return est_entier ? i64 : (int64_t)std::llround(num);
  }
  double as_f64(double def = 0.0) const { return type == NUM ? num : def; }
  bool as_bool(bool def = false) const { return type == BOOL ? b : (type == NUM ? num != 0.0 : def); }
  std::string as_str(const std::string &def = "") const { return type == STR ? str : def; }
};

class JParser {
  const std::string &s;
  size_t p = 0;
  void ws() { while (p < s.size() && std::isspace((unsigned char)s[p])) p++; }
  char peek() { ws(); return p < s.size() ? s[p] : '\\0'; }
  std::string parse_str() {
    ws();
    if (p >= s.size() || s[p] != '"') throw std::runtime_error("chaine JSON attendue");
    p++;
    std::string out;
    while (p < s.size() && s[p] != '"') {
      if (s[p] == '\\\\' && p + 1 < s.size()) {
        p++;
        switch (s[p]) {
          case '"': out.push_back('"'); break;
          case '\\\\': out.push_back('\\\\'); break;
          case '/': out.push_back('/'); break;
          case 'n': out.push_back('\\n'); break;
          case 'r': out.push_back('\\r'); break;
          case 't': out.push_back('\\t'); break;
          default: out.push_back(s[p]); break;
        }
        p++;
      } else {
        out.push_back(s[p++]);
      }
    }
    if (p >= s.size() || s[p] != '"') throw std::runtime_error("chaine JSON non fermee");
    p++;
    return out;
  }
 private:
  int profondeur = 0;

 public:
  explicit JParser(const std::string &src) : s(src) {}
  JVal parse() {
    // Chaque tableau ou objet appelle parse() : la profondeur est bornée avant que la pile ne déborde.
    struct Niveau {
      int &n;
      explicit Niveau(int &m) : n(m) {
        if (++n > 256) throw std::runtime_error("JSON trop profond (plus de 256 niveaux).");
      }
      ~Niveau() { --n; }
    } niveau(profondeur);
    ws();
    if (p >= s.size()) throw std::runtime_error("JSON vide");
    char c = s[p];
    if (c == '"') {
      JVal v; v.type = JVal::STR; v.str = parse_str(); return v;
    }
    if (c == '{') {
      p++;
      JVal v; v.type = JVal::OBJ;
      if (peek() == '}') { p++; return v; }
      for (;;) {
        std::string k = parse_str();
        ws();
        if (p >= s.size() || s[p] != ':') throw std::runtime_error(": attendu en JSON");
        p++;
        v.obj[std::move(k)] = parse();
        char n = peek();
        if (n == ',') { p++; continue; }
        if (n == '}') { p++; break; }
        throw std::runtime_error("} ou , attendu en JSON");
      }
      return v;
    }
    if (c == '[') {
      p++;
      JVal v; v.type = JVal::ARR;
      if (peek() == ']') { p++; return v; }
      for (;;) {
        v.arr.push_back(parse());
        char n = peek();
        if (n == ',') { p++; continue; }
        if (n == ']') { p++; break; }
        throw std::runtime_error("] ou , attendu en JSON");
      }
      return v;
    }
    if (s.compare(p, 4, "true") == 0) { p += 4; JVal v; v.type = JVal::BOOL; v.b = true; return v; }
    if (s.compare(p, 5, "false") == 0) { p += 5; JVal v; v.type = JVal::BOOL; v.b = false; return v; }
    if (s.compare(p, 4, "null") == 0) { p += 4; return JVal(); }
    size_t deb = p;
    if (s[p] == '-') p++;
    bool flottant = false;
    while (p < s.size() && std::isdigit((unsigned char)s[p])) p++;
    if (p < s.size() && s[p] == '.') { flottant = true; p++; while (p < s.size() && std::isdigit((unsigned char)s[p])) p++; }
    if (p < s.size() && (s[p] == 'e' || s[p] == 'E')) {
      flottant = true; p++;
      if (p < s.size() && (s[p] == '+' || s[p] == '-')) p++;
      while (p < s.size() && std::isdigit((unsigned char)s[p])) p++;
    }
    std::string tok = s.substr(deb, p - deb);
    if (tok.empty()) throw std::runtime_error("nombre JSON invalide");
    JVal v; v.type = JVal::NUM;
    v.num = std::strtod(tok.c_str(), nullptr);
    if (!flottant) {
      v.i64 = std::strtoll(tok.c_str(), nullptr, 10);
      v.est_entier = true;
    }
    return v;
  }
};

std::string json_str(const std::string &in) {
  std::string out = "\\"";
  for (unsigned char c : in) {
    switch (c) {
      case '"': out += "\\\\\\""; break;
      case '\\\\': out += "\\\\\\\\"; break;
      case '\\n': out += "\\\\n"; break;
      case '\\r': out += "\\\\r"; break;
      case '\\t': out += "\\\\t"; break;
      default:
        if (c < 0x20) {
          char buf[8]; std::snprintf(buf, sizeof(buf), "\\\\u%04x", c); out += buf;
        } else {
          out.push_back((char)c);
        }
    }
  }
  out.push_back('"');
  return out;
}

std::string json_num(double v) {
  if (!std::isfinite(v)) return "null";
  if (v == 0.0) return "0";
  char buf[64];
  std::snprintf(buf, sizeof(buf), "%.15g", v);
  return std::string(buf);
}

int construire_cond(HOCpSat *m, const JVal &cond) {
  std::string genre = cond.at("genre").as_str();
  if (genre == "varBool") {
    return ho_cpsat_lit_var_bool(m, (int)cond.at("var").as_i64());
  }
  if (genre == "constante") {
    return ho_cpsat_lit_constante(m, cond.at("valeur").as_bool() ? 1 : 0);
  }
  if (genre == "non") {
    int sous = construire_cond(m, cond.at("valeur"));
    return sous < 0 ? -1 : ho_cpsat_lit_non(m, sous);
  }
  if (genre == "et" || genre == "ou") {
    const auto &args = cond.at("elements").arr;
    std::vector<int> lits;
    lits.reserve(args.size());
    for (const auto &a : args) {
      int l = construire_cond(m, a);
      if (l < 0) return -1;
      lits.push_back(l);
    }
    return genre == "et"
      ? ho_cpsat_lit_et(m, (int)lits.size(), lits.data())
      : ho_cpsat_lit_ou(m, (int)lits.size(), lits.data());
  }
  if (genre == "comparaison") {
    const auto &iv = cond.at("indices").arr;
    const auto &cv = cond.at("coeffs").arr;
    std::vector<int> vars(iv.size());
    std::vector<int64_t> coeffs(cv.size());
    for (size_t i = 0; i < iv.size(); i++) vars[i] = (int)iv[i].as_i64();
    for (size_t i = 0; i < cv.size(); i++) coeffs[i] = cv[i].as_i64();
    int64_t rhs = cond.at("rhs").as_i64();
    std::string op_s = cond.at("op").as_str();
    HOCpOp op = HO_CP_EQ;
    if (op_s == "<=") op = HO_CP_LE;
    else if (op_s == ">=") op = HO_CP_GE;
    else if (op_s == "=") op = HO_CP_EQ;
    else if (op_s == "!=") op = HO_CP_NE;
    else if (op_s == "<") op = HO_CP_LT;
    else if (op_s == ">") op = HO_CP_GT;
    return ho_cpsat_lit_comparaison(m, (int)vars.size(), vars.data(), coeffs.data(), rhs, op);
  }
  return -1;
}

void executer_cpsat(const JVal &req, std::ostream &out) {
  HOCpSat *m = ho_cpsat_creer();
  if (!m) { out << "{\\"erreur\\":\\"impossible d'initialiser CP-SAT.\\"}\\n"; return; }
  for (const auto &v : req.at("variables").arr) {
    int64_t lb = v.at("basse").as_i64();
    int64_t ub = v.at("haute").as_i64();
    int b = v.at("booleen").as_bool() ? 1 : 0;
    if (ho_cpsat_ajouter_var(m, lb, ub, b) < 0) break;
  }
  for (const auto &c : req.at("contraintes").arr) {
    std::string g = c.at("genre").as_str();
    if (g == "lineaire") {
      const auto &iv = c.at("indices").arr;
      const auto &cv = c.at("coeffs").arr;
      std::vector<int> vars(iv.size());
      std::vector<int64_t> coeffs(cv.size());
      for (size_t i = 0; i < iv.size(); i++) vars[i] = (int)iv[i].as_i64();
      for (size_t i = 0; i < cv.size(); i++) coeffs[i] = cv[i].as_i64();
      int64_t lb = c.at("basse").type == JVal::NUL ? std::numeric_limits<int64_t>::min() : c.at("basse").as_i64();
      int64_t ub = c.at("haute").type == JVal::NUL ? std::numeric_limits<int64_t>::max() : c.at("haute").as_i64();
      ho_cpsat_ajouter_lineaire(m, (int)vars.size(), vars.data(), coeffs.data(), lb, ub);
    } else if (g == "tousDifferents") {
      const auto &exprs = c.at("expressions").arr;
      std::vector<int> offsets;
      std::vector<int> vars;
      std::vector<int64_t> coeffs;
      std::vector<int64_t> constantes;
      offsets.push_back(0);
      for (const auto &e : exprs) {
        const auto &iv = e.at("indices").arr;
        const auto &cv = e.at("coeffs").arr;
        for (size_t i = 0; i < iv.size(); i++) vars.push_back((int)iv[i].as_i64());
        for (size_t i = 0; i < cv.size(); i++) coeffs.push_back(cv[i].as_i64());
        offsets.push_back((int)vars.size());
        constantes.push_back(e.at("constante").as_i64());
      }
      ho_cpsat_ajouter_tous_differents(m, (int)exprs.size(), offsets.data(), vars.data(), coeffs.data(), constantes.data());
    } else if (g == "implication") {
      int l1 = construire_cond(m, c.at("condition"));
      int l2 = construire_cond(m, c.at("consequence"));
      if (l1 >= 0 && l2 >= 0) ho_cpsat_ajouter_implication(m, l1, l2);
    } else if (g == "cardinalite") {
      const auto &elems = c.at("elements").arr;
      std::vector<int> lits;
      for (const auto &e : elems) {
        int l = construire_cond(m, e);
        if (l >= 0) lits.push_back(l);
      }
      int64_t lb = c.at("basse").type == JVal::NUL ? 0 : c.at("basse").as_i64();
      int64_t ub = c.at("haute").type == JVal::NUL ? (int64_t)lits.size() : c.at("haute").as_i64();
      ho_cpsat_ajouter_cardinalite(m, (int)lits.size(), lits.data(), lb, ub);
    }
  }
  if (req.has("objectif") && req.at("objectif").type == JVal::OBJ) {
    const auto &o = req.at("objectif");
    std::string sens_s = o.at("sens").as_str();
    int sens = sens_s == "maximiser" ? -1 : sens_s == "minimiser" ? 1 : 0;
    const auto &iv = o.at("indices").arr;
    const auto &cv = o.at("coeffs").arr;
    std::vector<int> vars(iv.size());
    std::vector<int64_t> coeffs(cv.size());
    for (size_t i = 0; i < iv.size(); i++) vars[i] = (int)iv[i].as_i64();
    for (size_t i = 0; i < cv.size(); i++) coeffs[i] = cv[i].as_i64();
    ho_cpsat_objectif(m, sens, (int)vars.size(), vars.data(), coeffs.data(), o.at("constante").as_i64(), o.at("echelle").as_f64(1.0));
  }

  HOCpResultat res = ho_cpsat_resoudre(m, req.at("delai").as_f64(30.0), req.at("deterministe").as_bool(true) ? 1 : 0);
  ho_cpsat_detruire(m);

  if (res.statut == HO_OR_ERREUR) {
    out << "{\\"erreur\\":" << json_str(res.erreur) << "}\\n";
    ho_cpsat_liberer_resultat(&res);
    return;
  }
  out << "{\\"statut\\":" << json_str(ho_or_libelle_statut(res.statut))
      << ",\\"objectif\\":" << (res.a_objectif ? json_num(res.objectif) : "null")
      << ",\\"ecart\\":" << json_num(res.ecart)
      << ",\\"duree\\":" << json_num(res.duree)
      << ",\\"valeurs\\":";
  if (!res.a_solution) {
    out << "null";
  } else {
    out << "[";
    for (int i = 0; i < res.nb_variables; i++) {
      if (i > 0) out << ",";
      out << res.valeurs[i];
    }
    out << "]";
  }
  out << "}\\n";
  ho_cpsat_liberer_resultat(&res);
}

void executer_tournees(const JVal &req, std::ostream &out) {
  HOTourneesSpec spec;
  std::memset(&spec, 0, sizeof(spec));
  spec.nb_noeuds = (int)req.at("nbNoeuds").as_i64();
  spec.depot = (int)req.at("depot").as_i64();
  spec.nb_vehicules = (int)req.at("nbVehicules").as_i64();
  spec.echelle_distance = req.at("echelleDistance").as_f64(1.0);
  spec.echelle_duree = req.at("echelleDuree").as_f64(spec.echelle_distance);
  spec.duree_service = req.at("dureeService").as_i64(0);
  spec.sans_retour_au_depot = req.at("sansRetour").as_bool(false) ? 1 : 0;
  spec.cout_fixe_vehicule = req.at("coutFixe").as_i64(0);
  spec.delai_secondes = req.at("delai").as_f64(30.0);
  spec.deterministe = req.at("deterministe").as_bool(true) ? 1 : 0;

  std::vector<int64_t> distances, durees, demandes, capacites, fdeb, ffin;
  for (const auto &x : req.at("distances").arr) distances.push_back(x.as_i64());
  spec.distances = distances.data();
  if (req.has("durees") && req.at("durees").type == JVal::ARR) {
    for (const auto &x : req.at("durees").arr) durees.push_back(x.as_i64());
    spec.durees = durees.data();
  }
  if (req.has("demandes") && req.at("demandes").type == JVal::ARR && req.has("capacites") && req.at("capacites").type == JVal::ARR) {
    for (const auto &x : req.at("demandes").arr) demandes.push_back(x.as_i64());
    for (const auto &x : req.at("capacites").arr) capacites.push_back(x.as_i64());
    spec.demandes = demandes.data();
    spec.capacites = capacites.data();
  }
  if (req.has("fenetresDebut") && req.at("fenetresDebut").type == JVal::ARR && req.has("fenetresFin") && req.at("fenetresFin").type == JVal::ARR) {
    for (const auto &x : req.at("fenetresDebut").arr) fdeb.push_back(x.as_i64());
    for (const auto &x : req.at("fenetresFin").arr) ffin.push_back(x.as_i64());
    spec.a_fenetres = 1;
    spec.fenetre_debut = fdeb.data();
    spec.fenetre_fin = ffin.data();
  }

  {
    /* Les tableaux doivent avoir exactement la taille annoncée : l'enveloppe les lit sans connaître leur longueur. */
    const int64_t nn = req.at("nbNoeuds").as_i64();
    const int64_t nv = req.at("nbVehicules").as_i64();
    const bool coherent = nn > 0 && nn <= 2000 && nv > 0 && (int64_t)distances.size() == nn * nn &&
      (!spec.durees || (int64_t)durees.size() == nn * nn) &&
      (!spec.demandes || ((int64_t)demandes.size() == nn && (int64_t)capacites.size() == nv)) &&
      (!spec.a_fenetres || ((int64_t)fdeb.size() == nn && (int64_t)ffin.size() == nn));
    if (!coherent) {
      out << "{\\"erreur\\":\\"tournees : la matrice ou une liste n'a pas la taille annoncee.\\"}\\n";
      return;
    }
  }
  HOTourneesResultat res = ho_tournees_resoudre(&spec);
  if (res.statut == HO_OR_ERREUR) {
    out << "{\\"erreur\\":" << json_str(res.erreur) << "}\\n";
    ho_tournees_liberer(&res);
    return;
  }
  out << "{\\"statut\\":" << json_str(ho_tournees_libelle_statut(res.statut))
      << ",\\"distance_totale\\":" << json_num(res.distance_totale)
      << ",\\"duree\\":" << json_num(res.duree)
      << ",\\"tournees\\":[";
  for (int i = 0; i < res.nb_tournees; i++) {
    if (i > 0) out << ",";
    const auto &tr = res.tournees[i];
    out << "{\\"vehicule\\":" << tr.vehicule
        << ",\\"distance\\":" << json_num(tr.distance)
        << ",\\"charge\\":" << tr.charge
        << ",\\"indices\\":[";
    for (int k = 0; k < tr.nb_etapes; k++) {
      if (k > 0) out << ",";
      out << tr.indices[k];
    }
    out << "],\\"horaires\\":[";
    if (tr.horaires) {
      for (int k = 0; k < tr.nb_etapes; k++) {
        if (k > 0) out << ",";
        out << json_num(tr.horaires[k]);
      }
    }
    out << "]}";
  }
  out << "]}\\n";
  ho_tournees_liberer(&res);
}

void executer_edt(const JVal &req, std::ostream &out) {
  HOEdtSpec spec;
  std::memset(&spec, 0, sizeof(spec));
  spec.nb_taches = (int)req.at("nbTaches").as_i64();
  spec.horizon = req.at("horizon").as_i64();
  spec.nb_ressources = (int)req.at("nbRessources").as_i64();
  spec.delai_secondes = req.at("delai").as_f64(30.0);
  spec.deterministe = req.at("deterministe").as_bool(true) ? 1 : 0;
  std::string obj_s = req.at("objectif").as_str("duree");
  spec.objectif = obj_s == "retards" ? HO_EDT_MIN_RETARDS : obj_s == "aucun" ? HO_EDT_AUCUN : HO_EDT_MIN_DUREE_TOTALE;

  std::vector<int64_t> durees, debut_min, fin_max, ind_deb, ind_fin;
  std::vector<int> ressources, ord_av, ord_ap, ind_res;
  for (const auto &x : req.at("durees").arr) durees.push_back(x.as_i64());
  for (const auto &x : req.at("ressources").arr) ressources.push_back((int)x.as_i64());
  spec.durees = durees.data();
  spec.ressources = ressources.data();
  if (req.has("debutMin") && req.at("debutMin").type == JVal::ARR) {
    for (const auto &x : req.at("debutMin").arr) debut_min.push_back(x.as_i64());
    spec.debut_min = debut_min.data();
  }
  if (req.has("finMax") && req.at("finMax").type == JVal::ARR) {
    for (const auto &x : req.at("finMax").arr) fin_max.push_back(x.as_i64());
    spec.fin_max = fin_max.data();
  }
  for (const auto &p : req.at("ordres").arr) {
    ord_av.push_back((int)p.at("avant").as_i64());
    ord_ap.push_back((int)p.at("apres").as_i64());
  }
  spec.nb_ordres = (int)ord_av.size();
  spec.ordre_avant = ord_av.data();
  spec.ordre_apres = ord_ap.data();

  for (const auto &ind : req.at("indispos").arr) {
    ind_res.push_back((int)ind.at("ressource").as_i64());
    ind_deb.push_back(ind.at("debut").as_i64());
    ind_fin.push_back(ind.at("fin").as_i64());
  }
  spec.nb_indispos = (int)ind_res.size();
  spec.indispo_ressource = ind_res.data();
  spec.indispo_debut = ind_deb.data();
  spec.indispo_fin = ind_fin.data();

  {
    /* Les tableaux par tâche doivent avoir exactement nbTaches éléments : l'enveloppe les lit sans connaître leur longueur. */
    const int64_t nt = req.at("nbTaches").as_i64();
    const bool coherent = nt >= 0 && nt <= 10000 && (int64_t)durees.size() == nt && (int64_t)ressources.size() == nt &&
      (!spec.debut_min || (int64_t)debut_min.size() == nt) && (!spec.fin_max || (int64_t)fin_max.size() == nt);
    if (!coherent) {
      out << "{\\"erreur\\":\\"emploi du temps : une liste par tache n'a pas nbTaches elements.\\"}\\n";
      return;
    }
  }
  HOEdtResultat res = ho_edt_resoudre(&spec);
  if (res.statut == HO_OR_ERREUR) {
    out << "{\\"erreur\\":" << json_str(res.erreur) << "}\\n";
    ho_edt_liberer(&res);
    return;
  }
  out << "{\\"statut\\":" << json_str(ho_or_libelle_statut(res.statut))
      << ",\\"duree_totale\\":" << res.duree_totale
      << ",\\"retard_total\\":" << res.retard_total
      << ",\\"duree\\":" << json_num(res.duree)
      << ",\\"debuts\\":";
  if (!res.a_solution) {
    out << "null,\\"fins\\":null";
  } else {
    out << "[";
    for (int i = 0; i < res.nb_taches; i++) { if (i > 0) out << ","; out << res.debuts[i]; }
    out << "],\\"fins\\":[";
    for (int i = 0; i < res.nb_taches; i++) { if (i > 0) out << ","; out << res.fins[i]; }
    out << "]";
  }
  out << "}\\n";
  ho_edt_liberer(&res);
}

std::string executer_requete_json(const std::string &input) {
  std::ostringstream out;
  try {
    JParser parser(input);
    JVal req = parser.parse();
    std::string genre = req.at("genre").as_str();
    if (genre == "version") {
      out << "{\\"version\\":" << json_str(ho_version_ortools()) << "}\\n";
    } else if (genre == "cpsat") {
      executer_cpsat(req, out);
    } else if (genre == "tournees") {
      executer_tournees(req, out);
    } else if (genre == "edt") {
      executer_edt(req, out);
    } else {
      out << "{\\"erreur\\":\\"genre de requete OR-Tools inconnu.\\"}\\n";
    }
  } catch (const std::exception &e) {
    out << "{\\"erreur\\":" << json_str(e.what()) << "}\\n";
  }
  return out.str();
}

}  // namespace

extern "C" {

HUMALIS_ORTOOLS_API char *ho_ortools_executer_json(const char *requete_json) {
  std::string rep = executer_requete_json(requete_json ? std::string(requete_json) : std::string());
  char *buf = static_cast<char *>(std::malloc(rep.size() + 1));
  if (!buf) return nullptr;
  std::memcpy(buf, rep.data(), rep.size() + 1);
  return buf;
}

HUMALIS_ORTOOLS_API void ho_ortools_liberer_texte(char *texte) {
  std::free(texte);
}

}  // extern "C"

#ifndef HUMALIS_ORTOOLS_SANS_MAIN
int main() {
  std::ostringstream ss;
  ss << std::cin.rdbuf();
  std::cout << executer_requete_json(ss.str());
  return 0;
}
#endif
`;
