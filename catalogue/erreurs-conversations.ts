import type { EntreeErreur } from './erreurs';

/** Les messages des conversations : le fil qui suit sa fin, et le texte « avec mise en forme ». */
const e = (id: string, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string, sites = 1): EntreeErreur =>
  ({ id, groupe: 'grammaire', titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites, atteignable: true });

const fil = (zone: string) => `page "a" :\n    variable messages = ["Bonjour"]\n    titre "A"\n    ${zone}\n        pour chaque m dans messages :\n            texte m`;
const texte = (ligne: string) => `page "a" :\n    variable reponse = "Voici **un** point"\n    titre "A"\n    ${ligne}`;
const scene = (suite: string) => `page "a" :\n    titre "A"\n    scene "jeu" de 400 par 300 avec description "Un jeu" :\n        rectangle a 10, 10 de 20 par 20 avec couleur bleu\n        par-dessus la scene :\n            texte "Score" en haut a gauche avec taille grande${suite}`;

const libelle = (texteEcrit: string) => `fonction libelle avec etat (texte) et idiome (texte) rend texte :\n    rendre "{etat} {idiome}"\n\npage "a" :\n    variable k = "x"\n    titre "A"\n    texte ${texteEcrit}`;

export const ENTREES_ERREURS_CONVERSATIONS: EntreeErreur[] = [
  // Comptés à part : src/parser/miseEnPage.ts n'est pas dans la somme des endroits.
  e('defilement-bas-court', 'Un fil qui suit sa fin, écrit trop court',
    'Une zone qui s’ouvre sur sa fin et suit ce qui s’ajoute s’écrit en entier.',
    'Écris « defilement interne depuis le bas ».',
    fil('colonne avec defilement bas :'), fil('colonne avec defilement interne depuis le bas :'), 'une zone qui suit sa fin s’écrit en entier', 0),
  e('defilement-depuis-autre-bord', 'Un fil qui suit un autre bord que le bas',
    'Une zone qui défile seule s’ouvre déjà sur son début. « depuis » ne sert qu’à l’ouvrir sur sa fin.',
    'Écris « depuis le bas », ou retire « depuis … » pour une zone qui s’ouvre en haut.',
    fil('colonne avec defilement interne depuis le haut :'), fil('colonne avec defilement interne :'), 'attend « le bas »', 0),
  e('mise-en-forme-incomplete', '« avec mise » sans sa suite',
    'L’option qui lit le gras, les listes et le code d’un texte tient en trois mots.',
    'Écris « avec mise en forme ».',
    texte('texte reponse avec mise'), texte('texte reponse avec mise en forme'), '« avec mise » attend la suite'),
  e('mise-en-forme-hors-texte', '« avec mise en forme » ailleurs que sur un texte',
    'Un titre, un bouton ou un champ ne contiennent ni liste ni bloc de code.',
    'Mets l’option sur un « texte ».',
    texte('soustitre reponse avec mise en forme'), texte('texte reponse avec mise en forme'), 'ne vaut que pour un texte'),
  e('mise-en-forme-sur-scene', '« avec mise en forme » par-dessus une scène',
    'Un texte posé par-dessus une scène tient en quelques mots : il n’a ni liste ni bloc de code.',
    'Retire « mise en forme », ou sors le texte de « par-dessus la scene ».',
    scene(' et mise en forme'), scene(''), 'posé par-dessus une scène s’écrit sans'),
  e('texte-dans-texte-mal-ferme', 'Un texte mal fermé dans les accolades d’un autre',
    'Dans « {…} », un texte s’écrit entre guillemets, comme partout. Il manque ici celui qui le ferme.',
    'Ajoute le guillemet qui ferme, avant la parenthèse ou l’accolade.',
    libelle('"{libelle("{k}", "fr)}"'), libelle('"{libelle("{k}", "fr")}"'), 'chaîne de caractères non fermée'),
];
