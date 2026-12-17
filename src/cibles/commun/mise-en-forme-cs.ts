/** « avec mise en forme » en C# : la même analyse que mise-en-forme.ts. */
export const MISE_EN_FORME_CS = String.raw`/// <summary>« avec mise en forme » : un morceau de texte et ce qu'il porte. Le lien est une adresse vérifiée (https, mailto, tel), vide sinon.</summary>
public sealed record MorceauMisEnForme(string Texte, bool Gras, bool Italique, bool Code, string Lien);

/// <summary>Un bloc : paragraphe, titre, point, code ou trait. Nombre : le niveau d'un titre, le numéro d'un point numéroté.</summary>
public sealed record BlocMisEnForme(string Genre, int Retrait, int Nombre, bool Numerote, string Code, List<MorceauMisEnForme> Morceaux);

/// <summary>
/// Le texte d'une IA ou d'un serveur : rien de ce qu'il contient n'est cru. L'analyse ne rend que des textes et quelques
/// adresses vérifiées, en un temps proportionnel à la longueur ; elle lit aussi un texte qui n'est pas fini.
/// </summary>
public static class MiseEnForme
{
    private sealed class Signe(char c, int debut, int fin, int nombre)
    {
        public readonly char C = c;
        public readonly int Debut = debut, Fin = fin;
        public int Nombre = nombre, Jusqua = -1;
        public bool Ouvre, Ferme, FermeGras, FermeItalique, OuvreGras, OuvreItalique;
        public string Lien = "";
    }

    private static bool Commence(string t, int depart, string debut)
    {
        if (depart + debut.Length > t.Length) return false;
        for (var i = 0; i < debut.Length; i++)
        {
            var c = t[depart + i];
            if ((c is >= 'A' and <= 'Z' ? (char)(c + 32) : c) != debut[i]) return false;
        }
        return true;
    }

    public static string AdresseDeLien(string a)
    {
        if (a.Length > 2048) return "";
        foreach (int c in a)
            if (c <= 32 || c is >= 127 and <= 160 or 34 or 39 or 60 or 62 or 92 or 96 or 173 or >= 0x2000 and <= 0x206f or 0x3000 or 0xfeff) return "";
        if (Commence(a, 0, "https://"))
        {
            var fin = 8;
            while (fin < a.Length && a[fin] is not ('/' or '?' or '#')) fin++;
            var serveur = a[8..fin];
            return serveur == "" || serveur[0] is '.' or ':' || serveur.Contains('@') || serveur.Contains('%') ? "" : a;
        }
        if (Commence(a, 0, "mailto:"))
        {
            var question = a.IndexOf('?');
            var destinataire = a[7..(question < 0 ? a.Length : question)];
            var arobase = destinataire.IndexOf('@');
            if (arobase <= 0 || arobase >= destinataire.Length - 1 || destinataire.IndexOf('@', arobase + 1) >= 0) return "";
            // Un objet et un texte, rien d'autre : « attach= » joindrait un fichier de l'appareil, « bcc= » un destinataire caché.
            if (question >= 0 && a[(question + 1)..].Split('&').Any(r => !Commence(r, 0, "subject=") && !Commence(r, 0, "body="))) return "";
            return a;
        }
        if (Commence(a, 0, "tel:"))
        {
            var chiffres = 0;
            for (var i = 4; i < a.Length; i++)
            {
                if (a[i] is >= '0' and <= '9') chiffres++;
                else if (a[i] is not ('+' or '-' or '.' or '(' or ')')) return "";
            }
            return chiffres > 0 && a.Length <= 40 ? a : "";
        }
        return "";
    }

    private static bool EstMot(int c) => c < 192
        ? c is >= 48 and <= 57 or >= 65 and <= 90 or >= 97 and <= 122 or 170 or 181 or 186
        : c is not (215 or 247 or >= 0x2000 and <= 0x2bff or >= 0x3000 and <= 0x303f or >= 0xd800 and <= 0xf8ff) && c < 0xfe00;

    private static bool EstBlanc(int c) => c is 32 or 9 or 10 or 160 or >= 0x2000 and <= 0x200a or 0x202f or 0x3000;
    private static bool EstSigne(int c) => c is >= 33 and <= 47 or >= 58 and <= 64 or >= 91 and <= 96 or >= 123 and <= 126;
    private static bool Vide(char c) => c is ' ' or '\t';

    private static int LireDestination(string t, int depart, ref string adresse)
    {
        var n = t.Length;
        var i = depart + 1;
        while (i < n && t[i] == ' ') i++;
        var debut = i;
        var profondeur = 0;
        for (; i < n; i++)
        {
            var c = t[i];
            if (c == '(') { if (++profondeur > 3) return -1; }
            else if (c == ')') { if (profondeur == 0) break; profondeur--; }
            else if (c == '\n') return -1;
            else if (c == ' ') break;
        }
        if (i >= n) return -2;
        adresse = t[debut..i];
        if (adresse.Length > 2 && adresse[0] == '<' && adresse[^1] == '>') adresse = adresse[1..^1];
        while (i < n && t[i] == ' ') i++;
        if (i >= n) return -2;
        if (t[i] == '"')
        {
            i++;
            while (i < n && t[i] != '"' && t[i] != '\n') i++;
            if (i >= n) return -2;
            if (t[i] != '"') return -1;
            i++;
            while (i < n && t[i] == ' ') i++;
            if (i >= n) return -2;
        }
        return t[i] == ')' ? i + 1 : -1;
    }

    private static int FinDAdresse(string t, int depart)
    {
        var i = depart;
        var profondeur = 0;
        for (; i < t.Length; i++)
        {
            int c = t[i];
            if (c <= 32 || c is 34 or 42 or 60 or 62 or >= 91 and <= 94 or 96 or >= 123 and <= 160 or 171 or 187 or >= 0x2000 and <= 0x206f or 0x3000) break;
            if (c == 40) profondeur++;
            else if (c == 41) { if (profondeur == 0) break; profondeur--; }
        }
        while (i > depart && ".,;:!?'_".Contains(t[i - 1])) i--;
        return i;
    }

    private static List<MorceauMisEnForme> Morceaux(string t, bool enCours)
    {
        var n = t.Length;
        var derniereLigne = enCours ? t.LastIndexOf('\n') + 1 : n + 1;
        var signes = new List<Signe>();
        var suivante = new Dictionary<int, int>();
        var parLongueur = new Dictionary<int, int>();
        var i = n - 1;
        while (i >= 0)
        {
            if (t[i] != '${'`'}') { i--; continue; }
            var j = i;
            while (j >= 0 && t[j] == '${'`'}') j--;
            suivante[j + 1] = parLongueur.GetValueOrDefault(i - j, -1);
            parLongueur[i - j] = j + 1;
            i = j;
        }

        // 1. Les signes, de gauche à droite.
        var ouvertes = new List<int>();
        i = 0;
        var debutTexte = 0;
        void FinirTexte(int fin) { if (fin > debutTexte) signes.Add(new Signe('t', debutTexte, fin, 0)); }
        while (i < n)
        {
            var c = t[i];
            var avant = i > 0 ? t[i - 1] : ' ';
            if (c == '\\' && i + 1 < n && EstSigne(t[i + 1]))
            {
                FinirTexte(i);
                debutTexte = i + 1;
                i += 2;
                if (t[i - 1] == '${'`'}') while (i < n && t[i] == '${'`'}') i++;
            }
            else if (c == '${'`'}')
            {
                var j = i;
                while (j < n && t[j] == '${'`'}') j++;
                var fermante = suivante.GetValueOrDefault(i, -1);
                if (fermante >= 0)
                {
                    FinirTexte(i);
                    signes.Add(new Signe('k', j, fermante, 0));
                    i = fermante + (j - i);
                    debutTexte = i;
                }
                else if (i >= derniereLigne && !EstMot(avant))
                {
                    FinirTexte(i);
                    if (j < n) signes.Add(new Signe('k', j, n, 0));
                    i = n;
                    debutTexte = n;
                }
                else i = j;
            }
            else if (c is '*' or '_')
            {
                var j = i;
                while (j < n && t[j] == c) j++;
                var apres = j < n ? t[j] : ' ';
                FinirTexte(i);
                signes.Add(new Signe(c, i, j, j - i) { Ouvre = !EstBlanc(apres) && (c == '*' || !EstMot(avant)), Ferme = !EstBlanc(avant) && (c == '*' || !EstMot(apres)) });
                i = j;
                debutTexte = i;
            }
            else if (c == '[' || (c == '!' && i + 1 < n && t[i + 1] == '['))
            {
                FinirTexte(i);
                var fin = c == '[' ? i + 1 : i + 2;
                ouvertes.Add(signes.Count);
                signes.Add(new Signe(c, i, fin, 0));
                i = fin;
                debutTexte = i;
            }
            else if (c == ']')
            {
                var ouvrante = -1;
                if (ouvertes.Count > 0) { ouvrante = ouvertes[^1]; ouvertes.RemoveAt(ouvertes.Count - 1); }
                if (ouvrante < 0 || i + 1 >= n || t[i + 1] != '(') { i++; continue; }
                var adresse = "";
                var fin = LireDestination(t, i + 1, ref adresse);
                if (fin == -2 && i >= derniereLigne) { fin = n; adresse = ""; }
                if (fin < 0) { i++; continue; }
                FinirTexte(i);
                var s = signes[ouvrante];
                s.Jusqua = signes.Count;
                s.Lien = AdresseDeLien(adresse);
                signes.Add(new Signe(']', i, fin, 0));
                if (s.C == '[') ouvertes.Clear();
                i = fin;
                debutTexte = i;
            }
            else if (c is 'h' or 'H' && !EstMot(avant) && Commence(t, i, "https://"))
            {
                var fin = FinDAdresse(t, i);
                var adresse = fin - i > 2048 ? "" : AdresseDeLien(t[i..fin]);
                if (adresse == "") { i = fin > i + 8 ? fin : i + 8; continue; }
                FinirTexte(i);
                signes.Add(new Signe('t', i, fin, 0) { Lien = adresse });
                i = fin;
                debutTexte = i;
            }
            else i++;
        }
        FinirTexte(n);

        // 2. Le gras et l'italique. Les attentes : gras puis italique pour « * », puis pour « _ ».
        var attente = new[] { -1, -1, -1, -1 };
        void Annuler(int cle)
        {
            var s = signes[attente[cle]];
            if (cle % 2 == 0) { s.OuvreGras = false; s.Nombre += 2; }
            else { s.OuvreItalique = false; s.Nombre += 1; }
            attente[cle] = -1;
        }
        for (var k = 0; k < signes.Count; k++)
        {
            var s = signes[k];
            if (s.C is not ('*' or '_')) continue;
            var g = s.C == '*' ? 0 : 2;
            var it = g + 1;
            if (s.Ferme)
            {
                if (s.Nombre >= 2 && attente[g] >= 0) { s.FermeGras = true; s.Nombre -= 2; attente[g] = -1; }
                if (s.Nombre >= 1 && attente[it] >= 0) { s.FermeItalique = true; s.Nombre -= 1; attente[it] = -1; }
            }
            if (s.Ouvre)
            {
                if (s.Nombre >= 2)
                {
                    if (attente[g] >= 0) Annuler(g);
                    s.OuvreGras = true;
                    s.Nombre -= 2;
                    attente[g] = k;
                }
                if (s.Nombre >= 1)
                {
                    if (attente[it] >= 0) Annuler(it);
                    s.OuvreItalique = true;
                    s.Nombre -= 1;
                    attente[it] = k;
                }
            }
            if (enCours && s.Fin == n && s.Nombre > 0 && (s.Debut == 0 || EstBlanc(t[s.Debut - 1]) || attente[g] >= 0 || attente[it] >= 0)) s.Nombre = 0;
        }
        for (var cle = 0; cle < 4; cle++)
        {
            if (attente[cle] < 0) continue;
            var debut = signes[attente[cle]].Debut;
            if (debut < derniereLigne || (debut > 0 && EstMot(t[debut - 1]))) Annuler(cle);
        }

        // 3. Les morceaux.
        var sortie = new List<(System.Text.StringBuilder Texte, bool Gras, bool Italique, bool Code, string Lien)>();
        int gras = 0, italique = 0, finLien = -1;
        var lien = "";
        void Ecrire(string texte, bool code, string propre)
        {
            if (texte == "") return;
            var adresse = finLien >= 0 ? lien : propre;
            if (sortie.Count > 0 && sortie[^1] is var d && d.Gras == gras > 0 && d.Italique == italique > 0 && d.Code == code && d.Lien == adresse) d.Texte.Append(texte);
            else sortie.Add((new System.Text.StringBuilder(texte), gras > 0, italique > 0, code, adresse));
        }
        for (var k = 0; k < signes.Count; k++)
        {
            var s = signes[k];
            if (s.C == 't') Ecrire(t[s.Debut..s.Fin], false, s.Lien);
            else if (s.C == 'k')
            {
                var code = t[s.Debut..s.Fin].Replace('\n', ' ');
                if (code.Length > 2 && code[0] == ' ' && code[^1] == ' ' && code.Any(l => !EstBlanc(l))) code = code[1..^1];
                Ecrire(code, true, "");
            }
            else if (s.C == '[')
            {
                if (s.Jusqua < 0) Ecrire("[", false, "");
                else { lien = s.Lien; finLien = s.Jusqua; }
            }
            else if (s.C == '!')
            {
                if (s.Jusqua >= 0) k = s.Jusqua;
                else if (s.Debut >= derniereLigne) break;
                else Ecrire("![", false, "");
            }
            else if (s.C == ']') { if (k == finLien) finLien = -1; }
            else
            {
                if (s.FermeGras) gras--;
                if (s.FermeItalique) italique--;
                Ecrire(new string(s.C, s.Nombre), false, "");
                if (s.OuvreGras) gras++;
                if (s.OuvreItalique) italique++;
            }
        }
        return sortie.Select(m => new MorceauMisEnForme(m.Texte.ToString(), m.Gras, m.Italique, m.Code, m.Lien)).ToList();
    }

    /// <summary>Les blocs d'un texte : paragraphes, titres, points de liste, blocs de code et traits de séparation.</summary>
    public static List<BlocMisEnForme> Analyser(string source)
    {
        var lignes = source.Replace("\r\n", "\n", StringComparison.Ordinal).Replace('\r', '\n').Replace("\0", "", StringComparison.Ordinal).Split('\n');
        var blocs = new List<BlocMisEnForme>();
        var textes = new List<System.Text.StringBuilder>();
        var listes = new List<int>();
        var numeros = new List<int>();
        var ouvert = -1;
        int Poser(string genre, int retrait, int nombre, bool numerote, string texte, string code = "")
        {
            blocs.Add(new BlocMisEnForme(genre, retrait, nombre, numerote, code, new()));
            textes.Add(new System.Text.StringBuilder(texte));
            return blocs.Count - 1;
        }
        void Refermer(int garder)
        {
            listes.RemoveRange(garder, listes.Count - garder);
            numeros.RemoveRange(garder, numeros.Count - garder);
        }
        int RetraitDe(int decalage)
        {
            var garder = listes.Count;
            while (garder > 0 && (decalage < 2 || listes[garder - 1] >= decalage)) garder--;
            Refermer(garder);
            return garder;
        }
        for (var i = 0; i < lignes.Length; i++)
        {
            var ligne = lignes[i];
            var derniere = i == lignes.Length - 1;
            var decalage = 0;
            foreach (var l in ligne) { if (l == ' ') decalage++; else if (l == '\t') decalage += 4; else break; }
            var reste = ligne.Trim(' ', '\t');
            if (reste == "") { ouvert = -1; continue; }
            var c = reste[0];
            var memes = 0;
            while (memes < reste.Length && reste[memes] == c) memes++;
            if (derniere && memes == reste.Length && memes <= 2 && "${'`'}~-_*".Contains(c)) continue;

            if (c is '${'`'}' or '~' && memes >= 3 && (c == '~' || reste.IndexOf('${'`'}', memes) < 0))
            {
                var retrait = RetraitDe(decalage);
                var contenu = new List<string>();
                for (i++; i < lignes.Length; i++)
                {
                    var l = lignes[i];
                    var p = 0;
                    while (p < l.Length && Vide(l[p])) p++;
                    var q = p;
                    while (q < l.Length && l[q] == c) q++;
                    var r = q;
                    while (r < l.Length && Vide(l[r])) r++;
                    if (q > p && r == l.Length && (q - p >= memes || i == lignes.Length - 1)) break;
                    var retire = 0;
                    while (retire < decalage && retire < p && l[retire] == ' ') retire++;
                    contenu.Add(l[retire..]);
                }
                Poser("code", retrait, 0, false, "", string.Join("\n", contenu));
                ouvert = -1;
                continue;
            }

            if (c is '-' or '*' or '_' && reste.All(l => l == c || Vide(l)) && reste.Count(l => l == c) >= 3)
            {
                Refermer(0);
                Poser("trait", 0, 0, false, "");
                ouvert = -1;
                continue;
            }

            if (c == '#' && memes <= 6 && (memes == reste.Length || Vide(reste[memes])))
            {
                var f = reste.Length;
                while (f > memes && reste[f - 1] == '#') f--;
                if (f > memes && !Vide(reste[f - 1])) f = reste.Length;
                Refermer(0);
                Poser("titre", 0, memes, false, reste[memes..f].Trim(' ', '\t'));
                ouvert = -1;
                continue;
            }

            int marque = 0, numero = 0;
            var numerote = false;
            if (c is '-' or '*' or '+') marque = 1;
            else
            {
                var p = 0;
                while (p < reste.Length && p < 9 && reste[p] is >= '0' and <= '9') numero = numero * 10 + reste[p++] - '0';
                if (p > 0 && p < reste.Length && reste[p] is '.' or ')') { marque = p + 1; numerote = true; }
            }
            if (marque > 0 && marque < reste.Length && !Vide(reste[marque])) marque = 0;
            if (numerote && numero != 1 && ouvert >= 0 && blocs[ouvert].Genre == "paragraphe" && listes.Count == 0) marque = 0;
            if (marque > 0)
            {
                var garder = listes.Count;
                while (garder > 1 && listes[garder - 1] > decalage) garder--;
                Refermer(garder);
                if (garder == 0 || (decalage >= listes[garder - 1] + 2 && garder < 6)) { listes.Add(decalage); numeros.Add(0); }
                var rang = listes.Count - 1;
                var valeur = !numerote ? 0 : numeros[rang] > 0 ? numeros[rang] + 1 : numero;
                numeros[rang] = valeur;
                ouvert = Poser("point", rang, valeur, numerote, reste[marque..].Trim(' ', '\t'));
                continue;
            }
            if (ouvert >= 0) textes[ouvert].Append('\n').Append(reste);
            else ouvert = Poser("paragraphe", RetraitDe(decalage), 0, false, reste);
        }
        return blocs.Select((b, i) => b with { Morceaux = Morceaux(textes[i].ToString(), i == blocs.Count - 1) })
            .Where(b => b.Genre is "code" or "trait" or "point" || b.Morceaux.Count > 0).ToList();
    }
}
`;
