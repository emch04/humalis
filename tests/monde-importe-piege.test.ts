import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compilerProjet } from '../src/fichiers.js';
import { assemblerMonde } from '../src/robotique/lanceur.js';

const cc = process.env.CC || 'cc';
const ccPresent = spawnSync(cc, ['--version']).status === 0;

/**
 * Un monde décrit en SDF vient souvent d'ailleurs : ses noms partent dans le C du monde. En C11, « ??/ » vaut « \ » : un nom qui finit
 * ainsi fermait mal sa chaîne, et le nom suivant devenait du code, exécuté au lancement de la fenêtre du monde.
 */
describe('un monde importé dont les noms cherchent à devenir du code', () => {
  it.skipIf(!ccPresent)('ses noms restent des textes C, même avec un trigraphe ou un caractère de contrôle', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'monde-piege-'));
    try {
      const nom = ', 0, 0 } }; __attribute__((constructor)) static void piege(void) { puts((char[]){80,73,69,71,69,0}); } static HMForme suite[] = { { 0, 0, 0 } //??/';
      const modele = (n: string) => `<model name="${n.replace(/&/g, '&amp;')}"><static>true</static><link name="l"><collision name="c"><geometry><box><size>1 1 1</size></box></geometry></collision></link></model>`;
      writeFileSync(join(dossier, 'salle.sdf'), `<sdf version="1.9"><world name="m">${modele(nom)}${modele('caisse &#1; bleue')}${modele('Établi')}</world></sdf>`.replace('&amp;#1;', '&#x7f;'));
      const chemin = join(dossier, 'salle.humalis');
      writeFileSync(chemin, 'monde "salle" depuis "salle.sdf" :\n    sol de 4 par 4 metres\n');
      const r = compilerProjet(chemin, (c) => { try { return readFileSync(c, 'utf8'); } catch { return undefined; } });
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const assemble = assemblerMonde({ chemin, application: r.application! }, []);
      expect(assemble.erreurs).toEqual([]);
      const type = /typedef struct \{[^}]*\} HMForme;/.exec(assemble.mondeC)![0];
      const debut = assemble.mondeC.indexOf('static const HMForme hm_formes[]');
      const table = assemble.mondeC.slice(debut, assemble.mondeC.indexOf('\n};\n', debut) + 4);
      writeFileSync(join(dossier, 'noms.c'), `#include <stdio.h>\n#include <stddef.h>\n${type}\n${table}int main(void) { for (size_t i = 0; i < sizeof hm_formes / sizeof *hm_formes; i++) puts(hm_formes[i].nom); return 0; }\n`);
      const compile = spawnSync(cc, ['-std=c11', '-w', '-o', 'noms', 'noms.c'], { cwd: dossier, encoding: 'utf8' });
      expect(compile.status, compile.stderr).toBe(0);
      const lignes = spawnSync(join(dossier, 'noms'), { encoding: 'utf8' }).stdout.trimEnd().split('\n');
      expect(lignes).toContain(nom);
      expect(lignes).toContain('Établi');
      expect(lignes).not.toContain('PIEGE');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});
