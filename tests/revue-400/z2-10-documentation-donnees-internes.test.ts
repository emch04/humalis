import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portLibre } from '../aide-ports.js';

/**
 * R400-Z2-10 : GET /documentation et GET /openapi.json ne doivent décrire que les données réellement exposées par les
 * routes documentées (y compris leurs références), jamais les données internes du serveur sans route exposée (tâches,
 * calculs internes, routes réservées aux autres microservices) ni les tables cachées du temps réel (`ExclusionSalle`,
 * `Piece*`, `PresenceVue`, `AppelHumalis`, `Conversation*`, `Message*`).
 */
const SOURCE = `serveur "catalogue" :
    documentation de l'api
    roles client et agent
    # Un article public du catalogue.
    donnee article :
        nom : texte
        prix : nombre
    route "articles" :
        tout le monde peut lire article
    # Table interne de rapprochement comptable, sans aucune route exposée.
    donnee rapprochement_interne :
        cle_secrete : texte
        marge_brute : nombre
    tous les jours a 3 h :
        pour chaque r dans rapprochement_interne :
            changer r.marge_brute par r.marge_brute + 0
    # Jeton interne échangé uniquement entre services (route réservée à « facturation »).
    donnee virement_service :
        iban_interne : texte
    route "virements-internes" :
        le serveur "facturation" peut lire et creer virement_service
    discussion "support" entre client et agent
    salle "conseil" pour client et agent animee par agent

serveur "facturation" :
    comptes du serveur "catalogue"
    donnee facture :
        montant : nombre
    route "factures" :
        connecte peut lire facture

page "accueil" :
    titre "Catalogue"
    bouton "Appeler"
    quand l'utilisateur clique sur "Appeler" :
        appeler en video "agent@essai.test"
`;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('R400-Z2-10 — /documentation et /openapi.json ne trahissent ni les données sans route ni les tables internes du temps réel', () => {
  const dossier = dossierDEssai('humalis-r400-z2-10');
  let serveur: ChildProcess | undefined;
  let base = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'catalogue', source: 'catalogue.humalis', texteSource: SOURCE })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossier, stdio: 'pipe' });
    const { generateKeyPairSync } = await import('node:crypto');
    const encodage = { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } } as const;
    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256', ...encodage });
    const ml = generateKeyPairSync('ml-dsa-65', encodage);
    const ec2 = generateKeyPairSync('ec', { namedCurve: 'P-256', ...encodage });
    const ml2 = generateKeyPairSync('ml-dsa-65', encodage);
    const jetonEc = generateKeyPairSync('ec', { namedCurve: 'P-256', ...encodage });
    const clePubliqueCatalogue = [ec.publicKey, ml.publicKey].map((x) => Buffer.from(x).toString('base64')).join(',');
    const clePubliqueFacturation = [ec2.publicKey, ml2.publicKey].map((x) => Buffer.from(x).toString('base64')).join(',');
    const clePriveeService = [ec.privateKey, ml.privateKey].map((x) => Buffer.from(x).toString('base64')).join(',');

    const port = await portLibre();
    const { NODE_ENV: _retire, ...envBase } = process.env;
    void _retire;
    serveur = spawn('npm', ['start', '--silent'], {
      cwd: dossier,
      detached: true,
      env: {
        ...envBase,
        NODE_ENV: 'production',
        PORT: String(port),
        HUMALIS_ECOUTE: '127.0.0.1',
        JWT_SECRET: 's'.repeat(40),
        HUMALIS_LIMITE_API: '100000',
        HUMALIS_COMPTES_CLE_PRIVEE: Buffer.from(jetonEc.privateKey).toString('base64'),
        HUMALIS_COMPTES_CLE_PUBLIQUE: Buffer.from(jetonEc.publicKey).toString('base64'),
        HUMALIS_SERVICE_CLE_PRIVEE: clePriveeService,
        HUMALIS_SERVICE_CATALOGUE: `http://127.0.0.1:${port}`,
        HUMALIS_SERVICE_FACTURATION: `http://127.0.0.1:${port}`,
        HUMALIS_SERVICE_CATALOGUE_CLE: clePubliqueCatalogue,
        HUMALIS_SERVICE_FACTURATION_CLE: clePubliqueFacturation,
      },
    });
    await attendrePret(serveur, 'catalogue');
    base = `http://127.0.0.1:${port}`;
  }, 120_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      try { if (serveur?.pid) process.kill(-serveur.pid, signal); } catch { /* déjà arrêté */ }
      await pause(250);
    }
  });

  it('un visiteur anonyme voit Article, mais ni les données internes, ni les routes inter-services, ni les tables du temps réel', async () => {
    const [rJson, rHtml] = await Promise.all([fetch(`${base}/openapi.json`), fetch(`${base}/documentation`)]);
    expect(rJson.status).toBe(200);
    expect(rHtml.status).toBe(200);

    const schema = (await rJson.json()) as { components: { schemas: Record<string, unknown> } };
    const html = await rHtml.text();
    const nomsSchemas = Object.keys(schema.components.schemas).sort();

    // Seul ce qui est exposé par l'API publique/documentée reste décrit.
    expect(nomsSchemas).toEqual(['Article', 'Erreur']);
    expect(html).toContain('Article');

    // Rien des données internes ni des tables cachées du temps réel ne doit sortir.
    for (const secret of [
      'RapprochementInterne', 'cleSecrete', 'margeBrute', 'rapprochement comptable',
      'VirementService', 'ibanInterne', 'virements-internes',
      'PieceSupport', 'ExclusionSalle', 'PresenceVue', 'AppelHumalis', 'ConversationSupport', 'MessageSupport',
    ]) {
      expect(JSON.stringify(schema)).not.toContain(secret);
      expect(html).not.toContain(secret);
    }
  });
});
