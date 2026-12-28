import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { compilerEnDocument } from '../src/navigateur-document.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { fichiersEntree } from '../src/cibles/serveur/entree.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { pageHorsLigne } from '../src/cibles/publication.js';
import { PAGE_RETOUR_GOOGLE } from '../src/cibles/web/projet.js';
import { RETOUR_LOCAL_SWIFT } from '../src/cibles/apple/retour-local.js';
import { CONNEXION_GOOGLE_CS } from '../src/cibles/windows/bibliotheque/connexion-google.js';
import { RELAIS_APERCU_HTML, documentIsole } from '../src/cibles/commun/vue-document.js';
import { PANNEAU_HTML } from '../src/machine/panneau.js';
import { PAGE_EDITEUR_HTML } from '../src/editeur-scene/page.js';
import { porteLaSignature, signerHtml as signer } from '../src/cibles/commun/signature.js';
import { pourLaCible } from '../src/ri/plateforme.js';

const VERSION_COMPILATEUR = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;

const BALISE_EXACTE = '<meta name="generator" content="Humalis">';

const PROGRAMME_COMPLET = [
  'langues :',
  '    francais',
  '    anglais',
  '',
  'site :',
  '    nom "Herbier"',
  '    description "Catalogue botanique."',
  '    version "2.4.1"',
  '    numero 9',
  '    adresse "https://herbier.exemple.fr"',
  '    hors ligne',
  '',
  'page "accueil" :',
  '    titre "Herbier" en anglais "Herbarium"',
  '    texte "Bienvenue" en anglais "Welcome"',
  '    lien "Catalogue" en anglais "Catalog" vers "catalogue"',
  '    variable apercu = "<!doctype html><html><head><title>Note</title></head><body><p>Texte</p></body></html>"',
  '    vue document apercu avec description "Note botanique" et scripts',
  '',
  'page "catalogue" :',
  '    titre "Plantes" en anglais "Plants"',
  '    texte "Fougères" en anglais "Ferns"',
].join('\n');

const PROGRAMME_SIMPLE = [
  'site :',
  '    nom "Herbier"',
  '    version "2.4.1"',
  '',
  'page "accueil" :',
  '    titre "Herbier"',
  '    texte "Bienvenue"',
].join('\n');

function compilerSansErreur(source: string) {
  const resultat = compiler(source);
  expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return resultat.application!;
}

/** Extrait le contenu de <head>...</head> et vérifie qu'il n'y a qu'un seul <head>. */
function extraireHead(html: string, etiquette: string): string {
  const correspondances = [...html.matchAll(/<head\b[^>]*>([\s\S]*?)<\/head>/gi)];
  expect(correspondances, `nombre de <head> dans ${etiquette}`).toHaveLength(1);
  return correspondances[0]![1]!;
}

/** Toutes les balises <meta ... name="generator" ...> présentes dans un extrait HTML. */
function balisesGenerateur(html: string): string[] {
  return [...html.matchAll(/<meta\b[^>]*\bname\s*=\s*(?:"generator"|'generator'|generator(?=[\s/>]))[^>]*>/gi)].map((m) => m[0]);
}

/** Vérifie qu'une page HTML porte exactement une fois la signature dans <head>, sans version ni donnée supplémentaire. */
function verifierSignatureHtml(html: string, etiquette: string): void {
  const head = extraireHead(html, etiquette);
  const dansHead = balisesGenerateur(head);
  expect(dansHead, `balise generator dans <head> (${etiquette})`).toEqual([BALISE_EXACTE]);
  expect(balisesGenerateur(html), `balise generator dans toute la page (${etiquette})`).toHaveLength(1);
  expect(dansHead[0]).not.toContain(VERSION_COMPILATEUR);
  expect(dansHead[0]).not.toContain('2.4.1');
  expect(dansHead[0]).not.toContain('Herbier');
}

describe('signature automatique — pages HTML (statique, moteur, bureau, publication, serveur)', () => {
  it('site statique : chaque page, 404.html, la page relais et la page hors ligne portent exactement une fois la balise', () => {
    const app = compilerSansErreur(PROGRAMME_COMPLET);
    const fichiers = genererProjetStatique(app, { nom: 'herbier', source: 'herbier.humalis', adresse: 'https://herbier.exemple.fr' });
    const pagesHtml = [...fichiers.entries()].filter(([nom]) => nom.endsWith('.html'));
    expect(pagesHtml.map(([nom]) => nom).sort()).toEqual(['404.html', 'catalogue.html', 'humalis/apercu.html', 'index.html']);
    for (const [nom, contenu] of pagesHtml) {
      verifierSignatureHtml(contenu, `statique:${nom}`);
    }
    const horsLigne = fichiers.get('hors-ligne.js')!;
    const messageExtrait = /const HORS_LIGNE = ("[\s\S]*?");\n/.exec(horsLigne);
    expect(messageExtrait).not.toBeNull();
    verifierSignatureHtml(JSON.parse(messageExtrait![1]!) as string, 'statique:hors-ligne.js');
  });

  it('moteur web : chaque page, les pages par langue, 404.html, auth-google.html, apercu.html et hors-ligne portent la balise', () => {
    const source = `${PROGRAMME_COMPLET.replace('langues :\n    francais\n    anglais', 'langues : francais, anglais avec adresse par langue')}\n\nserveur "api" :\n    connexion google\n    donnee plante :\n        nom : texte\n    route "plantes" :\n        tout le monde peut lire plante\n`;
    const app = compilerSansErreur(source);
    const fichiers = genererProjetMoteur(app, { nom: 'herbier', source: 'herbier.humalis', adresse: 'https://herbier.exemple.fr' });
    const pagesHtml = [...fichiers.entries()].filter(([nom]) => nom.endsWith('.html'));
    expect(pagesHtml.map(([nom]) => nom).sort()).toEqual([
      '404.html',
      'catalogue/index.html',
      'en/catalogue/index.html',
      'en/index.html',
      'index.html',
      'public/auth-google.html',
      'public/humalis/apercu.html',
    ]);
    for (const [nom, contenu] of pagesHtml) {
      verifierSignatureHtml(contenu, `moteur:${nom}`);
    }
    const horsLigne = fichiers.get('public/hors-ligne.js')!;
    const messageExtrait = /const HORS_LIGNE = ("[\s\S]*?");\n/.exec(horsLigne);
    expect(messageExtrait).not.toBeNull();
    verifierSignatureHtml(JSON.parse(messageExtrait![1]!) as string, 'moteur:public/hors-ligne.js');
  });

  it('bureau (Electron) et document autonome : les pages reprises ne doublent jamais la balise', () => {
    const sourceBureau = `${PROGRAMME_SIMPLE}\n\npage "rapide" dans la barre du systeme avec icone "etoile" :\n    titre "Accès rapide"\n`;
    const app = compilerSansErreur(sourceBureau);
    const fichiers = genererProjetDesktop(app, { nom: 'herbier', source: 'herbier.humalis' });
    const pagesHtml = [...fichiers.entries()].filter(([nom]) => nom.endsWith('.html'));
    expect(pagesHtml.length).toBeGreaterThanOrEqual(3);
    for (const [nom, contenu] of pagesHtml) {
      verifierSignatureHtml(contenu, `bureau:${nom}`);
    }

    const doc = compilerEnDocument(PROGRAMME_SIMPLE, { nom: 'herbier' });
    expect(doc.messages.filter((m) => m.erreur)).toEqual([]);
    verifierSignatureHtml(doc.document, 'compilerEnDocument');
  });

  it('pages partagées et pages du serveur (hors ligne, retour Google, relais aperçu, documentation API, OAuth MCP)', () => {
    const app = compilerSansErreur(PROGRAMME_SIMPLE);
    verifierSignatureHtml(pageHorsLigne(app.site!, 'fr'), 'pageHorsLigne:fr');
    verifierSignatureHtml(pageHorsLigne(app.site!, 'en'), 'pageHorsLigne:en');
    verifierSignatureHtml(PAGE_RETOUR_GOOGLE, 'PAGE_RETOUR_GOOGLE');
    verifierSignatureHtml(RELAIS_APERCU_HTML, 'RELAIS_APERCU_HTML');

    const sourceServeur = [
      'serveur "catalogue" :',
      '    comptes du serveur "identites"',
      '    documentation de l\'api',
      '    donnee plante :',
      '        nom : texte',
      '    route "plantes" :',
      '        tout le monde peut lire plante',
      '    route "outils" :',
      '        agent externe connecte peut lire plante',
      '',
      'serveur "identites" :',
      '    documentation de l\'api',
      '    roles botaniste',
    ].join('\n');
    const serveurs = compilerSansErreur(sourceServeur).serveurs;
    const fichiersServeur = genererProjetServeur(serveurs[0]!, { nom: 'catalogue', source: 'herbier.humalis' });

    // Pas d'en-tête X-Powered-By ajouté : il reste désactivé exprès.
    const codeServeur = fichiersServeur.get('src/serveur.ts')!;
    expect(codeServeur).toContain("disable('x-powered-by')");
    expect(codeServeur.toLowerCase()).not.toMatch(/setheader\(['"]x-powered-by|set\(['"]x-powered-by/);

    // Page /documentation du serveur.
    const codeDoc = fichiersServeur.get('src/humalis/documentation.ts')!;
    const jsonDoc = /export const PAGE_DOCUMENTATION = (".*");\n/.exec(codeDoc);
    expect(jsonDoc).not.toBeNull();
    verifierSignatureHtml(JSON.parse(jsonDoc![1]!) as string, 'serveur:documentation');

    // Page d'accueil /documentation du relais de services.
    const entree = fichiersEntree(serveurs).get('entree.mjs')!;
    const jsonAccueilDoc = /const PAGE_DOCUMENTATION = (".*");\n/.exec(entree);
    expect(jsonAccueilDoc).not.toBeNull();
    verifierSignatureHtml(JSON.parse(jsonAccueilDoc![1]!) as string, 'serveur:accueil-documentation');

    // Pages OAuth du serveur MCP produit et pages locales de retour Google (Apple, Windows).
    const codeMcp = fichiersServeur.get('src/humalis/mcp.ts')!;
    expect(codeMcp.match(/<meta name="generator" content="Humalis">/g)).toHaveLength(1);
    expect(RETOUR_LOCAL_SWIFT.replaceAll('\\"', '"').match(/<meta name="generator" content="Humalis">/g)).toHaveLength(1);
    expect(CONNEXION_GOOGLE_CS.replaceAll('\\"', '"').match(/<meta name="generator" content="Humalis">/g)).toHaveLength(1);
  });

  it('n’ajoute pas la signature aux pages des outils de Humalis lui-même', () => {
    expect(balisesGenerateur(PANNEAU_HTML)).toEqual([]);
    expect(balisesGenerateur(PAGE_EDITEUR_HTML)).toEqual([]);
  });
});

describe('signature automatique — cibles natives (Apple, Android, Windows)', () => {
  const app = compilerSansErreur(PROGRAMME_SIMPLE);

  it('Apple : écrit HumalisGenerator = Humalis une seule fois dans Info.plist, sans version', () => {
    const { fichiers, diagnostics } = genererProjetApple(app, { nom: 'herbier', source: 'herbier.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const plist = fichiers.get('Info.plist')!;
    const correspondances = [...plist.matchAll(/<key>HumalisGenerator<\/key>\s*<string>([^<]*)<\/string>/g)];
    expect(correspondances).toHaveLength(1);
    expect(correspondances[0]![1]).toBe('Humalis');
    expect(plist).not.toContain(VERSION_COMPILATEUR);
  });

  it('Android : écrit dev.humalis.generator = Humalis une seule fois dans <application> du manifeste, sans version', () => {
    const { fichiers, diagnostics } = genererProjetAndroid(app, { nom: 'herbier', source: 'herbier.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const manifeste = fichiers.get('app/src/main/AndroidManifest.xml')!;
    const blocApplication = /<application\b[\s\S]*?<\/application>/.exec(manifeste);
    expect(blocApplication).not.toBeNull();
    const balises = [...blocApplication![0].matchAll(/<meta-data\s+android:name="dev\.humalis\.generator"\s+android:value="([^"]*)"\s*\/>/g)];
    expect(balises).toHaveLength(1);
    expect(balises[0]![1]).toBe('Humalis');
    expect(manifeste.match(/dev\.humalis\.generator/g)).toHaveLength(1);
    expect(manifeste).not.toContain(VERSION_COMPILATEUR);
  });

  it('Windows : écrit AssemblyMetadata Generator = Humalis une seule fois dans le fichier .csproj, sans version du compilateur', () => {
    const { fichiers, diagnostics } = genererProjetWindows(app, { nom: 'herbier', source: 'herbier.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const csproj = fichiers.get('Herbier.csproj')!;
    const balises = [...csproj.matchAll(/<AssemblyMetadata\s+Include="Generator"\s+Value="([^"]*)"\s*\/>/g)];
    expect(balises).toHaveLength(1);
    expect(balises[0]![1]).toBe('Humalis');
    expect(csproj).not.toContain(VERSION_COMPILATEUR);
  });
});

describe('signature automatique — constante unique et balise generator déjà présente', () => {
  it('partage une seule constante et la signature reste même quand la page a déjà la balise d’un autre outil, gardée à côté', async () => {
    const moduleSignature = await import('../src/cibles/commun/signature.js').catch(() => null);
    expect(moduleSignature).not.toBeNull();
    const { SIGNATURE_HUMALIS, signerHtml } = moduleSignature as {
      SIGNATURE_HUMALIS: string;
      signerHtml: (html: string) => string;
    };
    expect(SIGNATURE_HUMALIS).toBe('Humalis');

    // La signature ne se retire pas : la balise d'un autre outil reste telle quelle, la nôtre s'ajoute.
    for (const baliseExistante of [
      '<meta name="generator" content="MonOutil">',
      "<meta name='generator' content='MonOutil'>",
      '<META CONTENT="MonOutil" NAME="GENERATOR" />',
    ]) {
      const dejaSignee = `<!doctype html><html lang="fr"><head><meta charset="utf-8">${baliseExistante}<title>Page</title></head><body></body></html>`;
      const resultat = signerHtml(dejaSignee);
      expect(resultat.replace(BALISE_EXACTE, '')).toBe(dejaSignee);
      expect(balisesGenerateur(resultat).sort()).toEqual([BALISE_EXACTE, baliseExistante].sort());
      expect(signerHtml(resultat)).toBe(resultat);
    }

    // L'application répétée sur une page signée par Humalis reste idempotente.
    const vierge = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Page</title></head><body></body></html>';
    const uneFois = signerHtml(vierge);
    verifierSignatureHtml(uneFois, 'vierge signée');
    expect(signerHtml(uneFois)).toBe(uneFois);

    // Un document HTML écrit par le programme dans une « vue document » garde sa propre balise generator sans ajout.
    const docProgramme = '<!doctype html><html><head><meta name="generator" content="OutilClient"></head><body>Bonjour</body></html>';
    const isole = documentIsole(docProgramme, false);
    expect(balisesGenerateur(isole)).toEqual(['<meta name="generator" content="OutilClient">']);

    const sourceAvecDoc = [
      'page "accueil" :',
      '    titre "Accueil"',
      `    variable doc = ${JSON.stringify(docProgramme)}`,
      '    vue document doc avec description "Aperçu"',
    ].join('\n');
    const appDoc = compilerSansErreur(sourceAvecDoc);
    for (const [cible, fichiers] of [
      ['statique', genererProjetStatique(appDoc, { nom: 'essai', source: 'essai.humalis' })],
      ['moteur', genererProjetMoteur(appDoc, { nom: 'essai', source: 'essai.humalis' })],
    ] as const) {
      verifierSignatureHtml(fichiers.get('index.html')!, `${cible}:index avec vue document`);
    }
  });
});

// ─── Relecture : les cas où la signature se posait mal, en double, ou pas du tout ───────────────────────

/** Le document tel qu'un navigateur en lit les balises : sans les commentaires ni le contenu des scripts. */
const balisesLues = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '<script></script>');

/** La signature est une seule fois dans le vrai en-tête (hors commentaires et scripts), et nulle part ailleurs. */
function signeeUneFois(html: string, etiquette: string): void {
  const lu = balisesLues(html);
  const entete = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(lu);
  expect(entete, `en-tête de ${etiquette}`).not.toBeNull();
  expect(entete![1]!.split(BALISE_EXACTE).length - 1, `signature dans l'en-tête (${etiquette})`).toBe(1);
  expect(html.split(BALISE_EXACTE).length - 1, `signature dans tout le document (${etiquette})`).toBe(1);
}

describe('signature automatique — relecture de signerHtml', () => {
  it('un commentaire qui contient « <head> » avant le vrai en-tête : la signature va dans le vrai en-tête, pas dans le commentaire', () => {
    const commentaire = '<!-- modèle : <head></head> -->';
    const page = `<!doctype html>${commentaire}<html lang="fr"><head><meta charset="utf-8"><title>T</title></head><body></body></html>`;
    const signee = signer(page);
    expect(signee).toContain(commentaire);
    signeeUneFois(signee, 'commentaire avant <head>');
  });

  it('un commentaire de l’en-tête qui contient une balise viewport : la signature ne va pas dans le commentaire', () => {
    const commentaire = '<!-- ancien : <meta name="viewport" content="width=980"> -->';
    const page = `<!doctype html>\n<html>\n<head>\n${commentaire}\n<meta charset="utf-8">\n<title>T</title>\n</head>\n<body></body>\n</html>`;
    const signee = signer(page);
    expect(signee).toContain(commentaire);
    signeeUneFois(signee, 'viewport en commentaire');
    expect(signee).toContain(`<meta charset="utf-8">\n${BALISE_EXACTE}`);
  });

  it('un script en ligne de l’en-tête qui écrit une balise viewport : le script reste intact (son empreinte CSP aussi)', () => {
    const script = `<script>document.write('<meta name="viewport" content="width=device-width">');</script>`;
    const page = `<!doctype html><html><head><meta charset="utf-8">${script}<title>T</title></head><body></body></html>`;
    const signee = signer(page);
    expect(signee).toContain(script);
    signeeUneFois(signee, 'viewport écrit par un script');
  });

  it('un script en ligne qui contient « </head> » ne cache pas notre signature posée après lui', () => {
    const page = `<!doctype html><html><head><meta charset="utf-8"><script>var fin = '</head>';</script><meta name="generator" content="Humalis"></head><body></body></html>`;
    expect(porteLaSignature(page)).toBe(true);
    expect(signer(page)).toBe(page);
  });

  it('une signature dont une valeur contient « > » est reconnue : pas de deuxième balise', () => {
    const page = `<!doctype html><html><head><meta charset="utf-8"><meta data-note="a > b" content="Humalis" name="generator"><title>T</title></head><body></body></html>`;
    expect(porteLaSignature(page)).toBe(true);
    expect(signer(page)).toBe(page);
  });

  it('« data-name="generator" » n’est pas une balise generator : la page est signée', () => {
    const page = `<!doctype html><html><head><meta charset="utf-8"><meta data-name="generator" content="x"><title>T</title></head><body></body></html>`;
    expect(porteLaSignature(page)).toBe(false);
    signeeUneFois(signer(page), 'data-name');
  });

  it('un document sans <head> écrit (permis en HTML) est signé ; un script du corps qui contient « <head> » reste intact ; un fragment reste tel quel', () => {
    const sansEntete = '<!doctype html><html lang="fr"><meta charset="utf-8"><title>T</title><p>Bonjour</p></html>';
    expect(signer(sansEntete)).toBe(`<!doctype html><html lang="fr"><meta charset="utf-8">${BALISE_EXACTE}<title>T</title><p>Bonjour</p></html>`);

    const script = `<script>var modele = '<head></head>';</script>`;
    const corpsSeul = `<!doctype html><html><body>${script}</body></html>`;
    const signee = signer(corpsSeul);
    expect(signee).toContain(script);
    expect(signee).toBe(`<!doctype html><html>${BALISE_EXACTE}<body>${script}</body></html>`);

    expect(signer('<p>Bonjour, generator</p>')).toBe('<p>Bonjour, generator</p>');
    // Un indicateur d'ordre des octets (BOM) en tête ne fait pas oublier l'en-tête.
    expect(signer('\uFEFF<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>')).toBe(`\uFEFF<!doctype html><html><head><meta charset="utf-8">${BALISE_EXACTE}</head><body></body></html>`);
  });

  it('majuscules, attributs sur <head>, guillemets simples ou absents : toujours une seule balise', () => {
    const viewportMajuscules = `<!DOCTYPE HTML><HTML><HEAD LANG="fr" data-x="1"><META CHARSET="utf-8"><META NAME=VIEWPORT CONTENT="width=device-width"><TITLE>T</TITLE></HEAD><BODY></BODY></HTML>`;
    expect(signer(viewportMajuscules)).toBe(viewportMajuscules.replace('CONTENT="width=device-width">', `CONTENT="width=device-width">${BALISE_EXACTE}`));
    for (const existante of ['<meta name=generator content=Humalis>', "<meta name = 'Generator' content='Humalis' />", '<meta\nname="generator"\ncontent="Humalis">']) {
      const page = `<!doctype html><html><head lang="fr"><meta charset="utf-8">${existante}</head><body></body></html>`;
      expect(signer(page), existante).toBe(page);
    }
    // Le texte de la page qui parle de <head> ou de generator (échappé, comme Humalis l'écrit) ne compte pas.
    const texte = `<!doctype html><html><head><meta charset="utf-8"><title>&lt;head&gt; et generator</title></head><body><p>&lt;meta name="generator"&gt;</p></body></html>`;
    signeeUneFois(signer(texte), 'texte qui parle de generator');
  });

  it('reste rapide sur une page de plusieurs mégaoctets, avec ou sans en-tête', () => {
    const corps = '<div class="ligne">generator &lt;head&gt; <header>x</header></div>\n'.repeat(120_000);
    expect(corps.length).toBeGreaterThan(7_000_000);
    const avecEntete = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>T</title></head><body>${corps}</body></html>`;
    const sansEntete = `<!doctype html><html><body>${corps}</body></html>`;
    const debut = performance.now();
    const a = signer(avecEntete);
    const b = signer(sansEntete);
    const c = signer(corps);
    expect(performance.now() - debut).toBeLessThan(2000);
    signeeUneFois(a, 'grande page');
    expect(b.split(BALISE_EXACTE).length - 1).toBe(1);
    expect(c).toBe(corps);
  });
});

describe('signature automatique — relecture des extensions Apple', () => {
  it('chaque Info.plist (application, widget, partage, clavier, montre, télévision) porte HumalisGenerator une seule fois', () => {
    const source = [
      'variable solde = 120 avec partagee',
      'variable notes = [] avec partagee',
      'widget "solde" avec taille petite vers "accueil" :',
      '    titre "Solde"',
      '    texte "{solde} €"',
      'clavier "Réponses" :',
      '    touche "Merci" ecrit "Merci beaucoup !"',
      "quand on partage vers l'application :",
      '    ajouter partage.texte a notes',
      'page "accueil" :',
      '    titre "Accueil"',
      'page "minuteur" sur montre :',
      '    titre "Minuteur"',
      'page "salon" sur tele :',
      '    titre "Salon"',
    ].join('\n');
    const application = pourLaCible(compilerSansErreur(source), 'apple');
    const { fichiers, diagnostics } = genererProjetApple(application, { nom: 'Essai', source: 'essai.humalis', equipe: 'EQUIPE1234' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const plists = [...fichiers.keys()].filter((nom) => /^Info(-[A-Za-z0-9]+)?\.plist$/.test(nom)).sort();
    expect(plists).toEqual(['Info-EssaiClavier1.plist', 'Info-EssaiMontre.plist', 'Info-EssaiPartage.plist', 'Info-EssaiTele.plist', 'Info-EssaiWidgets.plist', 'Info.plist']);
    for (const nom of plists) {
      const plist = fichiers.get(nom)!;
      const valeurs = [...plist.matchAll(/<key>HumalisGenerator<\/key>\s*<string>([^<]*)<\/string>/g)].map((m) => m[1]);
      expect(valeurs, nom).toEqual(['Humalis']);
      expect(plist.match(/HumalisGenerator/g), nom).toHaveLength(1);
      expect(plist, nom).not.toContain(VERSION_COMPILATEUR);
    }
  });
});
