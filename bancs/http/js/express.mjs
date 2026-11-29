// La même route JSON avec Express 5 seul, le framework sous le serveur Humalis, sans les packs de sécurité.
// Express est pris dans le serveur Humalis installé (EXPRESS_DE : son dossier). Usage : PORT=3102 node express.mjs
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(join(process.env.EXPRESS_DE ?? process.cwd(), 'package.json'));
const express = require('express');
const messages = [{ id: '1', texte: 'Bonjour' }];
const port = Number(process.env.PORT ?? 3102);
const app = express();
app.get('/api/messages', (_requete, reponse) => reponse.json(messages));
app.listen(port, '127.0.0.1', () => console.log(`prêt : ${port}`));
