import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { BINAIRE } from '../cibles/binaire.js';
import { cheminPublie } from '../cibles/publication.js';
import { formatIconeWindows, FICHIER_ICONE_WINDOWS } from '../cibles/windows/icone.js';
import { dimensionsImage } from '../image/entete.js';
import { estFichierLocal } from '../ri/medias.js';
import type { Application } from '../ri/types.js';

export const CIBLES_MAGASIN = ['apple', 'android', 'windows', 'web'] as const;
export type CibleMagasin = (typeof CIBLES_MAGASIN)[number];

const MIO = 1024 * 1024;
const SEUILS = { apple: 100, android: 100, windows: 200, web: 10 };
const TAILLES = { apple: 1024, android: 512, windows: 256, web: 512 };

interface Point {
  etat: 'OK' | 'À corriger' | 'Avertissement' | 'Non vérifié';
  texte: string;
}

export interface CompilationMagasin {
  application?: Application;
  fichiers?: Map<string, string>;
}

function verifierIcone(chemin: string, cible: CibleMagasin, logo: string | undefined, fichiers: Map<string, string> | undefined): Point {
  const minimum = TAILLES[cible];
  const format = cible === 'windows' ? 'un PNG carré d’au moins 256×256 (réduit à la compilation), ou un ICO contenant une image de 256×256'
    : cible === 'web' ? 'un PNG carré de 512×512 ou plus, ou un SVG carré'
    : `un PNG carré de ${minimum}×${minimum} ou plus`;
  const extension = cible === 'windows' ? 'ico' : 'png';
  const conseil = `Dans « site : », indiquez un fichier local avec « logo "./logo.${extension}" » (${format}).`;
  if (!logo || !estFichierLocal(logo)) return { etat: 'À corriger', texte: `Icône locale manquante. ${conseil}` };
  let octets: Buffer;
  try {
    octets = readFileSync(join(dirname(chemin), logo));
  } catch {
    return { etat: 'À corriger', texte: `Icône « ${logo} » illisible. ${conseil}` };
  }
  const dimensions = dimensionsImage(octets);
  const formatWindows = cible === 'windows' ? formatIconeWindows(logo, octets) : undefined;
  const taille = formatWindows === 'ico' ? '256×256' : dimensions ? `${dimensions.largeur}×${dimensions.hauteur}` : undefined;
  const png = dimensions?.format === 'png' && /\.png$/i.test(logo);
  const svg = dimensions?.format === 'svg' && /\.svg$/i.test(logo);
  const carre = dimensions !== undefined && dimensions.largeur === dimensions.hauteur;
  const valide = cible === 'windows' ? formatWindows !== undefined
    : carre && ((png && dimensions.largeur >= minimum) || (cible === 'web' && svg));
  if (!valide) return { etat: 'À corriger', texte: `Icône « ${logo} » ${taille ? `(${taille})` : '(dimensions illisibles)'}. ${conseil}` };
  const embarquee = {
    apple: (nom: string) => nom.endsWith('/AppIcon.appiconset/icone.png'),
    android: (nom: string) => nom === 'app/src/main/res/mipmap-xxxhdpi/ic_launcher.png',
    windows: (nom: string) => nom === FICHIER_ICONE_WINDOWS,
    web: (nom: string) => nom === `public/${cheminPublie(logo)}`,
  }[cible];
  if (fichiers && ![...fichiers].some(([nom, contenu]) => embarquee(nom) && contenu.startsWith(BINAIRE))) {
    return { etat: 'À corriger', texte: `Icône « ${logo} » absente des fichiers produits. ${conseil}` };
  }
  return { etat: 'OK', texte: `Icône « ${logo} » : ${taille}${svg ? ' (boîte de dessin du SVG)' : ''}${formatWindows === 'png-reduit' ? ', réduite à 256×256 pour Windows' : ''}.` };
}

function tailleLisible(octets: number): string {
  return octets < 1024 ? `${octets} octets`
    : new Intl.NumberFormat('fr', { maximumFractionDigits: 2 }).format(octets / (octets < MIO ? 1024 : MIO)) + (octets < MIO ? ' Kio' : ' Mio');
}

function poidsDesMedias(cible: CibleMagasin, fichiers: Map<string, string>): Point {
  const medias: { nom: string; octets: number }[] = [];
  let total = 0;
  for (const [nom, contenu] of fichiers) {
    if (!contenu.startsWith(BINAIRE)) continue;
    const octets = Buffer.byteLength(contenu.slice(BINAIRE.length), 'base64');
    medias.push({ nom, octets });
    total += octets;
  }
  medias.sort((a, b) => b.octets - a.octets || a.nom.localeCompare(b.nom, 'fr'));
  const seuil = SEUILS[cible];
  const lourds = total > seuil * MIO;
  const principaux = medias.slice(0, 5).map(({ nom, octets }) => `\n    ${nom} (${tailleLisible(octets)})`).join('');
  return {
    etat: lourds ? 'Avertissement' : 'OK',
    texte: `Médias embarqués : ${tailleLisible(total)} (${medias.length} fichiers, seuil indicatif : ${seuil} Mio).${lourds ? ' Allégez les gros fichiers ou remplacez les médias locaux par des adresses lorsque le réglage le permet.' : ''}${principaux}`,
  };
}

const LIBELLES_APPLE: Record<string, string> = {
  Camera: 'Caméra',
  Microphone: 'Micro',
  FaceID: 'Vérification d’identité',
  LocationWhenInUse: 'Position',
  Location: 'Position',
};

const PERMISSIONS_ANDROID: Record<string, string> = {
  INTERNET: 'Réseau',
  VIBRATE: 'Vibration',
  ACCESS_COARSE_LOCATION: 'Position approximative',
  ACCESS_FINE_LOCATION: 'Position précise',
  POST_NOTIFICATIONS: 'Notifications',
  RECORD_AUDIO: 'Micro',
  CAMERA: 'Caméra',
  MODIFY_AUDIO_SETTINGS: 'Réglages audio',
  FOREGROUND_SERVICE: 'Service au premier plan',
  FOREGROUND_SERVICE_MEDIA_PROJECTION: 'Partage de l’écran',
  USE_BIOMETRIC: 'Vérification d’identité',
};

function permissionsDesFichiers(cible: CibleMagasin, fichiers: Map<string, string>): Point {
  const permissions = new Map<string, string | undefined>();
  const ajouter = (libelle: string, raison?: string) => {
    if (!permissions.has(libelle) || raison) permissions.set(libelle, raison);
  };
  for (const [nom, contenu] of fichiers) {
    if (cible === 'android' && nom.endsWith('/src/main/AndroidManifest.xml')) {
      for (const [, permission] of contenu.matchAll(/<uses-permission\s+android:name="([^"]+)"/g)) {
        const libelle = PERMISSIONS_ANDROID[permission!.replace(/^android\.permission\./, '')];
        ajouter(libelle ? `${libelle} (${permission})` : permission!);
      }
    }
    if (cible === 'apple' && nom.endsWith('.plist')) {
      for (const [, cle, raison] of contenu.matchAll(/<key>NS(\w+)UsageDescription<\/key>\s*<string>([^<]+)<\/string>/g)) {
        ajouter(LIBELLES_APPLE[cle!] ?? cle!, raison);
      }
    }
    if (cible === 'apple' && nom.endsWith('.entitlements')) {
      if (contenu.includes('com.apple.security.files.user-selected.read-only')) ajouter('Lecture des fichiers sélectionnés');
      if (contenu.includes('aps-environment')) ajouter('Notifications');
    }
  }
  // Les actions sont lues dans les pages produites : les bibliothèques peuvent
  // contenir des fonctions pour des permissions que ces pages ne demandent jamais.
  if (cible === 'apple' && [...fichiers.keys()].some((nom) => nom.endsWith('/Humalis/Notifications.swift'))) ajouter('Notifications');
  if (cible === 'web' || cible === 'windows') {
    for (const [nom, contenu] of fichiers) {
      const codeWeb = /^src\/(pages|composants|couches)\/.*\.(js|tsx)$/.test(nom) || /^src\/humalis\/(composants|fonctions|site)\.js$/.test(nom);
      if (cible === 'web' && codeWeb) {
        if (/^\s*const .+ = await appareil\.position\(/m.test(contenu)) ajouter('Position');
        if (/^\s*const .+ = await appareil\.(prendrePhoto\(|scannerCode\(|enregistrerMedia\("video"\))/m.test(contenu)) ajouter('Caméra');
        if (/^\s*const .+ = await appareil\.enregistrerMedia\("(audio|video)"\)/m.test(contenu)) ajouter('Micro');
        if (/^\s*if \(!\(await utilisateur\.activerNotifications\(/m.test(contenu)) ajouter('Notifications');
        if (/^\s*if \(await appareil\.verifierIdentite\(/m.test(contenu)) ajouter('Vérification d’identité');
        if (/^\s*await reunion\.partagerEcran\(/m.test(contenu)) ajouter('Partage de l’écran');
      }
      if (cible === 'windows' && nom.endsWith('.cs') && !nom.startsWith('Humalis/')) {
        if (/^\s*var .+ = await Enregistrement\.Media\("video"\)/m.test(contenu)) ajouter('Caméra');
        if (/^\s*var .+ = await Enregistrement\.Media\("(audio|video)"\)/m.test(contenu)) ajouter('Micro');
        if (/^\s*await Reunion\.PartagerEcran\(/m.test(contenu)) ajouter('Partage de l’écran');
      }
    }
    const reunion = cible === 'web' ? fichiers.has('src/humalis/reunion.js') : fichiers.has('Humalis/Reunion.cs');
    if (reunion) {
      ajouter('Caméra');
      ajouter('Micro');
    }
  }
  const liste = [...permissions].map(([libelle, raison]) => `\n    ${libelle}${raison ? ` — ${raison}` : ''}`).join('');
  return { etat: 'OK', texte: `Permissions repérées dans les fichiers produits${liste ? ` :${liste}\n    Gardez seulement les actions nécessaires dans le fichier .humalis.` : ' : aucune.'}` };
}

export function pointsMagasin(chemin: string, cible: CibleMagasin, compilation: CompilationMagasin, debogage: string[]): Point[] {
  const { application, fichiers } = compilation;
  const points: Point[] = [];
  if (application) {
    const site = application.site;
    points.push(
      site?.nom?.trim() ? { etat: 'OK', texte: `Nom : « ${site.nom} ».` }
        : { etat: 'À corriger', texte: 'Nom manquant. Dans « site : », ajoutez « nom "Mon application" ».' },
      site?.version === undefined ? { etat: 'À corriger', texte: 'Version manquante. Dans « site : », ajoutez « version "1.0.0" ».' }
        : cible === 'windows' && site.version.split('.').some((partie, i) => Number(partie) > [255, 255, 65_535][i]!)
          ? { etat: 'À corriger', texte: 'Version trop grande pour l’installateur. Dans « site : », choisissez une version de trois nombres, au plus 255, 255 et 65535 respectivement.' }
          : { etat: 'OK', texte: `Version : ${site.version}.` },
      site?.numero === undefined ? { etat: 'À corriger', texte: 'Numéro de construction manquant. Dans « site : », ajoutez « numero 1 » pour le premier envoi.' }
        : cible === 'android' && site.numero > 2_100_000_000
          ? { etat: 'À corriger', texte: 'Numéro trop grand pour le magasin Android. Dans « site : », écrivez un « numero » inférieur ou égal à 2100000000.' }
          : { etat: 'OK', texte: `Numéro de construction : ${site.numero}. Augmentez « numero » à chaque envoi.` },
      verifierIcone(chemin, cible, site?.logo, fichiers),
    );
  } else {
    points.push({ etat: 'Non vérifié', texte: 'Nom, version, numéro et icône. Corrigez les erreurs du fichier .humalis, puis relancez la commande.' });
  }
  if (fichiers) points.push(poidsDesMedias(cible, fichiers), permissionsDesFichiers(cible, fichiers));
  else points.push({ etat: 'Non vérifié', texte: 'Médias et permissions. Corrigez les erreurs de compilation, puis relancez la commande.' });
  points.push(debogage.length > 0
    ? { etat: 'À corriger', texte: `Réglages de débogage : ${debogage.join(', ')}. Retirez ces options de la commande de publication.` }
    : { etat: 'OK', texte: 'Aucun réglage de mesure ou de débogage demandé.' });
  return points;
}
