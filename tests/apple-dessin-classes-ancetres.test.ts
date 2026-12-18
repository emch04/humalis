import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * « bloc avec style "problemes" et style "lecture" si lecture » : sur iPhone, la classe ne changeait que le bloc lui-même. Ce qu'il
 * contient (« .lecture .liste », « .problemes:not(.lecture) .detail ») et ce que vise un « :has(.lecture) » gardaient leur style
 * de départ : le détail et sa flèche de retour se montraient partout. Ils suivent maintenant la condition, jusque dans un composant
 * qui garde des données, quand la condition se lit là où il est écrit.
 */
const SOURCE = programme('utiliser style "./page.css"', '', 'variable lecture = faux avec partagee', '',
  'composant "Rangee" :', '>variable n = 0', '>bloc avec style "liste" :', '>>texte "Liste"', '>quand la page se charge :', '>>changer n par 1', '',
  'page "accueil" dessinee pour 390 par 800 :', '>variable local = faux', '>titre "Essai"',
  '>bloc avec style "application" :',
  '>>bloc avec style "problemes" et style "lecture" si lecture :', '>>>Rangee', '>>>bloc avec style "detail" :', '>>>>bouton "Retour" avec style "retour"',
  '>>bloc avec style "compte" :', '>>>texte "Compte"',
  '>>bloc avec style "zone" et style "ouverte" si local :', '>>>texte "Zone" avec style "dedans"', '>>>Rangee',
  '>bouton "Lire"', '>quand l\'utilisateur clique sur "Lire" :', '>>changer lecture par vrai', '>>changer local par vrai');
const CSS = [
  '.problemes:not(.lecture) .detail, .lecture .liste { display:none; }',
  '.application:has(.lecture) .compte { display:none; }',
  '.ouverte .dedans, .ouverte .liste { color:#ff0000; }',
  '.lecture .retour::before { content:""; width:16px; height:16px; background:#000; }',
].join('\n');

const c = compiler(SOURCE);
const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });
const page = String(fichiers.get('Essai/Pages/PageAccueil.swift'));
const composants = [...fichiers].filter(([n]) => /Composants\/ComposantRangee/.test(n)).map(([, t]) => String(t));
const dessin = String(fichiers.get('Essai/Humalis/Dessin.swift'));
const styles = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as { d?: string; c?: number[] }]));
/** Le style (iPhone, première variante) que prend la boîte d'avant cet identifiant quand la condition est vraie, puis fausse. */
const deuxCas = (code: string, condition: string): [string, string] => {
  const lu = new RegExp(`\\(${condition.replace(/\./g, '\\.')} \\? (?:varianteHumalis\\()?StylesDessines\\.(s\\d+)[^:]*: (?:varianteHumalis\\()?StylesDessines\\.(s\\d+)`).exec(code);
  return [lu?.[1] ?? '', lu?.[2] ?? ''];
};

describe('Apple, page dessinée : une classe ajoutée par une condition change aussi ce qu’il y a dedans', () => {
  it('compile', () => expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));

  it('le détail : caché sans « lecture », montré avec', () => {
    const ios = page.split('#else')[1]!;
    const detail = ios.slice(0, ios.indexOf('Text(verbatim: "Retour")'));
    const [vrai, faux] = deuxCas(detail.slice(detail.lastIndexOf('BoiteHumalis((Partage.commun.lecture')), 'Partage.commun.lecture');
    expect(styles.get(vrai)?.d).not.toBe('none');
    expect(styles.get(faux)?.d).toBe('none');
  });

  it('sa flèche (« .lecture .retour::before ») n’existe qu’avec « lecture »', () => {
    expect(page).toMatch(/BoiteHumalis\(\(Partage\.commun\.lecture \? [^)]*\) : StylesDessines\.s\d+\)\) \{ EmptyView\(\) \}/);
  });

  it('« :has(.lecture) » : le compte, à côté, suit la condition', () => {
    const ios = page.split('#else')[1]!;
    const compte = ios.slice(0, ios.indexOf('Text(verbatim: "Compte")'));
    const [vrai, faux] = deuxCas(compte.slice(compte.lastIndexOf('BoiteHumalis((Partage.commun.lecture')), 'Partage.commun.lecture');
    expect(styles.get(vrai)?.d).toBe('none');
    expect(styles.get(faux)?.d).not.toBe('none');
  });

  it('une variable de la page : dans la page, oui ; dans la vue à part d’un composant à données, non', () => {
    expect(page).toMatch(/BoiteHumalis\(\(local \? /);
    expect(composants.length).toBeGreaterThan(0);
    expect(composants.join('\n')).not.toMatch(/\blocal\b/);
    // Une variable partagée se lit partout : « .lecture .liste » vaut dans le composant.
    expect(composants.join('\n')).toContain('Partage.commun.lecture ?');
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le projet entier se compile (Swift, Mac)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-classes-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of fichiers) {
        if (!/\/(Humalis|Pages|Composants)\/\w+\.swift$/.test(nom)) continue;
        const f = join(d, nom);
        mkdirSync(dirname(f), { recursive: true });
        writeFileSync(f, String(texte));
        sources.push(f);
      }
      const r = spawnSync('swiftc', ['-typecheck', '-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);
});
