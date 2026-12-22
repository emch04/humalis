/**
 * « mises a jour depuis "https://…" » sur Mac : Sparkle, le cadre de mise à jour habituel des applications distribuées hors du
 * Mac App Store. Sur iPhone et iPad, et dans une version du Mac App Store, c'est le magasin qui met à jour.
 *
 * Rien n'est vérifié ici : Sparkle refuse une version dont la signature Ed25519 ne répond pas à la clé publique du projet, une
 * liste de versions non signée, et une version qui n'est pas plus récente.
 */
import type { PaquetSwift } from './xcode.js';

export const PAQUET_SPARKLE: PaquetSwift = { adresse: 'https://github.com/sparkle-project/Sparkle', version: '2.11.0', produit: 'Sparkle', exacte: true, macSeulement: true };

export interface MisesAJourMac {
  /** L'adresse du dossier publié, avec « / » à la fin. */
  adresse: string;
  /** La clé publique Ed25519, en base64. */
  cle: string;
}

/** La liste des versions du Mac, dans le dossier publié. */
export const LISTE_MAC = 'mac.xml';

const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Les réglages de Sparkle, ajoutés à Info.plist : sans effet sur iPhone et iPad. */
export function reglagesMisesAJour(m: MisesAJourMac): string {
  return `
	<key>SUFeedURL</key>
	<string>${xml(m.adresse + LISTE_MAC)}</string>
	<key>SUPublicEDKey</key>
	<string>${xml(m.cle)}</string>
	<key>SURequireSignedFeed</key>
	<true/>
	<key>SUVerifyUpdateBeforeExtraction</key>
	<true/>
	<key>SUEnableAutomaticChecks</key>
	<true/>
	<key>SUAutomaticallyUpdate</key>
	<true/>
	<key>SUEnableInstallerLauncherService</key>
	<true/>`;
}

/** Les droits du Mac : dans le bac à sable, l'application parle à l'installateur de Sparkle par ces deux noms seulement. */
export const DROITS_MISES_A_JOUR = `
	<key>com.apple.security.temporary-exception.mach-lookup.global-name</key>
	<array>
		<string>$(PRODUCT_BUNDLE_IDENTIFIER)-spks</string>
		<string>$(PRODUCT_BUNDLE_IDENTIFIER)-spki</string>
	</array>`;

export const MISES_A_JOUR_SWIFT = `// Produit par Humalis : « mises a jour depuis », les nouvelles versions de l'application Mac (Sparkle).
#if os(macOS)
import Sparkle
import SwiftUI

/// La nouvelle version est cherchée au lancement, téléchargée en arrière-plan, puis installée à la fermeture.
@MainActor enum MisesAJourHumalis {
    private static let controleur = SPUStandardUpdaterController(startingUpdater: true, updaterDelegate: nil, userDriverDelegate: nil)

    static func demarrer() {
        // Une construction d'essai (Xcode) n'est pas installée : elle ne se remplace pas elle-même.
        #if !DEBUG
        controleur.updater.checkForUpdatesInBackground()
        #endif
    }

    static func chercher() { controleur.checkForUpdates(nil) }
}
#endif
`;
