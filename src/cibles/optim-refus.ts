/**
 * Contrôle des cibles pour l'optimisation mathématique (Zone 6, étapes O1–O6) :
 * - HiGHS (linéaire/entier/affectation linéaire/`.lp`/`.mps`) : disponible sur programme Node, C natif,
 *   web (Web Worker), bureau Electron, serveur Node (worker_threads), et en O6 sur Apple, Android, Windows.
 * - OR-Tools (CP-SAT, tournées, emplois du temps, affectation combinatoire) :
 *   - programme Node, C natif, serveur Node (et Windows en O6) : disponible ;
 *   - web et bureau : autorisé uniquement si `or-tools-wasm` est fourni localement (`HUMALIS_ORTOOLS_WASM`),
 *     sinon refus explicite HUM-4092 invitant à placer le calcul dans une action du serveur ;
 *   - Apple (iOS/iPadOS) et Android : refus définitif HUM-4093 (pas de binaire officiel mobile ; calculer sur le serveur).
 * - Cibles statique (`--cible web --statique`), carte (ESP32), godot et ros2 : refus définitif HUM-4091.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';
import { ANCIENS_NOMS } from '../outils/cibles.js';

const CIBLES_REFUSEES_DEFINITIVEMENT = new Set(['statique', 'carte', 'godot', 'ros2']);
const CIBLES_WEB_BUREAU = new Set(['web', 'desktop']);
const CIBLES_MOBILE = new Set(['apple', 'android']);
const CIBLES_TOUT_PERMIS = new Set(['programme', 'c', 'serveur']);

export interface OptionsVerificationOptimCible {
  /** Vrai si `or-tools-wasm` est fourni localement (ex. `HUMALIS_ORTOOLS_WASM`). */
  ortoolsWasm?: boolean;
}

interface OccurrenceOptim {
  ligne: number;
  moteur: 'highs' | 'ortools';
}

function occurrencesOptim(racine: unknown): OccurrenceOptim[] {
  const trouvees = new Map<string, OccurrenceOptim>();
  const vus = new Set<unknown>();
  const visiter = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) {
      for (const el of noeud) visiter(el);
      return;
    }
    const o = noeud as Record<string, unknown>;
    if (typeof o.ligne === 'number') {
      if (o.type === 'fichierModele' || (o.type === 'optimiser' && o.moteur !== 'cpsat') || (o.type === 'affecter' && o.moteur !== 'cpsat')) {
        trouvees.set(`${o.ligne}:highs`, { ligne: o.ligne, moteur: 'highs' });
        return;
      }
      if ((o.type === 'optimiser' && o.moteur === 'cpsat') || o.type === 'tournees' || o.type === 'emploiDuTemps' || (o.type === 'affecter' && o.moteur === 'cpsat')) {
        trouvees.set(`${o.ligne}:ortools`, { ligne: o.ligne, moteur: 'ortools' });
        return;
      }
    }
    for (const v of Object.values(o)) visiter(v);
  };
  visiter(racine);
  return [...trouvees.values()].sort((a, b) => a.ligne - b.ligne || a.moteur.localeCompare(b.moteur));
}

/** Sous-arbre de la RI réellement exécuté côté client (sans les serveurs). */
function partieClient(application: Application): unknown {
  return {
    ecrans: application.ecrans,
    composants: application.composants,
    fonctions: application.fonctions,
    partages: application.partages,
    programme: application.programme,
  };
}

export function verifierOptimPourLaCible(
  application: Application,
  cible: string,
  options: OptionsVerificationOptimCible = {},
): Diagnostic[] {
  if (CIBLES_TOUT_PERMIS.has(cible)) return [];
  const montre = (ANCIENS_NOMS as Record<string, string>)[cible] ?? cible;

  if (CIBLES_REFUSEES_DEFINITIVEMENT.has(cible)) {
    const cibleRacine = cible === 'statique' ? partieClient(application) : application;
    return occurrencesOptim(cibleRacine).map((occ) => ({
      gravite: 'erreur' as const,
      ligne: occ.ligne,
      message: `l'optimisation mathématique n'est pas disponible sur la cible « ${montre} » : compilez en cible web normale, serveur ou programme.`,
    }));
  }

  if (CIBLES_WEB_BUREAU.has(cible)) {
    const aOrToolsWasm = options.ortoolsWasm ?? Boolean(process.env.HUMALIS_ORTOOLS_WASM);
    if (aOrToolsWasm) return [];
    return occurrencesOptim(partieClient(application))
      .filter((occ) => occ.moteur === 'ortools')
      .map((occ) => ({
        gravite: 'erreur' as const,
        ligne: occ.ligne,
        message: `cette optimisation (tournées, emploi du temps ou contraintes combinatoires OR-Tools) n'est pas embarquée par défaut sur la cible « ${montre} » : placez ce calcul dans une action du serveur (« serveur "…" : »), ou fournissez localement or-tools-wasm avec la variable HUMALIS_ORTOOLS_WASM.`,
      }));
  }

  if (CIBLES_MOBILE.has(cible)) {
    const diags: Diagnostic[] = [];
    for (const occ of occurrencesOptim(partieClient(application))) {
      if (occ.moteur === 'ortools') {
        diags.push({
          gravite: 'erreur' as const,
          ligne: occ.ligne,
          message: `cette optimisation OR-Tools (tournées, emploi du temps ou contraintes combinatoires) n'est pas disponible en local sur la cible « ${montre} » : placez ce calcul dans une action du serveur (« serveur "…" : »).`,
        });
      } else {
        diags.push({
          gravite: 'erreur' as const,
          ligne: occ.ligne,
          message: `l'optimisation HiGHS sur la cible « ${montre} » arrive à l'étape O6.`,
        });
      }
    }
    return diags;
  }

  return occurrencesOptim(partieClient(application)).map((occ) => ({
    gravite: 'erreur' as const,
    ligne: occ.ligne,
    message: `l'optimisation (« optimiser : » et « resoudre fichier modele ») sur la cible « ${montre} » arrive à l'étape O6.`,
  }));
}
