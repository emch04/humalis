/**
 * Ce que les pages du web (moteur Humalis et site statique) partagent pour les interactions : les gestionnaires du
 * programme, le nom des touches d'un raccourci, et les styles des fenêtres, du « Voir plus » et du glisser-déposer.
 */

import { sousActions } from '../../ri/actions.js';
import type { Action, Application, Gestionnaire, NoeudVue } from '../../ri/types.js';

/** Tous les gestionnaires d'événements du programme : pages, boucles, composants. */
export function gestionnairesDuProgramme(application: Application): Gestionnaire[] {
  const dans = (noeuds: NoeudVue[]): Gestionnaire[] =>
    noeuds.flatMap((n) =>
      n.type === 'repetition'
        ? [...n.gestionnaires, ...dans(n.corps)]
        : n.type === 'condition'
          ? [...dans(n.alors), ...dans(n.sinon)]
          : 'corps' in n && Array.isArray(n.corps)
            ? dans(n.corps as NoeudVue[])
            : [],
    );
  return [...application.ecrans, ...application.composants].flatMap((e) => [...e.gestionnaires, ...dans(e.vue)]);
}

/** Vrai si l'une de ces actions (blocs imbriqués compris) répond au test. */
export function contientAction(actions: Action[], test: (action: Action) => boolean): boolean {
  return actions.some((a) => test(a) || sousActions(a).some((liste) => contientAction(liste, test)));
}

/** Les noms des touches de Humalis pour le lecteur d'écran (aria-keyshortcuts) et pour l'œil (title). */
const TOUCHES_NOMMEES: Record<string, [string, string]> = {
  entree: ['Enter', 'Entrée'],
  echap: ['Escape', 'Échap'],
  espace: ['Space', 'Espace'],
  tab: ['Tab', 'Tab'],
  suppr: ['Delete', 'Suppr'],
  retour: ['Backspace', 'Retour arrière'],
  haut: ['ArrowUp', '↑'],
  bas: ['ArrowDown', '↓'],
  gauche: ['ArrowLeft', '←'],
  droite: ['ArrowRight', '→'],
  debut: ['Home', 'Début'],
  fin: ['End', 'Fin'],
  plus: ['+', '+'],
  moins: ['-', '-'],
};

/**
 * « controle+maj+a » → aria-keyshortcuts (« Control+Shift+A Meta+Shift+A » :
 * Ctrl, ou ⌘ sur Mac) et le texte montré (« Ctrl+Maj+A »).
 */
export function decrireTouches(touches: string): { aria: string; texte: string } {
  const morceaux = touches.split('+');
  const touche = morceaux.pop()!;
  const [aria, texte] = TOUCHES_NOMMEES[touche] ?? [touche.toUpperCase(), touche.toUpperCase()];
  const avec = (controle: string) =>
    [...morceaux.map((m) => (m === 'controle' ? controle : m === 'maj' ? 'Shift' : 'Alt')), aria].join('+');
  return {
    aria: morceaux.includes('controle') ? `${avec('Control')} ${avec('Meta')}` : avec('Control'),
    texte: [...morceaux.map((m) => (m === 'controle' ? 'Ctrl' : m === 'maj' ? 'Maj' : 'Alt')), texte].join('+'),
  };
}

/** Les styles des interactions utilisées, d'après le code produit (les couleurs ont leurs deux modes). */
export function cssInteractions(codes: string[]): string {
  const tout = codes.join('\n');
  const parties: string[] = [];
  if (/humalis-fenetre|confirmer\(/.test(tout)) parties.push(CSS_FENETRE);
  if (/humalis-voir-plus/.test(tout)) parties.push('.humalis-voir-plus { display: block; margin: 1rem auto; }\n.humalis-sentinelle { height: 1px; }');
  if (/humalis-deplacable/.test(tout)) parties.push(CSS_DEPLACER);
  if (/humalis-annonce-cachee/.test(tout)) parties.push(CSS_CACHE);
  if (/humalis-accords-agent/.test(tout)) parties.push(CSS_ACCORDS_AGENT);
  return parties.length ? `\n/* Les interactions (fenêtres, « Voir plus », glisser-déposer). */\n${parties.join('\n')}\n` : '';
}

const CSS_CACHE = '.humalis-annonce-cachee { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }';

const CSS_FENETRE = `html.humalis-fenetre-ouverte { overflow: hidden; }
.humalis-fenetre { border: none; border-radius: 0.75rem; padding: 0; max-width: min(32rem, calc(100% - 2rem)); background: var(--humalis-page); color: var(--humalis-encre); box-shadow: 0 12px 40px rgb(0 0 0 / 0.3); }
.humalis-fenetre::backdrop { background: rgb(0 0 0 / 0.45); }
.humalis-fenetre-contenu, .humalis-confirmation { position: relative; padding: 1.5rem; }
.humalis-fenetre-contenu h2 { margin-top: 0; padding-right: 2rem; }
.humalis-fenetre-fermer { position: absolute; top: 0.75rem; right: 0.75rem; margin: 0; padding: 0.25rem 0.6rem; line-height: 1; }
.humalis-confirmation-boutons { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
.humalis-confirmation-oui { background: var(--humalis-encre); color: var(--humalis-page); }
@media (prefers-reduced-motion: no-preference) {
  .humalis-fenetre[open] { animation: humalis-fondu 150ms ease-out; }
  @keyframes humalis-fondu { from { opacity: 0; transform: translateY(0.5rem); } }
}`;

const CSS_DEPLACER = `.humalis-liste-deplacable { list-style: none; margin: 0; padding: 0; }
.humalis-deplacable { touch-action: none; cursor: grab; user-select: none; border-radius: 0.375rem; }
.humalis-deplacable:focus-visible { outline: 2px solid var(--humalis-bleu); outline-offset: 2px; }
.humalis-pris { cursor: grabbing; opacity: 0.6; }
.humalis-insertion-avant { box-shadow: 0 -3px 0 var(--humalis-bleu); }
.humalis-insertion-apres { box-shadow: 0 3px 0 var(--humalis-bleu); }
${CSS_CACHE}`;

const CSS_ACCORDS_AGENT = `.humalis-accords-agent { position: fixed; right: 1rem; bottom: 1rem; z-index: 950; display: flex; flex-direction: column; gap: 0.75rem; max-width: min(28rem, calc(100vw - 2rem)); }
.humalis-accord-agent { background: var(--humalis-page); color: var(--humalis-encre); border: 1px solid var(--humalis-bordure, #cbd5e1); border-radius: 0.75rem; padding: 1rem 1.25rem; box-shadow: 0 10px 30px rgb(0 0 0 / 0.18); }
.humalis-accord-titre { margin: 0 0 0.35rem; font-weight: 600; }
.humalis-accord-detail, .humalis-accord-parametres { margin: 0 0 0.75rem; font-size: 0.95rem; }
/* Un argument par ligne. */
.humalis-accord-parametres { white-space: pre-line; }
.humalis-accord-boutons { display: flex; justify-content: flex-end; gap: 0.5rem; }
.humalis-accord-refuser { background: transparent; color: var(--humalis-encre); border: 1px solid var(--humalis-bordure, #cbd5e1); border-radius: 0.5rem; padding: 0.45rem 0.9rem; cursor: pointer; }
.humalis-accord-accepter { background: var(--humalis-encre); color: var(--humalis-page); border: 1px solid transparent; border-radius: 0.5rem; padding: 0.45rem 0.9rem; cursor: pointer; font-weight: 600; }
.humalis-accord-boutons button:disabled { opacity: 0.5; cursor: wait; }`;
