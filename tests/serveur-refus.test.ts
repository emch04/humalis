import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { jouer } from './aide-serveur-produit.js';

const SOURCE = `serveur "commerce" :
    refus dans "message"
    texte du refus introuvable "Introuvable." en anglais "Not found."
    texte du refus interdit "Tu n'as pas accès à cette boutique." en anglais "You do not have access to this shop."
    texte du refus donnees "Données invalides : {champs}." en anglais "Invalid data: {champs}."
    texte du refus session "Connexion requise." en anglais "Sign-in required."
    texte du refus csrf "Vérification refusée." en anglais "Verification failed."
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique :
        nom : texte
    donnee membre par boutique :
        compte : texte
        role : texte
    route "boutiques" a l'adresse "/boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
`;

const erreurs = (source: string) =>
  compiler(source)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => ({ message: d.message, ligne: d.ligne }));

describe('la forme et les textes des refus — compilation', () => {
  it('compile « refus dans "message" » et « texte du refus … en anglais … »', () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const srv = application!.serveurs[0]!;
    expect(srv.refusDans).toBe('message');
    expect(srv.textesRefus).toEqual({
      introuvable: { fr: 'Introuvable.', en: 'Not found.' },
      interdit: { fr: "Tu n'as pas accès à cette boutique.", en: 'You do not have access to this shop.' },
      donnees: { fr: 'Données invalides : {champs}.', en: 'Invalid data: {champs}.' },
      session: { fr: 'Connexion requise.', en: 'Sign-in required.' },
      csrf: { fr: 'Vérification refusée.', en: 'Verification failed.' },
    });
  });

  it('refuse une clé vide ou interdite, une sorte inconnue, un doublon ou un marqueur inconnu', () => {
    expect(erreurs(SOURCE.replace('refus dans "message"', 'refus dans ""')).some((e) => e.ligne === 2)).toBe(true);
    expect(erreurs(SOURCE.replace('refus dans "message"', 'refus dans "__proto__"')).some((e) => e.ligne === 2)).toBe(true);
    expect(erreurs(SOURCE.replace('refus dans "message"', 'refus dans "message"\n    refus dans "detail"')).some((e) => e.ligne === 3)).toBe(true);
    expect(erreurs(SOURCE.replace('texte du refus introuvable', 'texte du refus bizarre')).some((e) => e.ligne === 3)).toBe(true);
    expect(erreurs(SOURCE.replace('texte du refus introuvable "Introuvable." en anglais "Not found."', 'texte du refus introuvable "Introuvable."\n    texte du refus introuvable "Autre."')).some((e) => e.ligne === 4)).toBe(true);
    expect(erreurs(SOURCE.replace('{champs}', '{inconnu}')).some((e) => e.ligne === 5)).toBe(true);
    expect(erreurs(SOURCE.replace('"Introuvable."', '"Introuvable {champs}."')).some((e) => e.ligne === 3)).toBe(true);
  });
});

describe('la forme et les textes des refus — serveur produit', () => {
  it('applique la clé, les textes FR/EN selon Accept-Language et garde la forme du paquet pour session et anti-CSRF', () => {
    const r = jouer(
      SOURCE,
      'serveur-refus',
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
for (const nom of ['ada', 'bob', 'eve']) await usersStore.create({ email: nom + '@essai.test', role: 'membre', passwordHash });
const stockages = { ${stockages.map((n) => `${n}: creerStockageMemoire()`).join(', ')} };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
async function connecter(nom) {
  const rep = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: nom + '@essai.test', password: secret }) });
  const cookies = (rep.headers.getSetCookie ? rep.headers.getSetCookie() : [rep.headers.get('set-cookie') ?? '']).map((c) => c.split(';')[0]).filter(Boolean);
  const csrf = cookies.find((c) => c.startsWith('astratra_csrf='))?.split('=')[1] ?? '';
  return { jeton: (await rep.json()).data.token, cookie: cookies.join('; '), csrf };
}
async function appel(methode, chemin, { session, corps, cookie = false, csrf = true, langue = 'fr' } = {}) {
  const headers = { 'accept-language': langue, ...(corps !== undefined ? { 'content-type': 'application/json' } : {}) };
  if (session && !cookie) headers.authorization = 'Bearer ' + session.jeton;
  if (session && cookie) { headers.cookie = session.cookie; if (csrf) headers['x-csrf-token'] = session.csrf; }
  const rep = await fetch(base + chemin, { method: methode, headers, ...(corps !== undefined ? { body: JSON.stringify(corps) } : {}) });
  return { statut: rep.status, corps: await rep.json().catch(() => null) };
}
const [ada, bob, eve] = [await connecter('ada'), await connecter('bob'), await connecter('eve')];
const A = (await appel('POST', '/boutiques', { session: ada, corps: { nom: 'A' } })).corps.id;
await stockages.membre.creer({ boutique: A, compte: (await usersStore.findByEmail('bob@essai.test')).id, role: 'vendeur' });

const sortie = {
  introuvableFr: await appel('PATCH', '/boutiques/' + A, { session: eve, corps: { nom: 'X' } }),
  introuvableEn: await appel('PATCH', '/boutiques/' + A, { session: eve, corps: { nom: 'X' }, langue: 'en-US, fr;q=0.5' }),
  interditFr: await appel('PATCH', '/boutiques/' + A, { session: bob, corps: { nom: 'X' } }),
  interditEn: await appel('PATCH', '/boutiques/' + A, { session: bob, corps: { nom: 'X' }, langue: 'en' }),
  donneesFr: await appel('PATCH', '/boutiques/' + A, { session: ada, corps: { nom: 42 } }),
  donneesEn: await appel('PATCH', '/boutiques/' + A, { session: ada, corps: { nom: 42 }, langue: 'en' }),
  donneesNulFr: await appel('PATCH', '/boutiques/' + A, { session: ada, corps: { nom: 'a\\u0000b' } }),
  donneesFallbackFr: await appel('PATCH', '/boutiques/' + A, { session: ada, corps: { nom: 42 }, langue: 'es' }),
  sessionFr: await appel('GET', '/boutiques'),
  sessionEn: await appel('GET', '/boutiques', { langue: 'en' }),
  csrfFr: await appel('PATCH', '/boutiques/' + A, { session: ada, corps: { nom: 'X' }, cookie: true, csrf: false }),
  csrfEn: await appel('PATCH', '/boutiques/' + A, { session: ada, corps: { nom: 'X' }, cookie: true, csrf: false, langue: 'en' }),
  wafFr: await appel('POST', '/boutiques', { session: ada, corps: { nom: '<script>alert(1)</script>' } }),
};
console.log(JSON.stringify(sortie));
ecoute.close();
process.exit(0);
`,
      'memoire',
    );

    expect(r.introuvableFr).toEqual({ statut: 404, corps: { message: 'Introuvable.' } });
    expect(r.introuvableEn).toEqual({ statut: 404, corps: { message: 'Not found.' } });
    expect(r.interditFr).toEqual({ statut: 403, corps: { message: "Tu n'as pas accès à cette boutique." } });
    expect(r.interditEn).toEqual({ statut: 403, corps: { message: 'You do not have access to this shop.' } });
    expect(r.donneesFr).toEqual({ statut: 400, corps: { message: 'Données invalides : nom.' } });
    expect(r.donneesEn).toEqual({ statut: 400, corps: { message: 'Invalid data: nom.' } });
    expect(r.donneesNulFr).toEqual({ statut: 400, corps: { message: 'Données invalides : caracteres.' } });
    expect(r.donneesFallbackFr).toEqual({ statut: 400, corps: { message: 'Données invalides : nom.' } });
    expect(r.sessionFr).toEqual({ statut: 401, corps: { success: false, code: 'UNAUTHORIZED', message: 'Connexion requise.', error: 'Connexion requise.' } });
    expect(r.sessionEn).toEqual({ statut: 401, corps: { success: false, code: 'UNAUTHORIZED', message: 'Sign-in required.', error: 'Sign-in required.' } });
    expect(r.csrfFr).toEqual({ statut: 403, corps: { success: false, code: 'CSRF_INVALID', message: 'Vérification refusée.', error: 'Vérification refusée.' } });
    expect(r.csrfEn).toEqual({ statut: 403, corps: { success: false, code: 'CSRF_INVALID', message: 'Verification failed.', error: 'Verification failed.' } });
    expect(r.wafFr!.statut).toBe(403);
    expect(r.wafFr!.corps).toHaveProperty('message');
    expect(r.wafFr!.corps).not.toHaveProperty('erreur');
  }, 60_000);
});
