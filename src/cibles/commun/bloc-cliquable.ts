import type { Application, NoeudVue } from '../../ri/types.js';

type Bloc = Extract<NoeudVue, { type: 'bloc' }>;
type Element = Extract<NoeudVue, { type: 'element' }>;

/**
 * « ligne avec nom "Ouvrir {p.nom}" et cliquable : » : le bloc contient un bouton de ce nom, qui le couvre. Sur le site,
 * c'est lui que lisent le clavier et le lecteur d'écran ; les cibles natives le retirent et rendent le bloc cliquable.
 */
export const boutonDuBloc = (bloc: Bloc): Element | undefined => bloc.corps.find((n): n is Element => n.type === 'element' && n.reglages?.couvre === true);

/** Le même bloc, sans son bouton. */
export const sansBoutonDuBloc = (bloc: Bloc): Bloc => (boutonDuBloc(bloc) ? { ...bloc, corps: bloc.corps.filter((n) => !(n.type === 'element' && n.reglages?.couvre)) } : bloc);

const CSS_BLOC_CLIQUABLE = `
:where(.humalis-cliquable) { position: relative; }
.humalis-cliquable > .humalis-couvre { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; min-width: 0; min-height: 0; margin: 0; padding: 0; border: 0; border-radius: inherit; background: none; box-shadow: none; color: transparent; font-size: 0; opacity: 1; cursor: pointer; }
.humalis-cliquable > .humalis-couvre:focus-visible { outline: 2px solid var(--humalis-encre); outline-offset: 2px; }
/* Un bouton, un lien ou un champ du bloc garde son propre clic : il passe devant. */
.humalis-cliquable :where(a, button, input, select, textarea, label, summary, audio, video, iframe):where(:not(.humalis-couvre)) { position: relative; z-index: 2; }
`;

/** Le CSS des blocs cliquables, seulement si l'application en a un. */
export const cssBlocCliquable = (application: Pick<Application, 'ecrans' | 'composants' | 'disposition'>): string =>
  JSON.stringify([application.ecrans, application.composants, application.disposition]).includes('"couvre":true') ? CSS_BLOC_CLIQUABLE : '';
