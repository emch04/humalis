import type { Application } from '../../ri/types.js';

/** « case a cocher "Notifications" avec interrupteur » : la même case, dessinée en glissière sur le site et le bureau. */
const CSS_INTERRUPTEUR = `
.humalis-interrupteur input { appearance: none; -webkit-appearance: none; box-sizing: border-box; position: relative; flex: none; width: 2.5rem; height: 1.5rem; margin: 0; border: 1px solid transparent; border-radius: 999px; background: #76767c; cursor: pointer; }
.humalis-interrupteur input::before { content: ""; position: absolute; top: 2px; left: 2px; width: calc(1.5rem - 6px); height: calc(1.5rem - 6px); border-radius: 50%; background: #ffffff; }
.humalis-interrupteur input:checked { background: var(--humalis-bleu); }
.humalis-interrupteur input:checked::before { translate: 1rem 0; }
.humalis-interrupteur input:dir(rtl):checked::before { translate: -1rem 0; }
.humalis-interrupteur input:disabled { opacity: 0.5; cursor: not-allowed; }
@media (forced-colors: active) { .humalis-interrupteur input { border-color: ButtonText; } .humalis-interrupteur input::before { background: ButtonText; } }
@media (prefers-reduced-motion: no-preference) { .humalis-interrupteur input, .humalis-interrupteur input::before { transition: background-color 0.15s, translate 0.15s; } }
`;

/** Le CSS des interrupteurs, seulement si l'application en a un. */
export const cssInterrupteur = (application: Pick<Application, 'ecrans' | 'composants' | 'disposition'>): string =>
  JSON.stringify([application.ecrans, application.composants, application.disposition]).includes('"interrupteur":true') ? CSS_INTERRUPTEUR : '';
