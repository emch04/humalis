import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { pageJouable } from './aide-page-web.js';
import { programme } from './analyse/aide.js';

/**
 * « essayer … si erreur » traite l'erreur : la suite de l'événement s'exécute (le bouton « en route » se débloque). Dans un
 * formulaire, seule la remise à zéro des champs est sautée. Hors d'« essayer », un refus arrête toujours l'événement.
 */
const ENVOI = 'envoyer requete vers "avis" avec note = 5';
const CORPS: Record<string, (faute: string) => string[]> = {
  simple: (f) => ['essayer :', `>${f}`, 'si erreur :', '>afficher erreur "Raté"', 'afficher "Suite"'],
  boucle: (f) => ['pour chaque k dans [1, 2] :', '>essayer :', `>>${f}`, '>si erreur :', '>>afficher erreur "Raté"', '>afficher "Tour"', 'afficher "Suite"'],
  imbrique: (f) => ['essayer :', '>essayer :', `>>${f}`, '>si erreur :', '>>afficher erreur "Dedans"', '>afficher "Entre"', 'si erreur :', '>afficher erreur "Dehors"', 'afficher "Suite"'],
  fonction: () => ['tenter()', 'afficher "Suite"'],
};
const ATTENDU: Record<string, string[]> = {
  simple: ['erreur Raté', 'info Suite'], boucle: ['erreur Raté', 'info Tour', 'erreur Raté', 'info Tour', 'info Suite'],
  imbrique: ['erreur Dedans', 'info Entre', 'info Suite'], fonction: ['erreur Raté', 'info Fin', 'info Suite'],
};
const Maj = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const SOURCE = (faute: string, autres: string[] = []) => programme(
  ...(faute === ENVOI || autres.length ? ['serveur "boutique" :', '>donnee avis :', '>>note : nombre', '>route "avis" :', '>>connecte peut lire avis', '>>connecte peut creer avis', ''] : []),
  'fonction tenter :', '>essayer :', `>>${faute}`, '>si erreur :', '>>afficher erreur "Raté"', '>afficher "Fin"', '',
  'page "accueil" :', '>titre "Essai"',
  ...Object.entries(CORPS).flatMap(([nom, corps]) => [
    `>bouton "${Maj(nom)}"`, `>quand l'utilisateur clique sur "${Maj(nom)}" :`, ...corps(faute).map((l) => `>>${l}`),
    `>formulaire "${nom}" :`, `>>champ "Ville ${nom}"`, '>>bouton "Aller"', `>quand le formulaire "${nom}" est soumis :`, ...corps(faute).map((l) => `>>${l}`),
  ]), ...autres,
);
afterEach(() => { vi.unstubAllGlobals(); });

describe('la suite d’une erreur rattrapée, sur le web', () => {
  for (const [quoi, faute] of [['un envoi refusé', ENVOI], ['« refuser »', 'refuser "non"']] as const) {
    it(`${quoi} : elle s’exécute, dans un clic et dans un formulaire qui garde ses champs`, async () => {
      const p = await pageJouable(SOURCE(faute, ['>bouton "Envoi"', '>quand l\'utilisateur clique sur "Envoi" :', `>>${ENVOI}`]), () => ({ statut: 403 }));
      for (const [i, nom] of Object.keys(CORPS).entries()) {
        expect(await p.jouer(`quandClique${Maj(nom)}`), nom).toEqual(ATTENDU[nom]);
        p.champs[i]!.v = 'Lyon';
        expect(await p.jouer(`quandSoumis${Maj(nom)}`), `formulaire ${nom}`).toEqual(ATTENDU[nom]);
        expect(p.champs[i]!.v, nom).toBe('Lyon');
      }
    });
  }
  it('le bouton « en route » se débloque après un refus', async () => {
    const p = await pageJouable(programme('serveur "b" :', '>donnee avis :', '>>note : nombre', '>route "avis" :', '>>connecte peut creer avis', '', 'page "accueil" :', '>variable en_route = faux', '>titre "T"', '>formulaire "f" :', '>>champ "Nom"', '>>bouton "Aller" avec desactive si en_route', '>quand le formulaire "f" est soumis :', '>>changer en_route par vrai', '>>essayer :', `>>>${ENVOI}`, '>>si erreur :', '>>>afficher erreur raison', '>>changer en_route par faux', '>>afficher "libre : {en_route}"'), () => ({ statut: 403 }));
    expect((await p.jouer('quandSoumisF')).at(-1)).toMatch(/^info libre\s: faux$/);
  });
  const APRES = ['>formulaire "apres" :', '>>champ "Pays"', '>>bouton "Aller"', '>quand le formulaire "apres" est soumis :', '>>essayer :', '>>>refuser "non"', '>>si erreur :', '>>>afficher erreur "Raté"', `>>${ENVOI}`, '>>afficher "Suite"',
    '>formulaire "ensemble" :', '>>champ "Rue"', '>>bouton "Aller"', '>quand le formulaire "ensemble" est soumis :', '>>en meme temps :', '>>>essayer :', `>>>>${ENVOI}`, '>>>si erreur :', '>>>>afficher erreur "Raté"', '>>>afficher "Autre"', '>>afficher "Suite"',
    '>formulaire "sec" :', '>>champ "Code"', '>>bouton "Aller"', '>quand le formulaire "sec" est soumis :', `>>${ENVOI}`];
  it('un envoi refusé HORS d’« essayer » arrête toujours, même après une erreur rattrapée', async () => {
    const p = await pageJouable(SOURCE('refuser "non"', APRES), () => ({ statut: 403 }));
    const champ = p.champs.at(-3)!, sec = p.champs.at(-1)!;
    champ.v = 'Congo'; sec.v = '12';
    expect((await p.jouer('quandSoumisApres')).filter((m) => m.includes('Suite'))).toEqual([]);
    await p.jouer('quandSoumisSec');
    expect([champ.v, sec.v]).toEqual(['Congo', '12']);
  });
  it('une erreur rattrapée n’arrête pas un envoi accepté ensuite, et les champs restent', async () => {
    const p = await pageJouable(SOURCE('refuser "non"', APRES), () => ({ corps: { id: '1', note: 5 } }));
    const champ = p.champs.at(-3)!, sec = p.champs.at(-1)!;
    champ.v = 'Congo'; sec.v = '12';
    expect(await p.jouer('quandSoumisApres')).toEqual(['erreur Raté', 'info Suite']);
    await p.jouer('quandSoumisSec');
    expect([champ.v, sec.v]).toEqual(['Congo', '']);
  });
  it('dans « en meme temps » : la suite s’exécute, les champs restent', async () => {
    const p = await pageJouable(SOURCE('refuser "non"', APRES), () => ({ statut: 403 }));
    const rue = p.champs.at(-2)!;
    rue.v = 'Rivoli';
    expect((await p.jouer('quandSoumisEnsemble')).sort()).toEqual(['erreur Raté', 'info Autre', 'info Suite']);
    expect(rue.v).toBe('Rivoli');
  });
});

describe('la suite d’une erreur rattrapée, dans les applications', () => {
  const fichier = (cible: typeof genererProjetAndroid | typeof genererProjetApple | typeof genererProjetWindows, motif: RegExp) => {
    const r = compiler(SOURCE('refuser "non"'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    return [...cible(r.application! as never, { nom: 'Essai', source: 'a.humalis' } as never).fichiers].find(([n]) => motif.test(n))![1] as string;
  };
  const noms = Object.keys(CORPS);
  /** Chaque ligne : les messages d'un événement, puis la valeur du champ. */
  const attendu = noms.flatMap((n) => [ATTENDU[n]!.join(';'), `${ATTENDU[n]!.join(';')};[Lyon]`]);
  const executer = (preparer: (dossier: string) => [string, string[]]) => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-suite-'));
    try {
      const [commande, args] = preparer(d);
      const r = spawnSync(commande, args, { cwd: d, encoding: 'utf8', timeout: 60_000 });
      expect(r.stdout.trim().split(/\r?\n/), r.stderr).toEqual(attendu);
    } finally { rmSync(d, { recursive: true, force: true }); }
  };
  const construire = (commande: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = process.env) => {
    const r = spawnSync(commande, args, { cwd, encoding: 'utf8', timeout: 180_000, env });
    expect(r.status, r.stdout + r.stderr).toBe(0);
  };
  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('Swift', () => executer((d) => {
    const code = fichier(genererProjetApple, /PageAccueil\.swift$/);
    const champs = [...code.matchAll(/@State private var (champVille\w+) = ""/g)].map((m) => m[1]!);
    const fonctions = [...code.matchAll(/  private func (quand\w+)\(\)( async)? \{[\s\S]*?\n  \}\n/g)].map((m) => ({ nom: m[1]!, asynchrone: Boolean(m[2]), code: m[0].replace('private ', '').replace(/^\s*#sourceLocation.*\n/gm, '') }));
    expect(fonctions).toHaveLength(noms.length * 2);
    writeFileSync(join(d, 'main.swift'), `import Foundation
enum ErreurHumalis: Error { case refus(String) }
func raisonDe(_ e: Error) -> String { "\\(e)" }
@MainActor final class EnsembleHumalis { var refuse = false }
@MainActor final class Messages { static let commun = Messages(); enum G: String { case info, erreur, reussite }; var lus: [String] = []; func afficher(_ t: String, _ g: G = .info) { lus.append("\\(g.rawValue) \\(t)") } }
@MainActor final class Page {
${champs.map((c) => `  var ${c} = ""`).join('\n')}
${fonctions.map((f) => f.code).join('')}
  func jouer() async {
${noms.map((n, i) => `    ${[`quandClique${Maj(n)}`, `quandSoumis${Maj(n)}`].map((f, k) => `Messages.commun.lus = []; ${champs[i]} = "Lyon"; ${fonctions.find((x) => x.nom === f)!.asynchrone ? 'await ' : ''}${f}(); print(Messages.commun.lus.joined(separator: ";")${k ? ` + ";[\\(${champs[i]})]"` : ''})`).join('\n    ')}`).join('\n')}
  }
}
await Page().jouer()
`);
    construire('swiftc', ['-module-cache-path', join(d, 'cache'), 'main.swift', '-o', 'essai'], d);
    return [join(d, 'essai'), []];
  }), 240_000);
  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin', () => executer((d) => {
    if ('raison' in jvm) return ['true', []];
    const code = fichier(genererProjetAndroid, /PageAccueil\.kt$/);
    const champs = [...code.matchAll(/var (champVille\w+) by (?:remember|garder)/g)].map((m) => m[1]!);
    const fonctions = [...code.matchAll(/    suspend fun (quand\w+)\(\) \{[\s\S]*?\n    \}\n/g)].map((m) => ({ nom: m[1]!, code: m[0].replace('suspend ', '') }));
    expect(fonctions).toHaveLength(noms.length * 2);
    writeFileSync(join(d, 'Essai.kt'), `class ErreurHumalis(message: String) : Exception(message)
fun raisonDe(e: Exception) = e.message ?: ""
fun liste(v: Any?) = v as List<Any?>
fun texte(v: Any?) = v.toString()
object Messages { val lus = mutableListOf<String>(); fun afficher(t: String, g: String = "info") { lus.add(g + " " + t) } }
${champs.map((c) => `var ${c} = ""`).join('\n')}
${fonctions.map((f) => f.code).join('')}
fun main() {
${noms.map((n, i) => `  Messages.lus.clear(); quandClique${Maj(n)}(); println(Messages.lus.joinToString(";"))\n  Messages.lus.clear(); ${champs[i]} = "Lyon"; quandSoumisFormulaire${Maj(n)}(); println(Messages.lus.joinToString(";") + ";[" + ${champs[i]} + "]")`).join('\n')}
}
`);
    construire(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Essai.kt'], d);
    return [jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), 'EssaiKt']];
  }), 240_000);
  it('C# : rien n’arrête l’événement après « si erreur »', () => {
    const code = fichier(genererProjetWindows, /PageAccueil\.cs$/);
    for (const m of code.matchAll(/Task (Quand\w+)\(\)[\s\S]*?\n {4}\}/g)) expect(/catch[\s\S]*\breturn\b/.test(m[0]), m[1]).toBe(false);
  });
});
