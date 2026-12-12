/**
 * Revue 4.1.0 — IA et agents sous Windows, constat 5 (un serveur hostile ou un relais) :
 * `V.LireJson` rangeait une fiche par `ToDictionary` : une clé écrite deux fois (`{"erreur":"a","erreur":"b"}`) levait
 * `ArgumentException`, qui n'est ni une erreur de JSON ni une `ErreurHumalis`. Dans le corps d'un refus de l'IA ou d'un
 * agent, elle sortait de `Demander` et de `Parler` : sous WPF, une exception hors de l'action d'un bouton arrête l'application.
 *
 * Le vrai C# produit est compilé (.NET 10, sans WPF) et lancé contre un faux serveur local.
 */
import { rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { bouchonsCs, construireCs, dossierEssai, DOTNET_PRET, lancerCs } from './aide-windows-ia.js';

const SOURCE = `serveur "boutique" :
    ia
    donnee commande :
        client : texte
    route "commandes" :
        connecte peut lire commande
    agent "conseiller" :
        consignes "Tu aides."
        peut lire commande
    route "aide" :
        connecte peut parler a agent "conseiller"
    connecte peut demander a ia

page "aide" :
    titre "Aide"
    variable reponse = ""
    variable avis = ""
    champ "question"
    bouton "Demander"
    bouton "Parler"
    quand l'utilisateur clique sur "Demander" :
        demander a ia "Réponds à : {champ "question"}" dans avis
    quand l'utilisateur clique sur "Parler" :
        parler a agent "conseiller" champ "question" dans reponse
`;

describe.skipIf(!DOTNET_PRET)('Revue 4.1.0 — Windows : une clé écrite deux fois dans une réponse ne lève rien', () => {
  let dossier = '';
  let dll = '';
  let serveur: Server;

  beforeAll(async () => {
    serveur = createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        if (req.url === '/api/aide/accords/acc-1') {
          res.writeHead(409, { 'content-type': 'application/json' });
          res.end('{"erreur":"premier","erreur":"Cet accord a déjà été traité [été]."}');
          return;
        }
        res.writeHead(429, { 'content-type': 'application/json' });
        res.end('{"erreur":"premier","erreur":"trop de questions [été]"}');
      });
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    const base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetWindows(pourLaCible(application!, 'windows'), { nom: 'boutique', source: 'boutique.humalis', serveur: base });
    dossier = dossierEssai('ia-win-json');
    const sources: Record<string, string> = { 'Bouchons.cs': bouchonsCs(base, join(dossier, 'donnees')) };
    for (const nom of ['Valeurs.cs', 'IaServeur.cs', 'Agents.cs', 'FluxBornes.cs']) sources[nom] = fichiers.get(`Humalis/${nom}`)!;
    sources['Program.cs'] = `using System;
using System.Linq;
using System.Threading.Tasks;
using Humalis;

public static class Programme
{
    static async Task<string> Essayer(Func<Task> f)
    {
        Messages.Recus.Clear();
        try { await f(); return "MESSAGE:" + string.Join(" / ", Messages.Recus.Select(m => m.texte)); }
        catch (Exception e) { return "PANNE:" + e.GetType().Name; }
    }

    public static async Task<int> Main()
    {
        // Les appels des pages : un refus s'y affiche, rien n'en sort.
        Console.WriteLine("ia=" + await Essayer(() => IaServeur.Demander("Bonjour", null, _ => { })));
        Console.WriteLine("agent=" + await Essayer(() => AgentsServeur.Parler("/api/aide", "conseiller", "Bonjour", _ => { })));
        var accord = new AccordAgentHumalis("acc-1", "compte-alice", "/api/aide", "conseiller", "rembourser", "commande", "1", "", "", null);
        Console.WriteLine("accord=" + await Essayer(async () => { var (statut, erreur) = await AgentsServeur.TrancherAccord(accord, "approuver", () => { }); Messages.Afficher(statut + ":" + erreur, "erreur"); }));
        // La lecture elle-même : la dernière valeur l'emporte, comme en JavaScript.
        Console.WriteLine("lecture=" + await Essayer(() => { Messages.Afficher(V.EcrireJson(V.LireJson("{\\"a\\":1,\\"b\\":{\\"c\\":[1,2],\\"c\\":\\"été\\"},\\"a\\":2}")), "info"); return Task.CompletedTask; }));
        return 0;
    }
}
`;
    dll = construireCs(dossier, sources);
  }, 300_000);

  afterAll(async () => {
    await new Promise<void>((ok) => (serveur ? serveur.close(() => ok()) : ok()));
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  it('le refus s’affiche avec le message du serveur', async () => {
    expect(await lancerCs(dll, [], dossier)).toEqual({
      ia: 'MESSAGE:Trop de questions [été].',
      agent: 'MESSAGE:Trop de questions [été].',
      accord: 'MESSAGE:409:Cet accord a déjà été traité [été].',
      lecture: 'MESSAGE:{"a":2,"b":{"c":"été"}}',
    });
  }, 120_000);
});
