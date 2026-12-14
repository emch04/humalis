import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';

/** « date plus <quantité> jours » : la quantité est un nombre, un nom, un champ, un appel ou un calcul entre parenthèses. */
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const nombreDe = (quantite: string) => {
  const r = compiler(`fonction delai avec n :\n    rendre n + 1\n\nprogramme :\n    variable conge = fiche avec jours 3 et suite (fiche avec mois 2)\n    variable jours_de_plus = 4\n    calcul retour = aujourd'hui ${quantite}\n    afficher retour\n`);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message), quantite).toEqual([]);
  const corps = JSON.stringify(r.application);
  return /"type":"dateDecalee"/.test(corps);
};

describe('décaler une date', () => {
  it.each(['plus 3 jours', 'plus jours_de_plus jours', 'plus conge.jours jours', 'moins conge.suite.mois mois', 'plus (conge.jours + 1) semaines', 'plus delai(conge.jours) jours', 'plus 1 jour'])('« aujourd’hui %s »', (quantite) => {
    expect(nombreDe(quantite)).toBe(true);
  });

  it('marche dans une page, un texte et sur le serveur', () => {
    expect(erreurs(`serveur "conges" :
    donnee conge :
        debut : date
        jours : nombre
        retour : date au depart aujourd'hui
    route "conges" :
        connecte peut lire conge
        connecte peut creer conge
        connecte peut faire "finir" sur conge :
            changer conge.retour par conge.debut plus conge.jours jours
            si conge.retour est superieur a aujourd'hui plus (conge.jours * 2) jours :
                refuser "trop loin"

page "accueil" :
    titre "Congés"
    variable conge = fiche avec debut "2026-12-14" et jours 3
    calcul retour = conge.debut plus conge.jours jours
    texte "Retour le {retour}"
`)).toEqual([]);
  });

  it('une quantité qui n’est pas un nombre garde son message', () => {
    expect(erreurs('page "accueil" :\n    titre "A"\n    variable conge = fiche avec nom "x"\n    calcul retour = aujourd\'hui plus conge.nom jours\n    texte "{retour}"\n').join()).toContain('attend un nombre');
  });

  it('donne la bonne date', async () => {
    const r = compiler('programme :\n    variable conge = fiche avec debut "2026-12-30" et jours 3\n    calcul retour = conge.debut plus conge.jours jours\n    calcul avant = conge.debut moins (conge.jours + 27) jours\n    afficher retour\n    afficher avant\n');
    const projet = genererProgramme(r.application!, { nom: 'd', source: 'd.humalis' }) as unknown as Map<string, string> | { fichiers: Map<string, string> };
    const code = String((projet instanceof Map ? projet : projet.fichiers).get('programme.mjs'));
    expect(code).toMatch(/decalerDate\(conge\.debut, conge\.jours, 'jours'\)/);
    expect(code).toMatch(/decalerDate\(conge\.debut, -\(conge\.jours \+ 27\), 'jours'\)/);
  });
});
