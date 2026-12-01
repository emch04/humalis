import { describe, expect, it } from 'vitest';
import { programme, erreursDe, lancer } from './methodes-roles/aide.js';

const avec = (...lignes: string[]) => programme('programme :', ...lignes.map((ligne) => '>' + ligne));

describe('les fuseaux horaires', () => {
  it('lit le même instant à Paris, à Tokyo et dans le fuseau de l’appareil', () => {
    const source = avec(
      'variable depart = maintenant',
      'variable reunion = date et heure "2026-12-15 09:30" a "America/New_York"',
      'afficher heure de reunion a "Europe/Paris"',
      'afficher heure de reunion a "Asia/Tokyo"',
      'afficher heure de reunion',
      'afficher fuseau horaire',
      'afficher heure de depart',
    );
    const resultat = lancer(source, { ...process.env, TZ: 'Asia/Tokyo' });
    expect(resultat.code).toBe(0);
    expect(resultat.sortie).toMatch(/^15:30\n23:30\n23:30\nAsia\/Tokyo\n\d{2}:\d{2}\n$/);
  });

  it('suggère un fuseau écrit correctement', () => {
    expect(erreursDe(avec('afficher heure de maintenant a "Asia/Tokio"')).join('\n')).toMatch(/fuseau.*Asia\/Tokio.*Asia\/Tokyo/i);
  });

  it.each(['15-12-2026 09:30', '2026-02-29 09:30', '2026-12-15 24:00'])('refuse la date écrite « %s »', (date) => {
    expect(erreursDe(avec(`afficher date et heure "${date}" a "Asia/Tokyo"`)).join('\n')).toMatch(/AAAA-MM-JJ HH:MM/);
  });

  it('signale un fuseau calculé inconnu à l’exécution', () => {
    const resultat = lancer(avec('variable zone = "Asia/Inconnue"', 'afficher heure de maintenant a zone'));
    expect(resultat.code).not.toBe(0);
    expect(resultat.erreur).toMatch(/fuseau.*Asia\/Inconnue/i);
  });
});

describe('les tuples', () => {
  it('rend, décompose et lit des tuples hétérogènes', () => {
    const source = programme(
      'fonction division avec dividende (nombre) et diviseur (nombre) rend (nombre, nombre) :',
      '>rendre (quotient de dividende par diviseur, reste de dividende par diviseur)',
      'fonction direction avec point ((nombre, texte)) rend texte :',
      '>rendre element 2 de point',
      'programme :',
      '>variable (q, r) = division(17, 5)',
      '>afficher "{q} reste {r}"',
      '>variable point = (3, "nord")',
      '>afficher element 2 de point',
      '>afficher direction(point)',
    );
    expect(lancer(source).sortie).toBe('3 reste 2\nnord\nnord\n');
  });

  it('refuse une décomposition de taille différente', () => {
    expect(erreursDe(avec('variable (premier, second, troisieme) = (3, "nord")', 'afficher premier')).join('\n')).toMatch(/tuple.*2.*3/i);
  });

  it.each([0, 3])('refuse la position %s hors du tuple', (position) => {
    expect(erreursDe(avec('variable point = (3, "nord")', `afficher element ${position} de point`)).join('\n')).toMatch(/position.*tuple/i);
  });
});

describe('les cas limites', () => {
  it('choisit le premier instant d’une heure répétée et refuse une heure sautée', () => {
    const resultat = lancer(avec(
      'variable repetition = date et heure "2026-11-01 01:30" a "America/New_York"',
      'afficher heure de repetition a "UTC"',
      'essayer :',
      '>afficher date et heure "2026-03-08 02:30" a "America/New_York"',
      'si erreur :',
      '>afficher raison',
      'variable date_lue = "2026-02-29 08:00"',
      'essayer :',
      '>afficher date et heure date_lue a "UTC"',
      'si erreur :',
      '>afficher raison',
    ));
    expect(resultat.code).toBe(0);
    expect(resultat.sortie.split('\n')[0]).toBe('05:30');
    expect(resultat.sortie).toContain('n’existe pas dans le fuseau « America/New_York »');
    expect(resultat.sortie).toContain('AAAA-MM-JJ HH:MM');
  });

  it('conserve les fonctions sans nom, le calcul parenthésé et les éléments de liste', () => {
    const resultat = lancer(avec(
      'variable (resultat, valeurs) = ((2 + 3) * 4, transformer [2, 4] avec (n donne n * 2))',
      'afficher resultat',
      'afficher element 2 de valeurs',
    ));
    expect(resultat.sortie).toBe('20\n8\n');
  });

  it('vérifie la structure d’un type imbriqué et l’inférence de ses éléments', () => {
    const source = programme(
      'type mesure :',
      '>position : (nombre, (texte, booleen))',
      'fonction libelle avec point ((nombre, (texte, booleen))) rend texte :',
      '>rendre element 1 de (element 2 de point)',
      'programme :',
      '>variable lu = mesure avec position (3, ("nord", vrai))',
      '>afficher libelle(lu.position)',
    );
    expect(lancer(source).sortie).toBe('nord\n');
    expect(erreursDe(source.replace('"nord", vrai', '4, vrai'))).not.toEqual([]);
  });

  it('évalue une seule fois la valeur à décomposer', () => {
    const source = programme(
      'fonction produire rend (nombre, texte) :',
      '>noter "appel"',
      '>rendre (3, "nord")',
      'programme :',
      '>variable (ligne, direction) = produire()',
      '>afficher "{ligne} {direction}"',
    );
    const resultat = lancer(source);
    expect(resultat.sortie).toBe('3 nord\n');
    expect(resultat.erreur.match(/appel/g)).toHaveLength(1);
  });

  it('refuse la position calculée d’un tuple hétérogène', () => {
    expect(erreursDe(avec('variable rang = 2', 'afficher element rang de (3, "nord")')).join('\n')).toMatch(/position.*tuple/);
  });
});

describe('sur le serveur', () => {
  const tache = (...lignes: string[]) => programme(
    'serveur "agenda" :',
    '>donnee horaire :',
    '>>heure : texte',
    '>>archive : texte',
    '>route "horaires" :',
    '>>tout le monde peut lire horaire',
    '>tous les jours a 4 h :',
    ...lignes.map((ligne) => '>>' + ligne),
  );

  it('exécute les fuseaux, les tuples et l’horodatage historique', async () => {
    const { Machine } = await import('../src/machine/machine.js');
    const machine = new Machine({ adresse: () => 'http://localhost:5173', journal: () => undefined });
    try {
      await machine.charger(tache(
        'calcul reunion = date et heure "2026-12-15 09:30" a "America/New_York"',
        'variable (lecture, archive) = (heure de reunion a "Europe/Paris", heure de l\'horodatage 0)',
        'creer horaire avec heure = lecture et archive = archive',
      ));
      expect(machine.erreurs).toBe('');
      expect(await machine.serveur!.lancerTache(machine.serveur!.etat().taches[0])).toEqual({ ok: true });
      const lecture = await machine.traiter({ methode: 'GET', chemin: '/api/horaires', requete: new URLSearchParams(), entetes: {} });
      const archive = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(0));
      expect(JSON.parse(String(lecture.corps))).toMatchObject([{ heure: '15:30', archive }]);
    } finally { machine.arreter(); }
  });

  it('vérifie le fuseau écrit et la taille de la décomposition', () => {
    expect(erreursDe(tache('calcul lecture = heure de maintenant a "Asia/Tokio"')).join('\n')).toContain('Asia/Tokyo');
    expect(erreursDe(tache('variable (ligne, colonne, niveau) = (2, 4)')).join('\n')).toMatch(/tuple.*2.*3/);
  });
});

it('un champ de donnée peut annoncer un tuple et garder ses deux types', async () => {
  const { Machine } = await import('../src/machine/machine.js');
  const source = programme(
    'serveur "agenda" :',
    '>donnee lieu :',
    '>>coordonnees : (nombre, texte)',
    '>route "lieux" :',
    '>>tout le monde peut lire lieu',
    '>tous les jours a 4 h :',
    '>>creer lieu avec coordonnees = (3, "nord")',
    'page "agenda" :',
    '>variable lieux = []',
    '>quand la page se charge :',
    '>>envoyer requete vers "lieux" dans lieux',
    '>pour chaque lieu dans lieux :',
    '>>texte "{element 2 de lieu.coordonnees}"',
  );
  const machine = new Machine({ adresse: () => 'http://localhost:5173', journal: () => undefined });
  try {
    await machine.charger(source);
    expect(machine.erreurs).toBe('');
    expect(await machine.serveur!.lancerTache(machine.serveur!.etat().taches[0])).toEqual({ ok: true });
    const lieux = await machine.traiter({ methode: 'GET', chemin: '/api/lieux', requete: new URLSearchParams(), entetes: {} });
    expect(JSON.parse(String(lieux.corps))).toMatchObject([{ coordonnees: { element1: 3, element2: 'nord' } }]);
  } finally { machine.arreter(); }
});

it('partage la valeur initiale à décomposer dans les vues Swift et React', async () => {
  const { compiler } = await import('../src/compilateur.js');
  const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
  const { genererProjetWeb } = await import('../src/cibles/web/projet.js');
  const source = programme(
    'fonction paire avec entree (nombre) rend (nombre, texte) :',
    '>rendre (entree, "nord")',
    'page "agenda" :',
    '>variable (position, direction) = paire(3)',
    '>texte "{position} {direction}"',
    '>texte "{fuseau horaire}"',
  );
  expect(erreursDe(source)).toEqual([]);
  const application = compiler(source).application!;
  const options = { nom: 'agenda', source: 'agenda.humalis', adresse: 'https://exemple.test' };
  const swift = genererProjetApple(application, options);
  expect(swift.diagnostics).toEqual([]);
  const codeSwift = swift.fichiers.get('Agenda/Pages/PageAgenda.swift')!;
  expect(codeSwift.match(/paire\(entree: 3\)/g)).toHaveLength(1);
  expect(codeSwift).toMatch(/let position: Double = humalisTuple\d+\.element1/);
  const codeReact = genererProjetWeb(application, options).get('src/pages/Agenda.tsx')!;
  expect(codeReact).toContain('useState(() => paire(3))');
  expect(codeReact).toContain('fuseauHoraireHumalis()');
});
