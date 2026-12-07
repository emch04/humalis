/**
 * Les adresses qu'une application Windows ouvre hors d'elle (revue de sécurité 4.0.0, zone 11) : navigateur,
 * logiciel de courriel, téléphone. `UI.OuvrirExterne` les passe à `Process.Start(… UseShellExecute = true)`, qui
 * remet la chaîne au programme inscrit pour le schéma. Une adresse venue d'une donnée ne doit ni changer de schéma
 * (`file:`, `ms-settings:`, `search-ms:`…), ni porter de quoi couper la ligne de commande du programme qui la reçoit
 * (guillemet, espace, retour à la ligne), ni joindre un fichier à un courriel (`mailto:…?attach=`).
 *
 * La classe ne dépend pas de WPF : les essais l'exécutent telle quelle avec .NET, hors de Windows.
 */
export const ADRESSE_EXTERNE_CS = String.raw`// Produit par Humalis : les adresses ouvertes hors de l'application (navigateur, courriel, téléphone).
using System;
using System.Text.RegularExpressions;

namespace Humalis;

public static class AdresseExterneHumalis
{
    /// <summary>Les champs qu'une adresse mailto peut porter : ni pièce jointe, ni en-tête inventé.</summary>
    private static readonly string[] ChampsCourriel = { "to", "cc", "bcc", "subject", "body" };

    private static readonly Regex Numero = new(@"^\+?[0-9][0-9\-.()]{0,31}$", RegexOptions.CultureInvariant);

    /// <summary>
    /// L'adresse telle que Windows la recevra (normalisée par Uri), ou null : la raison du refus est alors dans
    /// « raison », en français, prête à être montrée.
    /// </summary>
    public static string? Verifier(string adresse, out string raison)
    {
        raison = "";
        if (adresse.Length == 0 || adresse.Length > 4096) { raison = "Ce lien est vide ou trop long."; return null; }
        foreach (var c in adresse)
        {
            // Retours à la ligne, tabulations, caractères invisibles ou de sens d'écriture : jamais dans un lien.
            if (char.IsControl(c) || c is '\u200B' or '\u200E' or '\u200F' or '\u2028' or '\u2029' or '\uFEFF' || (c >= '\u202A' && c <= '\u202E') || (c >= '\u2066' && c <= '\u2069'))
            {
                raison = "Ce lien contient un caractère invisible : il n'est pas ouvert.";
                return null;
            }
        }
        if (!Uri.TryCreate(adresse, UriKind.Absolute, out var uri))
        {
            raison = "Ce lien n'est pas une adresse complète : il n'est pas ouvert.";
            return null;
        }
        string sure;
        switch (uri.Scheme.ToLowerInvariant())
        {
            case "https":
            case "http":
                if (uri.IsUnc || uri.IsFile || uri.Host.Length == 0 || uri.HostNameType is UriHostNameType.Basic or UriHostNameType.Unknown)
                {
                    raison = "Ce lien n'a pas de nom de site valable : il n'est pas ouvert.";
                    return null;
                }
                if (uri.UserInfo.Length > 0)
                {
                    raison = "Ce lien cache un nom d'utilisateur avant le nom du site : il n'est pas ouvert.";
                    return null;
                }
                sure = uri.AbsoluteUri;
                break;
            case "mailto":
                var requete = uri.Query.TrimStart('?');
                if (requete.Length > 0)
                {
                    foreach (var morceau in requete.Split('&', ';'))
                    {
                        var champ = Uri.UnescapeDataString(morceau.Split('=')[0]).Trim().ToLowerInvariant();
                        if (morceau.Length > 0 && Array.IndexOf(ChampsCourriel, champ) < 0)
                        {
                            raison = "Un lien de courriel ne peut porter que les destinataires, l'objet et le texte : il n'est pas ouvert.";
                            return null;
                        }
                    }
                }
                sure = uri.AbsoluteUri;
                break;
            case "tel":
                var numero = Uri.UnescapeDataString(uri.GetComponents(UriComponents.Path, UriFormat.UriEscaped)).Replace(" ", "");
                if (uri.Query.Length > 0 || uri.Fragment.Length > 0 || !Numero.IsMatch(numero))
                {
                    raison = "Ce numéro de téléphone n'est pas valable : il n'est pas ouvert.";
                    return null;
                }
                sure = "tel:" + numero;
                break;
            default:
                raison = "Seuls les liens https, http, mailto et tel s'ouvrent hors de l'application.";
                return null;
        }
        // Ce que reçoit le programme inscrit pour le schéma : ni espace, ni guillemet, ni caractère de contrôle.
        foreach (var c in sure)
        {
            if (c <= ' ' || c == '"' || c == '\u007F')
            {
                raison = "Ce lien n'a pas pu être rendu sûr : il n'est pas ouvert.";
                return null;
            }
        }
        return sure;
    }
}
`;
