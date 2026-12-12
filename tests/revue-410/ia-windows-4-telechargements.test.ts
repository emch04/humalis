/**
 * Revue 4.1.0 — IA sous Windows, constat 4 (un double appui, ou une question et un agent à la fois) :
 * `IaAppareil.TelechargerModeleVerifie` et `ModeleTranscriptionHumalis.CheminVerifie` n'avaient aucun verrou. Deux demandes
 * du même modèle à la fois se disputaient le fichier partiel : les suivantes échouaient, puis effaçaient le modèle que la
 * première venait de vérifier et de rendre au moteur.
 * Et le chemin, l'adresse et la langue du modèle de transcription s'écrivaient dans `Parole.cs` par `JSON.stringify`, qui
 * laisse passer U+2028 : C# y voit une fin de ligne, et le projet ne se construit plus.
 *
 * Le vrai C# produit est compilé (.NET 10, sans WPF) et lancé contre un faux serveur local.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { bouchonsCs, construireCs, dossierEssai, DOTNET_PRET, lancerCs } from './aide-windows-ia.js';

const SOURCE = `ia "grande" sur l'appareil avec le modele "modeles/gros [fr éà].gguf"

page "dictee" :
    titre "Dictée"
    variable note = rien
    variable texte_dit = ""
    variable avis = ""
    bouton "Dicter"
    bouton "Juger"
    texte texte_dit
    texte avis
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans texte_dit
    quand l'utilisateur clique sur "Juger" :
        demander a ia "grande" "Juge" dans avis
`;

const MIO = 1024 * 1024;
const GROS = Buffer.alloc(12 * MIO, 0x5a);
const SHA_GROS = createHash('sha256').update(GROS).digest('hex');
const VOIX = Buffer.alloc(6 * MIO, 0x56);
const SHA_VOIX = createHash('sha256').update(VOIX).digest('hex');
/** Un nom de modèle recopié d'une page web : une fin de ligne Unicode (U+2028), une apostrophe, des guillemets. */
const CHEMIN_VOIX = 'modeles/voix  « l\'été » "fr" [base].bin';

describe.skipIf(!DOTNET_PRET)('Revue 4.1.0 — Windows, modèles de l’appareil : un seul téléchargement à la fois par modèle', () => {
  let dossier = '';
  let dll = '';
  let serveur: Server;
  const demandes: Record<string, number> = {};

  beforeAll(async () => {
    serveur = createServer((req, res) => {
      res.on('error', () => {});
      const corps = req.url === '/gros' ? GROS : req.url === '/voix' ? VOIX : undefined;
      if (!corps) { res.writeHead(404); res.end(); return; }
      demandes[req.url!] = (demandes[req.url!] ?? 0) + 1;
      res.writeHead(200, { 'content-length': String(corps.length) });
      res.write(corps.subarray(0, corps.length / 2));
      setTimeout(() => res.end(corps.subarray(corps.length / 2)), 200);
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    const base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;

    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetWindows(pourLaCible(application!, 'windows'), {
      nom: 'dictee',
      source: 'dictee.humalis',
      serveurLocal: true,
      whisperWindows: true,
      modelesIa: {
        'modeles/gros [fr éà].gguf': { adresse: `${base}/gros`, sha256: SHA_GROS, tailleMaxMo: 20 },
        [CHEMIN_VOIX]: { adresse: `${base}/voix`, sha256: SHA_VOIX, tailleMaxMo: 20, pour: 'transcrire' },
      },
    } as never);
    dossier = dossierEssai('ia-win-modeles');
    const sources: Record<string, string> = { 'Bouchons.cs': bouchonsCs(base, join(dossier, 'donnees')) };
    for (const nom of ['Valeurs.cs', 'TelechargementBorne.cs', 'IaAppareil.cs', 'Parole.cs']) sources[nom] = fichiers.get(`Humalis/${nom}`)!;
    sources['Program.cs'] = `using System;
using System.Collections.Concurrent;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Threading.Tasks;
using Humalis;

/// Un moteur met du temps à charger son modèle : le témoin relève ce que contient le fichier un peu après l'avoir reçu.
public sealed class MoteurTemoin : IMoteurIaAppareilHumalis
{
    public readonly ConcurrentQueue<string> Charges = new();
    public async Task Executer(string cheminFichier, string invite, string? consigne, string? nomSchema, string? grammaireGbnf, Action<object?> recevoir)
    {
        await Task.Delay(300);
        Charges.Enqueue(Programme.Empreinte(cheminFichier));
        recevoir("réponse du modèle");
    }
}

public static class Programme
{
    public static string Empreinte(string chemin) => File.Exists(chemin) ? Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(chemin))).ToLowerInvariant() : "absent";

    static async Task<string> Demander()
    {
        try { var recu = ""; await IaAppareil.DemanderOuEchouer("grande", "Bonjour", null, v => recu = V.T(v)); return "OK:" + recu; }
        catch (ErreurHumalis e) { return "REFUS:" + e.Message; }
    }

    static async Task<string> Voix()
    {
        try { var chemin = await ModeleTranscriptionHumalis.CheminVerifie(); await Task.Delay(300); return "OK:" + Empreinte(chemin); }
        catch (ErreurHumalis e) { return "REFUS:" + e.Message; }
    }

    public static async Task<int> Main()
    {
        var moteur = new MoteurTemoin();
        IaAppareil.MoteurGguf = moteur;
        var reponses = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Task.Run(Demander)));
        Console.WriteLine("reponses=" + string.Join("|", reponses));
        Console.WriteLine("charges=" + string.Join(",", moteur.Charges));
        var voix = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Task.Run(Voix)));
        Console.WriteLine("voix=" + string.Join("|", voix));
        // Le modèle rangé sert ensuite sans nouveau téléchargement.
        Console.WriteLine("ensuite=" + await Demander() + "|" + await Voix());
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

  it('quatre demandes à la fois réussissent toutes, et le modèle n’est téléchargé qu’une fois', async () => {
    const res = await lancerCs(dll, [], dossier);
    expect(res).toEqual({
      reponses: Array.from({ length: 4 }, () => 'OK:réponse du modèle').join('|'),
      // Ce que le moteur a trouvé dans le fichier au moment de le charger : le modèle vérifié, les quatre fois.
      charges: Array.from({ length: 4 }, () => SHA_GROS).join(','),
      voix: Array.from({ length: 4 }, () => `OK:${SHA_VOIX}`).join('|'),
      ensuite: `OK:réponse du modèle|OK:${SHA_VOIX}`,
    });
    expect(demandes).toEqual({ '/gros': 1, '/voix': 1 });
    const modeles = join(dossier, 'donnees', 'modeles');
    expect(readdirSync(modeles).sort()).toEqual([`${SHA_GROS}.gguf`, `${SHA_VOIX}.bin`].sort());
    expect(existsSync(join(modeles, `${SHA_GROS}.gguf`)) && readFileSync(join(modeles, `${SHA_GROS}.gguf`)).equals(GROS)).toBe(true);
  }, 200_000);
});
