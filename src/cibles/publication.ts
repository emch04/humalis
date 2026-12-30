/**
 * Ce que le web et le site statique partagent pour la publication (plan
 * 2026-10-30-qualite-publication, parties 3 à 5) : le titre complété du nom
 * du site, les adresses complètes, robots.txt, le manifeste et les fichiers
 * recopiés (logo, image de partage).
 */
import type { SiteRI, ThemeRI } from '../ri/types.js';
import { contenuBinaire } from './binaire.js';
import { signerHtml } from './commun/signature.js';
import { dimensionsImage } from '../image/entete.js';

/** « Bienvenue » → « Bienvenue | Boutique Démo », sauf si le titre contient déjà le nom. */
export function titreComplet(titre: string, site: SiteRI | undefined): string {
  return site?.nom && !titre.includes(site.nom) ? `${titre} | ${site.nom}` : titre;
}

/** Une image du projet ou une adresse externe. */
export const estExterne = (chemin: string) => /^https?:\/\//.test(chemin);

/** Le chemin d'un fichier du projet dans le site produit : « ./partage/a.png » → « partage/a.png ». */
export function cheminPublie(chemin: string): string {
  const morceaux = chemin.replace(/\\/g, '/').split('/').filter((m) => m !== '' && m !== '.');
  // Un fichier hors du dossier du projet (« ../logo.png ») est publié à la racine, sous son nom.
  return morceaux.includes('..') ? morceaux[morceaux.length - 1] : morceaux.join('/');
}

/** L'adresse complète d'une image, pour og:image : les réseaux sociaux n'acceptent pas une adresse relative. */
export function adresseImage(chemin: string, adresse: string | undefined): string | undefined {
  if (estExterne(chemin)) return chemin;
  return adresse ? `${sansBarreFinale(adresse)}/${cheminPublie(chemin)}` : undefined;
}

export const sansBarreFinale = (adresse: string) => adresse.replace(/\/+$/, '');

export function typeImage(chemin: string): string {
  const extension = chemin.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', ico: 'image/x-icon' }[extension ?? ''] ?? 'image/png';
}

/**
 * robots.txt : ouvert avec le plan du site, ou fermé (« indexation non »). Les pages réservées n'y sont jamais nommées.
 * Ouvert, il le dit aussi aux IA (Content Signals, contentsignals.org) : le site peut apparaître dans les recherches
 * et servir de source à une réponse. L'entraînement des modèles n'est ni permis ni refusé ici.
 */
export function robotsTxt(site: SiteRI, adresse: string | undefined): string {
  if (!site.indexation) return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nContent-Signal: search=yes, ai-input=yes\nAllow: /\n${adresse ? `Sitemap: ${sansBarreFinale(adresse)}/sitemap.xml\n` : ''}`;
}

/**
 * Le manifeste : le nom et l'icône. Avec « hors ligne », le site s'installe comme une application (une fenêtre à
 * lui, depuis la racine) ; sans, il reste une page du navigateur.
 */
export function manifeste(site: SiteRI, images: Map<string, string> | undefined, racine: string, theme?: ThemeRI): string {
  const logo = site.logo && !estExterne(site.logo) ? site.logo : undefined;
  // Un SVG se dessine à toutes les tailles : « any » (sa viewBox n'est pas une taille en pixels, et une petite viewBox
  // ferait refuser l'installation). Une image en pixels donne sa vraie taille.
  const vectoriel = logo !== undefined && typeImage(logo) === 'image/svg+xml';
  const octets = logo && !vectoriel && images?.get(logo) ? Uint8Array.from(atob(images.get(logo)!), (c) => c.charCodeAt(0)) : undefined;
  const dimensions = octets && dimensionsImage(octets);
  const icones = logo ? [{ src: `${racine}${cheminPublie(logo)}`, type: typeImage(logo), sizes: dimensions ? `${dimensions.largeur}x${dimensions.hauteur}` : 'any' }] : [];
  const application = site.horsLigne ? { start_url: racine || './', scope: racine || './', display: 'standalone' } : { display: 'browser' };
  // Le nom sous l'icône (12 caractères au plus, sinon le système le coupe) ; la couleur de la barre et de l'écran d'ouverture.
  const nomCourt = site.nom && [...site.nom].length <= 12 ? site.nom : undefined;
  const marque = theme?.couleurs.find((c) => c.nom === 'marque') ?? theme?.couleurs[0];
  return JSON.stringify({
    ...(site.nom ? { name: site.nom } : {}),
    ...(nomCourt ? { short_name: nomCourt } : {}),
    ...(site.description ? { description: site.description } : {}),
    ...(site.version !== undefined ? { version: site.version } : {}),
    icons: icones,
    ...application,
    ...(marque ? { theme_color: marque.clair } : {}),
    ...(theme?.page ? { background_color: theme.page.clair } : {}),
  }, null, 2) + '\n';
}

/** Un site a un manifeste quand il a un logo à lui, ou quand il marche hors ligne. */
export const avecManifeste = (site: SiteRI) => Boolean((site.logo && !estExterne(site.logo)) || site.horsLigne);

/** Une empreinte courte et stable d'un texte (FNV-1a) : la version du cache hors ligne change avec le site. */
export function empreinteCourte(texte: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/** hors-ligne-inscription.js : inscrit le service worker, posé à côté de lui (la racine du site). */
export const INSCRIPTION_HORS_LIGNE = `// Produit par Humalis : « hors ligne » du bloc site.
if ('serviceWorker' in navigator && document.currentScript) {
  const travailleur = new URL('hors-ligne.js', document.currentScript.src);
  addEventListener('load', () => navigator.serviceWorker.register(travailleur).catch(() => undefined));
  const purger = () => navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: 'humalis:deconnexion' })).catch(() => undefined);
  addEventListener('humalis:deconnexion', purger);
  addEventListener('humalis:compte-supprime', purger);
  addEventListener('humalis:fin-de-session', (e) => { if (!e?.detail || e.detail.partie) purger(); });
}
`;

/**
 * hors-ligne.js, le service worker de « hors ligne » : à l'installation, il garde chaque page du site et les fichiers
 * qu'elle charge ; ensuite, le réseau d'abord (le site reste à jour), le cache quand le réseau manque. Les fichiers
 * marqués de leur empreinte (assets/…-a1b2c3d4.js) ne changent jamais : le cache d'abord. Les données du serveur
 * (/api, /auth) ne sont jamais gardées. `pages` : les adresses relatives à la racine (« », « menu/ »).
 */
export function travailleurHorsLigne(version: string, pages: string[], messageHorsLigne: string): string {
  return String.raw`// Produit par Humalis : « hors ligne » du bloc site. Réécrit à chaque compilation.
const CACHE = 'humalis-hors-ligne-@VERSION@';
const PAGES = @PAGES@;
// humalis/donnees et humalis/duckdb (les tableaux de données des pages, DuckDB-WASM et ses extensions) sont gardés.
const IGNORES = /^\/(api|auth|users|settings|dashboard|notifications|documentation|openapi\.json|paiements|humalis(?!\/(?:donnees|duckdb)\/)|sante|pret|__machine|@vite|@id|@fs|src|node_modules)(\/|$)/;
const FICHIERS = /\.(js|mjs|css|svg|png|jpe?g|webp|avif|gif|ico|woff2?|webmanifest|json)$/i;
// Ce qui appartient en propre au site construit (et non à une route dynamique ou à une source du même domaine) survit à la déconnexion.
const ACTIF_STATIQUE = /^\/(?:assets\/|humalis\/(?:donnees|duckdb)\/|humalis\/[^/]+\.(?:js|css)$|(?:images|audio|video|modeles|ciels|etalonnages|terrains|morceaux|navigation|lumiere|styles|pages|partage)\/|(?:manifest\.webmanifest|robots\.txt|sitemap\.xml|hors-ligne(?:-inscription)?\.js)$|[^/]+\.(?:js|mjs|css|woff2?|ico|webmanifest)$)/i;
const portee = new URL(self.registration.scope);
const adresse = (p) => new URL(p, portee).href;
const HORS_LIGNE = @MESSAGE@;
const estSensible = (demande, reponse) => {
  const cache = (reponse.headers.get('cache-control') ?? '').toLowerCase();
  const varieCookie = /\bcookie\b/i.test(reponse.headers.get('vary') ?? '');
  return /\b(no-store|private)\b/.test(cache) || reponse.headers.has('set-cookie') || varieCookie || demande.headers.has('authorization');
};

self.addEventListener('install', (evenement) => {
  evenement.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const page of PAGES) {
      try {
        const reponse = await fetch(adresse(page), { cache: 'no-cache' });
        if (!reponse.ok || estSensible(new Request(adresse(page)), reponse)) continue;
        await cache.put(adresse(page), reponse.clone());
        const html = await reponse.text();
        for (const [, lien] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
          const fichier = new URL(lien, adresse(page));
          if (fichier.origin !== portee.origin || IGNORES.test(fichier.pathname) || !FICHIERS.test(fichier.pathname)) continue;
          if (await cache.match(fichier.href)) continue;
          const lu = await fetch(fichier.href).catch(() => null);
          if (lu && lu.ok) await cache.put(fichier.href, lu);
        }
      } catch {
        // Une page qui ne répond pas : elle sera gardée à sa première visite.
      }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (evenement) => {
  evenement.waitUntil((async () => {
    for (const nom of await caches.keys()) if (nom.startsWith('humalis-hors-ligne-') && nom !== CACHE) await caches.delete(nom);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (evenement) => {
  const demande = evenement.request;
  const lien = new URL(demande.url);
  if (demande.method !== 'GET' || lien.origin !== portee.origin || IGNORES.test(lien.pathname) || demande.headers.has('authorization')) return;
  evenement.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (/\/assets\/.+-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/i.test(lien.pathname)) {
      // ignoreVary : un serveur qui répond « Vary: Origin » (vite preview) garderait sinon une copie inutilisable pour
      // un module demandé avec « Origin ». Le contenu d'un fichier marqué de son empreinte ne dépend pas de qui le lit.
      const garde = await cache.match(demande, { ignoreVary: true });
      if (garde) return garde;
    }
    try {
      const reponse = await fetch(demande);
      if (reponse.ok && reponse.type === 'basic' && !estSensible(demande, reponse)) cache.put(demande, reponse.clone());
      else if (estSensible(demande, reponse)) await cache.delete(demande);
      return reponse;
    } catch {
      const garde = await cache.match(demande, { ignoreSearch: demande.mode === 'navigate', ignoreVary: true });
      if (garde) return garde;
      if (demande.mode === 'navigate') return new Response(HORS_LIGNE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
      return Response.error();
    }
  })());
});

// « humalis:garder » : une page demande qu'on garde des fichiers qu'elle charge elle-même (les tableaux de données,
// DuckDB-WASM et ses extensions), pour qu'ils servent dès la première visite sans réseau. Du site seulement.
self.addEventListener('message', (evenement) => {
  if (evenement.data?.type !== 'humalis:garder' || !Array.isArray(evenement.data.adresses)) return;
  evenement.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const a of evenement.data.adresses.slice(0, 50)) {
      const fichier = new URL(String(a), portee);
      if (fichier.origin !== portee.origin || IGNORES.test(fichier.pathname) || await cache.match(fichier.href)) continue;
      const lu = await fetch(fichier.href).catch(() => null);
      if (lu && lu.ok && lu.status === 200 && !estSensible(new Request(fichier.href), lu)) await cache.put(fichier.href, lu);
    }
  })());
});

self.addEventListener('message', (evenement) => {
  if (evenement.data?.type !== 'humalis:deconnexion') return;
  evenement.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const publiques = new Set(PAGES.map((p) => adresse(p)));
    const prefixe = portee.pathname.replace(/\/+$/, '');
    for (const req of await cache.keys()) {
      const u = new URL(req.url);
      const relatif = prefixe && u.pathname.startsWith(prefixe + '/') ? u.pathname.slice(prefixe.length) : u.pathname;
      if (!publiques.has(u.href) && !ACTIF_STATIQUE.test(relatif)) await cache.delete(req);
    }
  })());
});
`
    .replace('@VERSION@', version)
    .replace('@PAGES@', JSON.stringify(pages))
    .replace('@MESSAGE@', JSON.stringify(messageHorsLigne));
}

/** La page dite quand une adresse jamais ouverte est demandée sans réseau. */
export function pageHorsLigne(site: SiteRI, langue = 'fr'): string {
  const anglais = langue.startsWith('en');
  const titre = anglais ? 'No connection' : 'Pas de réseau';
  const texte = anglais ? 'This page has not been opened on this device yet. It will open as soon as the connection is back.' : 'Cette page n’a pas encore été ouverte sur cet appareil. Elle s’ouvrira dès que le réseau reviendra.';
  return signerHtml(`<!doctype html><html lang="${langue}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${echapper(titre)}${site.nom ? ` · ${echapper(site.nom)}` : ''}</title><style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.5rem;line-height:1.5}</style></head><body><h1>${echapper(titre)}</h1><p>${echapper(texte)}</p><p><a href="./">${anglais ? 'Home' : 'Accueil'}</a></p></body></html>`);
}

/** Le logo et l'image de partage, recopiés dans le site produit (`dossier` : « public/ » pour le web, « » pour le statique). */
export function fichiersDuSite(site: SiteRI, images: Map<string, string> | undefined, dossier: string): Map<string, string> {
  const fichiers = new Map<string, string>();
  for (const chemin of [site.logo, site.image]) {
    if (!chemin || estExterne(chemin)) continue;
    const contenu = images?.get(chemin);
    if (contenu !== undefined) fichiers.set(`${dossier}${cheminPublie(chemin)}`, contenuBinaire(contenu));
  }
  return fichiers;
}

/** Les balises de l'icône, communes à toutes les pages (`racine` : « / » pour le web, « » pour le statique). */
export function balisesIcone(site: SiteRI, racine: string): string[] {
  // « hors ligne » : le manifeste et l'inscription du service worker, sur chaque page.
  const horsLigne = site.horsLigne ? [`<script src="${racine}hors-ligne-inscription.js" defer></script>`] : [];
  const lienManifeste = avecManifeste(site) ? [`<link rel="manifest" href="${racine}manifest.webmanifest" />`] : [];
  if (!site.logo) return ['<link rel="icon" href="data:," />', ...lienManifeste, ...horsLigne];
  const href = estExterne(site.logo) ? site.logo : `${racine}${cheminPublie(site.logo)}`;
  return [
    `<link rel="icon" type="${typeImage(site.logo)}" href="${echapper(href)}" />`,
    ...(typeImage(site.logo) === 'image/png' ? [`<link rel="apple-touch-icon" href="${echapper(href)}" />`] : []),
    ...lienManifeste,
    ...horsLigne,
  ];
}

/**
 * Les fichiers de « hors ligne » : l'inscription, le service worker et sa version, tirée de tout le reste du site
 * (`fichiers`), pour que chaque compilation qui change le site remplace le cache. `dossier` : « public/ » ou « ».
 */
export function fichiersHorsLigne(site: SiteRI, fichiers: Map<string, string>, pages: string[], dossier: string, langue?: string): Map<string, string> {
  const ajoutes = new Map<string, string>();
  if (!site.horsLigne) return ajoutes;
  const version = empreinteCourte([...fichiers].filter(([nom]) => !nom.endsWith('LISEZMOI.md')).map(([nom, contenu]) => nom + '\n' + contenu).sort().join('\n'));
  ajoutes.set(`${dossier}hors-ligne-inscription.js`, INSCRIPTION_HORS_LIGNE);
  ajoutes.set(`${dossier}hors-ligne.js`, travailleurHorsLigne(version, pages, pageHorsLigne(site, langue)));
  return ajoutes;
}

export const echapper = (texte: string) =>
  texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
