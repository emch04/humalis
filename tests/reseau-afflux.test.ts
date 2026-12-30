import { spawn } from 'node:child_process';
import { connect, createServer } from 'node:net';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';

const portLibre = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)); }); });
const pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Un client qui envoie plus vite que le programme ne lit : le système le fait patienter, la mémoire du programme ne grossit pas. */
describe('un serveur TCP et un client qui l’inonde de lignes', () => {
  it('garde peu de lignes d’avance, ne perd rien et reste debout', async () => {
    const port = await portLibre();
    const { application, diagnostics } = compiler([
      'programme :',
      `    ecouter en tcp sur le port ${port} avec client :`,
      '        attendre 3 secondes',
      '        variable total = 0',
      '        repeter 200000 fois :',
      '            recevoir de client dans ligne',
      '            changer total par total + longueur de ligne',
      '        envoyer total a client',
    ].join('\n'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'afflux-'));
    const fichier = join(dossier, 'programme.mjs');
    writeFileSync(fichier, genererProgramme(application!, { nom: 'afflux', source: 'afflux.humalis' }).get('programme.mjs')!);
    const programme = spawn(process.execPath, ['--max-old-space-size=200', fichier], { stdio: ['ignore', 'ignore', 'pipe'] });
    let erreurs = '', fini = false;
    programme.stderr.on('data', (d) => { erreurs += d; });
    programme.once('exit', () => { fini = true; });
    try {
      let client = connect(port, '127.0.0.1');
      for (let essai = 0; essai < 50; essai++) {
        const ouvert = await new Promise<boolean>((ok) => { client.once('connect', () => ok(true)); client.once('error', () => ok(false)); });
        if (ouvert) break;
        await pause(100);
        client = connect(port, '127.0.0.1');
      }
      client.on('error', () => {});
      let reponse = '';
      client.on('data', (d) => { reponse += d; });
      const bloc = Buffer.from('a\n'.repeat(100_000));
      let envoyes = 0, retenu = false;
      const debut = Date.now();
      while (!fini && !retenu && Date.now() - debut < 2500) {
        const parti = client.write(bloc);
        envoyes += bloc.length;
        if (!parti) retenu = !(await Promise.race([new Promise<boolean>((ok) => client.once('drain', () => ok(true))), pause(1000).then(() => false)]));
      }
      expect(fini, erreurs.slice(0, 200)).toBe(false);
      expect(retenu).toBe(true);
      // Les tampons du système en gardent une part ; sans retenue, des dizaines de mégaoctets passaient.
      expect(envoyes).toBeLessThan(20_000_000);
      for (let essai = 0; essai < 200 && !reponse.includes('\n'); essai++) await pause(50);
      expect(reponse.trim()).toBe('200000');
      client.destroy();
    } finally {
      programme.kill('SIGKILL');
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 40_000);
});
