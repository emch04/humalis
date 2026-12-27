import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageJouable, type Reponse } from './aide-page-web.js';
import { programme } from './analyse/aide.js';

/**
 * Deux parties d'une page lisent le serveur en même temps. L'échec de l'une est à elle : l'autre, dans son « essayer », a réussi et
 * ne reçoit ni « si erreur », ni la raison d'une autre ; et le message de la première se dit, même pendant l'« essayer » de sa voisine.
 */
const vrai = globalThis.fetch;
afterEach(() => { vi.unstubAllGlobals(); globalThis.fetch = vrai; });
const reponses = (table: Record<string, Reponse>) => (_m: string, chemin: string): Reponse => table[chemin] ?? { statut: 404, corps: { message: 'Introuvable.' } };
const source = (...lignes: string[]) => programme(
  'source "s" :', '>adresse "http://localhost/api"', '>essais 0', '>erreur dans "message"', '>donnee fiche :', '>>nom : texte',
  '>route "lente" :', '>>lire une fiche', '>>creer fiche', '>route "cassee" :', '>>lire une fiche', '>route "refusee" :', '>>lire une fiche', '',
  'page "accueil" :', '>titre "A"', '>variable lente = rien', '>variable autre = rien', '>variable issue = "rien"', '>variable nombre = 0', ...lignes,
);
const LENTE: Reponse = { corps: { nom: 'ok' }, attente: 200 }, CASSEE: Reponse = { statut: 500, corps: { message: 'La cassée est en panne.' } };

describe('« essayer » et les autres lectures de la page', () => {
  const deuxBoutons = source(
    '>bouton "Lente"', '>quand l\'utilisateur clique sur "Lente" :', '>>essayer :', '>>>envoyer requete vers "lente" de la source "s" dans lente', '>>>changer issue par "lu"', '>>si erreur :', '>>>changer issue par "refus : {raison}"',
    '>bouton "Cassée"', '>quand l\'utilisateur clique sur "Cassée" :', '>>envoyer requete vers "cassee" de la source "s" dans autre', '>texte issue',
  );
  it('une lecture ratée ailleurs ne fait pas échouer un « essayer » qui a réussi, et son message se dit', async () => {
    const p = await pageJouable(deuxBoutons, reponses({ '/api/lente': LENTE, '/api/cassee': CASSEE }));
    const lente = p.jouer('quandCliqueLente');
    await p.jouer('quandCliqueCassee');
    await lente;
    expect(p.valeur('issue')).toBe('lu');
    expect(p.messages.map(([, t]) => t).join()).toMatch(/panne|pas répondu/);
  });

  it('deux « essayer » ratés en même temps : chacun reçoit sa raison', async () => {
    const p = await pageJouable(source(
      '>variable suite = ""',
      '>bouton "Un"', '>quand l\'utilisateur clique sur "Un" :', '>>essayer :', '>>>envoyer requete vers "lente" de la source "s" dans lente', '>>si erreur :', '>>>changer issue par raison',
      '>bouton "Deux"', '>quand l\'utilisateur clique sur "Deux" :', '>>essayer :', '>>>envoyer requete vers "refusee" de la source "s" dans autre', '>>si erreur :', '>>>changer suite par raison', '>texte issue', '>texte suite',
    ), reponses({ '/api/lente': { statut: 422, corps: { message: 'La lente refuse.' }, attente: 120 }, '/api/refusee': { statut: 403, corps: { message: 'Pas le droit.' }, attente: 118 } }));
    await Promise.all([p.jouer('quandCliqueUn'), p.jouer('quandCliqueDeux')]);
    expect([p.valeur('issue'), p.valeur('suite')]).toEqual(['La lente refuse.', 'Pas le droit.']);
    expect(p.messages).toEqual([]);
  });

  it('un « essayer » dans un autre : l’échec déjà traité dedans n’arrête pas celui de dehors', async () => {
    const p = await pageJouable(source(
      '>bouton "Lire"', '>quand l\'utilisateur clique sur "Lire" :', '>>essayer :',
      '>>>essayer :', '>>>>envoyer requete vers "refusee" de la source "s" dans autre', '>>>si erreur :', '>>>>changer nombre par 1',
      '>>>envoyer requete vers "lente" de la source "s" dans lente', '>>>changer issue par "lu"', '>>si erreur :', '>>>changer issue par "refus : {raison}"', '>texte issue', '>texte nombre',
    ), reponses({ '/api/lente': LENTE, '/api/refusee': { statut: 403, corps: { message: 'Pas le droit.' } } }));
    await p.jouer('quandCliqueLire');
    expect([p.valeur('nombre'), p.valeur('issue')]).toEqual([1, 'lu']);
  });

  it('« en meme temps » : la raison est celle d’une de ses branches, jamais celle d’une voisine', async () => {
    const p = await pageJouable(source(
      '>bouton "Tout"', '>quand l\'utilisateur clique sur "Tout" :', '>>essayer :', '>>>en meme temps :', '>>>>envoyer requete vers "lente" de la source "s" dans lente', '>>>changer issue par "lu"', '>>si erreur :', '>>>changer issue par "refus : {raison}"',
      '>bouton "Cassée"', '>quand l\'utilisateur clique sur "Cassée" :', '>>envoyer requete vers "cassee" de la source "s" dans autre', '>texte issue',
    ), reponses({ '/api/lente': LENTE, '/api/cassee': CASSEE }));
    const tout = p.jouer('quandCliqueTout');
    await p.jouer('quandCliqueCassee');
    await tout;
    expect(p.valeur('issue')).toBe('lu');
  });

  const suppose = (dedans: string, ...apres: string[]) => source(
    '>variable noms = ["Ada"]', `>bouton "Ajouter"`, '>quand l\'utilisateur clique sur "Ajouter" :',
    ...(dedans === '' ? ['>>en supposant que ça marche :', '>>>ajouter "Lin" a noms', '>>envoyer requete vers "lente" de la source "s" avec nom = "Lin"', '>>changer issue par "fait"']
      : ['>>essayer :', '>>>en supposant que ça marche :', '>>>>ajouter "Lin" a noms', '>>>envoyer requete vers "lente" de la source "s" avec nom = "Lin"', '>>>changer issue par "fait"', '>>si erreur :', '>>>changer issue par raison']),
    '>bouton "Cassée"', '>quand l\'utilisateur clique sur "Cassée" :', '>>envoyer requete vers "cassee" de la source "s" dans autre', '>texte issue', '>pour chaque n dans noms :', '>>texte n', ...apres,
  );
  it('« en supposant que ça marche » : une lecture ratée ailleurs ne défait pas un changement accepté', async () => {
    const p = await pageJouable(suppose(''), reponses({ '/api/lente': LENTE, '/api/cassee': CASSEE }));
    const ajout = p.jouer('quandCliqueAjouter');
    await p.jouer('quandCliqueCassee');
    await ajout;
    expect([p.valeur('noms'), p.valeur('issue')]).toEqual([['Ada', 'Lin'], 'fait']);
  });
  it('« en supposant que ça marche » dans « essayer » : refusé, l’écran revient en arrière et « si erreur » parle', async () => {
    const p = await pageJouable(suppose('essayer'), reponses({ '/api/lente': { statut: 422, corps: { message: 'Déjà pris.' } } }));
    await p.jouer('quandCliqueAjouter');
    expect([p.valeur('noms'), p.valeur('issue')]).toEqual([['Ada'], 'Déjà pris.']);
  });
});
