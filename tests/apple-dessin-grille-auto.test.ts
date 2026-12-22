import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * Défaut 71 : une grille CSS sans « grid-template-columns » (une colonne « auto ») prenait sur iPhone la largeur de son
 * contenu écrit sur une seule ligne ; un long message ou une carte débordait à droite de l'écran. En CSS, une piste
 * « auto » part de son contenu minimal et grandit dans la place libre, jusqu'à son contenu sur une ligne : elle tient.
 */
const source = ['page "accueil" dessinee pour 1440 par 900 :', '    bloc avec style "saisie" :', '        texte "Un très long message qui ne tient pas sur une ligne de téléphone" avec style "avis"', ''].join('\n');
const css = new Map([['./site.css', '.saisie{display:grid;gap:10px;width:100%}.avis{padding:12px}']]);
const dessin = () => {
  const { application } = compiler(`utiliser style "./site.css"\n\n${source}`);
  return genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: css }).fichiers.get('Essai/Humalis/Dessin.swift')!;
};

describe('une colonne auto de grille tient dans la place', () => {
  it('la grille emploie le calcul des pistes auto', () => {
    expect(dessin()).toContain('pistesAutoHumalis(minis: autos.map(minAuto), maxis: autos.map { largeurs[$0] }, place: place)');
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le calcul, exécuté (Swift)', () => {
    const corps = /func pistesAutoHumalis\(minis: \[CGFloat\], maxis: \[CGFloat\], place: CGFloat\) -> \[CGFloat\] \{[\s\S]*?\n\}\n/.exec(dessin())![0];
    const d = mkdtempSync(join(tmpdir(), 'humalis-grille-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import Foundation\n${corps}\nfunc dire(_ t: [CGFloat]) { print(t.map { String(Int($0.rounded())) }.joined(separator: ",")) }
// Une colonne : un texte de 900 points (sur une ligne), 120 au plus étroit, dans 358 points : 358.
dire(pistesAutoHumalis(minis: [120], maxis: [900], place: 358))
// Le contenu minimal gagne sur la place (un mot plus large que l'écran) : 400.
dire(pistesAutoHumalis(minis: [400], maxis: [900], place: 358))
// Deux colonnes : chacune part de son minimum, la place restante va à parts égales sans dépasser le maximum.
dire(pistesAutoHumalis(minis: [50, 100], maxis: [80, 900], place: 300))
dire(pistesAutoHumalis(minis: [50, 100], maxis: [300, 900], place: 300))
// Assez de place : chacune garde son contenu sur une ligne.
dire(pistesAutoHumalis(minis: [50, 100], maxis: [80, 120], place: 300))
`);
      const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr).toBe(0);
      expect(spawnSync(join(d, 'programme'), { encoding: 'utf8' }).stdout.trim().split('\n')).toEqual(['358', '400', '80,220', '125,175', '80,120']);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);

  it('« minmax(320px, 600px) » garde son minimum dans le dessin, et la grille s’en sert', () => {
    const { application } = compiler(`utiliser style "./site.css"\n\n${source}`);
    const lu = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', '.saisie{display:grid;grid-template-columns:minmax(320px,600px) minmax(360px,1fr)}']]) }).fichiers.get('Essai/Humalis/Dessin.swift')!;
    expect(lu).toMatch(/"co":\[\{"m":\{"p":600\},"mi":\{"p":320\}\},\{"fr":1,"mi":\{"p":360\}\}\]/);
    expect(lu).toContain('pistesBorneesHumalis(bases: largeurs,');
  });

  // Les largeurs de Chromium pour « minmax(320px, 600px) minmax(360px, 1fr) », puis d'autres pistes bornées.
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('les pistes bornées, exécutées (Swift)', () => {
    const corps = /func pistesBorneesHumalis\([\s\S]*?\n\}\n/.exec(dessin())![0];
    const d = mkdtempSync(join(tmpdir(), 'humalis-bornees-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import Foundation\n${corps}\nfunc dire(_ t: [CGFloat]) { print(t.map { String(Int($0.rounded())) }.joined(separator: ",")) }
let deux: (CGFloat) -> [CGFloat] = { pistesBorneesHumalis(bases: [320, 0], maxis: [600, nil], parts: [0, 1], planchers: [0, 360], place: $0) }
dire(deux(980)); dire(deux(740)); dire(deux(500)); dire(deux(1300))
// Sans minimum : la part prend ce qui reste, comme avant.
dire(pistesBorneesHumalis(bases: [80, 0, 0], maxis: [nil, nil, nil], parts: [0, 1, 2], planchers: [0, 0, 0], place: 380))
// Une part arrêtée par son plancher laisse le reste aux autres.
dire(pistesBorneesHumalis(bases: [0, 0], maxis: [nil, nil], parts: [1, 1], planchers: [250, 0], place: 400))
// Deux pistes bornées grandissent à parts égales, chacune jusqu'à son maximum.
dire(pistesBorneesHumalis(bases: [100, 50, 80], maxis: [200, 400, nil], parts: [0, 0, 0], planchers: [0, 0, 0], place: 420))
`);
      const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr).toBe(0);
      expect(spawnSync(join(d, 'programme'), { encoding: 'utf8' }).stdout.trim().split('\n')).toEqual(['600,380', '380,360', '320,360', '600,700', '80,100,200', '250,150', '195,145,80']);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);
});
