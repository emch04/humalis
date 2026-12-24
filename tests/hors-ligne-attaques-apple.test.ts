import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerSwift } from './aide-serveur-natif.js';

/** Un envoi lent d'Ada échoue quand Bob est déjà là, sur le même appareil : il reste à Ada, et ne part jamais au nom de Bob. */
let api: Server, base = '', recus: string[] = [], lents: import('node:http').ServerResponse[] = [];
beforeAll(async () => {
  api = createServer((req, res) => {
    let corps = '';
    req.on('data', (m) => { corps += m; }).on('end', () => {
      const qui = /^Bearer jeton-(\w+)/.exec(req.headers.authorization ?? '')?.[1] ?? 'personne';
      const rendre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(d)); };
      if (req.url === '/couper-les-lents') { for (const r of lents.splice(0)) r.destroy(); return rendre(200, {}); }
      if (req.url === '/auth/me') return qui === 'personne' ? rendre(401, {}) : rendre(200, { data: { id: qui } });
      if (req.url!.startsWith('/auth/')) return rendre(200, {});
      recus.push(`${qui} ${corps}`);
      if (recus.length === 1) return void lents.push(res);
      rendre(201, { id: '1' });
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
afterAll(() => { api.closeAllConnections(); api.close(); });
const app = () => compiler(programme(
  'serveur "carnet" :', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>utilisateur connecte peut creer note', '>>utilisateur connecte peut lire note',
  'page "accueil" :', '>titre "A"', '>champ "Note"', '>bouton "Envoyer"', '>quand l\'utilisateur clique sur "Envoyer" :', '>>envoyer requete vers "notes" avec texte = champ "Note" hors ligne',
)).application!;

describe.skipIf(!avecSwift)('la file du serveur de ce fichier, sur Apple', () => {
  it('Ada sort et Bob entre pendant que l’envoi d’Ada attend sa réponse', async () => {
    const lues = await jouerSwift(app(), `
func dire(_ t: String) { print("§" + t) }
func attendre(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
@MainActor func ouvrir(_ x: String) async { await Session.commun.ouvrirSession(.fiche(["data": .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)])])) }
await ouvrir("ada")
let geste = Task { @MainActor in await Serveur.commun.appelReussiOuGarder("/api/notes", methode: "POST", envoi: ["texte": .texte("secret d'Ada")]) }
await attendre(300)
await Session.commun.seDeconnecter()
await ouvrir("bob")
_ = try? await URLSession.shared.data(from: URL(string: "${base}/couper-les-lents")!)
_ = await geste.value
await EnvoisGardes.commun.envoyer()
dire("Bob attend : \\(EnvoisGardes.commun.attend)")
await Session.commun.seDeconnecter(); await ouvrir("ada")
await EnvoisGardes.commun.envoyer()
dire("Ada attend : \\(EnvoisGardes.commun.attend)")`, {}, undefined, base);
    expect(recus.filter((r) => r.startsWith('bob'))).toEqual([]);
    expect(recus).toEqual([`ada {"texte":"secret d'Ada"}`, `ada {"texte":"secret d'Ada"}`]);
    expect(lues).toEqual(['Bob attend : false', 'Ada attend : false']);
  }, 240_000);
});
