import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererMicrologiciel } from '../../src/cibles/carte/projet.js';
import { programme } from '../analyse/aide.js';
import { ccPresent, racine, simuler } from './aide-carte-z5.js';

// Revue de sécurité 4.0.0, zone E (le micrologiciel) : les essais d'attaque. Chacun échoue sur le commit figé
// 2781f568 et passe après sa correction. La carte simulée joue le même code que la carte (humalis.c, la partie commune
// du micrologiciel, et la vérification des mises à jour) ; ROS 2 tourne pour de vrai dans Docker (HUMALIS_ESSAI_DOCKER).
//
//   npx vitest run tests/revue-400/carte-z5.test.ts
//   HUMALIS_ESSAI_DOCKER=1 npx vitest run tests/revue-400/carte-z5.test.ts -t "ROS 2"

describe.skipIf(!ccPresent)('R400-Z5-1 : un nombre qui n’en est pas un (NaN, infini) reçu de l’extérieur', { timeout: 120_000 }, () => {
  // Le programme borne la puissance ; un voisin écrit « nan » par Bluetooth (aucun appairage n'est demandé).
  const BANC = programme(
    'branchements :',
    '>moteur sur la broche 4 en modulation a 20 kilohertz, entre 0 et 100 %',
    '',
    'variable puissance = 10 avec memorisee',
    'variable marche = faux avec memorisee',
    'variable reveils = 0 gardee pendant le sommeil',
    '',
    'bluetooth "Banc" :',
    '>service "181A" :',
    '>>caracteristique puissance "FF01" en lecture et en ecriture',
    '>>caracteristique marche "FF02" en lecture et en ecriture',
    '',
    'tache regulation toutes les 1 seconde :',
    '>variable p = puissance',
    '>si p est superieur a 40 :',
    '>>changer p par 40',
    '>si p est inferieur a 0 :',
    '>>changer p par 0',
    '>afficher "puissance {p}, marche {marche}"',
    '>regler moteur a p * 1 %',
    '>si reveils est egal a 0 et puissance est different de 10 :',
    '>>changer reveils par 1',
    '>>dormir 100 millisecondes',
    '',
    'micrologiciel pour "esp32-s3" :',
    '>afficher "démarrage, puissance {puissance}"',
  );

  it('par Bluetooth : « nan », « inf », « -inf » et « 1e999 » sont refusés ; la borne du programme tient, la flash reste saine', () => {
    for (const ecrit of ['nan', 'inf', '-inf', '1e999', '-nan', 'infinity']) {
      const r = simuler(BANC, [`500 ms : bluetooth ecrit puissance = ${ecrit}`, `600 ms : bluetooth ecrit marche = ${ecrit}`, 'fin a 2500 ms', ''].join('\n'));
      expect(r.stderr, ecrit).not.toMatch(/AddressSanitizer|runtime error/);
      // Avant la correction : « puissance NaN » passe les deux bornes, le moteur reste figé à sa dernière valeur
      // (« regler » échoue à chaque tour) et NaN est gardé dans la flash : il revient après le réveil.
      expect(r.stdout, ecrit).not.toMatch(/NaN|nan|inf|∞/i);
      expect(r.stdout, ecrit).not.toContain('Erreur dans la tâche');
      expect(r.stdout, ecrit).toContain('bluetooth ← puissance : refusé');
      expect(r.stdout, ecrit).toContain('[2000 ms] puissance 10, marche false');
    }
  });

  it('essai négatif : un nombre fini écrit par Bluetooth passe toujours, et la borne du programme le ramène', () => {
    const r = simuler(BANC, ['500 ms : bluetooth ecrit puissance = 95', '600 ms : bluetooth ecrit marche = 1', 'fin a 2500 ms', ''].join('\n'));
    expect(r.stderr).not.toMatch(/AddressSanitizer|runtime error/);
    expect(r.stdout).toContain('[1000 ms] puissance 40, marche true');
    // Gardée dans la flash : après le réveil, la carte reprend 95 (ramené à 40 par le programme).
    expect(r.stdout).toContain('démarrage, puissance 95');
  });

  it('vérifié sain : un message MQTT de 400 octets et un texte Bluetooth de 300 octets sont tronqués, rien hors limites (ASan)', () => {
    const source = programme(
      'variable nom = "" avec memorisee',
      'messagerie "mqtts://messages.exemple:8883" :',
      '>quand un message arrive sur "station/commandes" :',
      '>>afficher "reçu {longueur de message} octets"',
      'bluetooth "Station" :',
      '>service "181A" :',
      '>>caracteristique nom "FF01" en lecture et en ecriture',
      'tache t toutes les 1 seconde :',
      '>afficher "nom {longueur de nom} octets"',
      'micrologiciel pour "esp32-s3" :',
      '>se connecter au wifi "Atelier" avec "cle"',
    );
    const r = simuler(source, [`100 ms : messagerie station/commandes recoit "${'x'.repeat(400)}"`, `200 ms : bluetooth ecrit nom = "${'é'.repeat(150)}"`, 'fin a 1500 ms', ''].join('\n'));
    expect(r.stderr).not.toMatch(/AddressSanitizer|runtime error/);
    expect(r.stdout).toContain('reçu 256 octets');
    expect(r.stdout).toContain('nom 64 octets');
  });

  it('vérifié sain : des octets qui ne sont pas de l’UTF-8, reçus par MQTT et par Bluetooth, passent les fonctions de texte (ASan)', () => {
    const traiter = (v: string) => [
      `>>afficher "{longueur de ${v}} {majuscules de ${v}} {minuscules de ${v}} {initiales de ${v}} {sans espaces de ${v}}"`,
      `>>afficher "{joindre (decouper ${v} par " ") avec ","} {caractere 1 de ${v}} {caracteres 1 a 3 de ${v}} {place de "A" dans ${v}}"`,
      `>>afficher "{remplacer "A" par "B" dans ${v}}"`,
      `>>publier ${v} sur "station/echo"`,
    ];
    const source = programme(
      'variable nom = "" avec memorisee',
      'messagerie "mqtts://messages.exemple:8883" :',
      '>quand un message arrive sur "station/commandes" :',
      ...traiter('message'),
      'bluetooth "Station" :',
      '>service "181A" :',
      '>>caracteristique nom "FF01" en lecture et en ecriture',
      'tache t toutes les 1 seconde :',
      '>si nom est different de "" :',
      ...traiter('nom'),
      'micrologiciel pour "esp32-s3" :',
      '>se connecter au wifi "Atelier" avec "cle"',
    );
    const pieges = Buffer.from([0x20, 0xff, 0xfe, 0xc3, 0x41, 0xe2, 0x82, 0x20, 0xf4, 0x90, 0x80, 0x80, 0xc0, 0xaf, 0xed, 0xa0, 0x80, 0x41, 0xf0]).toString('latin1');
    const scenario = Buffer.from([`100 ms : messagerie station/commandes recoit "${pieges}"`, `200 ms : bluetooth ecrit nom = "${pieges}"`, 'fin a 1500 ms', ''].join('\n'), 'latin1');
    const r = simuler(source, scenario);
    expect(r.stderr).not.toMatch(/AddressSanitizer|runtime error/);
    expect(r.stdout).toContain('messagerie → station/echo');
    expect(r.stdout.match(/messagerie → station\/echo/g)?.length).toBe(2);
  });

  // Le nœud du guide (§ 41) : il plafonne la vitesse et sa supervision surveille la batterie. Un poste du réseau ROS 2
  // (DDS sans sécurité, le réglage par défaut) publie NaN : la borne et la supervision sont contournées.
  const NOEUD = programme(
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
  );
  it('essai négatif : un message ROS déclaré dans le projet garde aussi ses champs à virgule quand ils arrivent NaN', () => {
    const r = compiler(programme(
      'message ros "EtatPince" depuis "atelier_interfaces/msg/EtatPince" :',
      '>ouverture : millimetres depuis "opening"',
      '>force : newtons',
      '>tenue : booleen depuis "holding"',
      '',
      'noeud "pince" :',
      '>variable etat_pince (EtatPince)',
      '',
      '>recevoir mesure (EtatPince) sur "/mesure" :',
      '>>changer etat_pince par mesure',
    ));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const pont = genererMicrologiciel(r.application!, { nom: 'pince', source: 'pince.humalis', simulee: false }).get('src/carte-ros2.c')!;
    const depuis = pont.slice(pont.indexOf('static void hr_EtatPince_depuis'));
    expect(depuis).toContain('if (isfinite(message->opening))');
    expect(depuis).toContain('if (isfinite(message->force))');
    // Un booléen n'est jamais NaN : il passe tel quel.
    expect(depuis).toMatch(/\*champs\[2\]\.variable = h_booleen\(message->holding\);/);
  });

  const docker = spawnSync('docker', ['image', 'inspect', 'ros:jazzy-ros-base'], { encoding: 'utf8' }).status === 0;
  it.skipIf(!docker || !process.env.HUMALIS_ESSAI_DOCKER)('par ROS 2 (Docker, Jazzy) : NaN sur /cmd_vel et dans un paramètre est refusé', () => {
    const r = compiler(NOEUD);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(racine, 'ros2-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'base_mobile', source: 'base_mobile.humalis', simulee: false })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const image = 'humalis-essai-revue-z5';
    const construit = spawnSync('docker', ['build', '-t', image, '.'], { cwd: dossier, encoding: 'utf8', timeout: 900_000 });
    expect(construit.status, construit.stdout.slice(-3000) + construit.stderr.slice(-3000)).toBe(0);
    const nom = `${image}-${process.pid}`;
    // Un domaine ROS à part : deux essais lancés ensemble ne se parlent pas (DDS passe d'un conteneur à l'autre).
    spawnSync('docker', ['run', '-d', '-e', 'ROS_DOMAIN_ID=41', '--name', nom, image], { encoding: 'utf8' });
    try {
      const essai = [
        '. /ws/install/setup.sh',
        'sleep 3',
        'ros2 topic pub --once -w 1 /batterie sensor_msgs/msg/BatteryState "{voltage: 12.0}" >/dev/null',
        'e() { timeout 20 ros2 topic echo --once /odom nav_msgs/msg/Odometry --field twist.twist.linear.x | head -1; }',
        // La vitesse : NaN contourne « si v est superieur a vitesse_max ».
        'ros2 topic pub -r 10 /cmd_vel geometry_msgs/msg/Twist "{linear: {x: .nan}}" >/dev/null & P=$!',
        'sleep 8; echo "odom-nan $(e)"; kill $P; wait $P 2>/dev/null',
        // Le paramètre : NaN désarme la borne pour toutes les commandes suivantes.
        'echo "parametre $(ros2 param set /base_mobile vitesse_max .nan 2>&1 | head -1)"',
        'ros2 topic pub -r 10 /cmd_vel geometry_msgs/msg/Twist "{linear: {x: 0.8}}" >/dev/null & P=$!',
        'sleep 8; echo "odom-apres $(e)"; kill $P; wait $P 2>/dev/null',
      ].join('\n');
      const fini = spawnSync('docker', ['exec', '-e', 'ROS_DOMAIN_ID=41', nom, 'bash', '-c', essai], { encoding: 'utf8', timeout: 180_000 });
      const sortie = fini.stdout;
      writeFileSync(join(racine, 'ros2-nan.txt'), sortie + '\n---\n' + spawnSync('docker', ['logs', nom], { encoding: 'utf8' }).stdout);
      // Avant la correction : « odom-nan nan », le paramètre NaN est accepté (« Set parameter successful ») et 0.8 passe.
      // Après : la vitesse NaN ne change pas la variable (0, sa valeur de départ), le paramètre est refusé.
      expect(sortie).toContain('odom-nan 0.0');
      expect(sortie).not.toMatch(/parametre Set parameter successful/);
      expect(sortie).toContain('odom-apres 0.5');
    } finally {
      spawnSync('docker', ['rm', '-f', nom], { encoding: 'utf8' });
    }
  }, 900_000);
});
