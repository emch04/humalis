import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compilerProjet } from '../src/fichiers.js';
import { compiler } from '../src/compilateur.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';

const declaration = `message ros "EtatPince" depuis "atelier_interfaces/msg/EtatPince" :
    ouverture : millimetres depuis "opening"
    force : newtons
    tenue : booleen depuis "holding"
    etiquette : texte depuis "label"
    tensions : liste de volts
`;
const noeud = `noeud "pince" :
    variable etat_pince (EtatPince)

    recevoir mesure (EtatPince) sur "/mesure" :
        changer etat_pince par mesure
        changer etat_pince.ouverture par 20 millimetres
        changer etat_pince.tenue par vrai
        changer etat_pince.etiquette par "prête"
        publier etat_pince sur "/pince"
`;
const options = { nom: 'pince', source: 'pince.humalis', simulee: false };

describe('les types de messages ROS', () => {
  it('construit une interface et la relie au paquet du nœud', () => {
    const resultat = compiler(declaration + '\n' + noeud);
    expect(resultat.diagnostics).toEqual([]);
    const produit = genererMicrologiciel(resultat.application!, options);
    expect(produit.get('interfaces/atelier_interfaces/msg/EtatPince.msg')).toBe('float64 opening\nfloat64 force\nbool holding\nstring label\nfloat64[] tensions\n');
    expect(produit.get('package.xml')).toContain('<depend>atelier_interfaces</depend>');
    expect(produit.get('Dockerfile')).toContain('COPY interfaces/ src/');
    expect(produit.get('src/carte-ros2.c')).toContain('ROSIDL_GET_MSG_TYPE_SUPPORT(atelier_interfaces, msg, EtatPince)');
    expect(produit.get('src/carte-ros2.c')).toContain('message->opening');
    expect(produit.get('src/programme.c')).toContain('etiquette');
  });

  it('lit un sous-message déclaré dans un fichier utilisé', () => {
    const source = `utiliser fichier "./interfaces.humalis"
message ros "Enveloppe" depuis "atelier_interfaces/msg/Enveloppe" :
    pose : Position depuis "target"

noeud "pince" :
    variable but (Enveloppe)
    recevoir commande (Enveloppe) sur "/mesure" :
        changer but.pose.distance par commande.pose.distance
        publier but sur "/cible"
`;
    const autre = `message ros "Position" depuis "atelier_interfaces/msg/Position" :
    distance : metres
`;
    const r = compilerProjet('/atelier/projet.humalis', (f) => f === '/atelier/interfaces.humalis' ? autre : undefined, source);
    expect(r.diagnostics).toEqual([]);
    const produit = genererMicrologiciel(r.application!, options);
    expect(produit.get('interfaces/atelier_interfaces/msg/Enveloppe.msg')).toBe('atelier_interfaces/Position target\n');
    expect(produit.get('src/carte-ros2.c')).toContain('message->target.distance');
  });

  it('utilise une interface déjà fournie par ROS sans reproduire son paquet', () => {
    const source = `message ros "Niveau" depuis "atelier_interfaces/msg/Niveau" :
    valeur : nombre depuis "value"

noeud "pince" :
    variable niveau (Niveau)
    publier niveau sur "/niveau" toutes les 1 seconde
`;
    const r = compilerProjet('/atelier/projet.humalis', () => undefined, source, {
      interfaceRosInstallee: (adresse: string) => adresse === 'atelier_interfaces/msg/Niveau',
    });
    expect(r.diagnostics).toEqual([]);
    const produit = genererMicrologiciel(r.application!, options);
    expect(produit.has('interfaces/atelier_interfaces/msg/Niveau.msg')).toBe(false);
    expect(produit.get('CMakeLists.txt')).toContain('find_package(atelier_interfaces REQUIRED)');
    expect(produit.get('src/carte-ros2.c')).toContain('message->value');
  });

  it('vérifie l’unité du champ', () => {
    const resultat = compiler(declaration + '\n' + noeud.replace('20 millimetres', '20 secondes'));
    expect(resultat.application).toBeUndefined();
    expect(resultat.diagnostics.map((d) => d.message).join(' ')).toMatch(/mètre.*seconde|longueur.*durée|unité/);
  });

  it('déclare une liste de textes dans le message et prépare son stockage borné', () => {
    const source = `message ros "Etiquettes" depuis "atelier_interfaces/msg/Etiquettes" :
    noms : liste de textes depuis "names"

noeud "pince" :
    variable etiquettes (Etiquettes)
    recevoir commande (Etiquettes) sur "/mesure" :
        changer etiquettes par commande
        changer element 1 de etiquettes.noms par "premier"
        publier etiquettes sur "/cible"
`;
    const r = compiler(source);
    expect(r.diagnostics).toEqual([]);
    const produit = genererMicrologiciel(r.application!, options);
    expect(produit.get('interfaces/atelier_interfaces/msg/Etiquettes.msg')).toBe('string[] names\n');
    expect(produit.get('src/carte-ros2.c')).toContain('rosidl_runtime_c__String__Sequence__init(&message->names');
    expect(produit.get('src/programme.c')).toContain('hc_liste_textes_carte(');
  });

  it.skipIf(spawnSync('make', ['--version']).status !== 0 || spawnSync(process.env.CC || 'cc', ['--version']).status !== 0)('joue un scénario avec plusieurs listes, un texte et un booléen', () => {
    const source = `message ros "EtatPince" depuis "atelier_interfaces/msg/EtatPince" :
    tenue : booleen
    etiquette : texte
    tensions : liste de volts
    noms : liste de textes

noeud "pince" :
    variable etat_pince (EtatPince)
    recevoir mesure (EtatPince) sur "/mesure" :
        changer etat_pince par mesure
        changer element 1 de etat_pince.noms par "premier"
        afficher "{element 1 de etat_pince.noms}"
        publier etat_pince sur "/pince"
`;
    const r = compiler(source);
    expect(r.diagnostics).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-ros-'));
    try {
      for (const [nom, contenu] of genererMicrologiciel(r.application!, { ...options, simulee: true })) {
        writeFileSync(join(dossier, nom), contenu);
      }
      writeFileSync(join(dossier, 'scenario.txt'), '10 ms : /mesure recoit tenue vrai, etiquette "prête", tensions [3; 4], noms ["un"; "deux"]\nfin a 30 ms\n');
      const construction = spawnSync('make', [], { cwd: dossier, encoding: 'utf8' });
      expect(construction.status, construction.stderr).toBe(0);
      const sortie = spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8' });
      expect(sortie.status, sortie.stderr).toBe(0);
      expect(sortie.stdout).toContain('[10 ms] premier');
      expect(sortie.stdout).toContain('[10 ms] /pince : tenue vrai, etiquette "prête", tensions (2 valeurs), noms (2 valeurs)');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 30_000);

  it('refuse un type personnel sur le micrologiciel micro-ROS', () => {
    const resultat = compiler(declaration + '\n' + noeud + '\nmicrologiciel pour "esp32-s3" :\n    afficher "Prêt"\n');
    expect(resultat.diagnostics).toEqual([]);
    expect(verifierPourCarte(resultat.application!, 'pince.humalis', false)).toContainEqual(expect.objectContaining({ ligne: 1, message: expect.stringMatching(/micro-ROS.*standard/) }));
  });

  it.each([
    ['../atelier/msg/EtatPince', 'ouverture : metres', /adresse de message ROS/],
    ['atelier_interfaces/msg/EtatPince', 'ouverture : ImageInconnue', /type de champ ROS/],
    ['atelier_interfaces/msg/EtatPince', 'ouverture : EtatPince', /cycle/],
    ['atelier_interfaces/msg/EtatPince', 'ouverture : nombre depuis "in-valide"', /nom de champ ROS/],
  ] as const)('refuse un message mal formé %s et %s', (adresse, champ, motif) => {
    const resultat = compiler(`message ros "EtatPince" depuis "${adresse}" :\n    ${champ}\n` + noeud);
    expect(resultat.diagnostics).toContainEqual(expect.objectContaining({ ligne: expect.any(Number), message: expect.stringMatching(motif) }));
  });

  it.each(['Point', 'Vector3', 'Quaternion', 'Pose', 'PoseStamped', 'Image', 'CameraInfo', 'PointCloud2', 'JointState', 'Range', 'Temperature'])('utilise le type standard %s', (type) => {
    const resultat = compiler(`noeud "capteur" :
    variable mesure (${type})
    publier mesure sur "/mesure" toutes les 1 seconde
`);
    expect(resultat.diagnostics).toEqual([]);
    const produit = genererMicrologiciel(resultat.application!, options);
    expect(produit.get('src/carte-ros2.c')).toContain(`msg, ${type})`);
  });
});
