/**
 * Ce qu'une page « dessinee pour » lit avant les feuilles du projet, sur Apple et sur Windows : la base que le site pose
 * lui-même (les éléments employés, le thème), et les images que le CSS nomme.
 */
import type { Application, ThemeRI } from '../../ri/types.js';
import { cheminPropre, type InfoMedia } from '../../ri/medias.js';
import { cssEcran } from '../web/css-ecran.js';
import { cssElements } from '../web/css-elements.js';
import { cssGraphique } from '../web/graphique.js';
import { cssInteractions } from '../web/interactions.js';
import { styles as stylesDuSite } from '../web/projet.js';
import { cssTheme } from '../web/theme.js';
import type { FichiersCss } from './css-exact.js';

/**
 * La feuille que le site pose avant celles du projet : styles.css de Humalis (avec les règles des
 * formulaires et des blocs quand le site les a), puis le thème. Les fichiers de police n'y servent pas.
 */
export function baseDuSite(application: Application): string {
  const vues = JSON.stringify([...application.ecrans, ...application.composants].map((e) => e.vue));
  const formulaires = /"type":"formulaire"|"saisie":/.test(vues);
  const blocs = vues.includes('"type":"bloc"');
  const theme = application.theme ? { ...application.theme, polices: application.theme.polices.map(({ fichier: _f, ...p }) => p) } : undefined;
  // La base des éléments d'écran que la page utilise (icône, badge, avatar…), comme le site la pose.
  const elements = cssElements([vues.includes('"type":"tableauDonnees"') ? 'humalis-tableau-donnees' : '', vues.replace(/"genre":"([\w-]+)"/g, ' humalis-$1 '), /"icone":/.test(vues) ? 'humalis-icone' : '', vues.includes('"miseEnForme":true') ? 'humalis-mise-en-forme' : '']);
  // Les graphiques, comme le site les pose (le dessin large, puis l'étroit dans un conteneur étroit).
  // Les fenêtres et la question oui ou non, comme le site les pose.
  const fenetres = cssInteractions(['humalis-fenetre confirmer(']);
  const graphiques = cssGraphique([vues.includes('"type":"graphique"') ? 'humalis-graphique' : ''], application.theme?.couleurs.map((c) => c.nom));
  // « avec desactive », « avec enfonce » : l'allure que le site leur donne.
  const defilement = cssEcran([vues.includes('"accent":true') ? 'humalis-accent' : '', vues.includes('"code":true') ? 'humalis-code-ligne' : '', vues.includes('"humalis-liste"') ? 'humalis-liste' : '', vues.includes('humalis-sous-menu') ? 'humalis-sous-menu' : '', vues.includes('humalis-tableau-conteneur') ? 'humalis-tableau-conteneur' : '', vues.includes('"nom":"defilement"') ? 'humalis-defilement-interne' : '', vues.includes('"desactive":') ? "'disabled'" : '']) + cssElements([vues.includes('"enfonce":') ? 'aria-pressed="' : '']);
  // « carrousel avec visibles 3 » : le site pose ce nombre sur l'élément lui-même.
  const visibles = [...new Set([...vues.matchAll(/humalis-visibles-(\d+)/g)].map((m) => m[1]!))].map((n) => `.humalis-visibles-${n}{--humalis-visibles:${n}}`).join('\n');
  return stylesDuSite(formulaires, blocs) + defilement + visibles + elements + fenetres + graphiques + cssTheme(theme as ThemeRI | undefined, false);
}

/** Les images que le CSS nomme, prises dans les fichiers du projet (« utiliser dossier "./images" »). */
export function fichiersDuCss(medias: ReadonlyMap<string, InfoMedia> | undefined, nommer = (chemin: string): string => chemin.replace(/[^A-Za-z0-9._-]/g, '_')): FichiersCss {
  const parChemin = new Map([...(medias ?? [])].map(([chemin, info]) => [cheminPropre(chemin), info]));
  const trouver = (url: string) => {
    const chemin = url.replace(/[?#].*$/, '').replace(/^(\.{0,2}\/)+/, '');
    return parChemin.has(chemin) ? chemin : undefined;
  };
  return {
    svg: (url) => { const c = trouver(url); const contenu = c && /\.svg$/i.test(c) ? parChemin.get(c)!.contenu : undefined; return contenu === undefined ? undefined : Buffer.from(contenu, 'base64').toString('utf8'); },
    photo: (url) => { const c = trouver(url); return c && !/\.svg$/i.test(c) && parChemin.get(c)!.dossier ? nommer(c) : undefined; },
  };
}

/** Ce que les pages dessinées ne reprennent pas du CSS, rangé par raison. */
export function rapportDuDessin(nonRepris: ReadonlyMap<string, string>, ou: string): string {
  const parRaison = new Map<string, string[]>();
  for (const [quoi, raison] of nonRepris) parRaison.set(raison, [...(parRaison.get(raison) ?? []), quoi]);
  return `# Le dessin des pages sur ${ou}\n\nLes pages « dessinee pour » suivent le CSS du projet. Voici ce qu'elles n'en reprennent pas, et pourquoi.\n\n${[...parRaison].map(([raison, liste]) => `## ${raison.charAt(0).toUpperCase()}${raison.slice(1)}\n\n${liste.map((l) => `- \`${l.replaceAll('`', "'")}\``).join('\n')}\n`).join('\n')}`;
}
