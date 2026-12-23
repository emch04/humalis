import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

// Sur Apple, un calcul qui choisit entre une liste gardée (sans sorte connue) et les fiches d'une API : Swift refusait les deux sortes.
const SOURCE = `source "api" :
    adresse "https://api.exemple.fr"
    session astratra
    donnee seance :
        id : texte
        duree : nombre
    donnee lot :
        seances : liste de seance

    route "seances" :
        lire un lot

variable gardees = [] avec partagee
variable lue = rien avec partagee

page "accueil" :
    titre "A"
    calcul vues = gardees si (gardees n'est pas vide ou lue est rien) sinon lue.seances
    quand la page se charge :
        envoyer requete vers "seances" de la source "api" dans lue
        si lue n'est pas rien :
            variable reunies = []
            pour chaque r dans lue.seances :
                ajouter r a reunies
            changer gardees par reunies
    pour chaque v dans vues :
        texte v.id
`;
const mac = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;

describe('un choix entre deux listes de sortes différentes, sur Apple', () => {
  const { application, diagnostics } = compiler(SOURCE);
  const fichiers = [...(genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never).fichiers as Map<string, unknown>)].filter(([n, c]) => n.endsWith('.swift') && typeof c === 'string');
  it('la deuxième prend la sorte de la première', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(fichiers.map(([, c]) => String(c)).join('\n')).toMatch(/private var vues: [^\n]*\? Partage\.commun\.gardees : [^\n]*convertirHumalis\(/);
  });
  it.skipIf(!mac)('le projet passe dans le compilateur de Swift', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-choix-'));
    try {
      const noms = fichiers.map(([, c], i) => { const f = join(d, `f${i}.swift`); writeFileSync(f, String(c)); return f; });
      const r = spawnSync('xcrun', ['swiftc', '-typecheck', '-swift-version', '6', '-parse-as-library', '-target', 'arm64-apple-macos15.0', ...noms], { encoding: 'utf8', timeout: 200_000 });
      expect(r.stderr.split('\n').filter((l) => /^\S+: error:/.test(l)).slice(0, 5)).toEqual([]);
      expect(r.status).toBe(0);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});
