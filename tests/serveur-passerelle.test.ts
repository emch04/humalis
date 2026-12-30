import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { compiler } from './aide-qualite.js';

const source = readFileSync(new URL('./serveur-cache.humalis', import.meta.url), 'utf8');
const application = compiler(source).application!;
const serveur = genererProjetServeur(application.serveurs[0]!, { nom: 'librairie', source: 'serveur-cache.humalis' }).get('src/serveur.ts')!;
// Exécute le gestionnaire effectivement produit, sans packs externes ni écoute réseau.
const debut = serveur.indexOf('      const REPONSE_SOURCE_MAX');
const fin = serveur.indexOf('      // La passerelle de la source', debut);
const fabrique = stripTypeScriptTypes(serveur.slice(debut, fin));

function scenario({
  base = 'https://api.meteo.example/v1',
  amont = new Response('{"jours":[{"jour":"lundi"}]}'),
  copie,
  methode = 'GET',
}: { base?: string; amont?: Response; copie?: string; methode?: string } = {}) {
  const fetch = vi.fn(async (_url: URL, _options: RequestInit) => amont);
  const cacheHumalis = {
    relire: vi.fn(async () => ({ copie, lue: 'version' })),
    garder: vi.fn(),
    viderPartout: vi.fn(),
  };
  const relayer = runInNewContext(fabrique + '\nrelayerVersSource;', {
    fetch, Buffer, URL, Headers, AbortSignal, cacheHumalis,
    process: { env: { METEO_CLE: 'jeton-de-test' } },
  });
  const res = {
    status: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    type: vi.fn().mockReturnThis(),
    send: vi.fn(),
    json: vi.fn(),
    end: vi.fn(),
  };
  const next = vi.fn();
  const jouer = () => relayer({
    base, variable: 'METEO_CLE', place: { genre: 'entete', nom: 'X-Cle-API' }, entetes: {},
    cache: { espace: 'source:meteo', secondes: 1800 },
  })({
    method: methode, path: '/previsions', query: { ville: 'lyon' },
    originalUrl: '/api/passerelle/meteo/previsions?ville=lyon',
  }, res, next);
  return { jouer, fetch, cacheHumalis, res, next };
}

describe('passerelle du serveur produit', () => {
  it('demande au transport de ne pas suivre les redirections et garde le chemin configuré', async () => {
    const essai = scenario();
    await essai.jouer();
    const [url, options] = essai.fetch.mock.calls[0]!;
    expect(url.href).toBe('https://api.meteo.example/v1/previsions?ville=lyon');
    expect(options.redirect).toBe('manual');
    expect(new Headers(options.headers).has('X-Cle-API')).toBe(true);
  });

  it('refuse une réponse de redirection sans la renvoyer au client', async () => {
    const essai = scenario({ amont: new Response(null, { status: 307 }) });
    await essai.jouer();
    expect(essai.res.status).toHaveBeenCalledWith(502);
    expect(essai.res.json).toHaveBeenCalledWith({ erreur: expect.any(String) });
    expect(essai.fetch).toHaveBeenCalledTimes(1);
  });

  it('refuse le transport HTTP distant avant tout appel et conserve la boucle locale', async () => {
    const distant = scenario({ base: 'http://api.meteo.example' });
    await distant.jouer();
    expect(distant.fetch).not.toHaveBeenCalled();
    expect(distant.res.status).toHaveBeenCalledWith(503);
    const local = scenario({ base: 'http://127.0.0.1:8787' });
    await local.jouer();
    expect(local.fetch).toHaveBeenCalledTimes(1);
  });

  it('rend en JSON une réponse valide même si la source annonce du texte', async () => {
    const essai = scenario({ amont: new Response('{"jours":[]}', { headers: { 'content-type': 'text/plain' } }) });
    await essai.jouer();
    expect(essai.res.json).toHaveBeenCalledWith({ jours: [] });
    expect(essai.res.type).not.toHaveBeenCalled();
    expect(essai.res.send).not.toHaveBeenCalled();
    expect(essai.cacheHumalis.garder).toHaveBeenCalledWith(
      'source:meteo', '/api/passerelle/meteo/previsions?ville=lyon',
      JSON.stringify({ type: 'application/json', corps: '{"jours":[]}' }), 1800, 'version',
    );
    expect(essai.next).not.toHaveBeenCalled();
  });

  it('refuse le texte ordinaire et ne le met pas en cache', async () => {
    const essai = scenario({ amont: new Response('Service indisponible') });
    await essai.jouer();
    expect(essai.res.status).toHaveBeenCalledWith(502);
    expect(essai.res.json).toHaveBeenCalledWith({ erreur: expect.any(String) });
    expect(essai.cacheHumalis.garder).not.toHaveBeenCalled();
  });

  it('relit une ancienne entrée valide en JSON sans reprendre le type enregistré', async () => {
    const essai = scenario({ copie: JSON.stringify({ type: 'text/plain', corps: '{"jours":[]}' }) });
    await essai.jouer();
    expect(essai.res.json).toHaveBeenCalledWith({ jours: [] });
    expect(essai.res.set).toHaveBeenCalledWith('X-Humalis-Cache', 'garde');
    expect(essai.res.type).not.toHaveBeenCalled();
    expect(essai.fetch).not.toHaveBeenCalled();
  });

  it.each(['Service indisponible', 'null'])('ignore une ancienne entrée illisible (%s)', async (corps) => {
    const copie = corps === 'null' ? corps : JSON.stringify({ type: 'text/plain', corps });
    const essai = scenario({ copie });
    await essai.jouer();
    expect(essai.fetch).toHaveBeenCalledTimes(1);
    expect(essai.res.json).toHaveBeenCalledWith({ jours: [{ jour: 'lundi' }] });
  });

  it('respecte une réponse sans contenu après une écriture et invalide le cache', async () => {
    const essai = scenario({ amont: new Response(null, { status: 204 }), methode: 'DELETE' });
    await essai.jouer();
    expect(essai.res.status).toHaveBeenCalledWith(204);
    expect(essai.res.end).toHaveBeenCalledOnce();
    expect(essai.cacheHumalis.viderPartout).toHaveBeenCalledWith('source:meteo');
  });
});
