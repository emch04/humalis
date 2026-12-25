/**
 * Une « API existante » d'essai : elle n'est pas écrite en Humalis, mais avec les vrais packs Astratra, comme celle d'un
 * projet plus ancien. Sa connexion et ses clés d'accès sont celles du pack (/auth/login, /auth/webauthn/…) ; une action
 * sensible demande une preuve récente : 403 { code: 'preuve_recente_requise' }, puis POST /auth/preuve-recente.
 *
 *   node api.mjs <dossier qui a les paquets> <port> [origine du site]
 *
 * API_STRICTE=1 : une nouvelle clé demande le mot de passe, ou la signature d'une clé du compte (comme une API qui se protège).
 * API_SANS_CLES=1 : le pack sans magasin de clés : aucune route /auth/webauthn.
 * Le journal des requêtes se lit sur /__journal, se vide sur /__vider ; /__fermer ferme la fenêtre de preuve.
 */
import { createECDH } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const [dossier, port, origine = `http://localhost:${port}`] = process.argv.slice(2);
const exiger = createRequire(join(dossier, 'package.json'));
const { createSaasApp, createMemorySettingsStore } = exiger('@astratra/saas-kit');
const { createCorsMiddleware, createWebauthnService, cookieParserMiddleware } = exiger('@astratra/security');
const express = exiger('express');

const COMPTE = { id: 'u1', email: 'awa@essai.test', role: 'admin', motDePasse: 'Essai-Solide-2026!' };
const cles = new Map();
const defis = new Map();
const codes = new Set();
const magasin = {
  getCredentialsForUser: async (compte) => [...cles.values()].filter((c) => c.userId === String(compte)),
  saveCredential: async (compte, cle) => void cles.set(cle.credentialID, { ...cle, id: cle.credentialID, userId: String(compte) }),
  getCredentialById: async (id) => cles.get(id) ?? null,
  updateCredentialCounter: async (id, compteur) => void Object.assign(cles.get(id) ?? {}, { counter: compteur }),
  saveChallenge: async (compte, challenge, type, reste = {}) => void defis.set(`${compte} ${type}`, { challenge, ...reste }),
  consumeChallenge: async (compte, type) => {
    const defi = defis.get(`${compte} ${type}`) ?? null;
    defis.delete(`${compte} ${type}`);
    return defi;
  },
  saveRecoveryCodes: async (_compte, empreintes) => { codes.clear(); for (const e of empreintes) codes.add(e); },
  consumeRecoveryCode: async (_compte, empreinte) => codes.delete(empreinte),
};
const options = { rpName: 'API existante', recoveryCodeSecret: 'r'.repeat(40), allowedOrigins: [origine] };
const service = () => createWebauthnService(magasin, options);

const journal = [];
/** Le corps de chaque suppression acceptée. */
const confirmations = [];
const problemes = new Map([['o1', [{ id: 'p1', titre: 'Panne' }]]]);
/** La fenêtre de preuve, par jeton d'accès : ce que demande le serveur avant une action sensible. */
const fenetres = new Map();
const jetonDe = (req) => req.headers.authorization ?? req.headers.cookie ?? '';
let delaiMs = 5 * 60_000;
/** Un code de secours vient d'être accepté : il permet d'inscrire une clé, une fois. */
let secours = false;
/** Les clés du compte sont nées à une autre adresse : aucune ne peut signer ici. */
let ailleurs = false;

const depuisHex = (req) => {
  const hex = req.body?.assertionHex;
  if (typeof hex !== 'string' || !/^(?:[0-9a-f]{2})+$/i.test(hex)) return req.body?.assertion;
  try { return JSON.parse(Buffer.from(hex, 'hex').toString('utf8')); } catch { return undefined; }
};

const compte = { id: COMPTE.id, email: COMPTE.email, role: COMPTE.role, passwordHash: 'h' };
const usersStore = {
  findByEmail: async (email) => (email === compte.email ? compte : null),
  findById: async (id) => (String(id) === compte.id ? compte : null),
  create: async () => compte,
  list: async () => [compte],
  update: async () => compte,
};
const app = createSaasApp({
  jwtSecret: 'j'.repeat(48),
  usersStore,
  settingsStore: createMemorySettingsStore(),
  notify: async () => undefined,
  verifyPassword: async (_compte, motDePasse) => motDePasse === COMPTE.motDePasse,
  hashPassword: async (motDePasse) => `h:${motDePasse}`,
  refreshTokens: { enabled: true },
  cors: { allowedOrigins: [origine], credentials: true },
  securityAudit: false,
  ...(process.env.API_SANS_CLES ? {} : { webauthnStore: magasin, webauthn: options }),
  apiRateLimit: { max: 100000 },
  loginRateLimit: { max: 100000 },
  extendRoutes: (application, { authMiddleware, csrfMiddleware }) => {
    const exigerPreuve = (req, res, suite) => ((fenetres.get(jetonDe(req)) ?? 0) > Date.now() ? suite() : res.status(403).json({ code: 'preuve_recente_requise', message: 'Confirmez que c’est bien vous.' }));
    application.get('/v1/organisations/:organisation/problemes', authMiddleware, (req, res) => res.json({ problemes: problemes.get(req.params.organisation) ?? [] }));
    application.post('/v1/organisations/:organisation/problemes', authMiddleware, csrfMiddleware, exigerPreuve, (req, res) => {
      const liste = problemes.get(req.params.organisation) ?? [];
      const neuf = { id: `p${liste.length + 1}`, titre: String(req.body?.titre ?? '') };
      problemes.set(req.params.organisation, [...liste, neuf]);
      res.status(201).json({ probleme: neuf });
    });
    application.delete('/v1/organisations/:organisation/problemes/:id', authMiddleware, csrfMiddleware, exigerPreuve, (req, res) => {
      confirmations.push(req.body ?? null);
      problemes.set(req.params.organisation, (problemes.get(req.params.organisation) ?? []).filter((p) => p.id !== req.params.id));
      res.json({});
    });
    // Toujours refusée, preuve ou non : l'application ne doit pas tourner en rond.
    application.post('/v1/toujours', authMiddleware, csrfMiddleware, (_req, res) => res.status(403).json({ code: 'preuve_recente_requise', message: 'Confirmez que c’est bien vous.' }));
    application.post('/v1/interdit', authMiddleware, csrfMiddleware, (_req, res) => res.status(403).json({ code: 'interdit', message: 'Ce geste est réservé au propriétaire.' }));
    application.post('/auth/preuve-recente', authMiddleware, csrfMiddleware, async (req, res) => {
      const valide = await service().verifyAuthentication(req.user.id, depuisHex(req)).catch(() => false);
      if (!valide) return res.status(403).json({ message: 'Cette clé d’accès n’a pas été reconnue.' });
      fenetres.set(jetonDe(req), Date.now() + delaiMs);
      res.json({ valideJusqu: new Date(Date.now() + delaiMs).toISOString() });
    });
    // Un code de secours remplace la clé d'accès : la même fenêtre, et le droit d'inscrire une clé.
    application.post('/auth/preuve-secours', authMiddleware, csrfMiddleware, async (req, res) => {
      const valide = await service().verifyRecoveryCode(req.user.id, String(req.body?.code ?? '')).catch(() => false);
      if (!valide) return res.status(403).json({ message: 'Ce code de secours n’est pas reconnu.' });
      fenetres.set(jetonDe(req), Date.now() + delaiMs);
      secours = true;
      res.json({ valideJusqu: new Date(Date.now() + delaiMs).toISOString() });
    });
  },
});

const entree = express();
entree.get('/__journal', (_req, res) => res.set('access-control-allow-origin', '*').json(journal));
entree.get('/__confirmations', (_req, res) => res.set('access-control-allow-origin', '*').json(confirmations));
entree.get('/__vider', (_req, res) => { journal.length = 0; confirmations.length = 0; res.set('access-control-allow-origin', '*').json([]); });
entree.get('/__fermer', (_req, res) => { fenetres.clear(); res.set('access-control-allow-origin', '*').json([]); });
// Une clé d'essai déjà inscrite (sa clé privée : trente-deux fois l'octet 7), pour les applications dont l'essai ne peut pas ouvrir la fenêtre du système.
entree.get('/__semer', (_req, res) => {
  const courbe = createECDH('prime256v1');
  courbe.setPrivateKey(Buffer.alloc(32, 7));
  const point = courbe.getPublicKey();
  const cose = Buffer.concat([Buffer.from('a5010203262001215820', 'hex'), point.subarray(1, 33), Buffer.from('225820', 'hex'), point.subarray(33)]);
  const id = Buffer.from('cle-d-essai').toString('base64url');
  cles.set(id, { id, credentialID: id, userId: COMPTE.id, publicKey: cose.toString('base64url'), counter: 0, transports: ['internal'] });
  res.json([]);
});
entree.get('/__ailleurs', (_req, res) => { ailleurs = true; res.set('access-control-allow-origin', '*').json([]); });
entree.get('/__oublier', (_req, res) => { cles.clear(); fenetres.clear(); secours = false; ailleurs = false; res.set('access-control-allow-origin', '*').json([]); });
entree.use((req, res, suite) => {
  if (req.method !== 'OPTIONS') res.on('finish', () => journal.push(`${req.method} ${req.originalUrl} ${res.statusCode}`));
  suite();
});
entree.post('/auth/webauthn/authenticate/options', createCorsMiddleware({ allowedOrigins: [origine], credentials: true }), (_req, res, suite) =>
  (ailleurs ? res.status(409).json({ code: 'passkey_autre_adresse', message: 'Votre clé d’accès est née à une autre adresse.' }) : suite()));
// Une API qui se protège : ajouter une clé demande le mot de passe, ou la signature d'une clé déjà là.
if (process.env.API_STRICTE) {
  entree.use(createCorsMiddleware({ allowedOrigins: [origine], credentials: true }), cookieParserMiddleware());
  entree.post('/auth/webauthn/register/options', app.authMiddleware, express.json(), async (req, res, suite) => {
    const siennes = await magasin.getCredentialsForUser(COMPTE.id);
    const assertion = depuisHex(req);
    const valide = siennes.length ? Boolean(assertion) && (await service().verifyAuthentication(COMPTE.id, assertion).catch(() => false)) : req.body?.password === COMPTE.motDePasse;
    if (valide || secours) {
      secours = false;
      return suite();
    }
    res.status(403).json({ message: siennes.length ? 'Signez avec une clé d’accès de ce compte.' : 'Le mot de passe est demandé.' });
  });
  // La réponse en hexadécimal, rendue au pack sans repasser par son pare-feu (il lit JSON.stringify(req.body)).
  entree.post('/auth/webauthn/register/verify', express.json(), (req, _res, suite) => {
    const hex = req.body?.responseHex;
    if (typeof hex === 'string') Object.defineProperty(req.body, 'response', { value: JSON.parse(Buffer.from(hex, 'hex').toString('utf8')), enumerable: false });
    suite();
  });
}
entree.use(app);
entree.listen(Number(port), () => console.log('prête'));
