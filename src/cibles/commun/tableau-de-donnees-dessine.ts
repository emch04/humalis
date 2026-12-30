/**
 * « tableau bilan par 50 » dans une page dessinée : les mêmes boîtes que sur le site (<table>, <tr>, <th>, <td>), chacune avec le
 * style que le CSS du projet lui donne. Un texte par système ; les données et leur calcul restent ceux de la page ordinaire.
 */
export const TABLEAU_DESSINE_SWIFT = String.raw`// Produit par Humalis : un tableau de données dessiné par le CSS du projet.
import SwiftUI

struct TableauDonneesDessineHumalis: View {
    let tableau: DonneesTableauHumalis?
    var etat = EtatCalculHumalis()
    let parPage: Int
    let styles: [String: StyleHumalis]
    @State private var pages = 1

    private func s(_ partie: String, _ rang: Int = 0) -> StyleHumalis { (rang % 2 == 1 ? styles[partie + "@paire"] : nil) ?? styles[partie] ?? .racine }
    private func texte(_ mots: String, _ style: StyleHumalis) -> some View {
        BoiteHumalis(style) { Text(verbatim: mots).modifier(StyleTexteHumalis(style, mots: mots)) }.itemHumalis(style)
    }
    private func cellules(_ t: DonneesTableauHumalis, _ mots: @escaping (ColonneTableauHumalis) -> String, _ genre: String, _ rang: Int = 0) -> some View {
        ForEach(t.colonnes, id: \.nom) { c in
            texte(mots(c), s(["nombre", "entier", "decimal"].contains(c.type) ? genre + "-nombre" : genre, rang))
        }
    }
    private func table(_ t: DonneesTableauHumalis, _ lignes: [[String: ValeurHumalis]]) -> some View {
        BoiteHumalis(s("table")) {
            BoiteHumalis(s("tete")) { cellules(t, { $0.nom }, "titre") }.itemHumalis(s("tete"))
                .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
            ForEach(Array(lignes.enumerated()), id: \.offset) { i, ligne in
                BoiteHumalis(s("rangee", i)) { cellules(t, { (ligne[$0.nom] ?? .rien).enTexte }, "cellule", i) }.itemHumalis(s("rangee", i))
                    .accessibilityElement(children: .combine)
            }
        }
        .opacity(etat.statut == .chargement ? 0.5 : 1)
        .itemHumalis(s("table"))
    }

    var body: some View {
        Group {
            if etat.statut == .erreur {
                texte(etat.message, s("etat"))
            } else if let tableau, let lignes = try? tableau.lignes() {
                let montrees = Array(lignes.prefix(max(1, pages) * parPage))
                table(tableau, montrees)
                if lignes.count > montrees.count {
                    texte("\(formaterNombre(Double(montrees.count))) lignes sur \(formaterNombre(Double(lignes.count)))", s("etat"))
                    Button { pages += 1 } label: { texte("Voir plus", s("bouton")) }.buttonStyle(.plain).itemHumalis(s("bouton"))
                }
            } else if etat.statut == .chargement {
                texte("Chargement…", s("etat"))
            }
        }
        .onChange(of: tableau.map(ObjectIdentifier.init)) { pages = 1 }
    }
}
`;

export const TABLEAU_DESSINE_KT = String.raw`
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics

/** « tableau bilan par 50 », dessiné par le CSS du projet : les boîtes du site, le style de chacune. */
@Composable
fun TableauDonneesDessine(tableau: DonneesTableauHumalis?, etat: EtatRequete = EtatRequete(), parPage: Int, styles: Map<String, StyleDessine>) {
    var pages by remember(tableau) { mutableIntStateOf(1) }
    val s = { partie: String -> styles[partie] ?: StyleDessine.racine }
    val genre = { c: ColonneTableauHumalis, partie: String -> s(if (c.type in listOf("nombre", "entier", "decimal")) partie + "-nombre" else partie) }
    val lignes = tableau?.let { t -> try { t.lignes() } catch (e: Exception) { null } }
    when {
        etat.statut == "erreur" -> BoiteDessinee(s("etat")) { TexteDessine(s("etat"), etat.message) }
        tableau != null && lignes != null -> {
            val montrees = lignes.take(maxOf(1, pages) * parPage)
            BoiteDessinee(s("table"), opacite = if (etat.statut == "chargement") 0.5f else 1f) {
                BoiteDessinee(s("tete"), Modifier.semantics(mergeDescendants = true) { heading() }) {
                    for (c in tableau.colonnes) BoiteDessinee(genre(c, "titre")) { TexteDessine(genre(c, "titre"), c.nom) }
                }
                montrees.forEachIndexed { i, ligne -> val paire = { p: String -> if (i % 2 == 1 && p + "@paire" in styles) p + "@paire" else p }; BoiteDessinee(s(paire("rangee")), Modifier.semantics(mergeDescendants = true) {}) {
                    for (c in tableau.colonnes) { val style = s(paire(if (c.type in listOf("nombre", "entier", "decimal")) "cellule-nombre" else "cellule")); BoiteDessinee(style) { TexteDessine(style, texte(ligne[c.nom])) } }
                } }
            }
            if (lignes.size > montrees.size) {
                BoiteDessinee(s("etat")) { TexteDessine(s("etat"), "${'$'}{texte(montrees.size.toDouble())} lignes sur ${'$'}{texte(lignes.size.toDouble())}") }
                BoutonDessine(s("bouton"), { pages += 1 }) { TexteDessine(s("bouton"), "Voir plus") }
            }
        }
        etat.statut == "chargement" -> BoiteDessinee(s("etat")) { TexteDessine(s("etat"), "Chargement…") }
    }
}
`;

export const TABLEAU_DESSINE_CS = String.raw`// Produit par Humalis : un tableau de données dessiné par le CSS du projet.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Automation;

namespace Humalis;

/// <summary>« tableau bilan par 50 » : les boîtes du site (table, rangées, cellules), chacune avec le style que le CSS lui donne.</summary>
public static class TableauDessine
{
    public static BoiteDessinee Creer(Func<StyleDessine> style, Func<TableauHumalis?> tableau, EtatRequete? etat, int parPage, Func<string, StyleDessine> partie)
    {
        var pages = new Signal(1.0);
        TableauHumalis? precedent = null;
        Func<StyleDessine> S(string nom) => () => partie(nom);
        BoiteDessinee Mots(string nom, string mots) => Dessin.Boite(S(nom), Dessin.Texte(S(nom), () => mots));
        BoiteDessinee Cellule(ColonneTableau c, string nom, string mots, int rang = 0) => Mots((c.Type is "nombre" or "entier" or "decimal" ? nom + "-nombre" : nom) + (rang % 2 == 1 ? "@paire" : ""), mots);
        var contenu = new FragmentDessin();
        new Effet(() =>
        {
            var t = tableau();
            if (!ReferenceEquals(t, precedent))
            {
                precedent = t;
                Effet.SansSuivre(() => { pages.Ecrire(1.0); return 0; });
            }
            var montrer = Math.Max(1, (int)V.N(pages.Lire())) * parPage;
            var attend = etat is not null && etat.Est("chargement");
            var erreur = etat is not null && etat.Est("erreur") ? V.T(etat.Message.Lire()) : null;
            contenu.Remplacer(contenu.Dans(() =>
            {
                if (erreur is not null) return new object?[] { Mots("etat", erreur) };
                List<Dictionary<string, object?>>? lignes = null;
                try { lignes = t?.Lignes(); } catch (Exception) { }
                if (t is null || lignes is null) return attend ? new object?[] { Mots("etat", "Chargement…") } : Array.Empty<object?>();
                var montrees = lignes.Take(montrer).ToList();
                var rangees = new List<object?> { Dessin.Boite(S("tete"), t.Colonnes.Select(object? (c) => Cellule(c, "titre", c.Nom)).ToArray()) };
                for (var i = 0; i < montrees.Count; i++) { var (l, rang) = (montrees[i], i); rangees.Add(Dessin.Boite(S(rang % 2 == 1 ? "rangee@paire" : "rangee"), t.Colonnes.Select(object? (c) => Cellule(c, "cellule", V.T(l.GetValueOrDefault(c.Nom)), rang)).ToArray())); }
                var table = Dessin.Boite(S("table"), rangees.ToArray());
                table.Opacity = attend ? 0.5 : 1;
                AutomationProperties.SetName(table, string.Join(", ", t.Colonnes.Select(c => c.Nom)));
                if (lignes.Count <= montrees.Count) return new object?[] { table };
                return new object?[]
                {
                    table, Mots("etat", V.T((double)montrees.Count) + " lignes sur " + V.T((double)lignes.Count)),
                    Dessin.Bouton(S("bouton"), () => "Voir plus", () => { pages.Ecrire(V.N(pages.Valeur) + 1); return Task.CompletedTask; }, null, new object?[] { Dessin.Texte(S("bouton"), () => "Voir plus") }),
                };
            }));
        });
        return Dessin.Boite(style, contenu);
    }
}
`;
