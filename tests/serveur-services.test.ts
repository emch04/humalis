import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { fichiersEntree } from '../src/cibles/serveur/entree.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

/**
 * Un projet en services, pour de vrai (17 novembre 2026) : trois services produits (comptes, catalogue, commandes),
 * construits, lancés, qui se parlent. La connexion au service des comptes vaut pour les autres (ES256) ; une action
 * des commandes lit un produit au catalogue et y fait « reserver » au nom de la personne ; un refus revient tel quel ;
 * le message « commande-validee » arrive et n'est traité qu'une fois ; sans personne, un service n'a que ses droits ;
 * une requête rejouée est refusée ; une déconnexion ferme le jeton partout. Puis le même scénario par le seul relais
 * « entree ». Le scénario est dans serveur-services.mjs.
 */
const SOURCE = readFileSync(new URL('./serveur-services.humalis', import.meta.url), 'utf8');
const SCENARIO = new URL('./serveur-services.mjs', import.meta.url).pathname;
const dossier = dossierDEssai('humalis-services');
let direct = '';
let parEntree = '';

const lancer = (env: Record<string, string>, port: number) => {
  try {
    return execFileSync('node', [SCENARIO, dossier, String(port)], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, ...env } });
  } catch (erreur) {
    return String((erreur as { stdout?: unknown }).stdout ?? '') + String((erreur as { stderr?: unknown }).stderr ?? erreur);
  }
};

describe('trois services qui se parlent, pour de vrai', () => {
  beforeAll(() => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const serveurs = application!.serveurs;
    expect(serveurs.map((s) => s.projet?.comptes)).toEqual(['comptes', 'comptes', 'comptes']);
    for (const s of serveurs) {
      const ici = join(dossier, s.nom);
      for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(ici, sous), { recursive: true, force: true });
      for (const [chemin, contenu] of genererProjetServeur(s, { nom: s.nom, source: 'boutique.humalis' })) {
        mkdirSync(dirname(join(ici, chemin)), { recursive: true });
        writeFileSync(join(ici, chemin), contenu);
      }
    }
    for (const [chemin, contenu] of fichiersEntree(serveurs)) {
      mkdirSync(dirname(join(dossier, 'entree', chemin)), { recursive: true });
      writeFileSync(join(dossier, 'entree', chemin), contenu);
    }
    // Les trois services ont les mêmes paquets : une installation, partagée.
    installerSiBesoin(join(dossier, 'comptes'));
    // Le lien est refait à chaque fois : un ancien lien pouvait viser une installation périmée.
    for (const s of ['catalogue', 'commandes']) {
      rmSync(join(dossier, s, 'node_modules'), { recursive: true, force: true });
      symlinkSync(join(dossier, 'comptes', 'node_modules'), join(dossier, s, 'node_modules'));
    }
    for (const s of serveurs) execFileSync('npx', ['tsc'], { cwd: join(dossier, s.nom), stdio: 'pipe' });
    const depart = 5200 + (process.pid % 300) * 2;
    direct = lancer({}, depart);
    parEntree = lancer({ ENTREE: '1' }, depart + 10);
  }, 600_000);

  it.each([
    'connexion au service des comptes (jeton ES256)',
    'le catalogue reconnaît le jeton, et ne tient pas de comptes',
    'une action des commandes lit le produit au catalogue et y fait « reserver », au nom de la personne',
    'le message « commande-validee » arrive au catalogue, qui écrit un mouvement',
    'un refus du catalogue revient tel quel, et la commande reste ouverte',
    'une signature de service fausse est refusée',
    'sans personne, un service n’a que ses droits ; une requête rejouée est refusée',
    "hybride : l'ancien format et l'enveloppe classique lus en transition, seulement d'un service pas encore hybride",
    'agilité : rotation de clé sans coupure (ancienne et nouvelle clé acceptées)',
    'hybride : signature ML-DSA retirée, composite à moitié faux, « alg » substitué, « kid » inconnu ou révoqué, en-tête tronqué, autre usage : refusés',
    "agilité : un message de l'ancien format lu en transition seulement, d'un service pas encore hybride",
    'agilité : une clé pour deux usages, l’hybride sans clé ML-DSA ou une transition sans fin arrêtent le service',
    'hybride : une transition dont toutes les clés sont doubles se comporte en hybride',
    'une déconnexion ferme le jeton dans les autres services',
    'un rapport d’erreur des pages part, avec la clé du .env, vers le système de suivi',
  ])('%s', (etape) => {
    expect(direct, direct).toContain('✓ ' + etape);
    expect(parEntree, parEntree).toContain('✓ ' + etape);
  });

  it("le jeton d'accès nomme sa clé (kid) dès que @astratra/saas-kit 2.2.0 est installé", () => {
    const kid = /✓ agilité : (le jeton d'accès nomme sa clé \(kid\)|le kid du jeton d'accès attend @astratra\/saas-kit 2\.2\.0)/;
    expect(direct, direct).toMatch(kid);
    expect(parEntree, parEntree).toMatch(kid);
  });

  it('tout passe par la seule adresse du relais « entree »', () => {
    expect(parEntree, parEntree).toContain('✓ le relais « entree » répond, et chaque service est prêt');
    expect(parEntree, parEntree).toContain('Les services se parlent.');
  });

  it('les essais produits passent dans chaque service', () => {
    for (const s of ['comptes', 'catalogue', 'commandes']) {
      // Sans couleurs : lancé depuis un terminal, vitest colorerait son résumé (« Tests  23 passed »).
      const sortie = stripVTControlCharacters(execFileSync('npx', ['vitest', 'run', '--dir', 'tests'], {
        cwd: join(dossier, s), encoding: 'utf8', stdio: 'pipe', env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
      }));
      expect(sortie, s).toMatch(/Tests\s+\d+ passed/);
    }
  }, 300_000);
});

/**
 * Les jetons composites et la session côté serveur (C4 du plan post-quantique), avec @astratra/security 1.16.0 et
 * @astratra/saas-kit 2.2.0 publiés : le même projet et le même scénario, avec une clé des jetons ML-DSA-65-ES256.
 * HUMALIS_PACKS_LOCAUX=<dossier des paquets faits par « pnpm pack »> : le même essai avec des paquets pas encore publiés.
 */
const LOCAUX = process.env.HUMALIS_PACKS_LOCAUX;
describe('jetons composites gardés côté serveur', () => {
  const ici = dossierDEssai('humalis-services-composites');
  let sortie = '';
  let sortieEntree = '';
  beforeAll(() => {
    const versions = LOCAUX ? { security: 'file:' + join(LOCAUX, 'astratra-security-1.16.0.tgz'), saasKit: 'file:' + join(LOCAUX, 'astratra-saas-kit-2.2.0.tgz') } : undefined;
    const serveurs = compiler(SOURCE).application!.serveurs;
    for (const s of serveurs) {
      const dossierService = join(ici, s.nom);
      for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossierService, sous), { recursive: true, force: true });
      for (const [chemin, contenu] of genererProjetServeur(s, { nom: s.nom, source: 'boutique.humalis', versions })) {
        mkdirSync(dirname(join(dossierService, chemin)), { recursive: true });
        writeFileSync(join(dossierService, chemin), contenu);
      }
    }
    for (const [chemin, contenu] of fichiersEntree(serveurs)) {
      mkdirSync(dirname(join(ici, 'entree', chemin)), { recursive: true });
      writeFileSync(join(ici, 'entree', chemin), contenu);
    }
    if (LOCAUX) {
      // Des paquets locaux refaits gardent leur nom : une installation neuve à chaque fois (ni verrou ni cache de npm).
      for (const vieux of ['node_modules', 'package-lock.json']) rmSync(join(ici, 'comptes', vieux), { recursive: true, force: true });
      execFileSync('npm', ['install', '--no-audit', '--no-fund', '--prefer-online'], { cwd: join(ici, 'comptes'), stdio: 'pipe', env: { ...process.env, npm_config_cache: join(ici, '.cache-npm') } });
    } else installerSiBesoin(join(ici, 'comptes'));
    for (const s of ['catalogue', 'commandes']) {
      rmSync(join(ici, s, 'node_modules'), { recursive: true, force: true });
      symlinkSync(join(ici, 'comptes', 'node_modules'), join(ici, s, 'node_modules'));
    }
    for (const s of serveurs) execFileSync('npx', ['tsc'], { cwd: join(ici, s.nom), stdio: 'pipe' });
    const depart = 5800 + (process.pid % 300) * 2;
    const jouer = (env: Record<string, string>, port: number) => {
      try {
        return execFileSync('node', [SCENARIO, ici, String(port)], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, COMPOSITE: '1', ...env } });
      } catch (erreur) {
        return String((erreur as { stdout?: unknown }).stdout ?? '') + String((erreur as { stderr?: unknown }).stderr ?? erreur);
      }
    };
    sortie = jouer({}, depart);
    sortieEntree = jouer({ ENTREE: '1' }, depart + 10);
  }, 600_000);

  it.each([
    'connexion au service des comptes (jeton composite gardé côté serveur, identifiant de session seul chez le client)',
    'le catalogue reconnaît le jeton, et ne tient pas de comptes',
    'une action des commandes lit le produit au catalogue et y fait « reserver », au nom de la personne',
    'le message « commande-validee » arrive au catalogue, qui écrit un mouvement',
    'hybride : signature ML-DSA retirée, composite à moitié faux, « alg » substitué, « kid » inconnu ou révoqué, en-tête tronqué, autre usage : refusés',
    'une déconnexion ferme le jeton dans les autres services',
    'agilité : une clé pour deux usages, l’hybride sans clé ML-DSA ou une transition sans fin arrêtent le service',
  ])('%s', (etape) => {
    expect(sortie, sortie).toContain('✓ ' + etape);
    expect(sortieEntree, sortieEntree).toContain('✓ ' + etape);
  });
});
