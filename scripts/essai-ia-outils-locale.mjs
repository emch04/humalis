#!/usr/bin/env node
/**
 * Les outils IA d'un vrai serveur produit contre de vrais modèles locaux, sans clé (Ollama, LM Studio,
 * llama.cpp…) : le serveur est compilé, installé, construit et lancé sur une base SQLite ; puis, par la route des
 * pages, une fiche rangée « comme demande » (vérifiée par le serveur), un « classer », une image si un modèle sait les
 * lire, et la recherche par le sens si un modèle de plongements est donné.
 *
 * Rien par défaut : HUMALIS_ESSAI_IA_ADRESSE (jusqu'à /v1) et HUMALIS_ESSAI_IA_MODELE sont obligatoires ;
 * HUMALIS_ESSAI_IA_FORMATS (défaut « openai,responses ») ; HUMALIS_ESSAI_IA_MODELE_IMAGE (un modèle qui voit, facultatif) ;
 * HUMALIS_ESSAI_PLONGEMENTS_MODELE (facultatif : sans lui, la recherche par le sens n'est pas essayée ; elle tourne seule,
 * une fois, hors des formats : HUMALIS_ESSAI_IA_FORMATS vide ne joue qu'elle) ; HUMALIS_ESSAI_PLONGEMENTS_ADRESSE (défaut :
 * HUMALIS_ESSAI_IA_ADRESSE) ; sans format ni modèle de plongements, l'essai échoue : il ne dit jamais « Tout est passé »
 * sans avoir rien vérifié ;
 * HUMALIS_ESSAI_IA_TRAVAIL : le dossier de travail.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { setTimeout as attendre } from 'node:timers/promises';

const adresse = process.env.HUMALIS_ESSAI_IA_ADRESSE;
const modele = process.env.HUMALIS_ESSAI_IA_MODELE;
if (!adresse || !modele) {
  console.error('Renseignez HUMALIS_ESSAI_IA_ADRESSE (jusqu’à /v1) et HUMALIS_ESSAI_IA_MODELE : cet essai ne choisit aucun service.');
  process.exit(1);
}
const formats = (process.env.HUMALIS_ESSAI_IA_FORMATS ?? 'openai,responses').split(',').map((f) => f.trim()).filter(Boolean);
const modeleImage = process.env.HUMALIS_ESSAI_IA_MODELE_IMAGE;
const modelePlongements = process.env.HUMALIS_ESSAI_PLONGEMENTS_MODELE;
const adressePlongements = process.env.HUMALIS_ESSAI_PLONGEMENTS_ADRESSE || adresse;
if (formats.length === 0 && !modelePlongements) {
  console.error('Il n’y a aucune vérification à faire : donnez au moins un format (HUMALIS_ESSAI_IA_FORMATS) ou un modèle de plongements (HUMALIS_ESSAI_PLONGEMENTS_MODELE).');
  process.exit(1);
}
const racine = resolve(import.meta.dirname, '..');
const travail = process.env.HUMALIS_ESSAI_IA_TRAVAIL ?? join(tmpdir(), 'humalis-essai-ia-outils');
const PORT = 4982;
const ADMIN = 'admin@essai.test';
const MOT_DE_PASSE = 'Admin-Essai-2026!';

/** Une image PNG de 64 × 64 : un carré rouge sur fond blanc (de quoi demander à un modèle ce qu'il voit). */
function carreRouge() {
  const taille = 64;
  const lignes = [];
  for (let y = 0; y < taille; y++) {
    const ligne = [0];
    for (let x = 0; x < taille; x++) {
      const dedans = x >= 16 && x < 48 && y >= 16 && y < 48;
      ligne.push(255, dedans ? 0 : 255, dedans ? 0 : 255);
    }
    lignes.push(Buffer.from(ligne));
  }
  const crc = (octets) => {
    let c = ~0;
    for (const o of octets) { c ^= o; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return ~c >>> 0;
  };
  const morceau = (type, donnees) => {
    const longueur = Buffer.alloc(4); longueur.writeUInt32BE(donnees.length);
    const corps = Buffer.concat([Buffer.from(type), donnees]);
    const somme = Buffer.alloc(4); somme.writeUInt32BE(crc(corps));
    return Buffer.concat([longueur, corps, somme]);
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(taille, 0); entete.writeUInt32BE(taille, 4); entete[8] = 8; entete[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), morceau('IHDR', entete), morceau('IDAT', deflateSync(Buffer.concat(lignes))), morceau('IEND', Buffer.alloc(0))]);
}

const source = join(travail, 'atelier.humalis');
const dossier = join(travail, 'serveur');
mkdirSync(travail, { recursive: true });
rmSync(join(dossier, 'src'), { recursive: true, force: true });
writeFileSync(source, `serveur "atelier" :
    ia
    ia "vision"
    connecte peut demander a ia
    donnee demande :
        produit : texte de 1 a 80 caracteres
        quantite : nombre entier entre 1 et 100
        urgent : booleen
    donnee article :
        titre : texte
        contenu : texte cherchable par le sens
    route "demandes" :
        connecte peut lire demande
        seul admin peut modifier demande
    route "articles" :
        tout le monde peut lire article
        seul admin peut modifier article

page "aide" :
    variable d = rien
    variable photo = rien
    variable humeur = ""
    titre "Aide"
    bouton "Remplir"
    quand l'utilisateur clique sur "Remplir" :
        demander a ia "Remplis la demande" comme demande dans d
    bouton "Classer"
    quand l'utilisateur clique sur "Classer" :
        classer humeur parmi ["content", "neutre", "mecontent"] dans humeur
    bouton "Photo"
    quand l'utilisateur clique sur "Photo" :
        demander a ia "vision" "Que montre cette photo ?" avec l'image photo dans humeur
`);
execFileSync('npm', ['run', 'build'], { cwd: racine, stdio: 'ignore' });
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', source, '--cible', 'serveur', '--sortie', dossier], { stdio: 'ignore' });
execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: dossier, stdio: 'ignore' });
execFileSync('npm', ['run', 'build'], { cwd: dossier, stdio: 'ignore' });

/** Ce que la route rend : le statut, la valeur ({ v }) ou le texte rassemblé ({ t }), l'erreur. */
async function demander(base, jeton, corps) {
  const debut = Date.now();
  const reponse = await fetch(base + '/auth/ia', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jeton }, body: JSON.stringify(corps) });
  const brut = await reponse.text();
  if (!(reponse.headers.get('content-type') ?? '').includes('text/event-stream')) return { statut: reponse.status, erreur: brut, ms: Date.now() - debut };
  const messages = brut.split('\n\n').filter(Boolean).map((b) => JSON.parse(b.replace(/^data: /, '')));
  const valeur = messages.find((m) => 'v' in m);
  return { statut: reponse.status, ...(valeur ? { v: valeur.v } : { texte: messages.map((m) => m.t ?? '').join('') }), erreur: messages.find((m) => m.erreur)?.erreur ?? null, ms: Date.now() - debut };
}

let echecs = 0;
let verifications = 0;
const verifier = (nom, ok, detail) => {
  verifications++;
  console.log(`${ok ? '✓' : '✗'} ${nom} : ${detail}`);
  if (!ok) echecs++;
};

/** Lance le serveur produit sur une base neuve avec ces réglages, connecte l'admin, joue `faire`, puis l'arrête. */
async function avecServeur(nom, reglages, faire) {
  const base = `http://127.0.0.1:${PORT}`;
  const fichierBase = join(travail, `base-${nom}.sqlite`);
  rmSync(fichierBase, { force: true });
  const serveur = spawn('node', ['dist/src/demarrer.js'], {
    cwd: dossier,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, PORT: String(PORT), JWT_SECRET: randomBytes(32).toString('hex'), HUMALIS_ADMIN_EMAIL: ADMIN, HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE, HUMALIS_BASE: fichierBase, ...reglages },
  });
  try {
    for (let i = 0; i < 60 && !(await fetch(base + '/sante').then((r) => r.ok, () => false)); i++) await attendre(500);
    const jeton = (await (await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: ADMIN, password: MOT_DE_PASSE }) })).json()).data.token;
    console.log(`\n— ${nom}`);
    await faire(base, jeton);
  } finally {
    serveur.kill();
    await attendre(500);
  }
}

for (const format of formats) {
  await avecServeur(`format ${format}`, {
    HUMALIS_IA_ADRESSE: adresse, HUMALIS_IA_MODELE: modele, HUMALIS_IA_FORMAT: format, HUMALIS_IA_CLE: '',
    HUMALIS_IA_VISION_ADRESSE: adresse, HUMALIS_IA_VISION_MODELE: modeleImage ?? modele, HUMALIS_IA_VISION_FORMAT: format,
  }, async (base, jeton) => {
    const p4 = await demander(base, jeton, { question: [{ t: 'Lis ce message et remplis la demande (le produit, la quantité, et si c’est urgent) : ' }, { d: 'Bonjour, il me faudrait trois vélos rouges, c’est urgent, merci !' }], comme: 'demande' });
    const v = p4.v;
    verifier(`fiche ${format}`, p4.statut === 200 && !p4.erreur && v && typeof v.produit === 'string' && v.quantite === 3 && v.urgent === true, `${p4.ms} ms, ${JSON.stringify(p4.v ?? p4.erreur)}`);

    const p6 = await demander(base, jeton, { classer: 'Livré cassé, et personne ne répond au téléphone. Très déçu.', parmi: 0 });
    verifier(`classer ${format}`, p6.statut === 200 && p6.v === 'mecontent', `${p6.ms} ms, ${JSON.stringify(p6.v ?? p6.erreur)}`);

    if (modeleImage) {
      const p5 = await demander(base, jeton, { ia: 'vision', question: 'Quelle est la couleur du carré au centre de cette image ? Réponds en un mot.', image: { type: 'image/png', donnees: carreRouge().toString('base64') } });
      verifier(`image ${format} (${modeleImage})`, p5.statut === 200 && !p5.erreur && /rouge|red/i.test(p5.texte ?? ''), `${p5.ms} ms, ${JSON.stringify(p5.texte ?? p5.erreur)}`);
    }
  });
}

// La recherche par le sens ne dépend d'aucun format d'IA : elle tourne seule, une fois, avec le service de plongements.
if (modelePlongements) {
  await avecServeur(`plongements (${modelePlongements})`, { HUMALIS_PLONGEMENTS_ADRESSE: adressePlongements, HUMALIS_PLONGEMENTS_MODELE: modelePlongements }, async (base, jeton) => {
    const articles = [['Retours', 'Pour renvoyer un colis abîmé à la livraison, demandez un bon de retour.'], ['Tartes', 'La tarte aux pommes se cuit quarante minutes à 180 degrés.'], ['Garantie', 'Un appareil en panne pendant deux ans est réparé ou remplacé gratuitement.']];
    for (const [titre, contenu] of articles) await fetch(base + '/api/articles', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jeton }, body: JSON.stringify({ titre, contenu }) });
    let titres = [];
    const debut = Date.now();
    for (let i = 0; i < 120 && titres.length < 3; i++) {
      titres = await (await fetch(base + '/api/articles/proches?texte=' + encodeURIComponent('mon paquet est arrivé endommagé') + '&nombre=3')).json().then((l) => (Array.isArray(l) ? l.map((a) => a.titre) : []), () => []);
      if (titres.length < 3) await attendre(500);
    }
    verifier(`recherche par le sens (${modelePlongements})`, titres[0] === 'Retours', `${Date.now() - debut} ms, ${JSON.stringify(titres)}`);
  });
}

if (verifications === 0) {
  console.error('\nAucune vérification n’a tourné : rien n’est prouvé.');
  process.exit(1);
}
console.log(echecs ? `\n${echecs} échec(s) sur ${verifications}.` : `\nTout est passé (${verifications} vérifications).`);
process.exit(echecs ? 1 : 0);
