/**
 * Les noms des cibles de « humalis compile --cible … » (et de « verifier --cible … »).
 *
 * Un nom par plateforme est montré partout : web, apple, android, windows, linux, serveur, programme, carte, ros2, gazebo,
 * godot.
 * Trois formes sont des options de deux d'entre elles : le site statique (« --cible web --statique »), le programme
 * natif (« --cible programme --natif ») et le programme en WebAssembly (« --cible programme --wasm »).
 *
 * Les anciens noms (statique, desktop, c) restent acceptés pour toujours, sans avertissement : ils ne sont plus
 * montrés, c'est tout. La traduction se fait ici, une seule fois, à l'entrée de la commande : le reste du compilateur
 * garde ses noms internes de toujours.
 */

/** Le nom interne d'une cible, celui que le reste du compilateur connaît. */
export type CibleInterne = 'web' | 'statique' | 'desktop' | 'apple' | 'android' | 'windows' | 'serveur' | 'programme' | 'c' | 'carte' | 'ros2' | 'gazebo' | 'godot' | 'unreal';

/** Les noms montrés dans l'aide, les guides et les messages, dans cet ordre. */
export const NOMS_DES_CIBLES = ['web', 'apple', 'android', 'windows', 'linux', 'serveur', 'programme', 'carte', 'ros2', 'gazebo', 'godot', 'unreal'] as const;

/** Les anciens noms, toujours acceptés, et ce qu'on écrit aujourd'hui à leur place. */
export const ANCIENS_NOMS: Readonly<Record<'statique' | 'desktop' | 'c', string>> = { statique: 'web --statique', desktop: 'linux', c: 'programme --natif' };

/** Le nom montré qui a un autre nom interne. */
const INTERNES: Readonly<Record<string, CibleInterne>> = { linux: 'desktop' };

export type LectureDeLaCible = { cible: CibleInterne } | { erreur: string };

const nomInterne = (nom: string): CibleInterne | undefined =>
  INTERNES[nom] ?? ((NOMS_DES_CIBLES as readonly string[]).includes(nom) || nom in ANCIENS_NOMS ? (nom as CibleInterne) : undefined);

/** « --cible web, --cible web --statique, … ou --cible ros2 » : chaque forme montrée, pour les messages. */
function formesMontrees(): string[] {
  return NOMS_DES_CIBLES.flatMap((nom) =>
    nom === 'web' ? ['web', 'web --statique'] : nom === 'programme' ? ['programme', 'programme --natif', 'programme --wasm'] : [nom],
  );
}

/**
 * Lit « --cible » et les options « --statique », « --natif », « --wasm » (et « --sans-construire », qui ne va qu'avec
 * un programme natif), et rend le nom interne de la cible, ou une erreur en français qui dit quoi écrire.
 */
export function lireLaCible(arguments_: readonly string[]): LectureDeLaCible {
  const position = arguments_.indexOf('--cible');
  const ecrite = position === -1 ? undefined : arguments_[position + 1];
  const formes = formesMontrees();
  if (ecrite === undefined) {
    return { erreur: `Précisez la cible avec ${formes.slice(0, -1).map((f) => `--cible ${f}`).join(', ')} ou --cible ${formes.at(-1)}.` };
  }
  if (ecrite === 'mobile') {
    // L'ancienne cible Expo : les applications iPhone et Android sont produites en natif.
    return { erreur: 'La cible « mobile » (Expo) a été retirée : compilez avec --cible apple pour iPhone, iPad et Mac, et --cible android pour Android.' };
  }
  const cible = nomInterne(ecrite);
  if (cible === undefined) return { erreur: `La cible « ${ecrite} » n'existe pas. Cibles disponibles : ${NOMS_DES_CIBLES.join(', ')} (et --cible web --statique, --cible programme --natif, --cible programme --wasm).` };

  const statique = arguments_.includes('--statique');
  const natif = arguments_.includes('--natif');
  const wasm = arguments_.includes('--wasm');
  if (statique && cible !== 'web' && cible !== 'statique') return { erreur: 'L\'option --statique ne va qu\'avec --cible web.' };
  if (natif && cible !== 'programme' && cible !== 'c') return { erreur: 'L\'option --natif ne va qu\'avec --cible programme.' };
  if (wasm && cible !== 'programme' && cible !== 'c') return { erreur: 'L\'option --wasm ne va qu\'avec --cible programme.' };
  if (cible === 'programme' && !natif && !wasm && arguments_.includes('--sans-construire')) {
    return { erreur: 'L\'option --sans-construire ne va qu\'avec un programme natif : ajoutez --natif (--cible programme --natif --sans-construire).' };
  }
  if (cible === 'web' && statique) return { cible: 'statique' };
  if (cible === 'programme' && (natif || wasm)) return { cible: 'c' };
  return { cible };
}

/** Le nom d'une cible tel qu'on l'écrit dans la commande : « web --statique » pour le site statique, « linux »… */
export function nomMontre(cible: string, options: { wasm?: boolean } = {}): string {
  if (cible === 'c') return options.wasm ? 'programme --wasm' : 'programme --natif';
  return cible in ANCIENS_NOMS ? ANCIENS_NOMS[cible as keyof typeof ANCIENS_NOMS] : cible;
}
