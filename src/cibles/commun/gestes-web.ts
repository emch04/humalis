/**
 * Les gestes sur le web, communs au moteur, au statique et à React : glisser sur un bloc (« glisse vers la gauche
 * sur "x" ») et zoomer sur une image (« image … et zoom »). Chaque fonction se branche une fois par élément ; un
 * nouvel appel ne fait que mettre à jour les gestes (le dessin suivant d'une page).
 * `appeler` : comment le moteur de rendu lance une action (« executer(faire) » redessine la page après).
 */
export function gestesJs(appeler: (faire: string) => string): string {
  return String.raw`
/** « glisse vers … sur "x" » : un geste d'au moins 50 pixels, plus long dans son sens que dans l'autre (doigt ou souris). */
function glisserHumalis(element, sens) {
  if (!element) return element;
  const dejaBranche = Boolean(element.humalisGestes);
  element.humalisGestes = sens;
  const horizontal = Boolean(sens.gauche || sens.droite);
  const vertical = Boolean(sens.haut || sens.bas);
  element.style.touchAction = horizontal && vertical ? 'none' : horizontal ? 'pan-y' : 'pan-x';
  if (dejaBranche) return element;
  let depart = null;
  element.addEventListener('pointerdown', (evenement) => {
    if (evenement.isPrimary) depart = { x: evenement.clientX, y: evenement.clientY };
  });
  element.addEventListener('pointercancel', () => { depart = null; });
  element.addEventListener('pointerup', (evenement) => {
    if (!depart || !evenement.isPrimary) return;
    const dx = evenement.clientX - depart.x;
    const dy = evenement.clientY - depart.y;
    depart = null;
    // Une image agrandie se déplace : le geste n'est pas pour la page.
    if (document.querySelector('[data-humalis-zoom="agrandie"]')) return;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 50) return;
    const gestes = element.humalisGestes;
    const faire = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? gestes.gauche : gestes.droite) : (dy < 0 ? gestes.haut : gestes.bas);
    if (!faire) return;
    // Un geste n'est pas un clic : le clic qui le suit est ignoré.
    const ignorer = (clic) => { clic.stopPropagation(); clic.preventDefault(); };
    element.addEventListener('click', ignorer, { capture: true, once: true });
    setTimeout(() => element.removeEventListener('click', ignorer, { capture: true }), 400);
    ${appeler('faire')};
  });
  return element;
}

/** « zoom » : pincer, toucher deux fois ou double clic, Ctrl + molette ; de 1 à 4 fois. Agrandie, l'image se déplace ; elle revient quand son adresse change. */
function zoomHumalis(image) {
  if (!image || image.humalisZoom) return image;
  image.humalisZoom = true;
  let echelle = 1;
  let x = 0;
  let y = 0;
  let source = image.getAttribute('src');
  let ecart = 0;
  let prise = null;
  const pointeurs = new Map();
  image.draggable = false;
  image.style.touchAction = 'pan-x pan-y';
  image.style.transformOrigin = 'center';
  const appliquer = () => {
    image.style.transform = echelle > 1 ? 'translate(' + x + 'px, ' + y + 'px) scale(' + echelle + ')' : '';
    image.style.cursor = echelle > 1 ? 'grab' : 'zoom-in';
    image.setAttribute('data-humalis-zoom', echelle > 1 ? 'agrandie' : 'oui');
    if (image.parentElement) image.parentElement.style.overflow = echelle > 1 ? 'hidden' : '';
  };
  const regler = (niveau) => {
    echelle = Math.min(4, Math.max(1, niveau));
    if (echelle === 1) { x = 0; y = 0; }
    appliquer();
  };
  new MutationObserver(() => {
    if (image.getAttribute('src') === source) return;
    source = image.getAttribute('src');
    regler(1);
  }).observe(image, { attributes: true, attributeFilter: ['src'] });
  image.addEventListener('dblclick', (evenement) => {
    evenement.preventDefault();
    regler(echelle > 1 ? 1 : 2);
  });
  image.addEventListener('wheel', (evenement) => {
    if (!evenement.ctrlKey) return;
    evenement.preventDefault();
    regler(echelle * (evenement.deltaY < 0 ? 1.2 : 1 / 1.2));
  }, { passive: false });
  image.addEventListener('pointerdown', (evenement) => {
    pointeurs.set(evenement.pointerId, { x: evenement.clientX, y: evenement.clientY });
    if (pointeurs.size === 2) {
      const [a, b] = [...pointeurs.values()];
      ecart = Math.hypot(a.x - b.x, a.y - b.y);
      evenement.stopPropagation();
    } else if (echelle > 1) {
      prise = { x: evenement.clientX - x, y: evenement.clientY - y };
      evenement.stopPropagation();
    }
  });
  image.addEventListener('pointermove', (evenement) => {
    if (!pointeurs.has(evenement.pointerId)) return;
    pointeurs.set(evenement.pointerId, { x: evenement.clientX, y: evenement.clientY });
    if (pointeurs.size === 2) {
      const [a, b] = [...pointeurs.values()];
      const nouvel = Math.hypot(a.x - b.x, a.y - b.y);
      if (ecart > 0) regler(echelle * (nouvel / ecart));
      ecart = nouvel;
    } else if (prise && echelle > 1) {
      x = evenement.clientX - prise.x;
      y = evenement.clientY - prise.y;
      appliquer();
    }
  });
  const fin = (evenement) => {
    pointeurs.delete(evenement.pointerId);
    if (pointeurs.size < 2) ecart = 0;
    if (pointeurs.size === 0) prise = null;
  };
  image.addEventListener('pointerup', fin);
  image.addEventListener('pointercancel', fin);
  appliquer();
  return image;
}
`;
}
