import type { TypeAnnote } from './ast.js';
import { cheminNatifValide } from './chemin-natif.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import { estLeMot } from './parser.js';

export const EXTENSIONS_CALCUL = { web: 'wgsl', apple: 'metal', android: 'comp' } as const;
export type PlateformeCalcul = keyof typeof EXTENSIONS_CALCUL;
export type CalculNatif = Partial<Record<PlateformeCalcul, { chemin: string; contenu?: string }>>;

/** « sur la carte graphique depuis web "..." et apple "..." ». */
export function lireCalculNatif(flux: FluxTokens, parametres: { type?: TypeAnnote }[], retour: TypeAnnote | undefined, ligne: number): CalculNatif | undefined {
  if (!estLeMot(flux.actuel(), 'sur') || !estLeMot(flux.regarder(1), 'carte') || !estLeMot(flux.regarder(2), 'graphique')) return undefined;
  flux.avancer();
  flux.avancer();
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'depuis')) {
    throw new ErreurSyntaxique('une fonction sur la carte graphique indique son nuanceur après « depuis web », « depuis apple » ou « depuis android ». ', ligne);
  }
  flux.avancer();
  const nombre = (t: TypeAnnote | undefined): boolean => t?.genre === 'nombre' && !t.ouRien;
  const liste = (t: TypeAnnote | undefined): boolean => t?.genre === 'liste' && !t.ouRien && nombre(t.de);
  if (!parametres.every(({ type }) => nombre(type) || liste(type)) || !(nombre(retour) || liste(retour))) {
    throw new ErreurSyntaxique('une fonction avec un nuanceur reçoit et rend des nombres ou des listes de nombres. Indiquez chaque type dans la déclaration.', ligne);
  }
  if (liste(retour) && !parametres.some(({ type }) => liste(type))) {
    throw new ErreurSyntaxique('une fonction avec un nuanceur qui rend une liste reçoit au moins une liste : la première donne la longueur du résultat.', ligne);
  }
  const sources: CalculNatif = {};
  do {
    const plateforme = flux.avancer().valeur as PlateformeCalcul;
    if (!Object.hasOwn(EXTENSIONS_CALCUL, plateforme)) {
      throw new ErreurSyntaxique('un nuanceur de calcul vise web, apple ou android : écrivez par exemple « depuis web "./natif/calcul.wgsl" ». ', ligne);
    }
    if (sources[plateforme]) throw new ErreurSyntaxique(`un nuanceur de calcul est déjà déclaré pour ${plateforme} : gardez un fichier par plateforme.`, ligne);
    const extension = EXTENSIONS_CALCUL[plateforme];
    const chemin = flux.attendre('CHAINE', undefined, `le chemin du nuanceur .${extension} entre guillemets`).valeur;
    if (!cheminNatifValide(chemin, extension)) {
      throw new ErreurSyntaxique(`« ${chemin} » n'est pas un chemin relatif de nuanceur .${extension} : écrivez « ./natif/calcul.${extension} », sans dossier « .. ».`, ligne);
    }
    sources[plateforme] = { chemin };
    if (!flux.accepter('MOT_CLE', 'et')) break;
    // « et sur apple » est aussi la forme des dessins écrits à la main.
    if (estLeMot(flux.actuel(), 'sur')) flux.avancer();
  } while (true);
  return sources;
}
