/**
 * Revue 4.1.0 — IA de l'appareil, constat (un texte lu par le modèle ; la justesse là où elle protège) :
 * une réponse « comme <type> » est vérifiée avant d'être rangée. Sur iPhone, Android et Windows, ce contrôle acceptait ce
 * que le web refuse : une date qui n'en est pas une, un entier hors des entiers sûrs ; sur Android, un JSON mal formé
 * (texte après la fiche, clés sans guillemets, apostrophes) ; sur Windows, une demi-paire seule levait une exception.
 *
 * Chaque réponse brute est donnée au vrai code produit (C# par .NET, Swift par swiftc, Kotlin sur la JVM) : il doit
 * l'accepter ou la refuser exactement comme le module JavaScript produit.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { bancIaAndroid, RAISON_JVM } from './aide-android-ia.js';
import { bancIaApple, SWIFT_PRET } from './aide-apple-ia.js';
import { bouchonsCs, construireCs, dossierEssai, DOTNET_PRET, lancerCs } from './aide-windows-ia.js';

const programme = (ia: string) => `${ia}

type rendez_vous :
    titre : texte
    jour : date
    places : nombre entier
    note : nombre entre 0 et 20
    urgent : booleen
    invites : liste de texte

page "agenda" :
    titre "Agenda"
    variable fiche = rien
    champ "texte"
    bouton "Lire"
    quand l'utilisateur clique sur "Lire" :
        demander a ia "maison" "Extrais : {champ "texte"}" comme rendez_vous dans fiche
`;
const SYSTEME = programme('ia "maison" sur l\'appareil');
const GGUF = programme('ia "maison" sur l\'appareil avec le modele "modeles/m.gguf"');
const MODELES = { 'modeles/m.gguf': { adresse: 'https://exemple.fr/m.gguf', sha256: 'a'.repeat(64) } };

const fiche = (remplace: Record<string, string> = {}, enPlus = '') => {
  const champs: Record<string, string> = { titre: '"Révision [été] « 12 »"', jour: '"2026-12-24"', places: '3', note: '12.5', urgent: 'true', invites: '["Élodie","Zoé"]', ...remplace };
  return `{${Object.entries(champs).map(([c, v]) => `"${c}":${v}`).join(',')}${enPlus}}`;
};

/** Des réponses brutes d'un modèle. */
const REPONSES: string[] = [
  fiche(),
  // Les dates.
  fiche({ jour: '"2024-02-29"' }),
  fiche({ jour: '"2026-02-30"' }),
  fiche({ jour: '"2026-13-45"' }),
  fiche({ jour: '"demain"' }),
  fiche({ jour: '"2026-12-24T10:00:00Z"' }),
  fiche({ jour: '"24/12/2026"' }),
  fiche({ jour: '"0050-01-01"' }),
  fiche({ jour: '"٢٠٢٦-١٢-٢٤"' }),
  fiche({ jour: '20261224' }),
  // Les entiers.
  fiche({ places: '9007199254740991' }),
  fiche({ places: '-9007199254740991' }),
  fiche({ places: '1e20' }),
  fiche({ places: '9007199254740993' }),
  fiche({ places: '12345678901234567890' }),
  fiche({ places: '-9007199254740993' }),
  fiche({ places: '3.0' }),
  fiche({ places: '3.5' }),
  fiche({ places: '"3"' }),
  fiche({ places: '1e400' }),
  // Les bornes, les types, les champs.
  fiche({ note: '20' }),
  fiche({ note: '20.5' }),
  fiche({ note: '-0.1' }),
  fiche({ urgent: '1' }),
  fiche({ urgent: '"true"' }),
  fiche({ urgent: 'null' }),
  fiche({ invites: '[]' }),
  fiche({ invites: '[1]' }),
  fiche({ invites: '"Élodie"' }),
  fiche({}, ',"admin":true'),
  '{"titre":"a"}',
  '[]',
  '"texte"',
  // Un JSON qui n'en est pas un.
  `${fiche()} et la suite`,
  fiche().replace('"titre"', 'titre'),
  fiche().replaceAll('"', "'"),
  `${fiche().slice(0, -1)},}`,
  `/* note */ ${fiche()}`,
  fiche({ note: 'NaN' }),
  fiche({ places: '03' }),
  // Un bloc de code autour.
  '```json\n' + fiche() + '\n```',
  '```JSON\n' + fiche() + '\n```',
  '```\n' + fiche({ jour: '"demain"' }) + '\n```',
];

/** Une demi-paire seule : JavaScript la garde ; les natifs peuvent la refuser, jamais lever autre chose qu'un refus. */
const DEMI_PAIRE = fiche({ titre: '"\\ud800"' });

interface ModuleJs { ecartAuSchema: (valeur: unknown, schema: unknown) => string | undefined }

describe('Revue 4.1.0 — IA de l’appareil : « comme <type> » accepte et refuse comme le web', () => {
  let dossier = '';
  let attendu: string[] = [];
  let schema = '';

  beforeAll(async () => {
    dossier = dossierEssai('ia-schema');
    const r = compiler(SYSTEME);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    schema = JSON.stringify(r.application!.schemasIaAppareil!.rendez_vous);
    const web = genererProjetMoteur(r.application!, { nom: 'agenda', source: 'agenda.humalis' });
    const module = web.get('src/humalis/ia-appareil.js') as string;
    const dossierJs = join(dossier, 'js');
    mkdirSync(dossierJs, { recursive: true });
    writeFileSync(join(dossierJs, 'outils.js'), 'export function afficherMessage() {}\n');
    writeFileSync(join(dossierJs, 'ia-appareil.js'), module);
    const js = (await import(pathToFileURL(join(dossierJs, 'ia-appareil.js')).href)) as ModuleJs;
    // La lecture du JSON, telle que produite pour le web (elle n'est pas exportée).
    const extraire = new Function(`${module.slice(module.indexOf('function extraireObjetJson('), module.indexOf('function nonceAleatoire('))}; return extraireObjetJson;`)() as (t: string) => unknown;
    attendu = REPONSES.map((brut) => {
      let objet: unknown;
      try { objet = extraire(brut); } catch { return 'refus'; }
      return js.ecartAuSchema(objet, JSON.parse(schema)) === undefined ? 'ok' : 'refus';
    });
    // Le jeu d'essai dit bien ce qu'on croit : la fiche saine passe, les dates et les entiers douteux non.
    expect(attendu.slice(0, 16)).toEqual(['ok', 'ok', 'refus', 'refus', 'refus', 'refus', 'refus', 'refus', 'refus', 'refus', 'ok', 'ok', 'refus', 'refus', 'refus', 'refus']);
    expect(REPONSES.map((brut, i) => (attendu[i] === 'ok' ? i : -1)).filter((i) => i >= 0)).toEqual([0, 1, 10, 11, 16, 20, 26, 40, 41]);
    writeFileSync(join(dossier, 'reponses.json'), JSON.stringify([...REPONSES, DEMI_PAIRE]));
    writeFileSync(join(dossier, 'schema.json'), schema);
  });

  afterAll(() => { if (dossier) rmSync(dossier, { recursive: true, force: true }); });

  /** « toleres » : ce que la bibliothèque JSON du système accepte en plus, sans rien changer au contrôle des champs. */
  const comparer = (obtenu: string[], toleres: string[] = []) => {
    const ecarts = REPONSES.flatMap((brut, i) => (obtenu[i] === attendu[i] || toleres.includes(brut) ? [] : [{ brut, web: attendu[i], ici: obtenu[i] }]));
    expect(ecarts).toEqual([]);
    expect(['ok', 'refus']).toContain(obtenu[REPONSES.length]);
  };

  it.skipIf(!DOTNET_PRET)('Windows (IaAppareil.cs)', async () => {
    const { application } = compiler(GGUF);
    const { fichiers } = genererProjetWindows(pourLaCible(application!, 'windows'), { nom: 'agenda', source: 'agenda.humalis', modelesIa: MODELES } as never);
    const ici = join(dossier, 'cs');
    const sources: Record<string, string> = { 'Bouchons.cs': bouchonsCs('http://127.0.0.1:9', join(ici, 'donnees')) };
    for (const nom of ['Valeurs.cs', 'TelechargementBorne.cs', 'IaAppareil.cs']) sources[nom] = fichiers.get(`Humalis/${nom}`)!;
    sources['Program.cs'] = `using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Humalis;

var reponses = JsonSerializer.Deserialize<List<string>>(File.ReadAllText(args[0]))!;
Console.WriteLine("resultats=" + JsonSerializer.Serialize(reponses.Select(brut =>
{
    try { IaAppareil.AnalyserEtValiderFiche(brut, "rendez_vous"); return "ok"; }
    catch (ErreurHumalis) { return "refus"; }
    catch (Exception e) { return "PANNE:" + e.GetType().Name; }
}).ToList()));
`;
    const dll = construireCs(ici, sources);
    comparer(JSON.parse((await lancerCs(dll, [join(dossier, 'reponses.json')], ici)).resultats!) as string[]);
  }, 300_000);

  it.skipIf(!SWIFT_PRET)('iPhone, iPad et Mac (IaAppareil.swift)', async () => {
    const banc = bancIaApple('agenda', SYSTEME, {}, `import Foundation

let reponses = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [String]
let schema = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[2]))) as! [String: Any]
let resultats = reponses.map { brut -> String in
    do { _ = try IaAppareil.commun.analyserEtValiderFiche(brut, schema: schema); return "ok" } catch { return "refus" }
}
print(String(data: try! JSONSerialization.data(withJSONObject: resultats), encoding: .utf8)!)
`);
    try {
      const r = await banc.lancer([join(dossier, 'reponses.json'), join(dossier, 'schema.json')]);
      expect(r.status, r.stderr).toBe(0);
      // Foundation lit une virgule avant l'accolade fermante : les champs sont vérifiés de la même façon.
      comparer(JSON.parse(r.stdout) as string[], [`${fiche().slice(0, -1)},}`]);
    } finally {
      rmSync(banc.dossier, { recursive: true, force: true });
    }
  }, 300_000);

  it.skipIf(RAISON_JVM !== undefined)(`Android (IaAppareil.kt${RAISON_JVM ? ' — sauté : ' + RAISON_JVM : ''})`, async () => {
    const banc = bancIaAndroid('agenda', GGUF, MODELES, String.raw`
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

fun main(args: Array<String>) {
    val reponses = JSONArray(File(args[0]).readText())
    val schema = JSONObject(File(args[1]).readText())
    val resultats = JSONArray()
    for (i in 0 until reponses.length()) {
        resultats.put(try { IaAppareil.analyserEtValiderFiche(reponses.getString(i), schema); "ok" } catch (e: ErreurHumalis) { "refus" } catch (e: Exception) { "PANNE:" + e.javaClass.simpleName })
    }
    println(resultats.toString())
}
`);
    try {
      const r = await banc.lancer([join(dossier, 'reponses.json'), join(dossier, 'schema.json')]);
      expect(r.status, r.stderr).toBe(0);
      comparer(JSON.parse(r.stdout) as string[]);
    } finally {
      rmSync(banc.dossier, { recursive: true, force: true });
    }
  }, 300_000);
});
