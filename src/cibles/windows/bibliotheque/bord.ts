/** « largeur reglable » sur Windows : le bord d'un bloc qui se glisse, le même que sur le site (Humalis/BordReglable.cs). */
export const BORD_REGLABLE_CS = String.raw`// Produit par Humalis : le bord d'un bloc « largeur reglable ».
using System;
using System.Windows;
using System.Windows.Automation.Peers;
using System.Windows.Automation.Provider;
using System.Windows.Input;
using System.Windows.Media;

namespace Humalis;

/// <summary>La largeur choisie, et ses limites. La variable la reçoit quand la personne lâche le bord.</summary>
public sealed class ReglageHumalis
{
    private readonly Func<object?> lire;
    private readonly Action<double?> ecrire;
    private readonly double? depart;
    private readonly Signal enCours = new(null), cote = new(0.0);

    public ReglageHumalis(Func<object?> lire, Action<double?> ecrire, double? depart) => (this.lire, this.ecrire, this.depart) = (lire, ecrire, depart);

    /// <summary>En points ; null : celle du style.</summary>
    public double? Largeur
    {
        get
        {
            if (enCours.Lire() is double v) return v;
            return lire() is { } lue && V.N(lue) is var n && double.IsFinite(n) && n > 0 ? n : null;
        }
    }
    /// <summary>1 : le voisin est à droite ; -1 : à gauche ; 0 : pas de voisin à côté, pas de bord.</summary>
    public int Cote => (int)V.N(cote.Lire());
    /// <summary>Les limites et la largeur vue, à l'écran ; l'échelle du dessin.</summary>
    public double Min { get; private set; }
    public double Max { get; private set; } = double.PositiveInfinity;
    public double Vue { get; private set; }
    private double echelle = 1;
    internal event Action? Placee;

    /// <summary>Ce que la mise en page a trouvé ; le bord change de côté ou disparaît après elle.</summary>
    public void Placer(int ou, double min, double max, double vue, double z)
    {
        (Min, Max, Vue, echelle) = (min, max, vue, z);
        if ((int)V.N(cote.Valeur) != ou) Application.Current.Dispatcher.BeginInvoke(() => cote.Ecrire((double)ou));
        Placee?.Invoke();
    }

    public double Points(double ecran) => Math.Round(ecran / echelle);
    private double Tenir(double ecran) => Points(Math.Max(Min, Math.Min(Max, ecran)));
    internal void Glisser(double ecran) => enCours.Ecrire(Tenir(ecran));
    internal void Lacher(bool garder)
    {
        if (enCours.Valeur is not double v) return;
        if (garder) ecrire(v);
        enCours.Ecrire(null);
    }
    internal void Donner(double ecran) => ecrire(Tenir(ecran));
    internal void Revenir() => ecrire(depart);
}

/// <summary>Un bloc « largeur reglable » d'une page ordinaire : son contenu, et son bord par-dessus. La ligne qui le contient le place.</summary>
public sealed class BlocReglable : System.Windows.Controls.Panel
{
    private readonly FrameworkElement bloc;
    private readonly BordReglable bord;
    public ReglageHumalis Reglage { get; }

    public BlocReglable(FrameworkElement bloc, ReglageHumalis reglage, BordReglable bord)
    {
        (this.bloc, Reglage, this.bord) = (bloc, reglage, bord);
        Children.Add(bloc);
        Children.Add(bord);
        new Effet(() => { bord.Visibility = reglage.Cote == 0 ? Visibility.Collapsed : Visibility.Visible; InvalidateArrange(); });
        new Effet(() => { _ = reglage.Largeur; InvalidateMeasure(); (System.Windows.Media.VisualTreeHelper.GetParent(this) as UIElement)?.InvalidateMeasure(); });
    }

    /// <summary>« min-width » et « max-width » de son style ; 120 points au moins sans le premier.</summary>
    public (double Min, double Max) Limites => (Minimum(bloc), bloc.MaxWidth);
    public static double Minimum(UIElement e) => e is BlocReglable b ? Minimum(b.bloc) : e is FrameworkElement { MinWidth: > 0 and var m } ? m : 120;

    /// <summary>La largeur choisie passe avant celle du style, qui revient quand il n'y en a plus.</summary>
    public void Regler(double? largeur)
    {
        if (largeur is { } l) { if (bloc.Width != l) bloc.SetCurrentValue(WidthProperty, l); }
        else bloc.InvalidateProperty(WidthProperty);
    }

    protected override Size MeasureOverride(Size dispo)
    {
        bloc.Measure(dispo);
        bord.Measure(new Size(10, double.IsInfinity(dispo.Height) ? 0 : dispo.Height));
        return bloc.DesiredSize;
    }

    protected override Size ArrangeOverride(Size taille)
    {
        bloc.Arrange(new Rect(taille));
        bord.Arrange(new Rect(Reglage.Cote < 0 ? 0 : Math.Max(0, taille.Width - 10), 0, 10, taille.Height));
        return taille;
    }
}

/// <summary>Le bord : un trait qui se montre sous la souris ou le clavier. Flèches : 20 points, 80 avec Majuscule ; Début ou double-clic : la largeur de départ.</summary>
public sealed class BordReglable : FrameworkElement
{
    private readonly ReglageHumalis reglage;
    private readonly Func<string> nom;
    /// <summary>Lue par le Narrateur après le nom.</summary>
    private readonly Func<string>? aide;
    private readonly Func<Brush> encre;
    /// <summary>Le trait au repos : son opacité, sa couleur et son épaisseur, si le style les dit (« .humalis-largeur::after »).</summary>
    private (double Repos, Brush? Encre, double Epaisseur) trait = (0, null, 2);
    private (double X, double Largeur)? prise;
    private bool bouge;

    public BordReglable(ReglageHumalis reglage, Func<string> nom, Func<Brush> encre, Func<(double Repos, Brush? Encre, double Epaisseur)>? trait = null, Func<string>? aide = null)
    {
        (this.reglage, this.nom, this.encre, this.aide) = (reglage, nom, encre, aide);
        // Il suit le mode sombre et la taille de la fenêtre.
        if (trait is not null) new Effet(() => { this.trait = trait(); InvalidateVisual(); });
        (Focusable, FocusVisualStyle, Cursor) = (true, null, Cursors.SizeWE);
    }

    private static double Ici(MouseEventArgs e, UIElement bord) => e.GetPosition(Window.GetWindow(bord)).X;

    protected override void OnMouseLeftButtonDown(MouseButtonEventArgs e)
    {
        e.Handled = true;
        Focus();
        if (e.ClickCount == 2) { Fin(false); reglage.Revenir(); return; }
        (prise, bouge) = ((Ici(e, this), reglage.Vue), false);
        CaptureMouse();
        InvalidateVisual();
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        if (prise is not { } p) return;
        var ecart = Ici(e, this) - p.X;
        if (!bouge && Math.Abs(ecart) < 2) return;
        bouge = true;
        reglage.Glisser(p.Largeur + reglage.Cote * ecart);
    }

    protected override void OnMouseLeftButtonUp(MouseButtonEventArgs e) { e.Handled = prise is not null; Fin(true); }
    protected override void OnLostMouseCapture(MouseEventArgs e) => Fin(false);

    private void Fin(bool garder)
    {
        if (prise is null) return;
        prise = null;
        ReleaseMouseCapture();
        reglage.Lacher(garder && bouge);
        InvalidateVisual();
    }

    protected override void OnKeyDown(KeyEventArgs e)
    {
        var sens = e.Key switch { Key.Right => 1, Key.Left => -1, _ => 0 };
        if (e.Key == Key.Escape && prise is not null) { Fin(false); e.Handled = true; return; }
        if (e.Key != Key.Home && sens == 0) return;
        e.Handled = true;
        if (sens == 0) reglage.Revenir();
        else reglage.Donner(reglage.Vue + reglage.Cote * sens * (Keyboard.Modifiers.HasFlag(ModifierKeys.Shift) ? 80 : 20) * Dessus);
        InvalidateVisual();
    }
    private double Dessus => reglage.Points(1000) is > 0 and var p ? 1000 / p : 1;

    protected override void OnMouseEnter(MouseEventArgs e) => InvalidateVisual();
    protected override void OnMouseLeave(MouseEventArgs e) => InvalidateVisual();
    protected override void OnGotKeyboardFocus(KeyboardFocusChangedEventArgs e) => InvalidateVisual();
    protected override void OnLostKeyboardFocus(KeyboardFocusChangedEventArgs e) => InvalidateVisual();

    protected override void OnRender(DrawingContext dc)
    {
        // Toute la bande répond à la souris, le trait seul se voit.
        dc.DrawRectangle(Brushes.Transparent, null, new Rect(RenderSize));
        var clavier = IsKeyboardFocused && InputManager.Current.MostRecentInputDevice is KeyboardDevice;
        var force = Math.Max(trait.Repos, clavier ? 0.8 : IsMouseOver || prise is not null ? 0.35 : 0);
        if (force == 0) return;
        var large = Math.Max(trait.Epaisseur, clavier ? 3 : 0);
        dc.PushOpacity(force);
        dc.DrawRectangle(trait.Encre ?? encre(), null, new Rect((ActualWidth - large) / 2, 0, large, ActualHeight));
        dc.Pop();
    }

    protected override AutomationPeer OnCreateAutomationPeer() => new Pair(this);

    /// <summary>Le Narrateur lit un séparateur réglable : son nom, sa largeur et ses limites, en points.</summary>
    private sealed class Pair : FrameworkElementAutomationPeer, IRangeValueProvider
    {
        private readonly BordReglable bord;
        public Pair(BordReglable b) : base(b)
        {
            bord = b;
            var avant = Value;
            b.reglage.Placee += () =>
            {
                if (Value == avant) return;
                if (AutomationPeer.ListenerExists(AutomationEvents.PropertyChanged)) RaisePropertyChangedEvent(System.Windows.Automation.RangeValuePatternIdentifiers.ValueProperty, avant, Value);
                avant = Value;
            };
        }
        protected override string GetNameCore() => bord.nom();
        protected override string GetHelpTextCore() => bord.aide?.Invoke() ?? base.GetHelpTextCore();
        protected override string GetClassNameCore() => nameof(BordReglable);
        protected override AutomationControlType GetAutomationControlTypeCore() => AutomationControlType.Separator;
        protected override AutomationOrientation GetOrientationCore() => AutomationOrientation.Vertical;
        protected override bool IsKeyboardFocusableCore() => true;
        public override object? GetPattern(PatternInterface p) => p == PatternInterface.RangeValue ? this : base.GetPattern(p);
        public bool IsReadOnly => false;
        public double Value => bord.reglage.Points(bord.reglage.Vue);
        public double Minimum => bord.reglage.Points(bord.reglage.Min);
        public double Maximum => bord.reglage.Points(Math.Min(bord.reglage.Max, 100000));
        public double SmallChange => 20;
        public double LargeChange => 80;
        public void SetValue(double points) => bord.reglage.Donner(points * bord.Dessus);
    }
}
`;
