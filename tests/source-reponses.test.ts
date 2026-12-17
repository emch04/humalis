import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { REPONSES_KT, REPONSES_SWIFT } from '../src/cibles/commun/reponses-source.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { programme } from './analyse/aide.js';
import { apiSimple, avecDotnet, jouerCs, siteSimple, type Reponse } from './api-existante/api-simple.js';

/**
 * Une réponse que l'application ne sait pas lire se dit : une page HTML, un son, une image, ou l'enveloppe annoncée qui
 * manque. La variable gardait sa valeur, et la page montrait une liste vide comme si l'API n'avait rien.
 */
const PAS_JSON = "La réponse n'a pas pu être lue : elle n'est pas en JSON.";
const SANS_DATA = "La réponse n'a pas pu être lue : il y manque « data ».";
const application = (adresse = 'https://api.exemple.org', enveloppe = 'data') => {
  const c = compiler(programme('source "api" :', `>adresse "${adresse}"`, `>enveloppe "${enveloppe}"`, '>essais 0', '>donnee avis :', '>>id : texte', '>route "avis" :', '>>lire une liste de avis dans "liste"', '>>creer avis', 'page "accueil" :', '>variable recus = []', '>titre "A"', '>quand la page se charge :', '>>envoyer requete vers "avis" de la source "api" dans recus', '>pour chaque un_avis dans recus :', '>>texte un_avis.id'));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};
const REPONSES: Record<string, Reponse> = {
  '/bonne': { corps: '{"data":{"liste":[{"id":"1"}]}}' },
  '/html': { type: 'text/html', corps: '<!DOCTYPE html><title>Connexion</title>' },
  '/son': { type: 'audio/wav', corps: 'RIFF$\u0000\u0000\u0000WAVEfmt ' },
  '/ok': { type: 'text/plain', corps: 'OK' },
  '/coupe': { corps: '{"data":{"liste":[{"id":' },
  '/sansdata': { corps: '{"liste":[{"id":"1"}]}' },
  '/racine': { corps: '[{"id":"1"}]' },
  '/datanulle': { corps: '{"data":null}' },
  '/sansliste': { corps: '{"data":{}}' },
  '/vide': { statut: 204, corps: '' },
};
/** Ce qu'une variable « recus » doit devenir, ou la raison dite. */
const ATTENDU: [string, string][] = [
  ['/bonne', '[{"id":"1"}]'], ['/html', PAS_JSON], ['/son', PAS_JSON], ['/ok', PAS_JSON], ['/coupe', PAS_JSON],
  ['/sansdata', SANS_DATA], ['/racine', SANS_DATA], ['/datanulle', 'garde'], ['/sansliste', 'garde'], ['/vide', 'garde'],
];

afterEach(() => { vi.unstubAllGlobals(); });

describe('une réponse illisible, sur le web', () => {
  it('se dit, et la variable garde sa valeur ; l’état de la requête passe en erreur', async () => {
    const { serveur, messages } = await siteSimple(application(), REPONSES);
    for (const [adresse, attendu] of ATTENDU) {
      messages.length = 0;
      const avant = [{ id: 'avant' }];
      const etats: { statut: string; message: string }[] = [];
      const lue = await serveur.lire(adresse, avant, { source: 'api', dans: 'liste', suivi: (e: { statut: string; message: string }) => etats.push(e) });
      if (attendu === 'garde') expect([lue, messages, etats.at(-1)!.statut], adresse).toEqual([avant, [], 'repos']);
      else if (attendu.startsWith('[')) expect(JSON.stringify(lue)).toBe(attendu);
      else expect([lue, messages, etats.at(-1)], adresse).toEqual([avant, [attendu], { statut: 'erreur', message: attendu }]);
    }
  });

  it('sans variable pour la recevoir, un envoi réussi reste réussi', async () => {
    const { serveur, messages } = await siteSimple(application(), REPONSES);
    const avant = serveur.echecs();
    for (const adresse of ['/ok', '/html', '/sansdata', '/vide']) await serveur.envoyer(adresse, { id: 'x' }, undefined, { source: 'api' });
    expect([messages, serveur.echecs()]).toEqual([[], avant]);
  });

  it('une réponse illisible n’entre pas dans le cache', async () => {
    const { serveur, recus } = await siteSimple(compiler(programme('source "api" :', '>adresse "https://api.exemple.org"', '>cache 5 minutes', 'page "a" :', '>variable r = rien', '>titre "A"', '>quand la page se charge :', '>>envoyer requete vers "html" de la source "api" dans r')).application!, REPONSES);
    await serveur.lire('html', null, { source: 'api' });
    await serveur.lire('html', null, { source: 'api' });
    expect(recus).toHaveLength(2);
  });
});

describe('une réponse illisible, dans les applications', () => {
  it.skipIf(!avecDotnet)('C#, par le Serveur.cs produit', async () => {
    const api = await apiSimple(REPONSES);
    try {
      const lignes = jouerCs(application(api.base), `
foreach (var adresse in new[] { ${ATTENDU.map(([a]) => JSON.stringify(a)).join(', ')} })
{
    var etat = new EtatRequete();
    var (ok, valeur) = await Serveur.Lire(adresse, source: Sources.Api, dans: "liste", suivi: etat);
    Console.WriteLine(ok ? (valeur is null ? "garde" : V.EnJson(valeur)) : etat.Statut + " " + etat.Message);
}
foreach (var adresse in new[] { "/ok", "/html", "/sansdata", "/vide" }) Console.WriteLine(await Serveur.Reussi(adresse, envoi: new Fiche(), source: Sources.Api));`);
      expect(lignes).toEqual([...ATTENDU.map(([, t]) => (t.startsWith('La') ? `erreur ${t}` : t)), 'True', 'True', 'True', 'True']);
    } finally { api.enfant.kill(); }
  }, 240_000);

  const CORPS = ATTENDU.filter(([a]) => a !== '/vide').map(([a, t]) => [REPONSES[a]!.corps, t === 'garde' ? '' : t] as const);
  const echappe = (t: string, forme: (c: string) => string) => `"${[...t].map((c) => (/[A-Za-z0-9 .\/:\[\]{},!<>]/.test(c) ? c : forme(c.codePointAt(0)!.toString(16).padStart(4, '0')))).join('')}"`;
  /** « {"liste": …} », « null » ou « {} » : ce que l'enveloppe contient, avant le chemin « dans ». */
  const contenu = (t: string) => (t.startsWith('[') ? `{"liste":${t}}` : t);

  const swift = spawnSync('swiftc', ['--version']).status === 0;
  it.skipIf(!swift)('Swift', () => {
    const { fichiers } = genererProjetApple(application(), { nom: 'Essai', source: 'a.humalis' });
    const fichier = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1];
    expect(fichier('Serveur.swift')).toContain(REPONSES_SWIFT.split('\n')[1]);
    const valeurs = fichier('Valeurs.swift');
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-reponses-swift-'));
    try {
      const debutDec = valeurs.indexOf('// ─── Décimaux exacts et octets');
      const finDec = valeurs.indexOf('// ───', debutDec + 10);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
func formaterNombre(_ v: Double) -> String { String(v) }
func formaterNombre(_ v: Int) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }
${valeurs.slice(valeurs.indexOf('protocol AffichableHumalis'), valeurs.indexOf('// ─── Listes et nombres'))}
${valeurs.slice(debutDec, finDec === -1 ? undefined : finDec)}
${/func texteNombreJsHumalis[\s\S]*?\n\}\n/.exec(valeurs)![0]}
${REPONSES_SWIFT}
for corps in [${CORPS.map(([c]) => echappe(c, (x) => `\\u{${x}}`)).join(', ')}] {
    do { let lue = try lireReponse(Data(corps.utf8), enveloppe: "data"); print(String(data: try! JSONEncoder().encode(lue), encoding: .utf8)!) }
    catch ErreurHumalis.refus(let raison) { print(raison) }
    catch { print("?") }
}
`);
      const c = spawnSync('swiftc', ['-module-cache-path', join(dossier, 'cache'), 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8' });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(join(dossier, 'essai'), { encoding: 'utf8' });
      const lignes = r.stdout.trimEnd().split('\n');
      expect(lignes, r.stderr).toEqual(CORPS.map(([c, t]) => (t === '' ? (c.includes('null') ? 'null' : '{}') : contenu(t))));
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin', () => {
    if ('raison' in jvm) return;
    const { fichiers } = genererProjetAndroid(application(), { nom: 'Essai', source: 'a.humalis' } as never);
    const fichier = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1] as string;
    expect(fichier('Serveur.kt')).toContain(REPONSES_KT.split('\n')[1]);
    const valeurs = fichier('Valeurs.kt');
    const paquet = valeurs.match(/^package (.+)$/m)![1]!;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-reponses-kotlin-'));
    try {
      writeFileSync(join(dossier, 'Valeurs.kt'), valeurs);
      writeFileSync(join(dossier, 'Formats.kt'), fichier('Formats.kt'));
      writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}
${REPONSES_KT}
fun main() {
    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))
    for (corps in listOf(${CORPS.map(([c]) => echappe(c, (x) => `\\u${x}`)).join(', ')})) println(try { versJson(lireReponse(corps, "data")) } catch (e: ErreurHumalis) { e.raison })
}
`);
      const commun = { cwd: dossier, encoding: 'utf8' as const };
      const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Essai.kt'], { ...commun, timeout: 180_000 });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), `${paquet}.EssaiKt`], commun);
      expect(r.stdout.trimEnd().split('\n'), r.stderr).toEqual(CORPS.map(([c, t]) => (t === '' ? (c.includes('null') ? 'null' : '{}') : contenu(t))));
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);
});
