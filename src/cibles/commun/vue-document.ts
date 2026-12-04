/**
 * « vue document modele avec description "…" » : un document écrit par le programme, montré dans un cadre isolé.
 *
 * Toujours : ni réseau (seules les images, polices et sons en `data:` et les styles du document), ni formulaire envoyé,
 * ni fenêtre ouverte, ni navigation de la page, ni accès à la page, à ses cookies ou à sa mémoire (le cadre n'a pas
 * d'origine à lui : `sandbox` sans `allow-same-origin`). Par défaut, pas de scripts ; « avec scripts » laisse tourner
 * ceux du document, toujours sans réseau.
 *
 * Sur le web : sans scripts, un cadre `srcdoc` sans aucun droit ; la politique du site s'y ajoute à celle du document.
 * Avec scripts, un `srcdoc` hériterait de la politique du site, qui refuse les scripts écrits dans une page : le cadre
 * ouvre la page relais (`humalis/apercu.html`, sa propre politique dans `_headers`) et lui envoie le document par un
 * message ; elle ne l'accepte que de la page qui la contient, une seule fois, et seulement quand elle n'a aucune
 * origine (dans le bac à sable du site) : un autre site qui l'encadre ne lui fait rien écrire à l'origine du site, même
 * chez un hébergeur qui ne lit pas `_headers`. La politique du document isolé est aussi
 * écrite en tête du document lui-même : chez un hébergeur qui ne lit pas `_headers`, le réseau reste coupé.
 */
import type { Application } from '../../ri/types.js';

/** La politique d'un document isolé : rien ne se charge ni ne part ; les scripts écrits dans le document, s'ils sont permis. */
export const POLITIQUE_DOCUMENT_ISOLE = (scripts: boolean): string =>
  [
    "default-src 'none'",
    ...(scripts ? ["script-src 'unsafe-inline'"] : []),
    "style-src 'unsafe-inline'",
    'img-src data:',
    'font-src data:',
    'media-src data:',
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ');

/** La politique de la page relais (servie par `_headers`) : celle du document, et seul le site peut l'encadrer. */
export const POLITIQUE_RELAIS = `${POLITIQUE_DOCUMENT_ISOLE(true)}; frame-ancestors 'self'`;

/** Le chemin de la page relais dans le site produit. */
export const CHEMIN_RELAIS = 'humalis/apercu.html';

/** La page relais : elle reçoit le document de la page qui la contient, une seule fois, et l'écrit. */
export const RELAIS_APERCU_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>Aperçu</title>
</head>
<body>
<!-- Produit par Humalis : l'aperçu d'une « vue document … avec scripts ». Le document arrive de la page qui contient ce
     cadre, une seule fois ; ce fichier est servi avec sa propre politique de contenu (ni réseau ni formulaire). -->
<script>
addEventListener('message', function recevoir(evenement) {
  // Seulement dans le cadre isolé du site, qui n'a aucune origine (bac à sable sans « allow-same-origin ») : encadrée
  // par un autre site ou ouverte seule, cette page a l'origine du site, et n'écrit rien de ce qu'on lui envoie.
  if (self.origin !== 'null' || parent === self) return;
  if (evenement.source !== parent || typeof evenement.data !== 'string') return;
  removeEventListener('message', recevoir);
  document.open();
  document.write(evenement.data);
  document.close();
});
</script>
</body>
</html>
`;

/** Les blocs de `_headers` de la page relais : sa politique remplace celle du site (adresse avec et sans « .html »). */
export function entetesRelais(): string {
  return ['/humalis/apercu.html', '/humalis/apercu']
    .map((chemin) => `${chemin}\n  ! Content-Security-Policy\n  Content-Security-Policy: ${POLITIQUE_RELAIS}\n`)
    .join('');
}

/** Le document avec sa politique en tête (après « <!doctype … » s'il y en a un, pour ne pas changer de mode). */
export function documentIsole(html: string, scripts: boolean): string {
  const politique = `<meta http-equiv="Content-Security-Policy" content="${POLITIQUE_DOCUMENT_ISOLE(scripts)}">`;
  const debut = /^\s*<!doctype[^>]*>/i.exec(html);
  return debut ? debut[0] + politique + html.slice(debut[0].length) : politique + html;
}

/**
 * L'outil des pages : le conteneur porte le document (`data-document`), « avec scripts » (`data-scripts`), le titre du
 * cadre (`data-titre`) et l'adresse de la page relais (`data-relais`). Le cadre est rebâti à chaque nouveau document.
 */
export const VUE_DOCUMENT_JS = `function documentIsoleHumalis(html, scripts) {
  const politique = '<meta http-equiv="Content-Security-Policy" content="' + (scripts ? ${JSON.stringify(POLITIQUE_DOCUMENT_ISOLE(true))} : ${JSON.stringify(POLITIQUE_DOCUMENT_ISOLE(false))}) + '">';
  const debut = /^\\s*<!doctype[^>]*>/i.exec(html);
  return debut ? debut[0] + politique + html.slice(debut[0].length) : politique + html;
}

function activerVueDocument(conteneur) {
  if (conteneur.hasAttribute('data-humalis-vue-document-actif')) return;
  conteneur.setAttribute('data-humalis-vue-document-actif', '');
  let dernier;
  const batir = () => {
    const html = conteneur.getAttribute('data-document') ?? '';
    const scripts = conteneur.hasAttribute('data-scripts');
    const cle = (scripts ? '1' : '0') + html;
    if (cle === dernier) return;
    dernier = cle;
    const contenu = documentIsoleHumalis(html, scripts);
    const cadre = document.createElement('iframe');
    cadre.setAttribute('class', 'humalis-vue-document-cadre');
    cadre.setAttribute('title', conteneur.getAttribute('data-titre') ?? '');
    cadre.setAttribute('referrerpolicy', 'no-referrer');
    // Les droits du cadre sont posés avant son contenu ; jamais allow-same-origin.
    cadre.setAttribute('sandbox', scripts ? 'allow-scripts' : '');
    if (scripts) {
      cadre.addEventListener('load', () => cadre.contentWindow?.postMessage(contenu, '*'), { once: true });
      cadre.setAttribute('src', conteneur.getAttribute('data-relais') || '/${CHEMIN_RELAIS}');
    } else {
      cadre.srcdoc = contenu;
    }
    conteneur.replaceChildren(cadre);
  };
  batir();
  new MutationObserver(batir).observe(conteneur, { attributes: true, attributeFilter: ['data-document', 'data-scripts'] });
}`;

/** Le site statique redessine la page : chaque vue document est rebâtie après le dessin. */
export const VUES_DOCUMENT_STATIQUE_JS = `function activerVuesDocument() {
  for (const conteneur of document.querySelectorAll('[data-humalis-vue-document]')) activerVueDocument(conteneur);
}`;

/** Le CSS des vues document. */
export const CSS_VUE_DOCUMENT = `.humalis-vue-document { display: flex; flex-direction: column; margin: 1rem 0; min-height: 24rem; }
.humalis-vue-document-cadre { flex: 1; width: 100%; min-height: 24rem; border: 1px solid rgb(138 138 144 / 0.5); border-radius: 0.5rem; background: #ffffff; }`;

/** Les vues document des pages et des composants : y en a-t-il, et l'une d'elles a-t-elle des scripts ? */
export function vuesDocument(application: Application): { presente: boolean; scripts: boolean } {
  let presente = false;
  let scripts = false;
  const parcourir = (valeur: unknown): void => {
    if (Array.isArray(valeur)) valeur.forEach(parcourir);
    else if (valeur !== null && typeof valeur === 'object') {
      const objet = valeur as Record<string, unknown>;
      if (objet.type === 'widget' && objet.genre === 'vueDocument') {
        presente = true;
        if ((objet.reglages as { scripts?: boolean } | undefined)?.scripts) scripts = true;
      }
      Object.values(objet).forEach(parcourir);
    }
  };
  parcourir([application.ecrans, application.composants, application.disposition]);
  return { presente, scripts };
}
