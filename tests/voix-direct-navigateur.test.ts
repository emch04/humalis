import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serveurDirect, sonPur, type Conversation, type ServeurDirect } from './aide-serveur-direct.js';
import { construireWeb, playwright, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

// Une vraie page produite, dans un vrai navigateur, avec un faux micro et un faux serveur de conversation.
// HUMALIS_MOTEUR_ESSAI=firefox ou webkit pour les autres navigateurs.

const PROGRAMME = (port: number) => [
  'source "api" :', `    adresse "http://127.0.0.1:${port}/v1"`, '    route "assistant/direct" :', '        parler en direct', '',
  'page "accueil" :', '    variable appel = rien', '    variable numero = "c1"',
  '    variable messages = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30"]',
  '    bouton "En direct"', '    quand l\'utilisateur clique sur "En direct" :',
  '        parler en direct avec "assistant/direct" de la source "api" dans appel avec conversation = numero',
  '    bouton "Raccrocher"', '    quand l\'utilisateur clique sur "Raccrocher" :', '        raccrocher',
  '    bouton "Couper"', '    quand l\'utilisateur clique sur "Couper" :', '        couper micro',
  '    bouton "Activer"', '    quand l\'utilisateur clique sur "Activer" :', '        activer micro',
  '    bouton "Chut"', '    quand l\'utilisateur clique sur "Chut" :', '        couper la parole',
  '    lien "Ailleurs" vers "ailleurs"',
  '    si appel n\'est pas rien :', '        texte "[etat {appel.etat}]"', '        texte "[entendu {appel.entendu}]"', '        texte "[dit {appel.dit}]"', '        texte "[niveau {appel.niveau}]"', '        texte "[fin {appel.fin}]"',
  '    si micro est coupe :', '        texte "micro coupé"',
  '    ligne avec hauteur ecran :', '        colonne "fil" avec defilement interne depuis le bas :', '            pour chaque m dans messages :', '                texte "Message {m}"',
  '    si "fil" est remonte :', '        bouton "Revenir en bas"', '        quand l\'utilisateur clique sur "Revenir en bas" :', '            aller en bas de "fil"',
  '', 'page "ailleurs" :', '    texte "Une autre page"',
].join('\n');

/** « partout » : l'appel suit la personne de page en page. */
const PARTOUT = (port: number) => [
  'source "api" :', `    adresse "http://127.0.0.1:${port}/v1"`, '    route "assistant/direct" :', '        parler en direct', '',
  'variable appel = rien avec partagee', '',
  'page "accueil" :', '    bouton "En direct"', '    quand l\'utilisateur clique sur "En direct" :', '        parler en direct partout avec "assistant/direct" de la source "api" dans appel',
  '    lien "Ailleurs" vers "ailleurs"', '    si appel n\'est pas rien :', '        texte "[accueil {appel.etat}]"', '        texte "[duree {appel.duree}]"', '',
  'page "ailleurs" :', '    texte "Une autre page"', '    champ "Message"',
  '    bouton "Envoyer"', '    quand l\'utilisateur clique sur "Envoyer" :', '        ecrire champ "Message" pendant l\'appel', '        vider champ "Message"',
  '    bouton "Raccrocher"', '    quand l\'utilisateur clique sur "Raccrocher" :', '        raccrocher',
  '    lien "Retour" vers "accueil"', '    si appel n\'est pas rien :', '        texte "[ailleurs {appel.etat}]"', '        texte "[duree {appel.duree}]"', '        texte "[entendu {appel.entendu}]"', '        texte "[fin {appel.fin}]"',
].join('\n');

describe.skipIf(SANS_NAVIGATEUR)('parler en direct, dans un navigateur', () => {
  const moteur = process.env.HUMALIS_MOTEUR_ESSAI ?? 'chromium';
  let serveur: ServeurDirect, site: Site, sitePartout: Site, nav: any;
  let accueil: (c: Conversation) => void = (c) => c.envoyer({ type: 'ready' });
  beforeAll(async () => {
    serveur = await serveurDirect((c) => accueil(c));
    site = await servir(await construireWeb(`voix-direct-${moteur}`, projetWeb(PROGRAMME(serveur.port))), { entetes: false });
    sitePartout = await servir(await construireWeb(`voix-partout-${moteur}`, projetWeb(PARTOUT(serveur.port))), { entetes: false });
    const p = playwright() as any;
    nav = await p[moteur].launch(moteur === 'chromium' ? { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } : moteur === 'firefox' ? { firefoxUserPrefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } } : {});
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); await sitePartout?.fermer(); await serveur?.arreter(); });

  const ouvrir = async (options: { refus?: boolean; partout?: boolean } = {}) => {
    const page = await (await nav.newContext({ viewport: { width: 500, height: 700 } })).newPage();
    const fautes: string[] = [];
    page.on('pageerror', (e: Error) => fautes.push(e.message));
    // WebKit de Playwright n'a pas de micro : un son fabriqué dans la page en tient lieu (posé sur le prototype : WebKit oublie ce qui est posé sur l’objet).
    if (moteur === 'webkit' && !options.refus) await page.addInitScript(() => {
      MediaDevices.prototype.getUserMedia = async () => { const c = new AudioContext(), o = c.createOscillator(), d = c.createMediaStreamDestination(); void c.resume(); o.connect(d); o.start(); return d.stream; };
    });
    if (options.refus) await page.addInitScript(() => { MediaDevices.prototype.getUserMedia = async () => { throw new DOMException('non', 'NotAllowedError'); }; });
    await page.goto(options.partout ? sitePartout.url : site.url);
    const avant = serveur.conversations.length;
    // La page est déjà dessinée avant que ses gestes soient branchés, on attend un peu.
    const vivante = async () => { await page.waitForLoadState('networkidle'); await page.waitForTimeout(300); };
    await vivante();
    const clic = (nom: string) => page.getByRole('button', { name: nom, exact: true }).click();
    const lit = (texte: string) => page.getByText(texte).first().waitFor({ timeout: 8000 });
    return { page, vivante, fautes, clic, lit, nouvelles: () => serveur.conversations.slice(avant), attendre: async (quoi: () => boolean) => { await expect.poll(quoi, { timeout: 8000 }).toBe(true); } };
  };

  it('écoute, entend, réfléchit, parle, se coupe et raccroche', async () => {
    const s = await ouvrir();
    await s.clic('En direct');
    await s.lit('[etat ecoute]');
    const c = s.nouvelles()[0]!;
    expect(c.url).toBe('/v1/assistant/direct?conversation=c1&lang=fr');
    await s.attendre(() => c.recus.filter((m) => m.type === 'audio').length > 5);
    // Le micro arrive vraiment, et n'est pas muet.
    await s.attendre(() => c.recus.some((m) => m.type === 'audio' && Buffer.from(m.data, 'base64').some((o) => o !== 0)));
    c.envoyer({ type: 'heard', text: 'Bonjour toi' });
    await s.lit('[entendu Bonjour toi]');
    c.envoyer({ type: 'tool', name: 'agenda' });
    await s.lit('[etat reflechit]');
    c.envoyer({ type: 'tool_done', name: 'agenda' });
    c.envoyer({ type: 'said', text: 'Je suis là' });
    c.envoyer({ type: 'audio', data: sonPur(2.5) });
    await s.lit('[etat parle]');
    await s.lit('[dit Je suis là]');
    await s.page.waitForFunction(() => Number(/\[niveau ([\d.,]+)/.exec(document.body.innerText)?.[1]?.replace(',', '.')) > 0.5, undefined, { timeout: 3000 });
    await s.clic('Chut');
    await s.lit('[etat ecoute]');
    await s.clic('Couper');
    await s.lit('micro coupé');
    await s.attendre(() => c.recus.some((m) => m.type === 'mute'));
    const n = c.recus.filter((m) => m.type === 'audio').length;
    await s.page.waitForTimeout(500);
    expect(c.recus.filter((m) => m.type === 'audio').length).toBe(n);
    await s.clic('Activer');
    await s.attendre(() => c.recus.filter((m) => m.type === 'audio').length > n);
    await s.clic('Raccrocher');
    await s.lit('[fin raccroche]');
    await s.attendre(() => c.close === 1000);
    expect(s.fautes).toEqual([]);
    await s.page.close();
  }, 40_000);

  it('revient à l’écoute quand la voix a fini, sans rien demander', async () => {
    const s = await ouvrir();
    await s.clic('En direct');
    await s.lit('[etat ecoute]');
    s.nouvelles()[0]!.envoyer({ type: 'audio', data: sonPur(0.6) });
    await s.lit('[etat parle]');
    await s.lit('[etat ecoute]');
    await s.page.close();
  }, 30_000);

  it('un second clic n’ouvre pas une seconde conversation ; quitter la page la termine', async () => {
    const s = await ouvrir();
    await s.clic('En direct');
    await s.lit('[etat ecoute]');
    await s.clic('En direct');
    await s.page.waitForTimeout(400);
    expect(s.nouvelles()).toHaveLength(1);
    await s.page.getByRole('link', { name: 'Ailleurs' }).click();
    await s.lit('Une autre page');
    await s.attendre(() => s.nouvelles()[0]!.close === 1000);
    expect(s.fautes).toEqual([]);
    await s.page.close();
  }, 30_000);

  it('« partout » : l’appel continue sur une autre page, on y écrit, on y raccroche', async () => {
    const s = await ouvrir({ partout: true });
    await s.clic('En direct');
    await s.lit('[accueil ecoute]');
    const c = s.nouvelles()[0]!;
    await s.page.getByRole('link', { name: 'Ailleurs' }).click();
    await s.lit('[ailleurs ecoute]');
    // Le temps de l'appel suit la personne : la page quittée ne l'arrête pas.
    await s.lit('[duree 2]');
    const n = c.recus.filter((m) => m.type === 'audio').length;
    await s.attendre(() => c.recus.filter((m) => m.type === 'audio').length > n + 5);
    expect(c.close).toBeUndefined();
    await s.page.getByRole('textbox', { name: 'Message' }).fill('Et les serveurs ?');
    await s.clic('Envoyer');
    await s.attendre(() => c.recus.some((m) => m.type === 'text' && m.text === 'Et les serveurs ?'));
    await s.lit('[entendu Et les serveurs ?]');
    await s.page.getByRole('link', { name: 'Retour' }).click();
    await s.lit('[accueil reflechit]');
    c.envoyer({ type: 'audio', data: sonPur(0.4) });
    await s.lit('[accueil parle]');
    await s.clic('En direct');
    await s.page.waitForTimeout(300);
    expect(s.nouvelles()).toHaveLength(1);
    await s.page.getByRole('link', { name: 'Ailleurs' }).click();
    await s.clic('Raccrocher');
    await s.lit('[fin raccroche]');
    await s.attendre(() => c.close === 1000);
    expect(s.fautes).toEqual([]);
    await s.page.close();
  }, 40_000);

  it('« partout » finit quand même avec la connexion de la personne, et quand le site se ferme', async () => {
    const s = await ouvrir({ partout: true });
    await s.clic('En direct');
    await s.lit('[accueil ecoute]');
    await s.page.evaluate(() => { globalThis.dispatchEvent(new CustomEvent('humalis:deconnexion')); });
    await s.attendre(() => s.nouvelles()[0]!.close === 1000);
    await s.clic('En direct');
    await s.attendre(() => s.nouvelles().length === 2);
    await s.lit('[accueil ecoute]');
    await s.page.goto('about:blank');
    await s.attendre(() => s.nouvelles()[1]!.close !== undefined);
    await s.page.close();
  }, 40_000);

  it('dit pourquoi elle finit : silence, quota, coupure, refus du serveur', async () => {
    const cas: [string, (c: Conversation) => void][] = [
      ['silence', (c) => { c.envoyer({ type: 'ready' }); c.envoyer({ type: 'end', reason: 'IDLE' }); c.fermer(1000); }],
      ['quota', (c) => { c.envoyer({ type: 'error', reason: 'QUOTA_EXHAUSTED' }); c.fermer(4503); }],
      ['reseau', (c) => { c.envoyer({ type: 'ready' }); setTimeout(() => c.couper(), 200); }],
      ['indisponible', (c) => c.fermer(4404)],
      ['indisponible', (c) => { c.envoyer({ type: 'ready' }); c.envoyer({ type: 'said', text: 'x'.repeat(300_000) }); }],
    ];
    const s = await ouvrir();
    for (const [fin, jouer] of cas) {
      accueil = jouer;
      await s.page.reload();
      await s.vivante();
      await s.clic('En direct');
      await s.lit(`[fin ${fin}]`);
    }
    accueil = (c) => c.envoyer({ type: 'ready' });
    // Une conversation finie peut être suivie d'une autre, sans recharger la page.
    await s.clic('En direct');
    await s.lit('[etat ecoute]');
    await s.page.close();
  }, 60_000);

  it('micro refusé : le dit, et n’ouvre aucune connexion', async () => {
    const s = await ouvrir({ refus: true });
    await s.clic('En direct');
    await s.lit('[fin micro refuse]');
    expect(s.nouvelles()).toEqual([]);
    await s.page.close();
  }, 30_000);

  it('le fil remonté montre son bouton, qui ramène en bas et disparaît', async () => {
    const s = await ouvrir();
    const bouton = s.page.getByRole('button', { name: 'Revenir en bas' });
    await s.page.waitForTimeout(400);
    expect(await bouton.count()).toBe(0);
    const zone = s.page.locator('.humalis-defilement-bas');
    await zone.evaluate((z: HTMLElement) => { z.scrollTop = 0; });
    await bouton.waitFor({ timeout: 4000 });
    await bouton.click();
    await bouton.waitFor({ state: 'detached', timeout: 4000 });
    expect(await zone.evaluate((z: HTMLElement) => z.scrollHeight - z.scrollTop - z.clientHeight)).toBeLessThan(3);
    await s.page.close();
  }, 30_000);
});
