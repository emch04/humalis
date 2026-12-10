import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { CasTest } from '../parser/ast.js';
import { libelleEtape, messageEchec } from './rapport-tests.js';

export interface ResultatVerification { fichier: string; test: string; page: string; ligne: number; succes: boolean; message: string }

export interface RouteAgentTest { adresse: string; agent: string }

/** Chaque cas repart d'un contexte isolé. */
export async function executerDansChromium(sortie: string, adresse: string, cas: { fichier: string; test: CasTest & { page: string } }[], detail = false, routesAgents: RouteAgentTest[] = []): Promise<ResultatVerification[]> {
  const require = createRequire(join(sortie, 'package.json'));
  const { chromium } = require('playwright') as { chromium: { launch: (options?: { channel?: string }) => Promise<any> } };
  // Le Chromium complet sans fenêtre, pas l'ancien headless shell que Playwright prend par défaut : sur un Mac dont
  // la session est verrouillée, ce dernier ne produit plus d'images (requestAnimationFrame ne se déclenche plus) et
  // chaque clic attend en vain que l'élément soit stable. Repli sur le shell quand il est seul installé.
  const navigateur = await chromium.launch({ channel: 'chromium' }).catch(() => chromium.launch());
  const resultats: ResultatVerification[] = [];
  try {
    for (const { fichier, test } of cas) {
      const contexte = await navigateur.newContext();
      try {
        const page = await contexte.newPage();
        await simulerIa(page, test.etapes, routesAgents);
        try { await page.goto(`${adresse}/${test.page === 'accueil' ? '' : test.page}`, { waitUntil: 'networkidle', timeout: 5000 }); }
        catch (erreur) {
          resultats.push({ fichier, test: test.nom, page: test.page, ligne: test.ligne, succes: false, message: `la page « ${test.page} » ne s’est pas chargée (attendu 5 secondes)${detail ? `\n${(erreur as Error).message}` : ''}` });
          continue;
        }
        for (const etape of test.etapes) {
          let obtenu: string | undefined;
          try {
            if (etape.type === 'IaSimulee') { /* posée avant la visite : simulerIa */ }
            else if (etape.type === 'Cliquer') await page.getByRole('button', { name: etape.cible, exact: true }).or(page.getByRole('link', { name: etape.cible, exact: true })).click({ timeout: 5000 });
            else if (etape.type === 'RemplirChamp') await page.getByLabel(etape.cible, { exact: true }).fill(etape.valeur, { timeout: 5000 });
            else if (etape.type === 'AllerVers') await page.goto(`${adresse}/${etape.cible === 'accueil' ? '' : etape.cible}`, { waitUntil: 'networkidle', timeout: 5000 });
            else if (etape.type === 'VerifierTexteVisible') await page.getByText(etape.cible, { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
            else if (etape.type === 'VerifierTexteAbsent') await page.getByText(etape.cible, { exact: true }).waitFor({ state: 'hidden', timeout: 5000 });
            else if (etape.type === 'VerifierPage') {
              // Un changement de page peut prendre un instant : on attend, comme pour les textes.
              const lire = () => new URL(page.url()).pathname.replace(/^\/|\/$/gu, '') || 'accueil';
              for (let reste = 5000; lire() !== etape.cible && reste > 0; reste -= 50) await page.waitForTimeout(50);
              obtenu = lire();
              if (obtenu !== etape.cible) throw new Error(`page attendue « ${etape.cible} », obtenue « ${obtenu} »`);
            } else if (etape.type === 'VerifierChamp') {
              obtenu = await page.getByLabel(etape.cible, { exact: true }).inputValue({ timeout: 5000 });
              if (obtenu !== etape.valeur) throw new Error(`valeur attendue « ${etape.valeur} », obtenue « ${obtenu} »`);
            }
            resultats.push({ fichier, test: test.nom, page: test.page, ligne: etape.ligne, succes: true, message: libelleEtape(etape) });
          } catch (erreur) {
            resultats.push({ fichier, test: test.nom, page: test.page, ligne: etape.ligne, succes: false, message: `${libelleEtape(etape)} : ${messageEchec(etape, erreur as Error, obtenu, detail)}` });
            break;
          }
        }
      } finally { await contexte.close(); }
    }
  } finally { await navigateur.close(); }
  return resultats;
}

/**
 * « avec une ia simulee qui repond "…" » et « avec une ia simulee qui demande "rembourser" sur la commande 3 » :
 * intercepte dans Chromium /auth/ia et chaque route d'agent (/api/<route> et /api/<route>/accords/:id),
 * sans service ni réseau. Plusieurs lignes : les gestes suivent l'ordre des appels, la dernière réponse se répète.
 */
async function simulerIa(page: any, etapes: CasTest['etapes'], routesAgents: RouteAgentTest[] = []): Promise<void> {
  const gestes = etapes.flatMap((e) => (e.type === 'IaSimulee' ? [e.geste] : []));
  if (gestes.length === 0) return;
  const reponses = gestes.filter((g) => g.genre === 'repond').map((g) => g.texte);
  let rangIa = 0;
  // Agents de l'appareil (IA6) : chaque geste devient la décision d'un tour, dans l'ordre ; la boucle de la page tourne
  // pour de vrai (schéma, refus, outils dépliés, journal). « qui demande "x" » demande la fonction x (avec ses arguments éventuels).
  await page.addInitScript((liste: string[]) => {
    let i = 0;
    (window as unknown as { __humalisMoteurAgentSimule?: unknown }).__humalisMoteurAgentSimule = {
      ouvrir: async () => ({
        tour: async (_entree: string, surBrut: (b: string) => void) => {
          const brut = liste[Math.min(i++, liste.length - 1)] ?? '{"reponse":""}';
          surBrut(brut);
          return brut;
        },
      }),
    };
  }, gestes.map((g) => (g.genre === 'repond' ? JSON.stringify({ reponse: g.texte }) : JSON.stringify({ outil: g.outil, arguments: g.arguments ?? {} }))));
  if (reponses.length > 0) {
    // IA sur l'appareil (IA5) : fournit les mêmes réponses simulées sans matériel ni réseau.
    await page.addInitScript((liste: string[]) => {
      let i = 0;
      (window as unknown as { __humalisIaAppareilSimulee?: () => Promise<{ texte: string }> }).__humalisIaAppareilSimulee = async () => ({
        texte: liste[Math.min(i++, liste.length - 1)] ?? '',
      });
    }, reponses);
    await page.route((adresse: URL) => adresse.pathname.endsWith('/auth/ia'), async (route: any) => {
      const demande = route.request();
      const origine = (await demande.headerValue('origin')) ?? '*';
      const croisees = { 'access-control-allow-origin': origine, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (demande.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: croisees });
      const texte = reponses[Math.min(rangIa++, reponses.length - 1)]!;
      // Une fiche (« comme demande ») ou une étiquette (« classer ») : la réponse simulée part d'un coup, comme celle du
      // serveur ; une fiche s'écrit en JSON dans l'essai (avec une ia simulee qui repond "{\"produit\": \"vélo\"}").
      let corps: { comme?: unknown; parmi?: unknown } = {};
      try { corps = demande.postDataJSON() ?? {}; } catch { /* un corps illisible reste vide */ }
      if (corps.comme !== undefined || corps.parmi !== undefined) {
        let message: object;
        if (corps.parmi !== undefined) message = { v: texte };
        else {
          try { message = { v: JSON.parse(texte) }; } catch { message = { erreur: "La réponse de l'IA simulée n'est pas une fiche (un objet JSON) : écrivez-la en JSON dans l'essai." }; }
        }
        await route.fulfill({ status: 200, headers: { ...croisees, 'content-type': 'text/event-stream', 'cache-control': 'no-store' }, body: `data: ${JSON.stringify(message)}\n\n` });
        return;
      }
      const morceaux = texte.match(/\S+\s*|\s+/gu) ?? [texte];
      await route.fulfill({ status: 200, headers: { ...croisees, 'content-type': 'text/event-stream', 'cache-control': 'no-store' }, body: morceaux.map((t) => `data: ${JSON.stringify({ t })}\n\n`).join('') });
    });
  }

  // Routes d'agents (« parler a agent ») : intercepte POST /api/<route> et POST /api/<route>/accords/:id.
  if (routesAgents.length > 0) {
    let rangAgent = 0;
    let seqAccord = 0;
    const accords = new Map<string, { action: string; donnee: string; cible: string; statut: 'en_attente' | 'approuve' | 'refuse' }>();
    const parAdresse = new Map(routesAgents.map((r) => [r.adresse.replace(/\/+$/, ''), r.agent]));
    await page.route((adresse: URL) => {
      const p = adresse.pathname.replace(/\/+$/, '');
      if (parAdresse.has(p)) return true;
      for (const base of parAdresse.keys()) if (p.startsWith(`${base}/accords/`)) return true;
      return false;
    }, async (route: any) => {
      const demande = route.request();
      const origine = (await demande.headerValue('origin')) ?? '*';
      const croisees = { 'access-control-allow-origin': origine, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (demande.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: croisees });
      const chemin = new URL(demande.url()).pathname.replace(/\/+$/, '');

      // Décision sur un accord simulé : POST /api/<route>/accords/:id
      for (const base of parAdresse.keys()) {
        if (chemin.startsWith(`${base}/accords/`)) {
          const id = decodeURIComponent(chemin.slice(base.length + '/accords/'.length));
          const a = accords.get(id);
          if (!a) return route.fulfill({ status: 404, headers: { ...croisees, 'content-type': 'application/json' }, body: JSON.stringify({ erreur: 'Cet accord est introuvable.' }) });
          if (a.statut !== 'en_attente') return route.fulfill({ status: 409, headers: { ...croisees, 'content-type': 'application/json' }, body: JSON.stringify({ erreur: 'Cet accord a déjà été traité.' }) });
          let corps: { decision?: string } = {};
          try { corps = demande.postDataJSON() ?? {}; } catch { /* vide */ }
          a.statut = corps.decision === 'approuver' ? 'approuve' : 'refuse';
          const decision = { statut: a.statut, id, ...(a.statut === 'approuve' ? { resultat: { ok: true } } : {}) };
          // La page demande la suite en flux : la réponse simulée suivante (« qui repond ») devient la conclusion de l'agent.
          const suite = gestes[rangAgent];
          if (String((await demande.headerValue('accept')) ?? '').includes('text/event-stream') && suite?.genre === 'repond') {
            rangAgent++;
            const evenements: object[] = [{ decision }, { conversation: 'conv-sim-1' }, ...(suite.texte.match(/\S+\s*|\s+/gu) ?? [suite.texte]).map((t) => ({ t })), { fin: { conversation: 'conv-sim-1', etapes: 1, coutEuros: 0 } }];
            return route.fulfill({ status: 200, headers: { ...croisees, 'content-type': 'text/event-stream', 'cache-control': 'no-store' }, body: evenements.map((ev) => `data: ${JSON.stringify(ev)}\n\n`).join('') });
          }
          return route.fulfill({
            status: 200,
            headers: { ...croisees, 'content-type': 'application/json' },
            body: JSON.stringify({ statut: a.statut, id, ...(a.statut === 'approuve' ? { resultat: { ok: true } } : {}) }),
          });
        }
      }

      // Conversation avec l'agent : POST /api/<route>
      const nomAgent = parAdresse.get(chemin) ?? 'agent';
      let corps: { conversationId?: string } = {};
      try { corps = demande.postDataJSON() ?? {}; } catch { /* vide */ }
      const convId = typeof corps.conversationId === 'string' && corps.conversationId ? corps.conversationId : 'conv-sim-1';
      const evenements: object[] = [{ conversation: convId }];
      const geste = gestes[Math.min(rangAgent++, gestes.length - 1)]!;
      if (geste.genre === 'demande') {
        const id = `accord-sim-${++seqAccord}`;
        const cible = geste.cible ?? '';
        accords.set(id, { action: geste.outil, donnee: geste.donnee ?? '', cible, statut: 'en_attente' });
        evenements.push({
          accord: { id, agent: nomAgent, action: geste.outil, donnee: geste.donnee ?? '', cible, parametres: {}, roleRequis: null, expireLe: null },
        });
        // Si le geste suivant est une réponse textuelle, l'agent la diffuse au fil de l'eau dans le même tour.
        if (rangAgent < gestes.length && gestes[rangAgent]!.genre === 'repond') {
          const suite = gestes[rangAgent++] as { genre: 'repond'; texte: string };
          for (const t of suite.texte.match(/\S+\s*|\s+/gu) ?? [suite.texte]) evenements.push({ t });
        }
      } else {
        for (const t of geste.texte.match(/\S+\s*|\s+/gu) ?? [geste.texte]) evenements.push({ t });
      }
      evenements.push({ fin: { conversation: convId, etapes: geste.genre === 'demande' ? 1 : 0, coutEuros: 0 } });
      await route.fulfill({
        status: 200,
        headers: { ...croisees, 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
        body: evenements.map((ev) => `data: ${JSON.stringify(ev)}\n\n`).join(''),
      });
    });
  }
}
