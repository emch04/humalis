import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { chargerModuleIa, enFlux, enFluxAnthropic, enFluxGemini, enFluxResponses, fausseReponse, fauxService, messages, texteRecu, type FauxService } from './aide-ia.js';

/**
 * Étape IA0 : le module IA du serveur produit passe sur @astratra/ai (routeur, secours, disjoncteurs, garde-fous),
 * contre un faux service local au format compatible OpenAI. Les réglages d'avant marchent comme avant ; les IA
 * nommées (« ia "rapide" ») se règlent par HUMALIS_IA_RAPIDE_… ; chaque attaque est refusée sans appeler le service.
 */
const SOURCE = [
  'serveur "boutique" :',
  '    roles gerant',
  '    ia',
  '    ia "rapide"',
  '    seul gerant peut demander a ia',
  '    donnee resa :',
  '        total : nombre',
  '    route "resas" :',
  '        seul gerant peut lire resa',
  '        seul gerant peut modifier resa',
  '',
  'page "accueil" :',
  '    titre "Accueil"',
  '',
].join('\n');

const CLE = 'cle-secrete-du-service';
const IAS = ['', 'rapide'];

describe('le module IA produit, sur @astratra/ai, contre un faux service', () => {
  let ia: Record<string, any>;
  let service: FauxService;
  let adresse = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetServeur(application!.serveurs[0]!, { nom: 'b', source: 'b.humalis' });
    const code = fichiers.get('src/humalis/ia.ts')!;
    expect(code).toContain("from '@astratra/ai'");
    expect(code).toContain("from '@astratra/ai/guards'");
    ia = await chargerModuleIa(code);
    service = await fauxService();
    adresse = service.adresse;
    const c = service.comportement;
    c.bon = enFlux(['<thi', 'nk>je réfléchis</think>', 'Bon', 'jour ', 'à vous']);
    c.secours = enFlux(['Je ', 'reprends']);
    c.rapide = enFlux(['Vite ', 'fait']);
    c.panne = (res) => { res.writeHead(500); res.end(); };
    c.occupe = (res) => { res.writeHead(429); res.end(); };
    c.refus = enFlux([''], 'content_filter');
    c.muet = () => { /* ne répond jamais */ };
    c.lent = (res) => { setTimeout(() => enFlux(['Trop ', 'tard'])(res), 400); };
    c.coupure = (res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Début ' } }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'de réponse ' } }] })}\n\n`);
      setTimeout(() => res.socket?.destroy(), 50);
    };
    c.geant = (res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const morceau = `data: ${JSON.stringify({ choices: [{ delta: { content: 'bla '.repeat(250) } }] })}\n\n`;
      let n = 0;
      const ecrire = () => {
        while (n < 4000 && !res.destroyed) {
          n++;
          if (!res.write(morceau)) { res.once('drain', ecrire); return; }
        }
        res.end('data: [DONE]\n\n');
      };
      ecrire();
    };
    c.secret = enFlux(['Voici la clé sk-proj-ABCDEFGH', 'IJKLMNOPQRSTUVWX', 'YZ0123 et voilà ', 'tout']);
    c.jeton = enFlux(['Jeton : e', 'yJhbGciOiJIUzI1NiJ9', '.eyJzdWIiOiIxMjM0NTY3ODkwIn0', '.SflKxwRJSMeKKF2QT4fwpM', ' fin']);
    c.pem = enFlux(['Clé : -----BEGIN PRIV', 'ATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC\n', '-----END PRIVATE KEY----- et la suite']);
    c.gem = enFluxGemini(['Bon', 'jour ', 'à vous']);
    c.gemrefus = enFluxGemini([''], 'SAFETY');
    c.gemsecret = enFluxGemini(['Voici la clé sk-proj-ABCDEFGH', 'IJKLMNOPQRSTUVWXYZ0123 et voilà ', 'tout']);
    c.resp = enFluxResponses(['Bon', 'jour ', 'à vous']);
    c.resprefus = enFluxResponses([''], { refus: true });
    c.anth = enFluxAnthropic(['Bon', 'jour ', 'à vous']);
    c.anthrefus = enFluxAnthropic([''], 'refusal');
    c.anthsecret = enFluxAnthropic(['Voici la clé sk-proj-ABCDEFGH', 'IJKLMNOPQRSTUVWXYZ0123 et voilà ', 'tout']);
    c.json = (res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: 'Tout d’un coup' }, finish_reason: 'stop' }] })); };
  });
  afterAll(() => service.fermer());

  const env = (reglages: Record<string, string>) => reglages;
  type Options = { corps?: Record<string, unknown>; user?: number; options?: Record<string, unknown>; gestion?: unknown; avant?: (fermer: () => void, r: ReturnType<typeof fausseReponse>['r']) => void };
  const demander = async (reglages: Record<string, string>, o: Options = {}) => {
    const { r, res, fermer } = fausseReponse();
    const gestion = (o.gestion ?? ia.creerIa(ia.compterMemoire(), reglages, { ias: IAS, ...o.options })) as (q: unknown, s: unknown, n: (e?: unknown) => void) => Promise<void>;
    const origine = res.write.bind(res);
    if (o.avant) res.write = (m: string) => { const v = origine(m); o.avant!(fermer, r); return v; };
    await new Promise<void>((ok, ko) => gestion({ body: o.corps ?? { question: 'Bonjour ?' }, user: { id: o.user ?? 7 } }, res, (e?: unknown) => (e ? ko(e) : ok())).then(ok, ko));
    return r;
  };
  const silencieux = async <T>(f: () => Promise<T>): Promise<{ valeur: T; journal: string }> => {
    const erreur = console.error;
    const avert = console.warn;
    const journal: unknown[] = [];
    console.error = (...a: unknown[]) => journal.push(a);
    console.warn = (...a: unknown[]) => journal.push(a);
    try { return { valeur: await f(), journal: JSON.stringify(journal) }; } finally { console.error = erreur; console.warn = avert; }
  };

  describe('les réglages d’avant, inchangés', () => {
    it('la réponse part au fil de l’eau, sans la réflexion ; sans clé, aucun en-tête d’autorisation ; ni température ni longueur imposées', async () => {
      const r = await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1/', HUMALIS_IA_MODELE: 'modele-local' }));
      expect(r.statut).toBe(200);
      expect(r.entetes['Content-Type']).toBe('text/event-stream');
      expect(texteRecu(r.morceaux)).toBe('Bonjour à vous');
      expect(r.morceaux.length).toBeGreaterThanOrEqual(2);
      const recu = service.recus.at(-1)!;
      expect(recu.chemin).toBe('/bon/v1/chat/completions');
      expect(recu.autorisation).toBeUndefined();
      expect(recu.corps).toEqual({ model: 'modele-local', messages: [{ role: 'user', content: 'Bonjour ?' }], stream: true });
    });

    it('avec une clé et HUMALIS_IA_JETONS : la clé en Bearer, la longueur en max_tokens ; une adresse finie par /chat/completions est gardée', async () => {
      await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1/chat/completions', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_CLE: CLE, HUMALIS_IA_JETONS: '500' }));
      const recu = service.recus.at(-1)!;
      expect(recu.chemin).toBe('/bon/v1/chat/completions');
      expect(recu.autorisation).toBe('Bearer ' + CLE);
      expect(recu.corps.max_tokens).toBe(500);
    });

    it('un service qui ne répond pas en flux : la réponse entière, d’un coup', async () => {
      expect(messages((await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/json/v1', HUMALIS_IA_MODELE: 'a' }))).morceaux)).toEqual([{ t: 'Tout d’un coup' }]);
    });

    it('le premier service tombe avant d’écrire : le secours (_2) reprend', async () => {
      const r = await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/panne/v1', HUMALIS_IA_MODELE: 'a', HUMALIS_IA_ADRESSE_2: adresse + '/secours/v1', HUMALIS_IA_MODELE_2: 'b' }));
      expect(texteRecu(r.morceaux)).toBe('Je reprends');
      expect(service.recus.at(-1)!.corps.model).toBe('b');
    });

    it('sans secours : une panne, un service débordé et un refus ont chacun leur message, et la clé n’est jamais dans le journal', async () => {
      const { valeur, journal } = await silencieux(async () => [
        messages((await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/panne/v1', HUMALIS_IA_MODELE: 'a', HUMALIS_IA_CLE: CLE }))).morceaux),
        messages((await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/occupe/v1', HUMALIS_IA_MODELE: 'a', HUMALIS_IA_CLE: CLE }))).morceaux),
        messages((await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/refus/v1', HUMALIS_IA_MODELE: 'a', HUMALIS_IA_CLE: CLE }))).morceaux),
      ]);
      expect(valeur).toEqual([
        [{ erreur: "L'IA n'a pas répondu : réessayez dans un instant." }],
        [{ erreur: "L'IA est très demandée : réessayez dans un instant." }],
        [{ erreur: "L'IA a refusé de répondre à cette demande." }],
      ]);
      expect(journal).not.toContain(CLE);
      expect(journal).not.toContain('Bonjour ?');
    });

    it('sans adresse ni modèle : 503, et le message dit exactement quoi régler', async () => {
      const r = await demander({});
      expect(r.statut).toBe(503);
      expect(r.json).toEqual({ erreur: "l'IA n'est pas réglée sur ce serveur : renseignez HUMALIS_IA_ADRESSE et HUMALIS_IA_MODELE dans le .env" });
      expect((await demander({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1' })).json).toEqual({ erreur: "l'IA n'est pas réglée sur ce serveur : renseignez HUMALIS_IA_MODELE dans le .env" });
      expect((await demander({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_CLE_2: 'k' })).statut).toBe(503);
    });

    it('une question vide ou trop longue : 400, sans appeler le service', async () => {
      const avant = service.recus.length;
      const reglages = env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm' });
      for (const corps of [{ question: '' }, { question: '   ' }, { question: 'x'.repeat(20001) }, { question: 42 }, {}]) {
        expect((await demander(reglages, { corps })).statut, JSON.stringify(corps).slice(0, 40)).toBe(400);
      }
      expect(service.recus.length).toBe(avant);
    });
  });

  describe('le format du service', () => {
    it('HUMALIS_IA_FORMAT vide ou « openai » : le format compatible OpenAI', async () => {
      expect(texteRecu((await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_FORMAT: 'openai' }))).morceaux)).toBe('Bonjour à vous');
      expect(texteRecu((await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_FORMAT: ' OpenAI ' }))).morceaux)).toBe('Bonjour à vous');
    });

    it('un format inconnu : 503, le message dit les formats possibles, rien n’est envoyé', async () => {
      const avant = service.recus.length;
      const r = await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_FORMAT: 'autre' }));
      expect(r.statut).toBe(503);
      expect(r.json).toEqual({ erreur: "l'IA n'est pas réglée sur ce serveur : HUMALIS_IA_FORMAT vaut « autre », qui n'est pas un format connu (formats : openai, gemini, anthropic, responses)" });
      const r2 = await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_ADRESSE_2: adresse + '/bon/v1', HUMALIS_IA_MODELE_2: 'm', HUMALIS_IA_FORMAT_2: 'mistral' }));
      expect((r2.json as { erreur: string }).erreur).toContain('HUMALIS_IA_FORMAT_2 vaut « mistral »');
      expect(service.recus.length).toBe(avant);
    });
  });

  describe('le format de Gemini (HUMALIS_IA_FORMAT=gemini), par askGeminiModel du pack', () => {
    const GEM = { HUMALIS_IA_FORMAT: 'gemini', HUMALIS_IA_MODELE: 'gemini-essai', HUMALIS_IA_CLE: CLE };

    it('la réponse part au fil de l’eau ; la clé part en x-goog-api-key ; ni température ni longueur imposées', async () => {
      const r = await demander(env({ ...GEM, HUMALIS_IA_ADRESSE: adresse + '/gem/v1beta/models', HUMALIS_IA_CLE: CLE }));
      expect(r.statut).toBe(200);
      expect(texteRecu(r.morceaux)).toBe('Bonjour à vous');
      expect(r.morceaux.length).toBeGreaterThanOrEqual(2);
      const recu = service.recus.at(-1)!;
      expect(recu.chemin).toBe('/gem/v1beta/models/gemini-essai:streamGenerateContent?alt=sse');
      expect(recu.entetes['x-goog-api-key']).toBe(CLE);
      expect(recu.autorisation).toBeUndefined();
      expect(recu.corps.contents).toEqual([{ role: 'user', parts: [{ text: 'Bonjour ?' }] }]);
      expect(recu.corps.generationConfig ?? {}).toEqual({});
    });

    it('une adresse sans /models le reçoit ; HUMALIS_IA_JETONS devient maxOutputTokens ; sans clé, refusé (le format gemini en demande une)', async () => {
      await demander(env({ ...GEM, HUMALIS_IA_ADRESSE: adresse + '/gem/v1beta/', HUMALIS_IA_CLE: CLE, HUMALIS_IA_JETONS: '500' }));
      const recu = service.recus.at(-1)!;
      expect(recu.chemin).toBe('/gem/v1beta/models/gemini-essai:streamGenerateContent?alt=sse');
      expect(recu.corps.generationConfig).toEqual({ maxOutputTokens: 500 });
      const avant = service.recus.length;
      const sans = await demander(env({ ...GEM, HUMALIS_IA_CLE: '', HUMALIS_IA_ADRESSE: adresse + '/gem/v1beta/models' }));
      expect(sans.statut).toBe(503);
      expect(sans.json).toEqual({ erreur: "l'IA n'est pas réglée sur ce serveur : le format gemini demande une clé, renseignez HUMALIS_IA_CLE dans le .env" });
      expect(service.recus.length).toBe(avant);
    });

    it('un refus de Gemini (SAFETY) a son message ; une panne passe au secours, même d’un autre format', async () => {
      expect(messages((await demander(env({ ...GEM, HUMALIS_IA_ADRESSE: adresse + '/gemrefus/v1beta/models' }))).morceaux)).toEqual([{ erreur: "L'IA a refusé de répondre à cette demande." }]);
      const r = await demander(env({ ...GEM, HUMALIS_IA_ADRESSE: adresse + '/panne/v1beta/models', HUMALIS_IA_ADRESSE_2: adresse + '/secours/v1', HUMALIS_IA_MODELE_2: 'b' }));
      expect(texteRecu(r.morceaux)).toBe('Je reprends');
    });

    it('la clé ne part jamais en clair vers l’extérieur, et un secret dans la réponse est retiré', async () => {
      const avant = service.recus.length;
      const r = await demander(env({ ...GEM, HUMALIS_IA_ADRESSE: 'http://ia.exemple.fr/v1beta/models', HUMALIS_IA_CLE: CLE }));
      expect(r.statut).toBe(503);
      expect((r.json as { erreur: string }).erreur).toContain('HUMALIS_IA_ADRESSE doit commencer par https:// pour recevoir la clé');
      expect(service.recus.length).toBe(avant);
      expect(texteRecu((await demander(env({ ...GEM, HUMALIS_IA_ADRESSE: adresse + '/gemsecret/v1beta/models' }))).morceaux)).toBe('Voici la clé [secret retiré] et voilà tout');
    });

    it('un service Gemini muet est abandonné après le délai de première réponse', async () => {
      const { valeur } = await silencieux(() => demander(env({ ...GEM, HUMALIS_IA_ADRESSE: adresse + '/muet/v1beta/models' }), { options: { premiereReponseMs: 150 } }));
      expect(messages(valeur.morceaux)).toEqual([{ erreur: "L'IA n'a pas répondu : réessayez dans un instant." }]);
    });
  });

  describe('les formats Responses et Anthropic (Messages), par le pack', () => {
    it('responses : l’adresse jusqu’à /v1 reçoit /responses ; flux ; clé en Bearer ; sans état ; ni température ni longueur imposées', async () => {
      const r = await demander(env({ HUMALIS_IA_FORMAT: 'responses', HUMALIS_IA_ADRESSE: adresse + '/resp/v1', HUMALIS_IA_MODELE: 'modele-r', HUMALIS_IA_CLE: CLE }));
      expect(texteRecu(r.morceaux)).toBe('Bonjour à vous');
      expect(r.morceaux.length).toBeGreaterThanOrEqual(2);
      const recu = service.recus.at(-1)!;
      expect(recu.chemin).toBe('/resp/v1/responses');
      expect(recu.autorisation).toBe('Bearer ' + CLE);
      expect(recu.corps).toMatchObject({ model: 'modele-r', stream: true, store: false });
      expect(recu.corps).not.toHaveProperty('temperature');
      expect(recu.corps).not.toHaveProperty('max_output_tokens');
      expect(recu.corps).not.toHaveProperty('previous_response_id');
      expect(JSON.stringify(recu.corps.input)).toContain('Bonjour ?');
    });

    it('responses sans clé (Ollama, LM Studio) : aucun en-tête d’autorisation ; HUMALIS_IA_JETONS en max_output_tokens ; un refus a son message', async () => {
      await demander(env({ HUMALIS_IA_FORMAT: 'responses', HUMALIS_IA_ADRESSE: adresse + '/resp/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_JETONS: '300' }));
      expect(service.recus.at(-1)!.autorisation).toBeUndefined();
      expect(service.recus.at(-1)!.corps.max_output_tokens).toBe(300);
      expect(messages((await demander(env({ HUMALIS_IA_FORMAT: 'responses', HUMALIS_IA_ADRESSE: adresse + '/resprefus/v1', HUMALIS_IA_MODELE: 'm' }))).morceaux).at(-1)).toEqual({ erreur: "L'IA a refusé de répondre à cette demande." });
    });

    it('anthropic : l’adresse jusqu’à /v1 reçoit /messages ; clé en x-api-key ; version d’API ; longueur obligatoire (1 200 sans réglage)', async () => {
      const r = await demander(env({ HUMALIS_IA_FORMAT: 'anthropic', HUMALIS_IA_ADRESSE: adresse + '/anth/v1', HUMALIS_IA_MODELE: 'modele-a', HUMALIS_IA_CLE: CLE }));
      expect(texteRecu(r.morceaux)).toBe('Bonjour à vous');
      const recu = service.recus.at(-1)!;
      expect(recu.chemin).toBe('/anth/v1/messages');
      expect(recu.entetes['x-api-key']).toBe(CLE);
      expect(recu.entetes['anthropic-version']).toBeTruthy();
      expect(recu.autorisation).toBeUndefined();
      expect(recu.corps).toMatchObject({ model: 'modele-a', stream: true, max_tokens: 1200 });
      expect(recu.corps).not.toHaveProperty('temperature');
      await demander(env({ HUMALIS_IA_FORMAT: 'anthropic', HUMALIS_IA_ADRESSE: adresse + '/anth/v1/messages', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_CLE: CLE, HUMALIS_IA_JETONS: '300' }));
      expect(service.recus.at(-1)!.chemin).toBe('/anth/v1/messages');
      expect(service.recus.at(-1)!.corps.max_tokens).toBe(300);
    });

    it('anthropic : un refus a son message, un secret est retiré, une panne passe au secours d’un autre format', async () => {
      const A = { HUMALIS_IA_FORMAT: 'anthropic', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_CLE: CLE };
      expect(messages((await demander(env({ ...A, HUMALIS_IA_ADRESSE: adresse + '/anthrefus/v1' }))).morceaux)).toEqual([{ erreur: "L'IA a refusé de répondre à cette demande." }]);
      expect(texteRecu((await demander(env({ ...A, HUMALIS_IA_ADRESSE: adresse + '/anthsecret/v1' }))).morceaux)).toBe('Voici la clé [secret retiré] et voilà tout');
      const r = await demander(env({ ...A, HUMALIS_IA_ADRESSE: adresse + '/panne/v1', HUMALIS_IA_ADRESSE_2: adresse + '/resp/v1', HUMALIS_IA_MODELE_2: 'r', HUMALIS_IA_FORMAT_2: 'responses' }));
      expect(texteRecu(r.morceaux)).toBe('Bonjour à vous');
    });

    it('la clé ne part jamais en clair vers l’extérieur, quel que soit le format', async () => {
      const avant = service.recus.length;
      for (const format of ['anthropic', 'responses']) {
        const r = await demander(env({ HUMALIS_IA_FORMAT: format, HUMALIS_IA_ADRESSE: 'http://ia.exemple.fr/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_CLE: CLE }));
        expect(r.statut, format).toBe(503);
      }
      expect(service.recus.length).toBe(avant);
    });
  });

  describe('le plafond et la longueur de chaque IA nommée', () => {
    it('HUMALIS_IA_RAPIDE_JETONS vaut pour « rapide » ; sans lui, HUMALIS_IA_JETONS', async () => {
      const reglages = env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'grand', HUMALIS_IA_JETONS: '500', HUMALIS_IA_RAPIDE_ADRESSE: adresse + '/rapide/v1', HUMALIS_IA_RAPIDE_MODELE: 'petit', HUMALIS_IA_RAPIDE_JETONS: '77' });
      await demander(reglages, { corps: { question: 'x', ia: 'rapide' } });
      expect(service.recus.at(-1)!.corps.max_tokens).toBe(77);
      await demander(reglages);
      expect(service.recus.at(-1)!.corps.max_tokens).toBe(500);
      const { HUMALIS_IA_RAPIDE_JETONS: _, ...sansLongueur } = reglages;
      await demander(sansLongueur, { corps: { question: 'x', ia: 'rapide' } });
      expect(service.recus.at(-1)!.corps.max_tokens).toBe(500);
    });

    it('HUMALIS_IA_RAPIDE_PAR_HEURE se compte à part du plafond commun', async () => {
      const reglages = env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_RAPIDE_ADRESSE: adresse + '/rapide/v1', HUMALIS_IA_RAPIDE_MODELE: 'p', HUMALIS_IA_PAR_HEURE: '2', HUMALIS_IA_RAPIDE_PAR_HEURE: '1' });
      const gestion = ia.creerIa(ia.compterMemoire(), reglages, { ias: IAS });
      const rapide = { question: 'x', ia: 'rapide' };
      expect((await demander(reglages, { gestion, corps: rapide })).statut).toBe(200);
      expect((await demander(reglages, { gestion, corps: rapide })).statut).toBe(429);
      // Le plafond commun n'a rien perdu : l'IA sans nom a encore ses deux questions.
      expect((await demander(reglages, { gestion })).statut).toBe(200);
      expect((await demander(reglages, { gestion })).statut).toBe(200);
      expect((await demander(reglages, { gestion })).statut).toBe(429);
      expect((await demander(reglages, { gestion, user: 8, corps: rapide })).statut).toBe(200);
    });
  });

  describe('les IA nommées (P1)', () => {
    const RAPIDE = { HUMALIS_IA_RAPIDE_ADRESSE: '', HUMALIS_IA_RAPIDE_MODELE: 'petit' };

    it('« ia "rapide" » se règle par HUMALIS_IA_RAPIDE_… et répond à { ia: "rapide" } ; l’IA sans nom garde ses réglages', async () => {
      const reglages = env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'grand', ...RAPIDE, HUMALIS_IA_RAPIDE_ADRESSE: adresse + '/rapide/v1', HUMALIS_IA_RAPIDE_CLE: CLE });
      const r = await demander(reglages, { corps: { question: 'Vite ?', ia: 'rapide' } });
      expect(texteRecu(r.morceaux)).toBe('Vite fait');
      expect(service.recus.at(-1)!.corps.model).toBe('petit');
      expect(service.recus.at(-1)!.autorisation).toBe('Bearer ' + CLE);
      expect(texteRecu((await demander(reglages)).morceaux)).toBe('Bonjour à vous');
      expect(service.recus.at(-1)!.corps.model).toBe('grand');
      expect(service.recus.at(-1)!.autorisation).toBeUndefined();
    });

    it('une IA nommée a son secours (_2)', async () => {
      const r = await demander(env({ HUMALIS_IA_RAPIDE_ADRESSE: adresse + '/panne/v1', HUMALIS_IA_RAPIDE_MODELE: 'a', HUMALIS_IA_RAPIDE_ADRESSE_2: adresse + '/secours/v1', HUMALIS_IA_RAPIDE_MODELE_2: 'b' }), { corps: { question: 'x', ia: 'rapide' } });
      expect(texteRecu(r.morceaux)).toBe('Je reprends');
    });

    it('une IA nommée sans réglage : 503, le message la nomme et dit ses variables', async () => {
      const r = await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm' }), { corps: { question: 'x', ia: 'rapide' } });
      expect(r.statut).toBe(503);
      expect(r.json).toEqual({ erreur: "l'IA « rapide » n'est pas réglée sur ce serveur : renseignez HUMALIS_IA_RAPIDE_ADRESSE et HUMALIS_IA_RAPIDE_MODELE dans le .env" });
    });

    it('un nom d’IA que le serveur n’a pas, ou qui n’est pas un texte : 400, sans appeler aucun service', async () => {
      const avant = service.recus.length;
      const reglages = env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_AUTRE_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_AUTRE_MODELE: 'm' });
      for (const nom of ['autre', '__proto__', 'constructor', 'RAPIDE', 42, null, ['rapide'], { nom: 'rapide' }]) {
        const r = await demander(reglages, { corps: { question: 'x', ia: nom } });
        expect(r.statut, JSON.stringify(nom)).toBe(400);
        expect(r.json, JSON.stringify(nom)).toEqual({ erreur: "cette IA n'existe pas sur ce serveur" });
      }
      expect(service.recus.length).toBe(avant);
    });

    it('la clé ne part jamais en clair hors de la machine, pour une IA nommée et pour son secours', async () => {
      const avant = service.recus.length;
      for (const [variable, valeur] of [['HUMALIS_IA_RAPIDE_ADRESSE', 'http://ia.exemple.fr/v1'], ['HUMALIS_IA_RAPIDE_ADRESSE_2', 'http://10.0.0.5:11434/v1']]) {
        const reglages = { HUMALIS_IA_RAPIDE_ADRESSE: adresse + '/rapide/v1', HUMALIS_IA_RAPIDE_MODELE: 'm', HUMALIS_IA_RAPIDE_ADRESSE_2: adresse + '/secours/v1', HUMALIS_IA_RAPIDE_MODELE_2: 'm', HUMALIS_IA_RAPIDE_CLE: CLE, HUMALIS_IA_RAPIDE_CLE_2: CLE, [variable]: valeur };
        const r = await demander(reglages, { corps: { question: 'x', ia: 'rapide' } });
        expect(r.statut, variable).toBe(503);
        expect((r.json as { erreur: string }).erreur).toContain(`${variable} doit commencer par https:// pour recevoir la clé`);
      }
      expect(service.recus.length).toBe(avant);
      expect(ia.servicesIa({ HUMALIS_IA_RAPIDE_ADRESSE: 'http://localhost:11434/v1', HUMALIS_IA_RAPIDE_MODELE: 'm', HUMALIS_IA_RAPIDE_CLE: 'k' }, 'rapide')).toHaveProperty('services');
      expect(ia.servicesIa({ HUMALIS_IA_RAPIDE_ADRESSE: 'http://127.0.0.1.exemple.fr/v1', HUMALIS_IA_RAPIDE_MODELE: 'm', HUMALIS_IA_RAPIDE_CLE: 'k' }, 'rapide')).toHaveProperty('manque');
    });

    it('le plafond par compte et par heure est commun à toutes les IA du serveur', async () => {
      const reglages = env({ HUMALIS_IA_ADRESSE: adresse + '/bon/v1', HUMALIS_IA_MODELE: 'm', HUMALIS_IA_RAPIDE_ADRESSE: adresse + '/rapide/v1', HUMALIS_IA_RAPIDE_MODELE: 'p', HUMALIS_IA_PAR_HEURE: '2' });
      const gestion = ia.creerIa(ia.compterMemoire(), reglages, { ias: IAS });
      expect((await demander(reglages, { gestion })).statut).toBe(200);
      expect((await demander(reglages, { gestion, corps: { question: 'x', ia: 'rapide' } })).statut).toBe(200);
      const trop = await demander(reglages, { gestion, corps: { question: 'x', ia: 'rapide' } });
      expect(trop.statut).toBe(429);
      expect(trop.json).toEqual({ erreur: "vous avez posé beaucoup de questions : réessayez dans l'heure" });
      expect((await demander(reglages, { gestion, user: 8 })).statut).toBe(200);
    });
  });

  describe('le routeur et les disjoncteurs du pack', () => {
    it('après un 429, le service débordé se repose : la question suivante va droit au secours', async () => {
      const reglages = env({ HUMALIS_IA_ADRESSE: adresse + '/occupe/v1', HUMALIS_IA_MODELE: 'a', HUMALIS_IA_ADRESSE_2: adresse + '/secours/v1', HUMALIS_IA_MODELE_2: 'b' });
      const gestion = ia.creerIa(ia.compterMemoire(), reglages, { ias: IAS });
      expect(texteRecu((await demander(reglages, { gestion })).morceaux)).toBe('Je reprends');
      const avant = service.recus.length;
      expect(texteRecu((await demander(reglages, { gestion })).morceaux)).toBe('Je reprends');
      expect(service.recus.slice(avant).map((r) => r.chemin)).toEqual(['/secours/v1/chat/completions']);
    });

    it('un service toujours en panne : son disjoncteur s’ouvre, il n’est plus appelé pendant un moment', async () => {
      const reglages = env({ HUMALIS_IA_ADRESSE: adresse + '/panne/v1', HUMALIS_IA_MODELE: 'a' });
      const gestion = ia.creerIa(ia.compterMemoire(), reglages, { ias: IAS });
      const avant = service.recus.length;
      const { valeur } = await silencieux(async () => {
        const fins = [];
        for (let i = 0; i < 8; i++) fins.push(messages((await demander(reglages, { gestion })).morceaux));
        return fins;
      });
      for (const fin of valeur) expect(fin).toEqual([{ erreur: "L'IA n'a pas répondu : réessayez dans un instant." }]);
      const appels = service.recus.length - avant;
      expect(appels).toBeGreaterThanOrEqual(3);
      expect(appels).toBeLessThan(8);
    });
  });

  describe('les attaques et les pannes du service', () => {
    it('un service qui ne répond jamais : la page reçoit une erreur après le délai de première réponse, et le secours reprend s’il existe', async () => {
      const options = { premiereReponseMs: 150 };
      const { valeur } = await silencieux(async () => [
        await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/muet/v1', HUMALIS_IA_MODELE: 'a' }), { options }),
        await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/muet/v1', HUMALIS_IA_MODELE: 'a', HUMALIS_IA_ADRESSE_2: adresse + '/secours/v1', HUMALIS_IA_MODELE_2: 'b' }), { options }),
        await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/lent/v1', HUMALIS_IA_MODELE: 'a' }), { options }),
      ]);
      expect(messages(valeur[0]!.morceaux)).toEqual([{ erreur: "L'IA n'a pas répondu : réessayez dans un instant." }]);
      expect(texteRecu(valeur[1]!.morceaux)).toBe('Je reprends');
      expect(messages(valeur[2]!.morceaux)).toEqual([{ erreur: "L'IA n'a pas répondu : réessayez dans un instant." }]);
    });

    it('une coupure en pleine réponse : la page garde le début et reçoit une erreur ; le secours ne mêle jamais sa réponse', async () => {
      const reglages = env({ HUMALIS_IA_ADRESSE: adresse + '/coupure/v1', HUMALIS_IA_MODELE: 'a', HUMALIS_IA_ADRESSE_2: adresse + '/secours/v1', HUMALIS_IA_MODELE_2: 'b' });
      const avant = service.recus.length;
      const { valeur: r } = await silencieux(() => demander(reglages));
      const recus = messages(r.morceaux);
      expect(recus.at(-1)).toEqual({ erreur: "L'IA n'a pas répondu : réessayez dans un instant." });
      expect(texteRecu(r.morceaux)).toMatch(/^Début (de )?/);
      expect(texteRecu(r.morceaux)).not.toContain('reprends');
      expect(service.recus.slice(avant).map((x) => x.chemin)).toEqual(['/coupure/v1/chat/completions']);
    });

    it('une réponse géante est coupée à la longueur maximale, avec un message', async () => {
      const { valeur: r } = await silencieux(() => demander(env({ HUMALIS_IA_ADRESSE: adresse + '/geant/v1', HUMALIS_IA_MODELE: 'a' }), { options: { reponseMax: 5000 } }));
      expect(texteRecu(r.morceaux).length).toBeLessThanOrEqual(5000);
      expect(texteRecu(r.morceaux).length).toBeGreaterThan(1000);
      expect(messages(r.morceaux).at(-1)).toEqual({ erreur: "La réponse de l'IA était trop longue : elle a été coupée." });
      expect(r.fini).toBe(true);
    });

    it('la page qui s’en va arrête la question : plus rien n’est écrit après', async () => {
      let ferme = false;
      const r = await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/coupure/v1', HUMALIS_IA_MODELE: 'a' }), { avant: (fermer, reponse) => { if (!ferme) { ferme = true; reponse.morceaux.push('FERMEE'); fermer(); } } });
      const apres = r.morceaux.slice(r.morceaux.indexOf('FERMEE') + 1);
      expect(apres).toEqual([]);
      expect(r.fini).toBe(true);
    });

    it('un secret (clé d’API) dans la réponse est retiré avant de partir, même coupé entre deux morceaux', async () => {
      const r = await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/secret/v1', HUMALIS_IA_MODELE: 'a' }));
      const texte = texteRecu(r.morceaux);
      expect(texte).not.toMatch(/sk-proj|ABCDEFGH|IJKLMNOP/);
      expect(texte).toBe('Voici la clé [secret retiré] et voilà tout');
    });

    it('un jeton JWT et une clé privée coupés en morceaux sont retirés ; rien du jeton ne part, pas même sa première lettre', async () => {
      const jeton = texteRecu((await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/jeton/v1', HUMALIS_IA_MODELE: 'a' }))).morceaux);
      expect(jeton).not.toMatch(/hbGci|zdWIi|SflKx/);
      expect(jeton).toBe('Jeton : [secret retiré] fin');
      const pem = texteRecu((await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/pem/v1', HUMALIS_IA_MODELE: 'a' }))).morceaux);
      expect(pem).not.toMatch(/MIIEv|BEGIN PRIV/);
      expect(pem).toBe('Clé : [secret retiré] et la suite');
    });

    it('la même clé, donnée par la personne dans sa question, peut revenir dans la réponse', async () => {
      const r = await demander(env({ HUMALIS_IA_ADRESSE: adresse + '/secret/v1', HUMALIS_IA_MODELE: 'a' }), { corps: { question: 'Que fait sk-proj-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123 ?' } });
      expect(texteRecu(r.morceaux)).toBe('Voici la clé sk-proj-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123 et voilà tout');
    });
  });
});
