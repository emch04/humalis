/**
 * Revue 4.1.0 — IA et agents sous Windows, constat 1 (un serveur hostile ou un relais) :
 * `IaServeur.FluxIa` et `AgentsServeur.LireFluxAgent` lisaient le flux par `StreamReader.ReadLineAsync`, sans plafond :
 * une ligne qui ne finit pas remplit la mémoire, un flux de lignes sans texte ne finit jamais, et le corps d'un refus
 * (ou la liste des accords) se lisait en entier, jusqu'à 2 Go.
 *
 * Le vrai C# produit est compilé (.NET 10, sans WPF) et lancé contre un faux serveur local.
 */
import { rmSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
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
    texte reponse
    texte avis
    quand l'utilisateur clique sur "Demander" :
        demander a ia "Réponds à : {champ "question"}" dans avis
    quand l'utilisateur clique sur "Parler" :
        parler a agent "conseiller" champ "question" dans reponse
`;

const MIO = 1024 * 1024;
/** Une réponse permise : des accents, des espaces, des crochets, par petits morceaux. */
const MORCEAU = 'Voici [la suite] de l’été, détaillée. ';
const LONGUE_AGENT = MORCEAU.repeat(Math.floor(240_000 / MORCEAU.length));
const LONGUE_IA = MORCEAU.repeat(Math.floor(600_000 / MORCEAU.length));

describe.skipIf(!DOTNET_PRET)('Revue 4.1.0 — Windows, IA du serveur et agents : un flux ne remplit jamais la mémoire', () => {
  let dossier = '';
  let dll = '';
  let serveur: Server;
  const ecrits: Record<string, number> = {};

  /** Écrit sans fin (jusqu'à « plafond »), tant que le client lit ; compte ce qu'il a accepté. */
  function deverser(res: ServerResponse, cle: string, bloc: Buffer, plafond: number): void {
    ecrits[cle] = 0;
    res.on('error', () => {});
    const suite = (): void => {
      while (!res.destroyed && ecrits[cle]! < plafond) {
        ecrits[cle]! += bloc.length;
        if (!res.write(bloc)) { res.once('drain', suite); return; }
      }
      // Le serveur ne ferme jamais : c'est au client de s'arrêter.
    };
    suite();
  }

  function flux(res: ServerResponse, cas: string, prefixe: string, longue: string): void {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (cas === 'LIGNE') {
      res.write('data: {"t":"');
      deverser(res, `${prefixe}-ligne`, Buffer.alloc(256 * 1024, 'a'), 48 * MIO);
      return;
    }
    if (cas === 'PINGS') {
      deverser(res, `${prefixe}-pings`, Buffer.from('data: {"ping":1}\n\n'.repeat(4096)), 64 * MIO);
      return;
    }
    if (cas === 'LONGUE') {
      for (let i = 0; i < longue.length; i += MORCEAU.length) res.write(`data: ${JSON.stringify({ t: longue.slice(i, i + MORCEAU.length) })}\r\n\r\n`);
      res.write(`data: ${JSON.stringify({ fin: { conversation: 'c-longue' } })}\n\n`);
      res.end();
      return;
    }
    res.write(`data: ${JSON.stringify({ t: 'Bonjour [été].' })}\n\n`);
    res.write(`data: ${JSON.stringify({ fin: { conversation: 'c-1' } })}\n\n`);
    res.end();
  }

  beforeAll(async () => {
    serveur = createServer((req, res) => {
      let corps = '';
      req.on('data', (c) => { corps += c; });
      req.on('end', () => {
        const json = corps ? JSON.parse(corps) as { question?: unknown; message?: string } : {};
        if (req.url === '/auth/ia') {
          const cas = String(json.question ?? '');
          if (cas === 'REFUS') {
            res.writeHead(500, { 'content-type': 'application/json' });
            res.write('{"erreur":"');
            deverser(res, 'ia-refus', Buffer.alloc(256 * 1024, 'a'), 48 * MIO);
            return;
          }
          flux(res, cas, 'ia', LONGUE_IA);
          return;
        }
        if (req.url === '/api/aide' && req.method === 'POST') {
          const cas = String(json.message ?? '');
          if (cas === 'REFUS') {
            res.writeHead(500, { 'content-type': 'application/json' });
            res.write('{"erreur":"');
            deverser(res, 'agent-refus', Buffer.alloc(256 * 1024, 'a'), 48 * MIO);
            return;
          }
          flux(res, cas, 'agent', LONGUE_AGENT);
          return;
        }
        if (req.url === '/api/aide/accords/acc-pings' && req.method === 'POST') { flux(res, 'PINGS', 'accord', ''); return; }
        if (req.url === '/api/aide/accords?pour=moi') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.write('[');
          deverser(res, 'accords-liste', Buffer.from('{"id":"x","agent":"conseiller"},'.repeat(8192)), 64 * MIO);
          return;
        }
        res.writeHead(404);
        res.end();
      });
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    const base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;

    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetWindows(pourLaCible(application!, 'windows'), { nom: 'boutique', source: 'boutique.humalis', serveur: base });
    dossier = dossierEssai('ia-win-flux');
    const sources: Record<string, string> = { 'Bouchons.cs': bouchonsCs(base, join(dossier, 'donnees')) };
    for (const nom of ['Valeurs.cs', 'IaServeur.cs', 'Agents.cs', 'FluxBornes.cs']) {
      const texte = fichiers.get(`Humalis/${nom}`);
      if (texte !== undefined) sources[nom] = texte;
    }
    sources['Program.cs'] = `using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Humalis;

public static class Programme
{
    // Chaque cas a son délai : sur l'ancien code, une lecture qui ne finit pas se voit, sans bloquer l'essai.
    static async Task<string> Borne(Func<Task<string>> f, int ms = 8000)
    {
        var t = Task.Run(async () =>
        {
            try { return "OK:" + await f(); }
            catch (ErreurHumalis e) { return "REFUS:" + e.Message; }
            catch (Exception e) { return "PANNE:" + e.GetType().Name; }
        });
        return await Task.WhenAny(t, Task.Delay(ms)) == t ? await t : "SANS_FIN";
    }

    public static async Task<int> Main()
    {
        foreach (var cas in new[] { "LIGNE", "PINGS", "REFUS", "LONGUE", "COURTE" })
        {
            Console.WriteLine("ia_" + cas + "=" + await Borne(async () => { var recu = ""; await IaServeur.DemanderOuEchouer(cas, null, m => recu += m); return recu.Length + ":" + (recu.Length > 40 ? recu[^40..] : recu); }));
            Console.WriteLine("agent_" + cas + "=" + await Borne(async () => { var recu = ""; await AgentsServeur.ParlerOuEchouer("/api/aide", "conseiller", cas, t => recu = t); return recu.Length + ":" + (recu.Length > 40 ? recu[^40..] : recu); }));
        }
        var accord = new AccordAgentHumalis("acc-pings", "compte-alice", "/api/aide", "conseiller", "rembourser", "commande", "1", "", "", null);
        Console.WriteLine("accord_PINGS=" + await Borne(async () => { var (statut, erreur) = await AgentsServeur.TrancherAccord(accord, "approuver", () => { }); return statut + ":" + erreur; }));
        Console.WriteLine("accords_LISTE=" + await Borne(async () => (await AgentsServeur.AccordsEnAttente("/api/aide")).Count.ToString()));
        Console.Out.Flush();
        Environment.Exit(0);
        return 0;
    }
}
`;
    dll = construireCs(dossier, sources);
  }, 300_000);

  afterAll(async () => {
    serveur?.closeAllConnections();
    await new Promise<void>((ok) => (serveur ? serveur.close(() => ok()) : ok()));
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  it('coupe une ligne sans fin, un flux sans texte et un refus démesuré, sans toucher à une longue réponse permise', async () => {
    const res = await lancerCs(dll, [], dossier, 150_000);
    if (process.env.HUMALIS_ESSAI_VOIR) console.log(res, ecrits);

    // Une ligne qui ne finit pas : coupée à 8 Mio, jamais gardée en entier.
    expect(res.ia_LIGNE).toBe('REFUS:La réponse était trop longue : elle a été coupée.');
    expect(res.agent_LIGNE).toBe("REFUS:La réponse de l'agent était trop longue : elle a été coupée.");
    expect(ecrits['ia-ligne']).toBeLessThan(16 * MIO);
    expect(ecrits['agent-ligne']).toBeLessThan(16 * MIO);

    // Des lignes sans texte, sans fin : le flux entier a le même plafond.
    expect(res.ia_PINGS).toBe('REFUS:La réponse était trop longue : elle a été coupée.');
    expect(res.agent_PINGS).toBe("REFUS:La réponse de l'agent était trop longue : elle a été coupée.");
    expect(res.accord_PINGS).toBe("OK:200:La réponse de l'agent était trop longue : elle a été coupée.");
    expect(ecrits['ia-pings']).toBeLessThan(16 * MIO);
    expect(ecrits['agent-pings']).toBeLessThan(16 * MIO);
    expect(ecrits['accord-pings']).toBeLessThan(16 * MIO);

    // Le corps d'un refus : son début suffit pour le message ; le reste n'est pas gardé.
    expect(res.ia_REFUS).toBe("REFUS:Le serveur n'a pas répondu. Réessayez dans un instant.");
    expect(res.agent_REFUS).toBe("REFUS:Le serveur n'a pas répondu. Réessayez dans un instant.");
    // Le serveur compte ce qu'il a donné au système : s'y ajoutent les tampons du réseau, plusieurs Mio sur une machine chargée.
    expect(ecrits['ia-refus']).toBeLessThan(16 * MIO);
    expect(ecrits['agent-refus']).toBeLessThan(16 * MIO);

    // La liste des accords en attente : démesurée, elle est ignorée.
    expect(res.accords_LISTE).toBe('OK:0');
    expect(ecrits['accords-liste']).toBeLessThan(16 * MIO);

    // L'usage normal : accents, espaces, crochets, fins de ligne « \\r\\n », 240 000 et 600 000 caractères par petits morceaux.
    const fin = LONGUE_AGENT.slice(-40);
    expect(res.agent_LONGUE).toBe(`OK:${LONGUE_AGENT.length}:${fin}`);
    expect(res.ia_LONGUE).toBe(`OK:${LONGUE_IA.length}:${LONGUE_IA.slice(-40)}`);
    expect(res.ia_COURTE).toBe('OK:14:Bonjour [été].');
    expect(res.agent_COURTE).toBe('OK:14:Bonjour [été].');
  }, 200_000);
});
