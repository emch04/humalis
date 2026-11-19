import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « ce_tome.fichier.pages » quand ce_tome peut manquer : en Swift, la chaîne s'écrit « ceTome?.fichier.pages ».
 * « ceTome?.fichier?.pages » ne compile pas, car le champ fichier lui-même n'est pas optionnel.
 * Relevé dans une vraie application (le lecteur de mangas, sur l'iPhone).
 */
const SOURCE = programme(
  'serveur "medias" :',
  '>donnee tome :',
  '>>numero : nombre',
  '>>fichier : fichier accepte ".cbz" avec maximum 500 Mo',
  '>route "tomes" :',
  '>>connecte peut lire tome',
  '',
  'page "lecteur" avec filtre choix :',
  '>titre "Lecteur"',
  '>variable tomes = []',
  '>calcul ce_tome = premier de tomes dont numero est égal à 1',
  '>calcul total = ce_tome.fichier.pages',
  '>quand la page se charge :',
  '>>envoyer requete vers "tomes" dans tomes',
  '>texte "{total} pages, {ce_tome.fichier.adresse}"',
);

describe('une chaîne de champs après une valeur qui peut manquer (Apple)', () => {
  const { application, diagnostics } = compiler(SOURCE);
  it('compile', () => expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]));
  const code = [...genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis' }).fichiers.values()].join('\n');
  it('un seul « ?. », sur le maillon qui peut manquer', () => {
    expect(code).toContain('ceTome?.fichier.pages');
    expect(code).toContain('ceTome?.fichier.adresse');
    expect(code).not.toContain('?.fichier?.');
  });
});
