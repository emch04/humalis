// Plusieurs exemplaires d'un même serveur sur un même port (module cluster de Node), pour comparer à Go, qui emploie
// tous les cœurs. Usage : EXEMPLAIRES=4 node grappe.mjs <programme.mjs> [dossier où le lancer]
import cluster from 'node:cluster';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';

const programme = resolve(process.argv[2]);
const dossier = process.argv[3] ? resolve(process.argv[3]) : process.cwd();
const exemplaires = Number(process.env.EXEMPLAIRES ?? availableParallelism());
if (cluster.isPrimary) {
  cluster.setupPrimary({ exec: programme, cwd: dossier });
  let prets = 0;
  for (let i = 0; i < exemplaires; i++) {
    cluster.fork().on('message', () => {});
  }
  cluster.on('listening', () => {
    prets += 1;
    if (prets === exemplaires) console.log(`prêt : ${exemplaires} exemplaires`);
  });
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { for (const w of Object.values(cluster.workers ?? {})) w?.kill(signal); process.exit(0); });
}
