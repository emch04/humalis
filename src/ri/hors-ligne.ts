import type { Application } from './types.js';

/** « si hors ligne » : le programme le dit à sa façon, le message automatique ne se montre plus. « derniere lecture » seule n'y change rien. */
export function phrasesHorsLigne(application: Application): { condition: boolean; lecture: boolean } {
  const ecrit = JSON.stringify(application);
  return { condition: ecrit.includes('"type":"horsLigne"'), lecture: ecrit.includes('"type":"derniereLecture"') };
}
export type PhrasesHorsLigne = ReturnType<typeof phrasesHorsLigne>;
export const parleHorsLigne = (p: PhrasesHorsLigne): boolean => p.condition || p.lecture;
