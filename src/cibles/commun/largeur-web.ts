/**
 * « bloc avec largeur reglable dans largeur_menu : » sur le web, commun au moteur et au statique. Le bord du bloc, du côté de
 * son voisin, se glisse, et le voisin prend la place qui reste ; les flèches font pareil. Un double-clic ou la touche Début rend
 * la largeur de départ : celle que la variable déclare, ou celle du CSS quand elle part de « rien ».
 * Les limites sont celles du CSS (min-width, max-width), et la place dont les voisins ont besoin.
 * `garder` : comment le moteur de rendu écrit la variable (« executer(…) » redessine la page statique après).
 */
export const largeurJs = (garder: string): string => String.raw`
let aidesDeLargeur = 0;
/** « largeur reglable » : pose la poignée et tient la largeur gardée. Rend le bloc ; « largeurHumalis » relit la variable. */
function largeurReglable(bloc, { lire, ecrire, depart: largeurDeDepart, nom, aide, repere }) {
  const poignee = document.createElement('div');
  for (const [cle, valeur] of Object.entries({ class: 'humalis-largeur', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'data-humalis': repere })) poignee.setAttribute(cle, valeur);
  // L'aide est un texte caché, que le lecteur d'écran lit après le nom.
  const texteDAide = aide ? document.createElement('span') : null;
  if (texteDAide) {
    texteDAide.hidden = true;
    texteDAide.id = 'humalis-aide-' + (aidesDeLargeur += 1);
    poignee.append(texteDAide);
    poignee.setAttribute('aria-describedby', texteDAide.id);
  }
  /** Le nom et l'aide suivent leurs variables. */
  const nommer = () => {
    poignee.setAttribute('aria-label', nom());
    if (texteDAide) texteDAide.textContent = aide();
  };
  nommer();
  const garder = ${garder};
  let cote = null, vu = '', depart = null, courante = null;
  const poser = (n) => {
    bloc.style.width = n === null ? '' : n + 'px';
    bloc.style.flex = n === null ? '' : '0 0 auto';
    bloc.style.boxSizing = n === null ? '' : 'border-box';
  };
  const gardee = () => {
    const n = lire();
    return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
  };
  /** Les voisins à côté du bloc ; au-dessus ou en dessous (un téléphone), ils ne comptent pas. */
  const voisins = () => {
    const b = bloc.getBoundingClientRect();
    return [...(bloc.parentElement?.children ?? [])].filter((e) => e !== bloc && !['absolute', 'fixed'].includes(getComputedStyle(e).position)).map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.top < b.bottom - 1 && r.bottom > b.top + 1);
  };
  const minimum = (e, place) => {
    const v = getComputedStyle(e).minWidth, n = Number.parseFloat(v);
    return !(n > 0) ? 120 : v.endsWith('%') ? (place * n) / 100 : n;
  };
  const bornes = () => {
    const place = bloc.parentElement.clientWidth, v = getComputedStyle(bloc).maxWidth, n = Number.parseFloat(v);
    const min = minimum(bloc, place), maximum = Number.isNaN(n) ? Infinity : v.endsWith('%') ? (place * n) / 100 : n;
    return { min, max: Math.max(min, Math.min(maximum, place - voisins().reduce((somme, { e }) => somme + minimum(e, place), 0))) };
  };
  const tenir = (n) => {
    const { min, max } = bornes();
    return Math.round(Math.min(max, Math.max(min, n)));
  };
  const dire = () => {
    const { min, max } = bornes();
    for (const [cle, n] of [['now', bloc.getBoundingClientRect().width], ['min', min], ['max', max]]) poignee.setAttribute('aria-value' + cle, String(Math.round(n)));
  };
  /** Le voisin prend toute la place qui reste, sauf si le CSS a déjà choisi qui s'étire. */
  let etire = null;
  const partager = () => {
    if (etire) etire.style.flex = '';
    etire = null;
    if (!getComputedStyle(bloc.parentElement).display.endsWith('flex')) return;
    const autres = voisins(), b = bloc.getBoundingClientRect();
    if (autres.some(({ e }) => Number.parseFloat(getComputedStyle(e).flexGrow) > 0)) return;
    etire = autres.find(({ r }) => (cote === 'droite' ? r.left >= b.right - 1 : r.right <= b.left + 1))?.e ?? null;
    if (etire) etire.style.flex = '1 1 0%';
  };
  /** D'abord la mise en page du CSS : elle dit s'il y a un voisin, et de quel côté. */
  const placer = () => {
    nommer();
    if (!bloc.isConnected || depart) return;
    poser(null);
    const b = bloc.getBoundingClientRect(), autres = voisins();
    cote = b.width === 0 ? null : autres.some(({ r }) => r.left >= b.right - 1) ? 'droite' : autres.some(({ r }) => r.right <= b.left + 1) ? 'gauche' : null;
    poignee.hidden = cote === null;
    if (cote === null) {
      if (etire) etire.style.flex = '';
      etire = null;
      return;
    }
    partager();
    poignee.style.left = cote === 'gauche' ? '0' : '';
    poignee.style.right = cote === 'droite' ? '0' : '';
    if (getComputedStyle(bloc).position === 'static') bloc.style.position = 'relative';
    const n = gardee();
    if (n !== null) poser(tenir(n));
    dire();
  };
  // Une fenêtre qui change, un bloc qui réapparaît, un voisin de plus : la largeur du parent ou la présence du bloc.
  const tailles = new ResizeObserver(() => {
    const parent = bloc.parentElement;
    if (!parent) return;
    tailles.observe(parent);
    const etat = parent.clientWidth + '/' + (bloc.getClientRects().length > 0) + '/' + parent.children.length;
    if (etat === vu) return;
    vu = etat;
    placer();
  });
  poignee.addEventListener('pointerdown', (evenement) => {
    if (!evenement.isPrimary || evenement.button !== 0) return;
    evenement.preventDefault();
    evenement.stopPropagation();
    poignee.focus();
    poignee.setPointerCapture(evenement.pointerId);
    depart = { x: evenement.clientX, largeur: bloc.getBoundingClientRect().width };
    courante = null;
  });
  poignee.addEventListener('pointermove', (evenement) => {
    if (!depart || (courante === null && Math.abs(evenement.clientX - depart.x) < 2)) return;
    courante = tenir(depart.largeur + (cote === 'droite' ? 1 : -1) * (evenement.clientX - depart.x));
    poser(courante);
    dire();
  });
  const finir = (gardee) => () => {
    if (!depart) return;
    depart = null;
    if (courante !== null && gardee) garder(courante);
    else if (courante !== null) placer();
    courante = null;
  };
  poignee.addEventListener('pointerup', finir(true));
  poignee.addEventListener('pointercancel', finir(false));
  poignee.addEventListener('dblclick', () => garder(largeurDeDepart));
  poignee.addEventListener('keydown', (evenement) => {
    const sens = { ArrowRight: 1, ArrowLeft: -1 }[evenement.key];
    if (evenement.key !== 'Home' && !sens) return;
    evenement.preventDefault();
    garder(sens ? tenir(bloc.getBoundingClientRect().width + (cote === 'droite' ? 1 : -1) * sens * (evenement.shiftKey ? 80 : 20)) : largeurDeDepart);
  });
  const n = gardee();
  if (n !== null) poser(n);
  bloc.append(poignee);
  tailles.observe(bloc);
  bloc.largeurHumalis = { placer, arreter: () => { tailles.disconnect(); poignee.remove(); } };
  return bloc;
}
`;

export const CSS_LARGEUR = `.humalis-largeur { position: absolute; top: 0; bottom: 0; z-index: 2; width: 10px; cursor: col-resize; touch-action: none; user-select: none; }
.humalis-largeur[hidden] { display: none; }
.humalis-largeur::after { content: ""; position: absolute; top: 0; bottom: 0; left: 4px; width: 2px; background: currentColor; opacity: 0; }
.humalis-largeur:is(:hover, :active)::after { opacity: .35; }
.humalis-largeur:focus { outline: none; }
.humalis-largeur:focus-visible::after { left: 3px; width: 3px; opacity: .8; }
@media (prefers-reduced-motion: no-preference) { .humalis-largeur::after { transition: opacity .15s; } }`;
