/**
 * Les messages des types génériques (1er décembre 2026) : « type boite de quelque chose : », « boite de nombres ».
 * Rangés à part et ajoutés au catalogue (`erreurs.ts`). Comme partout : le site affiche le message que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string, options: { sites?: number; atteignable?: boolean } = {}): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites: options.sites ?? 1, atteignable: options.atteignable ?? true,
});

/** Un programme dont le corps est `lignes`, après ces déclarations. */
const programme = (avant: string[], lignes: string[]) => [...avant, ...(avant.length ? [''] : []), 'programme :', ...lignes.map((l) => `    ${l}`)].join('\n');

const BOITE = 'type boite de quelque chose :\n    contenu : quelque chose\n    etiquette : texte';

export const ENTREES_ERREURS_GENERIQUES: EntreeErreur[] = [
  e('generique-deux-sortes', 'sens', 'Une sorte qui reçoit deux genres de valeurs',
    'Dans un type générique, chaque sorte (« quelque chose ») garde un seul genre de valeur : deux champs de la même sorte reçoivent des valeurs du même genre.',
    'Donnez des valeurs du même genre, ou déclarez une deuxième sorte (« autre chose »).',
    programme(['type double de quelque chose :\n    gauche : quelque chose\n    droite : quelque chose'], ['variable d = double avec gauche 1 et droite "x"', 'afficher d.gauche']),
    programme(['type double de quelque chose :\n    gauche : quelque chose\n    droite : quelque chose'], ['variable d = double avec gauche 1 et droite 2', 'afficher d.gauche']),
    '« quelque chose » reçoit'),
  e('generique-sorte-non-declaree', 'sens', 'Un champ emploie une sorte que le type ne déclare pas',
    'Un champ de type « quelque chose » demande que le type le déclare : « type boite de quelque chose : ». La sorte se choisit ensuite à l\'emploi : « boite de nombres ».',
    'Ajoutez « de quelque chose » après le nom du type.',
    programme(['type boite :\n    contenu : quelque chose'], ['afficher 1']), programme([BOITE], ['afficher 1']),
    'écrivez « type boite de quelque chose : »', { sites: 0 }),
  e('generique-nombre-de-sortes', 'sens', 'Le nombre de sortes ne correspond pas',
    'Un type générique reçoit autant de sortes qu\'il en déclare : « boite de nombres » pour « type boite de quelque chose : ».',
    'Donnez une sorte par sorte déclarée.',
    programme([BOITE, 'fonction f avec b (boite de nombres et textes) rend nombre :\n    rendre 1'], ['afficher f(boite avec contenu 1 et etiquette "x")']),
    programme([BOITE, 'fonction f avec b (boite de nombres) rend nombre :\n    rendre 1'], ['afficher f(boite avec contenu 1 et etiquette "x")']),
    'le type « boite » a 1 sorte', { sites: 0 }),
  e('generique-sans-sorte', 'sens', 'Des sortes données à un type qui n\'en a pas',
    'Seul un type déclaré « type nom de quelque chose : » reçoit des sortes à l\'emploi.',
    'Écrivez le type seul, ou déclarez ses sortes.',
    programme(['type point :\n    x : nombre', 'fonction f avec p (point de nombres) rend nombre :\n    rendre p.x'], ['afficher f(point avec x 1)']),
    programme(['type point :\n    x : nombre', 'fonction f avec p (point) rend nombre :\n    rendre p.x'], ['afficher f(point avec x 1)']),
    'n\'a pas de sorte à choisir', { sites: 0 }),
];
