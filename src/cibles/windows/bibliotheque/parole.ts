/**
 * La parole sur Windows (IA7, P9) : « lire a voix haute texte », avec les voix de Windows
 * (Windows.Media.SpeechSynthesis, sur l'ordinateur). « transcrire » n'existe pas encore sur Windows :
 * la cible le refuse avec la ligne.
 */
import { MESSAGES_PAROLE } from '../../commun/parole.js';

const cs = (texte: string): string => JSON.stringify(texte);

export function paroleCs(langue: string): string {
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
