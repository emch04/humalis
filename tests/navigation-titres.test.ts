import { stripTypeScriptTypes } from 'node:module';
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
    // La garde du processus principal, exécutée telle qu'elle est produite.
    const debut = principal.indexOf('const CHAMPS_COURRIEL');
    const garde = principal.slice(debut, principal.indexOf('\n}\n', debut) + 3);
    const adresseExterne = new Function(`${stripTypeScriptTypes(garde)}; return adresseExterne;`)() as (adresse: string) => string | null;
    expect(adresseExterne('https://exemple.fr/a')).toBe('https://exemple.fr/a');
    expect(adresseExterne('http://exemple.fr/')).toBe('http://exemple.fr/');
    expect(adresseExterne('mailto:a@exemple.fr?subject=Bonjour')).toBe('mailto:a@exemple.fr?subject=Bonjour');
    expect(adresseExterne('tel:+33 1 00 00 00 00')).toBe('tel:+33100000000');
    for (const piege of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'https://banque.exemple@ailleurs.exemple/', 'mailto:a@exemple.fr?attach=/etc/passwd', 'tel:123;ext=4', 'https://exemple.fr/\u202egnp', '', 'pas une adresse']) expect(adresseExterne(piege), piege).toBeNull();
    // Et rien ne sort de l'application sans être passé par elle.
    expect(principal.match(/shell\.openExternal\([^)]*\)/g)!.filter((appel) => appel !== 'shell.openExternal(sure)')).toEqual([]);
    expect(principal).toContain('const sure = adresseExterne(adresse);');
    expect(principal).toContain('const sure = deLApplication ? adresseExterne(url) : null;');
  });
});
