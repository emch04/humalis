import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { verifierSalonsPourLaCible } from '../src/cibles/salons.js';

// Le multijoueur des jeux (étape 6D, phrases 56 à 58 validées par le responsable, mot « salon ») : ce que le langage lit
// et ce qu'il refuse, avant toute cible.

const lignes = (...l: string[]) => l.join('\n');

const SERVEUR = [
  'serveur "course" :',
  '    salon "circuit" jusqu\'a 4 joueurs a 20 envois par seconde',
  '    quand un joueur rejoint "circuit" :',
  '        envoyer evenement "bienvenue" avec fiche avec nom joueur.nom au salon',
  '    quand un joueur quitte "circuit" :',
  '        envoyer evenement "au-revoir" avec fiche avec nom joueur.nom au salon',
  '    quand un evenement "etoile" arrive dans "circuit" :',
  '        calcul combien = nombre de joueurs du salon',
  '        si combien est inferieur a 2 :',
  '            refuser "seul dans le salon"',
  '        envoyer evenement "etoile-prise" avec fiche avec nom joueur.nom et rang evenement.rang au salon',
  '    a chaque pas de "circuit" :',
  '        pour chaque j dans joueurs du salon :',
  '            si j.x est superieur a 790 :',
  '                envoyer evenement "sortie" avec fiche avec nom j.nom au salon',
];

const PAGE = [
  'page "jeu" :',
  '    variable moi = fiche avec x 100 et y 100 et rotation 0',
  '    variable code_salon = ""',
  '    variable message = ""',
  '    titre "Arène"',
  '    scene "arene" de 800 par 600 avec description "L\'arène des joueurs" :',
  '        pour chaque j dans joueurs du salon :',
  '            cercle a j.x, j.y de rayon 20 avec couleur bleu',
  '        cercle a moi.x, moi.y de rayon 20 avec couleur rouge',
  '    a chaque image :',
  '        si la touche "droite" est enfoncee :',
  '            changer moi.x par moi.x + 200 * ecart',
  '        si le salon est connecte :',
  '            partager moi avec le salon',
  '    texte "{message}"',
  '    texte "Code : {code_salon}"',
  '    bouton "Créer"',
  '    bouton "Entrer"',
  '    bouton "Au hasard"',
  '    bouton "Étoile"',
  '    bouton "Partir"',
  '    quand l\'utilisateur clique sur "Créer" :',
  '        creer un salon "circuit" dans code_salon',
  '    quand l\'utilisateur clique sur "Entrer" :',
  '        essayer :',
  '            rejoindre le salon "circuit" avec code code_salon',
  '        si erreur :',
  '            changer message par raison',
  '    quand l\'utilisateur clique sur "Au hasard" :',
  '        rejoindre le salon "circuit"',
  '    quand l\'utilisateur clique sur "Étoile" :',
  '        envoyer evenement "etoile" avec fiche avec rang 1 au salon',
  '        envoyer evenement "coucou" au salon',
  '    quand l\'utilisateur clique sur "Partir" :',
  '        quitter le salon',
  '    quand un evenement "etoile-prise" arrive :',
  '        changer message par "{evenement.nom} a pris l\'étoile"',
  '    quand un evenement "coucou" arrive :',
  '        changer message par "{expediteur} fait signe"',
  '    quand un evenement "bienvenue" arrive :',
  '        changer message par "Bienvenue à {evenement.nom}"',
  '    quand un evenement "au-revoir" arrive :',
  '        changer message par "{evenement.nom} est parti"',
  '    quand un evenement "sortie" arrive :',
  '        changer message par "{evenement.nom} est sorti"',
];

const SOURCE = lignes(...SERVEUR, '', ...PAGE);

function erreurs(source: string): string[] {
  return compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne}: ${d.message}`);
}

/** Le fichier de référence où une ligne est remplacée (par son texte exact). */
function avec(ancienne: string, ...nouvelles: string[]): string {
  const toutes = [...SERVEUR, '', ...PAGE];
  const i = toutes.indexOf(ancienne);
  if (i < 0) throw new Error(`ligne introuvable : ${ancienne}`);
  return lignes(...toutes.slice(0, i), ...nouvelles, ...toutes.slice(i + 1));
}

describe('les salons : ce que le langage lit', () => {
  it('le fichier de référence se compile sans erreur', () => {
    expect(erreurs(SOURCE)).toEqual([]);
  });

  it('le serveur porte le salon, ses bornes et ses blocs', () => {
    const { application } = compiler(SOURCE);
    const salon = application!.serveurs[0]!.salons![0]!;
    expect({ nom: salon.nom, max: salon.max, cadence: salon.cadence, pour: salon.pour }).toEqual({ nom: 'circuit', max: 4, cadence: 20, pour: ['tous'] });
    expect(salon.rejoint.length).toBeGreaterThan(0);
    expect(salon.quitte.length).toBeGreaterThan(0);
    expect(salon.pas.length).toBeGreaterThan(0);
    expect(salon.evenementsServeur.map((e) => e.nom)).toEqual(['etoile']);
    // Les événements qu'un client peut envoyer : la liste fermée du fichier.
    expect([...salon.evenementsClients].sort()).toEqual(['coucou', 'etoile']);
  });

  it('la cadence vaut 20 par défaut ; « pour connecte » et des rôles se lisent', () => {
    const { application } = compiler(avec('    salon "circuit" jusqu\'a 4 joueurs a 20 envois par seconde', '    roles joueur, arbitre', '    salon "circuit" jusqu\'a 8 joueurs pour joueur et arbitre'));
    const salon = application!.serveurs[0]!.salons![0]!;
    expect({ max: salon.max, cadence: salon.cadence, pour: salon.pour }).toEqual({ max: 8, cadence: 20, pour: ['joueur', 'arbitre'] });
  });

  it('la page porte ses actions, sa valeur, son test et ses événements', () => {
    const { application } = compiler(SOURCE);
    const ecran = application!.ecrans[0]!;
    const texte = JSON.stringify(ecran);
    for (const operation of ['creer', 'rejoindre', 'quitter', 'partager', 'evenement']) expect(texte).toContain(`"type":"salon","operation":"${operation}"`);
    expect(texte).toContain('"type":"salon","operation":"joueurs"');
    expect(texte).toContain('"type":"salon","operation":"connecte"');
    expect(ecran.gestionnaires.filter((g) => g.declencheur === 'evenementSalon').map((g) => g.cibles[0])).toEqual(['etoile-prise', 'coucou', 'bienvenue', 'au-revoir', 'sortie']);
    expect(application!.salons).toEqual({ serveur: 'course', noms: ['circuit'] });
  });

  it('« joueurs du salon » porte id, nom, latence, connecte et les champs partagés', () => {
    const { application } = compiler(SOURCE);
    const scene = JSON.stringify(application!.ecrans[0]!.vue);
    expect(scene).toContain('"type":"salon","operation":"joueurs","typeValeur":{"genre":"liste","de":{"genre":"fiche","champs":[{"nom":"id","type":{"genre":"texte"}},{"nom":"nom","type":{"genre":"texte"}},{"nom":"latence","type":{"genre":"nombre"}},{"nom":"connecte","type":{"genre":"booleen"}},{"nom":"x","type":{"genre":"nombre"}},{"nom":"y","type":{"genre":"nombre"}},{"nom":"rotation","type":{"genre":"nombre"}}]}}');
    // j.x et j.y se lisent comme des nombres : la scène s'écrit sans erreur (vérifié par le fichier de référence),
    // et un champ inconnu est refusé.
    const faux = avec('            cercle a j.x, j.y de rayon 20 avec couleur bleu', '            cercle a j.vitesse, j.y de rayon 20 avec couleur bleu');
    expect(erreurs(faux).join('\n')).toContain('vitesse');
    const bases = avec('            cercle a j.x, j.y de rayon 20 avec couleur bleu', '            texte "{j.nom} {j.id} {j.latence} ms" a j.x, j.y', '            si j.connecte est faux :', '                texte "reconnexion…" a j.x, j.y');
    expect(erreurs(bases)).toEqual([]);
  });
});

describe('les salons : ce que le langage refuse', () => {
  it('un salon reçoit de 2 à 16 joueurs, à 10 à 30 envois par seconde', () => {
    expect(erreurs(avec('    salon "circuit" jusqu\'a 4 joueurs a 20 envois par seconde', '    salon "circuit" jusqu\'a 20 joueurs')).join('\n')).toContain('16 joueurs au plus');
    expect(erreurs(avec('    salon "circuit" jusqu\'a 4 joueurs a 20 envois par seconde', '    salon "circuit" jusqu\'a 1 joueurs')).join('\n')).toContain('au moins 2 joueurs');
    expect(erreurs(avec('    salon "circuit" jusqu\'a 4 joueurs a 20 envois par seconde', '    salon "circuit" jusqu\'a 4 joueurs a 60 envois par seconde')).join('\n')).toContain('de 10 à 30 envois par seconde');
  });

  it('il manque « jusqu\'a N joueurs »', () => {
    expect(erreurs(avec('    salon "circuit" jusqu\'a 4 joueurs a 20 envois par seconde', '    salon "circuit"')).join('\n')).toContain('salon "circuit" jusqu\'a 8 joueurs');
  });

  it('le nom forme une adresse : minuscules, chiffres et tirets ; pas deux fois', () => {
    expect(erreurs(avec('    salon "circuit" jusqu\'a 4 joueurs a 20 envois par seconde', '    salon "Circuit 1" jusqu\'a 4 joueurs')).join('\n')).toContain('minuscules, chiffres et tirets');
    expect(erreurs(avec('    salon "circuit" jusqu\'a 4 joueurs a 20 envois par seconde', '    salon "circuit" jusqu\'a 4 joueurs', '    salon "circuit" jusqu\'a 2 joueurs')).join('\n')).toContain('existe déjà');
  });

  it('« pour » accepte tous, connecte ou un rôle du serveur', () => {
    expect(erreurs(avec('    salon "circuit" jusqu\'a 4 joueurs a 20 envois par seconde', '    salon "circuit" jusqu\'a 4 joueurs pour pirate')).join('\n')).toContain('« pour pirate »');
  });

  it('un bloc nomme un salon du serveur', () => {
    expect(erreurs(avec('    quand un joueur rejoint "circuit" :', '    quand un joueur rejoint "piste" :')).join('\n')).toContain('aucun salon « piste »');
    expect(erreurs(avec('    a chaque pas de "circuit" :', '    a chaque pas de "piste" :')).join('\n')).toContain('aucun salon « piste »');
  });

  it('chaque bloc s\'écrit une fois par salon', () => {
    const deux = lignes(...SERVEUR, '    quand un joueur rejoint "circuit" :', '        envoyer evenement "coucou" au salon', '', ...PAGE);
    expect(erreurs(deux).join('\n')).toContain('déjà écrit');
  });

  it('une page nomme un salon d\'un serveur du fichier', () => {
    expect(erreurs(avec('        rejoindre le salon "circuit"', '        rejoindre le salon "piste"')).join('\n')).toContain('le salon « piste » n\'existe dans aucun serveur de ce fichier');
    expect(erreurs(lignes('page "jeu" :', '    bouton "Entrer"', '    quand l\'utilisateur clique sur "Entrer" :', '        rejoindre le salon "circuit"')).join('\n')).toContain('demande un serveur dans le même fichier');
  });

  it('un événement attendu est envoyé quelque part', () => {
    const faux = lignes(...SERVEUR, '', ...PAGE, '    quand un evenement "jamais" arrive :', '        changer message par "?"');
    expect(erreurs(faux).join('\n')).toContain('l\'événement « jamais » n\'est jamais envoyé');
    const serveurSeul = avec('    quand un evenement "etoile" arrive dans "circuit" :', '    quand un evenement "inconnu" arrive dans "circuit" :');
    expect(erreurs(serveurSeul).join('\n')).toContain('l\'événement « inconnu » n\'est jamais envoyé');
  });

  it('le nom d\'un événement : minuscules, chiffres et tirets', () => {
    expect(erreurs(avec('        envoyer evenement "coucou" au salon', '        envoyer evenement "Coucou !" au salon')).join('\n')).toContain('minuscules, chiffres et tirets');
  });

  it('partager attend une fiche', () => {
    expect(erreurs(avec('            partager moi avec le salon', '            partager 3 avec le salon')).join('\n')).toContain('attend une fiche');
  });

  it('« envoyer evenement » et « joueurs du salon » du serveur restent dans les blocs d\'un salon', () => {
    const tache = lignes(...SERVEUR, '    tous les jours a 7 h :', '        envoyer evenement "coucou" au salon', '', ...PAGE);
    expect(erreurs(tache).join('\n')).toContain('s\'écrit dans un bloc d\'un salon');
    const lecture = lignes(...SERVEUR, '    tous les jours a 7 h :', '        calcul n = nombre de joueurs du salon', '', ...PAGE);
    expect(erreurs(lecture).join('\n')).toContain('s\'écrit dans un bloc d\'un salon');
  });

  it('evenement et expediteur ne se lisent que dans « quand un evenement … arrive »', () => {
    expect(erreurs(avec('        quitter le salon', '        changer message par expediteur')).join('\n')).toContain('expediteur');
  });

  it('le serveur ne lit pas « expediteur » ; « joueur » existe dans ses blocs', () => {
    expect(erreurs(avec('        calcul combien = nombre de joueurs du salon', '        calcul combien = expediteur'))[0]).toMatch(/^8: /);
    expect(erreurs(avec('        calcul combien = nombre de joueurs du salon', '        calcul combien = joueur.nom'))).toEqual([]);
  });
});

describe('les salons et les cibles', () => {
  it('le site statique et --moteur react refusent un salon avec une phrase claire', () => {
    const { application } = compiler(SOURCE);
    expect(verifierSalonsPourLaCible(application!, 'statique', undefined)[0]!.message).toContain('le salon « circuit »');
    expect(verifierSalonsPourLaCible(application!, 'web', 'react')[0]!.message).toContain('retirez --moteur react');
    expect(verifierSalonsPourLaCible(application!, 'programme', undefined)[0]!.message).toContain('le salon « circuit »');
    expect(verifierSalonsPourLaCible(application!, 'web', undefined)).toEqual([]);
    for (const cible of ['desktop', 'apple', 'android', 'windows', 'serveur']) expect(verifierSalonsPourLaCible(application!, cible, undefined)).toEqual([]);
  });
});

describe('les locales d’un événement de salon', () => {
  it('« evenement » et « expediteur » lus seulement dans un texte sont déclarés en tête du gestionnaire', () => {
    const { application } = compiler(SOURCE);
    const gestionnaires = application!.ecrans[0]!.gestionnaires.filter((g) => g.declencheur === 'evenementSalon');
    const locales = (cible: string) => gestionnaires.find((g) => g.cibles[0] === cible)!.actions.filter((a) => a.type === 'locale').map((a) => (a as { nom: string }).nom);
    expect(locales('bienvenue')).toEqual(['evenement']);
    expect(locales('coucou')).toEqual(['expediteur']);
  });
});
