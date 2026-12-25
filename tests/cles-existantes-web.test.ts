import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { chargerSite, lancerApi } from './api-existante/aide-web.js';

/**
 * Une source « session astratra » : l'API est faite avec les packs, pas en Humalis. Le site produit parle à ses vraies
 * routes (/auth/webauthn), et les packs vérifient pour de vrai la signature d'une clé d'accès logicielle.
 */
const MOT = 'Essai-Solide-2026!';
type Site = Awaited<ReturnType<typeof chargerSite>>;
type Api = Awaited<ReturnType<typeof lancerApi>>;
const suite = (nom: string, env: Record<string, string>, essais: (c: { site: () => Site; api: () => Api }) => void) =>
  describe(nom, () => {
    let api: Api;
    let site: Site;
    beforeAll(async () => { api = await lancerApi(env); }, 300_000);
    afterAll(() => void api?.enfant.kill());
    beforeEach(async () => {
      await api.ordre('oublier');
      site = await chargerSite(api);
      expect(await site.utilisateur.seConnecter('awa@essai.test', MOT)).toBe(true);
      await api.ordre('vider');
    });
    afterEach(() => void vi.unstubAllGlobals());
    essais({ site: () => site, api: () => api });
  });

const lireCodes = (fenetre: { tous(): { balise: string; textContent: string }[] }) => fenetre.tous().find((e) => e.balise === 'pre')!.textContent.split('\n');
/** Une première clé, et ses codes de secours. */
const clePuisCodes = async (site: Site) => {
  const fin = site.utilisateur.ajouterCle();
  const f = await site.fenetre();
  const codes = lireCodes(f);
  site.toucher(f, 'J’ai gardé ces codes');
  expect(await fin).toBe(true);
  return codes;
};

suite('clés d’accès d’une API existante', {}, ({ site, api }) => {
  it('« ajouter cle d’acces » passe par les routes du pack, et montre les codes de secours une fois', async () => {
    const fin = site().utilisateur.ajouterCle();
    const codes = await site().fenetre();
    expect(codes.texte()).toMatch(/codes en lieu sûr/);
    expect(codes.tous().find((e) => e.balise === 'pre')!.textContent.split('\n').length).toBeGreaterThan(5);
    site().toucher(codes, 'J’ai gardé ces codes');
    expect(await fin).toBe(true);
    expect(await api().journal()).toEqual(['POST /auth/webauthn/register/options 200', 'POST /auth/webauthn/register/verify 200']);
    expect(site().messages).toEqual(["Clé d'accès ajoutée."]);
  });

  it('annuler la création le dit, et n’enregistre rien', async () => {
    site().appareil.annuler = true;
    expect(await site().utilisateur.ajouterCle()).toBe(false);
    expect(site().messages).toEqual(["La création de la clé d'accès a été annulée."]);
    expect(await api().journal()).toEqual(['POST /auth/webauthn/register/options 200']);
  });

  it('« se connecter par cle d’acces » : le pack n’a pas cette route, le site le dit clairement', async () => {
    expect(await site().utilisateur.seConnecterParCle()).toBe(false);
    expect(site().messages).toEqual(["Cette API ne propose pas la connexion par clé d'accès. Connectez-vous avec votre e-mail et votre mot de passe."]);
    expect(site().appareil.demandes).toEqual([]);
  });

  it('une réponse que le pare-feu du pack prend pour du SQL (« -- ») : la raison est claire, jamais un succès', async () => {
    site().appareil.tirets = true;
    expect(await site().utilisateur.ajouterCle()).toBe(false);
    expect(site().messages).toEqual(["L'API a refusé cette clé d'accès avant de la lire. Recommencez : une autre clé sera créée."]);
  });
});

suite('clés d’accès d’une API qui demande une preuve pour en ajouter une', { API_STRICTE: '1' }, ({ site, api }) => {
  it('la première demande le mot de passe, les suivantes la signature d’une clé du compte', async () => {
    const premiere = site().utilisateur.ajouterCle();
    const motDePasse = await site().fenetre();
    expect(motDePasse.texte()).toMatch(/mot de passe/);
    site().saisir(motDePasse, MOT);
    site().toucher(motDePasse, 'Continuer');
    site().toucher(await site().fenetre(), 'J’ai gardé ces codes');
    expect(await premiere).toBe(true);
    expect(await site().utilisateur.ajouterCle()).toBe(true);
    expect(site().appareil.demandes).toEqual(['creer', 'signer', 'creer']);
    expect(site().appareil.cles.size).toBe(2);
    const envois = await api().journal();
    expect(envois.filter((l) => l.startsWith('POST /auth/webauthn/register/verify 200'))).toHaveLength(2);
  });

  it('une réponse que le pare-feu du pack refuse (« -- ») repart en hexadécimal, quand l’API sait la lire', async () => {
    site().appareil.tirets = true;
    const fin = site().utilisateur.ajouterCle();
    const f = await site().fenetre();
    site().saisir(f, MOT);
    site().toucher(f, 'Continuer');
    await new Promise((ok) => setTimeout(ok, 300));
    site().toucher(await site().fenetre(), 'J’ai gardé ces codes');
    expect(await fin).toBe(true);
    expect((await api().journal()).filter((l) => l.includes('/register/verify'))).toEqual(['POST /auth/webauthn/register/verify 403', 'POST /auth/webauthn/register/verify 200']);
  });

  it('un mauvais mot de passe est refusé avec la raison de l’API ; fermer la fenêtre n’envoie rien', async () => {
    const essai = site().utilisateur.ajouterCle();
    const f = await site().fenetre();
    site().saisir(f, 'faux');
    site().toucher(f, 'Continuer');
    expect(await essai).toBe(false);
    expect(site().messages).toEqual(['Le mot de passe est demandé.']);
    await api().ordre('vider');
    const ferme = site().utilisateur.ajouterCle();
    site().toucher(await site().fenetre(), 'Fermer');
    expect(await ferme).toBe(false);
    expect((await api().journal()).some((l) => l.includes('/verify'))).toBe(false);
    expect(site().appareil.demandes).toEqual([]);
  });
});

suite('une clé d’accès de plus, quand l’ancienne est perdue', { API_STRICTE: '1' }, ({ site, api }) => {
  const premiere = async () => {
    const fin = site().utilisateur.ajouterCle();
    const f = await site().fenetre();
    site().saisir(f, MOT);
    site().toucher(f, 'Continuer');
    await new Promise((ok) => setTimeout(ok, 300));
    const codes = lireCodes(await site().fenetre());
    site().toucher(await site().fenetre(), 'J’ai gardé ces codes');
    expect(await fin).toBe(true);
    await api().ordre('vider');
    return codes;
  };

  for (const cas of ['la signature est annulée', 'la clé est née à une autre adresse']) {
    it(`${cas} : un code de secours permet d’en créer une`, async () => {
      const [code] = await premiere();
      if (cas.startsWith('la clé')) await api().ordre('ailleurs');
      site().appareil.annulerSignature = true;
      const fin = site().utilisateur.ajouterCle();
      const f = await site().fenetre();
      expect(f.texte()).toMatch(/codes de secours/);
      site().saisir(f, code!);
      site().toucher(f, 'Confirmer');
      expect(await fin).toBe(true);
      expect(site().appareil.cles.size).toBe(2);
      expect((await api().journal()).filter((l) => !l.includes('/authenticate/'))).toEqual([
        'POST /auth/webauthn/register/options 403',
        'POST /auth/preuve-secours 200',
        'POST /auth/webauthn/register/options 200',
        'POST /auth/webauthn/register/verify 200',
      ]);
    });
  }

  it('fermer cette fenêtre ne crée aucune clé, et dit pourquoi', async () => {
    await premiere();
    site().appareil.annulerSignature = true;
    const fin = site().utilisateur.ajouterCle();
    site().toucher(await site().fenetre(), 'Fermer');
    expect(await fin).toBe(false);
    expect(site().messages.at(-1)).toBe("La création de la clé d'accès a été annulée.");
    expect(site().appareil.cles.size).toBe(1);
  });
});

suite('une API sans aucune clé d’accès', { API_SANS_CLES: '1' }, ({ site }) => {
  it('« ajouter cle d’acces » le dit clairement', async () => {
    expect(await site().utilisateur.ajouterCle()).toBe(false);
    expect(site().messages).toEqual(["Cette API ne propose pas les clés d'accès."]);
  });
});

suite('la preuve récente', {}, ({ site, api }) => {
  const avecUneCle = async () => {
    const fin = site().utilisateur.ajouterCle();
    site().toucher(await site().fenetre(), 'J’ai gardé ces codes');
    await fin;
    site().messages.length = 0;
    site().appareil.demandes.length = 0;
    await api().ordre('vider');
  };
  const envois = async () => (await api().journal()).filter((l) => l.includes('/v1/'));

  it('un refus « preuve_recente_requise » demande la clé d’accès, puis la requête repart une seule fois', async () => {
    await avecUneCle();
    const fin = site().creer('Neuf');
    const f = await site().fenetre();
    expect(f.texte()).toMatch(/Confirmez que c’est bien vous/);
    site().toucher(f, 'Confirmer');
    expect(await fin).toEqual({ id: 'p2', titre: 'Neuf' });
    expect(await api().journal()).toEqual([
      'POST /v1/organisations/o1/problemes 403',
      'POST /auth/webauthn/authenticate/options 200',
      'POST /auth/preuve-recente 200',
      'POST /v1/organisations/o1/problemes 201',
    ]);
    expect(site().messages).toEqual([]);
    expect(site().fenetres()).toEqual([]);
    // La fenêtre de preuve est ouverte : la suivante part d'un coup.
    await site().creer('Encore');
    expect(site().appareil.demandes).toEqual(['signer']);
  });

  it('une suppression repart avec sa confirmation, une seule fois ; annuler ne supprime rien', async () => {
    await avecUneCle();
    const supprimer = () => site().serveur.supprimer('v1/organisations/o1/problemes', 'p1', { source: 'suivi' }, { confirmation: 'Panne' });
    const annulee = supprimer();
    site().toucher(await site().fenetre(), 'Annuler');
    await annulee;
    expect(await api().ordre('confirmations')).toEqual([]);
    const fin = supprimer();
    site().toucher(await site().fenetre(), 'Confirmer');
    await fin;
    expect(await api().ordre('confirmations')).toEqual([{ confirmation: 'Panne' }]);
    expect((await envois()).map((l) => l.split(' ').at(-1))).toEqual(['403', '403', '200']);
  });

  it('plusieurs requêtes refusées ensemble : une seule demande, et chacune repart une fois', async () => {
    await avecUneCle();
    const fins = Promise.all(['a', 'b', 'c'].map((t) => site().creer(t)));
    const f = await site().fenetre();
    await new Promise((ok) => setTimeout(ok, 150));
    expect(site().fenetres()).toHaveLength(1);
    site().toucher(f, 'Confirmer');
    expect((await fins).map((p: { titre: string }) => p.titre).sort()).toEqual(['a', 'b', 'c']);
    expect(site().appareil.demandes).toEqual(['signer']);
    expect((await envois()).filter((l) => l.endsWith('403'))).toHaveLength(3);
    expect((await envois()).filter((l) => l.endsWith('201'))).toHaveLength(3);
  });

  for (const geste of ['Annuler', 'Fermer', 'la fenêtre du système']) {
    it(`annuler (${geste}) : un message clair, et rien n’est renvoyé`, async () => {
      await avecUneCle();
      const avant = await site().lire();
      await api().ordre('vider');
      const fin = site().creer('Non');
      const f = await site().fenetre();
      if (geste === 'la fenêtre du système') {
        site().appareil.annuler = true;
        site().toucher(f, 'Confirmer');
      } else site().toucher(f, geste);
      expect(await fin).toBeUndefined();
      expect(site().messages).toEqual(["Vous n'avez pas confirmé : rien n'a été fait."]);
      expect(await envois()).toEqual(['POST /v1/organisations/o1/problemes 403']);
      expect(site().fenetres()).toEqual([]);
      expect(await site().lire()).toEqual(avant);
    });
  }

  it('dans « essayer », l’annulation est une erreur comme une autre ; l’état de la requête le dit aussi', async () => {
    await avecUneCle();
    const etats: string[] = [];
    const avant = site().serveur.echecs();
    const fin = site().creer('Non', { suivi: (e: { statut: string; message: string }) => etats.push(`${e.statut} ${e.message}`.trim()), silencieux: true });
    site().toucher(await site().fenetre(), 'Annuler');
    await fin;
    expect(etats).toEqual(['chargement', "erreur Vous n'avez pas confirmé : rien n'a été fait."]);
    expect(site().serveur.echecs()).toBe(avant + 1);
  });

  it('un compte sans clé d’accès : le message dit quoi faire, rien n’est renvoyé', async () => {
    const fin = site().creer('Non');
    site().toucher(await site().fenetre(), 'Confirmer');
    expect(await fin).toBeUndefined();
    expect(site().messages).toEqual(["Ce geste demande une clé d'accès, et ce compte n'en a pas : ajoutez-en une, puis recommencez."]);
    expect(await envois()).toEqual(['POST /v1/organisations/o1/problemes 403']);
  });

  it('une clé d’un autre compte est refusée : la fenêtre le dit, et laisse recommencer', async () => {
    await avecUneCle();
    const [id, cle] = [...site().appareil.cles][0]!;
    const { generateKeyPairSync } = await import('node:crypto');
    site().appareil.cles.set(id, { ...cle, privee: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey });
    const fin = site().creer('Non');
    const f = await site().fenetre();
    await site().toucher(f, 'Confirmer');
    expect(f.texte()).toMatch(/n’a pas été reconnue/);
    expect(await envois()).toEqual(['POST /v1/organisations/o1/problemes 403']);
    site().appareil.cles.set(id, cle);
    site().toucher(f, 'Confirmer');
    expect((await fin).titre).toBe('Non');
  });

  it('la clé est perdue : un code de secours la remplace, une fois, et la requête repart', async () => {
    const [premier, second] = await clePuisCodes(site());
    await api().ordre('vider');
    const fin = site().creer('Neuf');
    site().toucher(await site().fenetre(), 'Utiliser un code de secours');
    const f = await site().fenetre();
    expect(site().fenetres()).toHaveLength(1);
    expect(f.texte()).toMatch(/Chacun ne sert qu'une fois/);
    site().saisir(f, 'abcd-efgh-0000');
    await site().toucher(f, 'Confirmer');
    expect(f.texte()).toMatch(/n’est pas reconnu/);
    site().saisir(f, `  ${premier} `);
    site().toucher(f, 'Confirmer');
    expect(await fin).toEqual({ id: expect.any(String), titre: 'Neuf' });
    expect(await api().journal()).toEqual([
      'POST /v1/organisations/o1/problemes 403',
      'POST /auth/preuve-secours 403',
      'POST /auth/preuve-secours 200',
      'POST /v1/organisations/o1/problemes 201',
    ]);
    expect(site().appareil.demandes).toEqual(['creer']);
    expect(site().fenetres()).toEqual([]);

    // Déjà servi : refusé. Un autre code convient.
    await api().ordre('fermer');
    const encore = site().creer('Encore');
    site().toucher(await site().fenetre(), 'Utiliser un code de secours');
    const g = await site().fenetre();
    site().saisir(g, premier!);
    await site().toucher(g, 'Confirmer');
    expect(g.texte()).toMatch(/n’est pas reconnu/);
    site().saisir(g, second!);
    site().toucher(g, 'Confirmer');
    expect(await encore).toMatchObject({ titre: 'Encore' });
  });

  it('fermer la fenêtre du code de secours ne renvoie rien, et le dit', async () => {
    await clePuisCodes(site());
    await api().ordre('vider');
    const fin = site().creer('Non');
    site().toucher(await site().fenetre(), 'Utiliser un code de secours');
    site().toucher(await site().fenetre(), 'Fermer');
    expect(await fin).toBeUndefined();
    expect(site().messages.at(-1)).toBe("Vous n'avez pas confirmé : rien n'a été fait.");
    expect(await api().journal()).toEqual(['POST /v1/organisations/o1/problemes 403']);
  });

  it('une clé née à une autre adresse : la raison reste à l’écran, et le code de secours est là', async () => {
    const [code] = await clePuisCodes(site());
    await api().ordre('ailleurs');
    const fin = site().creer('Neuf');
    const f = await site().fenetre();
    await site().toucher(f, 'Confirmer');
    expect(f.texte()).toMatch(/née à une autre adresse/);
    site().toucher(f, 'Utiliser un code de secours');
    const g = await site().fenetre();
    site().saisir(g, code!);
    site().toucher(g, 'Confirmer');
    expect(await fin).toMatchObject({ titre: 'Neuf' });
  });

  it('un navigateur qui ne gère pas les clés d’accès laisse encore le code de secours', async () => {
    const [code] = await clePuisCodes(site());
    vi.stubGlobal('PublicKeyCredential', undefined);
    const fin = site().creer('Neuf');
    const f = await site().fenetre();
    await site().toucher(f, 'Confirmer');
    expect(f.texte()).toMatch(/ne gère pas les clés d'accès/);
    site().toucher(f, 'Utiliser un code de secours');
    const g = await site().fenetre();
    site().saisir(g, code!);
    site().toucher(g, 'Confirmer');
    expect(await fin).toMatchObject({ titre: 'Neuf' });
  });

  it('une API qui demande toujours une preuve ne fait pas tourner le site en rond', async () => {
    await avecUneCle();
    const fin = site().serveur.envoyer('v1/toujours', {}, undefined, { source: 'suivi' });
    site().toucher(await site().fenetre(), 'Confirmer');
    await fin;
    expect(await envois()).toEqual(['POST /v1/toujours 403', 'POST /v1/toujours 403']);
    expect(site().appareil.demandes).toEqual(['signer']);
    expect(site().messages).toEqual(['Confirmez que c’est bien vous.']);
  });

  it('un autre refus (403 sans ce code) ne demande rien : la raison de l’API s’affiche', async () => {
    await avecUneCle();
    await site().serveur.envoyer('v1/interdit', {}, undefined, { source: 'suivi' });
    expect(site().messages).toEqual(['Ce geste est réservé au propriétaire.']);
    expect(site().appareil.demandes).toEqual([]);
    expect(await envois()).toEqual(['POST /v1/interdit 403']);
  });
});
