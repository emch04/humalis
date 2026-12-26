import { afterEach, describe, expect, it } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { NOTIFICATIONS } from '../src/cibles/serveur/logique.js';
import { stripTypeScriptTypes } from 'node:module';

/**
 * Un vrai envoi par Firebase, sur un téléphone Android, a montré que l'application se fermait : avec « ouverture » (ou
 * « vibration legere au toucher »), le démarrage des notifications n'était écrit nulle part, sans un mot du compilateur.
 */
const firebase = { cleApi: 'AIza-essai', application: '1:123:android:abc', projet: 'projet-essai', expediteur: '123' };
const CODE = 'app/src/main/java/local/humalis/essai';
const SOURCE = [
  'serveur "alertes" :', '    donnee alerte :', '        texte : texte', '    route "alertes" :', '        connecte peut lire alerte', '',
  'page "accueil" :', '    titre "Alertes"', '    bouton "Activer"', '    quand l\'utilisateur clique sur "Activer" :', '        activer notifications', '',
].join('\n');
const OUVERTURE = 'ouverture pendant 1 seconde :\n    texte "Bonjour" avec animation apparition\n\n';
const projet = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const r = genererProjetAndroid(pourLaCible(application!, 'android'), { nom: 'essai', source: 'essai.humalis', firebase });
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.fichiers;
};

describe('Android : ce qui démarre avec l’application', () => {
  for (const [nom, debut] of [['simple', ''], ['avec une ouverture', OUVERTURE], ['avec la vibration', 'vibration legere au toucher\n\n'], ['avec les deux', 'vibration legere au toucher\n\n' + OUVERTURE]] as const)
    it(`les notifications et les lignes Humalis démarrent avant la première page : ${nom}`, () => {
      const activite = projet(debut + SOURCE).get(`${CODE}/MainActivity.kt`)!;
      const contenu = activite.indexOf('        setContent {');
      for (const depart of ['NotificationsHumalis.configurer(applicationContext)', 'LienDeNotification.brancher()', 'LienDeNotification.recevoir(intent)', 'HumalisLignes.installer(applicationContext)']) {
        expect(activite.indexOf(depart), depart).toBeGreaterThan(0);
        expect(activite.indexOf(depart), depart).toBeLessThan(contenu);
      }
    });

  it('Firebase démarre aussi sans l’application ouverte : ses identifiants sont dans les ressources', () => {
    const r = projet(SOURCE).get('app/src/main/res/values/firebase.xml')!;
    expect(r).toContain('<string name="google_app_id" translatable="false">1:123:android:abc</string>');
    expect(r).toContain('<string name="gcm_defaultSenderId" translatable="false">123</string>');
    expect(r).toContain('<string name="google_api_key" translatable="false">AIza-essai</string>');
    expect(r).toContain('<string name="project_id" translatable="false">projet-essai</string>');
  });

  it('l’inscription par l’identifiant d’installation : rien ne part chez Google avant l’accord de la personne', () => {
    const f = projet(SOURCE), n = f.get(`${CODE}/Notifications.kt`)!, m = f.get('app/src/main/AndroidManifest.xml')!;
    expect(n).toContain('FirebaseMessaging.getInstance().register()');
    expect(n).toContain('override fun onRegistered(installationId: String)');
    expect(n).not.toMatch(/\.token\b|onNewToken/);
    expect(m).toMatch(/firebase_messaging_installation_id_enabled"\s+android:value="true"/);
    expect(m).toMatch(/firebase_messaging_auto_init_enabled"\s+android:value="false"/);
    expect(m).toMatch(/default_notification_channel_id"\s+android:value="humalis"/);
  });
});

describe('Serveur : les envois vers Firebase', () => {
  const ANCIEN = `cAbC123_-xyz:APA91b${'x'.repeat(134)}`, INSTALLATION = 'dQw4w9WgXcQ_-Ab12Cd34E';
  const cle = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  let service: Server | undefined;
  afterEach(() => { service?.close(); delete process.env.HUMALIS_FCM_COMPTE; delete process.env.HUMALIS_FCM_ADRESSE; });

  async function envoyer(cles: string[], repondre: (cible: string) => { statut: number; corps?: unknown }) {
    const messages: { token?: string; fid?: string }[] = [];
    service = createServer((req, res) => {
      let corps = '';
      req.on('data', (d) => (corps += d));
      req.on('end', () => {
        res.setHeader('content-type', 'application/json');
        if (req.url === '/jeton') return res.end(JSON.stringify({ access_token: 'acces', expires_in: 3600 }));
        const m = JSON.parse(corps).message;
        messages.push(m);
        const r = repondre(m.token ?? m.fid);
        res.statusCode = r.statut;
        res.end(JSON.stringify(r.corps ?? {}));
      });
    });
    await new Promise<void>((pret) => service!.listen(0, '127.0.0.1', pret));
    const adresse = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;
    process.env.HUMALIS_FCM_ADRESSE = adresse;
    process.env.HUMALIS_FCM_COMPTE = JSON.stringify({ client_email: 'a@b.test', project_id: 'essai', private_key: cle, token_uri: adresse + '/jeton' });
    const fiches = new Map(cles.map((c, i) => [String(i), { id: String(i), compte: 'moi', genre: 'android', cle: c, le: i }]));
    const appareils = { lister: async () => [...fiches.values()], supprimer: async (id: string) => { fiches.delete(id); } };
    const { creerNotifications } = await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(NOTIFICATIONS).replace(/^import .* from '@astratra\/notify';/m, 'const sendWebPush = async () => ({});') + `\n// ${adresse}`).toString('base64'));
    await creerNotifications({ usersStore: {} as never, appareils: appareils as never }).aUnCompte('moi', { titre: 'Alerte', texte: 'Bonjour' } as never);
    return { messages, restent: [...fiches.values()].map((f) => f.cle) };
  }
  const refus = (statut: number, code: string) => ({ statut, corps: { error: { code: statut, details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: code }] } } });

  it('un identifiant d’installation part dans « fid », un ancien jeton dans « token »', async () => {
    const { messages } = await envoyer([ANCIEN, INSTALLATION], () => ({ statut: 200 }));
    expect(messages.map((m) => [m.token, m.fid]).sort()).toEqual([[ANCIEN, undefined], [undefined, INSTALLATION]].sort());
  });

  it('une application retirée est oubliée, elle seule', async () => {
    const { restent } = await envoyer([ANCIEN, INSTALLATION], (c) => (c === ANCIEN ? refus(404, 'UNREGISTERED') : { statut: 200 }));
    expect(restent).toEqual([INSTALLATION]);
  });

  it('un mauvais réglage ou une panne n’efface aucun téléphone', async () => {
    for (const r of [{ statut: 404, corps: { error: { code: 404, status: 'NOT_FOUND' } } }, refus(403, 'SENDER_ID_MISMATCH'), refus(400, 'INVALID_ARGUMENT'), refus(503, 'UNAVAILABLE'), { statut: 403, corps: { error: { status: 'PERMISSION_DENIED' } } }]) {
      const { restent } = await envoyer([ANCIEN, INSTALLATION], () => r);
      expect(restent, JSON.stringify(r)).toEqual([ANCIEN, INSTALLATION]);
      service!.close();
    }
  });
});
