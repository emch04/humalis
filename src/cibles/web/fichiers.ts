/**
 * Le choix et l'envoi d'un fichier dans le code web produit. Les deux fichiers
 * ci-dessous sont recopiés dans `src/humalis/` seulement si une page s'en
 * sert. Aucune bibliothèque : un `<input type="file">` natif et
 * `XMLHttpRequest`, le seul moyen natif de suivre la progression d'un
 * envoi (`fetch` ne l'offre pas).
 *
 * Ni l'un ni l'autre ne « sécurise » quoi que ce soit : le type et la taille
 * vérifiés ici sont un confort, le serveur revérifie toujours.
 */

/** `choix-fichier.tsx` : le bouton, l'aperçu, le refus de confort. */
export const CHOIX_FICHIER_TSX = `import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/** Un fichier choisi : ce que la page peut lire (nom, taille, type, aperçu) et le fichier lui-même. */
export interface FichierChoisi {
  nom: string;
  /** En octets. */
  taille: number;
  /** Un mot : image, audio, video, pdf, document ou fichier ; avec « accepte ".cbz" », l'extension (cbz). */
  type: string;
  /** Une adresse locale pour l'afficher (images, sons, vidéos), sinon null. */
  apercu: string | null;
  brut: File;
}

interface Famille {
  nom: string;
  mime: string[];
  /** « accepte ".cbz", ".cbr" » : reconnues au nom du fichier. */
  extensions?: string[];
}

interface Proprietes {
  libelle: string;
  /** La page voit un fichier choisi comme une fiche de quatre champs (nom, taille, type, apercu) : \`brut\` est réservé à ce composant et à televerser. */
  valeur: any;
  onChange: (valeur: any) => void;
  familles: Famille[];
  /** En octets. */
  maximum?: number;
  plusieurs?: boolean;
  apercu: boolean;
  /** « avec icone "photo" » : l'icône montrée seule sur le bouton. */
  icone?: ReactNode;
  className?: string;
}

const MOTS: Record<string, string> = { images: 'image', audio: 'audio', videos: 'video', pdf: 'pdf', documents: 'document' };

/** Les octets de tête d'un fichier : ce qu'il est vraiment, pas ce que son nom annonce. */
async function typeLu(fichier: File): Promise<string> {
  const o = new Uint8Array(await fichier.slice(0, 16).arrayBuffer());
  const texte = (debut: number, fin: number) => String.fromCharCode(...o.slice(debut, fin));
  if (o[0] === 0x89 && texte(1, 4) === 'PNG') return 'image/png';
  if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return 'image/jpeg';
  if (texte(0, 3) === 'GIF') return 'image/gif';
  if (texte(0, 4) === 'RIFF' && texte(8, 12) === 'WEBP') return 'image/webp';
  if (texte(4, 8) === 'ftyp' && texte(8, 12) === 'avif') return 'image/avif';
  if (texte(0, 4) === '%PDF') return 'application/pdf';
  // Une image ou un PDF dont les octets ne le confirment pas n'en est pas un, quoi qu'en dise son nom.
  if (/^image\\//.test(fichier.type) || fichier.type === 'application/pdf') return '';
  return fichier.type;
}

/** 8,2 Mo, 340 Ko : la taille comme on la lit. */
function ecrireTaille(octets: number): string {
  if (octets >= 1024 * 1024) return (octets / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';
  if (octets >= 1024) return Math.round(octets / 1024).toLocaleString('fr-FR') + ' Ko';
  return octets + ' octets';
}

const REFUS_DE_TYPE: Record<string, string> = {
  images: 'une image',
  audio: 'un son',
  videos: 'une vidéo',
  pdf: 'un PDF',
  documents: 'un document',
};

/** « .cbz » : l'extension du nom, en minuscules (vide sans point). */
const extensionDe = (nom: string) => (/\\.[^./\\\\]+$/.exec(nom)?.[0] ?? '').toLowerCase();
/** « un fichier .cbz, .cbr ou .pdf » : le refus d'une famille d'extensions. */
const refusDe = (f: Famille) => (f.extensions ? 'un fichier ' + f.extensions.join(', ').replace(/, ([^,]*)$/, ' ou $1') : REFUS_DE_TYPE[f.nom]);

/** Le choix d'un fichier : un bouton natif, un aperçu, et un message si le fichier ne convient pas. */
export default function ChoixFichier({ libelle, valeur, onChange, familles, maximum, plusieurs, apercu, icone, className }: Proprietes) {
  const id = useId();
  const [erreur, setErreur] = useState('');
  const apercus = useRef<string[]>([]);

  const liberer = () => {
    for (const adresse of apercus.current) URL.revokeObjectURL(adresse);
    apercus.current = [];
  };
  // Les adresses d'aperçu sont rendues au navigateur quand la page se démonte.
  useEffect(() => liberer, []);

  async function choisir(fichiers: File[]) {
    liberer();
    const gardes: FichierChoisi[] = [];
    const refus: string[] = [];
    for (const fichier of fichiers) {
      const sujet = fichiers.length === 1 ? 'Ce fichier' : fichier.name;
      if (maximum !== undefined && fichier.size > maximum) {
        refus.push(\`\${sujet} est trop gros : \${ecrireTaille(fichier.size)}, le maximum est \${ecrireTaille(maximum)}.\`);
        continue;
      }
      const mime = await typeLu(fichier);
      const extension = extensionDe(fichier.name);
      const famille = familles.find((f) => f.mime.includes(mime) || (extension !== '' && f.extensions?.includes(extension)));
      if (familles.length > 0 && !famille) {
        refus.push(\`\${sujet} n'est pas \${familles.map(refusDe).join(' ni ')}.\`);
        continue;
      }
      const adresse = apercu && /^(image|audio|video)\\//.test(mime) ? URL.createObjectURL(fichier) : null;
      if (adresse) apercus.current.push(adresse);
      // Une famille d'extensions donne l'extension pour type (« cbz »).
      const type = famille?.extensions ? extension.slice(1) : famille ? MOTS[famille.nom] : mime.startsWith('image/') ? 'image' : 'fichier';
      gardes.push({ nom: fichier.name, taille: fichier.size, type, apercu: adresse, brut: fichier });
    }
    // Un fichier refusé n'est pas gardé : la variable reste vide.
    setErreur(refus.join(' '));
    onChange(plusieurs ? gardes : (gardes[0] ?? null));
  }

  const choisis: FichierChoisi[] = Array.isArray(valeur) ? valeur : valeur ? [valeur] : [];
  return (
    <div className={className}>
      <input
        id={id}
        type="file"
        className="humalis-fichier-entree"
        accept={familles.flatMap((f) => [...f.mime, ...(f.extensions ?? [])]).join(',') || undefined}
        multiple={plusieurs}
        aria-describedby={erreur ? \`\${id}-erreur\` : undefined}
        onChange={(evenement) => {
          const fichiers = Array.from(evenement.target.files ?? []);
          // Le même fichier peut être choisi de nouveau.
          evenement.target.value = '';
          void choisir(fichiers);
        }}
      />
      <label htmlFor={id} className={icone ? 'humalis-fichier-bouton humalis-fichier-icone' : 'humalis-fichier-bouton'} title={icone ? libelle : undefined}>
        {icone ? (
          <>
            {icone}
            <span className="humalis-fichier-libelle">{libelle}</span>
          </>
        ) : (
          libelle
        )}
      </label>
      {choisis.length > 0 && !icone && (
        <ul className="humalis-fichier-liste">
          {choisis.map((fichier, i) => (
            <li key={i}>{fichier.nom}</li>
          ))}
        </ul>
      )}
      <p id={\`\${id}-erreur\`} role="alert" className="humalis-fichier-erreur" hidden={!erreur}>
        {erreur}
      </p>
    </div>
  );
}
`;

/**
 * `televerser.ts` : l'envoi d'un fichier à une source, ou à une route du serveur du projet, avec sa progression.
 * Sans source déclarée, le fichier n'importe rien de `sources.ts` (qui n'existe pas alors).
 */
export function televerserTs(avecSources: boolean): string {
  const entete = avecSources
    ? `import { SOURCES, REPOS, type EtatRequete } from './sources';`
    : `/** L'état de la requête qui remplit une variable. */
export interface EtatRequete {
  statut: 'repos' | 'chargement' | 'erreur' | 'introuvable';
  message: string;
}

const REPOS: EtatRequete = { statut: 'repos', message: '' };
const SOURCES: Record<string, Destination> = {};`;
  return TELEVERSER_TS.replace("import { SOURCES, REPOS, type EtatRequete } from './sources';", entete);
}

const TELEVERSER_TS = `import { SOURCES, REPOS, type EtatRequete } from './sources';
import type { FichierChoisi } from './choix-fichier';

/** Où part l'envoi : une source déclarée, ou le serveur du projet. */
interface Destination {
  base: string;
  session: boolean;
  enveloppe?: string;
  erreur?: string;
  entetes: Record<string, string>;
  jeton?: { valeur: string; place: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string } };
  delai: number;
}

/** Le serveur du projet : la même origine par défaut, ou VITE_HUMALIS_SERVEUR ; sa session et son jeton CSRF. */
const SERVEUR_DU_PROJET: Destination = { base: import.meta.env.VITE_HUMALIS_SERVEUR ?? '', session: true, entetes: {}, delai: 30, erreur: 'erreur' };

export interface OptionsEnvoi {
  /** La source déclarée dans le programme (« de la source "boutique" ») ; sans elle, le serveur du projet. */
  source?: string;
  /** Le fichier seul comme corps ; sinon un formulaire sous le nom \`champ\`. */
  corpsBrut?: boolean;
  champ?: string;
  /** Les autres champs de la fiche (serveur du projet), dans le même formulaire : un texte tel quel, le reste en JSON. */
  champs?: Record<string, unknown>;
  /** Reçoit 0 à 100 pendant l'envoi. */
  progression?: (pourcent: number) => void;
  /** Reçoit l'état de la requête : la page lit « adresse est en chargement ». */
  suivi?: (etat: EtatRequete) => void;
  /** La page parle elle-même de l'erreur : pas de message automatique. */
  silencieux?: boolean;
  message?: (texte: string, genre: 'erreur') => void;
}

/** Suit un chemin (« data.fichier ») dans une réponse. */
function suivre(valeur: unknown, chemin?: string): unknown {
  if (!chemin) return valeur;
  return chemin.split('.').reduce<unknown>((courant, cle) => (courant !== null && typeof courant === 'object' ? (courant as Record<string, unknown>)[cle] : undefined), valeur);
}

/** Une seule requête XHR : la progression de l'envoi, puis la réponse. */
function envoyerUn(fichier: FichierChoisi, adresse: string, options: OptionsEnvoi, avancer: (fraction: number) => void): Promise<unknown> {
  const source = options.source === undefined ? SERVEUR_DU_PROJET : SOURCES[options.source];
  return new Promise((resolve, reject) => {
    const parametres = new URLSearchParams();
    if (source.jeton?.place.genre === 'parametre') parametres.set(source.jeton.place.nom, source.jeton.valeur);
    const url = \`\${source.base}/\${adresse.replace(/^\\/+/, '')}\${parametres.size > 0 ? \`?\${parametres}\` : ''}\`;
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.withCredentials = source.session;
    xhr.timeout = source.delai * 1000 * 6;
    xhr.setRequestHeader('Accept', 'application/json');
    for (const [nom, valeur] of Object.entries(source.entetes)) xhr.setRequestHeader(nom, valeur);
    if (source.jeton?.place.genre === 'autorisation') xhr.setRequestHeader('Authorization', \`Bearer \${source.jeton.valeur}\`);
    if (source.jeton?.place.genre === 'entete') xhr.setRequestHeader(source.jeton.place.nom, source.jeton.valeur);
    // Le jeton CSRF des packs (cookie astratra_csrf) voyage avec les envois d'une source qui donne la session.
    const csrf = document.cookie.match(/(?:^|; )astratra_csrf=([^;]*)/)?.[1];
    if (source.session && csrf) xhr.setRequestHeader('x-csrf-token', decodeURIComponent(csrf));

    let corps: Blob | FormData;
    if (options.corpsBrut) {
      xhr.setRequestHeader('Content-Type', fichier.brut.type || 'application/octet-stream');
      corps = fichier.brut;
    } else {
      corps = new FormData();
      // Les autres champs d'abord : le serveur les a déjà quand le fichier arrive.
      for (const [nom, valeur] of Object.entries(options.champs ?? {})) {
        if (valeur !== null && valeur !== undefined) corps.append(nom, typeof valeur === 'string' ? valeur : JSON.stringify(valeur));
      }
      corps.append(options.champ ?? 'fichier', fichier.brut, fichier.nom);
    }

    xhr.upload.onprogress = (evenement) => {
      if (evenement.lengthComputable) avancer(evenement.loaded / evenement.total);
    };
    xhr.onload = () => {
      let json: unknown;
      try {
        json = xhr.responseText === '' ? undefined : JSON.parse(xhr.responseText);
      } catch {
        json = undefined;
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(json);
      const message = suivre(json, source.erreur);
      reject({ code: xhr.status, message: typeof message === 'string' ? message : '' });
    };
    xhr.onerror = () => reject({ code: 0, message: '' });
    xhr.ontimeout = () => reject({ code: 0, message: '' });
    xhr.send(corps);
  });
}

/** Le message à montrer : celui de l'API pour un refus, sinon un texte clair selon le code. */
function messageDe(erreur: { code: number; message: string }): string {
  if (erreur.code === 429) return 'Trop de demandes en peu de temps. Patientez un moment, puis réessayez.';
  if (erreur.code === 401) return 'Connectez-vous pour continuer.';
  if (erreur.code === 413) return erreur.message || 'Ce fichier est trop gros pour le serveur.';
  if (erreur.message !== '' && erreur.code >= 400 && erreur.code < 500) return erreur.message;
  return "Le serveur n'a pas répondu. Réessayez dans un instant.";
}

/**
 * Envoie le fichier choisi (ou chacun, l'un après l'autre) à la route d'une
 * source. Un envoi n'est jamais rejoué tout seul. Rend le champ « fichier »
 * de la réponse (ou toute la réponse), sinon la valeur actuelle.
 */
export async function televerser<T>(choisi: any, adresse: string, options: OptionsEnvoi, actuelle: T): Promise<T> {
  const fichiers: FichierChoisi[] = Array.isArray(choisi) ? choisi : choisi ? [choisi] : [];
  const source = options.source === undefined ? SERVEUR_DU_PROJET : SOURCES[options.source];
  if (fichiers.length === 0) {
    if (!options.silencieux) options.message?.("Choisissez d'abord un fichier.", 'erreur');
    options.suivi?.({ statut: 'erreur', message: "Choisissez d'abord un fichier." });
    return actuelle;
  }
  options.suivi?.({ statut: 'chargement', message: '' });
  options.progression?.(0);
  const reponses: unknown[] = [];
  try {
    for (const [i, fichier] of fichiers.entries()) {
      const brut = await envoyerUn(fichier, adresse, options, (fraction) => options.progression?.(Math.round(((i + fraction) / fichiers.length) * 100)));
      const valeur = suivre(brut, source.enveloppe);
      // Le serveur du projet répond la fiche créée, telle quelle (son champ peut s'appeler « fichier »).
      reponses.push(options.source !== undefined && valeur !== null && typeof valeur === 'object' && 'fichier' in valeur ? (valeur as { fichier: unknown }).fichier : valeur);
    }
    options.progression?.(100);
    options.suivi?.(REPOS);
    return (Array.isArray(choisi) ? reponses : reponses[0]) as T;
  } catch (erreur) {
    const message = messageDe(erreur as { code: number; message: string });
    options.suivi?.({ statut: (erreur as { code: number }).code === 404 ? 'introuvable' : 'erreur', message });
    if (!options.silencieux) options.message?.(message, 'erreur');
    return actuelle;
  }
}
`;
