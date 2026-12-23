/** « pages gardees sur l'appareil » : les pages citées existent, une seule fois, et se chargent sans savoir laquelle ouvrir. */
import type { Page, PagesGardees } from '../parser/ast.js';

export function verifierPagesGardees(gardees: PagesGardees, pages: readonly Page[], erreur: (message: string, ligne: number) => void): void {
  const parNom = new Map(pages.map((p) => [p.nom, p]));
  const vues = new Set<string>();
  for (const [mot, liste] of [['preparer', gardees.preparer], ['jamais', gardees.jamais]] as const) {
    for (const { nom, ligne } of liste) {
      const page = parNom.get(nom);
      if (!page) erreur(`la page « ${nom} » n’existe pas : « ${mot} » cite le nom d’une page de l’application.`, ligne);
      else if (vues.has(nom)) erreur(`la page « ${nom} » est citée deux fois sous « pages gardees sur l’appareil » : gardez-la une seule fois, sous « preparer » ou sous « jamais ».`, ligne);
      else if (mot === 'preparer' && page.parametres.length > 0) {
        erreur(`la page « ${nom} » attend « ${page.parametres[0]} » : on ne peut pas la préparer d’avance sans savoir laquelle ouvrir. Retirez-la de « preparer » ; elle est gardée dès sa première ouverture.`, ligne);
      }
      vues.add(nom);
    }
  }
}
