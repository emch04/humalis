/** Une page dessinée et le clavier : « 100dvh », « env(safe-area-inset-bottom) » et « bottom: 0 » suivent la même règle sur iPhone, iPad et Android. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { BORDS_DE_PAGE_KT, BORDS_DE_PAGE_SWIFT } from '../src/cibles/commun/bords-de-page.js';
import { compiler } from '../src/compilateur.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

/** Un écran, ce que le système y couvre, ce que lit la page ; puis « 100dvh », la zone du haut et celle du bas. */
interface Cas { nom: string; ecran: number; heure: number; barre: number; clavier: number; haut: boolean; bas: boolean; attendu: [number, number, number] }
const c = (nom: string, [ecran, heure, barre]: [number, number, number], clavier: number, lit: '' | 'haut' | 'bas' | 'les deux', ...attendu: [number, number, number]): Cas =>
  ({ nom, ecran, heure, barre, clavier, haut: lit === 'haut' || lit === 'les deux', bas: lit === 'bas' || lit === 'les deux', attendu });
const TELEPHONE: [number, number, number] = [874, 62, 34], COUCHE: [number, number, number] = [402, 0, 21], TABLETTE: [number, number, number] = [1194, 24, 20];
const CAS: Cas[] = [
  c('sans clavier, bord à bord : tout l’écran', TELEPHONE, 0, 'les deux', 874, 62, 34),
  c('sans clavier, la page ne lit rien : entre la barre d’état et la barre d’accueil', TELEPHONE, 0, '', 778, 0, 0),
  c('sans clavier, le haut seul', TELEPHONE, 0, 'haut', 840, 62, 0),
  c('sans clavier, le bas seul', TELEPHONE, 0, 'bas', 812, 0, 34),
  c('clavier : jusqu’à son bord, et plus de barre d’accueil à compter', TELEPHONE, 336, 'les deux', 538, 62, 0),
  c('clavier, la page ne lit rien : le même bas', TELEPHONE, 336, '', 476, 0, 0),
  c('la barre de suggestions s’ouvre', TELEPHONE, 381, 'les deux', 493, 62, 0),
  c('écran couché', COUCHE, 209, 'les deux', 193, 0, 0),
  c('tablette : un clavier flottant ne couvre pas le bas', TABLETTE, 0, 'les deux', 1194, 24, 20),
  c('tablette : la barre de raccourcis d’un clavier matériel', TABLETTE, 69, 'les deux', 1125, 24, 0),
  c('un téléphone à bouton : pas de barre d’accueil', [667, 20, 0], 260, 'les deux', 407, 20, 0),
  c('un champ choisi, clavier matériel, rien à l’écran : rien ne bouge', TELEPHONE, 34, 'les deux', 874, 62, 34),
  c('le clavier fermé : comme au départ', TELEPHONE, 0, 'les deux', 874, 62, 34),
];
const lues = (sortie: string) => sortie.trim().split('\n').map((l) => l.split(' ').map(Number));

describe('les bords d’une page dessinée', () => {
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Swift : iPhone et iPad', () => {
    const d = mkdtempSync(join(tmpdir(), 'bords-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import Foundation\n${BORDS_DE_PAGE_SWIFT}\n${CAS.map((x) => {
        const dessous = Math.max(x.barre, x.clavier);
        return `do { let b = BordsDePageHumalis(visible: ${x.ecran - x.heure - dessous}, dessus: ${x.heure}, heure: ${x.heure}, dessous: ${dessous}, barre: ${x.barre}, sousLaBarre: ${x.haut}, jusquEnBas: ${x.bas}); print(b.hauteur, b.haut, b.bas) }`;
      }).join('\n')}\n`);
      const r = spawnSync('swiftc', ['-Onone', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), join(d, 'main.swift')], { encoding: 'utf8' });
      expect(r.stderr).toBe('');
      expect(lues(spawnSync(join(d, 'essai'), [], { encoding: 'utf8' }).stdout).map((v, i) => [CAS[i]!.nom, ...v])).toEqual(CAS.map((x) => [x.nom, ...x.attendu]));
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 120_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin : Android', () => {
    const programme = `import kotlin.math.max\n${BORDS_DE_PAGE_KT}\nfun main() {\n${CAS.map((x) => `    bordsDePage(${x.ecran}.0, ${x.heure}.0, ${x.barre}.0, ${x.clavier}.0, ${x.haut}, ${x.bas}).let { println("#{it.hauteur} #{it.haut} #{it.bas}") }`).join('\n').replaceAll('#{', '${')}\n}\n`;
    const d = mkdtempSync(join(tmpdir(), 'bords-kt-'));
    let sortie = '';
    try { writeFileSync(join(d, 'Essai.kt'), programme); sortie = executerKotlinJvm(jvm, d, ['Essai.kt'], 'EssaiKt'); } finally { rmSync(d, { recursive: true, force: true }); }
    expect(lues(sortie).map((v, i) => [CAS[i]!.nom, ...v])).toEqual(CAS.map((x) => [x.nom, ...x.attendu]));
  }, 180_000);
});

describe('iPhone : la page descend jusqu’au bas de l’écran quand son CSS lit « env(safe-area-inset-bottom) »', () => {
  const source = 'utiliser style "./p.css"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n    bloc avec style "saisie" :\n        champ "Message"\n';
  const produit = (css: string) => {
    const { fichiers } = genererProjetApple(compiler(source).application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) } as never);
    return { page: String(fichiers.get('Essai/Pages/PageAccueil.swift')), styles: [...fichiers.values()].map(String).join('\n') };
  };
  it('la page le dit, sur iPhone seulement ; la marge vaut dans un remplissage et dans une hauteur', () => {
    const { page, styles } = produit('.saisie { padding-bottom:max(10px, env(safe-area-inset-bottom)); height:calc(100dvh - env(safe-area-inset-bottom)); }');
    const [mac, ios] = page.split('#else');
    expect(ios).toContain('jusquEnBas: true');
    expect(mac).not.toContain('jusquEnBas');
    expect(styles).toContain('"mx":[{"p":10},{"zb":1}]');
    expect(styles).toMatch(/"ha":\{[^}]*"zb":-1/);
  });
  it('sans cette lecture, rien ne change', () => expect(produit('.saisie { padding-bottom:10px; }').page).not.toContain('jusquEnBas'));
});
