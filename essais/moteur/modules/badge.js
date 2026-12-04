// Un module qui monte un Web Component : le contrat commun suffit, sans adaptateur propre.
import './mon-badge.js';

export default function Badge(element, proprietes) {
  const badge = document.createElement('mon-badge');
  badge.etiquette = proprietes.etiquette;
  element.append(badge);
  return {
    mettreAJour: (nouvelles) => {
      badge.etiquette = nouvelles.etiquette;
    },
    detruire: () => badge.remove(),
  };
}
