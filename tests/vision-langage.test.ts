import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { codeDuMessage } from '../src/analyse/codes.js';
import { verifierPourCarte } from '../src/cibles/carte/projet.js';
import { verifierPourGodot } from '../src/cibles/godot/projet.js';

function analyser(source: string) {
  return compiler(source);
}

describe('vision S7 — lexique, grammaire et types', () => {
  it('compile l’exemple du plan § 5.7 dans un nœud ROS 2', () => {
    const source = `noeud "chercheur" :
    variable consigne (Twist)

    recevoir vue (Image) sur "/image" :
        variable taches = taches de couleur rouge dans vue
        si taches n'est pas vide :
            variable cible = la plus grande de taches
            changer consigne.angulaire.z par (cible.centre.x - vue.largeur / 2) * -0,005 radians par seconde
        publier consigne sur "/cmd_vel"
`;
    const r = analyser(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('compile toutes les phrases S7 dans un programme', () => {
    const source = `fonction preparer avec source (image) rend image :
    variable gris = niveaux de gris de source
    variable petite = gris redimensionnee a 320 par 240
    variable douce = flou de petite de 5 pixels
    rendre bords de douce

programme :
    lire les octets du fichier "vue.png" dans octets
    variable traitee = preparer(niveaux de gris de octets)
    afficher "{traitee.largeur}x{traitee.hauteur}"
    variable p = pixel de traitee a 10, 20
    afficher "{p.rouge},{p.vert},{p.bleu}"
    variable taches_rouges = taches de couleur rouge dans octets
    variable taches_hexa = taches de couleur "#d03030" a 20 pres dans octets
    si taches_hexa n'est pas vide :
        variable cible = la plus grande de taches_hexa
        afficher "{cible.centre.x},{cible.centre.y},{cible.surface},{cible.boite.largeur}"
    variable segments = lignes dans traitee
    pour chaque s dans segments :
        afficher "{s.debut.x},{s.fin.y},{s.angle}"
    variable qrs = codes qr dans octets
    pour chaque q dans qrs :
        afficher "{q.texte} ({q.centre.x},{q.boite.hauteur})"
    enregistrer traitee dans "sortie.png"
`;
    const r = analyser(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('compile les phrases S7 dans une page avec photo dans … et choix de fichier', () => {
    const source = `page "atelier" :
    titre "Vision"
    variable cliche = rien
    variable resultat = ""
    texte resultat
    bouton "Prendre"
    quand l'utilisateur clique sur "Prendre" :
        photo dans cliche
        variable gris = niveaux de gris de cliche
        variable petite = gris redimensionnee a 160 par 120
        variable taches = taches de couleur rouge dans cliche
        variable qrs = codes qr dans cliche
        changer resultat par "{petite.largeur}x{petite.hauteur} : {nombre de taches} taches, {nombre de qrs} qr"
        enregistrer petite dans "apercu.png"
`;
    const r = analyser(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('garde les mots de la vision contextuels (utilisables comme noms de variables)', () => {
    const source = `programme :
    variable taches = 1
    variable flou = 2
    variable bords = 3
    variable lignes = 4
    variable pixel = 5
    variable codes = 6
    variable niveaux = 7
    afficher "{taches + flou + bords + lignes + pixel + codes + niveaux}"
`;
    const r = analyser(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
});

describe('vision S7 — erreurs de type, sécurité et codes HUM (plage 3800)', () => {
  it('refuse une valeur non-image dans les opérations de vision', () => {
    const cas = [
      'programme :\n    variable res = niveaux de gris de 42\n',
      'programme :\n    variable res = bords de "bonjour"\n',
      'programme :\n    variable res = flou de 12 de 5 pixels\n',
      'programme :\n    variable res = taches de couleur rouge dans 42\n',
      'programme :\n    variable res = lignes dans vrai\n',
      'programme :\n    variable res = codes qr dans 99\n',
      'programme :\n    variable res = pixel de 7 a 1, 2\n',
      'programme :\n    enregistrer 42 dans "vue.png"\n',
    ];
    for (const source of cas) {
      const r = analyser(source);
      const err = r.diagnostics.find((d) => d.gravite === 'erreur');
      expect(err, source).toBeDefined();
      expect(err!.ligne).toBe(2);
      const code = codeDuMessage(err!.message);
      expect(code, err!.message).toMatch(/^HUM-38\d\d$/);
    }
  });

  it('refuse un champ inconnu sur une image', () => {
    const source = `programme :
    lire les octets du fichier "a.png" dans octets
    variable g = niveaux de gris de octets
    afficher g.profondeur
`;
    const r = analyser(source);
    const err = r.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err).toBeDefined();
    expect(err!.ligne).toBe(4);
    expect(codeDuMessage(err!.message)).toMatch(/^HUM-38\d\d$/);
  });

  it('refuse une taille hors bornes ou nulle dans redimensionnee (sécurité)', () => {
    const source1 = `programme :
    lire les octets du fichier "a.png" dans octets
    variable g = octets redimensionnee a 0 par 240
`;
    const r1 = analyser(source1);
    const err1 = r1.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err1).toBeDefined();
    expect(err1!.ligne).toBe(3);
    expect(codeDuMessage(err1!.message)).toMatch(/^HUM-38\d\d$/);

    const source2 = `programme :
    lire les octets du fichier "a.png" dans octets
    variable g = octets redimensionnee a 20000 par 20000
`;
    const r2 = analyser(source2);
    const err2 = r2.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err2).toBeDefined();
    expect(err2!.ligne).toBe(3);
    expect(codeDuMessage(err2!.message)).toMatch(/^HUM-38\d\d$/);
  });

  it('refuse un rayon de flou invalide', () => {
    const source = `programme :
    lire les octets du fichier "a.png" dans octets
    variable g = flou de octets de 0 pixels
`;
    const r = analyser(source);
    const err = r.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err).toBeDefined();
    expect(err!.ligne).toBe(3);
    expect(codeDuMessage(err!.message)).toMatch(/^HUM-38\d\d$/);
  });

  it('refuse une couleur inconnue ou une tolérance hors bornes', () => {
    const source1 = `programme :
    lire les octets du fichier "a.png" dans octets
    variable t = taches de couleur "patate" dans octets
`;
    const r1 = analyser(source1);
    const err1 = r1.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err1).toBeDefined();
    expect(err1!.ligne).toBe(3);
    expect(codeDuMessage(err1!.message)).toMatch(/^HUM-38\d\d$/);

    const source2 = `programme :
    lire les octets du fichier "a.png" dans octets
    variable t = taches de couleur "#d03030" a 400 pres dans octets
`;
    const r2 = analyser(source2);
    const err2 = r2.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err2).toBeDefined();
    expect(err2!.ligne).toBe(3);
    expect(codeDuMessage(err2!.message)).toMatch(/^HUM-38\d\d$/);
  });

  it('refuse un chemin hors du projet ou un format non permis dans enregistrer img dans … (sécurité)', () => {
    const horsProjet = `programme :
    lire les octets du fichier "a.png" dans octets
    variable g = niveaux de gris de octets
    enregistrer g dans "../dehors.png"
`;
    const r1 = analyser(horsProjet);
    const err1 = r1.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err1).toBeDefined();
    expect(err1!.ligne).toBe(4);
    expect(codeDuMessage(err1!.message)).toMatch(/^HUM-38\d\d$/);

    const mauvaisFormat = `programme :
    lire les octets du fichier "a.png" dans octets
    variable g = niveaux de gris de octets
    enregistrer g dans "vue.svg"
`;
    const r2 = analyser(mauvaisFormat);
    const err2 = r2.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err2).toBeDefined();
    expect(err2!.ligne).toBe(4);
    expect(codeDuMessage(err2!.message)).toMatch(/^HUM-38\d\d$/);
  });

  it('refuse la vision sur la carte ESP32 en demandant d’envoyer l’image au cerveau', () => {
    const source = `branchements :
    led sur la broche 2 en sortie

micrologiciel pour "esp32-s3" :
    allumer led

noeud "capteur" :
    recevoir vue (Image) sur "/image" :
        variable t = taches de couleur rouge dans vue
        si t n'est pas vide :
            allumer led
`;
    const compile = analyser(source);
    const err = compile.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err).toBeDefined();
    expect(err!.ligne).toBe(9);
    expect(err!.message).toContain('cerveau');
    expect(codeDuMessage(err!.message)).toMatch(/^HUM-38\d\d$/);
    if (compile.application) {
      const refus = verifierPourCarte(compile.application, 'capteur.humalis', false);
      expect(refus.some((d) => d.message.includes('cerveau'))).toBe(true);
    }
  });

  it('refuse la vision sur la cible Godot avec la ligne et un code HUM', () => {
    const source = `page "jeu" :
    titre "Jeu"
    variable photo = rien
    scene "arene" de 800 par 600 avec description "Arène" :
        rectangle a 10, 10 de 20 par 20 avec couleur rouge
    a chaque image :
        variable g = niveaux de gris de photo
`;
    const compile = analyser(source);
    expect(compile.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const refus = verifierPourGodot(compile.application!);
    const err = refus.find((d) => d.gravite === 'erreur');
    expect(err).toBeDefined();
    expect(err!.ligne).toBe(7);
    expect(err!.message).toContain('godot');
    expect(codeDuMessage(err!.message)).toMatch(/^HUM-38\d\d$/);
  });

  it('analyse et type les 4 phrases S8 : marqueurs, étalonnage, objets ONNX et mouvement', () => {
    const source = `programme :
    lire les octets du fichier "vue1.png" dans img1
    lire les octets du fichier "vue2.png" dans img2
    variable photos = [img1, img2]
    etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage
    afficher "{etalonnage.largeur}x{etalonnage.hauteur} fx={etalonnage.fx} err={etalonnage.erreur}"

    variable tags = marqueurs dans img1
    pour chaque m dans tags :
        afficher "{m.numero} ({m.centre.x},{m.centre.y}) coins={nombre de m.coins}"
        si m.position n'est pas rien :
            afficher "{m.position.x},{m.position.y},{m.position.z} {m.orientation.z}"

    variable objs = objets dans img1 avec le modele "modeles/yolo.onnx"
    pour chaque o dans objs :
        afficher "{o.etiquette} {o.confiance} {o.boite.largeur}x{o.boite.hauteur}"

    variable flux = mouvement entre img1 et img2
    afficher "{flux.x},{flux.y} amp={flux.amplitude} ang={flux.angle}"
`;
    const r = analyser(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(r.application).toBeDefined();
  });

  it('garde marqueurs, objets, mouvement et etalonner contextuels (variables autorisées et mouvement est reduit intact)', () => {
    const source = `page "test" :
    titre "Contextuel S8"
    variable marqueurs = 1
    variable objets = 2
    variable mouvement = 3
    si mouvement est reduit :
        texte "Calme"
    texte "{marqueurs},{objets},{mouvement}"
`;
    const r = analyser(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('refuse un modèle ONNX hors du projet ou non .onnx, un damier hors limites et une case sans unité (sécurité S8)', () => {
    const cas: { source: string; ligne: number }[] = [
      {
        source: `programme :\n    lire les octets du fichier "a.png" dans img\n    variable o = objets dans img avec le modele "../yolo.onnx"\n`,
        ligne: 3,
      },
      {
        source: `programme :\n    lire les octets du fichier "a.png" dans img\n    variable o = objets dans img avec le modele "modeles/yolo.pt"\n`,
        ligne: 3,
      },
      {
        source: `programme :\n    lire les octets du fichier "a.png" dans img\n    variable photos = [img]\n    etalonner la camera avec les images photos et un damier de 2 par 6 cases de 25 millimetres dans cam\n`,
        ligne: 4,
      },
      {
        source: `programme :\n    lire les octets du fichier "a.png" dans img\n    variable photos = [img]\n    etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 dans cam\n`,
        ligne: 4,
      },
      {
        source: `programme :\n    lire les octets du fichier "a.png" dans img\n    variable photos = [img]\n    etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 secondes dans cam\n`,
        ligne: 4,
      },
    ];
    for (const c of cas) {
      const r = analyser(c.source);
      const err = r.diagnostics.find((d) => d.gravite === 'erreur');
      expect(err).toBeDefined();
      expect(err!.ligne).toBe(c.ligne);
      expect(codeDuMessage(err!.message)).toMatch(/^HUM-38\d\d$/);
    }
  });

  it('refuse les nouvelles phrases S8 sur ESP32 et Godot', () => {
    const esp32 = `branchements :
    led sur la broche 2 en sortie

micrologiciel pour "esp32-s3" :
    allumer led

noeud "capteur" :
    recevoir vue (Image) sur "/image" :
        variable m = marqueurs dans vue
        si m n'est pas vide :
            allumer led
`;
    const r = analyser(esp32);
    const err = r.diagnostics.find((d) => d.gravite === 'erreur');
    expect(err).toBeDefined();
    expect(err!.message).toContain('cerveau');
    expect(codeDuMessage(err!.message)).toBe('HUM-3832');
  });
});
