/**
 * Android et Windows : une valeur fausse à l'écran (une date illisible, une position hors de la liste, un texte qui n'est pas un
 * nombre, une fonction qui refuse) ne ferme plus l'application. Elle est vide, et le journal dit pourquoi. Dans une action, la même
 * erreur arrive à « essayer », ou s'affiche en message.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = `utiliser style "./p.css"

variable resume = rien avec partagee

fonction demi avec n (nombre) :
    si n est plus petit que 1 :
        refuser "trop petit : {n}"
    rendre n / 2

composant "Carte" :
    calcul annee_lue = annee de resume.instant
    variable vus = 0
    texte "Heure {heure de resume.instant}" avec nom "heure"
    texte "Annee {annee_lue}"
    texte "Nombre {en nombre de resume.taille}"
    texte "Demi {demi(en nombre de resume.taille)}"
    texte "Lettre {caractere 2 de resume.nom}"
    texte "Reste {reste de 7 par nombre de resume.notes}"
    si element 2 de resume.notes est plus grand que 5 :
        texte "Note {element 2 de resume.notes}"
    bouton "Lire"
    quand l'utilisateur clique sur "Lire" :
        changer vus par element 9 de resume.notes
    bouton "Tenter"
    quand l'utilisateur clique sur "Tenter" :
        essayer :
            changer vus par element 9 de resume.notes
        si erreur :
            changer vus par 1
    bouton "Compter"
    quand l'utilisateur clique sur "Compter" :
        changer vus par vus + 1

page "accueil"DESSINEE :
    titre "Accueil"
    quand la page se charge :
        changer resume par (fiche avec instant "bientôt" et taille "beaucoup" et nom "" et notes [])
    si resume est rien :
        texte "Rien à montrer"
    sinon :
        Carte
`;
const produire = (generer: unknown, dessinee: boolean): Map<string, unknown> => {
  const { application, diagnostics } = compiler(SOURCE.replace('DESSINEE', dessinee ? ' en pleine fenetre dessinee pour 1000 par 700' : ''));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return (generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', '.x { color:red; }']]) }).fichiers;
};
const carte = (f: Map<string, unknown>) => [...f].filter(([c]) => /ComposantCarte(Dessine\d+)?\.(kt|cs)$/.test(c)).map(([, t]) => String(t));

describe.each([['ordinaire', false], ['dessinée', true]] as const)('une valeur illisible, page %s', (_, dessinee) => {
  it('Android : chaque valeur affichée est gardée par « valeurOuVide »', () => {
    for (const code of carte(produire(genererProjetAndroid, dessinee))) {
      for (const outil of ['heure', 'demi', 'reste', 'element', 'enNombre', 'anneeHumalis', 'caractere']) {
        for (const ligne of code.split('\n').filter((l) => new RegExp(`\\b${outil}\\w*\\(`).test(l) && !/changer|suspend|^\s+vus = |fun quand/.test(l))) expect(ligne).toMatch(/valeurOuVide\(null\) \{ \w+\(/);
      }
      // Un calcul se refuse en entier : rien n'est gardé à l'intérieur.
      expect(code).toMatch(/valeurOuVide\(null\) \{ demi\(enNombre\w*\(/);
      expect(code).toMatch(/fun annee_?[lL]ue\(\): Any\? = valeurOuVide\(null\) \{/);
    }
  });

  it('Android : une action qui se refuse s’affiche ; « essayer » la reçoit ; les autres ne changent pas', () => {
    for (const code of carte(produire(genererProjetAndroid, dessinee))) {
      const action = (nom: string) => new RegExp(`suspend fun ${nom}\\(\\) \\{\\n([\\s\\S]*?)\\n {4}\\}\\n`).exec(code)![1]!;
      expect(action('quandCliqueLire')).toMatch(/^\s+actionHumalis \{\n\s+vus = elementHumalis\(/);
      expect(action('quandCliqueTenter')).not.toMatch(/actionHumalis|valeurOuVide/);
      expect(action('quandCliqueCompter')).not.toContain('actionHumalis');
    }
  });

  it('Windows : chaque valeur affichée est gardée par « V.OuVide », les actions ne changent pas', () => {
    for (const code of carte(produire(genererProjetWindows, dessinee))) {
      expect(code).toMatch(/V\.OuVide\(\(\) => V\.HeureLocale\(/);
      expect(code).toMatch(/V\.OuVide\(\(\) => V\.Element\(/);
      expect(code).toMatch(/vus\.Ecrire\(V\.Element\(9d/);
    }
  });
});

describe('un calcul qui lit tout ne se garde pas', () => {
  // Un jeu refait ces calculs pour chaque forme, à chaque image : sous Windows, une garde y crée une fonction à chaque fois.
  const page = (texte: string, avant = '') => {
    const { application, diagnostics } = compiler(`${avant}page "accueil" :\n    titre "Accueil"\n    variable angle = 30\n    variable notes = [1, 2]\n    texte "Valeur {${texte}}"\n`);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const lire = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([c]) => motif.test(c)).map(([, t]) => String(t)).join('\n').split('\n').filter((l) => l.includes('Valeur ')).join('\n');
    const o = { nom: 'Essai', source: 'a.humalis' };
    const android = lire(genererProjetAndroid(application!, o).fichiers as Map<string, unknown>, /PageAccueil\.kt$/), windows = lire(genererProjetWindows(application!, o).fichiers as Map<string, unknown>, /PageAccueil\.cs$/);
    expect(android).not.toBe('');
    expect(windows).not.toBe('');
    return { android, windows };
  };
  it.each(['cosinus de (angle * 2,5)', 'sinus de angle', 'valeur absolue de (angle - 40,5)', 'arrondi inferieur de (angle / 7)', 'arrondi superieur de (cosinus de angle)', 'pi'])('%s : aucune garde', (calcul) => {
    const { android, windows } = page(calcul);
    expect(android).not.toContain('valeurOuVide');
    expect(windows).not.toContain('OuVide');
  });
  it('ce qu’il contient peut refuser : tout le calcul reste vide, jamais « cosinus de rien »', () => {
    const { android, windows } = page('cosinus de (element 9 de notes)');
    expect(android).toMatch(/valeurOuVide\(null\) \{ cosinusHumalis\(elementHumalis\(/);
    expect(windows).toMatch(/V\.OuVide\(\(\) => V\.Cosinus\(V\.Element\(/);
    const loin = page('valeur absolue de (1 + racine de (angle - 40))');
    expect(loin.android).toMatch(/valeurOuVide\(null\) \{ valeurAbsolueHumalis\(/);
    expect(loin.windows).toMatch(/V\.OuVide\(\(\) => V\.ValeurAbsolue\(/);
  });
});

it.skipIf(manqueCompose())('le Kotlin produit se compile', () => {
  for (const dessinee of [true, false]) expect(compilerCompose(produire(genererProjetAndroid, dessinee))).toEqual([]);
}, 300_000);

const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';
it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('le C# produit se compile', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-illisible-'));
  try {
    for (const [nom, contenu] of produire(genererProjetWindows, true)) { const f = join(d, nom); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, contenu as string); }
    const r = spawnSync(dotnet, ['build', d, '-p:EnableWindowsTargeting=true', '-nologo', '-v', 'q'], { encoding: 'utf8', timeout: 400_000 });
    expect(r.status, r.stdout.split('\n').filter((l) => l.includes('error')).slice(0, 8).join('\n')).toBe(0);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 420_000);
