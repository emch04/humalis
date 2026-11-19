/**
 * « avec style "allume" si nuit » : une classe CSS qui suit une condition. Le navigateur l'applique tel quel
 * (web, site statique, moteur, bureau) ; les applications natives traduisent les classes en modificateurs au
 * moment de compiler, et ne savent pas encore les faire suivre une condition. Elles le disent, ligne par ligne,
 * au lieu de produire une application où le style ne changerait jamais.
 */
import type { Application } from '../../ri/types.js';

/** Les éléments et les blocs qui portent « avec style "…" si … », avec leur ligne et leurs classes. */
export function stylesConditionnels(application: Application): { ligne: number; classes: string[] }[] {
  const trouves: { ligne: number; classes: string[] }[] = [];
  const parcourir = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(parcourir);
    else if (v && typeof v === 'object') {
      const o = v as { type?: unknown; classesSi?: { classes: string[] }[]; ligne?: number };
      if ((o.type === 'element' || o.type === 'bloc') && o.classesSi?.length) trouves.push({ ligne: o.ligne ?? 0, classes: o.classesSi.flatMap((c) => c.classes) });
      for (const x of Object.values(o)) parcourir(x);
    }
  };
  parcourir([application.ecrans, application.composants, application.disposition]);
  return trouves;
}

/** La phrase du refus : « avec style "allume" si … » n'est pas encore fait pour cette cible. */
export const refusStyleConditionnel = (classes: string[], cible: string) =>
  `« avec style "${classes.join(' ')}" si … » : un style qui suit une condition n'est pas encore produit pour ${cible}. Écrivez deux éléments, l'un dans « si … : », l'autre dans « sinon : »`;
