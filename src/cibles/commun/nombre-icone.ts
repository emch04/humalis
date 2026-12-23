/**
 * « afficher nonLues sur l'icone » : le nombre posé sur l'icône de l'application, par le système de chaque cible.
 * Application fermée, c'est la notification du serveur qui le porte : aucune cible ne fait semblant.
 */
import type { Application } from '../../ri/types.js';

const MOTIF = /"type":"nombreIcone"/;
export const utiliseNombreIcone = (a: Application) => MOTIF.test(JSON.stringify([a.ecrans, a.composants, a.disposition, a.partages, a.fonctions, a.formes]));

export const NOMBRE_ICONE_SWIFT = String.raw`// Produit par Humalis : le nombre posé sur l'icône de l'application.
import SwiftUI
import UserNotifications

/** Le dernier nombre demandé : une réponse plus lente du système ne le remplace pas. */
@MainActor private enum IconeHumalis { static var voulu = 0 }

/** « afficher nonLues sur l'icone » : zéro efface le nombre. Le système demande que la personne ait accepté les notifications. */
@MainActor func nombreSurIcone(_ nombre: Double) {
    let n = nombre.isFinite ? Int(min(max(nombre.rounded(), 0), 1_000_000)) : 0
    IconeHumalis.voulu = n
    Task { @MainActor in
        let permis = await UNUserNotificationCenter.current().notificationSettings().badgeSetting == .enabled
        guard n == IconeHumalis.voulu else { return }
        #if os(macOS)
        // Sans cette permission, l'étiquette du Dock : elle part avec l'application.
        NSApplication.shared.dockTile.badgeLabel = permis || n == 0 ? nil : String(n)
        #endif
        if permis { try? await UNUserNotificationCenter.current().setBadgeCount(n) }
    }
}
`;

export const NOMBRE_ICONE_KT = String.raw`// Produit par Humalis : le nombre posé sur l'icône de l'application.
package PAQUET

import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import kotlin.math.roundToInt

/**
 * « afficher nonLues sur l'icone » : sur Android, l'icône compte les notifications présentes. La plus récente porte le
 * nombre qui manque pour arriver au total ; zéro les retire. Sans notification, l'icône n'a rien à montrer.
 */
fun nombreSurIcone(nombre: Double) {
    if (Build.VERSION.SDK_INT < 24) return
    val n = if (nombre.isFinite()) nombre.coerceIn(0.0, 1_000_000.0).roundToInt() else 0
    val contexte = Appli.contexte
    val gestionnaire = contexte.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    // Une activité en cours (une livraison suivie, un appel) n'est pas un message à lire.
    val presentes = gestionnaire.activeNotifications.filter { it.notification.flags and Notification.FLAG_ONGOING_EVENT == 0 }
    if (n == 0) {
        presentes.forEach { gestionnaire.cancel(it.tag, it.id) }
        return
    }
    val derniere = presentes.maxByOrNull { it.postTime } ?: return
    val refaite = Notification.Builder.recoverBuilder(contexte, derniere.notification)
        .setNumber(maxOf(1, n - (presentes.size - 1))).setOnlyAlertOnce(true).build()
    gestionnaire.notify(derniere.tag, derniere.id, refaite)
}
`;

export const NOMBRE_ICONE_CS = String.raw`// Produit par Humalis : le nombre posé sur l'icône de l'application.
namespace Humalis;

using System;
using System.Globalization;
using System.Windows;
using System.Windows.Media;
using System.Windows.Shell;

/** « afficher nonLues sur l'icone » : une pastille sur l'icône de la barre des tâches, tant que l'application est ouverte. */
public static class IconeApplication
{
    public static void Nombre(double nombre)
    {
        var n = double.IsFinite(nombre) ? (int)Math.Clamp(Math.Round(nombre, MidpointRounding.AwayFromZero), 0, 1_000_000) : 0;
        if (Application.Current is not { } application) return;
        application.Dispatcher.Invoke(() =>
        {
            if (application.MainWindow is not { } fenetre) return;
            fenetre.TaskbarItemInfo ??= new TaskbarItemInfo();
            fenetre.TaskbarItemInfo.Overlay = n == 0 ? null : Pastille(n > 99 ? "99+" : n.ToString(CultureInfo.InvariantCulture));
            // Lu par le Narrateur.
            fenetre.TaskbarItemInfo.Description = n == 0 ? "" : n.ToString(CultureInfo.CurrentCulture);
        });
    }

    private static DrawingImage Pastille(string texte)
    {
        var dessin = new DrawingGroup();
        using (var trait = dessin.Open())
        {
            trait.DrawEllipse(new SolidColorBrush(Color.FromRgb(0xD9, 0x2D, 0x20)), null, new Point(16, 16), 16, 16);
            var lettres = new FormattedText(texte, CultureInfo.InvariantCulture, FlowDirection.LeftToRight,
                new Typeface(new FontFamily("Segoe UI"), FontStyles.Normal, FontWeights.Bold, FontStretches.Normal),
                texte.Length > 2 ? 15 : texte.Length > 1 ? 19 : 23, Brushes.White, 1.0);
            trait.DrawText(lettres, new Point(16 - lettres.Width / 2, 16 - lettres.Height / 2));
        }
        var image = new DrawingImage(dessin);
        image.Freeze();
        return image;
    }
}
`;

/** Le navigateur (application installée) ; sur le bureau, le pont vers le processus principal. */
export const NOMBRE_ICONE_JS = String.raw`
/** « afficher nonLues sur l'icone » : l'icône de l'application installée ; un onglet ordinaire n'en a pas. */
function nombreSurIcone(nombre) {
  const n = Number.isFinite(nombre) ? Math.min(Math.max(Math.round(nombre), 0), 1000000) : 0;
  if (window.humalisIcone) {
    void window.humalisIcone.nombre(n, n > 0 ? pastilleIcone(n) : null);
    return;
  }
  const fait = n > 0 ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.();
  fait?.catch(() => {});
}

/** Windows : la barre des tâches montre une image, pas un nombre. */
function pastilleIcone(n) {
  const toile = document.createElement('canvas');
  toile.width = toile.height = 32;
  const trait = toile.getContext('2d');
  if (!trait) return null;
  const texte = n > 99 ? '99+' : String(n);
  trait.fillStyle = '#d92d20';
  trait.beginPath();
  trait.arc(16, 16, 16, 0, Math.PI * 2);
  trait.fill();
  trait.fillStyle = '#ffffff';
  trait.font = '700 ' + (texte.length > 2 ? 15 : texte.length > 1 ? 19 : 23) + 'px system-ui, sans-serif';
  trait.textAlign = 'center';
  trait.textBaseline = 'middle';
  trait.fillText(texte, 16, 17);
  return toile.toDataURL('image/png');
}
`;

/** Electron, processus principal : seule la page de l'application est écoutée, et rien d'autre qu'un nombre et une petite image. */
export const NOMBRE_ICONE_PRINCIPAL = `
/** « afficher … sur l'icone » : le Dock du Mac, la barre des tâches de Windows, les bureaux Linux qui le savent. */
function ecouterLeNombreDeLIcone(): void {
  ipcMain.handle('humalis:icone:nombre', (evenement, nombre: unknown, image: unknown) => {
    if (!dansLApplication(evenement.senderFrame?.url ?? '')) return;
    const n = typeof nombre === 'number' && Number.isInteger(nombre) && nombre >= 0 && nombre <= 1000000 ? nombre : 0;
    if (process.platform !== 'win32') {
      app.setBadgeCount(n);
      return;
    }
    const dessin = n > 0 && typeof image === 'string' && image.length < 20000 && image.startsWith('data:image/png;base64,') ? nativeImage.createFromDataURL(image) : null;
    fenetrePrincipale?.setOverlayIcon(dessin, n > 0 ? String(n) : '');
  });
}
`;

export const PONT_ICONE = `
contextBridge.exposeInMainWorld('humalisIcone', {
  nombre: (n: number, image: string | null): Promise<void> => ipcRenderer.invoke('humalis:icone:nombre', n, image),
});
`;
