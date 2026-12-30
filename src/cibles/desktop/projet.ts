import { NOMBRE_ICONE_PRINCIPAL, PONT_ICONE, utiliseNombreIcone } from '../commun/nombre-icone.js';
import { enCommentaire } from '../commun/commentaire.js';
import { avecTon } from '../commun/ton.js';
import { adresseDesMisesAJour } from '../commun/mises-a-jour.js';
import type { Application, Etat } from '../../ri/types.js';
import { POLITIQUE_RELAIS, vuesDocument } from '../commun/vue-document.js';
import type { InfoMedia } from '../../ri/medias.js';
import { simplifier } from '../../analyse/elements.js';
import { chaine } from '../web/noms.js';
import { adressesDeRequetes, MARQUE, VERSIONS } from '../web/projet.js';
import { genererProjetMoteur, MARQUE_MOTEUR } from '../moteur/projet.js';
import type { ModuleLu } from '../web/modules.js';
import { utiliseReunion } from '../moteur/temps-reel.js';
import { formesDuBureau, applicationAvecFormes, brancherLesCouches, associationsDeFichiers, scriptNsis, codeFormesPrincipal, lisezmoiFormes, PONT_FORMES, type FormesBureau } from './formes.js';
import { CHEMIN_RELAIS_ERREURS, captureClient, codeCaptureNavigateur, codeCaptureNode, estRelayee } from '../capture-erreurs.js';
import { CLES_MAC_SWIFT, CLES_PRINCIPAL_TS, CLES_WINDOWS_PS1, CONSTRUIRE_NATIF_MJS, LISEZMOI_CLES, PONT_CLES } from './cles.js';
import type { TableModelesIa } from '../commun/ia-appareil.js';
import { transcritAvecWhisper } from '../moteur/parole.js';

export interface OptionsDesktop {
  /** Le nom du projet, tiré du fichier Humalis (« boutique »). */
  nom: string;
  /** Le fichier Humalis d'origine, cité dans le LISEZMOI. */
  source: string;
  /** Le contenu de chaque fichier de « utiliser style "…" », lu par la commande. */
  fichiersStyle?: Map<string, string>;
  /** Pour chaque « utiliser module … depuis "chemin" » : le fichier JavaScript lu par la commande. */
  modules?: Map<string, ModuleLu>;
  /** Les fichiers de police du thème, lus par la commande, en base 64. */
  polices?: Map<string, string>;
  /** Les fichiers locaux du programme (images), lus par la commande : leur taille et leurs dimensions. */
  medias?: Map<string, InfoMedia>;
  /** Le logo et l'image de partage du bloc « site », en base 64. */
  images?: Map<string, string>;
  /** L'adresse du serveur écrite dans l'application (« --serveur »), sinon http://localhost:3000. */
  serveur?: string;
  /** Option « --mesurer » : active le bandeau et les compteurs partout sans toucher au fichier. */
  mesurer?: boolean;
  /** Les fichiers de données lus par les pages (« lire tableau "ventes.csv" »), recopiés dans l'application. */
  donneesTableaux?: ReadonlyMap<string, Buffer>;
  /** Les extensions de DuckDB-WASM (icu, parquet, json), quand la commande les a : l'application calcule avec DuckDB. */
  extensionsDuckdb?: ReadonlyMap<string, Buffer>;
  /** Réglages des modèles IA sur l'appareil (humalis.modeles.json). */
  modelesIa?: TableModelesIa;
  /** whisper.cpp en WebAssembly (« transcrire »), lu et vérifié par la commande. */
  whisperWeb?: Map<string, Buffer>;
  /** OpenCV 5.1.0 en WebAssembly (vision S7), lu et vérifié par la commande. */
  visionWeb?: Map<string, Buffer>;
  /** HiGHS 1.16.0 WebAssembly (optimisation O5), vérifié par SHA-256. */
  highsWeb?: ReadonlyMap<string, Buffer>;
  /** or-tools-wasm 2.2.1 (option locale HUMALIS_ORTOOLS_WASM, optimisation O5). */
  ortoolsWasm?: ReadonlyMap<string, Buffer>;
  /** Fichiers modèles .lp / .mps littéraux employés par « resoudre fichier modele "…" ». */
  fichiersModelesOptim?: ReadonlyMap<string, Buffer>;
  /** SymEngine 0.15.0 WebAssembly (calcul symbolique Y6), vérifié par SHA-256. */
  symboliqueWeb?: ReadonlyMap<string, Buffer>;
}

/**
 * Versions épinglées : celles de la cible web pour les pages, Electron et
 * electron-builder publiés avant le 15 octobre 2026.
 */
export const VERSIONS_DESKTOP = {
  electron: '44.12.1',
  electronBuilder: '26.18.1',
  /** Les mises à jour automatiques : la version publiée avec electron-builder 26.18.1 (même builder-util-runtime). */
  electronUpdater: '6.8.12',
};

/** Le fichier qui marque un dossier produit par Humalis (le même que le web). */
export const MARQUE_DESKTOP = MARQUE;

/** L'adresse du serveur quand ni --serveur ni HUMALIS_SERVEUR ne la donnent (la même que le web). */
export const SERVEUR_PAR_DEFAUT = 'http://localhost:3000';

/**
 * Les fichiers d'un projet Electron : les pages du web, telles quelles
 *, et le processus principal qui les ouvre dans une fenêtre.
 */
export function genererProjetDesktop(application: Application, options: OptionsDesktop): Map<string, string> {
  return avecTon(application.site?.ton, application, options, produireProjetDesktop);
}

function produireProjetDesktop(application: Application, options: OptionsDesktop): Map<string, string> {
  // Les formes spéciales (barre du système, fichiers ouverts, démarrage, menu clic droit) : des pages de plus pour le moteur.
  const formes = formesDuBureau(application);
  const avecFormes = applicationAvecFormes(application, formes);
  const web = genererProjetMoteur(avecFormes.application, { nom: options.nom, source: options.source, ...(options.fichiersStyle ? { fichiersStyle: options.fichiersStyle } : {}), ...(options.polices ? { polices: options.polices } : {}), ...(options.medias ? { medias: options.medias } : {}), ...(options.images ? { images: options.images } : {}), ...(avecFormes.donnees.size > 0 ? { donnees: avecFormes.donnees } : {}), ...(options.modules?.size ? { externes: options.modules } : {}), ...(options.mesurer ? { mesurer: true } : {}), ...(options.donneesTableaux?.size ? { donneesTableaux: options.donneesTableaux } : {}), ...(options.extensionsDuckdb?.size ? { extensionsDuckdb: options.extensionsDuckdb } : {}), ...(options.modelesIa ? { modelesIa: options.modelesIa } : {}), ...(options.whisperWeb ? { whisperWeb: options.whisperWeb } : {}), ...(options.visionWeb ? { visionWeb: options.visionWeb } : {}), ...(options.highsWeb ? { highsWeb: options.highsWeb } : {}), ...(options.ortoolsWasm ? { ortoolsWasm: options.ortoolsWasm } : {}), ...(options.fichiersModelesOptim ? { fichiersModelesOptim: options.fichiersModelesOptim } : {}), ...(options.symboliqueWeb ? { symboliqueWeb: options.symboliqueWeb } : {}), adresse: 'http://localhost' });
  const fichiers = new Map<string, string>();
  // Les pages du moteur : une page HTML par adresse, son script, ses outils. Les en-têtes de l'hébergeur
  // (public/_headers) n'ont pas de sens dans l'application : sa politique de contenu est posée par le processus principal.
  for (const [chemin, contenu] of web) if (!['package.json', '.gitignore', 'LISEZMOI.md', MARQUE_MOTEUR, 'public/_headers'].includes(chemin)) fichiers.set(chemin, contenu);
  fichiers.set(MARQUE, web.get(MARQUE_MOTEUR) ?? '');
  brancherLesCouches(fichiers, formes);


  const etats: Etat[] = [...application.partages, ...application.ecrans.flatMap((e) => e.etat), ...application.composants.flatMap((c) => c.etat)];
  const secret = etats.some((e) => e.memorisee && e.secret);
  // « memorisee en secret », refusé sur le web, est gardé dans le coffre de l'ordinateur.
  // Les clés d'accès : Touch ID (Secure Enclave) sur Mac, Windows Hello sur Windows, par le processus principal (cles.ts).
  const cles = /"quoi":"(connexionCle|ajoutCle)"|"type":"signatureDefi"/.test(JSON.stringify([application.ecrans, application.composants]));
  if (cles) {
    fichiers.set('electron/cles.ts', CLES_PRINCIPAL_TS);
    fichiers.set('electron/natif/cles-mac.swift', CLES_MAC_SWIFT);
    fichiers.set('electron/natif/cles-windows.ps1', CLES_WINDOWS_PS1);
    fichiers.set('electron/natif/construire.mjs', CONSTRUIRE_NATIF_MJS);
  }
  // Le pont (preload) : le coffre, le fichier reçu par une forme, les clés d'accès.
  const icone = utiliseNombreIcone(application);
  const pont = secret || formes.actions.length > 0 || cles || icone;
  if (pont) fichiers.set('electron/pont.cts', PONT_DEBUT + (secret ? PONT_COFFRE : '') + (formes.actions.length > 0 ? PONT_FORMES : '') + (cles ? PONT_CLES : '') + (icone ? PONT_ICONE : ''));

  const slug = simplifier(options.nom).replace(/_/g, '-') || 'application-humalis';
  const { relais, origines } = adressesDuServeur(application);
  const domainesCles = [...new Set(
    [options.serveur, application.site?.adresse, ...application.sources.map((s) => s.adresse)]
      .map((u) => {
        if (!u || !/^https:\/\//i.test(u)) return '';
        try { return new URL(u).hostname.toLowerCase(); } catch { return ''; }
      })
      .filter(Boolean),
  )];
  const misesAJour = adresseDesMisesAJour(application);
  const actionsMedias = JSON.stringify([application.ecrans, application.composants]);
  const captureAudio = /"type":"enregistrerAudio"|"type":"enregistrerVideo"|"type":"voix","operation":"parler"/.test(actionsMedias);
  const captureVideo = /"type":"enregistrerVideo"/.test(actionsMedias);
  fichiers.set('package.json', packageJson(slug, options, misesAJour, formes, application.site?.adresse, captureAudio, captureVideo, utiliseReunion(application), cles, application.site?.version));
  const menusWindows = scriptNsis(formes, slug);
  if (menusWindows) fichiers.set('build/menus.nsh', menusWindows);
  // Les bibliothèques des éléments d'écran (icônes, code QR, carte) : Vite les emballe.
  const extras = (JSON.parse(web.get('package.json')!).dependencies ?? {}) as Record<string, string>;
  // Les types de ces bibliothèques (ceux de Leaflet).
  const types = Object.fromEntries(
    Object.entries((JSON.parse(web.get('package.json')!).devDependencies ?? {}) as Record<string, string>).filter(([nom]) => nom.startsWith('@types/')),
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
      icone,
      pont,
      cles,
      domainesCles,
      formes,
      slug,
      misesAJour: misesAJour !== undefined,
      ...mediasDuProgramme(application),
      // DuckDB-WASM, Whisper et optimisation HiGHS/OR-Tools WASM : 'wasm-unsafe-eval' (WebAssembly).
      webAssembly: ((options.extensionsDuckdb?.size ?? 0) > 0 && web.has('src/humalis/tableaux.js')) || transcritAvecWhisper(application, options.modelesIa) || web.has('src/humalis/optim.js'),
      captureAudio,
      captureVideo,
      ...(transcritAvecWhisper(application, options.modelesIa) ? { isolation: true } : {}),
    }),
  );
  if (application.formes?.erreurArrive) {
    // Un rapport qui porte un secret part vers le serveur Humalis, à la même adresse que le reste de l'application.
    const capture = captureClient(application.formes);
    const serveur = `((app.isPackaged ? undefined : process.env.HUMALIS_SERVEUR) ?? ${JSON.stringify((options.serveur ?? SERVEUR_PAR_DEFAUT).replace(/\/$/, ''))}).replace(/\\/$/, '')`;
    const version = application.site?.version ?? '1.0.0';
    const code = codeCaptureNode(capture, version, serveur);
    fichiers.set('electron/capture-erreurs.ts', capture.relais ? code.replace('// @ts-nocheck\n', "// @ts-nocheck\nimport { app } from 'electron';\n") : code);
    // Les fenêtres ont la capture des pages, qui dit « bureau » au lieu de « web ».
    fichiers.set('public/humalis/capture-erreurs.js', codeCaptureNavigateur(capture, version, "(window.humalisServeur ?? '')", 'bureau'));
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
 * Ce que le relais transmet au serveur : /api et /auth, plus
 * les adresses relatives des « envoyer requete » d'un programme sans
 * serveur. Une adresse absolue (https://…) n'est pas relayée : son origine
 * est permise dans la politique de contenu.
 */
/** Une page ouvre une conversation en direct avec cette source. */
const parleA = (application: Application, source: string): boolean => JSON.stringify([application.ecrans, application.composants]).includes(`"type":"voix","operation":"parler","source":${JSON.stringify(source)}`);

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
      // « parler en direct » : la même adresse, en WebSocket.
      const direct = origine.replace(/^http/, 'ws');
      if (parleA(application, source.nom) && !origines.includes(direct)) origines.push(direct);
    } else {
      const chemin = `/${source.adresse.replace(/^\/+/, '')}`.replace(/\/+$/, '');
      if (chemin !== '' && !relais.some((r) => chemin === r || chemin.startsWith(`${r}/`))) relais.push(chemin);
    }
  }
  // La capture des erreurs envoie ses rapports depuis les fenêtres : la politique de contenu doit le permettre.
  for (const r of application.formes?.erreurArrive?.capture.requetes ?? []) {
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

function packageJson(slug: string, options: OptionsDesktop, misesAJour?: string, formes?: FormesBureau, adresseSite?: string, captureAudio = false, captureVideo = false, reunion = false, cles = false, version = '1.0.0'): string {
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
          build: natif + 'tsc -p tsconfig.electron.json && vite build',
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
        // principal n'utilise qu'Electron et Node.
        devDependencies: { electron: VERSIONS_DESKTOP.electron, 'electron-builder': VERSIONS_DESKTOP.electronBuilder, typescript: VERSIONS.typescript, vite: VERSIONS.vite },
        // electron-builder tire encore tar 7 (extraction d'archives : liens qui sortent du dossier, en-têtes PAX forgés)
        // et minimatch 9 et 10 (motifs qui explosent) : des versions sans faille connue, l'empaquetage vérifié avec elles.
        overrides: { tar: '^8.1.2', 'minimatch@>=7.0.0 <11.0.8': '^11.0.10', 'semver@>=7.0.0 <7.8.6': '^7.8.6' },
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
          // Les fusibles d'Electron : l'application installée ne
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
  /** « afficher … sur l'icone ». */
  icone: boolean;
  /** Le preload electron/pont.cts : le coffre, le fichier reçu par une forme, les clés d'accès. */
  pont: boolean;
  /** Les clés d'accès (electron/cles.ts). */
  cles: boolean;
  /** Les noms d'hôtes HTTPS autorisés pour les clés d'accès de l'application. */
  domainesCles: string[];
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
  /** « vue document … avec scripts » : la page relais humalis/apercu.html et sa politique. */
  relaisDocument: boolean;
  /** Les tableaux de données des pages calculent avec DuckDB-WASM : 'wasm-unsafe-eval' (WebAssembly, rien d'autre). */
  webAssembly: boolean;
  captureAudio: boolean;
  captureVideo: boolean;
  /** « transcrire » avec whisper.cpp (WebAssembly à plusieurs fils) : les pages sont isolées (COOP et COEP). */
  isolation?: boolean;
}

/** Ce que la politique de contenu doit laisser passer en plus, d'après ce que les pages emploient. */
function mediasDuProgramme(application: Application): { apercu: boolean; media: boolean; reunion: boolean; vueWeb: boolean; relaisDocument: boolean } {
  const code = JSON.stringify([...application.ecrans, ...application.composants].map((e) => e.vue));
  return { apercu: /"familles":\[[^]*?"apercu":true\}/.test(code), media: /"genre":"(audio|video)"/.test(code), reunion: utiliseReunion(application), vueWeb: /"genre":"vueWeb"/.test(code), relaisDocument: vuesDocument(application).scripts };
}

/** Le processus principal : la fenêtre, le menu, le protocole, le relais et, s'il le faut, le coffre. */
function principal(o: OptionsPrincipal): string {
  const f = o.formes;
  const tray = f.trays.length > 0 || f.demarrage !== undefined;
  const fichiers = f.actions.length > 0;
  const menusLinux = f.actions.some((a) => a.sorte === 'menu');
  const ecrit = f.demarrage !== undefined || menusLinux;
  const electron = ['app', 'BrowserWindow', ...(o.reunion ? ['desktopCapturer', 'dialog'] : []), ...(o.reunion || o.captureAudio || o.captureVideo ? ['systemPreferences'] : []), ...(o.secret || fichiers || o.icone ? ['ipcMain'] : []), 'Menu', ...(tray || o.icone ? ['nativeImage'] : []), 'nativeTheme', 'net', 'protocol', ...(o.secret ? ['safeStorage'] : []), ...(tray ? ['screen'] : []), 'session', 'shell', ...(tray ? ['Tray'] : [])];
  const types = ['type MenuItemConstructorOptions', ...(o.secret ? ['type IpcMainInvokeEvent'] : []), ...(tray ? ['type NativeImage'] : [])];
  const fs = ['existsSync', ...(menusLinux ? ['chmodSync'] : []), ...(ecrit ? ['mkdirSync', 'rmSync'] : []), 'statSync', ...(ecrit ? ['writeFileSync'] : [])];
  const fsPromesses = [...(o.secret ? ['mkdir'] : []), ...(o.secret || fichiers ? ['readFile'] : []), ...(o.secret ? ['writeFile'] : [])];
  const chemins = [...(fichiers ? ['basename'] : []), 'dirname', 'extname', ...(fichiers ? ['isAbsolute'] : []), 'join', 'normalize', 'sep'];
  const discret = f.demarrage?.discret === true;
  const connexions = ["'self'", ...o.origines].join(' ');
  return `// Produit par Humalis depuis ${enCommentaire(o.source)} : le processus principal de l'application de bureau.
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
  "script-src 'self'${o.webAssembly ? " 'wasm-unsafe-eval'" : ''}",
  "style-src 'self'",
  "img-src 'self' data: https:${o.apercu ? ' blob:' : ''}",${o.media || o.reunion ? `\n  "media-src 'self' blob: https:",` : ''}
  "font-src 'self' data:",
  "connect-src ${connexions}${o.reunion ? ' ws: wss: https:' : ''}",${o.vueWeb ? `\n  "frame-src https:",` : ''}
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');
${o.relaisDocument ? `/** La page relais d'une « vue document … avec scripts » : les scripts écrits dans le document, rien d'autre. */
const CSP_APERCU = ${JSON.stringify(POLITIQUE_RELAIS)};
` : ''}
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
  const origine = requete.headers.get('origin');
  const provenance = requete.headers.get('referer');
  const site = requete.headers.get('sec-fetch-site');
  // Seules les pages de l'application (jamais un sous-cadre « vue web » ni « vue document » sans origine) accèdent au relais.
  const autorisee =
    (site === null || site === 'same-origin') &&
    (origine === null || origine === ORIGINE) &&
    (provenance === null || (provenance.startsWith(\`\${ORIGINE}/\`) && !provenance.startsWith(\`\${ORIGINE}/humalis/apercu.html\`)));
  if (!autorisee) return new Response('', { status: 403 });
  const entetes = new Headers();
  // x-humalis-envoi : la clé d'un envoi gardé hors ligne ; sans elle, un envoi renvoyé après une coupure
  // était fait deux fois (deux commandes).
  for (const nom of ['accept', 'content-type', 'x-humalis-envoi']) {
    const valeur = requete.headers.get(nom);
    if (valeur) entetes.set(nom, valeur);
  }
  const envoi = requete.method !== 'GET' && requete.method !== 'HEAD';
  const jetonCsrf = async () => {
    for (const c of await session.defaultSession.cookies.get({ url: SERVEUR, name: 'astratra_csrf' })) {
      try {
        const v = decodeURIComponent(c.value);
        if (v && /^[\\x20-\\x7e]+$/.test(v)) return c.value;
      } catch {
        // Un cookie mal encodé (posé par un sous-domaine voisin) est ignoré.
      }
    }
    return undefined;
  };
  const jeton = envoi ? await jetonCsrf() : undefined;
  if (jeton) entetes.set('x-csrf-token', decodeURIComponent(jeton));
  try {
    const corps = envoi ? await requete.arrayBuffer() : undefined;
    const lancer = () => net.fetch(SERVEUR + url.pathname + url.search, { method: requete.method, headers: entetes, body: corps, credentials: 'include' });
    let reponse = await lancer();
    // Le premier envoi part sans jeton CSRF : le serveur le refuse en donnant ce jeton, et l'envoi repart une seule fois avec lui.
    if (envoi && !jeton && reponse.status === 403) {
      const donne = await jetonCsrf();
      if (donne) {
        entetes.set('x-csrf-token', decodeURIComponent(donne));
        reponse = await lancer();
      }
    }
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
  else if (extname(url.pathname) === '') {
    // Une page par adresse : /panier est servi par panier/index.html ; une adresse inconnue, par 404.html.
    const page = demande === SITE ? join(SITE, 'index.html') : join(demande, 'index.html');
    fichier = (demande === SITE || dedans) && existsSync(page) ? page : join(SITE, '404.html');
  }
  if (!fichier) return new Response('', { status: 404 });
  const reponse = await net.fetch(pathToFileURL(fichier).toString());
  const entetes = new Headers(reponse.headers);
${o.relaisDocument ? "  if (fichier.endsWith(join('humalis', 'apercu.html'))) entetes.set('Content-Security-Policy', CSP_APERCU);\n  else " : '  '}if (fichier.endsWith('.html')) entetes.set('Content-Security-Policy', CSP);${o.isolation ? `
  // whisper.cpp (WebAssembly à plusieurs fils) : la page est isolée, comme le fichier _headers du site.
  entetes.set('Cross-Origin-Opener-Policy', 'same-origin');
  entetes.set('Cross-Origin-Embedder-Policy', 'credentialless');` : ''}
  return new Response(reponse.body, { status: reponse.status, headers: entetes });
}
${o.secret ? COFFRE : ''}${o.icone ? NOMBRE_ICONE_PRINCIPAL : ''}${o.reunion ? CHOIX_ECRAN : ''}${o.misesAJour ? MISES_A_JOUR : ''}${codeFormesPrincipal(f, o.slug)}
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
${o.pont ? `      // Le pont : ${[o.secret ? 'le coffre (lire et ecrire)' : '', fichiers ? 'le fichier reçu par une forme (recu)' : '', o.cles ? "les clés d'accès (creer et signer)" : '', o.icone ? "le nombre de l'icône" : ''].filter(Boolean).join(', ')}, dans electron/pont.cts.\n      preload: join(ICI, 'pont.cjs'),\n` : ''}    },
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

/**
 * Les seules adresses qu'un lien peut ouvrir hors de l'application : jamais javascript:, data:, file:,
 * ni userinfo (@), caractères bidi/contrôles, guillemets/espaces, ni mailto:?attach= ou tel: piégé.
 */
const CHAMPS_COURRIEL = new Set(['to', 'cc', 'bcc', 'subject', 'body']);
function adresseExterne(adresse: string): string | null {
  if (!adresse || adresse.length > 4096) return null;
  if (/[\\u0000-\\u001f\\u007f-\\u009f\\u200b\\u200e\\u200f\\u2028-\\u202e\\u2066-\\u2069\\ufeff]/.test(adresse)) return null;
  let url: URL;
  try {
    url = new URL(adresse);
  } catch {
    return null;
  }
  let sure: string;
  switch (url.protocol) {
    case 'https:':
    case 'http:':
      if (!url.hostname || url.username || url.password) return null;
      sure = url.href;
      break;
    case 'mailto:': {
      const brut = url.search.replace(/^\\?/, '');
      if (brut) {
        for (const morceau of brut.split(/[&;]/)) {
          if (!morceau) continue;
          let champ: string;
          try {
            champ = decodeURIComponent(morceau.split('=')[0] ?? '').trim().toLowerCase();
          } catch {
            return null;
          }
          if (!CHAMPS_COURRIEL.has(champ)) return null;
        }
      }
      sure = url.href;
      break;
    }
    case 'tel:': {
      if (url.search || url.hash) return null;
      let numero: string;
      try {
        numero = decodeURIComponent(url.pathname).replace(/\\s+/g, '');
      } catch {
        return null;
      }
      if (!/^\\+?[0-9][0-9\\-.()]{0,31}$/.test(numero)) return null;
      sure = 'tel:' + numero;
      break;
    }
    default:
      return null;
  }
  if (/[\\x00-\\x20"\\x7f]/.test(sure)) return null;
  return sure;
}

app.on('web-contents-created', (_evenement, contenu) => {
  // La fenêtre reste sur les pages de l'application : un lien externe s'ouvre dans le navigateur (ou le logiciel) de l'ordinateur.
  contenu.on('will-navigate', (evenement, adresse) => {
    if (dansLApplication(adresse)) return;
    evenement.preventDefault();
    const sure = adresseExterne(adresse);
    if (sure) void shell.openExternal(sure);
  });
  // Tout sous-cadre (vue web, vue document et cadres imbriqués) ne navigue jamais vers http:, file:, ni les routes du serveur.
  contenu.on('will-frame-navigate', (details) => {
    if (details.isMainFrame) return;
    const adresse = details.url;
    if (adresse === 'about:blank' || adresse === 'about:srcdoc') return;
    if (adresse === \`\${ORIGINE}/humalis/apercu.html\` && details.frame?.parent === contenu.mainFrame) return;
    try {
      if (new URL(adresse).protocol === 'https:') return;
    } catch {
      // Adresse invalide : refusée ci-dessous.
    }
    details.preventDefault();
  });
  // Pas de nouvelle fenêtre : un lien https, mailto ou tel issu de l'application s'ouvre dans le système ;
  // un cadre externe (« vue web » ou « vue document ») ne peut pas ouvrir d'application ni d'onglet.
  contenu.setWindowOpenHandler(({ url, referrer }) => {
    const deLApplication = referrer?.url?.startsWith(\`\${ORIGINE}/\`) && !referrer.url.startsWith(\`\${ORIGINE}/humalis/apercu.html\`);
    const sure = deLApplication ? adresseExterne(url) : null;
    if (sure) void shell.openExternal(sure);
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
      void Promise.all([${o.captureVideo || o.reunion ? "systemPreferences.askForMediaAccess('camera')" : 'false'}, systemPreferences.askForMediaAccess('microphone')]).then(([camera, micro]) => repondre(camera || micro));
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
${o.secret ? '    ouvrirCoffre();\n' : ''}${o.icone ? '    ecouterLeNombreDeLIcone();\n' : ''}${o.cles ? `    // Les clés d'accès : seulement pour la page de l'application.\n    ouvrirLesCles(NOM, (evenement) => dansLApplication(evenement.senderFrame?.url ?? '')${o.domainesCles.length > 0 ? `, [${o.domainesCles.map(chaine).join(', ')}, new URL(SERVEUR).hostname]` : ''});\n` : ''}${fichiers ? '    ecouterLesFormes();\n' : ''}    Menu.setApplicationMenu(menu());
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

/** Le coffre, dans le processus principal. */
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
