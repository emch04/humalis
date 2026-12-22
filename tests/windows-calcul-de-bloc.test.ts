import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

// Sur Windows, un « calcul » écrit dans un bloc est une valeur suivie : quand il change, seul ce qui le lit est refait, comme sur le site.

const produire = (dessinee: boolean) => {
  const { application, diagnostics } = compiler([
    'variable accueil = [] avec partagee', '',
    'composant "Detail" :', '    variable recu = 0', '    quand la page se charge :', '        changer accueil par ["a", "b"]', '        changer recu par recu + 1', '    texte "{recu}"', '',
    `page "accueil"${dessinee ? ' dessinee pour 1280 par 820' : ''} :`, '    titre "T"', '    colonne :', '        calcul combien = nombre de accueil', '        texte "Il y en a {combien}"', '        pour chaque x dans accueil :', '            texte x', '        pour chaque y dans accueil :', '            Detail',
  ].join('\n'));
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>;
};
const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';

const PROGRAMME = `using Humalis; using System; using System.Collections.Generic; using System.Linq;
var accueil = new Signal(new List<object?> { "a" }); var autre = new Signal(0d);
int calculs = 0, textes = 0, montes = 0, lignes = 0, zones = 0;
Effet.Racine(() => new Effet(() =>
{
    zones++;
    var combien = new Calcul(() => { calculs++; return (double)((List<object?>)accueil.Lire()!).Count; });
    new Effet(() => { _ = combien.Lire(); textes++; });
    // Un composant qui, en se chargeant, relit ce que le calcul lit : il ne doit pas se remonter lui-même.
    new Effet(() => Effet.SansSuivre(() => { montes++; if (montes < 50) Effet.APart(() => accueil.Ecrire(new List<object?> { "a" })); return 0; }));
    var liste = new Calcul(() => accueil.Lire()); var tenues = new LignesTenues<List<string>>(rang: false, total: false); Effet.Attacher(tenues);
    new Effet(() => tenues.Refaire((List<object?>)liste.Lire()!, () => new(), (r, v, i, n) => { lignes++; r.Clear(); r.Add(v + " " + autre.Lire()); }));
}));
void Dire(string q) { Console.WriteLine($"§{q} : zones {zones}, calculs {calculs}, textes {textes}, montés {montes}, lignes {lignes}"); (calculs, textes, montes, lignes, zones) = (0, 0, 0, 0, 0); }
Dire("ouverte");
accueil.Ecrire(new List<object?> { "a" }); Dire("mêmes valeurs");
accueil.Ecrire(new List<object?> { "a", "b" }); Dire("une ligne de plus");
accueil.Ecrire(new List<object?> { "z", "a", "b" }); Dire("une ligne en tête");
accueil.Ecrire(new List<object?> { "z", "b" }); Dire("une ligne en moins");
autre.Ecrire(1d); Dire("ce que lisent les lignes");
// Un calcul d'un calcul, lu avec sa source : jamais une valeur d'avant.
var s = new Signal(1d); var vus = new List<string>();
var a = new Calcul(() => (double)s.Lire()! * 2); var b = new Calcul(() => (double)a.Lire()! + 1);
new Effet(() => vus.Add($"{s.Lire()}:{b.Lire()}"));
s.Ecrire(2d); s.Ecrire(3d);
Console.WriteLine("§" + string.Join(" ", vus));
// Un texte vide n'est pas rien.
var v0 = new Signal(null); var c0 = new Calcul(() => v0.Lire()); var riens = new List<string>(); new Effet(() => riens.Add(c0.Lire() is null ? "rien" : "vide")); v0.Ecrire("");
Console.WriteLine("§" + string.Join(" ", riens));
`;

describe('un calcul écrit dans un bloc, sur Windows', () => {
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('ne refait que ce qui le lit ; une ligne inchangée reste (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-calcul-bloc-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Reactif.cs'), String(produire(true).get('Humalis/Reactif.cs')));
      writeFileSync(join(d, 'Programme.cs'), PROGRAMME);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 230_000 });
      expect(r.status, (r.stdout + r.stderr).split('\n').filter((l) => /error|xception/.test(l)).slice(0, 8).join('\n')).toBe(0);
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd())).toEqual([
        'ouverte : zones 1, calculs 2, textes 1, montés 1, lignes 1',
        'mêmes valeurs : zones 0, calculs 1, textes 0, montés 0, lignes 0',
        'une ligne de plus : zones 0, calculs 1, textes 1, montés 0, lignes 1',
        'une ligne en tête : zones 0, calculs 1, textes 1, montés 0, lignes 1',
        'une ligne en moins : zones 0, calculs 1, textes 1, montés 0, lignes 0',
        'ce que lisent les lignes : zones 0, calculs 0, textes 0, montés 0, lignes 2',
        '1:3 2:5 3:7',
        'rien vide',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
  for (const dessinee of [true, false]) {
    it(`une page ${dessinee ? 'dessinée' : 'ordinaire'} : le calcul est suivi, et lu là où il sert`, () => {
      const f = produire(dessinee), page = String(f.get('Pages/PageAccueil.cs'));
      expect(page).toMatch(/var combien = new Calcul\(\(\) => V\.Compte\(Partage\.accueil\.Lire\(\)\)\);|var combien = new Calcul\(\(\) => [^;]*Partage\.accueil\.Lire\(\)[^;]*\);/);
      expect(page).toMatch(/\(\) => [^,]*combien\.Lire\(\)/);
      expect(page).not.toMatch(/object\? combien = /);
    });
  }
  it('une boucle dit si ses lignes dépendent de leur place', () => {
    const page = String(produire(true).get('Pages/PageAccueil.cs')), biblio = String(produire(true).get('Humalis/Dessin.cs'));
    expect(biblio).toMatch(/FragmentDessin Pour\(Func<object\?> liste, Func<object\?, int, int, object\?\[\]> ligne, bool rang = true, bool total = true\)/);
    expect(page).toMatch(/rang: false,\s*total: false\)/);
    // Un composant reçoit sa place (« :first-child ») : sa ligne suit son rang et le nombre de lignes.
    expect(page).toMatch(/placeDessin: \(\w+, \w+\)\)\) \}\)/);
  });
});
