/**
 * L'analyse syntaxique de la publication : le bloc « site : » en haut du fichier, et le bloc
 * « apercu : » dans une page. Tous les mots sont contextuels : ailleurs,
 * « site », « apercu » ou « logo » restent des noms libres.
 */
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { estLeMot, estMot } from './miseEnPage.js';
import type { Apercu, Duree, Expression, Site } from './ast.js';
import { uniteDe } from './interactions.js';
import { lireVersions } from './langues.js';

const LIGNES_SITE = ['nom', 'description', 'image', 'logo', 'adresse'] as const;
const REGLAGES_SITE = [...LIGNES_SITE, 'ton', 'version', 'numero', 'indexation', 'erreurs'].join(', ') + ' ou hors ligne';
const LIGNES_APERCU = ['titre', 'description', 'image'] as const;

const suiviDeDeuxPoints = (flux: FluxTokens) => flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === ':';

/** « site : » en haut du fichier. */
export function estSite(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'site') && suiviDeDeuxPoints(flux);
}

/** « apercu : » (ou « aperçu : ») en tête de ligne dans une page. */
export function estApercu(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'apercu') && suiviDeDeuxPoints(flux);
}

/** Le mot qui ouvre une ligne du bloc, sans accent. */
function motDeLigne(flux: FluxTokens, attendus: string): string {
  const jeton = flux.actuel();
  if (!estMot(jeton)) {
    throw new ErreurSyntaxique(`une ligne de ce bloc commence par ${attendus} : à la place, on trouve « ${jeton.valeur || jeton.type} »`, jeton.ligne);
  }
  flux.avancer();
  return normaliser(jeton.original ?? jeton.valeur);
}

/** « indexation non » (ou « indexation oui ») : vrai si la page ou le site est indexé. */
function indexation(flux: FluxTokens): boolean {
  const jeton = flux.actuel();
  if (estLeMot(jeton, 'non') || estLeMot(jeton, 'oui')) {
    flux.avancer();
    return estLeMot(jeton, 'oui');
  }
  throw new ErreurSyntaxique('« indexation » est suivi de « non » (caché aux moteurs de recherche) ou de « oui ».', jeton.ligne);
}

/** « pendant 2 secondes » après « erreurs » : un nombre écrit, le site n'a pas encore de variables. */
function dureeDesErreurs(flux: FluxTokens): Duree {
  const exemple = '« erreurs » est suivi de sa durée, écrite en chiffres : erreurs pendant 2 secondes';
  if (!estLeMot(flux.actuel(), 'pendant')) throw new ErreurSyntaxique(exemple, flux.actuel().ligne);
  flux.avancer();
  const nombre = flux.actuel();
  const unite = uniteDe(flux.regarder(1));
  if (nombre.type !== 'NOMBRE' || !unite) throw new ErreurSyntaxique(exemple, nombre.ligne);
  flux.avancer();
  flux.avancer();
  return { valeur: { type: 'Nombre', valeur: Number(nombre.valeur), ligne: nombre.ligne }, unite, ligne: nombre.ligne };
}

/** Les lignes décalées d'un bloc, une par une ; le bloc vide est permis. */
function lignesDuBloc(flux: FluxTokens, lireLigne: () => void): void {
  flux.sauterFinsDeLigne();
  if (!flux.accepter('INDENT')) return;
  flux.sauterFinsDeLigne();
  while (!flux.verifier('DEDENT') && !flux.estFini()) {
    lireLigne();
    flux.sauterFinsDeLigne();
  }
  flux.accepter('DEDENT');
}

export function analyserSite(flux: FluxTokens): Site {
  const debut = flux.avancer();
  flux.avancer();
  const site: Site = { type: 'Site', indexation: true, lignes: {}, ligne: debut.ligne };
  lignesDuBloc(flux, () => {
    const ligne = flux.actuel().ligne;
    const genre = motDeLigne(flux, REGLAGES_SITE);
    if (genre === 'indexation') {
      site.indexation = indexation(flux);
      return;
    }
    // « hors ligne » : les pages déjà ouvertes s'ouvrent sans réseau, et le site s'installe (PWA).
    if (genre === 'hors') {
      if (!estLeMot(flux.actuel(), 'ligne')) throw new ErreurSyntaxique('« hors » est suivi de « ligne » : hors ligne', ligne);
      flux.avancer();
      if (site.horsLigne !== undefined) throw new ErreurSyntaxique(`« hors ligne » est déjà donné dans le bloc « site » (ligne ${site.horsLigne}).`, ligne);
      site.horsLigne = ligne;
      return;
    }
    if (genre === 'erreurs') {
      if (site.erreurs) throw new ErreurSyntaxique(`« erreurs » est déjà donné dans le bloc « site » (ligne ${site.erreurs.ligne}).`, ligne);
      site.erreurs = dureeDesErreurs(flux);
      return;
    }
    // « ton familier » : les phrases que Humalis dit lui-même tutoient la personne.
    if (genre === 'ton') {
      if (site.ton) throw new ErreurSyntaxique(`« ton » est déjà donné dans le bloc « site » (ligne ${site.ton.ligne}).`, ligne);
      const lu = flux.actuel();
      const ton = estLeMot(lu, 'familier') ? 'familier' : estLeMot(lu, 'poli') ? 'poli' : undefined;
      if (!ton) throw new ErreurSyntaxique('« ton » est suivi de « familier » (les phrases de Humalis disent « tu ») ou de « poli » (« vous », comme sans cette ligne).', ligne);
      flux.avancer();
      site.ton = { valeur: ton, ligne };
      return;
    }
    if (genre === 'version' || genre === 'numero') {
      if (site[genre] !== undefined) throw new ErreurSyntaxique(`« ${genre} » est déjà donné dans le bloc « site » (ligne ${site.lignes[genre]}).`, ligne);
      const jeton = flux.actuel();
      if (genre === 'version') {
        if (jeton.type !== 'CHAINE' || !/^\d+\.\d+\.\d+$/.test(jeton.valeur)) {
          throw new ErreurSyntaxique('« version » attend trois nombres séparés par des points, entre guillemets : version "1.2.0".', ligne);
        }
        site.version = jeton.valeur;
      } else {
        const numero = Number(jeton.valeur);
        if (jeton.type !== 'NOMBRE' || !/^\d+$/.test(jeton.original ?? jeton.valeur) || !Number.isSafeInteger(numero) || numero < 1) {
          throw new ErreurSyntaxique('« numero » attend un entier positif écrit en chiffres, gardé au chiffre près : numero 7.', ligne);
        }
        site.numero = numero;
      }
      flux.avancer();
      site.lignes[genre] = ligne;
      return;
    }
    if (!(LIGNES_SITE as readonly string[]).includes(genre)) {
      throw new ErreurSyntaxique(`« ${genre} » n'est pas une ligne du bloc « site ». Lignes possibles : ${REGLAGES_SITE}.`, ligne);
    }
    const cle = genre as (typeof LIGNES_SITE)[number];
    // « logo "./Boutique.icon" sur macos » : l'icône du Mac, en plusieurs versions ; l'autre « logo » reste celui de tous.
    if (cle === 'logo' && flux.actuel().type === 'CHAINE' && estLeMot(flux.regarder(1), 'sur')) {
      const document = flux.avancer();
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'macos')) throw new ErreurSyntaxique('un logo à part se donne seulement « sur macos » : logo "./Boutique.icon" sur macos', ligne);
      flux.avancer();
      if (site.logoMac !== undefined) throw new ErreurSyntaxique(`« logo … sur macos » est déjà donné dans le bloc « site » (ligne ${site.lignes.logoMac}).`, ligne);
      site.logoMac = document.valeur;
      site.lignes.logoMac = ligne;
      return;
    }
    if (site[cle] !== undefined) throw new ErreurSyntaxique(`« ${cle} » est déjà donné dans le bloc « site » (ligne ${site.lignes[cle]}).`, ligne);
    const texte = flux.attendre('CHAINE', undefined, `la valeur de « ${cle} » entre guillemets`);
    site[cle] = texte.valeur;
    site.lignes[cle] = ligne;
    // « nom "Le Fleuve" en anglais "The River" » : le nom et la description se traduisent.
    if (cle === 'nom' || cle === 'description') {
      const versions = lireVersions(flux);
      if (versions) site.textes = { ...site.textes, [cle]: { type: 'Chaine', parties: [{ type: 'texte', valeur: texte.valeur }], versions, ligne: texte.ligne } };
    }
  });
  return site;
}

/** « apercu : » ; `expression` lit un texte avec ses « {…} », comme ailleurs dans la page. */
export function analyserApercu(flux: FluxTokens, expression: (flux: FluxTokens) => Expression): Apercu {
  const debut = flux.avancer();
  flux.avancer();
  const apercu: Apercu = { type: 'Apercu', indexation: true, ligne: debut.ligne };
  lignesDuBloc(flux, () => {
    const ligne = flux.actuel().ligne;
    const genre = motDeLigne(flux, 'titre, description, image ou indexation');
    if (genre === 'indexation') {
      apercu.indexation = indexation(flux);
      return;
    }
    if (!(LIGNES_APERCU as readonly string[]).includes(genre)) {
      throw new ErreurSyntaxique(`« ${genre} » n'est pas une ligne du bloc « apercu ». Lignes possibles : titre, description, image ou indexation.`, ligne);
    }
    const cle = genre as (typeof LIGNES_APERCU)[number];
    if (apercu[cle] !== undefined) throw new ErreurSyntaxique(`« ${cle} » est déjà donné dans le bloc « apercu ».`, ligne);
    apercu[cle] = expression(flux);
  });
  return apercu;
}
