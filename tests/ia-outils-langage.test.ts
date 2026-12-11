import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';

/**
 * Étape IA1 du langage : les outils IA. P4 (réponse rangée dans une fiche), P5 (une image), P6 (classer) et P7
 * (chercher par le sens), sur le serveur (actions, tâches) et depuis les pages ; chaque mauvais usage est refusé à la
 * compilation, avec la ligne.
 */
const SERVEUR = [
  'serveur "boutique" :', // 1
  '    roles gerant', // 2
  '    ia', // 3
  '    ia "rapide"', // 4
  '    connecte peut demander a ia', // 5
  '    donnee demande :', // 6
  '        produit : texte', // 7
  '        quantite : nombre entre 1 et 100', // 8
  '        urgent : booleen', // 9
  '    donnee avis :', // 10
  '        texte : texte', // 11
  '        humeur : texte', // 12
  '    donnee article :', // 13
  '        titre : texte', // 14
  '        contenu : texte cherchable par le sens', // 15
  '    route "demandes" :', // 16
  '        connecte peut lire demande', // 17
  '        connecte peut creer demande', // 18
  '        seul gerant peut faire "remplir" sur demande avec message : texte :', // 19
  '            demander a ia "Lis ce message et remplis la demande : {message}" comme demande dans d', // 20
  '            changer demande.produit par d.produit', // 21
  '    route "avis" :', // 22
  '        connecte peut lire avis', // 23
  '        connecte peut creer avis', // 24
  '        quand avis est cree :', // 25
  '            classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur', // 26
  '            changer avis.humeur par humeur', // 27
  '    route "articles" :', // 28
  '        tout le monde peut lire article', // 29
  '        seul gerant peut modifier article', // 30
  '    tous les jours a 7 h :', // 31
  '        calcul proches = les 3 plus proches de "retour d\'un colis abîmé" parmi article', // 32
  '        pour chaque art dans proches :', // 33
  '            noter art.titre', // 34
  '', // 35
].join('\n');

/** Une page qui fait `action` quand on clique ; `avant` : des lignes de page en plus, avant le titre. */
const page = (action: string, avant: string[] = []) => ['page "aide" :', '    variable reponse = ""', '    variable d = rien', '    variable photo = rien', '    variable humeur = ""', ...avant.map((l) => `    ${l}`), '    titre "Aide"', '    texte reponse', '    bouton "Demander"', '    quand l\'utilisateur clique sur "Demander" :', `        ${action}`, ''].join('\n');
/** Le numéro de la ligne de l'action dans SERVEUR + page(action, avant). */
const ligneAction = (avant: string[] = []) => SERVEUR.split('\n').length + 10 + avant.length;

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `ligne ${d.ligne} : ${d.message}`);
const application = (source: string) => {
  const { application: a, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return a!;
};
const serveurProduit = (source: string) => [...genererProjetServeur(application(source).serveurs[0]!, { nom: 'b', source: 'b.humalis' }).entries()];
const codeServeur = (source: string) => serveurProduit(source).map(([, c]) => c).join('\n');

describe('le serveur de référence compile, avec les quatre outils', () => {
  it('P4 dans une action, P6 à la création, P7 dans une tâche : aucune erreur', () => {
    expect(erreurs(SERVEUR)).toEqual([]);
  });

  it('la RI garde les schémas, les listes d’étiquettes et les champs cherchables du serveur', () => {
    const s = application(SERVEUR).serveurs[0]!;
    expect(s.iaSchemas?.map((x) => x.nom)).toEqual(['demande']);
    expect(s.iaSchemas?.[0]?.schema).toEqual({
      type: 'object',
      properties: { produit: { type: 'string' }, quantite: { type: 'number', minimum: 1, maximum: 100 }, urgent: { type: 'boolean' } },
      required: ['produit', 'quantite', 'urgent'],
      additionalProperties: false,
    });
    expect(s.iaEtiquettes).toEqual([['content', 'neutre', 'mecontent']]);
    expect(s.donnees.find((d) => d.nom === 'article')!.champs.find((c) => c.nom === 'contenu')!.sens).toBe(true);
  });

  it('le serveur produit appelle le module IA dans l’action, à la création et dans la tâche, et range les plongements', () => {
    const code = codeServeur(SERVEUR);
    expect(code).toContain('demanderIaHumalis(');
    expect(code).toContain('comme: "demande"');
    expect(code).toContain('classerIaHumalis(');
    expect(code).toContain('prochesHumalis(');
    const fichiers = new Map(serveurProduit(SERVEUR));
    expect(fichiers.get('src/humalis/sens.ts')).toContain('HUMALIS_PLONGEMENTS_ADRESSE');
    const env = fichiers.get('.env.exemple')!;
    // Sans nommer de fournisseur : le modèle doit connaître la langue des textes ; en changer recalcule tout.
    expect(env).toContain('connaître la langue des textes (multilingue pour du français)');
    expect(env).toContain('Changer de modèle (ou de dimension) recalcule tous les plongements');
    for (const v of ['HUMALIS_PLONGEMENTS_ADRESSE', 'HUMALIS_PLONGEMENTS_MODELE', 'HUMALIS_PLONGEMENTS_CLE', 'HUMALIS_PLONGEMENTS_FORMAT', 'HUMALIS_PLONGEMENTS_DIMENSION', 'HUMALIS_PLONGEMENTS_PAR_HEURE']) expect(env, v).toMatch(new RegExp(`^${v}=$`, 'm'));
  });

  it('sans champ cherchable, le serveur n’a ni module des plongements ni réglage', () => {
    const sans = SERVEUR.replace(' cherchable par le sens', '').replace(/    tous les jours[\s\S]*$/, '');
    const fichiers = new Map(serveurProduit(sans));
    expect(fichiers.has('src/humalis/sens.ts')).toBe(false);
    expect(fichiers.get('.env.exemple')).not.toContain('HUMALIS_PLONGEMENTS');
  });

  it('un serveur qui se sert seul de l’IA n’a pas besoin de « peut demander a ia » (aucune route ouverte)', () => {
    const seul = SERVEUR.replace('    connecte peut demander a ia\n', '');
    expect(erreurs(seul)).toEqual([]);
    expect(codeServeur(seul)).not.toContain("app.use('/auth/ia'");
  });
});

describe('P4 : une réponse rangée dans une fiche', () => {
  it('depuis une page, « comme demande » : la page envoie le nom du schéma', () => {
    const a = application(SERVEUR + '\n' + page('demander a ia "Remplis la demande : {reponse}" comme demande dans d'));
    const code = [...genererProjetMoteur(a, { nom: 'e', source: 'e.humalis' }).values()].join('\n');
    expect(code).toContain('comme: "demande"');
  });

  it('un type du programme sert aussi de forme', () => {
    const type = ['type commande_lue :', '    client : texte', '    total : nombre', '    articles : liste de texte', '    livraison : date ou rien', ''].join('\n');
    const a = application(type + SERVEUR + '\n' + page('demander a ia "Lis : {reponse}" comme commande_lue dans d'));
    expect(a.serveurs[0]!.iaSchemas?.find((x) => x.nom === 'commande_lue')?.schema).toEqual({
      type: 'object',
      properties: {
        client: { type: 'string' },
        total: { type: 'number' },
        articles: { type: 'array', items: { type: 'string' } },
        livraison: { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] },
      },
      required: ['client', 'total', 'articles', 'livraison'],
      additionalProperties: false,
    });
  });

  it('une forme inconnue est refusée, avec la ligne et une proposition', () => {
    expect(erreurs(SERVEUR + '\n' + page('demander a ia "Remplis" comme demnde dans d'))).toEqual([
      `ligne ${ligneAction()} : « comme demnde » : « demnde » n’est ni une donnée du serveur "boutique" ni un type du programme. Données : demande, avis, article. Peut-être « demande » ?`,
    ]);
  });

  it('un champ qu’une IA ne peut pas remplir est refusé, avec le nom du champ', () => {
    const avecFichier = SERVEUR.replace('        urgent : booleen\n', '        urgent : booleen\n        piece : fichier\n');
    expect(erreurs(avecFichier + '\n' + page('demander a ia "Remplis" comme demande dans d')).join('\n')).toContain(
      '« comme demande » : le champ « piece » (fichier) ne peut pas être rempli par une IA. Une IA remplit des textes, des nombres, des booléens, des dates, des choix et des listes.',
    );
  });

  it('sur le serveur, la réponse de l’IA n’est pas une fiche rangée : on ne la change pas', () => {
    const faux = SERVEUR.replace('            changer demande.produit par d.produit', '            changer d.produit par "x"');
    expect(erreurs(faux).join('\n')).toContain('ligne 21 : « d » est une réponse de l’IA, pas une fiche rangée : créez la fiche (creer demande avec produit = d.produit …) ou changez une fiche lue.');
  });
});

describe('P5 : une image', () => {
  it('« avec l’image photo » compile, seule ou avec « comme »', () => {
    expect(erreurs(SERVEUR + '\n' + page('demander a ia "Que montre cette photo ?" avec l\'image photo dans reponse'))).toEqual([]);
    expect(erreurs(SERVEUR + '\n' + page('demander a ia "Remplis" avec l\'image photo comme demande dans d'))).toEqual([]);
    expect(erreurs(SERVEUR + '\n' + page('demander a ia "Remplis" comme demande avec l\'image photo dans d'))).toEqual([]);
    const a = application(SERVEUR + '\n' + page('demander a ia "rapide" "Que montre cette photo ?" avec l\'image photo dans reponse'));
    const code = [...genererProjetMoteur(a, { nom: 'e', source: 'e.humalis' }).values()].join('\n');
    expect(code).toMatch(/image: /);
  });

  it('« avec l’image » sans valeur est refusé', () => {
    expect(erreurs(SERVEUR + '\n' + page('demander a ia "Que montre ?" avec l\'image dans reponse')).join('\n')).toContain('on écrit : demander a ia "Que montre cette photo ?" avec l\'image photo dans reponse');
  });
});

describe('P6 : classer', () => {
  it('depuis une page : la page envoie le numéro de la liste, pas les étiquettes', () => {
    const a = application(SERVEUR + '\n' + page('classer reponse parmi ["content", "neutre", "mecontent"] dans humeur'));
    const code = [...genererProjetMoteur(a, { nom: 'e', source: 'e.humalis' }).values()].join('\n');
    expect(code).toContain('parmi: 0');
    expect(a.serveurs[0]!.iaEtiquettes).toEqual([['content', 'neutre', 'mecontent']]);
  });

  it('le moteur déclare « async » la fonction du clic qui classe (elle attend le serveur)', () => {
    const a = application(SERVEUR + '\n' + page('classer reponse parmi ["content", "neutre"] dans humeur'));
    const code = [...genererProjetMoteur(a, { nom: 'e', source: 'e.humalis' }).values()].join('\n');
    expect(code).toMatch(/async function quandClique\w+\(\) \{\n\s+if \(!\(await utilisateur\.demanderIaAvec\(\{ classer:/);
  });

  it.each([
    ['classer reponse parmi [] dans humeur', '« classer … parmi » attend au moins deux étiquettes : classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur'],
    ['classer reponse parmi ["seul"] dans humeur', '« classer … parmi » attend au moins deux étiquettes'],
    ['classer reponse parmi ["oui", "non", "oui"] dans humeur', 'l’étiquette « oui » est écrite deux fois'],
    ['classer reponse parmi ["oui", ""] dans humeur', 'une étiquette ne peut pas être vide'],
    ['classer reponse parmi [1, 2] dans humeur', 'les étiquettes s’écrivent entre guillemets'],
  ])('« %s » est refusé', (action, attendu) => {
    expect(erreurs(SERVEUR + '\n' + page(action)).join('\n')).toContain(attendu);
  });

  it('plus de 50 étiquettes : refusé', () => {
    const liste = Array.from({ length: 51 }, (_, i) => `"e${i}"`).join(', ');
    expect(erreurs(SERVEUR + '\n' + page(`classer reponse parmi [${liste}] dans humeur`)).join('\n')).toContain('au plus 50 étiquettes');
  });

  it('sans IA sans nom dans le serveur : refusé, le message dit la ligne à écrire', () => {
    const nommees = SERVEUR.replace('    ia\n', '');
    expect(erreurs(nommees).join('\n')).toContain('ligne 25 : « classer » demande la ligne « ia » dans le serveur "boutique".');
  });
});

describe('P7 : chercher par le sens', () => {
  it('« cherchable par le sens » ne se met que sur un texte', () => {
    expect(erreurs(SERVEUR.replace('        titre : texte\n', '        titre : texte\n        prix : nombre cherchable par le sens\n')).join('\n')).toContain(
      'ligne 15 : « cherchable par le sens » se met sur un champ texte : « prix » est un nombre.',
    );
  });

  it('une donnée sans champ cherchable, ou un nombre hors de 1 à 100, est refusé', () => {
    expect(erreurs(SERVEUR.replace('parmi article', 'parmi demande')).join('\n')).toContain('« les 3 plus proches … parmi demande » : la donnée « demande » n’a pas de champ « texte cherchable par le sens ».');
    expect(erreurs(SERVEUR.replace('les 3 plus proches', 'les 0 plus proches')).join('\n')).toContain('« les 0 plus proches » : le nombre va de 1 à 100.');
    expect(erreurs(SERVEUR.replace('les 3 plus proches', 'les 101 plus proches')).join('\n')).toContain('« les 101 plus proches » : le nombre va de 1 à 100.');
    expect(erreurs(SERVEUR.replace('parmi article', 'parmi articel')).join('\n')).toContain('la donnée « articel » n’existe pas');
  });

  it('depuis une page : la page lit la route qui lit la donnée, et refait la recherche quand le texte change', () => {
    const a = application(SERVEUR + '\n' + page('changer reponse par "colis"', ['calcul proches = les 5 plus proches de reponse parmi article']));
    const code = [...genererProjetMoteur(a, { nom: 'e', source: 'e.humalis' }).values()].join('\n');
    expect(code).toContain('/proches');
    expect(code).toContain('prochesHumalis(');
  });

  it('depuis une page, une donnée qu’aucune route ne lit est refusée', () => {
    const sansRoute = SERVEUR.replace('        tout le monde peut lire article\n', '');
    expect(erreurs(sansRoute + '\n' + page('changer reponse par "x"', ['calcul proches = les 5 plus proches de reponse parmi article'])).join('\n')).toContain(
      '« les 5 plus proches … parmi article » : aucune route du serveur "boutique" ne lit « article » ; écrivez-en une (route "articles" : … peut lire article).',
    );
  });
});

describe('encadrer partout : « demander a ia "…{x}…" » simple envoie aussi ses valeurs à part', () => {
  const SIMPLE = SERVEUR + '\n' + page('demander a ia "Résume ce message : {reponse}" dans reponse');

  it('le moteur envoie la question en morceaux ({ t } écrit, { d } inséré) ; la réponse arrive au fil de l’eau', () => {
    const code = [...genererProjetMoteur(application(SIMPLE), { nom: 'e', source: 'e.humalis' }).values()].join('\n');
    expect(code).toContain('utilisateur.demanderIaAvec({ question: [{ t: "Résume ce message : " }, { d: String(`${reponse.v}`) }] }');
  });

  it('une question sans valeur insérée part comme avant, en texte', () => {
    const code = [...genererProjetMoteur(application(SERVEUR + '\n' + page('demander a ia "Bonjour" dans reponse')), { nom: 'e', source: 'e.humalis' }).values()].join('\n');
    expect(code).toMatch(/utilisateur\.demanderIa\(String\('Bonjour'\)/);
  });

  it('Apple et Android envoient aussi les morceaux', () => {
    const a = application(SIMPLE);
    const swift = [...genererProjetApple(a, { nom: 'essai', source: 'essai.humalis' }).fichiers.values()].join('\n');
    expect(swift).toContain('Serveur.commun.demanderIaAvec(["question": .liste([.fiche(["t": .texte("Résume ce message : ")]), .fiche(["d": .texte(');
    const kotlin = [...genererProjetAndroid(a, { nom: 'essai', source: 'essai.humalis' }).fichiers.values()].join('\n');
    expect(kotlin).toContain('Serveur.demanderIaAvec(fiche("question" to listOf(fiche("t" to "Résume ce message : "), fiche("d" to ');
  });
});

describe('les cibles', () => {
  const PAGE_P4 = SERVEUR + '\n' + page('demander a ia "Remplis la demande : {reponse}" comme demande dans d');
  const PAGE_P6 = SERVEUR + '\n' + page('classer reponse parmi ["content", "neutre"] dans humeur');

  it('Apple et Android envoient la forme et le numéro des étiquettes', () => {
    for (const source of [PAGE_P4, PAGE_P6]) {
      const a = application(source);
      const apple = genererProjetApple(a, { nom: 'essai', source: 'essai.humalis' });
      expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const android = genererProjetAndroid(a, { nom: 'essai', source: 'essai.humalis' });
      expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    }
    const swift = [...genererProjetApple(application(PAGE_P4), { nom: 'essai', source: 'essai.humalis' }).fichiers.values()].join('\n');
    expect(swift).toContain('"comme": .texte("demande")');
    const kotlin = [...genererProjetAndroid(application(PAGE_P6), { nom: 'essai', source: 'essai.humalis' }).fichiers.values()].join('\n');
    expect(kotlin).toContain('Serveur.classerIa(');
  });

  it('Windows produit les outils IA, et le site statique les refuse avec le nom de la phrase', () => {
    for (const [source, mot] of [[PAGE_P4, 'demander a ia'], [PAGE_P6, 'classer']] as const) {
      const a = application(source);
      const win = genererProjetWindows(a, { nom: 'essai', source: 'essai.humalis' });
      expect(win.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(win.fichiers.has('Humalis/IaServeur.cs')).toBe(true);
      expect(verifierPourLeStatique(a).map((d) => d.message).join('\n')).toContain(mot);
    }
  });

  it('une page qui interroge l’IA d’un serveur sans droit est refusée', () => {
    const seul = SERVEUR.replace('    connecte peut demander a ia\n', '');
    expect(erreurs(seul + '\n' + page('classer reponse parmi ["a1", "b1"] dans humeur')).join('\n')).toContain(
      '« classer » depuis une page demande un droit dans le serveur "boutique" : connecte peut demander a ia.',
    );
  });
});
