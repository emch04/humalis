import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * Le serveur oublie l'appareil avec la session. La même personne revient : ses notifications reprennent sans rien lui demander. Une autre
 * personne sur le même appareil n'hérite de rien.
 */
const source = programme('source "api" :', '>adresse "http://127.0.0.1:9"', '>session astratra', '>essais 0', 'page "accueil" :', '>titre "A"', '>si utilisateur est connecte :', '>>texte "Bonjour"');
let api: Server, base = '';
beforeAll(async () => {
  api = createServer((req, res) => {
    req.resume().on('end', () => {
      const x = /^Bearer jeton-(\w)/.exec(req.headers.authorization ?? '')?.[1];
      res.writeHead(x || req.url !== '/auth/me' ? 200 : 401, { 'content-type': 'application/json', connection: 'close' });
      res.end(JSON.stringify({ data: { id: x } }));
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
afterAll(() => { api.closeAllConnections(); api.close(); });
const app = () => compiler(source.replace('http://127.0.0.1:9', base)).application! as never;

describe('la session ouverte prévient les notifications, une fois la personne connue', () => {
  const ATTENDU = ['A : a', 'sortie : a', 'B : a b'];
  it.skipIf('raison' in jvm)('Android', async () => {
    expect(await jouerKotlin(app(), base, `
    fun dire(q: String, v: String) = println("§" + q + " : " + v)
    fun compte(x: String) = mapOf("token" to "jeton-" + x, "refreshToken" to "suite-" + x)
    val vus = mutableListOf<String>()
    Session.quandOuverte = { vus.add(Session.compteGarde ?: "personne") }
    Session.ouvrir(compte("a")); kotlinx.coroutines.delay(200); dire("A", vus.joinToString(" "))
    Session.seDeconnecter(); kotlinx.coroutines.delay(200); dire("sortie", vus.joinToString(" "))
    Session.ouvrir(compte("b")); kotlinx.coroutines.delay(200); dire("B", vus.joinToString(" "))`)).toEqual(ATTENDU);
  }, 300_000);
  it.skipIf(!avecSwift)('iPhone, iPad et Mac', async () => {
    expect(await jouerSwift(app(), `
func dire(_ q: String, _ v: String) { print("§\\(q) : \\(v)") }
func compte(_ x: String) -> ValeurHumalis { .fiche(["data": .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)])]) }
@MainActor enum Vus { static var liste: [String] = [] }
let s = Session.commun
s.quandOuverte = { Vus.liste.append(Session.commun.compteGarde ?? "personne") }
func souffler() async { try? await Task.sleep(for: .milliseconds(200)) }
await s.ouvrirSession(compte("a")); await souffler(); dire("A", Vus.liste.joined(separator: " "))
await s.seDeconnecter(); await souffler(); dire("sortie", Vus.liste.joined(separator: " "))
await s.ouvrirSession(compte("b")); await souffler(); dire("B", Vus.liste.joined(separator: " "))`)).toEqual(ATTENDU);
  }, 300_000);
});

describe('l’appareil ne reprend que pour la personne qui l’avait activé', () => {
  const avec = programme('serveur "carnet" :', '>emails', '>donnee note :', '>>nom : texte', '>route "notes" :', '>>connecte peut lire note', '', 'page "accueil" :', '>titre "A"', '>bouton "Prévenir"', '>quand l\'utilisateur clique sur "Prévenir" :', '>>activer notifications');
  const tout = (p: { fichiers: ReadonlyMap<string, unknown> }) => [...p.fichiers.values()].map(String).join('\n');
  const options = { nom: 'Essai', source: 'a.humalis' } as never;
  it('Android et Apple branchent la reprise au lancement, avec la garde du compte', () => {
    const android = tout(genererProjetAndroid(compiler(avec).application!, options) as never), apple = tout(genererProjetApple(compiler(avec).application!, options) as never);
    expect(android).toContain('Session.quandOuverte = { reprendre() }');
    // Pour une autre personne, l'appareil ne reprend pas : il se retire, s'il lui reste à le faire.
    expect(android).toContain('if (Session.compteGarde != null && Coffre.lire(CLE_NOTIFIE) == Session.compteGarde) joindre() else seRetirer()');
    expect(apple).toContain('Session.commun.quandOuverte = { await reprendreNotifications() }');
    expect(apple).toContain('Coffre.lire(Serveur.cleNotifie) == Data(compte.utf8)');
  });
});
