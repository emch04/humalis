/**
 * Le titre et la description d'une page (décision W7), lus dans ses éléments : le moteur Humalis, le site statique et
 * les applications Apple les écrivent dans l'en-tête de la page.
 */
import { estCombine } from '../../ri/types.js';
import type { Ecran, NoeudVue, Valeur, LangueRI } from '../../ri/types.js';

/** Le texte écrit en clair dans la langue de base (son identité), même s'il a d'autres versions. */
function texteDeBase(valeur: Valeur): string | undefined {
  if (valeur.type !== 'texte' || !valeur.parties.every((p) => 'texte' in p)) return undefined;
  return valeur.parties.map((p) => ('texte' in p ? p.texte : '')).join('');
}

/**
 * « si langue est anglais » : la branche montrée dans la langue `code` ;
 * rien pour une condition qui ne porte pas sur la langue.
 */
function brancheDeLangue(noeud: NoeudVue, code: string): NoeudVue[] | undefined {
  if (noeud.type !== 'condition') return undefined;
  const test = noeud.test;
  if (estCombine(test)) return undefined;
  if (test.gauche.type !== 'variable' || test.gauche.nom !== 'langue' || (test.operateur !== 'egal' && test.operateur !== 'different')) return undefined;
  const visee = test.droite && texteDeBase(test.droite);
  if (visee === undefined) return undefined;
  const vraie = (visee === code) !== (test.operateur === 'different') !== Boolean(test.negation);
  return vraie ? noeud.alors : noeud.sinon;
}

/**
 * La première valeur d'un élément de ce genre, affiché sans condition (même
 * dans un bloc de mise en page), dans la langue `code` : avec des langues,
 * une branche « si langue est … » compte.
 */
function premiereValeurEn(genre: string, noeuds: NoeudVue[], code?: string): Valeur | undefined {
  for (const n of noeuds) {
    if (n.type === 'element' && n.genre === genre) return n.contenu;
    const corps = n.type === 'bloc' ? n.corps : code !== undefined ? brancheDeLangue(n, code) : undefined;
    if (corps) {
      const trouvee = premiereValeurEn(genre, corps, code);
      if (trouvee) return trouvee;
    }
  }
  return undefined;
}

/** Le titre écrit dans une branche « si … / sinon » : le titre de la page quand ses données sont là. */
function titreDesBranches(noeuds: NoeudVue[]): Valeur | undefined {
  for (const n of noeuds) {
    if (n.type === 'condition') {
      const trouve = premiereValeurEn('titre', n.sinon) ?? premiereValeurEn('titre', n.alors) ?? titreDesBranches(n.sinon) ?? titreDesBranches(n.alors);
      if (trouve) return trouve;
    }
    if (n.type === 'bloc') {
      const trouve = titreDesBranches(n.corps);
      if (trouve) return trouve;
    }
  }
  return undefined;
}

/**
 * La première valeur d'un élément de ce genre. Avec des langues, celle de la
 * langue de base ; si les branches « si langue est … » en montrent une autre
 * dans une autre langue, elle devient la version de cette langue.
 */
export function premiereValeur(genre: string, noeuds: NoeudVue[], langues?: LangueRI[]): Valeur | undefined {
  if (!langues || langues.length === 0) return premiereValeurEn(genre, noeuds) ?? (genre === 'titre' ? titreDesBranches(noeuds) : undefined);
  const [base, ...autres] = langues;
  const valeur = premiereValeurEn(genre, noeuds, base.code);
  if (valeur?.type !== 'texte') return valeur;
  const versions = autres.flatMap(({ code }) => {
    const autre = premiereValeurEn(genre, noeuds, code);
    if (autre === valeur || autre?.type !== 'texte') return [];
    return [{ code, parties: autre.versions?.find((v) => v.code === code)?.parties ?? autre.parties }];
  });
  if (versions.length === 0) return valeur;
  // Les versions écrites avec « en anglais » restent, celles des branches les complètent.
  const ecrites = (valeur.versions ?? []).filter((v) => v.code !== base.code && !versions.some((b) => b.code === v.code));
  return { ...valeur, versions: [{ code: base.code, parties: valeur.parties }, ...ecrites, ...versions] };
}

/**
 * Le titre et la description de la page (décision W7) : le premier titre
 * et le premier texte écrits en clair, à défaut le nom de la page.
 */
export function titreEtDescription(ecran: Ecran, langues?: LangueRI[], langue?: string): { titre: string; description: string } {
  // « langue » : le titre et la description dans cette langue (une page par langue) ; sinon, la langue de base.
  const base = langue ?? langues?.[0]?.code;
  const enLangue = (v: Valeur): string | undefined => {
    const version = langue !== undefined && v.type === 'texte' ? v.versions?.find((x) => x.code === langue) : undefined;
    return version && version.parties.every((p) => 'texte' in p) ? version.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : texteDeBase(v);
  };
  const premier = (genre: string, noeuds: NoeudVue[]): string | undefined => {
    for (const n of noeuds) {
      if (n.type === 'element' && n.genre === genre) {
        const texte = enLangue(n.contenu);
        if (texte) return texte;
      }
      // Toujours affiché : le contenu d'un bloc de mise en page compte aussi, et
      // avec des langues, la branche « si langue est … » de la langue de base.
      const corps = n.type === 'bloc' ? n.corps : base !== undefined ? brancheDeLangue(n, base) : undefined;
      if (corps) {
        const texte = premier(genre, corps);
        if (texte) return texte;
      }
    }
    return undefined;
  };
  const nom = ecran.nom.replace(/_/g, ' ');
  const titre = premier('titre', ecran.vue) ?? nom.charAt(0).toUpperCase() + nom.slice(1);
  // Un saut de ligne n'a pas sa place dans une description : il devient une espace.
  return { titre, description: (premier('texte', ecran.vue) ?? titre).replace(/\s*\n\s*/g, ' ') };
}
