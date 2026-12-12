/**
 * La lecture bornée des réponses de l'IA et des agents du serveur sous Windows (`Humalis/FluxBornes.cs`), partagée par
 * `IaServeur.cs` et `Agents.cs` : la même règle que sur iPhone, Android et le web (8 Mio pour un flux d'événements).
 */

export const NOM_FLUX_BORNES_CS = 'Humalis/FluxBornes.cs';

export const FLUX_BORNES_CS = String.raw`// Produit par Humalis : la lecture bornée des réponses de l'IA et des agents du serveur.
using System;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace Humalis;

/// <summary>
/// Les lignes d'un flux d'événements, sans jamais garder plus que ce plafond en mémoire : « ReadLineAsync » attendrait la
/// fin d'une ligne qui ne finit pas. Au-delà, la lecture s'arrête et TropLong le dit.
/// </summary>
public sealed class LignesBorneesHumalis
{
    public const long OctetsMax = 8_388_608;

    private readonly Stream flux;
    private readonly byte[] tampon = new byte[16 * 1024];
    private readonly MemoryStream ligne = new();
    private int debut;
    private int fin;
    private long reste;
    private bool premiere = true;

    public bool TropLong { get; private set; }

    public LignesBorneesHumalis(Stream flux, long octetsMax = OctetsMax)
    {
        this.flux = flux;
        reste = octetsMax;
    }

    /// <summary>La ligne suivante, sans sa fin de ligne ; null à la fin du flux, ou au plafond.</summary>
    public async Task<string?> Suivante(CancellationToken annulation = default)
    {
        ligne.SetLength(0);
        while (true)
        {
            if (debut == fin)
            {
                // Au plafond, un octet de plus dit si le flux finissait là ou s'il continue.
                var demande = reste > 0 ? (int)Math.Min(tampon.Length, reste) : 1;
                var lu = await flux.ReadAsync(tampon.AsMemory(0, demande), annulation);
                if (lu == 0) return ligne.Length == 0 ? null : Texte();
                if (reste <= 0)
                {
                    TropLong = true;
                    return null;
                }
                debut = 0;
                fin = lu;
                reste -= lu;
            }
            var saut = Array.IndexOf(tampon, (byte)10, debut, fin - debut);
            if (saut < 0)
            {
                ligne.Write(tampon, debut, fin - debut);
                debut = fin;
                continue;
            }
            ligne.Write(tampon, debut, saut - debut);
            debut = saut + 1;
            return Texte();
        }
    }

    private string Texte()
    {
        var octets = ligne.GetBuffer();
        var n = (int)ligne.Length;
        if (n > 0 && octets[n - 1] == 13) n--;
        var d = 0;
        // La marque d'ordre des octets, au tout début du flux, n'est pas du texte.
        if (premiere && n >= 3 && octets[0] == 0xEF && octets[1] == 0xBB && octets[2] == 0xBF) d = 3;
        premiere = false;
        return Encoding.UTF8.GetString(octets, d, n - d);
    }
}

public static class CorpsBorneHumalis
{
    /// <summary>
    /// Le corps d'une réponse lue d'un coup (un refus, une liste), avec son jeu de caractères ; rien s'il dépasse le plafond
    /// ou n'arrive pas : il n'est jamais gardé en entier.
    /// </summary>
    public static async Task<string> Lire(HttpResponseMessage reponse, long octetsMax = 1_048_576, CancellationToken annulation = default)
    {
        using var delai = CancellationTokenSource.CreateLinkedTokenSource(annulation);
        delai.CancelAfter(TimeSpan.FromSeconds(30));
        try
        {
            await reponse.Content.LoadIntoBufferAsync(octetsMax, delai.Token);
            return await reponse.Content.ReadAsStringAsync(delai.Token);
        }
        catch (OperationCanceledException) when (annulation.IsCancellationRequested) { throw; }
        catch (Exception) { return ""; }
    }
}
`;
