import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { connecter, construireServeur, lancerServeur, type ServeurLance } from './aide-serveur-produit.js';

/**
 * Revue 4.1.0 : sans HUMALIS_ADRESSE, l'émetteur OAuth du serveur produit ne vient jamais de l'en-tête Host, que le
 * visiteur choisit. Avant la correction, derrière un relais (HUMALIS_RELAIS=1), chaque nom d'hôte faisait un émetteur
 * de plus, avec sa propre limite de demandes : la limite des routes OAuth (60 par minute et par adresse) se contournait
 * en changeant de nom d'hôte, et chaque demande rangeait une ligne de plus dans le magasin des autorisations.
 * Le serveur est construit puis lancé par « npm start ».
 */
const CLIENT = 'https://agent.exemple.test/client.json';
const RETOUR = 'http://127.0.0.1:9/retour';

describe('serveur produit : l’émetteur OAuth ne suit pas l’en-tête Host', () => {
  let serveur: ServeurLance;
  let cookie = '';

  beforeAll(async () => {
    const dossier = construireServeur('boutique', readFileSync('exemples/zone-ia/boutique.humalis', 'utf8'));
    serveur = await lancerServeur(dossier, {
      HUMALIS_RELAIS: '1',
      HUMALIS_MCP_CLIENTS: JSON.stringify([{ client_id: CLIENT, redirect_uris: [RETOUR] }]),
      HUMALIS_MCP_CLIENTS_CONNUS_SEULEMENT: 'oui',
    });
    cookie = (await connecter(serveur.url, serveur.admin.email, serveur.admin.motDePasse)).cookie;
  }, 300_000);
  afterAll(async () => { await serveur?.arreter(); });

  /** Une requête comme un relais la transmet : le nom d'hôte du visiteur, le protocole https annoncé. */
  const parLeRelais = (chemin: string, hote: string, avecSession = true): Promise<{ statut: number; corps: string }> => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: serveur.port, path: chemin, headers: { host: hote, 'x-forwarded-proto': 'https', 'x-forwarded-for': '203.0.113.7', ...(avecSession ? { cookie } : {}) } }, (res) => {
      let corps = '';
      res.on('data', (d) => { corps += String(d); });
      res.on('end', () => resolve({ statut: res.statusCode ?? 0, corps }));
    });
    req.on('error', reject);
    req.end();
  });
  const demande = (hote: string) => '/oauth/authorize?' + new URLSearchParams({
    response_type: 'code', client_id: CLIENT, redirect_uri: RETOUR, state: 'e', code_challenge: 'A'.repeat(43), code_challenge_method: 'S256',
    resource: 'https://' + hote + '/api/outils', scope: 'mcp',
  });

  it('les métadonnées ne nomment jamais l’hôte choisi par le visiteur', async () => {
    const r = await parLeRelais('/.well-known/oauth-authorization-server/oauth', 'api.victime.exemple.test', false);
    expect(r.corps).not.toContain('victime');
    if (r.statut === 200) expect(JSON.parse(r.corps).issuer).toBe('http://127.0.0.1:' + serveur.port + '/oauth');
    else expect(r.statut).toBe(503);
  });

  it('changer de nom d’hôte à chaque demande ne contourne pas la limite des routes OAuth', async () => {
    const statuts: number[] = [];
    for (let i = 0; i < 90; i++) statuts.push((await parLeRelais(demande('h' + i + '.exemple.test'), 'h' + i + '.exemple.test')).statut);
    const servies = statuts.filter((s) => s !== 429).length;
    expect(servies).toBeLessThanOrEqual(60);
    expect(statuts.filter((s) => s === 429).length).toBeGreaterThanOrEqual(30);
    // Aucune de ces demandes n'a donné l'écran de consentement d'un émetteur au nom du visiteur.
    expect(statuts.filter((s) => s === 200)).toEqual([]);
  }, 120_000);

  it('sur cette machine, sans HUMALIS_ADRESSE, le parcours local reste servi', async () => {
    const meta = await fetch(serveur.url + '/.well-known/oauth-authorization-server/oauth');
    expect(meta.status).toBe(200);
    expect(((await meta.json()) as { issuer: string }).issuer).toBe(serveur.url + '/oauth');
  });
});
