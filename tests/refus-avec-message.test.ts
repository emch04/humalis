import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FICHIERS_CS } from '../src/cibles/windows/bibliotheque/fichiers.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs, siteSimple } from './api-existante/api-simple.js';

/**
 * Un refus qui porte une phrase écrite pour la personne la montre : un 503 (« Le service reprend dans 5 minutes »), et un 401
 * quand la session est toujours ouverte (« Le mot de passe actuel est incorrect »). Une session finie garde « Connectez-vous pour
 * continuer. », et les autres 5xx leur message général : leur texte est un détail interne.
 */
const CONNEXION = 'Connectez-vous pour continuer.';
const REPRISE = 'Le service reprend dans 5 minutes.';
const MOT_DE_PASSE = 'Le mot de passe actuel est incorrect.';
const REFUS: Record<string, [number, string]> = {
  '/503-dit': [503, JSON.stringify({ message: REPRISE })],
  '/503-nu': [503, '{}'],
  '/503-html': [503, '<h1>nginx 10.0.0.4</h1>'],
  '/500-dit': [500, '{"message":"connexion refusée à la base 10.0.0.4"}'],
  '/502-dit': [502, '{"message":"amont 10.0.0.4 muet"}'],
  '/504-dit': [504, '{"message":"amont 10.0.0.4 muet"}'],
  '/401-dit': [401, JSON.stringify({ message: MOT_DE_PASSE })],
  '/401-nu': [401, '{}'],
  '/401-ensemble': [401, JSON.stringify({ message: MOT_DE_PASSE })],
};
/** L'état de la session, l'adresse demandée, et ce que la personne lit (« GENERAL » : le message général de la plateforme). */
const CAS: [session: string, adresse: string, attendu: string][] = [
  ['ouverte', '/503-dit', REPRISE], ['ouverte', '/503-nu', 'GENERAL'], ['ouverte', '/503-html', 'GENERAL'],
  ['ouverte', '/500-dit', 'GENERAL'], ['ouverte', '/502-dit', 'GENERAL'], ['ouverte', '/504-dit', 'GENERAL'],
  ['ouverte', '/401-dit', MOT_DE_PASSE], ['ouverte', '/401-nu', CONNEXION],
  // La relecture ne prouve rien : le serveur en panne ne dit pas que la session est ouverte.
  ['panne', '/401-dit', CONNEXION],
  ['finie', '/401-dit', CONNEXION],
];
const general = (t: string) => (t.startsWith("Le serveur n'a pas répondu.") ? 'GENERAL' : t);

const application = (base: string) => {
  const c = compiler(programme(
    'source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '>donnee avis :', '>>id : texte', '>route "avis" :', '>>lire une liste de avis', '>>creer avis', '>route "suite" :', '>>creer avis et rend une suite de avis',
    'source "publique" :', `>adresse "${base}"`, '>jeton public "pk_essai"', '>erreur dans "message"', '>essais 0', '>donnee note :', '>>id : texte', '>route "notes" :', '>>creer note',
    'page "a" :', '>variable f = rien', '>titre "A"', '>fichier "Une image" dans f accepte images',
    '>bouton "Envoyer"', '>quand l\'utilisateur clique sur "Envoyer" :', '>>envoyer fichier f vers "avis" de la source "api"',
    '>bouton "Exporter"', '>quand l\'utilisateur clique sur "Exporter" :', '>>telecharger "avis" de la source "api" dans le fichier "avis.json"',
    '>bouton "Suivre"', '>quand l\'utilisateur clique sur "Suivre" :', '>>envoyer requete vers "suite" de la source "api" et recevoir chaque recu :', '>>>afficher recu.id',
  ));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};

let api: Server, base = '', session = 'ouverte';
let recus: string[] = [];
const ensemble: (() => void)[] = [];
beforeAll(async () => {
  api = createServer((req, res) => {
    req.resume().on('end', () => {
      const adresse = req.url!.split('?')[0]!;
      const repondre = (statut: number, corps: string) => { res.writeHead(statut, { 'content-type': corps.startsWith('<') ? 'text/html' : 'application/json', connection: 'close' }); res.end(corps); };
      const regle = /^\/session-(\w+)$/.exec(adresse);
      if (regle) { session = regle[1]!; recus.push(`session ${session}`); return repondre(200, '{"data":{}}'); }
      // Un jeton périmé : seul celui du renouvellement passe.
      const perime = session === 'perimee' && req.headers.authorization !== 'Bearer jeton-2';
      recus.push(`${req.method} ${adresse}`);
      if (adresse === '/permis') return perime ? repondre(401, JSON.stringify({ message: 'Jeton périmé' })) : repondre(200, '{"data":{}}');
      if (adresse === '/auth/me') return session === 'ouverte' || (session === 'perimee' && !perime) ? void setTimeout(() => repondre(200, '{"data":{"id":"p1"}}'), 60) : session === 'panne' ? repondre(500, '{}') : repondre(401, '{"message":"Non connecté"}');
      if (adresse === '/auth/refresh') return session === 'finie' ? repondre(401, '{}') : repondre(200, '{"data":{"token":"jeton-2","refreshToken":"suite-2"}}');
      // Trois envois partis ensemble sont refusés ensemble, quelle que soit la vitesse de la machine.
      if (adresse === '/401-ensemble') {
        ensemble.push(() => repondre(...REFUS[adresse]!));
        if (ensemble.length === 3) for (const f of ensemble.splice(0)) f();
        return;
      }
      return repondre(...(REFUS[adresse] ?? [404, '{}']));
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { session = 'ouverte'; recus = []; });
afterAll(() => { api.close(); });
afterEach(() => { vi.unstubAllGlobals(); });

/** Ce que chaque application écrit : chaque cas pour un envoi, puis un fichier envoyé et un fichier téléchargé, puis une source sans session. */
const ATTENDU = [...CAS.flatMap(([, , t]) => [t, t, t]), CONNEXION, REPRISE];
const lu = (lignes: string[]) => lignes.map(general);
/** Puis, dans les applications : trois envois refusés ensemble, un envoi au jeton périmé, et les deux mêmes pour une réponse reçue peu à peu. */
const SUITE = [MOT_DE_PASSE, MOT_DE_PASSE, MOT_DE_PASSE, 'accepté', MOT_DE_PASSE, 'accepté'];
/** Session ouverte, un 401 est la réponse de l'API : l'envoi n'est jamais rejoué, et sa session ne tourne pas. */
const verifierLesRequetes = () => {
  const parts: string[][] = [];
  for (const r of recus) { if (r.startsWith('session ')) parts.push([r]); else parts.at(-1)?.push(r); }
  for (const p of parts.filter((q) => q[0] === 'session ouverte' && q.includes('GET /auth/me'))) {
    expect(p.filter((r) => r === 'POST /auth/refresh')).toEqual([]);
    // Un envoi, un fichier envoyé, un fichier téléchargé : trois requêtes, jamais quatre.
    if (p.some((r) => r.startsWith('GET /401'))) expect(p.filter((r) => /^(POST|GET) \/401/.test(r)).length).toBe(3);
  }
  // Trois refus ensemble : une seule relecture de la session.
  expect(parts.at(-4)!.toSorted()).toEqual(['GET /auth/me', 'POST /401-ensemble', 'POST /401-ensemble', 'POST /401-ensemble', 'session ouverte']);
  const renouvele = ['session perimee', 'POST /permis', 'GET /auth/me', 'POST /auth/refresh', 'POST /permis'];
  expect(parts.at(-3)).toEqual(renouvele);
  expect(parts.at(-2)).toEqual(['session ouverte', 'POST /401-dit', 'GET /auth/me']);
  expect(parts.at(-1)).toEqual(renouvele);
};

describe('le message d’un refus, sur le web', () => {
  const site = async () => {
    const vrai = globalThis.fetch;
    const s = await siteSimple(application(base), {});
    // Le transport produit, devant la vraie API de l'essai.
    vi.stubGlobal('fetch', vrai);
    vi.stubGlobal('XMLHttpRequest', class {
      upload = {}; withCredentials = false; timeout = 0; status = 0; responseText = ''; onload?: () => void; onerror?: () => void;
      private adresse = ''; private methode = '';
      open(methode: string, adresse: string) { this.methode = methode; this.adresse = adresse; }
      setRequestHeader() {}
      send() { void vrai(this.adresse, { method: this.methode, body: 'x' }).then(async (r) => { this.status = r.status; this.responseText = await r.text(); this.onload?.(); }, () => this.onerror?.()); }
    });
    return { ...s, televerser: s.modules.televerser as (f: unknown, a: string, o: object, v: unknown) => Promise<unknown> };
  };

  it('un envoi, un fichier envoyé et un fichier téléchargé : le message et « raison » disent la même chose', async () => {
    const { serveur, messages, televerser } = await site();
    const ecrits: string[] = [];
    const noter = () => { expect(messages).toHaveLength(1); expect(serveur.raison()).toBe(messages[0]); ecrits.push(general(messages[0]!)); messages.length = 0; };
    for (const [etat, adresse] of CAS) {
      session = etat;
      await serveur.envoyer(adresse, { id: 'x' }, undefined, { source: 'api' }); noter();
      await televerser({ nom: 'a.png', brut: new Blob(['x']) }, adresse, { source: 'api' }, null); noter();
      expect(await serveur.telechargerDeLaSource(adresse, 'a.json', { source: 'api' })).toBe(false); noter();
    }
    session = 'ouverte';
    for (const adresse of ['/401-dit', '/503-dit']) { await serveur.envoyer(adresse, { id: 'x' }, undefined, { source: 'publique' }); noter(); }
    expect(ecrits).toEqual(ATTENDU);
  });

  it('la session se relit une seule fois pour des refus arrivés ensemble, et jamais sans message ni sans session', async () => {
    const { serveur } = await site();
    const relectures = () => recus.filter((r) => r === 'GET /auth/me').length;
    await Promise.all([1, 2, 3].map(() => serveur.envoyer('/401-dit', { id: 'x' }, undefined, { source: 'api' })));
    expect(relectures()).toBe(1);
    await serveur.envoyer('/401-dit', { id: 'x' }, undefined, { source: 'api' });
    expect(relectures()).toBe(2);
    await serveur.envoyer('/401-nu', { id: 'x' }, undefined, { source: 'api' });
    await serveur.envoyer('/401-dit', { id: 'x' }, undefined, { source: 'publique' });
    expect(relectures()).toBe(2);
  });

  it('l’état d’une lecture dit le même message', async () => {
    const { serveur } = await site();
    const etats: { statut: string; message: string }[] = [];
    await serveur.lire('/503-dit', [], { source: 'api', suivi: (e: { statut: string; message: string }) => etats.push(e) });
    await serveur.lire('/401-dit', [], { source: 'api', suivi: (e: { statut: string; message: string }) => etats.push(e) });
    expect(etats.filter((e) => e.statut === 'erreur').map((e) => e.message)).toEqual([REPRISE, MOT_DE_PASSE]);
  });
});

describe('le message d’un refus, dans les applications', () => {
  const projet = () => genererProjetWindows(application(base), { nom: 'Essai', source: 'a.humalis' } as never).fichiers;
  it('Android : une source à passerelle emploie la session du serveur, sans être celle qui la donne', () => {
    const source = (reglage: string) => compiler(programme(...(reglage.includes('secret') ? ['serveur "relais" :', '>roles vendeur'] : []), `source "api" :`, '>adresse "https://api.exemple.org"', reglage, '>donnee avis :', '>>id : texte', '>route "avis" :', reglage.includes('secret') ? '>>connecte peut creer avis' : '>>creer avis', 'page "a" :', '>titre "A"')).application!;
    const kt = (reglage: string) => String([...genererProjetAndroid(source(reglage), { nom: 'Essai', source: 'a.humalis' } as never).fichiers].find(([n]) => n.endsWith('/Sources.kt'))![1]);
    expect(kt('>jeton secret depuis l\'environnement "CLE"')).toContain('session = true, compte = false');
    expect(kt('>session astratra')).toMatch(/session = true(?!, compte)/);
  });

  it.skipIf(!avecDotnet)('C#, par le Serveur.cs produit', async () => {
    const envoi = FICHIERS_CS.slice(FICHIERS_CS.indexOf('    /// <summary>Un contenu qui dit combien'));
    const lignes = await lancerCs(application(base), `
Configuration.Serveur = "${base}";
Coffre.Ecrire("humalis.jeton", "jeton-1");
Coffre.Ecrire("humalis.renouvellement", "suite-1");
// L'application demande une fois qui est connecté, comme à son ouverture.
_ = Session.IdCompte;
await System.Threading.Tasks.Task.Delay(300);
var chemin = System.IO.Path.GetTempFileName();
async System.Threading.Tasks.Task Dire(System.Threading.Tasks.Task t) { try { await t; Console.WriteLine("§accepté"); } catch (ErreurHumalis e) { Console.WriteLine("§" + e.Message); } }
foreach (var (etat, adresse) in new[] { ${CAS.map(([s, a]) => `("${s}", "${a}")`).join(', ')} })
{
    await Serveur.Appel("/session-" + etat, source: Sources.Publique);
    await Dire(Serveur.Appel(adresse, envoi: new Fiche(), source: Sources.Api));
    await Dire(Fichiers.Envoyer(V.FicheDe(("chemin", chemin), ("nom", "a.png")), adresse, Sources.Api));
    await Dire(Serveur.TelechargerDeLaSource(adresse, Sources.Api, "a.json", _ => null));
}
await Serveur.Appel("/session-ouverte", source: Sources.Publique);
foreach (var adresse in new[] { "/401-dit", "/503-dit" }) await Dire(Serveur.Appel(adresse, envoi: new Fiche(), source: Sources.Publique));
Coffre.Ecrire("humalis.jeton", "jeton-1");
await Serveur.Appel("/session-ouverte", source: Sources.Publique);
await System.Threading.Tasks.Task.WhenAll(Dire(Serveur.Appel("/401-ensemble", envoi: new Fiche(), source: Sources.Api)), Dire(Serveur.Appel("/401-ensemble", envoi: new Fiche(), source: Sources.Api)), Dire(Serveur.Appel("/401-ensemble", envoi: new Fiche(), source: Sources.Api)));
Coffre.Ecrire("humalis.jeton", "jeton-1");
Coffre.Ecrire("humalis.renouvellement", "suite-1");
await Serveur.Appel("/session-perimee", source: Sources.Publique);
await Dire(Serveur.Appel("/permis", envoi: new Fiche(), source: Sources.Api));
foreach (var (etat, adresse) in new[] { ("ouverte", "/401-dit"), ("perimee", "/permis") })
{
    Coffre.Ecrire("humalis.jeton", "jeton-1");
    Coffre.Ecrire("humalis.renouvellement", "suite-1");
    await Serveur.Appel("/session-" + etat, source: Sources.Publique);
    await Dire(Serveur.RecevoirOuEchouer(adresse, new Fiche(), Sources.Api, new ReponsesOuvertesHumalis(), _ => System.Threading.Tasks.Task.CompletedTask));
}`, {
      'Suites.cs': String(projet().get('Humalis/Suites.cs')), 'FluxBornes.cs': String(projet().get('Humalis/FluxBornes.cs')),
      'Fichiers.cs': `using System;\nusing System.Collections.Generic;\nusing System.IO;\nusing System.Linq;\nusing System.Net;\nusing System.Net.Http;\nusing System.Net.Http.Headers;\nusing System.Threading.Tasks;\nnamespace Humalis;\npublic static class Fichiers\n{\n${envoi.replace('System.Windows.Application.Current?.Dispatcher.BeginInvoke(() => progression(p));', 'progression(p);').replace('Chemins.DUneFiche(chemin)', 'chemin')}`,
    });
    expect(lu(lignes)).toEqual([...ATTENDU, ...SUITE]);
    verifierLesRequetes();
  }, 240_000);

  it.skipIf(!avecSwift)('Swift, par le Serveur.swift produit', async () => {
    expect(lu(await jouerSwift(application(base), `Coffre.ecrire("humalis.jeton", Data("jeton-1".utf8))
Coffre.ecrire("humalis.renouvellement", Data("suite-1".utf8))
let image = URL(fileURLWithPath: CommandLine.arguments[1])
func dire(_ action: () async throws -> Void) async { do { try await action(); print("§accepté") } catch { print("§" + raisonDe(error)) } }
for (etat, adresse) in [${CAS.map(([s, a]) => `("${s}", "${a}")`).join(', ')}] {
    try await Serveur.commun.appelSansReponse("/session-" + etat, source: Sources.publique)
    await dire { try await Serveur.commun.appelSansReponse(adresse, envoi: ["id": .texte("x")], source: Sources.api) }
    await dire { _ = try await Serveur.commun.televerserOuEchouer(FichierChoisi(url: image), vers: adresse, comme: ValeurHumalis.self, source: Sources.api) }
    await dire { try await Serveur.commun.telechargerDeLaSourceOuEchouer(adresse, source: Sources.api, fichier: "a.json") }
}
try await Serveur.commun.appelSansReponse("/session-ouverte", source: Sources.publique)
for adresse in ["/401-dit", "/503-dit"] { await dire { try await Serveur.commun.appelSansReponse(adresse, envoi: ["id": .texte("x")], source: Sources.publique) } }
Coffre.ecrire("humalis.jeton", Data("jeton-1".utf8))
try await Serveur.commun.appelSansReponse("/session-ouverte", source: Sources.publique)
await withTaskGroup(of: Void.self) { g in for _ in 1...3 { g.addTask { @MainActor in await dire { try await Serveur.commun.appelSansReponse("/401-ensemble", envoi: ["id": .texte("x")], source: Sources.api) } } } }
Coffre.ecrire("humalis.jeton", Data("jeton-1".utf8))
Coffre.ecrire("humalis.renouvellement", Data("suite-1".utf8))
try await Serveur.commun.appelSansReponse("/session-perimee", source: Sources.publique)
await dire { try await Serveur.commun.appelSansReponse("/permis", envoi: ["id": .texte("x")], source: Sources.api) }
for (etat, adresse) in [("ouverte", "/401-dit"), ("perimee", "/permis")] {
    Coffre.ecrire("humalis.jeton", Data("jeton-1".utf8))
    Coffre.ecrire("humalis.renouvellement", Data("suite-1".utf8))
    try await Serveur.commun.appelSansReponse("/session-" + etat, source: Sources.publique)
    await dire { try await Serveur.commun.recevoirOuEchouer(adresse, comme: ValeurHumalis.self, envoi: [:], source: Sources.api, page: ReponsesOuvertesHumalis()) { _ in } }
}`))).toEqual([...ATTENDU, ...SUITE]);
    verifierLesRequetes();
  }, 300_000);

  it.skipIf('raison' in jvm)('Kotlin, par le Serveur.kt produit', async () => {
    expect(lu(await jouerKotlin(application(base), base, `    Coffre.ecrire("humalis.jeton", "jeton-1")
    Coffre.ecrire("humalis.renouvellement", "suite-1")
    for ((etat, adresse) in listOf(${CAS.map(([s, a]) => `"${s}" to "${a}"`).join(', ')})) {
        Serveur.appel("/session-" + etat, source = Sources.publique)
        dire { Serveur.appel(adresse, envoi = mapOf("id" to "x"), source = Sources.api) }
        dire { Serveur.televerserOuEchouer(mapOf("chemin" to image, "nom" to "a.png"), adresse, Sources.api) }
        dire { Serveur.telechargerDeLaSourceOuEchouer(adresse, Sources.api, "a.json") }
    }
    Serveur.appel("/session-ouverte", source = Sources.publique)
    for (adresse in listOf("/401-dit", "/503-dit")) dire { Serveur.appel(adresse, envoi = mapOf("id" to "x"), source = Sources.publique) }
    // Une passerelle du serveur : son 401 vient d'une autre API, à qui on ne demande jamais « /auth/me ».
    Coffre.ecrire("humalis.jeton", "jeton-1")
    Coffre.ecrire("humalis.renouvellement", "suite-1")
    Serveur.appel("/session-passerelle", source = Sources.publique)
    dire { Serveur.appel("/401-dit", envoi = mapOf("id" to "x"), source = Sources.api.copy(compte = false)) }
    Coffre.ecrire("humalis.jeton", "jeton-1")
    Serveur.appel("/session-ouverte", source = Sources.publique)
    kotlinx.coroutines.coroutineScope { for (i in 1..3) launch(start = kotlinx.coroutines.CoroutineStart.UNDISPATCHED) { dire { Serveur.appel("/401-ensemble", envoi = mapOf("id" to "x"), source = Sources.api) } } }
    Coffre.ecrire("humalis.jeton", "jeton-1")
    Coffre.ecrire("humalis.renouvellement", "suite-1")
    Serveur.appel("/session-perimee", source = Sources.publique)
    dire { Serveur.appel("/permis", envoi = mapOf("id" to "x"), source = Sources.api) }
    for ((etat, adresse) in listOf("ouverte" to "/401-dit", "perimee" to "/permis")) {
        Coffre.ecrire("humalis.jeton", "jeton-1")
        Coffre.ecrire("humalis.renouvellement", "suite-1")
        Serveur.appel("/session-" + etat, source = Sources.publique)
        dire { Serveur.recevoirOuEchouer(adresse, mapOf(), Sources.api, page = ReponsesOuvertesHumalis()) { } }
    }`))).toEqual([...ATTENDU, CONNEXION, ...SUITE]);
    verifierLesRequetes();
    const passerelle = recus.slice(recus.indexOf('session passerelle') + 1);
    expect(passerelle.slice(0, passerelle.indexOf('session ouverte'))).not.toContain('GET /auth/me');
  }, 300_000);
});
