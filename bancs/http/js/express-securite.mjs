// La même route JSON avec Express 5 et toute la pile de sécurité du pack @astratra/saas-kit (identifiant de requête,
// journal d'audit, cookies, CSRF, CSP, en-têtes, nettoyage, pare-feu, limiteur) : celle sur laquelle repose le serveur
// Humalis, pour une comparaison à armes égales. Le pack est pris dans le serveur Humalis installé (EXPRESS_DE).
// Usage : PORT=3103 JWT_SECRET=… node express-securite.mjs
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(join(process.env.EXPRESS_DE ?? process.cwd(), 'package.json'));
const { createSaasApp } = require('@astratra/saas-kit');
const messages = [{ id: '1', texte: 'Bonjour' }];
const port = Number(process.env.PORT ?? 3103);
const app = createSaasApp({
  jwtSecret: process.env.JWT_SECRET,
  verifyPassword: async () => false,
  notify: async () => {},
  // Comme le serveur Humalis du banc (HUMALIS_LIMITE_API levée) : le limiteur reste en place mais ne refuse rien.
  apiRateLimit: { max: 1_000_000_000 },
  extendRoutes: (application) => {
    application.get('/api/messages', (_requete, reponse) => reponse.json(messages));
  },
});
app.disable('x-powered-by');
app.listen(port, '127.0.0.1', () => console.log(`prêt : ${port}`));
