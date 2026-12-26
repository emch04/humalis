import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ENTREES_ERREURS, type EntreeErreur } from '../catalogue/erreurs';
import { diagnostiquer as diagnostiquerActuel, formater } from '../catalogue/verification';

const diagnosticsDe = (entree: EntreeErreur, source: string) =>
  diagnostiquerActuel(source, entree.fichiers).filter((d) =>
    entree.id.startsWith('accessibilite-') ? d.categorie === 'accessibilite' : d.categorie !== 'accessibilite');
const messageDe = (entree: EntreeErreur, source: string) => {
  const diagnostics = diagnosticsDe(entree, source);
  const premier = diagnostics.find((d) => d.gravite === 'erreur') ?? diagnostics[0];
  return premier ? formater(premier) : null;
};

const lire = (chemin: string) => readFileSync(fileURLToPath(new URL(`../${chemin}`, import.meta.url)), 'utf8');
const compter = (source: string, motif: RegExp) => (source.match(motif) ?? []).length;

describe('catalogue des erreurs', () => {
  it('les identifiants sont uniques', () => {
    const ids = ENTREES_ERREURS.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const entree of ENTREES_ERREURS.filter((x) => x.atteignable)) {
    it(`« ${entree.id} » : le programme fautif produit le message annoncé`, () => {
      const diagnostics = diagnosticsDe(entree, entree.fautif);
      const trouves = diagnostics.filter((d) => d.message.includes(entree.motif));
      expect(trouves.length, messageDe(entree, entree.fautif) ?? 'aucun message').toBeGreaterThan(0);
      expect(trouves[0].gravite).toBe(entree.gravite);
      // Une seule remarque, pour que le lecteur voie exactement la cause.
      expect(diagnostics).toHaveLength(1);
    });
    it(`« ${entree.id} » : le programme corrigé ne signale rien`, () => {
      expect(messageDe(entree, entree.corrige)).toBeNull();
    });
  }

  it('le message produit commence bien par « Ligne N : »', () => {
    for (const entree of ENTREES_ERREURS.filter((x) => x.atteignable)) {
      expect(messageDe(entree, entree.fautif)).toMatch(/^Ligne \d+ : /);
    }
  });

  it('couvre chaque endroit du compilateur qui produit un message', () => {
    const sites =
      compter(lire('src/lexer/lexer.ts'), /new ErreurLexicale\(/g) +
      compter(lire('src/parser/parser.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/reunir-serveurs.ts'), /gravite: 'erreur'/g) +
      compter(lire('src/parser/fluxTokens.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/persistance.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/salons.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/double-authentification.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/salons.ts'), /\berreur\(\s*[`'"]/g) +
      compter(lire('src/parser/xml-archives.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/persistance.ts'), /\bsignaler\('/g) +
      compter(lire('src/parser/bornes.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/fuseaux.ts'), /\berreur\(\s*[`'"]/g) +
      compter(lire('src/analyse/parallele.ts'), /\berreur\(\s*[`'"]/g) +
      compter(lire('src/analyse/analyse.ts'), /this\.(erreur|avertissement|horsEvenement)\(/g) +
      compter(lire('src/analyse/boucles.ts'), /hote\.erreur\(/g) +
      compter(lire('src/analyse/ecran.ts'), /s\.erreur\('une icône s’écrit par son nom/g) +
      compter(lire('src/analyse/icones-recues.ts'), /dessine une icône avec/g) +
      compter(lire('src/analyse/noms.ts'), /gravite: '(avertissement|erreur)'/g) +
      // Un même « gravite » pour deux messages (« \n » et « \t »).
      2 * compter(lire('src/analyse/barres-ecrites.ts'), /gravite: 'avertissement'/g) +
      // Deux messages au choix dans un même appel : le refus des données, et celui des autres sortes.
      compter(lire('src/analyse/serveur.ts'), /\b(erreur|avertissement)\(\s*`|erreur\('« refus dans »|seul « \{champs\} » est remplacé|ne remplace aucun marqueur/g) +
      // Un message rendu à l'appelant (« return { erreur: … } », « return `…` »), qui le signale à la ligne.
      compter(lire('src/analyse/adresses-serveur.ts'), /\{ erreur: `|\breturn `/g) +
      compter(lire('src/analyse/roles-par-groupe.ts'), /\berreur\(\s*[`'"]/g) +
      compter(lire('src/parser/journal-scelle.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/journal-scelle.ts'), /\b(erreur|avertissement)\(\s*[`'"]/g) +
      compter(lire('src/analyse/tables-existantes.ts'), /\berreur\(\s*[`'"]|\breturn `|[?:] `« \$\{(?:champ\.nom|colonne)\} » ne peut pas nommer/g) +
      compter(lire('src/parser/source.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/sources.ts'), /\b(erreur|avertissement)\(\s*[`'"]/g) +
      compter(lire('src/analyse/variables-des-blocs.ts'), /\berreur\(\s*[`'"]/g) +
      compter(lire('src/parser/navigation.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/navigation.ts'), /\b(erreur|avertissement)\(\s*[`'"]/g) +
      compter(lire('src/parser/site.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/fonctionsActions.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/methodes.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/options.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/roles-langage.ts'), /\berreur\(\s*[`'"]/g) +
      compter(lire('src/parser/bibliotheque.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/calcul-natif.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/site.ts'), /\bavertir\(\s*[`'"]|gravite: 'erreur'/g) +
      compter(lire('src/parser/medias.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/medias.ts'), /\b(erreur|avertissement)\(\s*[`'"]/g) +
      compter(lire('src/parser/interactions.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/interactions.ts'), /\b(erreur|avertissement)\(\s*[`'"]/g) +
      compter(lire('src/parser/langues.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/styleHumalis.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/langues.ts'), /\b(erreur|avertir)\(\s*[`'"]/g) +
      compter(lire('src/parser/fichier.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/fichiers.ts'), /\bs\.(erreur|avertissement)\(/g) +
      compter(lire('src/parser/carte.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/carte.ts'), /\bs\.(erreur|avertissement)\(|gravite: 'avertissement'/g) +
      compter(lire('src/analyse/css.ts'), /gravite: 'avertissement'/g) +
      compter(lire('src/parser/logique.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/logique.ts'), /\b(?:this\.)?erreur\(/g) +
      compter(lire('src/parser/formes.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/temps-reel.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/reseau.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/embarque.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/binaire.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/embarque.ts'), /\b(?:outils\.)?erreur\(\s*[`'"]/g) +
      compter(lire('src/parser/ros.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/ros.ts'), /\b(?:outils\.)?erreur\(\s*[`'"]/g) +
      compter(lire('src/parser/morceaux.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/temps-reel.ts'), /gravite: 'erreur'/g) +
      compter(lire('src/analyse/capture-erreurs.ts'), /\berreur\(\s*[`'"]/g) +
      // Moins un : l'icône inconnue d'une forme redit le message d'ecran.ts, déjà compté.
      compter(lire('src/analyse/formes.ts'), /\berreur\(\s*[`'"]|gravite: 'avertissement'/g) - 1 +
      compter(lire('src/analyse/services.ts'), /\b(erreur|avertissement)\(\s*[`'"]/g) +
      compter(lire('src/parser/jeux.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/jeux.ts'), /\b(erreur|avertissement)\(\s*[`'"]/g) +
      compter(lire('src/analyse/gpu.ts'), /\bthis\.refuser\(|\b(erreur|avertissement)\(\s*[`'"]/g) +
      compter(lire('src/parser/jeux3d.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/jeux3d.ts'), /\bhote\.erreur\(\s*[`'"]/g) +
      compter(lire('src/analyse/physique.ts'), /\bhote\.erreur\(\s*[`'"]/g) +
      compter(lire('src/parser/atmosphere.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/atmosphere.ts'), /\bhote\.erreur\(\s*[`'"]/g) +
      compter(lire('src/parser/squelettes.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/squelettes.ts'), /\bhote\.erreur\(\s*[`'"]/g) +
      compter(lire('src/parser/journal.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/terrain.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/terrain.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/instances.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/instances.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/son3d.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/son3d.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/zones.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/zones.ts'), /\bhote\.(erreur|avertissement)\(/g) +
      compter(lire('src/parser/par-dessus.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/par-dessus.ts'), /\bo\.erreur\(/g) +
      compter(lire('src/parser/navigation3d.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/navigation3d.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/rendu-realiste.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/rendu-realiste.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/rendu-r3.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/rendu-r3.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/rendu-r4.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/rendu-r4.ts'), /\bhote\.(erreur|avertissement)\(/g) +
      compter(lire('src/parser/lumieres-studio.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/lumieres-studio.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/tableaux.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/tableaux.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/optim.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/optim.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/symbolique.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/symbolique.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/analyse/agents-appareil.ts'), /\bhote\.erreur\(/g) +
      compter(lire('src/parser/vision.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/vision.ts'), /\berreur\(|gravite: 'erreur'/g) +
      compter(lire('src/parser/robots.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/simulation.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/robots.ts'), /\berreur\(\s*[`'"]/g) +
      compter(lire('src/parser/sequences.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/sequences.ts'), /\bhote\.(erreur|avertissement)\(/g) +
      compter(lire('src/parser/experiences.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/parser/pages-gardees.ts'), /new ErreurSyntaxique\(/g) +
      compter(lire('src/analyse/pages-gardees.ts'), /\berreur\(\s*[`'"]/g) +
      compter(lire('src/analyse/experiences.ts'), /\berreur\(\s*[`'"]|gravite: 'avertissement'/g);
    const sitesQualite = compter(lire('src/analyse/accessibilite.ts'), /\bsignaler\('(?:erreur|avertissement)'/g);
    const expliques = ENTREES_ERREURS.reduce((n, x) => n + x.sites, 0);
    // Si le compilateur gagne ou perd un message, ce test échoue : ajoute ou retire une entrée.
    expect(expliques).toBe(sites + sitesQualite);
  });

  it('compte chaque fichier du parseur et de l’analyse qui écrit un message', () => {
    // Écrits avant ce contrôle, et pas encore expliqués un par un. Cette liste ne s'allonge pas : un fichier neuf entre dans le compte ci-dessus.
    const ANCIENS = ['analyse/ia-outils.ts', 'analyse/roles.ts', 'analyse/styles.ts', 'analyse/voix.ts', 'parser/adresse.ts', 'parser/miseEnPage.ts', 'parser/test.ts', 'parser/theme.ts', 'parser/voix.ts'];
    const compte = lire('tests/catalogue-erreurs.test.ts');
    const oublies = ['parser', 'analyse'].flatMap((dossier) => readdirSync(fileURLToPath(new URL(`../src/${dossier}`, import.meta.url))).map((f) => `${dossier}/${f}`))
      .filter((f) => f.endsWith('.ts') && /new Erreur(?:Syntaxique|Lexicale)\(|\b(?:erreur|avertissement)\(\s*[`'"]|\{ erreur: `/.test(lire(`src/${f}`)))
      .filter((f) => !compte.includes(`lire('src/${f}')`));
    expect(oublies.sort()).toEqual(ANCIENS);
  });
});
