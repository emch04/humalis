import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { formaterDepuis } from '../src/cibles/format.js';
import { DUREES_CS, DUREES_KOTLIN, DUREES_SWIFT, dureeEcoulee, motsDesDurees } from '../src/cibles/commun/depuis.js';
import { MESSAGES } from '../src/i18n/messages.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { genererCalculsServeur, genererEssais } from '../src/cibles/programme/projet.js';
import { lancer } from './methodes-roles/aide.js';
import { programme } from './analyse/aide.js';

/** « Last seen il y a 4 heures » : une durée écoulée restait en français, même dans la version anglaise d'un texte. */
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;
const application = (...page: string[]) => {
  const c = compiler(programme('langues : francais, anglais, swahili', 'page "accueil" :', '>variable debut = maintenant', '>variable prix = 1440', '>variable ventes = [fiche avec mois "Jan" et total 3, fiche avec mois "Fev" et total 5]', '>titre "Essai" en anglais "Test" en swahili "Jaribio"', ...page));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application! as never;
};
const tout = (f: Map<string, unknown>, motif = /./) => [...f].filter(([n, v]) => typeof v === 'string' && motif.test(n)).map(([, v]) => v).join('\n');

const MINUTES = [0, 1, 5, 60, 180, 1440, 4320, 43200, 90000, 525600, 1200000];
const CAS = Object.keys(motsDesDurees()).flatMap((langue) => MINUTES.map((m) => [m, langue] as const));
const ATTENDU = CAS.map(([m, langue]) => dureeEcoulee(m, langue));

describe('une durée écoulée suit la langue', () => {
  it('les six langues, un et plusieurs', () => {
    const il = (minutes: number) => new Date(Date.now() - minutes * 60_000 - 5000).toISOString();
    expect([0, 1, 240, 4320, 90000, 1200000].map((m) => formaterDepuis(il(m)))).toEqual(['à l’instant', 'il y a 1 minute', 'il y a 4 heures', 'il y a 3 jours', 'il y a 2 mois', 'il y a 2 ans']);
    expect([0, 1, 240, 4320, 90000, 1200000].map((m) => formaterDepuis(il(m), 'en'))).toEqual(['just now', '1 minute ago', '4 hours ago', '3 days ago', '2 months ago', '2 years ago']);
    expect([1, 240].map((m) => formaterDepuis(il(m), 'es'))).toEqual(['hace 1 minuto', 'hace 4 horas']);
    expect([1, 90000].map((m) => formaterDepuis(il(m), 'pt'))).toEqual(['há 1 minuto', 'há 2 meses']);
    expect([1, 240, 90000].map((m) => formaterDepuis(il(m), 'sw'))).toEqual(['dakika 1 iliyopita', 'saa 4 zilizopita', 'miezi 2 iliyopita']);
    expect([formaterDepuis(null, 'en'), formaterDepuis('abc', 'en')]).toEqual(['', '']);
    expect(formaterDepuis(il(240), 'zz')).toBe('il y a 4 heures');
  });
  it('dans la version anglaise d’un texte, et dans un texte sans mots', () => {
    const a = application('>texte "Vu {debut depuis}" en anglais "Seen {debut depuis}" en swahili "Imeonekana {debut depuis}"', '>texte "{debut depuis}"', '>texte "{prix}"', '>texte "{debut depuis}" sans traduction', '>bouton "Ok" sans traduction', '>quand l\'utilisateur clique sur "Ok" :', '>>afficher "{debut depuis}"');
    const web = tout(genererProjetMoteur(a, options) as never, /couches\/accueil\.js$/);
    expect(web).toContain("t({ fr: `Vu ${formaterDepuis(debut.v)}`, en: `Seen ${formaterDepuis(debut.v, 'en')}`, sw: `Imeonekana ${formaterDepuis(debut.v, 'sw')}` })");
    expect(web).toContain("texte(r[2], () => t({ fr: `${formaterDepuis(debut.v)}`, en: `${formaterDepuis(debut.v, 'en')}`, sw: `${formaterDepuis(debut.v, 'sw')}` }));");
    expect(web).toContain("en: `${formaterNombre(prix.v, 'en')}`");
    expect(web).toContain('texte(r[4], () => `${formaterDepuis(debut.v)}`);');
    expect(web).toMatch(/afficherMessage\(t\(\{ fr: `\$\{formaterDepuis\(debut\.v\)\}`, en:/);
    expect(tout(genererProjetApple(a, options).fichiers, /PageAccueil/)).toMatch(/formaterDepuis\(debut, langue: "en"\)/);
    expect(tout(genererProjetAndroid(a, options).fichiers, /PageAccueil/)).toMatch(/formaterDepuis\(texte\(debut\), "en"\)/);
    expect(tout(genererProjetWindows(a, options).fichiers, /Valeurs\.cs$/)).toMatch(/DureeEcoulee\([^\n]*, Langues\.Actuelle\)/);
  });
  it('un site d’une seule langue ne change pas', () => {
    const c = compiler(programme('page "accueil" :', '>variable debut = maintenant', '>titre "Essai"', '>texte "{debut depuis}"'));
    expect(tout(genererProjetMoteur(c.application! as never, options) as never, /couches\/accueil\.js$/)).toContain('texte(r[0], () => `${formaterDepuis(debut.v)}`);');
  });

  const dans = (nom: string, faire: (dossier: string, commun: { cwd: string; encoding: 'utf8'; timeout: number }) => string) => {
    const dossier = mkdtempSync(join(tmpdir(), `humalis-durees-${nom}-`));
    try { expect(faire(dossier, { cwd: dossier, encoding: 'utf8', timeout: 180_000 }).trim().split(/\r?\n/)).toEqual(ATTENDU); } finally { rmSync(dossier, { recursive: true, force: true }); }
  };
  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('Swift : les mêmes mots', () => dans('swift', (dossier, commun) => {
    writeFileSync(join(dossier, 'main.swift'), `import Foundation\n${DUREES_SWIFT}\nfor (m, l) in [${CAS.map(([m, l]) => `(${m}, "${l}")`).join(', ')}] { print(dureeEcoulee(m, langue: l)) }\n`);
    const c = spawnSync('swiftc', ['-module-cache-path', join(dossier, 'cache'), 'main.swift', '-o', 'essai'], commun);
    expect(c.status, c.stderr).toBe(0);
    return spawnSync(join(dossier, 'essai'), commun).stdout;
  }), 240_000);
  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin : les mêmes mots', () => dans('kotlin', (dossier, commun) => {
    if ('raison' in jvm) return '';
    writeFileSync(join(dossier, 'Essai.kt'), `${DUREES_KOTLIN}\nfun main() {\n    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))\n    for ((m, l) in listOf(${CAS.map(([m, l]) => `${m}L to "${l}"`).join(', ')})) println(dureeEcoulee(m, l))\n}\n`);
    const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Essai.kt'], commun);
    expect(c.status, c.stderr).toBe(0);
    return spawnSync(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), 'EssaiKt'], commun).stdout;
  }), 240_000);
  const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
  it.skipIf(!spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)))('C# : les mêmes mots', () => dans('cs', (dossier, commun) => {
    writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
    writeFileSync(join(dossier, 'Program.cs'), `using System;\nusing System.Collections.Generic;\nConsole.OutputEncoding = new System.Text.UTF8Encoding(false);\nforeach (var (m, l) in new[] { ${CAS.map(([m, l]) => `(${m}, "${l}")`).join(', ')} }) Console.WriteLine(D.DureeEcoulee(m, l));\npublic static class D {\n${DUREES_CS}\n}\n`);
    const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { ...commun, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    return r.stdout;
  }), 240_000);
});

describe('les consignes d’un graphique suivent la langue', () => {
  const GRAPHIQUE = '>graphique en courbe ventes avec etiquette mois et valeur total et description "Monte." en anglais "Goes up." en swahili "Inapanda."';
  const CONSIGNES = ['Flèches gauche et droite : lire les valeurs une à une.', 'Flèches gauche et droite : lire les valeurs une à une. Le graphique défile ; il montre d’abord les dernières valeurs.', 'Revenir aux premières valeurs', 'Aller aux dernières valeurs', '« Début', 'Fin »'];
  for (const [nom, chemin, produire] of [['web', 'src/humalis/graphique.js', genererProjetMoteur], ['site statique', 'humalis/graphique.js', genererProjetStatique]] as const) {
    it(`${nom} : chaque consigne est dans chaque langue`, () => {
      const code = (produire as (...a: unknown[]) => Map<string, string>)(application(GRAPHIQUE), options).get(chemin)!;
      for (const fr of CONSIGNES) {
        const m = MESSAGES.find((x) => x.fr === fr);
        expect(m, fr).toBeDefined();
        expect(code, fr).toContain(`fr: '${fr}', en: '${m!.en}', sw: `);
      }
      // Plus aucune consigne écrite seulement en français : toutes sont dans un « t({ … }) ».
      for (const fr of CONSIGNES) expect(code.split(fr).length - 1, fr).toBe(code.split(`fr: '${fr}`).length - 1);
    });
  }
  it('un site d’une seule langue les garde en français', () => {
    const c = compiler(programme('page "accueil" :', '>variable ventes = [fiche avec mois "Jan" et total 3]', '>titre "Essai"', '>graphique en courbe ventes avec etiquette mois et valeur total et description "Monte."'));
    const code = genererProjetMoteur(c.application! as never, options).get('src/humalis/graphique.js') as string;
    for (const fr of CONSIGNES) expect(code).toContain(fr);
    expect(code).not.toContain('Left and right');
  });
});

describe('la langue suit dans une fonction et dans un calcul', () => {
  const SOURCE = (...page: string[]) => programme(
    'langues : francais, anglais',
    'fonction jour_ecrit avec d :', '>rendre "{d en date longue}"',
    'fonction etiquette avec d et n (nombre) rend texte :', '>si n est superieur a 1 :', '>>rendre "{d depuis}"', '>rendre "Le {d en date longue}" en anglais "On {d en date longue}"',
    'page "accueil" :', '>variable jour = "2026-12-11"', '>variable jours_lus = [fiche avec quand_lu "2026-12-11" et total 3]', '>calcul resume = "{jour en date longue}"', '>titre "Essai" en anglais "Test"', '>texte "{jour_ecrit(jour)}"', '>texte etiquette(jour, 1)', '>texte resume', ...page,
  );
  const compile = (...page: string[]) => {
    const c = compiler(SOURCE(...page));
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    return c.application! as never;
  };
  it('sur chaque cible, la date écrite par une fonction est dans la langue de la page', () => {
    const a = compile();
    const web = tout(genererProjetMoteur(a, options) as never, /src\/(?!humalis\/outils)/);
    expect(web.match(/formaterDateLongue\([^)]*, 'en'\)/g)?.length).toBeGreaterThanOrEqual(3);
    expect(web).toContain("formaterDepuis(d, 'en')");
    expect(tout(genererProjetApple(a, options).fichiers, /Fonctions|PageAccueil/).match(/formaterDateLongue\([^)]*langue: "en"\)/g)?.length).toBeGreaterThanOrEqual(3);
    expect(tout(genererProjetAndroid(a, options).fichiers, /Fonctions|PageAccueil/).match(/formaterDateLongue\([^\n]*?"en"\)/g)?.length).toBeGreaterThanOrEqual(3);
    // Windows lit la langue courante dans chaque format.
    expect(tout(genererProjetWindows(a, options).fichiers, /Fonctions\.cs$/)).toContain('V.DateLongue(');
  });
  it('un texte envoyé au serveur, lui, ne change pas avec la langue', () => {
    const c = compiler(programme('langues : francais, anglais', 'serveur "boutique" :', '>donnee note :', '>>ecrit : texte', '>route "notes" :', '>>tout le monde peut creer note', 'page "accueil" :', '>variable jour = "2026-12-11"', '>titre "Essai" en anglais "Test"', '>bouton "Ok" sans traduction', '>quand l\'utilisateur clique sur "Ok" :', '>>envoyer requete vers "notes" avec ecrit = "{jour en date longue}"'));
    expect(tout(genererProjetMoteur(c.application! as never, options) as never, /couches\/accueil\.js$/)).toContain('ecrit: `${formaterDateLongue(jour.v)}`');
  });
});

describe('là où aucune langue ne se choisit, la langue de base', () => {
  const FONCTION = ['langues : francais, anglais', 'fonction jour_ecrit avec d :', '>rendre "Le {d en date longue}" en anglais "On {d en date longue}"', 'fonction jour_seul avec d :', '>rendre "{d en date longue}"'];
  it('un programme en ligne de commande', () => {
    const r = lancer(programme(...FONCTION, 'programme :', '>afficher jour_seul("2026-12-11")', '>afficher jour_ecrit("2026-12-11")'));
    expect([r.erreur, r.sortie]).toEqual(['', 'vendredi 11 décembre\nLe vendredi 11 décembre\n']);
  });
  it('un calcul du serveur et un essai de fonction', () => {
    const c = compiler(programme(...FONCTION, 'test "jour" :', '>verifier que jour_seul("2026-12-11") vaut "vendredi 11 décembre"', 'page "accueil" :', '>titre "Essai" en anglais "Test"'));
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    for (const code of [genererEssais(c.application!, { nom: 'e', source: 'a' }), genererCalculsServeur(c.application!.fonctions, { nom: 'e', source: 'a' })]) {
      expect(code).toContain('formaterDateLongue(');
      expect(code).not.toMatch(/\bt\(\{ fr:/);
    }
  });
});
