export const FOCUS_CS = String.raw`private readonly Signal dedans = new(false), visible = new(false);
    public bool focusDedans => dedans.Lire() is true;
    public bool focusVisible => visible.Lire() is true;
    internal bool Groupe;
    private void Focus(FrameworkElement e)
    {
        dedans.Ecrire(e.IsKeyboardFocusWithin);
        var direct = !Groupe && e.IsKeyboardFocusWithin;
        clavier.Ecrire(direct);
        bool saisie = Keyboard.FocusedElement is TextBox or PasswordBox;
        visible.Ecrire(direct && (saisie || InputManager.Current.MostRecentInputDevice is KeyboardDevice));
    }
    `;
export const ANNEAU_CS = String.raw`
        if (style.Anneau is { } a)
        {
            var epaisseur = a[0] * z;
            var ajout = a[1] * z + epaisseur / 2;
            var r = new Rect(RenderSize);
            r.Inflate(ajout, ajout);
            var rayon = Math.Max(0, (style.Coins?.FirstOrDefault() ?? 0) * z + ajout);
            byte C(int i) => (byte)Math.Clamp(Math.Round(a[i] * 255), 0, 255);
            var plume = new Pen(new SolidColorBrush(Color.FromArgb(C(5), C(2), C(3), C(4))), epaisseur);
            if (!r.IsEmpty) dc.DrawRoundedRectangle(null, plume, r, rayon, rayon);
        }`;
