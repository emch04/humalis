import type { NoeudVue, ThemeRI } from '../../ri/types.js';

/**
 * Les boutons des « action en glissant » d'une ligne de boucle, d'un côté. Un « si » est gardé autour des siens : l'action suit alors
 * l'état de la ligne. Dans une page dessinée, celles écrites dans le bloc de la ligne comptent aussi. Un bloc « sur ios : » est
 * traversé s'il vise `os` ; sans `os`, il est gardé autour des siens.
 */
export function actionsDeLaLigne(corps: NoeudVue[], dessinee: boolean, sens?: 'droite', os?: string): NoeudVue[] {
  return corps.flatMap((n): NoeudVue[] => {
    if (n.type === 'bloc' && n.plateforme !== undefined) {
      if (os !== undefined) return n.plateforme === os ? actionsDeLaLigne(n.corps, dessinee, sens, os) : [];
      const siennes = actionsDeLaLigne(n.corps, dessinee, sens);
      return siennes.length ? [{ ...n, corps: siennes }] : [];
    }
    if (n.type === 'bloc') return n.natif?.genre === 'glisser' ? (n.natif.sens === sens ? n.corps : []) : dessinee && !n.natif ? actionsDeLaLigne(n.corps, false, sens, os) : [];
    if (n.type !== 'condition') return [];
    const alors = actionsDeLaLigne(n.alors, dessinee, sens, os), sinon = actionsDeLaLigne(n.sinon, dessinee, sens, os);
    return alors.length || sinon.length ? [{ ...n, alors, sinon }] : [];
  });
}

/** « couleur rouge » et « couleur marque » du thème : ce que montrent les actions d'une page dessinée, à gauche et à droite. */
export function couleursDesActions(theme: ThemeRI | undefined): ('rouge' | 'marque')[] {
  return (['rouge', 'marque'] as const).filter((nom) => theme?.couleurs.some((c) => c.nom === nom));
}

/** « sur telephone : », « sur tablette : », « sur ordinateur : » : les appareils que ce bloc nomme. */
export function appareilsDuBloc(bloc: Extract<NoeudVue, { type: 'bloc' }>): string[] {
  return bloc.options.filter((o) => o.nom === 'sur').map((o) => String(o.valeur));
}
