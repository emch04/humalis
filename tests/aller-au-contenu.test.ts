import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { programme } from './analyse/aide.js';

// Manque n° 6 du site public : avec un en-tête, Humalis ajoute seul le lien « Aller au contenu ».
const web = (source: string) => genererProjetMoteur(compiler(source).application!, { nom: 'a', adresse: 'https://a.fr', source: 'a.humalis' });

describe('le lien « Aller au contenu »', () => {
  const avecEntete = programme('entete :', '>lien "Accueil" vers "p"', '', 'page "p" :', '>titre "a"');

  it('est le premier élément de la page quand le site a un en-tête, et mène au <main>', () => {
    const fichiers = web(avecEntete);
    const page = fichiers.get('index.html')!;
    expect(page).toContain('<a class="humalis-aller-au-contenu" href="#contenu">Aller au contenu</a><header');
    expect(page).toContain('<main id="contenu"');
    expect(fichiers.get('src/humalis/styles.css')).toContain('.humalis-aller-au-contenu:focus');
  });

  it('n’existe pas sans en-tête', () => {
    expect(web(programme('page "p" :', '>titre "a"')).get('index.html')).not.toContain('humalis-aller-au-contenu');
  });

  it('suit la langue choisie', () => {
    const fichiers = web(programme('langues :', '>francais', '>anglais', '', 'entete :', '>lien "Accueil" en anglais "Home" vers "p"', '', 'page "p" :', '>titre "a" en anglais "a"'));
    expect([...fichiers.values()].join('\n')).toContain('Skip to content');
  });
});
