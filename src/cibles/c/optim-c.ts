/**
 * Optimisation mathématique (Zone 6, étape O1) pour la cible C natif (--cible programme --natif) :
 * génère le code C11 appelant notre enveloppe mince `humalis-optim.h` (liée à `libhighs.a`, HiGHS 1.16.1 MIT).
 */
import type { ConditionOptimRI, ContrainteOptimRI, ExprLineaireRI, ValeurFichierModeleRI, ValeurOptimRI } from '../../ri/optim.js';
import type { Valeur } from '../../ri/types.js';
import { camel } from '../web/noms.js';
import { chaineC } from './noms.js';

export interface OutilsOptimC {
  x: (v: Valeur) => string;
  statique: (declaration: string) => void;
  numero: () => number;
  capturesDisponibles: () => string[];
  exprCapture: (nom: string) => string;
  avecPortee: <T>(noms: Map<string, string>, fn: () => T) => T;
}

/** Aides C communes à HiGHS et OR-Tools (incluses dès qu'un moteur d'optimisation est employé). */
export const C_OPTIM_COMMUN_AIDES = `
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
  int *idx;
  double *val;
  int n;
  int cap;
} HOptimTermes;

static H_PEUT_SERVIR void ho_termes_ajouter(HOptimTermes *t, int col, double coeff) {
  if (coeff == 0.0) return;
  if (isnan(coeff) || isinf(coeff)) h_erreur("coefficient invalide dans « optimiser : ».");
  if (t->n >= t->cap) {
    int ncap = t->cap ? t->cap * 2 : 16;
    int *ni = (int *)realloc(t->idx, (size_t)ncap * sizeof(int));
    double *nv = (double *)realloc(t->val, (size_t)ncap * sizeof(double));
    if (!ni || !nv) {
      free(ni ? ni : t->idx);
      free(nv ? nv : t->val);
      h_erreur("memoire insuffisante dans « optimiser : ».");
    }
    t->idx = ni;
    t->val = nv;
    t->cap = ncap;
  }
  t->idx[t->n] = col;
  t->val[t->n] = coeff;
  t->n++;
}

static H_PEUT_SERVIR void ho_termes_liberer(HOptimTermes *t) {
  free(t->idx);
  free(t->val);
  t->idx = NULL;
  t->val = NULL;
  t->n = 0;
  t->cap = 0;
}

static H_PEUT_SERVIR const HListe *ho_exiger_liste(HValeur v, const char *quoi, int ligne) {
  h_ligne = ligne;
  if (v.genre != H_LISTE || !v.v.o) h_erreur("« %s » attend une liste.", quoi);
  return (const HListe *)v.v.o;
}

static H_PEUT_SERVIR int ho_indice_liste(const HListe *liste, HValeur cible, const HListe *rang_liste, int rang_idx, const char *nom, int ligne) {
  h_ligne = ligne;
  if (rang_liste && rang_liste == liste && rang_idx >= 0 && (size_t)rang_idx < liste->nombre) {
    return rang_idx;
  }
  for (size_t i = 0; i < liste->nombre; i++) {
    if (h_egal(liste->elements[i], cible)) return (int)i;
  }
  h_erreur("element introuvable dans l'index de la decision « %s ».", nom);
  return 0;
}

static H_PEUT_SERVIR double ho_echelle_entiere(const double *vals, int n, double extra) {
  double ech = 1.0;
  for (int k = 0; k <= 6; k++) {
    int ok = 1;
    double pe = extra * ech;
    if (isfinite(extra) && fabs(pe - round(pe)) > 1e-6) ok = 0;
    for (int i = 0; ok && i < n; i++) {
      double pv = vals[i] * ech;
      if (isfinite(vals[i]) && fabs(pv - round(pv)) > 1e-6) ok = 0;
    }
    if (ok) return ech;
    ech *= 10.0;
  }
  return 1000000.0;
}
`;

/** Aides C pour HiGHS (incluses uniquement quand le programme emploie HiGHS). */
export const C_OPTIM_HIGHS_AIDES = `
#include "humalis-optim.h"

static H_PEUT_SERVIR HValeur ho_val_decision(double v, HOVarType t) {
  if (t == HO_VAR_BOOLEENNE) return h_booleen(v >= 0.5);
  if (t == HO_VAR_ENTIERE) return h_entier((int64_t)llround(v));
  return h_nombre(v);
}

static H_PEUT_SERVIR HValeur h_optim_fichier_modele(const char *chemin, double delai, int ligne) {
  h_ligne = ligne;
  if (isnan(delai) || isinf(delai) || delai <= 0.0) {
    h_erreur("le delai de « en au plus ... secondes » doit etre strictement superieur a 0.");
  }
  HOResultat res = ho_resoudre_fichier_modele(chemin, delai, 0, 1);
  if (res.statut == HO_STATUT_ERREUR) {
    char msg[512];
    snprintf(msg, sizeof(msg), "%s", res.erreur);
    ho_liberer_resultat(&res);
    h_erreur("%s", msg);
  }
  HValeur sol = h_dictionnaire_vide();
  if (res.a_solution && res.valeurs && res.noms) {
    for (int i = 0; i < res.nb_variables; i++) {
      const char *nom = res.noms[i] ? res.noms[i] : "";
      h_changer_cle(&sol, h_texte_n(nom, strlen(nom)), h_nombre(res.valeurs[i]));
    }
  }
  const char *lib = ho_libelle_statut(res.statut);
  HValeur obj = res.a_objectif ? h_nombre(res.objectif) : H_RIEN_V;
  double ecart = res.ecart;
  double duree = res.duree;
  ho_liberer_resultat(&res);
  return h_fiche(5, (HChamp[]){
    { "statut", h_texte(lib) },
    { "objectif", obj },
    { "ecart", h_nombre(ecart) },
    { "duree", h_nombre(duree) },
    { "solution", sol },
  });
}
`;

/** Aides C pour OR-Tools (incluses uniquement quand le programme emploie OR-Tools). */
export const C_OPTIM_ORTOOLS_AIDES = `
#include "humalis-ortools.h"
#include <limits.h>

static H_PEUT_SERVIR HValeur ho_val_cpsat(int64_t v, int est_booleen) {
  return est_booleen ? h_booleen(v != 0) : h_entier(v);
}

typedef struct {
  int *offsets;
  int *vars;
  int64_t *coeffs;
  int64_t *constantes;
  int nb_exprs;
  int cap_exprs;
  int nb_termes;
  int cap_termes;
} HOptimTd;

static H_PEUT_SERVIR void ho_td_init(HOptimTd *td) {
  memset(td, 0, sizeof(*td));
  td->cap_exprs = 16;
  td->offsets = (int *)malloc((size_t)(td->cap_exprs + 1) * sizeof(int));
  td->constantes = (int64_t *)malloc((size_t)td->cap_exprs * sizeof(int64_t));
  if (!td->offsets || !td->constantes) h_erreur("memoire insuffisante dans « tous differents ».");
  td->offsets[0] = 0;
}

static H_PEUT_SERVIR void ho_td_ajouter(HOptimTd *td, const HOptimTermes *t, double constante) {
  double ech = ho_echelle_entiere(t->val, t->n, constante);
  if (td->nb_exprs >= td->cap_exprs) {
    int nc = td->cap_exprs * 2;
    int *no = (int *)realloc(td->offsets, (size_t)(nc + 1) * sizeof(int));
    int64_t *nk = (int64_t *)realloc(td->constantes, (size_t)nc * sizeof(int64_t));
    if (!no || !nk) h_erreur("memoire insuffisante dans « tous differents ».");
    td->offsets = no;
    td->constantes = nk;
    td->cap_exprs = nc;
  }
  if (td->nb_termes + t->n > td->cap_termes) {
    int nt = td->cap_termes ? td->cap_termes * 2 : 32;
    while (nt < td->nb_termes + t->n) nt *= 2;
    int *nv = (int *)realloc(td->vars, (size_t)nt * sizeof(int));
    int64_t *nc = (int64_t *)realloc(td->coeffs, (size_t)nt * sizeof(int64_t));
    if (!nv || !nc) h_erreur("memoire insuffisante dans « tous differents ».");
    td->vars = nv;
    td->coeffs = nc;
    td->cap_termes = nt;
  }
  for (int i = 0; i < t->n; i++) {
    td->vars[td->nb_termes] = t->idx[i];
    td->coeffs[td->nb_termes] = (int64_t)llround(t->val[i] * ech);
    td->nb_termes++;
  }
  td->constantes[td->nb_exprs] = (int64_t)llround(constante * ech);
  td->nb_exprs++;
  td->offsets[td->nb_exprs] = td->nb_termes;
}

static H_PEUT_SERVIR void ho_td_liberer(HOptimTd *td) {
  free(td->offsets);
  free(td->vars);
  free(td->coeffs);
  free(td->constantes);
  memset(td, 0, sizeof(*td));
}

static H_PEUT_SERVIR int ho_cpsat_ajouter_lin_double(HOCpSat *m, const HOptimTermes *t, const char *op, double rhs) {
  double ech = ho_echelle_entiere(t->val, t->n, rhs);
  int64_t *ci = t->n > 0 ? (int64_t *)malloc((size_t)t->n * sizeof(int64_t)) : NULL;
  if (t->n > 0 && !ci) return -1;
  for (int i = 0; i < t->n; i++) ci[i] = (int64_t)llround(t->val[i] * ech);
  int64_t r = (int64_t)llround(rhs * ech);
  int64_t lb = (op[0] == '<') ? INT64_MIN : r;
  int64_t ub = (op[0] == '>') ? INT64_MAX : r;
  int rc = ho_cpsat_ajouter_lineaire(m, t->n, t->idx, ci, lb, ub);
  free(ci);
  return rc;
}

static H_PEUT_SERVIR int ho_cpsat_lit_comp_double(HOCpSat *m, const HOptimTermes *t, HOCpOp op, double rhs) {
  double ech = ho_echelle_entiere(t->val, t->n, rhs);
  int64_t *ci = t->n > 0 ? (int64_t *)malloc((size_t)t->n * sizeof(int64_t)) : NULL;
  if (t->n > 0 && !ci) return -1;
  for (int i = 0; i < t->n; i++) ci[i] = (int64_t)llround(t->val[i] * ech);
  int64_t r = (int64_t)llround(rhs * ech);
  int lit = ho_cpsat_lit_comparaison(m, t->n, t->idx, ci, r, op);
  free(ci);
  return lit;
}

static H_PEUT_SERVIR int ho_cpsat_obj_double(HOCpSat *m, int sens, const HOptimTermes *t, double constante) {
  double ech = ho_echelle_entiere(t->val, t->n, constante);
  int64_t *ci = t->n > 0 ? (int64_t *)malloc((size_t)t->n * sizeof(int64_t)) : NULL;
  if (t->n > 0 && !ci) return -1;
  for (int i = 0; i < t->n; i++) ci[i] = (int64_t)llround(t->val[i] * ech);
  int64_t c = (int64_t)llround(constante * ech);
  int rc = ho_cpsat_objectif(m, sens, t->n, t->idx, ci, c, ech);
  free(ci);
  return rc;
}
`;

/** Rétrocompatibilité interne : toutes les aides HiGHS. */
export const C_OPTIM_AIDES = C_OPTIM_COMMUN_AIDES + C_OPTIM_HIGHS_AIDES;

function collecterVariablesLibres(noeud: unknown, locaux: ReadonlySet<string>, trouves: Set<string>): void {
  if (!noeud || typeof noeud !== 'object') return;
  if (Array.isArray(noeud)) {
    for (const el of noeud) collecterVariablesLibres(el, locaux, trouves);
    return;
  }
  const o = noeud as Record<string, unknown>;
  if (o.type === 'variable' && typeof o.nom === 'string') {
    if (!locaux.has(o.nom)) trouves.add(o.nom);
    return;
  }
  if (o.genre === 'sommeBoucle' || o.genre === 'boucle' || (o.genre === 'tousDifferents' && typeof o.variable === 'string')) {
    if (o.liste) collecterVariablesLibres(o.liste, locaux, trouves);
    if (o.debut) collecterVariablesLibres(o.debut, locaux, trouves);
    if (o.fin) collecterVariablesLibres(o.fin, locaux, trouves);
    const sous = new Set(locaux);
    if (typeof o.variable === 'string') sous.add(o.variable);
    collecterVariablesLibres(o.corps, sous, trouves);
    return;
  }
  if (o.type === 'optimiser') {
    const decs = o.decisions as ValeurOptimRI['decisions'];
    for (const d of decs) {
      if (d.index1) collecterVariablesLibres(d.index1.liste, locaux, trouves);
      if (d.index2) collecterVariablesLibres(d.index2.liste, locaux, trouves);
      const sous = new Set(locaux);
      if (d.index1) sous.add(d.index1.variable);
      if (d.index2) sous.add(d.index2.variable);
      if (d.min) collecterVariablesLibres(d.min, sous, trouves);
      if (d.max) collecterVariablesLibres(d.max, sous, trouves);
    }
    if (o.objectif) collecterVariablesLibres((o.objectif as NonNullable<ValeurOptimRI['objectif']>).expression, locaux, trouves);
    collecterVariablesLibres(o.contraintes, locaux, trouves);
    if (o.delai) collecterVariablesLibres(o.delai, locaux, trouves);
    return;
  }
  for (const v of Object.values(o)) collecterVariablesLibres(v, locaux, trouves);
}

interface InfoDecC {
  id: number;
  nom: string;
  champ: string;
  arite: 0 | 1 | 2;
  typeC: 'HO_VAR_CONTINUE' | 'HO_VAR_ENTIERE' | 'HO_VAR_BOOLEENNE';
}

/** Traduit `resoudre fichier modele "…"` en appel C. */
export function fichierModeleC(valeur: ValeurFichierModeleRI, x: (v: Valeur) => string): string {
  const delai = valeur.delai ? `h_en_double(${x(valeur.delai)})` : '30.0';
  return `h_optim_fichier_modele(${chaineC(valeur.chemin)}, ${delai}, ${valeur.ligne})`;
}

/** Traduit un bloc `optimiser :` en une fonction C statique `h_optim_<n>(...)` + son appel. */
export function optimiserC(valeur: ValeurOptimRI, outils: OutilsOptimC): string {
  if (valeur.moteur === 'cpsat') {
    return optimiserCpSatC(valeur, outils);
  }
  const id = outils.numero();
  const fnNom = `h_optim_${id}`;
  const disponibles = new Set(outils.capturesDisponibles());
  const libres = new Set<string>();
  collecterVariablesLibres(valeur, new Set(), libres);
  const captures = [...libres].filter((nom) => disponibles.has(nom));

  const portee = new Map<string, string>();
  captures.forEach((nom, i) => portee.set(nom, `__cap_${i}`));

  let seq = 0;
  const tmp = (p: string) => `__o_${p}_${++seq}`;

  const decInfos = new Map<string, InfoDecC>();
  valeur.decisions.forEach((d, idx) => {
    decInfos.set(d.nom, {
      id: idx,
      nom: d.nom,
      champ: camel(d.nom),
      arite: d.index2 ? 2 : d.index1 ? 1 : 0,
      typeC: d.sorte === 'booleen' ? 'HO_VAR_BOOLEENNE' : d.sorte === 'entier' ? 'HO_VAR_ENTIERE' : 'HO_VAR_CONTINUE',
    });
  });

  const lignes: string[] = [];

  const emettreExpr = (
    expr: ExprLineaireRI,
    echelle: string,
    mode: { genre: 'objectif' } | { genre: 'contrainte'; termesVar: string },
    constVar: string,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): void => {
    switch (expr.genre) {
      case 'constante': {
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.valeur));
        lignes.push(`  ${constVar} += (${echelle}) * h_en_double(${valCode});`);
        return;
      }
      case 'decision': {
        const info = decInfos.get(expr.nom)!;
        const colVar = tmp('col');
        if (info.arite === 0) {
          lignes.push(`  int ${colVar} = __deb_${info.id};`);
        } else if (info.arite === 1) {
          const v1 = outils.avecPortee(porteeCourante, () => outils.x(expr.index1!));
          const r1 = expr.index1?.type === 'variable' ? rangs.get(expr.index1.nom) : undefined;
          lignes.push(`  int ${colVar} = __deb_${info.id} + ho_indice_liste(__l1_${info.id}, ${v1}, ${r1 ? r1.listeVar : 'NULL'}, ${r1 ? r1.idxVar : '-1'}, ${chaineC(info.nom)}, ${expr.ligne});`);
        } else {
          const v1 = outils.avecPortee(porteeCourante, () => outils.x(expr.index1!));
          const v2 = outils.avecPortee(porteeCourante, () => outils.x(expr.index2!));
          const r1 = expr.index1?.type === 'variable' ? rangs.get(expr.index1.nom) : undefined;
          const r2 = expr.index2?.type === 'variable' ? rangs.get(expr.index2.nom) : undefined;
          const i1 = tmp('i1');
          const i2 = tmp('i2');
          lignes.push(`  int ${i1} = ho_indice_liste(__l1_${info.id}, ${v1}, ${r1 ? r1.listeVar : 'NULL'}, ${r1 ? r1.idxVar : '-1'}, ${chaineC(info.nom)}, ${expr.ligne});`);
          lignes.push(`  int ${i2} = ho_indice_liste(__l2_${info.id}, ${v2}, ${r2 ? r2.listeVar : 'NULL'}, ${r2 ? r2.idxVar : '-1'}, ${chaineC(info.nom)}, ${expr.ligne});`);
          lignes.push(`  int ${colVar} = __deb_${info.id} + ${i1} * (int)__l2_${info.id}->nombre + ${i2};`);
        }
        if (mode.genre === 'objectif') {
          lignes.push(`  if (ho_ajouter_cout(__m, ${colVar}, ${echelle}) != 0) { ho_detruire(__m); h_erreur("impossible d'ajouter un cout d'objectif."); }`);
        } else {
          lignes.push(`  ho_termes_ajouter(&${mode.termesVar}, ${colVar}, ${echelle});`);
        }
        return;
      }
      case 'oppose':
        emettreExpr(expr.valeur, `-(${echelle})`, mode, constVar, rangs, porteeCourante);
        return;
      case 'somme':
        emettreExpr(expr.gauche, echelle, mode, constVar, rangs, porteeCourante);
        emettreExpr(expr.droite, expr.operateur === '+' ? echelle : `-(${echelle})`, mode, constVar, rangs, porteeCourante);
        return;
      case 'echelle': {
        const f = tmp('f');
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.facteur));
        lignes.push(`  { double ${f} = (${echelle}) * h_en_double(${valCode}); if (${f} != 0.0) {`);
        emettreExpr(expr.cible, f, mode, constVar, rangs, porteeCourante);
        lignes.push(`  } }`);
        return;
      }
      case 'division': {
        const div = tmp('div');
        const f = tmp('f');
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.diviseur));
        lignes.push(`  { double ${div} = h_en_double(${valCode}); if (${div} == 0.0) { ${mode.genre === 'contrainte' ? `ho_termes_liberer(&${mode.termesVar}); ` : ''}ho_detruire(__m); h_ligne = ${expr.ligne}; h_erreur("division par zero dans « optimiser : »."); } double ${f} = (${echelle}) / ${div}; if (${f} != 0.0) {`);
        emettreExpr(expr.cible, f, mode, constVar, rangs, porteeCourante);
        lignes.push(`  } }`);
        return;
      }
      case 'sommeBoucle': {
        const cVar = tmp('v');
        const sousPortee = new Map(porteeCourante);
        sousPortee.set(expr.variable, cVar);
        if (expr.liste) {
          const lCode = outils.avecPortee(porteeCourante, () => outils.x(expr.liste!));
          const lVar = tmp('sl');
          const iVar = tmp('si');
          const sousRangs = new Map(rangs);
          sousRangs.set(expr.variable, { listeVar: lVar, idxVar: iVar });
          lignes.push(`  { const HListe *${lVar} = ho_exiger_liste(${lCode}, "somme pour chaque", ${expr.ligne});`);
          lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
          emettreExpr(expr.corps, echelle, mode, constVar, sousRangs, sousPortee);
          lignes.push(`    } }`);
        } else {
          const dCode = outils.avecPortee(porteeCourante, () => outils.x(expr.debut!));
          const fCode = outils.avecPortee(porteeCourante, () => outils.x(expr.fin!));
          const deb = tmp('deb');
          const fin = tmp('fin');
          const iVar = tmp('si');
          const sousRangs = new Map(rangs);
          sousRangs.delete(expr.variable);
          lignes.push(`  { int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
          lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
          emettreExpr(expr.corps, echelle, mode, constVar, sousRangs, sousPortee);
          lignes.push(`    } }`);
        }
        return;
      }
    }
  };

  const emettreContrainte = (
    c: ContrainteOptimRI,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): void => {
    if (c.genre === 'boucle') {
      const cVar = tmp('bv');
      const sousPortee = new Map(porteeCourante);
      sousPortee.set(c.variable, cVar);
      if (c.liste) {
        const lCode = outils.avecPortee(porteeCourante, () => outils.x(c.liste!));
        const lVar = tmp('bl');
        const iVar = tmp('bi');
        const sousRangs = new Map(rangs);
        sousRangs.set(c.variable, { listeVar: lVar, idxVar: iVar });
        lignes.push(`  { const HListe *${lVar} = ho_exiger_liste(${lCode}, "pour chaque", ${c.ligne});`);
        lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
        lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
        for (const s of c.corps) emettreContrainte(s, sousRangs, sousPortee);
        lignes.push(`    } }`);
      } else {
        const dCode = outils.avecPortee(porteeCourante, () => outils.x(c.debut!));
        const fCode = outils.avecPortee(porteeCourante, () => outils.x(c.fin!));
        const deb = tmp('bdeb');
        const fin = tmp('bfin');
        const iVar = tmp('bi');
        const sousRangs = new Map(rangs);
        sousRangs.delete(c.variable);
        lignes.push(`  { int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
        lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
        lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
        for (const s of c.corps) emettreContrainte(s, sousRangs, sousPortee);
        lignes.push(`    } }`);
      }
      return;
    }
    if (c.genre !== 'lineaire') return;
    const tVar = tmp('t');
    const kVar = tmp('k');
    lignes.push(`  { HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
    emettreExpr(c.gauche, '1.0', { genre: 'contrainte', termesVar: tVar }, kVar, rangs, porteeCourante);
    emettreExpr(c.droite, '-1.0', { genre: 'contrainte', termesVar: tVar }, kVar, rangs, porteeCourante);
    const lb = c.operateur === '<=' ? '-INFINITY' : `-${kVar}`;
    const ub = c.operateur === '>=' ? 'INFINITY' : `-${kVar}`;
    lignes.push(`    if (ho_ajouter_contrainte(__m, ${tVar}.n, ${tVar}.idx, ${tVar}.val, ${lb}, ${ub}) != 0) { ho_termes_liberer(&${tVar}); ho_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une contrainte dans « optimiser : »."); }`);
    lignes.push(`    ho_termes_liberer(&${tVar}); }`);
  };

  // Corps de la fonction C statique.
  const params = captures.length ? captures.map((_, i) => `HValeur __cap_${i}`).join(', ') : 'void';
  lignes.push(`static HValeur ${fnNom}(${params}) {`);
  lignes.push(`  h_ligne = ${valeur.ligne};`);
  lignes.push(`  HOModele *__m = ho_creer();`);
  lignes.push(`  if (!__m) h_erreur("impossible d'initialiser HiGHS.");`);

  // 1. Déclaration des variables.
  valeur.decisions.forEach((d, idx) => {
    const info = decInfos.get(d.nom)!;
    const minExpr = (p: Map<string, string>) => (d.min ? `h_en_double(${outils.avecPortee(p, () => outils.x(d.min!))})` : (d.sorte === 'booleen' ? '0.0' : '-INFINITY'));
    const maxExpr = (p: Map<string, string>) => (d.max ? `h_en_double(${outils.avecPortee(p, () => outils.x(d.max!))})` : (d.sorte === 'booleen' ? '1.0' : 'INFINITY'));

    if (info.arite === 0) {
      lignes.push(`  double __lb_${idx} = ${minExpr(portee)}; double __ub_${idx} = ${maxExpr(portee)};`);
      lignes.push(`  if (__lb_${idx} > __ub_${idx}) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`  int __deb_${idx} = ho_ajouter_variable(__m, __lb_${idx}, __ub_${idx}, 0.0, ${info.typeC});`);
      lignes.push(`  if (__deb_${idx} < 0) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
    } else if (info.arite === 1) {
      const l1Code = outils.avecPortee(portee, () => outils.x(d.index1!.liste));
      const v1C = `__dv1_${idx}`;
      const sousP = new Map(portee);
      sousP.set(d.index1!.variable, v1C);
      lignes.push(`  const HListe *__l1_${idx} = ho_exiger_liste(${l1Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  int __deb_${idx} = -1;`);
      lignes.push(`  for (size_t __i_${idx} = 0; __i_${idx} < __l1_${idx}->nombre; __i_${idx}++) {`);
      lignes.push(`    HValeur ${v1C} = __l1_${idx}->elements[__i_${idx}]; (void)${v1C};`);
      lignes.push(`    double __lb = ${minExpr(sousP)}; double __ub = ${maxExpr(sousP)};`);
      lignes.push(`    if (__lb > __ub) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`    int __c = ho_ajouter_variable(__m, __lb, __ub, 0.0, ${info.typeC});`);
      lignes.push(`    if (__c < 0) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
      lignes.push(`    if (__i_${idx} == 0) __deb_${idx} = __c;`);
      lignes.push(`  }`);
    } else {
      const l1Code = outils.avecPortee(portee, () => outils.x(d.index1!.liste));
      const l2Code = outils.avecPortee(portee, () => outils.x(d.index2!.liste));
      const v1C = `__dv1_${idx}`;
      const v2C = `__dv2_${idx}`;
      const sousP = new Map(portee);
      sousP.set(d.index1!.variable, v1C);
      sousP.set(d.index2!.variable, v2C);
      lignes.push(`  const HListe *__l1_${idx} = ho_exiger_liste(${l1Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  const HListe *__l2_${idx} = ho_exiger_liste(${l2Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  int __deb_${idx} = -1;`);
      lignes.push(`  for (size_t __i_${idx} = 0; __i_${idx} < __l1_${idx}->nombre; __i_${idx}++) {`);
      lignes.push(`    HValeur ${v1C} = __l1_${idx}->elements[__i_${idx}]; (void)${v1C};`);
      lignes.push(`    for (size_t __j_${idx} = 0; __j_${idx} < __l2_${idx}->nombre; __j_${idx}++) {`);
      lignes.push(`      HValeur ${v2C} = __l2_${idx}->elements[__j_${idx}]; (void)${v2C};`);
      lignes.push(`      double __lb = ${minExpr(sousP)}; double __ub = ${maxExpr(sousP)};`);
      lignes.push(`      if (__lb > __ub) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`      int __c = ho_ajouter_variable(__m, __lb, __ub, 0.0, ${info.typeC});`);
      lignes.push(`      if (__c < 0) { ho_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
      lignes.push(`      if (__i_${idx} == 0 && __j_${idx} == 0) __deb_${idx} = __c;`);
      lignes.push(`    }`);
      lignes.push(`  }`);
    }
  });

  // 2. Objectif.
  const rangsVides = new Map<string, { listeVar: string; idxVar: string }>();
  if (valeur.objectif) {
    const sensC = valeur.objectif.sens === 'maximiser' ? 'HO_SENS_MAXIMISER' : 'HO_SENS_MINIMISER';
    lignes.push(`  double __k_obj = 0.0;`);
    lignes.push(`  ho_objectif(__m, ${sensC}, 0.0);`);
    emettreExpr(valeur.objectif.expression, '1.0', { genre: 'objectif' }, '__k_obj', rangsVides, portee);
    lignes.push(`  ho_objectif(__m, ${sensC}, __k_obj);`);
  } else {
    lignes.push(`  ho_objectif(__m, HO_SENS_AUCUN, 0.0);`);
  }

  // 3. Contraintes.
  for (const c of valeur.contraintes) {
    emettreContrainte(c, rangsVides, portee);
  }

  // 4. Résolution.
  const delaiCode = valeur.delai ? `h_en_double(${outils.avecPortee(portee, () => outils.x(valeur.delai!))})` : '30.0';
  lignes.push(`  double __delai = ${delaiCode};`);
  lignes.push(`  if (isnan(__delai) || isinf(__delai) || __delai <= 0.0) { ho_detruire(__m); h_ligne = ${valeur.ligne}; h_erreur("le delai de « en au plus ... secondes » doit etre strictement superieur a 0."); }`);
  lignes.push(`  HOResultat __res = ho_resoudre(__m, __delai, 1);`);
  lignes.push(`  ho_detruire(__m);`);
  lignes.push(`  if (__res.statut == HO_STATUT_ERREUR) { char __err[512]; snprintf(__err, sizeof(__err), "%s", __res.erreur); ho_liberer_resultat(&__res); h_erreur("%s", __err); }`);

  // 5. Construction de plan.solution.
  valeur.decisions.forEach((d, idx) => {
    const info = decInfos.get(d.nom)!;
    if (info.arite === 0) {
      lignes.push(`  HValeur __sol_${idx} = __res.a_solution ? ho_val_decision(__res.valeurs[__deb_${idx}], ${info.typeC}) : H_RIEN_V;`);
    } else if (info.arite === 1) {
      lignes.push(`  HValeur __sol_${idx};`);
      lignes.push(`  if (!__res.a_solution || __l1_${idx}->nombre == 0) { __sol_${idx} = h_liste(0, NULL); } else {`);
      lignes.push(`    HValeur *__arr = (HValeur *)malloc(__l1_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`    for (size_t __i = 0; __i < __l1_${idx}->nombre; __i++) __arr[__i] = ho_val_decision(__res.valeurs[__deb_${idx} + (int)__i], ${info.typeC});`);
      lignes.push(`    __sol_${idx} = h_liste(__l1_${idx}->nombre, __arr); free(__arr);`);
      lignes.push(`  }`);
    } else {
      lignes.push(`  HValeur __sol_${idx};`);
      lignes.push(`  if (!__res.a_solution || __l1_${idx}->nombre == 0) { __sol_${idx} = h_liste(0, NULL); } else {`);
      lignes.push(`    HValeur *__mat = (HValeur *)malloc(__l1_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`    for (size_t __i = 0; __i < __l1_${idx}->nombre; __i++) {`);
      lignes.push(`      if (__l2_${idx}->nombre == 0) { __mat[__i] = h_liste(0, NULL); continue; }`);
      lignes.push(`      HValeur *__row = (HValeur *)malloc(__l2_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`      for (size_t __j = 0; __j < __l2_${idx}->nombre; __j++) __row[__j] = ho_val_decision(__res.valeurs[__deb_${idx} + (int)(__i * __l2_${idx}->nombre + __j)], ${info.typeC});`);
      lignes.push(`      __mat[__i] = h_liste(__l2_${idx}->nombre, __row); free(__row);`);
      lignes.push(`    }`);
      lignes.push(`    __sol_${idx} = h_liste(__l1_${idx}->nombre, __mat); free(__mat);`);
      lignes.push(`  }`);
    }
  });

  const champsSol = valeur.decisions
    .map((d, idx) => `{ ${chaineC(decInfos.get(d.nom)!.champ)}, __sol_${idx} }`)
    .join(', ');
  lignes.push(`  HValeur __sol = ${valeur.decisions.length ? `h_fiche(${valeur.decisions.length}, (HChamp[]){ ${champsSol} })` : 'h_dictionnaire_vide()'};`);
  lignes.push(`  const char *__lib = ho_libelle_statut(__res.statut);`);
  lignes.push(`  HValeur __obj = __res.a_objectif ? h_nombre(__res.objectif) : H_RIEN_V;`);
  lignes.push(`  double __ecart = __res.ecart;`);
  lignes.push(`  double __duree = __res.duree;`);
  lignes.push(`  ho_liberer_resultat(&__res);`);
  lignes.push(`  return h_fiche(5, (HChamp[]){ { "statut", h_texte(__lib) }, { "objectif", __obj }, { "ecart", h_nombre(__ecart) }, { "duree", h_nombre(__duree) }, { "solution", __sol } });`);
  lignes.push(`}`);

  outils.statique(lignes.join('\n'));
  const argsAppel = captures.map((nom) => outils.exprCapture(nom)).join(', ');
  return `${fnNom}(${argsAppel})`;
}

/** Traduit un bloc `optimiser :` combinatoire vers OR-Tools CP-SAT (`ho_cpsat_*`). */
function optimiserCpSatC(valeur: ValeurOptimRI, outils: OutilsOptimC): string {
  const id = outils.numero();
  const fnNom = `h_optim_cp_${id}`;
  const disponibles = new Set(outils.capturesDisponibles());
  const libres = new Set<string>();
  collecterVariablesLibres(valeur, new Set(), libres);
  const captures = [...libres].filter((nom) => disponibles.has(nom));

  const portee = new Map<string, string>();
  captures.forEach((nom, i) => portee.set(nom, `__cap_${i}`));

  let seq = 0;
  const tmp = (p: string) => `__cp_${p}_${++seq}`;

  const decInfos = new Map<string, { id: number; nom: string; champ: string; arite: 0 | 1 | 2; booleen: number }>();
  valeur.decisions.forEach((d, idx) => {
    decInfos.set(d.nom, {
      id: idx,
      nom: d.nom,
      champ: camel(d.nom),
      arite: d.index2 ? 2 : d.index1 ? 1 : 0,
      booleen: d.sorte === 'booleen' ? 1 : 0,
    });
  });

  const lignes: string[] = [];

  const emettreCol = (
    nom: string,
    index1: Valeur | undefined,
    index2: Valeur | undefined,
    ligne: number,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): string => {
    const info = decInfos.get(nom)!;
    const colVar = tmp('col');
    if (info.arite === 0) {
      lignes.push(`  int ${colVar} = __deb_${info.id};`);
    } else if (info.arite === 1) {
      const v1 = outils.avecPortee(porteeCourante, () => outils.x(index1!));
      const r1 = index1?.type === 'variable' ? rangs.get(index1.nom) : undefined;
      lignes.push(`  int ${colVar} = __deb_${info.id} + ho_indice_liste(__l1_${info.id}, ${v1}, ${r1 ? r1.listeVar : 'NULL'}, ${r1 ? r1.idxVar : '-1'}, ${chaineC(info.nom)}, ${ligne});`);
    } else {
      const v1 = outils.avecPortee(porteeCourante, () => outils.x(index1!));
      const v2 = outils.avecPortee(porteeCourante, () => outils.x(index2!));
      const r1 = index1?.type === 'variable' ? rangs.get(index1.nom) : undefined;
      const r2 = index2?.type === 'variable' ? rangs.get(index2.nom) : undefined;
      const i1 = tmp('i1');
      const i2 = tmp('i2');
      lignes.push(`  int ${i1} = ho_indice_liste(__l1_${info.id}, ${v1}, ${r1 ? r1.listeVar : 'NULL'}, ${r1 ? r1.idxVar : '-1'}, ${chaineC(info.nom)}, ${ligne});`);
      lignes.push(`  int ${i2} = ho_indice_liste(__l2_${info.id}, ${v2}, ${r2 ? r2.listeVar : 'NULL'}, ${r2 ? r2.idxVar : '-1'}, ${chaineC(info.nom)}, ${ligne});`);
      lignes.push(`  int ${colVar} = __deb_${info.id} + ${i1} * (int)__l2_${info.id}->nombre + ${i2};`);
    }
    return colVar;
  };

  const emettreExpr = (
    expr: ExprLineaireRI,
    echelle: string,
    termesVar: string,
    constVar: string,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): void => {
    switch (expr.genre) {
      case 'constante': {
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.valeur));
        lignes.push(`  ${constVar} += (${echelle}) * h_en_double(${valCode});`);
        return;
      }
      case 'decision': {
        const colVar = emettreCol(expr.nom, expr.index1, expr.index2, expr.ligne, rangs, porteeCourante);
        lignes.push(`  ho_termes_ajouter(&${termesVar}, ${colVar}, ${echelle});`);
        return;
      }
      case 'oppose':
        emettreExpr(expr.valeur, `-(${echelle})`, termesVar, constVar, rangs, porteeCourante);
        return;
      case 'somme':
        emettreExpr(expr.gauche, echelle, termesVar, constVar, rangs, porteeCourante);
        emettreExpr(expr.droite, expr.operateur === '+' ? echelle : `-(${echelle})`, termesVar, constVar, rangs, porteeCourante);
        return;
      case 'echelle': {
        const f = tmp('f');
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.facteur));
        lignes.push(`  { double ${f} = (${echelle}) * h_en_double(${valCode}); if (${f} != 0.0) {`);
        emettreExpr(expr.cible, f, termesVar, constVar, rangs, porteeCourante);
        lignes.push(`  } }`);
        return;
      }
      case 'division': {
        const div = tmp('div');
        const f = tmp('f');
        const valCode = outils.avecPortee(porteeCourante, () => outils.x(expr.diviseur));
        lignes.push(`  { double ${div} = h_en_double(${valCode}); if (${div} == 0.0) { ho_termes_liberer(&${termesVar}); ho_cpsat_detruire(__m); h_ligne = ${expr.ligne}; h_erreur("division par zero dans « optimiser : »."); } double ${f} = (${echelle}) / ${div}; if (${f} != 0.0) {`);
        emettreExpr(expr.cible, f, termesVar, constVar, rangs, porteeCourante);
        lignes.push(`  } }`);
        return;
      }
      case 'sommeBoucle': {
        const cVar = tmp('v');
        const sousPortee = new Map(porteeCourante);
        sousPortee.set(expr.variable, cVar);
        if (expr.liste) {
          const lCode = outils.avecPortee(porteeCourante, () => outils.x(expr.liste!));
          const lVar = tmp('sl');
          const iVar = tmp('si');
          const sousRangs = new Map(rangs);
          sousRangs.set(expr.variable, { listeVar: lVar, idxVar: iVar });
          lignes.push(`  { const HListe *${lVar} = ho_exiger_liste(${lCode}, "somme pour chaque", ${expr.ligne});`);
          lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
          emettreExpr(expr.corps, echelle, termesVar, constVar, sousRangs, sousPortee);
          lignes.push(`    } }`);
        } else {
          const dCode = outils.avecPortee(porteeCourante, () => outils.x(expr.debut!));
          const fCode = outils.avecPortee(porteeCourante, () => outils.x(expr.fin!));
          const deb = tmp('deb');
          const fin = tmp('fin');
          const iVar = tmp('si');
          const sousRangs = new Map(rangs);
          sousRangs.delete(expr.variable);
          lignes.push(`  { int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
          lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
          emettreExpr(expr.corps, echelle, termesVar, constVar, sousRangs, sousPortee);
          lignes.push(`    } }`);
        }
        return;
      }
    }
  };

  const opCpC = (op: string) =>
    op === '<=' ? 'HO_CP_LE'
    : op === '>=' ? 'HO_CP_GE'
    : op === '=' ? 'HO_CP_EQ'
    : op === '!=' ? 'HO_CP_NE'
    : op === '<' ? 'HO_CP_LT'
    : 'HO_CP_GT';

  const emettreCondition = (
    cond: ConditionOptimRI,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): string => {
    const litVar = tmp('lit');
    switch (cond.genre) {
      case 'constanteBool': {
        const vCode = outils.avecPortee(porteeCourante, () => outils.x(cond.valeur));
        lignes.push(`  int ${litVar} = ho_cpsat_lit_constante(__m, h_verite(${vCode}) ? 1 : 0);`);
        return litVar;
      }
      case 'decisionBool': {
        const col = emettreCol(cond.nom, cond.index1, cond.index2, cond.ligne, rangs, porteeCourante);
        lignes.push(`  int ${litVar} = ho_cpsat_lit_var_bool(__m, ${col});`);
        return litVar;
      }
      case 'non': {
        const sous = emettreCondition(cond.valeur, rangs, porteeCourante);
        lignes.push(`  int ${litVar} = ho_cpsat_lit_non(__m, ${sous});`);
        return litVar;
      }
      case 'et': {
        const g = emettreCondition(cond.gauche, rangs, porteeCourante);
        const d = emettreCondition(cond.droite, rangs, porteeCourante);
        lignes.push(`  int ${litVar} = ho_cpsat_lit_et(__m, 2, (int[]){ ${g}, ${d} });`);
        return litVar;
      }
      case 'ou': {
        const g = emettreCondition(cond.gauche, rangs, porteeCourante);
        const d = emettreCondition(cond.droite, rangs, porteeCourante);
        lignes.push(`  int ${litVar} = ho_cpsat_lit_ou(__m, 2, (int[]){ ${g}, ${d} });`);
        return litVar;
      }
      case 'comparaison': {
        const tVar = tmp('ct');
        const kVar = tmp('ck');
        lignes.push(`  int ${litVar} = -1;`);
        lignes.push(`  { HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
        emettreExpr(cond.gauche, '1.0', tVar, kVar, rangs, porteeCourante);
        emettreExpr(cond.droite, '-1.0', tVar, kVar, rangs, porteeCourante);
        lignes.push(`    ${litVar} = ho_cpsat_lit_comp_double(__m, &${tVar}, ${opCpC(cond.operateur)}, -${kVar});`);
        lignes.push(`    ho_termes_liberer(&${tVar}); }`);
        return litVar;
      }
    }
  };

  const emettreContrainte = (
    c: ContrainteOptimRI,
    rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
    porteeCourante: Map<string, string>,
  ): void => {
    if (c.genre === 'boucle') {
      const cVar = tmp('bv');
      const sousPortee = new Map(porteeCourante);
      sousPortee.set(c.variable, cVar);
      if (c.liste) {
        const lCode = outils.avecPortee(porteeCourante, () => outils.x(c.liste!));
        const lVar = tmp('bl');
        const iVar = tmp('bi');
        const sousRangs = new Map(rangs);
        sousRangs.set(c.variable, { listeVar: lVar, idxVar: iVar });
        lignes.push(`  { const HListe *${lVar} = ho_exiger_liste(${lCode}, "pour chaque", ${c.ligne});`);
        lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
        lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
        for (const s of c.corps) emettreContrainte(s, sousRangs, sousPortee);
        lignes.push(`    } }`);
      } else {
        const dCode = outils.avecPortee(porteeCourante, () => outils.x(c.debut!));
        const fCode = outils.avecPortee(porteeCourante, () => outils.x(c.fin!));
        const deb = tmp('bdeb');
        const fin = tmp('bfin');
        const iVar = tmp('bi');
        const sousRangs = new Map(rangs);
        sousRangs.delete(c.variable);
        lignes.push(`  { int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
        lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
        lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
        for (const s of c.corps) emettreContrainte(s, sousRangs, sousPortee);
        lignes.push(`    } }`);
      }
      return;
    }
    if (c.genre === 'lineaire') {
      const tVar = tmp('t');
      const kVar = tmp('k');
      lignes.push(`  { HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
      emettreExpr(c.gauche, '1.0', tVar, kVar, rangs, porteeCourante);
      emettreExpr(c.droite, '-1.0', tVar, kVar, rangs, porteeCourante);
      lignes.push(`    if (ho_cpsat_ajouter_lin_double(__m, &${tVar}, ${chaineC(c.operateur)}, -${kVar}) != 0) { ho_termes_liberer(&${tVar}); ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une contrainte dans « optimiser : »."); }`);
      lignes.push(`    ho_termes_liberer(&${tVar}); }`);
      return;
    }
    if (c.genre === 'tousDifferents') {
      const tdVar = tmp('td');
      lignes.push(`  { HOptimTd ${tdVar}; ho_td_init(&${tdVar});`);
      if (c.elements) {
        for (const el of c.elements) {
          const tVar = tmp('t');
          const kVar = tmp('k');
          lignes.push(`    { HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
          emettreExpr(el, '1.0', tVar, kVar, rangs, porteeCourante);
          lignes.push(`      ho_td_ajouter(&${tdVar}, &${tVar}, ${kVar}); ho_termes_liberer(&${tVar}); }`);
        }
      } else {
        const cVar = tmp('tv');
        const sousPortee = new Map(porteeCourante);
        sousPortee.set(c.variable!, cVar);
        const tVar = tmp('t');
        const kVar = tmp('k');
        if (c.liste) {
          const lCode = outils.avecPortee(porteeCourante, () => outils.x(c.liste!));
          const lVar = tmp('tl');
          const iVar = tmp('ti');
          const sousRangs = new Map(rangs);
          sousRangs.set(c.variable!, { listeVar: lVar, idxVar: iVar });
          lignes.push(`    const HListe *${lVar} = ho_exiger_liste(${lCode}, "tous differents", ${c.ligne});`);
          lignes.push(`    for (int ${iVar} = 0; (size_t)${iVar} < ${lVar}->nombre; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = ${lVar}->elements[${iVar}];`);
          lignes.push(`      HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
          emettreExpr(c.corps!, '1.0', tVar, kVar, sousRangs, sousPortee);
          lignes.push(`      ho_td_ajouter(&${tdVar}, &${tVar}, ${kVar}); ho_termes_liberer(&${tVar});`);
          lignes.push(`    }`);
        } else {
          const dCode = outils.avecPortee(porteeCourante, () => outils.x(c.debut!));
          const fCode = outils.avecPortee(porteeCourante, () => outils.x(c.fin!));
          const deb = tmp('tdeb');
          const fin = tmp('tfin');
          const iVar = tmp('ti');
          const sousRangs = new Map(rangs);
          sousRangs.delete(c.variable!);
          lignes.push(`    int64_t ${deb} = (int64_t)h_en_double(${dCode}); int64_t ${fin} = (int64_t)h_en_double(${fCode});`);
          lignes.push(`    for (int64_t ${iVar} = ${deb}; ${iVar} <= ${fin}; ${iVar}++) {`);
          lignes.push(`      HValeur ${cVar} = h_entier(${iVar});`);
          lignes.push(`      HOptimTermes ${tVar} = { NULL, NULL, 0, 0 }; double ${kVar} = 0.0;`);
          emettreExpr(c.corps!, '1.0', tVar, kVar, sousRangs, sousPortee);
          lignes.push(`      ho_td_ajouter(&${tdVar}, &${tVar}, ${kVar}); ho_termes_liberer(&${tVar});`);
          lignes.push(`    }`);
        }
      }
      lignes.push(`    if (ho_cpsat_ajouter_tous_differents(__m, ${tdVar}.nb_exprs, ${tdVar}.offsets, ${tdVar}.vars, ${tdVar}.coeffs, ${tdVar}.constantes) != 0) { ho_td_liberer(&${tdVar}); ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter « tous differents »."); }`);
      lignes.push(`    ho_td_liberer(&${tdVar}); }`);
      return;
    }
    if (c.genre === 'implication') {
      lignes.push(`  {`);
      const l1 = emettreCondition(c.condition, rangs, porteeCourante);
      const l2 = emettreCondition(c.consequence, rangs, porteeCourante);
      lignes.push(`    if (ho_cpsat_ajouter_implication(__m, ${l1}, ${l2}) != 0) { ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une implication dans « optimiser : »."); }`);
      lignes.push(`  }`);
      return;
    }
    if (c.genre === 'cardinalite') {
      const sCode = outils.avecPortee(porteeCourante, () => outils.x(c.seuil));
      const n = c.elements.length;
      const kVar = tmp('ck');
      const arrVar = tmp('clits');
      lignes.push(`  { int64_t ${kVar} = (int64_t)llround(h_en_double(${sCode}));`);
      const litVars = c.elements.map((el) => emettreCondition(el, rangs, porteeCourante));
      const lb = c.mode === 'auPlus' ? '0' : kVar;
      const ub = c.mode === 'auMoins' ? String(n) : kVar;
      if (n > 0) {
        lignes.push(`    int ${arrVar}[${n}] = { ${litVars.join(', ')} };`);
        lignes.push(`    if (ho_cpsat_ajouter_cardinalite(__m, ${n}, ${arrVar}, ${lb}, ${ub}) != 0) { ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une contrainte de cardinalite."); }`);
      } else {
        lignes.push(`    if (ho_cpsat_ajouter_cardinalite(__m, 0, NULL, ${lb}, ${ub}) != 0) { ho_cpsat_detruire(__m); h_ligne = ${c.ligne}; h_erreur("impossible d'ajouter une contrainte de cardinalite."); }`);
      }
      lignes.push(`  }`);
    }
  };

  const params = captures.length ? captures.map((_, i) => `HValeur __cap_${i}`).join(', ') : 'void';
  lignes.push(`static HValeur ${fnNom}(${params}) {`);
  lignes.push(`  h_ligne = ${valeur.ligne};`);
  lignes.push(`  HOCpSat *__m = ho_cpsat_creer();`);
  lignes.push(`  if (!__m) h_erreur("impossible d'initialiser OR-Tools CP-SAT.");`);

  valeur.decisions.forEach((d, idx) => {
    const info = decInfos.get(d.nom)!;
    const minExpr = (p: Map<string, string>) => (d.sorte === 'booleen' ? '0' : `(int64_t)llround(ceil(h_en_double(${outils.avecPortee(p, () => outils.x(d.min!))}) - 1e-9))`);
    const maxExpr = (p: Map<string, string>) => (d.sorte === 'booleen' ? '1' : `(int64_t)llround(floor(h_en_double(${outils.avecPortee(p, () => outils.x(d.max!))}) + 1e-9))`);

    if (info.arite === 0) {
      lignes.push(`  int64_t __lb_${idx} = ${minExpr(portee)}; int64_t __ub_${idx} = ${maxExpr(portee)};`);
      lignes.push(`  if (__lb_${idx} > __ub_${idx}) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`  int __deb_${idx} = ho_cpsat_ajouter_var(__m, __lb_${idx}, __ub_${idx}, ${info.booleen});`);
      lignes.push(`  if (__deb_${idx} < 0) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
    } else if (info.arite === 1) {
      const l1Code = outils.avecPortee(portee, () => outils.x(d.index1!.liste));
      const v1C = `__dv1_${idx}`;
      const sousP = new Map(portee);
      sousP.set(d.index1!.variable, v1C);
      lignes.push(`  const HListe *__l1_${idx} = ho_exiger_liste(${l1Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  int __deb_${idx} = -1;`);
      lignes.push(`  for (size_t __i_${idx} = 0; __i_${idx} < __l1_${idx}->nombre; __i_${idx}++) {`);
      lignes.push(`    HValeur ${v1C} = __l1_${idx}->elements[__i_${idx}]; (void)${v1C};`);
      lignes.push(`    int64_t __lb = ${minExpr(sousP)}; int64_t __ub = ${maxExpr(sousP)};`);
      lignes.push(`    if (__lb > __ub) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`    int __c = ho_cpsat_ajouter_var(__m, __lb, __ub, ${info.booleen});`);
      lignes.push(`    if (__c < 0) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
      lignes.push(`    if (__i_${idx} == 0) __deb_${idx} = __c;`);
      lignes.push(`  }`);
    } else {
      const l1Code = outils.avecPortee(portee, () => outils.x(d.index1!.liste));
      const l2Code = outils.avecPortee(portee, () => outils.x(d.index2!.liste));
      const v1C = `__dv1_${idx}`;
      const v2C = `__dv2_${idx}`;
      const sousP = new Map(portee);
      sousP.set(d.index1!.variable, v1C);
      sousP.set(d.index2!.variable, v2C);
      lignes.push(`  const HListe *__l1_${idx} = ho_exiger_liste(${l1Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  const HListe *__l2_${idx} = ho_exiger_liste(${l2Code}, "choisir ${d.nom}", ${d.ligne});`);
      lignes.push(`  int __deb_${idx} = -1;`);
      lignes.push(`  for (size_t __i_${idx} = 0; __i_${idx} < __l1_${idx}->nombre; __i_${idx}++) {`);
      lignes.push(`    HValeur ${v1C} = __l1_${idx}->elements[__i_${idx}]; (void)${v1C};`);
      lignes.push(`    for (size_t __j_${idx} = 0; __j_${idx} < __l2_${idx}->nombre; __j_${idx}++) {`);
      lignes.push(`      HValeur ${v2C} = __l2_${idx}->elements[__j_${idx}]; (void)${v2C};`);
      lignes.push(`      int64_t __lb = ${minExpr(sousP)}; int64_t __ub = ${maxExpr(sousP)};`);
      lignes.push(`      if (__lb > __ub) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("les bornes de la decision « ${d.nom} » sont inversees."); }`);
      lignes.push(`      int __c = ho_cpsat_ajouter_var(__m, __lb, __ub, ${info.booleen});`);
      lignes.push(`      if (__c < 0) { ho_cpsat_detruire(__m); h_ligne = ${d.ligne}; h_erreur("impossible d'ajouter la decision « ${d.nom} »."); }`);
      lignes.push(`      if (__i_${idx} == 0 && __j_${idx} == 0) __deb_${idx} = __c;`);
      lignes.push(`    }`);
      lignes.push(`  }`);
    }
  });

  const rangsVides = new Map<string, { listeVar: string; idxVar: string }>();
  if (valeur.objectif) {
    const sensC = valeur.objectif.sens === 'maximiser' ? '-1' : '1';
    lignes.push(`  { HOptimTermes __to = { NULL, NULL, 0, 0 }; double __ko = 0.0;`);
    emettreExpr(valeur.objectif.expression, '1.0', '__to', '__ko', rangsVides, portee);
    lignes.push(`    if (ho_cpsat_obj_double(__m, ${sensC}, &__to, __ko) != 0) { ho_termes_liberer(&__to); ho_cpsat_detruire(__m); h_erreur("impossible de fixer l'objectif CP-SAT."); }`);
    lignes.push(`    ho_termes_liberer(&__to); }`);
  }

  for (const c of valeur.contraintes) {
    emettreContrainte(c, rangsVides, portee);
  }

  const delaiCode = valeur.delai ? `h_en_double(${outils.avecPortee(portee, () => outils.x(valeur.delai!))})` : '30.0';
  lignes.push(`  double __delai = ${delaiCode};`);
  lignes.push(`  if (isnan(__delai) || isinf(__delai) || __delai <= 0.0) { ho_cpsat_detruire(__m); h_ligne = ${valeur.ligne}; h_erreur("le delai de « en au plus ... secondes » doit etre strictement superieur a 0."); }`);
  lignes.push(`  HOCpResultat __res = ho_cpsat_resoudre(__m, __delai, 1);`);
  lignes.push(`  ho_cpsat_detruire(__m);`);
  lignes.push(`  if (__res.statut == HO_OR_ERREUR) { char __err[512]; snprintf(__err, sizeof(__err), "%s", __res.erreur); ho_cpsat_liberer_resultat(&__res); h_erreur("%s", __err); }`);

  valeur.decisions.forEach((d, idx) => {
    const info = decInfos.get(d.nom)!;
    if (info.arite === 0) {
      lignes.push(`  HValeur __sol_${idx} = __res.a_solution ? ho_val_cpsat(__res.valeurs[__deb_${idx}], ${info.booleen}) : H_RIEN_V;`);
    } else if (info.arite === 1) {
      lignes.push(`  HValeur __sol_${idx};`);
      lignes.push(`  if (!__res.a_solution || __l1_${idx}->nombre == 0) { __sol_${idx} = h_liste(0, NULL); } else {`);
      lignes.push(`    HValeur *__arr = (HValeur *)malloc(__l1_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`    for (size_t __i = 0; __i < __l1_${idx}->nombre; __i++) __arr[__i] = ho_val_cpsat(__res.valeurs[__deb_${idx} + (int)__i], ${info.booleen});`);
      lignes.push(`    __sol_${idx} = h_liste(__l1_${idx}->nombre, __arr); free(__arr);`);
      lignes.push(`  }`);
    } else {
      lignes.push(`  HValeur __sol_${idx};`);
      lignes.push(`  if (!__res.a_solution || __l1_${idx}->nombre == 0) { __sol_${idx} = h_liste(0, NULL); } else {`);
      lignes.push(`    HValeur *__mat = (HValeur *)malloc(__l1_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`    for (size_t __i = 0; __i < __l1_${idx}->nombre; __i++) {`);
      lignes.push(`      if (__l2_${idx}->nombre == 0) { __mat[__i] = h_liste(0, NULL); continue; }`);
      lignes.push(`      HValeur *__row = (HValeur *)malloc(__l2_${idx}->nombre * sizeof(HValeur));`);
      lignes.push(`      for (size_t __j = 0; __j < __l2_${idx}->nombre; __j++) __row[__j] = ho_val_cpsat(__res.valeurs[__deb_${idx} + (int)(__i * __l2_${idx}->nombre + __j)], ${info.booleen});`);
      lignes.push(`      __mat[__i] = h_liste(__l2_${idx}->nombre, __row); free(__row);`);
      lignes.push(`    }`);
      lignes.push(`    __sol_${idx} = h_liste(__l1_${idx}->nombre, __mat); free(__mat);`);
      lignes.push(`  }`);
    }
  });

  const champsSol = valeur.decisions
    .map((d, idx) => `{ ${chaineC(decInfos.get(d.nom)!.champ)}, __sol_${idx} }`)
    .join(', ');
  lignes.push(`  HValeur __sol = ${valeur.decisions.length ? `h_fiche(${valeur.decisions.length}, (HChamp[]){ ${champsSol} })` : 'h_dictionnaire_vide()'};`);
  lignes.push(`  const char *__lib = ho_or_libelle_statut(__res.statut);`);
  lignes.push(`  HValeur __obj = __res.a_objectif ? h_nombre(__res.objectif) : H_RIEN_V;`);
  lignes.push(`  double __ecart = __res.ecart;`);
  lignes.push(`  double __duree = __res.duree;`);
  lignes.push(`  ho_cpsat_liberer_resultat(&__res);`);
  lignes.push(`  return h_fiche(5, (HChamp[]){ { "statut", h_texte(__lib) }, { "objectif", __obj }, { "ecart", h_nombre(__ecart) }, { "duree", h_nombre(__duree) }, { "solution", __sol } });`);
  lignes.push(`}`);

  outils.statique(lignes.join('\n'));
  const argsAppel = captures.map((nom) => outils.exprCapture(nom)).join(', ');
  return `${fnNom}(${argsAppel})`;
}
