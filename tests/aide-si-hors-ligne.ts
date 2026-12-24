import { atelier } from './aide-serveur-coupe.js';

/** Le même atelier, où le programme dit lui-même qu'il est hors ligne. */
export const atelierHorsLigne = (base: string): string => {
  const source = atelier(base), ici = '    champ "Nom"\n';
  if (!source.includes(ici)) throw new Error('aide-serveur-coupe.ts a changé');
  return source.replace(ici, `${ici}    si hors ligne :
        texte "Hors ligne"
    bouton "Etat"
    quand l'utilisateur clique sur "Etat" :
        variable quand_lu = "jamais lu" si derniere lecture est rien sinon "lu à {heure de derniere lecture}"
        si hors ligne :
            changer suite par "hors ligne, {quand_lu}"
        sinon :
            changer suite par "en ligne, {quand_lu}"
`);
};
