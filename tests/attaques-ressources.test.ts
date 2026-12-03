import { describe, expect, it } from 'vitest';
import { convertirModele } from '../src/ri/modeles.js';
import { lireCarteTuiles } from '../src/ri/tuiles.js';

/**
 * Un pack de ressources piégé (préparation de la revue de sécurité de la 4.0.0). Un modèle glTF ou une carte de Tiled
 * vient souvent d'ailleurs (un pack téléchargé, une boutique de ressources). Les fichiers qu'il désigne sont recopiés
 * dans le jeu construit, puis publié : un modèle ne doit donc jamais y faire entrer un fichier hors de son dossier et
 * de celui du programme, un fichier caché (« .env », « .ssh »), ni un fichier quelconque déguisé en image.
 *
 * Disque simulé, relatif au fichier Humalis : « ../ » sort du dossier du programme.
 */
const SECRET = 'CLE_PRIVEE=ne-doit-jamais-partir';
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1f, 0x15, 0xc4, 0x89]);
const disque: Record<string, Uint8Array> = {
  '../hors-du-projet/id_ed25519': new TextEncoder().encode(SECRET),
  '.env': new TextEncoder().encode(SECRET),
  'notes.txt': new TextEncoder().encode(SECRET),
  'pack/textures/bois.png': PNG,
  'textures/pierre.png': PNG,
};
const lire = (fichiers: Record<string, unknown>) => (chemin: string): Uint8Array | undefined => {
  const f = fichiers[chemin] ?? disque[chemin];
  if (f === undefined) return undefined;
  return f instanceof Uint8Array ? f : new TextEncoder().encode(typeof f === 'string' ? f : JSON.stringify(f));
};
/** Un modèle d'une image, dont l'adresse est choisie par celui qui a fait le pack. */
const modele = (image: Record<string, unknown>) => ({ asset: { version: '2.0' }, images: [image] });
const modeleTampon = (uri: string) => ({ asset: { version: '2.0' }, buffers: [{ uri, byteLength: SECRET.length }] });

function issue(faire: () => { octets: Uint8Array } | unknown): string {
  try {
    const r = faire() as { octets?: Uint8Array };
    if (r?.octets && new TextDecoder().decode(r.octets).includes(SECRET)) return 'FUITE : le secret est dans le modèle converti';
    return 'accepté';
  } catch (e) {
    expect(e).toBeInstanceOf(Error);
    expect(e).not.toBeInstanceOf(URIError);
    return (e as Error).message;
  }
}

describe('un modèle glTF piégé ne recopie rien hors de sa place', () => {
  it.each([
    ['une image hors du dossier du programme', modele({ uri: '../../../hors-du-projet/id_ed25519', mimeType: 'image/png' }), /hors du dossier/],
    ['une image encodée pour sortir du dossier', modele({ uri: '..%2F..%2F..%2Fhors-du-projet%2Fid_ed25519' }), /hors du dossier/],
    ['le fichier .env du programme, comme image', modele({ uri: '../../.env' }), /caché/],
    ['un texte du programme déguisé en image', modele({ uri: '../../notes.txt', mimeType: 'image/png' }), /n'est pas une image/],
    ['un chemin Windows', modele({ uri: '..\\..\\..\\hors-du-projet\\id_ed25519' }), /chemin relatif/],
    ['un chemin absolu', modele({ uri: '/etc/passwd' }), /chemin relatif/],
    ['une adresse d’un autre protocole', modele({ uri: 'file:///etc/passwd' }), /chemin relatif/],
    ['une adresse mal encodée', modele({ uri: '%E0%A4%A' }), /mal encodée/],
    ['un tampon hors du dossier du programme', modeleTampon('../../../hors-du-projet/id_ed25519'), /hors du dossier/],
    ['le fichier .env comme tampon', modeleTampon('../../.env'), /caché/],
  ])('%s', (_nom, gltf, attendu) => {
    expect(issue(() => convertirModele('pack/modeles/arbre.gltf', lire({ 'pack/modeles/arbre.gltf': gltf })))).toMatch(attendu);
  });

  it('les images à côté du modèle, ou ailleurs dans le programme, restent lues', () => {
    const fichiers = {
      'pack/modeles/arbre.gltf': { asset: { version: '2.0' }, images: [{ uri: '../textures/bois.png' }, { uri: '../../textures/pierre.png' }] },
    };
    expect(issue(() => convertirModele('pack/modeles/arbre.gltf', lire(fichiers)))).toBe('accepté');
  });
});

describe('une carte de Tiled piégée ne désigne rien hors de sa place', () => {
  const carte = (jeu: Record<string, unknown>) => ({
    type: 'map', orientation: 'orthogonal', infinite: false, width: 1, height: 1, tilewidth: 16, tileheight: 16,
    layers: [{ type: 'tilelayer', name: 'sol', data: [1] }],
    tilesets: [{ firstgid: 1, columns: 1, tilecount: 1, tilewidth: 16, tileheight: 16, ...jeu }],
  });
  const lireTexte = (fichiers: Record<string, unknown>) => (chemin: string) => {
    const octets = lire(fichiers)(chemin);
    return octets && new TextDecoder().decode(octets);
  };
  const essayer = (jeu: Record<string, unknown>, autres: Record<string, unknown> = {}) =>
    issue(() => lireCarteTuiles('cartes/n.tmj', lireTexte({ 'cartes/n.tmj': carte(jeu), ...autres })));

  it.each([
    ['une image de tuiles hors du dossier du programme', { image: '../../hors-du-projet/id_ed25519' }, /hors du dossier/],
    ['le fichier .env comme image de tuiles', { image: '../.env' }, /caché/],
    ['un jeu de tuiles hors du dossier du programme', { source: '../../hors-du-projet/jeu.tsj' }, /hors du dossier/],
    ['un chemin absolu', { image: '/etc/passwd' }, /chemin relatif/],
  ])('%s', (_nom, jeu, attendu) => {
    expect(essayer(jeu)).toMatch(attendu);
  });

  it('une image de tuiles dans le programme reste lue', () => {
    expect(essayer({ image: '../textures/pierre.png' })).toBe('accepté');
  });
});
