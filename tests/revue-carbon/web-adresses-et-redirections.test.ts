import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { COMPTE_SECURISE_JS } from '../../src/cibles/commun/donnees-comptes-web.js';
import { SESSION_ACTIVE_JS } from '../../src/cibles/commun/session-active-web.js';
import { MOTEUR_JS } from '../../src/cibles/moteur/execution.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { serveurJs } from '../../src/cibles/moteur/serveur.js';
import { adresseDangereuse } from '../../src/cibles/statique/html.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';

const signalUrl =
  'data:text/javascript,' +
  encodeURIComponent('export const nettoyer = () => {}; export const signal = (v) => ({ get v() { return v; }, set v(n) { v = n; } });');
const outilsStubUrl =
  'data:text/javascript,' +
  encodeURIComponent('export const afficherMessage = (...args) => (globalThis.__messages ??= []).push(args);');
const clientStubUrl =
  'data:text/javascript,' +
  encodeURIComponent(
    'export class SessionExpiredError extends Error {}\nexport const createSessionClient = ({ request }) => ({ call: (_c, f) => request("", f) });',
  );

async function chargerServeurJs(code: string) {
  const prepare = code
    .replace("'./moteur.js'", JSON.stringify(signalUrl))
    .replace("'./outils.js'", JSON.stringify(outilsStubUrl))
    .replace("'@astratra/client'", JSON.stringify(clientStubUrl))
    .replace("'./compte-securise.js'", JSON.stringify('data:text/javascript,' + encodeURIComponent(COMPTE_SECURISE_JS)))
    .replace("'./session-active.js'", JSON.stringify('data:text/javascript,' + encodeURIComponent(SESSION_ACTIVE_JS)))
    .replaceAll('import.meta.env', '({})');
  return import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(prepare)}#${Math.random()}`) as Promise<{
    utilisateur: { payer: (adresse: string, id: string, dansUnEssai?: boolean) => Promise<boolean> };
  }>;
}

function fauxElement(tag: string) {
  const attrs = new Map<string, string>();
  return {
    tagName: tag.toUpperCase(),
    value: '',
    checked: false,
    selected: false,
    children: [] as unknown[],
    setAttribute: (k: string, v: string) => void attrs.set(k, String(v)),
    getAttribute: (k: string) => attrs.get(k) ?? null,
    hasAttribute: (k: string) => attrs.has(k),
    removeAttribute: (k: string) => void attrs.delete(k),
    addEventListener: () => {},
    append: (...n: unknown[]) => void n,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as Record<string, unknown>).__messages;
});

describe('C9 — validation des adresses de paiement, liens externes interpolés et attributs HTML/DOM', () => {
  it('utilisateur.payer refuse une URL javascript:, data: ou http:// non locale renvoyée par une API tierce', async () => {
    const { application } = compiler(`source "api" :
    adresse "https://api.tiers.exemple"
    session astratra

page "accueil" :
    titre "Accueil"
`);
    const code = serveurJs({ application: application!, session: true, sessionDuServeur: false });
    const assignes: string[] = [];
    vi.stubGlobal('document', { cookie: 'astratra_csrf=jeton', documentElement: { lang: 'fr' }, addEventListener: () => {} });
    vi.stubGlobal('location', { pathname: '/panier', assign: (u: string) => assignes.push(u) });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });

    const reponses = [
      'javascript:alert(document.domain)',
      'data:text/html,<script>alert(1)</script>',
      'http://attaquant.exemple.test/faux-paiement',
      'https://paiement.tiers.exemple/session/ok',
    ];
    let rang = 0;
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ url: reponses[rang++] }), { status: 200 }));

    const { utilisateur } = await chargerServeurJs(code);
    expect(await utilisateur.payer('/api/commandes/:id/payer', 'cmd-1')).toBe(false);
    expect(await utilisateur.payer('/api/commandes/:id/payer', 'cmd-2')).toBe(false);
    expect(await utilisateur.payer('/api/commandes/:id/payer', 'cmd-3')).toBe(false);
    expect(assignes).toEqual([]);

    expect(await utilisateur.payer('/api/commandes/:id/payer', 'cmd-4')).toBe(true);
    expect(assignes).toEqual(['https://paiement.tiers.exemple/session/ok']);
  });

  it('les liens externes interpolés encodent les segments avant ? (pas de détournement d’hôte ni de bcc mailto:) et filtrent //hôte et " {adresse}"', () => {
    const source = `page "accueil" :
    variable boutique = "@attaquant.test#"
    variable courriel = "bob@exemple.fr?bcc=espion@attaquant.test&attach=/etc/passwd"
    variable libre = "//attaquant.test/piege"
    variable avec_espace = "javascript:alert(1)"
    titre "Accueil"
    lien "Boutique" vers "https://app-{boutique}.exemple.fr/catalogue"
    lien "Écrire" vers "mailto:{courriel}"
    lien "Libre" vers "{libre}"
    lien "Espace" vers " {avec_espace}"
`;
    const fichiers = genererProjetMoteur(compiler(source).application!, { nom: 'app', source: 'app.humalis' });
    const couche = fichiers.get('src/couches/accueil.js')!;

    // Extraire les 4 fonctions fléchées passées à attribut(r[i], 'href', () => ...)
    const expressions = [...couche.matchAll(/attribut\(r\[\d+\], 'href', \(\) => ([^\n]+)\);/g)].map((m) => m[1]!);
    expect(expressions).toHaveLength(4);

    const contexte = {
      boutique: { v: '@attaquant.test#' },
      courriel: { v: 'bob@exemple.fr?bcc=espion@attaquant.test&attach=/etc/passwd' },
      libre: { v: '//attaquant.test/piege' },
      avecEspace: { v: 'javascript:alert(1)' },
    };
    const evaluerHref = (expr: string) =>
      new Function('boutique', 'courriel', 'libre', 'avecEspace', `return (${expr});`)(
        contexte.boutique,
        contexte.courriel,
        contexte.libre,
        contexte.avecEspace,
      ) as string;

    const hrefBoutique = evaluerHref(expressions[0]!);
    expect(hrefBoutique).toBe('https://app-%40attaquant.test%23.exemple.fr/catalogue');
    let hoteDetourne: string | null = null;
    try {
      hoteDetourne = new URL(hrefBoutique).hostname;
    } catch {
      hoteDetourne = null;
    }
    expect(hoteDetourne).not.toBe('attaquant.test');

    contexte.boutique.v = 'kinshasa';
    expect(new URL(evaluerHref(expressions[0]!)).hostname).toBe('app-kinshasa.exemple.fr');

    const hrefCourriel = evaluerHref(expressions[1]!);
    expect(hrefCourriel).not.toContain('?bcc=');
    expect(hrefCourriel).not.toContain('&attach=');

    const hrefLibre = evaluerHref(expressions[2]!);
    expect(hrefLibre).toBe('#');

    const hrefEspace = evaluerHref(expressions[3]!);
    expect(hrefEspace).toBe('#');
  });

  it('un chemin garde ses « / », un numéro son « + », un courriel son « @ », et « https://{site} » son hôte', () => {
    const href = (adresse: string, valeur: string): string => {
      const c = compiler(`page "accueil" :\n    variable v = "x"\n    titre "A"\n    lien "L" vers "${adresse}"\n`);
      const couche = genererProjetMoteur(c.application!, { nom: 'app', source: 'app.humalis' }).get('src/couches/accueil.js')!;
      const expression = /attribut\(r\[\d+\], 'href', \(\) => ([^\n]+)\);/.exec(couche)![1]!;
      return new Function('v', `return (${expression});`)({ v: valeur }) as string;
    };
    expect(href('tel:{v}', '+33612345678')).toBe('tel:+33612345678');
    expect(href('mailto:{v}', 'a+b@exemple.fr')).toBe('mailto:a+b@exemple.fr');
    expect(href('mailto:{v}', 'a@exemple.fr?bcc=b@x.fr')).toBe('mailto:a@exemple.fr%3Fbcc%3Db@x.fr');
    expect(href('https://exemple.fr/{v}', 'docs/guide été')).toBe('https://exemple.fr/docs/guide%20%C3%A9t%C3%A9');
    expect(href('https://exemple.fr/{v}', '//x.fr?a=1#b')).toBe('https://exemple.fr///x.fr%3Fa%3D1%23b');
    expect(href('https://{v}', 'exemple.fr:8080/a?b=1')).toBe('https://exemple.fr:8080/a?b=1');
    expect(href('https://{v}/contact', 'exemple.fr')).toBe('https://exemple.fr/contact');
    expect(href('https://{v}.exemple.fr/', 'x.test/')).toBe('https://x.test%2F.exemple.fr/');
    expect(href('https://exemple.fr/r?q={v}', 'a/b&c')).toBe('https://exemple.fr/r?q=a%2Fb%26c');
  });

  it('adresseDangereuse, poser(), creer() et avatar filtrent javascript: et data: exécutables (data:image/svg+xml sur href, javascript: sur avatar)', async () => {
    // 1. HTML statique : data:image/svg+xml et data:application/xhtml+xml interdits sur href et src d'iframe, data:image/png permis sur src d'image
    expect(adresseDangereuse('href', 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')).toBe(true);
    expect(adresseDangereuse('action', 'data:text/plain,x')).toBe(true);
    expect(adresseDangereuse('src', 'data:application/xhtml+xml,<html/>')).toBe(true);
    expect(adresseDangereuse('src', 'data:image/png;base64,iVBORw0KGgo=')).toBe(false);

    // 2. Moteur execution.ts poser()
    const modMoteur = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(MOTEUR_JS)}#${Math.random()}`)) as {
      attribut: (el: ReturnType<typeof fauxElement>, nom: string, f: () => unknown) => void;
    };
    const lien = fauxElement('a');
    modMoteur.attribut(lien, 'href', () => 'data:image/svg+xml,<svg onload="alert(1)"/>');
    expect(lien.getAttribute('href')).toBeNull();

    const img = fauxElement('img');
    modMoteur.attribut(img, 'src', () => 'data:image/png;base64,iVBORw0KGgo=');
    expect(img.getAttribute('src')).toBe('data:image/png;base64,iVBORw0KGgo=');

    // 3. Avatar avec photo piégée ("javascript:alert(1)") sur moteur et statique
    const progAvatar = `page "accueil" :
    variable photo_piegee = "javascript:alert(1)"
    titre "Accueil"
    avatar "Alice" avec photo "{photo_piegee}"
`;
    const appAvatar = compiler(progAvatar).application!;
    const fichiersMoteur = genererProjetMoteur(appAvatar, { nom: 'av', source: 'av.humalis' });
    const coucheMoteur = fichiersMoteur.get('src/couches/accueil.js')!;
    expect(coucheMoteur).toContain('imageDuSite(`${photoPiegee.v}`)');

    const outilsCode = fichiersMoteur.get('src/humalis/outils.js')!.replace("'./moteur.js'", JSON.stringify('data:text/javascript,' + encodeURIComponent(MOTEUR_JS)));
    vi.stubGlobal('document', {
      documentElement: { dataset: {} },
      createElement: (tag: string) => fauxElement(tag),
      addEventListener: () => {},
    });
    const modOutils = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(outilsCode)}#${Math.random()}`)) as {
      creer: (tag: string, attrs: Record<string, unknown>) => ReturnType<typeof fauxElement>;
    };
    const imgAvatar = modOutils.creer('img', { src: 'javascript:alert(1)' });
    expect(imgAvatar.getAttribute('src')).toBeNull();

    const fichiersStatique = genererProjetStatique(appAvatar, { nom: 'av', source: 'av.humalis' });
    expect(fichiersStatique.get('index.html')!).not.toContain('javascript:alert(1)');
    expect(fichiersStatique.get('pages/accueil.js')!).toContain('imageDuSite(`${photoPiegee}`)');
  });
});
