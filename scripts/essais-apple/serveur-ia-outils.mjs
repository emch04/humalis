// Un petit serveur d'essai pour les outils IA (étape IA1) : il ne répond que si la page envoie la bonne demande.
// « comme demande » avec le message à part ({ d }) : la fiche ({ v }) ; « classer » avec le numéro de la liste : l'étiquette.
import http from 'node:http';

const PORT = Number(process.env.PORT ?? 4983);
http.createServer((q, r) => {
  let corps = '';
  q.on('data', (d) => (corps += d));
  q.on('end', () => {
    r.setHeader('Content-Type', 'application/json');
    if (q.url === '/auth/me') return r.end(JSON.stringify({ data: null }));
    // « les 2 plus proches de champ "Question" parmi article » : la page envoie le texte et le nombre.
    if (q.url?.startsWith('/api/articles/proches?')) {
      const parametres = new URL(q.url, 'http://x').searchParams;
      console.log(JSON.stringify({ proches: Object.fromEntries(parametres) }));
      const trouves = /colis/i.test(parametres.get('texte') ?? '') && parametres.get('nombre') === '2' ? [{ id: '1', titre: 'Retours', contenu: 'Renvoyer un colis abîmé.' }] : [];
      return r.end(JSON.stringify(trouves));
    }
    if (q.url === '/auth/ia') {
      let demande = {};
      try { demande = JSON.parse(corps); } catch { /* un corps illisible : refusé plus bas */ }
      r.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const message = Array.isArray(demande.question) && demande.comme === 'demande' && demande.question.some((m) => m.d === 'trois vélos, urgent') && demande.question.some((m) => m.t === 'Remplis la demande : ')
        ? { v: { produit: 'vélo', quantite: 3, urgent: true } }
        : demande.parmi === 0 && demande.classer === 'trois vélos, urgent'
          ? { v: 'mecontent' }
          : { erreur: 'demande inattendue : ' + corps.slice(0, 200) };
      console.log(JSON.stringify(demande));
      return setTimeout(() => r.end(`data: ${JSON.stringify(message)}\n\n`), 800);
    }
    r.statusCode = 404;
    r.end('{}');
  });
}).listen(PORT);
