#!/usr/bin/env node
/**
 * L'IA d'un vrai serveur produit contre un vrai modèle local, sans clé (Ollama, LM Studio, llama.cpp…) : le serveur
 * est compilé, installé, construit et lancé ; une question passe par /auth/ia pour chaque format demandé, et chaque
 * morceau de la réponse est écrit avec son heure d'arrivée (la preuve du fil de l'eau).
 *
 * Rien par défaut : HUMALIS_ESSAI_IA_ADRESSE (jusqu'à /v1) et HUMALIS_ESSAI_IA_MODELE sont obligatoires ;
 * HUMALIS_ESSAI_IA_FORMATS (défaut « openai,responses ») ; HUMALIS_ESSAI_IA_TRAVAIL : le dossier de travail.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { setTimeout as attendre } from 'node:timers/promises';

const adresse = process.env.HUMALIS_ESSAI_IA_ADRESSE;
const modele = process.env.HUMALIS_ESSAI_IA_MODELE;
if (!adresse || !modele) {
  console.error('Renseignez HUMALIS_ESSAI_IA_ADRESSE (jusqu’à /v1) et HUMALIS_ESSAI_IA_MODELE : cet essai ne choisit aucun service.');
  process.exit(1);
}
const formats = (process.env.HUMALIS_ESSAI_IA_FORMATS ?? 'openai,responses').split(',').map((f) => f.trim()).filter(Boolean);
const racine = resolve(import.meta.dirname, '..');
const travail = process.env.HUMALIS_ESSAI_IA_TRAVAIL ?? join(tmpdir(), 'humalis-essai-ia-locale');
const PORT = 4981;
const ADMIN = 'admin@essai.test';
const MOT_DE_PASSE = 'Admin-Essai-2026!';

const source = join(travail, 'assistant.humalis');
const dossier = join(travail, 'serveur');
mkdirSync(travail, { recursive: true });
rmSync(join(dossier, 'src'), { recursive: true, force: true });
writeFileSync(source, ['serveur "assistant" :', '    ia', '    connecte peut demander a ia', '    donnee note :', '        texte : texte', '    route "notes" :', '        connecte peut lire note', '        seul admin peut modifier note', ''].join('\n'));
execFileSync('npm', ['run', 'build'], { cwd: racine, stdio: 'ignore' });
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', source, '--cible', 'serveur', '--sortie', dossier], { stdio: 'ignore' });
execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: dossier, stdio: 'ignore' });
execFileSync('npm', ['run', 'build'], { cwd: dossier, stdio: 'ignore' });

let echecs = 0;
for (const format of formats) {
  const serveur = spawn('node', ['dist/src/demarrer.js'], {
    cwd: dossier,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, PORT: String(PORT), JWT_SECRET: randomBytes(32).toString('hex'), HUMALIS_ADMIN_EMAIL: ADMIN, HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE, HUMALIS_IA_ADRESSE: adresse, HUMALIS_IA_MODELE: modele, HUMALIS_IA_FORMAT: format, HUMALIS_IA_CLE: '' },
  });
  try {
    const base = `http://127.0.0.1:${PORT}`;
    for (let i = 0; i < 60 && !(await fetch(base + '/auth/me').then(() => true, () => false)); i++) await attendre(500);
    const connexion = await (await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: ADMIN, password: MOT_DE_PASSE }) })).json();
    const debut = Date.now();
    const reponse = await fetch(base + '/auth/ia', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + connexion.data.token }, body: JSON.stringify({ question: 'Réponds en une seule phrase courte : quelle est la capitale de la France ?' }) });
    console.log(`\n— format ${format} : statut ${reponse.status}`);
    let texte = '';
    let morceaux = 0;
    let erreur = null;
    const lecteur = reponse.body.getReader();
    const decodeur = new TextDecoder();
    let reste = '';
    for (;;) {
      const { value, done } = await lecteur.read();
      if (done) break;
      reste += decodeur.decode(value, { stream: true });
      const blocs = reste.split('\n\n');
      reste = blocs.pop() ?? '';
      for (const bloc of blocs) {
        const message = JSON.parse(bloc.replace(/^data: /, ''));
        if (message.erreur) erreur = message.erreur;
        if (message.t) {
          morceaux++;
          texte += message.t;
          console.log(`  ${String(Date.now() - debut).padStart(6)} ms  ${JSON.stringify(message.t)}`);
        }
      }
    }
    const ok = reponse.status === 200 && !erreur && morceaux >= 2 && /paris/i.test(texte);
    console.log(`${ok ? '✓' : '✗'} ${format} : ${morceaux} morceaux, « ${texte.trim()} »${erreur ? `, erreur : ${erreur}` : ''}`);
    if (!ok) echecs++;
  } finally {
    serveur.kill();
    await attendre(500);
  }
}
process.exitCode = echecs ? 1 : 0;
