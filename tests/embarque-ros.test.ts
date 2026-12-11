import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';
import { programme } from './analyse/aide.js';
import { dossierDEssai } from './aide-installation.js';
import { avecReperes, appliquerLignesHumalis } from '../src/cibles/lignes-humalis.js';

// L'embarqué, niveau 5 (phrases validées le 1er décembre 2026) : les nœuds ROS 2 (« noeud "base_mobile" : »,
// « recevoir commande (Twist) sur "/cmd_vel" : », « publier odometrie sur "/odom" toutes les 20 millisecondes »,
// « parametre », « service ») et la supervision (« superviser base_mobile : », « aucune commande depuis … »,
// « arreter les moteurs », « passer en etat "…" »), joués par la carte simulée avec un scénario.

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const racine = dossierDEssai('embarque-ros');
mkdirSync(racine, { recursive: true });

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

/** Compile le micrologiciel pour la carte simulée, le lance avec ce scénario, et rend sa sortie et son code. */
function simuler(source: string, scenario: string, projet?: string) {
  return preparerSimulation(source, projet)(scenario);
}

function preparerSimulation(source: string, projet?: string) {
  const lire = (chemin: string) => existsSync(chemin) ? readFileSync(chemin, 'utf8') : undefined;
  const r = projet ? compilerProjet(projet, lire, source) : compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(racine, 'sim-'));
  const produits = avecReperes(() => genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: true }));
  const fichiers = appliquerLignesHumalis(produits, { fichiers: ['m.humalis'], versLesSources: '..', dossierAbsolu: dossier, lire: () => source });
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(join(dossier, chemin, '..'), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
  const cc = spawnSync(compilateurC, ['-O1', '-g', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', '-std=c11', '-ffp-contract=off', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', ...srcsMaths, '-lm'], { cwd: dossier, encoding: 'utf8' });
  expect(cc.stderr).not.toMatch(/warning|error/);
  expect(cc.status).toBe(0);
  return (scenario: string) => {
    writeFileSync(join(dossier, 'scenario.txt'), scenario);
    const fini = spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 30_000, env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
    return { sortie: fini.stdout, erreur: fini.stderr, code: fini.status };
  };
}

const BASE = [
  'branchements :',
  '>moteur_gauche sur la broche 5 en modulation a 20 kilohertz, entre 0 et 100 %',
  '>moteur_droit sur la broche 6 en modulation a 20 kilohertz, entre 0 et 100 %',
  '',
  'noeud "base_mobile" :',
  '>parametre vitesse_max = 0,5 metres par seconde',
  '>variable odometrie (Odometry)',
  '>variable batterie (BatteryState)',
  '',
  '>recevoir commande (Twist) sur "/cmd_vel" :',
  '>>variable v = commande.lineaire.x',
  '>>si v est superieur a vitesse_max :',
  '>>>changer v par vitesse_max',
  '>>changer odometrie.vitesse.lineaire.x par v',
  '>>regler moteur_gauche a 60 %',
  '',
  '>recevoir mesure (BatteryState) sur "/batterie" :',
  '>>changer batterie par mesure',
  '',
  '>publier odometrie sur "/odom" toutes les 100 millisecondes',
  '',
  '>service "arret_urgence" :',
  '>>passer en etat "urgence"',
  '>>rendre "arrêt demandé"',
  '',
  'superviser base_mobile :',
  '>si aucune commande depuis 500 millisecondes :',
  '>>arreter les moteurs',
  '>si batterie.tension est inferieure a 10,5 volts :',
  '>>passer en etat "batterie faible"',
  '',
  'micrologiciel pour "esp32-s3" :',
  '>afficher "prêt"',
];

describe.skipIf(!ccPresent)('un nœud ROS 2 sur la carte simulée', { timeout: 60_000 }, () => {
  it('commande reçue, odométrie publiée, service, supervision qui arrête les moteurs, commandes ignorées en urgence', () => {
    const r = simuler(
      programme(...BASE),
      [
        '0 ms : /batterie recoit tension 12',
        '50 ms : /cmd_vel recoit lineaire.x 0,3, angulaire.z 0,1',
        '250 ms : appel arret_urgence',
        '580 ms : /cmd_vel recoit lineaire.x 0,2',
        'fin a 650 ms',
        '',
      ].join('\n'),
    );
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe(
      [
        '[0 ms] prêt',
        '[50 ms] moteur_gauche : 60 %',
        '[100 ms] /odom : vitesse.lineaire.x 0,3',
        '[200 ms] /odom : vitesse.lineaire.x 0,3',
        '[250 ms] état : urgence',
        '[250 ms] service arret_urgence : arrêt demandé',
        '[300 ms] /odom : vitesse.lineaire.x 0,3',
        '[400 ms] /odom : vitesse.lineaire.x 0,3',
        '[500 ms] /odom : vitesse.lineaire.x 0,3',
        '[550 ms] moteur_gauche : 0 %',
        '[600 ms] /odom : vitesse.lineaire.x 0,2',
        '[650 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
    expect(r.code).toBe(0);
  });

  it('un paramètre réglé de l’extérieur, la batterie faible, le retour à l’état normal', () => {
    const r = simuler(
      programme(
        ...BASE.slice(0, -2),
        '>si etat est egal a "batterie faible" et batterie.tension est superieure a 11 volts :',
        '>>passer en etat "normal"',
        '',
        'micrologiciel pour "esp32-s3" :',
        '>afficher "prêt"',
      ),
      [
        '0 ms : /batterie recoit tension 12',
        '0 ms : parametre vitesse_max a 0,2',
        '40 ms : /cmd_vel recoit lineaire.x 0,3',
        '120 ms : /batterie recoit tension 10',
        '180 ms : /batterie recoit tension 12,5',
        'fin a 210 ms',
        '',
      ].join('\n'),
    );
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe(
      [
        '[0 ms] paramètre vitesse_max : 0,2',
        '[0 ms] prêt',
        '[40 ms] moteur_gauche : 60 %',
        '[100 ms] /odom : vitesse.lineaire.x 0,2',
        '[120 ms] état : batterie faible',
        '[180 ms] état : normal',
        '[200 ms] /odom : vitesse.lineaire.x 0,2',
        '[210 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });

  it('un scénario faux est refusé avec sa ligne : un sujet que le nœud ne reçoit pas, un champ inconnu', () => {
    const r1 = simuler(programme(...BASE), '0 ms : /inconnu recoit x 1\n');
    expect(r1.code).not.toBe(0);
    expect(r1.erreur).toContain('ligne 1');
    expect(r1.erreur).toContain('« /inconnu »');
    const r2 = simuler(programme(...BASE), '0 ms : /cmd_vel recoit vitesse 1\n');
    expect(r2.code).not.toBe(0);
    expect(r2.erreur).toContain('« vitesse »');
  });
});

describe('les nœuds ROS 2 : les refus du compilateur', () => {
  const avec = (...lignes: string[]) => programme(...BASE.slice(0, 4), 'noeud "base_mobile" :', ...lignes, '', 'micrologiciel pour "esp32-s3" :', '>afficher "prêt"');

  it('un type de message inconnu donne la liste des types connus', () => {
    const e = erreurs(avec('>recevoir ordre (Tortue) sur "/ordre" :', '>>afficher "x"'));
    expect(e.join('\n')).toContain('« Tortue »');
    expect(e.join('\n')).toContain('Twist');
  });

  it('un sujet mal écrit', () => {
    expect(erreurs(avec('>recevoir commande (Twist) sur "cmd vel" :', '>>afficher "x"')).join('\n')).toContain('un sujet ROS 2 commence par « / »');
  });

  it('une unité fausse dans un champ du message', () => {
    expect(erreurs(avec('>variable sortie (Twist)', '>recevoir commande (Twist) sur "/cmd_vel" :', '>>changer sortie.angulaire.z par 0,5 metres par seconde')).join('\n')).toContain('« sortie.angulaire.z » est une vitesse de rotation (rad/s)');
  });

  it('des degrés vont dans un champ en radians : ils sont convertis', () => {
    expect(erreurs(avec('>variable odometrie (Odometry)', '>recevoir commande (Twist) sur "/cmd_vel" :', '>>changer odometrie.cap par 90 degres'))).toEqual([]);
  });

  it('un champ qui n’existe pas dans le message', () => {
    expect(erreurs(avec('>recevoir commande (Twist) sur "/cmd_vel" :', '>>variable v = commande.vitesse')).join('\n')).toContain('« vitesse »');
  });

  it('publier une variable qui n’est pas un message', () => {
    expect(erreurs(avec('>variable compte = 0', '>publier compte sur "/compte" toutes les 100 millisecondes')).join('\n')).toContain('« compte » n’est pas un message');
  });

  it('un même sujet avec deux types', () => {
    expect(erreurs(avec('>variable odometrie (Odometry)', '>variable autre (Twist)', '>publier odometrie sur "/odom" toutes les 100 millisecondes', '>publier autre sur "/odom" toutes les 100 millisecondes')).join('\n')).toContain('« /odom »');
  });

  it('superviser un nœud qui n’existe pas', () => {
    expect(erreurs(programme(...BASE.slice(0, 4), 'superviser base :', '>si etat est egal a "urgence" :', '>>arreter les moteurs', '', 'micrologiciel pour "esp32-s3" :', '>afficher "prêt"')).join('\n')).toContain('« base »');
  });

  it('« aucune … depuis » nomme un message reçu par le nœud', () => {
    const e = erreurs(programme(...BASE.slice(0, 4), 'noeud "base_mobile" :', '>variable odometrie (Odometry)', '', 'superviser base_mobile :', '>si aucune odometrie depuis 500 millisecondes :', '>>arreter les moteurs', '', 'micrologiciel pour "esp32-s3" :', '>afficher "prêt"'));
    expect(e.join('\n')).toContain('« odometrie » n’est pas un message reçu');
  });

  it('« rendre » dans un service rend un texte', () => {
    expect(erreurs(avec('>service "arret" :', '>>rendre 3')).join('\n')).toContain('un service rend un texte');
  });
});

// La cible ros2 : un fichier de nœuds sans « micrologiciel pour » devient un paquet ROS 2 (C sur rclc) pour Linux.
const NOEUD_SEUL = [
  'noeud "base_mobile" :',
  '>parametre vitesse_max = 0,5 metres par seconde',
  '>variable odometrie (Odometry)',
  '>variable batterie (BatteryState)',
  '',
  '>recevoir commande (Twist) sur "/cmd_vel" :',
  '>>variable v = commande.lineaire.x',
  '>>si v est superieur a vitesse_max :',
  '>>>changer v par vitesse_max',
  '>>changer odometrie.vitesse.lineaire.x par v',
  '>>changer odometrie.vitesse.angulaire.z par commande.angulaire.z',
  '',
  '>recevoir mesure (BatteryState) sur "/batterie" :',
  '>>changer batterie par mesure',
  '',
  '>publier odometrie sur "/odom" toutes les 100 millisecondes',
  '',
  '>service "arret_urgence" :',
  '>>passer en etat "urgence"',
  '>>rendre "arrêt demandé"',
  '',
  'superviser base_mobile :',
  '>si aucune mesure depuis 2 secondes et etat est egal a "normal" :',
  '>>passer en etat "batterie inconnue"',
  '>si batterie.tension est inferieure a 10,5 volts et etat est egal a "normal" :',
  '>>passer en etat "batterie faible"',
];

describe('la cible ros2', { timeout: 60_000 }, () => {
  it('un fichier de nœuds sans « micrologiciel pour » vise un ordinateur sous Linux : un paquet ROS 2 et son Dockerfile', () => {
    const r = compiler(programme(...NOEUD_SEUL));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    expect(r.application!.micrologiciel!.carte).toBe('ros2');
    expect(verifierPourCarte(r.application!, 'base_mobile.humalis', false)).toEqual([]);
    const f = genererMicrologiciel(r.application!, { nom: 'base_mobile', source: 'base_mobile.humalis', simulee: false });
    expect([...f.keys()].sort()).toEqual(['.dockerignore', 'CMakeLists.txt', 'Dockerfile', 'LISEZMOI.md', 'package.xml', 'src/carte-ros2.c', 'src/humalis-carte.h', 'src/humalis.c', 'src/humalis.h', 'src/programme.c']);
    expect(f.get('package.xml')).toContain('<name>base_mobile</name>');
    for (const d of ['rclc', 'rclc_parameter', 'geometry_msgs', 'nav_msgs', 'sensor_msgs', 'std_srvs', 'diagnostic_msgs']) expect(f.get('package.xml')).toContain(`<depend>${d}</depend>`);
    expect(f.get('Dockerfile')).toContain('FROM ros:jazzy-ros-base');
    expect(f.get('src/programme.c')).toContain('"geometry_msgs/msg/Twist", "/cmd_vel"');
    // Un rayon sans écho (inf ou NaN dans ROS, REP 117) arrive à 0, comme dans le monde simulé : jamais une valeur
    // qui n'est pas un nombre.
    expect(f.get('src/carte-ros2.c')).toContain('liste[k] = isfinite(l->ranges.data[k]) ? l->ranges.data[k] : 0;');
    // Le fil de ROS rend son verrou un moment après chaque tour : les publications passent même sous un flot de messages.
    expect(f.get('src/carte-ros2.c')).toMatch(/rclc_executor_spin_some\(&hr_executeur, RCL_MS_TO_NS\(10\)\)\);\n    pthread_mutex_unlock\(&hr_rcl\);\n[^\n]*\n[^\n]*\n    hcs_dormir\(1000\);/);
  });

  it('les nœuds d’une ESP32 passent par micro-ROS (UART0) : le projet le déclare, une broche de l’UART0 est refusée', () => {
    const r = compiler(programme(...BASE));
    expect(verifierPourCarte(r.application!, 'm.humalis', false)).toEqual([]);
    const f = genererMicrologiciel(r.application!, { nom: 'base', source: 'm.humalis', simulee: false, microRos: '/chemin/vers/micro_ros_espidf_component' });
    expect(f.get('main/idf_component.yml')).toContain('micro-ros/micro_ros_espidf_component:\n    version: "^24"\n    override_path: "/chemin/vers/micro_ros_espidf_component"');
    expect(f.get('main/CMakeLists.txt')).toContain('HC_AVEC_ROS=1');
    expect(f.get('sdkconfig.defaults')).toContain('CONFIG_MICRO_ROS_ESP_UART_TRANSPORT=y');
    expect(f.get('sdkconfig.defaults')).toContain('CONFIG_ESP_CONSOLE_USB_SERIAL_JTAG=y');
    expect(f.get('LISEZMOI.md')).toContain('micro_ros_agent serial');
    // Le transport série, les limites de micro-ROS, et le chemin de microcdr donné au client XRCE-DDS.
    expect(f.get('CMakeLists.txt')).toContain('-DRMW_UXRCE_TRANSPORT=custom');
    expect(f.get('CMakeLists.txt')).toContain('-DCMAKE_PREFIX_PATH=${MICRO_ROS_COMPOSANT}/micro_ros_src/install');
    const laser = compiler(programme(...BASE.slice(0, 5), '>recevoir lecture (LaserScan) sur "/scan" :', '>>regler moteur_gauche a 10 %', '', 'micrologiciel pour "esp32-s3" :', '>afficher "prêt"'));
    expect(verifierPourCarte(laser.application!, 'm.humalis', false)[0]?.message).toContain('un balayage laser (LaserScan) ne passe pas par la liaison série');
    const pris = compiler(programme(...BASE.slice(0, 3), '>codeur sur la broche 44 en entree', ...BASE.slice(3)));
    expect(verifierPourCarte(pris.application!, 'm.humalis', false)[0]?.message).toContain('« codeur » prend la broche 44');
    expect(verifierPourCarte(pris.application!, 'm.humalis', true)).toEqual([]);
  });

  it.skipIf(!ccPresent)('un fichier de nœuds seul tourne aussi sur la carte simulée', () => {
    const r = simuler(
      programme(...NOEUD_SEUL),
      ['0 ms : /batterie recoit tension 12,4', '150 ms : /cmd_vel recoit lineaire.x 0,8, angulaire.z 0,2', '1 seconde : appel arret_urgence', 'fin a 2500 ms', ''].join('\n'),
    );
    expect(r.erreur).toBe('');
    expect(r.sortie).toContain('[200 ms] /odom : vitesse.lineaire.x 0,5, vitesse.angulaire.z 0,2');
    expect(r.sortie).toContain('[1000 ms] état : urgence\n[1000 ms] service arret_urgence : arrêt demandé');
    // Une seule mesure de la batterie (12,4 V, au-dessus du seuil) ; à 2 s, le robot est déjà en urgence : l'état reste.
    expect(r.sortie).not.toContain('batterie');
    // Sans appel au service, deux secondes sans mesure : la batterie est « inconnue ».
    const sans = simuler(programme(...NOEUD_SEUL), ['0 ms : /batterie recoit tension 12,4', 'fin a 2500 ms', ''].join('\n'));
    expect(sans.sortie).toContain('[2000 ms] état : batterie inconnue');
  });

  // Construit et lancé pour de vrai dans ROS 2 Jazzy (Docker, image ros:jazzy-ros-base) quand Docker répond.
  const docker = spawnSync('docker', ['image', 'inspect', 'ros:jazzy-ros-base'], { encoding: 'utf8' }).status === 0;
  it.skipIf(!docker || !process.env.HUMALIS_ESSAI_DOCKER)('dans Docker : le nœud reçoit, plafonne, publie, se règle, sert et dit son état', () => {
    const r = compiler(programme(...NOEUD_SEUL));
    const dossier = mkdtempSync(join(racine, 'ros2-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'base_mobile', source: 'base_mobile.humalis', simulee: false })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const image = 'humalis-essai-base-mobile';
    const construit = spawnSync('docker', ['build', '-t', image, '.'], { cwd: dossier, encoding: 'utf8', timeout: 900_000 });
    expect(construit.status, construit.stdout.slice(-3000) + construit.stderr.slice(-3000)).toBe(0);
    expect(construit.stdout + construit.stderr).not.toMatch(/(programme|carte-ros2)\.c:\d+:\d+: warning/);
    const nom = `${image}-${process.pid}`;
    spawnSync('docker', ['run', '-d', '--name', nom, image], { encoding: 'utf8' });
    try {
      const essai = [
        '. /ws/install/setup.sh',
        'sleep 3',
        'ros2 topic pub --once -w 1 /batterie sensor_msgs/msg/BatteryState "{voltage: 12.0}" >/dev/null',
        'ros2 topic pub -r 20 -t 30 -w 1 /cmd_vel geometry_msgs/msg/Twist "{linear: {x: 0.8}, angular: {z: 0.2}}" >/dev/null &',
        'sleep 1.5',
        'echo "odom $(timeout 5 ros2 topic echo --once /odom nav_msgs/msg/Odometry --field twist.twist.linear.x | head -1)"',
        'wait',
        'ros2 param set /base_mobile vitesse_max 0.2 >/dev/null',
        'ros2 topic pub -r 20 -t 30 -w 1 /cmd_vel geometry_msgs/msg/Twist "{linear: {x: 0.8}}" >/dev/null &',
        'sleep 1.5',
        'echo "odom $(timeout 5 ros2 topic echo --once /odom nav_msgs/msg/Odometry --field twist.twist.linear.x | head -1)"',
        'wait',
        'echo "service $(timeout 10 ros2 service call /arret_urgence std_srvs/srv/Trigger | grep Trigger_Response)"',
        'echo "diagnostics $(timeout 5 ros2 topic echo --once /diagnostics diagnostic_msgs/msg/DiagnosticArray --field status | head -1)"',
      ].join('\n');
      const fini = spawnSync('docker', ['exec', nom, 'bash', '-c', essai], { encoding: 'utf8', timeout: 120_000 });
      const sortie = fini.stdout;
      expect(sortie).toContain('odom 0.5');
      expect(sortie).toContain('odom 0.2');
      expect(sortie).toContain("success=True, message='arrêt demandé'");
      expect(sortie).toMatch(/diagnostics .*level=b'\\x02', name='base_mobile', message='urgence'/);
      const journal = spawnSync('docker', ['logs', nom], { encoding: 'utf8' });
      expect(journal.stdout).toContain('Nœuds ROS 2 prêts : base_mobile');
      expect(journal.stdout).toContain('paramètre vitesse_max : 0,2');
    } finally {
      spawnSync('docker', ['rm', '-f', nom], { encoding: 'utf8' });
    }
  }, 900_000);
});

// Le robot à deux roues (exemples/robotique) : la base mobile (ESP32-S3) et le cerveau (Raspberry Pi, ROS 2).
const baseMobile = 'exemples/robotique/base-mobile.humalis';
const exemple = (nom: string) => readFileSync(new URL(`../exemples/robotique/${nom}`, import.meta.url), 'utf8');

describe.skipIf(!ccPresent)('le robot à deux roues, sur la carte simulée', { timeout: 60_000 }, () => {
  it('la base mobile : commande des roues, odométrie, batterie, arrêt sans consigne, choc', () => {
    const r = simuler(exemple('base-mobile.humalis'), exemple('base-mobile-scenario.txt'), baseMobile);
    expect(r.erreur).toBe('');
    expect(r.code).toBe(0);
    expect(r.sortie).toContain('[50 ms] moteur_gauche : 5 %');
    const rapports = [...r.sortie.matchAll(/\[(\d+) ms\] moteur_gauche : (\d+(?:,\d+)?) %/g)]
      .map(([, instant, rapport]) => ({ instant: Number(instant), rapport: Number(rapport.replace(',', '.')) }));
    const avantMesure = rapports.filter(({ instant }) => instant >= 50 && instant < 200).at(-1)!;
    const apresMesure = rapports.find(({ instant }) => instant >= 200)!;
    expect(apresMesure.rapport).toBeLessThan(avantMesure.rapport);
    expect(rapports.filter(({ instant }) => instant > 1650).every(({ rapport }) => rapport === 0)).toBe(true);
    expect(r.sortie).toContain('[1000 ms] /odom : position.x 0,231, vitesse.lineaire.x 0,33');
    expect(r.sortie).toContain('[1000 ms] /batterie : tension 11,997');
    // Le dernier ordre à 1150 ms : 500 ms plus tard, la supervision arrête les moteurs.
    expect(r.sortie).toContain('[1650 ms] moteur_gauche : 0 %\n[1650 ms] moteur_droit : 0 %');
    expect(r.sortie).toContain('[2000 ms] état : choc');
    expect(r.sortie).not.toMatch(/Erreur|dépassé son échéance|chien de garde/);
  });

  it('rapproche les mesures de la consigne sur des roues chargées', () => {
    const jouer = preparerSimulation(exemple('base-mobile.humalis'), baseMobile);
    const scenario = ['0 ms : batterie_pont a 2,79 volts'];
    const consigne = 0.3;
    const periode = 100;
    const fin = 5000;
    for (let instant = 0; instant < fin; instant += periode) {
      scenario.push(`${instant} ms : /cmd_vel recoit lineaire.x 0,3`);
    }

    // Chaque segment est rejoué avec les impulsions déjà calculées. On injecte ensuite celles que le PWM
    // du segment produit dans un modèle de roue chargé (0,5 m/s à plein rapport, inertie de 80 ms).
    let vitesse = 0;
    let distance = 0;
    for (let debut = 0; debut < fin; debut += periode) {
      const suite = jouer([...scenario, `fin a ${debut + periode} ms`].join('\n'));
      expect(suite.code, suite.erreur).toBe(0);
      const rapports = new Map([...suite.sortie.matchAll(/\[(\d+) ms\] moteur_gauche : (\d+(?:,\d+)?) %/g)]
        .map(([, instant, rapport]) => [Number(instant), Number(rapport.replace(',', '.'))]));
      let rapport = 0;
      for (const [instant, valeur] of rapports) if (instant < debut) rapport = valeur;
      for (let instant = debut; instant < debut + periode; instant++) {
        rapport = rapports.get(instant) ?? rapport;
        vitesse += (0.5 * rapport / 100 - vitesse) / 80;
        distance += vitesse / 1000;
        if (distance < 0.011) continue;
        distance -= 0.011;
        for (const codeur of ['codeur_gauche', 'codeur_droit']) {
          scenario.push(`${instant + 1} ms : ${codeur} monte`, `${instant + 2} ms : ${codeur} descend`);
        }
      }
    }
    const bilan = jouer([...scenario, `fin a ${fin} ms`].join('\n'));
    expect(bilan.code, bilan.erreur).toBe(0);
    expect(bilan.sortie).not.toContain('sens_gauche : haut');
    const mesures = [...bilan.sortie.matchAll(/\[(\d+) ms\] \/odom : [^\n]*vitesse\.lineaire\.x ([0-9,]+)/g)]
      .filter(([, instant]) => Number(instant) >= fin - 1000)
      .map(([, , valeur]) => Number(valeur.replace(',', '.')));
    expect(mesures).toHaveLength(10);
    const moyenne = mesures.reduce((somme, valeur) => somme + valeur, 0) / mesures.length;
    expect(Math.abs(consigne - moyenne), `vitesse moyenne mesurée : ${moyenne} m/s`).toBeLessThan(0.035);
  });

  it('produit le projet ESP-IDF avec le PID et l’odométrie du paquet', () => {
    const r = compilerProjet(baseMobile, (chemin) => existsSync(chemin) ? readFileSync(chemin, 'utf8') : undefined);
    expect(r.diagnostics.filter((diagnostic) => diagnostic.gravite === 'erreur')).toEqual([]);
    expect(verifierPourCarte(r.application!, baseMobile, false)).toEqual([]);
    const produit = genererMicrologiciel(r.application!, { nom: 'base_mobile', source: baseMobile, simulee: false });
    expect(produit.get('main/programme.c')).toContain('fonction avancer_odometrie');
    expect(produit.get('main/programme.c')).toContain('fonction rapport_moteur');
    expect(produit.get('main/idf_component.yml')).toContain('micro-ros/micro_ros_espidf_component');
  });

  it('le cerveau : voie libre, obstacle, laser muet, reprise seulement quand le laser répond', () => {
    const r = simuler(exemple('cerveau.humalis'), exemple('cerveau-scenario.txt'));
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe(
      [
        '[100 ms] /cmd_vel : lineaire.x 0,4',
        '[200 ms] /cmd_vel : lineaire.x 0,1714285714, angulaire.z 0,8',
        ...[300, 400, 500, 600, 700, 800].map((t) => `[${t} ms] /cmd_vel : angulaire.z 0,8`),
        '[800 ms] état : laser muet',
        ...[900, 1000, 1100].map((t) => `[${t} ms] /cmd_vel : tout à zéro`),
        '[1200 ms] état : normal',
        '[1200 ms] service reprendre : reprise',
        '[1200 ms] /cmd_vel : tout à zéro',
        '[1200 ms] état : laser muet',
        '[1300 ms] /cmd_vel : tout à zéro',
        '[1400 ms] /cmd_vel : tout à zéro',
        '[1450 ms] état : normal',
        '[1450 ms] service reprendre : reprise',
        '[1500 ms] /cmd_vel : lineaire.x 0,4',
        '[1600 ms] /cmd_vel : lineaire.x 0,4',
        '[1650 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });

  it('le cerveau est un fichier de nœuds seul : il devient un paquet ROS 2', () => {
    const r = compiler(exemple('cerveau.humalis'));
    expect(r.application!.micrologiciel!.carte).toBe('ros2');
    expect(verifierPourCarte(r.application!, 'cerveau.humalis', false)).toEqual([]);
    const f = genererMicrologiciel(r.application!, { nom: 'cerveau', source: 'cerveau.humalis', simulee: false });
    expect(f.get('src/programme.c')).toContain('"sensor_msgs/msg/LaserScan", "/scan"');
  });
});

// Les nœuds d'une ESP32-S3 par micro-ROS : le projet ESP-IDF se construit (avec une copie de micro-ROS sur la machine).
describe('les nœuds ROS 2 sur l’ESP32-S3 (micro-ROS)', () => {
  const idf = process.env.HUMALIS_ESP_IDF || process.env.IDF_PATH;
  const microRos = process.env.HUMALIS_MICRO_ROS;
  it.skipIf(!idf || !microRos || !existsSync(join(idf ?? '', 'tools', 'idf.py')))('la base mobile du robot se compile pour l’ESP32-S3', () => {
    const r = compilerProjet(baseMobile, (chemin) => existsSync(chemin) ? readFileSync(chemin, 'utf8') : undefined);
    expect(verifierPourCarte(r.application!, 'base-mobile.humalis', false)).toEqual([]);
    const dossier = mkdtempSync(join(racine, 'idf-ros-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'base_mobile', source: 'base-mobile.humalis', simulee: false, microRos })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const script = `. "${idf}/export.sh" >/dev/null 2>&1 && idf.py set-target esp32s3 >/dev/null && idf.py build`;
    const fini = spawnSync('bash', ['-c', script], { cwd: dossier, encoding: 'utf8', timeout: 1_800_000, env: { ...process.env, IDF_TOOLS_PATH: process.env.IDF_TOOLS_PATH || `${process.env.HOME ?? ''}/.espressif` } });
    expect(fini.status, fini.stdout.slice(-5000) + fini.stderr.slice(-3000)).toBe(0);
    expect(existsSync(join(dossier, 'build', 'base-mobile.bin'))).toBe(true);
  }, 1_800_000);
});

describe('un fichier de nœuds seul compilé avec --cible carte', () => {
  it('dit comment construire le paquet ROS 2 (Docker), jamais idf.py avec une carte vide', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'noeuds-carte-'));
    const source = join(dossier, 'veille.humalis');
    writeFileSync(source, 'noeud "veille" :\n    variable vitesse (Twist)\n\n    recevoir commande (Twist) sur "/cmd_vel" :\n        changer vitesse par commande\n');
    const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
    const fini = spawnSync('node', [cli, 'compile', source, '--cible', 'carte', '--sortie', join(dossier, 'paquet'), '--sans-construire'], { encoding: 'utf8' });
    expect(fini.status).toBe(0);
    expect(fini.stderr).toContain('docker build -t');
    expect(fini.stderr).not.toContain('idf.py');
    rmSync(dossier, { recursive: true, force: true });
  });
});
