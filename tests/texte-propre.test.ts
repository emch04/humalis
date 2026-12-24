import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { jouer } from './aide-serveur-produit.js';

const SOURCE = `serveur "commerce" :
    refus dans "message"
    texte du refus donnees "Données invalides : {champs}." en anglais "Invalid data: {champs}."
    donnee boutique :
        nom : texte propre de 1 a 80 caracteres
    route "boutiques" a l'adresse "/boutiques" :
        connecte peut lire boutique
        connecte peut creer boutique
        connecte peut modifier boutique
`;

const erreurs = (source: string) =>
  compiler(source)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => ({ message: d.message, ligne: d.ligne }));

describe('« texte propre » — compilation', () => {
  it('compile « nom : texte propre de 1 a 80 caracteres » et refuse « propre » sur un autre type', () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const champ = application!.serveurs[0]!.donnees[0]!.champs[0]!;
    expect(champ.propre).toBe(true);
    expect(champ.bornes).toEqual({ longueurMin: 1, longueurMax: 80 });

    const surNombre = SOURCE.replace('nom : texte propre de 1 a 80 caracteres', 'prix : nombre propre');
    expect(erreurs(surNombre).some((e) => e.ligne === 5 && e.message.includes('texte'))).toBe(true);
  });
});

describe('« texte propre » — serveur produit', () => {
  it('réunit les espaces, retire les bords, refuse vide/espaces/>80/contrôle/nombre', () => {
    const r = jouer(
      SOURCE,
      'texte-propre',
      (stockages) => `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
process.env.HUMALIS_LIMITE_CONNEXION = '1000';
process.env.HUMALIS_LIMITE_API = '100000';
const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'ada@essai.test', role: 'membre', passwordHash });
const stockages = { ${stockages.map((n) => `${n}: creerStockageMemoire()`).join(', ')} };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const jeton = (await (await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ada@essai.test', password: secret }) })).json()).data.token;
async function appel(methode, chemin, corps) {
  const rep = await fetch(base + chemin, {
    method: methode,
    headers: { authorization: 'Bearer ' + jeton, 'content-type': 'application/json' },
    body: JSON.stringify(corps),
  });
  return { statut: rep.status, corps: await rep.json().catch(() => null) };
}
const cree = await appel('POST', '/boutiques', { nom: '  Atelier   Test  ' });
const id = cree.corps.id;
const sortie = {
  cree,
  patchEspaces: await appel('PATCH', '/boutiques/' + id, { nom: '  Studio   Neuf  ' }),
  postVide: await appel('POST', '/boutiques', { nom: '' }),
  postEspaces: await appel('POST', '/boutiques', { nom: '   ' }),
  postLong: await appel('POST', '/boutiques', { nom: 'x'.repeat(81) }),
  postNombre: await appel('POST', '/boutiques', { nom: 42 }),
  patchControle: await appel('PATCH', '/boutiques/' + id, { nom: 'a\\u0007b' }),
  patchNul: await appel('PATCH', '/boutiques/' + id, { nom: 'a\\u0000b' }),
  postExact80: await appel('POST', '/boutiques', { nom: '  ' + 'x'.repeat(80) + '  ' }),
};
console.log(JSON.stringify(sortie));
ecoute.close();
process.exit(0);
`,
      'memoire',
    );

    expect(r.cree!.statut).toBe(201);
    expect(r.cree!.corps.nom).toBe('Atelier Test');
    expect(r.patchEspaces!.statut).toBe(200);
    expect(r.patchEspaces!.corps.nom).toBe('Studio Neuf');
    expect(r.postExact80!.statut).toBe(201);
    expect((r.postExact80!.corps.nom as string).length).toBe(80);
    for (const nom of ['postVide', 'postEspaces', 'postLong', 'postNombre', 'patchControle']) {
      expect(r[nom], nom).toEqual({ statut: 400, corps: { message: 'Données invalides : nom.' } });
    }
    expect(r.patchNul).toEqual({ statut: 400, corps: { message: 'Données invalides : caracteres.' } });
  }, 60_000);
});
