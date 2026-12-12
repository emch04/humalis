/**
 * Réglages partagés des modèles sur l'appareil (IA5, P2 et P3) :
 * `humalis.modeles.json` à côté du fichier `.humalis`, validation stricte d'URL et d'empreinte SHA-256,
 * et versions épinglées des moteurs permissifs (wllama MIT, ONNX Runtime MIT, ML Kit GenAI Apache 2.0).
 */

import { refusModeleParole } from './parole.js';

export interface ReglageModeleIa {
  adresse: string;
  sha256: string;
  /** Limite de taille en Mo (défaut : 4096 Mo). */
  tailleMaxMo?: number;
  /** « transcrire » : le modèle whisper.cpp (ggml) de « transcrire note dans texte_dit » (IA7). */
  pour?: 'transcrire';
  /** Étiquettes des classes d'un modèle de détection d'objets ONNX (S8 ; par défaut : 80 classes COCO). */
  etiquettes?: string[];
}

export type TableModelesIa = Record<string, ReglageModeleIa>;

export const TAILLE_MAX_MO_DEFAUT = 4096;
export const TAILLE_MAX_MO_PLAFOND = 16384;

export const VERSIONS_IA_APPAREIL = {
  /** wllama (llama.cpp compilé en WebAssembly, licence MIT). */
  wllama: '4.0.0',
  /** ONNX Runtime Web (WebGPU + WASM, licence MIT). */
  onnxRuntimeWeb: '1.31.1',
  /** Android ML Kit GenAI Prompt API (Gemini Nano, licence Apache 2.0). */
  mlkitGenaiPrompt: '1.0.0',
  /** Android ONNX Runtime (licence MIT, Maven Central). */
  onnxRuntimeAndroid: '1.32.0',
} as const;

/** Un texte C s'arrête au premier caractère nul : le modèle jugerait un début de texte, sans que personne le sache. */
export const REFUS_TEXTE_NUL = "Le texte contient un caractère nul (U+0000) : le modèle n'en lirait que le début. Retirez ce caractère avant de le donner au modèle.";
/** Une réponse d'un modèle .onnx est rendue entière ou refusée, jamais coupée. */
export const OCTETS_REPONSE_ONNX = 65_535;
export const REFUS_REPONSE_ONNX_LONGUE = 'La réponse du modèle ONNX fait 64 Kio ou plus : elle est refusée entière, jamais coupée.';
export const REFUS_REPONSE_ONNX_NULLE = 'La réponse du modèle ONNX contient un caractère nul (U+0000) : elle est refusée entière, jamais coupée.';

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
  let transcription: string | undefined;
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) {
    return { table, erreurs: ['humalis.modeles.json doit contenir un objet JSON associant chaque chemin de modèle à { "adresse", "sha256" }.'] };
  }
  for (const [chemin, entree] of Object.entries(brut as Record<string, unknown>)) {
    if (!entree || typeof entree !== 'object' || Array.isArray(entree)) {
      erreurs.push(`humalis.modeles.json : l'entrée « ${chemin} » doit être un objet { "adresse", "sha256" }.`);
      continue;
    }
    const { adresse, sha256, tailleMaxMo, pour, etiquettes } = entree as { adresse?: unknown; sha256?: unknown; tailleMaxMo?: unknown; pour?: unknown; etiquettes?: unknown };
    const refusPour = refusModeleParole(chemin, pour, transcription);
    if (refusPour) {
      erreurs.push(refusPour);
      continue;
    }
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
    let listeEtiquettes: string[] | undefined;
    if (etiquettes !== undefined) {
      if (!Array.isArray(etiquettes) || !etiquettes.every((x) => typeof x === 'string')) {
        erreurs.push(`humalis.modeles.json : « ${chemin} » a un champ « etiquettes » invalide (liste de textes attendue).`);
        continue;
      }
      listeEtiquettes = etiquettes.map((x) => x.trim());
    }
    if (pour === 'transcrire') transcription = chemin;
    table[chemin] = {
      adresse: adresse.trim(),
      sha256: sha256.trim().toLowerCase(),
      ...(maxMo !== undefined ? { tailleMaxMo: maxMo } : {}),
      ...(pour === 'transcrire' ? { pour: 'transcrire' as const } : {}),
      ...(listeEtiquettes !== undefined ? { etiquettes: listeEtiquettes } : {}),
    };
  }
  return { table, erreurs };
}

function echapperChaineGbnf(valeur: string): string {
  const json = JSON.stringify(valeur);
  return json.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Convertit un schéma JSON produit par Humalis (`type` / `donnee`) en grammaire GBNF
 * pour `llama_sampler_init_grammar` (Apple et Android).
 */
export function schemaEnGbnf(schema: Record<string, unknown>): string {
  const regles: string[] = [];
  let compteur = 0;

  const reglePour = (s: Record<string, unknown>, nomForce?: string): string => {
    const nom = nomForce ?? `r${compteur++}`;
    if (Array.isArray(s.anyOf) && s.anyOf.length > 0) {
      const branches = (s.anyOf as Record<string, unknown>[]).map((b) => reglePour(b));
      regles.push(`${nom} ::= ${branches.join(' | ')}`);
      return nom;
    }
    const genre = s.type;
    if (genre === 'null') {
      if (nomForce) regles.push(`${nomForce} ::= null`);
      return nomForce ?? 'null';
    }
    if (genre === 'boolean') {
      if (nomForce) regles.push(`${nomForce} ::= boolean`);
      return nomForce ?? 'boolean';
    }
    if (genre === 'integer') {
      if (nomForce) regles.push(`${nomForce} ::= integer`);
      return nomForce ?? 'integer';
    }
    if (genre === 'number') {
      if (nomForce) regles.push(`${nomForce} ::= number`);
      return nomForce ?? 'number';
    }
    if (genre === 'string') {
      if (Array.isArray(s.enum) && s.enum.length > 0) {
        const choix = (s.enum as unknown[]).filter((v): v is string => typeof v === 'string').map((v) => `"${echapperChaineGbnf(v)}"`);
        regles.push(`${nom} ::= (${choix.join(' | ')})`);
        return nom;
      }
      if (nomForce) regles.push(`${nomForce} ::= string`);
      return nomForce ?? 'string';
    }
    if (genre === 'array') {
      const itemSchema = (s.items && typeof s.items === 'object' ? s.items : { type: 'string' }) as Record<string, unknown>;
      const item = reglePour(itemSchema);
      regles.push(`${nom} ::= "[" ws (${item} ("," ws ${item})*)? ws "]"`);
      return nom;
    }
    if (genre === 'object') {
      const props = (s.properties && typeof s.properties === 'object' ? s.properties : {}) as Record<string, Record<string, unknown>>;
      const cles = Object.keys(props);
      if (cles.length === 0) {
        regles.push(`${nom} ::= "{" ws "}"`);
        return nom;
      }
      const morceaux = cles.map((cle) => {
        const val = reglePour(props[cle]!);
        return `"${echapperChaineGbnf(cle)}" ws ":" ws ${val}`;
      });
      regles.push(`${nom} ::= "{" ws ${morceaux.join(' "," ws ')} ws "}"`);
      return nom;
    }
    if (nomForce) regles.push(`${nomForce} ::= string`);
    return nomForce ?? 'string';
  };

  reglePour(schema, 'root');
  regles.push(
    'ws ::= [ \\t\\n]*',
    'string ::= "\\"" ([^"\\\\\\x7F\\x00-\\x1F] | "\\\\" (["\\\\/bfnrt] | "u" [0-9a-fA-F]{4}))* "\\""',
    'integer ::= ("-"? ([0-9] | [1-9] [0-9]*))',
    'number ::= integer ("." [0-9]+)? ([eE] [+-]? [0-9]+)?',
    'boolean ::= ("true" | "false")',
    'null ::= "null"',
  );
  return `${regles.join('\n')}\n`;
}

export function grammairesGbnfDe(schemas: Record<string, Record<string, unknown>> | undefined): Record<string, string> {
  if (!schemas) return {};
  const out: Record<string, string> = {};
  for (const [nom, s] of Object.entries(schemas)) {
    out[nom] = schemaEnGbnf(s);
  }
  return out;
}
