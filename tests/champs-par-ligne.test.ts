import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { erreurs, programme } from './analyse/aide.js';
import { construireWeb, chromium, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

/**
 * Un champ écrit dans un « pour chaque » a une valeur par ligne, sur toutes les cibles : cocher une case ne coche que la sienne.
 * Sur Apple, Android, Windows et le site statique, toutes les lignes partageaient la même.
 */
const PAGE = programme(
  'type Tache :', '>nom : texte', '>faite : booleen', '',
  'page "accueil" a l\'adresse "/" :', '>titre "Tâches"', '>variable vu = "rien"', '>variable groupes = ["g1", "g2"]',
  '>variable taches = [Tache avec nom "un" et faite faux, Tache avec nom "deux" et faite faux]', '>texte "Vu : [{vu}]"',
  '>pour chaque t dans taches :',
  '>>case a cocher "Fait"', '>>champ "Note"', '>>choix "Taille" parmi ["S", "M"]', '>>texte "{t.nom} dit [{champ "Note"}]"',
  '>>si champ "Fait" est vrai :', '>>>texte "coché {t.nom}"',
  '>>bouton "Garder"', '>>quand l\'utilisateur clique sur "Garder" :', '>>>changer vu par "{t.nom} {champ "Note"} {champ "Taille"}"',
  '>>bouton "Finir"', '>>quand l\'utilisateur clique sur "Finir" :', '>>>changer t.faite par vrai',
  '>>formulaire "envoi" :', '>>>champ "Ville" avec obligatoire', '>>>bouton "Envoyer"', '>>quand le formulaire "envoi" est soumis :', '>>>changer vu par "{t.nom} à {champ "Ville"}"',
  '>pour chaque g dans groupes :', '>>pour chaque t dans taches :', '>>>champ "Nid"', '>>>texte "{g} {t.nom} [{champ "Nid"}]"',
  '>bouton "Ajouter"', '>quand l\'utilisateur clique sur "Ajouter" :', '>>ajouter Tache avec nom "trois" et faite faux à taches',
  '>bouton "Enlever"', '>quand l\'utilisateur clique sur "Enlever" :', '>>retirer element 1 de taches de taches',
);
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const application = () => {
  const r = compiler(PAGE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
};
const lire = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, v]) => String(v)).join('\n');

describe('un champ dans un « pour chaque » — l’analyse', () => {
  it('se lit dans sa boucle, pas ailleurs : la phrase dit quoi faire', () => {
    expect(erreurs(PAGE)).toEqual([]);
    const dehors = (ligne: string) => erreurs(programme('page "a" :', '>titre "A"', '>variable x = ""', '>pour chaque t dans ["a"] :', '>>champ "Note"', ligne)).join();
    expect(dehors('>texte "{champ "Note"}"')).toContain('le champ « Note » est dans un « pour chaque » : chaque ligne a le sien. Lisez-le dans la boucle (ligne 4)');
    expect(dehors('>quand la page se charge :\n        vider champ "Note"')).toContain('est dans un « pour chaque »');
  });
  it('un champ répété dans un formulaire unique est refusé', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>formulaire "quiz" :', '>>pour chaque t dans ["a"] :', '>>>champ "Note"', '>>bouton "Envoyer"', '>quand le formulaire "quiz" est soumis :', '>>afficher "ok"')).join()).toContain('le champ « Note » est répété dans le formulaire « quiz »');
  });
});

describe.skipIf(SANS_NAVIGATEUR)('un champ dans un « pour chaque » — dans un navigateur', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('champs-par-ligne-web', projetWeb(PAGE)));
    sites.statique = await servir(ecrireStatique('champs-par-ligne-statique', siteStatique(PAGE)));
    nav = await chromium();
  }, 240_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });

  for (const cible of ['web', 'statique']) it(`${cible} : chaque ligne garde la sienne, même quand la liste change`, async () => {
    const p = await (await nav.newContext()).newPage();
    const fautes: string[] = [];
    p.on('pageerror', (e: Error) => fautes.push(e.message));
    await p.goto(sites[cible]!.url);
    await p.waitForTimeout(300);
    const texte = async () => { await p.waitForTimeout(60); return (await p.locator('main').innerText()).replace(/\s+/g, ' '); };
    await p.getByLabel('Fait').nth(1).check();
    expect(await p.getByLabel('Fait').nth(0).isChecked()).toBe(false);
    expect(await texte()).toContain('coché deux');
    expect(await texte()).not.toContain('coché un');
    // La page suit la frappe, et le champ garde son curseur.
    await p.getByLabel('Note').nth(0).click();
    await p.keyboard.type('ac');
    await p.keyboard.press('ArrowLeft');
    await p.keyboard.type('b');
    expect(await p.getByLabel('Note').nth(0).inputValue()).toBe('abc');
    expect(await texte()).toContain('un dit [abc] ');
    expect(await texte()).toContain('deux dit []');
    await p.getByLabel('Note').nth(1).fill('xyz');
    // Un choix par ligne : choisir dans l'une ne vide pas l'autre.
    await p.getByLabel('S', { exact: true }).nth(0).check();
    await p.getByLabel('M', { exact: true }).nth(1).check();
    expect(await p.getByLabel('S', { exact: true }).nth(0).isChecked()).toBe(true);
    await p.getByRole('button', { name: 'Garder' }).nth(1).click();
    expect(await texte()).toContain('Vu : [deux xyz M]');
    await p.getByRole('button', { name: 'Garder' }).nth(0).click();
    expect(await texte()).toContain('Vu : [un abc S]');
    // Des boucles l'une dans l'autre.
    await p.getByLabel('Nid').nth(2).fill('ici');
    expect(await texte()).toContain('g1 un [] ');
    expect(await texte()).toContain('g2 un [ici] ');
    // Un formulaire par ligne : seul le sien se vide.
    await p.getByLabel('Ville').nth(0).fill('Lyon');
    await p.getByLabel('Ville').nth(1).fill('Lille');
    await p.getByRole('button', { name: 'Envoyer' }).nth(0).click();
    expect(await texte()).toContain('Vu : [un à Lyon]');
    expect(await p.getByLabel('Ville').nth(0).inputValue()).toBe('');
    expect(await p.getByLabel('Ville').nth(1).inputValue()).toBe('Lille');
    // La liste change : une ligne ajoutée part vide, celle qui reste garde ce qu'on y a écrit.
    await p.getByRole('button', { name: 'Ajouter' }).click();
    expect(await p.getByLabel('Note').nth(2).inputValue()).toBe('');
    await p.getByRole('button', { name: 'Enlever' }).click();
    expect(await p.getByLabel('Note').nth(0).inputValue()).toBe('xyz');
    expect(await p.getByLabel('Fait').nth(0).isChecked()).toBe(true);
    expect(await texte()).toContain('deux dit [xyz]');
    await p.getByRole('button', { name: 'Finir' }).nth(0).click();
    expect(await p.getByLabel('Note').nth(0).inputValue()).toBe('xyz');
    expect(fautes).toEqual([]);
  }, 60_000);
});

describe('un champ dans un « pour chaque » — le code natif', () => {
  it('Swift, Kotlin et C# : la valeur de la ligne, dans la vue et dans l’événement', () => {
    const swift = lire(genererProjetApple(application(), options).fichiers, /PageAccueil\.swift$/);
    expect(swift).toContain('@State private var champFait = ChampsDeLignes(false)');
    expect(swift).toContain('Toggle(isOn: $champFait[cleLigneT])');
    expect(swift).toMatch(/func quandCliqueGarder\(.*_ cleLigneT: String\)/);
    expect(swift).toMatch(/enumererHumalis\(taches, boucle: \d+, dans: cleLigneG, suivi: \w+\)/);
    const kotlin = lire(genererProjetAndroid(application(), options).fichiers, /PageAccueil\.kt$/);
    expect(kotlin).toContain('val champFait = remember { ChampsDeLignes(false) }');
    expect(kotlin).toContain('Checkbox(checked = champFait[cleLigneT], onCheckedChange = null)');
    const cs = lire(genererProjetWindows(application(), options).fichiers, /PageAccueil\.cs$/);
    expect(cs).toContain('private readonly ChampsDeLignes champFait = new(false);');
    expect(cs).toContain('UI.Champ("champ_fait", "Fait", champFait[cleLigneT], "case")');
    // Un envoi réussi vide les champs du formulaire de cette ligne.
    expect(cs).toMatch(/Task QuandEnvoieFormulaireEnvoi\([^)]*cleLigneT\)[\s\S]*champVille\[cleLigneT\]\.Ecrire\(""\);/);
  });

  /** Les mêmes listes sur chaque appareil : ajout, retrait en tête, un autre texte (une autre ligne), doublons, et deux endroits. */
  const LISTES = [['a', 'b'], ['a', 'b', 'c'], ['b', 'c'], ['b', 'x'], ['x', 'b'], ['x', 'x'], []];
  const ATTENDU = ['1/ 2/', '1/ 2/ 3/', '2/ 3/', '2/ 4/', '4/ 2/', '4/ 5/', '', 'g6/ g7/'];
  const ecrire = (fichiers: Record<string, string>) => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-lignes-'));
    for (const [nom, contenu] of Object.entries(fichiers)) { mkdirSync(dirname(join(dossier, nom)), { recursive: true }); writeFileSync(join(dossier, nom), contenu); }
    return dossier;
  };
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Swift : l’identité des lignes (exécuté)', () => {
    const code = lire(genererProjetApple(application(), options).fichiers, /\.swift$/);
    const corps = /func texteDeLigneHumalis<[\s\S]*?\n\}\n/.exec(code)![0] + /@MainActor final class LignesHumalis \{[\s\S]*?\n\}\n/.exec(code)![0] + /struct ChampsDeLignes<[\s\S]*?\n\}\n/.exec(code)![0];
    const d = ecrire({ 'main.swift': `import Foundation\n${corps}struct F: Hashable { var id: String; var n: Int }
struct S: Hashable { var n: Int }
MainActor.assumeIsolated {
let l = LignesHumalis()
for liste in ${JSON.stringify(LISTES)} as [[String]] { print(l.cles(liste).joined(separator: " ")) }
print(l.cles(["a", "b"], dans: "g").joined(separator: " "))
var v = ChampsDeLignes(false); v["1/"] = true; print(v["1/"], v["2/"])
let i = LignesHumalis(), id: (F) -> String = { $0.id }
print(i.cles([F(id: "7", n: 1), F(id: "8", n: 1)], id), i.cles([F(id: "8", n: 2), F(id: "9", n: 1)], id))
let s = LignesHumalis()
print(s.cles([S(n: 1), S(n: 2)]), s.cles([S(n: 1), S(n: 3)]))
}
` });
    const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr).toBe(0);
    expect(spawnSync(join(d, 'programme'), { encoding: 'utf8' }).stdout.replace(/\n$/, '').split('\n')).toEqual([...ATTENDU, 'true false', '["1/", "2/"] ["2/", "3/"]', '["1/", "2/"] ["1/", "2/"]']);
    rmSync(d, { recursive: true, force: true });
  }, 400_000);
  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin : l’identité des lignes (exécuté)', () => {
    const code = lire(genererProjetAndroid(application(), options).fichiers, /\.kt$/);
    const corps = /class LignesHumalis \{[\s\S]*?\n\}\n/.exec(code)![0];
    const d = ecrire({ 'Lignes.kt': `fun identifiant(v: Any?): String = when (v) { is Map<*, *> -> v["id"]?.toString() ?: ""; null -> ""; else -> v.toString() }
${corps}
fun main() {
    val l = LignesHumalis()
    for (liste in listOf(${LISTES.map((x) => `listOf<Any?>(${x.map((e) => JSON.stringify(e)).join(', ')})`).join(', ')})) println(l.cles(liste, "").joinToString(" "))
    println(l.cles(listOf("a", "b"), "g").joinToString(" "))
    val i = LignesHumalis()
    println("" + i.cles(listOf(mapOf("id" to "7", "n" to 1), mapOf("id" to "8", "n" to 1)), "") + i.cles(listOf(mapOf("id" to "8", "n" to 2), mapOf("id" to "9", "n" to 1)), ""))
    val s = LignesHumalis()
    println("" + s.cles(listOf(mapOf("n" to 1), mapOf("n" to 2)), "") + s.cles(listOf(mapOf("n" to 1), mapOf("n" to 3)), ""))
}
` });
    expect(executerKotlinJvm(jvm as never, d, ['Lignes.kt'], 'LignesKt').replace(/\n$/, '').split('\n')).toEqual([...ATTENDU, '[1/, 2/][2/, 3/]', '[1/, 2/][1/, 2/]']);
    rmSync(d, { recursive: true, force: true });
  }, 400_000);
  const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('C# : l’identité des lignes (exécuté)', () => {
    const { fichiers } = genererProjetWindows(application(), options);
    const d = ecrire({
      'Essai.csproj': '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>',
      'Valeurs.cs': lire(fichiers, /\/Valeurs\.cs$/), 'Reactif.cs': lire(fichiers, /\/Reactif\.cs$/), 'ChampsDeLignes.cs': lire(fichiers, /\/ChampsDeLignes\.cs$/),
      'Langues.cs': 'namespace Humalis;\npublic static class Langues\n{\n    public static string Actuelle => "fr";\n    public static System.Globalization.CultureInfo Culture => V.Fr;\n    public static string T(params (string code, string texte)[] v) => v.Length > 0 ? v[0].texte : "";\n}\n',
      'Programme.cs': `using Humalis; using System; using System.Linq;
var l = new LignesHumalis();
string Cles(LignesHumalis s, Liste liste, object? dans) { s.Suivre(liste, dans); return string.Join(" ", liste.Select((_, i) => s.Ligne(dans, i, c => c))); }
foreach (var liste in new[] { ${LISTES.map((x) => `V.ListeDe(${x.map((e) => JSON.stringify(e)).join(', ')})`).join(', ')} }) Console.WriteLine(Cles(l, liste, null));
Console.WriteLine(Cles(l, V.ListeDe("a", "b"), "g"));
var i = new LignesHumalis();
Console.WriteLine(Cles(i, V.ListeDe(V.FicheDe(("id", "7"), ("n", 1d)), V.FicheDe(("id", "8"), ("n", 1d))), null) + " puis " + Cles(i, V.ListeDe(V.FicheDe(("id", "8"), ("n", 2d)), V.FicheDe(("id", "9"), ("n", 1d))), null));
var s = new LignesHumalis();
Console.WriteLine(Cles(s, V.ListeDe(V.FicheDe(("n", 1d)), V.FicheDe(("n", 2d))), null) + " puis " + Cles(s, V.ListeDe(V.FicheDe(("n", 1d)), V.FicheDe(("n", 3d))), null));
`,
    });
    const r = spawnSync(dotnet, ['run', '--nologo'], { cwd: d, encoding: 'utf8', timeout: 230_000 });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout.replace(/\r/g, '').replace(/\n$/, '').split('\n')).toEqual([...ATTENDU, '1/ 2/ puis 2/ 3/', '1/ 2/ puis 1/ 2/']);
    rmSync(d, { recursive: true, force: true });
  }, 240_000);
});
