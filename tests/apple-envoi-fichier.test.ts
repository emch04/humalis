import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

/**
 * « envoyer fichier f vers "tomes" avec … » vers le serveur du projet, sur la cible Apple : le même envoi que le web,
 * le moteur et le bureau (formulaire multipart, champs, session, progression, fiche créée).
 */
const SERVICE = `serveur "medias" :
    donnee tome par compte :
        serie : texte de 1 a 120 caracteres
        numero : nombre entier au moins 0
        fichier : fichier accepte ".cbz", ".cbr", ".pdf", ".epub" avec maximum 500 Mo
    route "tomes" :
        connecte peut lire tome
        connecte peut creer tome
        connecte peut supprimer tome
`;

/** La page d'import, avec la phrase telle qu'une vraie application l'écrit (les champs viennent de la page). */
const IMPORT = `${SERVICE}
page "import" :
    variable tome_choisi = rien
    variable envoi = 0
    variable dernier_tome = rien
    titre "Ajouter un tome"
    fichier "Choisir un tome" dans tome_choisi accepte ".cbz", ".cbr", ".epub", ".pdf" avec maximum 500 Mo
    champ "Série" avec obligatoire
    champ nombre "Tome" avec minimum 0 et maximum 999
    bouton "Envoyer le tome"
    si dernier_tome est pas rien :
        texte "{dernier_tome.serie} : {dernier_tome.fichier.nom}"
    quand l'utilisateur clique sur "Envoyer le tome" :
        envoyer fichier tome_choisi vers "tomes" avec serie = champ "Série" et numero = champ "Tome" suivi dans envoi et fichier dans dernier_tome
`;

/** Des valeurs écrites, et l'envoi dans « essayer ». */
const ESSAI = `${SERVICE}
page "import" :
    variable choisi = rien
    variable envoi = 0
    variable tome = rien
    titre "Importer"
    fichier "Choisir" dans choisi accepte ".cbz"
    bouton "Envoyer"
    quand l'utilisateur clique sur "Envoyer" :
        essayer :
            envoyer fichier choisi vers "tomes" avec serie = "Frieren" et numero = 1 suivi dans envoi et fichier dans tome
        si erreur :
            afficher erreur raison
`;

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return application!;
};
const options = { nom: 'essai', source: 'essai.humalis', serveur: 'http://localhost:8080' };
const apple = (source: string) => {
  const produit = genererProjetApple(compile(source), options);
  return { erreurs: produit.diagnostics.filter((d) => d.gravite === 'erreur'), fichiers: produit.fichiers, tout: [...produit.fichiers.values()].join('\n') };
};

describe('Apple : envoyer un fichier au serveur du projet', () => {
  it('une vraie page d’import compile pour Apple, sans refus', () => {
    expect(apple(IMPORT).erreurs).toEqual([]);
  });

  it('Android et Windows refusent toujours, avec la ligne', () => {
    const a = compile(IMPORT);
    for (const produit of [genererProjetAndroid(a, options), genererProjetWindows(a, options)]) {
      const refus = produit.diagnostics.filter((d) => d.gravite === 'erreur');
      expect(refus).toHaveLength(1);
      expect(refus[0]).toMatchObject({ ligne: 23 });
      expect(refus[0]!.message).toContain('envoyer fichier tome_choisi vers "tomes"');
    }
  });

  it('l’appel part vers la route du projet, avec les champs, la progression et la fiche créée', () => {
    const { tout } = apple(IMPORT);
    const appel = tout.split('\n').find((l) => l.includes('Serveur.commun.televerserOuEchouer('));
    expect(appel).toBeDefined();
    expect(appel).toContain('televerserOuEchouer(tomeChoisi, vers: "/api/tomes"');
    expect(appel).toContain('source: nil, champ: "fichier"');
    expect(appel).toMatch(/champs: \["serie": ValeurHumalis\(.+\), "numero": ValeurHumalis\(.+\)\]/);
    expect(appel).toContain('progression: { envoi = $0 }');
    expect(appel).toMatch(/^\s*guard let reponse1 = await Serveur\.commun\.tenter\(\{ try await Serveur\.commun\.televerserOuEchouer\(/);
    expect(tout).toContain('dernierTome = reponse1');
  });

  it('la fiche reçue se lit en Swift valide : « dernier_tome.fichier.nom » ne chaîne « ?. » qu’une fois', () => {
    const { tout } = apple(IMPORT);
    expect(tout).toContain('dernierTome?.fichier.nom');
    expect(tout).not.toContain('dernierTome?.fichier?.');
  });

  it('des valeurs écrites ; dans « essayer », un échec passe à « si erreur »', () => {
    const { erreurs, tout } = apple(ESSAI);
    expect(erreurs).toEqual([]);
    expect(tout).toContain('try await Serveur.commun.televerserOuEchouer(choisi, vers: "/api/tomes"');
    expect(tout).toContain('champs: ["serie": ValeurHumalis("Frieren"), "numero": ValeurHumalis(1)]');
  });

  it('un envoi vers une source garde sa forme, sans champs', () => {
    const source = `source "stockage" :
    adresse "https://stockage.exemple.com"

page "accueil" :
    variable photo = rien
    titre "Photo"
    fichier "Choisir une photo" dans photo accepte images
    bouton "Envoyer"
    quand l'utilisateur clique sur "Envoyer" :
        envoyer fichier photo vers "/envois" de la source "stockage"
`;
    const { erreurs, tout } = apple(source);
    expect(erreurs).toEqual([]);
    expect(tout).toContain('Serveur.commun.televerserOuEchouer(photo, vers: "/envois", comme: ValeurHumalis.self, source: Sources.stockage, champ: "fichier")');
  });
});

describe('Apple : le formulaire produit (Serveur.televerser)', () => {
  const { tout } = apple(IMPORT);
  const fonction = tout.slice(tout.indexOf('func televerserOuEchouer'), tout.indexOf('SuiviEnvoi: NSObject'));

  it('reçoit les autres champs de la fiche', () => {
    expect(fonction).toContain('champs: [String: ValeurHumalis] = [:]');
    expect(tout).toMatch(/func televerserOuEchouer<T: Decodable>\([^)]*champs: \[String: ValeurHumalis\] = \[:\]/);
  });

  it('écrit les champs avant le fichier, un nombre pour une machine', () => {
    expect(fonction.indexOf('for (nom, valeur) in champs')).toBeGreaterThan(-1);
    expect(fonction.indexOf('for (nom, valeur) in champs')).toBeLessThan(fonction.indexOf('filename='));
    expect(tout).toContain('func texteDeChamp(_ valeur: ValeurHumalis) -> String?');
    expect(tout).toMatch(/case \.nombre\(let v\): return parametreDe\(v as Double\?\)/);
    expect(tout).toMatch(/case \.booleen\(let v\): return v \? "true" : "false"/);
  });

  it('écrit le corps sur le disque et l’envoie depuis le fichier, sans le charger en mémoire', () => {
    expect(fonction).not.toContain('Data(contentsOf: fichier.url)');
    expect(fonction).toContain('session.upload(for: r, fromFile:');
    expect(fonction).toContain('FileHandle(forReadingFrom: fichier.url)');
    expect(fonction).toContain('try? FileManager.default.removeItem(at: corps)');
  });

  it('nettoie les noms écrits dans Content-Disposition', () => {
    expect(tout).toContain('func nomDeFormulaire(_ nom: String) -> String');
    expect(fonction).toContain('filename=\\"\\(nomDeFormulaire(fichier.nom))\\"');
  });

  it('vers le serveur du projet : la session, renouvelée une fois sur un 401', () => {
    // Le serveur du projet, et une source « session astratra » : jamais une autre API.
    expect(fonction).toContain('let avecSession = source == nil || source?.session == true');
    expect(fonction).toContain('if avecSession { r = await identifiee(r) }');
    expect(fonction).toMatch(/statusCode == 401, avecSession, let jeton = try await jetonNeuf\(r, donnees, source: source\)/);
  });
});

describe('Apple : le choix d’un tome sur iPhone', () => {
  it('une extension inconnue du système (.cbz, .cbr) ne grise pas le fichier : le sélecteur accepte aussi .data, le tri se fait après', () => {
    const { fichiers, tout } = apple(IMPORT);
    const choix = [...fichiers.entries()].find(([chemin]) => chemin.endsWith('Fichiers.swift'))?.[1];
    expect(choix).toBeDefined();
    expect(tout).toContain('FamilleFichier(nom: "extensions", mime: [], extensions: [".cbz", ".cbr", ".epub", ".pdf"])');
    expect(choix).toMatch(/#if os\(iOS\)\s*\n\s*if lus\.contains\(where: \\\.isDynamic\) \{ return lus \+ \[\.data\] \}/);
  });
});
