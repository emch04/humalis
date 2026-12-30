export const HAUTEUR_CS = String.raw`
        if (lignes > 1 && style().Vertical)
        {
            var prise = new Thumb { Width = 16, Height = 16, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom, Cursor = Cursors.SizeNS };
            AutomationProperties.SetName(prise, "Hauteur du champ");
            couche.Children.Add(prise);
            prise.DragDelta += (_, e) =>
            {
                var s = style();
                var x = ContexteSuivi;
                var interieur = s.Interieur(null, x);
                var bords = interieur[0] + interieur[2] + (s.BordsEp[0] + s.BordsEp[2]) * x.Z;
                var mini = Math.Max(16 * x.Z, (s.Hm?.En(null, x) ?? 0) - bords);
                var maxi = Math.Max(mini, (s.HM?.En(null, x) ?? double.PositiveInfinity) - bords);
                couche.Height = Math.Clamp(couche.ActualHeight + e.VerticalChange, mini, maxi);
                boite.ToutChanger();
            };
        }`;
