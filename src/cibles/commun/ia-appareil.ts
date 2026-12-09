/**
 * Réglages partagés des modèles sur l'appareil (IA5, P2 et P3) :
 * `humalis.modeles.json` à côté du fichier `.humalis`, validation stricte d'URL et d'empreinte SHA-256,
 * et versions épinglées des moteurs permissifs (wllama MIT, ONNX Runtime MIT, ML Kit GenAI Apache 2.0).
 */

export interface ReglageModeleIa {
  adresse: string;
  sha256: string;
  /** Limite de taille en Mo (défaut : 4096 Mo). */
  tailleMaxMo?: number;
}

export type TableModelesIa = Record<string, ReglageModeleIa>;

export const TAILLE_MAX_MO_DEFAUT = 4096;
export const TAILLE_MAX_MO_PLAFOND = 16384;

export const VERSIONS_IA_APPAREIL = {
  /** wllama (llama.cpp compilé en WebAssembly, licence MIT). */
  wllama: '3.13.0',
  /** ONNX Runtime Web (WebGPU + WASM, licence MIT). */
  onnxRuntimeWeb: '1.31.1',
  /** Android ML Kit GenAI Prompt API (Gemini Nano, licence Apache 2.0). */
  mlkitGenaiPrompt: '1.0.0',
} as const;

const MOTIF_SHA256 = /^[0-9a-f]{64}$/i;

export function estSha256Valide(valeur: unknown): valeur is string {
  return typeof valeur === 'string' && MOTIF_SHA256.test(valeur.trim());
}

export function estAdresseModeleSure(adresse: string, autoriserLocal = false): boolean {
  let url: URL;
  try {
    url = new URL(adresse);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol === 'https:') return true;
  if (autoriserLocal && url.protocol === 'http:') {
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]' || url.hostname === '10.0.2.2';
  }
  return false;
}

/** Valide un manifeste `humalis.modeles.json` lu par la CLI. Retourne la table nettoyée et d'éventuelles erreurs lisibles. */
export function validerTableModelesIa(brut: unknown, autoriserLocal = false): { table: TableModelesIa; erreurs: string[] } {
  const table: TableModelesIa = {};
  const erreurs: string[] = [];
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) {
    return { table, erreurs: ['humalis.modeles.json doit contenir un objet JSON associant chaque chemin de modèle à { "adresse", "sha256" }.'] };
  }
  for (const [chemin, entree] of Object.entries(brut as Record<string, unknown>)) {
    if (!entree || typeof entree !== 'object' || Array.isArray(entree)) {
      erreurs.push(`humalis.modeles.json : l'entrée « ${chemin} » doit être un objet { "adresse", "sha256" }.`);
      continue;
    }
    const { adresse, sha256, tailleMaxMo } = entree as { adresse?: unknown; sha256?: unknown; tailleMaxMo?: unknown };
    if (typeof adresse !== 'string' || !estAdresseModeleSure(adresse, autoriserLocal)) {
      erreurs.push(`humalis.modeles.json : « ${chemin} » doit utiliser une adresse https:// valide (jamais http:// vers l'extérieur).`);
      continue;
    }
    if (!estSha256Valide(sha256)) {
      erreurs.push(`humalis.modeles.json : « ${chemin} » demande une empreinte sha256 de 64 caractères hexadécimaux.`);
      continue;
    }
    let maxMo: number | undefined;
    if (tailleMaxMo !== undefined) {
      if (typeof tailleMaxMo !== 'number' || !Number.isInteger(tailleMaxMo) || tailleMaxMo < 1 || tailleMaxMo > TAILLE_MAX_MO_PLAFOND) {
        erreurs.push(`humalis.modeles.json : « ${chemin} » a un « tailleMaxMo » invalide (entier de 1 à ${TAILLE_MAX_MO_PLAFOND}).`);
        continue;
      }
      maxMo = tailleMaxMo;
    }
    table[chemin] = { adresse: adresse.trim(), sha256: sha256.trim().toLowerCase(), ...(maxMo !== undefined ? { tailleMaxMo: maxMo } : {}) };
  }
  return { table, erreurs };
}
