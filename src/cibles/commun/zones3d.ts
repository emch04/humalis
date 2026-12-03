/**
 * Algorithmes communs du monde par morceaux (niveau 5E, phrase 48) :
 * - décision de chargement / déchargement avec marge d'hystérésis exacte de +15 % ;
 * - protection physique anti-chute pour tout corps entrant dans une zone non encore chargée ;
 * - étalement des envois GPU (budget par image et découpe en tranches des grosses textures) pour tenir 60 i/s ;
 * - gestionnaire de ressources à comptage de références garantissant zéro fuite au déchargement.
 *
 * Module pur (sans import `node:*`) : réutilisable tel quel côté tests, navigateur et compilateur, et
 * miroité à l'identique dans les quatre moteurs cibles (WebGL 2, Metal, OpenGL ES 3.0, Direct3D 11).
 */

/** Marge relative au déchargement (+15 % au-delà du rayon) pour empêcher tout clignotement à la frontière. */
export const MARGE_DECHARGEMENT_ZONE = 0.15;

/** Budget temps maximal par image (en ms) réservé aux transferts GPU de zones (sur 16,67 ms à 60 i/s). */
export const BUDGET_ENVOI_GPU_MS = 2.5;

/** Budget maximal d'octets envoyés au GPU par image (512 Ko/image = ~30 Mo/s sans micro-gel). */
export const BUDGET_ENVOI_GPU_OCTETS = 512 * 1024;

/** Au-delà de 256 Ko, une texture RGBA est envoyée au GPU en tranches horizontales sur plusieurs images. */
/**
 * Un décor (« decor "village.hscene" », 6C) se charge dès le départ et ne se décharge jamais ; tant qu'il se charge,
 * sa sphère d'attente couvre toute la scène (les corps mobiles attendent qu'il soit posé avant de tomber).
 */
export const RAYON_DECOR = 1e9;
export const SEUIL_TRANCHE_TEXTURE = 256 * 1024;

export type EtatZone = 'dechargee' | 'chargement' | 'chargee';

export interface ZoneStreaming {
  nom: string;
  x: number;
  y: number;
  z: number;
  rayon: number;
  etat: EtatZone;
}

/** Distance euclidienne 3D entre deux points (ancre de chargement et centre d'une zone). */
export function distanceZone(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * Décide l'état cible d'une zone selon son état actuel, la distance à l'ancre (objet suivi ou caméra)
 * et le rayon déclaré :
 * - déchargée → chargement dès que `distance <= rayon` ;
 * - chargement → déchargée (annulation) si `distance > rayon * 1,15` ;
 * - chargée → déchargée uniquement si `distance > rayon * 1,15`.
 */
export function evaluerEtatZone(etatActuel: EtatZone, distance: number, rayon: number): EtatZone {
  const r = Math.max(0.001, rayon);
  const seuilDechargement = r + r * MARGE_DECHARGEMENT_ZONE;
  if (etatActuel === 'dechargee') {
    return distance <= r ? 'chargement' : 'dechargee';
  }
  if (distance > seuilDechargement) {
    return 'dechargee';
  }
  return etatActuel;
}

/**
 * Protection physique anti-chute : vrai si un corps mobile à `position` se trouve à l'intérieur
 * du rayon d'au moins une zone ou d'un morceau dont les collisions ne sont pas encore chargées.
 * Le moteur physique maintient alors ce corps immobile (vitesse verticale nulle) le temps que la zone
 * termine son chargement et insère ses sols/terrains/murs dans Jolt.
 */
export function doitSuspendrePhysiqueCorps(
  position: readonly [number, number, number],
  zones: readonly Pick<ZoneStreaming, 'x' | 'y' | 'z' | 'rayon' | 'etat'>[],
): boolean {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]!;
    if (z.etat === 'chargee') continue;
    const dx = position[0] - z.x;
    const dy = position[1] - z.y;
    const dz = position[2] - z.z;
    if (dx * dx + dy * dy + dz * dz <= z.rayon * z.rayon) return true;
  }
  return false;
}

export interface TrancheTexture {
  y: number;
  hauteur: number;
  octets: number;
}

/**
 * Découpe une texture en tranches horizontales de lignes de pixels afin qu'aucun envoi unitaire
 * ne dépasse `budgetTranche` octets (par défaut `SEUIL_TRANCHE_TEXTURE = 256 Ko`).
 */
export function decouperTranchesTexture(
  largeur: number,
  hauteur: number,
  octetsParPixel = 4,
  budgetTranche = SEUIL_TRANCHE_TEXTURE,
): TrancheTexture[] {
  const l = Math.max(1, Math.trunc(largeur));
  const h = Math.max(1, Math.trunc(hauteur));
  const bpp = Math.max(1, Math.trunc(octetsParPixel));
  const octetsLigne = l * bpp;
  const total = octetsLigne * h;
  if (total <= budgetTranche) {
    return [{ y: 0, hauteur: h, octets: total }];
  }
  const lignesParTranche = Math.max(1, Math.floor(budgetTranche / octetsLigne));
  const tranches: TrancheTexture[] = [];
  for (let y = 0; y < h; y += lignesParTranche) {
    const ht = Math.min(lignesParTranche, h - y);
    tranches.push({ y, hauteur: ht, octets: ht * octetsLigne });
  }
  return tranches;
}

export interface TacheEnvoiGpu {
  cle: string;
  zone?: string;
  octets: number;
  executer: () => void;
}

/**
 * File d'envois GPU étalée sur plusieurs images : ne dépasse jamais le budget d'octets ni de temps
 * par image (tout en garantissant au moins 1 tâche par image si la file n'est pas vide), et permet
 * d'annuler instantanément les tâches d'une zone qui sort de portée pendant son chargement.
 */
export class FileEnvoisGpu {
  private readonly file: TacheEnvoiGpu[] = [];

  constructor(
    private readonly budgetOctets = BUDGET_ENVOI_GPU_OCTETS,
    private readonly budgetMs = BUDGET_ENVOI_GPU_MS,
  ) {}

  get restants(): number {
    return this.file.length;
  }

  ajouter(tache: TacheEnvoiGpu): void {
    this.file.push(tache);
  }

  annulerZone(nomZone: string): number {
    let annules = 0;
    for (let i = this.file.length - 1; i >= 0; i--) {
      if (this.file[i]!.zone === nomZone) {
        this.file.splice(i, 1);
        annules++;
      }
    }
    return annules;
  }

  drainer(debutMs = 0, horloge: () => number = () => debutMs): { traites: number; octets: number } {
    let traites = 0;
    let octets = 0;
    while (this.file.length > 0) {
      const prochain = this.file[0]!;
      if (traites > 0) {
        if (octets + prochain.octets > this.budgetOctets) break;
        if (horloge() - debutMs >= this.budgetMs) break;
      }
      this.file.shift();
      prochain.executer();
      traites++;
      octets += prochain.octets;
    }
    return { traites, octets };
  }
}

export type GenreRessourceZone =
  | 'tamponsGpu'
  | 'texturesGpu'
  | 'lotsInstances'
  | 'modeles'
  | 'terrains'
  | 'morceaux'
  | 'corpsPhysiques';

export type CompteursRessourcesZones = Record<GenreRessourceZone, number>;

const GENRES_RESSOURCES: readonly GenreRessourceZone[] = [
  'tamponsGpu',
  'texturesGpu',
  'lotsInstances',
  'modeles',
  'terrains',
  'morceaux',
  'corpsPhysiques',
];

/**
 * Compteur de références par zone et par ressource GPU/CPU/Jolt.
 * Quand une zone se décharge, chaque ressource qu'elle détenait voit son compteur décrémenté ;
 * dès qu'une ressource atteint 0 référence, `surLiberation(genre, cle)` est appelée exactement une fois.
 */
export class GestionnaireRessourcesZones {
  private readonly refs = new Map<GenreRessourceZone, Map<string, number>>();
  private readonly parZone = new Map<string, Set<string>>();

  constructor(private readonly surLiberation?: (genre: GenreRessourceZone, cle: string) => void) {
    for (const g of GENRES_RESSOURCES) this.refs.set(g, new Map());
  }

  acquerir(zone: string, genre: GenreRessourceZone, cle: string): boolean {
    const id = `${genre}\0${cle}`;
    let ensemble = this.parZone.get(zone);
    if (!ensemble) {
      ensemble = new Set();
      this.parZone.set(zone, ensemble);
    }
    if (ensemble.has(id)) return false;
    ensemble.add(id);
    const carte = this.refs.get(genre)!;
    carte.set(cle, (carte.get(cle) ?? 0) + 1);
    return true;
  }

  libererZone(zone: string): number {
    const ensemble = this.parZone.get(zone);
    if (!ensemble) return 0;
    let liberees = 0;
    for (const id of ensemble) {
      const sep = id.indexOf('\0');
      const genre = id.slice(0, sep) as GenreRessourceZone;
      const cle = id.slice(sep + 1);
      const carte = this.refs.get(genre)!;
      const reste = (carte.get(cle) ?? 1) - 1;
      if (reste <= 0) {
        carte.delete(cle);
        this.surLiberation?.(genre, cle);
        liberees++;
      } else {
        carte.set(cle, reste);
      }
    }
    this.parZone.delete(zone);
    return liberees;
  }

  compteurs(): CompteursRessourcesZones {
    return {
      tamponsGpu: this.refs.get('tamponsGpu')!.size,
      texturesGpu: this.refs.get('texturesGpu')!.size,
      lotsInstances: this.refs.get('lotsInstances')!.size,
      modeles: this.refs.get('modeles')!.size,
      terrains: this.refs.get('terrains')!.size,
      morceaux: this.refs.get('morceaux')!.size,
      corpsPhysiques: this.refs.get('corpsPhysiques')!.size,
    };
  }
}
