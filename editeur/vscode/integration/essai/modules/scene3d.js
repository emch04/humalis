// Un module JavaScript : il reçoit l'élément où dessiner et rend de quoi nettoyer.
export default function Scene3D(element) {
  return () => element.replaceChildren();
}
