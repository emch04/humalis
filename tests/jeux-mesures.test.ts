// Mesures de la scène et profileur des jeux (niveau 6, phrase 59) :
// - montrer les mesures de la scene       (dans une scène 2d ou 3d)
// - mesures de la scene                   (fiche des 8 mesures ; moyenne glissante 500 ms)
// - mesures de la scene "nom"             (quand la page a plusieurs scènes)
// - option --mesurer                      (humalis compile et humalis lancer)
// - humalis profiler jeu.humalis --cible web --duree 15
// - sans la phrase ni --mesurer : zéro compteur compilé.
import { describe, it, expect } from 'vitest';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import type { SceneRI } from '../src/ri/jeux.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compilerPourLaMachine } from '../src/machine/noyau.js';
import {
  FENETRE_MESURES_MS,
  MesuresFenetre,
  placeBandeauMesures,
  texteBandeauMesures,
  filtrerMesures,
  emploieLesMesures,
} from '../src/cibles/commun/mesures-scene.js';
import { analyserProfilJeu, rapportDuProfilJeu } from '../src/outils/profiler-jeu.js';

const erreursDe = (source: string) =>
  compiler(source)
    .diagnostics.filter((d) => d.gravite === 'erreur' && d.categorie !== 'accessibilite')
    .map((d) => d.message);

const page3d = (lignesScene: string[], avant: string[] = [], apres: string[] = []) =>
  programme(
    'page "course" :',
    '>variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1 et profondeur 4',
    '>variable qualite = 3',
    ...avant.map((l) => `>${l}`),
    '>scene 3d "course" de 960 par 540 avec description "Une voiture sur un circuit" :',
    '>>camera qui suit voiture a 7 metres derriere',
    '>>cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4 avec couleur rouge',
    ...lignesScene.map((l) => `>>${l}`),
    ...apres.map((l) => `>${l}`),
  );

const page2d = (lignesScene: string[], apres: string[] = []) =>
  programme(
    'page "jeu" :',
    '>variable x = 10',
    '>variable qualite = 3',
    '>scene "terrain" de 800 par 600 avec description "Le terrain" :',
    '>>rectangle a x, 10 de 40 par 40 avec couleur bleu',
    ...lignesScene.map((l) => `>>${l}`),
    ...apres.map((l) => `>${l}`),
  );

const scenesRI = (source: string): SceneRI[] => {
  const res = compiler(source);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return res.application!.ecrans[0]!.vue.filter((n): n is SceneRI => n.type === 'scene');
};

describe('phrase 59 : syntaxe, analyse et RI de « montrer les mesures de la scene » et « mesures de la scene »', () => {
  it('accepte la phrase validée dans une scène 3d et lit les 8 champs de la fiche', () => {
    const source = page3d(
      ['montrer les mesures de la scene'],
      [],
      [
        'a chaque image :',
        '>variable perf = mesures de la scene',
        '>si perf.images_par_seconde est inferieur a 30 :',
        '>>changer qualite par 1',
        '>variable somme = perf.duree_ms + perf.logique_ms + perf.physique_ms + perf.dessin_ms + perf.appels + perf.triangles + perf.textures_mo',
      ],
    );
    expect(erreursDe(source)).toEqual([]);
    const [scene] = scenesRI(source);
    expect(scene?.bandeauMesures).toBe(true);
    expect(scene?.mesurer).toBe(true);
  });

  it('accepte aussi dans une scène 2d et avec accent sur scène', () => {
    const source = page2d(
      ['montrer les mesures de la scène'],
      [
        'a chaque image :',
        '>variable p = mesures de la scène',
        '>si p.duree_ms est superieur a 16 :',
        '>>changer qualite par 1',
      ],
    );
    expect(erreursDe(source)).toEqual([]);
    const [scene] = scenesRI(source);
    expect(scene?.bandeauMesures).toBe(true);
    expect(scene?.mesurer).toBe(true);
  });

  it('active les compteurs sans bandeau quand seul « mesures de la scene » est lu', () => {
    const source = page2d([], [
      'a chaque image :',
      '>variable p = mesures de la scene',
      '>si p.images_par_seconde est inferieur a 30 :',
      '>>changer qualite par 1',
    ]);
    expect(erreursDe(source)).toEqual([]);
    const [scene] = scenesRI(source);
    expect(scene?.bandeauMesures).toBeUndefined();
    expect(scene?.mesurer).toBe(true);
  });

  it('n’active ni bandeau ni compteurs sans la phrase', () => {
    const [scene] = scenesRI(page2d([]));
    expect(scene?.bandeauMesures).toBeUndefined();
    expect(scene?.mesurer).toBeUndefined();
  });

  it('accepte « mesures de la scene "nom" » quand une page a plusieurs scènes', () => {
    const source = programme(
      'page "double" :',
      '>variable fps = 0',
      '>scene "gauche" de 400 par 300 avec description "Scène de gauche" :',
      '>>rectangle a 0, 0 de 20 par 20 avec couleur rouge',
      '>scene "droite" de 400 par 300 avec description "Scène de droite" :',
      '>>rectangle a 0, 0 de 20 par 20 avec couleur bleu',
      '>a chaque image :',
      '>>variable perf = mesures de la scene "droite"',
      '>>changer fps par perf.images_par_seconde',
    );
    expect(erreursDe(source)).toEqual([]);
    const [gauche, droite] = scenesRI(source);
    expect(gauche?.mesurer).toBeUndefined();
    expect(droite?.mesurer).toBe(true);
  });

  it('refuse « mesures de la scene » sans nom quand la page a plusieurs scènes', () => {
    const source = programme(
      'page "double" :',
      '>variable fps = 0',
      '>scene "gauche" de 400 par 300 avec description "Scène de gauche" :',
      '>>rectangle a 0, 0 de 20 par 20 avec couleur rouge',
      '>scene "droite" de 400 par 300 avec description "Scène de droite" :',
      '>>rectangle a 0, 0 de 20 par 20 avec couleur bleu',
      '>a chaque image :',
      '>>variable perf = mesures de la scene',
      '>>changer fps par perf.images_par_seconde',
    );
    expect(erreursDe(source).some((m) => m.includes('plusieurs scènes'))).toBe(true);
  });

  it('refuse « montrer les mesures de la scene » hors d’une scène', () => {
    const source = programme(
      'page "jeu" :',
      '>montrer les mesures de la scene',
      '>scene "terrain" de 800 par 600 avec description "Le terrain" :',
      '>>rectangle a 0, 0 de 20 par 20 avec couleur bleu',
    );
    expect(erreursDe(source).some((m) => m.includes('montrer les mesures de la scene'))).toBe(true);
  });

  it('refuse deux « montrer les mesures de la scene » dans la même scène', () => {
    const source = page2d(['montrer les mesures de la scene', 'montrer les mesures de la scene']);
    expect(erreursDe(source).some((m) => m.includes('une seule fois'))).toBe(true);
  });

  it('refuse « montrer les mesures de la scene » dans un « si » d’une scène', () => {
    const source = page2d(['si qualite est superieur a 1 :', '>montrer les mesures de la scene']);
    expect(erreursDe(source).some((m) => m.includes('directement dans la scène'))).toBe(true);
  });

  it('refuse « mesures de la scene » sur une page sans scène ou avec un nom inconnu', () => {
    const sansScene = programme(
      'page "vide" :',
      '>variable fps = 0',
      '>bouton "Lire"',
      '>quand l\'utilisateur clique sur "Lire" :',
      '>>variable perf = mesures de la scene',
      '>>changer fps par perf.images_par_seconde',
    );
    expect(erreursDe(sansScene).some((m) => m.includes('n’en a pas'))).toBe(true);

    const nomInconnu = page2d([], [
      'a chaque image :',
      '>variable perf = mesures de la scene "inconnue"',
      '>changer qualite par perf.images_par_seconde',
    ]);
    expect(erreursDe(nomInconnu).some((m) => m.includes('aucune scène ne s’appelle'))).toBe(true);
  });

  it('refuse « mesures de la scene » dans une fonction ou dans l’affichage hors scène', () => {
    const dansVue = page2d([], ['texte "{mesures de la scene}"']);
    expect(erreursDe(dansVue).some((m) => m.includes('se lit dans un événement'))).toBe(true);

    const dansFonction = programme(
      'fonction lire_fps :',
      '>variable p = mesures de la scene',
      '>rendre p.images_par_seconde',
      'page "jeu" :',
      '>scene "terrain" de 800 par 600 avec description "Le terrain" :',
      '>>rectangle a 0, 0 de 20 par 20 avec couleur bleu',
    );
    expect(erreursDe(dansFonction).some((m) => m.includes('pas dans une fonction'))).toBe(true);
  });

  it('ne casse ni « montrer fenetre » ni une variable nommée « mesures »', () => {
    const source = programme(
      'page "test" :',
      '>variable mesures = [1, 2, 3]',
      '>fenetre "Aide" avec nom "aide" :',
      '>>texte "Bonjour"',
      '>bouton "Ouvrir"',
      '>quand l\'utilisateur clique sur "Ouvrir" :',
      '>>montrer "aide"',
    );
    expect(erreursDe(source)).toEqual([]);
  });

  it('refuse des mots en trop après « montrer les mesures de la scene »', () => {
    const source = page2d(['montrer les mesures de la scene vite']);
    expect(erreursDe(source).some((m) => m.includes('est de trop'))).toBe(true);
  });

  it('compile l’exemple exemples/jeux/mesures.humalis sur les quatre plateformes sans erreur', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync('exemples/jeux/mesures.humalis', 'utf8');
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = res.application!;
    expect(genererProjetMoteur(app, { nom: 'mesures', source: 'mesures.humalis' }).has('src/humalis/mesures.js')).toBe(true);
    for (const gen of [genererProjetApple, genererProjetAndroid, genererProjetWindows]) {
      const r = gen(app, { nom: 'mesures', source: 'mesures.humalis' });
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    }
  });
});

describe('module commun : moyenne glissante 500 ms, placement et zéro coût', () => {
  it('calcule la moyenne glissante sur une demi-seconde (500 ms)', () => {
    expect(FENETRE_MESURES_MS).toBe(500);
    const f = new MesuresFenetre();
    // 3 images espacées de 20 ms dans les 500 ms -> ~50 img/s.
    f.ajouter(100, { dureeMs: 20, logiqueMs: 2, physiqueMs: 3, dessinMs: 10, appels: 12, triangles: 3000, texturesMo: 4.5, corpsActifs: 6 });
    f.ajouter(120, { dureeMs: 20, logiqueMs: 4, physiqueMs: 1, dessinMs: 8, appels: 14, triangles: 5000, texturesMo: 4.5, corpsActifs: 6 });
    const m1 = f.resume();
    expect(m1.imagesParSeconde).toBe(50);
    expect(m1.dureeMs).toBe(20);
    expect(m1.logiqueMs).toBe(3);
    expect(m1.physiqueMs).toBe(2);
    expect(m1.dessinMs).toBe(9);
    expect(m1.appels).toBe(13);
    expect(m1.triangles).toBe(4000);
    expect(m1.texturesMo).toBe(4.5);
    expect(m1.corpsActifs).toBe(6);

    // 600 ms plus tard : les anciens échantillons sortent de la fenêtre.
    f.ajouter(700, { dureeMs: 10, logiqueMs: 1, physiqueMs: 0, dessinMs: 4, appels: 5, triangles: 1000, texturesMo: 2.25, corpsActifs: 0 });
    const m2 = f.resume();
    expect(m2.imagesParSeconde).toBe(100);
    expect(m2.dureeMs).toBe(10);
    expect(m2.appels).toBe(5);
    expect(m2.triangles).toBe(1000);
    expect(m2.texturesMo).toBe(2.25);
  });

  it('choisit haut-droite par défaut et une autre place libre si par-dessus occupe haut-droite', () => {
    expect(placeBandeauMesures([])).toBe('haut-droite');
    expect(placeBandeauMesures(['haut-gauche', 'bas-droite'])).toBe('haut-droite');
    expect(placeBandeauMesures(['haut-droite'])).toBe('haut-gauche');
    expect(placeBandeauMesures(['haut-droite', 'haut-gauche'])).toBe('bas-droite');
  });

  it('met en forme un texte lisible par écran et lecteurs d’écran', () => {
    const texte = texteBandeauMesures({
      imagesParSeconde: 60,
      dureeMs: 16.4,
      logiqueMs: 1.2,
      physiqueMs: 2.1,
      dessinMs: 4.5,
      appels: 24,
      triangles: 12400,
      texturesMo: 8.5,
      corpsActifs: 5,
    });
    expect(texte).toContain('60 img/s');
    expect(texte).toContain('16,4 ms');
    expect(texte).toContain('Logique');
    expect(texte).toContain('Physique');
    expect(texte).toContain('Dessin');
    expect(texte).toContain('24 appels');
    expect(texte).toContain('triangles');
    expect(texte).toContain('8,5 Mo');
    expect(texte).toContain('5 corps');
  });

  it('supprime totalement les marqueurs de comptage quand inactif', () => {
    const brut = [
      'const x = 1;',
      '// @mesures:debut',
      'compteurAppels++;',
      '// @mesures:fin',
      'draw(); // @mesures',
      'const y = 2;',
    ].join('\n');
    expect(filtrerMesures(brut, false)).toBe('const x = 1;\nconst y = 2;');
    expect(filtrerMesures(brut, true)).toContain('compteurAppels++;');
    expect(filtrerMesures(brut, true)).not.toContain('@mesures');
  });
});

describe('zéro coût et génération sur les quatre plateformes', () => {
  const sourceSans = page3d([], [], ['a chaque image :', '>changer qualite par qualite']);
  const sourceAvec = page3d(
    ['montrer les mesures de la scene'],
    [],
    [
      'a chaque image :',
      '>variable perf = mesures de la scene',
      '>si perf.images_par_seconde est inferieur a 30 :',
      '>>changer qualite par 1',
    ],
  );

  it('n’émet aucun compteur ni module de mesures sans la phrase ni --mesurer (4 plateformes)', () => {
    const app = compiler(sourceSans).application!;
    expect(emploieLesMesures(app)).toBe(false);

    const web = genererProjetMoteur(app, { nom: 'course', source: 'course.humalis' });
    expect(web.has('src/humalis/mesures.js')).toBe(false);
    expect(web.get('src/humalis/jeux.js')).not.toContain('mesuresScene');
    expect(web.get('src/humalis/jeux3d.js')).not.toContain('enregistrerImageMesures');

    const apple = genererProjetApple(app, { nom: 'course', source: 'course.humalis' }).fichiers;
    expect([...apple.keys()].some((k) => k.endsWith('Humalis/Mesures.swift'))).toBe(false);
    const jeux3dSwift = [...apple.entries()].find(([k]) => k.endsWith('Humalis/Jeux3D.swift'))?.[1] ?? '';
    expect(jeux3dSwift).not.toContain('MesuresHumalis');

    const android = genererProjetAndroid(app, { nom: 'course', source: 'course.humalis' }).fichiers;
    expect([...android.keys()].some((k) => k.endsWith('Mesures.kt'))).toBe(false);
    const jeux3dKt = [...android.entries()].find(([k]) => k.endsWith('Jeux3D.kt'))?.[1] ?? '';
    expect(jeux3dKt).not.toContain('MesuresHumalis');

    const windows = genererProjetWindows(app, { nom: 'course', source: 'course.humalis' }).fichiers;
    expect(windows.has('Humalis/Mesures.cs')).toBe(false);
    expect(windows.get('Humalis/Jeux3D.cs')).not.toContain('MesuresHumalis');
  });

  it('émet les compteurs, la lecture des 8 champs et le bandeau sur les quatre plateformes', () => {
    const app = compiler(sourceAvec).application!;
    expect(emploieLesMesures(app)).toBe(true);

    const web = genererProjetMoteur(app, { nom: 'course', source: 'course.humalis' });
    expect(web.has('src/humalis/mesures.js')).toBe(true);
    expect(web.get('src/humalis/jeux3d.js')).toContain('enregistrerImageMesures');
    const pageWeb = [...web.entries()].find(([k]) => k.endsWith('.js') && k.includes('couches/'))?.[1] ?? '';
    expect(pageWeb).toContain('jeuMesures(');
    expect(pageWeb).toContain('bandeauMesures');

    const apple = genererProjetApple(app, { nom: 'course', source: 'course.humalis' }).fichiers;
    expect([...apple.keys()].some((k) => k.endsWith('Humalis/Mesures.swift'))).toBe(true);
    const jeux3dSwift = [...apple.entries()].find(([k]) => k.endsWith('Humalis/Jeux3D.swift'))?.[1] ?? '';
    expect(jeux3dSwift).toContain('MesuresHumalis');

    const android = genererProjetAndroid(app, { nom: 'course', source: 'course.humalis' }).fichiers;
    expect([...android.keys()].some((k) => k.endsWith('Mesures.kt'))).toBe(true);
    // Le bandeau est appelé depuis les pages : Mesures.kt doit être dans le même paquet Kotlin qu'elles.
    const mesuresKt = [...android.entries()].find(([k]) => k.endsWith('Mesures.kt'))?.[1] ?? '';
    expect(mesuresKt).toMatch(/^package [a-z][\w.]*$/m);
    expect(mesuresKt).not.toContain('PAQUET');
    const jeux3dKt = [...android.entries()].find(([k]) => k.endsWith('Jeux3D.kt'))?.[1] ?? '';
    expect(jeux3dKt).toContain('MesuresHumalis');

    const windows = genererProjetWindows(app, { nom: 'course', source: 'course.humalis' }).fichiers;
    expect(windows.has('Humalis/Mesures.cs')).toBe(true);
    expect(windows.get('Humalis/Jeux3D.cs')).toContain('MesuresHumalis');
  });

  it('active le bandeau partout avec l’option --mesurer sans toucher au fichier (compile et lancer)', () => {
    const app = compiler(sourceSans).application!;
    const web = genererProjetMoteur(app, { nom: 'course', source: 'course.humalis', mesurer: true });
    expect(web.has('src/humalis/mesures.js')).toBe(true);
    const pageWeb = [...web.entries()].find(([k]) => k.endsWith('.js') && k.includes('couches/'))?.[1] ?? '';
    expect(pageWeb).toContain('bandeauMesures');

    const apple = genererProjetApple(app, { nom: 'course', source: 'course.humalis', mesurer: true }).fichiers;
    expect([...apple.keys()].some((k) => k.endsWith('Humalis/Mesures.swift'))).toBe(true);

    const android = genererProjetAndroid(app, { nom: 'course', source: 'course.humalis', mesurer: true }).fichiers;
    expect([...android.keys()].some((k) => k.endsWith('Mesures.kt'))).toBe(true);

    const windows = genererProjetWindows(app, { nom: 'course', source: 'course.humalis', mesurer: true }).fichiers;
    expect(windows.has('Humalis/Mesures.cs')).toBe(true);

    const machine = compilerPourLaMachine({ source: sourceSans, adresse: 'http://localhost:5173', mesurer: true });
    expect(machine.ok).toBe(true);
    if (machine.ok) expect(machine.programme.fichiers.has('src/humalis/mesures.js')).toBe(true);
  });
});

describe('profileur de jeux : analyse et rapport en français', () => {
  it('repère les images > 16,6 ms, les modèles lourds, les textures lourdes et les lignes coûteuses', () => {
    const profil = analyserProfilJeu({
      dureeDemandee: 15,
      images: [
        { numero: 1, t: 16, dureeMs: 12.1, logiqueMs: 1.0, physiqueMs: 1.5, dessinMs: 4.2, appels: 18, triangles: 24000, texturesMo: 12.5, corpsActifs: 4 },
        { numero: 2, t: 38, dureeMs: 22.4, logiqueMs: 8.5, physiqueMs: 2.1, dessinMs: 9.8, appels: 42, triangles: 84000, texturesMo: 12.5, corpsActifs: 4 },
        { numero: 3, t: 54, dureeMs: 15.8, logiqueMs: 1.2, physiqueMs: 1.4, dessinMs: 5.0, appels: 20, triangles: 24000, texturesMo: 12.5, corpsActifs: 4 },
        { numero: 4, t: 84, dureeMs: 30.2, logiqueMs: 14.0, physiqueMs: 3.0, dessinMs: 11.2, appels: 50, triangles: 90000, texturesMo: 12.5, corpsActifs: 4 },
      ],
      modeles: [
        { nom: 'sapin.glb', trianglesParInstance: 1200, instances: 50, trianglesTotaux: 60000 },
        { nom: 'voiture.glb', trianglesParInstance: 18000, instances: 1, trianglesTotaux: 18000 },
      ],
      textures: [
        { nom: 'herbe.png', octets: 8 * 1024 * 1024, largeur: 2048, hauteur: 1024 },
        { nom: 'roche.ktx2', octets: 2 * 1024 * 1024, largeur: 1024, hauteur: 1024 },
      ],
      lignes: [
        { lieu: { fichier: 'jeu.humalis', ligne: 18 }, propre: 145.2, texte: 'pour chaque b dans briques :' },
      ],
    });
    expect(profil.nbImages).toBe(4);
    expect(profil.imagesLentes.length).toBe(2);
    expect(profil.imagesLentes[0]?.numero).toBe(4);
    expect(profil.modeles[0]?.nom).toBe('sapin.glb');
    expect(profil.textures[0]?.nom).toBe('herbe.png');

    const rapport = rapportDuProfilJeu(profil, 'jeu.humalis');
    expect(rapport).toContain('jeu.humalis');
    expect(rapport).toContain('16,6 ms');
    expect(rapport).toContain('sapin.glb');
    expect(rapport).toContain('herbe.png');
    expect(rapport).toContain('jeu.humalis:18');
  });
});
