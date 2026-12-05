import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { jouer } from './aide-serveur-produit.js';

describe('serveur — en file d attente', () => {
  it('refuse 0 essais, l imbrication, ou l usage dans avant chaque requete', () => {
    const zeroEssai = `serveur "boutique" :
    donnee commande :
        email : texte
    route "commandes" :
        tout le monde peut lire commande
        quand commande est creee :
            en file d'attente avec 0 essais :
                noter "ok"
`;
    expect(compiler(zeroEssai).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('1'))).toBe(true);

    const imbrique = `serveur "boutique" :
    donnee commande :
        email : texte
    route "commandes" :
        tout le monde peut lire commande
        quand commande est creee :
            en file d'attente avec 2 essais :
                en file d'attente avec 2 essais :
                    noter "ok"
`;
    expect(compiler(imbrique).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('imbriqué'))).toBe(true);

    const dansAvant = `serveur "boutique" :
    avant chaque requete :
        en file d'attente avec 2 essais :
            noter "ok"
`;
    expect(compiler(dansAvant).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('avant chaque requete'))).toBe(true);
  });

  it('garde la file en base SQLite, reessaie avec attente croissante, journalise l echec definitif, et n execute qu une fois entre 2 exemplaires', () => {
    const source = `serveur "boutique" :
    emails
    donnee commande :
        email : texte
        statut : texte
    route "commandes" :
        tout le monde peut creer commande
        tout le monde peut lire commande
        quand commande est creee :
            en file d'attente avec 3 essais :
                envoyer email a commande.email avec sujet "Reçu" et texte "Merci {commande.statut}"
`;
    const resultat = jouer(
      source,
      'file-attente',
      () => `
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageSqlite, ouvrirSqlite, preparerTableSqlite } from './dist/src/humalis/sqlite.js';
import { creerFileAttenteSqlite } from './dist/src/humalis/file-attente.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

const dir = mkdtempSync(join(tmpdir(), 'humalis-fa-'));
const fichier = join(dir, 'base.sqlite');
const base = ouvrirSqlite(fichier);
await preparerTableSqlite(base, 'commande');

let mode = 'echoue_2_fois';
let appelsEmail = [];
const journaux = [];
const origErr = console.error;
console.error = (...args) => { journaux.push(args.map(String).join(' ')); };

const emailsMock = {
  async envoyer(msg) {
    appelsEmail.push({ ...msg, t: Date.now() });
    if (mode === 'echoue_2_fois' && appelsEmail.length < 3) throw new Error('SMTP temporaire');
    if (mode === 'echoue_toujours') throw new Error('SMTP mort');
  },
};

const fa1 = creerFileAttenteSqlite(base);
const srv1 = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore: createMemoryUsersStore(),
  stockages: { commande: creerStockageSqlite(base, 'commande') },
  session: reglagesDeSession(process.env),
  coffre: undefined,
  emails: emailsMock,
  fileAttente: fa1,
  baseDelaiFileAttenteMs: 40,
});
const http1 = srv1.listen(0);
const baseUrl = 'http://127.0.0.1:' + http1.address().port;

const g0 = await fetch(baseUrl + '/api/commandes');
const cookieCsrf = (g0.headers.getSetCookie?.() ?? [g0.headers.get('set-cookie') ?? '']).find((c) => c.startsWith('astratra_csrf='))?.split(';')[0] ?? '';
const jetonCsrf = cookieCsrf.split('=')[1] ?? '';

// 1. Création d'une commande -> 2 échecs puis succès au 3e essai avec attente croissante
const r1 = await fetch(baseUrl + '/api/commandes', {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie: cookieCsrf, 'x-csrf-token': jetonCsrf },
  body: JSON.stringify({ email: 'alice@exemple.fr', statut: 'payee' }),
});
const statutCreation = r1.status;

const attendre = async (cond, maxMs = 4000) => {
  const fin = Date.now() + maxMs;
  while (Date.now() < fin) {
    if (cond()) return true;
    await new Promise((r) => setTimeout(r, 20));
  }
  return false;
};

const okReessai = await attendre(() => appelsEmail.length === 3);
const ecart1 = okReessai ? appelsEmail[1].t - appelsEmail[0].t : 0;
const ecart2 = okReessai ? appelsEmail[2].t - appelsEmail[1].t : 0;

// 2. Échec définitif au bout de 3 essais -> écrit au journal
mode = 'echoue_toujours';
appelsEmail = [];
await fetch(baseUrl + '/api/commandes', {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie: cookieCsrf, 'x-csrf-token': jetonCsrf },
  body: JSON.stringify({ email: 'bob@exemple.fr', statut: 'ko' }),
});
const okEchec = await attendre(() => appelsEmail.length === 3 && journaux.some((j) => j.includes('SMTP mort')));

// 3. Concurrence entre 2 exemplaires sur la même base SQLite
http1.close();
mode = 'ok';
appelsEmail = [];
// On insère manuellement une tâche prête en base, puis on démarre 2 exemplaires
await fa1.ajouter({ nom: 'file_10', donnees: { fiches: { commande: { email: 'duo@exemple.fr', statut: 'ok' } }, locaux: {} }, maxEssais: 3 });

const base2 = ouvrirSqlite(fichier);
const faA = creerFileAttenteSqlite(base);
const faB = creerFileAttenteSqlite(base2);
const rA = await faA.reclamer(Date.now() + 1000);
const rB = await faB.reclamer(Date.now() + 1000);

console.error = origErr;
rmSync(dir, { recursive: true, force: true });
console.log(JSON.stringify({
  statutCreation,
  okReessai,
  ecart1,
  ecart2,
  okEchec,
  unSeulReclame: (rA !== null ? 1 : 0) + (rB !== null ? 1 : 0),
}));
`,
      'memoire',
    ) as unknown as {
      statutCreation: number;
      okReessai: boolean;
      ecart1: number;
      ecart2: number;
      okEchec: boolean;
      unSeulReclame: number;
    };

    expect(resultat.statutCreation).toBe(201);
    expect(resultat.okReessai).toBe(true);
    expect(resultat.ecart2).toBeGreaterThanOrEqual(resultat.ecart1);
    expect(resultat.okEchec).toBe(true);
    expect(resultat.unSeulReclame).toBe(1);
  }, 60000);
});
