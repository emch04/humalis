import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/** Ce que l'application livrée dit d'elle au magasin, et ce qu'elle laisse partir dans la sauvegarde du téléphone. */
const COMPTES = programme('source "s" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', 'page "accueil" :', '>titre "A"', '>variable n = 0', '>si utilisateur est connecte :', '>>texte "Bonjour"',
  '>sur macos :', '>>bouton "Payer"', '>quand l\'utilisateur clique sur "Payer" :', '>>changer n par 1', '>>afficher "caisse"', '>texte "{n}"');
const SANS = 'page "accueil" :\n    titre "A"\n';
const lire = (f: Map<string, unknown>, fin: string) => String([...f].find(([n]) => n.endsWith(fin))![1]);
const apple = (s: string) => genererProjetApple(compiler(s).application!, { nom: 'Essai', source: 'a.humalis' }).fichiers as Map<string, unknown>;
const android = (s: string) => genererProjetAndroid(compiler(s).application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as unknown as Map<string, unknown>;

describe('ce que l’application dit d’elle', () => {
  it('Apple : une application à comptes déclare l’adresse e-mail et le compte, sans suivi ; une autre, rien', () => {
    const fiche = lire(apple(COMPTES), 'PrivacyInfo.xcprivacy');
    expect([...fiche.matchAll(/<string>NSPrivacyCollectedDataType([A-Z]\w+)<\/string>/g)].map((m) => m[1]).filter((t) => !t!.startsWith('Purpose'))).toEqual(['EmailAddress', 'UserID']);
    expect(fiche).not.toMatch(/Tracking<\/key>\s*<true\/>|DONNEES_RECUEILLIES/);
    expect(lire(apple(SANS), 'PrivacyInfo.xcprivacy')).toMatch(/NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
  });
  it('Apple : le geste d’un bouton du Mac n’est pas compilé pour l’iPhone', () => {
    expect(lire(apple(COMPTES), 'PageAccueil.swift')).toMatch(/#if os\(macOS\)\n\s*private func quandCliquePayer\(\)[\s\S]*?caisse[\s\S]*?\n\s*#endif/);
  });
  it('Android : la mémoire d’une application à comptes ne part pas dans le nuage ; un nouveau téléphone la reçoit de l’ancien', () => {
    const f = android(COMPTES), extraction = lire(f, 'extraction_donnees.xml');
    expect(lire(f, 'sauvegarde.xml')).toContain('path="humalis.memoire.xml"');
    expect(extraction.split('<device-transfer>')[0]).toContain('path="humalis.memoire.xml"');
    expect(extraction.split('<device-transfer>')[1]).not.toContain('humalis.memoire');
    expect(lire(android(SANS), 'sauvegarde.xml')).not.toContain('humalis.memoire');
  });
});
