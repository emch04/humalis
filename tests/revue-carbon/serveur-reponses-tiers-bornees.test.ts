import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { compilerEtChargerServeur, ecouterLocal } from './aide-serveur.js';

// Un vrai serveur démarre ici : cinq secondes ne suffisent pas toujours sur une machine occupée.
vi.setConfig({ testTimeout: 60_000 });

const PROGRAMME = `serveur "studio" :
    paiements
    donnee memo :
        audio : fichier accepte audio avec maximum 5 Mo
        texte_lu : texte au depart ""

    route "memos" :
        tout le monde peut lire memo
        seul admin peut modifier memo
        seul admin peut faire "transcrire" sur memo :
            transcrire memo.audio dans dit
            changer memo.texte_lu par dit

    donnee commande :
        montant : nombre

    route "commandes" :
        tout le monde peut lire commande
        seul admin peut modifier commande
        quand commande est payee :
            changer commande.montant par commande.montant

source "meteo" :
    adresse "http://localhost:9999"
    jeton secret depuis l'environnement "METEO_CLE" dans l'entete "x-api-key"
    donnee prevision :
        jour : texte
    route "previsions" :
        tout le monde peut lire une liste de prevision dans "jours"

page "accueil" :
    variable p = []
    titre "Accueil"
    quand la page se charge :
        envoyer requete vers "previsions" de la source "meteo" dans p
`;

/** Petit WAV PCM valide d'une demi-seconde (8 kHz, mono, 8 bits). */
function wavCourt(): Buffer {
  const echantillons = 4000;
  const buf = Buffer.alloc(44 + echantillons, 128);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + echantillons, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // 1 canal
  buf.writeUInt32LE(8000, 24); // fréquence
  buf.writeUInt32LE(8000, 28); // débit = 8000 * 1
  buf.writeUInt16LE(1, 32); // bloc
  buf.writeUInt16LE(8, 34); // bits
  buf.write('data', 36);
  buf.writeUInt32LE(echantillons, 40);
  return buf;
}

describe('Plafond de taille sur les réponses HTTP des services et API tiers', () => {
  let construit: Awaited<ReturnType<typeof compilerEtChargerServeur>>;
  let urlTiers = '';
  let octetsEnvoyesParTiers = 0;
  let fermerTiers: () => Promise<void> = async () => {};

  beforeAll(async () => {
    construit = await compilerEtChargerServeur('tiers-bornes', PROGRAMME);
    // Faux serveur tiers qui tente d'envoyer un JSON valide mais géant (~12 Mo) par tranches de 64 Ko.
    const bloc = 'a'.repeat(65536);
    const tiers = createServer((_req, res) => {
      octetsEnvoyesParTiers = 0;
      res.writeHead(200, { 'content-type': 'application/json' });
      let restants = 192; // 192 * 64 Ko = 12 Mo
      let coupe = false;
      res.on('close', () => {
        coupe = true;
      });
      const pousser = () => {
        while (!coupe && restants > 0) {
          const debut = octetsEnvoyesParTiers === 0 ? '{"text":"' : '';
          const morceau = debut + bloc;
          restants--;
          octetsEnvoyesParTiers += Buffer.byteLength(morceau);
          if (restants === 0) {
            res.end(morceau + '","jours":[],"url":"https://paiement.exemple/ok"}');
            return;
          }
          if (!res.write(morceau)) {
            res.once('drain', pousser);
            return;
          }
        }
      };
      pousser();
    });
    await new Promise<void>((ok) => tiers.listen(0, '127.0.0.1', () => ok()));
    urlTiers = `http://localhost:${(tiers.address() as { port: number }).port}`;
    fermerTiers = () =>
      new Promise<void>((ok) => {
        tiers.closeAllConnections?.();
        tiers.close(() => ok());
      });
  });

  afterAll(async () => {
    await fermerTiers();
  });

  it('coupe et refuse (502) une réponse de passerelle tierce dépassant 5 Mo sans charger tout le flux', async () => {
    const { creerServeur } = await construit.importer<{ creerServeur: (o: Record<string, unknown>) => unknown }>('src/serveur.js');
    const { creerStockageMemoire } = await construit.importer<{ creerStockageMemoire: () => unknown }>('src/humalis/stockage.js');
    const { createMemoryUsersStore } = await construit.importer<{ createMemoryUsersStore: () => unknown }>(
      '../node_modules/@astratra/saas-kit/src/index.js',
    );

    const ancienCle = process.env.METEO_CLE;
    const ancienSource = process.env.HUMALIS_SOURCE_METEO;
    process.env.METEO_CLE = 'cle-secrete-meteo-2026';
    process.env.HUMALIS_SOURCE_METEO = urlTiers;
    const app = creerServeur({
      jwtSecret: 'secret-de-test-tres-long-pour-les-tiers-2026',
      usersStore: createMemoryUsersStore(),
      stockages: { memo: creerStockageMemoire(), commande: creerStockageMemoire() },
    });
    const ecoute = await ecouterLocal(app);
    try {
      const res = await fetch(`${ecoute.url}/api/passerelle/meteo/previsions`);
      expect(res.status).toBe(502);
      expect(octetsEnvoyesParTiers).toBeLessThan(8 * 1024 * 1024);
    } finally {
      if (ancienCle === undefined) delete process.env.METEO_CLE;
      else process.env.METEO_CLE = ancienCle;
      if (ancienSource === undefined) delete process.env.HUMALIS_SOURCE_METEO;
      else process.env.HUMALIS_SOURCE_METEO = ancienSource;
      await ecoute.fermer();
    }
  });

  it('coupe et refuse (502) une réponse surdimensionnée du service de transcription', async () => {
    const { creerTranscription } = await construit.importer<{
      creerTranscription: (
        env: Record<string, string | undefined>,
        o: {
          rangement: { lire: (cle: string) => Promise<Readable | null> };
          langue: string;
          refus: (m: string, s?: number) => Error & { statut?: number };
        },
      ) => { transcrireHumalis: (v: unknown) => Promise<string> };
    }>('src/humalis/transcription.js');

    const son = wavCourt();
    const { transcrireHumalis } = creerTranscription(
      { HUMALIS_TRANSCRIPTION_ADRESSE: `${urlTiers}/v1/audio/transcriptions` },
      {
        rangement: { lire: async () => Readable.from([son]) },
        langue: 'fr',
        refus: (m, statut = 400) => Object.assign(new Error(m), { statut }),
      },
    );

    await expect(transcrireHumalis({ nom: 'essai.wav', type: 'audio/wav', cle: 'c1' }).then((t) => `accepte:${t.length}`)).rejects.toMatchObject({ statut: 502 });
    expect(octetsEnvoyesParTiers).toBeLessThan(8 * 1024 * 1024);
  });

  it('coupe et refuse (502) une réponse surdimensionnée du relais de paiement', async () => {
    const { creerPaiements } = await construit.importer<{
      creerPaiements: (o: {
        surConfirme: () => Promise<void>;
        env: Record<string, string | undefined>;
      }) => { creer: (o: { donnee: string; champ: string; id: string; centimes: number; retour: unknown }) => Promise<{ statut?: number; erreur?: string }> };
    }>('src/humalis/paiements.js');

    const ancienSite = process.env.HUMALIS_ADRESSE_SITE;
    process.env.HUMALIS_ADRESSE_SITE = 'http://localhost:3000';
    try {
      const paiements = creerPaiements({
        surConfirme: async () => {},
        env: {
          HUMALIS_PAIEMENT_ADRESSE: `${urlTiers}/paiements`,
          HUMALIS_PAIEMENT_SECRET: 'essai-'.repeat(8),
        },
      });
      const res = await paiements.creer({ donnee: 'commande', champ: 'montant', id: '1', centimes: 1500, retour: '/' });
      expect(res.statut).toBe(502);
      expect(octetsEnvoyesParTiers).toBeLessThan(2 * 1024 * 1024);
    } finally {
      if (ancienSite === undefined) delete process.env.HUMALIS_ADRESSE_SITE;
      else process.env.HUMALIS_ADRESSE_SITE = ancienSite;
    }
  });
});
