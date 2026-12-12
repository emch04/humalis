/**
 * La parole sur Windows (IA7, P8 et P9) :
 * - « lire a voix haute texte » : les voix de Windows (`Windows.Media.SpeechSynthesis`, sur l'ordinateur) ;
 * - « transcrire note dans texte_dit » : validation stricte du son (parade D6 sur les WAV à en-tête incohérent,
 *   durée <= 10 min, non vide, non silencieux), décodage WAV PCM pur C# + transcodage WinRT (`Windows.Media.Transcoding`)
 *   pour `.m4a` / `.mp3` / `.flac` / `.ogg`, et transcription locale par `whisper.cpp v1.9.6` (MIT, P/Invoke
 *   `whisper_humalis.dll`) avec téléchargement borné vérifié SHA-256 (`TelechargementBorneHumalis`, parades D5 et D7).
 *   Rien ne quitte le PC.
 */
import type { Application } from '../../../ri/types.js';
import type { ReglageModeleIa } from '../../commun/ia-appareil.js';
import { TAILLE_MAX_MO_DEFAUT } from '../../commun/ia-appareil.js';
import { DUREE_MAX_SECONDES, MESSAGES_PAROLE, TAUX_PAROLE, emploiDeLaParole, langueParole } from '../../commun/parole.js';
import { chaineCs } from '../noms.js';

// Une chaîne C# : U+2028, U+2029 et U+0085 y sont des fins de ligne, que JSON.stringify laisse passer.
const cs = chaineCs;

export interface WhisperWindows {
  modele: { chemin: string; reglage: ReglageModeleIa };
  autoriserLocal: boolean;
}

export function paroleCs(applicationOuLangue: Application | string, whisper?: WhisperWindows): string {
  const langue = typeof applicationOuLangue === 'string' ? applicationOuLangue : langueParole(applicationOuLangue);
  const transcrire = typeof applicationOuLangue === 'string' ? false : emploiDeLaParole(applicationOuLangue).transcrire !== undefined;
  const avecWhisper = transcrire && whisper !== undefined;

  // Quand le programme emploie seulement « lire a voix haute », on garde le fichier minimal exact.
  if (!transcrire) {
    return String.raw`// Produit par Humalis : lire à voix haute avec les voix de Windows (Windows.Media.SpeechSynthesis).
using System;
using System.Linq;
using System.Threading.Tasks;
using global::Windows.Media.Core;
using global::Windows.Media.Playback;
using global::Windows.Media.SpeechSynthesis;

namespace Humalis;

public static class Parole
{
    /// <summary>La langue de la parole : celle de l'application.</summary>
    private const string Langue = ${cs(langue)};
    private static readonly SpeechSynthesizer Synthetiseur = new();
    private static readonly MediaPlayer Lecteur = new();

    /// <summary>« lire a voix haute texte » : la lecture démarre, la suite continue ; une nouvelle lecture remplace la précédente.</summary>
    public static async Task LireAVoixHaute(string texte)
    {
        var propre = (texte ?? "").Trim();
        if (propre.Length == 0) return;
        // La voix par défaut si elle parle la langue, sinon la première voix de cette langue installée sur Windows.
        var voix = SpeechSynthesizer.DefaultVoice is { } parDefaut && parDefaut.Language.StartsWith(Langue, StringComparison.OrdinalIgnoreCase)
            ? parDefaut
            : SpeechSynthesizer.AllVoices.FirstOrDefault(v => v.Language.StartsWith(Langue, StringComparison.OrdinalIgnoreCase));
        if (voix is null)
        {
            Messages.Afficher(${cs(MESSAGES_PAROLE.aucuneVoix('LANGUE'))}.Replace("LANGUE", Langue), "erreur");
            return;
        }
        try
        {
            Synthetiseur.Voice = voix;
            var flux = await Synthetiseur.SynthesizeTextToStreamAsync(propre);
            Lecteur.Pause();
            Lecteur.Source = MediaSource.CreateFromStream(flux, flux.ContentType);
            Lecteur.Play();
            System.Diagnostics.Debug.WriteLine($"[humalis] lire a voix haute ({voix.Language}, {voix.DisplayName}) : {propre}");
        }
        catch (Exception)
        {
            Messages.Afficher(${cs(MESSAGES_PAROLE.lectureEchec)}, "erreur");
        }
    }
}
`;
  }

  const r = whisper?.modele.reglage;
  const tailleMax = ((r?.tailleMaxMo ?? TAILLE_MAX_MO_DEFAUT) * 1024 * 1024);

  const blocWhisper = avecWhisper
    ? `
internal static class WhisperNatifHumalis
{
    private const string DLL = "whisper_humalis";

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl), DefaultDllImportSearchPaths(DllImportSearchPath.AssemblyDirectory)]
    internal static extern int humalis_whisper_transcrire(
        [MarshalAs(UnmanagedType.LPUTF8Str)] string cheminModele,
        float[] echantillons,
        int nEchantillons,
        [MarshalAs(UnmanagedType.LPUTF8Str)] string langue,
        byte[] sortieBuf,
        int sortieCap,
        byte[] erreurBuf,
        int erreurCap);
}

internal static class ModeleTranscriptionHumalis
{
    private static readonly string CheminModele = ${cs(whisper!.modele.chemin)};
    private static readonly string Adresse = ${cs(r!.adresse)};
    private static readonly string Sha256Attendu = ${cs(r!.sha256)};
    private static readonly long TailleMax = ${tailleMax}L;
    private static readonly bool AutoriserLocal = ${whisper!.autoriserLocal ? 'true' : 'false'};

    public static bool EstUrlSure(Uri url)
    {
        if (!string.IsNullOrEmpty(url.UserInfo)) return false;
        var schema = url.Scheme.ToLowerInvariant();
        if (schema == "https") return !string.IsNullOrEmpty(url.Host);
        if (AutoriserLocal && schema == "http")
        {
            var hote = url.Host.ToLowerInvariant();
            return hote == "localhost" || hote == "127.0.0.1" || hote == "::1";
        }
        return false;
    }

    private static string Empreinte(string chemin)
    {
        using var flux = File.OpenRead(chemin);
        using var h = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var tampon = new byte[64 * 1024];
        int lu;
        while ((lu = flux.Read(tampon, 0, tampon.Length)) > 0) h.AppendData(tampon, 0, lu);
        return Convert.ToHexString(h.GetHashAndReset()).ToLowerInvariant();
    }

    /// <summary>Un seul téléchargement à la fois : une seconde demande attend la première, puis trouve le modèle rangé.</summary>
    public static Task<string> CheminVerifie() => TelechargementBorneHumalis.UnParCle("parole:" + Sha256Attendu, CheminSousVerrou);

    private static async Task<string> CheminSousVerrou()
    {
        var dossier = Path.Combine(Memoire.Dossier, "modeles");
        Directory.CreateDirectory(dossier);
        var final = Path.Combine(dossier, $"{Sha256Attendu}.bin");
        var part = Path.Combine(dossier, $"{Sha256Attendu}.bin.part");

        if (File.Exists(final))
        {
            try
            {
                if (new FileInfo(final).Length <= TailleMax && Empreinte(final) == Sha256Attendu) return final;
            }
            catch (Exception) { }
            try { File.Delete(final); } catch (Exception) { }
        }
        if (!Uri.TryCreate(Adresse, UriKind.Absolute, out var url) || !EstUrlSure(url))
            throw new ErreurHumalis($"L'adresse du modèle « {CheminModele} » doit utiliser https://.");

        try { if (File.Exists(part)) File.Delete(part); } catch (Exception) { }
        try
        {
            (string empreinte, long octets) recu;
            try
            {
                recu = await TelechargementBorneHumalis.Telecharger(url, part, TailleMax, EstUrlSure);
            }
            catch (RefusTelechargementHumalis refus)
            {
                throw refus.Code switch
                {
                    CodeRefusTelechargement.TropGrand => new ErreurHumalis("Le modèle de transcription dépasse la taille maximale autorisée."),
                    CodeRefusTelechargement.Interrompu => new ErreurHumalis("Le téléchargement du modèle de transcription a été interrompu."),
                    _ => new ErreurHumalis("Le téléchargement du modèle de transcription a échoué."),
                };
            }
            if (recu.empreinte != Sha256Attendu)
                throw new ErreurHumalis($"L'empreinte SHA-256 du modèle « {CheminModele} » ne correspond pas : fichier refusé et effacé.");
            try { File.Move(part, final, overwrite: true); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new ErreurHumalis("Le téléchargement du modèle de transcription a échoué."); }
            return final;
        }
        catch
        {
            try { if (File.Exists(part)) File.Delete(part); } catch (Exception) { }
            try { if (File.Exists(final)) File.Delete(final); } catch (Exception) { }
            throw;
        }
    }
}
`
    : '';

  return `// Produit par Humalis : la parole sur Windows (« transcrire … dans … », « lire a voix haute … »), sur l'appareil.
using System;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
#if !HUMALIS_SANS_WPF
using global::Windows.Media.Core;
using global::Windows.Media.MediaProperties;
using global::Windows.Media.Playback;
using global::Windows.Media.SpeechSynthesis;
using global::Windows.Media.Transcoding;
using global::Windows.Storage;
#endif

namespace Humalis;
${blocWhisper}
public static class Parole
{
    private const string Langue = ${cs(langue)};
    private const double DureeMaxSecondes = ${DUREE_MAX_SECONDES}d;
    private const int TauxCible = ${TAUX_PAROLE};
    private const long TailleMaxOctets = 200L * 1024 * 1024;
    private static readonly Regex MotifMarques = new("\\\\[[^\\\\]]*\\\\]|\\\\([^)]*\\\\)", RegexOptions.Compiled);
#if !HUMALIS_SANS_WPF
    private static readonly SpeechSynthesizer Synthetiseur = new();
    private static readonly MediaPlayer Lecteur = new();
#endif

    /// <summary>Moteur de transcription injectable (pour les essais ou whisper.cpp natif).</summary>
    public static Func<float[], string, Task<string?>>? MoteurTranscription { get; set; }

    /// <summary>« lire a voix haute texte » : la lecture démarre, la suite continue ; une nouvelle lecture remplace la précédente.</summary>
    public static async Task LireAVoixHaute(string texte)
    {
#if !HUMALIS_SANS_WPF
        var propre = (texte ?? "").Trim();
        if (propre.Length == 0) return;
        var voix = SpeechSynthesizer.DefaultVoice is { } parDefaut && parDefaut.Language.StartsWith(Langue, StringComparison.OrdinalIgnoreCase)
            ? parDefaut
            : SpeechSynthesizer.AllVoices.FirstOrDefault(v => v.Language.StartsWith(Langue, StringComparison.OrdinalIgnoreCase));
        if (voix is null)
        {
            Messages.Afficher(${cs(MESSAGES_PAROLE.aucuneVoix('LANGUE'))}.Replace("LANGUE", Langue), "erreur");
            return;
        }
        try
        {
            Synthetiseur.Voice = voix;
            var flux = await Synthetiseur.SynthesizeTextToStreamAsync(propre);
            Lecteur.Pause();
            Lecteur.Source = MediaSource.CreateFromStream(flux, flux.ContentType);
            Lecteur.Play();
            System.Diagnostics.Debug.WriteLine($"[humalis] lire a voix haute ({voix.Language}, {voix.DisplayName}) : {propre}");
        }
        catch (Exception)
        {
            Messages.Afficher(${cs(MESSAGES_PAROLE.lectureEchec)}, "erreur");
        }
#else
        await Task.CompletedTask;
#endif
    }

    /// <summary>
    /// Décode un fichier WAV PCM/IEEE-float en mono 16 kHz (float32) avec contrôle strict de l'en-tête (parade D6) :
    /// RIFF/WAVE exigé, bloc fmt complet, byteRate == sampleRate * blockAlign, présence de data, durée <= 10 min,
    /// non vide et non silencieux.
    /// </summary>
    public static float[] DecoderWav16k(string chemin)
    {
        chemin = CheminSur(chemin);
        if (!File.Exists(chemin)) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
        var info = new FileInfo(chemin);
        if (info.Length == 0) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.vide)});
        if (info.Length > TailleMaxOctets) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.tropLong)});

        var octets = File.ReadAllBytes(chemin);
        if (octets.Length < 44) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
        if (Encoding.ASCII.GetString(octets, 0, 4) != "RIFF" || Encoding.ASCII.GetString(octets, 8, 4) != "WAVE")
            throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});

        var pos = 12;
        var aFmt = false;
        var aData = false;
        ushort format = 0;
        ushort canaux = 0;
        uint frequence = 0;
        uint debitOctets = 0;
        ushort alignement = 0;
        ushort bits = 0;
        var debutData = 0;
        uint tailleData = 0;

        while (pos + 8 <= octets.Length)
        {
            var id = Encoding.ASCII.GetString(octets, pos, 4);
            var taille = BitConverter.ToUInt32(octets, pos + 4);
            var corps = pos + 8;
            if (id == "fmt ")
            {
                if (taille < 16 || corps + 16 > octets.Length) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
                format = BitConverter.ToUInt16(octets, corps);
                canaux = BitConverter.ToUInt16(octets, corps + 2);
                frequence = BitConverter.ToUInt32(octets, corps + 4);
                debitOctets = BitConverter.ToUInt32(octets, corps + 8);
                alignement = BitConverter.ToUInt16(octets, corps + 12);
                bits = BitConverter.ToUInt16(octets, corps + 14);
                aFmt = true;
            }
            else if (id == "data")
            {
                debutData = corps;
                tailleData = taille;
                aData = true;
                break;
            }
            long saut = (long)corps + taille + (taille % 2);
            if (saut <= pos || saut > octets.Length) break;
            pos = (int)saut;
        }

        if (!aFmt || !aData) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
        if (format is not (1 or 3)) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
        if (canaux < 1 || canaux > 8 || frequence < 1 || frequence > 384_000) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
        if (format == 1 && bits is not (8 or 16 or 24 or 32)) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
        if (format == 3 && bits != 32) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
        var alignementAttendu = canaux * (bits / 8);
        if (alignement == 0 || alignement != alignementAttendu) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
        // Parade D6 : le débit déclaré doit correspondre exactement à fréquence * bloc (sinon un son long peut se déguiser).
        if (debitOctets == 0 || (ulong)debitOctets != (ulong)frequence * (ulong)alignement)
            throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
        if (tailleData == 0) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.vide)});

        var dureeDeclaree = (double)tailleData / debitOctets;
        if (dureeDeclaree > DureeMaxSecondes) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.tropLong)});

        var disponibles = Math.Min((long)tailleData, octets.Length - debutData);
        var trames = (int)(disponibles / alignement);
        if (trames <= 0) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.vide)});
        if ((double)trames / frequence > DureeMaxSecondes) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.tropLong)});

        var mono = new float[trames];
        var octetsParEchantillon = bits / 8;
        var pic = 0f;
        for (var i = 0; i < trames; i++)
        {
            double somme = 0;
            var baseOff = debutData + i * alignement;
            for (var c = 0; c < canaux; c++)
            {
                var off = baseOff + c * octetsParEchantillon;
                double v = (format, bits) switch
                {
                    (1, 8) => (octets[off] - 128) / 128.0,
                    (1, 16) => BitConverter.ToInt16(octets, off) / 32768.0,
                    (1, 24) => ((octets[off] | (octets[off + 1] << 8) | ((sbyte)octets[off + 2] << 16)) / 8388608.0),
                    (1, 32) => BitConverter.ToInt32(octets, off) / 2147483648.0,
                    (3, 32) => BitConverter.ToSingle(octets, off),
                    _ => 0.0,
                };
                if (!double.IsFinite(v)) v = 0.0;
                somme += v;
            }
            var e = (float)Math.Clamp(somme / canaux, -1.0, 1.0);
            mono[i] = e;
            var a = Math.Abs(e);
            if (a > pic) pic = a;
        }
        if (pic < 1e-4f) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.rienEntendu)});

        if (frequence == TauxCible) return mono;
        var ratio = (double)frequence / TauxCible;
        var nSortie = Math.Max(1, (int)Math.Round(trames / ratio));
        var sortie = new float[nSortie];
        for (var i = 0; i < nSortie; i++)
        {
            var src = i * ratio;
            var idx = (int)src;
            var frac = (float)(src - idx);
            var a = mono[Math.Min(idx, trames - 1)];
            var b = mono[Math.Min(idx + 1, trames - 1)];
            sortie[i] = a + (b - a) * frac;
        }
        return sortie;
    }

    /// <summary>
    /// Le chemin d'un son, par la règle commune des chemins : un fichier choisi ou enregistré par la personne s'ouvre où qu'il
    /// soit ; un chemin venu d'ailleurs ne mène ni à un partage réseau, ni à un périphérique, ni hors du projet.
    /// </summary>
    private static string CheminSur(string chemin)
    {
        try { return Chemins.DUneFiche(chemin); }
        catch (Exception) { throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)}); }
    }

    private static async Task<float[]> ChargerEchantillons16k(string chemin)
    {
        if (chemin.EndsWith(".wav", StringComparison.OrdinalIgnoreCase))
            return DecoderWav16k(chemin);
#if !HUMALIS_SANS_WPF
        var tempWav = Path.Combine(Path.GetTempPath(), "humalis-transcrire-" + Guid.NewGuid().ToString("N") + ".wav");
        try
        {
            var source = await StorageFile.GetFileFromPathAsync(chemin);
            var dossierTemp = await StorageFolder.GetFolderFromPathAsync(Path.GetTempPath());
            var dest = await dossierTemp.CreateFileAsync(Path.GetFileName(tempWav), CreationCollisionOption.ReplaceExisting);
            var profil = MediaEncodingProfile.CreateWav(AudioEncodingQuality.Low);
            profil.Audio = AudioEncodingProperties.CreatePcm((uint)TauxCible, 1, 16);
            var transcodeur = new MediaTranscoder();
            var prep = await transcodeur.PrepareFileTranscodeAsync(source, dest, profil);
            if (!prep.CanTranscode) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
            await prep.TranscodeAsync();
            return DecoderWav16k(tempWav);
        }
        catch (ErreurHumalis) { throw; }
        catch (Exception) { throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)}); }
        finally
        {
            try { if (File.Exists(tempWav)) File.Delete(tempWav); } catch (Exception) { }
        }
#else
        await Task.CompletedTask;
        throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
#endif
    }

    private static string NettoyerTexte(string brut)
    {
        var sans = MotifMarques.Replace(brut ?? "", " ");
        return string.Join(" ", sans.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
    }

    /// <summary>« transcrire note dans texte_dit » : le texte reconnu sur l'appareil, ou null si erreur affichée.</summary>
    public static async Task<string?> Transcrire(object? fichier)
    {
        try
        {
            if (fichier is not Fiche f || V.Champ(f, "chemin") is not string recu)
                throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
            var chemin = CheminSur(recu);
            if (!File.Exists(chemin)) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
            var mime = V.T(V.Champ(f, "mime"));
            if (mime.Length > 0 && !mime.StartsWith("audio/", StringComparison.OrdinalIgnoreCase) && !mime.StartsWith("video/", StringComparison.OrdinalIgnoreCase))
                throw new ErreurHumalis(${cs(MESSAGES_PAROLE.pasUnSon)});
            var taille = new FileInfo(chemin).Length;
            if (taille == 0) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.vide)});
            if (taille > TailleMaxOctets) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.tropLong)});

            var echantillons = await ChargerEchantillons16k(chemin);

            if (MoteurTranscription is not null)
            {
                var t = NettoyerTexte(await MoteurTranscription(echantillons, Langue) ?? "");
                if (t.Length == 0) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.rienEntendu)});
                return t;
            }
${avecWhisper ? `            var modele = await ModeleTranscriptionHumalis.CheminVerifie();
            var brut = await Task.Run(() =>
            {
                var sortieBuf = new byte[128 * 1024];
                var erreurBuf = new byte[512];
                int rc;
                try
                {
                    rc = WhisperNatifHumalis.humalis_whisper_transcrire(modele, echantillons, echantillons.Length, Langue, sortieBuf, sortieBuf.Length, erreurBuf, erreurBuf.Length);
                }
                catch (DllNotFoundException)
                {
                    throw new ErreurHumalis("La bibliothèque native whisper_humalis.dll n'est pas à côté de l'application : construisez natif/whisper (voir LISEZMOI.md).");
                }
                if (rc != 0)
                {
                    var nErr = Array.IndexOf(erreurBuf, (byte)0);
                    if (nErr < 0) nErr = erreurBuf.Length;
                    var msg = Encoding.UTF8.GetString(erreurBuf, 0, nErr).Trim();
                    throw new ErreurHumalis(msg.Length > 0 ? msg : ${cs(MESSAGES_PAROLE.echec)});
                }
                var nOut = Array.IndexOf(sortieBuf, (byte)0);
                if (nOut < 0) nOut = sortieBuf.Length;
                return Encoding.UTF8.GetString(sortieBuf, 0, nOut);
            });
            var propre = NettoyerTexte(brut);
            if (propre.Length == 0) throw new ErreurHumalis(${cs(MESSAGES_PAROLE.rienEntendu)});
            return propre;` : `            throw new ErreurHumalis(${cs(MESSAGES_PAROLE.indisponible)});`}
        }
        catch (ErreurHumalis e)
        {
            Messages.Afficher(e.Message, "erreur");
            return null;
        }
        catch (Exception)
        {
            Messages.Afficher(${cs(MESSAGES_PAROLE.echec)}, "erreur");
            return null;
        }
    }
}
`;
}
