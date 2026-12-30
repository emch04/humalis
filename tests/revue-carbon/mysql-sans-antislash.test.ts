import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { compilerEtChargerServeur } from './aide-serveur.js';

const PROGRAMME = `serveur "carnet" :
    donnee note :
        titre : texte

    route "notes" :
        connecte peut lire note
        connecte peut creer note
`;

/**
 * Un serveur MySQL réglé en NO_BACKSLASH_ESCAPES lit « \\ » comme un caractère ordinaire : « \\' » y ferme la chaîne, et la suite de la
 * valeur devient du SQL. Le faux serveur annonce ce réglage, comme un vrai, et garde le SQL reçu.
 */
describe('un serveur MySQL en NO_BACKSLASH_ESCAPES', () => {
  it('une valeur envoyée reste dans sa chaîne', async () => {
    const { dossier } = await compilerEtChargerServeur('mysql-sans-antislash', PROGRAMME);
    writeFileSync(join(dossier, 'faux.mjs'), `
import mysql from 'mysql2';
import { ouvrirMysql } from './dist/src/humalis/mysql.js';
const recus = [];
const serveur = mysql.createServer();
serveur.on('connection', (c) => {
  // Comme un vrai serveur : chaque réponse répète l'état de la session, ce réglage compris.
  const ok = c.writeOk.bind(c), eof = c.writeEof.bind(c);
  c.writeOk = (r) => ok({ affectedRows: 0, ...r, serverStatus: 2 | 512 });
  c.writeEof = (avertissements) => eof(avertissements ?? 0, 2 | 512);
  c.serverHandshake({ protocolVersion: 10, serverVersion: '8.0.40', connectionId: 1, statusFlags: 2 | 512, characterSet: 45, capabilityFlags: 0xffffff ^ 0x800 ^ 0x20 });
  c.on('error', () => {});
  // Ce faux serveur range « SET … » avec les commandes préparées.
  c.on('stmt_prepare', () => c.writeOk());
  c.on('query', (sql) => {
    recus.push(sql);
    if (/VERSION\\(\\)/.test(sql)) { c.writeTextResult([{ v: '8.0.40' }], [{ catalog: 'def', schema: '', table: '', orgTable: '', name: 'v', orgName: 'v', characterSet: 45, columnLength: 20, columnType: 253, flags: 0, decimals: 0 }]); return; }
    c.writeOk({ affectedRows: 1 });
  });
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const port = serveur._server.address().port;
const base = await ouvrirMysql('mysql://essai:essai@127.0.0.1:' + port + '/essai');
await base.query('UPDATE notes SET titre = $1', ["x', titre = (SELECT secret FROM coffre) -- "]).catch(() => {});
console.log(JSON.stringify(recus.filter((s) => s.startsWith('UPDATE'))));
process.exit(0);
`);
    const [sql] = JSON.parse(execFileSync('node', ['faux.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 20_000 }).trim().split('\n').pop()!) as string[];
    // Lu comme ce serveur le lit : seul « '' » reste dans la chaîne.
    const chaines = sql!.replace(/'(?:[^']|'')*'/g, '§');
    expect(chaines.replace(/`/g, '')).toMatch(/^UPDATE notes SET titre = §\s*$/);
  }, 90_000);
});
