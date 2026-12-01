import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { verifierAppareilPourLaCible } from '../src/cibles/appareil.js';
import { Machine } from '../src/machine/machine.js';
import { lireApiExterne } from '../src/cibles/serveur/api-externe.js';
import { programme, erreurs, avertissements } from './analyse/aide.js';

// Les défauts trouvés par l'audit des 44 domaines (30 novembre 2026), chacun avec l'essai qui les garde corrigés.

const cli = new URL('../dist/cli.js', import.meta.url).pathname;

/** Le programme écrit dans un dossier neuf, avec sa carte des lignes (comme « humalis compile »), puis lancé par Node. */
function lancer(source: string, env: Record<string, string> = {}) {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-audit-'));
  try {
    writeFileSync(join(dossier, 'essai.humalis'), source);
    const compile = spawnSync(process.execPath, [cli, 'compile', 'essai.humalis', '--cible', 'programme', '--sortie', 'sortie'], { cwd: dossier, encoding: 'utf8' });
    expect(compile.status, compile.stderr).toBe(0);
    const fini = spawnSync(process.execPath, ['sortie/programme.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, ...env } });
    return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!;
};

// Ces essais lancent le compilateur puis le programme produit : sous la charge de la suite complète, 5 s ne suffisent pas.
describe('le langage', { timeout: 60_000 }, () => {
  it('une constante du haut du fichier vaut aussi dans les fonctions et dans « programme : »', () => {
    const r = lancer(programme('constante tva = 20', 'constante taux = tva / 100', '', 'fonction ttc avec p (nombre) rend nombre :', '>rendre p + p * taux', '', 'programme :', '>afficher ttc(100)', '>afficher "{tva} %"'));
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe('120\n20 %\n');
    // Une valeur reçue du même nom cache la constante.
    expect(erreurs(programme('constante tva = 20', '', 'fonction f avec tva :', '>rendre tva * 2', '', 'programme :', '>afficher f(3)'))).toEqual([]);
  });

  it('« retirer » dans un dictionnaire est refusé à la compilation, et dit clairement à l’exécution', () => {
    expect(erreurs(programme('programme :', '>variable d = dictionnaire vide', '>retirer "a" de d'))[0]).toContain('« d » est un dictionnaire ; on ne peut ajouter ou retirer que dans une liste');
    const r = lancer(programme('fonction vider avec d :', '>variable copie = d', '>retirer "a" de copie', '>rendre copie', '', 'programme :', '>variable d = dictionnaire vide', '>changer valeur de "a" dans d par 1', '>afficher vider(d)'));
    expect(r.erreur).toContain('« retirer … de … » enlève une valeur d’une liste ; ce n’en est pas une.');
    expect(r.erreur).not.toContain('indexOf');
  });

  it('[3,1,2] prévient : la virgule collée fait un nombre à virgule', () => {
    expect(avertissements(programme('programme :', '>variable l = [3,1,2]', '>afficher nombre de l')).join('\n')).toContain('[3,1,2] contient 3,1 et 2');
    expect(avertissements(programme('programme :', '>variable l = [3, 1, 2]', '>variable p = [1,5, 2,5]', '>afficher nombre de l + nombre de p'))).toEqual([]);
  });

  it('« non (…) » et « non d a la cle … » se lisent', () => {
    const r = lancer(programme('programme :', '>variable x = 1', '>variable d = dictionnaire vide', '>changer valeur de "a" dans d par 1',
      '>si non (x est superieur a 2) :', '>>afficher "petit"',
      '>si non d a la cle "b" :', '>>afficher "pas de b"',
      '>si non (d a la cle "b" ou x est egal a 5) :', '>>afficher "ni l’un ni l’autre"',
      '>si d a la cle "a" et non d a la cle "b" :', '>>afficher "a seul"'));
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe('petit\npas de b\nni l’un ni l’autre\na seul\n');
  });

  it('« {pi} » seul dans un texte', () => {
    expect(lancer(programme('programme :', '>afficher "{pi}"')).sortie).toBe('3,142\n');
  });

  it('un mot inconnu au milieu d’une ligne est nommé, pas le mot qui le suit', () => {
    const message = (source: string) => compiler(source).diagnostics.map((d) => d.message).join('\n');
    expect(message(programme('programme :', '>afficher cotangente de 1'))).toContain('« cotangente » n\'est pas une opération de Humalis');
    expect(message(programme('programme :', '>afficher "a" "b"'))).toContain('« "b" » est de trop sur cette ligne, après « "a" »');
  });
});

describe('le programme en ligne de commande', { timeout: 60_000 }, () => {
  it('une erreur montre sa ligne Humalis, et un champ lu sur rien est dit en français', () => {
    expect(lancer(programme('programme :', '>variable l = [1, 2]', '>afficher element 5 de l')).erreur).toBe('Erreur, ligne 3 : « element 5 de … » : la liste a 2 éléments, de la position 1 à 2.\n');
    const rien = lancer(programme('fonction nom_de avec f :', '>rendre f.nom', '', 'programme :', '>variable x = rien', '>afficher nom_de(x)'));
    expect(rien.erreur).toBe('Erreur, ligne 2 : « nom » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».\n');
    expect(rien.code).toBe(1);
  });

  it('« noter » écrit sur la sortie d’erreur avec sa ligne, et se tait en production', () => {
    const source = programme('fonction double avec n :', '>noter n', '>rendre n * 2', '', 'programme :', '>noter "début"', '>afficher double(2)');
    const r = lancer(source);
    expect(r.sortie).toBe('4\n');
    expect(r.erreur).toBe('[essai.humalis:6] début\n[essai.humalis:2] n = 2\n');
    expect(lancer(source, { NODE_ENV: 'production' }).erreur).toBe('');
  });

  it('humalis tester accepte un fichier d’essais seul, et dit quand un dossier n’est pas un projet', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-audit-essais-'));
    try {
      writeFileSync(join(dossier, 'calcul.test.humalis'), programme('fonction double avec n :', '>rendre n * 2', '', 'test "double" :', '>verifier que double(2) vaut 4'));
      const seul = spawnSync(process.execPath, [cli, 'tester', 'calcul.test.humalis'], { cwd: dossier, encoding: 'utf8' });
      expect(seul.stdout).toBe('✓ calcul.test.humalis, ligne 5, test « double » : vaut 4\n1 réussie, 0 échouée.\n');
      const sansProjet = spawnSync(process.execPath, [cli, 'tester', '.'], { cwd: dossier, encoding: 'utf8' });
      expect(sansProjet.status).toBe(1);
      expect(sansProjet.stderr).toContain('n\'est pas un projet Humalis');
      expect(sansProjet.stderr).not.toContain('ENOENT');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('le web et la machine', () => {
  it('statique : le script du thème garde sa variable pour lui (langues et thème modifiable ensemble)', () => {
    const app = application(programme('langues : francais, anglais', 'page "accueil" :', '>titre "Salut" en anglais "Hi"', '>bouton "Thème" en anglais "Theme"', '>quand l\'utilisateur clique sur "Thème" :', '>>basculer theme'));
    const index = genererProjetStatique(app, { nom: 'a', source: 'a.humalis' }).get('index.html')!;
    expect(index).toContain('<script>(function(){try{var t=localStorage');
  });

  it('humalis lancer sert les pages « avec adresse par langue » sous /en/', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173', lireApiExterne, journal: () => undefined });
    await machine.charger(programme('langues : francais, anglais avec adresse par langue', '', 'page "accueil" :', '>titre "Salut" en anglais "Hi"', '', 'page "menu" :', '>titre "Menu" en anglais "Menu"'));
    try {
      for (const chemin of ['/en/', '/en', '/en/menu']) {
        const r = await machine.traiter({ methode: 'GET', chemin, requete: new URLSearchParams(), entetes: {} });
        expect(r.statut, chemin).toBe(200);
        expect(String(r.corps)).toContain('<html lang="en"');
      }
    } finally {
      machine.arreter();
    }
  });

  it('la machine dit que la double authentification et les clés d’accès restent en mémoire', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173', lireApiExterne, journal: () => undefined });
    await machine.charger(programme('serveur "s" :', '>connexion par cle d\'acces', '>double authentification', '>donnee note :', '>>titre : texte', '>route "notes" :', '>>connecte peut lire note', '', 'page "a" :', '>titre "A"'));
    try {
      const limite = machine.serveur!.limites.find((l) => l.fonction === 'double authentification et clés d’accès');
      expect(limite?.traitement).toBe('memoire');
      // Sans session, l'état du code se refuse comme sur le serveur produit (machine-securite.test.ts joue le reste).
      expect((await machine.traiter({ methode: 'GET', chemin: '/auth/double', requete: new URLSearchParams(), entetes: {} })).statut).toBe(401);
    } finally {
      machine.arreter();
    }
  });
});

describe('les cibles natives', () => {
  const APPAREILS = programme('page "accueil" :', '>titre "A"', '>sur telephone :', '>>texte "petit"', '>sur ordinateur :', '>>texte "grand"');

  it('Android : « sur telephone » ne montre le bloc que sur un téléphone', () => {
    const code = [...genererProjetAndroid(application(APPAREILS), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(code).toContain('SurAppareilHumalis(listOf("telephone")) {');
    expect(code).toContain('fun SurAppareilHumalis(appareils: List<String>, contenu: @Composable () -> Unit) {');
  });

  it('Windows : seul « sur ordinateur » s’affiche, sans avertissement', () => {
    const projet = genererProjetWindows(application(APPAREILS), { nom: 'a', source: 'a.humalis' });
    const code = [...projet.fichiers.values()].join('\n');
    expect(code).toContain('"grand"');
    expect(code).not.toContain('"petit"');
    expect(projet.diagnostics.map((d) => d.message).join('\n')).not.toContain('s\'affiche sur Windows comme un simple bloc');
  });

  it('les fonctions de l’appareil refusées disent leur vraie ligne, et nomment le web', () => {
    const app = application(programme('page "accueil" :', '>titre "A"', '>variable cliche = rien', '>bouton "Photo"', '>quand l\'utilisateur clique sur "Photo" :', '>>photo dans cliche'));
    const [d] = verifierAppareilPourLaCible(app, 'windows');
    expect(d.ligne).toBe(6);
    expect(d.message).toContain('Apple, Android et web');
  });

  it('Android : la version et la clé de publication se donnent à la construction', () => {
    const gradle = genererProjetAndroid(application(APPAREILS), { nom: 'a', source: 'a.humalis' }).fichiers.get('app/build.gradle.kts')!;
    expect(gradle).toContain('versionCode = (project.findProperty("humalis.numero") as String?)?.toInt() ?: 1');
    expect(gradle).toContain('System.getenv("HUMALIS_ANDROID_CLE")');
  });

  it('bureau : un module JavaScript passe par le moteur Humalis', () => {
    const app = application(programme('utiliser module "Horloge" depuis "./horloge.js"', '', 'page "accueil" :', '>titre "A"', '>Horloge'));
    const fichiers = genererProjetDesktop(app, { nom: 'a', source: 'a.humalis', moteur: 'humalis', composantsReact: new Map([['./horloge.js', { nom: 'horloge.js', contenu: 'export default function monter(el) { el.textContent = "12:00"; }' }]]) });
    expect([...fichiers.keys()].some((k) => k.endsWith('externes/horloge.js'))).toBe(true);
    expect(fichiers.get('package.json') ?? '').not.toContain('"react"');
  });
});
