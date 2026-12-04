import { describe, expect, it } from 'vitest';
import { Machine } from '../../src/machine/machine.js';
import { programme } from '../analyse/aide.js';

/**
 * R400-Z10-1, côté « humalis lancer » : la machine suit la même règle que le serveur produit. Ce qu'une action écrit
 * (« changer », « creer ») garde les limites du champ, et un refus annule toute l'action.
 */
const BOUTIQUE = programme(
  'serveur "boutique" :',
  '>donnee bon :',
  '>>valeur : nombre entre 0 et 500',
  '>>restant : nombre entier au moins 0',
  '>donnee etiquette :',
  '>>nom : texte de 1 a 10 caracteres',
  '>donnee trace :',
  '>>nom : texte',
  '>route "bons" :',
  '>>seul admin peut lire bon',
  '>>seul admin peut modifier bon',
  '>>seul admin peut faire "depenser" sur bon avec montant : nombre :',
  '>>>creer trace avec nom "depense"',
  '>>>changer bon.valeur par bon.valeur - montant',
  '>>seul admin peut faire "entamer" sur bon avec part : nombre :',
  '>>>changer bon.restant par bon.restant - part',
  '>>seul admin peut faire "etiqueter" sur bon avec nom : texte :',
  '>>>creer etiquette avec nom = nom',
  '>route "traces" :',
  '>>seul admin peut lire trace',
  'page "accueil" :',
  '>titre "Boutique"',
);

describe('R400-Z10-1 : « humalis lancer » garde aussi les limites dans une action', () => {
  it('un montant négatif, une part à virgule, un texte trop long : refusés, rien d’écrit', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173' });
    const charge = await machine.charger(BOUTIQUE);
    expect(machine.erreurs).toBe('');
    expect(charge.ok).toBe(true);
    const cookies = new Map<string, string>();
    const appeler = async (methode: string, chemin: string, corps?: unknown) => {
      const csrf = cookies.get('astratra_csrf');
      const reponse = await machine.traiter({
        methode,
        chemin,
        requete: new URLSearchParams(),
        entetes: { ...(cookies.size ? { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...(csrf && methode !== 'GET' ? { 'x-csrf-token': csrf } : {}) },
        corps,
      });
      for (const ligne of ([] as string[]).concat(reponse.entetes['set-cookie'] ?? [])) {
        const paire = ligne.split('; ')[0]!;
        cookies.set(paire.slice(0, paire.indexOf('=')), paire.slice(paire.indexOf('=') + 1));
      }
      return { statut: reponse.statut, json: typeof reponse.corps === 'string' && reponse.corps ? (JSON.parse(reponse.corps) as Record<string, unknown>) : undefined };
    };
    try {
      await appeler('GET', '/auth/me');
      expect((await appeler('POST', '/auth/login', { email: 'admin@machine.humalis', password: machine.serveur!.comptesDEssai[0]!.motDePasse })).statut).toBe(200);
      const bon = (await appeler('POST', '/api/bons', { valeur: 10, restant: 3 })).json as { id: string };

      const negatif = await appeler('PATCH', `/api/bons/faire/depenser/${bon.id}`, { montant: -1000 });
      expect(negatif).toEqual({ statut: 400, json: { erreur: 'le champ « valeur » doit être entre 0 et 500' } });
      const virgule = await appeler('PATCH', `/api/bons/faire/entamer/${bon.id}`, { part: 0.5 });
      expect(virgule).toEqual({ statut: 400, json: { erreur: 'le champ « restant » doit être un nombre entier' } });
      const long = await appeler('PATCH', `/api/bons/faire/etiqueter/${bon.id}`, { nom: 'bien plus de dix caractères' });
      expect(long.statut).toBe(400);

      // Rien n'a bougé, et la trace écrite avant le refus est défaite avec lui.
      expect((await appeler('GET', `/api/bons/${bon.id}`)).json).toMatchObject({ valeur: 10, restant: 3 });
      expect((await appeler('GET', '/api/traces')).json).toEqual([]);

      // Les témoins : dans les limites, l'action passe.
      expect((await appeler('PATCH', `/api/bons/faire/depenser/${bon.id}`, { montant: 4 })).json).toMatchObject({ valeur: 6 });
      expect((await appeler('PATCH', `/api/bons/faire/entamer/${bon.id}`, { part: 1 })).json).toMatchObject({ restant: 2 });
    } finally {
      machine.arreter();
    }
  });
});
