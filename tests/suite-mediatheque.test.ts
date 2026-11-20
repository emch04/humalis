import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { imageDuSite, imageDuSiteJs } from '../src/cibles/commun/liens-et-champs.js';
import { programme } from './analyse/aide.js';
import { Machine } from '../src/machine/machine.js';

/**
 * La suite des manques relevés en finissant le front d'une vraie application (une bibliothèque de
 * mangas et de vidéos) : deux défauts et des prolongements de phrases déjà en place.
 */
const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
const options = { nom: 'essai', source: 'essai.humalis' };
const natif = (produit: { fichiers: Map<string, string>; diagnostics: { gravite: string; message: string }[] }) => {
  expect(produit.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return tout(produit.fichiers);
};
const web = (source: string) => {
  const a = compile(source);
  return {
    web: tout(genererProjetWeb(a, { ...options, adresse: 'https://essai.test' })),
    statique: tout(genererProjetStatique(a, options)),
    moteur: tout(genererProjetMoteur(a, options)),
    bureau: tout(genererProjetDesktop(a, options)),
  };
};
const cibles = (source: string) => {
  const a = compile(source);
  return {
    ...web(source),
    apple: natif(genererProjetApple(a, options)),
    android: natif(genererProjetAndroid(a, options)),
    windows: natif(genererProjetWindows(a, options)),
  };
};

describe('une image dont le chemin vient d’une variable ou des données part de la racine du site', () => {
  const source = programme(
    'page "accueil" :',
    '>titre "Accueil"',
    '',
    'page "fiche" avec parametre serie :',
    '>titre "Fiche"',
    '>variable couverture = "images/couvertures/tome-1.jpg"',
    '>variable affiche = "/images/affiches/frieren.jpg"',
    '>image couverture avec description "Couverture"',
    '>image affiche avec description "Affiche"',
  );

  it('le chemin est lu depuis la racine : « images/x.jpg » et « /images/x.jpg » sont le même fichier', () => {
    for (const racine of ['/', ''] as const) {
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const enJs = new Function(`${imageDuSiteJs('imageDuSite', racine)}\nreturn imageDuSite;`)() as (v: unknown) => unknown;
      const cas: [unknown, unknown][] = [
        ['images/x.jpg', `${racine}images/x.jpg`],
        ['./images/x.jpg', `${racine}images/x.jpg`],
        ['/images/x.jpg', `${racine}images/x.jpg`],
        ['https://exemple.fr/x.jpg', 'https://exemple.fr/x.jpg'],
        ['http://exemple.fr/x.jpg', 'http://exemple.fr/x.jpg'],
        ['data:image/png;base64,AAAA', 'data:image/png;base64,AAAA'],
        ['blob:https://essai.test/1', 'blob:https://essai.test/1'],
        ['//ailleurs.fr/x.jpg', '//ailleurs.fr/x.jpg'],
        ['  images/x.jpg\n', `${racine}images/x.jpg`],
        ['javascript:alert(1)', undefined],
        ['  JaVaScRiPt:alert(1)', undefined],
        ['', ''],
        [null, undefined],
        [undefined, undefined],
      ];
      for (const [valeur, attendu] of cas) {
        expect(enJs(valeur), `${racine} ${String(valeur)}`).toEqual(attendu);
        expect(imageDuSite(valeur, racine), `${racine} ${String(valeur)}`).toEqual(attendu);
      }
    }
  });

  it('sur le web et le bureau, l’image passe par imageDuSite()', () => {
    const c = web(source);
    for (const code of [c.web, c.bureau]) {
      expect(code).toContain('<img src={imageDuSite(couverture)} alt="Couverture"');
      expect(code).toContain('<img src={imageDuSite(affiche)} alt="Affiche"');
      expect(code).toMatch(/import \{[^}]*\bimageDuSite\b[^}]*\} from '\.\.\/humalis\/outils';/);
      expect(code).toContain('export function imageDuSite(valeur: unknown)');
    }
  });

  it('sur le moteur (et donc « humalis lancer »), le HTML de départ et la mise à jour partent de la racine', () => {
    const c = web(source);
    expect(c.moteur).toContain("attribut(r[0], 'src', () => imageDuSite(couverture.v));");
    expect(c.moteur).toContain("attribut(r[1], 'src', () => imageDuSite(affiche.v));");
    expect(c.moteur).toContain('<img src="/images/couvertures/tome-1.jpg" alt="Couverture"');
    expect(c.moteur).toContain('<img src="/images/affiches/frieren.jpg" alt="Affiche"');
    expect(c.moteur).toMatch(/import \{[^}]*\bimageDuSite\b[^}]*\} from '\.\.\/humalis\/outils\.js';/);
    expect(c.moteur).toContain('function imageDuSite(valeur)');
  });

  it('sur le site statique, toutes les pages sont à la racine : le chemin s’écrit depuis elle, sans « / »', () => {
    const c = web(source);
    expect(c.statique).toContain("'src': imageDuSite(couverture)");
    expect(c.statique).toContain('<img src="images/couvertures/tome-1.jpg" alt="Couverture"');
    expect(c.statique).toContain('<img src="images/affiches/frieren.jpg" alt="Affiche"');
    expect(c.statique).toContain('function imageDuSite(valeur)');
  });

  it('les données de départ gardent le « / » du début', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173', ressources: { texte: () => undefined, octets: () => undefined, liste: () => undefined } });
    const resultat = await machine.charger(
      programme(
        'serveur "catalogue" :',
        '>donnee serie :',
        '>>titre : texte',
        '>>affiche : texte',
        '>route "series" :',
        '>>tout le monde peut lire serie',
        '>donnees de depart pour serie :',
        '>>titre "Frieren", affiche "/images/frieren.jpg"',
        '',
        'page "accueil" :',
        '>titre "Accueil"',
        '>variable series = []',
        '>pour chaque s dans series :',
        '>>image s.affiche avec description s.titre',
        '>quand la page se charge :',
        '>>envoyer requete vers "series" dans series',
      ),
    );
    expect(resultat.ok).toBe(true);
    const reponse = await machine.traiter({ methode: 'GET', chemin: '/api/series', requete: new URLSearchParams(), entetes: {} });
    const corps = typeof reponse.corps === 'string' ? reponse.corps : Buffer.from(reponse.corps as Uint8Array).toString();
    expect(JSON.parse(corps)[0].affiche).toBe('/images/frieren.jpg');
  });
});

describe('« dont » : « minuscules de » de part et d’autre d’un « ou », avec ou sans parenthèses', () => {
  const avec = (filtre: string) =>
    programme(
      'page "accueil" :',
      '>titre "Recherche"',
      '>variable q = ""',
      '>variable series = [fiche avec titre "Frieren" et titre_japonais "フリーレン"]',
      '>variable trouvees = []',
      `>calcul r = ${filtre}`,
      '>champ "Mot" avec valeur q',
      '>pour chaque s dans r :',
      '>>texte s.titre',
      '>bouton "Chercher"',
      '>quand l\'utilisateur clique sur "Chercher" :',
      `>>changer trouvees par ${filtre}`,
    );
  const minuscules = { type: 'operationTexte', operation: 'minuscules' };
  const formes: [string, unknown][] = [
    ['series dont (minuscules de titre) contient q ou titre_japonais contient q', { operateur: 'ou', gauche: { gauche: minuscules, operateur: 'contient' }, droite: { gauche: { type: 'variable', nom: 'titre_japonais' }, operateur: 'contient' } }],
    ['series dont minuscules de titre contient q ou titre_japonais contient q', { operateur: 'ou', gauche: { gauche: minuscules }, droite: { gauche: { nom: 'titre_japonais' } } }],
    ['series dont titre_japonais contient q ou minuscules de titre contient q', { operateur: 'ou', gauche: { gauche: { nom: 'titre_japonais' } }, droite: { gauche: minuscules, operateur: 'contient' } }],
    ['series dont titre_japonais contient q ou (minuscules de titre) contient q', { operateur: 'ou', droite: { gauche: minuscules, operateur: 'contient' } }],
    ['series dont (minuscules de titre) contient q ou (minuscules de titre_japonais) contient q', { operateur: 'ou', gauche: { gauche: minuscules }, droite: { gauche: { ...minuscules, valeur: { nom: 'titre_japonais' } } } }],
    ['series dont titre contient q et minuscules de titre_japonais commence par q', { operateur: 'et', droite: { gauche: minuscules, operateur: 'commencePar' } }],
    ['series dont (titre contient q ou titre_japonais contient q)', { operateur: 'ou', gauche: { gauche: { nom: 'titre' } }, droite: { gauche: { nom: 'titre_japonais' } } }],
    ['series dont (minuscules de titre contient q ou titre_japonais contient q) et titre est different de ""', { operateur: 'et', gauche: { operateur: 'ou', gauche: { gauche: minuscules } } }],
    // « non » devant une valeur calculée : la comparaison entière est niée.
    ['series dont non minuscules de titre contient q', { gauche: minuscules, operateur: 'contient', negation: true }],
    ['series dont non (minuscules de titre) contient q', { gauche: minuscules, operateur: 'contient', negation: true }],
    ['series dont titre_japonais contient q et non minuscules de titre contient q', { operateur: 'et', droite: { gauche: minuscules, operateur: 'contient', negation: true } }],
  ];

  it('est accepté, et lu comme écrit', () => {
    for (const [filtre, test] of formes) {
      const { application, diagnostics } = compiler(avec(filtre));
      expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`), filtre).toEqual([]);
      const calcul = application!.ecrans[0]!.calculs.find((c) => c.nom === 'r');
      expect(calcul?.valeur, filtre).toMatchObject({ type: 'filtre', test });
    }
  });

  it('chaque cible le produit', () => {
    const c = cibles(avec(formes[0]![0]));
    expect(c.web).toContain(".filter((element) => ((element.titre.toLocaleLowerCase('fr')?.includes(q) ?? false) || (element.titreJaponais?.includes(q) ?? false)))");
    expect(c.statique).toContain(".filter((element) => ((element.titre.toLocaleLowerCase('fr')?.includes(q) ?? false) || (element.titreJaponais?.includes(q) ?? false)))");
    expect(c.moteur).toContain(".filter((element) => ((element.titre.toLocaleLowerCase('fr')?.includes(q.v) ?? false) || (element.titreJaponais?.includes(q.v) ?? false)))");
    expect(c.apple).toContain('$0.titre.lowercased(with: Locale(identifier: "fr_FR")).contains(q)) || (q.isEmpty || $0.titreJaponais.contains(q))');
    expect(c.android).toContain('contient(minuscules(champ(element, "titre")), q) || contient(champ(element, "titreJaponais"), q)');
    expect(c.windows).toContain('(V.Contient(V.Minuscules(V.Champ(hE1, "titre")), q.Lire())) || (V.Contient(V.Champ(hE1, "titreJaponais"), q.Lire()))');
  });

  it('« si non actif » et « si non actif et … » restent une valeur niée', () => {
    const { application, diagnostics } = compiler(
      programme('page "accueil" :', '>titre "A"', '>variable actif = faux', '>variable prix = 1', '>si non actif et prix est egal a 1 :', '>>texte "a"'),
    );
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const trouver = (n: unknown): unknown => {
      if (!n || typeof n !== 'object') return undefined;
      const o = n as Record<string, unknown>;
      if (o.type === 'condition') return o.test;
      for (const v of Object.values(o)) { const r = trouver(v); if (r) return r; }
      return undefined;
    };
    expect(trouver(application!.ecrans[0])).toMatchObject({ operateur: 'et', gauche: { gauche: { nom: 'actif' }, operateur: 'faux' }, droite: { gauche: { nom: 'prix' }, operateur: 'egal' } });
  });

  it('« et » sans comparaison derrière reste à la fiche qui l’entoure', () => {
    const { application, diagnostics } = compiler(
      programme('page "accueil" :', '>titre "A"', '>variable l = [fiche avec actif vrai]', '>variable f = fiche avec m (l dont actif est vrai) et prix 3', '>texte "{f.prix}"'),
    );
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(application!.ecrans[0]!.etat.find((e) => e.nom === 'f')?.initiale).toMatchObject({ type: 'fiche', champs: [{ nom: 'm' }, { nom: 'prix' }] });
  });

  it('les parenthèses regroupent aussi les comparaisons d’un « si »', () => {
    const a = compile(programme('page "accueil" :', '>titre "A"', '>variable mode = "x"', '>variable sorte = "y"', '>variable nb = 1', '>si mode est different de "x" et (sorte est egal a "y" ou nb est egal a 2) :', '>>texte "ok"'));
    expect(JSON.stringify(a.ecrans[0]!.vue)).toMatch(/"operateur":"et".*"operateur":"ou"/);
  });

  it('une parenthèse autour d’une liste filtrée reste une valeur', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "A"', '>variable l = [fiche avec actif vrai]', '>si (l dont actif est vrai) est vide :', '>>texte "Rien"'))).toEqual([]);
  });
});

describe('« si theme est clair » et « si theme est automatique »', () => {
  const source = programme(
    'theme :',
    '>mode automatique',
    '',
    'page "reglages" :',
    '>titre "Réglages"',
    '>bouton "Clair"',
    '>bouton "Automatique"',
    '>quand l\'utilisateur clique sur "Clair" :',
    '>>changer theme par clair',
    '>quand l\'utilisateur clique sur "Automatique" :',
    '>>changer theme par automatique',
    '>si theme est automatique :',
    '>>texte "Le thème suit celui de l’appareil."',
    '>si theme n\'est pas automatique :',
    '>>texte "Thème choisi."',
    '>si theme est clair :',
    '>>texte "Mode clair"',
  );

  it('passe dans la RI', () => {
    const vue = JSON.stringify(compile(source).ecrans[0]!.vue);
    expect(vue).toContain('"gauche":{"type":"themeAutomatique"},"operateur":"vrai"');
    expect(vue).toContain('"gauche":{"type":"themeAutomatique"},"operateur":"faux"');
    expect(vue).toContain('"gauche":{"type":"themeSombre"},"operateur":"faux"');
  });

  it('suit le choix sur chaque cible : automatique tant que le thème suit celui du système', () => {
    const c = cibles(source);
    for (const code of [c.web, c.bureau]) {
      expect(code).toContain('const themeAutomatique = useThemeAutomatique();');
      expect(code).toContain('export function useThemeAutomatique(): boolean {');
      expect(code).toContain('return !document.documentElement.dataset.theme;');
    }
    expect(c.statique).toContain('themeAutomatique()');
    expect(c.statique).toContain('const themeAutomatique = () => !document.documentElement.dataset.theme;');
    expect(c.moteur).toContain('themeAutomatique()');
    expect(c.moteur).toContain('const themeAutomatique = () => !themeChoisi.v;');
    expect(c.apple).toContain('(Apparence.commun.mode == .automatique)');
    expect(c.android).toContain('Apparence.automatique()');
    expect(c.android).toContain('fun automatique(): Boolean = mode != "clair" && mode != "sombre"');
    expect(c.windows).toContain('Apparence.Automatique');
    expect(c.windows).toContain('public static bool Automatique => Mode.Lire() as string is not ("sombre" or "clair");');
  });

  it('un autre mot est refusé clairement', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "A"', '>si theme est bleu :', '>>texte "x"')).join('\n')).toContain('bleu');
  });
});

describe('« avec style "nuit" si nuit » sur un bloc', () => {
  const source = programme(
    'style "livre" :',
    '>fond blanc',
    '',
    'style "nuit" :',
    '>fond noir',
    '',
    'page "lecteur" :',
    '>titre "Lecteur"',
    '>variable nuit = faux',
    '>ligne avec style "livre" et style "nuit" si nuit :',
    '>>texte "Page 112"',
    '>bouton "Nuit"',
    '>quand l\'utilisateur clique sur "Nuit" :',
    '>>changer nuit par non nuit',
  );

  it('passe dans la RI avec sa condition', () => {
    const ligne = compile(source).ecrans[0]!.vue.find((n) => n.type === 'bloc');
    expect(ligne).toMatchObject({ genre: 'ligne', classes: ['livre'], classesSi: [{ classes: ['nuit'], si: {} }] });
  });

  it('suit sa condition sur le web, le bureau, le statique et le moteur', () => {
    const c = web(source);
    for (const code of [c.web, c.bureau]) expect(code).toContain('<div className={`humalis-ligne livre${nuit ? \' nuit\' : \'\'}`}>');
    expect(c.statique).toContain("class: 'humalis-ligne livre' + ((nuit) ? ' nuit' : '')");
    expect(c.statique).toContain('class="humalis-ligne livre"');
    expect(c.moteur).toMatch(/attribut\(r\[\d\], 'class', \(\) => 'humalis-ligne livre' \+ \(\(nuit\.v\) \? ' nuit' : ''\)\)/);
  });

  it('vaut aussi pour un bloc, une colonne, une grille et une section, avec ou sans contenu', () => {
    for (const genre of ['bloc', 'colonne', 'grille', 'section']) {
      const code = web(programme('style "nuit" :', '>fond noir', '', 'page "lecteur" :', '>titre "Lecteur"', '>variable nuit = vrai', `>${genre} avec style "nuit" si nuit :`, '>>texte "Page"')).statique;
      expect(code, genre).toContain(`class: 'humalis-${genre}' + ((nuit) ? ' nuit' : '')`);
      expect(code, genre).toContain(`class="humalis-${genre} nuit"`);
    }
    // Sans deux-points : une forme seulement visuelle.
    expect(web(programme('style "nuit" :', '>fond noir', '', 'page "lecteur" :', '>titre "Lecteur"', '>variable nuit = vrai', '>bloc avec style "nuit" si nuit')).statique).toContain("class: 'humalis-bloc' + ((nuit) ? ' nuit' : '')");
  });

  it('Apple le produit ; Android et Windows le refusent clairement, avec la ligne', () => {
    const a = compile(source);
    expect(genererProjetApple(a, options).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const produit of [genererProjetAndroid(a, options), genererProjetWindows(a, options)]) {
      expect(produit.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`).join('\n')).toContain('10 : « avec style "nuit" si … »');
    }
  });

  it('vérifie la condition, et refuse les blocs qui s’ouvrent ou se replient', () => {
    expect(erreurs(programme('page "lecteur" :', '>titre "Lecteur"', '>ligne avec style "nuit" si inconnue :', '>>texte "a"')).join('\n')).toContain('inconnue');
    expect(erreurs(programme('page "lecteur" :', '>titre "Lecteur"', '>variable nuit = faux', '>onglets avec style "nuit" si nuit :', '>>onglet "A" :', '>>>texte "a"'))).toEqual([
      '4 : « avec style "nuit" si … » se règle sur un bloc, une ligne, une colonne, une grille ou une section, pas sur des onglets : posez-le sur un bloc à l\'intérieur.',
    ]);
  });
});

describe('« progression lus avec maximum serie.tomes » : un maximum qui vient d’une valeur', () => {
  const source = programme(
    'page "fiche" :',
    '>titre "Fiche"',
    '>variable serie = fiche avec titre "Frieren" et tomes 13',
    '>variable lus = 4',
    '>variable total = 13',
    '>progression lus avec maximum serie.tomes',
    '>progression lus avec maximum total et pourcentage',
    '>progression lus avec maximum total * 2',
    '>progression lus avec maximum 20',
  );

  it('passe dans la RI : un nombre écrit reste un nombre, le reste devient une valeur', () => {
    const barres = compile(source).ecrans[0]!.vue.filter((n) => n.type === 'widget' && n.genre === 'progression');
    expect(barres[0]).toMatchObject({ maximumValeur: { type: 'champDonnee', champ: 'tomes' } });
    expect(barres[1]).toMatchObject({ maximumValeur: { type: 'variable', nom: 'total' } });
    expect(barres[2]).toMatchObject({ maximumValeur: { type: 'calcul' } });
    expect(barres[3]).toMatchObject({ maximum: 20 });
    expect(barres[3]).not.toHaveProperty('maximumValeur');
  });

  it('suit la valeur sur chaque cible', () => {
    const c = cibles(source);
    for (const code of [c.web, c.bureau]) {
      expect(code).toContain('<progress className="humalis-progression" value={serie.tomes > 0 ? lus : 0} max={serie.tomes}');
      expect(code).toContain('{total > 0 ? Math.round((lus / total) * 100) : 0} %');
      expect(code).toContain('max={20}');
    }
    expect(c.statique).toContain("creer('progress', { class: 'humalis-progression', max: String(serie.tomes), value: String(serie.tomes > 0 ? lus : 0) }");
    expect(c.statique).toContain('<progress class="humalis-progression" max="13" value="4"');
    expect(c.moteur).toMatch(/attribut\(r\[\d+\], 'max', \(\) => String\(serie\.v\.tomes\)\)/);
    expect(c.moteur).toContain('<progress class="humalis-progression" max="13" value="4"');
    expect(c.apple).toMatch(/ProgressionHumalis\(valeur: [^\n]*, maximum: [^\n]*tomes[^\n]*, description:/);
    expect(c.apple).toContain('private var total: Double { maximum > 0 ? maximum : 1 }');
    expect(c.android).toMatch(/LinearProgressIndicator\(progress = \{ val m = [^\n]*tomes[^\n]*; \(if \(m > 0\) [^\n]* \/ m else 0\.0\)\.toFloat\(\)\.coerceIn\(0f, 1f\) \}/);
    expect(c.windows).toMatch(/UI\.Progression\(\(\) => [^\n]*, \(\) => [^\n]*tomes[^\n]*\)/);
    expect(c.windows).toContain('public static FrameworkElement Progression(Func<double> valeur, Func<double> maximum)');
  });

  it('refuse un texte, et une valeur ailleurs que sur une progression', () => {
    expect(erreurs(programme('page "fiche" :', '>titre "Fiche"', '>variable lus = 4', '>variable nom = "dix"', '>progression lus avec maximum nom'))).toEqual([
      '5 : le maximum d\'une progression est un nombre : « nom » est un texte.',
    ]);
    expect(erreurs(programme('page "fiche" :', '>titre "Fiche"', '>variable note = 4', '>variable plafond = 5', '>etoiles note avec maximum plafond'))).toEqual([
      '5 : « maximum » prend ici un nombre écrit (maximum 10) : seule une progression lit son maximum dans une valeur.',
    ]);
  });
});

describe('« bouton "Acheter" vers "https://…" » : le bouton ouvre le site', () => {
  const source = programme('page "fiche" :', '>titre "Fiche"', '>bouton "Acheter le tome 1" vers "https://exemple.fr/frieren/tome-1"');

  it('passe dans la RI : un clic qui ouvre l’adresse dans un nouvel onglet', () => {
    const page = compile(source).ecrans[0]!;
    expect(page.gestionnaires).toMatchObject([{ declencheur: 'clic', cibles: ['bouton_acheter_le_tome_1'], actions: [{ type: 'navigation', ecran: { type: 'texte', parties: [{ texte: 'https://exemple.fr/frieren/tome-1' }] }, nouvelOnglet: true }] }]);
  });

  it('ouvre un nouvel onglet sur le web, le navigateur par défaut sur les apps', () => {
    const c = cibles(source);
    for (const code of [c.web, c.bureau]) {
      expect(code).toContain("ouvrirExterne('https://exemple.fr/frieren/tome-1', true);");
      expect(code).toContain("if (nouvelOnglet) window.open(adresse, '_blank', 'noopener,noreferrer');");
    }
    // Le bureau envoie la nouvelle fenêtre au navigateur par défaut.
    expect(c.bureau).toContain('if (adresseExterne(url)) void shell.openExternal(url);');
    expect(c.statique).toContain("window.open('https://exemple.fr/frieren/tome-1', '_blank', 'noopener,noreferrer');");
    expect(c.moteur).toContain("window.open('https://exemple.fr/frieren/tome-1', '_blank', 'noopener,noreferrer');");
    expect(c.apple).toContain('ouvrirExterne("https://exemple.fr/frieren/tome-1")');
    expect(c.android).toContain('ouvrirExterne("https://exemple.fr/frieren/tome-1")');
    expect(c.windows).toContain('Routeur.AllerAdresse("https://exemple.fr/frieren/tome-1")');
  });

  it('une adresse avec des {…} lit les variables de la page, encodées', () => {
    const c = cibles(programme('page "fiche" :', '>titre "Fiche"', '>variable serie = "Frieren & co"', '>bouton "Acheter" vers "https://exemple.fr/recherche?q={serie}"'));
    expect(c.web).toContain("ouvrirExterne(String(`https://exemple.fr/recherche?q=${encodeURIComponent(String(serie ?? ''))}`), true);");
    expect(c.statique).toContain("{ const vers = adresseDe(`https://exemple.fr/recherche?q=${serie}`); if (vers) window.open(vers, '_blank', 'noopener,noreferrer'); }");
    expect(c.moteur).toContain("window.open(String(`https://exemple.fr/recherche?q=${encodeURIComponent(`${serie.v}`)}`), '_blank', 'noopener,noreferrer');");
    for (const code of [c.web, c.statique, c.moteur, c.apple, c.android, c.windows]) expect(code).not.toContain('q={serie}');
  });

  it('seulement https://', () => {
    expect(erreurs(programme('page "fiche" :', '>titre "Fiche"', '>bouton "Écrire" vers "mailto:contact@exemple.fr"'))).toEqual([
      '3 : un bouton ouvre seulement une adresse https:// (ici « mailto:contact@exemple.fr ») : pour un courriel, un téléphone ou une adresse http, écrivez un lien : lien "…" vers "…".',
    ]);
    expect(erreurs(programme('page "fiche" :', '>titre "Fiche"', '>bouton "Voir" vers "http://exemple.fr"'))).toHaveLength(1);
    expect(erreurs(programme('page "fiche" :', '>titre "Fiche"', '>variable adresse = "https://exemple.fr"', '>bouton "Voir" vers "{adresse}"'))).toHaveLength(1);
  });
});
