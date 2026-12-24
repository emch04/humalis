import type { Application } from '../../ri/types.js';

/**
 * Les variables partagées qu'une forme lit hors de l'application (un widget, une activité, une tuile, une commande vocale), directement
 * ou par une fonction ou un composant. Les autres restent dans l'application : ce que l'extension lit est rangé à part, sans chiffrement.
 */
export function valeursLuesDehors(application: Application): Set<string> {
  const f = application.formes;
  let texte = JSON.stringify([f?.widgets ?? [], f?.activites ?? [], f?.tuiles ?? [], f?.commandesVocales ?? []]);
  const reste = [...application.fonctions, ...application.composants];
  for (let ajout = true; ajout;) {
    ajout = false;
    for (let i = reste.length - 1; i >= 0; i--) {
      if (!texte.includes(JSON.stringify(reste[i]!.nom))) continue;
      texte += JSON.stringify(reste[i]);
      reste.splice(i, 1);
      ajout = true;
    }
  }
  return new Set(application.partages.map((p) => p.nom).filter((nom) => texte.includes(JSON.stringify(nom))));
}
