/**
 * Les sources (API existantes) ne sont produites que pour le web et le
 * bureau (--cible linux) dans cette version. Les autres cibles refusent clairement, plutôt
 * que de produire un code qui n'appellerait rien.
 */
import type { Application } from '../ri/types.js';
import type { Diagnostic } from '../analyse/erreurs.js';
import { nomMontre } from '../outils/cibles.js';

/** « avec adresse par langue » : écrite pour la cible web ; ailleurs, la langue reste un choix gardé dans le navigateur. */
export function verifierAdresseParLangue(application: Application, cible: string): Diagnostic[] {
  return application.adresseParLangue
    ? [{ gravite: 'avertissement', ligne: 1, message: `« avec adresse par langue » n'est pas encore pris en compte sur la cible ${nomMontre(cible)} : la langue y reste un choix gardé dans le navigateur, sans adresse /en/. Compilez avec --cible web pour avoir une adresse par langue.` }]
    : [];
}

export function verifierSourcesPourLaCible(application: Application, cible: 'statique'): Diagnostic[] {
  const diagnostics: Diagnostic[] = application.sources.map((s) => ({
    gravite: 'erreur' as const,
    ligne: 1,
    message: `la source « ${s.nom} » n'est pas encore disponible sur un site statique (--cible web --statique) : compilez avec --cible web ou --cible linux.`,
  }));
  for (const ecran of application.ecrans) {
    if (JSON.stringify(ecran.gestionnaires).includes('"type":"optimiste"')) diagnostics.push({
      gravite: 'erreur', ligne: ecran.ligne,
      message: `« en supposant que ça marche » (page « ${ecran.nom} ») n'est pas encore disponible sur un site statique (--cible web --statique) : compilez avec --cible web ou --cible linux.`,
    });
  }
  return diagnostics;
}

/**
 * L'adresse choisie, les pages réservées, « continuer », les sous-pages, les filtres
 * d'adresse, les ancres, « revenir » et les liens externes ne sont produits que pour le
 * web et le desktop.
 */
export function verifierNavigationPourLaCible(application: Application, cible: 'statique'): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const e of application.ecrans) {
    const dit = (quoi: string) =>
      diagnostics.push({ gravite: 'erreur', ligne: e.ligne, message: `${quoi} (page « ${e.nom} ») n'est pas encore disponible sur un site statique (--cible web --statique) : compilez avec --cible web ou --cible linux.` });
    if (e.adresse !== undefined) dit('Une adresse choisie');
    if (e.reservee) dit('Une page réservée');
    if (JSON.stringify(e.gestionnaires).includes('"continuer":true')) dit('« continuer vers »');
    if (e.parent !== undefined) dit('Une sous-page');
    if (e.filtres?.length) dit('Un filtre d\'adresse');
    const code = JSON.stringify(e);
    if (/"(ancre|versAncre)"/.test(code)) dit('Une ancre');
    if (code.includes('"externe"')) dit('Un lien externe');
    if (code.includes('"type":"retour"')) dit('« revenir »');
    if (code.includes('"type":"sousPage"')) dit('« sous page »');
  }
  return diagnostics;
}

/**
 * Le choix et l'envoi d'un fichier (plan des médias, 4.3) ne sont produits que
 * pour le web et le desktop : l'envoi passe par le moteur des sources, qui
 * n'existe pas encore sur le site statique. Refusé avec un
 * message clair plutôt qu'un bouton qui n'enverrait rien.
 */
export function verifierFichiersPourLaCible(application: Application, cible: 'statique'): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const e of [...application.ecrans, ...application.composants]) {
    const code = JSON.stringify([e.vue, e.gestionnaires]);
    if (code.includes('"genre":"fichier"') || code.includes('"type":"envoiFichier"')) {
      diagnostics.push({
        gravite: 'erreur',
        ligne: e.ligne,
        message: `Le choix et l'envoi d'un fichier (page « ${e.nom} ») ne sont pas encore disponibles sur un site statique (--cible web --statique) : l'envoi passe par les sources, qui n'existent pas encore ici. Compilez avec --cible web ou --cible linux.`,
      });
    }
  }
  return diagnostics;
}
