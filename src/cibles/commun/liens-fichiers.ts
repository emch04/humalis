/**
 * « lien "Logo" vers "/images/logo.svg" » dans une application native : un fichier du site. Le site n'est pas dans
 * l'application, alors l'adresse prend devant elle celle du site (bloc « site : », ligne « adresse ») ; sans elle,
 * celle du serveur, qui n'est souvent qu'une adresse de développement. Le compilateur le dit.
 */
import type { Application } from '../../ri/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';

/** Les liens de l'application qui visent un fichier du site (« /… »), avec leur ligne. */
export function liensVersUnFichier(application: Application): { adresse: string; ligne: number }[] {
  const trouves: { adresse: string; ligne: number }[] = [];
  const parcourir = (noeud: unknown, ligne: number): void => {
    if (!noeud || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) {
      for (const n of noeud) parcourir(n, ligne);
      return;
    }
    const objet = noeud as { externe?: unknown; ligne?: unknown };
    const ici = typeof objet.ligne === 'number' ? objet.ligne : ligne;
    if (typeof objet.externe === 'string' && /^\/[^/]/.test(objet.externe.trim())) trouves.push({ adresse: objet.externe.trim(), ligne: ici });
    for (const valeur of Object.values(objet)) if (valeur && typeof valeur === 'object') parcourir(valeur, ici);
  };
  parcourir(application.ecrans, 1);
  return trouves;
}

/** L'avertissement d'une application sans adresse de site, quand elle a des liens vers un fichier du site. */
export function avertissementsLiensVersUnFichier(application: Application, plateforme: string): Diagnostic[] {
  if (application.site?.adresse) return [];
  return liensVersUnFichier(application).map(({ adresse, ligne }) => ({
    gravite: 'avertissement',
    ligne,
    message: `dans l'application ${plateforme}, « ${adresse} » s'ouvre sur le serveur, faute d'adresse du site : écrivez-la dans le bloc « site : » (adresse "https://…") pour que le lien mène au fichier en ligne.`,
  }));
}
