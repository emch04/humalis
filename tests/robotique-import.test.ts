import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lireXml } from '../src/robotique/xml.js';
import { importerMjcfRobot, importerSdf, importerUrdf, quaternionRpy } from '../src/robotique/import.js';
import { compilerProjet } from '../src/fichiers.js';
import { assemblerMonde } from '../src/robotique/lanceur.js';
import { dossierDEssai } from './aide-installation.js';

// Zone 5, S1 : les portes de sortie (robot URDF ou MJCF, monde SDF ou MJCF) et la sécurité du plan (§ 8) : XML sans
// DOCTYPE ni entité, chemins relatifs, tailles bornées.

const racine = dossierDEssai('robotique-import');
mkdirSync(racine, { recursive: true });

export const URDF = `<?xml version="1.0"?>
<robot name="chariot">
  <!-- Le corps et deux roues. -->
  <link name="corps">
    <inertial><mass value="1.5"/><inertia ixx="0.01" iyy="0.02" izz="0.02" ixy="0" ixz="0" iyz="0"/></inertial>
    <collision><geometry><box size="0.3 0.2 0.08"/></geometry></collision>
  </link>
  <link name="roue_gauche">
    <inertial><mass value="0.05"/><inertia ixx="0.0001" iyy="0.0001" izz="0.0001" ixy="0" ixz="0" iyz="0"/></inertial>
    <collision><origin rpy="1.5708 0 0"/><geometry><cylinder radius="0.035" length="0.02"/></geometry></collision>
  </link>
  <link name="roue_droite">
    <inertial><mass value="0.05"/><inertia ixx="0.0001" iyy="0.0001" izz="0.0001" ixy="0" ixz="0" iyz="0"/></inertial>
    <collision><origin rpy="1.5708 0 0"/><geometry><mesh filename="modeles/roue.stl" scale="1 1 1"/></geometry></collision>
  </link>
  <joint name="axe_gauche" type="continuous"><parent link="corps"/><child link="roue_gauche"/><origin xyz="0 0.11 -0.02"/><axis xyz="0 1 0"/></joint>
  <joint name="axe_droit" type="continuous"><parent link="corps"/><child link="roue_droite"/><origin xyz="0 -0.11 -0.02"/><axis xyz="0 1 0"/></joint>
</robot>
`;

describe('le lecteur XML strict', () => {
  it('lit les éléments, les attributs, les cinq entités et les références numériques', () => {
    const doc = lireXml('<?xml version="1.0"?><a x="1 &amp; 2"><b y=\'&#233;&#x41;\'/>texte &lt;ok&gt;</a>', 'f.xml');
    expect(doc).toMatchObject({ nom: 'a', attributs: { x: '1 & 2' }, texte: 'texte <ok>' });
    expect(doc.enfants[0]!.attributs.y).toBe('éA');
  });

  it('refuse DOCTYPE, ENTITY, une entité inconnue, une instruction de traitement, une profondeur sans fin', () => {
    expect(() => lireXml('<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><r>&x;</r>', 'f.urdf')).toThrow(/f\.urdf, ligne 1 : les déclarations DOCTYPE et ENTITY sont refusées/);
    expect(() => lireXml('<r>&x;</r>', 'f.urdf')).toThrow(/l'entité « &x; » n'est pas permise/);
    expect(() => lireXml('<r><?php echo 1 ?></r>', 'f.urdf')).toThrow(/instructions de traitement sont refusées/);
    expect(() => lireXml('<a>'.repeat(200) + '</a>'.repeat(200), 'f.urdf')).toThrow(/plus de 128 éléments imbriqués/);
    expect(() => lireXml('<r>\n<a></b></r>', 'f.urdf')).toThrow(/f\.urdf, ligne 2 : « <\/b> » ferme « <a> »/);
  });
});

describe('robot URDF', () => {
  it('devient un arbre de corps MuJoCo : liens, articulations, masses, formes, modèles', () => {
    const r = importerUrdf(URDF, 'chariot.urdf', 'chariot');
    expect(r.racine.nom).toBe('chariot/corps');
    expect(r.racine.geoms[0]).toContain('type="box" size="0.15 0.1 0.04"');
    expect(r.racine.enfants.map((c) => [c.nom, c.articulation?.nom, c.articulation?.genre, c.pos])).toEqual([
      ['chariot/roue_gauche', 'chariot/axe_gauche', 'hinge', [0, 0.11, -0.02]],
      ['chariot/roue_droite', 'chariot/axe_droit', 'hinge', [0, -0.11, -0.02]],
    ]);
    expect(r.racine.enfants[0]!.inertie).toBe('<inertial pos="0 0 0" quat="1 0 0 0" mass="0.05" fullinertia="0.0001 0.0001 0.0001 0 0 0"/>');
    expect(r.maillages).toEqual([{ nom: 'chariot/roue_droite', fichier: 'modeles/roue.stl', echelle: '1 1 1' }]);
    const q = quaternionRpy(Math.PI / 2, 0, 0);
    expect(q[0]).toBeCloseTo(Math.SQRT1_2, 9);
    expect(q[1]).toBeCloseTo(Math.SQRT1_2, 9);
  });

  it('refuse package://, une adresse, « .. », un lien qui bouge sans masse, une articulation flottante', () => {
    expect(() => importerUrdf(URDF.replace('modeles/roue.stl', 'package://chariot/roue.stl'), 'chariot.urdf', 'c')).toThrow(/doit être un chemin relatif, dans le dossier du fichier \(ni package:\/\//);
    expect(() => importerUrdf(URDF.replace('modeles/roue.stl', '../roue.stl'), 'chariot.urdf', 'c')).toThrow(/doit être un chemin relatif/);
    expect(() => importerUrdf(URDF.replace('modeles/roue.stl', 'roue.dae'), 'chariot.urdf', 'c')).toThrow(/n'est pas un fichier OBJ ou STL/);
    expect(() => importerUrdf(URDF.replace(/<inertial><mass value="0.05"\/>[^]*?<\/inertial>/, ''), 'chariot.urdf', 'c')).toThrow(/le lien « roue_gauche » n'a pas de masse/);
    expect(() => importerUrdf(URDF.replace('type="continuous"', 'type="floating"'), 'chariot.urdf', 'c')).toThrow(/est floating : seules revolute, continuous, prismatic et fixed sont lues/);
  });
});

describe('robot MJCF et monde SDF', () => {
  it('un robot MJCF : son premier corps recopié, noms préfixés, articulation libre retirée, inclusions refusées', () => {
    const r = importerMjcfRobot('<mujoco><worldbody><body name="bras"><freejoint/><geom type="box" size="0.1 0.1 0.1" mass="1" class="x"/><body name="avant" pos="0 0 0.2"><joint name="coude" type="hinge" axis="0 1 0"/><geom type="capsule" size="0.02 0.1" mass="0.2"/></body></body></worldbody></mujoco>', 'bras.xml', 'b');
    expect(r.racine.nom).toBe('b/bras');
    expect(r.racine.geoms.join('')).not.toContain('freejoint');
    expect(r.racine.geoms.join('')).not.toContain('class=');
    expect(r.racine.geoms.join('')).toContain('<joint name="b/coude" type="hinge" axis="0 1 0"/>');
    expect(() => importerMjcfRobot('<mujoco><include file="autre.xml"/><worldbody><body/></worldbody></mujoco>', 'bras.xml', 'b')).toThrow(/<include> est refusé/);
    expect(() => importerMjcfRobot('<mujoco><worldbody><body><composite type="cable"/></body></worldbody></mujoco>', 'bras.xml', 'b')).toThrow(/<composite> n'est pas lu/);
  });

  it('un monde SDF : sol, modèles fixes et libres, chacun une forme nommée ; <include> refusé', () => {
    const m = importerSdf(`<sdf version="1.9"><world name="entrepot">
      <model name="sol"><static>true</static><link name="l"><collision name="c"><geometry><plane><normal>0 0 1</normal><size>20 20</size></plane></geometry></collision></link></model>
      <model name="etagere"><static>true</static><pose>2 1 0.5 0 0 0</pose><link name="l"><collision name="c"><geometry><box><size>0.4 2 1</size></box></geometry></collision></link></model>
      <model name="carton"><pose>1 -1 0.1 0 0 0</pose><link name="l"><inertial><mass>0.3</mass></inertial><collision name="c"><geometry><box><size>0.2 0.2 0.2</size></box></geometry></collision></link></model>
    </world></sdf>`, 'entrepot.sdf');
    expect(m.sol).toBe('sol');
    expect(m.formes).toEqual([{ nom: 'etagere', geom: 'etagere' }, { nom: 'carton', geom: 'carton', corps: 'carton' }]);
    expect(m.lignes.join('\n')).toContain('<geom name="etagere" type="box" size="0.2 1 0.5"');
    expect(m.lignes.join('\n')).toMatch(/<body name="carton" pos="1 -1 0.1" quat="1 0 0 0">\s*<freejoint\/>/);
    expect(() => importerSdf('<sdf><world><include><uri>model://x</uri></include></world></sdf>', 'e.sdf')).toThrow(/<include> est refusé/);
  });
});

describe('un robot importé dans le monde, par le lanceur', () => {
  it('le robot URDF est posé, ses moteurs nomment ses articulations ou ses roues', () => {
    const dossier = mkdtempSync(join(racine, 'urdf-'));
    mkdirSync(join(dossier, 'modeles'));
    writeFileSync(join(dossier, 'chariot.urdf'), URDF);
    writeFileSync(join(dossier, 'modeles', 'roue.stl'), 'solid roue\nendsolid roue\n');
    const source = [
      'robot "chariot" depuis "chariot.urdf" :',
      '    moteur gauche : fait tourner roue_gauche, 0,2 newtons metres au plus',
      '    moteur droit : fait tourner axe_droit, 0,2 newtons metres au plus',
      '    laser : sur corps a 0, 0, 6 centimetres, 90 rayons, de 0,1 a 5 metres, publie sur "/scan"',
      '',
      'monde "cour" :',
      '    sol de 4 par 4 metres',
      '    robot "chariot" a 0, 0, 0 regardant vers 1, 0, 0',
    ].join('\n');
    writeFileSync(join(dossier, 'cour.humalis'), source);
    const lire = (c: string) => (existsSync(c) ? readFileSync(c, 'utf8') : undefined);
    const r = compilerProjet(join(dossier, 'cour.humalis'), lire, source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const a = assemblerMonde({ chemin: join(dossier, 'cour.humalis'), application: r.application! }, []);
    expect(a.erreurs).toEqual([]);
    // Posé par le bas de ses roues (rayon 3,5 cm, 2 cm sous le centre), à 1 mm près (la rotation 1,5708 n'est pas tout à fait π/2).
    expect(a.mjcf).toMatch(/<body name="chariot\/corps" pos="0 0 0\.05600\d*" quat="1 0 0 0">/);
    expect(a.mjcf).toContain('<freejoint name="chariot"/>');
    expect(a.mjcf).toContain('<motor name="chariot/moteur_gauche" joint="chariot/axe_gauche" gear="0.2" ctrlrange="-1 1"/>');
    expect(a.mjcf).toContain('<motor name="chariot/moteur_droit" joint="chariot/axe_droit" gear="0.2" ctrlrange="-1 1"/>');
    expect(a.mjcf).toContain('<mesh name="chariot/roue_droite" file="modeles/roue.stl" scale="1 1 1"/>');
    expect(a.mjcf).toContain('<site name="chariot/laser" pos="0 0 0.06"');
    expect(a.modeles.map((m) => m.nom)).toEqual(['modeles/roue.stl']);
    const faux = compilerProjet(join(dossier, 'cour.humalis'), lire, source.replace('fait tourner axe_droit', 'fait tourner axe_arriere'));
    expect(assemblerMonde({ chemin: join(dossier, 'cour.humalis'), application: faux.application! }, []).erreurs).toEqual([
      'ligne 3 : le moteur « moteur droit » nomme « axe_arriere », qui n\'est ni une articulation ni une pièce articulée de chariot.urdf. Articulations : axe_gauche, axe_droit.',
    ]);
  });
});
