import type { NoeudVue } from '../../ri/types.js';

/**
 * « colonne avec defilement interne depuis le bas : » : un fil (une conversation, un journal) qui s'ouvre sur sa fin et suit
 * ce qui s'ajoute, un dernier message qui grandit compris. La personne remonte pour relire : il ne bouge plus. Elle revient
 * en bas : il suit de nouveau.
 *
 * Remonter se reconnaît au sens du mouvement, pas à la distance : un contenu qui grandit éloigne le bas sans que personne
 * n'ait bougé, et ne doit pas faire croire qu'on est remonté. Le bas se rejoint d'un coup, avant que l'image ne soit
 * dessinée : pas d'animation qui courrait après une réponse écrite mot à mot.
 */
export const SUIVRE_LA_FIN_JS = String.raw`
  /** « defilement interne depuis le bas » : suit la fin du contenu tant que la personne y est. Rend de quoi arrêter. */
  function suivreLaFin(zone, depart = { enBas: true, haut: 0 }, garder = () => {}) {
    const PRES = 24;
    let enBas = depart.enBas, dernier = depart.haut;
    const reste = () => zone.scrollHeight - zone.clientHeight - zone.scrollTop;
    const placer = () => {
      if (enBas && reste() > 0) zone.scrollTop = zone.scrollHeight;
      dernier = zone.scrollTop;
    };
    const bouge = () => {
      const haut = zone.scrollTop;
      // Vers le haut : la personne relit (ou le contenu a raccourci, et l'on est encore tout en bas). Vers le bas : elle revient.
      if (haut < dernier) enBas = reste() <= 1;
      else if (reste() <= PRES) enBas = true;
      dernier = haut;
      garder({ enBas, haut });
    };
    const tailles = new ResizeObserver(placer);
    const regarder = () => {
      for (const enfant of zone.children) tailles.observe(enfant);
      placer();
    };
    // Un texte qui s'allonge, un message de plus, une image qui arrive, la zone elle-même (le clavier d'un téléphone).
    const contenu = new MutationObserver(regarder);
    tailles.observe(zone);
    contenu.observe(zone, { childList: true, subtree: true, characterData: true });
    zone.addEventListener('scroll', bouge, { passive: true });
    if (!enBas) zone.scrollTop = dernier;
    regarder();
    return () => {
      tailles.disconnect();
      contenu.disconnect();
      zone.removeEventListener('scroll', bouge);
    };
  }
`;

/** Le site statique redessine toute la page à chaque changement : chaque fil, dans l'ordre, retrouve sa place. */
export const SUIVRE_LES_FILS_JS = String.raw`
  const fils = [];
  function suivreLesFils() {
    for (const fil of fils) fil.arreter();
    const places = fils.map((fil) => fil.place);
    fils.length = 0;
    document.querySelectorAll('.humalis-defilement-bas').forEach((zone, i) => {
      const fil = { place: places[i] ?? { enBas: true, haut: 0 }, arreter: () => {} };
      fils.push(fil);
      fil.arreter = suivreLaFin(zone, fil.place, (place) => { fil.place = place; });
    });
  }
`;

/** « defilement interne » : la zone défile seule ; « depuis le bas », elle suit sa fin. undefined : le bloc ne défile pas. */
export function defilementDe(options: { nom: string; valeur: string }[]): { depuisLeBas: boolean } | undefined {
  const valeur = options.find((o) => o.nom === 'defilement')?.valeur;
  return valeur === 'interne' || valeur === 'bas' ? { depuisLeBas: valeur === 'bas' } : undefined;
}

/**
 * Le nœud est une zone qui défile, ou en contient une : dans un bloc de hauteur limitée, il prend la place qui reste au lieu
 * de s'étaler. Une fenêtre a sa propre place ; un composant garde la sienne (sa zone s'arrête à la hauteur visible).
 */
export function contientZoneDefilante(noeud: NoeudVue): boolean {
  switch (noeud.type) {
    case 'bloc':
      return defilementDe(noeud.options) !== undefined || noeud.corps.some(contientZoneDefilante);
    case 'formulaire':
    case 'repetition':
      return noeud.corps.some(contientZoneDefilante);
    case 'condition':
      return [...noeud.alors, ...noeud.sinon].some(contientZoneDefilante);
    default:
      return false;
  }
}
