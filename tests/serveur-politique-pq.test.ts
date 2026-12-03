import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createPublicKey } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur, ligneDePolitique, MARQUE_SERVEUR, politiqueDuDossier } from '../src/cibles/serveur/projet.js';

/**
 * Le passage au post-quantique (PQ2) : la politique des signatures entre services choisie à la compilation.
 * C2 : un projet neuf est « hybride ». C3 : un dossier déjà produit avant (sa marque n'a pas la ligne de politique) passe
 * en « transition » jusqu'à une date, qui reste la même aux compilations suivantes. Le serveur seul ne change pas.
 */
const SERVICES = readFileSync(new URL('./serveur-services.humalis', import.meta.url), 'utf8');
const serveurs = compiler(SERVICES).application!.serveurs;
const catalogue = serveurs.find((s) => s.nom === 'catalogue')!;

describe('la politique selon le dossier de sortie', () => {
  it('un dossier neuf : hybride ; une marque d’avant le post-quantique : transition à 90 jours ; ensuite la même date', () => {
    expect(politiqueDuDossier(undefined)).toEqual({ politique: 'hybride' });
    const ancienne = 'Projet produit par Humalis depuis boutique.humalis.\nLe compilateur réécrit ce dossier à chaque compilation.\n';
    expect(politiqueDuDossier(ancienne, new Date('2026-12-03T10:00:00Z'))).toEqual({ politique: 'transition', jusqua: '2027-03-03' });
    const suivante = ancienne + ligneDePolitique({ politique: 'transition', jusqua: '2027-03-03' }) + '\n';
    expect(politiqueDuDossier(suivante, new Date('2027-01-15T10:00:00Z'))).toEqual({ politique: 'transition', jusqua: '2027-03-03' });
    expect(politiqueDuDossier(ancienne + ligneDePolitique({ politique: 'hybride' }))).toEqual({ politique: 'hybride' });
  });
});

describe('le code produit d’un projet en services', () => {
  const neuf = genererProjetServeur(catalogue, { nom: 'catalogue', source: 'boutique.humalis' });
  const transition = genererProjetServeur(catalogue, { nom: 'catalogue', source: 'boutique.humalis', politiqueParDefaut: { politique: 'transition', jusqua: '2027-03-03' } });

  it('C2 : hybride par défaut, écrit dans la marque, le démarrage et le .env.exemple', () => {
    expect(neuf.get(MARQUE_SERVEUR)).toContain(ligneDePolitique({ politique: 'hybride' }));
    expect(neuf.get('src/demarrer.ts')).toContain("process.env.HUMALIS_SECURITE_POLITIQUE?.trim() || \"hybride\"");
    const env = neuf.get('.env.exemple')!;
    expect(env).toMatch(/\nHUMALIS_SECURITE_POLITIQUE=\n/);
    expect(env).toContain('celle choisie à la compilation (hybride)');
    expect(env).toContain('ES256 et ML-DSA-65');
  });

  it('C3 : transition datée, la date écrite dans la marque et le démarrage', () => {
    expect(transition.get(MARQUE_SERVEUR)).toContain("transition vers l'hybride jusqu'au 2027-03-03");
    expect(transition.get('src/demarrer.ts')).toContain('"2027-03-03"');
    expect(transition.get('.env.exemple')).toContain("transition jusqu'au 2027-03-03");
  });

  it('Node 24.8 au moins (ML-DSA dans node:crypto), et la signature entre services hybride', () => {
    expect(JSON.parse(neuf.get('package.json')!).engines.node).toBe('>=24.8');
    const services = neuf.get('src/humalis/services.ts')!;
    expect(services).toContain("const HYBRIDE = ['ES256', 'ML-DSA-65'];");
  });

  it('PQ3 : la signature entre services passe par createEnvelope du pack de sécurité, sans signature ni empreinte maison', () => {
    const services = neuf.get('src/humalis/services.ts')!;
    expect(services).toContain("import { createEnvelope, envelopeKeyIdOf, type Envelope } from '@astratra/security';");
    expect(services).toMatch(/createEnvelope\(\{\s*usage: USAGE,/);
    // L'enveloppe (scellée, ouverte, son identifiant de clé) n'a plus de code node:crypto : ni empreinte, ni ML-DSA écrite ici.
    expect(services).not.toContain('createHash');
    expect(services).not.toContain('signatureMlDsaBonne');
    expect(services).not.toContain('astratra-envelope');
    // Seul l'ancien format d'avant l'enveloppe (propre à Humalis, lu en transition) garde sa signature ES256, avec les
    // seules clés que le pack donne encore pour lui (legacyKeys).
    expect(services).toContain('legacyKeys()');
    expect(services.match(/\b(sign|verify)\(/g)).toHaveLength(2);
  });

  it('« npm run cle-service » donne les deux paires (ES256 et ML-DSA-65), lisibles, et leurs kid', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-cle-service-'));
    try {
      writeFileSync(join(dossier, 'cle-service.mjs'), neuf.get('scripts/cle-service.mjs')!);
      const sortie = execFileSync(process.execPath, [join(dossier, 'cle-service.mjs')], { encoding: 'utf8' });
      const publiques = /HUMALIS_SERVICE_CATALOGUE_CLE=(.+)/.exec(sortie)![1]!.split(',');
      expect(publiques.map((b) => createPublicKey(Buffer.from(b, 'base64').toString()).asymmetricKeyType)).toEqual(['ec', 'ml-dsa-65']);
      expect(/HUMALIS_SERVICE_CLE_PRIVEE=(.+)/.exec(sortie)![1]!.split(',')).toHaveLength(2);
      expect(sortie).toMatch(/kid\) : ES256 [A-Za-z0-9_-]{16}, ML-DSA-65 [A-Za-z0-9_-]{16}/);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});

describe('le serveur seul ne change pas (HS256, sans hybride)', () => {
  const seul = compiler(readFileSync(new URL('./serveur-attaques.humalis', import.meta.url), 'utf8')).application?.serveurs[0];

  it('ni ML-DSA, ni politique post-quantique, ni Node 24.8', () => {
    expect(seul, 'le petit serveur se compile').toBeDefined();
    const fichiers = genererProjetServeur(seul!, { nom: 'boutique', source: 'boutique.humalis' });
    expect(JSON.parse(fichiers.get('package.json')!).engines.node).toBe('>=22.9');
    expect(fichiers.has('src/humalis/services.ts')).toBe(false);
    expect([...fichiers.values()].some((t) => t.includes('ML-DSA'))).toBe(false);
    expect(fichiers.get(MARQUE_SERVEUR)).not.toContain('Signatures entre services');
  });
});

describe('PQ3 : le LISEZMOI produit rappelle le TLS hybride et le relais', () => {
  const seul = compiler(readFileSync(new URL('./serveur-attaques.humalis', import.meta.url), 'utf8')).application!.serveurs[0]!;
  it.each([
    ['un serveur seul', genererProjetServeur(seul, { nom: 'boutique', source: 'boutique.humalis' })],
    ['un service', genererProjetServeur(catalogue, { nom: 'catalogue', source: 'boutique.humalis' })],
  ])('%s', (_nom, fichiers) => {
    const lisezmoi = fichiers.get('LISEZMOI.md')!;
    expect(lisezmoi).toContain('X25519MLKEM768');
    expect(lisezmoi).toMatch(/derrière un relais[^\n]*c'est le relais qui doit négocier X25519MLKEM768/);
    expect(lisezmoi).toContain('openssl s_client');
  });
});
