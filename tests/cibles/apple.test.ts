import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { compiler } from '../../src/compilateur.js';
import { genererProjetApple, MARQUE_APPLE } from '../../src/cibles/apple/projet.js';
import { ENVOIS } from '../../src/cibles/serveur/envois.js';
import { chaineSwift, nomSwift, nomType } from '../../src/cibles/apple/noms.js';
import { touches } from '../../src/cibles/apple/styles.js';
import { SYMBOLES } from '../../src/cibles/apple/icones.js';
import { ICONES } from '../../src/vocabulaire/icones.js';
import { octetsAEcrire } from '../../src/cibles/binaire.js';
import { decoderPngRgba, encoderPngRgba, toile } from '../../src/image/png.js';

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const produire = (source: string, options = {}) => genererProjetApple(compile(source), { nom: 'essai', source: 'essai.humalis', ...options });
const projet = (source: string, options = {}) => {
  const { fichiers, diagnostics } = produire(source, options);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return fichiers;
};

const COMPTEUR = `page "compteur" :
    variable clics = 0
    calcul double = clics * 2
    titre "Compteur"
    texte "Tu as cliqué {clics} fois"
    bouton "Cliquer"
    quand l'utilisateur clique sur "Cliquer" :
        changer clics par clics + 1
`;

describe('cible Apple — le projet Xcode', () => {
  const fichiers = projet(COMPTEUR);

  it('produit un projet complet, sans React ni navigateur embarqué', () => {
    for (const f of [MARQUE_APPLE, 'LISEZMOI.md', 'Essai.xcodeproj/project.pbxproj', 'Essai.xcodeproj/xcshareddata/xcschemes/Essai.xcscheme', 'Essai/EssaiApp.swift', 'Essai/Pages/PageCompteur.swift', 'Essai/Essai.entitlements', 'Essai/PrivacyInfo.xcprivacy']) {
      expect(fichiers.has(f), f).toBe(true);
    }
    const tout = [...fichiers.values()].join('\n');
    expect(tout).not.toMatch(/WKWebView|react-native|electron/i);
  });

  it('une seule application pour iPhone, iPad et Mac', () => {
    const pbx = fichiers.get('Essai.xcodeproj/project.pbxproj')!;
    expect(pbx).toContain('SUPPORTED_PLATFORMS = "iphoneos iphonesimulator macosx"');
    expect(pbx).toContain('TARGETED_DEVICE_FAMILY = "1,2"');
    expect(pbx).toContain('SUPPORTS_MACCATALYST = NO');
    expect(pbx).toContain('PBXFileSystemSynchronizedRootGroup');
  });

  it('le Mac enferme l\'application et lui ouvre seulement le réseau', () => {
    const droits = fichiers.get('Essai/Essai.entitlements')!;
    expect(droits).toContain('com.apple.security.app-sandbox');
    expect(droits).toContain('com.apple.security.network.client');
    expect(droits).not.toContain('files.user-selected');
  });

  it('signe avec l\'équipe demandée, et un identifiant choisi', () => {
    const pbx = projet(COMPTEUR, { equipe: 'ABCDE12345', identifiant: 'dev.exemple.compteur' }).get('Essai.xcodeproj/project.pbxproj')!;
    expect(pbx).toContain('DEVELOPMENT_TEAM = ABCDE12345');
    expect(pbx).toContain('PRODUCT_BUNDLE_IDENTIFIER = dev.exemple.compteur');
    expect(pbx).toContain('CODE_SIGN_STYLE = Automatic');
  });
});

describe('cible Apple — la réactivité', () => {
  const page = projet(COMPTEUR).get('Essai/Pages/PageCompteur.swift')!;

  it('une variable est un @State, un calcul une propriété recalculée', () => {
    expect(page).toContain('@State private var clics: Double = 0');
    expect(page).toContain('private var double: Double { (clics * 2) }');
  });

  it('un texte lit sa variable au format français', () => {
    expect(page).toContain('"Tu as cliqué \\(formaterNombre(clics)) fois"');
  });

  it('un bouton appelle la fonction de son événement', () => {
    expect(page).toContain('Button { quandCliqueCliquer() } label:');
    expect(page).toMatch(/private func quandCliqueCliquer\(\) \{\s+clics = \(clics \+ 1\)/);
  });

  it('un élément porte son identifiant, pour les lecteurs d\'écran et les essais', () => {
    expect(page).toContain('.accessibilityIdentifier("bouton_cliquer")');
  });
});

describe('cible Apple — les noms', () => {
  it('un mot réservé de Swift ou une fonction d\'aide changent de nom', () => {
    expect(nomSwift('class')).toBe('class_');
    expect(nomSwift('body')).toBe('body_');
    expect(nomSwift('somme')).toBe('somme_');
    expect(nomSwift('nombre_articles')).toBe('nombreArticles');
  });

  it('une donnée ne prend pas le nom d\'un type de SwiftUI', () => {
    expect(nomType('image')).toBe('ImageDonnee');
    expect(nomType('produit')).toBe('Produit');
  });

  it('une chaîne Swift est échappée', () => {
    expect(chaineSwift('a"b\\c\nd')).toBe('"a\\"b\\\\c\\nd"');
  });

  it('un raccourci : « controle » est la touche Commande', () => {
    expect(touches('controle+maj+k')).toBe('.keyboardShortcut(KeyEquivalent(Character("k")), modifiers: [.command, .shift])');
  });

  it('chaque icône de Humalis a son dessin Apple', () => {
    for (const icone of ICONES) expect(SYMBOLES[icone.nom], icone.nom).toBeDefined();
  });
});

describe('cible Apple — ce qui n\'existe pas ici est dit clairement', () => {
  it('« utiliser module » est refusé, et rien n\'est produit pour l\'écrire', () => {
    const { diagnostics } = produire(`utiliser module "Scene" depuis "./scene.js"\npage "accueil" :\n    Scene\n`);
    const erreurs = diagnostics.filter((d) => d.gravite === 'erreur');
    expect(erreurs.length).toBeGreaterThan(0);
    expect(erreurs[0].message).toContain('charge une bibliothèque JavaScript');
    expect(erreurs[0].message).toContain('sur apple "./natif/Scene.swift"');
  });

  it('le CSS est signalé sans bloquer', () => {
    const { diagnostics } = produire(`style :\n    .a { color: red; }\npage "accueil" :\n    titre "a"\n`);
    expect(diagnostics.some((d) => d.gravite === 'avertissement' && d.message.includes('CSS'))).toBe(true);
    expect(diagnostics.some((d) => d.gravite === 'erreur')).toBe(false);
  });
});

describe('cible Apple — les exemples', () => {
  for (const nom of readdirSync('exemples').filter((f) => f.endsWith('.humalis'))) {
    it(`« ${nom} » se produit ou dit pourquoi il ne peut pas`, () => {
      const { application, diagnostics } = compiler(readFileSync(`exemples/${nom}`, 'utf8'));
      if (!application || application.ecrans.length === 0 || diagnostics.some((d) => d.gravite === 'erreur')) return;
      const resultat = genererProjetApple(application, { nom: 'essai', source: nom });
      for (const d of resultat.diagnostics.filter((x) => x.gravite === 'erreur')) expect(d.message.length).toBeGreaterThan(10);
      expect(resultat.fichiers.size).toBeGreaterThan(0);
    });
  }
});

describe('cible Apple — les écrans courants', () => {
  const page = (source: string, nom: string) => projet(source).get(`Essai/Pages/${nom}.swift`)!;

  it('une condition et une boucle deviennent if et ForEach', () => {
    const code = page(`page "a" :\n    variable noms = ["x"]\n    si noms est vide :\n        texte "rien"\n    sinon :\n        pour chaque n dans noms :\n            texte n\n`, 'PageA');
    expect(code).toContain('if noms.isEmpty {');
    expect(code).toContain('ForEach(enumererHumalis(noms, boucle: 1), id: \\.cle) { indexN, n, totalN, cleN in');
  });

  it('une longue liste ne construit que les lignes visibles', () => {
    const code = page(`page "a" :\n    variable noms = ["x"]\n    titre "t"\n    pour chaque n dans noms :\n        texte n\n`, 'PageA');
    expect(code).toContain('paresseuse: true');
    const bloc = page(`page "a" :\n    variable noms = ["x"]\n    titre "t"\n    section :\n        pour chaque n dans noms :\n            texte n\n`, 'PageA');
    expect(bloc).toContain('LazyVStack(alignment: .leading, spacing: 12)');
    expect(page(`page "a" :\n    variable noms = ["x"]\n    titre "t"\n    texte "z" avec ancre "b"\n    pour chaque n dans noms :\n        texte n\n`, 'PageA')).not.toContain('paresseuse: true');
  });

  it('un style nommé devient un modificateur, un bouton plein prend sa couleur', () => {
    const code = page(`page "a" :\n    titre "t" avec couleur bleu\n    bouton "b" avec fond vert\n`, 'PageA');
    expect(code).toContain('.foregroundStyle(Couleurs.bleu)');
    expect(code).toContain('.buttonStyle(.borderedProminent)');
    expect(code).toContain('.tint(Couleurs.vert)');
  });

  it('une ligne passe à la ligne, une grille prend ses colonnes', () => {
    const code = page(`page "a" :\n    ligne avec repartition entre :\n        texte "x"\n    grille avec colonnes 2 :\n        texte "y"\n`, 'PageA');
    expect(code).toContain('LigneHumalis(espacement: 12, alignement: .center, repartition: .entre)');
    expect(code).toContain('GrilleHumalis(colonnes: 2, espacement: 16)');
  });

  it('un formulaire vérifie ses champs avant d\'envoyer, puis les vide', () => {
    const code = page(`page "a" :\n    formulaire "f" :\n        champ email "mail" avec obligatoire\n        bouton "Ok"\n    quand le formulaire "f" est soumis :\n        afficher "ok"\n`, 'PageA');
    expect(code).toContain('if estVideHumalis(champMail) {');
    expect(code).toContain('correspondHumalis(champMail,');
    expect(code).toMatch(/Messages\.commun\.afficher\("ok", \.info\)\s+champMail = ""/);
  });

  it('les pages deviennent des routes, avec leurs paramètres et leurs filtres', () => {
    const f = projet(`page "accueil" :\n    lien "p" vers "produit" avec id "3"\npage "produit" avec parametre id :\n    texte id\npage "liste" avec filtre categorie :\n    texte "l"\n`);
    const routes = f.get('Essai/Humalis/Routes.swift')!;
    expect(routes).toContain('case produit(id: String)');
    expect(routes).toContain('case liste(categorie: String? = nil)');
    expect(f.get('Essai/Pages/PageAccueil.swift')).toContain('Routeur.commun.aller(.produit(id: "3"))');
  });

  it('une variable partagée vit dans un objet commun, gardée sur l\'appareil si on le demande', () => {
    const partage = projet(`variable panier = [] avec partagee et memorisee\npage "a" :\n    titre "t"\n`).get('Essai/Humalis/Partage.swift')!;
    expect(partage).toContain('@MainActor @Observable final class Partage');
    expect(partage).toContain('Memoire.ecrire(');
    expect(partage).toContain('Memoire.lire(');
  });

  it('un secret va au Keychain', () => {
    const f = projet(`page "a" :\n    variable jeton = "" avec memorisee en secret\n    titre "t"\n`);
    expect(f.get('Essai/Pages/PageA.swift')).toMatch(/@Memorisee\("[^"]+", secret: true\) private var jeton/);
    expect(f.get('Essai/Humalis/Memoire.swift')).toContain('kSecClassGenericPassword');
  });
});

describe('cible Apple — le serveur', () => {
  const SERVEUR = `serveur "s" :\n    donnee produit :\n        nom : texte\n        prix : nombre\n    route "produits" :\n        tout le monde peut lire produit\n\npage "a" :\n    variable produits = []\n    titre "t"\n    quand la page se charge :\n        envoyer requete vers "produits" dans produits\n    pour chaque p dans produits :\n        texte p.nom\n`;

  it('une donnée du serveur est un vrai type Swift, qui tolère une réponse incomplète', () => {
    const donnees = projet(SERVEUR).get('Essai/Humalis/Donnees.swift')!;
    expect(donnees).toContain('struct Produit: FicheHumalis, Identifiable');
    expect(donnees).toContain('var prix: Double = 0');
    expect(donnees).toContain('boite.lireIdentifiant(.id)');
  });

  it('la lecture attend la réponse, et la dernière requête gagne', () => {
    const page = projet(SERVEUR).get('Essai/Pages/PageA.swift')!;
    expect(page).toContain('await Serveur.commun.lire("/api/produits", comme: [Produit].self)');
    expect(page).toContain('jetons.prendre("produits"');
    expect(page).toContain('.tacheHumalis(auRetour: true) { await auChargement() }');
  });

  it('http://localhost reste permis pour essayer, une autre adresse http est signalée', () => {
    expect(projet(SERVEUR).get('Info.plist')).toContain('NSAllowsLocalNetworking');
    const { diagnostics, fichiers } = produire(SERVEUR, { serveur: 'http://exemple.fr' });
    expect(fichiers.get('Info.plist')).not.toContain('NSAllowsLocalNetworking');
    expect(fichiers.get('Info.plist')).toContain('ITSAppUsesNonExemptEncryption');
    expect(diagnostics.some((d) => d.gravite === 'avertissement' && d.message.includes('bloque http://'))).toBe(true);
  });

  it('la session passe par le Keychain, et un visiteur envoie son jeton CSRF', () => {
    const swift = projet(SERVEUR).get('Essai/Humalis/Serveur.swift')!;
    expect(swift).toContain('Coffre.ecrire(Session.cleJeton');
    expect(swift).toContain('x-csrf-token');
  });

  it('une page réservée passe par sa garde', () => {
    const routes = projet(`serveur "s" :\n    donnee d :\n        n : texte\n    route "d" :\n        tout le monde peut lire d\n\npage "accueil" :\n    titre "a"\npage "connexion" :\n    titre "c"\npage "espace" reservee a connecte sinon vers "connexion" :\n    titre "e"\n`).get('Essai/Humalis/Routes.swift')!;
    expect(routes).toContain('GardeHumalis(qui: .connecte, sinon: .connexion, ici: .espace)');
  });
});

describe('cible Apple — iPad, Mac et porte de sortie', () => {
  const MENU = `entete :\n    menu :\n        lien "Accueil" vers "accueil" avec icone "maison"\n        lien "Panier" vers "panier"\n\npage "accueil" :\n    titre "a"\npage "panier" :\n    titre "p"\n`;

  it('le menu de l\'en-tête devient la barre latérale de l\'iPad et du Mac, et un menu du Mac', () => {
    const f = projet(MENU);
    const app = f.get('Essai/EssaiApp.swift')!;
    expect(app).toContain('NavigationSplitView');
    expect(app).toContain('CommandMenu("Aller à")');
    expect(f.get('Essai/Humalis/Menu.swift')).toContain('EntreeMenu(id: 0, titre: "Accueil", icone: "house", route: .accueil)');
    expect(f.get('Essai/Composants/EnteteSite.swift')).toContain('if !menuLateral {');
  });

  it('sans menu, une simple pile de pages', () => {
    expect(projet(COMPTEUR).get('Essai/EssaiApp.swift')).not.toContain('NavigationSplitView');
  });

  it('« sur apple » : la vue Swift écrite à la main est appelée et recopiée', () => {
    const source = `utiliser module "Carte" depuis "./carte.js" sur apple "./Carte.swift"\npage "a" :\n    Carte avec titre "x"\n`;
    expect(compile(source).composantsExternes[0].apple).toBe('./Carte.swift');
    const f = projet(source, { natifs: new Map([['Carte', { nom: 'Carte.swift', contenu: 'struct Carte {}' }]]) });
    expect(f.get('Essai/Natif/Carte.swift')).toBe('struct Carte {}');
    expect(f.get('Essai/Pages/PageA.swift')).toContain('Carte(titre: "x")');
  });

  it('un module JavaScript avec « sur apple » est accepté', () => {
    const { diagnostics } = produire(`utiliser module "Scene" depuis "./scene" sur apple "./Scene.swift"\npage "a" :\n    Scene\n`);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('l’icône du Mac existe à chaque taille : Xcode ne prévient plus, et une petite icône reste nette', () => {
    const logo = toile(1024, 1024, [230, 30, 40, 255]);
    const f = projet(`site :\n    nom "Mon app"\n    logo "./logo.png"\npage "a" :\n    titre "t"\n`, { images: new Map([['./logo.png', encoderPngRgba(logo).toString('base64')]]) });
    const dossier = 'Essai/Assets.xcassets/AppIcon.appiconset/', { images } = JSON.parse(f.get(dossier + 'Contents.json')!) as { images: { filename: string; idiom: string; scale?: string; size: string }[] };
    expect(images).toHaveLength(11);
    for (const i of images) {
      const lue = decoderPngRgba(Buffer.from(octetsAEcrire(f.get(dossier + i.filename)!)))!, voulue = Number(i.size.split('x')[0]) * Number(i.scale?.[0] ?? 1);
      expect([i.size, i.scale, lue.largeur, lue.hauteur]).toEqual([i.size, i.scale, voulue, voulue]);
    }
  });

  it('une icône et un fichier de police sont recopiés', () => {
    const f = projet(`site :\n    nom "Mon app"\n    logo "./logo.png"\ntheme :\n    police texte "Ma Police" depuis "./ma.ttf"\npage "a" :\n    titre "t"\n`, { images: new Map([['./logo.png', 'AAAA']]), polices: new Map([['./ma.ttf', 'BBBB']]) });
    expect(f.has('Essai/Assets.xcassets/AppIcon.appiconset/icone.png')).toBe(true);
    expect(f.has('Essai/Ressources/ma.ttf')).toBe(true);
    expect(f.get('Essai/EssaiApp.swift')).toContain('CTFontManagerRegisterFontsForURL');
    expect(f.get('Essai.xcodeproj/project.pbxproj')).toContain('ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon');
  });
});

describe('cible Apple — rôles, temps réel, IA, paiements, notifications', () => {
  const SERVEUR = `serveur "s" :\n    roles gerant et vendeur\n    ia\n    connecte peut demander a ia\n    paiements\n    donnee produit :\n        nom : texte\n        prix : nombre\n    route "produits" :\n        tout le monde peut lire produit\n        seul gerant peut creer produit\n`;

  it('« si utilisateur est gerant » lit le rôle, une page se réserve à un rôle', () => {
    const f = projet(`${SERVEUR}\npage "accueil" :\n    titre "a"\n    si utilisateur est gerant :\n        texte "g"\npage "connexion" :\n    titre "c"\npage "espace" reservee a gerant et vendeur sinon vers "connexion" :\n    titre "e"\n`);
    expect(f.get('Essai/Pages/PageAccueil.swift')).toContain('Session.commun.aRole(["gerant"])');
    expect(f.get('Essai/Humalis/Routes.swift')).toContain('GardeHumalis(qui: .roles(["gerant", "vendeur"]), sinon: .connexion, ici: .espace)');
  });

  it('« en direct » écoute la route et relit la page', () => {
    const page = projet(`${SERVEUR}\npage "a" :\n    variable produits = []\n    titre "t"\n    quand la page se charge :\n        envoyer requete vers "produits" dans produits en direct\n`).get('Essai/Pages/PageA.swift')!;
    expect(page).toContain('directs.ecouter("/api/produits", place: placeHumalis, relire: charger1)');
    expect(page).toContain('@State private var directs = ConnexionsDirect()');
    expect(page).toContain('directs.annuler()');
  });

  it('« demander a ia » reçoit la réponse au fil de l\'eau', () => {
    const page = projet(`${SERVEUR}\npage "a" :\n    variable reponse = ""\n    titre "t"\n    texte reponse\n    bouton "Demander"\n    quand l'utilisateur clique sur "Demander" :\n        demander a ia "Une idée" dans reponse\n`).get('Essai/Pages/PageA.swift')!;
    expect(page).toMatch(/reponse = ""\s+await Serveur\.commun\.demanderIa\("Une idée"\) \{ reponse \+= \$0 \}/);
  });

  it('« activer notifications » ajoute le délégué, et dit ce qu\'il faut pour recevoir', () => {
    const source = `${SERVEUR}\npage "a" :\n    titre "t"\n    bouton "Activer"\n    quand l'utilisateur clique sur "Activer" :\n        activer notifications\n`;
    const { diagnostics, fichiers } = produire(source);
    expect(diagnostics.some((d) => d.message.includes('--equipe'))).toBe(true);
    expect(fichiers.get('Essai/EssaiApp.swift')).toContain('@UIApplicationDelegateAdaptor(DelegueNotifications.self)');
    expect(fichiers.get('Essai/Essai.entitlements')).not.toContain('aps-environment');
    const signe = projet(source, { equipe: 'ABCDE12345' });
    expect(signe.get('Essai/Essai.entitlements')).toContain('<key>aps-environment</key>');
    expect(signe.get('Essai/Essai-mac.entitlements')).toContain('com.apple.developer.aps-environment');
  });
});

describe('les composants natifs', () => {
  const SERVEUR = `serveur "s" :\n    donnee d :\n        nom : texte\n    route "d" :\n        tout le monde peut lire d\n        tout le monde peut supprimer d\n\n`;
  const page = (corps: string) => `${SERVEUR}page "accueil" :\n    variable l = []\n    variable q = ""\n    titre "t"\n${corps.split('\n').map((x) => `    ${x}`).join('\n')}\n`;
  const swift = (corps: string) => projet(page(corps)).get('Essai/Pages/PageAccueil.swift')!;

  it('la recherche, la barre d\'outils et l\'écran vide sont les vrais composants', () => {
    expect(swift('recherche dans q avec indice "Chercher"')).toContain('.searchable(text: $q, prompt: "Chercher")');
    expect(swift('barre d\'outils :\n    bouton "Plus"')).toContain('ToolbarItemGroup(placement: .primaryAction)');
    expect(swift('etat vide "Rien" avec icone "boite" et description "Ajoutez"')).toContain('ContentUnavailableView');
  });

  it('une action en glissant passe la page en liste système', () => {
    const code = swift('pour chaque x dans l :\n    texte x\n    action en glissant "Suppr" :\n        afficher "ok"');
    expect(code).toContain('racine: .liste');
    expect(code).toContain('.swipeActions(edge: .trailing)');
    expect(code).toContain('.contextMenu');
  });

  it('un menu d\'options se pose sur l\'élément au-dessus', () => {
    expect(swift('texte "x"\nmenu d\'options :\n    option "Copier" :\n        afficher "ok"')).toContain('.contextMenu');
  });

  it('une table est un vrai tableau sur Mac', () => {
    const code = swift('table l :\n    colonne "Nom" avec x.nom');
    expect(code).toContain('#if os(macOS)');
    expect(code).toMatch(/TableColumn\("Nom", value: \\LigneTableHumalis<[^>]+>\.cles\[0\]\)/);
    expect(code).toContain('sortOrder: $triTable1');
  });

  it('les onglets, les menus et la page de réglages arrivent dans l\'application', () => {
    const f = projet(`onglets de l'application :\n    onglet "A" vers "accueil" avec icone "maison"\n\nmenu de l'application "Fichier" :\n    commande "N" avec raccourci "cmd+n" :\n        rediriger vers "accueil"\n\npage "accueil" :\n    titre "t"\n\npage "prefs" en reglages :\n    titre "p"\n`);
    const app = f.get('Essai/EssaiApp.swift')!;
    expect(app).toContain('TabView(selection:');
    expect(app).toContain('CommandGroup(after: .newItem)');
    expect(app).toContain('.keyboardShortcut(KeyEquivalent(Character("n")), modifiers: [.command])');
    expect(app).toContain('Settings {');
  });

  it('avec fond translucide suit le système', () => {
    expect(swift('texte "x" avec fond translucide')).toContain('FondTranslucideHumalis');
  });

  it('un menu de l\'application est refusé clairement sur le web', async () => {
    const { verifierAppareilPourLaCible } = await import('../../src/cibles/appareil.js');
    const app = compile(`menu de l'application "F" :\n    commande "N" :\n        rediriger vers "accueil"\n\npage "accueil" :\n    titre "t"\n`);
    expect(verifierAppareilPourLaCible(app, 'web').some((d) => d.message.includes('barre de menus'))).toBe(true);
  });
});

describe('la page d\'entrée réservée', () => {
  it('passe par sa garde, comme les autres pages', () => {
    const f = projet(`serveur "s" :\n    donnee d :\n        n : texte\n    route "d" :\n        seul admin peut lire d\n\npage "a" reservee a admin sinon vers "b" :\n    titre "a"\n\npage "b" :\n    titre "b"\n`);
    expect(f.get('Essai/EssaiApp.swift')).toContain('Route.accueilHumalis.vue');
    expect(f.get('Essai/Humalis/Routes.swift')).toContain('guard chemin.last == ici || (chemin.isEmpty && ici == .accueilHumalis) else { return }');
  });
});

describe('le CSS et les styles par plateforme', () => {
  const CSS = `style :\n    :root { --nuit: #0A1330; }\n    .a { color: var(--nuit); padding: 8px 16px; border-radius: 12px; }\n    .a:hover { color: red; }\n    .b { position: absolute; }\n    @media (max-width: 600px) { .a { color: red; } }\n`;

  it('une règle de classe devient des modificateurs, le reste est compté et listé', () => {
    const f = projet(`${CSS}page "accueil" :\n    titre "t"\n    texte "x" avec style "a"\n`);
    const page = f.get('Essai/Pages/PageAccueil.swift')!;
    expect(page).toContain('.padding(.top, 8)');
    expect(page).toContain('.clipShape(RoundedRectangle(cornerRadius: 12))');
    const rapport = f.get('CSS-SUR-APPLE.md')!;
    expect(rapport).toContain('3 déclarations sur 6');
    expect(rapport).toContain('@media');
    expect(rapport).toContain('placement libre');
  });

  it('pourLaCible garde ce qui vise la cible, et seulement cela', async () => {
    const { pourLaCible } = await import('../../src/ri/plateforme.js');
    const app = compile(`style :\n    .a { color: red; }\n    .b { color: blue; }\npage "accueil" :\n    titre "t"\n    texte "x" avec style "a" et sur apple style "b"\n    sur site :\n        texte "web"\n    sur application :\n        texte "appli"\n`);
    const web = JSON.stringify(pourLaCible(app, 'web').ecrans);
    const apple = JSON.stringify(pourLaCible(app, 'apple').ecrans);
    expect(web).toContain('"classes":["a"]');
    expect(web).toContain('web');
    expect(web).not.toContain('appli');
    expect(apple).toContain('"classes":["a","b"]');
    expect(apple).toContain('appli');
    expect(apple).not.toContain('"web"');
  });

  it('iOS et macOS ont chacun leur rendu sous « #if os »', async () => {
    const { pourLaCible } = await import('../../src/ri/plateforme.js');
    const app = pourLaCible(compile(`style :\n    .a { padding: 8px; }\n    .b { padding: 40px; }\npage "accueil" :\n    titre "t"\n    texte "x" avec style "a" et sur macos style "b"\n    sur ios :\n        texte "iphone"\n`), 'apple');
    const page = genererProjetApple(app, { nom: 'essai', source: 'e.humalis' }).fichiers.get('Essai/Pages/PageAccueil.swift')!;
    expect(page).toContain('#if os(iOS)\n');
    expect(page).toMatch(/#else[\s\S]*\.padding\(\.top, 40\)/);
    expect(page).toContain('iphone');
  });

  it('sur android est une plateforme, retirée du projet Apple', async () => {
    const { pourLaCible } = await import('../../src/ri/plateforme.js');
    const { application, diagnostics } = compiler(`page "accueil" :\n    titre "t"\n    sur android :\n        texte "x"\n`);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(JSON.stringify(pourLaCible(application!, 'apple').ecrans)).not.toContain('"x"');
  });
});

describe('connexion avec Apple', () => {
  const SOURCE = `serveur "s" :\n    connexion apple\n    donnee d :\n        n : texte\n    route "d" :\n        seul admin peut lire d\n\npage "a" :\n    titre "t"\n    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n        se connecter avec apple\n`;

  it('le serveur vérifie le jeton avec Astratra et lie le compte à son identifiant Apple', async () => {
    const { genererProjetServeur } = await import('../../src/cibles/serveur/projet.js');
    const f = genererProjetServeur(compile(SOURCE).serveurs[0], { nom: 's', source: 's.humalis' } as never);
    const tout = [...f.values()].map(String).join('\n');
    expect(tout).toContain('createAppleIdTokenVerifier({ audiences })');
    expect(tout).toContain("app.use('/auth/apple', routeApple)");
    expect(tout).toContain('APPLE_APP_ID');
    expect(tout).toContain('APPLE_SERVICE_ID');
  });

  it('sur Apple : la fenêtre du système, et le droit seulement avec une équipe', () => {
    const sans = projet(SOURCE);
    expect(sans.get('Essai/Pages/PageA.swift')).toContain('seConnecterAvecApple()');
    expect(sans.get('Essai/Humalis/Connexions.swift')).toContain('ASAuthorizationAppleIDProvider');
    expect([...sans.entries()].find(([c]) => c.endsWith('.entitlements'))?.[1]).not.toContain('applesignin');
    const avec = projet(SOURCE, { equipe: 'ABCDE12345' });
    expect([...avec.entries()].find(([c]) => c.endsWith('.entitlements'))?.[1]).toContain('applesignin');
  });

  it('sans la ligne du serveur, c\'est refusé', () => {
    const { diagnostics } = compiler(SOURCE.replace('    connexion apple\n', ''));
    expect(diagnostics.map((d) => d.message).join()).toContain('demande la ligne « connexion apple »');
  });

  it('les cibles qui ne l\'ont pas le disent', async () => {
    const { verifierAppareilPourLaCible } = await import('../../src/cibles/appareil.js');
    for (const cible of ['desktop', 'statique']) expect(verifierAppareilPourLaCible(compile(SOURCE), cible).map((d) => d.message).join()).toContain('se connecter avec apple');
    expect(verifierAppareilPourLaCible(compile(SOURCE), 'web')).toEqual([]);
  });
});

describe('cible Apple — les champs du compte et les actions avec valeurs', () => {
  const SERVEUR = `serveur "s" :\n    compte :\n        telephone : texte\n    donnee d :\n        total : nombre\n    route "d" :\n        seul admin peut lire d\n        seul admin peut modifier d\n        seul admin peut faire "reduire" sur d avec montant : nombre :\n            changer d.total par d.total - montant\n    route "equipe" :\n        seul admin peut lire comptes\n        seul admin peut modifier comptes\n\n`;

  it('« changer compte » envoie seulement les champs nommés à la route du compte', () => {
    const page = projet(`${SERVEUR}page "a" :\n    variable l = []\n    titre "t"\n    quand la page se charge :\n        envoyer requete vers "equipe" dans l\n    pour chaque c dans l :\n        bouton "Go"\n        quand l'utilisateur clique sur "Go" :\n            changer compte de c avec telephone = "01"\n`).get('Essai/Pages/PageA.swift')!;
    expect(page).toContain('"/auth/comptes/:id/champs", methode: "POST", envoi: ["telephone": ValeurHumalis("01")]');
  });

  it('« faire … avec … » envoie ses valeurs', () => {
    const page = projet(`${SERVEUR}page "a" :\n    variable l = []\n    titre "t"\n    quand la page se charge :\n        envoyer requete vers "d" dans l\n    pour chaque x dans l :\n        bouton "Go"\n        quand l'utilisateur clique sur "Go" :\n            faire "reduire" sur x avec montant = 2\n`).get('Essai/Pages/PageA.swift')!;
    expect(page).toMatch(/"\/api\/d\/faire\/reduire", methode: "PATCH", envoi: \["montant": ValeurHumalis\(2(\.0)?\)\]/);
  });
});

describe('cible Apple — position, liens profonds, arrière-plan et envois hors ligne', () => {
  const SERVEUR = `serveur "s" :\n    donnee m :\n        n : texte\n    route "m" :\n        tout le monde peut lire m\n        tout le monde peut creer m\n        tout le monde peut supprimer m\n\n`;
  const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

  it('« position dans lieu » demande la permission et remplit une fiche de trois nombres', () => {
    const f = projet(`page "a" :\n    variable lieu = rien\n    titre "t"\n    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n        position dans lieu\n`);
    expect(f.get('Essai/Pages/PageA.swift')).toContain('if let humalisLieu = await lirePosition() {');
    expect(f.get('Info.plist')).toContain('NSLocationWhenInUseUsageDescription');
    expect([...f.entries()].find(([c]) => c.endsWith('.entitlements'))?.[1]).toContain('personal-information.location');
    expect(f.has('Essai/Humalis/Position.swift')).toBe(true);
  });

  it('« position » ne se place pas dans une tâche en arrière-plan', () => {
    expect(erreurs(`page "a" :\n    variable lieu = rien\n    titre "t"\n    en arriere plan :\n        position dans lieu\n`).join()).toContain('devant l’écran');
  });

  it('« liens profonds » déclare l\'adresse et ouvre les pages, paramètres compris', () => {
    const f = projet(`liens profonds "magasin"\npage "a" :\n    titre "t"\npage "b" avec parametre id :\n    titre "b"\n`);
    expect(f.get('Info.plist')).toContain('<string>magasin</string>');
    expect(f.get('Essai/Humalis/Routes.swift')).toContain('allerAuMenu(.b(id: morceaux[1]))');
    expect(f.get('Essai/EssaiApp.swift')).toContain('.onOpenURL');
  });

  it('« magasin://b/42?code=… » donne aussi ses filtres à la page, vides s\'ils manquent', () => {
    const routes = projet(`liens profonds "magasin"\npage "a" :\n    titre "t"\npage "b" avec parametre id et filtre code et filtre rang nombre :\n    titre "b"\npage "c" avec filtre code :\n    titre "c"\n`).get('Essai/Humalis/Routes.swift')!;
    expect(routes).toContain('allerAuMenu(.b(id: morceaux[1], code: filtre("code"), rang: filtre("rang").flatMap(Double.init)))');
    expect(routes).toContain('allerAuMenu(.c(code: filtre("code")))');
    expect(routes).toContain('$0.count <= 500 ? $0 : nil');
  });

  it('sans aucun filtre, rien n\'est lu dans le lien', () => {
    expect(projet(`liens profonds "magasin"\npage "a" :\n    titre "t"\npage "b" avec parametre id :\n    titre "b"\n`).get('Essai/Humalis/Routes.swift')).not.toContain('let filtre =');
  });

  describe('avec un domaine', () => {
    const SOURCE = `liens profonds "magasin" et domaine "humalis.dev/essai"\npage "a" :\n    titre "t"\npage "b" avec parametre id :\n    titre "b"\n`;

    it('vérifie le site et le début du chemin avant d\'ouvrir une page', () => {
      const routes = projet(SOURCE).get('Essai/Humalis/Routes.swift')!;
      expect(routes).toContain('url.host(percentEncoded: false)?.lowercased() == "humalis.dev", parties.starts(with: ["essai"] as [String])');
      expect(routes).toContain('Array(parties.dropFirst(1))');
    });

    it('sans équipe, le droit n\'est pas écrit et le compilateur le dit', () => {
      const { fichiers, diagnostics } = produire(SOURCE);
      expect([...fichiers.entries()].find(([c]) => c.endsWith('.entitlements'))?.[1]).not.toContain('associated-domains');
      expect(diagnostics.some((d) => d.gravite === 'avertissement' && d.message.includes('--equipe'))).toBe(true);
    });

    it('avec une équipe, le droit est écrit et le fichier du site limité au chemin', () => {
      const f = projet(SOURCE, { equipe: 'ABCDE12345', identifiant: 'dev.humalis.essai' });
      expect([...f.entries()].find(([c]) => c.endsWith('.entitlements'))?.[1]).toContain('applinks:humalis.dev');
      const lu = JSON.parse(String(f.get('a-publier-sur-le-site/.well-known/apple-app-site-association')));
      expect(lu.applinks.details[0].appIDs).toEqual(['ABCDE12345.dev.humalis.essai']);
      expect(lu.applinks.details[0].components).toEqual([{ '/': '/essai' }, { '/': '/essai/*' }]);
    });
  });

  it('un début d\'adresse réservé est refusé', () => {
    expect(erreurs(`liens profonds "https"\npage "a" :\n    titre "t"\n`).join()).toContain('début d’adresse');
  });

  it('« en arriere plan » est déclaré au système et ne touche pas à la page ouverte', () => {
    const f = projet(`variable v = 0 avec partagee\npage "a" :\n    titre "t"\n    en arriere plan :\n        changer v par 1\n`);
    expect(f.get('Info.plist')).toContain('BGTaskSchedulerPermittedIdentifiers');
    expect(f.get('Essai/Humalis/ArrierePlan.swift')).toContain('Partage.commun.v = 1');
    expect(f.get('Essai/EssaiApp.swift')).toContain('.backgroundTask(.appRefresh');
    expect(f.get('Essai/Pages/PageA.swift')).not.toContain('Partage.commun.v = 1');
  });

  it('une tâche en arrière-plan ne voit pas les variables de la page', () => {
    const { diagnostics } = produire(`page "a" :\n    variable v = 0\n    titre "t"\n    en arriere plan :\n        changer v par 1\n`);
    expect(diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('variables partagées'))).toBe(true);
  });

  it('« hors ligne » sur un envoi garde ce qui ne part pas, et seulement si on le demande', () => {
    const f = projet(`${SERVEUR}page "a" :\n    titre "t"\n    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n        envoyer requete vers "m" avec n = "x" hors ligne\n`);
    expect(f.get('Essai/Pages/PageA.swift')).toContain('appelReussiOuGarder("/api/m"');
    expect(f.has('Essai/Humalis/Envois.swift')).toBe(true);
    expect(f.get('Essai/Humalis/Serveur.swift')).toContain('"X-Humalis-Envoi"');
    expect(f.get('Essai/Humalis/Envois.swift')).toContain('cleEnvoi: suivant.numero.uuidString');
    expect(f.get('Essai/Humalis/Envois.swift')).toContain('file.filter { $0.compte == Session.commun.compteGarde }');
    expect(f.get('Essai/Humalis/Envois.swift')).toContain('?? 30 * 24 * 3600');
    expect(f.get('Essai/Humalis/Envois.swift')).toContain("Votre envoi n'est pas parti");
    expect(ENVOIS).toContain("interval '30 days'");
    expect(ENVOIS).toContain('const DUREE = 30 * 24');
    expect(projet(COMPTEUR).has('Essai/Humalis/Envois.swift')).toBe(false);
  });

  it('une suppression peut aussi attendre le réseau', () => {
    const f = projet(`${SERVEUR}page "a" :\n    variable d = []\n    titre "t"\n    pour chaque x dans d :\n        bouton "Go"\n        quand l'utilisateur clique sur "Go" :\n            supprimer x de "m" hors ligne\n`);
    expect(f.get('Essai/Pages/PageA.swift')).toMatch(/appelReussiOuGarder\("\/api\/m", methode: "DELETE"/);
  });

  it('« hors ligne » refuse une réponse attendue ou une simple lecture', () => {
    const debut = `${SERVEUR}page "a" :\n    variable d = []\n    titre "t"\n    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n`;
    expect(erreurs(`${debut}        envoyer requete vers "m" avec n = "x" dans d hors ligne\n`).join()).toContain('hors ligne');
    expect(erreurs(`${debut}        envoyer requete vers "m" hors ligne\n`).join()).toContain('hors ligne');
  });

  it('les autres cibles le disent clairement', async () => {
    const { verifierAppareilPourLaCible } = await import('../../src/cibles/appareil.js');
    const refus = verifierAppareilPourLaCible(compile(`liens profonds "m"\n${SERVEUR}page "a" :\n    variable lieu = rien\n    titre "t"\n    en arriere plan :\n        afficher "x"\n    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n        position dans lieu\n        envoyer requete vers "m" avec n = "x" hors ligne\n`), 'statique');
    expect(refus.length).toBe(4);
    expect(refus.every((r) => /cibles? Apple/.test(r.message))).toBe(true);
  });
});

describe('cible Apple — les fonctions de l\'appareil', () => {
  const PAGE = `page "a" :\n    titre "t"\n    variable cliche = rien\n    variable code = ""\n    variable trace = ""\n    signature dans trace\n    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n        photo dans cliche\n        scanner code dans code\n        vibrer\n        verifier identite :\n            afficher "Oui"\n        sinon :\n            afficher "Non"\n`;

  it('chaque fonction appelle l\'appareil, et la permission est déclarée', () => {
    const f = projet(PAGE);
    const page = f.get('Essai/Pages/PageA.swift')!;
    expect(page).toContain('if let humalisPhoto = await prendrePhoto() {');
    expect(page).toContain('@State private var cliche: FichierChoisi? = nil');
    expect(page).toContain('if let humalisCode = await scannerCode() {');
    expect(page).toContain('if await verifierIdentite() {');
    expect(page).toContain('vibrer()');
    expect(page).toContain('SignatureHumalis(trace: $trace)');
    expect(f.get('Info.plist')).toContain('NSCameraUsageDescription');
    expect(f.get('Info.plist')).toContain('NSFaceIDUsageDescription');
    expect(f.has('Essai/Humalis/Appareil.swift')).toBe(true);
  });

  it('sans ces fonctions, aucune permission demandée', () => {
    expect(projet(COMPTEUR).get('Info.plist')).not.toContain('UsageDescription');
    expect(projet(COMPTEUR).has('Essai/Humalis/Appareil.swift')).toBe(false);
  });

  it('une variable « avec hors ligne » garde sa dernière réponse dans un fichier, sans message sans réseau', () => {
    const page = projet(`serveur "s" :\n    donnee d :\n        n : texte\n    route "d" :\n        tout le monde peut lire d\n\npage "a" :\n    variable d = [] avec hors ligne\n    titre "t"\n    quand la page se charge :\n        envoyer requete vers "d" dans d\n`).get('Essai/Pages/PageA.swift')!;
    expect(page).toMatch(/@Memorisee\("[^"]+", fichier: true\) private var d/);
    expect(page).toContain('horsLigne: true');
  });

  it('un paquet Swift entre dans le projet, avec le nom de son dépôt', () => {
    const pbx = projet(`paquet swift "https://github.com/exemple/Super.git" version "1.2"\npage "a" :\n    titre "t"\n`).get('Essai.xcodeproj/project.pbxproj')!;
    expect(pbx).toContain('XCRemoteSwiftPackageReference');
    expect(pbx).toContain('minimumVersion = 1.2.0;');
    expect(pbx).toContain('productName = Super;');
  });

  it('une version mal écrite est refusée', () => {
    const { diagnostics } = produire(`paquet swift "https://exemple.fr/a" version "dernier"\npage "a" :\n    titre "t"\n`);
    expect(diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('version'))).toBe(true);
  });

  it('les autres cibles le disent au lieu de produire un bouton vide', async () => {
    const { verifierAppareilPourLaCible } = await import('../../src/cibles/appareil.js');
    const refus = verifierAppareilPourLaCible(compile(PAGE), 'statique');
    expect(refus.length).toBe(5);
    expect(refus[0].message).toMatch(/cibles? Apple/);
  });
});

describe('Apple : modules, vues Swift et listes vides', () => {
  it('un module JavaScript écrit seulement « sur site » n\'est pas refusé', async () => {
    const { pourLaCible } = await import('../../src/ri/plateforme.js');
    const app = pourLaCible(compile(`utiliser module "Scene" depuis "./scene.js"\npage "accueil" :\n    titre "A"\n    sur site :\n        Scene\n`), 'apple');
    const { diagnostics } = genererProjetApple(app, { nom: 'essai', source: 'essai.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('une valeur donnée à une vue Swift prend le type écrit dans la vue', () => {
    const source = `utiliser module "Anneau" depuis "./anneau.js" sur apple "./Anneau.swift"\npage "a" :\n    variable taux = "72"\n    titre "A"\n    Anneau avec valeur taux\n`;
    const f = projet(source, { natifs: new Map([['Anneau', { nom: 'Anneau.swift', contenu: 'struct Anneau: View {\n    var valeur: Double = 0\n    var body: some View { EmptyView() }\n}' }]]) });
    const page = [...f.entries()].find(([k]) => k.endsWith('PageA.swift'))![1];
    expect(page).toMatch(/Anneau\(valeur: [^)]*nombreDe|Anneau\(valeur: [^)]*Double/);
  });
  it('une liste vide envoyée au serveur s\'écrit .liste([])', () => {
    const f = projet(`page "a" :\n    titre "A"\n    bouton "Créer"\n    quand l'utilisateur clique sur "Créer" :\n        envoyer requete vers "groupes" avec nom = "x" et membres = []\n`);
    const page = [...f.entries()].find(([k]) => k.endsWith('PageA.swift'))![1];
    expect(page).toContain('"membres": .liste([])');
    expect(page).not.toContain('ValeurHumalis([])');
  });
});
