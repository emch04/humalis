import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { jouerKotlin, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

// Une réponse reçue peu à peu, sa page couverte par une autre : ce qui arrive attend son retour, dans l'ordre, sans rien perdre.

describe('une réponse reçue peu à peu, sa page couverte', () => {
  let api: Server, base = '';
  beforeAll(async () => {
    api = createServer((req, res) => {
      req.resume().on('end', () => {
        res.writeHead(200, { 'content-type': 'application/x-ndjson' });
        ['a', 'b', 'c'].forEach((t, i) => setTimeout(() => res.write(`${JSON.stringify({ text: t })}\n`), 100 + i * 700));
        setTimeout(() => res.end(), 1700);
      });
    });
    await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
    base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  });
  afterAll(() => { api.closeAllConnections(); api.close(); });
  const app = () => compiler(programme('source "api" :', `>adresse "${base}"`, '>essais 0', '>donnee question :', '>>message : texte', '>donnee evenement :', '>>text : texte', '>route "discuter" :', '>>creer question et rend une suite de evenement',
    'page "accueil" :', '>variable recu = ""', '>titre "A"', '>bouton "Aller"', ">quand l'utilisateur clique sur \"Aller\" :", '>>envoyer requete vers "discuter" de la source "api" avec message = "a" et recevoir chaque e :', '>>>changer recu par e.text')).application!;
  const ATTENDU = ['couverte : a', 'retour : abc'];

  it.skipIf('raison' in jvm)('Android (exécuté)', async () => {
    expect(await jouerKotlin(app(), base, `
    val devant = java.util.concurrent.atomic.AtomicBoolean(true)
    val page = ReponsesOuvertesHumalis().also { it.devant = { while (!devant.get()) kotlinx.coroutines.delay(20) } }
    var recu = ""
    val portee = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default)
    portee.launch { Serveur.recevoir("/discuter", mapOf("message" to "a"), Sources.api, page = page) { recu += texte(champ(it, "text")) } }
    kotlinx.coroutines.delay(500)
    devant.set(false)
    kotlinx.coroutines.delay(2000)
    println("§couverte : " + recu)
    devant.set(true)
    kotlinx.coroutines.delay(500)
    println("§retour : " + recu)`)).toEqual(ATTENDU);
  }, 300_000);

  it.skipIf(!avecDotnet)('Windows (exécuté)', async () => {
    const f = genererProjetWindows(app(), { nom: 'Essai', source: 'a.humalis' } as never).fichiers, prendre = (nom: string) => String([...f].find(([c]) => c.endsWith(`/${nom}`))![1]);
    expect(await lancerCs(app(), `
var page = new ReponsesOuvertesHumalis();
var recu = "";
var envoi = Serveur.Recevoir("/discuter", V.FicheDe(("message", "a")), Sources.Api, page, e => { recu += V.T(V.Champ(e, "text")); return System.Threading.Tasks.Task.CompletedTask; });
await System.Threading.Tasks.Task.Delay(500);
page.Suspendre();
await System.Threading.Tasks.Task.Delay(2000);
Console.WriteLine("§couverte : " + recu);
page.Reprendre();
await envoi;
Console.WriteLine("§retour : " + recu);`, { 'Suites.cs': prendre('Suites.cs'), 'FluxBornes.cs': prendre('FluxBornes.cs') })).toEqual(ATTENDU);
  }, 240_000);
});
