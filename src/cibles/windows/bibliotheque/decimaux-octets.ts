/** Les opérations exactes et binaires recopiées dans la classe V. */
export const DECIMAUX_OCTETS_CS = String.raw`
    private const string ErreurPrecisionDecimale = "un décimal exact est limité à 28 chiffres et à 28 décimales.";
    private static readonly BigInteger LimiteDecimale = BigInteger.Pow(10, 28);
    private static readonly Regex SyntaxeDecimale = new(@"\A([+-]?)([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?\z");
    private static readonly Regex EspacesDecimaux = new(@"[\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]");
    private static readonly Regex MilliersDecimaux = new(@"\B(?=(?:[0-9]{3})+(?![0-9]))");
    private static readonly UTF8Encoding Utf8Strict = new(false, true);

    // Decimal sert au stockage. Les coefficients intermédiaires sont entiers et sans perte.
    private static decimal DecimalExact(BigInteger coefficient, int echelle)
    {
        if (coefficient.IsZero) return 0m;
        while (echelle > 0 && coefficient % 10 == 0)
        {
            coefficient /= 10;
            echelle--;
        }
        var chiffres = BigInteger.Abs(coefficient);
        if (echelle > 28 || chiffres >= LimiteDecimale) throw new OverflowException(ErreurPrecisionDecimale);
        const uint masque = uint.MaxValue;
        return new decimal(
            unchecked((int)(uint)(chiffres & masque)),
            unchecked((int)(uint)((chiffres >> 32) & masque)),
            unchecked((int)(uint)((chiffres >> 64) & masque)),
            coefficient.Sign < 0, (byte)echelle);
    }

    private static (BigInteger Coefficient, int Echelle) PartiesDecimales(decimal valeur)
    {
        var bits = decimal.GetBits(valeur);
        BigInteger signe = bits[3] < 0 ? -1 : 1;
        BigInteger coefficient = unchecked((uint)bits[2]);
        coefficient = (coefficient << 32) + unchecked((uint)bits[1]);
        coefficient = (coefficient << 32) + unchecked((uint)bits[0]);
        return (signe * coefficient, (bits[3] >> 16) & 255);
    }

    public static decimal EnDecimal(object? valeur)
    {
        if (valeur is decimal d) return d;
        var culture = CultureInfo.InvariantCulture;
        var ecrit = valeur switch
        {
            string t => EspacesDecimaux.Replace(t, ""),
            double n when double.IsFinite(n) => n.ToString("R", culture),
            int n => n.ToString(culture),
            long n => n.ToString(culture),
            _ => "",
        };
        var virgule = ecrit.IndexOf(',');
        if (virgule >= 0) ecrit = ecrit[..virgule] + "." + ecrit[(virgule + 1)..];
        var lu = SyntaxeDecimale.Match(ecrit);
        if (!lu.Success) throw new FormatException("« en decimal de » attend un nombre ou un texte décimal valide.");
        var entier = lu.Groups[2].Value;
        var fraction = lu.Groups[3].Value;
        var chiffres = (entier + fraction).TrimStart('0');
        if (chiffres.Length == 0) return 0m;
        var limite = (long)entier.Length + fraction.Length + 28;
        long exposant = 0;
        if (lu.Groups[4].Success &&
            (!long.TryParse(lu.Groups[4].Value, NumberStyles.AllowLeadingSign, culture, out exposant) ||
             exposant < -limite || exposant > limite)) throw new OverflowException(ErreurPrecisionDecimale);
        var echelle = fraction.Length - exposant;
        var zeros = Math.Min(Math.Max(0, echelle), chiffres.Length - chiffres.TrimEnd('0').Length);
        var longueur = chiffres.Length - zeros;
        echelle -= zeros;
        if (echelle > 28 || longueur + Math.Max(0, -echelle) > 28) throw new OverflowException(ErreurPrecisionDecimale);
        var coefficient = BigInteger.Parse(lu.Groups[1].Value + chiffres[..(int)longueur], culture);
        if (echelle < 0)
        {
            coefficient *= BigInteger.Pow(10, (int)-echelle);
            echelle = 0;
        }
        return DecimalExact(coefficient, (int)echelle);
    }

    public static decimal? DecimalDuServeur(object? v, bool strict = false) => v is null && !strict ? null : EnDecimal(v);

    // Part du quotient exact à chaque échelle pour éviter un double arrondi.
    private static decimal ArrondirDecimal(BigInteger numerateur, BigInteger diviseur, int maximum = 28)
    {
        if (diviseur.IsZero) throw new DivideByZeroException("division par zéro : le diviseur décimal est nul.");
        var signe = numerateur.Sign * diviseur.Sign;
        var denominateur = BigInteger.Abs(diviseur);
        var valeurAbsolue = BigInteger.Abs(numerateur);
        for (var echelle = maximum; echelle >= 0; echelle--)
        {
            var quotient = BigInteger.DivRem(valeurAbsolue * BigInteger.Pow(10, echelle), denominateur, out var reste);
            if (2 * reste >= denominateur) quotient++;
            if (quotient < LimiteDecimale) return DecimalExact(signe * quotient, echelle);
        }
        throw new OverflowException(ErreurPrecisionDecimale);
    }

    private static (BigInteger A, BigInteger B, int Echelle) AlignerDecimaux(object? a, object? b)
    {
        var (premier, ea) = PartiesDecimales((decimal)a!);
        var (second, eb) = PartiesDecimales((decimal)b!);
        var echelle = Math.Max(ea, eb);
        return (premier * BigInteger.Pow(10, echelle - ea), second * BigInteger.Pow(10, echelle - eb), echelle);
    }

    public static decimal AdditionDecimale(object? a, object? b)
    {
        var (premier, second, echelle) = AlignerDecimaux(a, b);
        return ArrondirDecimal(premier + second, BigInteger.Pow(10, echelle));
    }

    public static decimal SoustractionDecimale(object? a, object? b)
    {
        var (premier, second, echelle) = AlignerDecimaux(a, b);
        return ArrondirDecimal(premier - second, BigInteger.Pow(10, echelle));
    }

    public static decimal ProduitDecimal(object? a, object? b)
    {
        var (premier, ea) = PartiesDecimales((decimal)a!);
        var (second, eb) = PartiesDecimales((decimal)b!);
        return ArrondirDecimal(premier * second, BigInteger.Pow(10, ea + eb));
    }

    public static decimal DivisionDecimale(object? a, object? b)
    {
        var (premier, ea) = PartiesDecimales((decimal)a!);
        var (second, eb) = PartiesDecimales((decimal)b!);
        return ArrondirDecimal(premier * BigInteger.Pow(10, eb), second * BigInteger.Pow(10, ea), 20);
    }

    public static double ComparerDecimaux(object? a, object? b) => decimal.Compare((decimal)a!, (decimal)b!);

    public static Liste TrierDecimaux(object? v, bool decroissant)
    {
        var liste = L(v);
        return new Liste(decroissant ? liste.OrderByDescending(e => (decimal)e!) : liste.OrderBy(e => (decimal)e!));
    }

    public static decimal AgregatDecimal(object? v, object? operation)
    {
        var liste = L(v);
        if (liste.Count == 0) return 0m;
        if (operation is "minimum") return liste.Min(e => (decimal)e!);
        if (operation is "maximum") return liste.Max(e => (decimal)e!);
        var total = BigInteger.Zero;
        foreach (var e in liste)
        {
            var (coefficient, echelle) = PartiesDecimales((decimal)e!);
            total += coefficient * BigInteger.Pow(10, 28 - echelle);
        }
        return operation switch
        {
            "somme" => ArrondirDecimal(total, LimiteDecimale),
            "moyenne" => ArrondirDecimal(total, LimiteDecimale * liste.Count, 20),
            _ => throw new ArgumentException("agrégat décimal inconnu."),
        };
    }

    private static string EcritDecimal(decimal v) => v.ToString("0.############################", CultureInfo.InvariantCulture);

    public static string FormaterDecimal(object? v, object? devise = null)
    {
        var valeur = (decimal)v!;
        var unite = devise as string;
        var ecrit = EcritDecimal(valeur);
        if (!string.IsNullOrEmpty(unite))
        {
            var echelle = unite == "FC" ? 0 : 2;
            var arrondi = decimal.Round(valeur, echelle, MidpointRounding.AwayFromZero);
            ecrit = (arrondi == 0 ? 0m : arrondi).ToString(echelle == 0 ? "F0" : "F2", CultureInfo.InvariantCulture);
        }
        var parties = ecrit.Split('.', 2);
        var montant = MilliersDecimaux.Replace(parties[0], "\u202f") + (parties.Length == 2 ? "," + parties[1] : "");
        return string.IsNullOrEmpty(unite) ? montant : montant + "\u00a0" + (unite switch { "EUR" => "€", "USD" => "$", _ => unite });
    }

    public static byte[] OctetsDe(object? v) => Encoding.UTF8.GetBytes(T(v));
    private static byte[] DonneesOctets(object? v) => v as byte[] ?? OctetsDe(v);

    public static byte[]? OctetsDuServeur(object? v, bool strict = false)
    {
        if (v is null && !strict) return null;
        if (v is byte[] deja) return deja;
        const string erreur = "une suite d’octets en JSON contient des entiers de 0 à 255.";
        if (v is not Liste liste) throw new FormatException(erreur);
        var octets = new byte[liste.Count];
        for (var i = 0; i < octets.Length; i++)
        {
            var n = liste[i] is double or int or long ? N(liste[i]) : double.NaN;
            if (n != Math.Floor(n) || n < 0 || n > 255) throw new FormatException(erreur);
            octets[i] = (byte)n;
        }
        return octets;
    }

    public static double ComparerOctets(object? a, object? b) =>
        ReferenceEquals(a, b) || (a is byte[] gauche && b is byte[] droite && gauche.AsSpan().SequenceEqual(droite)) ? 0 : 1;

    public static string TexteDesOctets(object? v)
    {
        try { return Utf8Strict.GetString((byte[])v!); }
        catch (DecoderFallbackException)
        {
            throw new FormatException("« texte de » : les octets ne forment pas un texte UTF-8 valide.");
        }
    }

    public static double CompterOctets(object? v) => ((byte[])v!).Length;

    public static double ElementOctets(object? position, object? v)
    {
        var octets = (byte[])v!;
        var rang = position is double or int or long ? N(position) : double.NaN;
        if (rang != Math.Floor(rang) || rang < 1 || rang > octets.Length)
            throw new IndexOutOfRangeException("« element … de » : la position dans les octets est hors des bornes.");
        return octets[(int)rang - 1];
    }

    private static string JsonOctets(byte[] octets) => "[" + string.Join(",", octets.Select(octet => octet.ToString(CultureInfo.InvariantCulture))) + "]";
`;
