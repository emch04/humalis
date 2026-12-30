/**
 * « onde du micro » sur iPhone, iPad, Mac, Android et Windows : les mêmes barres que le site (commun/onde-web.ts), une toutes
 * les cinquante millisecondes, et le temps qui passe. La vue lit le niveau de l'enregistrement ou de la dictée en cours : elle
 * n'ouvre jamais le micro elle-même. Rien n'est en cours : elle ne prend aucune place.
 */
export interface QuiEcoute { enregistrement: boolean; dictee: boolean }
const VOIX = { fr: 'Votre voix' };

export const ondeMicroSwift = ({ enregistrement, dictee }: QuiEcoute): string => String.raw`// Produit par Humalis : la voix qui se dessine pendant l'enregistrement ou la dictée.
import SwiftUI

struct OndeDuMicroHumalis: View {
    #if (os(iOS) || os(macOS)) && !HUMALIS_SANS_FENETRE
    @MainActor private static var enCours: Bool { ${[enregistrement && 'EnregistrementHumalis.commun.enCours', dictee && 'DicteeHumalis.commune.enCours'].filter(Boolean).join(' || ') || 'false'} }
    @MainActor private static var niveau: Double {
        ${enregistrement ? 'if EnregistrementHumalis.commun.enCours { return EnregistrementHumalis.commun.niveau }\n        ' : ''}return ${dictee ? 'NiveauDeDicteeHumalis.lire()' : '0'}
    }
    /** Les niveaux déjà entendus, le plus ancien d'abord, et l'instant de chacun. */
    @MainActor private final class Voix {
        var niveaux: [Double] = [], debut: Date?, dernier = Date()
        func avancer(_ maintenant: Date, _ places: Int) {
            if debut == nil { debut = maintenant; dernier = maintenant }
            // Fenêtre cachée un moment : on ne rattrape pas des milliers de barres.
            if maintenant.timeIntervalSince(dernier) > 2 { dernier = maintenant }
            while maintenant.timeIntervalSince(dernier) >= 0.05 {
                dernier += 0.05
                niveaux.append(min(1, max(0, (OndeDuMicroHumalis.niveau.squareRoot() - 0.06) * 2.1)))
            }
            if niveaux.count > places { niveaux.removeFirst(niveaux.count - places) }
        }
    }
    @State private var voix = Voix()

    var body: some View {
        if Self.enCours {
            TimelineView(.animation) { temps in
                HStack(spacing: 14) {
                    Canvas { ctx, t in
                        let places = Int((t.width / 6).rounded(.up)) + 1
                        voix.avancer(temps.date, places)
                        let glisse = temps.date.timeIntervalSince(voix.dernier) / 0.05 * 6
                        for k in 0..<places {
                            let rang = voix.niveaux.count - 1 - k
                            let h = rang < 0 ? 3 : max(3, voix.niveaux[rang] * t.height)
                            ctx.opacity = rang < 0 ? 0.28 : 1
                            ctx.fill(Path(roundedRect: CGRect(x: t.width - Double(k + 1) * 6 - glisse + 3, y: (t.height - h) / 2, width: 3, height: h), cornerRadius: 1.5), with: .foreground)
                        }
                    }
                    let passe = Int(max(0, temps.date.timeIntervalSince(voix.debut ?? temps.date)))
                    Text(verbatim: "\(passe / 60):" + (passe % 60 < 10 ? "0" : "") + "\(passe % 60)").font(.system(size: 14).monospacedDigit()).opacity(0.65)
                }
            }
            .frame(maxWidth: .infinity)
            .frame(height: 38)
            .onAppear { voix = Voix() }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: "${VOIX.fr}"))
            .accessibilityAddTraits(.isImage)
        }
    }
    #else
    var body: some View { EmptyView() }
    #endif
}
`;

export const ondeMicroKotlin = ({ enregistrement, dictee }: QuiEcoute): string => String.raw`// Produit par Humalis : la voix qui se dessine pendant l'enregistrement ou la dictée.
package PAQUET

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.sqrt

private fun niveauDuMicro(): Double {
    ${enregistrement ? 'if (EnregistrementHumalis.enCours) return EnregistrementHumalis.niveau()\n    ' : ''}return ${dictee ? 'NiveauDeDictee.niveau' : '0.0'}
}

@Composable
fun OndeDuMicroHumalis(modifier: Modifier = Modifier) {
    if (!(${[enregistrement && 'EnregistrementHumalis.enCours', dictee && 'DicteeHumalis.enCours'].filter(Boolean).join(' || ') || 'false'})) return
    val niveaux = remember { ArrayDeque<Float>() }
    var debut by remember { mutableLongStateOf(0L) }
    var dernier by remember { mutableLongStateOf(0L) }
    var ici by remember { mutableLongStateOf(0L) }
    LaunchedEffect(Unit) {
        while (true) withFrameNanos { t ->
            if (debut == 0L) { debut = t; dernier = t }
            // Écran éteint un moment : on ne rattrape pas des milliers de barres.
            if (t - dernier > 2_000_000_000L) dernier = t
            while (t - dernier >= 50_000_000L) {
                dernier += 50_000_000L
                niveaux.addLast(((sqrt(niveauDuMicro()) - 0.06) * 2.1).coerceIn(0.0, 1.0).toFloat())
                if (niveaux.size > 1_000) niveaux.removeFirst()
            }
            ici = t
        }
    }
    val encre = LocalContentColor.current
    Row(modifier.fillMaxWidth().height(38.dp).clearAndSetSemantics { contentDescription = "${VOIX.fr}"; role = Role.Image }, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        Canvas(Modifier.weight(1f).height(38.dp).clipToBounds()) {
            val large = 3.dp.toPx(); val pas = 6.dp.toPx()
            val glisse = (ici - dernier) / 50_000_000f * pas
            for (k in 0..ceil(size.width / pas).toInt()) {
                val niveau = niveaux.getOrNull(niveaux.size - 1 - k)
                val h = max(large, (niveau ?: 0f) * size.height)
                drawRoundRect(encre, Offset(size.width - (k + 1) * pas - glisse + large, (size.height - h) / 2), Size(large, h), CornerRadius(large / 2), alpha = if (niveau == null) 0.28f else 1f)
            }
        }
        val passe = ((ici - debut) / 1_000_000_000L).coerceAtLeast(0L)
        Text((passe / 60).toString() + ":" + (passe % 60).toString().padStart(2, '0'), Modifier.alpha(0.65f), fontSize = 14.sp)
    }
}
`;

export const ondeMicroCs = ({ enregistrement, dictee }: QuiEcoute): string => String.raw`// Produit par Humalis : la voix qui se dessine pendant l'enregistrement ou la dictée.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Threading;

namespace Humalis;

/// <summary>Le niveau du micro que Windows mesure déjà pour l'enregistrement en cours : rien n'est ouvert ni écouté ici.</summary>
internal static class NiveauDuMicro
{
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] private class Enumerateur { }
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IEnumerateur { [PreserveSig] int EnumAudioEndpoints(int sens, int etats, out IntPtr liste); [PreserveSig] int GetDefaultAudioEndpoint(int sens, int role, out IAppareil appareil); }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAppareil { [PreserveSig] int Activate(ref Guid genre, int contexte, IntPtr reglages, [MarshalAs(UnmanagedType.IUnknown)] out object lu); }
    [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMesure { [PreserveSig] int GetPeakValue(out float crete); }

    private static IMesure? mesure;

    /// <summary>Le micro par défaut, demandé à chaque début : la personne a pu en changer.</summary>
    public static void Ouvrir()
    {
        mesure = null;
        try
        {
            var genre = typeof(IMesure).GUID;
            if (((IEnumerateur)(object)new Enumerateur()).GetDefaultAudioEndpoint(1, 0, out var micro) == 0 && micro.Activate(ref genre, 23, IntPtr.Zero, out var lu) == 0) mesure = lu as IMesure;
        }
        catch (Exception e) when (e is COMException or InvalidCastException) { /* Sans mesure, l'onde reste au repos : l'enregistrement continue. */ }
    }
    /// <summary>La crête, ramenée à la moyenne que le site mesure.</summary>
    public static double Lire() => mesure is not null && mesure.GetPeakValue(out var crete) == 0 ? crete * 0.4 : 0;
}

public sealed class OndeDuMicro : FrameworkElement
{
    private readonly List<double> niveaux = new();
    private DateTime debut, dernier;
    private bool allumee;

    public OndeDuMicro()
    {
        Height = 38;
        HorizontalAlignment = HorizontalAlignment.Stretch;
        ClipToBounds = true;
        Visibility = Visibility.Collapsed;
        AutomationProperties.SetName(this, "${VOIX.fr}");
        new Effet(() => Suivre(${[enregistrement && 'EnregistrementSansFenetre.EnCours.Lire() is true', dictee && 'DicteeHumalis.EnCours.Lire() is true'].filter(Boolean).join(' | ') || 'false'}));
        Unloaded += (_, _) => Eteindre();
        Loaded += (_, _) => { if (Visibility == Visibility.Visible) Allumer(); };
    }

    private void Suivre(bool enCours)
    {
        Visibility = enCours ? Visibility.Visible : Visibility.Collapsed;
        if (enCours) Allumer(); else Eteindre();
    }
    private void Allumer()
    {
        if (allumee) return;
        allumee = true;
        niveaux.Clear();
        debut = dernier = DateTime.UtcNow;
        NiveauDuMicro.Ouvrir();
        CompositionTarget.Rendering += Avancer;
    }
    private void Eteindre()
    {
        if (!allumee) return;
        allumee = false;
        CompositionTarget.Rendering -= Avancer;
    }
    private void Avancer(object? sender, EventArgs e)
    {
        var ici = DateTime.UtcNow;
        // Fenêtre réduite un moment : on ne rattrape pas des milliers de barres.
        if ((ici - dernier).TotalSeconds > 2) dernier = ici;
        while ((ici - dernier).TotalMilliseconds >= 50)
        {
            dernier = dernier.AddMilliseconds(50);
            niveaux.Add(Math.Clamp((Math.Sqrt(NiveauDuMicro.Lire()) - 0.06) * 2.1, 0, 1));
        }
        if (niveaux.Count > 1000) niveaux.RemoveRange(0, niveaux.Count - 1000);
        InvalidateVisual();
    }

    protected override Size MeasureOverride(Size dispo) => new(double.IsInfinity(dispo.Width) ? 200 : dispo.Width, 38);
    protected override void OnRender(DrawingContext dc)
    {
        var ici = DateTime.UtcNow;
        var encre = TextElement.GetForeground(this) ?? Brushes.Black;
        var passe = (int)Math.Max(0, (ici - debut).TotalSeconds);
        var temps = new FormattedText($"{passe / 60}:{passe % 60:00}", CultureInfo.InvariantCulture, FlowDirection.LeftToRight, new Typeface(TextElement.GetFontFamily(this), FontStyles.Normal, FontWeights.Normal, FontStretches.Normal), 14, encre, VisualTreeHelper.GetDpi(this).PixelsPerDip);
        var large = Math.Max(0, ActualWidth - Math.Max(38, temps.Width) - 14);
        dc.PushOpacity(0.65);
        dc.DrawText(temps, new Point(ActualWidth - temps.Width, (ActualHeight - temps.Height) / 2));
        dc.Pop();
        dc.PushClip(new RectangleGeometry(new Rect(0, 0, large, ActualHeight)));
        var glisse = (ici - dernier).TotalMilliseconds / 50 * 6;
        for (var k = 0; k <= large / 6 + 1; k++)
        {
            var rang = niveaux.Count - 1 - k;
            var h = rang < 0 ? 3 : Math.Max(3, niveaux[rang] * ActualHeight);
            if (rang < 0) dc.PushOpacity(0.28);
            dc.DrawRoundedRectangle(encre, null, new Rect(large - (k + 1) * 6 - glisse + 3, (ActualHeight - h) / 2, 3, h), 1.5, 1.5);
            if (rang < 0) dc.Pop();
        }
        dc.Pop();
    }

    protected override AutomationPeer OnCreateAutomationPeer() => new Pair(this);
    private sealed class Pair(OndeDuMicro o) : FrameworkElementAutomationPeer(o) { protected override AutomationControlType GetAutomationControlTypeCore() => AutomationControlType.Image; }
}
`;
