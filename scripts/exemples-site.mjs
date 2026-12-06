// Écrit, dans la page Exemples du site (site-public/pages/exemples.humalis), la section des
// applications complètes, puis celle d'un jeu, d'un programme, d'une carte et d'un robot (AU_DELA) :
// le code de chaque fichier de exemples/applications/ (ou de exemples/ pour AU_DELA), recopié tel quel,
// avec son titre, sa description et les cibles où il marche. Les fichiers restent la seule source :
// on les modifie, puis on relance
//   npm run site:exemples
// tests/exemples-site.test.ts compile chaque application, sur chaque cible annoncée, et vérifie que
// la page est à jour. Avec --verifier, rien n'est écrit.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
const PAGE = 'site-public/pages/exemples.humalis';
const DEBUT = '    # --- Les applications complètes : écrit par scripts/exemples-site.mjs, ne pas modifier à la main. ---';
const FIN = '    # --- Fin des applications complètes. ---';

/** Les cibles, avec leur nom affiché. */
export const NOMS_CIBLES = {
  web: ['Web', 'Web'],
  desktop: ['Linux', 'Linux'],
  apple: ['iPhone, iPad, Mac', 'iPhone, iPad, Mac'],
  android: ['Android', 'Android'],
  windows: ['Windows', 'Windows'],
  programme: ['Ligne de commande', 'Command line'],
  c: ['Code machine', 'Machine code'],
  wasm: ['WebAssembly', 'WebAssembly'],
  carte: ['ESP32-S3', 'ESP32-S3'],
  ros2: ['ROS 2', 'ROS 2'],
};

/** Chaque application : son fichier, ce qu'elle montre, et les cibles où elle se construit. */
export const APPLICATIONS = [
  {
    fichier: 'support',
    titre: ['Un support client en direct', 'Live customer support'],
    texte: ['Les clients écrivent aux agents, voient qui est en ligne et passent un appel vidéo.', 'Customers write to agents, see who is online and start a video call.'],
    themes: [['Discussion', 'Chat'], ['Appel vidéo', 'Video call'], ['Présence', 'Presence']],
    cibles: ['web', 'desktop', 'apple', 'android', 'windows'],
  },
  {
    fichier: 'classe',
    titre: ['Une classe en ligne', 'An online class'],
    texte: ['Le professeur anime la réunion, les élèves lèvent la main et partagent leur écran.', 'The teacher runs the meeting, students raise their hand and share their screen.'],
    themes: [['Réunion', 'Meeting'], ['Modération', 'Moderation'], ['Partage d’écran', 'Screen sharing']],
    cibles: ['web', 'desktop', 'apple', 'android', 'windows'],
  },
  {
    fichier: 'carnet',
    titre: ['Un carnet qui marche sans réseau', 'A notebook that works offline'],
    texte: ['Les notes sont chiffrées sur l’appareil et partent au serveur quand le réseau revient. Connexion par Face ID, Touch ID ou Windows Hello.', 'Notes are encrypted on the device and reach the server when the network comes back. Sign in with Face ID, Touch ID or Windows Hello.'],
    themes: [['Hors ligne', 'Offline'], ['Chiffrement', 'Encryption'], ['Clés d’accès', 'Passkeys']],
    cibles: ['web', 'apple', 'android', 'windows'],
  },
  {
    fichier: 'reservations',
    titre: ['Des réservations payées en ligne', 'Bookings paid online'],
    texte: ['Chacun voit ses réservations et les paie en ligne. Le serveur n’enregistre le paiement que lorsqu’il est confirmé.', 'Everyone sees their bookings and pays online. The server records the payment only once it is confirmed.'],
    themes: [['Comptes', 'Accounts'], ['Droits', 'Permissions'], ['Paiement', 'Payment']],
    cibles: ['web', 'desktop', 'apple', 'android'],
  },
  {
    fichier: 'terrain',
    titre: ['Un rapport de terrain', 'A field report'],
    texte: ['Une photo recadrée, un mémo vocal, un document scanné, un widget sur l’écran d’accueil, et chaque erreur envoyée à ta surveillance.', 'A cropped photo, a voice memo, a scanned document, a home screen widget, and every error sent to your monitoring.'],
    themes: [['Médias', 'Media'], ['Widget', 'Widget'], ['Erreurs', 'Errors']],
    cibles: ['apple', 'android'],
  },
];

/** Au-delà des applications : un jeu, un programme, une carte et un robot, pris dans exemples/. */
export const AU_DELA = [
  {
    chemin: 'jeux/casse-briques',
    titre: ['Un casse-briques', 'A brick breaker'],
    texte: ['Une scène redessinée à chaque image, le clavier, la manette ou le doigt, des sons et le meilleur score gardé.', 'A scene redrawn every frame, keyboard, gamepad or touch, sounds and the best score kept.'],
    themes: [['Jeu 2D', '2D game'], ['Manette', 'Gamepad'], ['Son', 'Sound']],
    cibles: ['web', 'desktop', 'apple', 'android', 'windows'],
  },
  {
    chemin: 'compter-mots',
    titre: ['Un compteur de mots', 'A word counter'],
    texte: ['Un programme en ligne de commande qui lit un fichier, compte ses mots et écrit le résultat en JSON.', 'A command-line program that reads a file, counts its words and writes the result as JSON.'],
    themes: [['Fichiers', 'Files'], ['Dictionnaire', 'Dictionary'], ['JSON', 'JSON']],
    cibles: ['programme', 'c', 'wasm'],
  },
  {
    chemin: 'ventilation',
    titre: ['Le micrologiciel d’une carte', 'Microcontroller firmware'],
    texte: ['Un ventilateur réglé selon une sonde, des tâches en temps réel, une interruption et un chien de garde, sur une carte ESP32-S3.', 'A fan driven by a sensor, real-time tasks, an interrupt and a watchdog, on an ESP32-S3 board.'],
    themes: [['Broches', 'Pins'], ['Temps réel', 'Real time'], ['Interruptions', 'Interrupts']],
    cibles: ['carte'],
  },
  {
    chemin: 'robotique/cerveau',
    titre: ['Le cerveau d’un robot', 'A robot’s brain'],
    texte: ['Un nœud ROS 2 lit le laser, décide de la vitesse en unités physiques et arrête les moteurs si le laser se tait.', 'A ROS 2 node reads the laser, decides the speed in physical units and stops the motors if the laser goes silent.'],
    themes: [['Robotique', 'Robotics'], ['Unités', 'Units'], ['Supervision', 'Supervision']],
    cibles: ['ros2'],
  },
];

/** Un texte Humalis entre guillemets : \" pour un guillemet. */
const guillemets = (texte) => `"${texte.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const deuxLangues = ([fr, en]) => (fr === en ? `${guillemets(fr)} sans traduction` : `${guillemets(fr)} en anglais ${guillemets(en)}`);

export const lireApplication = (fichier) => readFileSync(new URL(`../exemples/applications/${fichier}.humalis`, import.meta.url), 'utf8');
export const lireExemple = (chemin) => readFileSync(new URL(`../exemples/${chemin}.humalis`, import.meta.url), 'utf8');

/** Une carte : le fichier, son titre, ce qu'il montre, ses cibles, puis son code recopié tel quel. */
function carte(l, nomFichier, a, code) {
  l.push('            bloc avec style "appli-carte" :');
  l.push('                colonne avec style "appli-tete" :');
  l.push(`                    texte ${guillemets(nomFichier)} sans traduction avec style "vignette-fichier"`);
  l.push(`                    soustitre ${deuxLangues(a.titre)} avec niveau 3`);
  l.push(`                    texte ${deuxLangues(a.texte)}`);
  l.push('                    ligne avec style "exemple-tags" :');
  for (const t of a.themes) l.push(`                        texte ${deuxLangues(t)} avec style "tag"`);
  l.push('                    ligne avec style "appli-cibles" :');
  for (const c of a.cibles) l.push(`                        texte ${deuxLangues(NOMS_CIBLES[c])} avec style "tag tag-cible"`);
  l.push('                code humalis :');
  for (const ligne of code.replace(/\n+$/, '').split('\n')) l.push(ligne === '' ? '' : `                    ${ligne}`);
}

function section() {
  const l = [DEBUT];
  l.push('    bloc avec style "install-section" :');
  l.push('        colonne avec style "section-heading" :');
  l.push(`            soustitre ${deuxLangues(['Des applications complètes.', 'Complete apps.'])}`);
  l.push(`            texte ${deuxLangues(['Serveur, comptes, temps réel, médias, données hors ligne : de vraies applications en quelques dizaines de lignes.', 'Server, accounts, real time, media, offline data: real apps in a few dozen lines.'])}`);
  l.push('        colonne avec style "applis-liste" et animation montee au defilement et en cascade :');
  for (const a of APPLICATIONS) carte(l, `${a.fichier}.humalis`, a, lireApplication(a.fichier));
  l.push('    bloc avec style "install-section" :');
  l.push('        colonne avec style "section-heading" :');
  l.push(`            soustitre ${deuxLangues(['Au-delà des applications.', 'Beyond apps.'])}`);
  l.push(`            texte ${deuxLangues(['Un jeu, un programme, une carte électronique, un robot : la même grammaire, compilée pour chacun.', 'A game, a program, a microcontroller, a robot: the same grammar, compiled for each.'])}`);
  l.push('        colonne avec style "applis-liste" et animation montee au defilement et en cascade :');
  for (const a of AU_DELA) carte(l, `${a.chemin.split('/').pop()}.humalis`, a, lireExemple(a.chemin));
  l.push(FIN);
  return l.join('\n');
}

export function produirePage() {
  const page = readFileSync(`${racine}${PAGE}`, 'utf8');
  const nouvelle = section();
  if (page.includes(DEBUT)) {
    const debut = page.indexOf(DEBUT);
    const fin = page.indexOf(FIN) + FIN.length;
    return page.slice(0, debut) + nouvelle + page.slice(fin);
  }
  // La première fois : juste avant l'appel final de la page.
  const appel = page.lastIndexOf('    bloc avec style "install-section" :\n        bloc avec style "call-panel"');
  if (appel < 0) throw new Error('La page Exemples n’a plus son appel final : où mettre les applications ?');
  return `${page.slice(0, appel)}${nouvelle}\n${page.slice(appel)}`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(new URL(process.argv[1], 'file://'))) {
  const page = produirePage();
  if (process.argv.includes('--verifier')) {
    if (readFileSync(`${racine}${PAGE}`, 'utf8') !== page) {
      console.error(`${PAGE} n’est plus à jour : lancez « npm run site:exemples ».`);
      process.exit(1);
    }
    console.log(`${PAGE} : à jour.`);
  } else {
    writeFileSync(`${racine}${PAGE}`, page);
    console.log(`${PAGE} : écrite.`);
  }
}
