import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { champApiExterne, lireApiExterne, listeApiExterne } from '../src/cibles/serveur/api-externe.js';
import * as valeurs from '../src/cibles/serveur/valeurs-serveur.js';
import { horsBornes, type Bornes } from '../src/cibles/serveur/bornes.js';
import { codeTaches } from '../src/cibles/serveur/logique.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { verifierEnvoi } from '../src/machine/serveur/base.js';
import { Machine } from '../src/machine/machine.js';
import { erreurs, programme } from './analyse/aide.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

/**
 * Le serveur reprend les valeurs des pages (plan 2026-11-28-serveur-au-complet) : une tâche qui remplit un catalogue
 * depuis une API s'écrit entièrement en Humalis — tables, valeur au choix ou de secours, texte nettoyé, horodatages,
 * listes reçues, première fiche d'une donnée, adresse avec des valeurs, JSON imbriqué.
 */
const CATALOGUE = programme(
  'serveur "catalogue" :',
  '>table statuts :',
  '>>"FINISHED" donne "termine"',
  '>>"RELEASING" donne "en_cours"',
  '>table genres :',
  '>>"Action" donne "Action"',
  '>>"Adventure" donne "Aventure"',
  '>>"Comedy" donne "Comédie"',
  '>donnee serie :',
  '>>titre : texte',
  '>>anilist : nombre',
  '>>tomes : nombre',
  '>>statut : texte',
  '>>resume : texte',
  '>>cle : texte',
  '>>genres : texte',
  '>>diffusion : texte',
  '>>heure : texte',
  '>>auteurs : texte',
  '>>externe : texte',
  '>>sorte : texte',
  '>route "series" :',
  '>>tout le monde peut lire serie',
  '>tous les jours a 4 h :',
  '>>envoyer requete vers "https://graphql.exemple.test" avec query = "query { Page { media { id } } }" et variables = (fiche avec type "MANGA" et tri ["POPULARITY_DESC"]) dans reponse',
  '>>pour chaque m dans reponse.data.Page.media :',
  '>>>calcul statut = statuts de m.status sinon "en_cours"',
  '>>>calcul tomes = m.volumes sinon 0',
  '>>>calcul propre = sans balises de m.description',
  '>>>calcul resume = propre coupe a 24 caracteres',
  '>>>calcul cle = simplifie de m.title.romaji',
  '>>>calcul titre = m.title.english sinon m.title.romaji',
  '>>>calcul genres_fr = genres de m.genres',
  '>>>calcul diffusion = jour de l\'horodatage m.prochain.airingAt sinon ""',
  '>>>calcul heure = heure de l\'horodatage m.prochain.airingAt sinon ""',
  '>>>calcul auteurs = les 2 premiers de m.staff.edges.node.name',
  '>>>calcul sorte = "manga" si m.type est "MANGA" sinon "anime"',
  '>>>envoyer requete vers "https://api.exemple.test/manga?limit=10&title={m.title.romaji}" dans recherche',
  '>>>calcul trouves = recherche.data dont attributes.links.al est m.id',
  '>>>calcul trouve = premier de trouves',
  '>>>calcul md = trouve.id sinon "-"',
  '>>>calcul deja = premier de serie ou anilist est m.id',
  '>>>si deja est rien :',
  '>>>>creer serie avec titre = titre et anilist = m.id et tomes = tomes et statut = statut et resume = resume et cle = cle et genres = "{genres_fr}" et diffusion = diffusion et heure = heure et auteurs = "{auteurs}" et externe = md et sorte = sorte',
  '>>>sinon :',
  '>>>>changer deja.tomes par tomes',
  '>>>>changer deja.statut par statut',
  '',
  'page "accueil" :',
  '>titre "Catalogue"',
);

const AIRING = 1_764_355_800; // 28/11/2025, 18:50 UTC
const REPONSE = {
  data: {
    Page: {
      media: [
        {
          id: 101, type: 'MANGA', status: 'FINISHED', volumes: 30, title: { romaji: 'Jujutsu Kaisen', english: null },
          description: 'Yuji <i>Itadori</i>,<br>lycéen &amp; exorciste, avale un doigt maudit.', genres: ['Action', 'Romance', 'Adventure'],
          prochain: null, staff: { edges: [{ node: { name: 'Gege Akutami' } }, { node: { name: 'Ryo Miyamoto' } }, { node: { name: 'Autre' } }] },
        },
        {
          id: 202, type: 'ANIME', status: 'HIATUS', volumes: null, title: { romaji: 'Sousou no Frieren', english: 'Frieren: Beyond Journey’s End' },
          description: 'Court.', genres: ['Comedy'], prochain: { airingAt: AIRING }, staff: { edges: [] },
        },
      ],
    },
  },
};
const RECHERCHE = { data: [{ id: 'md-autre', attributes: { links: { al: '999' } } }, { id: 'md-jjk', attributes: { links: { al: '101' } } }] };

const deux = (n: number) => String(n).padStart(2, '0');
const date = new Date(AIRING * 1000);
const JOUR = `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
const HEURE = `${deux(date.getHours())}:${deux(date.getMinutes())}`;

const ATTENDUES = [
  {
    titre: 'Jujutsu Kaisen', anilist: 101, tomes: 30, statut: 'termine', resume: 'Yuji Itadori, lycéen &…', cle: 'jujutsukaisen',
    genres: 'Action, Aventure', diffusion: '', heure: '', auteurs: 'Gege Akutami, Ryo Miyamoto', externe: 'md-jjk', sorte: 'manga',
  },
  {
    titre: 'Frieren: Beyond Journey’s End', anilist: 202, tomes: 0, statut: 'en_cours', resume: 'Court.', cle: 'sousounofrieren',
    genres: 'Comédie', diffusion: JOUR, heure: HEURE, auteurs: '', externe: '-', sorte: 'anime',
  },
];

/** Une fausse API : la requête GraphQL, puis la recherche par titre. */
function api(appels: { url: string; init?: RequestInit }[], reponse: unknown = REPONSE) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    appels.push({ url: String(url), init });
    return String(url).startsWith('https://graphql.exemple.test') ? Response.json(reponse) : Response.json(String(url).includes('Jujutsu') ? RECHERCHE : { data: [] });
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('les valeurs des pages sur le serveur — l’analyse', () => {
  it('accepte la tâche entière', () => {
    expect(erreurs(CATALOGUE)).toEqual([]);
  });

  const tache = (...lignes: string[]) => programme(
    'serveur "s" :',
    '>table statuts :',
    '>>"A" donne "a"',
    '>donnee serie :',
    '>>titre : texte',
    '>route "series" :',
    '>>tout le monde peut lire serie',
    '>tous les jours a 4 h :',
    ...lignes.map((l) => '>>' + l),
    '',
    'page "accueil" :',
    '>titre "a"',
  );

  it('dit quand une table n’existe pas, et propose la plus proche', () => {
    expect(erreurs(tache('calcul x = statut de "A"'))[0]).toMatch(/la table « statut » n'existe pas[\s\S]*statuts/);
  });
  it('refuse une longueur de coupe hors de 1 à 100 000', () => {
    expect(erreurs(tache('calcul x = "abc" coupe a 0 caracteres'))[0]).toMatch(/de 1 à 100 000/);
  });
  it('une valeur au choix dit l’autre valeur', () => {
    expect(compiler(tache('calcul x = "a" si 1 est egal a 1')).diagnostics[0].message).toMatch(/dit aussi l’autre valeur/);
  });
  it('un nom de calcul ne sert qu’une fois', () => {
    expect(erreurs(tache('calcul x = 1', 'calcul x = 2'))[0]).toMatch(/« x » existe déjà ici/);
  });
  it('« premier de serie » rend une fiche, dont les champs se lisent', () => {
    expect(erreurs(tache('calcul s = premier de serie ou titre commence par "J"', 'si s est rien :', '>creer serie avec titre = "J"', 'sinon :', '>changer s.titre par "K"'))).toEqual([]);
    expect(erreurs(tache('calcul s = premier de serie', 'changer s.prix par 2'))[0]).toMatch(/n'a pas de champ « prix »/);
  });
  it('les nouvelles valeurs ne vont pas dans une page', () => {
    const page = programme('page "accueil" :', '>variable x = "a"', '>texte "{y}"', '>calcul y = x coupe a 3 caracteres');
    expect(erreurs(page).join('\n')).toMatch(/« coupe a … caracteres » s’écrit sur le serveur/);
  });
  it('« si x est "texte" » compare sans « égal à », dans une page aussi', () => {
    expect(erreurs(programme('page "accueil" :', '>variable x = "a"', '>si x est "a" :', '>>texte "oui"'))).toEqual([]);
  });
  it('une adresse avec des valeurs garde son hôte écrit en dur', () => {
    expect(compiler(tache('envoyer requete vers "https://{hote}/x" dans r')).diagnostics[0].message).toMatch(/après l'hôte/);
    expect(erreurs(tache('calcul q = "a b"', 'envoyer requete vers "https://api.exemple.test/x?q={q}" dans r'))).toEqual([]);
  });
});

describe('les valeurs des pages sur le serveur — la machine (humalis lancer)', () => {
  it('remplit le catalogue, puis ne change que ce qui a changé', async () => {
    const appels: { url: string; init?: RequestInit }[] = [];
    api(appels);
    const machine = new Machine({ adresse: () => 'http://localhost:5173', lireApiExterne, journal: () => undefined });
    await machine.charger(CATALOGUE);
    expect(machine.erreurs).toBe('');
    const serveur = machine.serveur!;
    const lire = async () => JSON.parse(String((await machine.traiter({ methode: 'GET', chemin: '/api/series', requete: new URLSearchParams(), entetes: {} })).corps));
    try {
      expect(await serveur.lancerTache(serveur.etat().taches[0])).toEqual({ ok: true });
      expect(await lire()).toMatchObject(ATTENDUES);
      // Le JSON imbriqué part tel quel ; la valeur de l'adresse est encodée.
      expect(JSON.parse(String(appels[0].init!.body))).toEqual({ query: 'query { Page { media { id } } }', variables: { type: 'MANGA', tri: ['POPULARITY_DESC'] } });
      expect(appels[1].url).toBe('https://api.exemple.test/manga?limit=10&title=Jujutsu%20Kaisen');

      // Deuxième passage : Jujutsu Kaisen passe à 31 tomes ; rien n'est créé en double.
      vi.restoreAllMocks();
      const suite = structuredClone(REPONSE);
      suite.data.Page.media[0].volumes = 31;
      api([], suite);
      expect(await serveur.lancerTache(serveur.etat().taches[0])).toEqual({ ok: true });
      const apres = await lire();
      expect(apres).toHaveLength(2);
      expect(apres[0]).toMatchObject({ titre: 'Jujutsu Kaisen', tomes: 31 });
    } finally { machine.arreter(); }
  });
});

describe('les valeurs des pages sur le serveur — le code produit', () => {
  const application = () => {
    const { application, diagnostics } = compiler(CATALOGUE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    return application!;
  };

  it('joue la même tâche et donne les mêmes fiches', async () => {
    const corps = codeTaches(application().serveurs[0]).replace('lancerTaches<typeof stockages>', 'lancerTaches');
    const fiches: Record<string, unknown>[] = [];
    let compteur = 0;
    const serie = {
      lister: async ({ egal }: { egal: Record<string, unknown> }) => fiches.filter((f) => Object.entries(egal).every(([k, v]) => f[k] === v)),
      creer: async (f: Record<string, unknown>) => { const cree = { ...f, id: String(++compteur) }; fiches.push(cree); return cree; },
      modifier: async (id: string, champs: Record<string, unknown>) => { const f = fiches.find((x) => x.id === id)!; Object.assign(f, champs); return f; },
    };
    let lancer!: () => Promise<void>;
    const lancerTaches = ([t]: { travail: (travail: unknown, magasin: unknown) => Promise<void> }[]) => {
      lancer = () => t.travail({ ecrites: new Map(), apres: [] }, { serie });
    };
    const enTexte = valeurs.texteHumalis;
    // La garde du serveur produit (src/humalis/logique.ts) : ce qu'une tâche écrit garde les limites du champ.
    const garderLimites = (champ: string, valeur: unknown, bornes?: Bornes) => { const faute = horsBornes(valeur, bornes); if (faute) throw new Error(`le champ « ${champ} » ${faute}`); };
    const estVide = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
    const contient = (a: unknown, b: unknown) => (Array.isArray(a) ? a.includes(b) : enTexte(a).includes(enTexte(b)));
    const noms = ['reclamerTache', 'lancerTaches', 'transaction', 'lireApiExterne', 'listeApiExterne', 'champApiExterne', 'Refus', 'noter', 'verifierEnvoi', 'garderLimites', 'enTexte', 'estVide', 'contient', ...Object.keys(valeurs).filter((k) => k !== 'codeValeursServeur')];
    const fonctions = [true, lancerTaches, undefined, lireApiExterne, listeApiExterne, champApiExterne, Error, () => undefined, verifierEnvoi, garderLimites, enTexte, estVide, contient, ...Object.entries(valeurs).filter(([k]) => k !== 'codeValeursServeur').map(([, f]) => f)];
    new Function(...noms, stripTypeScriptTypes(corps))(...fonctions);
    api([]);
    await lancer();
    expect(fiches).toMatchObject(ATTENDUES);
    vi.restoreAllMocks();
    const suite = structuredClone(REPONSE);
    suite.data.Page.media[0].volumes = 31;
    api([], suite);
    await lancer();
    expect(fiches).toHaveLength(2);
    expect(fiches[0]).toMatchObject({ tomes: 31 });
  });

  it('les fonctions recopiées dans le projet produit se comportent comme celles de la machine', async () => {
    const code = valeurs.codeValeursServeur();
    const recopiees = await import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(code)).toString('base64')}`);
    expect(recopiees.operationTexteHumalis('simplifie', 'Spy × Family !')).toBe('spyfamily');
    expect(recopiees.operationTexteHumalis('sansBalises', '<p>A&amp;B</p><br/>C')).toBe('A&B C');
    expect(recopiees.tableHumalis([['a', 'A']], ['a', 'z'])).toEqual(['A']);
    expect(recopiees.coupeHumalis('abcdef', 4)).toBe('abc…');
    expect(recopiees.secoursHumalis(null, 0)).toBe(0);
    expect(recopiees.egalHumalis(42, '42')).toBe(true);
    expect(recopiees.adresseHumalis([{ texte: 'https://x.test/?q=' }, { valeur: 'a b&c' }])).toBe('https://x.test/?q=a%20b%26c');
  });

  it('le projet produit se construit (TypeScript strict)', () => {
    const dossier = dossierDEssai('humalis-serveur-valeurs');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application().serveurs[0], { nom: 'catalogue', source: 'catalogue.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    expect(() => execFileSync('npx', ['tsc', '--noEmit'], { cwd: dossier, stdio: 'pipe' })).not.toThrow();
  }, 240_000);
});

describe('« le fichier "…" » : un texte du projet, lu à la compilation', () => {
  const avecFichier = (chemin: string) => programme(
    'serveur "s" :',
    '>donnee serie :',
    '>>titre : texte',
    '>route "series" :',
    '>>tout le monde peut lire serie',
    '>tous les jours a 4 h :',
    `>>envoyer requete vers "https://graphql.exemple.test" avec query = le fichier "${chemin}" dans reponse`,
    '',
    'page "accueil" :',
    '>titre "a"',
  );
  const lecteur = (fichiers: Record<string, string>) => (chemin: string) => fichiers[chemin.replace(/^.*\/projet\//, '')];

  it('envoie le texte tel quel, accolades comprises', () => {
    const requete = 'query ($type: MediaType) {\n  Page { media(type: $type) { id } }\n}\n';
    const { application, diagnostics } = compilerProjet('/projet/app.humalis', lecteur({ 'app.humalis': avecFichier('requetes/catalogue.graphql'), 'requetes/catalogue.graphql': requete }));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(JSON.stringify(application!.serveurs[0].taches)).toContain(JSON.stringify(requete).slice(1, -1));
  });
  it('dit quand le fichier manque ou sort du projet', () => {
    const manque = compilerProjet('/projet/app.humalis', lecteur({ 'app.humalis': avecFichier('absent.graphql') }));
    expect(manque.diagnostics.map((d) => d.message).join('\n')).toMatch(/« absent.graphql » est introuvable/);
    const dehors = compilerProjet('/projet/app.humalis', lecteur({ 'app.humalis': avecFichier('../secret.txt') }));
    expect(dehors.diagnostics.map((d) => d.message).join('\n')).toMatch(/sort du projet/);
  });
});

describe('une API qui répond 429 et une source à clé secrète', () => {
  it('attend ce que l’API demande, une fois, puis lit la réponse', async () => {
    vi.useFakeTimers();
    const fetch = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'retry-after': '2' } }))
      .mockResolvedValueOnce(Response.json({ ok: 1 }));
    const lecture = lireApiExterne(Error, 'https://exemple.test');
    await vi.advanceTimersByTimeAsync(2000);
    expect(await lecture).toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('envoie la clé de la source dans son en-tête, lue dans l’environnement', async () => {
    const source = programme(
      'serveur "s" :',
      '>donnee serie :',
      '>>resume : texte',
      '>route "series" :',
      '>>tout le monde peut lire serie',
      '>tous les jours a 4 h :',
      '>>envoyer requete vers "translate" de la source "deepl" avec text = ["Hello"] et target_lang = "FR" dans traduite',
      '>>calcul premiere = premier de traduite.translations',
      '>>creer serie avec resume = premiere.text',
      '',
      'source "deepl" :',
      '>adresse "https://api-free.deepl.com/v2"',
      '>jeton secret depuis l\'environnement "DEEPL_CLE" dans l\'entete "Authorization"',
      '>donnee traduction :',
      '>>text : texte',
      '>route "translate" :',
      '>>seul admin peut creer traduction',
      '',
      'page "accueil" :',
      '>titre "a"',
    );
    expect(erreurs(source)).toEqual([]);
    const { application } = compiler(source);
    expect(genererProjetServeur(application!.serveurs[0], { nom: 's', source: 's.humalis' }).get('.env.exemple')).toContain('\nDEEPL_CLE=');
    vi.stubEnv('DEEPL_CLE', 'DeepL-Auth-Key essai');
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ translations: [{ text: 'Bonjour' }] }));
    const machine = new Machine({ adresse: () => 'http://localhost:5173', lireApiExterne, journal: () => undefined });
    await machine.charger(source);
    expect(machine.erreurs).toBe('');
    try {
      expect(await machine.serveur!.lancerTache(machine.serveur!.etat().taches[0])).toEqual({ ok: true });
      const [url, init] = fetch.mock.calls[0];
      expect(String(url)).toBe('https://api-free.deepl.com/v2/translate');
      expect(new Headers(init!.headers).get('authorization')).toBe('DeepL-Auth-Key essai');
      const r = await machine.traiter({ methode: 'GET', chemin: '/api/series', requete: new URLSearchParams(), entetes: {} });
      expect(JSON.parse(String(r.corps))).toMatchObject([{ resume: 'Bonjour' }]);
    } finally { machine.arreter(); }
  });
});

describe('une notification écrite hors du service des comptes', () => {
  const projet = programme(
    'serveur "comptes" :',
    '>roles lecteur',
    '',
    'serveur "catalogue" :',
    '>comptes du serveur "comptes"',
    '>donnee sortie :',
    '>>serie : texte',
    '>route "sorties" :',
    '>>connecte peut lire sortie',
    '>>seul admin peut creer sortie',
    '>>quand sortie est cree :',
    '>>>signaler "sortie" avec sortie',
    '',
    'serveur "bibliotheque" :',
    '>comptes du serveur "comptes"',
    '>donnee suivi par compte :',
    '>>serie : texte',
    '>route "suivis" :',
    '>>connecte peut lire suivi',
    '>>connecte peut creer suivi',
    '>quand le serveur "catalogue" signale "sortie" avec s :',
    '>>pour chaque suivi dans suivi ou serie est s.serie :',
    '>>>envoyer notification a suivi.compte avec titre "{s.serie}" et texte "Un nouvel épisode est sorti."',
    '',
    'page "accueil" :',
    '>titre "a"',
  );

  it('est acceptée vers le compte d’une fiche, et refusée vers des rôles', () => {
    expect(erreurs(projet)).toEqual([]);
    expect(erreurs(projet.replace('envoyer notification a suivi.compte', 'envoyer notification aux lecteur')).join('\n')).toMatch(/envoyer notification aux rôles/);
  });

  it('part par la boîte d’envoi vers le service des comptes, qui l’envoie aux appareils', () => {
    const { application, diagnostics } = compiler(projet);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const [comptes, catalogue, bibliotheque] = application!.serveurs;
    const codeBibliotheque = genererProjetServeur(bibliotheque, { nom: 'b', source: 'b.humalis' }).get('src/serveur.ts')!;
    expect(codeBibliotheque).toContain("message: 'humalis:notification'");
    expect(codeBibliotheque).toContain('vers: "comptes"');
    expect(codeBibliotheque).not.toContain('creerNotifications');
    const produitComptes = genererProjetServeur(comptes, { nom: 'c', source: 'c.humalis' });
    expect(produitComptes.get('src/serveur.ts')).toContain('"bibliotheque|humalis:notification": async (corps, id)');
    expect(produitComptes.get('src/serveur.ts')).toContain('notifications.aUnCompte(enTexte(corps.compte)');
    expect(produitComptes.get('.env.exemple')).toMatch(/HUMALIS_APNS_CLE=[\s\S]*HUMALIS_APNS_SUJET=[\s\S]*HUMALIS_FCM_COMPTE=/);
    expect(bibliotheque.projet!.joints).toContain('comptes');
    void catalogue;
  });
});

// Vérifications des notifications web de bout en bout (4 déc. 2026) : un serveur dont la seule écriture qui
// notifie est « quand alerte est cree : envoyer notification … "{alerte.texte}" » ne se construisait pas
// (« Cannot find name 'enTexte' ») : l'outil n'était importé qu'avec la logique ou les e-mails du serveur.
describe('une notification après une création, dans un serveur sans autre logique', () => {
  const source = programme(
    'serveur "alertes" :',
    '>donnee alerte :',
    '>>texte : texte',
    '>route "alertes" :',
    '>>connecte peut lire alerte',
    '>>seul admin peut creer alerte',
    '>>quand alerte est cree :',
    '>>>envoyer notification aux admin avec titre "Alerte" et texte "{alerte.texte}"',
    '',
    'page "accueil" :',
    '>titre "Alertes"',
  );

  it('le projet produit se construit (TypeScript strict)', () => {
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const dossier = dossierDEssai('humalis-serveur-notification-seule');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    const fichiers = genererProjetServeur(application!.serveurs[0], { nom: 'alertes', source: 'alertes.humalis' });
    expect(fichiers.get('src/serveur.ts')).toContain('enTexte(');
    for (const [chemin, contenu] of fichiers) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    let sortie = '';
    try {
      execFileSync('npx', ['tsc', '--noEmit'], { cwd: dossier, stdio: 'pipe', encoding: 'utf8' });
    } catch (erreur) {
      sortie = String((erreur as { stdout?: unknown }).stdout ?? erreur);
    }
    expect(sortie).toBe('');
  }, 240_000);
});

describe('HUMALIS_BASE', () => {
  it('refuse au démarrage une adresse de base, qui va dans DATABASE_URL', () => {
    const { application } = compiler(programme('serveur "s" :', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>tout le monde peut lire note', '', 'page "accueil" :', '>titre "a"'));
    const code = genererProjetServeur(application!.serveurs[0], { nom: 's', source: 's.humalis' }).get('src/index.ts') ?? '';
    const tout = [...genererProjetServeur(application!.serveurs[0], { nom: 's', source: 's.humalis' }).values()].join('\n');
    expect(code + tout).toContain('une adresse de base (postgres://, mysql://…) se met dans DATABASE_URL');
  });
});

describe('« par defaut "…" » : une valeur que le client peut changer', () => {
  const source = programme(
    'serveur "liens" :',
    '>donnee lien :',
    '>>adresse : texte',
    '>>sorte : texte parmi "manga", "anime" et "autre" par defaut "autre"',
    '>>suspect : booleen par defaut faux',
    '>route "liens" :',
    '>>tout le monde peut lire lien',
    '>>tout le monde peut creer lien',
    '>tous les jours a 4 h :',
    '>>creer lien avec adresse = "https://a.test"',
    '',
    'page "accueil" :',
    '>titre "a"',
  );

  it('est acceptée ; sa valeur doit convenir au type et à « parmi »', () => {
    expect(erreurs(source)).toEqual([]);
    expect(erreurs(source.replace('par defaut "autre"', 'par defaut "film"')).join('\n')).toMatch(/sa valeur de départ "film" ne respecte pas sa limite/);
    expect(erreurs(source.replace('par defaut faux', 'par defaut "non"')).join('\n')).toMatch(/cette valeur « par defaut » ne convient pas à son type/);
    expect(compiler(source.replace('par defaut faux', 'par defaut')).diagnostics[0].message).toMatch(/« par defaut » est suivi de la valeur/);
  });

  it('la machine prend la valeur quand le client ne l’envoie pas, et garde celle qu’il envoie', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173', journal: () => undefined });
    await machine.charger(source);
    expect(machine.erreurs).toBe('');
    try {
      const accueil = await machine.traiter({ methode: 'GET', chemin: '/api/liens', requete: new URLSearchParams(), entetes: {} });
      const csrf = ([] as string[]).concat(accueil.entetes['set-cookie'] ?? []).find((c) => c.startsWith('astratra_csrf='))!.split(';')[0];
      const creer = (corps: Record<string, unknown>) => machine.traiter({ methode: 'POST', chemin: '/api/liens', requete: new URLSearchParams(), entetes: { cookie: csrf, 'x-csrf-token': csrf.split('=')[1] }, corps });
      expect((await creer({ adresse: 'https://b.test' })).statut).toBe(201);
      expect((await creer({ adresse: 'https://c.test', sorte: 'manga', suspect: true })).statut).toBe(201);
      expect((await creer({ adresse: 'https://d.test', sorte: 'film' })).statut).toBe(400);
      expect(await machine.serveur!.lancerTache(machine.serveur!.etat().taches[0])).toEqual({ ok: true });
      const liste = JSON.parse(String((await machine.traiter({ methode: 'GET', chemin: '/api/liens', requete: new URLSearchParams(), entetes: {} })).corps));
      expect(liste).toMatchObject([
        { adresse: 'https://b.test', sorte: 'autre', suspect: false },
        { adresse: 'https://c.test', sorte: 'manga', suspect: true },
        { adresse: 'https://a.test', sorte: 'autre', suspect: false },
      ]);
    } finally { machine.arreter(); }
  });

  it('le serveur produit fait de même, et les fiches déjà écrites la reçoivent', () => {
    const { application } = compiler(source);
    const code = genererProjetServeur(application!.serveurs[0], { nom: 'l', source: 'l.humalis' }).get('src/serveur.ts')!;
    expect(code).toContain('parDefaut: { "sorte": "autre", "suspect": false }');
    expect(genererProjetServeur(application!.serveurs[0], { nom: 'l', source: 'l.humalis' }).get('src/demarrer.ts')).toContain("WHERE NOT data ? 'sorte'");
  });
});

describe('une tâche à qui il manque un réglage', () => {
  it('attend sa prochaine période au lieu de réessayer chaque minute', async () => {
    const { LOGIQUE } = await import('../src/cibles/serveur/logique.js');
    expect(LOGIQUE).toContain("erreur instanceof Error && erreur.message.includes('réglez « ')");
    expect(LOGIQUE).toContain('if (prise !== null && !reglage) await reclamer.rendre?.(tache.nom, prise)');
  });
});

describe('signaler une fiche trouvée par « premier de … »', () => {
  it('le service qui écoute reçoit la fiche et joue son corps', () => {
    const projet = programme(
      'serveur "comptes" :',
      '>roles lecteur',
      '',
      'serveur "catalogue" :',
      '>comptes du serveur "comptes"',
      '>donnee sortie :',
      '>>serie : texte',
      '>>numero : nombre',
      '>route "sorties" :',
      '>>connecte peut lire sortie',
      '>toutes les heures :',
      '>>creer sortie avec serie = "Frieren" et numero = 8',
      '>>calcul nouvelle = premier de sortie ou serie est "Frieren" et numero est 8',
      '>>signaler "sortie" avec nouvelle',
      '',
      'serveur "bibliotheque" :',
      '>comptes du serveur "comptes"',
      '>donnee rappel par compte :',
      '>>serie : texte',
      '>donnee alerte par compte :',
      '>>texte : texte',
      '>route "rappels" :',
      '>>connecte peut lire rappel',
      '>route "alertes" :',
      '>>connecte peut lire alerte',
      '>quand le serveur "catalogue" signale "sortie" avec sortie :',
      '>>pour chaque rappel dans rappel ou serie est sortie.serie :',
      '>>>creer alerte avec texte = "Épisode {sortie.numero}"',
      '',
      'page "accueil" :',
      '>titre "a"',
    );
    const { application, diagnostics } = compiler(projet);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const bibliotheque = application!.serveurs[2];
    expect(bibliotheque.projet!.receveurs[0]).toMatchObject({ donnee: 'sortie' });
    expect(bibliotheque.projet!.receveurs[0].corps).toHaveLength(1);
    expect(genererProjetServeur(bibliotheque, { nom: 'b', source: 'b.humalis' }).get('src/serveur.ts')).toMatch(/"catalogue\|sortie": async \(corps, id\) => \{[\s\S]*?for \(const [\s\S]*?s\.rappel\.lister[\s\S]*?s\.alerte\.creer/);
  });
});

describe('un message reçu qui crée une fiche avec un champ « au depart »', () => {
  it('le service produit se construit : la fonction qui complète la fiche est visible du message', () => {
    const projet = programme(
      'serveur "comptes" :',
      '>roles lecteur',
      '',
      'serveur "catalogue" :',
      '>comptes du serveur "comptes"',
      '>donnee sortie :',
      '>>serie : texte',
      '>route "sorties" :',
      '>>connecte peut lire sortie',
      '>toutes les heures :',
      '>>creer sortie avec serie = "Frieren"',
      '>>calcul nouvelle = premier de sortie ou serie est "Frieren"',
      '>>signaler "sortie" avec nouvelle',
      '',
      'serveur "bibliotheque" :',
      '>comptes du serveur "comptes"',
      '>donnee rappel par compte :',
      '>>serie : texte',
      '>donnee alerte par compte :',
      '>>texte : texte',
      '>>envoyee_le : date au depart aujourd\'hui',
      '>route "rappels" :',
      '>>connecte peut lire rappel',
      '>route "alertes" :',
      '>>connecte peut lire alerte',
      '>quand le serveur "catalogue" signale "sortie" avec sortie :',
      '>>pour chaque rappel dans rappel ou serie est sortie.serie :',
      '>>>creer alerte avec texte = "Nouveau : {sortie.serie}"',
      '>>>envoyer notification a rappel.compte avec titre "{sortie.serie}" et texte "Nouvel épisode"',
      '',
      'page "accueil" :',
      '>titre "a"',
    );
    const { application, diagnostics } = compiler(projet);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = dossierDEssai('humalis-serveur-recu-depart');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[2], { nom: 'bibliotheque', source: 'b.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    expect(() => execFileSync('npx', ['tsc', '--noEmit'], { cwd: dossier, stdio: 'pipe' })).not.toThrow();
  }, 240_000);
});
