import type { Application, Etat } from '../../ri/types.js';
import { copiesDesDossiers, copiesDesMedias, type InfoMedia } from '../../ri/medias.js';
import { simplifier } from '../../analyse/elements.js';
import { chaine } from '../web/noms.js';
import { genererProjetWeb, adressesDeRequetes, MEMOIRE, MARQUE, VERSIONS } from '../web/projet.js';
import { genererProjetMoteur, verifierPourLeMoteur, MARQUE_MOTEUR } from '../moteur/projet.js';
import { utiliseReunion } from '../moteur/temps-reel.js';
import { formesDuBureau, applicationAvecFormes, brancherLesCouches, associationsDeFichiers, scriptNsis, codeFormesPrincipal, lisezmoiFormes, PONT_FORMES, type FormesBureau } from './formes.js';
import { CHEMIN_RELAIS_ERREURS, captureClient, codeCaptureNode, estRelayee, requetesCapture } from '../capture-erreurs.js';
import { CLES_MAC_SWIFT, CLES_PRINCIPAL_TS, CLES_WINDOWS_PS1, CONSTRUIRE_NATIF_MJS, LISEZMOI_CLES, PONT_CLES } from './cles.js';

export interface OptionsDesktop {
  /** Le nom du projet, tiré du fichier Humalis (« boutique »). */
  nom: string;
  /** Le fichier Humalis d'origine, cité dans le LISEZMOI. */
  source: string;
  /** Le contenu de chaque fichier de « utiliser style "…" », lu par la commande. */
  fichiersStyle?: Map<string, string>;
  /** Pour chaque « utiliser composant … depuis "chemin" » : le fichier React lu par la commande. */
  composantsReact?: Map<string, { nom: string; contenu: string; versions?: Record<string, string> }>;
  /** Les fichiers de police du thème, lus par la commande, en base 64. */
  polices?: Map<string, string>;
  /** Les fichiers locaux du programme (images), lus par la commande : leur taille et leurs dimensions. */
  medias?: Map<string, InfoMedia>;
  /** Le logo et l'image de partage du bloc « site », en base 64. */
  images?: Map<string, string>;
  /** L'adresse du serveur écrite dans l'application (« --serveur »), sinon http://localhost:3000. */
  serveur?: string;
  /** « humalis » : les pages du moteur Humalis, quand il sait tout faire (le défaut de la commande) ; sinon celles de React. */
  moteur?: 'humalis' | 'react';
  /** Option « --mesurer » : active le bandeau et les compteurs partout sans toucher au fichier. */
  mesurer?: boolean;
}

/**
 * Les pages viennent du moteur Humalis (sans React) quand il sait tout faire : pas de composant React.
 * « memorisee en secret » est gardé dans le coffre de l'ordinateur par le moteur comme par React.
 */
export function bureauSurLeMoteur(application: Application, options: OptionsDesktop): boolean {
  // La commande demande le moteur par défaut ; appelée directement, la fonction garde React.
  if (options.moteur !== 'humalis') return false;
  const etats: Etat[] = [...application.partages, ...application.ecrans.flatMap((e) => e.etat), ...application.composants.flatMap((c) => c.etat)];
  // Un module JavaScript (« utiliser module ») se monte dans le moteur ; un composant React, Vue ou Svelte demande React.
  if (application.composantsReact.some((c) => c.module !== true)) return false;
  // Le seul refus du moteur sur le web, « memorisee en secret », n'en est pas un sur le bureau : il a un coffre.
  return !verifierPourLeMoteur(application).some((d) => d.gravite === 'erreur' && !d.message.startsWith('« memorisee en secret »'));
}

/**
 * Versions épinglées : celles de la cible web pour les pages, Electron et
 * electron-builder publiés avant le 15 octobre 2026.
 */
export const VERSIONS_DESKTOP = {
  electron: '44.7.2',
  electronBuilder: '26.17.0',
  /** Les mises à jour automatiques : la version publiée avec electron-builder 26.17.0 (même builder-util-runtime). */
  electronUpdater: '6.8.10',
};

/**
 * L'adresse des mises à jour automatiques : celle de « mises a jour depuis "https://…" », sinon le
 * dossier « mises-a-jour/ » de l'adresse du bloc « site ». electron-builder y range les installateurs
 * et leurs fichiers latest*.yml ; l'application installée les y cherche. Sans adresse, pas de mise à
 * jour automatique.
 */
export function adresseDesMisesAJour(application: Application): string | undefined {
  if (application.misesAJour) return `${application.misesAJour.adresse}/`;
  const adresse = application.site?.adresse;
  if (!adresse || !/^https:\/\/[^/\s]+/.test(adresse)) return undefined;
  return `${adresse.replace(/\/+$/, '')}/mises-a-jour/`;
}

/** Le fichier qui marque un dossier produit par Humalis (le même que le web). */
export const MARQUE_DESKTOP = MARQUE;

/** L'adresse du serveur quand ni --serveur ni HUMALIS_SERVEUR ne la donnent (la même que le web). */
export const SERVEUR_PAR_DEFAUT = 'http://localhost:3000';

/**
 * Les fichiers d'un projet Electron : les pages du web, telles quelles
 * (décision D1), et le processus principal qui les ouvre dans une fenêtre.
 */
export function genererProjetDesktop(application: Application, options: OptionsDesktop): Map<string, string> {
  const moteur = bureauSurLeMoteur(application, options);
  // Les formes spéciales (barre du système, fichiers ouverts, démarrage, menu clic droit) : des pages de plus pour le moteur.
  const formes = formesDuBureau(application);
  const avecFormes = applicationAvecFormes(application, formes);
  const web = moteur
    ? genererProjetMoteur(avecFormes.application, { nom: options.nom, source: options.source, ...(options.fichiersStyle ? { fichiersStyle: options.fichiersStyle } : {}), ...(options.polices ? { polices: options.polices } : {}), ...(options.medias ? { medias: options.medias } : {}), ...(options.images ? { images: options.images } : {}), ...(avecFormes.donnees.size > 0 ? { donnees: avecFormes.donnees } : {}), ...(options.composantsReact?.size ? { externes: options.composantsReact } : {}), ...(options.mesurer ? { mesurer: true } : {}), adresse: 'http://localhost' })
    : genererProjetWeb(application, { ...options, adresse: 'http://localhost' });
  const fichiers = new Map<string, string>();
  if (moteur) {
    // Les pages du moteur : une page HTML par adresse, son script, ses outils ; rien de React.
    for (const [chemin, contenu] of web) if (!['package.json', '.gitignore', 'LISEZMOI.md', MARQUE_MOTEUR].includes(chemin)) fichiers.set(chemin, contenu);
    fichiers.set(MARQUE, web.get(MARQUE_MOTEUR) ?? '');
    brancherLesCouches(fichiers, formes);
  } else {
    // Les pages et leurs outils, à l'octet près ; pas de prérendu (décision D3).
    for (const [chemin, contenu] of web) {
      if (chemin.startsWith('src/') || [MARQUE, 'index.html', 'vite.config.ts', 'tsconfig.json'].includes(chemin)) {
        fichiers.set(chemin, contenu);
      }
    }
    // Les images, les sons et les vidéos à côté du programme, et les dossiers de « utiliser dossier » : Vite les sert depuis public/.
    for (const copies of [copiesDesMedias(options.medias, 'public/images/'), copiesDesMedias(options.medias, 'public/audio/', 'audio'), copiesDesMedias(options.medias, 'public/video/', 'video'), copiesDesMedias(options.medias, 'public/modeles/', 'modele'), copiesDesMedias(options.medias, 'public/ciels/', 'ciel'), copiesDesMedias(options.medias, 'public/etalonnages/', 'etalonnage'), copiesDesMedias(options.medias, 'public/terrains/', 'terrain'), copiesDesMedias(options.medias, 'public/morceaux/', 'morceau'), copiesDesMedias(options.medias, 'public/navigation/', 'navigation'), copiesDesMedias(options.medias, 'public/lumiere/', 'lumiere'), copiesDesDossiers(options.medias, 'public/')]) {
      for (const [chemin, contenu] of copies) fichiers.set(chemin, contenu);
    }
  }

  const etats: Etat[] = [...application.partages, ...application.ecrans.flatMap((e) => e.etat), ...application.composants.flatMap((c) => c.etat)];
  const secret = etats.some((e) => e.memorisee && e.secret);
  // « memorisee en secret », refusé sur le web, est gardé dans le coffre de l'ordinateur (décision D6).
  if (secret && !moteur) fichiers.set('src/humalis/memoire.ts', memoireAvecCoffre());
  // Les clés d'accès : Touch ID (Secure Enclave) sur Mac, Windows Hello sur Windows, par le processus principal (cles.ts).
  const cles = /"quoi":"(connexionCle|ajoutCle)"/.test(JSON.stringify([application.ecrans, application.composants]));
  if (cles) {
    fichiers.set('electron/cles.ts', CLES_PRINCIPAL_TS);
    fichiers.set('electron/natif/cles-mac.swift', CLES_MAC_SWIFT);
    fichiers.set('electron/natif/cles-windows.ps1', CLES_WINDOWS_PS1);
    fichiers.set('electron/natif/construire.mjs', CONSTRUIRE_NATIF_MJS);
  }
  // Le pont (preload) : le coffre, le fichier reçu par une forme, les clés d'accès.
  const pont = secret || formes.actions.length > 0 || cles;
  if (pont) fichiers.set('electron/pont.cts', PONT_DEBUT + (secret ? PONT_COFFRE : '') + (formes.actions.length > 0 ? PONT_FORMES : '') + (cles ? PONT_CLES : ''));

  const slug = simplifier(options.nom).replace(/_/g, '-') || 'application-humalis';
  const { relais, origines } = adressesDuServeur(application);
  const misesAJour = adresseDesMisesAJour(application);
  const actionsMedias = JSON.stringify([application.ecrans, application.composants]);
  const captureAudio = /"type":"enregistrerAudio"|"type":"enregistrerVideo"/.test(actionsMedias);
  const captureVideo = /"type":"enregistrerVideo"/.test(actionsMedias);
  fichiers.set('package.json', packageJson(slug, options, misesAJour, moteur, formes, application.site?.adresse, captureAudio, captureVideo, utiliseReunion(application), cles, application.site?.version));
  const menusWindows = scriptNsis(formes, slug);
  if (menusWindows) fichiers.set('build/menus.nsh', menusWindows);
  // Les bibliothèques des éléments d'écran (icônes, code QR) : Vite les emballe, comme React.
  const extras = Object.fromEntries(
    Object.entries((JSON.parse(web.get('package.json')!).dependencies ?? {}) as Record<string, string>).filter(([nom]) => !['react', 'react-dom', 'react-router'].includes(nom)),
  );
  // Les types de ces bibliothèques (ceux de Leaflet), pour `tsc`.
  const types = Object.fromEntries(
    Object.entries((JSON.parse(web.get('package.json')!).devDependencies ?? {}) as Record<string, string>).filter(([nom]) => nom.startsWith('@types/') && !['@types/react', '@types/react-dom'].includes(nom)),
  );
  if (Object.keys(extras).length > 0) {
    const paquet = JSON.parse(fichiers.get('package.json')!);
    paquet.devDependencies = { ...paquet.devDependencies, ...extras, ...types };
    fichiers.set('package.json', JSON.stringify(paquet, null, 2) + '\n');
  }
  fichiers.set('tsconfig.electron.json', TSCONFIG_ELECTRON);
  fichiers.set('.gitignore', `node_modules\ndist\nelectron/dist\npaquets\n${cles ? 'electron/natif/humalis-cles\n' : ''}`);
  fichiers.set('LISEZMOI.md', lisezmoi(options, slug, misesAJour, application.misesAJour !== undefined) + lisezmoiFormes(formes) + (cles ? LISEZMOI_CLES : ''));
  fichiers.set(
    'electron/principal.ts',
    principal({
      nom: options.nom,
      source: options.source,
      serveur: (options.serveur ?? SERVEUR_PAR_DEFAUT).replace(/\/$/, ''),
      relais,
      origines,
      secret,
      pont,
      cles,
      formes,
      slug,
      misesAJour: misesAJour !== undefined,
      pagesParAdresse: moteur,
      ...mediasDuProgramme(application),
      captureAudio,
      captureVideo,
    }),
  );
  if (application.formes?.erreurArrive) {
    // Un rapport qui porte un secret part vers le serveur Humalis, à la même adresse que le reste de l'application.
    const capture = captureClient(application.formes);
    const serveur = `((app.isPackaged ? undefined : process.env.HUMALIS_SERVEUR) ?? ${JSON.stringify((options.serveur ?? SERVEUR_PAR_DEFAUT).replace(/\/$/, ''))}).replace(/\\/$/, '')`;
    const code = codeCaptureNode(capture, '1.0.0', serveur);
    fichiers.set('electron/capture-erreurs.ts', capture.relais ? code.replace('// @ts-nocheck\n', "// @ts-nocheck\nimport { app } from 'electron';\n") : code);
    const principal = fichiers.get('electron/principal.ts')!;
    fichiers.set('electron/principal.ts', `import { rapporterErreur } from './capture-erreurs.js';\n${principal.replace("fenetre.once('ready-to-show', () => fenetre.show());", "fenetre.once('ready-to-show', () => fenetre.show());\n  fenetre.webContents.on('render-process-gone', (_evenement, details) => { void rapporterErreur(new Error('Fenêtre interrompue : ' + details.reason), fenetre.webContents.getURL().split('?')[0]); });")}`);
  }
  // « couleur fond … » du thème : la fenêtre s'ouvre de la couleur des pages, sans éclair blanc ou noir.
  const page = application.theme?.page;
  if (page) {
    for (const [chemin, code] of fichiers) {
      if (chemin.startsWith('electron/') && code.includes("? '#141416' : '#ffffff'")) fichiers.set(chemin, code.replaceAll("? '#141416' : '#ffffff'", `? '${page.sombre}' : '${page.clair}'`));
    }
  }
  return fichiers;
}

/**
 * Ce que le relais transmet au serveur (décision D5) : /api et /auth, plus
 * les adresses relatives des « envoyer requete » d'un programme sans
 * serveur. Une adresse absolue (https://…) n'est pas relayée : son origine
 * est permise dans la politique de contenu.
 */
export function adressesDuServeur(application: Application): { relais: string[]; origines: string[] } {
  const relais = ['/api', '/auth'];
  const origines: string[] = [];
  // Les pages et les composants écrits en Humalis : un composant peut lui aussi envoyer une requête.
  for (const adresse of [...application.ecrans, ...application.composants].flatMap((e) => adressesDeRequetes(e))) {
    if (/^https?:\/\//.test(adresse)) {
      const origine = new URL(adresse).origin;
      if (!origines.includes(origine)) origines.push(origine);
      continue;
    }
    const chemin = `/${adresse.replace(/^\/+/, '')}`.split(/[?#]/)[0];
    // « / » est la page d'accueil de l'application : il n'est jamais relayé.
    if (chemin === '/') continue;
    const dejaRelaye = relais.some((r) => chemin === r || chemin.startsWith(`${r}/`));
    if (!dejaRelaye) relais.push(chemin);
  }
  // Les sources : une adresse absolue est permise dans la politique de contenu ; une adresse relative est relayée.
  for (const source of application.sources) {
    if (/^https?:\/\//.test(source.adresse)) {
      const origine = new URL(source.adresse).origin;
      if (!origines.includes(origine)) origines.push(origine);
    } else {
      const chemin = `/${source.adresse.replace(/^\/+/, '')}`.replace(/\/+$/, '');
      if (chemin !== '' && !relais.some((r) => chemin === r || chemin.startsWith(`${r}/`))) relais.push(chemin);
    }
  }
  // La capture des erreurs envoie ses rapports depuis les fenêtres : la politique de contenu doit le permettre.
  for (const r of requetesCapture(application.formes).requetes) {
    // Un rapport qui porte un secret passe par le serveur : son chemin est relayé.
    if (estRelayee(r)) {
      if (!relais.includes(CHEMIN_RELAIS_ERREURS)) relais.push(CHEMIN_RELAIS_ERREURS);
      continue;
    }
    const origine = new URL(r.adresse).origin;
    if (!origines.includes(origine)) origines.push(origine);
  }
  return { relais, origines };
}

function packageJson(slug: string, options: OptionsDesktop, misesAJour?: string, moteur = false, formes?: FormesBureau, adresseSite?: string, captureAudio = false, captureVideo = false, reunion = false, cles = false, version = '1.0.0'): string {
  // Les clés d'accès : le gardien Swift (Mac) est compilé avant l'application.
  const natif = cles ? 'node electron/natif/construire.mjs && ' : '';
  const associations = formes ? associationsDeFichiers(formes) : [];
  const menus = formes?.actions.some((a) => a.sorte === 'menu') ?? false;
  // Un fichier ouvert ou un menu clic droit sur Linux : le paquet .deb inscrit l'application auprès du bureau.
  // Il demande la page d'accueil du projet : l'adresse du bloc « site », jamais une adresse inventée.
  const accueil = adresseSite && /^https?:\/\/[^/\s]+/.test(adresseSite) ? adresseSite : undefined;
  const deb = (formes?.actions.length ?? 0) > 0 && accueil !== undefined;
  return (
    JSON.stringify(
      {
        name: slug,
        version,
        private: true,
        description: `Application de bureau produite par Humalis depuis ${options.source}`,
        type: 'module',
        ...(deb ? { homepage: accueil } : {}),
        main: 'electron/dist/principal.js',
        scripts: {
          dev: 'vite',
          // Le moteur Humalis : du JavaScript, rien à vérifier pour tsc côté pages.
          build: natif + (moteur ? 'tsc -p tsconfig.electron.json && vite build' : 'tsc --noEmit && tsc -p tsconfig.electron.json && vite build'),
          start: 'npm run build && electron .',
          // Rien n'est envoyé nulle part : les installateurs restent dans paquets/.
          paquet: 'npm run build && electron-builder --publish never',
          // Les installateurs : un .dmg pour Mac, un .exe (NSIS) pour Windows.
          'paquet:mac': 'npm run build && electron-builder --mac --publish never',
          'paquet:windows': 'npm run build && electron-builder --win --publish never',
          'paquet:linux': 'npm run build && electron-builder --linux --publish never',
        },
        // Les mises à jour automatiques : electron-updater part avec l'application installée.
        ...(misesAJour ? { dependencies: { 'electron-updater': VERSIONS_DESKTOP.electronUpdater } } : {}),
        // Tout sert à construire : Vite emballe les pages, et le processus
        // principal n'utilise qu'Electron et Node (décision D8).
        devDependencies: moteur
          ? { electron: VERSIONS_DESKTOP.electron, 'electron-builder': VERSIONS_DESKTOP.electronBuilder, typescript: VERSIONS.typescript, vite: VERSIONS.vite }
          : {
              '@types/react': VERSIONS.typesReact,
              '@types/react-dom': VERSIONS.typesReactDom,
              '@vitejs/plugin-react': VERSIONS.pluginReact,
              electron: VERSIONS_DESKTOP.electron,
              'electron-builder': VERSIONS_DESKTOP.electronBuilder,
              react: VERSIONS.react,
              'react-dom': VERSIONS.reactDom,
              'react-router': VERSIONS.reactRouter,
              typescript: VERSIONS.typescript,
              vite: VERSIONS.vite,
            },
        build: {
          appId: `com.humalis.${slug}`,
          productName: options.nom,
          files: ['dist/**/*', 'electron/dist/**/*'],
          // Les clés d'accès : le gardien de la Secure Enclave (Mac) et le script de Windows Hello, à côté de l'application.
          ...(cles ? { extraResources: [{ from: 'electron/natif', to: 'natif', filter: ['humalis-cles', 'cles-windows.ps1'] }] } : {}),
          directories: { output: 'paquets' },
          mac: { target: ['dmg', 'zip'], category: 'public.app-category.productivity', ...(captureAudio || captureVideo || reunion ? { extendInfo: { ...(captureAudio || reunion ? { NSMicrophoneUsageDescription: reunion ? 'Le micro sert pendant les réunions et les appels, et pour enregistrer à votre demande.' : 'Enregistrer un audio à votre demande.' } : {}), ...(captureVideo || reunion ? { NSCameraUsageDescription: reunion ? 'La caméra sert pendant les réunions et les appels, et pour filmer à votre demande.' : 'Enregistrer une vidéo à votre demande.' } : {}) } } : {}) },
          win: { target: [{ target: 'nsis', arch: ['x64'] }] },
          linux: { target: deb ? ['AppImage', 'deb'] : ['AppImage'], category: 'Utility', ...(deb ? { maintainer: options.nom } : {}) },
          // L'AppImage : l'outil au programme de démarrage statique (FUSE 3). Celui par défaut (appimage-12.0.1) réclame
          // « libz.so » en arm64 et libfuse2 en x64, absents d'un Ubuntu 24.04 ordinaire : l'application ne démarrait pas.
          toolsets: { appimage: '1.0.3' },
          // « quand on ouvre un fichier » : « Ouvrir avec » sur Mac, Windows et Linux.
          ...(associations.length > 0 ? { fileAssociations: associations } : {}),
          // « menu clic droit » : les clés de l'Explorateur, posées par l'installateur (build/menus.nsh).
          ...(menus ? { nsis: { include: 'build/menus.nsh' } } : {}),
          // Les installateurs et leurs latest*.yml vont à cette adresse ; l'application les y cherche.
          ...(misesAJour ? { publish: [{ provider: 'generic', url: misesAJour }] } : {}),
          // Les fusibles d'Electron (décision D4) : l'application installée ne
          // se laisse ni détourner en Node, ni charger un autre code.
          electronFuses: {
            runAsNode: false,
            enableCookieEncryption: true,
            enableNodeOptionsEnvironmentVariable: false,
            enableNodeCliInspectArguments: false,
            enableEmbeddedAsarIntegrityValidation: true,
            onlyLoadAppFromAsar: true,
            grantFileProtocolExtraPrivileges: false,
            resetAdHocDarwinSignature: true,
          },
        },
      },
      null,
      2,
    ) + '\n'
  );
}

const TSCONFIG_ELECTRON =
  JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2023',
        lib: ['ES2023', 'DOM'],
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        strict: true,
        skipLibCheck: true,
        rootDir: 'electron',
        outDir: 'electron/dist',
        types: ['node'],
      },
      include: ['electron/*.ts', 'electron/*.cts'],
    },
    null,
    2,
  ) + '\n';

interface OptionsPrincipal {
  nom: string;
  source: string;
  serveur: string;
  relais: string[];
  origines: string[];
  secret: boolean;
  /** Le preload electron/pont.cts : le coffre, le fichier reçu par une forme, les clés d'accès. */
  pont: boolean;
  /** Les clés d'accès (electron/cles.ts). */
  cles: boolean;
  /** Les formes spéciales du bureau. */
  formes: FormesBureau;
  slug: string;
  /** L'adresse des mises à jour est connue : electron-updater les cherche au lancement. */
  misesAJour: boolean;
  /** Un aperçu de fichier choisi (blob:) s'affiche dans la page. */
  apercu: boolean;
  /** Un son ou une vidéo (media-src) est joué. */
  media: boolean;
  /** Une réunion : caméra, micro, partage d'écran, et la connexion à LiveKit. */
  reunion: boolean;
  /** « vue web » : la page d'un autre site, dans un cadre (frame-src https:). */
  vueWeb: boolean;
  captureAudio: boolean;
  captureVideo: boolean;
  /** Les pages du moteur : /panier est servi par panier/index.html, une adresse inconnue par 404.html. */
  pagesParAdresse?: boolean;
}

/** Ce que la politique de contenu doit laisser passer en plus, d'après ce que les pages emploient (plan des médias). */
function mediasDuProgramme(application: Application): { apercu: boolean; media: boolean; reunion: boolean; vueWeb: boolean } {
  const code = JSON.stringify([...application.ecrans, ...application.composants].map((e) => e.vue));
  return { apercu: /"familles":\[[^]*?"apercu":true\}/.test(code), media: /"genre":"(audio|video)"/.test(code), reunion: utiliseReunion(application), vueWeb: /"genre":"vueWeb"/.test(code) };
}

/** Le processus principal : la fenêtre, le menu, le protocole, le relais et, s'il le faut, le coffre. */
function principal(o: OptionsPrincipal): string {
  const f = o.formes;
  const tray = f.trays.length > 0 || f.demarrage !== undefined;
  const fichiers = f.actions.length > 0;
  const menusLinux = f.actions.some((a) => a.sorte === 'menu');
  const ecrit = f.demarrage !== undefined || menusLinux;
  const electron = ['app', 'BrowserWindow', ...(o.reunion ? ['desktopCapturer', 'dialog'] : []), ...(o.reunion || o.captureAudio || o.captureVideo ? ['systemPreferences'] : []), ...(o.secret || fichiers ? ['ipcMain'] : []), 'Menu', ...(tray ? ['nativeImage'] : []), 'nativeTheme', 'net', 'protocol', ...(o.secret ? ['safeStorage'] : []), ...(tray ? ['screen'] : []), 'session', 'shell', ...(tray ? ['Tray'] : [])];
  const types = ['type MenuItemConstructorOptions', ...(o.secret ? ['type IpcMainInvokeEvent'] : []), ...(tray ? ['type NativeImage'] : [])];
  const fs = ['existsSync', ...(menusLinux ? ['chmodSync'] : []), ...(ecrit ? ['mkdirSync', 'rmSync'] : []), 'statSync', ...(ecrit ? ['writeFileSync'] : [])];
  const fsPromesses = [...(o.secret ? ['mkdir'] : []), ...(o.secret || fichiers ? ['readFile'] : []), ...(o.secret ? ['writeFile'] : [])];
  const chemins = [...(fichiers ? ['basename'] : []), 'dirname', 'extname', ...(fichiers ? ['isAbsolute'] : []), 'join', 'normalize', 'sep'];
  const discret = f.demarrage?.discret === true;
  const connexions = ["'self'", ...o.origines].join(' ');
  return `// Produit par Humalis depuis ${o.source} : le processus principal de l'application de bureau.
// Il ouvre la fenêtre, pose le menu, sert les pages construites par Vite
// et relaie leurs requêtes vers le serveur (voir LISEZMOI.md).
import { ${electron.join(', ')}, ${types.join(', ')} } from 'electron';
${o.misesAJour ? "import electronUpdater from 'electron-updater';\n" : ''}${o.cles ? "import { ouvrirLesCles } from './cles.js';\n" : ''}${o.secret ? "import { createHash } from 'node:crypto';\n" : ''}import { ${fs.join(', ')} } from 'node:fs';
${fsPromesses.length ? `import { ${fsPromesses.join(', ')} } from 'node:fs/promises';\n` : ''}${ecrit ? "import { homedir } from 'node:os';\n" : ''}import { ${chemins.join(', ')} } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const NOM = ${chaine(o.nom)};
/** Les pages sont servies à cette adresse, propre à l'application : jamais par file://. */
const SCHEMA = 'humalis';
const ORIGINE = \`\${SCHEMA}://application\`;
const ICI = dirname(fileURLToPath(import.meta.url));
/** Les pages construites par Vite (npm run build). */
const SITE = join(ICI, '..', '..', 'dist');

/**
 * L'adresse du serveur : celle écrite à la compilation. HUMALIS_SERVEUR la remplace pendant le développement
 * seulement : une application installée ne se laisse pas rediriger, cookies de session compris, par un
 * programme qui règle son environnement.
 */
const SERVEUR = ((app.isPackaged ? undefined : process.env.HUMALIS_SERVEUR) ?? ${chaine(o.serveur)}).replace(/\\/$/, '');
/** Les adresses que les pages appellent sur le serveur : ce processus les lui transmet. */
const RELAIS = [${o.relais.map(chaine).join(', ')}];

/** La politique de contenu : la page ne charge et n'appelle que ce qui vient d'elle. */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: https:${o.apercu ? ' blob:' : ''}",${o.media || o.reunion ? `\n  "media-src 'self' blob: https:",` : ''}
  "font-src 'self' data:",
  "connect-src ${connexions}${o.reunion ? ' ws: wss: https:' : ''}",${o.vueWeb ? `\n  "frame-src https:",` : ''}
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

// Le protocole se déclare avant que l'application soit prête.
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEMA, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
// Le bac à sable de Chromium, pour toutes les pages.
app.enableSandbox();

const relayee = (chemin: string) => RELAIS.some((r) => chemin === r || chemin.startsWith(\`\${r}/\`));

/**
 * Le relais vers le serveur. Le cookie de session du pack reste ici, dans
 * le magasin de cookies d'Electron : la page ne le voit jamais. Pour un
 * envoi, le jeton CSRF du pack (cookie astratra_csrf) est recopié dans
 * l'en-tête x-csrf-token, comme le fait la page web : le serveur le vérifie.
 */
async function relayer(requete: Request, url: URL): Promise<Response> {
  const entetes = new Headers();
  // x-humalis-envoi : la clé d'un envoi gardé hors ligne ; sans elle, un envoi renvoyé après une coupure
  // était fait deux fois (deux commandes).
  for (const nom of ['accept', 'content-type', 'x-humalis-envoi']) {
    const valeur = requete.headers.get(nom);
    if (valeur) entetes.set(nom, valeur);
  }
  const envoi = requete.method !== 'GET' && requete.method !== 'HEAD';
  if (envoi) {
    const [csrf] = await session.defaultSession.cookies.get({ url: SERVEUR, name: 'astratra_csrf' });
    if (csrf) entetes.set('x-csrf-token', decodeURIComponent(csrf.value));
  }
  try {
    const reponse = await net.fetch(SERVEUR + url.pathname + url.search, {
      method: requete.method,
      headers: entetes,
      body: envoi ? await requete.arrayBuffer() : undefined,
      credentials: 'include',
    });
    const retour = new Headers(reponse.headers);
    // Les cookies du serveur restent dans ce processus.
    retour.delete('set-cookie');
    // net.fetch a déjà décompressé le corps : son ancien encodage et sa longueur ne valent plus.
    retour.delete('content-encoding');
    retour.delete('content-length');
    const sansCorps = [101, 204, 205, 304].includes(reponse.status);
    return new Response(sansCorps ? null : reponse.body, { status: reponse.status, statusText: reponse.statusText, headers: retour });
  } catch {
    console.error(\`Le serveur \${SERVEUR} n'a pas répondu.\${app.isPackaged ? '' : ' Son adresse se règle avec HUMALIS_SERVEUR.'}\`);
    return new Response('', { status: 502 });
  }
}

/** Une page : un fichier de dist/, ou index.html pour l'adresse d'une page (/panier). */
async function servir(requete: Request): Promise<Response> {
  const url = new URL(requete.url);
  if (url.host !== 'application') return new Response('', { status: 404 });
  if (relayee(url.pathname)) return relayer(requete, url);
  let demande: string;
  try {
    demande = normalize(join(SITE, decodeURIComponent(url.pathname)));
  } catch {
    return new Response('', { status: 400 });
  }
  // Rien ne sort du dossier construit.
  const dedans = demande.startsWith(SITE + sep);
  let fichier: string | undefined;
  if (dedans && existsSync(demande) && statSync(demande).isFile()) fichier = demande;
${o.pagesParAdresse ? `  else if (extname(url.pathname) === '') {
    // Une page par adresse : /panier est servi par panier/index.html ; une adresse inconnue, par 404.html.
    const page = demande === SITE ? join(SITE, 'index.html') : join(demande, 'index.html');
    fichier = (demande === SITE || dedans) && existsSync(page) ? page : join(SITE, '404.html');
  }` : "  else if (extname(url.pathname) === '') fichier = join(SITE, 'index.html');"}
  if (!fichier) return new Response('', { status: 404 });
  const reponse = await net.fetch(pathToFileURL(fichier).toString());
  const entetes = new Headers(reponse.headers);
  if (fichier.endsWith('.html')) entetes.set('Content-Security-Policy', CSP);
  return new Response(reponse.body, { status: reponse.status, headers: entetes });
}
${o.secret ? COFFRE : ''}${o.reunion ? CHOIX_ECRAN : ''}${o.misesAJour ? MISES_A_JOUR : ''}${codeFormesPrincipal(f, o.slug)}
/** La fenêtre de l'application (les fenêtres de la barre du système sont à part). */
let fenetrePrincipale: BrowserWindow | undefined;

function creerFenetre(): BrowserWindow {
  const fenetre = new BrowserWindow({
    width: 1024,
    height: 768,
    minWidth: 480,
    minHeight: 360,
    title: NOM,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#141416' : '#ffffff',
    webPreferences: {
      // La page n'a ni Node ni require, et tourne dans le bac à sable.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
${o.pont ? `      // Le pont : ${[o.secret ? 'le coffre (lire et ecrire)' : '', fichiers ? 'le fichier reçu par une forme (recu)' : '', o.cles ? "les clés d'accès (creer et signer)" : ''].filter(Boolean).join(', ')}, dans electron/pont.cts.\n      preload: join(ICI, 'pont.cjs'),\n` : ''}    },
  });
  fenetre.once('ready-to-show', () => fenetre.show());
  fenetre.on('closed', () => {
    if (fenetrePrincipale === fenetre) fenetrePrincipale = undefined;
  });
  void fenetre.loadURL(\`\${ORIGINE}/\`);
  fenetrePrincipale = fenetre;
  return fenetre;
}

/** Montre la fenêtre de l'application : la crée si elle est fermée, la ramène devant sinon. */
function montrerFenetrePrincipale(): BrowserWindow {
  if (process.platform === 'darwin') void app.dock?.show();
  if (!fenetrePrincipale || fenetrePrincipale.isDestroyed()) return creerFenetre();
  if (fenetrePrincipale.isMinimized()) fenetrePrincipale.restore();
  fenetrePrincipale.show();
  fenetrePrincipale.focus();
  return fenetrePrincipale;
}

/**
 * L'adresse appartient-elle à l'application ? Pour une adresse humalis://,
 * URL.origin vaut « null » : on compare donc le protocole et l'hôte.
 */
function dansLApplication(adresse: string): boolean {
  try {
    const url = new URL(adresse);
    return url.protocol === \`\${SCHEMA}:\` && url.host === 'application';
  } catch {
    return false;
  }
}

/** Les seules adresses qu'un lien peut ouvrir hors de l'application : jamais javascript:, data: ni file:. */
function adresseExterne(adresse: string): boolean {
  try {
    return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(adresse).protocol);
  } catch {
    return false;
  }
}

app.on('web-contents-created', (_evenement, contenu) => {
  // La fenêtre reste sur les pages de l'application : un lien externe s'ouvre dans le navigateur (ou le logiciel) de l'ordinateur.
  contenu.on('will-navigate', (evenement, adresse) => {
    if (dansLApplication(adresse)) return;
    evenement.preventDefault();
    if (adresseExterne(adresse)) void shell.openExternal(adresse);
  });
  // Pas de nouvelle fenêtre : un lien https, mailto ou tel s'ouvre dans le système.
  contenu.setWindowOpenHandler(({ url }) => {
    if (adresseExterne(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  contenu.on('will-attach-webview', (evenement) => evenement.preventDefault());
});

/** Le menu, en français. */
function menu(): Menu {
  const mac = process.platform === 'darwin';
  const application: MenuItemConstructorOptions[] = mac
    ? [
        {
          label: NOM,
          submenu: [
            { role: 'about', label: \`À propos de \${NOM}\` },${o.formes.demarrage ? '\n            ...elementsDuDemarrage(),' : ''}
            { type: 'separator' },
            { role: 'services', label: 'Services' },
            { type: 'separator' },
            { role: 'hide', label: \`Masquer \${NOM}\` },
            { role: 'hideOthers', label: 'Masquer les autres' },
            { role: 'unhide', label: 'Tout afficher' },
            { type: 'separator' },
            { role: 'quit', label: \`Quitter \${NOM}\` },
          ],
        },
      ]
    : [{ label: 'Fichier', submenu: [${o.formes.demarrage ? "...elementsDuDemarrage().slice(1), { type: 'separator' }, " : ''}{ role: 'quit', label: 'Quitter' }] }];
  const historique = () => (BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0])?.webContents.navigationHistory;
  const fenetre: MenuItemConstructorOptions[] = mac
    ? [{ role: 'minimize', label: 'Réduire' }, { role: 'zoom', label: 'Agrandir' }, { role: 'close', label: 'Fermer la fenêtre' }, { type: 'separator' }, { role: 'front', label: 'Tout ramener au premier plan' }]
    : [{ role: 'minimize', label: 'Réduire' }, { role: 'close', label: 'Fermer la fenêtre' }];
  return Menu.buildFromTemplate([
    ...application,
    {
      label: 'Édition',
      submenu: [
        { role: 'undo', label: 'Annuler' },
        { role: 'redo', label: 'Rétablir' },
        { type: 'separator' },
        { role: 'cut', label: 'Couper' },
        { role: 'copy', label: 'Copier' },
        { role: 'paste', label: 'Coller' },
        { role: 'selectAll', label: 'Tout sélectionner' },
      ],
    },
    {
      label: 'Présentation',
      submenu: [
        { label: 'Page précédente', accelerator: 'CmdOrCtrl+[', click: () => historique()?.canGoBack() && historique()?.goBack() },
        { label: 'Page suivante', accelerator: 'CmdOrCtrl+]', click: () => historique()?.canGoForward() && historique()?.goForward() },
        { type: 'separator' },
        { role: 'reload', label: 'Recharger' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Taille réelle' },
        { role: 'zoomIn', label: 'Zoom avant' },
        { role: 'zoomOut', label: 'Zoom arrière' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Plein écran' },
      ],
    },
    { label: 'Fenêtre', submenu: fenetre },
  ]);
}

// Une seule instance : la relancer ramène la fenêtre déjà ouverte.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_evenement, argv, dossier) => {
${fichiers ? `    // « Ouvrir avec » ou le menu clic droit pendant que l'application tourne (Windows, Linux) : le fichier vient ici.
    const avecFichier = argv.some((a) => a.startsWith('--humalis-forme=') || (!a.startsWith('-') && formeDuFichier(isAbsolute(a) ? a : join(dossier, a)) !== undefined));
    if (avecFichier) return fichiersDesArguments(argv, dossier);
` : '    void argv;\n    void dossier;\n'}    montrerFenetrePrincipale();
  });

  void app.whenReady().then(() => {
${o.captureAudio || o.captureVideo || o.reunion ? `    // Seules les captures déclarées par le programme accèdent au micro ou à la caméra ; une réunion, aussi à l'écran.
    const permissionMedia = (contenu: Electron.WebContents | null, permission: string, details?: unknown) => {
      if (contenu?.getURL().startsWith(ORIGINE + '/') !== true) return false;
      if (permission === 'display-capture') return ${o.reunion};
      if (permission !== 'media') return false;${o.reunion ? `
      // Une réunion prend le micro et la caméra.
      void details;
      return true;` : `
      // La demande donne mediaTypes ; la vérification, mediaType (« audio » ou « video »).
      const lu = details as { mediaTypes?: string[]; mediaType?: string } | undefined;
      const types = lu?.mediaTypes ?? (lu?.mediaType ? [lu.mediaType] : []);
      return ${o.captureAudio} && (${o.captureVideo} || !types.includes('video'));`}
    };
    session.defaultSession.setPermissionRequestHandler((contenu, permission, repondre, details) => {
      if (!permissionMedia(contenu, permission, details)) return repondre(false);
      if (process.platform !== 'darwin' || permission !== 'media') return repondre(true);
      // Sur Mac, le système demande aussi son accord, une fois.
      void Promise.all([systemPreferences.askForMediaAccess('camera'), systemPreferences.askForMediaAccess('microphone')]).then(([camera, micro]) => repondre(camera || micro));
    });
    session.defaultSession.setPermissionCheckHandler((contenu, permission, _origine, details) => permissionMedia(contenu, permission, details));${o.reunion ? `
    // Partager son écran : la personne choisit ce qu'elle montre (un écran ou une fenêtre), ou renonce.
    // Sur un Mac récent, le système montre son propre choix ; ailleurs, l'application le demande.
    session.defaultSession.setDisplayMediaRequestHandler((_demande, repondre) => {
      void choisirCeQuiEstMontre().then((source) => repondre(source ? { video: source } : {}), () => repondre({}));
    }, { useSystemPicker: true });` : ''}` : `    // Une application sans capture ne demande aucune permission du système.
    session.defaultSession.setPermissionRequestHandler((_contenu, _permission, repondre) => repondre(false));
    session.defaultSession.setPermissionCheckHandler(() => false);`}
    protocol.handle(SCHEMA, servir);
${o.secret ? '    ouvrirCoffre();\n' : ''}${o.cles ? "    // Les clés d'accès : seulement pour la page de l'application.\n    ouvrirLesCles(NOM, (evenement) => dansLApplication(evenement.senderFrame?.url ?? ''));\n" : ''}${fichiers ? '    ecouterLesFormes();\n' : ''}    Menu.setApplicationMenu(menu());
${f.demarrage ? '    preparerDemarrage();\n' : ''}${tray ? '    void poserLesIcones();\n' : ''}${menusLinux ? '    poserLesMenusLinux();\n' : ''}${discret ? `    // « avec discret » : lancée par le démarrage de l'ordinateur, elle attend dans la barre du système, sans fenêtre.
    if (lanceeAuDemarrage() && !${fichiers ? 'process.argv.some((a) => a.startsWith(\'--humalis-forme=\') || formeDuFichier(a) !== undefined)' : 'false'}) {
      if (process.platform === 'darwin') app.dock?.hide();
    } else creerFenetre();
` : '    creerFenetre();\n'}${fichiers ? `    fichiersPrets();
    fichiersDesArguments(process.argv.slice(app.isPackaged ? 0 : 1), process.cwd());
` : ''}${o.misesAJour ? '    verifierLesMisesAJour();\n' : ''}    // Sur Mac, un clic sur l'icône du Dock rouvre la fenêtre.
    app.on('activate', () => {
      if (!fenetrePrincipale || fenetrePrincipale.isDestroyed()) creerFenetre();
    });
  });

  // Sur Mac, l'application reste dans le Dock quand on ferme sa fenêtre${tray ? ' ; ailleurs, dans la barre du système' : ''}.
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin'${tray ? ' && icones.length === 0' : ''}) app.quit();
  });
}
`;
}

/**
 * Les mises à jour automatiques (electron-updater) : seulement pour l'application
 * installée, et seulement si electron-builder a écrit app-update.yml (l'adresse
 * « publish » de package.json). Un échec (pas de réseau, rien de publié) est
 * écrit dans la console, sans gêner l'application.
 */
const MISES_A_JOUR = `
function verifierLesMisesAJour(): void {
  if (!app.isPackaged || !existsSync(join(process.resourcesPath, 'app-update.yml'))) return;
  const { autoUpdater } = electronUpdater;
  // Pas de journal détaillé : un échec tient en une ligne.
  autoUpdater.logger = null;
  autoUpdater.on('error', (erreur) => console.warn(\`Mise à jour impossible : \${erreur.message}\`));
  // La nouvelle version est téléchargée en arrière-plan, puis installée à la fermeture ; une notification le dit.
  autoUpdater.checkForUpdatesAndNotify({ title: \`Mise à jour de \${NOM}\`, body: 'La nouvelle version sera installée à la fermeture.' }).catch(() => {
    // Déjà écrit par l'événement « error ».
  });
}
`;

/** Le choix de ce qu'un partage d'écran montre : jamais le premier écran d'office. */
const CHOIX_ECRAN = `
/** Les écrans, puis les fenêtres ouvertes (huit au plus) : la personne en choisit un, ou annule. */
async function choisirCeQuiEstMontre(): Promise<Electron.DesktopCapturerSource | undefined> {
  const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } });
  const ecrans = sources.filter((s) => s.id.startsWith('screen:'));
  const fenetres = sources.filter((s) => s.id.startsWith('window:') && s.name.trim() !== '').slice(0, 8);
  const choix = [...ecrans, ...fenetres];
  if (choix.length === 0) return undefined;
  const noms = choix.map((s, i) => (i < ecrans.length ? (ecrans.length > 1 ? \`Écran \${i + 1}\` : 'Tout l\\'écran') : s.name.length > 40 ? s.name.slice(0, 39) + '…' : s.name));
  const fenetre = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  const options = { type: 'question' as const, title: NOM, message: 'Que voulez-vous montrer ?', detail: 'Les autres participants verront ce que vous choisissez, jusqu\\'à l\\'arrêt du partage.', buttons: [...noms, 'Annuler'], cancelId: noms.length, defaultId: noms.length };
  const { response } = fenetre ? await dialog.showMessageBox(fenetre, options) : await dialog.showMessageBox(options);
  return choix[response];
}
`;

/** Le coffre (décision D6), dans le processus principal. */
const COFFRE = `
/**
 * Le coffre (« memorisee en secret ») : chaque valeur est chiffrée par
 * safeStorage (le trousseau sur Mac, DPAPI sur Windows, libsecret ou
 * KWallet sur Linux) et rangée dans le dossier de l'application. Sans vrai
 * coffre, rien n'est écrit sur le disque : le secret reste en mémoire tant
 * que l'application est ouverte.
 */
// Les lettres accentuées sont permises : une variable « jeton_accès » donne sa clé telle quelle.
const CLE_PERMISE = /^[\\p{L}\\p{N}_:.-]{1,200}$/u;
const TAILLE_MAXIMALE = 1_000_000;
const enMemoire = new Map<string, string>();
const fichierDuSecret = (cle: string) =>
  join(app.getPath('userData'), 'coffre', \`\${createHash('sha256').update(cle).digest('hex')}.secret\`);

function coffreSur(): boolean {
  if (!safeStorage.isEncryptionAvailable()) return false;
  // Sur Linux sans trousseau, « basic_text » chiffre avec une clé connue de tous : ce n'est pas un coffre.
  return process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text';
}

/** Seule la page de l'application parle au coffre. */
function depuisLaPage(evenement: IpcMainInvokeEvent): boolean {
  return dansLApplication(evenement.senderFrame?.url ?? '');
}

function ouvrirCoffre(): void {
  const sur = coffreSur();
  if (!sur) {
    console.warn(
      "Avertissement : cet ordinateur n'a pas de coffre sûr (safeStorage). Les valeurs « memorisee en secret » restent en mémoire et sont oubliées à la fermeture.",
    );
  }
  ipcMain.handle('humalis:coffre:lire', async (evenement, cle: unknown) => {
    if (!depuisLaPage(evenement) || typeof cle !== 'string' || !CLE_PERMISE.test(cle)) return null;
    if (!sur) return enMemoire.get(cle) ?? null;
    try {
      return safeStorage.decryptString(await readFile(fichierDuSecret(cle)));
    } catch {
      return null;
    }
  });
  ipcMain.handle('humalis:coffre:ecrire', async (evenement, cle: unknown, valeur: unknown) => {
    if (!depuisLaPage(evenement) || typeof cle !== 'string' || !CLE_PERMISE.test(cle)) return false;
    if (typeof valeur !== 'string' || valeur.length > TAILLE_MAXIMALE) return false;
    if (!sur) {
      enMemoire.set(cle, valeur);
      return true;
    }
    await mkdir(dirname(fichierDuSecret(cle)), { recursive: true });
    await writeFile(fichierDuSecret(cle), safeStorage.encryptString(valeur), { mode: 0o600 });
    return true;
  });
}
`;

/** Le pont (preload) : la page ne reçoit que ces fonctions, jamais ipcRenderer. */
const PONT_DEBUT = `// Produit par Humalis : le pont entre la page et le processus principal.
// Il tourne dans le bac à sable : seul require('electron') y est permis.
const { contextBridge, ipcRenderer } = require('electron');
`;

/** Le coffre (« memorisee en secret ») : lire et ecrire. */
const PONT_COFFRE = `
contextBridge.exposeInMainWorld('humalisCoffre', {
  lire: (cle: string): Promise<string | null> => ipcRenderer.invoke('humalis:coffre:lire', cle),
  ecrire: (cle: string, valeur: string): Promise<boolean> => ipcRenderer.invoke('humalis:coffre:ecrire', cle, valeur),
});
`;

/** src/humalis/memoire.ts : celui du web, plus le coffre de l'ordinateur. */
function memoireAvecCoffre(): string {
  const web = MEMOIRE.replace("import { useCallback, useState } from 'react';", "import { useCallback, useEffect, useRef, useState } from 'react';");
  return `${web}
/** Le pont vers le coffre de l'ordinateur, posé par electron/pont.cts. */
declare global {
  interface Window {
    humalisCoffre?: {
      lire(cle: string): Promise<string | null>;
      ecrire(cle: string, valeur: string): Promise<boolean>;
    };
  }
}

/**
 * Une variable « memorisee en secret » : gardée chiffrée dans le coffre de
 * l'ordinateur (le trousseau sur Mac), par le processus principal. Elle
 * commence à sa valeur de départ, prend celle du coffre dès qu'elle est
 * lue, et chaque changement y est gardé ensuite.
 */
export function useMemoriseSecret<T>(cle: string, initiale: T): [T, (valeur: T) => void] {
  const [valeur, setValeurLue] = useState<T>(initiale);
  const lue = useRef(false);
  // Une valeur changée avant que le coffre ait répondu l'emporte sur celle qui était gardée.
  const changee = useRef(false);
  const derniere = useRef(valeur);
  derniere.current = valeur;
  const setValeur = useCallback(
    (nouvelle: T) => {
      changee.current = true;
      derniere.current = nouvelle;
      // L'écriture part tout de suite ; avant que le coffre ait répondu, sa réponse l'enverra.
      if (lue.current) {
        window.humalisCoffre?.ecrire(cle, JSON.stringify(nouvelle)).catch(() => {
          // Le coffre refuse : la valeur reste en mémoire.
        });
      }
      setValeurLue(nouvelle);
    },
    [cle],
  );

  useEffect(() => {
    let active = true;
    window.humalisCoffre
      ?.lire(cle)
      .then((gardee) => {
        if (active && gardee !== null && !changee.current) setValeurLue(JSON.parse(gardee) as T);
      })
      .catch(() => {
        // Rien de gardé, ou illisible : la valeur de départ reste.
      })
      .finally(() => {
        if (!active) return;
        lue.current = true;
        if (changee.current) {
          window.humalisCoffre?.ecrire(cle, JSON.stringify(derniere.current)).catch(() => {
            // Le coffre refuse : la valeur reste en mémoire.
          });
        }
      });
    return () => {
      active = false;
    };
  }, [cle]);

  return [valeur, setValeur];
}
`;
}

function lisezmoi(options: OptionsDesktop, slug: string, misesAJour?: string, explicite = false): string {
  return `# ${options.nom}

Application de bureau (Electron) produite par Humalis depuis
\`${options.source}\`. Les pages sont celles de la cible web, ouvertes dans
une fenêtre.

\`\`\`sh
npm install
npm start         # vérifie les types, construit, puis ouvre l'application
npm run paquet    # construit l'application installable dans paquets/
npm run dev       # les pages seules, dans le navigateur (http://localhost:5173)
\`\`\`

npm 11 n'exécute plus les scripts d'installation sans accord : si \`npm start\`
dit qu'Electron n'est pas installé, lancez une fois
\`node node_modules/electron/install.js\`.

Sur Mac, \`npm run paquet\` donne \`paquets/mac-arm64/${options.nom}.app\` (ou
\`paquets/mac/\` sur un Mac Intel) et un \`.dmg\`. Le paquet n'est pas signé :
la signature Apple demande un compte développeur. Avec \`npm start\`, le
premier menu de la barre du Mac s'appelle « Electron » ; l'application
construite porte son vrai nom.

\`npm run paquet:mac\` ne construit que le \`.dmg\` (et le \`.zip\` des mises à
jour) ; \`npm run paquet:windows\` construit l'installateur Windows (\`.exe\`, pour
les PC x64), aussi depuis un Mac. Sans certificat, Windows prévient au premier
lancement que l'éditeur est inconnu.

## Les mises à jour automatiques

${misesAJour ? `L'application installée cherche une nouvelle version au lancement, à
l'adresse \`${misesAJour}\` (${explicite ? 'celle de « mises a jour depuis »' : "le dossier \`mises-a-jour/\` de l'adresse du bloc\n« site »"}). Pour publier une version :

1. augmente \`version\` dans \`package.json\` (par exemple 1.0.1) ;
2. lance \`npm run paquet\` ;
3. dépose le contenu de \`paquets/\` (le \`.dmg\`, le \`.zip\`, le \`.exe\` et les
   fichiers \`latest*.yml\`) à cette adresse.

La nouvelle version est téléchargée en arrière-plan et installée à la fermeture.
Sur Mac, la mise à jour automatique demande une application signée par Apple ;
sur Windows, elle marche sans signature.

Une application qui ne se met pas à jour garde son moteur d'origine, et ses
failles avec : publie une version quand Electron en publie une.` : `Sans adresse, l'application ne cherche pas de mise à jour : elle garde son
moteur d'origine, et ses failles avec. Écris en haut du fichier :

    mises a jour depuis "https://telechargements.exemple.fr/${slug}"

L'application installée cherchera ses nouvelles versions à cette adresse
(https seulement). Avec \`adresse "https://…"\` dans un bloc « site », elle les
cherche dans le dossier \`mises-a-jour/\` de cette adresse.`}

## Le serveur

Les pages appellent \`/api/…\` et \`/auth/…\` ; le processus principal
(\`electron/principal.ts\`) transmet ces requêtes au serveur Humalis.
Son adresse : celle écrite à la compilation (\`--serveur\`), sinon
\`http://localhost:3000\`. Pendant le développement (\`npm start\`), la variable
\`HUMALIS_SERVEUR\` la remplace ; l'application installée l'ignore, pour qu'aucun
programme ne puisse la rediriger vers un autre serveur.

\`\`\`sh
HUMALIS_SERVEUR=https://mon-serveur.cd npm start
\`\`\`

Le cookie de session du serveur reste dans le processus principal : la
page ne le voit jamais.

## La sécurité

La page n'a ni Node ni \`require\` (\`contextIsolation\`, \`sandbox\`), elle
est servie par le protocole \`humalis://\` (jamais \`file://\`), avec une
politique de contenu stricte. La navigation vers un autre site, les
nouvelles fenêtres et les permissions inutilisées sont refusées. Si le programme enregistre un média, l'accès au micro et à la caméra nécessaires est demandé au système.
Le paquet active les fusibles d'Electron (clé \`build.electronFuses\` de
\`package.json\`). L'identifiant \`com.humalis.${slug}\` est à remplacer par
le tien avant de distribuer l'application.

Ce dossier est réécrit à chaque compilation Humalis. Pour le reprendre à
la main, supprimez le fichier \`${MARQUE}\` : Humalis refusera alors de
l'écraser.
`;
}
