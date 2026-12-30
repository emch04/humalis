/**
 * Publier une application Apple, en une commande : publier.sh, écrit dans le projet produit.
 *   sh publier.sh ipa      → build/ipa/<nom>.ipa : l'iPhone et l'iPad, pour l'App Store et TestFlight
 *   sh publier.sh envoyer  → la même archive, envoyée sur App Store Connect (TestFlight)
 *   sh publier.sh pkg      → build/pkg/<nom>.pkg : l'installateur Mac (signé, et notarisé si la clé est donnée)
 *
 * La version vient de l'environnement (HUMALIS_VERSION, HUMALIS_NUMERO), comme les secrets : la clé d'App Store
 * Connect (HUMALIS_ASC_CLE, HUMALIS_ASC_CLE_ID, HUMALIS_ASC_EMETTEUR) et le certificat d'installateur Mac
 * (HUMALIS_SIGNATURE_INSTALLEUR). Rien de secret n'est écrit dans le projet.
 */

import { LISTE_MAC } from './mises-a-jour.js';
import { fichierMac } from './xcode.js';

const xmlPlist = (t: string) =>
  t
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** Les réglages d'export d'Xcode (xcodebuild -exportArchive -exportOptionsPlist). */
export function reglagesExport(methode: 'app-store-connect' | 'developer-id', equipe: string | undefined, destination: 'export' | 'upload' = 'export'): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key>
    <string>${methode}</string>
    <key>destination</key>
    <string>${destination}</string>
    <key>signingStyle</key>
    <string>automatic</string>${equipe ? `
    <key>teamID</key>
    <string>${xmlPlist(equipe)}</string>` : ''}${methode === 'app-store-connect' ? `
    <key>uploadSymbols</key>
    <true/>
    <key>manageAppVersionAndBuildNumber</key>
    <false/>` : ''}
</dict>
</plist>
`;
}

const shGuillemets = (t: string) => t.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/[\\"$`]/g, '\\$&');
const shCommentaire = (t: string) => t.replace(/[\x00-\x1f\x7f]/g, ' ');

/** publier.sh : archive, export, installateur Mac, notarisation. */
export function scriptPublier(nom: string, misesAJour?: string, nomAffiche: string = nom): string {
  // Entre guillemets du script : rien n'y est exécuté.
  const nomSh = shGuillemets(nom);
  const nomCom = shCommentaire(nom);
  const mac = shGuillemets(fichierMac(nomAffiche.replace(/[\x00-\x1f\x7f]/g, ' ')));
  return `#!/bin/sh
# Produit par Humalis : publier l'application (voir LISEZMOI.md, « Signer et publier »).
#   sh publier.sh ipa       l'iPhone et l'iPad : build/ipa/${nomCom}.ipa
#   sh publier.sh envoyer   la même archive, envoyée sur App Store Connect (TestFlight)
#   sh publier.sh pkg       l'installateur Mac : build/pkg/${nomCom}.pkg${misesAJour ? `
#   sh publier.sh maj       la nouvelle version pour les Mac déjà installés : build/mises-a-jour/` : ''}
#
# HUMALIS_VERSION=1.2.0 HUMALIS_NUMERO=12   la version et son numéro (sinon ceux du projet)
# HUMALIS_ASC_CLE=AuthKey_ABC.p8 HUMALIS_ASC_CLE_ID=ABC HUMALIS_ASC_EMETTEUR=…
#                           la clé d'App Store Connect : signe sans compte dans Xcode, envoie, notarise
# HUMALIS_SIGNATURE_INSTALLEUR="Developer ID Installer: …"
#                           le certificat de l'installateur Mac ; sans lui, le .pkg n'est pas signé${misesAJour ? `
# HUMALIS_CLE_MISES_A_JOUR=/chemin/mises-a-jour.cle
#                           la clé privée des mises à jour (« humalis signer cles-application »)
# HUMALIS_PROGRESSIF=7        la nouvelle version arrive peu à peu, en 7 jours (de 1 à 60) ; sans lui, chez tout le monde
# HUMALIS_URGENTE=oui         une correction urgente : chez tout le monde, sans attendre` : ''}
set -eu
cd "$(dirname "$0")"
mode="\${1:-}"

reglages=""
[ -n "\${HUMALIS_VERSION:-}" ] && reglages="$reglages MARKETING_VERSION=$HUMALIS_VERSION"
[ -n "\${HUMALIS_NUMERO:-}" ] && reglages="$reglages CURRENT_PROJECT_VERSION=$HUMALIS_NUMERO"
cle=""
if [ -n "\${HUMALIS_ASC_CLE:-}" ]; then
  cle="-authenticationKeyPath $HUMALIS_ASC_CLE -authenticationKeyID \${HUMALIS_ASC_CLE_ID:?HUMALIS_ASC_CLE_ID manque} -authenticationKeyIssuerID \${HUMALIS_ASC_EMETTEUR:?HUMALIS_ASC_EMETTEUR manque}"
fi

archiver() {
  # $1 : iOS ou macOS
  rm -rf "build/${nomSh}-$1.xcarchive"
  # shellcheck disable=SC2086
  xcodebuild -project "${nomSh}.xcodeproj" -scheme "${nomSh}" -configuration Release -destination "generic/platform=$1" \\
    -archivePath "build/${nomSh}-$1.xcarchive" -derivedDataPath build/derive -allowProvisioningUpdates $cle $reglages archive
}

exporter() {
  # $1 : l'archive ; $2 : les réglages ; $3 : le dossier
  rm -rf "$3"
  # shellcheck disable=SC2086
  xcodebuild -exportArchive -archivePath "$1" -exportOptionsPlist "$2" -exportPath "$3" -allowProvisioningUpdates $cle
}

distribution() {
  echo "" >&2
  echo "L'archive est faite (build/${nomSh}-iOS.xcarchive), mais l'App Store demande un certificat « Apple Distribution »." >&2
  echo "Deux façons de l'avoir : donner le rôle Admin à la clé d'App Store Connect (Apple gère alors le certificat)," >&2
  echo "ou créer le certificat « Apple Distribution » (developer.apple.com, Certificates) et l'ajouter au trousseau." >&2
}

case "$mode" in
  ipa)
    archiver iOS
    exporter "build/${nomSh}-iOS.xcarchive" publier/ipa.plist build/ipa || { distribution; exit 1; }
    echo "IPA : build/ipa/${nomSh}.ipa (à envoyer avec « sh publier.sh envoyer », ou avec Transporter)."
    ;;
  envoyer)
    [ -n "$cle" ] || { echo "L'envoi demande la clé d'App Store Connect : HUMALIS_ASC_CLE, HUMALIS_ASC_CLE_ID et HUMALIS_ASC_EMETTEUR." >&2; exit 2; }
    archiver iOS
    exporter "build/${nomSh}-iOS.xcarchive" publier/envoyer.plist build/envoi || { distribution; exit 1; }
    echo "Envoyé sur App Store Connect : la version apparaît dans TestFlight après son traitement par Apple."
    ;;
  pkg)
    archiver macOS
    if [ -n "\${HUMALIS_SIGNATURE_INSTALLEUR:-}" ]; then
      # Hors du Mac App Store : l'application est signée « Developer ID », puis l'installateur, puis notarisé.
      exporter "build/${nomSh}-macOS.xcarchive" publier/mac.plist build/mac
      application="build/mac/${mac}"
    else
      # Sans certificat d'installateur : l'application de l'archive, signée par l'équipe, pour ses propres Mac.
      application="build/${nomSh}-macOS.xcarchive/Products/Applications/${mac}"
    fi
    mkdir -p build/pkg
    rm -f "build/pkg/${nomSh}.pkg"
    if [ -n "\${HUMALIS_SIGNATURE_INSTALLEUR:-}" ]; then
      productbuild --component "$application" /Applications --sign "$HUMALIS_SIGNATURE_INSTALLEUR" "build/pkg/${nomSh}.pkg"
      if [ -n "$cle" ]; then
        xcrun notarytool submit "build/pkg/${nomSh}.pkg" --key "$HUMALIS_ASC_CLE" --key-id "$HUMALIS_ASC_CLE_ID" --issuer "$HUMALIS_ASC_EMETTEUR" --wait
        xcrun stapler staple "build/pkg/${nomSh}.pkg"
      else
        echo "Sans la clé d'App Store Connect, l'installateur n'est pas notarisé : un autre Mac l'ouvrira avec un avertissement." >&2
      fi
    else
      productbuild --component "$application" /Applications "build/pkg/${nomSh}.pkg"
      echo "Installateur non signé (HUMALIS_SIGNATURE_INSTALLEUR manque) : pour vos propres Mac seulement." >&2
    fi
    echo "PKG : build/pkg/${nomSh}.pkg"
    ;;
${misesAJour ? miseAJourMac(nomSh, misesAJour, mac) : ''}  *)
    echo "Utilisation : sh publier.sh ipa | envoyer | pkg${misesAJour ? ' | maj' : ''}" >&2
    exit 2
    ;;
esac
`;
}

/** « sh publier.sh maj » : l'archive .zip signée et la liste des versions, à déposer à l'adresse de « mises a jour depuis ». */
function miseAJourMac(nom: string, adresse: string, mac: string): string {
  const depuis = `'${adresse.replace(/[\x00-\x1f\x7f]/g, '').replaceAll("'", "'\\''")}'`;
  return `  maj)
    [ -f "\${HUMALIS_CLE_MISES_A_JOUR:-}" ] || { echo "HUMALIS_CLE_MISES_A_JOUR manque : le fichier mises-a-jour.cle (« humalis signer cles-application »)." >&2; exit 2; }
    arrivee=""
    if [ -n "\${HUMALIS_PROGRESSIF:-}" ]; then
      case "$HUMALIS_PROGRESSIF" in ''|*[!0-9]*) jours=0 ;; *) jours="$HUMALIS_PROGRESSIF" ;; esac
      [ "$jours" -ge 1 ] && [ "$jours" -le 60 ] || { echo "HUMALIS_PROGRESSIF est un nombre de jours, de 1 à 60." >&2; exit 2; }
      # Sparkle partage les Mac en sept groupes : un groupe de plus à chaque intervalle, en secondes.
      arrivee="--phased-rollout-interval $((jours * 86400 / 7))"
    fi
    archiver macOS
    if [ -n "$cle" ]; then
      exporter "build/${nom}-macOS.xcarchive" publier/mac.plist build/mac
      application="build/mac/${mac}"
      ditto -c -k --sequesterRsrc --keepParent "$application" build/a-notariser.zip
      xcrun notarytool submit build/a-notariser.zip --key "$HUMALIS_ASC_CLE" --key-id "$HUMALIS_ASC_CLE_ID" --issuer "$HUMALIS_ASC_EMETTEUR" --wait
      xcrun stapler staple "$application"
      rm -f build/a-notariser.zip
    else
      application="build/${nom}-macOS.xcarchive/Products/Applications/${mac}"
      echo "Sans la clé d'App Store Connect, l'application n'est pas notarisée : pour vos propres Mac seulement." >&2
    fi
    version="$(plutil -extract CFBundleShortVersionString raw "$application/Contents/Info.plist")"
    numero="$(plutil -extract CFBundleVersion raw "$application/Contents/Info.plist")"
    dossier=build/mises-a-jour
    mkdir -p "$dossier"
    # Un Mac installé compare les numéros : le même numéro ne serait jamais proposé.
    if [ -f "$dossier/${LISTE_MAC}" ] && grep -q "<sparkle:version>$numero</sparkle:version>" "$dossier/${LISTE_MAC}"; then
      echo "Le numéro $numero est déjà publié : donnez-en un plus grand (HUMALIS_NUMERO, ou « numero » dans le programme)." >&2
      exit 2
    fi
    ditto -c -k --sequesterRsrc --keepParent "$application" "$dossier/${nom}-$version-$numero.zip"
    # La liste d'avant : la remettre en ligne arrête l'arrivée d'une version qui pose un problème.
    if [ -f "$dossier/${LISTE_MAC}" ]; then mkdir -p build/liste-precedente; cp "$dossier/${LISTE_MAC}" build/liste-precedente/; fi
    set -- --ed-key-file "$HUMALIS_CLE_MISES_A_JOUR"
    [ "\${HUMALIS_URGENTE:-}" = "oui" ] && set -- "$@" --critical-update-version ""
    # shellcheck disable=SC2086
    build/derive/SourcePackages/artifacts/sparkle/Sparkle/bin/generate_appcast "$@" $arrivee --download-url-prefix ${depuis} -o "$dossier/${LISTE_MAC}" "$dossier"
    echo "Mise à jour $version ($numero) prête : déposez le contenu de $dossier à" ${depuis}
    ;;
`;
}
