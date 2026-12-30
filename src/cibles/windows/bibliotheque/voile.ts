export const VOILE_CS = String.raw`
    // Le flou ne touche ni le dialogue ni ses contrôles.
    private static Grid VoileDessine(Func<StyleDessine> style)
    {
        var pile = new Grid();
        var flou = new Border { IsHitTestVisible = false };
        pile.Children.Add(flou);
        // Le flou est déjà peint dessous, en direct : la couleur du voile, elle seule, vient par-dessus.
        pile.Children.Add(new BoiteDessinee(() => { var s = style().Copie(); s.Flou = null; s.FiltresArriere = Array.Empty<FiltreDessin>(); return s; }, Array.Empty<object?>()) { IsHitTestVisible = false });
        new Effet(() =>
        {
            var rayon = style().FlouVoile;
            if (rayon > 0 && FenetrePrincipale.Courante?.Couche.Parent is Panel racine && racine.Children.Count > 0)
            {
                flou.Background = new VisualBrush(racine.Children[0]);
                flou.Effect = new System.Windows.Media.Effects.BlurEffect { Radius = rayon * Dessin.Contexte.Z };
            }
            else { flou.Background = null; flou.Effect = null; }
        });
        return pile;
    }
`;
