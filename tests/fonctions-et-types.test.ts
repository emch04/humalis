import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique, LISTES_JS } from '../src/cibles/statique/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProgramme, verifierPourLeProgramme } from '../src/cibles/programme/projet.js';
import { GENERALISTE_JS } from '../src/cibles/web/generaliste.js';
import { FORMAT_JS } from '../src/cibles/format.js';
import { programme, erreurs } from './analyse/aide.js';

// Le niveau 1 de Humalis généraliste : les types déclarés (« type article : »), les types écrits d'une fonction
// (« avec ligne (article) rend nombre »), les fonctions passées comme valeurs (« (n donne n * 2) », « transformer »,
// « filtrer », « trier … avec », « cumuler ») et « refuser ».

const FONCTIONS = programme(
  'type article :',
  '>nom : texte',
  '>prix : nombre',
  '>quantite : nombre',
  '',
  'fonction total_ligne avec ligne (article) rend nombre :',
  '>rendre ligne.prix * ligne.quantite',
  '',
  'fonction appliquer avec regle (fonction) et montant :',
  '>rendre regle(montant)',
  '',
  'fonction double avec n :',
  '>rendre n * 2',
  '',
  'fonction est_pair avec n :',
  '>rendre reste de n par 2 est egal a 0',
  '',
  'fonction retirer avec solde (nombre) et montant (nombre) rend nombre :',
  '>si montant est superieur a solde :',
  '>>refuser "Solde insuffisant : il manque {montant - solde}"',
  '>rendre solde - montant',
  '',
  'fonction essai_retrait avec solde et montant :',
  '>essayer :',
  '>>variable reste = retirer(solde, montant)',
  '>>rendre "reste {reste}"',
  '>si erreur :',
  '>>rendre raison',
  '',
  'fonction listes avec notes :',
  '>rendre [transformer notes avec (n donne n * 2), filtrer notes avec est_pair, trier notes avec (n donne n) decroissant, transformer notes avec double]',
  '',
  'fonction total avec notes :',
  '>rendre cumuler notes avec (somme et n donne somme + n) depuis 0',
  '',
  'fonction par_longueur avec mots :',
  '>rendre trier mots avec (m donne longueur de m)',
  '',
  'fonction panier :',
  '>variable lignes = [article avec nom "Cahier" et prix 3 et quantite 4, article avec nom "Sac" et prix 25 et quantite 1]',
  '>rendre transformer lignes avec total_ligne',
  '',
  'fonction deux_fois :',
  '>rendre [appliquer(double, 3), appliquer((x donne x + 10), 1)]',
  '',
  'page "accueil" :',
  '>titre "Accueil"',
);

const application = (source = FONCTIONS) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

/** Les fonctions produites, exécutées avec les outils de humalis.js. */
function executer(fonctionsJs: string): Record<string, (...a: unknown[]) => unknown> {
  const sansImports = fonctionsJs.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const noms = [...sansImports.matchAll(/^function (\w+)\(/gm)].map((m) => m[1]);
  return new Function(`${FORMAT_JS}\n${LISTES_JS}\n${GENERALISTE_JS}\n${sansImports}\nreturn { ${noms.join(', ')} };`)();
}

describe('niveau 1 — l’analyse', () => {
  it('accepte les types, les fonctions passées comme valeurs et « refuser »', () => {
    expect(erreurs(FONCTIONS)).toEqual([]);
  });

  it('vérifie chaque champ d’un type, chaque type écrit et chaque fonction donnée', () => {
    const avec = (...lignes: string[]) => erreurs(programme('type point :', '>x : nombre', '>y : nombre', '', 'programme :', ...lignes.map((l) => `>${l}`)));
    expect(avec('variable p = point avec x 1')).toEqual(['6 : il manque le champ « y » au « point » : chaque champ du type reçoit une valeur (point avec x … et y …).']);
    expect(avec('variable p = point avec x "un" et y 2')[0]).toContain('le champ « x » du type « point » est un nombre ; il reçoit un texte.');
    expect(avec('variable p = point avec x 1 et y 2 et z 3')[0]).toContain('le type « point » n\'a pas de champ « z »');
    expect(avec('variable l = filtrer [1, 2] avec (k donne k * 2)')[0]).toContain('« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai');
    expect(avec('variable l = cumuler [1, 2] avec (k donne k) depuis 0')[0]).toContain('celle-ci en reçoit 1');
    expect(avec('variable n = 3', 'afficher n(1)')[0]).toContain('« n » est un nombre, pas une fonction');
    expect(erreurs(programme('fonction moitie avec n rend nombre :', '>rendre "moitié"', '', 'programme :', '>afficher moitie(2)'))[0]).toContain('la fonction « moitie » rend un nombre (rend nombre), mais un « rendre » donne un texte.');
    expect(erreurs(programme('type maillon :', '>suivant : maillon', '', 'programme :', '>afficher "x"'))[0]).toContain('le type « maillon » se contient lui-même');
    expect(erreurs(programme('page "a" :', '>titre "A"', '>refuser "non"'))[0]).toContain('« refuser » ne s\'utilise que dans un événement');
  });

  it('un type déclaré dans un fichier utilisé sert dans le fichier principal', () => {
    const fichiers: Record<string, string> = {
      'principal.humalis': programme('utiliser fichier "types.humalis"', '', 'page "accueil" :', '>titre "Accueil"', '>variable livre = article avec nom "Livre" et prix 12', '>texte livre.nom'),
      'types.humalis': programme('type article :', '>nom : texte', '>prix : nombre'),
    };
    const r = compilerProjet('principal.humalis', (chemin) => fichiers[chemin]);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const faute = compilerProjet('principal.humalis', (chemin) => (chemin === 'principal.humalis' ? fichiers[chemin]!.replace('et prix 12', '') : fichiers[chemin]));
    expect(faute.diagnostics.map((d) => d.message)).toContain('il manque le champ « prix » au « article » : chaque champ du type reçoit une valeur (article avec nom … et prix …).');
  });
});

describe('niveau 1 — exécuté pour de vrai (JavaScript)', () => {
  for (const [cible, fonctionsDe] of [
    ['moteur', () => genererProjetMoteur(application(), { nom: 'a', source: 'a.humalis' }).get('src/humalis/fonctions.js')!],
    ['statique', () => genererProjetStatique(application(), { nom: 'a', source: 'a.humalis' }).get('fonctions.js')!],
  ] as const) {
    it(`${cible} : listes, fonctions passées comme valeurs, types et « refuser »`, () => {
      const f = executer(fonctionsDe());
      expect(f.listes!([12, 7, 15, 9])).toEqual([[24, 14, 30, 18], [12], [15, 12, 9, 7], [24, 14, 30, 18]]);
      expect(f.total!([12, 7, 15, 9])).toBe(43);
      // Deux mots de même longueur gardent leur ordre.
      expect(f.parLongueur!(['pomme', 'kiwi', 'ananas', 'fraise'])).toEqual(['kiwi', 'pomme', 'ananas', 'fraise']);
      expect(f.panier!()).toEqual([12, 25]);
      expect(f.deuxFois!()).toEqual([6, 11]);
      expect(f.retirer!(50, 20)).toBe(30);
      expect(() => f.retirer!(50, 80)).toThrow('Solde insuffisant : il manque 30');
      // « essayer » dans une fonction : « rendre » sort de la fonction, « si erreur » reçoit le message.
      expect(f.essaiRetrait!(50, 20)).toBe('reste 30');
      expect(f.essaiRetrait!(50, 80)).toBe('Solde insuffisant : il manque 30');
    });
  }

  it('les outils disent l’erreur en français', () => {
    const { appelerHumalis, filtrerHumalis, trierAvecHumalis, transformerHumalis } = new Function(`${GENERALISTE_JS}\nreturn { appelerHumalis, filtrerHumalis, trierAvecHumalis, transformerHumalis };`)();
    expect(() => appelerHumalis('f', 3, 1)).toThrow('« f(…) » : « f » n\'est pas une fonction (3).');
    expect(() => filtrerHumalis([1], (n: number) => n)).toThrow('« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu 1.');
    expect(() => trierAvecHumalis([1, 'a'], (v: unknown) => v)).toThrow('tous du même genre ; la fonction a rendu des nombres et des textes mêlés.');
    expect(() => transformerHumalis(5, (v: unknown) => v)).toThrow('« transformer … avec » parcourt une liste ; 5 n\'en est pas une.');
    expect(trierAvecHumalis(['b', 'a', 'é'], (v: string) => v, true)).toEqual(['é', 'b', 'a']);
  });

  it('le HTML de départ calcule les fonctions passées comme valeurs', () => {
    const source = readFileSync(new URL('../exemples/fonctions-et-types.humalis', import.meta.url), 'utf8');
    // Les espaces fines du français (« 52 € ») deviennent des espaces ordinaires pour la comparaison.
    const html = genererProjetStatique(application(source), { nom: 'a', source: 'a.humalis' }).get('index.html')!.replace(/[\u00a0\u202f]/g, ' ');
    expect(html).toContain('Total : 52 €, 46,8 € avec la carte, 41,6 € pendant les soldes');
    expect(html).toContain('Du plus cher au moins cher : Sac, Stylo, Cahier');
    expect(html).toContain('2 articles à plus de 2 €');
  });

  it('moteur : une fonction passée par son nom est importée dans la page', () => {
    const source = readFileSync(new URL('../exemples/fonctions-et-types.humalis', import.meta.url), 'utf8');
    const page = genererProjetMoteur(application(source), { nom: 'a', source: 'a.humalis' }).get('src/couches/accueil.js')!;
    expect(page).toMatch(/import \{[^}]*remiseFidelite[^}]*\} from '\.\.\/humalis\/fonctions\.js';/);
    // Les valeurs reçues sont de simples noms, pas des boîtes de la page.
    expect(page).toContain('((somme, t_) => somme + t_)');
  });
});

describe('le programme en ligne de commande', () => {
  function lancer(source: string) {
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourLeProgramme(r.application!)).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-essai-niveau1-'));
    try {
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'n1', source: 'n1.humalis' }).get('programme.mjs')!);
      const fini = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8' });
      return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr };
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }

  it('« refuser » rattrapé par « essayer », puis non rattrapé : le code 1 et le message', () => {
    const r = lancer(`${FONCTIONS.replace('page "accueil" :\n    titre "Accueil"', '')}\nprogramme :\n    essayer :\n        afficher retirer(50, 80)\n    si erreur :\n        afficher "Refusé : {raison}"\n    afficher joindre (transformer [1, 2] avec double) avec ","\n    afficher retirer(10, 30)\n    afficher "jamais"\n`);
    expect(r.sortie).toBe('Refusé : Solde insuffisant : il manque 30\n2,4\n');
    expect(r.erreur).toBe('Erreur : Solde insuffisant : il manque 20\n');
    expect(r.code).toBe(1);
  });

  it('une fonction d’actions reçoit une fonction et l’appelle', () => {
    const r = lancer(programme('fonction montrer_tout avec liste et format :', '>pour chaque element dans liste :', '>>afficher format(element)', '', 'programme :', '>montrer_tout([1, 2], (n donne "n° {n}"))'));
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe('n° 1\nn° 2\n');
  });

  it('« quitter avec le code » dans un « essayer » arrête quand même le programme', () => {
    const r = lancer(programme('programme :', '>essayer :', '>>quitter avec le code 3', '>si erreur :', '>>afficher "rattrapé"', '>afficher "après"'));
    expect(r.sortie).toBe('');
    expect(r.code).toBe(3);
  });
});

describe('niveau 1 — les autres cibles', () => {
  const exemple = () => application(readFileSync(new URL('../exemples/fonctions-et-types.humalis', import.meta.url), 'utf8'));

  it('React : chaque valeur reçue a son type TypeScript, et la fonction passée par son nom est importée', () => {
    const fichiers = genererProjetWeb(exemple(), { nom: 'a', adresse: 'https://a.cd', source: 'a.humalis' });
    const page = [...fichiers].filter(([nom]) => nom.endsWith('.tsx') && nom.includes('pages/')).map(([, code]) => code).join('\n');
    expect(page).toContain('((somme: number, t: number) => somme + t)');
    expect(page).toMatch(/import \{[^}]*remiseFidelite[^}]*\} from '\.\.\/humalis\/fonctions';/);
    expect(fichiers.get('src/humalis/fonctions.ts')).toContain('export function appliquer(regle: ((...valeurs: any[]) => any), montant: number): number {');
    expect(fichiers.get('src/humalis/outils.ts')).toContain('export function appelerHumalis(nom?: any, fonction?: any, ...valeurs: any[]): any');
  });

  it('React : les fonctions passent TypeScript strict', () => {
    const fichiers = genererProjetWeb(application(), { nom: 'a' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-strict-n1-'));
    try {
      writeFileSync(join(dossier, 'fonctions.ts'), fichiers.get('src/humalis/fonctions.ts')!);
      writeFileSync(join(dossier, 'outils.ts'), fichiers.get('src/humalis/outils.ts')!);
      const tsc = join(process.cwd(), 'node_modules', '.bin', 'tsc');
      const options = ['--ignoreConfig', '--noEmit', '--strict', '--target', 'es2022', '--module', 'esnext', '--moduleResolution', 'bundler', '--lib', 'es2022,dom'];
      const r = spawnSync(tsc, [...options, join(dossier, 'fonctions.ts')], { encoding: 'utf8' });
      expect(r.stdout + r.stderr).toBe('');
      expect(r.status).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('Apple : une fonction qui peut refuser est « throws » ; « try » dans « essayer », « try! » dans un calcul', () => {
    const { fichiers, diagnostics } = genererProjetApple(exemple(), { nom: 'a', source: 'a.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = [...fichiers.values()].join('\n');
    expect(code).toContain('@MainActor func retirer(solde: Double, montant: Double) throws -> Double {');
    expect(code).toContain('throw ErreurHumalis.refus("Solde insuffisant : il manque \\(formaterNombre((montant - solde))) €")');
    expect(code).toContain('solde = (try retirer(solde: solde, montant: total))');
    expect(code).toContain('(try! appliquer(regle: FonctionHumalis(nombre: 1) {');
    expect(code).toContain('trierAvecHumalis(panier, decroissant: true, par: { (l: Fiche1) -> Double in totalLigne(ligne: l) })');
    expect(code).toContain('struct FonctionHumalis: Hashable, @unchecked Sendable {');
  });

  it('Android et Windows : une fonction passée comme valeur est un FonctionHumalis', () => {
    const android = [...genererProjetAndroid(exemple(), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(android).toContain('class FonctionHumalis(val nombre: Int, val corps: (List<Any?>) -> Any?)');
    expect(android).toContain('appelerHumalis("regle", regle, montant)');
    expect(android).toContain('throw ErreurHumalis(texte(');
    const windows = [...genererProjetWindows(exemple(), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(windows).toContain('public sealed class FonctionHumalis');
    expect(windows).toContain('V.Appeler("regle", regle, montant)');
    expect(windows).toContain('throw new ErreurHumalis(');
  });
});
