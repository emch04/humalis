/**
 * Revue 4.1.0 — IA et agents sous Windows, constat 2 (une fiche ou un texte venu d'ailleurs qui désigne un fichier) :
 * `IaServeur.ImageIa` (« avec l'image … ») et `Parole.Transcrire` / `DecoderWav16k` (« transcrire … ») ouvraient le chemin
 * reçu sans la règle commune `Chemins` : chemin réseau (l'identifiant Windows part vers ce serveur), nom de périphérique,
 * flux caché, « .. », lien qui sort du projet ; et l'image était lue en entier avant le contrôle des 5 Mo.
 *
 * Le vrai C# produit est compilé (.NET 10, sans WPF) et lancé. Sur cette machine, « \\serveur\partage\a.png » est un
 * nom de fichier ordinaire : le fichier existe, et l'essai montre qu'il est lu ou refusé.
 */
import { mkdirSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { bouchonsCs, construireCs, dossierEssai, DOTNET_PRET, lancerCs } from './aide-windows-ia.js';

const SOURCE = `serveur "atelier" :
    ia
    connecte peut demander a ia

page "outils" :
    titre "Outils"
    variable reponse = ""
    variable photo = rien
    variable note = rien
    variable texte_dit = ""
    fichier "Photo" dans photo accepte images avec maximum 5 Mo
    bouton "Decrire"
    bouton "Dicter"
    texte reponse
    texte texte_dit
    quand l'utilisateur clique sur "Decrire" :
        demander a ia "Décris cette image" avec l'image photo dans reponse
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans texte_dit
`;

/** Un WAV PCM 16 bits mono de 0,25 s, non silencieux. */
function wav(): Buffer {
  const n = 4000;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / 16000) * 12000), 44 + i * 2);
  return b;
}

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const RESEAU = '\\\\serveur\\partage\\';

describe.skipIf(!DOTNET_PRET)('Revue 4.1.0 — Windows, « avec l’image » et « transcrire » : un chemin reçu passe par la règle des chemins', () => {
  let dossier = '';
  let projet = '';
  let dll = '';

  beforeAll(() => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetWindows(pourLaCible(application!, 'windows'), { nom: 'atelier', source: 'atelier.humalis' });
    dossier = dossierEssai('ia-win-fichiers');
    projet = join(dossier, 'projet');
    mkdirSync(join(projet, 'sons'), { recursive: true });
    mkdirSync(join(dossier, 'ailleurs'), { recursive: true });

    // Ce qu'une fiche venue d'ailleurs peut désigner.
    for (const [nom, octets] of [['a.png', PNG], ['a.wav', wav()]] as const) {
      writeFileSync(join(projet, RESEAU + nom), octets);
      writeFileSync(join(dossier, 'secret.' + nom.slice(2)), octets);
      symlinkSync(join(dossier, 'secret.' + nom.slice(2)), join(projet, 'evasion.' + nom.slice(2)));
      writeFileSync(join(projet, 'CON.' + nom.slice(2)), octets);
      writeFileSync(join(projet, 'cache:flux.' + nom.slice(2)), octets);
      writeFileSync(join(dossier, 'ailleurs', 'choisi.' + nom.slice(2)), octets);
    }
    // Une « image » de 64 Mio (creuse) : elle ne doit pas être lue pour apprendre qu'elle dépasse 5 Mo.
    writeFileSync(join(projet, 'grosse.png'), PNG);
    truncateSync(join(projet, 'grosse.png'), 64 * 1024 * 1024);
    // L'usage normal : accents, espaces, crochets, dans le projet et choisi ailleurs.
    writeFileSync(join(projet, 'photo [2026] été.png'), PNG);
    writeFileSync(join(projet, 'sons', 'note [2026] été.wav'), wav());

    const sources: Record<string, string> = { 'Bouchons.cs': bouchonsCs('http://127.0.0.1:9', join(dossier, 'donnees')) };
    for (const nom of ['Valeurs.cs', 'IaServeur.cs', 'FluxBornes.cs', 'Parole.cs']) sources[nom] = fichiers.get(`Humalis/${nom}`)!;
    sources['Program.cs'] = `using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Humalis;

public static class Programme
{
    static string Image(object? valeur)
    {
        var avant = GC.GetTotalAllocatedBytes(true);
        string sortie;
        try { sortie = "OK:" + V.T(V.Champ(IaServeur.ImageIa(valeur), "type")); }
        catch (ErreurHumalis e) { sortie = "REFUS:" + e.Message; }
        catch (Exception e) { sortie = "PANNE:" + e.GetType().Name; }
        return sortie + "|" + ((GC.GetTotalAllocatedBytes(true) - avant) / (1024 * 1024) >= 32 ? "lue" : "legere");
    }

    static async Task<string> Son(string chemin, string mime = "audio/wav")
    {
        Messages.Recus.Clear();
        var texte = await Parole.Transcrire(V.FicheDe(("chemin", chemin), ("mime", mime)));
        return texte is not null ? "OK:" + texte : "REFUS:" + string.Join(" / ", Messages.Recus.Select(m => m.texte));
    }

    static string Wav(string chemin)
    {
        try { return "OK:" + Parole.DecoderWav16k(chemin).Length; }
        catch (ErreurHumalis e) { return "REFUS:" + e.Message; }
        catch (Exception e) { return "PANNE:" + e.GetType().Name; }
    }

    public static async Task<int> Main(string[] args)
    {
        var ailleurs = args[0];
        Parole.MoteurTranscription = (echantillons, langue) => Task.FromResult<string?>("texte dit");
        var reseau = "\\\\\\\\serveur\\\\partage\\\\";

        // Un texte, ou une fiche venue d'ailleurs.
        Console.WriteLine("image_reseau_texte=" + Image(reseau + "a.png"));
        Console.WriteLine("image_reseau_fiche=" + Image(V.FicheDe(("chemin", reseau + "a.png"), ("mime", "image/png"))));
        Console.WriteLine("image_appareil=" + Image("CON.png"));
        Console.WriteLine("image_flux=" + Image("cache:flux.png"));
        Console.WriteLine("image_parent=" + Image("../secret.png"));
        Console.WriteLine("image_lien=" + Image("evasion.png"));
        Console.WriteLine("image_grosse=" + Image("grosse.png"));
        Console.WriteLine("son_reseau=" + await Son(reseau + "a.wav"));
        Console.WriteLine("son_appareil=" + await Son("CON.wav"));
        Console.WriteLine("son_flux=" + await Son("cache:flux.wav"));
        Console.WriteLine("son_parent=" + await Son("../secret.wav"));
        Console.WriteLine("son_lien=" + await Son("evasion.wav"));
        // Un fichier de cette machine que personne n'a choisi dans l'application : il ne part ni au serveur, ni au moteur.
        Console.WriteLine("image_absolue_texte=" + Image(Path.Combine(ailleurs, "choisi.png")));
        Console.WriteLine("image_absolue_fiche=" + Image(V.FicheDe(("chemin", Path.Combine(ailleurs, "choisi.png")), ("mime", "image/png"))));
        Console.WriteLine("son_absolu=" + await Son(Path.Combine(ailleurs, "choisi.wav")));

        // L'usage normal.
        Console.WriteLine("image_projet=" + Image("photo [2026] été.png"));
        Console.WriteLine("image_donnee=" + Image("data:image/png;base64," + Convert.ToBase64String(new byte[] { 137, 80, 78, 71 })));
        Console.WriteLine("image_texte_libre=" + Image("une phrase, pas un fichier : rien à joindre"));
        Console.WriteLine("son_projet=" + await Son("sons/note [2026] été.wav"));
        Console.WriteLine("wav_projet=" + Wav("sons/note [2026] été.wav"));
        Console.WriteLine("wav_absolu=" + Wav(Path.Combine(ailleurs, "choisi.wav")));

        // Un fichier que la personne a choisi (la fenêtre « Ouvrir » le retient) passe où qu'il soit, même par un chemin
        // que la règle refuserait à une fiche venue d'ailleurs.
        var detour = Path.Combine(ailleurs, "..", "ailleurs", "choisi.png");
        var detourSon = Path.Combine(ailleurs, "..", "ailleurs", "choisi.wav");
        Console.WriteLine("image_detour_non_choisie=" + Image(V.FicheDe(("chemin", detour), ("mime", "image/png"))));
        Console.WriteLine("son_detour_non_choisi=" + await Son(detourSon));
        Chemins.Retenir(detour);
        Chemins.Retenir(detourSon);
        Console.WriteLine("image_choisie=" + Image(V.FicheDe(("chemin", detour), ("mime", "image/png"))));
        Console.WriteLine("son_choisi=" + await Son(detourSon));
        return 0;
    }
}
`;
    dll = construireCs(dossier, sources);
  }, 300_000);

  afterAll(() => { if (dossier) rmSync(dossier, { recursive: true, force: true }); });

  it('refuse le chemin réseau, le périphérique, le flux caché, « .. » et le lien sortant ; garde le fichier du projet et le fichier choisi', async () => {
    const res = await lancerCs(dll, [join(dossier, 'ailleurs')], projet);
    if (process.env.HUMALIS_ESSAI_VOIR) console.log(res);

    const aucune = 'REFUS:Aucune image à joindre.|legere';
    for (const cas of ['image_reseau_texte', 'image_reseau_fiche', 'image_appareil', 'image_flux', 'image_parent', 'image_lien', 'image_detour_non_choisie', 'image_absolue_texte', 'image_absolue_fiche']) {
      expect(res[cas], cas).toBe(aucune);
    }
    // Trop grosse : dit sans la lire.
    expect(res.image_grosse).toBe("REFUS:L'image dépasse 5 Mo.|legere");

    const pasUnSon = "REFUS:Ce fichier n'est pas un son : il ne peut pas être transcrit.";
    for (const cas of ['son_reseau', 'son_appareil', 'son_flux', 'son_parent', 'son_lien', 'son_detour_non_choisi', 'son_absolu']) {
      expect(res[cas], cas).toBe(pasUnSon);
    }

    expect(res.image_projet).toBe('OK:image/png|legere');
    expect(res.image_donnee).toBe('OK:image/png|legere');
    expect(res.image_texte_libre).toBe(aucune);
    expect(res.son_projet).toBe('OK:texte dit');
    expect(res.wav_projet).toBe('OK:4000');
    expect(res.wav_absolu).toBe('OK:4000');
    expect(res.image_choisie).toBe('OK:image/png|legere');
    expect(res.son_choisi).toBe('OK:texte dit');
  }, 200_000);
});
