export const RADIOS_CS = String.raw`
    public static BoiteDessinee ChoixDessine(Func<StyleDessine> style, Func<StyleDessine> legende, Func<StyleDessine> etiquette,
        Func<StyleDessine> radio, Func<StyleDessine> coche, FrameworkElement champ)
    {
        if (champ is PileHumalis bloc && bloc.Children[1] is PileHumalis groupe)
        {
            var modele = (ControlTemplate)System.Windows.Markup.XamlReader.Parse(
                "<ControlTemplate xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" xmlns:x=\"http://schemas.microsoft.com/winfx/2006/xaml\" TargetType=\"RadioButton\">" +
                "<DockPanel Background=\"Transparent\"><Grid Width=\"16\" Height=\"16\" Margin=\"0,0,6,0\"><Ellipse Stroke=\"{TemplateBinding BorderBrush}\" StrokeThickness=\"1.5\"/>" +
                "<Ellipse x:Name=\"point\" Margin=\"4\" Fill=\"{TemplateBinding Background}\" Visibility=\"Hidden\"/></Grid><ContentPresenter VerticalAlignment=\"Center\"/></DockPanel>" +
                "<ControlTemplate.Triggers><Trigger Property=\"IsChecked\" Value=\"True\"><Setter TargetName=\"point\" Property=\"Visibility\" Value=\"Visible\"/></Trigger>" +
                "<Trigger Property=\"IsEnabled\" Value=\"False\"><Setter Property=\"Opacity\" Value=\"0.5\"/></Trigger></ControlTemplate.Triggers></ControlTemplate>");
            new Effet(() =>
            {
                var s = style();
                var l = legende();
                var t = etiquette();
                var z = ContexteSuivi.Z * EchelleTexteSuivie;
                groupe.Horizontale = s.D == "flex" && !s.Col;
                groupe.Ecart = (groupe.Horizontale ? s.Gc : s.Gl) * ContexteSuivi.Z;
                var titre = bloc.Children[0];
                System.Windows.Documents.TextElement.SetForeground(titre, l.Pinceau);
                System.Windows.Documents.TextElement.SetFontSize(titre, Math.Max(1, l.Taille * z));
                System.Windows.Documents.TextElement.SetFontWeight(titre, l.Police.Weight);
                var rendu = new Style(typeof(RadioButton));
                rendu.Setters.Add(new Setter(Control.TemplateProperty, modele));
                rendu.Setters.Add(new Setter(Control.FontSizeProperty, Math.Max(1, t.Taille * z)));
                rendu.Setters.Add(new Setter(Control.ForegroundProperty, t.Pinceau));
                rendu.Setters.Add(new Setter(Control.FontFamilyProperty, t.Police.FontFamily));
                rendu.Setters.Add(new Setter(Control.FontWeightProperty, t.Police.Weight));
                rendu.Setters.Add(new Setter(Control.BorderBrushProperty, radio().Accent is { } a ? new SolidColorBrush(a) : t.Pinceau));
                rendu.Setters.Add(new Setter(Control.BackgroundProperty, coche().Accent is { } c ? new SolidColorBrush(c) : Apparence.Accent));
                groupe.Resources[typeof(RadioButton)] = rendu;
                groupe.InvalidateMeasure();
            });
        }
        return Ordinaire(style, champ);
    }
`;
