import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { verifierVoixPourLaCible } from '../src/cibles/voix.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';
import { pageJouable } from './aide-page-web.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';
import { construireWeb, playwright, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

/** « envoyer requete … et recevoir chaque evenement : » : une réponse lue ligne après ligne, pendant que l'API l'écrit. */
const SOURCE = (base: string, plus: string[] = []) => [
  'source "api" :', `>adresse "${base}"`, '>erreur dans "message"', '>essais 0', ...plus, '>donnee question :', '>>message : texte', '>donnee evenement :', '>>type : texte', '>>text : texte',
  '>route "discuter" :', '>>creer question et rend une suite de evenement', '>route "notes" :', '>>creer question',
];
const ENVOI = 'envoyer requete vers "discuter" de la source "api" avec message = champ "Message"';
const page = (corps: string[], source = SOURCE('https://api.exemple.org')) => programme(...source, 'page "accueil" a l\'adresse "/" :', '>variable recu = ""', '>titre "A"', '>champ "Message"', '>bouton "Aller"', '>bouton "Finir"', '>texte "[{recu}]"',
  ">quand l'utilisateur clique sur \"Aller\" :", ...corps, ">quand l'utilisateur clique sur \"Finir\" :", '>>arreter la reponse');
const BLOC = ['>>essayer :', `>>>${ENVOI} et recevoir chaque evenement :`, '>>>>si evenement.type est "text" :', '>>>>>changer recu par "{recu}{evenement.text}"', '>>>>si evenement.type est "erreur" :', '>>>>>refuser evenement.text', '>>>changer recu par "{recu}, fini"', '>>si erreur :', '>>>changer recu par "{recu}, {raison}"'];

describe('recevoir chaque … — la phrase', () => {
  it('se lit avec ou sans « avec », et le nom est libre', () => {
    expect(erreurs(page(BLOC))).toEqual([]);
    expect(erreurs(page([`>>${ENVOI.replace(/ avec .*/, '')} et recevoir chaque ligne_lue :`, '>>>changer recu par ligne_lue.text']))).toEqual([]);
  });
  it('ce qui arrive a le type que la route déclare', () => {
    expect(erreurs(page([`>>${ENVOI} et recevoir chaque e :`, '>>>changer recu par e.absent'])).join()).toMatch(/absent/);
    expect(erreurs(page([`>>${ENVOI} et recevoir chaque e :`, '>>>changer recu par "a"', '>>changer recu par e.text'])).join()).toMatch(/« e »/);
  });
  const fautes = (texte: string) => { try { return erreurs(texte).join('\n'); } catch (e) { return (e as Error).message; } };
  const dit = (corps: string[], motif: RegExp, source?: string[]) => expect(fautes(page(corps, source))).toMatch(motif);
  it('chaque faute dit quoi écrire', () => {
    const vide = '>>>changer recu par "a"';
    dit([`>>${ENVOI} et recevoir evenement :`, vide], /écrivez « chaque » et un nom/);
    dit([`>>${ENVOI} dans recu et recevoir chaque e :`, vide], /sans « dans »/);
    dit([`>>${ENVOI}`], /rend une suite de evenement : lisez-la avec « et recevoir chaque evenement : »/);
    dit([`>>${ENVOI.replace('discuter', 'notes')} et recevoir chaque e :`, vide], /rend une seule réponse : gardez-la avec « dans reponse »/);
    dit(['>>envoyer requete vers "https://a.exemple.org/x" avec message = "a" et recevoir chaque e :', vide], /ajoutez « de la source/);
    dit([`>>${ENVOI} et recevoir chaque e :`, '>>>arreter'], /« arreter » s'écrit dans une boucle/);
    dit(BLOC, /« creer »/, SOURCE('https://api.exemple.org').map((l) => l.replace('creer question et rend une suite', 'lire question et rend une suite')));
    dit(BLOC, /la donnée « morceau » n'existe pas/, SOURCE('https://api.exemple.org').map((l) => l.replace('suite de evenement', 'suite de morceau')));
    dit(BLOC, /jeton secret/, SOURCE('https://api.exemple.org', ['>jeton secret depuis l\'environnement "CLE"']));
  });
  it('les cibles sans page vivante la refusent, avec sa ligne', () => {
    const { application } = compiler(page(BLOC));
    for (const cible of ['web', 'desktop', 'apple', 'android', 'windows']) expect(verifierVoixPourLaCible(application!, cible)).toEqual([]);
    const [d] = verifierVoixPourLaCible(application!, 'statique');
    expect(d!.message).toMatch(/« recevoir chaque … » n'est pas produit/);
  });
});

/** L'API de l'essai : ce qu'elle écrit dépend du message reçu. */
let api: Server, base = '', envois: string[] = [], coupes: string[] = [];
const ligne = (type: string, text: string) => `${JSON.stringify({ type, text })}\n`;
const pause = (ms = 15) => new Promise((ok) => setTimeout(ok, ms));
beforeAll(async () => {
  api = createServer((req, res) => {
    const croisees = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method === 'OPTIONS') { res.writeHead(204, croisees); return res.end(); }
    let corps = '';
    req.on('data', (m) => { corps += m; }).on('end', async () => {
      const { message } = JSON.parse(corps || '{}') as { message: string };
      envois.push(message);
      const commencer = (type: string, statut = 200) => res.writeHead(statut, { ...croisees, 'content-type': type, connection: 'close' });
      const refuser = (statut: number, texte: string) => { commencer('application/json', statut); res.end(JSON.stringify({ message: texte })); };
      switch (message) {
        case 'bien': {
          commencer('application/x-ndjson; charset=utf-8');
          // Une ligne, et même une lettre accentuée, arrive en deux fois ; des lignes vides, illisibles ou sans fiche se sautent.
          const octets = Buffer.from(ligne('text', 'été '));
          res.write(octets.subarray(0, octets.indexOf(0xc3) + 1)); await pause();
          res.write(octets.subarray(octets.indexOf(0xc3) + 1)); await pause();
          res.write(`\r\npas du json\n[1]\n{"type":"step"}\r\n${ligne('text', 'puis ')}`); await pause();
          return res.end(ligne('text', 'fin').trim());
        }
        case 'evenements':
          commencer('text/event-stream');
          res.write(`: bonjour\n\nevent: x\nid: 1\n${'data: ' + ligne('text', 'un ')}\n`); await pause();
          return res.end('data:{"type":"text",\ndata: "text":"deux"}\n\ndata: [DONE]\n\n');
        case 'separes':
          commencer('text/event-stream');
          // Une ligne vide finit un événement : ce qui le précède (« ping ») ne se mêle pas au suivant.
          return res.end('data: ping\n\ndata: {"type":"text",\ndata: "text":"après"}\n\n');
        case 'imbrique':
          commencer('text/event-stream');
          // Une ligne du milieu est elle-même une fiche : elle fait partie de l'événement.
          return res.end('data: {"type":"text","detail":\ndata: {"type":"text","text":"dedans"}\ndata: ,"text":"dehors"}\n\n');
        case 'coupe':
          // Une coupure nette. Fermée en douceur, la connexion passe pour une réponse finie chez certains clients (URLSession).
          res.writeHead(200, { ...croisees, 'content-type': 'application/x-ndjson' }); res.write(ligne('text', 'un')); await pause(60);
          res.socket!.resetAndDestroy();
          return;
        case 'plein': return refuser(429, 'Assez');
        case 'pause': return refuser(503, 'Une pause est en cours.');
        case 'page': commencer('text/html'); return res.end('<h1>\nBonjour\n</h1>');
        case 'erreur': commencer('application/x-ndjson'); res.write(ligne('text', 'un')); res.write(ligne('erreur', 'Trop long')); break;
        case 'enorme': commencer('application/x-ndjson'); for (let i = 0; i < 9 && !res.destroyed; i++) { res.write('a'.repeat(1_048_576)); await pause(2); } return res.end();
        case 'long': commencer('application/x-ndjson'); res.write(ligne('text', 'un')); break;
        default: return refuser(400, 'Inconnu');
      }
      // Une réponse qui ne finit pas : le serveur sait quand la page s'en va.
      const vie = setInterval(() => res.write('\n'), 100);
      res.on('close', () => { clearInterval(vie); coupes.push(message); });
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { envois = []; coupes = []; });
afterAll(() => { api.closeAllConnections(); api.close(); });

const app = () => compiler(page(BLOC, SOURCE(base))).application!;
const o = { nom: 'Essai', source: 'a.humalis' } as never;

/** Le même parcours dans chaque langage : ce qui est reçu, puis la fin. « arret » et « quitte » coupent à la première fiche. */
const CAS = ['bien', 'evenements', 'separes', 'imbrique', 'coupe', 'plein', 'pause', 'page', 'erreur', 'enorme', 'arret', 'quitte', 'refus'];
const ATTENDU = [
  'été puis fin, fini', 'un deux, fini', 'après, fini', 'dehors, fini', "un, La réponse s'est interrompue avant la fin.",
  ', Trop de demandes en peu de temps. Patientez un moment, puis réessayez. 429', ', Une pause est en cours. 503',
  ", La réponse n'a pas pu être lue : elle n'est pas en JSON.", 'un, Trop long', ', La réponse du serveur est trop volumineuse.', 'un, fini', 'un, fini', 'un, fini',
];
/** Rien n'est renvoyé tout seul, et chaque arrêt est vu par le serveur. */
const verifierLeServeur = async () => {
  expect(envois).toEqual(['bien', 'evenements', 'separes', 'imbrique', 'coupe', 'plein', 'pause', 'page', 'erreur', 'enorme', 'long', 'long', 'long']);
  for (let i = 0; i < 40 && coupes.length < 4; i++) await pause(50);
  expect(coupes.sort()).toEqual(['erreur', 'long', 'long', 'long']);
};

describe('recevoir chaque … — le transport de chaque cible', () => {
  it('web', async () => {
    const fichiers = genererProjetMoteur(app(), { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-suite-web-'));
    writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
    writeFileSync(join(dossier, 'moteur.js'), 'export const nettoyer = (f) => globalThis.__quitter = f;\nexport const signal = (v) => ({ v });\n');
    writeFileSync(join(dossier, 'outils.js'), 'export const afficherMessage = () => {};\n');
    writeFileSync(join(dossier, 'serveur.js'), (fichiers.get('src/humalis/serveur.js') as string).replaceAll('import.meta.env', '({})'));
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('document', { cookie: '' });
    try {
      const m = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as Record<string, any>;
      const suites = m.suitesDeLaPage(), lignes: string[] = [];
      for (const cas of CAS) {
        let recu = '', fin = 'fini';
        const avant = m.serveur.echecs(), arret = ['arret', 'quitte', 'refus'].includes(cas);
        try {
          await m.serveur.recevoir('/discuter', { message: arret ? 'long' : cas }, async (e: { type: string; text: string }) => {
            if (e.type === 'text') recu += e.text;
            if (e.type === 'erreur') throw new Error(e.text);
            if (cas === 'arret') m.arreterLesReponses();
            if (cas === 'quitte') setTimeout((globalThis as any).__quitter, 20);
            return cas === 'refus' ? undefined : true;
          }, { source: 'api', page: suites });
          if (m.serveur.echecs() > avant) fin = `${m.serveur.raison()}${m.serveur.statut() ? ` ${m.serveur.statut()}` : ''}`;
        } catch (e) { fin = (e as Error).message; }
        lignes.push(`${recu}, ${fin}`);
      }
      expect(lignes).toEqual(ATTENDU);
      expect(suites.size).toBe(0);
      await verifierLeServeur();
    } finally { vi.unstubAllGlobals(); }
  }, 60_000);

  it.skipIf(!avecSwift)('Swift', async () => {
    expect(await jouerSwift(app(), `
struct Evenement: Codable { var type: String?; var text: String? }
let page = ReponsesOuvertesHumalis()
for cas in ${JSON.stringify(CAS)} {
    var recu = "", fin = "fini"
    do {
        try await Serveur.commun.recevoirOuEchouer("/discuter", comme: Evenement.self, envoi: ["message": .texte(["arret", "quitte", "refus"].contains(cas) ? "long" : cas)], source: Sources.api, page: page, tantQue: { cas != "refus" || recu.isEmpty }) { e in
            if e.type == "text" { recu += e.text ?? "" }
            if e.type == "erreur" { throw ErreurHumalis.refus(e.text ?? "") }
            if cas == "arret" { ReponsesOuvertesHumalis.arreterTout() }
            if cas == "quitte" { Task { try? await Task.sleep(for: .milliseconds(20)); page.arreter() } }
        }
    } catch { fin = raisonDe(error); if let s = statutDe(error) { fin += " \\(Int(s))" } }
    print("§\\(recu), \\(fin)")
}`)).toEqual(ATTENDU);
    await verifierLeServeur();
  }, 300_000);

  it.skipIf('raison' in jvm)('Kotlin', async () => {
    expect(await jouerKotlin(app(), base, `
    val page = ReponsesOuvertesHumalis()
    for (cas in listOf(${CAS.map((c) => `"${c}"`).join(', ')})) {
        var recu = ""
        var fin = "fini"
        try {
            Serveur.recevoirOuEchouer("/discuter", mapOf("message" to if (cas in listOf("arret", "quitte", "refus")) "long" else cas), Sources.api, page = page, tantQue = { cas != "refus" || recu.isEmpty() }) { e ->
                if (champ(e, "type") == "text") recu += texte(champ(e, "text"))
                if (champ(e, "type") == "erreur") throw ErreurHumalis(texte(champ(e, "text")))
                if (cas == "arret") ReponsesOuvertesHumalis.arreterTout()
                if (cas == "quitte") kotlin.concurrent.thread { Thread.sleep(20); page.arreter() }
            }
        } catch (e: ErreurHumalis) { fin = e.raison + (e.statut?.let { " $it" } ?: "") }
        println("§$recu, $fin")
    }`)).toEqual(ATTENDU);
    await verifierLeServeur();
  }, 300_000);

  it.skipIf(!avecDotnet)('C#', async () => {
    const f = genererProjetWindows(app(), o).fichiers, prendre = (nom: string) => String([...f].find(([c]) => c.endsWith(`/${nom}`))![1]);
    expect(await lancerCs(app(), `
var page = new ReponsesOuvertesHumalis();
foreach (var cas in new[] { ${CAS.map((c) => `"${c}"`).join(', ')} })
{
    var recu = ""; var fin = "fini";
    try
    {
        await Serveur.RecevoirOuEchouer("/discuter", V.FicheDe(("message", cas is "arret" or "quitte" or "refus" ? "long" : cas)), Sources.Api, page, async e =>
        {
            if (V.T(V.Champ(e, "type")) == "text") recu += V.T(V.Champ(e, "text"));
            if (V.T(V.Champ(e, "type")) == "erreur") throw new ErreurHumalis(V.T(V.Champ(e, "text")));
            if (cas == "arret") ReponsesOuvertesHumalis.ArreterTout();
            if (cas == "quitte") _ = System.Threading.Tasks.Task.Run(async () => { await System.Threading.Tasks.Task.Delay(20); page.Dispose(); });
            await System.Threading.Tasks.Task.CompletedTask;
        }, tantQue: () => cas != "refus" || recu == "");
    }
    catch (ErreurHumalis e) { fin = e.Message + (e.Statut is { } s ? " " + s : ""); }
    Console.WriteLine("§" + recu + ", " + fin);
}`, { 'Suites.cs': prendre('Suites.cs'), 'FluxBornes.cs': prendre('FluxBornes.cs') })).toEqual(ATTENDU);
    await verifierLeServeur();
  }, 240_000);
});

/** Hors de « essayer », un envoi refusé arrête l'événement : dans le bloc aussi, la réponse se ferme et la suite n'est pas jouée. */
describe('recevoir chaque … — un envoi du bloc est refusé', () => {
  const corps = [`>>${ENVOI} et recevoir chaque evenement :`, '>>>envoyer requete vers "notes" de la source "api" avec message = evenement.text', '>>>changer recu par "{recu}{evenement.text}"', '>>changer recu par "{recu} terminé"'];
  afterEach(() => { vi.unstubAllGlobals(); });
  it('web : rien n’est lu de plus, et la suite ne s’exécute pas', async () => {
    const p = await pageJouable(page(corps, SOURCE('http://localhost')), (_m, chemin) => (chemin === '/discuter' ? { texte: ligne('text', 'un') + ligne('text', 'deux') } : { statut: 500, corps: {} }));
    await p.jouer('quandCliqueAller');
    expect(p.recus.map(([, c]) => c)).toEqual(['/discuter', '/notes']);
    expect(p.valeur('recu')).toBe('');
  });
  it('les applications le notent, ferment la réponse et s’arrêtent', () => {
    const a = compiler(page(corps)).application!, tout = (f: Map<string, unknown>, fin: string) => [...f].filter(([n]) => n.endsWith(fin)).map(([, c]) => String(c)).join('\n');
    expect(tout(genererProjetApple(a, o).fichiers, '.swift')).toMatch(/page: suites\.a\(placeHumalis\), tantQue: \{ !refus\d+\.refuse \}\) \{[\s\S]*?refus(\d+)\.refuse = true; return[\s\S]*?guard reception\d+, !refus\1\.refuse else \{ return \}/);
    expect(tout(genererProjetAndroid(a, o).fichiers, '.kt')).toMatch(/page = suites, tantQue = \{ !refus(\d+) \}\)[\s\S]*?refus\1 = true[\s\S]*?if \(!recu\1 \|\| refus\1\) return/);
    expect(tout(genererProjetApple(a, o).fichiers, '.swift')).toContain('@State private var suites = ReponsesOuvertesHumalis()');
    expect(tout(genererProjetWindows(a, o).fichiers, '.cs')).toMatch(/hSuites, async evenement =>[\s\S]*?hRefus(\d+) = true; return;[\s\S]*?tantQue: \(\) => !hRefus\1\);\s*(?:#line[^\n]*\n\s*)?if \(!hRecu\1 \|\| hRefus\1\) return;/);
  });
});

describe('recevoir chaque … — les projets', () => {
  const tout = (f: Map<string, unknown>, fin: string) => [...f].filter(([n]) => n.endsWith(fin)).map(([, c]) => String(c)).join('\n');
  it('la page ferme ses réponses en partant, et « arreter la reponse » les ferme toutes', () => {
    const swift = tout(genererProjetApple(app(), o).fichiers, '.swift');
    expect(swift).toMatch(/try await Serveur\.commun\.recevoirOuEchouer\("\/?discuter", comme: Evenement\.self, .*page: suites\.a\(placeHumalis\)\) \{ evenement in/);
    expect(swift).toMatch(/\.finHumalis\(quittee: \{ suites\.arreter\(\) \}\)/);
    const kotlin = tout(genererProjetAndroid(app(), o).fichiers, '.kt');
    expect(kotlin).toContain('val suites = garder { ReponsesOuvertesHumalis().also { s -> s.devant = { vieHumalis.devant() }; vieHumalis.aLaFin { s.arreter() } } }');
    expect(kotlin).toContain('ReponsesOuvertesHumalis.arreterTout()');
    const cs = tout(genererProjetWindows(app(), o).fichiers, '.cs');
    expect(cs).toContain('Arreter(hSuites);');
    expect(cs).toContain('ReponsesOuvertesHumalis.ArreterTout();');
  });
  it('une application sans cette phrase n’embarque rien de plus', () => {
    const sans = compiler(programme(...SOURCE(base), 'page "a" :', '>titre "A"')).application!;
    for (const f of [genererProjetApple(sans, o).fichiers, genererProjetAndroid(sans, o).fichiers, genererProjetWindows(sans, o).fichiers, genererProjetMoteur(sans, { nom: 'e', source: 'a.humalis' })]) expect([...f.values()].join('\n')).not.toMatch(/ReponsesOuvertesHumalis|recevoirDeLaSource/);
  });
});

describe.skipIf(SANS_NAVIGATEUR)('recevoir chaque … — dans un navigateur', () => {
  let site: Site, nav: any;
  beforeAll(async () => {
    site = await servir(await construireWeb('recevoir-chaque', projetWeb(page(BLOC, SOURCE(base)))), { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });
  it('le texte s’écrit pendant que l’API répond ; « arreter la reponse » garde ce qui est là', async () => {
    const p = await (await nav.newContext()).newPage(), fautes: string[] = [];
    p.on('pageerror', (e: Error) => fautes.push(e.message));
    await p.goto(site.url);
    const aller = async (message: string) => { await p.getByLabel('Message').fill(message); await p.getByRole('button', { name: 'Aller' }).click(); };
    const lu = (t: string) => p.getByText(`[${t}]`, { exact: true }).waitFor({ timeout: 5000 });
    await aller('long');
    await lu('un');
    await p.getByRole('button', { name: 'Finir' }).click();
    await lu('un, fini');
    await aller('erreur');
    await lu('un, finiun, Trop long');
    await aller('long');
    await lu('un, finiun, Trop longun');
    await p.goto('about:blank');
    for (let i = 0; i < 40 && coupes.length < 4; i++) await pause(50);
    expect(coupes).toEqual(['long', 'erreur', 'long']);
    expect(fautes).toEqual([]);
  }, 60_000);
});
