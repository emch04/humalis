import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';

/**
 * Le premier envoi d'une visite. Un formulaire de contact n'a rien lu sur le serveur avant : la page n'a pas encore le
 * jeton CSRF, le serveur répondait 403 et le visiteur lisait « Le serveur n'a pas répondu ». Le serveur donne le jeton
 * avec son refus : l'envoi repart une fois avec lui.
 */
const SOURCE = `serveur "contact" :
    donnee mot :
        texte : texte
    route "mots" :
        tout le monde peut lire mot
        tout le monde peut creer mot

page "accueil" :
    titre "Contact"
    formulaire "mot" :
        champ "Message" avec obligatoire
        bouton "Envoyer"
    quand le formulaire "mot" est soumis :
        envoyer requete vers "mots" avec texte = champ "Message"
        afficher "Merci"
`;

/** Une fonction du code produit, de son nom à son accolade fermante en début de ligne. */
function extraire(code: string, debut: RegExp): string {
  const lignes = code.split('\n');
  const de = lignes.findIndex((l) => debut.test(l));
  expect(de, String(debut)).toBeGreaterThanOrEqual(0);
  const retrait = /^ */.exec(lignes[de]!)![0];
  const a = lignes[de]!.trimEnd().endsWith('{') ? lignes.findIndex((l, i) => i > de && (l === `${retrait}}` || l === `${retrait}};`)) : de;
  return lignes.slice(de, a + 1).join('\n');
}

type Envoi = { jeton: string | null; type: string | null; corps: unknown };

/** Joue l'envoi du code produit contre un serveur qui pose son jeton avec chaque réponse, refus compris. */
async function jouer(code: string, outils: RegExp[], cookie: string, refuseToujours = false) {
  const envois: Envoi[] = [];
  const document = { cookie };
  const fetch = async (_url: string, options: { headers: Headers; body: unknown }) => {
    const jeton = new Headers(options.headers).get('x-csrf-token');
    envois.push({ jeton, type: new Headers(options.headers).get('content-type'), corps: options.body });
    document.cookie ||= 'astratra_csrf=abc%2B1';
    return { status: jeton && !refuseToujours ? 201 : 403 };
  };
  const envoyer = new Function('document', 'fetch', `${outils.map((o) => extraire(code, o)).join('\n')}\nreturn envoyerAvecJeton;`)(document, fetch) as (url: string, options: unknown) => Promise<{ status: number }>;
  const reponse = await envoyer('/api/mots', { method: 'POST', headers: new Headers({ 'Content-Type': 'application/json' }), body: '{"texte":"Bonjour"}' });
  return { statut: reponse.status, envois };
}

const { application, diagnostics } = compiler(SOURCE);
const options = { nom: 'contact', source: 'contact.humalis' };
const statique = [...genererProjetStatique(application!, options).values()].find((c) => typeof c === 'string' && c.includes('envoyerAvecJeton')) as string;
const moteur = genererProjetMoteur(application!, options).get('src/humalis/serveur.js') as string;

describe.each([
  ['le moteur web', moteur, [/^const csrf =/, /^const ajouterCsrf =/, /^async function envoyerAvecJeton/]],
  ['le site statique', statique, [/^ +function jetonCsrf/, /^ +async function envoyerAvecJeton/]],
] as [string, string, RegExp[]][])('le premier envoi d’une visite, %s', (_nom, code, outils) => {
  it('repart avec le jeton que le serveur vient de donner', async () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const r = await jouer(code, outils, '');
    expect(r.statut).toBe(201);
    expect(r.envois).toEqual([{ jeton: null, type: 'application/json', corps: '{"texte":"Bonjour"}' }, { jeton: 'abc+1', type: 'application/json', corps: '{"texte":"Bonjour"}' }]);
  });
  it('ne repart qu’une fois, et jamais quand la page avait déjà son jeton', async () => {
    expect((await jouer(code, outils, '', true)).envois).toHaveLength(2);
    expect((await jouer(code, outils, 'astratra_csrf=deja', true)).envois).toHaveLength(1);
  });
  it('sert à l’envoi du formulaire', () => {
    expect(code.match(/envoyerAvecJeton/g)!.length).toBeGreaterThan(1);
  });
});

describe('un envoi du site statique', () => {
  it('garde ses en-têtes, jeton anti-robots compris', () => {
    const entetes = new Function('document', `${extraire(statique, /^ +function entetes/)}\n${extraire(statique, /^ +function jetonCsrf/)}\nreturn entetes;`)({ cookie: 'astratra_csrf=abc' }) as (plus?: Record<string, string>) => Headers;
    expect(Object.fromEntries(entetes({ 'x-human-token': 'humain' }))).toEqual({ 'content-type': 'application/json', 'x-csrf-token': 'abc', 'x-human-token': 'humain' });
    expect(statique).not.toMatch(/\.\.\.entetes\(/);
  });
});
