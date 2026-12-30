import { OCTETS_ECHANTILLON, formatDuChemin, schemaCsv, schemaJson, schemaParquet } from './donnees/schema.js';
import type { OperationTableau } from './parser/tableaux.js';
import { recenserTypesRos } from './parser/ros.js';
import type { MessageRos } from './parser/messages-ros.js';
import { pointEntreeCalculValide, signatureNuanceur } from './cibles/commun/contrat-calcul-natif.js';
import type { PlateformeCalcul } from './parser/calcul-natif.js';
import { analyser } from './lexer/lexer.js';
import { formesVides } from './parser/formes.js';
import { langueDuStyle, nomsDesStylesNatifs } from './cibles/commun/styles-natifs.js';
import { ErreurLexicale } from './lexer/types.js';
import { analyserSyntaxe, avecTypesDuProjet } from './parser/parser.js';
import { lireIconesSvg } from './icones-svg.js';
import { SvgIllisible } from './svg-lecture.js';
import { ErreurSyntaxique } from './parser/erreurs.js';
import { deplierEntreFichiers } from './parser/fonctionsActions.js';
import { ajouterAuServeur, finirServeurs } from './reunir-serveurs.js';
import type { Programme, SourceC } from './parser/ast.js';
import type { Expression, FichierTexte } from './parser/ast.js';
import { lireCsv } from './donnees/csv.js';
import { lireJson } from './donnees/json.js';
import { analyserSens } from './analyse/analyse.js';
import { verifierCss } from './analyse/css.js';
import type { Diagnostic } from './analyse/erreurs.js';
import { construireRepresentation } from './ri/construire.js';
import type { Application } from './ri/types.js';

export interface ResultatCompilation {
  /** Absente s'il y a au moins une erreur. */
  application?: Application;
  /** Erreurs du lexer, du parser et de l'analyse, puis avertissements, triés par fichier et par ligne. */
  diagnostics: Diagnostic[];
  /** Les fichiers du projet, relatifs au dossier du fichier principal ; le premier est le principal. */
  fichiers?: string[];
  /** Les textes Humalis, dans le même ordre que les fichiers et leurs décalages de ligne. */
  textesSources?: string[];
  /**
   * Les paquets Humalis employés : leur version écrite et l'empreinte de leurs fichiers (pour humalis.verrou.json). « empreinteAvant » :
   * celle qu'écrivaient les versions jusqu'à la 4.2.0, sur les seuls fichiers Humalis ; un verrou qui la porte est encore juste.
   */
  paquets?: { nom: string; version: string; empreinte?: string; empreinteAvant?: string }[];
}

/** « version "1.2" » demandée : 1.2.x convient ; « 1 » : 1.x.x ; « 1.2.3 » : celle-là seulement. */
export function versionConvient(declaree: string, demandee: string): boolean {
  const d = declaree.split('.');
  return demandee.split('.').every((partie, i) => Number(partie) === Number(d[i] ?? '0'));
}

/** L'empreinte SHA-256 d'un texte, quand le module crypto de Node est là (pas dans le compilateur pour navigateur). */
function empreinteDe(texte: string): string | undefined {
  const crypto = (globalThis as { process?: { getBuiltinModule?: (nom: string) => unknown } }).process?.getBuiltinModule?.('node:crypto') as typeof import('node:crypto') | undefined;
  return crypto ? 'sha256-' + crypto.createHash('sha256').update(texte).digest('base64') : undefined;
}

/** Lit un fichier du projet ; undefined s'il n'existe pas. Le compilateur ne touche jamais au disque lui-même. */
export type Lecteur = (chemin: string) => string | undefined;

/**
 * Plusieurs fichiers : les lignes du k-ième fichier utilisé sont
 * comptées à partir de k × DECALAGE pendant l'analyse, puis rendues à leur
 * fichier dans les diagnostics.
 */
export const DECALAGE = 1_000_000;

/** La ligne dans son propre fichier (pour les identifiants « texte_ligne_6 »). */
export const ligneLocale = (ligne: number) => ligne % DECALAGE;

/**
 * Rend un diagnostic à son fichier : « panier.humalis », ligne 6. Les lignes
 * citées dans le message (« existe déjà (ligne 3) ») sont rendues aussi, avec
 * le nom de leur fichier quand ce n'est pas celui du diagnostic.
 */
export function situer(diagnostic: Diagnostic, fichiers: string[] = []): Diagnostic {
  const k = Math.floor(diagnostic.ligne / DECALAGE);
  const message = diagnostic.message.replace(/\bligne (\d+)/g, (_, nombre: string) => {
    const cite = Number(nombre);
    const autre = Math.floor(cite / DECALAGE);
    return autre === k ? `ligne ${ligneLocale(cite)}` : `ligne ${ligneLocale(cite)} de ${fichiers[autre] ?? 'ce fichier'}`;
  });
  if (k === 0) return message === diagnostic.message ? diagnostic : { ...diagnostic, message };
  return { ...diagnostic, message, ligne: ligneLocale(diagnostic.ligne), fichier: fichiers[k] };
}

/**
 * Les noms des types déclarés (« type article : », en début de ligne) dans un fichier et dans tous ceux qu'il utilise
 * (« utiliser fichier "…" »), lus avant la grammaire : un type sert dans un fichier avant d'être lu dans un autre.
 */
function typesDesFichiers(chemin: string, source: string, lire: Lecteur, sources = new Map<string, string>(), racine = dossier(chemin)): string[] {
  if (sources.has(chemin)) return [];
  sources.set(chemin, source);
  // « type compte : », « type compte qui respecte affichable : ».
  const noms = [...source.matchAll(/^type\s+([\p{L}_][\p{L}\p{N}_]*)(?:\s+de\s+quelque\s+chose(?:\s+et\s+autre\s+chose)?)?(?:\s+qui\s+respecte\s[^:\n]*)?\s*:/gmu)].map((m) => m[1]!);
  // Les formes d'un type (« cercle avec rayon : nombre », décalées sous « type forme : »).
  for (const bloc of source.matchAll(/^type\s+[\p{L}_][\p{L}\p{N}_]*(?:\s+de\s+quelque\s+chose(?:\s+et\s+autre\s+chose)?)?(?:\s+qui\s+respecte\s[^:\n]*)?\s*:[^\n]*\n((?:[ \t]+[^\n]*\n?)*)/gmu)) {
    for (const ligne of bloc[1]!.matchAll(/^[ \t]+([\p{L}_][\p{L}\p{N}_]*)\s+avec\s/gmu)) noms.push(ligne[1]!);
  }
  for (const m of source.matchAll(/^utiliser\s+fichier\s+"([^"]+)"/gm)) {
    const cible = joindre(dossier(chemin), m[1]!);
    const texte = lire(cible);
    if (texte !== undefined) noms.push(...typesDesFichiers(cible, texte, lire, sources, racine));
  }
  // Les types d'un paquet servent aussi dans le projet qui l'utilise.
  for (const m of source.matchAll(/^utiliser\s+paquet\s+"([^"]+)"/gm)) {
    for (const cible of placesDuPaquet(racine, m[1]!)) {
      const texte = lire(cible);
      if (texte === undefined) continue;
      noms.push(...typesDesFichiers(cible, texte, lire, sources, racine));
      break;
    }
  }
  return noms;
}

/** Un nom de paquet : comme sur npm (minuscules, chiffres, tirets, points ; « @groupe/nom » aussi). */
const NOM_DE_PAQUET = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;

/** VS Code, le site et la commande placent la ligne eux-mêmes. */
const sansPrefixe = (message: string) => message.replace(/^Ligne \d+ : /, '');

/**
 * Compile un projet : le fichier principal et ceux qu'il utilise
 * (« utiliser fichier "./panier.humalis" »), chacun une seule fois. Une
 * faute dans le programme ne lève jamais d'exception : elle devient un
 * diagnostic.
 */
export function compilerProjet(principal: string | undefined, lire: Lecteur, sourcePrincipale?: string, options: {
  lireNatif?: (chemin: string, dossier: string) => string | undefined;
  /**
   * Un morceau d'un fichier de données (« lire tableau "…" ») : le début d'un CSV ou d'un JSON, la fin d'un Parquet,
   * sans charger un fichier de plusieurs gigaoctets. Sans lui, les CSV et JSON sont lus en entier par `lire`.
   */
  lireMorceau?: LecteurMorceau;
  interfaceRosInstallee?: (adresse: string) => boolean;
} = {}): ResultatCompilation {
  const lireNatif = options.lireNatif ?? lire;
  const complet = principal === undefined ? '' : normaliser(principal);
  const base = dossier(complet);
  const nomDe = (chemin: string) => relatif(base, chemin);
  const fichiers: string[] = [];
  const textesSources: string[] = [];
  const diagnostics: Diagnostic[] = [];
  const programmes: Programme[] = [];
  const vus = new Set<string>();
  const enCours: string[] = [];
  const sourcesC = new Map<string, SourceC>();
  const dossiersC = new Map<string, number>();
  let typesRos: Record<string, MessageRos> | undefined;

  /** Le paquet de chaque fichier chargé (« » : le projet lui-même), et les morceaux hachés de chaque paquet. */
  const paquetDuFichier: string[] = [];
  const dossiersDesPaquets = new Map<string, string>();
  const textesDesPaquets = new Map<string, { version: string; textes: string[]; sources: string[] }>();
  const paquetDeLObjet = new WeakMap<object, string>();
  const ajouterMorceauPaquet = (paquet: string, etiquette: string, contenu: string): void => {
    if (!paquet) return;
    textesDesPaquets.get(paquet)?.textes.push(`${etiquette.length}:${etiquette}\0${contenu.length}:${contenu}`);
  };
  const dansDossierDuPaquet = (paquet: string, cible: string): boolean => {
    const racinePaquet = dossiersDesPaquets.get(paquet);
    if (!racinePaquet) return false;
    const rel = relatif(racinePaquet, cible);
    return Boolean(rel) && rel !== '..' && !rel.startsWith('../') && !rel.startsWith('/') && !rel.split('/').some((p) => p.startsWith('.'));
  };
  const charger = (chemin: string, source: string, paquet = ''): void => {
    const k = fichiers.length;
    const decalage = k * DECALAGE;
    vus.add(chemin);
    fichiers.push(nomDe(chemin));
    textesSources.push(source);
    paquetDuFichier.push(paquet);
    if (paquet) {
      const racinePaquet = dossiersDesPaquets.get(paquet) ?? dossier(chemin);
      ajouterMorceauPaquet(paquet, relatif(racinePaquet, chemin) || nomFichier(chemin), source);
      textesDesPaquets.get(paquet)?.sources.push(source);
    }
    let programme: Programme;
    try {
      programme = analyserSyntaxe(analyser(source), { typesRos, dansUnProjet: true });
    } catch (erreur) {
      if (erreur instanceof ErreurLexicale) {
        diagnostics.push({ gravite: 'erreur', message: sansPrefixe(erreur.message), ligne: decalage + erreur.ligne, colonne: erreur.colonne });
        return;
      }
      if (erreur instanceof ErreurSyntaxique) {
        // Chaque faute de grammaire du fichier, pas seulement la première.
        for (const faute of [erreur, ...(erreur.autres ?? [])]) diagnostics.push({ gravite: 'erreur', message: sansPrefixe(faute.message), ligne: decalage + faute.ligne });
        return;
      }
      throw erreur;
    }
    const ici = dossier(chemin);
    if (k > 0) {
      decaler(programme, decalage, typesRos);
      const verifierCheminPaquet = (brut: string, ligne: number): string => {
        const resolu = joindre(ici, brut);
        if (paquet) {
          const relPaquet = relatif(ici, resolu);
          if (!brut || /^([a-z][a-z0-9+.-]*:|\/)/i.test(brut) || relPaquet === '..' || relPaquet.startsWith('../') || relPaquet.startsWith('/') || relPaquet.split('/').some((p) => p.startsWith('.'))) {
            diagnostics.push({ gravite: 'erreur', ligne, message: `dans le paquet « ${paquet} », « ${brut} » sort du dossier du paquet : un paquet ne lit que ses propres fichiers.` });
          }
        }
        return relatif(base, resolu);
      };
      // Les chemins CSS, JavaScript et médias d'un fichier utilisé partent de son dossier : on les ramène au dossier principal.
      for (const f of programme.fichiersStyle) {
        if (paquet) paquetDeLObjet.set(f, paquet);
        f.chemin = verifierCheminPaquet(f.chemin, f.ligne);
      }
      for (const f of programme.fichiersIcones ?? []) {
        if (paquet) paquetDeLObjet.set(f, paquet);
        f.chemin = verifierCheminPaquet(f.chemin, f.ligne);
      }
      for (const d of programme.dossiersMedias ?? []) d.chemin = verifierCheminPaquet(d.chemin, d.ligne);
      for (const c of programme.composantsExternes) {
        if (c.chemin !== undefined) c.chemin = verifierCheminPaquet(c.chemin, c.ligne);
        if (c.apple !== undefined) c.apple = verifierCheminPaquet(c.apple, c.ligne);
        if (c.android !== undefined) c.android = verifierCheminPaquet(c.android, c.ligne);
        if (c.windows !== undefined) c.windows = verifierCheminPaquet(c.windows, c.ligne);
      }
      for (const d of programme.donneesFichiers) {
        if (paquet) paquetDeLObjet.set(d, paquet);
        d.chemin = './' + verifierCheminPaquet(d.chemin, d.ligne);
      }
      for (const police of programme.theme?.polices ?? []) if (police.fichier) police.fichier = verifierCheminPaquet(police.fichier, 1);
      for (const cle of ['image', 'logo'] as const) {
        const c = programme.site?.[cle];
        if (c && !/^https?:\/\//.test(c)) programme.site![cle] = verifierCheminPaquet(c, programme.site!.ligne);
      }
      for (const d of programme.dessins3d ?? []) {
        for (const p of ['web', 'apple', 'android', 'windows', 'godot'] as const) {
          if (d[p] !== undefined) d[p] = verifierCheminPaquet(d[p]!, d.ligne);
        }
      }
    }
    for (const fonction of programme.fonctions) {
      for (const [plateforme, source] of Object.entries(fonction.calculNatif ?? {})) {
        const cible = plateforme as PlateformeCalcul;
        const cibleNuanceur = joindre(ici, source.chemin);
        if (paquet && !dansDossierDuPaquet(paquet, cibleNuanceur)) {
          diagnostics.push({ gravite: 'erreur', ligne: fonction.ligne, message: `dans le paquet « ${paquet} », « ${source.chemin} » sort du dossier du paquet : un paquet ne lit que ses propres fichiers.` });
          continue;
        }
        const contenu = lireNatif(cibleNuanceur, ici);
        if (contenu === undefined) {
          diagnostics.push({ gravite: 'erreur', ligne: fonction.ligne, message: `le nuanceur « ${source.chemin} » est introuvable : vérifiez son chemin à côté du fichier Humalis.` });
        } else if (!pointEntreeCalculValide(contenu, cible)) {
          diagnostics.push({ gravite: 'erreur', ligne: fonction.ligne, message: `le nuanceur « ${source.chemin} » doit définir le point d'entrée de calcul ${signatureNuanceur[cible]}.` });
        } else {
          source.contenu = contenu;
          if (paquet) ajouterMorceauPaquet(paquet, relatif(dossiersDesPaquets.get(paquet)!, cibleNuanceur), contenu);
        }
      }
      const fichier = fonction.externe?.fichier;
      if (!fichier) continue;
      const cible = joindre(ici, fichier.chemin);
      if (paquet && !dansDossierDuPaquet(paquet, cible)) {
        diagnostics.push({ gravite: 'erreur', ligne: fichier.ligne, message: `dans le paquet « ${paquet} », « ${fichier.chemin} » sort du dossier du paquet : un paquet ne lit que ses propres fichiers.` });
        continue;
      }
      const precedent = sourcesC.get(cible);
      if (precedent) {
        Object.assign(fichier, precedent, { ligne: fichier.ligne, chemin: fichier.chemin });
        continue;
      }
      sourcesC.set(cible, fichier);
      const contenu = lireNatif(cible, ici);
      if (contenu === undefined) {
        diagnostics.push({ gravite: 'erreur', ligne: fichier.ligne, message: `le fichier C « ${fichier.chemin} » est introuvable à côté du fichier Humalis : vérifiez son chemin.` });
        continue;
      }
      if (!dossiersC.has(ici)) dossiersC.set(ici, dossiersC.size + 1);
      fichier.sortie = `natif/${dossiersC.get(ici)}/${fichier.chemin.replace(/^\.\//, '')}`;
      fichier.contenu = contenu;
      const cibleEntete = cible.replace(/\.c$/, '.h');
      fichier.entete = lireNatif(cibleEntete, ici);
      if (paquet) {
        const racinePaquet = dossiersDesPaquets.get(paquet)!;
        ajouterMorceauPaquet(paquet, relatif(racinePaquet, cible), contenu);
        if (fichier.entete !== undefined) ajouterMorceauPaquet(paquet, relatif(racinePaquet, cibleEntete), fichier.entete);
      }
    }
    programmes.push(programme);

    enCours.push(chemin);
    for (const utilise of programme.fichiersHumalis) {
      const cible = joindre(ici, utilise.chemin);
      if (paquet && !cible.startsWith(`${dossiersDesPaquets.get(paquet)}/`)) {
        diagnostics.push({ gravite: 'erreur', ligne: utilise.ligne, message: `dans le paquet « ${paquet} », « ${utilise.chemin} » sort du dossier du paquet : un paquet ne lit que ses propres fichiers.` });
        continue;
      }
      const position = enCours.indexOf(cible);
      if (position !== -1) {
        const boucle = [...enCours.slice(position), cible].map(nomDe).join(' → ');
        diagnostics.push({
          gravite: 'erreur',
          message: `les fichiers s'utilisent en boucle : ${boucle}. Retirez l'un des « utiliser fichier ».`,
          ligne: utilise.ligne,
        });
        continue;
      }
      if (vus.has(cible)) continue;
      const texte = lire(cible);
      if (texte === undefined) {
        const aCote = chemin === '' ? 'ce fichier' : nomFichier(chemin);
        diagnostics.push({
          gravite: 'erreur',
          message: `le fichier « ${utilise.chemin} » est introuvable (cherché à côté de ${aCote}, sous ${cible}).`,
          ligne: utilise.ligne,
        });
        continue;
      }
      charger(cible, texte, paquet);
    }
    // « utiliser paquet "dates-fr" » : paquets/dates-fr/paquet.humalis à côté du projet, sinon node_modules/dates-fr/.
    for (const paquet of programme.paquetsHumalis ?? []) {
      if (!NOM_DE_PAQUET.test(paquet.nom)) {
        diagnostics.push({ gravite: 'erreur', ligne: paquet.ligne, message: `« ${paquet.nom} » n'est pas un nom de paquet : des minuscules, des chiffres et des tirets (« dates-fr »), comme sur npm.` });
        continue;
      }
      const places = placesDuPaquet(base, paquet.nom);
      const cible = places.find((p) => vus.has(p)) ?? places.find((p) => lire(p) !== undefined);
      if (cible === undefined) {
        diagnostics.push({ gravite: 'erreur', ligne: paquet.ligne, message: `le paquet « ${paquet.nom} » est introuvable (cherché dans paquets/${paquet.nom}/ et node_modules/${paquet.nom}/, à côté du projet puis dans les dossiers au-dessus, fichier paquet.humalis). Pour en créer un : humalis paquet nouveau ${paquet.nom}.` });
        continue;
      }
      if (vus.has(cible)) continue;
      const texte = lire(cible)!;
      const entete = /^paquet\s+"([^"]+)"\s+version\s+"([^"]+)"/m.exec(texte);
      if (!entete) {
        diagnostics.push({ gravite: 'erreur', ligne: paquet.ligne, message: `${nomDe(cible)} n'est pas un paquet Humalis : sa première déclaration est « paquet "${paquet.nom}" version "1.0.0" ».` });
        continue;
      }
      if (entete[1] !== paquet.nom) {
        diagnostics.push({ gravite: 'erreur', ligne: paquet.ligne, message: `${nomDe(cible)} déclare le paquet « ${entete[1]} », pas « ${paquet.nom} ».` });
        continue;
      }
      if (paquet.version && !versionConvient(entete[2]!, paquet.version)) {
        diagnostics.push({ gravite: 'erreur', ligne: paquet.ligne, message: `le paquet « ${paquet.nom} » trouvé (${nomDe(cible)}) est en version ${entete[2]} ; ce projet demande la version ${paquet.version}${paquet.version.split('.').length < 3 ? '.x' : ''}. Installez une version qui convient, ou changez « version "${paquet.version}" ».` });
        continue;
      }
      textesDesPaquets.set(paquet.nom, { version: entete[2]!, textes: [], sources: [] });
      dossiersDesPaquets.set(paquet.nom, dossier(cible));
      charger(cible, texte, paquet.nom);
    }
    enCours.pop();
  };

  const source = sourcePrincipale ?? lire(complet);
  if (source === undefined) throw new Error(`le fichier principal « ${principal} » n'a pas pu être lu`);
  // « type article : » écrit dans un fichier utilisé : « article avec … » se lit déjà dans le fichier principal.
  const sources = new Map<string, string>();
  const types = typesDesFichiers(complet, source, lire, sources);
  const aDesMessages = /^message[ \t]+ros\b/mu;
  if (sources.size > 1 && [...sources.values()].some((texte) => aDesMessages.test(texte))) {
    const fichiersLus = [...sources.keys()].map(nomDe);
    try {
      const jetons = [...sources.values()].flatMap((texte, i) => {
        if (!aDesMessages.test(texte)) return [];
        try {
          return [analyser(texte).map((t) => ({ ...t, ligne: t.ligne + i * DECALAGE }))];
        } catch (e) {
          if (e instanceof ErreurLexicale) return []; // La lecture du fichier indique la faute lexicale.
          throw e;
        }
      });
      typesRos = recenserTypesRos(jetons);
    } catch (e) {
      if (!(e instanceof ErreurSyntaxique)) throw e;
      return { diagnostics: [situer({ gravite: 'erreur', message: sansPrefixe(e.message), ligne: e.ligne }, fichiersLus)], fichiers: fichiersLus };
    }
  }
  avecTypesDuProjet(types, () => charger(complet, source));

  verifierInternes(programmes, paquetDuFichier, diagnostics);
  const fin = (): ResultatCompilation => {
    const paquets = [...textesDesPaquets].map(([nom, { version, textes, sources }]) => {
      const empreinte = empreinteDe(textes.join('\n')), empreinteAvant = empreinteDe(sources.join('\n'));
      return { nom, version, ...(empreinte ? { empreinte } : {}), ...(empreinteAvant ? { empreinteAvant } : {}) };
    });
    return {
      diagnostics: diagnostics.map((d) => situer(d, fichiers)).sort(parFichierEtLigne),
      fichiers,
      textesSources,
      ...(paquets.length ? { paquets } : {}),
    };
  };
  if (diagnostics.some((d) => d.gravite === 'erreur')) return fin();

  const programme = reunir(programmes, fichiers, diagnostics, paquetDuFichier);
  const ros = programme.micrologiciel?.ros;
  if (ros && options.interfaceRosInstallee) {
    for (const [nom, message] of Object.entries(ros.types)) {
      if (message.personnel && options.interfaceRosInstallee(message.ros)) {
        ros.types[nom] = { ...message, externe: true };
      }
    }
  }
  for (const donnees of programme.donneesFichiers) {
    const cible = joindre(base, donnees.chemin);
    const genre = donnees.texte ? 'le fichier texte' : 'le fichier de données';
    const paquetOrigine = paquetDeLObjet.get(donnees);
    if (!donnees.chemin.startsWith('./') && !donnees.chemin.startsWith('../')) {
      diagnostics.push({ gravite: 'erreur', ligne: donnees.ligne, message: `${genre} « ${donnees.chemin} » doit avoir un chemin relatif (./…).` });
      continue;
    }
    if (paquetOrigine) {
      if (!dansDossierDuPaquet(paquetOrigine, cible)) continue; // l'erreur « sort du dossier du paquet » a déjà été posée
    } else if (relatif(base, cible).startsWith('..')) {
      diagnostics.push({ gravite: 'erreur', ligne: donnees.ligne, message: `${genre} « ${donnees.chemin} » sort du projet.` });
      continue;
    }
    const contenu = lire(cible);
    if (contenu === undefined) {
      diagnostics.push({ gravite: 'erreur', ligne: donnees.ligne, message: `${genre} « ${donnees.chemin} » est introuvable (cherché à côté du fichier Humalis).` });
      continue;
    }
    if (paquetOrigine) {
      ajouterMorceauPaquet(paquetOrigine, relatif(dossiersDesPaquets.get(paquetOrigine)!, cible), contenu);
    }
    if (new TextEncoder().encode(contenu).length > 1_048_576) {
      diagnostics.push({ gravite: 'erreur', ligne: donnees.ligne, message: `${genre} « ${donnees.chemin} » dépasse 1 Mo : ${donnees.texte ? 'découpez-le en plusieurs fichiers' : 'utilisez une source pour des données plus grandes'}.` });
      continue;
    }
    try {
      if (donnees.texte) {
        // Le texte tel quel : une seule partie de texte, jamais lue comme des « {…} ».
        programme.partages.push({ type: 'Variable', nom: donnees.nom, valeur: { type: 'Chaine', parties: [{ type: 'texte', valeur: contenu.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') }], ligne: donnees.ligne }, options: { partagee: true }, fichierDonnees: donnees.chemin, ligne: donnees.ligne });
        continue;
      }
      const valeur = donnees.chemin.endsWith('.csv') ? lireCsv(contenu) : donnees.chemin.endsWith('.json') ? lireJson(contenu) : undefined;
      if (valeur === undefined) throw new Error('seuls les fichiers .csv et .json sont acceptés.');
      programme.partages.push({ type: 'Variable', nom: donnees.nom, valeur: valeurDonnee(valeur, donnees.ligne), options: { partagee: true }, fichierDonnees: donnees.chemin, ligne: donnees.ligne });
    } catch (erreur) {
      diagnostics.push({ gravite: 'erreur', ligne: donnees.ligne, message: `${genre} « ${donnees.chemin} » : ${(erreur as Error).message}` });
    }
  }
  // « lire tableau "ventes.csv" » : les colonnes du fichier, lues à la compilation (src/donnees/schema.ts).
  lireSchemasDesTableaux(programme, base, lire, options.lireMorceau);
  // « le fichier "requetes/catalogue.graphql" » dans un serveur : un texte du projet, lu tel quel (100 Ko au plus).
  for (const noeud of fichiersTexte(programme.serveurs)) {
    const chemin = noeud.chemin.startsWith('./') || noeud.chemin.startsWith('../') ? noeud.chemin : './' + noeud.chemin;
    const cible = joindre(base, chemin);
    if (relatif(base, cible).startsWith('..') || noeud.chemin.startsWith('/')) {
      diagnostics.push({ gravite: 'erreur', ligne: noeud.ligne, message: `le fichier « ${noeud.chemin} » sort du projet : écrivez un chemin à côté du fichier Humalis.` });
      continue;
    }
    const contenu = lire(cible);
    if (contenu === undefined) {
      diagnostics.push({ gravite: 'erreur', ligne: noeud.ligne, message: `le fichier « ${noeud.chemin} » est introuvable (cherché à côté du fichier Humalis).` });
      continue;
    }
    if (new TextEncoder().encode(contenu).length > 102_400) {
      diagnostics.push({ gravite: 'erreur', ligne: noeud.ligne, message: `le fichier « ${noeud.chemin} » dépasse 100 Ko : un texte envoyé à une API reste court.` });
      continue;
    }
    noeud.contenu = contenu;
  }
  if (diagnostics.some((d) => d.gravite === 'erreur')) return fin();
  const classesCss = new Set<string>();
  let cssIllisible = false;
  for (const bloc of programme.styles) {
    const resultat = verifierCss(bloc.css, bloc.ligne + 1);
    for (const nom of resultat.classes) classesCss.add(nom);
    diagnostics.push(...resultat.diagnostics);
  }
  for (const fichier of programme.fichiersStyle) {
    const cibleStyle = joindre(base, fichier.chemin);
    const contenu = lire(cibleStyle);
    if (contenu === undefined) { cssIllisible = true; continue; }
    const paquetStyle = paquetDeLObjet.get(fichier);
    if (paquetStyle && dansDossierDuPaquet(paquetStyle, cibleStyle)) {
      ajouterMorceauPaquet(paquetStyle, relatif(dossiersDesPaquets.get(paquetStyle)!, cibleStyle), contenu);
    }
    // Un style écrit en Swift, Kotlin ou XAML : ses noms, sans le lire comme du CSS.
    const langue = langueDuStyle(fichier.chemin);
    if (langue !== 'css') {
      for (const nom of nomsDesStylesNatifs(langue, contenu)) classesCss.add(nom);
      continue;
    }
    const resultat = verifierCss(contenu, 1, fichier.chemin.replace(/^\.\//, ''));
    for (const nom of resultat.classes) classesCss.add(nom);
    diagnostics.push(...resultat.diagnostics);
  }
  for (const fichier of programme.fichiersIcones ?? []) {
    const cibleIcones = joindre(base, fichier.chemin);
    const contenu = lire(cibleIcones);
    if (contenu === undefined) continue;
    const paquetIcones = paquetDeLObjet.get(fichier);
    if (paquetIcones && dansDossierDuPaquet(paquetIcones, cibleIcones)) {
      ajouterMorceauPaquet(paquetIcones, relatif(dossiersDesPaquets.get(paquetIcones)!, cibleIcones), contenu);
    }
    let icones: ReturnType<typeof lireIconesSvg>;
    try { icones = lireIconesSvg(contenu); } catch (e) {
      if (!(e instanceof SvgIllisible)) throw e;
      diagnostics.push({ gravite: 'erreur', message: `« ${fichier.chemin} » ne se lit pas : ${e.message}.`, ligne: fichier.ligne });
      continue;
    }
    if (icones.length === 0 && contenu.includes('<svg')) diagnostics.push({ gravite: 'erreur', message: `« ${fichier.chemin} » ne contient aucune icône : chaque dessin s'écrit <symbol id="nom" viewBox="0 0 24 24">…</symbol>.`, ligne: fichier.ligne });
    (programme.iconesDessinees ??= []).push(...icones);
  }
  const composants = new Map<string, NonNullable<Programme['paquetsCarte']>[number]>();
  for (const paquet of programme.paquetsCarte ?? []) {
    const premier = composants.get(paquet.nom);
    if (!premier) composants.set(paquet.nom, paquet);
    else if (premier.version !== paquet.version) diagnostics.push({
      gravite: 'erreur', ligne: paquet.ligne,
      message: `le composant ESP-IDF « ${paquet.nom} » a deux versions (${premier.version} et ${paquet.version}). Gardez une version pour le projet.`,
    });
  }
  if (programme.paquetsCarte) programme.paquetsCarte = [...composants.values()];
  const analyse = analyserSens(programme, cssIllisible ? undefined : classesCss);
  diagnostics.push(...analyse.diagnostics);
  if (diagnostics.some((d) => d.gravite === 'erreur')) return fin();
  return { ...fin(), application: construireRepresentation(programme, analyse) };
}

function valeurDonnee(valeur: unknown, ligne: number): Expression {
  if (typeof valeur === 'string') return { type: 'Chaine', parties: [{ type: 'texte', valeur }], ligne };
  if (typeof valeur === 'number') return { type: 'Nombre', valeur, ligne };
  if (typeof valeur === 'boolean') return { type: 'Booleen', valeur, ligne };
  if (Array.isArray(valeur)) return { type: 'Liste', elements: valeur.map((v) => valeurDonnee(v, ligne)), ligne };
  if (valeur && typeof valeur === 'object') return { type: 'Fiche', champs: Object.entries(valeur).map(([nom, v]) => ({ nom, valeur: valeurDonnee(v, ligne), ligne })), ligne };
  return { type: 'Rien', ligne };
}

/** Le programme de tout le projet : les pages, composants, variables et serveurs de chaque fichier. */
function reunir(programmes: Programme[], fichiers: string[], diagnostics: Diagnostic[], paquetDuFichier: string[]): Programme {
  const duPaquet = (ligne: number) => paquetDuFichier[Math.floor(ligne / DECALAGE)] !== '';
  // Une constante ou un calcul du haut d'un fichier vaut pour tout le projet ; il arrive dans le même ordre, sauf là où la page a le sien.
  for (const source of programmes) {
    for (const calcul of [...(source.calculsPartages ?? [])].reverse()) {
      for (const p of programmes.filter((x) => x !== source)) {
        for (const lieu of [...p.pages, ...p.composants, ...(p.entete ? [p.entete] : []), ...(p.pied ? [p.pied] : []), ...(p.barreDessinee ? [p.barreDessinee] : []), ...(p.ouverture ? [p.ouverture] : [])]) {
          if (!lieu.corps.some((i) => i.type === 'Variable' && i.nom === calcul.nom)) lieu.corps.unshift({ ...calcul });
        }
      }
    }
  }
  const [premier, ...autres] = programmes;
  const tout: Programme = {
    ...premier,
    pages: [...premier.pages],
    styles: [...premier.styles],
    fichiersStyle: [...premier.fichiersStyle],
    fichiersIcones: [...(premier.fichiersIcones ?? [])],
    dossiersMedias: [...(premier.dossiersMedias ?? [])],
    donneesFichiers: [...premier.donneesFichiers],
    partages: [...premier.partages],
    composantsExternes: [...premier.composantsExternes],
    paquetsSwift: [...(premier.paquetsSwift ?? [])],
    paquetsAndroid: [...(premier.paquetsAndroid ?? [])],
    paquetsWindows: [...(premier.paquetsWindows ?? [])],
    paquetsCarte: [...(premier.paquetsCarte ?? [])],
    ...(premier.liensProfonds ? { liensProfonds: premier.liensProfonds } : {}),
    ...(premier.misesAJour ? { misesAJour: premier.misesAJour } : {}),
    ...(premier.misesAJourMagasin ? { misesAJourMagasin: premier.misesAJourMagasin } : {}),
    ...(premier.pagesGardees ? { pagesGardees: premier.pagesGardees } : {}),
    ...(premier.vibrationAuToucher ? { vibrationAuToucher: premier.vibrationAuToucher } : {}),
    ...(premier.ongletsApplication ? { ongletsApplication: premier.ongletsApplication } : {}),
    ...(premier.barreLaterale ? { barreLaterale: premier.barreLaterale } : {}),
    ...(premier.barreSurOngletsSeulement ? { barreSurOngletsSeulement: true } : {}),
    composants: [...premier.composants],
    ...(premier.formes ? { formes: {
      ...premier.formes,
      widgets: [...premier.formes.widgets],
      activites: [...premier.formes.activites],
      raccourcisIcone: [...premier.formes.raccourcisIcone],
      commandesVocales: [...premier.formes.commandesVocales],
      recherches: [...premier.formes.recherches],
      tuiles: [...premier.formes.tuiles],
      minis: [...premier.formes.minis],
      voitures: [...premier.formes.voitures],
      menusClicDroit: [...premier.formes.menusClicDroit],
      claviers: [...premier.formes.claviers],
      fichiersOuverts: [...premier.formes.fichiersOuverts],
      boutonsNotification: [...premier.formes.boutonsNotification],
      donneesLocales: [...premier.formes.donneesLocales],
    } } : {}),
    serveurs: [],
    ...(premier.iasAppareil?.length ? { iasAppareil: [...premier.iasAppareil] } : {}),
    sources: [...premier.sources],
    ...(programmes.some((p) => p.calculsPartages) ? { calculsPartages: programmes.flatMap((p) => p.calculsPartages ?? []) } : {}),
    // Toutes les expériences du projet : une expérience déclarée deux fois est signalée par l'analyse.
    ...(programmes.some((p) => p.experiences?.length) ? { experiences: programmes.flatMap((p) => p.experiences ?? []) } : {}),
    fonctions: [...premier.fonctions],
    typesDeclares: [...(premier.typesDeclares ?? [])],
    pilotes: [...(premier.pilotes ?? [])],
    roles: [...(premier.roles ?? [])],
    methodes: new Map(premier.methodes ?? []),
    tests: [...premier.tests],
    robots: [...(premier.robots ?? [])],
    mondes: [...(premier.mondes ?? [])],
  };
  // Plusieurs serveurs : autant de services (« comptes du serveur … » dans tous sauf un). Le même nom, plus bas ou dans
  // un autre fichier : la suite du même serveur. Jamais depuis un paquet, qui ajouterait ses routes et ses droits.
  for (const serveur of programmes.flatMap((p) => p.serveurs)) {
    if (duPaquet(serveur.ligne)) {
      diagnostics.push({
        gravite: 'erreur',
        message: `un paquet ne peut pas déclarer de serveur (« ${serveur.nom} ») : seule l'application peut déclarer un serveur.`,
        ligne: serveur.ligne,
      });
      continue;
    }
    const deja = tout.serveurs.find((x) => x.nom === serveur.nom);
    if (!deja) tout.serveurs.push(serveur);
    else ajouterAuServeur(deja, serveur, diagnostics);
  }
  // Ce qui se répète : les traductions, les styles, les dessins 3d, les agents sur l'appareil et leurs outils de chaque fichier.
  for (const cle of ['traductions', 'stylesHumalis', 'dessins3d', 'agentsAppareil', 'definitionsOutils'] as const) {
    const reunis = programmes.flatMap((p) => (p[cle] ?? []) as unknown[]);
    if (reunis.length) (tout as unknown as Record<string, unknown[]>)[cle] = reunis;
  }
  for (const p of autres) {
    if (p.langues) {
      if (tout.langues) diagnostics.push({ gravite: 'erreur', message: `un seul bloc « langues » par application : il est déjà déclaré (ligne ${tout.langues.ligne}).`, ligne: p.langues.ligne });
      else tout.langues = p.langues;
    }
    for (const page of p.pages) {
      const deja = tout.pages.find((x) => x.nom === page.nom);
      if (deja) {
        diagnostics.push({ gravite: 'erreur', message: `la page « ${page.nom} » est déjà déclarée (ligne ${deja.ligne}).`, ligne: page.ligne });
      } else tout.pages.push(page);
    }
    for (const ia of p.iasAppareil ?? []) {
      const deja = (tout.iasAppareil ?? []).find((x) => x.nom === ia.nom);
      if (deja) {
        diagnostics.push({ gravite: 'erreur', message: `l’IA sur l’appareil « ${ia.nom} » est déjà déclarée (ligne ${deja.ligne}).`, ligne: ia.ligne });
      } else (tout.iasAppareil ??= []).push(ia);
    }
    // Plusieurs blocs « source » portant le même nom sont fusionnés par l'analyse (défaut 9).
    tout.sources.push(...p.sources);
    for (const fonction of p.fonctions) {
      const deja = tout.fonctions.find((x) => x.nom === fonction.nom);
      if (deja) {
        diagnostics.push({ gravite: 'erreur', message: `la fonction « ${fonction.nom} » est déjà définie (ligne ${deja.ligne}).`, ligne: fonction.ligne });
      } else tout.fonctions.push(fonction);
    }
    // Un type déclaré deux fois est signalé par l'analyse, avec ses deux lignes.
    tout.typesDeclares!.push(...(p.typesDeclares ?? []));
    // Les pilotes des paquets (« pilote bme280 sur i2c … ») : un appareil des branchements s'en sert.
    tout.pilotes!.push(...(p.pilotes ?? []));
    // Les rôles et les méthodes (dépliées dans chaque fichier) : les rôles se vérifient sur le projet réuni.
    tout.roles!.push(...(p.roles ?? []));
    for (const [type, methodes] of p.methodes ?? []) tout.methodes!.set(type, methodes);
    tout.tests.push(...p.tests);
    // Les robots et les mondes : un nom ne sert qu'une fois dans le projet.
    for (const robot of p.robots ?? []) {
      const deja = tout.robots!.find((r) => r.nom === robot.nom);
      if (deja) diagnostics.push({ gravite: 'erreur', message: `le robot « ${robot.nom} » est déjà décrit (ligne ${deja.ligne}).`, ligne: robot.ligne });
      else tout.robots!.push(robot);
    }
    for (const monde of p.mondes ?? []) {
      const deja = tout.mondes!.find((m) => m.nom === monde.nom);
      if (deja) diagnostics.push({ gravite: 'erreur', message: `le monde « ${monde.nom} » est déjà décrit (ligne ${deja.ligne}).`, ligne: monde.ligne });
      else tout.mondes!.push(monde);
    }
    if (p.site) {
      if (tout.site) {
        diagnostics.push({ gravite: 'erreur', message: `un seul bloc « site » par application : il est déjà déclaré (ligne ${tout.site.ligne}).`, ligne: p.site.ligne });
      } else tout.site = p.site;
    }
    if (p.theme) {
      if (tout.theme) {
        diagnostics.push({
          gravite: 'erreur',
          message: `un seul bloc « theme » par application : il est déjà déclaré (ligne ${tout.theme.ligne}). Réunissez les couleurs et les polices dans le même bloc.`,
          ligne: p.theme.ligne,
        });
      } else tout.theme = p.theme;
    }
    for (const [genre, champ] of [['entete', 'entete'], ['pied', 'pied'], ['barre laterale', 'barreDessinee'], ['ouverture', 'ouverture']] as const) {
      const autre = p[champ];
      if (!autre) continue;
      if (tout[champ]) {
        diagnostics.push({
          gravite: 'erreur',
          message: `un seul « ${genre} » par application : il est déjà déclaré (ligne ${tout[champ]!.ligne}).`,
          ligne: autre.ligne,
        });
      } else tout[champ] = autre;
    }
    tout.styles.push(...p.styles);
    tout.fichiersStyle.push(...p.fichiersStyle);
    tout.fichiersIcones!.push(...(p.fichiersIcones ?? []));
    tout.dossiersMedias!.push(...(p.dossiersMedias ?? []));
    tout.donneesFichiers.push(...p.donneesFichiers);
    tout.partages.push(...p.partages);
    tout.paquetsSwift!.push(...(p.paquetsSwift ?? []));
    tout.paquetsAndroid!.push(...(p.paquetsAndroid ?? []));
    tout.paquetsWindows!.push(...(p.paquetsWindows ?? []));
    tout.paquetsCarte!.push(...(p.paquetsCarte ?? []));
    // Les formes d'application d'un fichier utilisé rejoignent celles du programme ; un paquet ne peut en déclarer aucune.
    if (p.formes) {
      const pf = p.formes;
      const clesFormes = ['widgets', 'activites', 'raccourcisIcone', 'commandesVocales', 'recherches', 'tuiles', 'minis', 'voitures', 'menusClicDroit', 'claviers', 'fichiersOuverts', 'boutonsNotification', 'donneesLocales'] as const;
      const ligneDePaquet = pf.erreurArrive && duPaquet(pf.erreurArrive.ligne)
        ? pf.erreurArrive.ligne
        : pf.demarrage && duPaquet(pf.demarrage.ligne)
          ? pf.demarrage.ligne
          : pf.partageRecu && duPaquet(pf.partageRecu.ligne)
            ? pf.partageRecu.ligne
            : clesFormes.flatMap((cle) => pf[cle] as { ligne: number }[]).find((item) => duPaquet(item.ligne))?.ligne;
      if (ligneDePaquet !== undefined) {
        diagnostics.push({
          gravite: 'erreur',
          message: pf.erreurArrive && duPaquet(pf.erreurArrive.ligne)
            ? 'un paquet ne peut pas déclarer « quand une erreur arrive » : seule l\'application peut choisir où envoyer ses erreurs.'
            : 'un paquet ne peut pas déclarer de forme d\'application : seule l\'application peut les définir.',
          ligne: ligneDePaquet,
        });
      } else {
        const f = (tout.formes ??= formesVides());
        for (const cle of clesFormes) (f[cle] as unknown[]).push(...pf[cle]);
        if (pf.demarrage) {
          if (f.demarrage) diagnostics.push({ gravite: 'erreur', message: `« au demarrage » est déjà déclaré (ligne ${f.demarrage.ligne}) : gardez un seul bloc dans le projet.`, ligne: pf.demarrage.ligne });
          else f.demarrage = pf.demarrage;
        }
        if (pf.partageRecu) {
          if (f.partageRecu) diagnostics.push({ gravite: 'erreur', message: `« quand un partage arrive » est déjà déclaré (ligne ${f.partageRecu.ligne}) : gardez un seul bloc dans le projet.`, ligne: pf.partageRecu.ligne });
          else f.partageRecu = pf.partageRecu;
        }
        if (pf.erreurArrive) {
          if (f.erreurArrive) diagnostics.push({ gravite: 'erreur', message: `« quand une erreur arrive » est déjà déclaré (ligne ${f.erreurArrive.ligne}) : gardez un seul bloc dans le projet.`, ligne: pf.erreurArrive.ligne });
          else f.erreurArrive = pf.erreurArrive;
        }
      }
    }
    tout.liensProfonds ??= p.liensProfonds;
    tout.misesAJour ??= p.misesAJour;
    tout.misesAJourMagasin ??= p.misesAJourMagasin;
    tout.vibrationAuToucher ??= p.vibrationAuToucher;
    if (p.pagesGardees) {
      if (tout.pagesGardees) diagnostics.push({ gravite: 'erreur', message: `« pages gardees sur l’appareil » est déjà écrit (ligne ${tout.pagesGardees.ligne}) : gardez-le dans un seul fichier du projet.`, ligne: p.pagesGardees.ligne });
      else tout.pagesGardees = p.pagesGardees;
    }
    tout.ongletsApplication ??= p.ongletsApplication;
    tout.barreLaterale ??= p.barreLaterale;
    tout.barreSurOngletsSeulement ??= p.barreSurOngletsSeulement;
    // Un composant (Humalis, module JavaScript ou vue native) n'a qu'une définition dans toute l'application.
    for (const composant of [...p.composants, ...p.composantsExternes]) {
      const deja = [...tout.composants, ...tout.composantsExternes].find((x) => x.nom === composant.nom);
      if (deja) {
        diagnostics.push({ gravite: 'erreur', message: `le composant « ${composant.nom} » est déjà défini (ligne ${deja.ligne}).`, ligne: composant.ligne });
      } else if (composant.type === 'ComposantExterne') tout.composantsExternes.push(composant);
      else tout.composants.push(composant);
    }
  }
  for (const erreur of deplierEntreFichiers(programmes, tout, (ligne) => fichiers[Math.floor(ligne / DECALAGE)] ?? '')) {
    diagnostics.push({ gravite: 'erreur', message: sansPrefixe(erreur.message), ligne: erreur.ligne });
  }
  finirServeurs(tout.serveurs, diagnostics);
  return tout;
}

const parFichierEtLigne = (a: Diagnostic, b: Diagnostic) =>
  (a.fichier ?? '').localeCompare(b.fichier ?? '') || a.ligne - b.ligne;

/** Ajoute un décalage à chaque « ligne » de l'arbre d'un fichier utilisé. */
function decaler(noeud: unknown, decalage: number, dejaDecale?: object): void {
  if (noeud === dejaDecale) return;
  if (Array.isArray(noeud)) {
    for (const n of noeud) decaler(n, decalage, dejaDecale);
  } else if (noeud !== null && typeof noeud === 'object') {
    const objet = noeud as Record<string, unknown>;
    for (const [cle, valeur] of Object.entries(objet)) {
      if (cle === 'ligne' && typeof valeur === 'number') objet[cle] = valeur + decalage;
      else decaler(valeur, decalage, dejaDecale);
    }
  }
}

// ─── Les chemins, écrits à la main (le compilateur n'utilise pas node:path) ─

function normaliser(chemin: string): string {
  const parties: string[] = [];
  const absolu = chemin.startsWith('/');
  for (const partie of chemin.replace(/\\/g, '/').split('/')) {
    if (partie === '' || partie === '.') continue;
    if (partie === '..' && parties.length > 0 && parties[parties.length - 1] !== '..') parties.pop();
    else if (partie !== '..' || !absolu) parties.push(partie);
  }
  return (absolu ? '/' : '') + parties.join('/');
}

const dossier = (chemin: string) => (chemin.includes('/') ? chemin.slice(0, chemin.lastIndexOf('/')) || '/' : '');

/**
 * Où chercher un paquet : paquets/<nom>/ puis node_modules/<nom>/, à côté du projet, puis dans chaque dossier au-dessus
 * (comme node_modules pour Node) : un projet rangé dans apps/caisse/ trouve les paquets du dépôt. Le plus proche gagne.
 */
function placesDuPaquet(base: string, nom: string): string[] {
  const places: string[] = [];
  for (let d = base; ; d = dossier(d)) {
    places.push(joindre(d, `paquets/${nom}/paquet.humalis`), joindre(d, `node_modules/${nom}/paquet.humalis`));
    if (d === '' || d === '/') break;
  }
  return places;
}
const nomFichier = (chemin: string) => chemin.slice(chemin.lastIndexOf('/') + 1);
const joindre = (base: string, chemin: string) =>
  normaliser(chemin.startsWith('/') || base === '' ? chemin : `${base}/${chemin}`);

/** Le chemin vu depuis `base` : « pages/panier.humalis », « ../commun.humalis ». */
function relatif(base: string, chemin: string): string {
  if (base === '') return chemin;
  const a = base.split('/').filter(Boolean);
  const b = chemin.split('/').filter(Boolean);
  let commun = 0;
  while (commun < a.length && commun < b.length && a[commun] === b[commun]) commun++;
  return [...Array(a.length - commun).fill('..'), ...b.slice(commun)].join('/');
}

/** Les « le fichier "…" » écrits dans les serveurs, à n'importe quelle profondeur. */
function fichiersTexte(racine: unknown): FichierTexte[] {
  const trouves: FichierTexte[] = [];
  const parcourir = (noeud: unknown): void => {
    if (Array.isArray(noeud)) { for (const n of noeud) parcourir(n); return; }
    if (noeud === null || typeof noeud !== 'object') return;
    if ((noeud as { type?: unknown }).type === 'FichierTexte') { trouves.push(noeud as FichierTexte); return; }
    for (const valeur of Object.values(noeud)) parcourir(valeur);
  };
  parcourir(racine);
  return trouves;
}

/**
 * « interne fonction … », « interne type … » : un nom gardé pour son paquet. Employé dans un fichier d'un autre paquet
 * (ou du projet), c'est une erreur, à la ligne de l'emploi.
 */
function verifierInternes(programmes: Programme[], paquetDuFichier: string[], diagnostics: Diagnostic[]): void {
  const internes = new Map<string, string>();
  programmes.forEach((p, k) => {
    const paquet = paquetDuFichier[k] ?? '';
    if (!paquet) return;
    for (const f of [...p.fonctions, ...(p.definitionsActions ?? [])]) if (f.interne) internes.set(f.nom, paquet);
    for (const t of p.typesDeclares ?? []) if (t.interne) internes.set(t.nom, paquet);
    for (const r of p.roles ?? []) if (r.interne) internes.set(r.nom, paquet);
  });
  if (internes.size === 0) return;
  programmes.forEach((p, k) => {
    const ici = paquetDuFichier[k] ?? '';
    const vus = new Set<string>();
    const parcourir = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(parcourir);
      if (!v || typeof v !== 'object') return;
      const o = v as Record<string, unknown>;
      const nom = (o.type === 'Appel' || o.type === 'Reference' || o.type === 'Execution') && typeof o.nom === 'string' ? o.nom : o.genre === 'nomme' && typeof o.nom === 'string' ? o.nom : typeof o.modele === 'string' ? o.modele : undefined;
      const paquet = nom !== undefined ? internes.get(nom) : undefined;
      if (nom !== undefined && paquet !== undefined && paquet !== ici && typeof o.ligne === 'number' && !vus.has(nom)) {
        vus.add(nom);
        diagnostics.push({ gravite: 'erreur', ligne: o.ligne, message: `« ${nom} » est interne au paquet « ${paquet} » : il ne s'emploie que dans ce paquet. Employez ce que le paquet montre (ses fonctions et ses types sans « interne »).` });
      }
      for (const valeur of Object.values(o)) parcourir(valeur);
    };
    parcourir({ pages: p.pages, fonctions: p.fonctions, programme: p.programme, composants: p.composants, typesDeclares: p.typesDeclares, tests: p.tests, partages: p.partages });
  });
}

/** Un morceau d'un fichier : `debut` ou `fin`, au plus `taille` octets ; `complet` si le morceau est le fichier entier. */
export type LecteurMorceau = (chemin: string, ou: 'debut' | 'fin', taille: number) => { octets: Uint8Array; complet: boolean } | undefined;

/**
 * « lire tableau "ventes.csv" » avec un chemin écrit : le compilateur lit les colonnes du fichier, s'il est là, et les
 * range sur la phrase (`lu`). Un fichier absent n'est pas une faute ici : un type écrit peut donner les colonnes.
 */
function lireSchemasDesTableaux(programme: Programme, base: string, lire: Lecteur, lireMorceau: LecteurMorceau | undefined): void {
  const vus = new Set<unknown>();
  const visiter = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) {
      noeud.forEach(visiter);
      return;
    }
    const objet = noeud as Record<string, unknown>;
    if (objet.type === 'OperationTableau' && objet.operation === 'lire') lireUnSchema(objet as unknown as OperationTableau, base, lire, lireMorceau);
    for (const valeur of Object.values(objet)) visiter(valeur);
  };
  visiter(programme);
}

function lireUnSchema(phrase: OperationTableau, base: string, lire: Lecteur, lireMorceau: LecteurMorceau | undefined): void {
  const source = phrase.source;
  if (source.type !== 'Chaine' || source.parties.some((p) => p.type !== 'texte')) return;
  const chemin = source.parties.map((p) => p.valeur).join('');
  const format = formatDuChemin(chemin);
  if (!format) {
    phrase.lu = { illisible: `« ${chemin} » : un tableau se lit dans un fichier .csv, .tsv, .json, .jsonl ou .parquet.` };
    return;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(chemin)) {
    phrase.lu = { illisible: `« ${chemin} » est une adresse : un tableau se lit dans un fichier (envoyer requete … puis ecrire … dans le fichier, d'abord).` };
    return;
  }
  if (chemin.startsWith('/') || chemin.includes('\\')) return;
  const cible = joindre(base, chemin.startsWith('./') || chemin.startsWith('../') ? chemin : './' + chemin);
  if (base !== '' && (relatif(base, cible) === '..' || relatif(base, cible).startsWith('../'))) return;
  try {
    if (format === 'parquet') {
      if (!lireMorceau) return;
      let morceau = lireMorceau(cible, 'fin', 64 * 1024);
      if (!morceau) return;
      let lu = schemaParquet(morceau.octets);
      if ('manque' in lu) {
        morceau = lireMorceau(cible, 'fin', lu.manque);
        if (!morceau) return;
        lu = schemaParquet(morceau.octets);
        if ('manque' in lu) throw new Error('les métadonnées du fichier Parquet sont coupées.');
      }
      phrase.lu = lu;
      return;
    }
    let texte: string | undefined;
    let complet = true;
    if (lireMorceau) {
      const morceau = lireMorceau(cible, 'debut', OCTETS_ECHANTILLON);
      if (!morceau) return;
      texte = new TextDecoder().decode(morceau.octets);
      complet = morceau.complet;
    } else {
      texte = lire(cible);
    }
    if (texte === undefined) return;
    phrase.lu = format === 'csv'
      ? schemaCsv(texte, phrase.options ?? {}, complet)
      : schemaJson(texte, /\.(jsonl|ndjson)$/i.test(chemin), complet);
  } catch (erreur) {
    phrase.lu = { illisible: `le fichier « ${chemin} » : ${(erreur as Error).message}` };
  }
}
