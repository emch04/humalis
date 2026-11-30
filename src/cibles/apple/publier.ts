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
    <string>${equipe}</string>` : ''}${methode === 'app-store-connect' ? `
    <key>uploadSymbols</key>
    <true/>
    <key>manageAppVersionAndBuildNumber</key>
    <false/>` : ''}
</dict>
</plist>
`;
}

/** publier.sh : archive, export, installateur Mac, notarisation. */
export function scriptPublier(nom: string): string {
  return `#!/bin/sh
# Produit par Humalis : publier l'application (voir LISEZMOI.md, « Signer et publier »).
#   sh publier.sh ipa       l'iPhone et l'iPad : build/ipa/${nom}.ipa
#   sh publier.sh envoyer   la même archive, envoyée sur App Store Connect (TestFlight)
#   sh publier.sh pkg       l'installateur Mac : build/pkg/${nom}.pkg
#
# HUMALIS_VERSION=1.2.0 HUMALIS_NUMERO=12   la version et son numéro (sinon ceux du projet)
# HUMALIS_ASC_CLE=AuthKey_ABC.p8 HUMALIS_ASC_CLE_ID=ABC HUMALIS_ASC_EMETTEUR=…
#                           la clé d'App Store Connect : signe sans compte dans Xcode, envoie, notarise
# HUMALIS_SIGNATURE_INSTALLEUR="Developer ID Installer: …"
#                           le certificat de l'installateur Mac ; sans lui, le .pkg n'est pas signé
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
  rm -rf "build/${nom}-$1.xcarchive"
  # shellcheck disable=SC2086
  xcodebuild -project "${nom}.xcodeproj" -scheme "${nom}" -configuration Release -destination "generic/platform=$1" \\
    -archivePath "build/${nom}-$1.xcarchive" -derivedDataPath build/derive -allowProvisioningUpdates $cle $reglages archive
}

exporter() {
  # $1 : l'archive ; $2 : les réglages ; $3 : le dossier
  rm -rf "$3"
  # shellcheck disable=SC2086
  xcodebuild -exportArchive -archivePath "$1" -exportOptionsPlist "$2" -exportPath "$3" -allowProvisioningUpdates $cle
}

distribution() {
  echo "" >&2
  echo "L'archive est faite (build/${nom}-iOS.xcarchive), mais l'App Store demande un certificat « Apple Distribution »." >&2
  echo "Deux façons de l'avoir : donner le rôle Admin à la clé d'App Store Connect (Apple gère alors le certificat)," >&2
  echo "ou créer le certificat « Apple Distribution » (developer.apple.com, Certificates) et l'ajouter au trousseau." >&2
}

case "$mode" in
  ipa)
    archiver iOS
    exporter "build/${nom}-iOS.xcarchive" publier/ipa.plist build/ipa || { distribution; exit 1; }
    echo "IPA : build/ipa/${nom}.ipa (à envoyer avec « sh publier.sh envoyer », ou avec Transporter)."
    ;;
  envoyer)
    [ -n "$cle" ] || { echo "L'envoi demande la clé d'App Store Connect : HUMALIS_ASC_CLE, HUMALIS_ASC_CLE_ID et HUMALIS_ASC_EMETTEUR." >&2; exit 2; }
    archiver iOS
    exporter "build/${nom}-iOS.xcarchive" publier/envoyer.plist build/envoi || { distribution; exit 1; }
    echo "Envoyé sur App Store Connect : la version apparaît dans TestFlight après son traitement par Apple."
    ;;
  pkg)
    archiver macOS
    if [ -n "\${HUMALIS_SIGNATURE_INSTALLEUR:-}" ]; then
      # Hors du Mac App Store : l'application est signée « Developer ID », puis l'installateur, puis notarisé.
      exporter "build/${nom}-macOS.xcarchive" publier/mac.plist build/mac
      application="build/mac/${nom}.app"
    else
      # Sans certificat d'installateur : l'application de l'archive, signée par l'équipe, pour ses propres Mac.
      application="build/${nom}-macOS.xcarchive/Products/Applications/${nom}.app"
    fi
    mkdir -p build/pkg
    rm -f "build/pkg/${nom}.pkg"
    if [ -n "\${HUMALIS_SIGNATURE_INSTALLEUR:-}" ]; then
      productbuild --component "$application" /Applications --sign "$HUMALIS_SIGNATURE_INSTALLEUR" "build/pkg/${nom}.pkg"
      if [ -n "$cle" ]; then
        xcrun notarytool submit "build/pkg/${nom}.pkg" --key "$HUMALIS_ASC_CLE" --key-id "$HUMALIS_ASC_CLE_ID" --issuer "$HUMALIS_ASC_EMETTEUR" --wait
        xcrun stapler staple "build/pkg/${nom}.pkg"
      else
        echo "Sans la clé d'App Store Connect, l'installateur n'est pas notarisé : un autre Mac l'ouvrira avec un avertissement." >&2
      fi
    else
      productbuild --component "$application" /Applications "build/pkg/${nom}.pkg"
      echo "Installateur non signé (HUMALIS_SIGNATURE_INSTALLEUR manque) : pour vos propres Mac seulement." >&2
    fi
    echo "PKG : build/pkg/${nom}.pkg"
    ;;
  *)
    echo "Utilisation : sh publier.sh ipa | envoyer | pkg" >&2
    exit 2
    ;;
esac
`;
}
