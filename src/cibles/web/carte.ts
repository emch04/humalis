/** La carte sur le web : le CSS commun au moteur Humalis et au site statique (Leaflet est recopié par chaque cible). */

/** Le CSS de la carte : la zone a une hauteur, la liste des lieux est lue mais pas vue (l'auteur la montre avec son CSS). */
export const CARTE_CSS = `.humalis-carte { margin: 1rem 0; }
.humalis-carte-zone { position: relative; z-index: 0; height: 24rem; max-height: 70vh; border-radius: 0.5rem; overflow: hidden; }
/* Le style des liens de la page ne doit pas déformer les commandes et l'attribution de Leaflet. */
.humalis-page .humalis-carte .leaflet-control-attribution a { display: inline; width: auto; margin: 0; }
.humalis-page .humalis-carte .leaflet-bar a { display: block; width: 30px; margin: 0; }
.humalis-carte-repere { background: none; border: none; }
.humalis-carte-repere svg { fill: var(--humalis-rouge, #d6361e); }
.humalis-carte-lieux { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; list-style: none; }`;
