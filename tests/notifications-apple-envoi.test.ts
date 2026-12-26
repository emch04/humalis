import { afterEach, describe, expect, it } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { createServer, type Http2Server, type ServerHttp2Session } from 'node:http2';
import type { AddressInfo } from 'node:net';
import { stripTypeScriptTypes } from 'node:module';
import { NOTIFICATIONS } from '../src/cibles/serveur/logique.js';

/**
 * Serveur : les envois vers Apple. Le mauvais mode (essai ou production) répond « BadDeviceToken » pour TOUS les
 * appareils, et le mauvais nom d'application « DeviceTokenNotForTopic » : seul 410 dit qu'un appareil est perdu.
 */
const UN = 'ab'.repeat(32), DEUX = 'cd'.repeat(32);
const cle = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const REGLAGES = { HUMALIS_APNS_CLE: cle, HUMALIS_APNS_CLE_ID: 'CLE', HUMALIS_APNS_EQUIPE: 'EQUIPE', HUMALIS_APNS_SUJET: 'com.exemple.app' };

describe('Serveur : les envois vers Apple', () => {
  let apple: Http2Server | undefined;
  const sessions = new Set<ServerHttp2Session>();
  const fermer = () => { for (const s of sessions) s.destroy(); sessions.clear(); apple?.close(); apple = undefined; };
  afterEach(() => { fermer(); for (const nom of [...Object.keys(REGLAGES), 'HUMALIS_APNS_HOTE']) delete process.env[nom]; });

  async function envoyer(genre: 'apple' | 'activite', repondre: (jeton: string) => { statut: number; raison?: string }) {
    const recus: string[] = [];
    apple = createServer();
    apple.on('session', (s) => sessions.add(s));
    apple.on('stream', (flux, entetes) => {
      const jeton = String(entetes[':path']).split('/').pop()!;
      flux.resume();
      flux.on('end', () => {
        recus.push(jeton);
        const { statut, raison } = repondre(jeton);
        flux.respond({ ':status': statut });
        flux.end(raison ? JSON.stringify({ reason: raison }) : '');
      });
    });
    await new Promise<void>((pret) => apple!.listen(0, '127.0.0.1', pret));
    const hote = `127.0.0.1:${(apple.address() as AddressInfo).port}`;
    Object.assign(process.env, REGLAGES, { HUMALIS_APNS_HOTE: hote });
    const fiches = new Map([UN, DEUX].map((c, i) => [String(i), { id: String(i), compte: 'moi', genre, nom: 'livraison', cle: c, le: i }]));
    const appareils = { lister: async () => [...fiches.values()], supprimer: async (id: string) => { fiches.delete(id); } };
    const code = stripTypeScriptTypes(NOTIFICATIONS)
      .replace(/^import .* from '@astratra\/notify';/m, 'const sendWebPush = async () => ({});')
      // Le faux Apple n'a pas de certificat : la même connexion HTTP/2, en clair.
      .replace("connect('https://' +", "connect('http://' +");
    const { creerNotifications } = await import('data:text/javascript;base64,' + Buffer.from(`${code}\n// ${genre} ${hote}`).toString('base64'));
    const notifications = creerNotifications({ usersStore: {} as never, appareils: appareils as never });
    await (genre === 'apple' ? notifications.aUnCompte('moi', { titre: 'Alerte', texte: 'Bonjour' }) : notifications.activiteAUnCompte('moi', 'livraison'));
    return { recus: recus.sort(), restent: [...fiches.values()].map((f) => f.cle) };
  }

  for (const genre of ['apple', 'activite'] as const) {
    it(`${genre} : un appareil dont l’application est retirée est oublié, lui seul`, async () => {
      const { recus, restent } = await envoyer(genre, (j) => (j === UN ? { statut: 410, raison: 'Unregistered' } : { statut: 200 }));
      expect(recus).toEqual([UN, DEUX]);
      expect(restent).toEqual([DEUX]);
    });

    for (const [statut, raison] of [[400, 'BadDeviceToken'], [400, 'DeviceTokenNotForTopic'], [400, 'BadTopic'], [403, 'InvalidProviderToken'], [503, 'ServiceUnavailable']] as const)
      it(`${genre} : ${raison} pour tout le monde n’efface aucun appareil`, async () => {
        const { recus, restent } = await envoyer(genre, () => ({ statut, raison }));
        expect(recus).toEqual([UN, DEUX]);
        expect(restent).toEqual([UN, DEUX]);
      });
  }
});
