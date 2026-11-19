import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import type { Action } from '../src/ri/types.js';

/**
 * Des fichiers dans les données du serveur (plan du 19 novembre 2026) : « fichier : fichier accepte … avec maximum … »,
 * puis « envoyer fichier f vers "tomes" avec … » sans source, vers une route du serveur du projet.
 */
const MEDIAS = `serveur "medias" :
    donnee tome par compte :
        serie : texte
        numero : nombre
        fichier : fichier accepte ".cbz", ".pdf", ".epub" avec maximum 500 Mo
    route "tomes" :
        connecte peut lire tome
        connecte peut creer tome
        connecte peut supprimer tome

page "import" :
    titre "Importer un tome"
    variable choisi = rien
    variable envoi = 0
    variable tome = rien
    fichier "Choisir un tome" dans choisi accepte ".cbz", ".pdf", ".epub"
    bouton "Envoyer"
    si tome est different de rien :
        texte "{tome.fichier.nom} ({tome.fichier.taille} octets)"
        lien "Télécharger" vers tome.fichier.adresse
    quand l'utilisateur clique sur "Envoyer" :
        envoyer fichier choisi vers "tomes" avec serie = "Frieren" et numero = 1 suivi dans envoi et fichier dans tome
`;

const diagnostics = (source: string, gravite: 'erreur' | 'avertissement' = 'erreur') =>
  compiler(source).diagnostics.filter((d) => d.gravite === gravite && d.categorie !== 'accessibilite').map((d) => `${d.ligne} : ${d.message}`);
const erreurs = (source: string) => diagnostics(source);
const compile = (source: string) => {
  const { application, diagnostics: d } = compiler(source);
  expect(d.filter((x) => x.gravite === 'erreur').map((x) => `${x.ligne} : ${x.message}`)).toEqual([]);
  return application!;
};

/** Toutes les actions d'une application, sous-actions comprises. */
function actions(application: ReturnType<typeof compile>): Action[] {
  const trouvees: Action[] = [];
  const voir = (valeur: unknown): void => {
    if (Array.isArray(valeur)) valeur.forEach(voir);
    else if (valeur && typeof valeur === 'object') {
      if (typeof (valeur as { type?: unknown }).type === 'string' && (valeur as { type: string }).type === 'envoiFichier') trouvees.push(valeur as Action);
      Object.values(valeur).forEach(voir);
    }
  };
  voir(application.ecrans);
  return trouvees;
}

describe('« fichier : fichier » dans une donnée du serveur — la lecture et l’analyse', () => {
  it('le programme du plan passe sans erreur', () => {
    expect(erreurs(MEDIAS)).toEqual([]);
  });

  it('le type garde ce qu’il accepte et le maximum, en octets', () => {
    const serveur = compile(MEDIAS).serveurs[0]!;
    const champ = serveur.donnees.find((d) => d.nom === 'tome')!.champs.find((c) => c.nom === 'fichier')!;
    expect(champ.type).toEqual({ genre: 'fichier', accepte: [], extensions: ['.cbz', '.pdf', '.epub'], octets: 500 * 1024 * 1024 });
  });

  it('accepte aussi des familles : images ou pdf', () => {
    const source = MEDIAS.replace('accepte ".cbz", ".pdf", ".epub" avec maximum 500 Mo', 'accepte images ou pdf avec maximum 20 Mo').replace('accepte ".cbz", ".pdf", ".epub"\n', 'accepte images ou pdf\n');
    const champ = compile(source).serveurs[0]!.donnees[0]!.champs.find((c) => c.nom === 'fichier')!;
    expect(champ.type).toEqual({ genre: 'fichier', accepte: ['images', 'pdf'], extensions: [], octets: 20 * 1024 * 1024 });
  });

  it('le maximum est obligatoire', () => {
    expect(erreurs(MEDIAS.replace(' avec maximum 500 Mo', ''))).toEqual([
      '5 : le champ « fichier » de « tome » n’a pas de taille maximale : le serveur ne range pas un fichier sans limite. Écrivez par exemple fichier : fichier accepte ".cbz", ".pdf", ".epub" avec maximum 500 Mo.',
    ]);
  });

  it('« accepte » est obligatoire, et suit les mêmes règles que le choix d’un fichier', () => {
    expect(erreurs(MEDIAS.replace('fichier accepte ".cbz", ".pdf", ".epub" avec', 'fichier avec'))).toEqual([
      '5 : le champ « fichier » de « tome » ne dit pas ce qu’il accepte : le serveur ne range que ce qui est écrit. Écrivez par exemple fichier : fichier accepte pdf avec maximum 500 Mo.',
    ]);
    expect(erreurs(MEDIAS.replace('".cbz", ".pdf", ".epub" avec', '".svg" avec'))[0]).toContain("l'extension « .svg » n'est pas acceptée");
    expect(erreurs(MEDIAS.replace('".cbz", ".pdf", ".epub" avec', 'imagess avec'))[0]).toContain("« imagess » n'est pas un type de fichier connu");
  });

  it('une donnée n’a qu’un champ fichier', () => {
    const deux = MEDIAS.replace('        fichier : fichier accepte', '        couverture : fichier accepte images avec maximum 2 Mo\n        fichier : fichier accepte');
    expect(erreurs(deux)).toEqual(['6 : la donnée « tome » a déjà un champ fichier, « couverture » (ligne 5) : une donnée n’en a qu’un pour l’instant.']);
  });

  it('pas de liste de fichiers, ni de fichier dans le compte', () => {
    expect(erreurs(MEDIAS.replace('fichier : fichier accepte', 'fichier : liste de fichier accepte'))[0]).toContain('une liste de fichiers');
    const compte = MEDIAS.replace('    donnee tome par compte :', '    compte :\n        avatar : fichier accepte images avec maximum 1 Mo\n    donnee tome par compte :');
    expect(erreurs(compte)[0]).toContain('« avatar » : un compte n’a pas de champ fichier');
  });

  it('un fichier ne se règle pas comme un texte : non vide, limite, valeur de départ', () => {
    expect(erreurs(MEDIAS.replace('avec maximum 500 Mo', 'avec maximum 500 Mo non vide'))[0]).toContain('« non vide » vaut pour un texte ou une liste');
  });
});

describe('« envoyer fichier … vers "tomes" » vers le serveur du projet', () => {
  it('donne à la réponse le type de la donnée : tome.fichier a nom, type, taille, pages et adresse', () => {
    expect(erreurs(MEDIAS.replace('{tome.fichier.nom}', '{tome.fichier.cle}'))[0]).toContain('Champs : nom, type, taille, pages, adresse');
  });

  it('la représentation garde la route, le champ du fichier et les autres champs', () => {
    const [envoi] = actions(compile(MEDIAS));
    expect(envoi).toMatchObject({ type: 'envoiFichier', variable: 'choisi', adresse: '/api/tomes', source: '', corpsBrut: false, champ: 'fichier', suivi: 'envoi', resultat: 'tome' });
    expect((envoi as Extract<Action, { type: 'envoiFichier' }>).champs?.map((c) => c.champ)).toEqual(['serie', 'numero']);
  });

  it('un nom de champ à tiret bas part comme le serveur l’attend', () => {
    const source = MEDIAS.replace('        numero : nombre', '        numero_tome : nombre').replace('et numero = 1', 'et numero_tome = 1');
    const [envoi] = actions(compile(source)) as Extract<Action, { type: 'envoiFichier' }>[];
    expect(envoi.champs?.map((c) => c.champ)).toEqual(['serie', 'numeroTome']);
  });

  it('une route inconnue est refusée avec les routes du serveur', () => {
    expect(erreurs(MEDIAS.replace('vers "tomes" avec', 'vers "tome" avec'))).toEqual(['22 : aucune route « tome » dans le serveur « medias ». Routes : tomes.']);
  });

  it('la donnée de la route doit avoir un champ fichier', () => {
    const sans = MEDIAS.replace('        fichier : fichier accepte ".cbz", ".pdf", ".epub" avec maximum 500 Mo\n', '').replace('        texte "{tome.fichier.nom} ({tome.fichier.taille} octets)"\n        lien "Télécharger" vers tome.fichier.adresse\n', '        texte "{tome.serie}"\n');
    expect(erreurs(sans)).toEqual(['20 : la donnée « tome » de la route « tomes » n’a pas de champ fichier : ajoutez-en un, par exemple fichier : fichier accepte pdf avec maximum 20 Mo.']);
  });

  it('un champ inconnu ou d’un autre type est refusé', () => {
    expect(erreurs(MEDIAS.replace('et numero = 1', 'et numeros = 1'))[0]).toContain("la donnée « tome » n'a pas de champ « numeros »");
    expect(erreurs(MEDIAS.replace('et numero = 1', 'et numero = "un"'))[0]).toContain('le champ « numero » de « tome » attend un nombre');
  });

  it('le fichier ne se donne pas dans « avec »', () => {
    expect(erreurs(MEDIAS.replace('et numero = 1', 'et numero = 1 et fichier = "x"'))).toEqual([
      '22 : « fichier » est le fichier envoyé : retirez-le de « avec », il part déjà avec envoyer fichier choisi.',
    ]);
  });

  it('« en corps brut » et « sous le nom » ne servent qu’aux sources', () => {
    expect(erreurs(MEDIAS.replace('vers "tomes" avec', 'vers "tomes" sous le nom "x" avec'))).toEqual([
      '22 : « en corps brut » et « sous le nom » règlent l’envoi vers une source : le serveur du projet reçoit le fichier sous le nom de son champ, « fichier ».',
    ]);
  });

  it('une fiche qui a un fichier ne se crée pas par « envoyer requete »', () => {
    const requete = MEDIAS.replace('envoyer fichier choisi vers "tomes" avec serie = "Frieren" et numero = 1 suivi dans envoi et fichier dans tome', 'envoyer requete vers "tomes" avec serie = "Frieren" et numero = 1 dans tome');
    expect(erreurs(requete)).toEqual(['22 : la donnée « tome » a un champ fichier : une fiche se crée avec envoyer fichier … vers "tomes" avec …, qui envoie le fichier et les autres champs ensemble.']);
  });

  it('la lecture de la liste, elle, reste une requête', () => {
    const lecture = MEDIAS.replace('    variable tome = rien\n', '    variable tome = rien\n    variable tomes = []\n').replace('        envoyer fichier choisi', '        envoyer requete vers "tomes" dans tomes\n        envoyer fichier choisi');
    expect(erreurs(lecture)).toEqual([]);
  });

  it('le fichier d’une fiche ne se modifie pas', () => {
    const modification = MEDIAS.replace('        connecte peut supprimer tome', '        connecte peut supprimer tome\n        connecte peut modifier tome').replace(
      '        envoyer fichier choisi vers "tomes" avec serie = "Frieren" et numero = 1 suivi dans envoi et fichier dans tome',
      '        envoyer fichier choisi vers "tomes" avec serie = "Frieren" et numero = 1 suivi dans envoi et fichier dans tome\n        modifier tome dans "tomes" avec fichier = "autre"',
    );
    expect(erreurs(modification)).toEqual(['24 : le fichier d’une fiche ne se change pas : supprimez la fiche, puis envoyez-en une nouvelle avec envoyer fichier … vers "tomes".']);
  });

  it('sans serveur, l’envoi sans source reste refusé honnêtement', () => {
    const seul = MEDIAS.slice(MEDIAS.indexOf('page "import"')).replace(' avec serie = "Frieren" et numero = 1', '').replace('        texte "{tome.fichier.nom} ({tome.fichier.taille} octets)"\n        lien "Télécharger" vers tome.fichier.adresse\n', '        texte "Envoyé"\n');
    expect(erreurs(seul)[0]).toContain('ce fichier n’a pas de serveur');
  });
});

/** Le lecteur d'un tome (plan « pages d'une archive ») : t.fichier.pages, et l'adresse d'une page. */
const LECTEUR = `serveur "medias" :
    donnee tome par compte :
        serie : texte
        numero : nombre
        fichier : fichier accepte ".cbz", ".epub" avec maximum 500 Mo
    route "tomes" :
        connecte peut lire tome

page "accueil" :
    titre "Mes tomes"

page "lecteur" avec parametre tome :
    variable tomes = []
    variable numero = 1
    calcul ce_tome = premier de tomes dont id est égal à tome
    calcul total = ce_tome.fichier.pages
    titre "Lecteur"
    progression numero avec maximum total et description "Avancement"
    image "{ce_tome.fichier.adresse}/pages/{numero}" avec description "Page {numero}" et prioritaire
    bouton "Page suivante"
    pour chaque t dans tomes :
        si t.fichier.pages est supérieur à 0 :
            texte "{t.serie} {t.numero} : {t.fichier.pages} pages"
    quand la page se charge :
        envoyer requete vers "tomes" dans tomes
    quand l'utilisateur clique sur "Page suivante" :
        si numero est inférieur à total :
            changer numero par numero + 1
`;

describe('le lecteur : « t.fichier.pages » et l’adresse d’une page', () => {
  it('le lecteur passe sans erreur', () => {
    expect(erreurs(LECTEUR)).toEqual([]);
  });

  it('pages est un nombre : il se compare et sert de maximum', () => {
    expect(erreurs(LECTEUR.replace('si t.fichier.pages est supérieur à 0', 'si t.fichier.pages est égal à "beaucoup"'))[0]).toBeDefined();
  });

  it('chaque cible qui lit fichier.nom lit aussi fichier.pages', () => {
    const a = compile(LECTEUR);
    const options = { nom: 'essai', source: 'essai.humalis' };
    const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
    const web = tout(genererProjetWeb(a, { ...options, adresse: 'https://essai.test' }));
    expect(web).toContain('fichier: { nom: string; type: string; taille: number; pages: number; adresse: string }');
    expect(web).toMatch(/\/pages\//);
    expect(tout(genererProjetMoteur(a, options))).toMatch(/\.pages/);
    expect(tout(genererProjetDesktop(a, options))).toMatch(/\.pages/);
    for (const produit of [genererProjetApple(a, options), genererProjetAndroid(a, options), genererProjetWindows(a, options)]) {
      expect(produit.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(tout(produit.fichiers)).toMatch(/pages/i);
    }
  });
});

describe('les cibles', () => {
  it('web, moteur et bureau envoient le fichier et les champs au serveur du projet', () => {
    const a = compile(MEDIAS);
    const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
    const options = { nom: 'essai', source: 'essai.humalis' };
    const web = tout(genererProjetWeb(a, { ...options, adresse: 'https://essai.test' }));
    expect(web).toContain(`televerser(choisi, '/api/tomes', { champ: 'fichier', champs: { 'serie': 'Frieren', 'numero': 1 }`);
    expect(web).toContain('SERVEUR_DU_PROJET');
    // Sans source déclarée, l'envoi ne lit rien de sources.ts, qui n'est pas écrit.
    expect(web).not.toContain("from './sources'");
    expect(web).toContain('fichier: { nom: string; type: string; taille: number; pages: number; adresse: string }');
    const moteur = tout(genererProjetMoteur(a, options));
    expect(moteur).toMatch(/televerser\(.*, ["']\/api\/tomes["'], \{ champ: ["']fichier["'], champs: \{ ["']serie["']: ["']Frieren["'], ["']numero["']: 1 \}/);
    const bureau = tout(genererProjetDesktop(a, options));
    expect(bureau).toContain(`televerser(choisi, '/api/tomes'`);
  });

  it('Apple envoie au serveur du projet (tests/apple-envoi-fichier.test.ts)', () => {
    const a = compile(MEDIAS);
    const produit = genererProjetApple(a, { nom: 'essai', source: 'essai.humalis' });
    expect(produit.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect([...produit.fichiers.values()].join('\n')).toContain('Serveur.commun.televerser(choisi, vers: "/api/tomes"');
  });

  it('Android et Windows refusent clairement, avec la ligne', () => {
    const a = compile(MEDIAS);
    const options = { nom: 'essai', source: 'essai.humalis' };
    for (const produit of [genererProjetAndroid(a, options), genererProjetWindows(a, options)]) {
      const refus = produit.diagnostics.filter((d) => d.gravite === 'erreur');
      expect(refus).toHaveLength(1);
      expect(refus[0]).toMatchObject({ ligne: 22 });
      expect(refus[0]!.message).toContain('l’envoi d’un fichier vers le serveur du projet (envoyer fichier choisi vers "tomes")');
    }
  });
});
