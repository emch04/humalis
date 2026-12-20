import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { BASES, surBase, type Base } from './aide-bases.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

/**
 * Les expériences sur un vrai serveur produit : les mesures des pages et des applications, une ligne par personne et
 * par événement, la variante recalculée par le serveur (jamais celle que l'appareil annonce), les résultats pour un
 * admin seulement. Rejoué sur chaque base disponible.
 */
const SOURCE = `experience "connexion" entre "nuit" et "rouge"

experience "accueil" :
    variante "a" pour 30 %
    variante "b" pour 70 %
    gagnante "b"

serveur "app" :
    donnee note :
        texte : texte
    route "notes" :
        tout le monde peut lire note

page "connexion" :
    titre "Connexion"
    selon l'experience "connexion" :
        cas "nuit" :
            texte "Content de te revoir"
        cas "rouge" :
            texte "Bon retour"
    si l'experience "accueil" est "a" :
        texte "A"
    bouton "Entrer"
    quand l'utilisateur clique sur "Entrer" :
        compter la reussite de l'experience "connexion"
`;

const SCENARIO = `
import { randomUUID } from 'node:crypto';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { createFlagProvider, createMemorySource } from '@astratra/flags';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { creerExperiencesMemoire, creerExperiencesSql, creerExperiencesDocuments } from './dist/src/humalis/experiences.js';

// Plus de 300 envois en quelques secondes depuis la même adresse : la limite du pack est relevée pour l'essai.
process.env.HUMALIS_LIMITE_API = '5000';
const magasinExperiences = typeof BASE_ESSAI === 'undefined' ? creerExperiencesMemoire() : BASE_ESSAI.documents ? creerExperiencesDocuments(BASE_ESSAI) : creerExperiencesSql(BASE_ESSAI);
const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'admin@essai.test', role: 'admin', passwordHash });
await usersStore.create({ email: 'membre@essai.test', role: 'membre', passwordHash });
const stockages = { note: creerStockageMemoire() };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages, magasinExperiences });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const qui = async (email) => ({ authorization: 'Bearer ' + (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email, password: secret }) })).json()).data.token });
const mesure = async (corps) => (await fetch(base + '/api/experiences/mesures', { method: 'POST', headers: json, body: JSON.stringify(corps) })).status;

// Le tirage attendu, par le pack lui-même.
const pack = createFlagProvider({ source: createMemorySource({ flags: { connexion: { type: 'string', default: 'nuit', namespace: 'connexion', variants: [{ name: 'nuit', value: 'nuit', weight: 50 }, { name: 'rouge', value: 'rouge', weight: 50 }] } } }) });
const attendu = { nuit: { personnes: 0, reussites: 0 }, rouge: { personnes: 0, reussites: 0 } };
const r = { statuts: [] };
for (let i = 0; i < 120; i++) {
  const cle = randomUUID();
  const variante = (await pack.resolveString('connexion', 'nuit', { targetingKey: cle })).value;
  // L'appareil annonce toujours « rouge » : le serveur ne le croit pas.
  r.statuts.push(await mesure({ experience: 'connexion', variante: 'rouge', cle, evenement: 'affichage' }));
  // Deux fois le même affichage : une seule personne.
  r.statuts.push(await mesure({ experience: 'connexion', variante: 'rouge', cle, evenement: 'affichage' }));
  attendu[variante].personnes++;
  if (i % 3 === 0) {
    r.statuts.push(await mesure({ experience: 'connexion', cle, evenement: 'reussite' }));
    r.statuts.push(await mesure({ experience: 'connexion', cle, evenement: 'reussite' }));
    attendu[variante].reussites++;
  }
}
// Une réussite sans affichage ne compte pas : la personne n'a pas vu de variante.
r.statuts.push(await mesure({ experience: 'connexion', cle: randomUUID(), evenement: 'reussite' }));
// Le test « accueil » est fini (gagnante) : accepté, jamais compté.
r.statuts.push(await mesure({ experience: 'accueil', cle: randomUUID(), evenement: 'affichage' }));
r.attendu = attendu;
r.inconnue = await mesure({ experience: 'inconnue', cle: randomUUID(), evenement: 'affichage' });
r.prototype = await mesure({ experience: '__proto__', cle: randomUUID(), evenement: 'affichage' });
r.cleMalFormee = await mesure({ experience: 'connexion', cle: 'compte-42', evenement: 'affichage' });
r.cleTropLongue = await mesure({ experience: 'connexion', cle: randomUUID() + 'x'.repeat(5000), evenement: 'affichage' });
r.evenementInconnu = await mesure({ experience: 'connexion', cle: randomUUID(), evenement: 'achat' });
r.sansCorps = (await fetch(base + '/api/experiences/mesures', { method: 'POST' })).status;
r.visiteur = (await fetch(base + '/api/experiences/resultats')).status;
r.membre = (await fetch(base + '/api/experiences/resultats', { headers: await qui('membre@essai.test') })).status;
const reponse = await fetch(base + '/api/experiences/resultats', { headers: await qui('admin@essai.test') });
r.admin = { statut: reponse.status, cache: reponse.headers.get('cache-control'), corps: await reponse.json() };
ecoute.close();
await globalThis.effacerBaseEssai?.();
console.log(JSON.stringify(r));
`;

function jouer(base: Base) {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const dossier = dossierDEssai('humalis-experiences');
  rmSync(join(dossier, 'src'), { recursive: true, force: true });
  rmSync(join(dossier, 'dist'), { recursive: true, force: true });
  for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'essai', source: 'essai.humalis' })) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  writeFileSync(join(dossier, 'scenario.mjs'), surBase(SCENARIO, base));
  installerSiBesoin(dossier);
  execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
  return JSON.parse(execFileSync('node', ['scenario.mjs'], { cwd: dossier, encoding: 'utf8' }).trim().split('\n').at(-1)!);
}

describe.each(BASES)('les expériences sur le serveur produit, %s', (_nom, base) => {
  it('compte une personne par événement, recalcule la variante, et réserve les résultats aux admins', () => {
    const r = jouer(base);
    expect(new Set(r.statuts)).toEqual(new Set([204]));
    expect(r.inconnue).toBe(400);
    expect(r.prototype).toBe(400);
    expect(r.cleMalFormee).toBe(400);
    expect(r.cleTropLongue).toBe(400);
    expect(r.evenementInconnu).toBe(400);
    expect(r.sansCorps).toBe(400);
    expect(r.visiteur).toBe(401);
    expect(r.membre).toBe(403);
    expect(r.admin.statut).toBe(200);
    expect(r.admin.cache).toContain('no-store');
    const [connexion, accueil] = r.admin.corps.experiences;
    expect(connexion.nom).toBe('connexion');
    expect(connexion.variantes.map((v: { variante: string; personnes: number; reussites: number }) => [v.variante, v.personnes, v.reussites])).toEqual([
      ['nuit', r.attendu.nuit.personnes, r.attendu.nuit.reussites],
      ['rouge', r.attendu.rouge.personnes, r.attendu.rouge.reussites],
    ]);
    // Les deux variantes sont tirées : 120 personnes ne tombent pas toutes du même côté.
    expect(r.attendu.nuit.personnes).toBeGreaterThan(20);
    expect(r.attendu.rouge.personnes).toBeGreaterThan(20);
    const nuit = connexion.variantes[0];
    expect(nuit.taux).toBe(Math.round((nuit.reussites / nuit.personnes) * 1000) / 10);
    expect(nuit.bas).toBeLessThan(nuit.taux);
    expect(nuit.haut).toBeGreaterThan(nuit.taux);
    expect(accueil).toEqual({
      nom: 'accueil',
      gagnante: 'b',
      variantes: [
        { variante: 'a', personnes: 0, reussites: 0, taux: null, bas: null, haut: null },
        { variante: 'b', personnes: 0, reussites: 0, taux: null, bas: null, haut: null },
      ],
    });
  }, 240_000);
});
