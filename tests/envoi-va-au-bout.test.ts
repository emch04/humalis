import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';

/**
 * Un envoi commencé par une page (à son ouverture, à la fermeture d'une fenêtre) va au bout même si la personne la quitte
 * aussitôt, comme sur le web. Une lecture, elle, s'arrête avec la page qui l'attendait.
 * Ici, la session se renouvelle pendant l'envoi : quitter la page à cet instant laissait la demande sans suite.
 */
const app = (base: string) => compiler(programme('source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', 'page "accueil" :', '>titre "A"', '>si utilisateur est connecte :', '>>texte "Bonjour"')).application! as never;

let api: Server, base = '', recus: string[] = [], perime = false;
beforeAll(async () => {
  api = createServer((req, res) => {
    req.resume().on('end', () => {
      const jeton = /^Bearer (\S+)/.exec(req.headers.authorization ?? '')?.[1] ?? 'personne';
      const repondre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(d)); };
      // La session s'ouvre, puis son jeton court se périme.
      if (req.url === '/auth/me') return jeton === 'neuf' || !perime ? (perime = true, repondre(200, { data: { id: 'a' } })) : repondre(401, {});
      // Le renouvellement est lent : la page est quittée pendant qu'il répond.
      if (req.url === '/auth/refresh') return void setTimeout(() => repondre(200, { data: { token: 'neuf', refreshToken: 'suite-2' } }), 500);
      recus.push(`${req.method} ${req.url} ${jeton}`);
      repondre(jeton === 'neuf' ? 200 : 401, {});
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { recus = []; perime = false; });
afterAll(() => { api.closeAllConnections(); api.close(); });

const ENVOI = ['POST /achats vieux', 'POST /achats neuf'], LECTURE = ['GET /achats vieux'];

describe('la page est quittée pendant que la session se renouvelle', () => {
  it.skipIf('raison' in jvm)('Android : l’envoi repart et va au bout, la lecture s’arrête (exécuté)', async () => {
    const quitter = (action: string) => `
    Session.ouvrir(mapOf("token" to "vieux", "refreshToken" to "suite-1"))
    val page = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default + kotlinx.coroutines.SupervisorJob())
    val chargement = page.launch { ${action} }
    kotlinx.coroutines.delay(200); chargement.cancel(); kotlinx.coroutines.delay(1500)`;
    await jouerKotlin(app(base), base, quitter('Serveur.appel("/achats", envoi = mapOf("objet" to "livre"), source = Sources.api)'));
    expect(recus).toEqual(ENVOI);
    recus = []; perime = false;
    await jouerKotlin(app(base), base, quitter('Serveur.appel("/achats", source = Sources.api)'));
    expect(recus).toEqual(LECTURE);
  }, 300_000);

  it.skipIf(!avecSwift)('iPhone, iPad et Mac : l’envoi repart et va au bout (exécuté)', async () => {
    await jouerSwift(app(base), `
await Session.commun.ouvrirSession(.fiche(["data": .fiche(["token": .texte("vieux"), "refreshToken": .texte("suite-1")])]))
let chargement = Task { _ = try? await Serveur.commun.appel("/achats", comme: ValeurHumalis.self, envoi: ["objet": .texte("livre")], source: Sources.api) }
try? await Task.sleep(for: .milliseconds(200)); chargement.cancel(); try? await Task.sleep(for: .milliseconds(1500))`);
    expect(recus).toEqual(ENVOI);
  }, 300_000);

  it('Android : ce qui se fait à la fermeture d’une fenêtre est un geste, il ne s’arrête pas avec la page', () => {
    const { application, diagnostics } = compiler(programme('page "accueil" :', '>variable fermees = 0', '>titre "A"', '>bouton "Ouvrir"', '>fenetre "Avis" :', '>>texte "Bonjour"', '>quand l\'utilisateur clique sur "Ouvrir" :', '>>montrer "Avis"', '>quand la fenetre "Avis" se ferme :', '>>changer fermees par fermees + 1'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const page = [...genererProjetAndroid(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>].find(([n]) => n.endsWith('/PageAccueil.kt'))![1] as string;
    expect(page).toMatch(/LaunchedEffect\(ouverteFenetre1\) \{ if \(etaitOuverte1 && !ouverteFenetre1\) portee\.launch \{ \w+\(\) \}; etaitOuverte1 = ouverteFenetre1 \}/);
    expect(page).toContain('val portee = vieHumalis.portee');
  });
});
