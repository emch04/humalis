/**
 * Les briques du web que le moteur Humalis, le site statique et les applications natives partagent : l'adresse de
 * chaque page, les styles nommés, les versions épinglées, la marque d'un dossier produit, les vérifications du web.
 */
import { sousActions } from '../../ri/actions.js';
import { signerHtml } from '../commun/signature.js';
import type { Application, Ecran, Etat, Action, NoeudVue, ServeurRI } from '../../ri/types.js';
import { simplifier } from '../../analyse/elements.js';
import { camel } from './noms.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { COULEURS_CSS } from './styles.js';

/**
 * Le nom de chaque fichier de style recopié : son nom seul (« theme.css »),
 * sauf si un autre fichier (ou `reserves`) le prend déjà ; alors son dossier
 * le précède (« pages-theme.css »). Deux fichiers ne s'écrasent jamais.
 */
export function nomsDesStyles(chemins: string[], reserves: string[] = []): Map<string, string> {
  const pris = new Set(reserves);
  const noms = new Map<string, string>();
  for (const chemin of chemins) {
    const morceaux = chemin.split(/[\\/]/).filter((m) => m !== '' && m !== '.' && m !== '..');
    const seul = morceaux[morceaux.length - 1] || 'style.css';
    let nom = pris.has(seul) ? morceaux.join('-') || seul : seul;
    for (let n = 2; pris.has(nom); n++) nom = `${n}-${seul}`;
    pris.add(nom);
    noms.set(chemin, nom);
  }
  return noms;
}


/** Versions épinglées des dépendances du site produit. */
export const VERSIONS = {
  vite: '8.4.2',
  typescript: '7.0.2',
  client: '1.2.0',
  // @astratra/flags : le tirage des expériences, dans les pages comme dans le serveur.
  flags: '1.1.1',
  playwright: '1.66.0',
};

/** Le fichier qui marque un dossier produit par Humalis (voir la commande compile). */
export const MARQUE = '.humalis-projet';

/**
 * Chaque page a son adresse : `/panier` pour la page
 * « panier » ; la page « accueil », ou à défaut la première, est à `/`.
 */
export function cheminsDesPages(application: Application): Map<string, string> {
  // La page d'entrée n'attend rien dans son adresse : une page à paramètre ne peut pas être « / ».
  const simple = (e: Ecran) => !e.parametresAdresse?.length && e.parent === undefined;
  const entree =
    application.ecrans.find((e) => e.nom === 'accueil' && simple(e)) ?? application.ecrans.find((e) => simple(e) && e.nom !== 'introuvable') ?? application.ecrans.find(simple) ?? application.ecrans[0];
  // Une page à paramètre ajoute un morceau par paramètre : « /produit/:id ».
  const parametres = (e: Ecran) => (e.parametresAdresse ?? []).map((p) => `/:${camel(p)}`).join('');
  const chemins = new Map<string, string>();
  // L'adresse tirée du nom garde ses traits d'union (« mentions-legales » → /mentions-legales).
  const enAdresse = (nom: string) => nom.split('-').map(simplifier).filter(Boolean).join('-');
  // Une sous-page sans adresse choisie a celle de son parent, suivie de son nom (/admin/commandes).
  const cheminDe = (e: Ecran, vus: string[] = []): string => {
    const deja = chemins.get(e.nom);
    if (deja !== undefined) return deja;
    const parent = e.parent !== undefined && !vus.includes(e.nom) ? application.ecrans.find((p) => p.nom === e.parent) : undefined;
    const chemin =
      e.adresse !== undefined
        ? e.adresse
        : parent
          ? `${cheminDe(parent, [...vus, e.nom]).replace(/\/+$/, '')}/${enAdresse(e.nom)}${parametres(e)}`
          : e === entree && !e.parametresAdresse?.length
            ? '/'
            : `/${enAdresse(e.nom)}${parametres(e)}`;
    chemins.set(e.nom, chemin);
    return chemin;
  };
  for (const e of application.ecrans) cheminDe(e);
  return chemins;
}

/** Les adresses de toutes les « envoyer requete » d'un écran, boucles comprises. */
export function adressesDeRequetes(ecran: Ecran): string[] {
  const adresses: string[] = [];
  const actions = (liste: Action[]) => {
    for (const a of liste) {
      // Une requête vers une source passe par le moteur des sources, avec ses propres adresses.
      if (a.type === 'requete' && a.source === undefined) adresses.push(a.adresse);
      for (const sous of sousActions(a)) actions(sous);
    }
  };
  const vue = (noeuds: NoeudVue[]) => {
    for (const n of noeuds) {
      if (n.type === 'condition') {
        vue(n.alors);
        vue(n.sinon);
      }
      if (n.type === 'repetition') {
        vue(n.corps);
        n.gestionnaires.forEach((g) => actions(g.actions));
      }
      if (n.type === 'formulaire' || n.type === 'bloc' || n.type === 'fenetre') vue(n.corps);
    }
  };
  ecran.gestionnaires.forEach((g) => actions(g.actions));
  vue(ecran.vue);
  return adresses;
}

/** Les données du serveur que lisent les pages, avec « comptes » quand le serveur les gère. */
export function donneesDesPages(serveur: ServeurRI): ServeurRI['donnees'] {
  if (!serveur.routeComptes && !serveur.routeMonCompte) return serveur.donnees;
  const champ = (nom: string) => ({ nom, type: { genre: 'texte' as const } });
  return [...serveur.donnees, { nom: 'comptes', champs: [...['email', 'role', 'statut'].map(champ), ...(serveur.champsCompte ?? [])] }];
}

/**
 * Les vérifications propres à la cible web : ce que le web ne sait pas
 * faire sans inventer de sécurité (« memorisee en secret »).
 */
export function verifierPourLeWeb(application: Application): Diagnostic[] {
  const etats: Etat[] = [...application.partages, ...application.ecrans.flatMap((e) => e.etat)];
  const diagnostics: Diagnostic[] = etats
    .filter((e) => e.secret)
    .map((e) => ({
      gravite: 'erreur' as const,
      message:
        "« memorisee en secret » n'existe pas sur le web : le navigateur n'a pas de coffre sûr pour garder un secret. Laissez-le au serveur (la connexion des comptes garde déjà sa session), ou compilez pour une application (Apple, Android, Windows, bureau), qui a un coffre.",
      ligne: e.ligne,
    }));
  // « en parallele » dans le navigateur : le code s'exécute en séquentiel, avec un avertissement.
  const lignesParallele = new Set<number>();
  const chercherParallele = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) {
      for (const item of noeud) chercherParallele(item);
      return;
    }
    const obj = noeud as Record<string, unknown>;
    if (obj.type === 'listeAvecFonction' && obj.parallele === true) {
      lignesParallele.add(typeof obj.ligne === 'number' ? obj.ligne : 1);
    }
    for (const v of Object.values(obj)) {
      if (v && typeof v === 'object') chercherParallele(v);
    }
  };
  chercherParallele([application.partages, application.fonctions, application.ecrans, application.programme]);
  for (const ligne of [...lignesParallele].sort((x, y) => x - y)) {
    diagnostics.push({
      gravite: 'avertissement',
      ligne,
      message: "« en parallele » : dans le navigateur, le calcul s'exécute en séquentiel (le calcul sur plusieurs cœurs est utilisé dans un programme, en C, sur iPhone/Mac, Android et Windows).",
    });
  }
  return diagnostics;
}

/** Les styles des formulaires et de leurs champs (cases, choix, listes, textes longs). */
const STYLES_FORMULAIRES = `
.humalis-formulaire { margin: 1rem 0; }
.humalis-champ textarea, .humalis-champ select { font: inherit; padding: 0.5rem; border: 1px solid #8a8a90; border-radius: 0.375rem; }
.humalis-case { display: flex; align-items: center; gap: 0.5rem; margin: 0.75rem 0; }
.humalis-choix { border: none; padding: 0; margin: 0.75rem 0; }
.humalis-choix legend { padding: 0; margin-bottom: 0.25rem; }
.humalis-choix label { display: flex; align-items: center; gap: 0.5rem; }
.humalis-obligatoire { color: var(--humalis-rouge); }
`;

/** La base de mise en page des blocs : le CSS de l'utilisateur, chargé après, la redéfinit. */
const STYLES_BLOCS = `
.humalis-section { margin: 2rem 0; }
.humalis-ligne { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
.humalis-colonne { display: flex; flex-direction: column; gap: 0.75rem; }
.humalis-grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr)); gap: 1rem; }
.humalis-menu { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
.humalis-menu > *, .humalis-ligne > *, .humalis-colonne > *, .humalis-grille > * { margin-top: 0; margin-bottom: 0; }
`;

export function styles(formulaires = false, blocs = false): string {
  const couleurs = Object.entries(COULEURS_CSS);
  const variables = (mode: 'clair' | 'sombre') =>
    couleurs
      .map(([nom, v]) => {
        const encre = mode === 'clair' ? v.encreClair : v.encreSombre;
        return `  --humalis-${nom}: ${v[mode]};\n  --humalis-${nom}-encre: ${encre};`;
      })
      .join('\n');
  const classes = couleurs
    .map(
      ([nom]) =>
        `.humalis-couleur-${nom}, .humalis-texte-${nom} { color: var(--humalis-${nom}); }\n` +
        `.humalis-fond-${nom} { background: var(--humalis-${nom}); color: var(--humalis-${nom}-encre); border-color: transparent; }`,
    )
    .join('\n');
  const translucide = '\n.humalis-fond-translucide { background: rgba(255, 255, 255, 0.6); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }';
  return `/* Produit par Humalis : le jeu de styles nommés (couleur, fond, texte, taille, position, bordure). */${translucide}
:root {
  color-scheme: light dark;
  --humalis-page: #ffffff;
  --humalis-encre: #1d1d1f;
${variables('clair')}
}

@media (prefers-color-scheme: dark) {
  :root {
    --humalis-page: #141416;
    --humalis-encre: #f2f2f4;
${variables('sombre').replace(/^/gm, '  ')}
  }
}

body {
  margin: 0;
  background: var(--humalis-page);
  color: var(--humalis-encre);
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  line-height: 1.5;
}

.humalis-page {
  /* Aucune limite de largeur par défaut : « largeur etroite » ou « largeur large » (thème) en donnent une. */
  /* « width: 100% » : dans une racine en colonne (en-tête fixe), la marge automatique empêcherait la page de s'étirer.
     « border-box » : le remplissage reste dans cette largeur, sans débordement. */
  width: 100%;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 1.5rem 1rem 4rem;
}

button {
  font: inherit;
  padding: 0.5rem 1rem;
  margin: 0.25rem 0.5rem 0.25rem 0;
  border: 1px solid currentColor;
  border-radius: 0.375rem;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.humalis-champ { display: flex; flex-direction: column; gap: 0.25rem; margin: 0.75rem 0; }
.humalis-champ input { font: inherit; padding: 0.5rem; border: 1px solid #8a8a90; border-radius: 0.375rem; }
img { max-width: 100%; height: auto; }
/* Un lien Humalis est un élément à part entière : il va à la ligne, à sa largeur. « display: table » (et non une largeur
   fixée) : dans une colonne ou une grille, « align-self: stretch » d'une classe de l'application l'étire. « :where » : une
   classe de l'application l'emporte. Seuls les liens produits par Humalis (ils portent « data-humalis ») sont visés :
   les liens qu'un module JavaScript crée dans son élément gardent leur style. */
:where(.humalis-page) a:where([data-humalis]) { display: table; align-self: flex-start; justify-self: start; margin: 0.75rem 0; color: var(--humalis-bleu); }

${classes}

.humalis-taille-petite { font-size: 0.875rem; }
.humalis-taille-normale { font-size: 1rem; }
.humalis-taille-grande { font-size: 2rem; }
.humalis-taille-tres_grande { font-size: 3rem; }
.humalis-position-gauche { text-align: left; }
.humalis-position-centree { text-align: center; }
.humalis-position-droite { text-align: right; }
.humalis-bordure-arrondie { border-radius: 999px; }
.humalis-bordure-carree { border-radius: 0; }

/* La page introuvable par défaut : lisible même quand le CSS du projet retire toutes les marges. */
.humalis-introuvable { box-sizing: border-box; display: flex; flex-direction: column; align-items: center; gap: .75rem; width: 100%; max-width: 30rem; margin: 20vh auto 0; padding: 0 1.5rem; text-align: center; }
.humalis-introuvable > * { margin: 0; }
.humalis-introuvable > a { color: inherit; text-decoration: underline; padding: .75rem; }
.humalis-messages { position: fixed; top: 1rem; left: 50%; transform: translateX(-50%); z-index: 1000; width: min(32rem, calc(100% - 2rem)); margin: 0; padding: 0; list-style: none; display: grid; gap: 0.5rem; }
.humalis-message { display: flex; align-items: center; gap: 0.5rem; margin: 0; padding: 0.5rem 0.5rem 0.5rem 1rem; border-radius: 0.5rem; background: var(--humalis-encre); color: var(--humalis-page); box-shadow: 0 4px 16px rgb(0 0 0 / 0.2); }
.humalis-message-texte { flex: 1; }
.humalis-message button { margin: 0; border-color: currentColor; color: inherit; }
.humalis-message-fermer { padding: 0.25rem 0.6rem; line-height: 1; }
.humalis-message-reussite { background: var(--humalis-vert); color: var(--humalis-vert-encre); }
.humalis-message-avertissement { background: var(--humalis-orange); color: var(--humalis-orange-encre); }
.humalis-message-erreur { background: var(--humalis-rouge); color: var(--humalis-rouge-encre); }
@media (prefers-reduced-motion: no-preference) {
  @keyframes humalis-message-repete { 0%, 100% { translate: 0; } 20%, 60% { translate: -6px 0; } 40%, 80% { translate: 6px 0; } }
  .humalis-message-repete { animation: humalis-message-repete 0.4s ease-in-out; }
}
${formulaires ? STYLES_FORMULAIRES : ''}${blocs ? STYLES_BLOCS : ''}`;
}

/** La page de retour de Google : elle rend le jeton d'identité au site par un canal du même site, puis se ferme. */
export const PAGE_RETOUR_GOOGLE = signerHtml(`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>Connexion avec Google</title>
</head>
<body>
<p>Connexion en cours… Cette fenêtre va se fermer.</p>
<script>
  var reponse = new URLSearchParams(location.hash.slice(1));
  var canal = new BroadcastChannel('humalis-google');
  canal.postMessage({ idToken: reponse.get('id_token'), etat: reponse.get('state') });
  canal.close();
  history.replaceState(null, '', location.pathname);
  window.close();
</script>
</body>
</html>
`);
