/**
 * Le palier R4 du rendu réaliste, côté cibles : ce que l'application emploie (phrases 71 et 72), pour n'allumer les
 * accroches des moteurs (`// @fines`, …) que si besoin. Une application sans phrase de R4 ni modèle qui en porte
 * produit le même code qu'avant, octet pour octet.
 */
import type { NoeudVue } from '../../ri/types.js';
import type { InfoMedia } from '../../ri/medias.js';
import { scenesDe } from '../../ri/jeux.js';

type AppliR4 = { ecrans: { vue: NoeudVue[] }[]; composants?: { vue: NoeudVue[] }[] };

/** Le JSON d'un modèle converti (.hmod), ou undefined s'il n'en est pas un. */
export function jsonHmod(info: InfoMedia): Record<string, unknown> | undefined {
  if (info.genre !== 'modele' || typeof info.contenu !== 'string') return undefined;
  const octets = Buffer.from(info.contenu, 'base64');
  if (octets.length < 12 || octets.toString('latin1', 0, 4) !== 'HMOD') return undefined;
  const longueur = octets.readUInt32LE(8);
  try {
    return JSON.parse(octets.toString('utf8', 12, 12 + longueur)) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/** Les matériaux des modèles convertis de version 3 (palier R4). */
function materiauxV3(medias: Map<string, InfoMedia> | undefined): Record<string, unknown>[] {
  const r: Record<string, unknown>[] = [];
  for (const info of medias?.values() ?? []) {
    const j = jsonHmod(info);
    if (j?.version === 3 && Array.isArray(j.materiaux)) r.push(...(j.materiaux as Record<string, unknown>[]));
  }
  return r;
}

/** Vrai si un matériau écrit (phrase 71) ou un modèle (.hmod v3) porte un vernis, un velours, une translucidité ou une réfraction. */
export function emploieLesMatieresFines(application: AppliR4, medias?: Map<string, InfoMedia>): boolean {
  for (const e of [...application.ecrans, ...(application.composants ?? [])]) {
    for (const s of scenesDe(e.vue)) {
      if ((s.materiaux ?? []).some((m) => m.vernis || m.velours || m.translucidite || m.refraction)) return true;
    }
  }
  return materiauxV3(medias).some((m) => m.vernis !== undefined || m.velours !== undefined || m.translucidite !== undefined || m.refraction !== undefined);
}

/** Vrai si un matériau écrit ou un modèle (.hmod v3) tord ce qu'on voit au travers (palier R4c) : la scène est recopiée. */
export function emploieLaRefraction(application: AppliR4, medias?: Map<string, InfoMedia>): boolean {
  for (const e of [...application.ecrans, ...(application.composants ?? [])]) {
    for (const s of scenesDe(e.vue)) if ((s.materiaux ?? []).some((m) => m.refraction)) return true;
  }
  return materiauxV3(medias).some((m) => m.refraction !== undefined);
}

/** Vrai si une scène a du vent (phrase 72) et quelque chose qu'il plie : un modèle « avec feuillage », ou de l'eau. */
export function emploieLeVent(application: AppliR4): boolean {
  for (const e of [...application.ecrans, ...(application.composants ?? [])]) {
    for (const s of scenesDe(e.vue)) {
      if (s.vent && s.vent.force > 0 && /"feuillage":true|"genre":"eau"/.test(JSON.stringify(s.corps))) return true;
    }
  }
  return false;
}
