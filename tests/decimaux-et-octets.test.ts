import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProgramme, verifierPourLeProgramme } from '../src/cibles/programme/projet.js';
import { erreursDe, lancer, programme } from './methodes-roles/aide.js';

const avec = (...lignes: string[]) => programme('programme :', ...lignes.map((ligne) => '>' + ligne));

describe('les décimaux exacts', () => {
  it('additionne les centimes et affiche le montant en euros', () => {
    const resultat = lancer(avec(
      'variable prix (decimal) = 0,10',
      'variable total (decimal) = prix + 0,20',
      'afficher "{total en euros}"',
      'variable approche = en nombre de total',
      'variable exact = en decimal de 2,5',
      'afficher approche',
      'afficher exact',
    ));
    expect(resultat.code).toBe(0);
    expect(resultat.sortie.replace(/\u00a0/g, ' ')).toBe('0,30 €\n0.3\n2,5\n');
  });

  it('utilise le texte des littéraux, compare, soustrait et multiplie exactement', () => {
    expect(lancer(avec(
      'variable somme (decimal) = 0,1 + 0,2',
      'si somme est egal a 0,3 :', '>afficher vrai',
      'si somme est superieur a 0,2 :', '>afficher vrai',
      'afficher (somme - 0,2) * 0,2',
      'variable grand (decimal) = 9007199254740993,01',
      'afficher en json de grand',
    )).sortie).toBe('vrai\nvrai\n0,02\n"9007199254740993.01"\n');
  });

  it('arrondit une division à vingt décimales, avec égalité loin de zéro', () => {
    expect(lancer(avec(
      'variable tiers (decimal) = 2 / 3',
      'variable milieu (decimal) = -0,00000000000000000001 / 2',
      'afficher tiers',
      'afficher milieu',
    )).sortie).toBe('0,66666666666666666667\n-0,00000000000000000001\n');
  });

  it('propage les décimaux dans un sous-calcul écrit et une comparaison', () => {
    expect(lancer(avec(
      'variable prix (decimal) = 9007199254740993,01',
      'variable total = prix + (0,10 + 0,20)',
      'si total est egal a 9007199254740993,31 :', '>afficher vrai',
      'afficher en json de total',
    )).sortie).toBe('vrai\n"9007199254740993.31"\n');
  });

  it('signale un dépassement de précision calculé', () => {
    const resultat = lancer(avec(
      'variable maximum (decimal) = 9999999999999999999999999999',
      'afficher maximum + 1',
    ));
    expect(resultat.code).not.toBe(0);
    expect(resultat.erreur).toMatch(/28 chiffres/i);
  });

  it('fait un aller-retour JSON sans perte de valeur', () => {
    expect(lancer(avec(
      'variable valeur (decimal) = 12345678901234567890,12345678',
      'variable copie = en decimal de (lire json (en json de valeur))',
      'si valeur est egal a copie :', '>afficher vrai',
    )).sortie).toBe('vrai\n');
  });

  it.each([
    'afficher prix + ordinaire',
    'afficher ordinaire - prix',
    'afficher prix * ordinaire',
    'afficher prix / ordinaire',
    'si prix est egal a ordinaire :',
    'si ordinaire est superieur a prix :',
    'variable impossible (decimal) = ordinaire',
  ])('refuse le mélange dans « %s »', (ligne) => {
    expect(erreursDe(avec(
      'variable prix (decimal) = 0,10',
      'variable ordinaire = 2',
      ligne,
      ...(ligne.startsWith('si ') ? ['>afficher vrai'] : []),
    )).join('\n')).toMatch(/en decimal de|en nombre de/);
  });
});

describe('les octets', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

  function avecFichier(source: string, contenu: Buffer) {
    const resultat = compiler(source);
    expect(erreursDe(source)).toEqual([]);
    expect(verifierPourLeProgramme(resultat.application!)).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-octets-'));
    try {
      writeFileSync(join(dossier, 'photo.png'), contenu);
      const fichiers = genererProgramme(resultat.application!, { nom: 'octets', source: 'octets.humalis' });
      writeFileSync(join(dossier, 'programme.mjs'), fichiers.get('programme.mjs')!);
      const fini = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8' });
      return { fini, copie: fini.status === 0 ? readFileSync(join(dossier, 'copie.png')) : undefined };
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }

  it('lit et recopie un PNG, puis encode et décode du texte UTF-8', () => {
    const { fini, copie } = avecFichier(avec(
      'lire les octets du fichier "photo.png" dans image',
      'afficher nombre de image',
      'afficher element 1 de image',
      'variable o = octets de "été"',
      'afficher texte de o',
      'afficher en base64 de o',
      'si (empreinte de o) est egal a (empreinte de "été") :', '>afficher vrai',
      'ecrire image dans le fichier "copie.png"',
    ), png);
    expect(fini.status).toBe(0);
    expect(fini.stdout).toBe('68\n137\nété\nw6l0w6k=\nvrai\n');
    expect(copie).toEqual(png);
  });

  it('refuse le décodage d’une suite UTF-8 invalide', () => {
    const { fini } = avecFichier(avec(
      'lire les octets du fichier "photo.png" dans image',
      'afficher texte de image',
    ), Buffer.from([0xc3, 0x28]));
    expect(fini.status).not.toBe(0);
    expect(fini.stderr).toMatch(/ne forment pas un texte UTF-8 valide/i);
  });

  it.each([0, 4, 1.5])('refuse la position %s hors des octets', (rang) => {
    const resultat = lancer(avec('variable o = octets de "abc"', `afficher element ${rang} de o`));
    expect(resultat.code).not.toBe(0);
    expect(resultat.erreur).toMatch(/position.*octets/i);
  });
});

it('propage les types dans les paramètres, retours, listes, champs et affectations', () => {
  const source = programme(
    'type achat :',
    '>montant : decimal',
    '>preuve : octets',
    'fonction arrhes avec montants (liste de decimaux) rend decimal :',
    '>rendre element 1 de montants',
    'fonction ouvrir avec preuve (octets) rend texte :',
    '>rendre texte de preuve',
    'programme :',
    '>variable montants (liste de decimaux) = [0,10, 0,20]',
    '>ajouter 0,30 a montants',
    '>afficher en json de montants',
    '>variable achat_courant = achat avec montant 0,30 et preuve (octets de "été")',
    '>changer achat_courant.montant par 0,45',
    '>afficher "{achat_courant.montant en euros}"',
    '>afficher "{arrhes(montants) en euros}"',
    '>afficher ouvrir(achat_courant.preuve)',
  );
  expect(lancer(source).sortie).toBe('["0.1","0.2","0.3"]\n0,45\u00a0€\n0,10\u00a0€\nété\n');
});

it('calcule les décimaux et les octets dans une tâche du serveur', async () => {
  const { Machine } = await import('../src/machine/machine.js');
  const machine = new Machine({ adresse: () => 'http://localhost:5173', journal: () => undefined });
  const source = programme(
    'serveur "atelier" :',
    '>donnee resultat :',
    '>>montant : texte',
    '>>lecture : texte',
    '>>taille : nombre',
    '>>premier_octet : nombre',
    '>route "resultats" :',
    '>>tout le monde peut lire resultat',
    '>tous les jours a 4 h :',
    '>>calcul centime = en decimal de 0,10',
    '>>calcul montant = centime + 0,20',
    '>>calcul contenu = octets de "été"',
    '>>calcul taille = nombre de contenu',
    '>>creer resultat avec montant = (en json de montant) et lecture = (texte de contenu) et taille = taille et premier_octet = (element 1 de contenu)',
  );
  try {
    await machine.charger(source);
    expect(machine.erreurs).toBe('');
    expect(await machine.serveur!.lancerTache(machine.serveur!.etat().taches[0])).toEqual({ ok: true });
    const reponse = await machine.traiter({ methode: 'GET', chemin: '/api/resultats', requete: new URLSearchParams(), entetes: {} });
    expect(JSON.parse(String(reponse.corps))).toMatchObject([{ montant: '"0.3"', lecture: 'été', taille: 5, premierOctet: 195 }]);
  } finally { machine.arreter(); }
});

it('affiche les valeurs exactes dans le HTML statique et les calcule dans React', async () => {
  const { genererProjetStatique } = await import('../src/cibles/statique/projet.js');
  const { genererProjetWeb } = await import('../src/cibles/web/projet.js');
  const source = programme(
    'page "atelier" :',
    '>variable prix (decimal) = 0,10 + 0,20',
    '>variable etiquette (octets) = octets de "été"',
    '>texte "{prix en euros}"',
    '>texte "{texte de etiquette}"',
  );
  expect(erreursDe(source)).toEqual([]);
  const application = compiler(source).application!;
  const options = { nom: 'atelier', source: 'atelier.humalis', adresse: 'https://exemple.test' };
  const statique = genererProjetStatique(application, options);
  expect(statique.get('index.html')).toContain('0,30\u00a0€');
  expect(statique.get('index.html')).toContain('>été<');
  const react = genererProjetWeb(application, options);
  expect(react.get('src/pages/Atelier.tsx')).toContain('additionDecimaleHumalis(');
  expect(react.get('src/pages/Atelier.tsx')).toContain('texteDesOctetsHumalis(');
  expect(react.get('src/humalis/outils.ts')).toContain('function divisionDecimaleHumalis(');
});

it('range les deux types déclarés sur le serveur et relit leur valeur exacte', async () => {
  const { Machine } = await import('../src/machine/machine.js');
  const machine = new Machine({ adresse: () => 'http://localhost:5173', journal: () => undefined });
  const source = programme(
    'serveur "atelier" :',
    '>donnee remise :',
    '>>montant : decimal',
    '>>preuve : octets',
    '>route "remises" :',
    '>>tout le monde peut lire remise',
    '>tous les jours a 4 h :',
    '>>creer remise avec montant = (0,05 + 0,05) et preuve = (octets de "été")',
    '>>pour chaque ligne dans remise :',
    '>>>changer ligne.montant par ligne.montant + 0,20',
    '>>>changer ligne.preuve par octets de (texte de ligne.preuve)',
  );
  try {
    await machine.charger(source);
    expect(machine.erreurs).toBe('');
    expect(await machine.serveur!.lancerTache(machine.serveur!.etat().taches[0])).toEqual({ ok: true });
    const reponse = await machine.traiter({ methode: 'GET', chemin: '/api/remises', requete: new URLSearchParams(), entetes: {} });
    expect(JSON.parse(String(reponse.corps))).toMatchObject([{ montant: '0.3', preuve: [195, 169, 116, 195, 169] }]);
  } finally { machine.arreter(); }
});

it('compare exactement les champs décimaux dans les filtres du serveur', async () => {
  const { Machine } = await import('../src/machine/machine.js');
  const machine = new Machine({ adresse: () => 'http://localhost:5173', journal: () => undefined });
  const source = programme(
    'serveur "atelier" :',
    '>donnee mesure :',
    '>>montant : decimal',
    '>>libelle : texte',
    '>route "mesures" :',
    '>>tout le monde peut lire mesure',
    '>tous les jours a 4 h :',
    '>>creer mesure avec montant = 9007199254740993,01 et libelle = "petit"',
    '>>creer mesure avec montant = 9007199254740993,02 et libelle = "grand"',
    '>>pour chaque ligne dans mesure ou montant est superieur a 9007199254740993,01 :',
    '>>>changer ligne.libelle par "sélection"',
  );
  try {
    await machine.charger(source);
    expect(machine.erreurs).toBe('');
    expect(await machine.serveur!.lancerTache(machine.serveur!.etat().taches[0])).toEqual({ ok: true });
    const reponse = await machine.traiter({ methode: 'GET', chemin: '/api/mesures', requete: new URLSearchParams(), entetes: {} });
    expect(JSON.parse(String(reponse.corps)).map((ligne: { libelle: string }) => ligne.libelle).sort()).toEqual(['petit', 'sélection']);
  } finally { machine.arreter(); }
});

describe('les régressions de la relecture', () => {
  it('arrondit la division et le produit directement à la précision disponible', () => {
    const resultat = lancer(avec(
      'variable milliard (decimal) = 1000000000',
      'variable tiers (decimal) = 2 / 3',
      'variable dividende (decimal) = 10000000005',
      'afficher en json de (milliard / 3)',
      'afficher en json de (tiers * tiers)',
      'afficher en json de (dividende / 11)',
    ));
    expect(resultat.erreur).toBe('');
    expect(resultat.sortie).toBe('"333333333.3333333333333333333"\n"0.4444444444444444444488888889"\n"909090909.5454545454545454545"\n');
  });

  it('trie les décimaux exactement dans les deux sens', () => {
    const resultat = lancer(avec(
      'variable valeurs (liste de decimaux) = [10, 9, 0,5, 9007199254740993,02, 9007199254740993,01]',
      'afficher en json de (trier valeurs)',
      'afficher en json de (trier valeurs decroissant)',
    ));
    expect(resultat.sortie).toBe('["0.5","9","10","9007199254740993.01","9007199254740993.02"]\n["9007199254740993.02","9007199254740993.01","10","9","0.5"]\n');
  });

  it('calcule les quatre agrégats en décimal et rend zéro sur une liste vide', () => {
    const resultat = lancer(avec(
      'variable valeurs (liste de decimaux) = [0,1, 0,2, 0,3]',
      'variable vides (liste de decimaux) = []',
      'afficher en json de (somme de valeurs)',
      'afficher en json de (moyenne de valeurs)',
      'afficher en json de (minimum de valeurs)',
      'afficher en json de (maximum de valeurs)',
      'afficher en json de (somme de vides)',
      'afficher en json de (moyenne de vides)',
      'afficher en json de (minimum de vides)',
      'afficher en json de (maximum de vides)',
      'variable grandes (liste de decimaux) = [9999999999999999999999999999, 9999999999999999999999999999]',
      'afficher en json de (moyenne de grandes)',
    ));
    expect(resultat.erreur).toBe('');
    expect(resultat.sortie).toBe('"0.6"\n"0.2"\n"0.1"\n"0.3"\n"0"\n"0"\n"0"\n"0"\n"9999999999999999999999999999"\n');
  });

  it('compare le contenu des octets pour égal et différent', () => {
    const resultat = lancer(avec(
      'variable gauche = octets de "ab"',
      'variable droite = octets de "ab"',
      'variable autre = octets de "abc"',
      'si gauche est egal a droite :', '>afficher "égaux"',
      'si gauche est different de autre :', '>afficher "différents"',
      'si gauche est different de droite :', '>afficher "inattendu"',
    ));
    expect(resultat.sortie).toBe('égaux\ndifférents\n');
  });

  it('affiche les octets comme la liste de nombres correspondante', () => {
    const resultat = lancer(avec(
      'variable o = octets de "ab"',
      'variable valeurs = [97, 98]',
      'afficher o',
      'afficher valeurs',
      'afficher "{o}"',
      'afficher "{valeurs}"',
    ));
    expect(resultat.sortie).toBe('[ 97, 98 ]\n[ 97, 98 ]\n97, 98\n97, 98\n');
  });

  it('convertit le JSON pour les cases typées, y compris au retour d’une fonction', () => {
    const resultat = lancer(programme(
      'fonction du_json avec texte_json (texte) rend decimal :',
      '>rendre lire json texte_json',
      'programme :',
      '>variable original = octets de "été"',
      '>variable copie (octets) = lire json (en json de original)',
      '>variable montant (decimal) = lire json (en json de (en decimal de "9007199254740993,01"))',
      '>afficher texte de copie',
      '>afficher en json de (montant + (du_json(en json de (en decimal de "0,02"))))',
    ));
    expect(resultat.erreur).toBe('');
    expect(resultat.sortie).toBe('été\n"9007199254740993.03"\n');
  });

  it.each([
    ['octets', '[256]', /entiers de 0 à 255/],
    ['octets', 'null', /entiers de 0 à 255/],
    ['decimal', 'true', /texte décimal valide/],
    ['decimal', 'null', /texte décimal valide/],
    ['decimal', '"0.123456789012345678901234567891"', /28 chiffres/],
  ])('refuse la valeur JSON %s %s dans la case typée', (type, json, message) => {
    const resultat = lancer(avec(`variable lu (${type}) = lire json ${JSON.stringify(json)}`, 'afficher lu'));
    expect(resultat.code).not.toBe(0);
    expect(resultat.erreur).toMatch(message);
  });

  it('documente les deux types en anglais dans le guide anglais', () => {
    const guide = readFileSync(new URL('../docs/guide.en.md', import.meta.url), 'utf8');
    expect(guide).toContain('### Exact decimals');
    expect(guide).toContain('### File bytes');
    expect(guide).not.toContain('### Les décimaux exacts');
    expect(guide).not.toContain('### Les octets d’un fichier');
  });
});

it('trie et agrège une liste décimale et compare les octets dans une tâche du serveur', async () => {
  const { Machine } = await import('../src/machine/machine.js');
  const machine = new Machine({ adresse: () => 'http://localhost:5173', journal: () => undefined });
  const source = programme(
    'serveur "atelier" :',
    '>donnee resultat :',
    '>>ordre : texte',
    '>>total : decimal',
    '>>preuve : texte',
    '>route "resultats" :',
    '>>tout le monde peut lire resultat',
    '>tous les jours a 4 h :',
    '>>calcul montants = [en decimal de 10, en decimal de 9, en decimal de 0,5]',
    '>>calcul tries = trier montants',
    '>>calcul total = somme de montants',
    '>>calcul source = octets de "ab"',
    '>>calcul copie = octets de "ab"',
    '>>si source est egal a copie :',
    '>>>creer resultat avec ordre = (en json de tries) et total = total et preuve = "{source}"',
  );
  try {
    await machine.charger(source);
    expect(machine.erreurs).toBe('');
    expect(await machine.serveur!.lancerTache(machine.serveur!.etat().taches[0])).toEqual({ ok: true });
    const reponse = await machine.traiter({ methode: 'GET', chemin: '/api/resultats', requete: new URLSearchParams(), entetes: {} });
    expect(JSON.parse(String(reponse.corps))).toMatchObject([{ ordre: '["0.5","9","10"]', total: '19.5', preuve: '97, 98' }]);
  } finally { machine.arreter(); }
});

it('génère le même texte pour un message d’octets et un message de liste sur le web', async () => {
  const { genererProjetStatique } = await import('../src/cibles/statique/projet.js');
  const { genererProjetMoteur } = await import('../src/cibles/moteur/projet.js');
  const { genererProjetWeb } = await import('../src/cibles/web/projet.js');
  const source = programme(
    'page "atelier" :',
    '>bouton "Voir"',
    ">quand l'utilisateur clique sur \"Voir\" :",
    '>>afficher octets de "ab"',
    '>>afficher [97, 98]',
  );
  expect(erreursDe(source)).toEqual([]);
  const application = compiler(source).application!;
  const options = { nom: 'atelier', source: 'atelier.humalis', adresse: 'https://exemple.test' };
  const statique = genererProjetStatique(application, options);
  const moteur = genererProjetMoteur(application, options);
  const web = genererProjetWeb(application, options);
  for (const [fichiers, chemin] of [[statique, 'humalis/humalis.js'], [moteur, 'src/humalis/outils.js'], [web, 'src/humalis/messages.tsx']] as const) {
    const code = fichiers.get(chemin)!;
    const conversion = code.match(/const contenu = (Array\.isArray\(texte\).+);/)?.[1];
    // Évalue la mise en texte émise dans chaque projet sans ouvrir d'interface.
    expect(conversion, chemin).toBeDefined();
    const texteDe = new Function('texte', `return (${conversion});`);
    expect(texteDe(Uint8Array.of(97, 98))).toBe('97, 98');
    expect(texteDe([97, 98])).toBe('97, 98');
  }
});

describe('l’égalité par le contenu, avec des décimaux et des octets dedans (défaut trouvé à la fusion)', () => {
  it('deux listes, deux fiches et deux dictionnaires qui contiennent des décimaux ou des octets égaux sont égaux', () => {
    const source = programme(
      'type ligne :',
      '>prix : decimal',
      '>preuve : octets',
      'programme :',
      '>variable l1 (liste de decimaux) = [0,10, 0,20]',
      '>variable l2 (liste de decimaux) = [0,1, 0,2]',
      '>si l1 est egal a l2 :',
      '>>afficher "listes égales"',
      '>variable f1 = ligne avec prix 0,10 et preuve (octets de "été")',
      '>variable f2 = ligne avec prix 0,1 et preuve (octets de "été")',
      '>si f1 est egal a f2 :',
      '>>afficher "fiches égales"',
      '>variable f3 = ligne avec prix 0,11 et preuve (octets de "été")',
      '>si f1 est different de f3 :',
      '>>afficher "fiches différentes"',
    );
    expect(lancer(source).sortie).toBe('listes égales\nfiches égales\nfiches différentes\n');
  });
});
