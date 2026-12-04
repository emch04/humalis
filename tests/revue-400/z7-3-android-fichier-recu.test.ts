// R400-Z7-3 — Sur Android, « quand on ouvre un fichier » et « quand on partage vers l'application » lisaient l'adresse
// reçue d'une autre application sans regarder ce qu'elle désigne. Une adresse « file:// » vers un fichier privé de
// l'application elle-même (ses variables gardées, sa base, ses fichiers partagés), ou « content:// » vers son propre
// fournisseur de fichiers, lui faisait lire son propre fichier et le remettre au programme : affiché à l'écran, ou
// copié et prêt à partir vers le serveur. N'importe quelle application installée peut envoyer cette intention.
//
// La preuve réelle se rejoue dans un émulateur : tests/revue-400/z7-3-attaque-android.sh <app-debug.apk> (le programme
// ci-dessous, compilé avec --cible android --identifiant local.humalis.z7notes, construit par Gradle). Sur 2781f568,
// l'écran montre le fichier privé ; après la correction, rien n'est lu.
//
// Cet essai-ci vérifie le code produit : il échoue sur 2781f568.
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { application, programme } from './aide-z7.js';

export const NOTES = programme(
  'variable recu = "rien" avec partagee',
  '',
  'quand on ouvre un fichier ".txt" ou ".xml" ou ".plume" :',
  '>changer recu par fichier.contenu',
  '',
  'quand on partage vers l\'application :',
  '>changer recu par partage.fichier',
  '',
  'page "accueil" :',
  '>variable code = "aucun" avec memorisee',
  '>titre "Notes"',
  '>texte "Recu : {recu}"',
  '>bouton "Garder"',
  '>quand l\'utilisateur clique sur "Garder" :',
  '>>changer code par "code-prive-4242"',
);

const produit = () => genererProjetAndroid(application(NOTES), { nom: 'notes', source: 'notes.humalis', identifiant: 'local.humalis.z7notes' } as never).fichiers;
const fichier = (fichiers: Map<string, string>, fin: string): string => {
  const nom = [...fichiers.keys()].find((n) => n.endsWith(fin));
  if (!nom) throw new Error(`fichier produit introuvable : ${fin}`);
  return fichiers.get(nom)!;
};

describe('R400-Z7-3 : un fichier reçu d’une autre application ne désigne jamais un fichier de l’application', () => {
  it('aucun chemin « file:// » n’est lu : l’application n’y lirait que ses propres fichiers', () => {
    const formes = fichier(produit(), 'Formes.kt');
    expect(formes).not.toContain('File(adresse.path');
    expect(formes).not.toMatch(/scheme\s*==\s*"file"/);
    expect(formes).not.toMatch(/setOf\("content", "file"\)/);
  });

  it('chaque lecture d’une adresse reçue passe d’abord par la vérification', () => {
    const formes = fichier(produit(), 'Formes.kt');
    expect(formes).toContain('fun adresseRecueSure(contexte: Context, adresse: Uri): Boolean');
    // « content:// » seulement, et jamais un fournisseur de l'application elle-même.
    const verification = formes.slice(formes.indexOf('fun adresseRecueSure'), formes.indexOf('fun copierRecu'));
    expect(verification).toContain('adresse.scheme.equals("content", ignoreCase = true)');
    expect(verification).toContain('resolveContentProvider');
    expect(verification).toContain('fournisseur?.packageName != contexte.packageName');
    // La copie (seul endroit où une adresse reçue est ouverte) commence par elle.
    const copie = formes.slice(formes.indexOf('fun copierRecu'), formes.indexOf('fun nomRecu'));
    expect(copie.indexOf('if (!adresseRecueSure(contexte, adresse)) return null')).toBeGreaterThan(0);
    expect(copie.indexOf('if (!adresseRecueSure(contexte, adresse)) return null')).toBeLessThan(copie.indexOf('contentResolver'));
    // Aucune autre ouverture d'une adresse reçue dans le fichier.
    expect(formes.match(/openInputStream\(/g)).toHaveLength(1);
    expect(formes.match(/copierRecu\(contexte, /g)!.length).toBeGreaterThanOrEqual(2);
  });

  it('le manifeste ne propose plus l’application pour des adresses « file:// »', () => {
    const manifeste = fichier(produit(), 'AndroidManifest.xml');
    expect(manifeste).not.toContain('android:scheme="file"');
  });

  it('« Ouvrir avec » et le partage restent proposés pour les fichiers des autres applications', () => {
    const fichiers = produit();
    const manifeste = fichier(fichiers, 'AndroidManifest.xml');
    expect(manifeste).toContain('<data android:scheme="content" />');
    expect(manifeste).toContain('<data android:mimeType="text/plain" />');
    // Une extension sans type connu garde son filtre par nom de fichier.
    expect(manifeste).toContain('android:pathPattern=".*\\\\.plume"');
    expect(manifeste).toContain('android.intent.action.SEND');
    const formes = fichier(fichiers, 'Formes.kt');
    expect(formes).toContain('intent.action == Intent.ACTION_VIEW && intent.data?.scheme == "content"');
  });
});
