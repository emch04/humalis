import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SENS } from '../src/cibles/serveur/sens.js';
import { dossierDEssai } from './aide-installation.js';

/**
 * Étape IA1, P7 : le module des plongements produit (src/humalis/sens.ts), contre un faux service de plongements
 * (formats compatible OpenAI et Gemini). Le calcul suit l'écriture sans la bloquer ; un texte inchangé n'est pas
 * recalculé ; la recherche ne rend que les fiches données (celles que la personne peut lire) ; chaque réponse
 * douteuse du service (mauvaise dimension, valeurs non finies, nombre de vecteurs faux) est refusée.
 */

/** Un plongement déterministe : les mots du texte, hachés sur 16 cases ; deux textes aux mots communs sont proches. */
function plongementDe(texte: string, dimension = 16): number[] {
  const v = new Array(dimension).fill(0);
  for (const mot of texte.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean)) {
    v[createHash('sha256').update(mot).digest()[0]! % dimension] += 1;
  }
  v[dimension - 1] += 0.01;
  return v;
}

interface Recu { chemin: string; entetes: Record<string, string | string[] | undefined>; corps: any }

async function fauxServicePlongements() {
  const recus: Recu[] = [];
  const comportement: { mode: string; dimension?: number } = { mode: 'bon' };
  const serveur: Server = createServer((req, res) => {
    const m: Buffer[] = [];
    req.on('data', (d: Buffer) => m.push(d));
    req.on('end', () => {
      const corps = JSON.parse(Buffer.concat(m).toString() || '{}');
      recus.push({ chemin: req.url ?? '', entetes: req.headers, corps });
      const textes: string[] = req.url!.includes(':batchEmbedContents') ? corps.requests.map((r: any) => r.content.parts[0].text) : corps.input;
      const dim = comportement.dimension ?? 16;
      if (comportement.mode === 'panne') { res.writeHead(500); res.end(); return; }
      if (comportement.mode === 'occupe') { res.writeHead(429); res.end(); return; }
      let vecteurs: unknown[] = textes.map((t) => plongementDe(t, dim));
      if (comportement.mode === 'mauvaise-dimension') vecteurs = textes.map((t, i) => plongementDe(t, i === 0 ? dim : dim + 1));
      if (comportement.mode === 'non-fini') vecteurs = textes.map(() => [1, 'NaN', null]);
      if (comportement.mode === 'trop-peu') vecteurs = vecteurs.slice(1);
      if (comportement.mode === 'nul') vecteurs = textes.map(() => new Array(dim).fill(0));
      if (comportement.mode === 'illisible') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"data": ['); return; }
      res.writeHead(200, { 'content-type': 'application/json' });
      if (req.url!.includes(':batchEmbedContents')) res.end(JSON.stringify({ embeddings: vecteurs.map((values) => ({ values })) }));
      // Dans le désordre : le module remet les vecteurs dans l'ordre des textes (« index »).
      else res.end(JSON.stringify({ data: vecteurs.map((embedding, index) => ({ object: 'embedding', index, embedding })).reverse(), model: corps.model }));
    });
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
  const adresse = `http://127.0.0.1:${(serveur.address() as { port: number }).port}`;
  return { adresse, recus, comportement, fermer: () => new Promise<void>((ok) => serveur.close(() => ok())) };
}

/** Un stockage en mémoire, réduit à ce que le module lit et écrit. */
function stockage() {
  const lignes = new Map<string, Record<string, unknown>>();
  let n = 0;
  return {
    lignes,
    async lister() { return [...lignes.values()].map((l) => ({ ...l })); },
    async trouver(id: string) { const l = lignes.get(id); return l ? { ...l } : null; },
    async creer(v: Record<string, unknown>) { const f = { ...v, id: `f${++n}` }; lignes.set(f.id, f); return { ...f }; },
    async modifier(id: string, v: Record<string, unknown>) { const a = lignes.get(id); if (!a) return null; const f = { ...a, ...v, id }; lignes.set(id, f); return { ...f }; },
    async supprimer(id: string) { return lignes.delete(id); },
  };
}

/** Un adaptateur SQLite minimal, avec des paramètres liés $1, $2… comme la base du serveur produit. */
function baseSqlite() {
  const db = new DatabaseSync(':memory:');
  return {
    sqlite: true as const,
    async query(texte: string, valeurs: unknown[] = []) {
      const requete = db.prepare(texte.replace(/\$(\d+)/g, '?$1'));
      const lies = valeurs.map((v) => (v instanceof Uint8Array ? v : v));
      if (/^\s*(SELECT)/i.test(texte)) return { rows: requete.all(...(lies as never[])) as Record<string, unknown>[] };
      requete.run(...(lies as never[]));
      return { rows: [] };
    },
  };
}

describe('le module des plongements produit', () => {
  let sens: Record<string, any>;
  let service: Awaited<ReturnType<typeof fauxServicePlongements>>;
  const env = (plus: Record<string, string> = {}) => ({ HUMALIS_PLONGEMENTS_ADRESSE: `${service.adresse}/v1`, HUMALIS_PLONGEMENTS_MODELE: 'plongeur', ...plus });

  beforeAll(async () => {
    const dossier = dossierDEssai('humalis-sens-module');
    mkdirSync(dossier, { recursive: true });
    const fichier = join(dossier, `sens-${createHash('sha256').update(SENS).digest('hex').slice(0, 12)}.ts`);
    writeFileSync(fichier, SENS);
    sens = await import(/* @vite-ignore */ fichier);
    service = await fauxServicePlongements();
  });
  afterAll(async () => { await service?.fermer(); });
  beforeEach(() => { service.recus.length = 0; service.comportement.mode = 'bon'; service.comportement.dimension = undefined; });

  describe('les réglages du .env', () => {
    it.each([
      [{}, 'renseignez HUMALIS_PLONGEMENTS_ADRESSE et HUMALIS_PLONGEMENTS_MODELE dans le .env'],
      [{ HUMALIS_PLONGEMENTS_ADRESSE: 'ftp://x', HUMALIS_PLONGEMENTS_MODELE: 'm' }, 'doit commencer par https:// ou http://'],
      [{ HUMALIS_PLONGEMENTS_ADRESSE: 'http://exemple.org/v1', HUMALIS_PLONGEMENTS_MODELE: 'm', HUMALIS_PLONGEMENTS_CLE: 'k' }, 'doit commencer par https:// pour recevoir la clé'],
      [{ HUMALIS_PLONGEMENTS_ADRESSE: 'https://x/v1', HUMALIS_PLONGEMENTS_MODELE: 'm', HUMALIS_PLONGEMENTS_FORMAT: 'cohere' }, "n'est pas un format connu (formats : openai, gemini)"],
      [{ HUMALIS_PLONGEMENTS_ADRESSE: 'https://x/models', HUMALIS_PLONGEMENTS_MODELE: 'm', HUMALIS_PLONGEMENTS_FORMAT: 'gemini' }, 'le format gemini demande une clé'],
      [{ HUMALIS_PLONGEMENTS_ADRESSE: 'https://x/v1', HUMALIS_PLONGEMENTS_MODELE: 'm', HUMALIS_PLONGEMENTS_DIMENSION: '0' }, 'HUMALIS_PLONGEMENTS_DIMENSION doit être un nombre entier de 1 à 16384'],
    ])('%j : refusé, le message dit quoi écrire', (e, attendu) => {
      expect(sens.reglageSens(e).manque).toContain(attendu);
    });

    it('une clé vers la machine en http est permise ; rien par défaut', () => {
      expect(sens.reglageSens({ HUMALIS_PLONGEMENTS_ADRESSE: 'http://127.0.0.1:11434/v1', HUMALIS_PLONGEMENTS_MODELE: 'm', HUMALIS_PLONGEMENTS_CLE: 'k' })).toMatchObject({ format: 'openai', dimension: 0 });
    });
  });

  describe('le client du service', () => {
    it('format compatible OpenAI : POST …/embeddings, le modèle, les textes, la clé seulement si elle existe ; vecteurs normés et dans l’ordre', async () => {
      const r = sens.reglageSens(env());
      const v = await sens.plonger(r, ['un vélo rouge', 'une voiture bleue']);
      expect(service.recus[0]!.chemin).toBe('/v1/embeddings');
      expect(service.recus[0]!.corps).toEqual({ model: 'plongeur', input: ['un vélo rouge', 'une voiture bleue'], encoding_format: 'float' });
      expect(service.recus[0]!.entetes.authorization).toBeUndefined();
      expect(v).toHaveLength(2);
      const norme = Math.hypot(...v[0]);
      expect(norme).toBeCloseTo(1, 5);
      const attendu = plongementDe('un vélo rouge');
      expect(v[0][0]).toBeCloseTo(attendu[0]! / Math.hypot(...attendu), 5);
      await sens.plonger(sens.reglageSens(env({ HUMALIS_PLONGEMENTS_CLE: 'cle-plongements', HUMALIS_PLONGEMENTS_DIMENSION: '16' })), ['x']);
      expect(service.recus[1]!.entetes.authorization).toBe('Bearer cle-plongements');
      expect(service.recus[1]!.corps.dimensions).toBe(16);
    });

    it('format Gemini : batchEmbedContents, la clé en x-goog-api-key, la dimension demandée', async () => {
      const r = sens.reglageSens({ HUMALIS_PLONGEMENTS_ADRESSE: `${service.adresse}/v1beta/models`, HUMALIS_PLONGEMENTS_MODELE: 'plongeur', HUMALIS_PLONGEMENTS_FORMAT: 'gemini', HUMALIS_PLONGEMENTS_CLE: 'cle-g', HUMALIS_PLONGEMENTS_DIMENSION: '16' });
      const v = await sens.plonger(r, ['bonjour']);
      expect(service.recus[0]!.chemin).toBe('/v1beta/models/plongeur:batchEmbedContents');
      expect(service.recus[0]!.entetes['x-goog-api-key']).toBe('cle-g');
      expect(service.recus[0]!.corps).toEqual({ requests: [{ model: 'models/plongeur', content: { parts: [{ text: 'bonjour' }] }, outputDimensionality: 16 }] });
      expect(v[0]).toHaveLength(16);
    });

    it.each([
      ['mauvaise-dimension', 'nombres au lieu de'],
      ['non-fini', 'autre chose que des nombres finis'],
      ['trop-peu', 'a rendu 1 plongement(s) pour 2 texte(s)'],
      ['nul', 'un plongement nul'],
      ['illisible', 'illisible'],
      ['panne', 'a répondu 500'],
      ['occupe', 'a répondu 429'],
    ])('le service répond « %s » : refusé, rien n’est rendu', async (mode, attendu) => {
      service.comportement.mode = mode;
      await expect(sens.plonger(sens.reglageSens(env()), ['un', 'deux'])).rejects.toThrow(attendu);
    });

    it('une dimension exigée (HUMALIS_PLONGEMENTS_DIMENSION) que le service ne suit pas : refusé', async () => {
      service.comportement.dimension = 8;
      await expect(sens.plonger(sens.reglageSens(env({ HUMALIS_PLONGEMENTS_DIMENSION: '16' })), ['x'])).rejects.toThrow('un plongement de 8 nombres au lieu de 16');
    });
  });

  describe('le calcul à l’écriture, et la recherche', () => {
    const creer = (magasin = sens.magasinSensMemoire(), e = env()) => {
      const articles = stockage();
      const s = sens.creerSens({ stockages: { article: articles }, magasin, donnees: { article: ['contenu'] }, env: e, attenteMs: 1 });
      return { articles, s, magasin, ecrits: s.envelopper({ article: articles }).article };
    };

    it('une fiche écrite a son plongement peu après ; la recherche classe par le sens', async () => {
      const { s, ecrits } = creer();
      await ecrits.creer({ titre: 'A', contenu: 'retour d’un colis abîmé pendant la livraison' });
      await ecrits.creer({ titre: 'B', contenu: 'recette de la tarte aux pommes' });
      await ecrits.creer({ titre: 'C', contenu: 'colis abîmé : comment demander un retour' });
      await s.calme();
      const fiches = await (s as any).proches('article', 'retour colis abîmé', 2, [...(await ecrits.lister())]);
      expect(fiches.map((f: any) => f.titre)).toEqual(['C', 'A']);
    });

    it('un texte inchangé n’est pas recalculé ; un texte changé l’est ; une fiche supprimée perd son plongement', async () => {
      const { s, ecrits, magasin } = creer();
      const f = await ecrits.creer({ titre: 'A', contenu: 'un vélo rouge' });
      await s.calme();
      const appels = service.recus.length;
      await ecrits.modifier(f.id, { titre: 'A bis' });
      await s.calme();
      expect(service.recus.length).toBe(appels);
      await ecrits.modifier(f.id, { contenu: 'un vélo bleu' });
      await s.calme();
      expect(service.recus.length).toBe(appels + 1);
      await ecrits.supprimer(f.id);
      await s.calme();
      expect((await magasin.empreintes('article')).size).toBe(0);
    });

    it('le service en panne n’empêche pas d’écrire ; le rattrapage finit le travail', async () => {
      const { s, ecrits, magasin } = creer();
      service.comportement.mode = 'panne';
      const f = await ecrits.creer({ titre: 'A', contenu: 'un vélo rouge' });
      await s.calme();
      expect(f.id).toBeTruthy();
      expect((await magasin.empreintes('article')).size).toBe(0);
      service.comportement.mode = 'bon';
      await s.rattraper();
      await s.calme();
      expect([...(await magasin.empreintes('article')).keys()]).toEqual([f.id]);
    });

    it('changer de modèle recalcule tout au rattrapage', async () => {
      const magasin = sens.magasinSensMemoire();
      const premier = creer(magasin);
      await premier.ecrits.creer({ contenu: 'un vélo rouge' });
      await premier.s.calme();
      const avant = [...(await magasin.empreintes('article')).values()];
      const second = sens.creerSens({ stockages: { article: premier.articles }, magasin, donnees: { article: ['contenu'] }, env: env({ HUMALIS_PLONGEMENTS_MODELE: 'autre' }), attenteMs: 1 });
      await second.rattraper();
      await second.calme();
      expect([...(await magasin.empreintes('article')).values()]).not.toEqual(avant);
    });

    it('la recherche ne rend jamais une fiche hors de celles données (que la personne ne peut pas lire)', async () => {
      const { s, ecrits } = creer();
      await ecrits.creer({ titre: 'privé', contenu: 'colis abîmé retour' });
      const publique = await ecrits.creer({ titre: 'public', contenu: 'tarte aux pommes' });
      await s.calme();
      const r = await s.rechercher('article', { texte: 'colis abîmé retour', nombre: '5' }, [publique], { user: { id: 1 } });
      expect(r).toEqual({ statut: 200, corps: [expect.objectContaining({ titre: 'public' })] });
    });

    it('un magasin qui rendrait une fiche hors de la liste donnée : elle n’est jamais rendue (second garde-fou)', async () => {
      const magasin = { ...sens.magasinSensMemoire(), proches: async () => [{ id: 'etrangere', score: 1 }, { id: 'f1', score: 0.5 }] };
      const s = sens.creerSens({ stockages: { article: stockage() }, magasin, donnees: { article: ['contenu'] }, env: env(), attenteMs: 1 });
      const r = await s.rechercher('article', { texte: 'colis' }, [{ id: 'f1', titre: 'à moi' }], { user: { id: 1 } });
      expect(r).toEqual({ statut: 200, corps: [{ id: 'f1', titre: 'à moi' }] });
    });

    it.each([
      [{ nombre: '5' }, 400, 'le texte cherché est absent ou trop long'],
      [{ texte: 'x'.repeat(20_001) }, 400, 'trop long'],
      [{ texte: 'x', nombre: '0' }, 400, 'le nombre de fiches va de 1 à 100'],
      [{ texte: 'x', nombre: '101' }, 400, 'le nombre de fiches va de 1 à 100'],
      [{ texte: 'x', nombre: '2.5' }, 400, 'le nombre de fiches va de 1 à 100'],
      [{ texte: 'x', nombre: ['1', '2'] }, 400, 'le nombre de fiches va de 1 à 100'],
      [{ texte: ['a', 'b'] }, 400, 'le texte cherché est absent'],
    ])('%j : refusé (%i)', async (requete, statut, attendu) => {
      const { s } = creer();
      const r = await s.rechercher('article', requete, [], { user: { id: 1 } });
      expect(r.statut).toBe(statut);
      expect(r.corps.erreur).toContain(attendu);
    });

    it('un texte vide rend une liste vide sans appeler le service ; sans réglage, 503 dit quoi écrire', async () => {
      const { s } = creer();
      expect(await s.rechercher('article', { texte: '   ' }, [{ id: 'x' }], { user: { id: 1 } })).toEqual({ statut: 200, corps: [] });
      expect(service.recus).toHaveLength(0);
      const sans = creer(sens.magasinSensMemoire(), {}).s;
      const r = await sans.rechercher('article', { texte: 'x' }, [{ id: 'x' }], { user: { id: 1 } });
      expect(r.statut).toBe(503);
      expect(r.corps.erreur).toContain('renseignez HUMALIS_PLONGEMENTS_ADRESSE');
    });

    it('un service en panne pendant la recherche : 503, sans détail du service', async () => {
      const { s } = creer();
      service.comportement.mode = 'panne';
      const r = await s.rechercher('article', { texte: 'x' }, [{ id: 'x' }], { user: { id: 1 } });
      expect(r).toEqual({ statut: 503, corps: { erreur: 'la recherche par le sens a échoué : réessayez dans un instant' } });
    });

    it('le plafond des recherches par compte et par heure : 429', async () => {
      const { s } = creer(sens.magasinSensMemoire(), env({ HUMALIS_PLONGEMENTS_PAR_HEURE: '2' }));
      for (let i = 0; i < 2; i++) expect((await s.rechercher('article', { texte: 'x' + i }, [], { user: { id: 9 } })).statut).toBe(200);
      expect((await s.rechercher('article', { texte: 'y' }, [], { user: { id: 9 } })).statut).toBe(429);
      expect((await s.rechercher('article', { texte: 'y' }, [], { user: { id: 10 } })).statut).toBe(200);
    });
  });

  describe('le magasin d’une base (SQLite ici ; PostgreSQL dans l’essai du serveur produit)', () => {
    it('range, relit, classe et retire, sans index', async () => {
      const magasin = sens.magasinSensBase(baseSqlite(), { article: 'humalis_sens_article' });
      expect(await magasin.avecIndex()).toBe(false);
      const v = (t: string) => { const x = plongementDe(t); const n = Math.hypot(...x); return Float32Array.from(x, (y) => y / n); };
      await magasin.ecrire('article', 'a', 'e1', v('colis abîmé retour'));
      await magasin.ecrire('article', 'b', 'e2', v('tarte aux pommes'));
      await magasin.ecrire('article', 'a', 'e3', v('colis abîmé retour livraison'));
      expect(await magasin.empreintes('article')).toEqual(new Map([['a', 'e3'], ['b', 'e2']]));
      expect(await magasin.empreintes('article', ['b'])).toEqual(new Map([['b', 'e2']]));
      const proches = await magasin.proches('article', v('retour colis'), 5, ['a', 'b']);
      expect(proches.map((p: any) => p.id)).toEqual(['a', 'b']);
      expect(proches[0].score).toBeGreaterThan(proches[1].score);
      expect((await magasin.proches('article', v('retour colis'), 5, ['b'])).map((p: any) => p.id)).toEqual(['b']);
      // Un vecteur d'une autre dimension (un autre modèle) n'est jamais comparé.
      expect(await magasin.proches('article', new Float32Array([1, 0, 0]), 5, ['a', 'b'])).toEqual([]);
      await magasin.supprimer('article', 'a');
      expect([...(await magasin.empreintes('article')).keys()]).toEqual(['b']);
    });

    it('un nom de table hors des noms du compilateur est refusé', () => {
      expect(() => sens.magasinSensBase(baseSqlite(), { article: 'x; DROP TABLE y' })).toThrow('nom de table invalide');
    });
  });
});
