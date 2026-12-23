import type { NoeudVue } from '../../ri/types.js';

type Bloc = Extract<NoeudVue, { type: 'bloc' }>;

/** Les « action en glissant » d'une ligne de boucle ; dans une page dessinée, aussi celles écrites dans le bloc de la ligne. */
export function actionsDeLaLigne(corps: NoeudVue[], dessinee: boolean): Bloc[] {
  return corps.flatMap((n) => (n.type !== 'bloc' ? [] : n.natif?.genre === 'glisser' ? [n] : dessinee && !n.natif ? n.corps.filter((d): d is Bloc => d.type === 'bloc' && d.natif?.genre === 'glisser') : []));
}
