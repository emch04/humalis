/**
 * « ia "…" sur l'appareil … sinon sur le serveur » : quand la question part au serveur au lieu de rester sur l'appareil, la
 * personne le lit, une fois, dans la langue de l'application ; la raison va au journal du développeur (une empreinte fausse
 * comprise). Rien ne s'affiche quand l'appareil répond. Le vrai code produit tourne, sur le web, iPhone, Android et Windows.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { REPLI_AGENT, REPLI_QUESTION } from '../src/cibles/commun/messages.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { bancIaAndroid, RAISON_JVM } from './revue-410/aide-android-ia.js';
import { bancIaApple, SWIFT_PRET } from './revue-410/aide-apple-ia.js';
import { bouchonsCs, construireCs, dossierEssai, DOTNET_PRET, lancerCs } from './revue-410/aide-windows-ia.js';

const programme = (langues: boolean, agent = false) => `${langues ? 'langues :\n    francais\n    lingala\n\n' : ''}ia "maison" sur l'appareil avec le modele "modeles/m.gguf" sinon sur le serveur

serveur "carnet" :
    ia "maison"
    connecte peut demander a ia
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note

${agent ? 'agent "rangeur" avec ia "maison" :\n    consignes "Tu ranges."\n\n' : ''}page "notes" :
    titre "Notes"
    variable resume = ""
    bouton "Résumer"
${agent ? '    bouton "Ranger"\n' : ''}    texte resume
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "maison" "Résume" dans resume
${agent ? `    quand l'utilisateur clique sur "Ranger" :
        parler a agent "rangeur" "Range" dans resume
` : ''}`;
const LINGALA = 'IA ya appareil ezali te: motuna na yo ezali kotindama na serveur.';
const MODELE = Buffer.from('faux-modele-gguf');

const application = (langues: boolean, agent = false) => {
  const r = compiler(programme(langues, agent));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!;
};

describe('« sinon sur le serveur » : la personne sait que sa question quitte l’appareil', () => {
  let serveur: Server;
  let base = '';
  let dossier = '';
  beforeAll(async () => {
    serveur = createServer((req, res) => { res.end(req.url === '/m.gguf' ? MODELE : 'un autre fichier'); });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
    dossier = dossierEssai('ia-repli');
  });
  afterAll(async () => {
    await new Promise<void>((ok) => serveur.close(() => ok()));
    rmSync(dossier, { recursive: true, force: true });
  });
  /** Le modèle servi est le bon, ou un autre fichier : son empreinte est alors fausse. */
  const modeles = (bon: boolean) => ({ 'modeles/m.gguf': { adresse: `${base}/${bon ? 'm' : 'faux'}.gguf`, sha256: createHash('sha256').update(MODELE).digest('hex'), tailleMaxMo: 1 } });

  it('web : une fois, avant la réponse du serveur, traduit, avec la raison dans la console', async () => {
    for (const langues of [false, true]) {
      const fichiers = genererProjetMoteur(application(langues, true), { nom: 'carnet', source: 'carnet.humalis', modelesIa: modeles(false) } as never);
      const ici = join(dossier, `web-${langues}`);
      mkdirSync(ici, { recursive: true });
      writeFileSync(join(ici, 'package.json'), '{"type":"module"}');
      writeFileSync(join(ici, 'outils.js'), 'export const t = (v) => v.ln;\nexport function afficherMessage(texte, genre) { globalThis.__suite.push(genre + ":" + texte); }\n');
      writeFileSync(join(ici, 'serveur.js'), 'export const utilisateur = { demanderIaAvec: async (corps, surTexte) => { globalThis.__suite.push("envoi:" + corps.ia); surTexte("réponse"); return true; } };\n');
      writeFileSync(join(ici, 'ia-appareil.js'), fichiers.get('src/humalis/ia-appareil.js') as string);
      const suite: string[] = [];
      (globalThis as Record<string, unknown>).__suite = suite;
      const avertis: string[] = [];
      const avant = console.warn;
      console.warn = (t: string) => void avertis.push(t);
      try {
        const m = (await import(pathToFileURL(join(ici, 'ia-appareil.js')).href)) as { demanderIaAppareil: (nom: string, q: unknown, f: (t: string) => void) => Promise<boolean> };
        for (let i = 0; i < 2; i++) expect(await m.demanderIaAppareil('maison', [{ t: 'Résume' }], () => {})).toBe(true);
      } finally {
        console.warn = avant;
        delete (globalThis as Record<string, unknown>).__suite;
      }
      expect(suite).toEqual([`info:${langues ? LINGALA : REPLI_QUESTION}`, 'envoi:maison', 'envoi:maison']);
      expect(avertis).toHaveLength(2);
      expect(avertis[0]).toMatch(/^Humalis : « sinon sur le serveur »\. ./);
      // Le message des agents, qui existait en français seulement, suit aussi la langue.
      expect(fichiers.get('src/humalis/ia-appareil.js')).toContain(langues ? 'agent azali kokanisa na serveur' : REPLI_AGENT);
    }
  });

  it.skipIf(!SWIFT_PRET)('iPhone, iPad et Mac', async () => {
    for (const bon of [false, true]) {
      const banc = bancIaApple('carnet', programme(true), modeles(bon), `import Foundation
func t(_ v: [String: String]) -> String { v["ln"] ?? "" }
func messageHumalis(_ v: [String: String]) -> String { v["ln"] ?? "" }
@MainActor final class Serveur {
    static let commun = Serveur()
    func demanderIaAvecOuEchouer(_ envoi: [String: ValeurHumalis], recevoir: @escaping @MainActor (ValeurHumalis) -> Void) async throws {
        Messages.commun.recus.append("envoi:" + (envoi["ia"]?.enTexte ?? "")); recevoir(.texte("réponse"))
    }
}
for _ in 0..<2 { try? await IaAppareil.commun.demanderOuEchouer("maison", question: .liste([.fiche(["t": .texte("Résume")])])) { _ in } }
print("SUITE:" + Messages.commun.recus.joined(separator: "|"))
`);
      try {
        writeFileSync(join(banc.dossier, 'reponse.txt'), 'Résumé.');
        const r = await banc.lancer([], { FAUX_LLAMA_REPONSE: join(banc.dossier, 'reponse.txt') });
        expect(r.status, r.stderr).toBe(0);
        expect(/^SUITE:(.*)$/m.exec(r.stdout)![1]).toBe(bon ? '' : `${LINGALA}|envoi:maison|envoi:maison`);
        if (!bon) expect(r.stdout).toMatch(/Humalis : « sinon sur le serveur »\. .*empreinte/i);
      } finally { rmSync(banc.dossier, { recursive: true, force: true }); }
    }
  }, 400_000);

  it.skipIf(RAISON_JVM !== undefined)(`Android${RAISON_JVM ? ' (sauté : ' + RAISON_JVM + ')' : ''} ; une page fermée pendant la question n’envoie rien`, async () => {
    for (const bon of [false, true]) {
      const banc = bancIaAndroid('carnet', programme(true), modeles(bon), String.raw`
import kotlinx.coroutines.*
import java.io.File
fun t(v: Map<String, String>) = v["ln"] ?: ""
class Temoin(val attendre: Boolean) : MoteurIaAppareilHumalis {
    override suspend fun executer(fichier: File, invite: String, consigne: String?, schemaJson: String?, grammaireGbnf: String?, recevoir: (Any?) -> Unit) {
        if (attendre) delay(60_000)
        recevoir("Résumé.")
    }
}
fun main(): Unit = runBlocking {
    ${bon ? `
    IaAppareil.moteurGguf = Temoin(true)
    val page = launch { IaAppareil.demanderOuEchouer("maison", listOf(mapOf("t" to "Résume"))) {} }
    delay(1_500)
    page.cancelAndJoin()` : ''}
    IaAppareil.moteurGguf = Temoin(false)
    repeat(2) { IaAppareil.demanderOuEchouer("maison", listOf(mapOf("t" to "Résume"))) {} }
    println("SUITE:" + Messages.recus.joinToString("|") + "|" + Serveur.envois.size)
}
`);
      try {
        const r = await banc.lancer();
        expect(r.status, r.stderr).toBe(0);
        expect(r.stdout.trim()).toBe(bon ? 'SUITE:|0' : `SUITE:info:${LINGALA}|2`);
        if (!bon) expect(r.stderr).toMatch(/Humalis : « sinon sur le serveur »\. .*empreinte/i);
      } finally { rmSync(banc.dossier, { recursive: true, force: true }); }
    }
  }, 400_000);

  it.skipIf(!DOTNET_PRET)('Windows', async () => {
    const ici = join(dossier, 'cs');
    const { fichiers } = genererProjetWindows(pourLaCible(application(true), 'windows'), { nom: 'carnet', source: 'carnet.humalis', serveurLocal: true, modelesIa: modeles(false) } as never);
    const sources: Record<string, string> = { 'Bouchons.cs': bouchonsCs(base, join(ici, 'donnees')).replace('public static string Actuelle => "fr";', 'public static string Actuelle => "fr";\n    public static string T(params (string code, string texte)[] v) => v[1].texte;') };
    for (const nom of ['Valeurs.cs', 'TelechargementBorne.cs', 'IaAppareil.cs']) sources[nom] = fichiers.get(`Humalis/${nom}`)!;
    sources['Program.cs'] = `using System;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;
using Humalis;

namespace Humalis
{
    public static class IaServeur
    {
        public static Task DemanderAvecOuEchouer(Fiche envoi, Action<object?> recevoir) { Messages.Recus.Add(("envoi:" + V.T(envoi["ia"]), "")); recevoir("réponse"); return Task.CompletedTask; }
    }
}

public static class Programme
{
    public static async Task<int> Main()
    {
        var trace = new System.IO.StringWriter();
        Trace.Listeners.Add(new TextWriterTraceListener(trace));
        for (var i = 0; i < 2; i++) await IaAppareil.DemanderOuEchouer("maison", new Liste { V.FicheDe(("t", "Résume")) }, null, _ => { });
        Console.WriteLine("suite=" + string.Join("|", Messages.Recus.Select(m => m.texte)));
        Console.WriteLine("trace=" + trace.ToString().Split('\\n')[0].Trim());
        return 0;
    }
}
`;
    const r = await lancerCs(construireCs(ici, sources), [], ici);
    expect(r.suite).toBe(`${LINGALA}|envoi:maison|envoi:maison`);
    expect(r.trace).toMatch(/Humalis : « sinon sur le serveur »\. .*empreinte/i);
  }, 300_000);
});
