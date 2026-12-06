/**
 * Un programme Humalis en un seul document HTML, pour un aperçu isolé (« vue document ») : le site statique produit,
 * avec ses feuilles de style et ses scripts recopiés dans la page, et une politique de contenu qui coupe le réseau,
 * les formulaires et tout ce qui viendrait d'ailleurs. Sert au bac à sable du site, et à tout éditeur qui montre
 * le résultat d'un programme.
 */
import { compiler } from './compilateur.js';
import { genererProjetStatique, verifierPourLeStatique } from './cibles/statique/projet.js';
import { verifierSourcesPourLaCible, verifierNavigationPourLaCible, verifierFichiersPourLaCible, verifierAdresseParLangue } from './cibles/sources.js';

/** Un message du compilateur : sa ligne (0 sans ligne), son texte, et vrai si c'est une erreur. */
export interface MessageCompilateur {
  ligne: number;
  texte: string;
  erreur: boolean;
}

/** Le document produit (vide s'il y a une erreur) et les messages du compilateur. */
export interface DocumentCompile {
  document: string;
  messages: MessageCompilateur[];
}

/** La politique écrite dans le document : rien ne se charge ni ne part, sauf les styles et scripts de la page. */
const POLITIQUE = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";

export function compilerEnDocument(source: string, options: { nom?: string } = {}): DocumentCompile {
  let messages: MessageCompilateur[] = [];
  try {
    const resultat = compiler(source);
    messages = resultat.diagnostics.map((d) => ({ ligne: d.ligne ?? 0, texte: d.message, erreur: d.gravite === 'erreur' }));
    if (!resultat.application || messages.some((m) => m.erreur)) return { document: '', messages };
    // Ce que le site statique refuse (un jeu, un module, un secret…) : les mêmes contrôles que « humalis compile
    // --cible web --statique », dits avec leur ligne, au lieu d'un aperçu vide.
    const application = resultat.application;
    const refus = [...verifierAdresseParLangue(application, 'statique'), ...verifierPourLeStatique(application), ...verifierSourcesPourLaCible(application, 'statique'), ...verifierNavigationPourLaCible(application, 'statique'), ...verifierFichiersPourLaCible(application, 'statique')];
    messages = [...messages, ...refus.map((d) => ({ ligne: d.ligne ?? 0, texte: d.message, erreur: d.gravite === 'erreur' }))];
    if (messages.some((m) => m.erreur)) return { document: '', messages };
    const nom = options.nom ?? 'apercu';
    const fichiers = genererProjetStatique(application, { nom, source: `${nom}.humalis` });
    let html = fichiers.get('index.html') ?? '';
    // Les feuilles de style : recopiées dans la page (« </style » ne la referme pas).
    html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_lien, chemin: string) => `<style>${(fichiers.get(chemin) ?? '').replace(/<\/style/gi, '<\\/style')}</style>`);
    // Les scripts : recopiés à la fin du corps, dans leur ordre (« </script » ne les referme pas).
    const scripts: string[] = [];
    html = html.replace(/<script src="([^"]+)" defer><\/script>/g, (_script, chemin: string) => {
      scripts.push(`<script>${(fichiers.get(chemin) ?? '').replace(/<\/script/gi, '<\\/script')}</script>`);
      return '';
    });
    html = html.replace(/<head>/i, () => `<head><meta http-equiv="Content-Security-Policy" content="${POLITIQUE}">`);
    // Une fonction de remplacement : les « $& » du code recopié restent tels quels.
    html = html.replace('</body>', () => `${scripts.join('\n')}</body>`);
    return { document: html, messages };
  } catch (erreur) {
    return { document: '', messages: [...messages, { ligne: 0, texte: erreur instanceof Error ? erreur.message : String(erreur), erreur: true }] };
  }
}
