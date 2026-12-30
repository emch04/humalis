/**
 * L'installateur Windows (.msi) et la signature de code, écrits dans le projet produit :
 *   - installateur/Application.wxs : le paquet WiX (installe pour toute la machine, dans Program Files, avec un
 *     raccourci du menu Démarrer ; une nouvelle version remplace l'ancienne) ;
 *   - .config/dotnet-tools.json : l'outil WiX, à sa version épinglée (dotnet tool restore l'installe dans le projet) ;
 *   - publier.ps1 : publie le .exe, le signe, construit le .msi et le signe aussi.
 *
 * WiX construit un .msi sur Windows seulement. La signature passe par signtool (le SDK Windows) avec un certificat
 * .pfx donné par l'environnement : rien de secret n'est écrit dans le projet, et aucun service n'est imposé (le serveur
 * d'horodatage est celui que donne la personne qui publie).
 */
import { nomsDllWindows, type MoteurWindows } from './dll-pretes.js';
import { miseAJourPs, OUTIL_NETSPARKLE, type MisesAJourWindows } from './mises-a-jour.js';

/** WiX Toolset, publié avant le 15 octobre 2026. */
export const VERSION_WIX = '5.0.2';

/** Un GUID stable tiré d'un texte : le même identifiant donne toujours le même UpgradeCode (une mise à jour remplace). */
export function guidStable(texte: string): string {
  const parts = [0x811c9dc5, 0x01000193, 0x9e3779b1, 0x85ebca6b].map((graine) => {
    let h = graine >>> 0;
    for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    return h.toString(16).padStart(8, '0');
  }).join('');
  return `${parts.slice(0, 8)}-${parts.slice(8, 12)}-4${parts.slice(13, 16)}-${((parseInt(parts[16]!, 16) & 0x3) | 0x8).toString(16)}${parts.slice(17, 20)}-${parts.slice(20, 32)}`.toUpperCase();
}

const xml = (t: string) => t.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const psChaine = (t: string) => `'${t.replace(/[\x00-\x1f\x7f\u0085\u2028\u2029]/g, ' ').replace(/['\u2018\u2019\u201a\u201b]/g, (q) => q + q)}'`;
const psCommentaire = (t: string) => t.replace(/[\x00-\x1f\x7f\u0085\u2028\u2029]/g, ' ');

/** installateur/Application.wxs (WiX v4 et plus). La version et le chemin du .exe sont donnés par publier.ps1. */
export function paquetWix(application: string, nomAffiche: string, editeur: string, identifiant: string, avecKtx2 = false, version?: string, moteurs: readonly MoteurWindows[] = [], aLaMain = false, inscrit = false): string {
  const dll = nomsDllWindows(moteurs, aLaMain);
  // Les notices des moteurs viennent avec les DLL toutes prêtes.
  const licences = aLaMain ? [] : moteurs;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Produit par Humalis : l'installateur Windows. Construit par publier.ps1 (dotnet wix build). -->
<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs">${version !== undefined ? `
  <?ifndef Version ?>
    <?define Version = "${xml(version)}" ?>
  <?endif ?>` : ''}
  <Package Name="${xml(nomAffiche)}" Manufacturer="${xml(editeur)}" Version="$(var.Version)" UpgradeCode="${guidStable(`humalis:${identifiant}`)}" Scope="perMachine" Language="1036">
    <SummaryInformation Description="${xml(nomAffiche)}" />
    <MajorUpgrade DowngradeErrorMessage="Une version plus récente de ${xml(nomAffiche)} est déjà installée." />
    <MediaTemplate EmbedCab="yes" />${inscrit ? `

    <!-- Ce que l'application a inscrit pour la personne (démarrage, clic droit, tâche planifiée…) part avec elle, jamais pendant une mise à jour. -->
    <CustomAction Id="RetirerInscriptions" FileRef="Executable" ExeCommand="--desinstaller" Execute="immediate" Impersonate="yes" Return="ignore" />
    <InstallExecuteSequence>
      <Custom Action="RetirerInscriptions" Before="InstallValidate" Condition="REMOVE=&quot;ALL&quot; AND NOT UPGRADINGPRODUCTCODE" />
    </InstallExecuteSequence>` : ''}

    <StandardDirectory Id="ProgramFiles6432Folder">
      <Directory Id="DOSSIER" Name="${xml(nomAffiche)}">
        <Component Id="Application">
          <File Id="Executable" Source="$(var.Source)" Name="${xml(application)}.exe" KeyPath="yes" />
        </Component>${avecKtx2 ? `
        <Component Id="TexturesHumalis">
          <File Source="$(var.SourceTextures)" Name="textures_humalis.dll" KeyPath="yes" />
        </Component>` : ''}${dll.map((d, i) => `
        <Component Id="Natif${i + 1}">
          <File Id="FichierNatif${i + 1}" Source="$(var.SourceNatifs)\\${d}" Name="${d}" KeyPath="yes" />
        </Component>`).join('')}${licences.length > 0 ? `
        <Directory Id="LICENCES" Name="licences">${licences.map((m) => `
          <Component Id="Licence_${m}">
            <File Id="FichierLicence_${m}" Source="$(var.SourceNatifs)\\licences\\${m}.txt" Name="${m}.txt" KeyPath="yes" />
          </Component>`).join('')}
        </Directory>` : ''}
      </Directory>
    </StandardDirectory>

    <StandardDirectory Id="ProgramMenuFolder">
      <Component Id="Raccourci" Guid="${guidStable(`humalis:${identifiant}:raccourci`)}">
        <Shortcut Id="RaccourciMenu" Name="${xml(nomAffiche)}" Target="[DOSSIER]${xml(application)}.exe" WorkingDirectory="DOSSIER" />
        <RegistryValue Root="HKLM" Key="Software\\${xml(identifiant)}" Name="raccourci" Type="integer" Value="1" KeyPath="yes" />
      </Component>
    </StandardDirectory>

    <Feature Id="Principal">
      <ComponentRef Id="Application" />${avecKtx2 ? '\n      <ComponentRef Id="TexturesHumalis" />' : ''}${[...dll.map((_, i) => `Natif${i + 1}`), ...licences.map((m) => `Licence_${m}`)].map((id) => `\n      <ComponentRef Id="${id}" />`).join('')}
      <ComponentRef Id="Raccourci" />
    </Feature>
  </Package>
</Wix>
`;
}

/** .config/dotnet-tools.json : l'outil WiX du projet, et celui qui signe les mises à jour. */
export const outilsDotnet = (misesAJour: boolean): string => `{
  "version": 1,
  "isRoot": true,
  "tools": {
    "wix": {
      "version": "${VERSION_WIX}",
      "commands": ["wix"],
      "rollForward": false
    }${misesAJour ? `,
    "${OUTIL_NETSPARKLE.nom}": {
      "version": "${OUTIL_NETSPARKLE.version}",
      "commands": ["${OUTIL_NETSPARKLE.commande}"],
      "rollForward": true
    }` : ''}
  }
}
`;

/** publier.ps1 : le .exe, puis le .msi, signés tous deux quand un certificat est donné. */
export function scriptPublierWindows(application: string, nomAffiche: string, avecKtx2 = false, version?: string, dll: readonly string[] = [], misesAJour?: MisesAJourWindows): string {
  const appPs = psChaine(application);
  const nomPs = psChaine(nomAffiche);
  // La marque UTF-8 en tête : sans elle, Windows PowerShell 5.1 lit le script en ANSI et abîme les accents.
  return `\uFEFF# Produit par Humalis : publier l'application Windows (voir LISEZMOI.md, « Publier »).
#   .\\publier.ps1${version === undefined ? ' -Version 1.2.0' : ''}                      publication\\${psCommentaire(application)}-${psCommentaire(version ?? '1.2.0')}-x64.msi
#   .\\publier.ps1${version === undefined ? ' -Version 1.2.0' : ''} -Architecture arm64   pour les PC ARM
${misesAJour ? `#   .\\publier.ps1${version === undefined ? ' -Version 1.2.0' : ''} -MiseAJour           la nouvelle version pour les PC déjà installés : publication\\mises-a-jour
#       $env:HUMALIS_CLE_MISES_A_JOUR = "C:\\chemin\\mises-a-jour.cle"   la clé privée (« humalis signer cles-application »)
#       -Progressif 7   la nouvelle version arrive peu à peu, en 7 jours (de 1 à 60) ; sans lui, chez tout le monde
#       -Urgente        une correction urgente : chez tout le monde, sans attendre
` : ''}#
# Signer (conseillé : sans signature, SmartScreen avertit au premier lancement) :
#   $env:HUMALIS_WINDOWS_CERTIFICAT = "C:\\chemin\\certificat.pfx"
#   $env:HUMALIS_WINDOWS_CERTIFICAT_MOT_DE_PASSE = "…"
#   $env:HUMALIS_WINDOWS_HORODATAGE = "http://…"   le serveur d'horodatage de votre autorité de certification
param(
  ${version === undefined ? '[Parameter(Mandatory = $true)][string]$Version' : `[string]$Version = ${psChaine(version)}`},
  [ValidateSet('x64', 'arm64')][string]$Architecture = 'x64'${misesAJour ? `,
  [switch]$MiseAJour,
  [ValidateRange(0, 60)][int]$Progressif = 0,
  [switch]$Urgente` : ''}
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if ($Version -notmatch '^\\d+\\.\\d+\\.\\d+$') { throw "La version s'écrit comme 1.2.0 (trois nombres)." }
${misesAJour ? `if ($MiseAJour -and -not ($env:HUMALIS_CLE_MISES_A_JOUR -and (Test-Path $env:HUMALIS_CLE_MISES_A_JOUR))) { throw "HUMALIS_CLE_MISES_A_JOUR manque : le fichier mises-a-jour.cle (« humalis signer cles-application »)." }
` : ''}
$nomApplication = ${appPs}
$nomAffiche = ${nomPs}
$sortie = Join-Path 'publication' "app-$Architecture"
dotnet publish -c Release -r "win-$Architecture" -p:Version=$Version -o $sortie
if ($LASTEXITCODE -ne 0) { throw 'La publication du .exe a échoué.' }
$executable = Join-Path $sortie "$nomApplication.exe"${avecKtx2 ? "\n$textures = Join-Path $sortie 'textures_humalis.dll'" : ''}

function Signer([string]$fichier) {
  if (-not $env:HUMALIS_WINDOWS_CERTIFICAT) { return }
  $outil = Get-ChildItem "\${env:ProgramFiles(x86)}\\Windows Kits\\10\\bin\\*\\x64\\signtool.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
  if (-not $outil) { throw "signtool manque : installez le SDK Windows (« Windows SDK Signing Tools »)." }
  $arguments = @('sign', '/fd', 'SHA256', '/f', $env:HUMALIS_WINDOWS_CERTIFICAT)
  if ($env:HUMALIS_WINDOWS_CERTIFICAT_MOT_DE_PASSE) { $arguments += @('/p', $env:HUMALIS_WINDOWS_CERTIFICAT_MOT_DE_PASSE) }
  if ($env:HUMALIS_WINDOWS_HORODATAGE) { $arguments += @('/tr', $env:HUMALIS_WINDOWS_HORODATAGE, '/td', 'SHA256') }
  else { Write-Warning "Sans HUMALIS_WINDOWS_HORODATAGE, la signature cessera d'être valable à l'expiration du certificat." }
  & $outil.FullName @arguments $fichier
  if ($LASTEXITCODE -ne 0) { throw "La signature de $fichier a échoué." }
}

Signer $executable${avecKtx2 ? '\nSigner $textures' : ''}${dll.length > 0 ? `\nforeach ($natif in @(${dll.map((d) => psChaine(d)).join(', ')})) { Signer (Join-Path $sortie $natif) }` : ''}

dotnet tool restore
if ($LASTEXITCODE -ne 0) { throw "L'outil WiX ne s'est pas installé (dotnet tool restore)." }
$msi = Join-Path 'publication' "$nomApplication-$Version-$Architecture.msi"
dotnet wix build installateur\\Application.wxs -arch $Architecture -d "Version=$Version" -d "Source=$executable"${avecKtx2 ? ' -d "SourceTextures=$textures"' : ''}${dll.length > 0 ? ' -d "SourceNatifs=$sortie"' : ''} -o $msi
if ($LASTEXITCODE -ne 0) { throw "La construction de l'installateur a échoué." }
Signer $msi

if (-not $env:HUMALIS_WINDOWS_CERTIFICAT) { Write-Warning "Installateur non signé (HUMALIS_WINDOWS_CERTIFICAT manque) : SmartScreen avertira au premier lancement." }
Write-Host "Installateur de $nomAffiche : $msi"
${misesAJour ? miseAJourPs(misesAJour) : ''}`;
}
