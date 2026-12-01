/**
 * Les messages du calcul sur plusieurs cœurs (« transformer … en parallele », « filtrer … en parallele »).
 * Rangés à part et ajoutés au catalogue (`erreurs.ts`).
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string, options: { sites?: number; atteignable?: boolean } = {}): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites: options.sites ?? 1, atteignable: options.atteignable ?? true,
});

const programme = (avant: string[], lignes: string[]) => [...avant, ...(avant.length ? [''] : []), 'programme :', ...lignes.map((l) => `    ${l}`)].join('\n');

export const ENTREES_ERREURS_PARALLELE: EntreeErreur[] = [
  e('parallele-fonction-impure', 'sens', 'Une fonction non indépendante dans « en parallele »',
    'Avec « en parallele », les morceaux tournent en même temps sur plusieurs cœurs : la fonction ne peut ni changer une variable partagée, ni afficher, ni envoyer, ni attendre.',
    'Gardez uniquement le calcul pur dans la fonction, ou retirez « en parallele ».',
    programme(
      ['fonction lente avec n (nombre) rend nombre :\n    attendre 1 milliseconde\n    rendre n * 2'],
      ['variable res = transformer [1, 2, 3] avec lente en parallele', 'afficher res'],
    ),
    programme(
      ['fonction doubler avec n (nombre) rend nombre :\n    rendre n * 2'],
      ['variable res = transformer [1, 2, 3] avec doubler en parallele', 'afficher res'],
    ),
    'chaque morceau doit rester indépendant'),
  e('parallele-fonction-inconnue', 'sens', 'Une fonction venue d\'une variable dans « en parallele »',
    'Pour lancer un calcul « en parallele », le compilateur doit connaître la fonction afin de vérifier que chaque morceau reste indépendant.',
    'Passez directement le nom de la fonction ou écrivez-la sur place : « (n donne n * n) ».',
    programme(
      ['fonction doubler avec n (nombre) rend nombre :\n    rendre n * 2'],
      ['variable f = doubler', 'variable res = transformer [1, 2, 3] avec f en parallele', 'afficher res'],
    ),
    programme(
      ['fonction doubler avec n (nombre) rend nombre :\n    rendre n * 2'],
      ['variable res = transformer [1, 2, 3] avec doubler en parallele', 'afficher res'],
    ),
    'demande une fonction nommée ou écrite sur place'),
];
