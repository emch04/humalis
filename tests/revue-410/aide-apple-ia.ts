/**
 * Revue 4.1.0 — banc commun des essais de l'IA de l'appareil sur iPhone, iPad et Mac : le vrai `IaAppareil.swift`
 * produit se compile avec `swiftc` et se lance sur ce Mac. Le dossier personnel est celui de l'essai
 * (`CFFIXED_USER_HOME` : `HOME` seul est ignoré par macOS).
 *
 * Quand le programme emploie un modèle .gguf, le fichier produit importe le paquet `LlamaHumalis`. Le banc le fournit
 * avec l'en-tête produit (`llama_humalis.h`) et un faux moteur en C : il note la consigne et l'invite qu'il reçoit, et
 * rend la réponse écrite dans un fichier. Tout le Swift au-dessus est le vrai.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { compiler } from '../../src/compilateur.js';

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
export const SWIFT_PRET = process.platform === 'darwin' && spawnSync(SWIFTC, ['--version']).status === 0;

const STUBS_SWIFT = `import Foundation
struct FichierChoisi: Sendable { let nom: String; let taille: Double; let type: String; let apercu: String?; let mime: String; let url: URL }
enum GenreMessage { case info, erreur, avertissement, reussite }
@MainActor enum Messages { static let commun = MessagesImpl() }
@MainActor final class MessagesImpl { var recus: [String] = []; func afficher(_ t: String, _ g: GenreMessage) { recus.append(t) } }
`;

/** Le faux moteur : la consigne et l'invite reçues vont dans FAUX_LLAMA_RECU, la réponse vient de FAUX_LLAMA_REPONSE. */
const FAUX_LLAMA_C = `#include "llama_humalis.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

void humalis_llama_init(const char *dossier) { (void)dossier; }

int humalis_llama_generer(const char *chemin, const char *consigne, const char *invite, const char *grammaire, int max_tokens,
                          humalis_llama_morceau_cb cb, void *ctx, char *erreur, int erreur_cap) {
    (void)chemin; (void)grammaire; (void)max_tokens; (void)erreur; (void)erreur_cap;
    const char *recu = getenv("FAUX_LLAMA_RECU");
    if (recu) {
        FILE *f = fopen(recu, "w");
        if (f) { fprintf(f, "%s\\n---INVITE---\\n%s", consigne ? consigne : "", invite ? invite : ""); fclose(f); }
    }
    static char reponse[65536];
    reponse[0] = 0;
    const char *source = getenv("FAUX_LLAMA_REPONSE");
    FILE *g = source ? fopen(source, "r") : NULL;
    if (g) { size_t n = fread(reponse, 1, sizeof(reponse) - 1, g); reponse[n] = 0; fclose(g); }
    if (cb) cb(reponse, ctx);
    return 0;
}
`;

export interface BancApple {
  dossier: string;
  /** Le dossier personnel de l'essai. */
  home: string;
  iaAppareil: string;
  lancer: (args?: string[], env?: Record<string, string>, delaiMs?: number) => Promise<{ status: number | null; stdout: string; stderr: string; expire: boolean }>;
}

export function bancIaApple(nom: string, source: string, modelesIa: Record<string, unknown>, principal: string): BancApple {
  const r = compiler(source);
  const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
  if (erreurs.length > 0) throw new Error(erreurs.join('\n'));
  const fichiers = genererProjetApple(r.application!, { nom, source: `${nom}.humalis`, modelesIa } as never).fichiers;
  const lire = (fin: string) => {
    const trouve = [...fichiers.entries()].find(([k]) => k.endsWith('/' + fin));
    if (!trouve) throw new Error(`fichier produit absent : ${fin}`);
    return trouve[1] as string;
  };
  const iaAppareil = lire('IaAppareil.swift');
  const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), `humalis-r410-apple-${nom}-`));
  const home = join(dossier, 'home');
  mkdirSync(home, { recursive: true });
  const sources = ['Valeurs.swift', 'Formats.swift', 'TelechargementBorne.swift'];
  for (const s of sources) writeFileSync(join(dossier, s), lire(s));
  writeFileSync(join(dossier, 'IaAppareil.swift'), iaAppareil);
  writeFileSync(join(dossier, 'Stubs.swift'), STUBS_SWIFT);
  writeFileSync(join(dossier, 'main.swift'), principal);
  const options: string[] = [];
  if (/^import LlamaHumalis$/m.test(iaAppareil)) {
    const paquet = join(dossier, 'LlamaHumalis');
    mkdirSync(paquet, { recursive: true });
    writeFileSync(join(paquet, 'llama_humalis.h'), lire('llama_humalis.h'));
    writeFileSync(join(paquet, 'module.modulemap'), 'module LlamaHumalis {\n    header "llama_humalis.h"\n    export *\n}\n');
    writeFileSync(join(paquet, 'faux_llama.c'), FAUX_LLAMA_C);
    const c = spawnSync('clang', ['-c', join(paquet, 'faux_llama.c'), '-I', paquet, '-o', join(paquet, 'faux_llama.o')], { encoding: 'utf8' });
    if (c.status !== 0) throw new Error(`clang (faux moteur) :\n${c.stderr}`);
    options.push('-I', paquet, join(paquet, 'faux_llama.o'));
  }
  const comp = spawnSync(SWIFTC, [
    '-swift-version', '6', '-o', join(dossier, 'essai'), ...options,
    ...[...sources, 'IaAppareil.swift', 'Stubs.swift', 'main.swift'].map((s) => join(dossier, s)),
  ], { encoding: 'utf8', timeout: 300_000 });
  if (comp.status !== 0) throw new Error(`swiftc :\n${comp.stderr}`);

  const lancer: BancApple['lancer'] = (args = [], env = {}, delaiMs = 40_000) => new Promise((ok) => {
    const p = spawn(join(dossier, 'essai'), args, { cwd: dossier, env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home, ...env } });
    let stdout = '';
    let stderr = '';
    let expire = false;
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    const minuteur = setTimeout(() => { expire = true; p.kill('SIGKILL'); }, delaiMs);
    p.on('close', (status) => { clearTimeout(minuteur); ok({ status, stdout, stderr, expire }); });
  });
  return { dossier, home, iaAppareil, lancer };
}
