#!/usr/bin/env node
/**
 * Les agents IA (étape IA2) d'un vrai serveur produit contre un vrai modèle local sans clé (Ollama, LM Studio,
 * llama.cpp…) : le serveur est compilé, installé, construit et lancé sur une base SQLite ; puis, par la route HTTP
 * /api/aide :
 *   1. l'agent lit une fiche produit par son outil « lire_produit » et répond avec ses données ;
 *   2. l'agent demande une action « avec accord » (« rembourser » sur commande), rien n'est exécuté avant l'accord,
 *      l'accord est donné par POST /api/aide/accords/:id, puis l'action est vérifiée faite en base ;
 *   3. le journal des étapes est relu sur GET /api/aide/conversations/:id.
 *
 * Rien par défaut : HUMALIS_ESSAI_IA_ADRESSE (jusqu'à /v1) et HUMALIS_ESSAI_IA_MODELE sont obligatoires ;
 * HUMALIS_ESSAI_IA_FORMAT (défaut « openai ») ; HUMALIS_ESSAI_IA_TRAVAIL : dossier de travail.
 * Échoue s'il ne vérifie rien.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { setTimeout as attendre } from 'node:timers/promises';

const adresse = (process.env.HUMALIS_ESSAI_IA_ADRESSE ?? '').trim();
const modele = (process.env.HUMALIS_ESSAI_IA_MODELE ?? '').trim();
const format = (process.env.HUMALIS_ESSAI_IA_FORMAT ?? 'openai').trim();
if (!adresse || !modele || !format) {
  console.error('Renseignez HUMALIS_ESSAI_IA_ADRESSE (jusqu’à /v1), HUMALIS_ESSAI_IA_MODELE et HUMALIS_ESSAI_IA_FORMAT : cet essai ne choisit aucun service.');
  process.exit(1);
}

const racine = resolve(import.meta.dirname, '..');
const travail = process.env.HUMALIS_ESSAI_IA_TRAVAIL ?? join(tmpdir(), 'humalis-essai-ia-agents');
const PORT = 4983;
const ADMIN = 'admin@essai.test';
const MOT_DE_PASSE = 'Admin-Essai-2026!';

const source = join(travail, 'boutique-agents.humalis');
const dossier = join(travail, 'serveur');
mkdirSync(travail, { recursive: true });
rmSync(join(dossier, 'src'), { recursive: true, force: true });
writeFileSync(
  source,
  `serveur "boutique" :
    roles gerant
    ia "rapide"
    donnee produit :
        nom : texte
        prix : nombre
    donnee commande :
        total : nombre
        statut : texte au depart "ouverte"
    route "produits" :
        tout le monde peut lire produit
        seul admin peut creer produit
    route "commandes" :
        connecte peut lire commande
        connecte peut creer commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"

    agent "conseiller" avec ia "rapide" :
        consignes "Tu es un conseiller boutique concis en français. Utilise toujours tes outils pour lire les produits et demander un remboursement quand on te le demande."
        peut lire produit
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        au plus 6 etapes
        au plus 2 euros par conversation
        se souvient des conversations

    route "aide" :
        connecte peut parler a agent "conseiller"
`,
);

execFileSync('npm', ['run', 'build'], { cwd: racine, stdio: 'ignore' });
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', source, '--cible', 'serveur', '--sortie', dossier], { stdio: 'ignore' });
execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: dossier, stdio: 'ignore' });
execFileSync('npm', ['run', 'build'], { cwd: dossier, stdio: 'ignore' });

async function parler(base, jeton, corps) {
  const debut = Date.now();
  const rep = await fetch(base + '/api/aide', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jeton },
    body: JSON.stringify(corps),
  });
  const brut = await rep.text();
  if (!(rep.headers.get('content-type') ?? '').includes('text/event-stream')) {
    return { statut: rep.status, erreur: brut, ms: Date.now() - debut, evs: [], texte: '' };
  }
  const evs = brut.split('\n\n').filter(Boolean).map((b) => JSON.parse(b.replace(/^data: /, '')));
  return {
    statut: rep.status,
    evs,
    texte: evs.map((e) => e.t ?? '').join(''),
    erreur: evs.find((e) => e.erreur)?.erreur,
    ms: Date.now() - debut,
  };
}

let verifications = 0;
const baseSqlite = join(travail, `agents-${Date.now()}.sqlite`);
const enfant = spawn('node', ['dist/src/demarrer.js'], {
  cwd: dossier,
  env: {
    ...process.env,
    PORT: String(PORT),
    JWT_SECRET: randomBytes(32).toString('hex'),
    HUMALIS_ADMIN_EMAIL: ADMIN,
    HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
    HUMALIS_BASE: baseSqlite,
    HUMALIS_IA_RAPIDE_ADRESSE: adresse,
    HUMALIS_IA_RAPIDE_MODELE: modele,
    HUMALIS_IA_RAPIDE_FORMAT: format,
    HUMALIS_IA_RAPIDE_PRIX_ENTREE: '0',
    HUMALIS_IA_RAPIDE_PRIX_SORTIE: '0',
    HUMALIS_IA_PAR_HEURE: '100',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let erreursServeur = '';
enfant.stderr.on('data', (d) => { erreursServeur += d.toString(); });

const base = `http://127.0.0.1:${PORT}`;
try {
  let pret = false;
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + '/sante')).ok) { pret = true; break; }
    } catch { /* démarrage */ }
    await attendre(200);
  }
  if (!pret) throw new Error('Le serveur produit ne s’est pas lancé :\n' + erreursServeur);

  const login = await (await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: ADMIN, password: MOT_DE_PASSE }),
  })).json();
  const jeton = login.data?.token;
  if (!jeton) throw new Error('Connexion admin échouée : ' + JSON.stringify(login));
  const entetes = { 'content-type': 'application/json', authorization: 'Bearer ' + jeton };

  // Peuple un produit et une commande.
  const prod = await (await fetch(base + '/api/produits', { method: 'POST', headers: entetes, body: JSON.stringify({ nom: 'Vélo rouge', prix: 450 }) })).json();
  const cmd = await (await fetch(base + '/api/commandes', { method: 'POST', headers: entetes, body: JSON.stringify({ total: 450 }) })).json();
  if (!prod.id || !cmd.id) throw new Error('Création des fiches échouée');

  // 1. Lecture par outil : l'agent doit appeler lire_produit et répondre avec « Vélo rouge » et « 450 ».
  console.log(`[${format}] 1. Agent qui lit un produit par outil…`);
  const r1 = await parler(base, jeton, { message: 'Utilise ton outil lire_produit pour consulter le catalogue et dis-moi quel vélo est vendu et à quel prix.' });
  if (r1.erreur) throw new Error('Erreur flux (1) : ' + r1.erreur);
  const aLuProduit = r1.evs.some((e) => e.etape?.outil === 'lire_produit' && e.etape?.statut === 'ok');
  if (!aLuProduit) throw new Error('L’agent n’a pas appelé lire_produit : ' + JSON.stringify(r1.evs));
  if (!/v[eé]lo rouge/i.test(r1.texte) || !r1.texte.includes('450')) {
    throw new Error('Réponse inattendue après lecture produit : ' + r1.texte);
  }
  const convId = r1.evs.find((e) => e.fin)?.fin?.conversation;
  verifications += 1;
  console.log(`  ✓ lire_produit appelé, réponse en ${Math.round(r1.ms / 1000)} s : ${r1.texte.trim().slice(0, 120)}`);

  // 2. Action « avec accord » : l'agent demande « rembourser » sur la commande, rien n'est fait avant accord HTTP.
  console.log(`[${format}] 2. Agent qui demande un remboursement avec accord…`);
  const r2 = await parler(base, jeton, {
    conversationId: convId,
    message: `Appelle immédiatement ton outil faire_rembourser_commande pour la commande d'identifiant "${cmd.id}".`,
  });
  if (r2.erreur) throw new Error('Erreur flux (2) : ' + r2.erreur);
  const accord = r2.evs.find((e) => e.accord)?.accord;
  if (!accord?.id) throw new Error('Aucun accord proposé par l’agent : ' + JSON.stringify(r2.evs));

  const avant = await (await fetch(`${base}/api/commandes/${cmd.id}`, { headers: entetes })).json();
  if (avant.statut !== 'ouverte') throw new Error('La commande a changé AVANT accord : ' + JSON.stringify(avant));

  const approuve = await fetch(`${base}/api/aide/accords/${accord.id}`, {
    method: 'POST',
    headers: entetes,
    body: JSON.stringify({ decision: 'approuver' }),
  });
  if (approuve.status !== 200) throw new Error('Accord HTTP refusé : ' + approuve.status + ' ' + (await approuve.text()));

  const apres = await (await fetch(`${base}/api/commandes/${cmd.id}`, { headers: entetes })).json();
  if (apres.statut !== 'remboursee') throw new Error('La commande n’est pas passée à remboursee après accord : ' + JSON.stringify(apres));
  verifications += 1;
  console.log(`  ✓ accord ${accord.id.slice(0, 12)}… proposé en ${Math.round(r2.ms / 1000)} s, approuvé par HTTP → statut « ${apres.statut} »`);

  // 3. Relecture du journal des étapes.
  const conv = await (await fetch(`${base}/api/aide/conversations/${convId}`, { headers: entetes })).json();
  if (!Array.isArray(conv.etapes) || conv.etapes.length < 2) {
    throw new Error('Journal des étapes incomplet : ' + JSON.stringify(conv));
  }
  verifications += 1;
  console.log(`  ✓ journal des étapes relu (${conv.etapes.length} étapes enregistrées)`);
} finally {
  enfant.kill('SIGTERM');
  await attendre(200);
  rmSync(baseSqlite, { force: true });
}

if (verifications === 0) {
  console.error('Aucune vérification n’a été exécutée.');
  process.exit(1);
}
console.log(`\nTout est passé (${verifications} vérifications).`);
