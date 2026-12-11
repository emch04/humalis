import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { assemblerMonde, simulerLeMonde, type FichierCompile } from '../src/robotique/lanceur.js';
import { dossierCacheHumalis } from '../src/cibles/commun/whisper-natif.js';
import { VERSION_MUJOCO } from '../src/robotique/mujoco.js';
import { dossierDEssai } from './aide-installation.js';

// Zone 5, S5 : « commande par "/cmd_vel" ». Une base différentielle commandée par un sujet : le monde transforme chaque
// consigne (Twist) en vitesses des deux roues, que leurs moteurs suivent ; aucune carte, seulement des nœuds.

const ROBOT = `robot "base" :
    chassis : boite de 30 par 14 par 8 centimetres, 2 kilogrammes
    roue gauche : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a 0, 8, -2 centimetres
    roue droite : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a 0, -8, -2 centimetres
    roulette : sphere de 1 centimetre de rayon, 10 grammes, a 12, 0, -4,5 centimetres
    moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par "/cmd_vel"
    moteur droit : fait tourner roue droite, 0,3 newtons metres au plus, commande par "/cmd_vel"
    centrale inertielle : sur le chassis a 0, 0, 2 centimetres, publie sur "/imu"
`;
const MONDE = `monde "salle" :
    sol de 8 par 6 metres avec frottement 0,9
    robot "base" a 0, 0, 0 metres regardant vers 1, 0, 0

${ROBOT}`;
const PILOTE = (lineaire: string, angulaire: string) => `noeud "pilote" :
    variable consigne (Twist)

    recevoir mesure (Imu) sur "/imu" :
        changer consigne.lineaire.x par ${lineaire} metres par seconde
        changer consigne.angulaire.z par ${angulaire} radians par seconde

    publier consigne sur "/cmd_vel" toutes les 100 millisecondes
`;

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

describe('« commande par "/cmd_vel" » : la langue', () => {
  it('lit le sujet du moteur et accepte la base de deux roues', () => {
    const r = compiler(ROBOT);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(r.application!.robots![0]!.moteurs.map((m) => [m.nom, m.sujet])).toEqual([['moteur gauche', '/cmd_vel'], ['moteur droit', '/cmd_vel']]);
  });

  it('refuse une seule roue, deux sujets, des roues du même côté, et un sujet mal écrit', () => {
    expect(erreurs(ROBOT.replace(/    moteur droit.*\n/, ''))[0]).toContain('une base commandée par un sujet a deux moteurs, un par roue, commandés par le même sujet');
    expect(erreurs(ROBOT.replace('droite, 0,3 newtons metres au plus, commande par "/cmd_vel"', 'droite, 0,3 newtons metres au plus, commande par "/autre"'))[0]).toContain('« /cmd_vel », « /autre »');
    expect(erreurs(ROBOT.replace('a 0, -8, -2', 'a 0, 8, -2'))[0]).toContain("les roues d'une base commandée par « /cmd_vel » sont deux cylindres de même rayon");
    expect(erreurs(ROBOT.replace('commande par "/cmd_vel"\n    moteur droit', 'commande par "cmd_vel"\n    moteur droit'))[0]).toContain("« cmd_vel » n'est pas un sujet ROS");
  });
});

const module = join(dossierCacheHumalis(), 'mujoco', `wasm-${VERSION_MUJOCO}`, 'package', 'mujoco.js');
const pret = existsSync(module) && spawnSync(process.env.CC || 'cc', ['--version']).status === 0;

describe.skipIf(!pret)('« commande par "/cmd_vel" » dans le monde simulé', { timeout: 180_000 }, () => {
  const racine = dossierDEssai('robotique-base-sujet');
  mkdirSync(racine, { recursive: true });
  const jouer = async (lineaire: string, angulaire: string) => {
    const dossier = mkdtempSync(join(racine, 'monde-'));
    const fichier = (nom: string, source: string): FichierCompile => {
      const chemin = join(dossier, nom);
      writeFileSync(chemin, source);
      const r = compilerProjet(chemin, (c) => (existsSync(c) ? readFileSync(c, 'utf8') : undefined), source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      return { chemin, application: r.application! };
    };
    const pilote = fichier('pilote.humalis', PILOTE(lineaire, angulaire));
    const assemble = assemblerMonde(fichier('salle.humalis', MONDE), [pilote]);
    expect(assemble.erreurs).toEqual([]);
    const rapport = join(dossier, 'rapport.jsonl');
    const fini = await simulerLeMonde(assemble, [pilote], dossier, module, { pendant: 3e6, vitesse: 'max', rapport, ecrire: () => {} });
    expect(fini).toEqual({ code: 0 });
    return JSON.parse(readFileSync(rapport, 'utf8').trim().split('\n').pop()!).robots.base;
  };

  it('avance à la vitesse demandée', async () => {
    const base = await jouer('0,2', '0');
    // 0,2 m/s pendant 2,9 s (la première consigne part à 100 ms), moins le démarrage.
    expect(base.x).toBeGreaterThan(0.5);
    expect(base.x).toBeLessThan(0.6);
    expect(Math.abs(base.y)).toBeLessThan(0.02);
    expect(Math.hypot(base.vx, base.vy)).toBeCloseTo(0.2, 1);
  });

  it('tourne sur place à la vitesse demandée', async () => {
    const base = await jouer('0', '0,5');
    // 0,5 rad/s pendant 2,9 s : 1,45 rad (83°), moins le démarrage et le glissement.
    expect(base.cap).toBeGreaterThan(1.2);
    expect(base.cap).toBeLessThan(1.5);
    expect(Math.hypot(base.x, base.y)).toBeLessThan(0.03);
  });
});
