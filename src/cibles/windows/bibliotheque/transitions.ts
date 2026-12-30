export const PASSAGE_CS = String.raw`
internal sealed class PassageDessin
{
    internal PassageDessin(FrameworkElement element) { element.Unloaded += (_, _) => { Arreter(); origine = null; }; }
    private StyleDessine? cible, ici;
    private readonly Signal image = new(0.0);
    private string? origine;
    private long debut;
    private bool abonne;
    private void Arreter()
    {
        if (abonne) CompositionTarget.Rendering -= Avancer;
        abonne = false;
    }
    private void Avancer(object? source, EventArgs e) => image.Ecrire(System.Diagnostics.Stopwatch.GetTimestamp());

    internal StyleDessine Lire(FrameworkElement element, StyleDessine vers)
    {
        if (vers.Passages == null || !element.IsLoaded || !Dessin.AnimationsActives || cible == null)
        {
            Arreter();
            return ici = cible = vers;
        }
        if (cible != vers)
        {
            origine = ici?.Original;
            cible = vers;
            debut = System.Diagnostics.Stopwatch.GetTimestamp();
        }
        if (origine == null || vers.Original == null) return ici = vers;
        var temps = System.Diagnostics.Stopwatch.GetElapsedTime(debut).TotalSeconds;
        if (vers.Passages.Values.All(p => temps >= p[0] + p[1]))
        {
            Arreter();
            origine = null;
            return ici = vers;
        }
        if (!abonne) { CompositionTarget.Rendering += Avancer; abonne = true; }
        image.Lire();
        ici = AnimationDessin.EntreStyles(origine, vers.Original, 1, cle =>
        {
            if (!vers.Passages.TryGetValue(cle, out var p)) return 1;
            var t = temps - p[1];
            return t < 0 ? 0 : t >= p[0] ? 1 : AnimationDessin.CourbeDe(t / p[0], p[2..]);
        });
        return ici;
    }
}
`;
