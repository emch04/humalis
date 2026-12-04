/** Les éléments XML en C# et leur lecture avec XmlReader. */
export const XML_CS = String.raw`// Produit par Humalis : les éléments XML, leur lecture et leur écriture.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;

namespace Humalis;

/** Un élément XML garde les morceaux de texte entre ses enfants. */
internal sealed class ElementXmlHumalis(string nom)
{
    internal string Nom { get; } = nom;
    internal Dictionary<string, string> Attributs { get; } = new(StringComparer.Ordinal);
    private readonly Signal revision = new(0);
    private readonly List<object> morceaux = [];
    internal IReadOnlyList<object> Contenu
    {
        get { revision.Lire(); return morceaux; }
    }
    internal WeakReference<ElementXmlHumalis>? Parent { get; private set; }

    internal void Ajouter(ElementXmlHumalis enfant, bool notifier = false)
    {
        enfant.Parent = new(this);
        morceaux.Add(enfant);
        if (notifier) revision.Ecrire((int)revision.Valeur! + 1);
    }

    internal void AjouterTexte(string texte) => morceaux.Add(texte);

    internal ElementXmlHumalis Copie()
    {
        var resultat = new ElementXmlHumalis(Nom);
        foreach (var attribut in Attributs) resultat.Attributs.Add(attribut.Key, attribut.Value);
        foreach (var morceau in Contenu)
        {
            if (morceau is ElementXmlHumalis enfant) resultat.Ajouter(enfant.Copie());
            else resultat.AjouterTexte((string)morceau);
        }
        return resultat;
    }

    public override string ToString() => XmlHumalis.Texte(this, 0);
}

internal static class XmlHumalis
{
    private const int ProfondeurMaximale = 256;

    private static ErreurHumalis Erreur(double ligne, string raison) => new($"ligne {ligne} : {raison}.");
    private static ElementXmlHumalis Element(object? valeur, double ligne) =>
        valeur as ElementXmlHumalis ?? throw Erreur(ligne, "un élément XML est attendu");
    private static string Chaine(object? valeur, double ligne) =>
        valeur as string ?? throw Erreur(ligne, "un texte est attendu");

    private static void VerifierTexte(string texte, double ligne)
    {
        try { XmlConvert.VerifyXmlChars(texte); }
        catch (XmlException) { throw Erreur(ligne, "un caractère est interdit en XML"); }
    }

    private static void VerifierNom(string nom, double ligne)
    {
        try { XmlConvert.VerifyName(nom); }
        catch (XmlException) { throw Erreur(ligne, $"nom XML invalide « {nom} »"); }
    }

    private static void VerifierSansDoctype(string texte, double ligne)
    {
        int i = 0;
        while (i < texte.Length)
        {
            int debut = texte.IndexOf('<', i);
            if (debut < 0) return;
            var suite = texte.AsSpan(debut);
            if (suite.StartsWith("<!--"))
            {
                int fin = texte.IndexOf("-->", debut + 4, StringComparison.Ordinal);
                if (fin < 0) return;
                i = fin + 3;
            }
            else if (suite.StartsWith("<![CDATA["))
            {
                int fin = texte.IndexOf("]]>", debut + 9, StringComparison.Ordinal);
                if (fin < 0) return;
                i = fin + 3;
            }
            else if (suite.StartsWith("<?"))
            {
                int fin = texte.IndexOf("?>", debut + 2, StringComparison.Ordinal);
                if (fin < 0) return;
                i = fin + 2;
            }
            else if (suite.StartsWith("<!DOCTYPE"))
            {
                throw Erreur(ligne, "DOCTYPE est interdit en XML");
            }
            else
            {
                int j = debut + 1;
                char guillemet = '\0';
                while (j < texte.Length)
                {
                    char c = texte[j];
                    if (guillemet != '\0')
                    {
                        if (c == guillemet) guillemet = '\0';
                    }
                    else if (c == '"' || c == '\'')
                    {
                        guillemet = c;
                    }
                    else if (c == '>')
                    {
                        j++;
                        break;
                    }
                    j++;
                }
                i = j;
            }
        }
    }

    internal static ElementXmlHumalis Lire(object? valeur, double ligne)
    {
        string texte = Chaine(valeur, ligne);
        VerifierTexte(texte, ligne);
        VerifierSansDoctype(texte, ligne);

        if (texte.StartsWith('\uFEFF')) texte = texte[1..];
        // XmlTextReader permet de lire les noms littéraux, y compris les préfixes sans déclaration.
        using var entree = new StringReader(texte);
        using var lecteur = new XmlTextReader(entree)
        {
            Namespaces = false,
            Normalization = true,
            DtdProcessing = DtdProcessing.Prohibit,
            XmlResolver = null,
        };
        var pile = new Stack<ElementXmlHumalis>();
        ElementXmlHumalis? racine = null;
        try
        {
            while (lecteur.Read())
            {
                switch (lecteur.NodeType)
                {
                    case XmlNodeType.Element:
                        if (pile.Count >= ProfondeurMaximale)
                            throw Erreur(ligne, "la profondeur du XML dépasse 256 éléments");
                        var element = new ElementXmlHumalis(lecteur.Name);
                        bool vide = lecteur.IsEmptyElement;
                        while (lecteur.MoveToNextAttribute())
                        {
                            VerifierTexte(lecteur.Value, ligne);
                            element.Attributs.Add(lecteur.Name, lecteur.Value);
                        }
                        lecteur.MoveToElement();
                        if (pile.TryPeek(out var parent)) parent.Ajouter(element);
                        else if (racine is null) racine = element;
                        else throw Erreur(ligne, "le XML contient plusieurs éléments à la racine");
                        if (!vide) pile.Push(element);
                        break;
                    case XmlNodeType.EndElement:
                        pile.Pop();
                        break;
                    case XmlNodeType.Text:
                    case XmlNodeType.CDATA:
                    case XmlNodeType.Whitespace:
                    case XmlNodeType.SignificantWhitespace:
                        if (pile.TryPeek(out var courant))
                        {
                            VerifierTexte(lecteur.Value, ligne);
                            courant.AjouterTexte(lecteur.Value);
                        }
                        break;
                }
            }
        }
        catch (XmlException) { throw Erreur(ligne, "le texte ne forme pas un document XML valide"); }
        return racine ?? throw Erreur(ligne, "le texte ne contient aucun élément XML");
    }

    internal static ElementXmlHumalis Creer(object? nomBrut, object? texteBrut, object? pairesBrutes, double ligne)
    {
        string nom = Chaine(nomBrut, ligne);
        VerifierNom(nom, ligne);
        var resultat = new ElementXmlHumalis(nom);
        if (pairesBrutes is not Liste paires) throw Erreur(ligne, "des attributs XML sont attendus");
        foreach (var paire in paires)
        {
            if (paire is not Liste { Count: 2 } attribut) throw Erreur(ligne, "un attribut XML attend un nom et un texte");
            string cle = Chaine(attribut[0], ligne), valeur = Chaine(attribut[1], ligne);
            VerifierNom(cle, ligne);
            VerifierTexte(valeur, ligne);
            if (!resultat.Attributs.TryAdd(cle, valeur)) throw Erreur(ligne, $"attribut XML répété « {cle} »");
        }
        if (texteBrut is not null)
        {
            string texte = Chaine(texteBrut, ligne);
            VerifierTexte(texte, ligne);
            resultat.AjouterTexte(texte);
        }
        return resultat;
    }

    internal static string Nom(object? element, double ligne) => Element(element, ligne).Nom;
    internal static Liste Enfants(object? element, double ligne) => new(Element(element, ligne).Contenu.OfType<ElementXmlHumalis>());

    internal static Liste EnfantsNom(object? nom, object? element, double ligne)
    {
        string cle = Chaine(nom, ligne);
        return new(Element(element, ligne).Contenu.OfType<ElementXmlHumalis>().Where(enfant => enfant.Nom == cle));
    }

    internal static ElementXmlHumalis? PremierEnfant(object? nom, object? element, double ligne)
    {
        string cle = Chaine(nom, ligne);
        return Element(element, ligne).Contenu.OfType<ElementXmlHumalis>().FirstOrDefault(enfant => enfant.Nom == cle);
    }

    internal static string? Attribut(object? nom, object? element, double ligne) =>
        Element(element, ligne).Attributs.GetValueOrDefault(Chaine(nom, ligne));
    internal static bool AAttribut(object? element, object? nom, double ligne) => Attribut(nom, element, ligne) is not null;

    internal static string Texte(object? element, double ligne)
    {
        var resultat = new StringBuilder();
        void LireTexte(ElementXmlHumalis courant)
        {
            foreach (var morceau in courant.Contenu)
            {
                if (morceau is ElementXmlHumalis enfant) LireTexte(enfant);
                else resultat.Append((string)morceau);
            }
        }
        LireTexte(Element(element, ligne));
        return resultat.ToString();
    }

    internal static void Ajouter(object? enfantBrut, object? parentBrut, double ligne)
    {
        var enfant = Element(enfantBrut, ligne);
        var parent = Element(parentBrut, ligne);
        int profondeur = 1;
        ElementXmlHumalis? courant = parent;
        while (courant is not null)
        {
            if (ReferenceEquals(courant, enfant)) throw Erreur(ligne, "ajouter cet élément XML créerait une boucle");
            profondeur++;
            courant = courant.Parent?.TryGetTarget(out var ancetre) == true ? ancetre : null;
        }
        void Verifier(ElementXmlHumalis element, int niveau)
        {
            if (niveau > ProfondeurMaximale) throw Erreur(ligne, "la profondeur du XML dépasse 256 éléments");
            foreach (var descendant in element.Contenu.OfType<ElementXmlHumalis>()) Verifier(descendant, niveau + 1);
        }
        Verifier(enfant, profondeur);
        parent.Ajouter(enfant.Copie(), notifier: true);
    }

    private static void Echappe(StringBuilder resultat, string texte, bool attribut)
    {
        foreach (char caractere in texte)
        {
            switch (caractere)
            {
                case '&': resultat.Append("&amp;"); break;
                case '<': resultat.Append("&lt;"); break;
                case '>': resultat.Append("&gt;"); break;
                case '"' when attribut: resultat.Append("&quot;"); break;
                case '\t' when attribut: resultat.Append("&#9;"); break;
                case '\n' when attribut: resultat.Append("&#10;"); break;
                case '\r': resultat.Append("&#13;"); break;
                default: resultat.Append(caractere); break;
            }
        }
    }

    internal static string Ecrire(object? element, double ligne)
    {
        var resultat = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        void EcrireElement(ElementXmlHumalis courant)
        {
            resultat.Append('<').Append(courant.Nom);
            foreach (string cle in courant.Attributs.Keys.Order(StringComparer.Ordinal))
            {
                resultat.Append(' ').Append(cle).Append("=\"");
                Echappe(resultat, courant.Attributs[cle], true);
                resultat.Append('"');
            }
            if (courant.Contenu.Count == 0)
            {
                resultat.Append("/>");
                return;
            }
            resultat.Append('>');
            foreach (var morceau in courant.Contenu)
            {
                if (morceau is ElementXmlHumalis enfant) EcrireElement(enfant);
                else Echappe(resultat, (string)morceau, false);
            }
            resultat.Append("</").Append(courant.Nom).Append('>');
        }
        EcrireElement(Element(element, ligne));
        return resultat.ToString();
    }
}
`;
