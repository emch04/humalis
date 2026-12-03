import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

/**
 * Changer ENCRYPTION_KEY sans coupure (reste de PQ3) : le coffre des clés et la double authentification du serveur
 * produit reçoivent les anciennes clés (HUMALIS_COFFRE_ANCIENNES_CLES), lisent encore ce qu'elles ont chiffré,
 * réécrivent ces valeurs avec la nouvelle clé, et refusent une clé révoquée (HUMALIS_COFFRE_CLES_REVOQUEES). Tout
 * passe par le pack (createFieldCipher à plusieurs clés, createCredentialRotation). Joué sur un vrai serveur construit,
 * avec les paquets publiés et une vraie base SQLite ; ses propres essais de la double authentification aussi.
 */
const SOURCE = readFileSync(new URL('./serveur-sqlite-magasins.humalis', import.meta.url), 'utf8');
const SCENARIO = readFileSync(new URL('./serveur-coffre-rotation.mjs', import.meta.url), 'utf8');
let sortie = '';
let produits = '';
let fichiers: Map<string, string>;

describe('changer ENCRYPTION_KEY sans coupure', () => {
  beforeAll(() => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    fichiers = genererProjetServeur(application!.serveurs[0]!, { nom: 'tout', source: 'tout.humalis' });
    const dossier = dossierDEssai('humalis-coffre-rotation');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });
    for (const [chemin, contenu] of fichiers) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    writeFileSync(join(dossier, 'rotation.mjs'), SCENARIO);
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    try {
      sortie = execFileSync('node', ['rotation.mjs'], { cwd: dossier, encoding: 'utf8', stdio: 'pipe' });
    } catch (erreur) {
      sortie = String((erreur as { stdout?: unknown }).stdout ?? '') + String((erreur as { stderr?: unknown }).stderr ?? erreur);
    }
    try {
      produits = execFileSync('npx', ['vitest', 'run', 'tests/securite.test.ts', '--reporter=verbose'], { cwd: dossier, encoding: 'utf8', stdio: 'pipe' }).replace(/\u001b\[[0-9;]*m/g, '');
    } catch (erreur) {
      produits = String((erreur as { stdout?: unknown }).stdout ?? erreur).replace(/\u001b\[[0-9;]*m/g, '');
    }
  }, 600_000);

  it.each([
    'une valeur chiffrée avec l’ancienne clé reste lue',
    'l’ancienne valeur est réécrite avec la nouvelle clé au démarrage',
    'une nouvelle valeur prend la nouvelle clé',
    'l’ancienne clé retirée, tout reste lu',
    'une clé révoquée est refusée, et rien n’est écrasé',
    'une ENCRYPTION_KEY révoquée laisse le coffre fermé',
    'plusieurs anciennes clés, en base64 ou en hexadécimal',
    'l’ancien format est lu jusqu’à la date, puis réécrit en v2 avec la nouvelle clé',
    'les secrets de la double authentification sont réécrits avec la nouvelle clé',
  ])('%s', (promesse) => {
    expect(sortie, sortie).toContain('✓ ' + promesse);
  });

  it('aucune promesse non tenue', () => {
    expect(sortie, sortie).toContain('Le changement de clé tient.');
  });

  it('les essais produits de la double authentification passent, changement de clé compris', () => {
    expect(produits, produits).not.toMatch(/\bfailed\b/);
    expect(produits, produits).toContain('ENCRYPTION_KEY change sans coupure');
    expect(produits, produits).toMatch(/Tests\s+\d+ passed/);
  });

  it('le .env.exemple, le démarrage et le LISEZMOI disent comment changer de clé', () => {
    const env = fichiers.get('.env.exemple')!;
    expect(env).toMatch(/\nHUMALIS_COFFRE_ANCIENNES_CLES=\n/);
    expect(env).toMatch(/\nHUMALIS_COFFRE_CLES_REVOQUEES=\n/);
    expect(fichiers.get('src/demarrer.ts')).toContain('await reecrireSecretsDouble(magasinSecurite, process.env)');
    expect(fichiers.get('LISEZMOI.md')).toContain('HUMALIS_COFFRE_ANCIENNES_CLES');
    // Le coffre passe toutes ses clés au pack, et réécrit par createCredentialRotation : aucun chiffrement écrit ici.
    const coffre = fichiers.get('src/humalis/coffre.ts')!;
    expect(coffre).toContain('createCredentialRotation');
    expect(coffre).not.toMatch(/createCipheriv|createDecipheriv/);
  });
});
