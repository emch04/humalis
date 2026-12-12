/**
 * L'empaquetage d'un projet Unreal (cible Unreal, étape U8) : `publier.sh` (macOS, Linux) et `publier.ps1` (Windows)
 * appellent `RunUAT BuildCookRun` pour macOS, Windows, Linux, iOS et Android, et refusent clairement une plateforme
 * qu'on ne peut pas empaqueter ici (l'hôte ne la permet pas, ou Unreal n'a pas son module de plateforme installé) ;
 * les icônes sont tirées du logo du bloc « site » (comme la cible Godot) ; l'application Mac est signée par
 * `HUMALIS_SIGNATURE` (et notarisée par la clé d'App Store Connect), jamais par un identifiant écrit dans le projet.
 *
 * Aucun nom, aucun texte du programme n'est interpolé dans les scripts : seuls le nom du projet (un identifiant ASCII
 * vérifié par nomProjetUnreal) et la version d'Unreal le sont ; le reste passe par des variables d'environnement.
 */
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Application } from '../../ri/types.js';
import { encoderPngRgba, poser, toile, type ImageRgba } from '../../image/png.js';
import { carre, carreArrondiMacos, couleurDuBord, ico, logoUtilisable } from '../godot/icones.js';
import { VERSION_UNREAL } from './version.js';

/** Les icônes d'un projet Unreal : leur chemin dans le projet → leur contenu (base 64). */
export function iconesUnreal(logo: ImageRgba, fondScene: [number, number, number]): Map<string, string> {
  const fichiers = new Map<string, string>();
  const ecrire = (chemin: string, octets: Buffer) => fichiers.set(chemin, octets.toString('base64'));
  const texte = (chemin: string, valeur: unknown) => fichiers.set(chemin, Buffer.from(`${JSON.stringify(valeur, null, 2)}\n`).toString('base64'));
  const bord = couleurDuBord(logo);
  const fond: [number, number, number, number] = [...(bord ?? fondScene), 255];
  const catalogue = { info: { author: 'xcode', version: 1 } };

  // macOS : le catalogue d'icônes que l'empaquetage d'Unreal (Xcode) prend dans Build/Mac/Resources, à la place du sien ;
  // le logo sur un carré arrondi aux proportions de macOS, de 16 à 1024 points.
  const mac = carreArrondiMacos(logo, fond);
  const tailles = [16, 32, 128, 256, 512];
  const images: { filename: string; idiom: string; scale: string; size: string }[] = [];
  for (const t of tailles) {
    for (const echelle of [1, 2]) {
      const nom = `icon_${t}x${t}${echelle === 2 ? '@2x' : ''}.png`;
      ecrire(`Build/Mac/Resources/Assets.xcassets/AppIcon.appiconset/${nom}`, encoderPngRgba(carre(mac, t * echelle)));
      images.push({ filename: nom, idiom: 'mac', scale: `${echelle}x`, size: `${t}x${t}` });
    }
  }
  texte('Build/Mac/Resources/Assets.xcassets/Contents.json', catalogue);
  texte('Build/Mac/Resources/Assets.xcassets/AppIcon.appiconset/Contents.json', { images, info: catalogue.info });

  // Windows : Application.ico, de 16 à 256 points, que l'empaquetage pose dans le .exe.
  ecrire('Build/Windows/Application.ico', ico(logo));

  // iOS : une seule image de 1024 points, sur son fond, sans transparence (l'App Store la refuse, même opaque).
  const ios = toile(1024, 1024, fond);
  poser(ios, carre(logo, 1024), 0, 0);
  ecrire('Build/IOS/Resources/Assets.xcassets/AppIcon.appiconset/icone-1024.png', encoderPngRgba(ios, true));
  texte('Build/IOS/Resources/Assets.xcassets/Contents.json', catalogue);
  texte('Build/IOS/Resources/Assets.xcassets/AppIcon.appiconset/Contents.json', { images: [{ filename: 'icone-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: catalogue.info });

  // Android : l'icône du lanceur, à chaque densité.
  for (const [densite, cote] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]] as const) {
    ecrire(`Build/Android/res/drawable-${densite}/icon.png`, encoderPngRgba(carre(logo, cote)));
  }
  // Linux : l'icône de la fenêtre.
  ecrire('Build/Linux/Application.png', encoderPngRgba(carre(logo, 256)));
  return fichiers;
}

/**
 * Les icônes du jeu tirées du logo du bloc « site » : un PNG carré, lu par la commande. Un logo en ligne, ou qui n'est
 * pas un PNG carré, est dit en avertissement (avec la ligne du bloc) ; le jeu garde alors l'icône d'Unreal.
 */
export function iconesDuSite(application: Application, images: Map<string, string> | undefined, fond: [number, number, number]): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  const site = application.site;
  const logo = site?.logo;
  if (!site || !logo) return { fichiers: new Map(), diagnostics: [] };
  const avertir = (message: string) => ({ fichiers: new Map<string, string>(), diagnostics: [{ gravite: 'avertissement' as const, ligne: site.ligne, message }] });
  if (/^[a-z][a-z0-9+.-]*:/i.test(logo)) return avertir(`le logo « ${logo} » n’est pas un fichier posé à côté du projet : le jeu empaqueté pour Unreal garde l’icône d’Unreal.`);
  const contenu = images?.get(logo);
  if (contenu === undefined) return { fichiers: new Map(), diagnostics: [] };
  const image = /\.png$/i.test(logo) ? logoUtilisable(Buffer.from(contenu, 'base64')) : undefined;
  if (!image) return avertir(`le logo « ${logo} » ne peut pas servir d’icône au jeu empaqueté pour Unreal, qui demande un PNG carré (1024 × 1024 de préférence) : il garde l’icône d’Unreal.`);
  return { fichiers: iconesUnreal(image, fond), diagnostics: [] };
}

/** L'identifiant par défaut d'un jeu (sans --identifiant) : local.humalis.<nom>. */
export function identifiantParDefaut(nomProjet: string): string {
  return `local.humalis.${nomProjet.toLowerCase()}`;
}

/** Les réglages d'empaquetage de DefaultEngine.ini : l'identifiant du jeu sur macOS, iOS et Android. */
export function reglagesEmpaquetageIni(identifiant: string): string[] {
  if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(identifiant)) {
    throw new Error(`Identifiant Unreal invalide : « ${identifiant} ».`);
  }
  const prefixe = identifiant.split('.').slice(0, -1).join('.');
  return [
    '[/Script/MacTargetPlatform.XcodeProjectSettings]',
    `CodeSigningPrefix=${prefixe}`,
    `BundleIdentifier=${identifiant}`,
    '',
    '[/Script/IOSRuntimeSettings.IOSRuntimeSettings]',
    `BundleIdentifier=${identifiant}`,
    '',
    '[/Script/AndroidRuntimeSettings.AndroidRuntimeSettings]',
    `PackageName=${identifiant}`,
    '',
  ];
}

/** Ce que l'empaquetage cuit toujours : toutes les cartes du projet (la principale et celles des autres scènes). */
export const CARTES_A_CUIRE_INI = '+DirectoriesToAlwaysCook=(Path="/Game/Cartes")';

/** `publier.sh` : empaqueter le jeu (macOS, Linux ; Android et iOS depuis un Mac), par RunUAT BuildCookRun. */
export function scriptPublierSh(nomProjet: string, avecCpp: boolean): string {
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(nomProjet)) throw new Error(`Nom de projet Unreal invalide : « ${nomProjet} ».`);
  return `#!/bin/sh
# Produit par Humalis (cible unreal) : empaqueter le jeu avec Unreal Engine ${VERSION_UNREAL} (RunUAT BuildCookRun).
#   sh publier.sh macos      Empaquetage/Mac/${nomProjet}.app (sur un Mac)
#   sh publier.sh ios        Empaquetage/IOS/${nomProjet}.ipa (sur un Mac avec Xcode et le module iOS d'Unreal)
#   sh publier.sh android    Empaquetage/Android/ (le module Android d'Unreal, le SDK et le NDK d'Android)
#   sh publier.sh linux      Empaquetage/Linux/ (sur Linux)
#   sh publier.sh windows    se fait sur Windows : .\\publier.ps1 windows
#   sh publier.sh tout       toutes celles qui se font sur cette machine
#
# HUMALIS_UNREAL=/chemin        le dossier d'Unreal Engine (ou son UnrealEditor-Cmd)
# HUMALIS_CONFIGURATION=Shipping la construction (Shipping par défaut ; Development garde les journaux et la console)
# HUMALIS_VERSION=1.2.0          la version du jeu
# Mac : HUMALIS_SIGNATURE="Developer ID Application: …" signe l'application (le code imbriqué d'abord, puis l'application,
#   avec le moteur durci) ; avec HUMALIS_ASC_CLE=AuthKey_ABC.p8, HUMALIS_ASC_CLE_ID et HUMALIS_ASC_EMETTEUR (la clé
#   d'App Store Connect), elle est aussi notarisée.
# iOS : HUMALIS_EQUIPE=ABCDE12345 (l'équipe Apple Developer) est demandée ; elle n'est jamais écrite dans le projet.
# Android : ANDROID_HOME (le SDK) et NDKROOT (ou ANDROID_NDK_ROOT) sont demandés.
set -eu
ICI=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJET="$ICI/${nomProjet}.uproject"
mode="\${1:-}"

trouver_racine() {
  e="\${HUMALIS_UNREAL:-}"
  if [ -n "$e" ]; then
    case "$e" in
      */Engine/Binaries/*) e=$(dirname -- "$(dirname -- "$(dirname -- "$(dirname -- "$e")")")") ;;
    esac
    [ -x "$e/Engine/Build/BatchFiles/RunUAT.sh" ] && { printf '%s\\n' "$e"; return 0; }
  fi
  comptes=$(dirname -- "$HOME")
  for c in "$comptes/Shared/Epic Games/UE_${VERSION_UNREAL}" "/Applications/Epic Games/UE_${VERSION_UNREAL}" "/opt/UnrealEngine/UE_${VERSION_UNREAL}"; do
    [ -x "$c/Engine/Build/BatchFiles/RunUAT.sh" ] && { printf '%s\\n' "$c"; return 0; }
  done
  return 1
}

RACINE=$(trouver_racine) || {
  echo "Unreal Engine ${VERSION_UNREAL} introuvable : donnez son dossier dans HUMALIS_UNREAL." >&2
  exit 2
}
HOTE=$(uname -s)
CONFIGURATION="\${HUMALIS_CONFIGURATION:-Shipping}"
case "$CONFIGURATION" in
  Shipping|Development|DebugGame) ;;
  *) echo "HUMALIS_CONFIGURATION vaut Shipping, Development ou DebugGame (pas « $CONFIGURATION »)." >&2; exit 2 ;;
esac
# Un jeu publié ne parle à son serveur que par une adresse chiffrée : http:// (localhost compris) ne sert qu'aux essais.
if [ "$CONFIGURATION" = "Shipping" ]; then
  for reglages in "$ICI"/Source/*/HumalisReglages.h; do
    if [ -f "$reglages" ] && grep -Eq '^#define HUMALIS_SALONS 1' "$reglages" && grep -Eiq '^#define HUMALIS_SERVEUR.*"(http|ws)://' "$reglages"; then
      echo "Le jeu n'est pas empaqueté : l'adresse de son serveur, dans HumalisReglages.h, n'est pas chiffrée (http://). Recompilez avec --serveur https://… ; pour un essai, HUMALIS_CONFIGURATION=Development l'accepte." >&2
      exit 2
    fi
  done
fi
# La version devient un argument de RunUAT : des nombres et des points seulement (1.2.0), rien d'autre ne passe.
case "\${HUMALIS_VERSION:-1}" in
  *[!0-9.]* | .* | *. | *..* | *.*.*.*.*)
    echo "HUMALIS_VERSION s'écrit avec des nombres et des points, par exemple 1.2.0 (pas « $HUMALIS_VERSION »)." >&2
    exit 2 ;;
esac

# Une plateforme se fait ici si l'hôte la permet et si Unreal a son module de plateforme installé (Epic Games
# Launcher : Bibliothèque > Unreal Engine > Options > Plateformes cibles).
module_installe() {
  [ -d "$RACINE/Engine/Binaries/$1" ] || [ -d "$RACINE/Engine/Platforms/$1/Binaries" ]
}

refuser() {
  echo "$1" >&2
  exit 2
}

empaqueter() {
  # $1 : la plateforme d'Unreal ; le reste : des réglages en plus
  plateforme="$1"
  shift
  mkdir -p "$ICI/Empaquetage"
  version=""
  [ -n "\${HUMALIS_VERSION:-}" ] && version="-ini:Game:[/Script/EngineSettings.GeneralProjectSettings]:ProjectVersion=$HUMALIS_VERSION"
  "$RACINE/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$PROJET" -platform="$plateforme" -clientconfig="$CONFIGURATION" \\
    ${avecCpp ? '-build ' : ''}-cook -stage -pak -package -archive -archivedirectory="$ICI/Empaquetage" -prereqs -nop4 -utf8output -unattended $version "$@"
}

mac() {
  [ "$HOTE" = "Darwin" ] || refuser "L'application Mac s'empaquette sur un Mac."
  module_installe Mac || refuser "Unreal Engine n'a pas le module Mac installé."
  rm -rf "$ICI/Empaquetage/Mac/${nomProjet}.app"
  empaqueter Mac
  # Unreal range l'application sous Empaquetage/<Projet>-Mac-<Construction>.app : elle prend une place stable.
  produite=$(find "$ICI/Empaquetage" -maxdepth 1 -name '${nomProjet}-Mac-*.app' -type d | head -n 1)
  [ -n "$produite" ] || produite=$(find "$ICI/Empaquetage" -maxdepth 2 -name '*.app' -type d ! -path "$ICI/Empaquetage/Mac/*" | head -n 1)
  [ -n "$produite" ] || { echo "Unreal n'a pas produit l'application Mac : voir ses messages ci-dessus." >&2; exit 1; }
  application="$ICI/Empaquetage/Mac/${nomProjet}.app"
  mkdir -p "$ICI/Empaquetage/Mac"
  mv "$produite" "$application"
  if [ -z "\${HUMALIS_SIGNATURE:-}" ]; then
    echo "Signature ad hoc (HUMALIS_SIGNATURE manque) : un autre Mac ouvrira le jeu avec un avertissement." >&2
  else
    # Le code imbriqué d'abord (bibliothèques, cadres), puis l'application, avec le moteur durci et l'heure d'Apple.
    find "$application/Contents" \\( -name '*.dylib' -o -name '*.so' \\) -type f -exec codesign --force --options runtime --timestamp --sign "$HUMALIS_SIGNATURE" {} \\;
    find "$application/Contents" -name '*.framework' -type d -prune -exec codesign --force --options runtime --timestamp --sign "$HUMALIS_SIGNATURE" {} \\;
    codesign --force --options runtime --timestamp --sign "$HUMALIS_SIGNATURE" "$application"
    codesign --verify --deep --strict "$application"
    if [ -n "\${HUMALIS_ASC_CLE:-}" ]; then
      archive="$ICI/Empaquetage/Mac/${nomProjet}.zip"
      rm -f "$archive"
      ditto -c -k --keepParent "$application" "$archive"
      xcrun notarytool submit "$archive" --key "$HUMALIS_ASC_CLE" --key-id "\${HUMALIS_ASC_CLE_ID:?HUMALIS_ASC_CLE_ID manque}" --issuer "\${HUMALIS_ASC_EMETTEUR:?HUMALIS_ASC_EMETTEUR manque}" --wait
      xcrun stapler staple "$application"
      echo "Notarisé : $application"
    else
      echo "Signé, mais pas notarisé (HUMALIS_ASC_CLE manque) : un autre Mac l'ouvrira avec un avertissement." >&2
    fi
  fi
  echo "macOS : $application"
}

ios() {
  [ "$HOTE" = "Darwin" ] || refuser "L'application iOS s'empaquette sur un Mac, avec Xcode."
  module_installe IOS || refuser "Unreal Engine n'a pas le module iOS installé (Epic Games Launcher : Options > Plateformes cibles > iOS)."
  [ -n "\${HUMALIS_EQUIPE:-}" ] || refuser "L'empaquetage iOS demande l'équipe Apple Developer : HUMALIS_EQUIPE=ABCDE12345 (10 lettres majuscules et chiffres)."
  case "$HUMALIS_EQUIPE" in
    ??????????) ;;
    *) refuser "HUMALIS_EQUIPE : 10 lettres majuscules et chiffres (l'identifiant de l'équipe Apple Developer)." ;;
  esac
  case "$HUMALIS_EQUIPE" in
    *[!A-Z0-9]*) refuser "HUMALIS_EQUIPE : 10 lettres majuscules et chiffres (l'identifiant de l'équipe Apple Developer)." ;;
  esac
  empaqueter IOS "-ini:Engine:[/Script/IOSRuntimeSettings.IOSRuntimeSettings]:IOSTeamID=$HUMALIS_EQUIPE"
  echo "iOS : $ICI/Empaquetage/IOS"
}

android() {
  module_installe Android || refuser "Unreal Engine n'a pas le module Android installé (Epic Games Launcher : Options > Plateformes cibles > Android)."
  [ -n "\${ANDROID_HOME:-}" ] || refuser "L'empaquetage Android demande le SDK d'Android : ANDROID_HOME."
  [ -n "\${NDKROOT:-\${ANDROID_NDK_ROOT:-}}" ] || refuser "L'empaquetage Android demande le NDK d'Android : NDKROOT (ou ANDROID_NDK_ROOT)."
  empaqueter Android -cookflavor=ASTC
  echo "Android : $ICI/Empaquetage/Android_ASTC"
}

linux() {
  [ "$HOTE" = "Linux" ] || refuser "Le jeu Linux s'empaquette sur Linux, ou sur Windows avec la chaîne de compilation croisée d'Epic (.\\publier.ps1 linux)."
  module_installe Linux || refuser "Unreal Engine n'a pas le module Linux installé."
  empaqueter Linux
  echo "Linux : $ICI/Empaquetage/Linux"
}

case "$mode" in
  macos) mac ;;
  ios) ios ;;
  android) android ;;
  linux) linux ;;
  windows) refuser "Le jeu Windows s'empaquette sur Windows : .\\publier.ps1 windows." ;;
  tout)
    fait=0
    if [ "$HOTE" = "Darwin" ] && module_installe Mac; then mac; fait=1; fi
    if [ "$HOTE" = "Darwin" ] && module_installe IOS && [ -n "\${HUMALIS_EQUIPE:-}" ]; then ios; fait=1; fi
    if module_installe Android && [ -n "\${ANDROID_HOME:-}" ]; then android; fait=1; fi
    if [ "$HOTE" = "Linux" ] && module_installe Linux; then linux; fait=1; fi
    [ "$fait" = 1 ] || refuser "Aucune plateforme ne s'empaquette sur cette machine (voir les modules de plateforme d'Unreal)."
    ;;
  *)
    echo "Utilisation : sh publier.sh macos | ios | android | linux | tout" >&2
    exit 2
    ;;
esac
`;
}

/** `publier.ps1` : empaqueter le jeu sur Windows (Windows, Linux par la chaîne croisée d'Epic, Android). */
export function scriptPublierPs1(nomProjet: string, avecCpp: boolean): string {
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(nomProjet)) throw new Error(`Nom de projet Unreal invalide : « ${nomProjet} ».`);
  return `# Produit par Humalis (cible unreal) : empaqueter le jeu avec Unreal Engine ${VERSION_UNREAL} (RunUAT BuildCookRun).
#   .\\publier.ps1 windows     Empaquetage\\Windows\\${nomProjet}.exe
#   .\\publier.ps1 linux       Empaquetage\\Linux\\ (la chaîne de compilation croisée d'Epic : LINUX_MULTIARCH_ROOT)
#   .\\publier.ps1 android     Empaquetage\\Android_ASTC\\ (le module Android d'Unreal, ANDROID_HOME et NDKROOT)
#   .\\publier.ps1 tout        toutes celles qui se font sur cette machine
# HUMALIS_UNREAL, HUMALIS_CONFIGURATION (Shipping par défaut), HUMALIS_VERSION : comme publier.sh. L'identifiant du jeu
# se donne à la compilation (--identifiant org.exemple.jeu) : il est dans Config/DefaultEngine.ini.
param([Parameter(Mandatory = $true)][ValidateSet('windows', 'linux', 'android', 'macos', 'ios', 'tout')][string]$Plateforme)
$ErrorActionPreference = 'Stop'
$Ici = Split-Path -Parent $MyInvocation.MyCommand.Path
$Projet = Join-Path $Ici '${nomProjet}.uproject'

function Refuser([string]$Message) { Write-Error $Message; exit 2 }

function Trouver-Racine {
  $e = $env:HUMALIS_UNREAL
  if ($e) {
    if ($e -match '\\\\Engine\\\\Binaries\\\\') { $e = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $e))) }
    if (Test-Path (Join-Path $e 'Engine\\Build\\BatchFiles\\RunUAT.bat')) { return $e }
  }
  $std = Join-Path $env:ProgramFiles 'Epic Games\\UE_${VERSION_UNREAL}'
  if (Test-Path (Join-Path $std 'Engine\\Build\\BatchFiles\\RunUAT.bat')) { return $std }
  Refuser 'Unreal Engine ${VERSION_UNREAL} introuvable : donnez son dossier dans HUMALIS_UNREAL.'
}

$Racine = Trouver-Racine
$Configuration = if ($env:HUMALIS_CONFIGURATION) { $env:HUMALIS_CONFIGURATION } else { 'Shipping' }
if ($Configuration -notin @('Shipping', 'Development', 'DebugGame')) { Refuser "HUMALIS_CONFIGURATION vaut Shipping, Development ou DebugGame (pas « $Configuration »)." }
# Un jeu publié ne parle à son serveur que par une adresse chiffrée : http:// (localhost compris) ne sert qu'aux essais.
if ($Configuration -eq 'Shipping') {
  foreach ($Reglages in @(Get-ChildItem -Path (Join-Path $Ici 'Source') -Filter 'HumalisReglages.h' -Recurse -File -ErrorAction SilentlyContinue)) {
    if ((Select-String -Quiet -Path $Reglages.FullName -Pattern '^#define HUMALIS_SALONS 1') -and (Select-String -Quiet -Path $Reglages.FullName -Pattern '^#define HUMALIS_SERVEUR.*"(http|ws)://')) {
      [Console]::Error.WriteLine("Le jeu n'est pas empaqueté : l'adresse de son serveur, dans HumalisReglages.h, n'est pas chiffrée (http://). Recompilez avec --serveur https://… ; pour un essai, HUMALIS_CONFIGURATION=Development l'accepte.")
      exit 2
    }
  }
}
if ($env:HUMALIS_VERSION -and $env:HUMALIS_VERSION -notmatch '^[0-9]+(\\.[0-9]+){0,3}\\z') { Refuser "HUMALIS_VERSION s'écrit avec des nombres et des points, par exemple 1.2.0 (pas « $($env:HUMALIS_VERSION) »)." }

function Module-Installe([string]$Nom) {
  (Test-Path (Join-Path $Racine "Engine\\Binaries\\$Nom")) -or (Test-Path (Join-Path $Racine "Engine\\Platforms\\$Nom\\Binaries"))
}

function Empaqueter([string]$Cible, [string[]]$EnPlus) {
  $arguments = @('BuildCookRun', "-project=$Projet", "-platform=$Cible", "-clientconfig=$Configuration", ${avecCpp ? "'-build', " : ''}'-cook', '-stage', '-pak', '-package', '-archive', "-archivedirectory=$(Join-Path $Ici 'Empaquetage')", '-prereqs', '-nop4', '-utf8output', '-unattended')
  if ($env:HUMALIS_VERSION) { $arguments += "-ini:Game:[/Script/EngineSettings.GeneralProjectSettings]:ProjectVersion=$($env:HUMALIS_VERSION)" }
  & (Join-Path $Racine 'Engine\\Build\\BatchFiles\\RunUAT.bat') @arguments @EnPlus
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

function Windows {
  if (-not (Module-Installe 'Win64')) { Refuser "Unreal Engine n'a pas le module Windows installé." }
  Empaqueter 'Win64' @()
  Write-Output "Windows : $(Join-Path $Ici 'Empaquetage\\Windows')"
}

function Linux {
  if (-not $env:LINUX_MULTIARCH_ROOT) { Refuser "Le jeu Linux s'empaquette depuis Windows avec la chaîne de compilation croisée d'Epic : LINUX_MULTIARCH_ROOT." }
  if (-not (Module-Installe 'Linux')) { Refuser "Unreal Engine n'a pas le module Linux installé." }
  Empaqueter 'Linux' @()
  Write-Output "Linux : $(Join-Path $Ici 'Empaquetage\\Linux')"
}

function Android {
  if (-not (Module-Installe 'Android')) { Refuser "Unreal Engine n'a pas le module Android installé (Epic Games Launcher : Options > Plateformes cibles > Android)." }
  if (-not $env:ANDROID_HOME) { Refuser "L'empaquetage Android demande le SDK d'Android : ANDROID_HOME." }
  if (-not ($env:NDKROOT -or $env:ANDROID_NDK_ROOT)) { Refuser "L'empaquetage Android demande le NDK d'Android : NDKROOT (ou ANDROID_NDK_ROOT)." }
  Empaqueter 'Android' @('-cookflavor=ASTC')
  Write-Output "Android : $(Join-Path $Ici 'Empaquetage\\Android_ASTC')"
}

switch ($Plateforme) {
  'windows' { Windows }
  'linux' { Linux }
  'android' { Android }
  'macos' { Refuser "L'application Mac s'empaquette sur un Mac : sh publier.sh macos." }
  'ios' { Refuser "L'application iOS s'empaquette sur un Mac, avec Xcode : sh publier.sh ios." }
  'tout' {
    $fait = $false
    if (Module-Installe 'Win64') { Windows; $fait = $true }
    if ($env:LINUX_MULTIARCH_ROOT -and (Module-Installe 'Linux')) { Linux; $fait = $true }
    if ((Module-Installe 'Android') -and $env:ANDROID_HOME) { Android; $fait = $true }
    if (-not $fait) { Refuser "Aucune plateforme ne s'empaquette sur cette machine (voir les modules de plateforme d'Unreal)." }
  }
}
`;
}

/** La partie du LISEZMOI sur l'empaquetage. */
export function lisezmoiPublier(nomProjet: string): string {
  return `
## Empaqueter et publier

\`sh publier.sh macos\` (sur un Mac) empaquette le jeu en application autonome, \`Empaquetage/Mac/${nomProjet}.app\`, par
\`RunUAT BuildCookRun\` d'Unreal Engine ${VERSION_UNREAL} ; \`sh publier.sh ios\`, \`android\`, \`linux\` et \`.\\publier.ps1 windows\`
font de même pour les autres plateformes, et refusent clairement celle dont Unreal n'a pas le module installé (Epic Games
Launcher : Bibliothèque > Unreal Engine > Options > Plateformes cibles) ou que la machine ne peut pas construire.

- \`HUMALIS_CONFIGURATION\` : \`Shipping\` (par défaut) ou \`Development\` (journaux et console gardés). En \`Shipping\`, un jeu
  à plusieurs dont le serveur est en \`http://\` est refusé : recompilez avec \`--serveur https://…\`.
- \`HUMALIS_VERSION\` : la version du jeu ; son identifiant (\`org.exemple.jeu\`) se donne à la compilation
  (\`--identifiant\`), dans \`Config/DefaultEngine.ini\` (macOS, iOS, Android).
- Mac : \`HUMALIS_SIGNATURE="Developer ID Application: …"\` signe l'application ; \`HUMALIS_ASC_CLE\`, \`HUMALIS_ASC_CLE_ID\`
  et \`HUMALIS_ASC_EMETTEUR\` (la clé d'App Store Connect) la notarisent. Sans elles, la signature est ad hoc.
- iOS : \`HUMALIS_EQUIPE\` (l'équipe Apple Developer). Android : \`ANDROID_HOME\` et \`NDKROOT\`.
- Les icônes viennent du logo du bloc \`site\` (un PNG carré) : \`Build/Mac\`, \`Build/Windows\`, \`Build/IOS\`, \`Build/Android\`.

Aucun certificat, aucune équipe ni aucun mot de passe n'est écrit dans le projet : tout passe par ces variables.
`;
}
