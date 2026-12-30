import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { executerKotlinJvm, outilsJvm } from '../aide-kotlin-jvm.js';

const SOURCE = `variable recu = "" avec partagee

quand on partage vers l'application :
    changer recu par partage.fichier

page "discussion" :
    variable saisie = ""
    variable piece = rien
    variable joint = rien
    champ "Message"
    fichier "Joindre" dans joint accepte images
    quand l'utilisateur colle un fichier dans "Message" dans piece :
        changer recu par piece.nom
`;

function compilerPour(cible: 'android' | 'apple') {
  const { application, diagnostics } = compiler(SOURCE, 'coffre-notes.humalis');
  const erreurs = diagnostics.filter((d) => d.gravite === 'erreur');
  if (!application || erreurs.length > 0) {
    throw new Error(`Compilation échouée : ${erreurs.map((e) => e.message).join(' ; ')}`);
  }
  return pourLaCible(application, cible);
}

function trouverFichier(fichiers: Map<string, string | Uint8Array>, suffixe: string): string {
  const cle = [...fichiers.keys()].find((k) => k.endsWith(suffixe));
  if (!cle) throw new Error(`Fichier produit introuvable : ${suffixe}`);
  const v = fichiers.get(cle)!;
  if (typeof v !== 'string') throw new Error(`Fichier binaire inattendu : ${cle}`);
  return v;
}

const jvm = outilsJvm();

describe('C12 — Exfiltration de fichiers internes via collage et partage sur Android et Apple', () => {
  it('Android : recevoir() (Collage et ChoixFichier) contrôle l’URI avant contentResolver', () => {
    const app = compilerPour('android');
    const { fichiers } = genererProjetAndroid(app, {
      nom: 'coffre-notes',
      source: 'coffre-notes.humalis',
      identifiant: 'local.humalis.coffrenotes',
    } as never);
    const fichiersKt = trouverFichier(fichiers, 'Fichiers.kt');
    const debutRecevoir = fichiersKt.indexOf('private fun recevoir(');
    const finRecevoir = fichiersKt.indexOf('internal fun copierFichierColle(');
    expect(debutRecevoir).toBeGreaterThan(0);
    const corpsRecevoir = fichiersKt.slice(debutRecevoir, finRecevoir);
    const idxControle = corpsRecevoir.indexOf('adresseExterneSure(');
    const idxResolver = corpsRecevoir.indexOf('contentResolver');
    expect(idxControle).toBeGreaterThan(0);
    expect(idxControle).toBeLessThan(idxResolver);
  });

  it.skipIf('raison' in jvm)('Android (JVM) : adresseRecueSure bloque les autorités internes encodées en %XX et les fournisseurs introuvables', () => {
    if ('raison' in jvm) return;
    const app = compilerPour('android');
    const { fichiers } = genererProjetAndroid(app, {
      nom: 'coffre-notes',
      source: 'coffre-notes.humalis',
      identifiant: 'local.humalis.coffrenotes',
    } as never);

    const formesKt = trouverFichier(fichiers, 'Formes.kt');
    const fnAdresseSure = formesKt.slice(
      formesKt.indexOf('fun adresseRecueSure('),
      formesKt.indexOf('fun copierRecu('),
    );

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c12-kt-'));
    try {
      const bouchons = `
import java.io.File

class ProviderInfo(val packageName: String)
class PackageManager(private val propre: String) {
    fun resolveContentProvider(autorite: String, flags: Int): ProviderInfo? = when (autorite) {
        propre + ".fichiers" -> ProviderInfo(propre)
        "com.android.providers.media.documents" -> ProviderInfo("com.android.providers.media.module")
        else -> null
    }
}
class Context(val packageName: String) {
    val packageManager = PackageManager(packageName)
}
class Uri private constructor(private val brute: String) {
    val scheme: String? get() = brute.substringBefore(':', "").takeIf { brute.contains(':') }
    val encodedAuthority: String? get() {
        val apres = brute.substringAfter("://", "")
        if (apres.isEmpty()) return null
        return apres.substringBefore('/').substringBefore('?').substringBefore('#')
    }
    val authority: String? get() = encodedAuthority?.let { java.net.URLDecoder.decode(it.replace("+", "%2B"), "UTF-8") }
    companion object { fun parse(s: String) = Uri(s) }
}
`;
      const essaiKt = `
${bouchons}
${fnAdresseSure}

fun main() {
    val ctx = Context("local.humalis.coffrenotes")
    val casFile = adresseRecueSure(ctx, Uri.parse("file:///data/user/0/local.humalis.coffrenotes/shared_prefs/humalis.coffre.xml"))
    val casInterne = adresseRecueSure(ctx, Uri.parse("content://local.humalis.coffrenotes.fichiers/humalis/secret.csv"))
    val casInterneEncode = adresseRecueSure(ctx, Uri.parse("content://local.humalis.coffrenotes.%66ichiers/humalis/secret.csv"))
    val casMultiUserInterne = adresseRecueSure(ctx, Uri.parse("content://0@local.humalis.coffrenotes.fichiers/humalis/secret.csv"))
    // Un fournisseur que le système ne montre pas (Android 11) est celui d’une autre application ; un nom de l’application, jamais.
    val casInvisible = adresseRecueSure(ctx, Uri.parse("content://com.autre.nuage.documents/document/1"))
    val casInconnu = adresseRecueSure(ctx, Uri.parse("content://local.humalis.coffrenotes.fantome/secret"))
    val casExterne = adresseRecueSure(ctx, Uri.parse("content://com.android.providers.media.documents/document/image%3A42"))

    println("RESULTAT|" + listOf(casFile, casInterne, casInterneEncode, casMultiUserInterne, casInconnu, casInvisible, casExterne).joinToString("|"))
}
`;
      writeFileSync(join(dir, 'Essai.kt'), essaiKt);
      const sortie = executerKotlinJvm(jvm, dir, ['Essai.kt'], 'EssaiKt').trim();
      expect(sortie).toBe('RESULTAT|false|false|false|false|false|true|true');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('Apple : refuse le collage et le partage de fichiers internes (même derrière un lien symbolique) et ne renvoie jamais url.path brut en cas d’échec', () => {
    const app = compilerPour('apple');
    const { fichiers } = genererProjetApple(app, {
      nom: 'coffre-notes',
      source: 'coffre-notes.humalis',
      identifiant: 'local.humalis.coffrenotes',
      equipe: 'TEAM123456',
    } as never);

    const collageSwift = trouverFichier(fichiers, 'Humalis/Collage.swift');
    const systemeSwift = trouverFichier(fichiers, 'Humalis/Systeme.swift');
    const controleurPartage = trouverFichier(fichiers, 'ControleurPartage.swift');

    // 1. ControleurPartage.copier ne doit jamais rendre url.path brut si la copie échoue ou est refusée.
    const blocCopier = controleurPartage.slice(controleurPartage.indexOf('private func copier(_ url: URL) -> String'));
    expect(blocCopier).not.toContain('? copie.path : url.path');
    expect(blocCopier).not.toContain('else { return url.path }');

    // 2. Collage.swift doit contrôler la source via fichierExterneSurHumalis avant copyItem.
    expect(collageSwift).toContain('fichierExterneSurHumalis(');

    // 3. Compilation et exécution réelle avec swiftc sur macOS de fichierExterneSurHumalis.
    const idxDebutGarde = systemeSwift.indexOf('func fichierExterneSurHumalis(');
    expect(idxDebutGarde).toBeGreaterThan(0);
    const idxFinGarde = systemeSwift.indexOf('// FIN_GARDE_FICHIER_EXTERNE', idxDebutGarde);
    expect(idxFinGarde).toBeGreaterThan(idxDebutGarde);
    const codeGardeSwift = systemeSwift.slice(idxDebutGarde, idxFinGarde);

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c12-swift-'));
    try {
      const dossierInterne = join(dir, 'interne-support');
      const dossierPassage = join(dir, 'passage');
      const dossierGroupe = join(dir, 'groupe');
      const dossierUtilisateur = join(dir, 'externe-utilisateur');
      mkdirSync(dossierInterne, { recursive: true });
      mkdirSync(dossierPassage, { recursive: true });
      mkdirSync(dossierGroupe, { recursive: true });
      mkdirSync(dossierUtilisateur, { recursive: true });

      const secretInterne = join(dossierInterne, 'jeton-local.json');
      const secretGroupe = join(dossierGroupe, 'partage.json');
      const photoExterne = join(dossierUtilisateur, 'photo.png');
      const lienPiege = join(dossierUtilisateur, 'fausse-photo.png');
      writeFileSync(secretInterne, '{"secret":"confidentiel"}');
      writeFileSync(secretGroupe, '{"groupe":"prive"}');
      writeFileSync(photoExterne, 'PNG');
      symlinkSync(secretInterne, lienPiege);

      const progSwift = `
import Foundation

enum DossierDePassage {
    static var url = URL(fileURLWithPath: ${JSON.stringify(dossierPassage)}, isDirectory: true)
    static var ouvert: URL { url }
}

${codeGardeSwift}

let interdits = [
    URL(fileURLWithPath: ${JSON.stringify(dossierInterne)}, isDirectory: true),
    URL(fileURLWithPath: ${JSON.stringify(dossierPassage)}, isDirectory: true),
    URL(fileURLWithPath: ${JSON.stringify(dossierGroupe)}, isDirectory: true),
]

let directInterne = fichierExterneSurHumalis(URL(fileURLWithPath: ${JSON.stringify(secretInterne)}), interditsSupplementaires: interdits) != nil
let viaLienSymbolique = fichierExterneSurHumalis(URL(fileURLWithPath: ${JSON.stringify(lienPiege)}), interditsSupplementaires: interdits) != nil
let dansGroupe = fichierExterneSurHumalis(URL(fileURLWithPath: ${JSON.stringify(secretGroupe)}), interditsSupplementaires: interdits) != nil
let dossier = fichierExterneSurHumalis(URL(fileURLWithPath: ${JSON.stringify(dossierUtilisateur)}), interditsSupplementaires: interdits) != nil
let externeOk = fichierExterneSurHumalis(URL(fileURLWithPath: ${JSON.stringify(photoExterne)}), interditsSupplementaires: interdits) != nil

print("SWIFT|\\(directInterne)|\\(viaLienSymbolique)|\\(dansGroupe)|\\(dossier)|\\(externeOk)")
`;
      const srcPath = join(dir, 'main.swift');
      const binPath = join(dir, 'essai');
      writeFileSync(srcPath, progSwift);
      execFileSync('swiftc', [srcPath, '-o', binPath]);
      const sortie = execFileSync(binPath, [], { encoding: 'utf8' }).trim();
      expect(sortie).toBe('SWIFT|false|false|false|false|true');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
