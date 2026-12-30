import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { executerKotlinJvm, outilsJvm } from '../aide-kotlin-jvm.js';

const SOURCE = `serveur "api" :
    donnee commande :
        montant : nombre

page "accueil" :
    variable site = "https://exemple.fr"
    si utilisateur est connecte :
        lien "Visiter" vers site
    vue web "https://documentation.exemple.fr" avec description "Documentation"
`;

function trouverContenant(fichiers: Map<string, string | Uint8Array>, motif: string): string {
  for (const v of fichiers.values()) {
    if (typeof v === 'string' && v.includes(motif)) return v;
  }
  throw new Error(`Fichier produit contenant « ${motif} » introuvable`);
}

const jvm = outilsJvm();

describe('C14 — Validation des adresses de paiement, liens externes et navigations VueWeb sur Apple et Android', () => {
  it('Apple (exécution Swift) : bloque les contournements d’hôte/userinfo dans payerOuEchouer, filtre ouvrirExterne (mailto:?attach=, userinfo, bidi) et verrouille VueWeb en https', () => {
    const { application, diagnostics } = compiler(SOURCE, 'boutique.humalis');
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(pourLaCible(application!, 'apple'), {
      nom: 'boutique',
      source: 'boutique.humalis',
    } as never);

    const systeme = trouverContenant(fichiers, 'func ouvrirExterne(');
    const serveur = trouverContenant(fichiers, 'func payerOuEchouer(');
    const vueWeb = trouverContenant(fichiers, 'struct VueWebHumalis: View');

    // 1. Exécution Swift réelle des validateurs d'adresse de paiement et d'adresse externe.
    const aPaiement = serveur.includes('func adressePaiementSureHumalis(');
    const codePaiement = aPaiement
      ? serveur.slice(serveur.indexOf('func adressePaiementSureHumalis('), serveur.indexOf('// FIN_ADRESSE_PAIEMENT_SURE'))
      : 'func adressePaiementSureHumalis(_ url: String) -> Bool { url.hasPrefix("https://") || url.hasPrefix("http://localhost") }';

    const aExterne = systeme.includes('func adresseExterneSureHumalis(');
    const codeExterne = aExterne
      ? systeme.slice(systeme.indexOf('func adresseExterneSureHumalis('), systeme.indexOf('// FIN_ADRESSE_EXTERNE_SURE'))
      : `func adresseExterneSureHumalis(_ complete: String) -> URL? {
    guard let url = URL(string: complete), ["http", "https", "mailto", "tel"].contains(url.scheme?.lowercased() ?? "") else { return nil }
    return url
}`;

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c14-swift-'));
    try {
      const mainSwift = `
import Foundation

${codePaiement}
${codeExterne}

let paiements = [
    ("https://checkout.stripe.com/c/pay/cs_test_123", true),
    ("http://localhost:3000/paiement", true),
    ("http://localhost.attaquant.test/payer", false),
    ("http://localhost@attaquant.test/payer", false),
    ("https://banque.fr@attaquant.test/payer", false),
    ("https://", false),
]

let externes = [
    ("https://exemple.fr/aide", true),
    ("mailto:contact@exemple.fr?subject=Bonjour&body=Merci", true),
    ("tel:+33123456789", true),
    ("https://banque.fr@attaquant.test/connexion", false),
    ("mailto:contact@exemple.fr?attach=/chemin/secret/cle", false),
    ("mailto:contact@exemple.fr?attachment=/etc/passwd", false),
    ("tel:+33123456789?inject=1", false),
    ("https://exemple.fr/\\u{202E}fdp.exe", false),
]

var erreurs: [String] = []
for (u, attendu) in paiements {
    if adressePaiementSureHumalis(u) != attendu { erreurs.append("PAIEMENT:\\(u)") }
}
for (u, attendu) in externes {
    if (adresseExterneSureHumalis(u) != nil) != attendu { erreurs.append("EXTERNE:\\(u)") }
}
print(erreurs.isEmpty ? "OK" : erreurs.joined(separator: "|"))
`;
      const srcPath = join(dir, 'main.swift');
      const binPath = join(dir, 'essai');
      writeFileSync(srcPath, mainSwift);
      execFileSync('swiftc', [srcPath, '-o', binPath]);
      const sortie = execFileSync(binPath, [], { encoding: 'utf8' }).trim();
      expect(sortie).toBe('OK');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(vueWeb).toContain('decidePolicyFor navigationAction: WKNavigationAction');
  });

  it.skipIf('raison' in jvm)('Android (exécution JVM) : bloque les contournements 10.0.2.2/userinfo dans payerOuEchouer, filtre ouvrirExterne et verrouille VueWeb en https', () => {
    if ('raison' in jvm) return;
    const { application, diagnostics } = compiler(SOURCE, 'boutique.humalis');
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetAndroid(pourLaCible(application!, 'android'), {
      nom: 'boutique',
      source: 'boutique.humalis',
      identifiant: 'local.humalis.boutique',
    } as never);

    const biblio = trouverContenant(fichiers, 'fun ouvrirExterne(');
    const serveur = trouverContenant(fichiers, 'suspend fun payerOuEchouer(');
    const vueWeb = trouverContenant(fichiers, 'fun VueWebHumalis(');

    // 1. Exécution Kotlin JVM réelle des validateurs d'adresse de paiement et d'adresse externe.
    const aPaiement = serveur.includes('internal fun adressePaiementSureHumalis(');
    const codePaiement = aPaiement
      ? serveur.slice(serveur.indexOf('internal fun adressePaiementSureHumalis('), serveur.indexOf('// FIN_ADRESSE_PAIEMENT_SURE'))
      : 'internal fun adressePaiementSureHumalis(url: String): Boolean = url.startsWith("https://") || url.startsWith("http://10.0.2.2")';

    const aExterne = biblio.includes('internal fun adresseExterneSureHumalis(');
    const codeExterne = aExterne
      ? biblio.slice(biblio.indexOf('internal fun adresseExterneSureHumalis('), biblio.indexOf('// FIN_ADRESSE_EXTERNE_SURE'))
      : 'internal fun adresseExterneSureHumalis(propre: String): String? = if (Regex("^(https?:|mailto:|tel:)", RegexOption.IGNORE_CASE).containsMatchIn(propre)) propre else null';

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c14-kt-'));
    try {
      const essaiKt = `
${codePaiement}
${codeExterne}

fun main() {
    val paiements = listOf(
        "https://checkout.stripe.com/c/pay/cs_test_123" to true,
        "http://10.0.2.2:3000/paiement" to true,
        "http://localhost:3000/paiement" to true,
        "http://10.0.2.2.attaquant.test/payer" to false,
        "http://10.0.2.2@attaquant.test/payer" to false,
        "https://banque.fr@attaquant.test/payer" to false,
        "https://banque.fr\\\\@attaquant.test/payer" to false,
        "https://mon_relais.exemple.fr/payer?x=a|b" to true,
        "https://" to false,
    )
    val externes = listOf(
        "https://exemple.fr/aide" to true,
        "mailto:contact@exemple.fr?subject=Bonjour&body=Merci" to true,
        "tel:+33123456789" to true,
        "https://mon_site.exemple.fr/a" to true,
        "https://été.fr/" to true,
        "https://exemple.fr:8443/?q=a|b{c}" to true,
        "https:exemple.fr" to false,
        "https://:80/" to false,
        "https://exemple.fr\\\\@attaquant.test/" to false,
        "intent://exemple.fr#Intent;end" to false,
        "https://banque.fr@attaquant.test/connexion" to false,
        "mailto:contact@exemple.fr?attach=/sdcard/Download/secret.pdf" to false,
        "tel:+33123456789?inject=1" to false,
        "https://exemple.fr/\\u202efdp.apk" to false,
    )
    val erreurs = mutableListOf<String>()
    for ((u, attendu) in paiements) {
        if (adressePaiementSureHumalis(u) != attendu) erreurs += "PAIEMENT:" + u
    }
    for ((u, attendu) in externes) {
        if ((adresseExterneSureHumalis(u) != null) != attendu) erreurs += "EXTERNE:" + u
    }
    println(if (erreurs.isEmpty()) "OK" else erreurs.joinToString("|"))
}
`;
      writeFileSync(join(dir, 'Essai.kt'), essaiKt);
      const sortie = executerKotlinJvm(jvm, dir, ['Essai.kt'], 'EssaiKt').trim();
      expect(sortie).toBe('OK');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(vueWeb).toContain('override fun shouldOverrideUrlLoading(');
  });
});
