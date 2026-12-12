/**
 * L'exportation d'un jeu Godot (cible Godot, étape G9) : `export_presets.cfg`, les préréglages que l'éditeur de Godot
 * montre dans Projet > Exporter (bureau macOS, Windows et Linux, web, Android, iOS), et deux scripts qui les exportent en
 * ligne de commande, comme les autres cibles publient leurs applications : `publier.sh` (macOS, Linux) et `publier.ps1`
 * (Windows).
 *
 * Les préréglages ne portent que ce qui compte pour le jeu ; Godot donne leur valeur par défaut aux autres réglages
 * (et les écrit tous quand on enregistre le préréglage dans l'éditeur). Rien de secret n'y est écrit : les clés de
 * signature Android, le certificat Mac et la clé d'App Store Connect viennent de l'environnement au moment de publier.
 *
 * Le web s'exporte sans fils d'exécution (le moteur de Humalis en GDScript n'en a pas besoin : ses tâches sont des
 * coroutines) : le jeu se sert chez n'importe quel hébergeur, sans les en-têtes d'isolement que demandent les fils.
 */
import { identifiantDe } from '../android/projet.js';
import { chaineGd } from './gdscript.js';
import type { IconesGodot } from './icones.js';

export interface OptionsExport {
  /** Le nom du projet (celui du fichier Humalis, sans « .humalis ») : le nom des fichiers exportés. */
  nom: string;
  /** Le nom du jeu, tel que la fenêtre et les magasins le montrent. */
  titre: string;
  /** « --identifiant » : l'identifiant inversé du jeu (org.exemple.jeu) ; local.humalis.<nom> sans lui. */
  identifiant?: string;
  /** « --equipe » : l'équipe Apple Developer (10 caractères), que l'exportation iOS demande. */
  equipe?: string;
  /** Le jeu parle à un serveur (les salons du multijoueur) : Android demande la permission d'Internet. */
  internet?: boolean;
  /** Les icônes tirées du logo du bloc « site » : les lignes de chaque préréglage. Sans elles, l'icône du projet. */
  icones?: IconesGodot['presets'];
}

/** Les plateformes, dans l'ordre des préréglages : le nom donné à publier.sh, le préréglage, le fichier produit. */
export const PLATEFORMES_GODOT = [
  { cle: 'macos', preset: 'macOS', plateforme: 'macOS', fichier: (nom: string) => `exports/macos/${nom}.zip` },
  { cle: 'windows', preset: 'Windows', plateforme: 'Windows Desktop', fichier: (nom: string) => `exports/windows/${nom}.exe` },
  { cle: 'linux', preset: 'Linux', plateforme: 'Linux', fichier: (nom: string) => `exports/linux/${nom}.x86_64` },
  { cle: 'web', preset: 'Web', plateforme: 'Web', fichier: () => 'exports/web/index.html' },
  { cle: 'android', preset: 'Android', plateforme: 'Android', fichier: (nom: string) => `exports/android/${nom}.apk` },
  { cle: 'ios', preset: 'iOS', plateforme: 'iOS', fichier: (nom: string) => `exports/ios/${nom}.ipa` },
  // L'AAB que demande le Play Store : la construction Gradle de Godot, seulement par « sh publier.sh play ».
  { cle: 'play', preset: 'Play Store', plateforme: 'Android', fichier: (nom: string) => `exports/play/${nom}.aab` },
] as const;

/** Un nom de fichier sûr partout (minuscules, chiffres, tirets) : celui des fichiers exportés. */
export function nomDeFichierExporte(nom: string): string {
  const propre = nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return propre || 'jeu';
}

/** Une chaîne entre guillemets, comme Godot l'écrit dans ses fichiers de réglages. */
function chaine(texte: string): string {
  return chaineGd(texte);
}

/** L'identifiant Apple : lettres, chiffres, tirets et points (le tiret bas d'un identifiant Android devient un tiret). */
export function identifiantApple(identifiant: string): string {
  return identifiant.replace(/_/g, '-');
}

/** `export_presets.cfg` : un préréglage par plateforme. */
export function presetsExport(options: OptionsExport): string {
  const fichier = nomDeFichierExporte(options.nom);
  const identifiantAndroid = identifiantDe(options.nom, options.identifiant);
  const apple = identifiantApple(identifiantAndroid);
  // Les fichiers que le jeu lit lui-même (FileAccess) et que Godot n'exporte pas seuls : terrains, cartes navigables,
  // placements des textures des modèles.
  const inclus = '*.hterr, *.hnav, modeles/placements.json';
  const exclus = [
    'exports/*', 'android/*', 'publier.sh', 'publier.ps1', 'LISEZMOI.md',
    '*.humalis', 'override.cfg', '.env', '.env.*', '*.env',
    '*.pem', '*.key', '*.p8', '*.p12', '*.pfx', '*.keystore', '*.jks', '*.mobileprovision',
    'package.json', 'package-lock.json', 'tsconfig.json', 'firebase*.json',
    'google-services.json', 'GoogleService-Info.plist',
    '*?ecret*.json', '*?ecrets.*', '?ecrets/*', '*credential*', '*service-account*',
    // Le mot entier, jamais un morceau de mot : obstacles.json, articles.json ou monkey.json restent dans le jeu.
    ...['token', 'tokens', 'jeton', 'jetons', 'cle', 'cles', 'key', 'keys', 'apikey', 'apikeys', 'auth'].flatMap((mot) =>
      [`*/${mot}.json`, `*/${mot}-*.json`, `*/${mot}_*.json`, `*-${mot}.json`, `*_${mot}.json`, `*-${mot}-*.json`, `*_${mot}_*.json`]),
  ].join(', ');
  const icones = options.icones;
  // Android : les mêmes réglages pour l'APK et pour l'AAB du Play Store.
  const android = (gradle: boolean) => [
    ...(gradle
      ? [
          '; La construction Gradle de Godot (le modèle installé dans android/build par publier.sh play), au format AAB.',
          'gradle_build/use_gradle_build=true',
          'gradle_build/export_format=1',
        ]
      : ['gradle_build/use_gradle_build=false']),
    'architectures/armeabi-v7a=false',
    'architectures/arm64-v8a=true',
    'architectures/x86=false',
    'architectures/x86_64=true',
    `package/unique_name=${chaine(identifiantAndroid)}`,
    `package/name=${chaine(options.titre)}`,
    'package/signed=true',
    '; Le numéro de version (HUMALIS_NUMERO au moment de publier) ; la version vient du projet (HUMALIS_VERSION).',
    'version/code=1',
    'version/name=""',
    '; Les clés de signature viennent de l\'environnement : GODOT_ANDROID_KEYSTORE_RELEASE_PATH, _USER et _PASSWORD.',
    'keystore/release=""',
    'keystore/release_user=""',
    'keystore/release_password=""',
    `permissions/internet=${options.internet ? 'true' : 'false'}`,
    ...(icones ? ['; Les icônes tirées du logo du bloc « site » (192 points, et l\'icône adaptative de 432).', ...icones.android] : []),
  ];
  const reglages: Record<(typeof PLATEFORMES_GODOT)[number]['cle'], string[]> = {
    macos: [
      '; Universel : Mac à puce Apple et Mac Intel (les modèles officiels de Godot sont universels).',
      'binary_format/architecture="universal"',
      `application/bundle_identifier=${chaine(apple)}`,
      'application/app_category="Games"',
      '; Signature ad hoc à l\'exportation ; publier.sh signe avec votre certificat (HUMALIS_SIGNATURE) et notarise.',
      'codesign/codesign=1',
      'notarization/notarization=0',
      ...(icones ? ['; L\'icône tirée du logo du bloc « site », de 16 à 1024 points.', ...icones.macos] : []),
    ],
    windows: [
      'binary_format/architecture="x86_64"',
      '; Un seul fichier .exe (les données du jeu sont dedans).',
      'binary_format/embed_pck=true',
      '; L\'icône et les informations du .exe (nom, version) : Godot les pose lui-même dans le .exe.',
      'application/modify_resources=true',
      ...(icones ? icones.windows : []),
      'codesign/enable=false',
    ],
    linux: [
      'binary_format/architecture="x86_64"',
      'binary_format/embed_pck=true',
    ],
    web: [
      '; Sans fils d\'exécution : le jeu se sert chez n\'importe quel hébergeur, sans en-têtes d\'isolement.',
      'variant/extensions_support=false',
      'variant/thread_support=false',
      'vram_texture_compression/for_desktop=true',
      'vram_texture_compression/for_mobile=true',
      'html/focus_canvas_on_start=true',
      'progressive_web_app/enabled=false',
    ],
    android: android(false),
    ios: [
      ...(options.equipe ? [] : ['; L\'équipe Apple Developer manque : recompilez avec --equipe ABCDE12345.']),
      `application/app_store_team_id=${chaine(options.equipe ?? '')}`,
      `application/bundle_identifier=${chaine(apple)}`,
      '; iOS 15 au moins : le plus ancien que les Xcode récents construisent encore.',
      'application/min_ios_version="15.0"',
      '; App Store (0) pour la version publiée, développement (1) pour les essais sur vos appareils.',
      'application/export_method_release=0',
      'application/export_method_debug=1',
      'application/export_project_only=false',
      ...(icones ? ['; L\'icône tirée du logo du bloc « site » (opaque) ; Godot en tire les autres tailles.', ...icones.ios] : []),
    ],
    play: android(true),
  };
  const lignes = [
    '; Produit par Humalis : les préréglages d\'exportation du jeu, un par plateforme (Projet > Exporter dans l\'éditeur).',
    '; « sh publier.sh <plateforme> » (ou « publier.ps1 <plateforme> » sous Windows) les exporte en ligne de commande ;',
    '; il faut les modèles d\'exportation de Godot (Éditeur > Gérer les modèles d\'exportation). Voir LISEZMOI.md.',
  ];
  PLATEFORMES_GODOT.forEach((p, i) => {
    lignes.push(
      '',
      `[preset.${i}]`,
      '',
      `name=${chaine(p.preset)}`,
      `platform=${chaine(p.plateforme)}`,
      'runnable=true',
      'dedicated_server=false',
      'custom_features=""',
      'export_filter="all_resources"',
      `include_filter=${chaine(inclus)}`,
      `exclude_filter=${chaine(exclus)}`,
      `export_path=${chaine(p.fichier(fichier))}`,
      '',
      `[preset.${i}.options]`,
      '',
      ...reglages[p.cle],
    );
  });
  return lignes.join('\n') + '\n';
}

/** publier.sh : exporte le jeu pour une plateforme (ou toutes), avec Godot en ligne de commande. */
export function scriptPublierGodot(nom: string): string {
  const fichier = nomDeFichierExporte(nom);
  return `#!/bin/sh
# Produit par Humalis : exporter le jeu avec Godot, en ligne de commande (voir LISEZMOI.md, « Exporter et publier »).
#   sh publier.sh macos      exports/macos/${fichier}.zip : l'application Mac (universelle)
#   sh publier.sh windows    exports/windows/${fichier}.exe
#   sh publier.sh linux      exports/linux/${fichier}.x86_64
#   sh publier.sh web        exports/web/index.html : à déposer chez un hébergeur (aucun en-tête particulier)
#   sh publier.sh android    exports/android/${fichier}.apk
#   sh publier.sh play       exports/play/${fichier}.aab : l'AAB du Play Store (la construction Gradle de Godot)
#   sh publier.sh ios        exports/ios/${fichier}.ipa (sur un Mac avec Xcode ; le projet est compilé avec --equipe)
#   sh publier.sh tout       toutes celles qui se font sur cette machine
#
# GODOT=/chemin/vers/godot          l'exécutable de Godot ${'4.6'} ou plus récent (sinon « godot » du PATH, puis l'application)
# HUMALIS_VERSION=1.2.0             la version du jeu ; HUMALIS_NUMERO=12 : son numéro (Android)
# HUMALIS_DEBOGAGE=1                une construction de débogage (la console, HUMALIS_SERVEUR lu au lancement)
# Mac : HUMALIS_SIGNATURE="Developer ID Application: …" signe l'application ; avec HUMALIS_ASC_CLE=AuthKey_ABC.p8,
#   HUMALIS_ASC_CLE_ID et HUMALIS_ASC_EMETTEUR (la clé d'App Store Connect), elle est aussi notarisée.
# Android : GODOT_ANDROID_KEYSTORE_RELEASE_PATH, GODOT_ANDROID_KEYSTORE_RELEASE_USER et
#   GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD signent la version publiée ; sans elles, l'APK de débogage est produit.
#   L'AAB (play) demande ces clés (votre clé d'envoi du Play Store), le SDK Android et un JDK 17 dans les réglages
#   de Godot ; GRADLE_USER_HOME choisit où Gradle range ses fichiers.
set -eu
cd "$(dirname "$0")"
mode="\${1:-}"

godot="\${GODOT:-}"
if [ -z "$godot" ]; then
  if command -v godot >/dev/null 2>&1; then godot="godot"
  elif [ -x "/Applications/Godot.app/Contents/MacOS/Godot" ]; then godot="/Applications/Godot.app/Contents/MacOS/Godot"
  else
    echo "Godot est introuvable : installez Godot 4.6 ou plus récent (godotengine.org), ou donnez son chemin dans GODOT." >&2
    exit 2
  fi
fi

# La version : le projet la lit dans override.cfg (Godot le lit par-dessus project.godot), retiré après l'export.
# Le numéro (Android) : une copie des préréglages est modifiée, puis remise.
nettoyer() {
  rm -f override.cfg
  [ -f export_presets.cfg.humalis ] && mv export_presets.cfg.humalis export_presets.cfg
  return 0
}
trap nettoyer EXIT
if [ -n "\${HUMALIS_VERSION:-}" ]; then
  if [ "$(printf '%s' "$HUMALIS_VERSION" | wc -l | tr -d ' ')" != "0" ] || ! printf '%s\\n' "$HUMALIS_VERSION" | grep -Eq '^[0-9A-Za-z][0-9A-Za-z._+-]{0,63}$'; then
    echo "HUMALIS_VERSION invalide (« $HUMALIS_VERSION ») : utilisez un numéro de version simple (chiffres, lettres, points, tirets, par exemple 1.2.0)." >&2
    exit 2
  fi
  printf '[application]\\n\\nconfig/version="%s"\\n' "$HUMALIS_VERSION" > override.cfg
fi
if [ -n "\${HUMALIS_NUMERO:-}" ]; then
  if [ "$(printf '%s' "$HUMALIS_NUMERO" | wc -l | tr -d ' ')" != "0" ] || ! printf '%s\\n' "$HUMALIS_NUMERO" | grep -Eq '^[1-9][0-9]{0,9}$' || [ "$HUMALIS_NUMERO" -gt 2100000000 ]; then
    echo "HUMALIS_NUMERO invalide (« $HUMALIS_NUMERO ») : utilisez un entier positif entre 1 et 2100000000." >&2
    exit 2
  fi
  cp export_presets.cfg export_presets.cfg.humalis
  sed "s/^version\\/code=.*/version\\/code=$HUMALIS_NUMERO/" export_presets.cfg.humalis > export_presets.cfg
fi

genre="--export-release"
[ -n "\${HUMALIS_DEBOGAGE:-}" ] && genre="--export-debug"
# Un jeu publié ne parle à son serveur que par une adresse chiffrée : http:// (localhost compris) ne sert qu'aux essais.
if [ "$genre" = "--export-release" ] && [ -f humalis_salons.gd ] && grep -Eiq '^const SERVEUR.*"(http|ws)://' humalis_salons.gd; then
  echo "Le jeu n'est pas publié : l'adresse de son serveur, en tête de humalis_salons.gd, n'est pas chiffrée (http://). Recompilez avec --serveur https://… ; pour un essai, HUMALIS_DEBOGAGE=1 l'accepte." >&2
  exit 2
fi

# Les fichiers du jeu (images, sons, modèles) sont importés une fois avant d'exporter.
importer() {
  "$godot" --headless --path . --import
}

exporter() {
  # $1 : le préréglage ; $2 : le fichier ; $3 : le genre d'export (facultatif)
  mkdir -p "$(dirname "$2")"
  "$godot" --headless --path . "\${3:-$genre}" "$1" "$2"
  [ -e "$2" ] || { echo "Godot n'a pas produit $2 : voir ses messages ci-dessus (les modèles d'exportation de Godot sont-ils installés ?)." >&2; exit 1; }
  echo "$1 : $2"
}

mac() {
  exporter macOS "exports/macos/${fichier}.zip"
  [ -n "\${HUMALIS_SIGNATURE:-}" ] || { echo "Signature ad hoc (HUMALIS_SIGNATURE manque) : un autre Mac ouvrira le jeu avec un avertissement." >&2; return 0; }
  command -v codesign >/dev/null 2>&1 || { echo "La signature avec votre certificat se fait sur un Mac (codesign)." >&2; exit 2; }
  rm -rf exports/macos/app && mkdir -p exports/macos/app
  ditto -x -k "exports/macos/${fichier}.zip" exports/macos/app
  application="$(find exports/macos/app -maxdepth 1 -name '*.app' | head -n 1)"
  codesign --force --deep --options runtime --timestamp --sign "$HUMALIS_SIGNATURE" "$application"
  rm -f "exports/macos/${fichier}.zip"
  ditto -c -k --keepParent "$application" "exports/macos/${fichier}.zip"
  if [ -n "\${HUMALIS_ASC_CLE:-}" ]; then
    xcrun notarytool submit "exports/macos/${fichier}.zip" --key "$HUMALIS_ASC_CLE" --key-id "\${HUMALIS_ASC_CLE_ID:?HUMALIS_ASC_CLE_ID manque}" --issuer "\${HUMALIS_ASC_EMETTEUR:?HUMALIS_ASC_EMETTEUR manque}" --wait
    xcrun stapler staple "$application"
    rm -f "exports/macos/${fichier}.zip"
    ditto -c -k --keepParent "$application" "exports/macos/${fichier}.zip"
    echo "Notarisé : exports/macos/${fichier}.zip"
  else
    echo "Signé, mais pas notarisé (HUMALIS_ASC_CLE manque) : un autre Mac l'ouvrira avec un avertissement." >&2
  fi
  rm -rf exports/macos/app
}

android() {
  if [ -n "\${GODOT_ANDROID_KEYSTORE_RELEASE_PATH:-}" ] || [ -n "\${HUMALIS_DEBOGAGE:-}" ]; then
    exporter Android "exports/android/${fichier}.apk"
  else
    echo "Pas de clé de signature (GODOT_ANDROID_KEYSTORE_RELEASE_PATH) : l'APK de débogage est produit, à essayer sur vos appareils." >&2
    exporter Android "exports/android/${fichier}.apk" --export-debug
  fi
}

# L'AAB du Play Store : la construction Gradle de Godot, dont le modèle s'installe dans android/build la première fois.
play() {
  if [ -z "\${GODOT_ANDROID_KEYSTORE_RELEASE_PATH:-}" ] && [ -z "\${HUMALIS_DEBOGAGE:-}" ]; then
    echo "Le Play Store n'accepte qu'un AAB signé : donnez votre clé d'envoi dans GODOT_ANDROID_KEYSTORE_RELEASE_PATH, GODOT_ANDROID_KEYSTORE_RELEASE_USER et GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD (HUMALIS_DEBOGAGE=1 donne un AAB de débogage, pour essayer)." >&2
    echo "Pour créer la clé d'envoi, rangée hors du projet : keytool -genkeypair -v -keystore ~/cles/envoi.keystore -alias envoi -keyalg RSA -keysize 2048 -validity 10000" >&2
    exit 2
  fi
  importer
  modele=""
  [ -f android/build/build.gradle ] || modele="--install-android-build-template"
  mkdir -p exports/play
  "$godot" --headless --path . $modele "$genre" "Play Store" "exports/play/${fichier}.aab"
  [ -e "exports/play/${fichier}.aab" ] || { echo "Godot n'a pas produit exports/play/${fichier}.aab : voir ses messages ci-dessus (le SDK Android et le JDK sont-ils dans les réglages de Godot ?)." >&2; exit 1; }
  echo "Play Store : exports/play/${fichier}.aab"
}

ios() {
  grep -q '^application/app_store_team_id=""' export_presets.cfg && { echo "L'exportation iOS demande l'équipe Apple Developer : recompilez avec --equipe ABCDE12345." >&2; exit 2; }
  exporter iOS "exports/ios/${fichier}.ipa"
}

case "$mode" in
  macos) importer; mac ;;
  windows) importer; exporter Windows "exports/windows/${fichier}.exe" ;;
  linux) importer; exporter Linux "exports/linux/${fichier}.x86_64" ;;
  web) importer; exporter Web exports/web/index.html ;;
  android) importer; android ;;
  play) play ;;
  ios) importer; ios ;;
  tout)
    importer
    exporter Windows "exports/windows/${fichier}.exe"
    exporter Linux "exports/linux/${fichier}.x86_64"
    exporter Web exports/web/index.html
    [ "$(uname -s)" = "Darwin" ] && mac
    android
    if [ "$(uname -s)" = "Darwin" ] && ! grep -q '^application/app_store_team_id=""' export_presets.cfg; then ios; fi
    ;;
  *)
    echo "Utilisation : sh publier.sh macos | windows | linux | web | android | play | ios | tout" >&2
    exit 2
    ;;
esac
`;
}

/** publier.ps1 : le même script pour Windows (PowerShell). */
export function scriptPublierGodotWindows(nom: string): string {
  const fichier = nomDeFichierExporte(nom);
  return `# Produit par Humalis : exporter le jeu avec Godot, en ligne de commande, sous Windows (voir LISEZMOI.md).
#   .\\publier.ps1 windows    exports\\windows\\${fichier}.exe
#   .\\publier.ps1 linux      exports\\linux\\${fichier}.x86_64
#   .\\publier.ps1 web        exports\\web\\index.html
#   .\\publier.ps1 android    exports\\android\\${fichier}.apk
#   .\\publier.ps1 play       exports\\play\\${fichier}.aab : l'AAB du Play Store (la construction Gradle de Godot)
#   .\\publier.ps1 macos      exports\\macos\\${fichier}.zip (signature ad hoc ; la signature et la notarisation se font sur un Mac)
#   .\\publier.ps1 tout       toutes les plateformes ci-dessus
#
# $env:GODOT : l'exécutable de Godot 4.6 ou plus récent (sinon « godot » du PATH).
# $env:HUMALIS_VERSION, $env:HUMALIS_NUMERO, $env:HUMALIS_DEBOGAGE, et les clés Android comme pour publier.sh.
param([Parameter(Mandatory = $true)][ValidateSet('windows', 'linux', 'web', 'android', 'play', 'macos', 'tout')][string]$Plateforme)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$godot = $env:GODOT
if (-not $godot) {
  $trouve = Get-Command godot -ErrorAction SilentlyContinue
  if (-not $trouve) { Write-Error "Godot est introuvable : installez Godot 4.6 ou plus récent (godotengine.org), ou donnez son chemin dans GODOT."; exit 2 }
  $godot = $trouve.Source
}

# Godot lit ses réglages en UTF-8 sans marque d'ordre des octets (celle qu'ajoute Set-Content de Windows PowerShell 5).
function Ecrire([string]$chemin, [string]$texte) {
  [System.IO.File]::WriteAllText((Join-Path $PSScriptRoot $chemin), $texte, (New-Object System.Text.UTF8Encoding $false))
}

$genre = if ($env:HUMALIS_DEBOGAGE) { '--export-debug' } else { '--export-release' }
# Un jeu publié ne parle à son serveur que par une adresse chiffrée : http:// (localhost compris) ne sert qu'aux essais.
if ($genre -eq '--export-release' -and (Test-Path 'humalis_salons.gd') -and (Select-String -Quiet -Path 'humalis_salons.gd' -Pattern '^const SERVEUR.*"(http|ws)://')) {
  [Console]::Error.WriteLine("Le jeu n'est pas publié : l'adresse de son serveur, en tête de humalis_salons.gd, n'est pas chiffrée (http://). Recompilez avec --serveur https://… ; pour un essai, HUMALIS_DEBOGAGE=1 l'accepte.")
  exit 2
}
$presets = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'export_presets.cfg'))

function Exporter([string]$preset, [string]$sortie, [string]$g = $genre) {
  New-Item -ItemType Directory -Force -Path (Split-Path $sortie) | Out-Null
  & $godot --headless --path . $g $preset $sortie
  if (-not (Test-Path $sortie)) { Write-Error "Godot n'a pas produit $sortie : voir ses messages ci-dessus (les modèles d'exportation de Godot sont-ils installés ?)."; exit 1 }
  Write-Output "$preset : $sortie"
}

function Android {
  if ($env:GODOT_ANDROID_KEYSTORE_RELEASE_PATH -or $env:HUMALIS_DEBOGAGE) { Exporter 'Android' 'exports/android/${fichier}.apk' }
  else {
    Write-Warning "Pas de clé de signature (GODOT_ANDROID_KEYSTORE_RELEASE_PATH) : l'APK de débogage est produit."
    Exporter 'Android' 'exports/android/${fichier}.apk' '--export-debug'
  }
}

# L'AAB du Play Store : signé par la clé d'envoi (refusé sans elle), par la construction Gradle de Godot.
function Play {
  if (-not $env:GODOT_ANDROID_KEYSTORE_RELEASE_PATH -and -not $env:HUMALIS_DEBOGAGE) {
    Write-Error "Le Play Store n'accepte qu'un AAB signé : donnez votre clé d'envoi dans GODOT_ANDROID_KEYSTORE_RELEASE_PATH, _USER et _PASSWORD (HUMALIS_DEBOGAGE=1 donne un AAB de débogage). Pour la créer, hors du projet : keytool -genkeypair -v -keystore $HOME\\cles\\envoi.keystore -alias envoi -keyalg RSA -keysize 2048 -validity 10000"
    exit 2
  }
  New-Item -ItemType Directory -Force -Path 'exports/play' | Out-Null
  if (Test-Path 'android/build/build.gradle') { & $godot --headless --path . $genre 'Play Store' 'exports/play/${fichier}.aab' }
  else { & $godot --headless --path . --install-android-build-template $genre 'Play Store' 'exports/play/${fichier}.aab' }
  if (-not (Test-Path 'exports/play/${fichier}.aab')) { Write-Error "Godot n'a pas produit exports/play/${fichier}.aab : voir ses messages ci-dessus (le SDK Android et le JDK sont-ils dans les réglages de Godot ?)."; exit 1 }
  Write-Output "Play Store : exports/play/${fichier}.aab"
}

try {
  if ($env:HUMALIS_VERSION) {
    if ($env:HUMALIS_VERSION -notmatch '^[0-9A-Za-z][0-9A-Za-z._+-]{0,63}\\z') {
      Write-Error "HUMALIS_VERSION invalide : utilisez un numéro de version simple (chiffres, lettres, points, tirets, par exemple 1.2.0)."
      exit 2
    }
    Ecrire 'override.cfg' "[application]\`n\`nconfig/version=\`"$($env:HUMALIS_VERSION)\`"\`n"
  }
  if ($env:HUMALIS_NUMERO) {
    if ($env:HUMALIS_NUMERO -notmatch '^[1-9][0-9]{0,9}\\z' -or [long]$env:HUMALIS_NUMERO -gt 2100000000) {
      Write-Error "HUMALIS_NUMERO invalide : utilisez un entier positif entre 1 et 2100000000."
      exit 2
    }
    Ecrire 'export_presets.cfg' ($presets -replace '(?m)^version/code=.*$', "version/code=$($env:HUMALIS_NUMERO)")
  }
  & $godot --headless --path . --import
  switch ($Plateforme) {
    'windows' { Exporter 'Windows' 'exports/windows/${fichier}.exe' }
    'linux' { Exporter 'Linux' 'exports/linux/${fichier}.x86_64' }
    'web' { Exporter 'Web' 'exports/web/index.html' }
    'android' { Android }
    'play' { Play }
    'macos' { Exporter 'macOS' 'exports/macos/${fichier}.zip' }
    'tout' {
      Exporter 'Windows' 'exports/windows/${fichier}.exe'
      Exporter 'Linux' 'exports/linux/${fichier}.x86_64'
      Exporter 'Web' 'exports/web/index.html'
      Exporter 'macOS' 'exports/macos/${fichier}.zip'
      Android
    }
  }
} finally {
  Remove-Item -Force -ErrorAction SilentlyContinue override.cfg
  if ($env:HUMALIS_NUMERO) { Ecrire 'export_presets.cfg' $presets }
}
`;
}
