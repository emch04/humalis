import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { VERSIONS_SERVEUR } from '../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

/**
 * Les aides des essais de l'IA : le module produit chargé là où ses paquets (@astratra/ai, @astratra/resilience) sont
 * installés, et un faux service au format de discussion compatible OpenAI, local, dont chaque adresse a son
 * comportement (/bon/v1, /panne/v1…).
 */

/** Charge src/humalis/ia.ts produit, dans un dossier où les paquets du pack sont installés. */
export async function chargerModuleIa(source: string): Promise<Record<string, any>> {
  const dossier = dossierDEssai('humalis-ia-module');
  mkdirSync(dossier, { recursive: true });
  writeFileSync(
    join(dossier, 'package.json'),
    JSON.stringify({ name: 'essai-ia', private: true, type: 'module', dependencies: { '@astratra/ai': VERSIONS_SERVEUR.ai, '@astratra/resilience': VERSIONS_SERVEUR.resilience } }, null, 2),
  );
  installerSiBesoin(dossier);
  const fichier = join(dossier, `ia-${createHash('sha256').update(source).digest('hex').slice(0, 12)}.ts`);
  writeFileSync(fichier, source);
  return import(/* @vite-ignore */ fichier);
}

/** Une réponse Express réduite : ce que creerIa utilise. `fermer()` joue la page qui s'en va. */
export function fausseReponse() {
  const r = { statut: 200, entetes: {} as Record<string, string>, morceaux: [] as string[], json: undefined as unknown, fini: false, fermeture: [] as (() => void)[] };
  const res = {
    status(s: number) { r.statut = s; return res; },
    json(corps: unknown) { r.json = corps; r.fini = true; return res; },
    writeHead(s: number, entetes: Record<string, string>) { r.statut = s; r.entetes = entetes; return res; },
    write(morceau: string) { r.morceaux.push(morceau); return true; },
    end() { r.fini = true; return res; },
    on(evenement: string, f: () => void) { if (evenement === 'close') r.fermeture.push(f); return res; },
  };
  return { r, res, fermer: () => r.fermeture.forEach((f) => f()) };
}

/** Les messages envoyés à la page : { t } pour un morceau de texte, { erreur } pour la fin en erreur. */
export const messages = (morceaux: string[]) => morceaux.map((m) => JSON.parse(m.replace(/^data: /, '').trim()) as { t?: string; erreur?: string });
export const texteRecu = (morceaux: string[]) => messages(morceaux).map((m) => m.t ?? '').join('');

export type Comportement = (res: ServerResponse, req: IncomingMessage) => void;

/** Une réponse en flux, morceau par morceau, au format de Gemini (streamGenerateContent?alt=sse). */
export const enFluxGemini = (morceaux: string[], fin: string | null = 'STOP'): Comportement => (res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  morceaux.forEach((t, i) => res.write(`data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts: t ? [{ text: t }] : [] }, ...(i === morceaux.length - 1 && fin ? { finishReason: fin } : {}) }] })}\r\n\r\n`));
  res.end();
};

/** Une réponse en flux au format Responses (OpenAI, Open Responses) : événements nommés, puis response.completed. */
export const enFluxResponses = (morceaux: string[], options: { refus?: boolean } = {}): Comportement => (res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const ev = (type: string, donnees: Record<string, unknown>) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...donnees })}\n\n`);
  ev('response.created', { response: { id: 'resp_1', status: 'in_progress', output: [] } });
  ev('response.output_item.added', { output_index: 0, item: { id: 'msg_1', type: 'message', role: 'assistant', content: [] } });
  for (const t of morceaux) if (t) ev(options.refus ? 'response.refusal.delta' : 'response.output_text.delta', { output_index: 0, item_id: 'msg_1', content_index: 0, delta: t });
  ev('response.completed', { response: { id: 'resp_1', status: 'completed', ...(options.refus ? { incomplete_details: { reason: 'content_filter' } } : {}), usage: { input_tokens: 3, output_tokens: morceaux.length } } });
  res.end();
};

/** Une réponse en flux au format Messages d'Anthropic : message_start, blocs, message_delta, message_stop. */
export const enFluxAnthropic = (morceaux: string[], fin = 'end_turn'): Comportement => (res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const ev = (type: string, donnees: Record<string, unknown>) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...donnees })}\n\n`);
  ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', content: [], usage: { input_tokens: 3, output_tokens: 0 } } });
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  for (const t of morceaux) if (t) ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t } });
  ev('content_block_stop', { index: 0 });
  ev('message_delta', { delta: { stop_reason: fin }, usage: { output_tokens: morceaux.length } });
  ev('message_stop', {});
  res.end();
};

/** Une réponse en flux, morceau par morceau, au format compatible OpenAI. */
export const enFlux = (morceaux: string[], fin: string | null = 'stop'): Comportement => (res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  morceaux.forEach((t, i) => res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: t }, finish_reason: i === morceaux.length - 1 ? fin : null }] })}\n\n`));
  res.end('data: [DONE]\n\n');
};

export interface FauxService {
  adresse: string;
  recus: { chemin: string; autorisation?: string; entetes: Record<string, string | string[] | undefined>; corps: Record<string, unknown> }[];
  comportement: Record<string, Comportement>;
  fermer(): Promise<void>;
}

/** Le faux service : l'adresse /<nom>/v1/chat/completions joue `comportement[nom]`. */
export async function fauxService(): Promise<FauxService> {
  const recus: FauxService['recus'] = [];
  const comportement: Record<string, Comportement> = {};
  const sockets = new Set<import('node:net').Socket>();
  const serveur: Server = createServer((req, res) => {
    const m: Buffer[] = [];
    req.on('data', (d: Buffer) => m.push(d));
    req.on('end', () => {
      let corps: Record<string, unknown> = {};
      try { corps = JSON.parse(Buffer.concat(m).toString()); } catch { /* un corps illisible reste vide */ }
      recus.push({ chemin: req.url ?? '', autorisation: req.headers.authorization, entetes: req.headers, corps });
      const [, nom] = /^\/([^/]+)\//.exec(req.url ?? '') ?? [];
      const jouer = comportement[nom ?? ''];
      if (jouer) jouer(res, req);
      else { res.writeHead(404); res.end(); }
    });
  });
  serveur.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
  return {
    adresse: `http://127.0.0.1:${(serveur.address() as { port: number }).port}`,
    recus,
    comportement,
    fermer: () => new Promise<void>((ok) => { for (const s of sockets) s.destroy(); serveur.close(() => ok()); }),
  };
}
