import { beforeAll, describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Un vrai serveur produit, et des demandes minuscules qui veulent lui prendre tout son temps : un seul inconnu ne doit arrêter le serveur
 * pour personne. Chaque demande a deux secondes, pendant lesquelles un autre visiteur doit être servi.
 */
const SOURCE = `serveur "carnet" :
    donnee message :
        texte : texte
    route "messages" :
        tout le monde peut creer message
        tout le monde peut lire message

page "accueil" :
    titre "Messages"
`;
const PIEGES: Record<string, string> = {
  'apostrophe, or, select': "' or select ", 'apostrophe, or': "' or ", 'update en commentaires': "';update/**/a/**/", 'drop en commentaires': "';drop/**/", 'commentaires jamais fermés': "' or union/* ", 'espaces': "'" + ' '.repeat(40),
  'union': 'union/**/', 'balise': '<a on', 'chevrons': '<', 'script': '<script ', 'javascript': 'javascript ', 'remonter': '../', 'accolade': '${', 'parenthèse': '$(', 'or et chiffres': 'or 1111 ', 'pour cent': '%27%20or%20select%20',
};
const SCENARIO = (stockages: string[]) => String.raw`
import { spawn } from 'node:child_process';
if (process.argv[2] === 'serveur') {
  const { createMemoryUsersStore } = await import('@astratra/saas-kit');
  const { creerServeur } = await import('./dist/src/serveur.js');
  const { creerStockageMemoire } = await import('./dist/src/humalis/stockage.js');
  console.warn = () => {}; console.error = () => {};
  const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore: createMemoryUsersStore(), stockages: { ${stockages.map((s) => `${s}: creerStockageMemoire()`).join(', ')} } });
  const http = (app.listen ? app : app.app).listen(0, '127.0.0.1', () => console.log('port ' + http.address().port));
} else {
  let enfant;
  // Le serveur est un autre programme : bloqué, il est arrêté, et un neuf prend la suite.
  const demarrer = () => new Promise((ok) => {
    enfant = spawn(process.execPath, [process.argv[1], 'serveur'], { env: { ...process.env, HUMALIS_LIMITE_API: '10000' }, stdio: ['ignore', 'pipe', 'inherit'] });
    enfant.stdout.on('data', (d) => { const p = /port (\d+)/.exec(String(d)); if (p) ok('http://127.0.0.1:' + p[1]); });
  });
  let base = await demarrer();
  const r = {};
  for (const [nom, morceau] of Object.entries(${JSON.stringify(PIEGES)})) for (const ou of ['corps', 'adresse']) {
    const texte = morceau.repeat(Math.ceil((ou === 'corps' ? 60000 : 6000) / morceau.length));
    const debut = Date.now(), signal = AbortSignal.timeout(2000);
    const statut = await (ou === 'corps'
      ? fetch(base + '/api/messages', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texte }) })
      : fetch(base + '/api/messages?q=' + texte.replace(/[ <>]/g, (c) => encodeURIComponent(c)).slice(0, 12000), { signal })).then((x) => x.status, () => 0);
    r[nom + ', ' + ou] = { statut, corps: { bloque: statut === 0, ms: Date.now() - debut } };
    if (statut === 0) { enfant.kill('SIGKILL'); base = await demarrer(); }
  }
  enfant.kill('SIGKILL');
  console.log(JSON.stringify(r));
}
`;

describe('une petite demande ne coûte jamais cher au serveur', () => {
  let r: Record<string, { statut: number; corps: { bloque: boolean; ms: number } }>;
  beforeAll(() => { r = jouer(SOURCE, 'attaques-cout', SCENARIO, 'memoire') as never; }, 240_000);
  it('chaque piège est lu en moins de deux secondes, dans le corps comme dans l’adresse, sans être connecté', () => {
    expect(Object.entries(r).filter(([, x]) => x.corps.bloque).map(([nom]) => nom)).toEqual([]);
    expect(Object.keys(r)).toHaveLength(Object.keys(PIEGES).length * 2);
    expect(Math.max(...Object.values(r).map((x) => x.corps.ms))).toBeLessThan(1000);
  });
});
