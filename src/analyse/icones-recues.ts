/**
 * « icone dessin » dans un composant, où « dessin » est un paramètre : chaque appel écrit le nom de l'icône, en toutes lettres ou
 * par un choix. Le compilateur lit donc les appels, vérifie chaque nom et n'embarque que ces icônes. Le composant est récrit
 * comme un choix entre elles (« "maison" si dessin est egal a "maison" sinon "lune" ») : les cibles ne changent pas.
 */
import type { Condition, Element, Expression, Instruction, Programme, Test, UsageComposant } from '../parser/ast.js';
import type { Diagnostic } from './erreurs.js';
import { verifierNomIcone } from './ecran.js';

const texteDe = (e: Expression | undefined): string | undefined =>
  e?.type === 'Chaine' && e.parties.every((p) => p.type === 'texte') ? e.parties.map((p) => p.valeur).join('') : undefined;
const chaine = (valeur: string, ligne: number): Expression => ({ type: 'Chaine', parties: [{ type: 'texte', valeur }], ligne });
const estObjet = (o: unknown): o is Record<string, unknown> => o !== null && typeof o === 'object';

/** `recrits` : un composant a été récrit ; un avis sur son icône ne se répète pas pour chacune. */
export function deplierIconesRecues(programme: Programme): { diagnostics: Diagnostic[]; recrits: boolean } {
  const parametres = new Map(programme.composants.map((c) => [c.nom, new Set(c.parametres.map((p) => p.nom))]));
  /** « Carte » → « dessin » : les paramètres qui donnent une icône. */
  const icones = new Map<string, Set<string>>();
  const marquer = (composant: string, nom: string): boolean => {
    if (!parametres.get(composant)?.has(nom)) return false;
    const deja = icones.get(composant) ?? new Set<string>();
    icones.set(composant, deja.add(nom));
    return true;
  };
  const voir = (o: unknown, faire: (n: Record<string, unknown>) => void): void => {
    if (Array.isArray(o)) return o.forEach((x) => voir(x, faire));
    if (!estObjet(o)) return;
    faire(o);
    Object.values(o).forEach((x) => voir(x, faire));
  };
  const reference = (e: unknown): string | undefined => (estObjet(e) && e.type === 'Reference' ? String(e.nom) : undefined);
  for (const composant of programme.composants) {
    voir(composant.corps, (n) => {
      if (n.type !== 'Element') return;
      const element = n as unknown as Element;
      const seule = element.element === 'icone' ? reference(element.contenu) : undefined;
      if (seule !== undefined) marquer(composant.nom, seule);
      for (const s of element.styles) if (s.propriete === 'icone') { const nom = reference(s.expression); if (nom !== undefined) marquer(composant.nom, nom); }
    });
  }
  if (icones.size === 0) return { diagnostics: [], recrits: false };

  // Les appels : le composant où chacun est écrit compte, car il peut passer à son tour ce qu'il reçoit.
  const appels: { appel: UsageComposant; dans?: string }[] = [];
  const lieux: [unknown, string | undefined][] = [...programme.composants.map((c): [unknown, string] => [c.corps, c.nom]), ...[...programme.pages, programme.entete, programme.pied, programme.barreDessinee, programme.ouverture].map((l): [unknown, undefined] => [l?.corps, undefined])];
  for (const [corps, dans] of lieux) voir(corps, (n) => { if (n.type === 'Composant' && parametres.has(String(n.nom))) appels.push({ appel: n as unknown as UsageComposant, dans }); });
  for (let suite = true; suite;) {
    suite = false;
    for (const { appel, dans } of appels) {
      for (const nom of icones.get(appel.nom) ?? []) {
        const lu = reference(appel.proprietes.find((p) => p.nom === nom)?.valeur);
        if (lu !== undefined && dans !== undefined && !icones.get(dans)?.has(lu) && marquer(dans, lu)) suite = true;
      }
    }
  }

  const diagnostics: Diagnostic[] = [];
  const noms = new Map<string, Set<string>>();
  const passes: [string, string][] = [];
  const ajouter = (cle: string, e: Expression | undefined, appel: UsageComposant, dans: string | undefined, parametre: string): void => {
    const nom = texteDe(e);
    if (nom !== undefined) {
const avant = diagnostics.length;
      verifierNomIcone(nom, e!.ligne, { erreur: (message, ligne) => void diagnostics.push({ gravite: 'erreur', message, ligne }), avertissement: () => undefined, typeDe: () => ({ genre: 'inconnu' }) });
      if (diagnostics.length === avant) noms.set(cle, (noms.get(cle) ?? new Set()).add(nom));
    } else if (e?.type === 'ValeurAuChoix') {
      ajouter(cle, e.alors, appel, dans, parametre);
      ajouter(cle, e.sinon, appel, dans, parametre);
    } else {
      const lu = reference(e);
      if (lu !== undefined && dans !== undefined && icones.get(dans)?.has(lu)) passes.push([`${dans}\u0000${lu}`, cle]);
      else diagnostics.push({ gravite: 'erreur', message: `« ${appel.nom} » dessine une icône avec « ${parametre} » : donnez-lui son nom entre guillemets (${appel.nom} avec ${parametre} "maison"), ou un choix (${parametre} ("lune" si nuit sinon "soleil")). Le compilateur vérifie et embarque les icônes écrites dans le programme.`, ligne: e?.ligne ?? appel.ligne });
    }
  };
  for (const { appel, dans } of appels) for (const nom of icones.get(appel.nom) ?? []) ajouter(`${appel.nom}\u0000${nom}`, appel.proprietes.find((p) => p.nom === nom)?.valeur, appel, dans, nom);
  for (let suite = true; suite;) {
    suite = false;
    for (const [de, vers] of passes) for (const nom of noms.get(de) ?? []) {
      const la = noms.get(vers) ?? new Set<string>();
      if (!la.has(nom)) { noms.set(vers, la.add(nom)); suite = true; }
    }
  }

  const test = (parametre: string, nom: string, ligne: number): Test => ({ type: 'Comparaison', gauche: { type: 'Reference', nom: parametre, ligne }, operateur: 'egal', droite: chaine(nom, ligne), ligne });
  for (const composant of programme.composants) {
    const siens = icones.get(composant.nom);
    if (!siens) continue;
    // Un composant qu'aucune page n'appelle : son icône n'est jamais montrée.
    const possibles = (parametre: string) => [...(noms.get(`${composant.nom}\u0000${parametre}`) ?? ['aide'])].sort();
    const choix = (parametre: string, ligne: number): Expression => possibles(parametre).reduceRight<Expression | undefined>((sinon, nom) => (sinon ? { type: 'ValeurAuChoix', alors: chaine(nom, ligne), test: test(parametre, nom, ligne), sinon, ligne } : chaine(nom, ligne)), undefined)!;
    const recrire = (instructions: Instruction[]): void => {
      instructions.forEach((i, rang) => {
        const element = i as unknown as Element;
        const seule = i.type === 'Element' && element.element === 'icone' ? reference(element.contenu) : undefined;
        if (seule !== undefined && siens.has(seule)) {
          const une = (nom: string): Instruction => ({ ...element, contenu: chaine(nom, element.ligne) }) as unknown as Instruction;
          instructions[rang] = possibles(seule).reduceRight<Instruction | undefined>((sinon, nom) => (sinon ? ({ type: 'Condition', test: test(seule, nom, element.ligne), alors: [une(nom)], sinon: [sinon], ligne: element.ligne } as Condition) : une(nom)), undefined)!;
        }
      });
    };
    const parcourir = (o: unknown): void => {
      if (Array.isArray(o)) {
        if (o.some((x) => estObjet(x) && x.type === 'Element')) recrire(o as Instruction[]);
        o.forEach(parcourir);
      } else if (estObjet(o)) {
        if (o.type === 'Element') for (const s of (o as unknown as Element).styles) {
          const nom = s.propriete === 'icone' ? reference(s.expression) : undefined;
          if (nom !== undefined && siens.has(nom)) s.expression = choix(nom, (o as unknown as Element).ligne);
        }
        Object.values(o).forEach(parcourir);
      }
    };
    parcourir(composant.corps);
  }
  return { diagnostics, recrits: true };
}
