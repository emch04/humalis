/**
 * Sous Windows, « position: sticky » et le titre d'une fenêtre dessinée. Le calcul C# du projet produit est joué ici, sans Windows, et comparé à
 * Chromium ; son branchement dans la page se lit dans le code produit.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESSIN_CS } from '../src/cibles/windows/bibliotheque/dessin.js';
import { PLACER_DESSIN_CS } from '../src/cibles/windows/bibliotheque/placer-dessin.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';
import { chromium, SANS_NAVIGATEUR } from './revue-400/aide-z7.js';

/** Le haut voulu, la place dans la boîte, la hauteur de l'élément, celle de la boîte, et le défilement de la page (la boîte commence à 50). */
const CAS = [[0, 0, 60, 2000, 0], [0, 0, 60, 2000, 30], [0, 0, 60, 2000, 400], [14, 14, 300, 2000, 700], [14, 80, 100, 2000, 60], [0, 0, 60, 500, 520], [10, 0, 500, 500, 300], [0, 0, 600, 500, 300]] as const;
const DEBUT = 50;

const PROJET = '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>enable</ImplicitUsings></PropertyGroup></Project>';

function enCs(): number[] {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-colle-'));
  try {
    writeFileSync(join(dossier, 'Essai.csproj'), PROJET);
    writeFileSync(join(dossier, 'PlacerDessin.cs'), PLACER_DESSIN_CS);
    writeFileSync(join(dossier, 'Program.cs'), `using Humalis;\nSystem.Globalization.CultureInfo.CurrentCulture = System.Globalization.CultureInfo.InvariantCulture;\n${CAS.map(([haut, y, h, boite, defile]) => `Console.WriteLine("§" + PlacerDessin.Collage(${haut}, ${DEBUT - defile}, ${y}, ${h}, ${boite}));`).join('\n')}\n`);
    const r = spawnSync(DOTNET, ['run'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
    const lus = r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => Number(l.slice(1)));
    if (lus.length !== CAS.length) throw new Error(r.stdout.slice(-2000) + r.stderr.slice(-2000));
    return lus;
  } finally { rmSync(dossier, { recursive: true, force: true }); }
}

describe('un élément collé (« position: sticky »), sur Windows', () => {
  it.skipIf(!avecDotnet || SANS_NAVIGATEUR)('son décalage est celui d’un navigateur, et s’arrête au bas de sa boîte', async () => {
    const navigateur = await chromium();
    try {
      const page = await navigateur.newPage({ viewport: { width: 400, height: 600 } });
      const voulus: number[] = [];
      for (const [haut, y, h, boite, defile] of CAS) {
        await page.setContent(`<body style="margin:0"><div style="height:${DEBUT}px"></div><div id="b" style="height:${boite}px"><div style="height:${y}px"></div><div id="e" style="position:sticky;top:${haut}px;height:${h}px"></div></div><div style="height:3000px"></div>`);
        voulus.push(await page.evaluate(([d, dans]) => { scrollTo(0, d!); return document.getElementById('e')!.getBoundingClientRect().top - document.getElementById('b')!.getBoundingClientRect().top - dans!; }, [defile, y]));
      }
      expect(enCs()).toEqual(voulus);
    } finally { await navigateur.close(); }
  }, 200_000);

  it('la page le remet en place à chaque défilement, sans refaire la mise en page', () => {
    expect(DESSIN_CS).toMatch(/if \(!colle && .*Dessin\.StyleDe\(e\)\?\.Sk is not null\)\) \{ colle = true; LayoutUpdated \+= \(_, _\) => Coller\(\); \}/);
    const coller = DESSIN_CS.slice(DESSIN_CS.indexOf('private void Coller()'));
    expect(coller.slice(0, 1800)).toContain('PlacerDessin.Collage(');
    expect(coller.slice(0, 1800)).toContain('.Y = ');
  });
});

describe('le titre et la description d’une fenêtre dessinée, sur Windows', () => {
  it('ont leur boîte, comme sur le site : « display: none » et les marges de leur style s’y appliquent', () => {
    expect(DESSIN_CS).toContain('Boite(() => partie("titre"), Texte(() => partie("titre"), titre, null, 2))');
    expect(DESSIN_CS).toContain('Boite(() => partie("description"), Texte(() => partie("description"), description))');
  });
});
