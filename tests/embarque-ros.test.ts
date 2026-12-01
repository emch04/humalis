import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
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
function simuler(source: string, scenario: string): { sortie: string; erreur: string; code: number | null } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(racine, 'sim-'));
  const produits = avecReperes(() => genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: true }));
  const fichiers = appliquerLignesHumalis(produits, { fichiers: ['m.humalis'], versLesSources: '..', dossierAbsolu: dossier, lire: () => source });
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(join(dossier, chemin, '..'), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  const cc = spawnSync(compilateurC, ['-O1', '-g', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', '-lm'], { cwd: dossier, encoding: 'utf8' });
  expect(cc.stderr).not.toMatch(/warning|error/);
  expect(cc.status).toBe(0);
  writeFileSync(join(dossier, 'scenario.txt'), scenario);
  const fini = spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 30_000, env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
  return { sortie: fini.stdout, erreur: fini.stderr, code: fini.status };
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
