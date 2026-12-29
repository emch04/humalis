import { FICHIER_DES_STYLES } from '../commun/styles-par-numero.js';
import type { EcritureDesVariantes } from '../commun/variantes-partagees.js';

/** Les copies d'un composant dessiné, en C# : une classe, dont la variante est le premier paramètre du constructeur. */
export const VARIANTES_CS: EcritureDesVariantes = {
  fichier: /(?:^|\/)Composants\/(Composant\w+Dessine\d+)\.cs$/,
  nom: /Composant\w+?Dessine\d+/,
  declarer: (code, nom) => {
    if ((code.match(/^(?:public |internal |sealed |static |partial |abstract )*(?:class|struct|record|enum|interface) /gm) ?? []).length !== 1) return undefined;
    // Un membre qui prend son style en naissant ne connaît pas encore sa variante.
    if (/^ {4}(?:private|public|internal)[^\n(]*=(?!>)[^\n]*StylesDessines\./m.test(code)) return undefined;
    const classe = `public sealed class ${nom} : ComposantHumalis\n{\n`, constructeur = new RegExp(`(    public ${nom}\\()([^\\n]*\\)(?: : base\\([^\\n]*\\))?\\n    \\{\\n)`);
    if (!code.includes(classe)) return undefined;
    const avecMembre = code.replace(classe, () => `${classe}    private readonly int variante;\n`);
    if (!code.includes(`    public ${nom}(`)) return avecMembre.replace('    private readonly int variante;\n', () => `    private readonly int variante;\n    public ${nom}(int variante) { this.variante = variante; }\n`);
    if (!constructeur.test(avecMembre)) return undefined;
    return avecMembre.replace(constructeur, (_, tete: string, suite: string) => `${tete}int variante${suite.startsWith(')') ? '' : ', '}${suite}        this.variante = variante;\n`);
  },
  declaration: /\b(?:class|public)\s+$/,
  argument: (valeur) => valeur,
  selon: (variantes) => `(new[] { ${variantes.join(', ')} })[variante]`,
};

/** La ligne du projet qui range la table dans le programme. */
export const RESSOURCE_DES_STYLES = `  <!-- Les styles des pages, lus par leur numéro. -->
  <ItemGroup>
    <EmbeddedResource Include="Humalis\\${FICHIER_DES_STYLES}" LogicalName="humalis.${FICHIER_DES_STYLES}" />
  </ItemGroup>
`;

export const TABLE_DES_STYLES_CS = String.raw`/// <summary>Les styles des pages, par leur numéro : leurs textes sont rangés dans le programme, et chacun se lit une fois, quand une page le montre.</summary>
public static class StylesDessines
{
    /// <summary>À partir de quelle plage de largeur vaut chaque style ; « Sombre » à part quand la page a les deux modes.</summary>
    private sealed record Choix((int Debut, int Style)[] Clair, (int Debut, int Style)[]? Sombre);

    private static readonly object verrou = new();
    private static readonly byte[] octets = Charger();
    private static readonly StyleDessine?[] styles = new StyleDessine?[Nombre(0)];
    private static readonly Choix?[] choix = new Choix?[Nombre(1)];
    private static readonly int[]?[] jeux = new int[]?[Nombre(2)];
    private static readonly int parBloc = Math.Max(1, Nombre(3)), blocs = Nombre(4);
    /// <summary>Les derniers blocs ouverts : les styles d'une page se suivent dans la table.</summary>
    private static readonly System.Collections.Generic.List<(int Numero, string[] Textes)> ouverts = new();

    /// <summary>Un style, par son numéro.</summary>
    public static StyleDessine s(int numero)
    {
        if (numero < 0 || numero >= styles.Length) return StyleDessine.Lire("{}");
        var lu = System.Threading.Volatile.Read(ref styles[numero]);
        if (lu is not null) return lu;
        lock (verrou) return styles[numero] ??= StyleDessine.Lire(Texte(numero));
    }

    /// <summary>Un choix entre des styles, selon la largeur et le mode sombre.</summary>
    public static StyleDessine v(int numero)
    {
        var plage = Dessin.PlageEnCours();
        if (numero < 0 || numero >= choix.Length) return s(-1);
        var c = System.Threading.Volatile.Read(ref choix[numero]);
        if (c is null) lock (verrou) c = choix[numero] ??= LireChoix(Texte(styles.Length + numero));
        if (c.Sombre is null) return s(Palier(c.Clair, plage));
        return s(Palier(plage % 2 == 0 ? c.Clair : c.Sombre, plage / 2));
    }

    /// <summary>Le style d'une variante, dans un composant que plusieurs endroits partagent ; un nombre négatif est un choix.</summary>
    public static StyleDessine j(int jeu, int variante)
    {
        if (jeu < 0 || jeu >= jeux.Length) return s(-1);
        var lus = System.Threading.Volatile.Read(ref jeux[jeu]);
        if (lus is null) lock (verrou) lus = jeux[jeu] ??= Nombres(Texte(styles.Length + choix.Length + jeu));
        if (variante < 0 || variante >= lus.Length) return s(-1);
        return lus[variante] < 0 ? v(-lus[variante] - 1) : s(lus[variante]);
    }

    private static byte[] Charger()
    {
        using var flux = typeof(StylesDessines).Assembly.GetManifestResourceStream("humalis.${FICHIER_DES_STYLES}") ?? throw new InvalidOperationException("${FICHIER_DES_STYLES} manque dans le programme.");
        using var copie = new System.IO.MemoryStream();
        flux.CopyTo(copie);
        return copie.ToArray();
    }

    private static int Nombre(int rang) => (int)System.Buffers.Binary.BinaryPrimitives.ReadUInt32LittleEndian(octets.AsSpan(rang * 4, 4));
    private static int[] Nombres(string texte) => texte.Length == 0 ? Array.Empty<int>() : Array.ConvertAll(texte.Split(','), t => int.Parse(t, System.Globalization.CultureInfo.InvariantCulture));

    private static int Palier((int Debut, int Style)[] liste, int plage)
    {
        for (var i = liste.Length - 1; i > 0; i--) if (liste[i].Debut <= plage) return liste[i].Style;
        return liste.Length == 0 ? -1 : liste[0].Style;
    }

    private static Choix LireChoix(string texte)
    {
        var modes = Array.ConvertAll(texte.Split('|'), mode =>
        {
            var listes = mode.Split(':');
            var debuts = Nombres(listes[0]);
            var numeros = Nombres(listes[1]);
            var paliers = new (int, int)[debuts.Length];
            for (var i = 0; i < paliers.Length; i++) paliers[i] = (debuts[i], numeros[i]);
            return paliers;
        });
        return new Choix(modes[0], modes.Length > 1 ? modes[1] : null);
    }

    private static string Texte(int rang)
    {
        var bloc = rang / parBloc;
        foreach (var o in ouverts) if (o.Numero == bloc) return o.Textes[rang % parBloc];
        var de = bloc == 0 ? 0 : Nombre(4 + bloc);
        var debut = 20 + blocs * 4;
        using var entree = new System.IO.MemoryStream(octets, debut + de, Nombre(5 + bloc) - de);
        using var clair = new System.IO.Compression.DeflateStream(entree, System.IO.Compression.CompressionMode.Decompress);
        using var lecteur = new System.IO.StreamReader(clair, System.Text.Encoding.UTF8);
        var textes = lecteur.ReadToEnd().Split('\n');
        if (ouverts.Count >= 8) ouverts.RemoveAt(0);
        ouverts.Add((bloc, textes));
        return textes[rang % parBloc];
    }
}
`;
