/**
 * « mises a jour depuis "https://…" » sur Windows : NetSparkle, qui lit la même sorte de liste et la même signature Ed25519 que
 * Sparkle sur Mac. La nouvelle version est l'installateur .msi que publier.ps1 construit déjà.
 *
 * Rien n'est vérifié ici : NetSparkle refuse une liste ou un installateur dont la signature ne répond pas à la clé publique du
 * projet (SecurityMode.Strict), et une version qui n'est pas plus récente. Une liste par processeur : NetSparkle ne regarde que
 * le système, et un PC x64 prendrait sinon l'installateur ARM.
 */
import { chaineCs } from './noms.js';

export const PAQUET_NETSPARKLE = { nom: 'NetSparkleUpdater.SparkleUpdater', version: '3.1.0' };
/** L'outil qui signe l'installateur et écrit la liste (.config/dotnet-tools.json). */
export const OUTIL_NETSPARKLE = { nom: 'netsparkleupdater.tools.appcastgenerator', version: '2.9.0', commande: 'netsparkle-generate-appcast' };

export interface MisesAJourWindows {
  /** L'adresse du dossier publié, avec « / » à la fin. */
  adresse: string;
  /** La clé publique Ed25519, en base64. */
  cle: string;
}

export function misesAJourCs(m: MisesAJourWindows): string {
  return `// Produit par Humalis : « mises a jour depuis », les nouvelles versions de l'application (NetSparkle).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using NetSparkleUpdater;
using NetSparkleUpdater.AppCastHandlers;
using NetSparkleUpdater.Configurations;
using NetSparkleUpdater.Enums;
using NetSparkleUpdater.Interfaces;
using NetSparkleUpdater.SignatureVerifiers;

namespace Humalis;

/// <summary>La nouvelle version est cherchée au lancement, téléchargée en arrière-plan, puis installée à la fermeture.</summary>
public static class MisesAJour
{
    private const string Dossier = ${chaineCs(m.adresse)};
    private const string ClePublique = ${chaineCs(m.cle)};
    private static SparkleUpdater? _recherche;
    private static AppCastItem? _version;
    private static string? _installateur;
    private static string? _proposee;
    private static bool _enQuestion;

    public static void Demarrer()
    {
        // Installée depuis le Microsoft Store, c'est lui qui la met à jour.
        if (Paquet.Present) return;
#if !DEBUG
        try
        {
            var processeur = RuntimeInformation.ProcessArchitecture == Architecture.Arm64 ? "arm64" : "x64";
            _recherche = new SparkleUpdater(Dossier + "windows-" + processeur + ".xml", new Ed25519Checker(SecurityMode.Strict, ClePublique))
            {
                Configuration = new DefaultConfiguration(new CetteApplication()),
                UserInteractionMode = UserInteractionMode.DownloadNoInstall,
                RelaunchAfterUpdate = false,
                // Le nom du fichier vient de la liste signée, jamais d'un en-tête du serveur.
                CheckServerFileName = false,
                CustomInstallerArguments = "/passive /norestart",
            };
            _recherche.AppCastHelper.AppCastFilter = new Arrivee();
            _recherche.DownloadFinished += (version, chemin) => { _version = version; _installateur = chemin; Arrivee.ChangerDeGroupe(); _ = System.Windows.Application.Current?.Dispatcher.InvokeAsync(Proposer); };
            _recherche.CloseApplication += () => { };
            _ = Chercher(_recherche);
        }
        catch (Exception erreur)
        {
            Console.Error.WriteLine("Mise à jour impossible : " + erreur.Message);
        }
#endif
    }

    /// <summary>Au lancement, puis une fois par jour. (La boucle de NetSparkle ne cherche rien au tout premier lancement.)</summary>
    private static async Task Chercher(SparkleUpdater recherche)
    {
        while (true)
        {
            try
            {
                var trouvee = await recherche.CheckForUpdatesQuietly();
                if (trouvee.Status == UpdateStatus.UpdateAvailable && trouvee.Updates[0].Version != _version?.Version) await recherche.InitAndBeginDownload(trouvee.Updates[0]);
            }
            catch (Exception erreur)
            {
                Console.Error.WriteLine("Mise à jour impossible : " + erreur.Message);
            }
            await Task.Delay(TimeSpan.FromDays(1));
        }
    }

    /// <summary>
    /// Comme la fenêtre de Sparkle sur Mac : la nouvelle version est là, l'installer tout de suite ? « Plus tard » l'installe à la fermeture.
    /// Une seule question par version et par ouverture, et jamais pour une application réduite dans la zone de notification.
    /// </summary>
    private static async void Proposer()
    {
        var application = System.Windows.Application.Current;
        // Une version arrivée pendant la question attend sa réponse : jamais deux questions l'une sur l'autre.
        if (_recherche is null || _enQuestion || application?.MainWindow is not { IsVisible: true } fenetre) return;
        _enQuestion = true;
        try
        {
            while (true)
            {
                if (_version is not { } version || _proposee == version.Version) return;
                _proposee = version.Version;
                var oui = await Messages.Confirmer("Nouvelle version prête :" + " " + version.Version + ". " + "L'installer maintenant ? L'application se ferme, puis s'ouvre de nouveau.", "Installer", "Plus tard");
                // On n'installe que la version nommée : une plus neuve, arrivée entre-temps, se propose à son tour.
                if (_version?.Version != version.Version) continue;
                if (!oui) return;
                break;
            }
            _recherche.RelaunchAfterUpdate = true;
            // La fenêtre peut refuser de se fermer (un travail pas enregistré) : la version attend alors la vraie fermeture.
            var fermee = false;
            fenetre.Closed += (_, _) => fermee = true;
            fenetre.Close();
            if (!fermee && !fenetre.IsVisible) application.Shutdown();
            else if (!fermee) _recherche.RelaunchAfterUpdate = false;
        }
        catch (Exception erreur)
        {
            Console.Error.WriteLine("Mise à jour impossible : " + erreur.Message);
        }
        finally { _enQuestion = false; }
    }

    /// <summary>L'installateur téléchargé attend la fin de l'application ; sa signature est vérifiée de nouveau juste avant.</summary>
    public static void InstallerALaFermeture()
    {
        if (_recherche is null) return;
        try
        {
            if (_version is not null && File.Exists(_installateur)) Task.Run(() => _recherche.InstallUpdate(_version, _installateur)).Wait(TimeSpan.FromSeconds(30));
        }
        catch (Exception erreur)
        {
            Console.Error.WriteLine("Mise à jour impossible : " + erreur.Message);
        }
    }

    /// <summary>
    /// L'arrivée progressive, comme Sparkle sur Mac : sept groupes, un de plus à chaque intervalle après la publication. L'intervalle
    /// vient de la liste signée (« progressif-86400 », en secondes) ; une version urgente n'attend pas. Le groupe est tiré au
    /// hasard, reste sur cet ordinateur, et change après chaque téléchargement.
    /// </summary>
    private sealed class Arrivee : IAppCastFilter
    {
        private const string Marque = "progressif-";
        private static string Fichier => Path.Combine(Memoire.Dossier, "mises-a-jour-groupe.txt");

        public static void ChangerDeGroupe()
        {
            Directory.CreateDirectory(Memoire.Dossier);
            File.WriteAllText(Fichier, Random.Shared.Next(7).ToString(CultureInfo.InvariantCulture));
        }

        private static int Groupe()
        {
            if (!File.Exists(Fichier)) ChangerDeGroupe();
            return int.TryParse(File.ReadAllText(Fichier), NumberStyles.None, CultureInfo.InvariantCulture, out var groupe) && groupe < 7 ? groupe : 6;
        }

        public IEnumerable<AppCastItem> GetFilteredAppCastItems(SemVerLike installed, IEnumerable<AppCastItem> items) =>
            items.Where((version) => version.SemVerLikeVersion.CompareTo(installed) > 0 && EstArrivee(version)).OrderByDescending((version) => version.SemVerLikeVersion).ToList();

        private static bool EstArrivee(AppCastItem version)
        {
            if (version.IsCriticalUpdate || string.IsNullOrEmpty(version.Channel)) return true;
            // Une marque inconnue : rien n'est installé plutôt que trop tôt.
            if (!version.Channel.StartsWith(Marque, StringComparison.Ordinal) || !long.TryParse(version.Channel.AsSpan(Marque.Length), NumberStyles.None, CultureInfo.InvariantCulture, out var secondes)) return false;
            return DateTime.UtcNow >= version.PublicationDate.ToUniversalTime().AddSeconds((double)secondes * Groupe());
        }
    }

    /// <summary>La version installée, lue dans l'application elle-même (un seul fichier .exe n'a pas d'autre endroit).</summary>
    private sealed class CetteApplication : IAssemblyAccessor
    {
        private static readonly Assembly Elle = Assembly.GetEntryAssembly()!;
        public string AssemblyTitle => AssemblyProduct;
        public string AssemblyVersion => Elle.GetName().Version?.ToString(3) ?? "0.0.0";
        public string AssemblyDescription => "";
        public string AssemblyProduct => Configuration.Nom;
        public string AssemblyCopyright => "";
        public string AssemblyCompany => Configuration.Nom;
    }
}
`;
}

/** La fin de publier.ps1 avec « -MiseAJour » : l'installateur et la liste signés, à déposer à l'adresse du programme. */
export function miseAJourPs(m: MisesAJourWindows): string {
  const ps = (t: string) => `'${t.replace(/[\x00-\x1f\x7f\u0085\u2028\u2029]/g, ' ').replace(/['\u2018\u2019\u201a\u201b]/g, (q) => q + q)}'`;
  return `
if ($MiseAJour) {
  $dossier = Join-Path 'publication' 'mises-a-jour'
  New-Item -ItemType Directory -Force $dossier | Out-Null
  Copy-Item $msi $dossier -Force
  $arrivee = @()
  if ($Progressif -gt 0) { $arrivee += @('--channel', "progressif-$([int][math]::Floor($Progressif * 86400 / 7))") }
  if ($Urgente) { $arrivee += @('--critical-versions', $Version) }
  # La liste d'avant : la remettre en ligne (avec son .signature) arrête l'arrivée d'une version qui pose un problème.
  $avant = Join-Path 'publication' 'liste-precedente'
  if (Test-Path (Join-Path $dossier "windows-$Architecture.xml")) {
    New-Item -ItemType Directory -Force $avant | Out-Null
    Copy-Item (Join-Path $dossier "windows-$Architecture.xml*") $avant -Force
  }
  # La clé passe par l'environnement de cette commande, jamais par ses arguments (que les autres programmes voient).
  $env:SPARKLE_PRIVATE_KEY = (Get-Content -Raw $env:HUMALIS_CLE_MISES_A_JOUR).Trim()
  $env:SPARKLE_PUBLIC_KEY = ${ps(m.cle)}
  try {
    dotnet ${OUTIL_NETSPARKLE.commande} --single-file (Join-Path $dossier (Split-Path $msi -Leaf)) --file-version $Version --os "windows-$Architecture" --base-url ${ps(m.adresse)} --appcast-output-directory $dossier --output-file-name "windows-$Architecture" --product-name $nomAffiche --reparse-existing true --overwrite-old-items true @arrivee
    if ($LASTEXITCODE -ne 0) { throw 'La liste des versions n''a pas pu être signée.' }
  } finally {
    Remove-Item Env:SPARKLE_PRIVATE_KEY, Env:SPARKLE_PUBLIC_KEY -ErrorAction SilentlyContinue
  }
  Write-Host ("Mise à jour $Version prête : déposez le contenu de $dossier à " + ${ps(m.adresse)})
}
`;
}
