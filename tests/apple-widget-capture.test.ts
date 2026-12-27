import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { appliquerLignesHumalis, avecReperes } from '../src/cibles/lignes-humalis.js';
import { compiler } from '../src/compilateur.js';

// Vu en construisant une vraie application en version finale : un widget qui appelle une fonction, dans une application qui note ses
// erreurs, citait la table des lignes de l'application. Son extension est un programme à part : Xcode refusait « HumalisLignes ».
const SOURCE = `quand une erreur arrive :
    envoyer requete vers "https://erreurs.exemple.fr/v1" avec type = erreur.type et page = erreur.page

variable solde = 120 avec partagee

fonction en_clair avec n :
    si n est superieur a 100 :
        rendre "beaucoup"
    rendre "peu"

widget "solde" avec taille petite :
    titre "Solde"
    texte "{en_clair(solde)}"

page "accueil" :
    titre "{en_clair(solde)}"
`;

describe('les lignes Humalis d’un widget, dans une application qui capture ses erreurs', () => {
  const { application, diagnostics } = compiler(SOURCE);
  const produits = avecReperes(() => genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never)).fichiers as Map<string, unknown>;
  const textes = new Map([...produits].filter((f): f is [string, string] => typeof f[1] === 'string'));
  const fichiers = appliquerLignesHumalis(textes, { fichiers: ['a.humalis'], versLesSources: '..', dossierAbsolu: '/projet', lire: () => SOURCE });
  const fonctions = (dossier: string) => fichiers.get(`${dossier}/Humalis/Fonctions.swift`) ?? '';

  it('la fonction est dans les deux programmes, la table seulement dans l’application', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(fonctions('Essai')).toContain('HumalisLignes.ici = ');
    expect(fonctions('EssaiWidgets')).toContain('beaucoup');
    for (const [chemin, code] of fichiers) if (chemin.startsWith('EssaiWidgets/')) expect(code, chemin).not.toContain('HumalisLignes');
  });

  it('le widget garde ses lignes pour Xcode', () => {
    expect(fonctions('EssaiWidgets')).toContain('#sourceLocation(file: ');
  });
});
