import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { compilerProjet } from '../src/fichiers.js';
import { genererEssais, genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC, verifierPourC } from '../src/cibles/c/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

const RACINE = resolve('.');

function lireDepuisRacine(chemin: string): string | undefined {
  const absolu = resolve(RACINE, chemin);
  return existsSync(absolu) ? readFileSync(absolu, 'utf8') : undefined;
}

function compilerDepuisRacine(source: string) {
  return compilerProjet('essai.humalis', (c) => (c === 'essai.humalis' ? source : lireDepuisRacine(c)));
}

function executerProgramme(source: string): string {
  const r = compilerDepuisRacine(source);
  const errs = r.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(errs.map((d) => `${d.fichier ?? 'essai'}:${d.ligne} : ${d.message}`)).toEqual([]);
  const fichiers = genererProgramme(r.application!, { nom: 'essai', source: 'essai.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-paquets-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), fichiers.get('programme.mjs')!);
    return execFileSync('node', [join(dossier, 'programme.mjs')], { encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

function executerEssaisHumalis(cheminPaquet: string): { total: number; echoues: number } {
  const source = readFileSync(resolve(RACINE, cheminPaquet), 'utf8');
  const r = compilerProjet(cheminPaquet, (c) => (c === cheminPaquet ? source : lireDepuisRacine(c)));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  const script = genererEssais(r.application!, { nom: cheminPaquet, source: cheminPaquet });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-essais-paquet-'));
  try {
    writeFileSync(join(dossier, 'essais.mjs'), script);
    const sortie = execFileSync('node', [join(dossier, 'essais.mjs')], { encoding: 'utf8' });
    const lignes = sortie.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as { essai: string; ligne: number; reussie: boolean; message: string });
    const echoues = lignes.filter((l) => !l.reussie);
    expect(echoues).toEqual([]);
    return { total: lignes.length, echoues: echoues.length };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('bibliothèques officielles — cohérence des paquets', () => {
  for (const nom of ['@humalis/validation', '@humalis/calcul', '@humalis/interface', '@humalis/robotique', '@humalis/pilotes']) {
    it(`${nom} a un paquet.humalis, un package.json prêt pour npm, une notice et la licence`, () => {
      const dossier = join(RACINE, 'paquets', nom);
      const humalis = readFileSync(join(dossier, 'paquet.humalis'), 'utf8');
      const paquetJson = JSON.parse(readFileSync(join(dossier, 'package.json'), 'utf8')) as { name: string; version: string; license: string; repository: { directory: string }; publishConfig: { access: string } };
      // README.md : le seul nom que npm affiche sur la page d'un paquet.
      const notice = readFileSync(join(dossier, 'README.md'), 'utf8');
      expect(paquetJson.name).toBe(nom);
      expect(humalis).toContain(`paquet "${nom}" version "${paquetJson.version}"`);
      expect(paquetJson.license).toBe('SEE LICENSE IN LICENSE');
      expect(readFileSync(join(dossier, 'LICENSE'), 'utf8')).toBe(readFileSync(join(RACINE, 'LICENSE'), 'utf8'));
      expect(paquetJson.repository.directory).toBe(`paquets/${nom}`);
      expect(paquetJson.publishConfig.access).toBe('public');
      expect(notice).toContain(`utiliser paquet "${nom}"`);
      expect(notice).toContain(`npm install ${nom}`);
      expect(notice).not.toMatch(/en attente|en essai|\]\(\.\.?\//i);
    });
  }
});

describe('@humalis/validation — compilation, exécution, C et encapsulation', () => {
  const SOURCE = programme(
    'utiliser paquet "@humalis/validation" version "1.0"',
    '',
    'programme :',
    '>afficher "vide1={est_non_vide("  ok ")}"',
    '>afficher "vide0={est_non_vide("   ")}"',
    '>afficher "long1={a_longueur_entre("Bibliothèque", 3, 20)}"',
    '>afficher "long0={a_longueur_entre("ab", 3, 20)}"',
    '>afficher "int1={est_dans_intervalle(10, 0, 20)}"',
    '>afficher "int0={est_dans_intervalle(25, 0, 20)}"',
    '>afficher "espaces={nettoyer_espaces("  Bonjour   le   monde  ")}"',
    '>afficher "tronq1={tronquer("Bonjour tout le monde", 10)}"',
    '>afficher "tronq2={tronquer("Court", 10)}"',
    '>afficher "adresse={en_nom_d_adresse("Café & Thé d\'Été !")}"',
    '>afficher "mail1={est_email("camille@exemple.fr")}"',
    '>afficher "mail2={est_email("camille@sous.exemple.fr")}"',
    '>afficher "mail0a={est_email("pas-un-email")}"',
    '>afficher "mail0b={est_email("a..b@exemple.fr")}"',
    '>afficher "mail0c={est_email("a@exemple.1")}"',
    '>afficher "web1={est_adresse_web("https://humalis.dev/guide")}"',
    '>afficher "web2={est_adresse_web("http://localhost:3000")}"',
    '>afficher "web0={est_adresse_web("javascript:alert(1)")}"',
    '>afficher "tel1={est_telephone("+33 6 12 34 56 78")}"',
    '>afficher "tel0={est_telephone("123")}"',
    '>afficher "mdp1={est_mot_de_passe_fort("Humalis2026")}"',
    '>variable bilan = verifier_mot_de_passe("humalis2026")',
    '>afficher "bilan={bilan.valide}|{bilan.message}"',
  );

  it('exécute toutes les validations et formats avec les résultats attendus', () => {
    const sortie = executerProgramme(SOURCE);
    expect(sortie.trim().split('\n')).toEqual([
      'vide1=true',
      'vide0=false',
      'long1=true',
      'long0=false',
      'int1=true',
      'int0=false',
      'espaces=Bonjour le monde',
      'tronq1=Bonjour t…',
      'tronq2=Court',
      'adresse=cafe-the-d-ete',
      'mail1=true',
      'mail2=true',
      'mail0a=false',
      'mail0b=false',
      'mail0c=false',
      'web1=true',
      'web2=true',
      'web0=false',
      'tel1=true',
      'tel0=false',
      'mdp1=true',
      // Le champ vrai ou faux d'une fiche s'écrit en français dans un texte (4 déc. 2026) ; un appel de fonction écrit
      // dans un texte (« {est_non_vide(…)} », plus haut) donne encore « true » : pas encore traité.
      'bilan=faux|Ajoutez au moins une majuscule.',
    ]);
  });

  it('ses propres essais écrits en Humalis passent tous', () => {
    const res = executerEssaisHumalis('paquets/@humalis/validation/paquet.humalis');
    expect(res.total).toBeGreaterThanOrEqual(2);
    expect(res.echoues).toBe(0);
  });

  it('passe sans refus sur la cible C', () => {
    const r = compilerDepuisRacine(SOURCE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourC(r.application!, 'essai.humalis')).toEqual([]);
    const fichiersC = genererProgrammeC(r.application!, { nom: 'validation', source: 'essai.humalis' });
    expect(fichiersC.has('programme.c')).toBe(true);
  });

  it('refuse l’appel d’une fonction interne depuis un projet extérieur', () => {
    const r = compilerDepuisRacine(programme(
      'utiliser paquet "@humalis/validation"',
      '',
      'programme :',
      '>afficher est_chiffre("5")',
    ));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join('\n')).toContain('est interne au paquet « @humalis/validation »');
  });
});

describe('@humalis/validation — les défauts trouvés à la relecture', () => {
  it('« nettoyer_espaces » ramène aussi les tabulations à un seul espace', () => {
    expect(executerProgramme(programme(
      'utiliser paquet "@humalis/validation" version "1.0"',
      '',
      'programme :',
      '>afficher "[{nettoyer_espaces("a\tb \t c")}]"',
    )).trim()).toBe('[a b c]');
  });

  it('« est_email » refuse une tabulation, un point au début ou à la fin du domaine, une extension d’une lettre ou avec des chiffres', () => {
    const sortie = executerProgramme(programme(
      'utiliser paquet "@humalis/validation" version "1.0"',
      '',
      'programme :',
      '>afficher est_email("camille\t@exemple.fr")',
      '>afficher est_email("camille@.exemple.fr")',
      '>afficher est_email("camille@exemple.fr.")',
      '>afficher est_email("camille@exemple.f")',
      '>afficher est_email("camille@exemple.f2")',
      '>afficher est_email("prenom.nom+liste@exemple.co.uk")',
    ));
    expect(sortie.trim().split('\n')).toEqual(['faux', 'faux', 'faux', 'faux', 'faux', 'vrai']);
  });
});

describe('@humalis/validation — le nom d’une personne (tiré de deux vrais projets)', () => {
  it('« erreur_de_nom » rend le message à afficher, ou un texte vide ; « est_nom_de_personne » dit oui ou non', () => {
    const sortie = executerProgramme(programme(
      'utiliser paquet "@humalis/validation" version "1.0"',
      '',
      'programme :',
      '>afficher "[{erreur_de_nom("  Anne-Sophie   d’Arc ", "Le prénom")}]"',
      '>afficher "[{erreur_de_nom("Œdipe Lefèvre", "Le nom")}]"',
      '>afficher "[{erreur_de_nom("J. Martin", "Le nom")}]"',
      '>afficher "[{erreur_de_nom("   ", "Le prénom")}]"',
      '>afficher "[{erreur_de_nom("R2D2", "Le nom")}]"',
      '>afficher "[{erreur_de_nom("-Martin", "Le nom")}]"',
      '>afficher "[{erreur_de_nom("Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "Le nom")}]"',
      '>afficher est_nom_de_personne("Camille Martin")',
      '>afficher est_nom_de_personne("<script>")',
    ));
    expect(sortie.trim().split('\n')).toEqual([
      '[]',
      '[]',
      '[]',
      '[Le prénom est obligatoire.]',
      '[Le nom ne peut contenir que des lettres, des espaces, des apostrophes et des traits d’union.]',
      '[Le nom ne peut contenir que des lettres, des espaces, des apostrophes et des traits d’union.]',
      '[Le nom ne peut pas dépasser 60 caractères.]',
      'vrai',
      'faux',
    ]);
  });
});

describe('une fonction inconnue : le message ne cite pas les fonctions internes d’un paquet (défaut trouvé le 1er déc.)', () => {
  it('les fonctions montrées sont proposées, jamais « est_chiffre » ni « sans_accents_bas »', () => {
    const r = compilerDepuisRacine(programme('utiliser paquet "@humalis/validation" version "1.0"', '', 'programme :', '>afficher est_courriel("x")'));
    const message = r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join('\n');
    expect(message).toContain('est_email');
    expect(message).not.toContain('est_chiffre');
    expect(message).not.toContain('sans_accents_bas');
  });
});

describe('@humalis/calcul — compilation, exécution et cible C', () => {
  const SOURCE = programme(
    'utiliser paquet "@humalis/calcul" version "1.0"',
    '',
    'programme :',
    '>afficher "borner={borner(15, 0, 10)},{borner(-3, 0, 10)},{borner(4, 0, 10)}"',
    '>afficher "interp={interpoler(10, 20, 0,25)}"',
    '>afficher "prop={proportion(15, 10, 20)},{proportion(5, 10, 10)}"',
    '>afficher "pct={pourcentage(3, 12)},{pourcentage(3, 0)}"',
    '>afficher "pas={arrondir_au_pas(13, 5)}"',
    '>afficher "med1={mediane de [10, 2, 8]}"',
    '>afficher "med2={mediane de [10, 2, 8, 4]}"',
    '>afficher "perc={centile([10, 20, 30, 40, 50], 50)},{centile([10, 20, 30, 40, 50], 25)}"',
    '>afficher "var={variance([2, 4, 4, 4, 5, 5, 7, 9])}"',
    '>afficher "ecart={ecart type de [2, 4, 4, 4, 5, 5, 7, 9]}"',
    '>afficher "etendue={etendue([5, 12, 3, 19])}"',
    '>variable s = resume_statistique([2, 4, 4, 4, 5, 5, 7, 9])',
    '>afficher "resume={s.compte}|{s.somme}|{s.moyenne}|{s.mediane}|{s.minimum}|{s.maximum}|{s.ecart_type}"',
    '>afficher "d2={distance_2d(0, 0, 3, 4)}"',
    '>afficher "d3={distance_3d(1, 2, 2, 4, 6, 2)}"',
  );

  it('calcule exactement toutes les statistiques, bornes et distances', () => {
    const sortie = executerProgramme(SOURCE);
    expect(sortie.trim().split('\n')).toEqual([
      'borner=10,0,4',
      'interp=12,5',
      'prop=0,5,0',
      'pct=25,0',
      'pas=15',
      'med1=8',
      'med2=6',
      'perc=30,20',
      'var=4',
      'ecart=2',
      'etendue=16',
      'resume=8|40|5|4,5|2|9|2',
      'd2=5',
      'd3=5',
    ]);
  });

  it('passe sans refus sur la cible C', () => {
    const r = compilerDepuisRacine(SOURCE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourC(r.application!, 'essai.humalis')).toEqual([]);
    const fichiersC = genererProgrammeC(r.application!, { nom: 'calcul', source: 'essai.humalis' });
    expect(fichiersC.has('programme.c')).toBe(true);
  });

  it('ses propres essais écrits en Humalis passent tous', () => {
    const res = executerEssaisHumalis('paquets/@humalis/calcul/paquet.humalis');
    expect(res.total).toBeGreaterThanOrEqual(2);
    expect(res.echoues).toBe(0);
  });
});

describe('@humalis/interface — compilation multi-cibles avec les trois paquets', () => {
  const APPLICATION = programme(
    'utiliser paquet "@humalis/validation" version "1.0"',
    'utiliser paquet "@humalis/calcul" version "1.0"',
    'utiliser paquet "@humalis/interface" version "1.0"',
    '',
    'page "tableau" :',
    '>variable notes = [12, 15, 18, 11, 14]',
    '>variable med = mediane de notes',
    '>variable adresse = en_nom_d_adresse("Classe de 6e A")',
    '>titre "Tableau de bord"',
    '>EnteteSection avec titre_section "Résultats" et description "Synthèse de {adresse}"',
    '>grille avec colonnes 2 et espacement moyenne :',
    '>>Indicateur avec libelle "Médiane" et valeur "{med} / 20" et detail "5 élèves"',
    '>>CarteInfo avec titre_carte "Statut" et description "Tous les bulletins sont prêts." et etiquette "Validé"',
    '>BandeauInfo avec titre_bandeau "Information" et message "Les notes sont publiées."',
    '>EtatVide avec titre_vide "Aucune alerte" et message "Tout est en ordre."',
  );

  it('compile sans erreur sur le web (moteur), statique, Apple, Android et Windows', () => {
    const r = compilerDepuisRacine(APPLICATION);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.fichier ?? 'essai'}:${d.ligne} : ${d.message}`)).toEqual([]);
    const app = r.application!;

    const moteur = genererProjetMoteur(app, { nom: 'tableau', source: 'essai.humalis' });
    expect(moteur.size).toBeGreaterThan(0);

    const statique = genererProjetStatique(app, { nom: 'tableau', source: 'essai.humalis' });
    expect(statique.get('index.html')).toContain('Tableau de bord');
    expect(statique.get('index.html')).toContain('Validé');

    const apple = genererProjetApple(app, { nom: 'tableau', source: 'essai.humalis' });
    expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const android = genererProjetAndroid(app, { nom: 'tableau', source: 'essai.humalis' });
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const windows = genererProjetWindows(app, { nom: 'tableau', source: 'essai.humalis' });
    expect(windows.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
});

describe('@humalis/robotique — compilation, exécution, PID, odométrie et cible C', () => {
  const SOURCE = programme(
    'utiliser paquet "@humalis/robotique" version "2.0"',
    '',
    'programme :',
    '>variable pid = creer_pid(2, 1 hertz, 0,5 secondes, -10, 10)',
    '>variable u1 = pid.calculer(10, 8, 500 millisecondes)',
    '>variable u2 = pid.calculer(10, 9, 0,5 secondes)',
    '>pid.reinitialiser()',
    '>variable u3 = pid.calculer(10, 0, 0,5 secondes)',
    '>afficher "pid={u1}|{u2}|{u3}"',
    '>variable controle = creer_pid(0, 1 hertz, 0 secondes, -1, 1)',
    '>variable plafond = controle.calculer(10, 0, 1 seconde)',
    '>variable plancher = controle.calculer(0, 10, 1 seconde)',
    '>variable retour = controle.calculer(0,5, 0, 1 seconde)',
    '>variable suite = controle.calculer(0,5, 0, 1 seconde)',
    '>controle.reinitialiser()',
    '>variable reprise = controle.calculer(0,5, 0, 1 seconde)',
    '>afficher "saturation={plafond}|{plancher}|{retour}|{suite}|{reprise}"',
    '>variable controle_tension = creer_pid(1, 0 hertz, 0 secondes, -1, 1)',
    '>variable correction = controle_tension.calculer(6 volts / 10 volts, 4000 millivolts / 10 volts, 20 millisecondes)',
    '>afficher "tension={correction}"',
    '>afficher "conversion={180 degres en radians}|{pi * 1 radian en degres}"',
    '>afficher "filtre={filtre_passe_bas(10, 20, 0,25)}"',
    '>afficher "fenetre={moyenne_fenetre([10, 20, 30, 40], 2)}"',
    '>afficher "morte={zone_morte(0,05, 0,1)}|{zone_morte(-0,4, 0,1)}"',
    '>afficher "rampe={rampe(0 %, 10 %, 3 %) / 1 pourcent}|{rampe(8 %, 10 %, 3 %) / 1 pourcent}|{rampe(10 %, 2 %, 3 %) / 1 pourcent}"',
    '>variable roues = vitesses_differentielles(1 metre par seconde, 2 radians par seconde, 50 centimetres)',
    '>afficher "roues={roues.gauche / 1 metre par seconde}|{roues.droite / 1 metre par seconde}"',
    '>variable depart = pose_2d avec x 0 metres et y 0 metres et angle 0 radians',
    '>variable apres = avancer_odometrie(depart, 2 metres par seconde, 2 metres par seconde, 0,5 metres, 500 millisecondes)',
    '>afficher "odo={arrondi de (apres.x / 1 metre) a 3 chiffres}|{arrondi de (apres.y / 1 metre) a 3 chiffres}|{arrondi de (apres.angle / 1 radian) a 3 chiffres}"',
    '>afficher "angle={arrondi de (normaliser_angle(3 * pi * 1 radian) / 1 radian) a 4 chiffres}"',
    '>afficher "secu={vitesse_securisee(1 metre par seconde, 0,2 metres, 0,3 metres, 1,3 metres) / 1 metre par seconde}|{vitesse_securisee(1 metre par seconde, 0,8 metres, 0,3 metres, 1,3 metres) / 1 metre par seconde}|{vitesse_securisee(-0,5 metres par seconde, 0,1 metres, 0,3 metres, 1,3 metres) / 1 metre par seconde}"',
  );

  it('exécute PID (avec état, bornage et réinitialisation), filtres, cinématique, odométrie et sécurité', () => {
    const sortie = executerProgramme(SOURCE);
    // u1: e=2, int=1, d=0 => 2*2 + 1*1 + 0 = 5
    // u2: e=1, int=1.5, d=(1-2)/0.5=-2 => 2*1 + 1*1.5 + 0.5*(-2) = 2.5
    // reset => u3: e=10, int=5, d=0 => 20 + 5 = 25 => borné à 10
    expect(sortie.trim().split('\n')).toEqual([
      'pid=5|2,5|10',
      'saturation=1|-1|0,5|1|0,5',
      'tension=0,2',
      'conversion=3,142 rad|180°',
      'filtre=12,5',
      'fenetre=35',
      'morte=0|-0,4',
      'rampe=3|10|7',
      'roues=0,5|1,5',
      'odo=1|0|0',
      'angle=3,142',
      'secu=0|0,5|-0,5',
    ]);
  });

  it('ses propres essais écrits en Humalis passent tous', () => {
    const res = executerEssaisHumalis('paquets/@humalis/robotique/paquet.humalis');
    expect(res.total).toBe(28);
    expect(res.echoues).toBe(0);
  });

  it('compile et donne les mêmes résultats en C et en Node', () => {
    const r = compilerDepuisRacine(SOURCE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourC(r.application!, 'essai.humalis')).toEqual([]);
    const fichiersC = genererProgrammeC(r.application!, { nom: 'robotique', source: 'essai.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-robotique-c-'));
    try {
      for (const [chemin, contenu] of fichiersC) {
        const cible = join(dossier, chemin);
        mkdirSync(join(cible, '..'), { recursive: true });
        writeFileSync(cible, contenu);
      }
      const srcsMaths = [...fichiersC.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
      execFileSync(process.env.CC || 'cc', ['-std=c11', '-ffp-contract=off', '-pthread', 'programme.c', 'humalis.c', ...srcsMaths, '-lm', '-o', 'robotique'], { cwd: dossier, stdio: 'pipe' });
      expect(execFileSync(join(dossier, 'robotique'), { encoding: 'utf8' })).toBe(executerProgramme(SOURCE));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it.each([
    ['vitesses_differentielles(1 metre, 2 radians par seconde, 0,5 metres)', 'une longueur'],
    ['vitesse_securisee(1 metre par seconde, 2 secondes, 0,3 metres, 1,3 metres)', 'une durée'],
    ['rampe(0 %, 10 %, 3 volts)', 'une tension'],
    ['normaliser_angle(1 metre)', 'une longueur'],
  ])('refuse une unité incompatible dans %s', (expression, dimension) => {
    const resultat = compilerDepuisRacine(programme(
      'utiliser paquet "@humalis/robotique"',
      'programme :',
      `>afficher ${expression}`,
    ));
    const erreurs = resultat.diagnostics.filter((diagnostic) => diagnostic.gravite === 'erreur');
    expect(erreurs).toHaveLength(1);
    expect(erreurs[0].message).toContain(dimension);
  });

  it('refuse une longueur à la place du pas de temps du PID', () => {
    const resultat = compilerDepuisRacine(programme(
      'utiliser paquet "@humalis/robotique"',
      'programme :',
      '>variable controle = creer_pid(1, 0 hertz, 0 secondes, -1, 1)',
      '>variable sortie = controle.calculer(0,5, 0,1, 1 metre)',
      '>afficher sortie',
    ));
    const erreurs = resultat.diagnostics.filter((diagnostic) => diagnostic.gravite === 'erreur');
    expect(erreurs).toHaveLength(1);
    expect(erreurs[0].message).toContain('une longueur');
    expect(erreurs[0].message).toContain('une durée');
  });

  it('refuse l’appel d’une fonction interne depuis un projet extérieur', () => {
    const r = compilerDepuisRacine(programme(
      'utiliser paquet "@humalis/robotique"',
      '',
      'programme :',
      '>afficher borner_valeur(5, 0, 10)',
    ));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join('\n')).toContain('est interne au paquet « @humalis/robotique »');
  });
});
