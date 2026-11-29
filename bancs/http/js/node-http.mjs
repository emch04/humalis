// La même route JSON avec node:http seul (aucune dépendance). Usage : PORT=3101 node node-http.mjs
import { createServer } from 'node:http';

const messages = [{ id: '1', texte: 'Bonjour' }];
const port = Number(process.env.PORT ?? 3101);
createServer((requete, reponse) => {
  if (requete.method === 'GET' && requete.url === '/api/messages') {
    const corps = JSON.stringify(messages);
    reponse.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(corps) });
    reponse.end(corps);
    return;
  }
  reponse.writeHead(404).end();
}).listen(port, '127.0.0.1', () => console.log(`prêt : ${port}`));
