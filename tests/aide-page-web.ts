import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';

export type Reponse = { statut?: number; corps?: unknown; /** La réponse telle quelle. */ texte?: string; coupure?: true; attente?: number };

/**
 * Une page du site produit, jouée sans navigateur : ses événements et son vrai transport (src/humalis/serveur.js), devant
 * des réponses choisies. Le dessin est remplacé par le strict nécessaire ; les signaux, eux, gardent leur valeur.
 */
export async function pageJouable(source: string, repondre: (methode: string, chemin: string, corps: unknown, entetes?: Headers) => Reponse, nom = 'accueil', composant?: { nom: string; proprietes: Record<string, unknown> }, /** Un vrai serveur : le cookie de la personne, et ce que le navigateur garde d'une ouverture à l'autre. */ reel?: { cookie: () => string; garde: Map<string, string> }) {
  const compilation = compiler(source);
  const fautes = compilation.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
  if (!compilation.application || fautes.length) throw new Error(fautes.join('\n'));
  const fichiers = genererProjetMoteur(reel ? pourLaCible(compilation.application, 'web') : compilation.application, { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-page-web-'));
  // Un composant se joue comme une page : sa fonction reçoit ses propriétés, que l'essai peut changer.
  const page = (composant ? (fichiers.get('src/humalis/composants.js') as string).replaceAll("from './", "from '../humalis/") : fichiers.get(`src/couches/${nom}.js`)) as string;
  const noms = (module: string) => [...page.matchAll(new RegExp(`import \\{([^}]*)\\} from '\\.\\./humalis/${module}\\.js'`, 'g'))].flatMap((m) => m[1]!.split(',').map((x) => x.trim().split(' as ')[0]!)).filter(Boolean);
  const bouchons: Record<string, string> = {
    signal: '(v) => { const s = { get v() { return v; }, set v(n) { if (Object.is(n, v)) return; v = n; globalThis.__page.rejouer(); }, get x() { return v; } }; globalThis.__page?.boites?.push(s); return s; }', lecture: '(f) => ({ get v() { return f(); } })', calcul: '(f) => f', jourLocal: '(t) => t',
    ecouter: '(element, genre, f) => { globalThis.__page.evenements.push([genre, f]); }', soumettre: '(element, f) => { globalThis.__page.evenements.push(["soumission", f]); }', effet: '(f) => { globalThis.__page.effets.push(f); f(); }', modele: '(element, champ) => { globalThis.__page.champs.push(champ); }',
    horsLigne: '() => globalThis.__page.horsLigne?.[0] ?? false', derniereLecture: '() => globalThis.__page.horsLigne?.[1] ?? null', noterHorsLigne: '(...a) => { globalThis.__page.horsLigne = a; }',
    heureLocaleHumalis: '(t) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })',
    afficherMessage: '(...a) => { globalThis.__page.messages.push([a[1] ?? "info", String(a[0])]); }', confirmer: 'async () => true',
    // Les listes, comme outils.js les change : ces quatre-là suffisent aux pages jouées devant un vrai serveur.
    ...(reel ? { egauxHumalis: '(a, b) => JSON.stringify(a) === JSON.stringify(b)', elementHumalis: '(rang, l) => l[rang - 1]', avecElementHumalis: '(l, rang, v) => l.map((x, i) => (i === rang - 1 ? v : x))', retirerPremier: '(l, v) => { const i = l.findIndex((x) => JSON.stringify(x) === JSON.stringify(v)); return l.filter((_, j) => j !== i); }' } : {}),
    ...(reel ? { chaque: '(r, liste, g, faire) => { globalThis.__page.boucles.push(faire); }' } : {}),
    seRelire: '(f) => { (globalThis.__page.relus ??= []).push(f); }', relireLaPage: 'async () => { await Promise.all((globalThis.__page.relus ?? []).map((f) => f())); }',
    planificateur: '() => (f) => { globalThis.__page.planifiees.push(f); return () => {}; }',
  };
  const ecrire = (chemin: string, texte: string) => writeFileSync(join(dossier, chemin), texte);
  const module = (liste: string[]) => [...new Set(liste)].map((n) => `export const ${n} = ${bouchons[n] ?? '(...a) => undefined'};`).join('\n');
  ecrire('package.json', '{ "type": "module" }');
  ecrire('serveur.js', (fichiers.get('src/humalis/serveur.js') as string).replaceAll('import.meta.env', '({})').replace(/^import \{ createSessionClient, SessionExpiredError \} from '@astratra\/client';$/m, 'class SessionExpiredError extends Error {}\nconst createSessionClient = (o) => ({ request: (c, f) => o.request(c, f), fetch: (c, f) => f(), call: (c, f) => f() });'));
  // Ce que le transport importe d'autre (les fenêtres du compte, la session suivie) ne se joue pas ici.
  for (const [, importes, nomModule] of (fichiers.get('src/humalis/serveur.js') as string).matchAll(/import \{([^}]*)\} from '\.\/([\w-]+)\.js'/g)) {
    if (!['moteur', 'outils'].includes(nomModule!)) ecrire(`${nomModule}.js`, importes!.split(',').map((x) => `export const ${x.trim().split(' as ')[0]} = () => ({});`).join('\n'));
  }
  ecrire('moteur.js', module([...noms('moteur'), 'signal', 'nettoyer']));
  ecrire('outils.js', module([...noms('outils'), 'afficherMessage', 'noterHorsLigne']));
  for (const autre of [...page.matchAll(/from '\.\.\/humalis\/([\w-]+)\.js'/g)].map((m) => m[1]!)) if (!['serveur', 'moteur', 'outils'].includes(autre)) ecrire(`${autre}.js`, module(noms(autre)));
  ecrire('page.js', page.replaceAll("'../humalis/", "'./"));

  let rejoue = false;
  // Un signal change : les effets se rejouent, une fois (ils en changent eux-mêmes).
  const rejouer = () => {
    if (rejoue) return;
    rejoue = true;
    try { for (const f of etat.effets) f(); } finally { rejoue = false; }
  };
  const etat = { rejouer, boites: [] as { v: unknown }[], champs: [] as { v: unknown }[], messages: [] as [string, string][], evenements: [] as [string, (...a: unknown[]) => unknown][], effets: [] as (() => void)[], planifiees: [] as (() => unknown)[], boucles: [] as ((r: unknown, element: unknown, rang: unknown) => void)[] };
  const recus: [string, string, unknown][] = [];
  vi.stubGlobal('__page', etat);
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const garde = reel?.garde;
  vi.stubGlobal('localStorage', garde ? new Proxy({ getItem: (c: string) => garde.get(c) ?? null, setItem: (c: string, v: string) => void garde.set(c, v), removeItem: (c: string) => void garde.delete(c) }, { ownKeys: () => [...garde.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }) : { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('document', { cookie: 'astratra_csrf=x', hidden: false, addEventListener: (nom: string, f: () => void) => globalThis.addEventListener?.(nom, f) });
  const vraiFetch = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: string, o: RequestInit = {}) => {
    if (reel) return vraiFetch(url, { ...o, headers: { ...Object.fromEntries(new Headers(o.headers)), cookie: o.credentials === 'omit' ? '' : reel.cookie() } });
    const chemin = new URL(url, 'http://localhost').pathname, corps = typeof o.body === 'string' ? JSON.parse(o.body) : undefined;
    recus.push([o.method ?? 'GET', chemin, corps]);
    const r = repondre(o.method ?? 'GET', chemin, corps, new Headers(o.headers));
    if (r.attente) await new Promise((fin) => setTimeout(fin, r.attente));
    if (r.coupure) throw new TypeError('Failed to fetch');
    if (r.texte !== undefined) return new Response(r.texte, { status: r.statut ?? 200 });
    return new Response(r.corps === undefined ? (r.statut ?? 200) < 400 ? '{}' : '{"erreur":"refusé"}' : JSON.stringify(r.corps), { status: r.statut ?? 200 });
  });
  const importe = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'page.js')).href)) as Record<string, (r: unknown, adresse: unknown) => { auChargement?: () => Promise<void> } | undefined>;
  const { signal } = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'moteur.js')).href)) as { signal: (v: unknown) => { v: unknown } };
  const proprietes = Object.fromEntries(Object.entries(composant?.proprietes ?? {}).map(([n, v]) => [n, signal(v)]));
  // Les boîtes des champs seulement, dans l'ordre où la page les écrit.
  etat.boites.length = 0;
  const options = importe[composant?.nom ?? 'default']!(new Proxy({}, { get: () => ({}) }), composant ? proprietes : {});
  return {
    ...etat, adresses: { partages: pathToFileURL(join(dossier, 'partages.js')).href }, recus, page, boites: etat.boites.filter((_, i) => /^champ/.test([...page.matchAll(/const (\w+) = signal\(/g)][i]?.[1] ?? '')), fichiers, proprietes,
    /** Ce que garde une variable de la page. */
    valeur: (nom: string) => etat.boites[[...page.matchAll(/const (\w+) = signal\(/g)].findIndex((m) => m[1] === nom)]?.v,
    /** La session lue une première fois, comme au chargement du site. */
    preparer: async (o?: { attendre: boolean }) => { await ((await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as { relireSession?: (o?: object) => Promise<void> }).relireSession?.(o); },
    /** « quand la page se charge », que le moteur joue une fois la page posée. */
    charger: async () => options?.auChargement?.(),
    /** Joue l'événement d'une ligne de liste (« quandCliqueLire »), sur cet élément et ce rang. */
    async jouerLigne(fonction: string, element: unknown, rang: number) {
      const avant = etat.evenements.length;
      for (const faire of etat.boucles) faire(new Proxy({}, { get: () => ({}) }), signal(element), signal(rang));
      const trouvee = etat.evenements.splice(avant).find(([, f]) => String(f).includes(`${fonction}(`))?.[1];
      if (!trouvee) throw new Error(`pas d'événement « ${fonction} » dans la liste`);
      etat.messages.length = 0;
      await trouvee();
      return etat.messages.map(([genre, texte]) => `${genre} ${texte}`);
    },
    /** Joue l'événement d'un bouton ou d'un formulaire, par le nom de sa fonction (« quandCliqueCreer »). */
    async jouer(fonction: string) {
      const trouvee = etat.evenements.find(([, f]) => f.name === fonction)?.[1];
      if (!trouvee) throw new Error(`pas d'événement « ${fonction} » : ${etat.evenements.map(([, f]) => f.name).join(', ')}`);
      etat.messages.length = 0;
      await trouvee();
      return etat.messages.map(([genre, texte]) => `${genre} ${texte}`);
    },
  };
}
