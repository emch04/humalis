import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compilerProjet } from '../src/fichiers.js';
import { assemblerMonde, construireProgramme, lireDuree, type FichierCompile } from '../src/robotique/lanceur.js';
import { dossierDEssai } from './aide-installation.js';

// Zone 5, S1 à S3 sans MuJoCo : le monde réuni avec ses robots et ses programmes (MJCF, C du monde, refus entre
// fichiers), et la carte simulée liée à un monde (le canal pas à pas).

const racine = dossierDEssai('robotique-monde');
mkdirSync(racine, { recursive: true });
const lire = (chemin: string) => (existsSync(chemin) ? readFileSync(chemin, 'utf8') : undefined);
const compiler = (chemin: string, source = lire(chemin)!): FichierCompile => {
  const r = compilerProjet(chemin, lire, source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return { chemin, application: r.application! };
};
const exemple = (nom: string) => `exemples/robotique/${nom}`;
const ccPresent = spawnSync(process.env.CC || 'cc', ['--version']).status === 0;

describe('le monde de l\'exemple, réuni', () => {
  const base = compiler(exemple('base-mobile.humalis'));
  const cerveau = compiler(exemple('cerveau.humalis'));
  const salle = compiler(exemple('salle.humalis'));

  it('écrit un MJCF : le sol, le mur nommé, la caisse qui bouge, le robot posé par son point le plus bas', () => {
    const r = assemblerMonde(salle, [base, cerveau]);
    expect(r.erreurs).toEqual([]);
    expect(r.noms).toEqual(['base-mobile', 'cerveau']);
    expect(r.mjcf).toContain('<option timestep="0.001" integrator="implicitfast" gravity="0 0 -9.81"/>');
    expect(r.mjcf).toContain('<geom name="sol-1" type="box" pos="0 0 -0.05" size="4 3 0.05" friction="0.9 0.005 0.0001" priority="1"');
    expect(r.mjcf).toContain('<geom name="mur" type="box" size="0.05 1.2 0.25" pos="0 -0.4 0.25"');
    expect(r.mjcf).toMatch(/<body name="caisse" pos="2 1.6 0.1">\s*<freejoint\/>\s*<geom name="caisse" type="box" size="0.1 0.1 0.1" mass="0.5"/);
    // Les roues (rayon 3,5 cm, à 2 cm sous le centre) touchent le sol : le corps est à 5,5 cm, plus un millimètre.
    expect(r.mjcf).toContain('<body name="base/chassis" pos="-2.5 0 0.056" quat="1 0 0 0">');
    expect(r.mjcf).toContain('<joint name="base/roue_gauche" type="hinge" axis="0 1 0" damping="0.009549296586"');
    expect(r.mjcf).toContain('<geom type="cylinder" size="0.035 0.01" zaxis="0 1 0" name="base/roue_gauche" mass="0.06"');
    expect(r.mjcf).toContain('<joint name="base/roulette" type="ball"');
    expect(r.mjcf).toContain('<motor name="base/moteur_gauche" joint="base/roue_gauche" gear="0.3" ctrlrange="-1 1"/>');
    expect(r.mjcf).toContain('<site name="base/laser" pos="0.12 0 0.06"');
    expect(r.mjcf).toContain('<accelerometer name="base/centrale_inertielle/accelerometre" site="base/centrale_inertielle"/>');
    expect(r.mjcf).toContain('<geom name="base/contact" type="box" pos="0.152 0 0" size="0.002 0.07 0.04" mass="0"');
  });

  it('écrit le C du monde avec ses tables : moteurs, codeurs, contact et laser reliés au premier programme', () => {
    const r = assemblerMonde(salle, [base, cerveau]);
    expect(r.mondeC).toContain('#define HM_SOL "sol-1"');
    expect(r.mondeC).toContain('{ 0, "base/moteur_gauche", "base/roue_gauche", 0, "moteur_gauche", "sens_gauche" },');
    expect(r.mondeC).toContain('{ 0, "base/roue_droite", 0, "codeur_droit", 20 },');
    expect(r.mondeC).toContain('{ 0, "base/contact", 0, "pare_chocs" },');
    expect(r.mondeC).toContain('{ 0, 0, "laser", "base/laser", "/scan", 360, 0.1, 8, 100000 },');
    expect(r.mondeC).toContain('{ 0, 1, "centrale inertielle", "base/centrale_inertielle", "/imu", 1, 0, 0, 10000 },');
    expect(r.mondeC).toContain('{ "caisse", "caisse", "caisse" },');
    expect(r.mondeC).not.toContain('/*__PLAN__*/');
  });

  it('refuse un robot introuvable, un robot à broches sans son micrologiciel, des sujets mal accordés', () => {
    expect(assemblerMonde(salle, [cerveau]).erreurs).toEqual([
      'salle.humalis, ligne 16 : le monde « salle » pose le robot « base », qui n\'est décrit ni dans le fichier du monde ni dans les programmes lancés. Robots : aucun.',
    ]);
    const robotSeul = compiler(join(racine, 'robot.humalis'), `${lire(exemple('salle.humalis'))!}\n${lire(exemple('base-mobile.humalis'))!.match(/robot "base" :[\s\S]*?vers pare_chocs\n/)![0]}`);
    expect(assemblerMonde(robotSeul, [cerveau]).erreurs[0]).toMatch(/le robot « base » se commande par des broches \(moteurs, codeurs, contacts\) : décrivez-le dans le fichier de son micrologiciel/);
    const faux = compiler(join(racine, 'faux.humalis'), lire(exemple('cerveau.humalis'))!.replace('recevoir mesure (Odometry) sur "/odom"', 'recevoir mesure (Odometry) sur "/odometrie"').replace('recevoir mesure_centrale (Imu) sur "/imu"', 'recevoir mesure_centrale (Imu) sur "/odom"'));
    expect(assemblerMonde(salle, [base, faux]).erreurs).toEqual(['les programmes base-mobile et faux ne s\'accordent pas sur « /odom » : base-mobile y publie des Odometry, le nœud « cerveau » de faux y reçoit des Imu.']);
  });

  it('dit quand le fichier du monde n\'a pas de monde', () => {
    expect(assemblerMonde(cerveau, [base]).erreurs).toEqual(['cerveau.humalis ne décrit aucun monde : il lui faut un bloc « monde "salle" : » (un sol, des formes, les robots posés).']);
  });

  it('lit les durées de --pendant', () => {
    expect(lireDuree('30', 'secondes')).toBe(30_000_000);
    expect(lireDuree('1,5', 'minute')).toBe(90_000_000);
    expect(lireDuree('250', 'millisecondes')).toBe(250_000);
    expect(lireDuree('30', 'kilometres')).toBeUndefined();
    expect(lireDuree('-1', 'secondes')).toBeUndefined();
  });
});

describe.skipIf(!ccPresent)('la carte simulée liée à un monde', { timeout: 60_000 }, () => {
  it('annonce ses nœuds et ses sujets, avance pas à pas, rend ses broches, ses publications et son état', () => {
    const base = compiler(exemple('base-mobile.humalis'));
    const fait = construireProgramme(base, mkdtempSync(join(racine, 'base-')));
    expect(fait.erreur).toBeUndefined();
    const entree = [
      'T 50000',
      'E /cmd_vel recoit lineaire.x 0,3, lineaire.y 0, lineaire.z 0, angulaire.x 0, angulaire.y 0, angulaire.z 0, champ_inconnu [1; 2]',
      'T 100000',
      'E codeur_gauche monte',
      'T 101000',
      'E pare_chocs descend',
      'T 200000',
    ].join('\n') + '\n';
    const r = spawnSync(fait.executable!, ['--monde'], { input: entree, encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const lignes = r.stdout.split('\n');
    const premiere = lignes.indexOf('F');
    expect(lignes.slice(0, premiere)).toEqual(['B sens_gauche 0', 'J 0 sens_gauche : bas', 'B sens_droit 0', 'J 0 sens_droit : bas', 'J 0 Base mobile prête.', 'N base_mobile', 'R /cmd_vel', 'B moteur_gauche 0', 'J 0 moteur_gauche : 0 %', 'B moteur_droit 0', 'J 0 moteur_droit : 0 %']);
    expect(lignes).toContain('B moteur_gauche 0.05');
    expect(lignes).toContain('B sens_gauche 0');
    expect(lignes.some((l) => l.startsWith('P /odom recoit position.x 0, position.y 0, position.z 0, cap 0, vitesse.lineaire.x '))).toBe(true);
    expect(lignes).toContain('X choc');
    expect(lignes.filter((l) => l === 'F')).toHaveLength(5);
  });
});
