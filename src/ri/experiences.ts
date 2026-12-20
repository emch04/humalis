/**
 * Les expériences dans la représentation intermédiaire, et leurs règles au format de `@astratra/flags`.
 *
 * Les règles sont écrites ici une seule fois : le web et le serveur les donnent au pack, les autres cibles (Apple,
 * Android, Windows, programme) tirent avec le même seau, recopié (FNV-1a 32 bits de « graine \0 clé », divisé par 2³²,
 * puis les poids cumulés). La graine est le nom de l'expérience.
 */
import type { Experience } from '../parser/ast.js';
import type { Action, Application, ExperienceRI, Valeur } from './types.js';

export function experienceRI(experience: Experience): ExperienceRI {
  return {
    nom: experience.nom,
    variantes: experience.variantes.map((v) => ({ nom: v.nom, poids: v.poids })),
    ...(experience.gagnante ? { gagnante: experience.gagnante.nom } : {}),
    ...(experience.source ? { source: experience.source.nom } : {}),
    ligne: experience.ligne,
  };
}

/** Les poids effectifs : une gagnante prend 100 %, les autres 0 %. */
export function poidsEffectifs(experience: ExperienceRI): { nom: string; poids: number }[] {
  if (experience.gagnante === undefined) return experience.variantes;
  return experience.variantes.map((v) => ({ nom: v.nom, poids: v.nom === experience.gagnante ? 100 : 0 }));
}

export interface ReglesPack {
  flags: Record<string, { type: 'string'; default: string; namespace: string; variants: { name: string; value: string; weight: number }[] }>;
}

/** Les règles de `@astratra/flags` (createMemorySource, resolveString) pour ces expériences. */
export function reglesDesExperiences(experiences: ExperienceRI[]): ReglesPack {
  const flags: ReglesPack['flags'] = {};
  for (const e of experiences) {
    flags[e.nom] = {
      type: 'string',
      default: e.variantes[0]?.nom ?? '',
      namespace: e.nom,
      variants: poidsEffectifs(e).map((v) => ({ name: v.nom, value: v.nom, weight: v.poids })),
    };
  }
  return { flags };
}

/** Où vont les mesures d'une expérience : la source nommée, le serveur produit par Humalis, ou nulle part. */
export function destinationDesMesures(application: Application, experience: ExperienceRI): { source: string } | { serveur: true } | undefined {
  if (experience.gagnante !== undefined) return undefined;
  if (experience.source !== undefined) return { source: experience.source };
  return application.serveurs.length > 0 ? { serveur: true } : undefined;
}

/** Une valeur lit-elle une expérience ? Le HTML écrit à la compilation laisse alors la place vide. */
export function litUneExperience(valeur: unknown): boolean {
  const vus = new Set<unknown>();
  const chercher = (n: unknown): boolean => {
    if (!n || typeof n !== 'object' || vus.has(n)) return false;
    vus.add(n);
    if ((n as { type?: string }).type === 'experience' && typeof (n as { nom?: unknown }).nom === 'string') return true;
    return Object.values(n as Record<string, unknown>).some(chercher);
  };
  return chercher(valeur);
}

/** Le programme lit-il au moins une expérience ou compte-t-il une réussite ? */
export function utiliseExperiences(application: Application): boolean {
  return (application.experiences?.length ?? 0) > 0;
}

export type ValeurExperience = Extract<Valeur, { type: 'experience' }>;
export type ActionReussite = Extract<Action, { type: 'reussiteExperience' }>;
