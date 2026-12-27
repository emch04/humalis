/**
 * Les valeurs composées de « quand une erreur arrive » : fiches, listes, calculs, et la pile en liste (erreur.appels).
 * Une valeur envoyée ne vient que de erreur.…, d'une valeur écrite, de « identifiant unique » ou de « maintenant », à toute
 * profondeur et à travers les calculs. Le même refus tombe dans une page et dans un serveur, dès « verifier ».
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

const API = `    donnee note :
        titre : texte
    route "notes" :
        tout le monde peut lire note
`;
const PAGE = `page "accueil" :
    variable panier = "un panier"
    titre "Accueil"
`;
const decaler = (bloc: string, espaces: number) => bloc.trimEnd().split('\n').map((l) => (l ? ' '.repeat(espaces) + l : l)).join('\n') + '\n';
/** Le même bloc, dans l'application puis dans le serveur. */
const dansLaPage = (bloc: string) => `quand une erreur arrive :\n${decaler(bloc, 4)}serveur "api" :\n${API}${PAGE}`;
const dansLeServeur = (bloc: string) => `serveur "api" :\n    quand une erreur arrive :\n${decaler(bloc, 8)}${API}${PAGE}`;
const LIEUX = [['une page', dansLaPage], ['un serveur', dansLeServeur]] as const;
const erreursDe = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

const FORMAT_IMBRIQUE = `jeton secret depuis l'environnement "ERREURS_CLE" dans l'entete "X-Cle"
calcul pile = transformer erreur.appels avec (appel donne (fiche avec fichier appel.fichier et fonction appel.fonction et ligne appel.ligne et app appel.du_projet))
calcul exception = fiche avec type erreur.type et message erreur.message et pile pile
calcul evenement = fiche avec type "erreur" et id identifiant unique et horodatage erreur.date et niveau "erreur" et exception exception
calcul contexte = fiche avec environnement "production" et plateforme erreur.plateforme et version erreur.version
envoyer requete vers l'environnement "ERREURS_ADRESSE" avec version = 1 et sdk = (fiche avec nom "humalis" et version "1") et contexte = contexte et evenements = [evenement]
`;
const FORMAT_PILE_INVERSE = `jeton secret depuis l'environnement "ERREURS_CLE" dans le parametre "cle"
calcul appels = inverse de (transformer erreur.appels avec (appel donne (fiche avec filename appel.fichier et function appel.fonction et lineno appel.ligne et in_app appel.du_projet)))
calcul exception = fiche avec type erreur.type et value erreur.message et stacktrace (fiche avec frames appels)
envoyer requete vers l'environnement "ERREURS_ADRESSE" avec timestamp = erreur.date et platform = "javascript" et level = "error" et release = erreur.version et exception = (fiche avec values [exception])
`;
const envoi = (champs: string) => `envoyer requete vers "https://erreurs.exemple.fr/v1" avec ${champs}`;

describe('les valeurs composées sont lues', () => {
  it.each(LIEUX)('les deux formats du guide, dans %s', (_lieu, ecrire) => {
    expect(erreursDe(ecrire(FORMAT_IMBRIQUE))).toEqual([]);
    expect(erreursDe(ecrire(FORMAT_PILE_INVERSE))).toEqual([]);
  });

  it.each(LIEUX)('chaque valeur permise, dans %s', (_lieu, ecrire) => {
    for (const champs of [
      'a1 = 1 et a2 = -2.5 et a3 = vrai et a4 = faux et a5 = "texte"',
      'a1 = identifiant unique et a2 = maintenant',
      'a1 = [] et a2 = [1, "deux", [vrai]]',
      'a1 = erreur.type et a2 = erreur.date et a3 = erreur.plateforme et a4 = erreur.appels',
      'a1 = (fiche avec b (fiche avec c (fiche avec d erreur.message)))',
      'a1 = inverse de erreur.appels',
      'a1 = (transformer erreur.appels avec (appel donne appel.ligne))',
      'a1 = (transformer erreur.appels avec (appel donne appel))',
    ]) expect(erreursDe(ecrire(envoi(champs))), champs).toEqual([]);
    expect(erreursDe(ecrire(`calcul pile = erreur.appels\ncalcul retournee = inverse de pile\n${envoi('a1 = retournee')}`))).toEqual([]);
    expect(erreursDe(ecrire(`calcul cause = fiche avec type erreur.type\n${envoi('a1 = cause.type')}`))).toEqual([]);
  });

  it('le même bloc donne la même capture dans la page et dans le serveur', () => {
    const page = compiler(dansLaPage(FORMAT_IMBRIQUE)).application!;
    const serveur = compiler(dansLeServeur(FORMAT_IMBRIQUE)).application!;
    expect(page.formes!.erreurArrive!.capture).toEqual(serveur.serveurs[0]!.captureErreurs);
    expect(page.formes!.erreurArrive!.capture.calculs.map((c) => c.nom)).toEqual(['pile', 'exception', 'evenement', 'contexte']);
    // Le serveur du projet refait la requête des pages : même capture, calculs compris.
    expect(page.serveurs[0]!.relaisErreurs).toEqual(page.formes!.erreurArrive!.capture);
  });
});

describe('une valeur qui ne vient pas de l’erreur est refusée, à toute profondeur', () => {
  /** Des expressions qui liraient autre chose que l'erreur. */
  const INTERDITES = [
    'panier', 'panier.total', 'utilisateur.email', 'utilisateur', 'session', 'note.titre', 'note', 'requete.adresse',
    'aujourd\'hui', 'erreur', 'taille de panier', 'majuscules de erreur.message', 'erreur.message + "x"', 'en json de erreur.appels',
    '(si vrai alors 1 sinon 2)', '"total : {panier}"', '"{utilisateur.email}"',
    '(trier erreur.appels)', '(filtrer erreur.appels avec (x donne x.du_projet))',
  ];
  /** Où l'expression se cache. */
  const CACHETTES: [string, (e: string) => string][] = [
    ['au premier niveau', (e) => envoi(`a1 = ${e}`)],
    ['dans une fiche', (e) => envoi(`a1 = (fiche avec b1 ${e})`)],
    ['dans une fiche de fiche', (e) => envoi(`a1 = (fiche avec b1 (fiche avec c1 ${e}))`)],
    ['dans une liste', (e) => envoi(`a1 = [erreur.message, ${e}]`)],
    ['dans un calcul', (e) => `calcul k1 = ${e}\n${envoi('a1 = k1')}`],
    ['dans un calcul de calcul', (e) => `calcul k1 = fiche avec b1 ${e}\ncalcul k2 = [k1]\n${envoi('a1 = k2')}`],
    ['dans un calcul jamais envoyé', (e) => `calcul k1 = ${e}\n${envoi('a1 = erreur.message')}`],
    ['dans une transformation', (e) => envoi(`a1 = (transformer erreur.appels avec (appel donne (fiche avec b1 ${e})))`)],
    ['dans la liste transformée', (e) => envoi(`a1 = (transformer [${e}] avec (appel donne appel))`)],
    ['dans une liste inversée', (e) => envoi(`a1 = inverse de [${e}]`)],
  ];
  for (const [lieu, ecrire] of LIEUX) for (const [cachette, cacher] of CACHETTES) {
    it(`${cachette}, dans ${lieu}`, () => {
      const acceptees = INTERDITES.filter((e) => erreursDe(ecrire(cacher(e))).length === 0);
      expect(acceptees).toEqual([]);
    });
  }

  it.each(LIEUX)('un nom sensible est refusé à tous les niveaux, dans %s', (_lieu, ecrire) => {
    for (const nom of ['password', 'mot_de_passe', 'motDePasse', 'secret', 'cle_secrete', 'access_token', 'jeton', 'jeton_session', 'formulaire']) for (const bloc of [
      envoi(`${nom} = erreur.message`),
      envoi(`a1 = (fiche avec ${nom} erreur.message)`),
      envoi(`a1 = [(fiche avec b1 (fiche avec ${nom} "x"))]`),
      `calcul k1 = fiche avec ${nom} erreur.message\n${envoi('a1 = k1')}`,
      envoi(`a1 = (transformer erreur.appels avec (appel donne (fiche avec ${nom} appel.fichier)))`),
    ]) expect(erreursDe(ecrire(bloc)).join('\n'), bloc).toContain('ne peut pas être envoyé par une capture d\'erreur');
  });
});

describe('les fautes du bloc sont dites en clair', () => {
  const CAS: [string, string, string][] = [
    ['un champ d’erreur inconnu', envoi('a1 = erreur.titre'), 'la capture ne connaît pas « erreur.titre »'],
    ['un champ d’appel inconnu', envoi('a1 = (transformer erreur.appels avec (appel donne appel.colonne))'), '« colonne » n\'existe pas ici. Champs : fichier, fonction, ligne, du_projet'],
    ['un champ de calcul inconnu', `calcul k1 = fiche avec b1 1\n${envoi('a1 = k1.c1')}`, '« c1 » n\'existe pas ici. Champs : b1'],
    ['un champ sur un texte', `calcul k1 = erreur.message\n${envoi('a1 = k1.longueur')}`, 'n\'est pas une fiche'],
    ['transformer autre chose qu’une liste', envoi('a1 = (transformer erreur.message avec (x1 donne x1))'), '« transformer » attend une liste'],
    ['inverser autre chose qu’une liste', `calcul k1 = erreur.message\n${envoi('a1 = inverse de k1')}`, '« inverse de » attend une liste'],
    ['un champ envoyé deux fois', envoi('a1 = 1 et a1 = 2'), 'est envoyé deux fois'],
    ['un champ de fiche écrit deux fois', envoi('a1 = (fiche avec b1 1 et b1 2)'), 'est envoyé deux fois'],
    ['un calcul écrit deux fois', `calcul k1 = 1\ncalcul k1 = 2\n${envoi('a1 = k1')}`, 'le calcul « k1 » est déjà écrit'],
    ['un calcul nommé erreur', `calcul erreur = 1\n${envoi('a1 = erreur.message')}`, '« erreur » est déjà le nom'],
    ['un calcul lu avant d’être écrit', `calcul k1 = k2\ncalcul k2 = 1\n${envoi('a1 = k1')}`, '« k2 »'],
    ['un calcul qui se lit lui-même', `calcul k1 = [k1]\n${envoi('a1 = k1')}`, '« k1 »'],
    ['des calculs sans requête', 'calcul k1 = 1', 'au moins une requête'],
    ['le nom d’un appel hors de sa transformation', `calcul k1 = transformer erreur.appels avec (appel donne appel.ligne)\n${envoi('a1 = appel')}`, '« appel »'],
  ];
  for (const [lieu, ecrire] of LIEUX) it.each(CAS)(`%s, dans ${lieu}`, (_nom, bloc, message) => {
    const erreurs = erreursDe(ecrire(bloc));
    expect(erreurs.join('\n')).toContain(message);
    // Une faute, un message : ni doublon ni message en cascade.
    expect(erreurs).toHaveLength(1);
  });

  it('une action, une variable, une réponse attendue ou une adresse sans HTTPS sont refusées dans une page', () => {
    expect(erreursDe(dansLaPage(`variable k1 = 1\n${envoi('a1 = 1')}`)).join()).toContain('seules les requêtes HTTP et les lignes « calcul » sont disponibles');
    expect(erreursDe(dansLaPage(`afficher "Oups"\n${envoi('a1 = 1')}`)).join()).toContain('seules les requêtes HTTP et les lignes « calcul » sont disponibles');
    expect(erreursDe(dansLaPage(`${envoi('a1 = 1')} dans reponse`)).join()).toContain('la requête s’écrit sans « dans »');
    expect(erreursDe(dansLaPage(envoi('a1 = 1').replace('https:', 'http:'))).join()).toContain('adresse HTTPS complète');
    expect(erreursDe(dansLaPage('envoyer requete vers "notes" avec titre = erreur.message')).join()).toContain('adresse HTTPS complète');
    expect(erreursDe(dansLaPage(`${envoi('a1 = 1')} hors ligne`))).not.toEqual([]);
    expect(erreursDe(dansLaPage('envoyer requete vers "https://e.exemple.fr/{erreur.page}" avec a1 = 1'))).not.toEqual([]);
  });

  it('une valeur sans nom de champ est refusée', () => {
    expect(erreursDe(dansLaPage('envoyer requete vers "https://e.exemple.fr/x" avec erreur.message')).join()).toContain('chaque valeur envoyée porte un nom');
  });
});

describe('le code natif produit', () => {
  const DIRECT = FORMAT_IMBRIQUE.replace(/^jeton.*\n/, '').replace("l'environnement \"ERREURS_ADRESSE\"", '"https://erreurs.exemple.fr/v1"');
  const captures = (source: string) => {
    const application = compiler(source).application!;
    const options = { nom: 'Essai', source: 'essai.humalis' };
    const celui = (fichiers: Map<string, string>, repere: string) => [...fichiers.values()].find((x) => x.includes(repere))!;
    return {
      apple: celui(genererProjetApple(application, options).fichiers, 'enum CaptureErreurs'),
      android: celui(genererProjetAndroid(application, options).fichiers, 'object CaptureErreurs'),
      windows: genererProjetWindows(application, options).fichiers.get('Humalis/CaptureErreurs.cs')!,
    };
  };

  it('construit le corps imbriqué dans le langage de chaque cible', () => {
    const { apple, android, windows } = captures(dansLaPage(DIRECT));
    expect(apple).toContain('let calculPile: Any = transformer((rapport["appels"] ?? [Any]())) { unAppel in (["fichier": champ(unAppel, "fichier")');
    expect(android).toContain('val calculPile: Any? = transformer((rapport.optJSONArray("appels") ?: JSONArray())) { unAppel -> fiche("fichier" to champ(unAppel, "fichier")');
    expect(windows).toContain('object? calculPile = Transformer(rapport.appels, unAppel => new Dictionary<string, object?> { ["fichier"] = Champ(unAppel, "fichier")');
    expect(apple).toContain('private let plateforme = "bureau"\n#else\nprivate let plateforme = "ios"');
    expect(android).toContain('put("plateforme", "android")');
    expect(windows).toContain('Instant(), "bureau")');
    // La capture lit les noms des fichiers Humalis ; sans elle, ce code ne change pas.
    const lignes = (source: string) => genererProjetWindows(compiler(source).application!, { nom: 'Essai', source: 'essai.humalis' }).fichiers.get('Humalis/HumalisLignes.cs')!;
    expect(lignes(dansLaPage(DIRECT))).toContain('internal static string NomDe(');
    expect(lignes(PAGE)).toContain('private static string NomDe(');
  });

  it('l’instant et la pile d’un arrêt fatal sont gardés au moment de l’erreur, pas à l’envoi', () => {
    const { apple, android } = captures(dansLaPage(DIRECT));
    expect(apple.slice(apple.indexOf('private func exceptionFatale'), apple.indexOf('enum HumalisLignes'))).toMatch(/"appels": appelsDe\([\s\S]*"date": instant\(Date\(\)\)/);
    // Une exception finit par un signal, qui ne doit pas remplacer son rapport ; sur Mac, AppKit remplace le gestionnaire au lancement.
    expect(apple).toContain('if !exceptionEcrite, let cheminSignal');
    expect(apple).toMatch(/#if os\(macOS\)[^#]*DispatchQueue\.main\.async \{ NSSetUncaughtExceptionHandler\(exceptionFatale\) \}/);
    // Un signal n'alloue rien : l'instant s'y écrit chiffre par chiffre.
    expect(apple.slice(apple.indexOf('private func signalFatal'), apple.indexOf('private func nettoyer'))).toContain('ecrireNombre(fd, time(nil))');
    expect(android.slice(android.indexOf('fun garder(exception: Throwable)'), android.indexOf('val ancien = Thread.getDefaultUncaughtExceptionHandler()'))).toMatch(/put\("date", instant\(\)\)[\s\S]*put\("appels", appelsDe\(exception\)\)/);
    expect(android).toMatch(/setDefaultUncaughtExceptionHandler \{ fil, exception ->\s+garder\(exception\)/);
    // Une action qui échoue sans fermer l'application est signalée aussi.
    expect(android).toContain('ErreursRattrapees.signaler = { garder(it); envoi.execute { toutEnvoyer() } }');
  });

  it('une capture plate n’écrit aucune des fonctions de valeurs', () => {
    const { apple, android, windows } = captures(dansLaPage(envoi('message = erreur.message')));
    expect(apple).not.toMatch(/func (champ|transformer|inverse|borner)\(/);
    expect(android).not.toMatch(/fun (liste|champ|transformer|inverse|borner)\(/);
    expect(windows).not.toMatch(/ (Champ|Transformer|Inverse|Borner)\(/);
  });

  it('au relais, une application native n’écrit ni la clé, ni l’adresse, ni la forme du corps', () => {
    for (const code of Object.values(captures(dansLaPage(FORMAT_IMBRIQUE)))) {
      expect(code).not.toMatch(/ERREURS_|X-Cle|horodatage|environnement"/);
      expect(code).toMatch(/[bB]orner\(/);
    }
  });

  it('un texte écrit ne devient jamais du code : guillemets, accolades, gabarits', () => {
    const texte = 'a\\(rapport) $rapport \\u2028';
    const { apple, android, windows } = captures(dansLaPage(envoi(`a1 = "${texte}"`)));
    expect(apple).toContain('a\\\\(rapport)');
    expect(android).toContain('\\$rapport');
    expect(windows).toContain('a\\\\(rapport)');
  });
});
