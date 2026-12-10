/**
 * Exécution de la vision (S7) en JavaScript/TypeScript : s'appuie sur le module WebAssembly
 * OpenCV 5.1.0 livré dans ressources/vision-web (vision-humalis.js + vision-humalis.wasm),
 * compilé depuis la même enveloppe C (humalis-vision.cpp) que les cibles C et ROS 2.
 */

export const NOMS_VISION_JS = [
  'initialiserVisionHumalis',
  'visionGrisHumalis',
  'visionRedimensionnerHumalis',
  'visionFlouHumalis',
  'visionBordsHumalis',
  'visionTachesHumalis',
  'visionLignesHumalis',
  'visionCodesQrHumalis',
  'visionPixelHumalis',
  'visionLargeurHumalis',
  'visionHauteurHumalis',
  'visionEnregistrerHumalis',
] as const;

const CORPS_VISION_COMMUN = `const _EXTENSIONS_VISION_PERMISES = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp']);
let _moduleVisionHumalis = null;
let _promesseVisionHumalis = null;

function _exigerModuleVisionHumalis() {
  if (!_moduleVisionHumalis) {
    throw new Error("le moteur de vision OpenCV n'est pas encore initialisé.");
  }
  return _moduleVisionHumalis;
}

function _decoderBase64Vision(texte) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(texte, 'base64'));
  const bin = atob(texte);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function _octetsImageHumalis(valeur) {
  if (valeur && typeof valeur === 'object') {
    if (valeur.__humalisImage && valeur.octets instanceof Uint8Array) return valeur.octets;
    if (valeur instanceof Uint8Array) return valeur;
    if (valeur.octets instanceof Uint8Array) return valeur.octets;
    if (valeur.__humalisOctets instanceof Uint8Array) return valeur.__humalisOctets;
    if (valeur.brut && valeur.brut.__humalisOctets instanceof Uint8Array) return valeur.brut.__humalisOctets;
    if (ArrayBuffer.isView(valeur)) return new Uint8Array(valeur.buffer, valeur.byteOffset, valeur.byteLength);
    if (valeur instanceof ArrayBuffer) return new Uint8Array(valeur);
  }
  if (typeof valeur === 'string' && valeur.startsWith('data:image/')) {
    const idx = valeur.indexOf(';base64,');
    if (idx >= 0) return _decoderBase64Vision(valeur.slice(idx + 8));
  }
  throw new Error("la valeur fournie n'est pas une image (octets PNG, JPEG, WebP ou BMP attendus).");
}

function _verifierResultatVision(r, operation) {
  if (!r || !r.ok) {
    throw new Error(r?.erreur || \`échec de l'opération de vision « \${operation} ».\`);
  }
}

function _imageDepuisResultatVision(r, operation) {
  _verifierResultatVision(r, operation);
  const octets = r.octets instanceof Uint8Array ? r.octets : new Uint8Array(r.octets);
  return { __humalisImage: true, octets, largeur: r.largeur, hauteur: r.hauteur };
}

function _verifierCheminImageHumalis(cheminBrut) {
  const chemin = String(cheminBrut ?? '');
  if (!chemin) throw new Error("le chemin d'enregistrement d'image est vide.");
  if (chemin.includes('\\0')) throw new Error("le chemin d'image contient un caractère interdit.");
  if (chemin.startsWith('/') || chemin.startsWith('\\\\') || /^[A-Za-z]:/.test(chemin)) {
    throw new Error("chemin d'image absolu interdit : utilisez un chemin relatif dans le projet.");
  }
  if (chemin.includes('://')) {
    throw new Error("adresse interdite pour enregistrer une image.");
  }
  const segments = chemin.split(/[\\\\/]/);
  if (segments.some((s) => s === '..')) {
    throw new Error("le chemin d'image ne peut pas sortir du projet avec « .. ».");
  }
  const point = chemin.lastIndexOf('.');
  if (point < 0) {
    throw new Error("extension d'image manquante : utilisez .png, .jpg, .jpeg, .webp ou .bmp.");
  }
  const extension = chemin.slice(point).toLowerCase();
  if (!_EXTENSIONS_VISION_PERMISES.has(extension)) {
    throw new Error("format d'image non autorisé : utilisez .png, .jpg, .jpeg, .webp ou .bmp.");
  }
  return { chemin, extension };
}

function visionGrisHumalis(img) {
  return _imageDepuisResultatVision(_exigerModuleVisionHumalis().gris(_octetsImageHumalis(img)), 'niveaux de gris');
}

function visionRedimensionnerHumalis(img, largeur, hauteur) {
  return _imageDepuisResultatVision(
    _exigerModuleVisionHumalis().redimensionner(_octetsImageHumalis(img), Math.trunc(Number(largeur)), Math.trunc(Number(hauteur))),
    'redimensionnee',
  );
}

function visionFlouHumalis(img, rayon) {
  return _imageDepuisResultatVision(
    _exigerModuleVisionHumalis().flou(_octetsImageHumalis(img), Math.trunc(Number(rayon))),
    'flou',
  );
}

function visionBordsHumalis(img) {
  return _imageDepuisResultatVision(_exigerModuleVisionHumalis().bords(_octetsImageHumalis(img)), 'bords');
}

function visionTachesHumalis(img, couleur, tolerance = -1) {
  const tol = tolerance === undefined || tolerance === null ? -1 : Number(tolerance);
  const r = _exigerModuleVisionHumalis().taches(_octetsImageHumalis(img), String(couleur ?? ''), tol);
  _verifierResultatVision(r, 'taches');
  return Array.from(r.taches);
}

function visionLignesHumalis(img) {
  const r = _exigerModuleVisionHumalis().lignes(_octetsImageHumalis(img));
  _verifierResultatVision(r, 'lignes');
  return Array.from(r.lignes);
}

function visionCodesQrHumalis(img) {
  const r = _exigerModuleVisionHumalis().codesQr(_octetsImageHumalis(img));
  _verifierResultatVision(r, 'codes qr');
  return Array.from(r.codes);
}

function visionPixelHumalis(img, x, y) {
  const r = _exigerModuleVisionHumalis().pixel(_octetsImageHumalis(img), Math.trunc(Number(x)), Math.trunc(Number(y)));
  _verifierResultatVision(r, 'pixel');
  return r.pixel;
}

function visionLargeurHumalis(img) {
  if (img && typeof img === 'object' && img.__humalisImage && Number.isInteger(img.largeur)) return img.largeur;
  const r = _exigerModuleVisionHumalis().infos(_octetsImageHumalis(img));
  _verifierResultatVision(r, 'largeur');
  return r.largeur;
}

function visionHauteurHumalis(img) {
  if (img && typeof img === 'object' && img.__humalisImage && Number.isInteger(img.hauteur)) return img.hauteur;
  const r = _exigerModuleVisionHumalis().infos(_octetsImageHumalis(img));
  _verifierResultatVision(r, 'hauteur');
  return r.hauteur;
}
`;

export const IMPORTS_VISION_NODE = `import { resolve as _resoudreCheminVision, dirname as _dossierCheminVision, sep as _sepCheminVision } from 'node:path';\n`;

/** Code injecté dans programme.mjs (Node) quand le programme emploie la vision. */
export const VISION_NODE_JS = `// ─── La vision (OpenCV 5.1.0 WebAssembly) ───────────────────────────────
${CORPS_VISION_COMMUN}
async function initialiserVisionHumalis() {
  if (_moduleVisionHumalis) return _moduleVisionHumalis;
  if (!_promesseVisionHumalis) {
    _promesseVisionHumalis = (async () => {
      const urlJs = new URL('./vision/vision-humalis.js', import.meta.url);
      const urlWasm = new URL('./vision/vision-humalis.wasm', import.meta.url);
      const { default: creer } = await import(urlJs.href);
      const octetsWasm = readFileSync(urlWasm);
      _moduleVisionHumalis = await creer({ wasmBinary: octetsWasm });
      return _moduleVisionHumalis;
    })();
  }
  return _promesseVisionHumalis;
}

function visionEnregistrerHumalis(img, cheminBrut) {
  const { chemin, extension } = _verifierCheminImageHumalis(cheminBrut);
  const racine = _resoudreCheminVision(process.cwd());
  const cible = _resoudreCheminVision(racine, chemin);
  if (cible === racine || !cible.startsWith(racine + _sepCheminVision)) {
    throw new Error("le chemin d'image ne peut pas sortir du projet.");
  }
  const r = _exigerModuleVisionHumalis().encoder(_octetsImageHumalis(img), extension);
  _verifierResultatVision(r, 'enregistrer');
  const octets = r.octets instanceof Uint8Array ? r.octets : new Uint8Array(r.octets);
  const dossier = _dossierCheminVision(cible);
  if (dossier && dossier !== racine) mkdirSync(dossier, { recursive: true });
  writeFileSync(cible, octets);
}
`;

/** Module TypeScript src/humalis/vision.ts pour un serveur Node produit. */
export const VISION_SERVEUR_TS = `// Produit par Humalis : la vision (OpenCV 5.1.0 WebAssembly) sur le serveur.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname as _dossierCheminVision, resolve as _resoudreCheminVision, sep as _sepCheminVision } from 'node:path';

const _EXTENSIONS_VISION_PERMISES = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp']);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _moduleVisionHumalis: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _promesseVisionHumalis: Promise<any> | null = null;

function _exigerModuleVisionHumalis() {
  if (!_moduleVisionHumalis) throw new Error("le moteur de vision OpenCV n'est pas encore initialisé.");
  return _moduleVisionHumalis;
}

function _octetsImageHumalis(valeur: unknown): Uint8Array {
  if (valeur && typeof valeur === 'object') {
    const o = valeur as Record<string, unknown>;
    if (o.__humalisImage && o.octets instanceof Uint8Array) return o.octets;
    if (valeur instanceof Uint8Array) return valeur;
    if (o.octets instanceof Uint8Array) return o.octets;
    if (ArrayBuffer.isView(valeur)) return new Uint8Array(valeur.buffer, valeur.byteOffset, valeur.byteLength);
    if (valeur instanceof ArrayBuffer) return new Uint8Array(valeur);
  }
  if (typeof valeur === 'string' && valeur.startsWith('data:image/')) {
    const idx = valeur.indexOf(';base64,');
    if (idx >= 0) return new Uint8Array(Buffer.from(valeur.slice(idx + 8), 'base64'));
  }
  throw new Error("la valeur fournie n'est pas une image (octets PNG, JPEG, WebP ou BMP attendus).");
}

function _verifierResultatVision(r: { ok?: boolean; erreur?: string } | null | undefined, operation: string): void {
  if (!r || !r.ok) throw new Error(r?.erreur || \`échec de l'opération de vision « \${operation} ».\`);
}

function _imageDepuisResultatVision(r: { ok?: boolean; erreur?: string; octets?: Uint8Array; largeur?: number; hauteur?: number }, operation: string) {
  _verifierResultatVision(r, operation);
  const octets = r.octets instanceof Uint8Array ? r.octets : new Uint8Array(r.octets ?? []);
  return { __humalisImage: true, octets, largeur: r.largeur ?? 0, hauteur: r.hauteur ?? 0 };
}

function _verifierCheminImageHumalis(cheminBrut: unknown): { chemin: string; extension: string } {
  const chemin = String(cheminBrut ?? '');
  if (!chemin) throw new Error("le chemin d'enregistrement d'image est vide.");
  if (chemin.includes('\\0')) throw new Error("le chemin d'image contient un caractère interdit.");
  if (chemin.startsWith('/') || chemin.startsWith('\\\\') || /^[A-Za-z]:/.test(chemin)) {
    throw new Error("chemin d'image absolu interdit : utilisez un chemin relatif dans le projet.");
  }
  if (chemin.includes('://')) throw new Error("adresse interdite pour enregistrer une image.");
  if (chemin.split(/[\\\\/]/).some((s) => s === '..')) {
    throw new Error("le chemin d'image ne peut pas sortir du projet avec « .. ».");
  }
  const point = chemin.lastIndexOf('.');
  if (point < 0) throw new Error("extension d'image manquante : utilisez .png, .jpg, .jpeg, .webp ou .bmp.");
  const extension = chemin.slice(point).toLowerCase();
  if (!_EXTENSIONS_VISION_PERMISES.has(extension)) {
    throw new Error("format d'image non autorisé : utilisez .png, .jpg, .jpeg, .webp ou .bmp.");
  }
  return { chemin, extension };
}

export async function initialiserVisionHumalis() {
  if (_moduleVisionHumalis) return _moduleVisionHumalis;
  if (!_promesseVisionHumalis) {
    _promesseVisionHumalis = (async () => {
      const urlJs = new URL('../../vision/vision-humalis.js', import.meta.url);
      const urlWasm = new URL('../../vision/vision-humalis.wasm', import.meta.url);
      const { default: creer } = await import(urlJs.href);
      const octetsWasm = readFileSync(urlWasm);
      _moduleVisionHumalis = await creer({ wasmBinary: octetsWasm });
      return _moduleVisionHumalis;
    })();
  }
  return _promesseVisionHumalis;
}

export function visionGrisHumalis(img: unknown) {
  return _imageDepuisResultatVision(_exigerModuleVisionHumalis().gris(_octetsImageHumalis(img)), 'niveaux de gris');
}

export function visionRedimensionnerHumalis(img: unknown, largeur: number, hauteur: number) {
  return _imageDepuisResultatVision(
    _exigerModuleVisionHumalis().redimensionner(_octetsImageHumalis(img), Math.trunc(Number(largeur)), Math.trunc(Number(hauteur))),
    'redimensionnee',
  );
}

export function visionFlouHumalis(img: unknown, rayon: number) {
  return _imageDepuisResultatVision(
    _exigerModuleVisionHumalis().flou(_octetsImageHumalis(img), Math.trunc(Number(rayon))),
    'flou',
  );
}

export function visionBordsHumalis(img: unknown) {
  return _imageDepuisResultatVision(_exigerModuleVisionHumalis().bords(_octetsImageHumalis(img)), 'bords');
}

export function visionTachesHumalis(img: unknown, couleur: string, tolerance = -1) {
  const tol = tolerance === undefined || tolerance === null ? -1 : Number(tolerance);
  const r = _exigerModuleVisionHumalis().taches(_octetsImageHumalis(img), String(couleur ?? ''), tol);
  _verifierResultatVision(r, 'taches');
  return Array.from(r.taches);
}

export function visionLignesHumalis(img: unknown) {
  const r = _exigerModuleVisionHumalis().lignes(_octetsImageHumalis(img));
  _verifierResultatVision(r, 'lignes');
  return Array.from(r.lignes);
}

export function visionCodesQrHumalis(img: unknown) {
  const r = _exigerModuleVisionHumalis().codesQr(_octetsImageHumalis(img));
  _verifierResultatVision(r, 'codes qr');
  return Array.from(r.codes);
}

export function visionPixelHumalis(img: unknown, x: number, y: number) {
  const r = _exigerModuleVisionHumalis().pixel(_octetsImageHumalis(img), Math.trunc(Number(x)), Math.trunc(Number(y)));
  _verifierResultatVision(r, 'pixel');
  return r.pixel;
}

export function visionLargeurHumalis(img: unknown): number {
  if (img && typeof img === 'object' && (img as Record<string, unknown>).__humalisImage && Number.isInteger((img as Record<string, unknown>).largeur)) {
    return (img as { largeur: number }).largeur;
  }
  const r = _exigerModuleVisionHumalis().infos(_octetsImageHumalis(img));
  _verifierResultatVision(r, 'largeur');
  return r.largeur;
}

export function visionHauteurHumalis(img: unknown): number {
  if (img && typeof img === 'object' && (img as Record<string, unknown>).__humalisImage && Number.isInteger((img as Record<string, unknown>).hauteur)) {
    return (img as { hauteur: number }).hauteur;
  }
  const r = _exigerModuleVisionHumalis().infos(_octetsImageHumalis(img));
  _verifierResultatVision(r, 'hauteur');
  return r.hauteur;
}

export async function visionEnregistrerHumalis(img: unknown, cheminBrut: unknown): Promise<void> {
  const { chemin, extension } = _verifierCheminImageHumalis(cheminBrut);
  const racine = _resoudreCheminVision(process.cwd());
  const cible = _resoudreCheminVision(racine, chemin);
  if (cible === racine || !cible.startsWith(racine + _sepCheminVision)) {
    throw new Error("le chemin d'image ne peut pas sortir du projet.");
  }
  const r = _exigerModuleVisionHumalis().encoder(_octetsImageHumalis(img), extension);
  _verifierResultatVision(r, 'enregistrer');
  const octets = r.octets instanceof Uint8Array ? r.octets : new Uint8Array(r.octets);
  const dossier = _dossierCheminVision(cible);
  if (dossier && dossier !== racine) mkdirSync(dossier, { recursive: true });
  writeFileSync(cible, octets);
}
`;

/** Module ES src/humalis/vision.js pour une application web ou bureau (Electron). */
export const VISION_WEB_JS = `// Produit par Humalis : la vision (OpenCV 5.1.0 WebAssembly) dans le navigateur et sur le bureau.
${CORPS_VISION_COMMUN}
const _MIMES_VISION = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

export async function initialiserVisionHumalis() {
  if (_moduleVisionHumalis) return _moduleVisionHumalis;
  if (!_promesseVisionHumalis) {
    _promesseVisionHumalis = (async () => {
      const base = (import.meta.env?.BASE_URL ?? '/').replace(/\\/?$/, '/');
      const urlJs = base + 'humalis/vision/vision-humalis.js';
      const urlWasm = base + 'humalis/vision/vision-humalis.wasm';
      const { default: creer } = await import(/* @vite-ignore */ urlJs);
      _moduleVisionHumalis = await creer({
        locateFile: (f) => (f.endsWith('.wasm') ? urlWasm : base + 'humalis/vision/' + f),
      });
      return _moduleVisionHumalis;
    })();
  }
  return _promesseVisionHumalis;
}

export function visionEnregistrerHumalis(img, cheminBrut) {
  const { chemin, extension } = _verifierCheminImageHumalis(cheminBrut);
  const r = _exigerModuleVisionHumalis().encoder(_octetsImageHumalis(img), extension);
  _verifierResultatVision(r, 'enregistrer');
  const octets = r.octets instanceof Uint8Array ? r.octets : new Uint8Array(r.octets);
  const mime = _MIMES_VISION[extension] || 'application/octet-stream';
  const nom = chemin.split(/[\\\\/]/).pop() || ('image' + extension);
  if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof Blob !== 'undefined') {
    const blob = new Blob([octets], { type: mime });
    const url = URL.createObjectURL(blob);
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = nom;
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export {
  visionGrisHumalis,
  visionRedimensionnerHumalis,
  visionFlouHumalis,
  visionBordsHumalis,
  visionTachesHumalis,
  visionLignesHumalis,
  visionCodesQrHumalis,
  visionPixelHumalis,
  visionLargeurHumalis,
  visionHauteurHumalis,
};
`;
