import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { CasTest } from '../parser/ast.js';
import { libelleEtape, messageEchec } from './rapport-tests.js';

export interface ResultatVerification { fichier: string; test: string; page: string; ligne: number; succes: boolean; message: string }

/** Chaque cas repart d'un contexte isolé. */
export async function executerDansChromium(sortie: string, adresse: string, cas: { fichier: string; test: CasTest & { page: string } }[], detail = false): Promise<ResultatVerification[]> {
  const require = createRequire(join(sortie, 'package.json'));
  const { chromium } = require('playwright') as { chromium: { launch: () => Promise<any> } };
  const navigateur = await chromium.launch();
  const resultats: ResultatVerification[] = [];
  try {
    for (const { fichier, test } of cas) {
      const contexte = await navigateur.newContext();
      try {
        const page = await contexte.newPage();
        await simulerIa(page, test.etapes);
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
 * « avec une ia simulee qui repond "…" » : chaque question à l'IA (toutes les IA du serveur) reçoit ce texte, au fil
 * de l'eau comme une vraie réponse, sans service ni réseau : la demande ne quitte jamais le navigateur. Plusieurs
 * lignes : les réponses suivent l'ordre des questions, la dernière se répète.
 */
async function simulerIa(page: any, etapes: CasTest['etapes']): Promise<void> {
  const reponses = etapes.flatMap((e) => (e.type === 'IaSimulee' && e.geste.genre === 'repond' ? [e.geste.texte] : []));
  if (reponses.length === 0) return;
  let rang = 0;
  await page.route((adresse: URL) => adresse.pathname.endsWith('/auth/ia'), async (route: any) => {
    const demande = route.request();
    const origine = (await demande.headerValue('origin')) ?? '*';
    const croisees = { 'access-control-allow-origin': origine, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (demande.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: croisees });
    const texte = reponses[Math.min(rang++, reponses.length - 1)]!;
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
