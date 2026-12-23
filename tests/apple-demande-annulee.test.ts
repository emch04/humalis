/**
 * iOS annule les demandes d'une vue remplacée. « envoyer requete … dans x » rendait alors une réponse vide, sans erreur, et la suite du
 * bloc s'exécutait : « si x n'est pas en erreur : changer lue par vrai » croyait avoir lu une liste vide. Le bloc s'arrête là.
 */
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const page = (corps: string) => {
  const { application, diagnostics } = compiler(`source "centrale" :
    adresse "https://exemple.test/api"

variable listes = [] avec partagee
variable lues = faux avec partagee

fonction charger_tout :
    envoyer requete vers "listes" de la source "centrale" dans listes

page "accueil" :
    titre "Essai"
    variable profil = rien
${corps}
    pour chaque l dans listes :
        texte "{l.nom}"
    texte "{profil.nom}"
`);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' });
  return { page: String([...fichiers].find(([c]) => c.endsWith('PageAccueil.swift'))![1]), tout: [...fichiers.values()].map(String).join('\n') };
};
const ARRET = 'if Task.isCancelled { return }';

it('une lecture suivie (« n’est pas en erreur ») : la suite ne s’exécute pas dans une vue annulée', () => {
  const p = page('    quand la page se charge :\n        envoyer requete vers "listes" de la source "centrale" dans listes\n        si listes n\'est pas en erreur :\n            changer lues par vrai\n').page;
  expect(p).toMatch(/await charger1\(\)\n\s*if Task\.isCancelled \{ return \}\n\s*if !\(Partage\.commun\.etatListes/);
});

it('une lecture simple, une fonction qui lit, une attente : pareil', () => {
  expect(page('    quand la page se charge :\n        envoyer requete vers "profil" de la source "centrale" dans profil\n        changer lues par vrai\n').page).toMatch(/profil = reponse1\n\s*\}\n\s*if Task\.isCancelled \{ return \}\n\s*Partage\.commun\.lues = true/);
  expect(page('    quand la page se charge :\n        charger_tout()\n        changer lues par vrai\n').page).toMatch(/if Task\.isCancelled \{ return \}\n\s*Partage\.commun\.lues = true/);
  expect(page('    quand la page se charge :\n        attendre 2 secondes\n        changer lues par vrai\n').page).toMatch(/Task\.sleep\([^\n]*\n\s*if Task\.isCancelled \{ return \}\n\s*Partage\.commun\.lues = true/);
});

it('dans « en meme temps », la branche annulée arrête aussi la suite', () => {
  const p = page('    quand la page se charge :\n        en meme temps :\n            envoyer requete vers "profil" de la source "centrale" dans profil\n            envoyer requete vers "listes" de la source "centrale" dans listes\n        changer lues par vrai\n').page;
  expect(p).toMatch(/if Task\.isCancelled \{ \w+\.refuse = true; return \}/);
});

it('« essayer » s’arrêtait déjà ; un envoi annulé ne dit plus que le serveur n’a pas répondu', () => {
  const p = page('    quand la page se charge :\n        essayer :\n            envoyer requete vers "listes" de la source "centrale" dans listes\n            changer lues par vrai\n        si erreur :\n            changer lues par faux\n');
  expect(p.page.split(ARRET).length).toBe(2);
  expect(p.tout).toMatch(/func appelReussi\([\s\S]{0,700}?catch \{\n\s*\/\/[^\n]*\n\s*if !Task\.isCancelled \{ dire\(error\) \}/);
});
