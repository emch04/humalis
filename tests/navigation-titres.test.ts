import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { programme } from './analyse/aide.js';

const ADMIN = programme(
  'page "accueil" :',
  '>titre "Accueil"',
  'page "admin" :',
  '>ligne :',
  '>>lien "Commandes" vers "commandes"',
  '>>sous page',
  'page "commandes" dans "admin" :',
  '>titre "Commandes"',
  'page "tableau" dans "admin" adresse "/admin" :',
  '>titre "Tableau"',
);
const web = (source: string) => genererProjetMoteur(compiler(source).application!, { nom: 'site', adresse: 'http://localhost', source: 's.humalis' });

describe('titre des sous-pages, prérendu et desktop', () => {

  it('le desktop ouvre https, http, mailto et tel dans le système, jamais javascript:', () => {
    const application = compiler(programme('page "accueil" :', '>titre "A"')).application!;
    const fichiers = genererProjetDesktop(application, { nom: 'site', source: 's.humalis' });
    const principal = [...fichiers.values()].find((contenu) => contenu.includes('setWindowOpenHandler'))!;
    expect(principal).toContain("['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(adresse).protocol)");
    expect(principal).toContain('if (adresseExterne(adresse)) void shell.openExternal(adresse);');
    expect(principal).toContain('if (deLApplication && adresseExterne(url)) void shell.openExternal(url);');
  });
});
