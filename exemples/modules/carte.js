// Un module JavaScript écrit à la main, utilisé depuis exemples/vitrine.humalis
// avec « utiliser module "Carte" depuis "./modules/carte.js" ».
// Il reçoit l'élément où dessiner et ses propriétés ; il sait se mettre à jour lui-même.
export default function Carte(element, { titre, prix }) {
  const carte = document.createElement('article');
  carte.dataset.carte = '';
  carte.style.cssText = 'border: 1px solid #8a8a90; border-radius: 0.75rem; padding: 1rem; margin: 1rem 0;';
  const nom = document.createElement('strong');
  const detail = document.createElement('p');
  carte.append(nom, detail);
  element.append(carte);

  const dessiner = (proprietes) => {
    nom.textContent = proprietes.titre;
    detail.textContent = proprietes.prix === undefined ? '' : `À partir de ${proprietes.prix} €`;
    detail.hidden = proprietes.prix === undefined;
  };
  dessiner({ titre, prix });

  return {
    mettreAJour: dessiner,
    detruire: () => carte.remove(),
  };
}
