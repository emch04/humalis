import { stripTypeScriptTypes } from 'node:module';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { genererProjetDesktop, VERSIONS_DESKTOP, MARQUE_DESKTOP } from '../../src/cibles/desktop/projet.js';
import { programme } from '../analyse/aide.js';

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

/** Les mêmes options que la commande : les modules JavaScript sont lus à côté du fichier. */
const modules = (source: string) => {
  const lus = new Map<string, { nom: string; contenu: string }>();
  for (const [, chemin] of source.matchAll(/utiliser module "[^"]+" depuis "([^"]+)"/g)) {
    lus.set(chemin, { nom: chemin.split('/').pop()!, contenu: readFileSync(`exemples/${chemin}`, 'utf8') });
  }
  return lus;
};
const desktop = (source: string, serveur?: string) =>
  genererProjetDesktop(compile(source), { nom: 'boutique', source: 'boutique.humalis', modules: modules(source), serveur });
const exemple = (nom: string, serveur?: string) => desktop(readFileSync(`exemples/${nom}.humalis`, 'utf8'), serveur);

describe('cible desktop — le projet Electron', () => {
  const fichiers = exemple('boutique');

  it('ne prérend pas', () => {
    expect(fichiers.has('astratra.prerender.config.cjs')).toBe(false);
    const paquet = JSON.parse(fichiers.get('package.json')!);
    expect(JSON.stringify(paquet)).not.toContain('@astratra/prerender');
    expect(JSON.stringify(paquet)).not.toContain('playwright');
  });

  it('épingle les versions vérifiées, toutes en devDependencies', () => {
    const paquet = JSON.parse(fichiers.get('package.json')!);
    expect(paquet.devDependencies.electron).toBe('44.12.1');
    expect(paquet.devDependencies['electron-builder']).toBe('26.18.1');
    expect(paquet.devDependencies.electron).toBe(VERSIONS_DESKTOP.electron);
    expect(Object.keys(paquet.devDependencies).filter((nom) => /react/.test(nom))).toEqual([]);
    expect(paquet.devDependencies.vite).toBe('8.4.2');
    expect(paquet.dependencies).toBeUndefined();
    for (const version of Object.values(paquet.devDependencies)) expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('force des versions de tar et minimatch sans faille connue sous electron-builder (revue 4.0.0, zone 12)', () => {
    // electron-builder 26.18.1 tire encore tar 7 (extraction d'archives : liens symboliques qui sortent du dossier,
    // en-têtes PAX forgés) et minimatch 9 et 10 (motifs qui explosent). L'empaquetage a été rejoué pour de vrai avec
    // ces versions forcées : « npm audit » ne trouve plus rien.
    const paquet = JSON.parse(fichiers.get('package.json')!);
    expect(paquet.overrides).toEqual({ tar: '^8.1.2', 'minimatch@>=7.0.0 <11.0.8': '^11.0.10', 'semver@>=7.0.0 <7.8.6': '^7.8.6' });
  });

  it('lance le processus principal compilé', () => {
    const paquet = JSON.parse(fichiers.get('package.json')!);
    expect(paquet.version).toBe('1.0.0');
    expect(paquet.type).toBe('module');
    expect(paquet.main).toBe('electron/dist/principal.js');
    expect(paquet.scripts.build).toBe('tsc -p tsconfig.electron.json && vite build');
    expect(paquet.scripts.start).toBe('npm run build && electron .');
    expect(paquet.scripts.paquet).toBe('npm run build && electron-builder --publish never');
    expect(paquet.scripts['paquet:mac']).toBe('npm run build && electron-builder --mac --publish never');
    expect(paquet.scripts['paquet:windows']).toBe('npm run build && electron-builder --win --publish never');
    const tsconfig = JSON.parse(fichiers.get('tsconfig.electron.json')!);
    expect(tsconfig.compilerOptions.outDir).toBe('electron/dist');
    expect(fichiers.get('.gitignore')).toContain('paquets');
  });

  // Vérifié en vrai le 4 déc. 2026 (Colima, Ubuntu 24.04 arm64 ordinaire, Xvfb) : avec l'outil d'AppImage par défaut
  // d'electron-builder (appimage-12.0.1), le programme de démarrage arm64 réclame « libz.so » (sans numéro, celui du
  // paquet de développement) et ne démarre pas ; celui de x64 réclame libfuse2, absent d'Ubuntu 22.04 et 24.04.
  // L'outil 1.0.3 (programme de démarrage statique, FUSE 3) démarre sur ce système, monté par FUSE 3 ou extrait.
  it('le paquet Linux (AppImage) prend l’outil au programme de démarrage statique', () => {
    const { build } = JSON.parse(fichiers.get('package.json')!);
    expect(build.toolsets).toEqual({ appimage: '1.0.3' });
    expect(build.linux.target).toContain('AppImage');
  });

  it('configure le paquet installable avec les fusibles de sécurité', () => {
    const { build } = JSON.parse(fichiers.get('package.json')!);
    expect(build.productName).toBe('boutique');
    expect(build.appId).toBe('com.humalis.boutique');
    expect(build.files).toEqual(['dist/**/*', 'electron/dist/**/*']);
    expect(build.directories.output).toBe('paquets');
    expect(build.mac.target).toEqual(['dmg', 'zip']);
    expect(build.electronFuses).toEqual({
      runAsNode: false,
      enableCookieEncryption: true,
      enableNodeOptionsEnvironmentVariable: false,
      enableNodeCliInspectArguments: false,
      enableEmbeddedAsarIntegrityValidation: true,
      onlyLoadAppFromAsar: true,
      grantFileProtocolExtraPrivileges: false,
      resetAdHocDarwinSignature: true,
    });
  });

  it('dit comment lancer l’application, sur Mac compris', () => {
    const lisezmoi = fichiers.get('LISEZMOI.md')!;
    expect(lisezmoi).toContain('npm start');
    expect(lisezmoi).toContain('npm run paquet');
    expect(lisezmoi).toContain('HUMALIS_SERVEUR');
    expect(lisezmoi).toContain(MARQUE_DESKTOP);
  });
});

describe('cible desktop — les pages sont celles du web, à l’octet près', () => {
  for (const nom of ['boutique', 'connexion', 'vitrine', 'boutique-complete', 'avis']) {
    it(nom, () => {
      const source = readFileSync(`exemples/${nom}.humalis`, 'utf8');
      const application = compile(source);
      const options = { nom: 'boutique', source: 'boutique.humalis', modules: modules(source) };
      const web = genererProjetMoteur(application, { ...options, externes: options.modules, adresse: 'http://localhost' });
      const bureau = genererProjetDesktop(application, options);
      for (const [chemin, contenu] of web) {
        if (chemin.startsWith('src/') || chemin.endsWith('.html') || chemin === 'vite.config.js') expect(bureau.get(chemin), chemin).toBe(contenu);
      }
      expect([...bureau.keys()].filter((c) => c.startsWith('src/'))).toEqual([...web.keys()].filter((c) => c.startsWith('src/')));
    });
  }
});

describe('cible desktop — la fenêtre et sa sécurité', () => {
  const principal = exemple('boutique').get('electron/principal.ts')!;

  it('coupe Node dans la page et garde le bac à sable', () => {
    expect(principal).toContain('contextIsolation: true,');
    expect(principal).toContain('nodeIntegration: false,');
    expect(principal).toContain('sandbox: true,');
    expect(principal).toContain('webSecurity: true,');
    expect(principal).toContain('app.enableSandbox();');
    expect(principal).not.toContain('allowRunningInsecureContent');
  });

  it('sert les pages par un protocole propre, jamais par file://', () => {
    expect(principal).toContain("const SCHEMA = 'humalis';");
    expect(principal).toContain('const ORIGINE = `${SCHEMA}://application`;');
    expect(principal).toContain('protocol.registerSchemesAsPrivileged([');
    expect(principal).toContain('protocol.handle(SCHEMA, servir);');
    expect(principal).toContain("void fenetre.loadURL(`${ORIGINE}/`);");
    expect(principal).not.toMatch(/loadFile|loadURL\('file:/);
    // Une adresse sans extension reçoit index.html : le routeur des pages marche.
    expect(principal).toContain("join(SITE, 'index.html')");
    // Rien ne sort du dossier construit.
    expect(principal).toContain('demande.startsWith(SITE + sep)');
  });

  it('pose une politique de contenu stricte sur chaque page', () => {
    expect(principal).toContain("\"default-src 'self'\"");
    expect(principal).toContain("\"script-src 'self'\"");
    expect(principal).toContain("\"object-src 'none'\"");
    expect(principal).toContain("\"frame-ancestors 'none'\"");
    expect(principal).toContain("\"connect-src 'self'\"");
    expect(principal).toContain("entetes.set('Content-Security-Policy', CSP);");
  });

  it('reconnaît ses adresses par le protocole et l’hôte (URL.origin vaut « null » pour humalis://)', () => {
    expect(principal).toContain("return url.protocol === `${SCHEMA}:` && url.host === 'application';");
    expect(principal).not.toContain('.origin === ORIGINE');
  });

  it('refuse la navigation, les fenêtres, les webview et les permissions', () => {
    expect(principal).toContain("contenu.on('will-navigate'");
    expect(principal).toContain('contenu.setWindowOpenHandler(');
    expect(principal).toContain("return { action: 'deny' };");
    expect(principal).toContain("contenu.on('will-attach-webview'");
    expect(principal).toContain('setPermissionRequestHandler((_contenu, _permission, repondre) => repondre(false));');
    expect(principal).toContain('setPermissionCheckHandler(() => false);');
  });

  it('a un menu en français', () => {
    for (const libelle of ['Édition', 'Annuler', 'Rétablir', 'Couper', 'Copier', 'Coller', 'Tout sélectionner', 'Présentation', 'Page précédente', 'Recharger', 'Plein écran', 'Fenêtre', 'Réduire', 'Quitter', 'À propos de']) {
      expect(principal, libelle).toContain(libelle);
    }
    expect(principal).toContain('Menu.setApplicationMenu(');
  });

  it('suit les usages du Mac et n’ouvre qu’une instance', () => {
    expect(principal).toContain("if (process.platform !== 'darwin') app.quit();");
    expect(principal).toContain("app.on('activate'");
    expect(principal).toContain('app.requestSingleInstanceLock()');
    expect(principal).toContain('nativeTheme.shouldUseDarkColors');
  });

  it('ne produit pas de pont sans secret', () => {
    expect(exemple('boutique').has('electron/pont.cts')).toBe(false);
    expect(principal).not.toContain('preload');
    expect(principal).not.toContain('safeStorage');
  });
});

describe('cible desktop — le relais vers le serveur', () => {
  const avis = exemple('avis').get('electron/principal.ts')!;

  it('relaie /api et /auth vers HUMALIS_SERVEUR, par défaut le port 3000', () => {
    // L'application installée garde l'adresse de la compilation : HUMALIS_SERVEUR ne vaut qu'en développement (revue C6).
    expect(avis).toContain("const SERVEUR = ((app.isPackaged ? undefined : process.env.HUMALIS_SERVEUR) ?? 'http://localhost:3000').replace(/\\/$/, '');");
    expect(avis).toContain("const RELAIS = ['/api', '/auth'];");
    expect(avis).toContain('net.fetch(SERVEUR + url.pathname + url.search');
    expect(avis).toContain("credentials: 'include' }");
  });

  it('garde la session du pack hors de la page et recopie son jeton CSRF', () => {
    expect(avis).toContain("name: 'astratra_csrf'");
    expect(avis).toContain("entetes.set('x-csrf-token', decodeURIComponent(jeton));");
    expect(avis).toContain("retour.delete('set-cookie');");
  });

  it('le premier envoi d’une visite repart une fois avec le jeton que le serveur vient de donner', async () => {
    const debut = avis.indexOf('async function relayer(');
    const code = stripTypeScriptTypes(avis.slice(debut, avis.indexOf('\n}\n', debut) + 2));
    const jouer = async (methode: string, dejaLa: boolean, refuse: boolean) => {
      const jetons: (string | null)[] = [];
      let pose = dejaLa;
      const relayer = new Function('session', 'net', 'SERVEUR', 'app', 'console', 'ORIGINE', `${code}\nreturn relayer;`)(
        { defaultSession: { cookies: { get: async () => (pose ? [{ value: 'abc%2B1' }] : []) } } },
        { fetch: async (_url: string, o: { headers: Headers; body?: ArrayBuffer }) => {
          jetons.push(o.headers.get('x-csrf-token'));
          if (methode !== 'GET') expect(new TextDecoder().decode(o.body)).toBe('{"note":5}');
          pose = true;
          return new Response('{}', { status: o.headers.get('x-csrf-token') && !refuse ? 201 : 403 });
        } },
        'http://localhost:3000', { isPackaged: false }, console, 'humalis://application',
      ) as (r: Request, u: URL) => Promise<Response>;
      const adresse = 'humalis://application/api/avis';
      const requete = { method: methode, headers: new Headers({ origin: 'humalis://application', 'sec-fetch-site': 'same-origin' }), arrayBuffer: async () => new TextEncoder().encode('{"note":5}').buffer, url: adresse } as unknown as Request;
      return { statut: (await relayer(requete, new URL(adresse))).status, jetons };
    };
    expect(await jouer('POST', false, false)).toEqual({ statut: 201, jetons: [null, 'abc+1'] });
    expect(await jouer('POST', false, true)).toEqual({ statut: 403, jetons: [null, 'abc+1'] });
    expect(await jouer('POST', true, true)).toEqual({ statut: 403, jetons: ['abc+1'] });
    expect((await jouer('GET', false, true)).jetons).toEqual([null]);
  });

  it('écrit l’adresse donnée par --serveur', () => {
    const principal = exemple('avis', 'https://avis.exemple.cd/').get('electron/principal.ts')!;
    expect(principal).toContain("(app.isPackaged ? undefined : process.env.HUMALIS_SERVEUR) ?? 'https://avis.exemple.cd'");
  });

  it('relaie aussi les adresses des requêtes d’un programme sans serveur', () => {
    const principal = desktop(
      programme('page "accueil" :', '>variable produits = []', '>quand la page se charge :', '>>envoyer requete vers "/produits" dans produits', '>texte "ok"'),
    ).get('electron/principal.ts')!;
    expect(principal).toContain("const RELAIS = ['/api', '/auth', '/produits'];");
  });

  it('relaie aussi les requêtes d’un composant écrit en Humalis', () => {
    const principal = desktop(
      programme(
        'composant "Avis" :',
        '>variable avis = []',
        '>quand la page se charge :',
        '>>envoyer requete vers "/avis" dans avis',
        '>texte "Les avis"',
        '',
        'page "accueil" :',
        '>Avis',
      ),
    ).get('electron/principal.ts')!;
    expect(principal).toContain("const RELAIS = ['/api', '/auth', '/avis'];");
  });

  it('ouvre la politique de contenu à une adresse absolue, sans la relayer', () => {
    const principal = desktop(
      programme('page "accueil" :', '>variable produits = []', '>quand la page se charge :', '>>envoyer requete vers "https://api.exemple.cd/produits" dans produits', '>texte "ok"'),
    ).get('electron/principal.ts')!;
    expect(principal).toContain("\"connect-src 'self' https://api.exemple.cd\"");
    expect(principal).toContain("const RELAIS = ['/api', '/auth'];");
  });
});

describe('cible desktop — ce qui est mémorisé', () => {
  it('garde « memorisee » dans le stockage de la page, comme le web', () => {
    const fichiers = desktop(programme('page "accueil" :', '>variable nombre = 0 avec memorisee', '>texte "{nombre}"'));
    expect(fichiers.get('src/couches/accueil.js')).toContain('lireMemoire(');
    expect(fichiers.get('src/couches/accueil.js')).not.toContain('memoriserSecret(');
    expect(fichiers.has('electron/pont.cts')).toBe(false);
  });

  it('garde un secret chiffré par safeStorage, à travers un pont étroit', () => {
    const fichiers = desktop(programme('page "accueil" :', '>variable jeton = "" avec memorisee en secret', '>texte "ok"'));
    expect(fichiers.get('src/couches/accueil.js')).toContain("memoriserSecret('humalis:boutique:accueil:jeton', jeton);");
    expect(fichiers.get('src/humalis/outils.js')).toContain('window.humalisCoffre');

    const pont = fichiers.get('electron/pont.cts')!;
    expect(pont).toContain("const { contextBridge, ipcRenderer } = require('electron');");
    expect(pont).toContain("contextBridge.exposeInMainWorld('humalisCoffre'");
    expect(pont).not.toContain('ipcRenderer.send(');

    const principal = fichiers.get('electron/principal.ts')!;
    expect(principal).toContain("preload: join(ICI, 'pont.cjs'),");
    expect(principal).toContain('safeStorage.encryptString(');
    expect(principal).toContain("ipcMain.handle('humalis:coffre:lire'");
    // Le pont n'écoute que la page de l'application.
    expect(principal).toContain("return dansLApplication(evenement.senderFrame?.url ?? '');");
    // Pas de faux coffre : sans trousseau, rien n'est écrit sur le disque.
    expect(principal).toContain("safeStorage.getSelectedStorageBackend() !== 'basic_text'");
  });

  it('garde les deux quand le programme a les deux', () => {
    const fichiers = desktop(
      programme('variable panier = [] avec partagee et memorisee', '', 'page "accueil" :', '>variable jeton = "" avec memorisee en secret', '>texte "ok"'),
    );
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('lireMemoire(');
    expect(tout).toContain('memoriserSecret(');
  });
});

describe('cible desktop — les clés d’accès', () => {
  const source = `serveur "boutique" :
    connexion par cle d'acces
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note

page "compte" :
    titre "Compte"
    bouton "Clé"
    quand l'utilisateur clique sur "Clé" :
        se connecter par cle d'acces
    bouton "Ajouter"
    quand l'utilisateur clique sur "Ajouter" :
        ajouter cle d'acces
`;
  const fichiers = desktop(source);

  it('ne sont plus refusées : le module natif est produit (Touch ID, Windows Hello)', () => {
    for (const f of ['electron/cles.ts', 'electron/natif/cles-mac.swift', 'electron/natif/cles-windows.ps1', 'electron/natif/construire.mjs']) expect(fichiers.has(f)).toBe(true);
    expect(fichiers.get('electron/natif/cles-mac.swift')).toContain('SecureEnclave.P256.Signing.PrivateKey(accessControl:');
    expect(fichiers.get('electron/natif/cles-windows.ps1')).toContain('WebAuthNAuthenticatorMakeCredential');
  });

  it('le processus principal les ouvre pour la page seule ; le pont expose creer et signer', () => {
    const principal = fichiers.get('electron/principal.ts')!;
    expect(principal).toContain("import { ouvrirLesCles } from './cles.js';");
    expect(principal).toContain("ouvrirLesCles(NOM, (evenement) => dansLApplication(evenement.senderFrame?.url ?? ''));");
    expect(principal).toContain("preload: join(ICI, 'pont.cjs')");
    expect(fichiers.get('electron/pont.cts')).toContain("contextBridge.exposeInMainWorld('humalisCles'");
    // clientDataJSON avec l'origine du domaine des clés, comme les applications natives.
    expect(fichiers.get('electron/cles.ts')).toContain("origin: 'https://' + rpId");
  });

  it('npm run build compile le gardien Swift ; electron-builder l’emporte avec le script de Windows', () => {
    const paquet = JSON.parse(fichiers.get('package.json')!);
    expect(paquet.scripts.build.startsWith('node electron/natif/construire.mjs && ')).toBe(true);
    expect(paquet.build.extraResources).toEqual([{ from: 'electron/natif', to: 'natif', filter: ['humalis-cles', 'cles-windows.ps1'] }]);
    expect(fichiers.get('.gitignore')).toContain('electron/natif/humalis-cles');
    expect(fichiers.get('LISEZMOI.md')).toContain('Secure Enclave');
  });

  it('la page préfère le module natif quand l’application le fournit', () => {
    const securite = [...fichiers.entries()].find(([chemin]) => chemin.endsWith('compte-securise.js'))?.[1] ?? '';
    expect(securite).toContain('const natif = () => globalThis.humalisCles;');
    expect(securite).toContain('await natif().signer({ ...options, allowCredentials: permises })');
  });

  it('sans clé d’accès, rien de tout cela', () => {
    const sans = exemple('boutique');
    expect(sans.has('electron/cles.ts')).toBe(false);
    expect(JSON.parse(sans.get('package.json')!).scripts.build.includes('construire.mjs')).toBe(false);
  });
});

describe('cible desktop — le partage d’écran d’une réunion (revue C5)', () => {
  const REUNION = ['serveur "ecole" :', '    roles eleve', '    salle "conseil" pour eleve', '', 'page "conseil" :', '    titre "Conseil"', '    reunion "conseil"', ''].join('\n');
  const principal = () => {
    const { application, diagnostics } = compiler(REUNION);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    return genererProjetDesktop(application!, { nom: 'essai', source: 'essai.humalis' }).get('electron/principal.ts')!;
  };

  it('la personne choisit ce qu’elle montre : plus jamais le premier écran d’office', () => {
    const code = principal();
    expect(code).not.toContain('sources[0]');
    expect(code).toContain('void choisirCeQuiEstMontre().then((source) => repondre(source ? { video: source } : {}), () => repondre({}));');
    // Le choix du système quand il existe (Mac récent), sinon celui de l'application.
    expect(code).toContain('}, { useSystemPicker: true });');
    expect(code).toContain("desktopCapturer.getSources({ types: ['screen', 'window']");
    expect(code).toContain("message: 'Que voulez-vous montrer ?'");
    expect(code).toContain("buttons: [...noms, 'Annuler'], cancelId: noms.length");
    expect(code).toMatch(/import \{[^}]*\bdesktopCapturer, dialog\b[^}]*\} from 'electron';/);
  });

  it('le processus principal produit reste du TypeScript valide', async () => {
    const { stripTypeScriptTypes } = await import('node:module');
    const { Script } = await import('node:vm');
    const js = stripTypeScriptTypes(principal()).replace(/^import .*$/gm, '').replace(/import\.meta\.\w+/g, '"x"');
    expect(() => new Script(`(async () => {\n${js}\n})`)).not.toThrow();
  });

  it('une application sans réunion n’a ni choix d’écran ni fenêtre de dialogue en plus', () => {
    const { application } = compiler('page "a" :\n    titre "A"\n');
    const code = genererProjetDesktop(application!, { nom: 'essai', source: 'essai.humalis' }).get('electron/principal.ts')!;
    expect(code).not.toContain('choisirCeQuiEstMontre');
  });
});
