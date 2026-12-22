import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { vi } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { creerAppareil } from './cle-logicielle.js';

export const portLibre = () => new Promise<number>((ok) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address() as { port: number };
    s.close(() => ok(port));
  });
});

/** L'API existante (api.mjs), avec les vrais packs Astratra ; `origine` : l'adresse du site qui l'appelle. */
export async function lancerApi(env: Record<string, string> = {}, origine?: string): Promise<{ base: string; origine: string; enfant: ChildProcess; journal: () => Promise<string[]>; ordre: (nom: string) => Promise<unknown> }> {
  const dossier = dossierDEssai('humalis-api-existante');
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, 'package.json'), readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  installerSiBesoin(dossier);
  const port = await portLibre();
  const site = origine ?? `http://localhost:${port}`;
  const enfant = spawn('node', [fileURLToPath(new URL('./api.mjs', import.meta.url)), dossier, String(port), site], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let sortie = '';
  await new Promise<void>((pret, rate) => {
    const lire = (d: Buffer) => { sortie += d; if (sortie.includes('prête')) pret(); };
    enfant.stdout!.on('data', lire);
    enfant.stderr!.on('data', lire);
    enfant.once('exit', () => rate(new Error(sortie)));
  });
  const base = `http://localhost:${port}`;
  // Une connexion neuve à chaque ordre : l'API ferme une connexion restée muette, et un essai peut attendre longtemps un autre programme.
  const ordre = (nom: string) => fetch(`${base}/__${nom}`, { headers: { connection: 'close' } }).then((r) => r.json());
  return { base, origine: site, enfant, ordre, journal: () => ordre('journal') as Promise<string[]> };
}

export const PROGRAMME = (adresse: string) => `source "suivi" :
    adresse "${adresse}"
    enveloppe ""
    erreur dans "message"
    session astratra
    donnee probleme :
        id : texte
        titre : texte
    route "v1/organisations/:organisation/problemes" :
        lire une liste de probleme dans "problemes"
        creer probleme dans "probleme"
        supprimer probleme

page "accueil" :
    variable problemes = []
    titre "Problèmes"
    champ email "Email" avec obligatoire
    champ mot de passe "Mot de passe" avec obligatoire
    bouton "Entrer"
    quand l'utilisateur clique sur "Entrer" :
        se connecter avec champ "Email" et champ "Mot de passe"
        envoyer requete vers "v1/organisations/{"o1"}/problemes" de la source "suivi" dans problemes
    bouton "Entrer par clé"
    quand l'utilisateur clique sur "Entrer par clé" :
        se connecter par cle d'acces
    bouton "Ajouter une clé"
    quand l'utilisateur clique sur "Ajouter une clé" :
        ajouter cle d'acces
    bouton "Créer"
    quand l'utilisateur clique sur "Créer" :
        envoyer requete vers "v1/organisations/{"o1"}/problemes" de la source "suivi" avec titre = "Neuf"
        envoyer requete vers "v1/organisations/{"o1"}/problemes" de la source "suivi" dans problemes
    pour chaque p dans problemes :
        texte p.titre
`;

/** Juste assez d'une page pour les fenêtres du compte : des éléments, leurs enfants, un clic. */
class Element {
  enfants: any[] = [];
  style = { cssText: '' };
  hidden = false;
  open = false;
  parent?: Element;
  [cle: string]: any;
  constructor(public balise: string) {}
  append(...e: any[]) { for (const x of e) { if (x instanceof Element) x.parent = this; this.enfants.push(x); } }
  appendChild(e: any) { this.append(e); return e; }
  replaceChildren(...e: any[]) { this.enfants = []; this.append(...e); }
  remove() { if (this.parent) this.parent.enfants = this.parent.enfants.filter((x) => x !== this); }
  setAttribute(n: string, v: string) { this[n] = v; }
  addEventListener(n: string, f: any) { this['on' + n] = f; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  focus() {}
  tous(): Element[] { return this.enfants.filter((x): x is Element => x instanceof Element).flatMap((x) => [x, ...x.tous()]); }
  texte(): string { return this.hidden ? '' : [this.textContent ?? '', ...this.enfants.map((x) => (x instanceof Element ? x.texte() : String(x)))].filter(Boolean).join(' '); }
}

/** Le site produit, chargé comme dans un navigateur : ses cookies, ses fenêtres, et une clé d'accès logicielle. */
export async function chargerSite(api: { base: string; origine: string }) {
  const compilation = compiler(PROGRAMME(api.base));
  const fautes = compilation.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
  if (!compilation.application || fautes.length) throw new Error(fautes.join('\n'));
  const fichiers = genererProjetMoteur(compilation.application, { nom: 'suivi', adresse: api.origine, source: 'suivi.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-site-existante-'));
  for (const nom of ['serveur.js', 'compte-securise.js', 'session-active.js']) {
    const code = fichiers.get(`src/humalis/${nom}`);
    if (code !== undefined) writeFileSync(join(dossier, nom), code.replaceAll('import.meta.env', '({})'));
  }
  writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
  writeFileSync(join(dossier, 'moteur.js'), 'export const nettoyer = () => {};\nexport const signal = (v) => { let x = v; return { get v() { return x; }, set v(n) { x = n; } }; };\n');
  writeFileSync(join(dossier, 'outils.js'), 'export const afficherMessage = (...a) => globalThis.__messages.push(a[0]);\n');

  const messages: string[] = [];
  const appareil = creerAppareil(api.origine);
  const corps = new Element('body');
  const pots = new Map<string, { valeur: string; cache: boolean }>();
  const natif = globalThis.fetch;
  vi.stubGlobal('__messages', messages);
  vi.stubGlobal('PublicKeyCredential', class {});
  vi.stubGlobal('navigator', { credentials: appareil, platform: 'Essai' });
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('document', {
    createElement: (b: string) => new Element(b), body: corps,
    get cookie() { return [...pots].filter(([, p]) => !p.cache).map(([n, p]) => `${n}=${p.valeur}`).join('; '); },
  });
  vi.stubGlobal('fetch', async (adresse: string, options: RequestInit = {}) => {
    const entetes = new Headers(options.headers);
    entetes.set('origin', api.origine);
    if (pots.size) entetes.set('cookie', [...pots].map(([n, p]) => `${n}=${p.valeur}`).join('; '));
    const r = await natif(adresse, { ...options, headers: entetes });
    for (const c of r.headers.getSetCookie()) {
      const [paire, ...reste] = c.split(';');
      const egal = paire!.indexOf('=');
      pots.set(paire!.slice(0, egal), { valeur: paire!.slice(egal + 1), cache: /httponly/i.test(reste.join(';')) });
    }
    return r;
  });
  const { serveur, utilisateur } = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as { serveur: any; utilisateur: any };
  const fenetres = () => corps.enfants.filter((e: Element) => e.balise === 'dialog' && e.open) as Element[];
  const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms));
  return {
    serveur, utilisateur, messages, appareil, fenetres, fichiers,
    /** Attend une fenêtre, et rend ce qu'elle dit. */
    async fenetre(): Promise<Element> {
      for (let i = 0; i < 200 && !fenetres().length; i++) await pause(10);
      if (!fenetres().length) throw new Error('aucune fenêtre ; messages : ' + messages.join(' | '));
      return fenetres()[0]!;
    },
    /** Touche un bouton d'une fenêtre, par son nom. */
    toucher(fenetre: Element, nom: string) {
      const b = fenetre.tous().find((e) => e.balise === 'button' && (e.textContent === nom || e['aria-label'] === nom));
      if (!b) throw new Error(`pas de bouton « ${nom} » : ${fenetre.texte()}`);
      const formulaire = fenetre.tous().find((e) => e.balise === 'form' && e.tous().includes(b));
      return b.type === 'submit' && formulaire ? formulaire.onsubmit({ preventDefault() {} }) : b.onclick?.({ preventDefault() {} });
    },
    saisir(fenetre: Element, valeur: string) { fenetre.tous().find((e) => e.balise === 'input')!.value = valeur; },
    lire: () => serveur.lire('v1/organisations/o1/problemes', [], { source: 'suivi', dans: 'problemes' }) as Promise<{ id: string; titre: string }[]>,
    creer: (titre: string, options = {}) => serveur.envoyer('v1/organisations/o1/problemes', { titre }, undefined, { source: 'suivi', dans: 'probleme', ...options }),
  };
}
