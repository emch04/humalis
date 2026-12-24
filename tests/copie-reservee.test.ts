import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift } from './aide-serveur-natif.js';

/**
 * Une clé copiée partait vers les autres appareils de la personne, dans l'historique du presse-papiers, et s'affichait en clair dans la
 * bulle d'Android. Ce qui est secret se copie à part ; un lien ordinaire se copie comme toujours, et se colle encore plus tard.
 */
const { application, diagnostics } = compiler(programme(
  'langues : francais, anglais', '', 'source "s" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', 'variable cle = "" avec partagee et memorisee en secret', 'variable lien_public = "https://exemple.fr" avec partagee', '',
  'page "accueil" :', '>titre "A"', '>champ mot de passe "Secret"',
  '>bouton "Un"', '>quand l\'utilisateur clique sur "Un" :', '>>copier cle avec message "Copié" en anglais "Copied"',
  '>bouton "Deux"', '>quand l\'utilisateur clique sur "Deux" :', '>>copier lien_public avec message "Copié" en anglais "Copied"',
  '>bouton "Trois"', '>quand l\'utilisateur clique sur "Trois" :', '>>copier champ "Secret"',
  '>si utilisateur est connecte :', '>>texte cle'));
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const lire = (f: Map<string, unknown>, fin: string) => String([...f].find(([n]) => n.endsWith(fin))![1]);

describe('« copier … »', () => {
  it('compile', () => { expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} ${d.message}`)).toEqual([]); });
  it('le secret est marqué, le lien non, et c’est la valeur qui se copie, jamais le message traduit', () => {
    const [swift, kotlin, cs] = [lire(genererProjetApple(application!, options).fichiers, 'PageAccueil.swift'), lire(genererProjetAndroid(application!, options).fichiers as never, 'PageAccueil.kt'), lire(genererProjetWindows(application!, options).fichiers as never, 'PageAccueil.cs')];
    expect(swift.match(/copier\(.*secret: true\)/g)).toHaveLength(2);
    expect(swift).toMatch(/copier\(Partage\.commun\.lienPublic, message: [^\n]*(?<!secret: true)\)\n/);
    expect(kotlin.match(/copier\(.*secret = true\)/g)).toHaveLength(2);
    expect(kotlin).toMatch(/copier\(texte\(Partage\.lienPublic\), t\(mapOf\("fr" to "Copié", "en" to "Copied"\)\)\)/);
    expect(cs.match(/Messages\.Copier\(.*secret: true\)/g)).toHaveLength(2);
  });
  it('Android et Windows posent la marque que le système lit', () => {
    expect(lire(genererProjetAndroid(application!, options).fichiers as never, 'Interface.kt')).toMatch(/if \(secret \|\| ValeursReservees\.contient\(texte\)\) copie\.description\.extras = [^\n]*IS_SENSITIVE/);
    const systeme = lire(genererProjetWindows(application!, options).fichiers as never, 'Systeme.cs');
    for (const format of ['ExcludeClipboardContentFromMonitorProcessing', 'CanIncludeInClipboardHistory', 'CanUploadToCloudClipboard']) expect(systeme).toContain(`copie.SetData("${format}"`);
  });
  it.skipIf(!avecSwift)('Mac : une valeur reçue d’une réponse réservée se reconnaît seule ; la copie ordinaire reste ordinaire (exécuté, presse-papiers à part)', () => {
    const f = genererProjetApple(application!, options).fichiers, d = mkdtempSync(join(tmpdir(), 'humalis-copie-'));
    try {
      const systeme = lire(f, 'Systeme.swift'), debut = systeme.indexOf("/** Les textes venus d'une réponse que le serveur réserve"), fin = systeme.indexOf('\n}\n', systeme.indexOf('@MainActor func copier(')) + 3;
      // Jamais le vrai presse-papiers de la personne qui lance l'essai.
      writeFileSync(join(d, 'Copier.swift'), `import AppKit\nnonisolated(unsafe) let aPart = NSPasteboard(name: .init("humalis-essai-copie"))\n${systeme.slice(debut, fin).replaceAll('NSPasteboard.general', 'aPart').replace('.seconds(120)', '.seconds(1)')}`);
      expect(systeme.slice(debut, fin)).toContain('NSPasteboard.general');
      writeFileSync(join(d, 'Autour.swift'), 'enum ValeurHumalis { case texte(String), fiche([String: ValeurHumalis]), liste([ValeurHumalis]), rien }\nenum Genre { case reussite }\n@MainActor final class Messages { static let commun = Messages(); func afficher(_ t: String, _ g: Genre) {} }\n');
      writeFileSync(join(d, 'main.swift'), `import AppKit
func dire(_ q: String) { print("§\\(q) : \\(aPart.string(forType: .string) ?? "vide")\\(aPart.types?.contains(.init("org.nspasteboard.ConcealedType")) == true ? ", à ne pas garder" : "")") }
copier("https://exemple.fr", message: nil); dire("lien")
try? await Task.sleep(for: .milliseconds(1500)); dire("lien, plus tard")
ValeursReservees.noter(.fiche(["cle": .texte("sk-abcdef-123456"), "nom": .texte("court")]))
copier("sk-abcdef-123456", message: nil); dire("clé")
copier("export CLE=sk-abcdef-123456", message: nil); dire("clé dans une phrase")
try? await Task.sleep(for: .milliseconds(1500)); dire("clé, plus tard")
copier("sk-abcdef-123456", message: nil); copier("autre chose", message: nil); try? await Task.sleep(for: .milliseconds(1500)); dire("remplacée entre-temps")
ValeursReservees.oublier(); copier("court", message: nil); dire("ordinaire")
copier("tapé", message: nil, secret: true); dire("mot de passe tapé")
aPart.releaseGlobally()
`);
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), join(d, 'Copier.swift'), join(d, 'Autour.swift'), join(d, 'main.swift')], { encoding: 'utf8', timeout: 120_000 });
      expect(c.status, c.stderr.slice(0, 900)).toBe(0);
      expect(spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 30_000 }).stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))).toEqual([
        'lien : https://exemple.fr', 'lien, plus tard : https://exemple.fr', 'clé : sk-abcdef-123456, à ne pas garder', 'clé dans une phrase : export CLE=sk-abcdef-123456, à ne pas garder', 'clé, plus tard : vide',
        'remplacée entre-temps : autre chose', 'ordinaire : court', 'mot de passe tapé : tapé, à ne pas garder',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 200_000);
});
