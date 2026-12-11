import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { chargerModeles3d } from '../src/ri/modeles.js';
import { mediasDesJeux } from '../src/ri/jeux.js';
import type { SequenceRI } from '../src/ri/sequences.js';

function pageBase(corpsSequence: string, extraAvant = '', extraApres = '', extraScene = '') {
  return [
    'page "villa" :',
    '    variable voiture = fiche avec x 0 et y 0 et z 6 et rotation 20',
    '    variable parcours = [fiche avec x 5 et y 1,8 et z 10, fiche avec x 10 et y 2,6 et z 12, fiche avec x 16 et y 4 et z 16]',
    ...(extraAvant ? extraAvant.split('\n').map((l) => `    ${l}`) : []),
    '    titre "Villa"',
    '    scene 3d "villa" de 1280 par 720 avec description "La villa" :',
    '        rendu realiste',
    '        ciel avec heure 16,5 et nuages 0,2',
    '        camera a 16, 3,5, 20 regardant 0, 2, 0 avec focale 35 millimetres',
    '        cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4',
    ...(extraScene ? extraScene.split('\n').map((l) => `        ${l}`) : []),
    ...corpsSequence.split('\n').map((l) => `    ${l}`),
    ...(extraApres ? extraApres.split('\n').map((l) => `    ${l}`) : []),
  ].join('\n');
}

function erreursDe(source: string): string[] {
  return compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
}

function avertissementsDe(source: string): string[] {
  return compiler(source).diagnostics.filter((d) => d.gravite === 'avertissement').map((d) => d.message);
}

describe('P4 à P12 — langage des séquences, analyse et SequenceRI', () => {
  it('compile l’exemple complet du plan (§ 6.4) et construit SequenceRI', () => {
    const src = pageBase([
      'sequence "presentation" de 1920 par 1080 a 24 images par seconde :',
      '    qualite cinema',
      '    musique "theme.wav" avec volume 0,7 et fondu de 1 seconde',
      '    plan "arrivee" de 0 a 5 secondes :',
      '        deplacer camera de 18, 4, 22 vers 6, 2,5, 10 regardant 0, 2, 0 avec courbe douce',
      '        regler focale a 35 millimetres',
      '        animer heure du ciel de 16,5 vers 18,5',
      '        fondu depuis noir pendant 0,8 seconde',
      '    plan "voiture" de 5 a 9 secondes :',
      '        tourner camera autour de voiture a 5 metres et hauteur 1,6 metres de -30 a 45 degres',
      '        regler focale a 85 millimetres et ouverture a 2,8',
      '        mise au point sur voiture',
      '        jouer animation "phares" sur voiture a 5,5 secondes',
      '    plan "depart" de 9 a 12 secondes :',
      '        deplacer camera sur chemin parcours regardant voiture avec courbe douce',
      '        deplacer voiture de 0, 0, 6 vers 8, 0, 6 avec courbe douce',
      '        tourner voiture de 0, 0, 0 vers 0, 15, 0 degres avec courbe douce',
      '        fondu vers noir pendant 1 seconde',
    ].join('\n'));
    const r = compiler(src);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const ecran = r.application!.ecrans[0]!;
    const sequences = ecran.sequences as SequenceRI[];
    expect(sequences).toHaveLength(1);
    const seq = sequences[0]!;
    expect(seq.nom).toBe('presentation');
    expect(seq.largeur).toBe(1920);
    expect(seq.hauteur).toBe(1080);
    expect(seq.cadence).toBe(24);
    expect(seq.duree).toBe(12);
    expect(seq.qualite).toBe('cinema');
    expect(seq.musique).toMatchObject({ fichier: 'theme.wav', volume: 0.7, fondu: 1 });
    expect(seq.plans).toHaveLength(3);
    expect(seq.plans[0]).toMatchObject({ nom: 'arrivee', debut: 0, fin: 5, fonduDepuisNoir: 0.8 });
    expect(seq.plans[0]!.camera?.genre).toBe('deplacement');
    expect(seq.plans[0]!.camera?.courbe).toBe('douce');
    expect(seq.plans[1]!.camera?.genre).toBe('orbite');
    expect(seq.plans[1]!.focale).toEqual({ mode: 'fixe', valeur: 85 });
    expect(seq.plans[1]!.ouverture).toBe(2.8);
    expect(seq.plans[1]!.animations).toHaveLength(1);
    expect(seq.plans[1]!.animations[0]).toMatchObject({ nom: 'phares', cibleNom: 'voiture', instant: 5.5, sansBoucle: false, vitesse: 1 });
    expect(seq.plans[2]!.camera?.genre).toBe('chemin');
    expect(seq.plans[2]!.deplacements).toHaveLength(1);
    expect(seq.plans[2]!.rotations).toHaveLength(1);
    expect(seq.plans[2]!.fonduVersNoir).toBe(1);

    // La musique locale est recensée pour recopie des médias.
    const medias = mediasDesJeux(r.application!.ecrans);
    expect(medias.some((m) => m.chemin === 'theme.wav' && m.genre === 'audio')).toBe(true);
  });

  it('applique les valeurs par défaut (taille de scène, 24 i/s, qualité cinema) et accepte toutes les variantes P4-P12', () => {
    const src = pageBase(
      [
        'sequence "jour" pendant 6 secondes :',
        '    qualite photo',
        '    plan "un" de 0 a 3 secondes :',
        '        deplacer camera de 0, 2, 10 vers 5, 2, 10 regardant voiture avec lineaire',
        '        animer focale de 24 vers 85 millimetres',
        '        animer exposition de 0,8 vers 1,4',
        '        animer mise au point de 4 vers 12 metres',
        '    plan "deux" de 3 a 6 secondes :',
        '        tourner camera autour de 0, 1, 0 a 6 metres et hauteur 2 metres de 0 a 90 degres',
        '        jouer animation "roues" sur voiture sans boucle et vitesse 1,5',
        'sequence "nuit" :',
        '    qualite apercu',
        '    plan "fixe" de 0 a 2 secondes :',
        '        regler focale a 50 millimetres',
      ].join('\n'),
      '',
      [
        'bouton "Rejouer"',
        'quand la page se charge :',
        '    jouer la sequence "jour"',
        'quand l\'utilisateur clique sur "Rejouer" :',
        '    jouer la sequence "nuit"',
      ].join('\n'),
    );
    const r = compiler(src);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const seqs = r.application!.ecrans[0]!.sequences as SequenceRI[];
    expect(seqs).toHaveLength(2);
    expect(seqs[0]!.largeur).toBe(1280);
    expect(seqs[0]!.hauteur).toBe(720);
    expect(seqs[0]!.cadence).toBe(24);
    expect(seqs[0]!.duree).toBe(6);
    expect(seqs[0]!.qualite).toBe('photo');
    expect(seqs[0]!.plans[0]!.focale).toEqual({ mode: 'animee', debut: 24, fin: 85 });
    expect(seqs[0]!.plans[0]!.exposition).toEqual({ debut: 0.8, fin: 1.4 });
    expect(seqs[0]!.plans[0]!.miseAuPoint).toEqual({ mode: 'distance', debut: 4, fin: 12 });
    expect(seqs[0]!.plans[1]!.animations[0]).toMatchObject({ nom: 'roues', instant: 3, sansBoucle: true, vitesse: 1.5 });
    expect(seqs[1]!.qualite).toBe('apercu');
    expect(seqs[1]!.duree).toBe(2);
  });

  it('émet un avertissement au-delà de la 4K et refuse au-delà de la 8K ou cadence hors bornes', () => {
    const auDela4k = pageBase([
      'sequence "uhd" de 5120 par 2880 :',
      '    plan "p1" de 0 a 2 secondes :',
      '        regler focale a 35 millimetres',
    ].join('\n'));
    expect(erreursDe(auDela4k)).toEqual([]);
    expect(avertissementsDe(auDela4k).join('\n')).toMatch(/4K|3840/i);

    expect(erreursDe(pageBase('sequence "trop" de 8000 par 4320 :\n    plan "p1" de 0 a 2 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/7680|4320/);
    expect(erreursDe(pageBase('sequence "zero" de 0 par 1080 :\n    plan "p1" de 0 a 2 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/largeur|positiv/i);
    expect(erreursDe(pageBase('sequence "lent" a 6 images par seconde :\n    plan "p1" de 0 a 2 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/12.*120/);
    expect(erreursDe(pageBase('sequence "rapide" a 240 images par seconde :\n    plan "p1" de 0 a 2 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/12.*120/);
  });

  it('refuse les plans qui se chevauchent (avec la ligne), hors ordre, ou à durée nulle/négative', () => {
    const chevauche = pageBase([
      'sequence "s" :',
      '    plan "premier" de 0 a 5 secondes :',
      '        regler focale a 35 millimetres',
      '    plan "second" de 4 a 8 secondes :',
      '        regler focale a 50 millimetres',
    ].join('\n'));
    const errs = erreursDe(chevauche);
    expect(errs.join('\n')).toMatch(/chevauche.*premier.*ligne \d+/i);

    const desordre = pageBase([
      'sequence "s" :',
      '    plan "tard" de 5 a 9 secondes :',
      '        regler focale a 35 millimetres',
      '    plan "tot" de 0 a 4 secondes :',
      '        regler focale a 50 millimetres',
    ].join('\n'));
    expect(erreursDe(desordre).join('\n')).toMatch(/avant.*tard.*ligne \d+/i);

    expect(erreursDe(pageBase('sequence "s" :\n    plan "nul" de 3 a 3 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/fin.*début|plus grand/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "neg" de -1 a 3 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/0|négatif|positif/i);
    expect(erreursDe(pageBase('sequence "s" pendant 4 secondes :\n    plan "long" de 0 a 6 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/dépasse|pendant/i);
    expect(erreursDe(pageBase('sequence "s" :\n    qualite cinema')).join('\n')).toMatch(/au moins un plan/i);
  });

  it('refuse un fondu plus long que le plan ou négatif', () => {
    expect(erreursDe(pageBase('sequence "s" :\n    plan "court" de 0 a 2 secondes :\n        fondu depuis noir pendant 3 secondes')).join('\n')).toMatch(/fondu.*plan|dépasse/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "court" de 0 a 2 secondes :\n        fondu vers noir pendant 2,5 secondes')).join('\n')).toMatch(/fondu.*plan|dépasse/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "court" de 0 a 2 secondes :\n        fondu depuis noir pendant 0 seconde')).join('\n')).toMatch(/plus grande que 0/i);
  });

  it('refuse les cibles inconnues, mauvais types, chemins invalides, bornes de réglages et conflits', () => {
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        deplacer fantome de 0, 0, 0 vers 1, 0, 0')).join('\n')).toMatch(/fantome/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        tourner fantome de 0, 0, 0 vers 0, 90, 0 degres')).join('\n')).toMatch(/fantome/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        tourner camera autour de fantome a 5 metres et hauteur 1 metre de 0 a 45 degres')).join('\n')).toMatch(/fantome/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        mise au point sur fantome')).join('\n')).toMatch(/fantome/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        deplacer camera sur chemin un_point regardant 0, 0, 0', 'variable un_point = [fiche avec x 0 et y 1 et z 2]')).join('\n')).toMatch(/au moins 2/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        deplacer camera sur chemin pas_liste regardant 0, 0, 0', 'variable pas_liste = 42')).join('\n')).toMatch(/liste/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        tourner camera autour de voiture a 0 metres et hauteur 1 metre de 0 a 45 degres')).join('\n')).toMatch(/rayon.*0/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        regler focale a 5 millimetres')).join('\n')).toMatch(/10.*300/);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        regler focale a 50 millimetres et ouverture a 30')).join('\n')).toMatch(/1.*22/);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        animer heure du ciel de 10 vers 28')).join('\n')).toMatch(/0.*24/);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        animer exposition de 0 vers 2')).join('\n')).toMatch(/exposition.*0/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        animer mise au point de 0 vers 5 metres')).join('\n')).toMatch(/distance.*0/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 2 a 5 secondes :\n        jouer animation "phares" sur voiture a 6 secondes')).join('\n')).toMatch(/entre 2 et 5/i);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 3 secondes :\n        jouer animation "phares" sur voiture et vitesse 0')).join('\n')).toMatch(/vitesse.*0/i);
    expect(erreursDe(pageBase('sequence "s" :\n    qualite ultra\n    plan "p" de 0 a 2 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/apercu.*haute.*cinema.*photo/i);
    expect(erreursDe(pageBase('sequence "s" :\n    musique "theme.ogg"\n    plan "p" de 0 a 2 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/\.wav.*\.mp3.*\.m4a/i);
    expect(erreursDe(pageBase('sequence "s" :\n    musique "theme.wav" avec volume 2\n    plan "p" de 0 a 2 secondes :\n        regler focale a 35 millimetres')).join('\n')).toMatch(/0.*1/);
    expect(erreursDe(pageBase('sequence "s" :\n    plan "p" de 0 a 2 secondes :\n        deplacer camera de 0, 2, 8 vers 2, 2, 8 regardant 0, 0, 0\n        tourner camera autour de voiture a 5 metres et hauteur 1 metre de 0 a 45 degres')).join('\n')).toMatch(/un seul mouvement de caméra/i);
  });

  it('refuse une séquence sans scène 3d, un doublon de nom, ou jouer une séquence inconnue / hors événement', () => {
    const sansScene3d = [
      'page "vide" :',
      '    titre "Vide"',
      '    sequence "s" :',
      '        plan "p" de 0 a 2 secondes :',
      '            regler focale a 35 millimetres',
    ].join('\n');
    expect(erreursDe(sansScene3d).join('\n')).toMatch(/scene 3d/i);

    const doublon = pageBase([
      'sequence "intro" :',
      '    plan "p" de 0 a 2 secondes :',
      '        regler focale a 35 millimetres',
      'sequence "intro" :',
      '    plan "q" de 0 a 2 secondes :',
      '        regler focale a 50 millimetres',
    ].join('\n'));
    expect(erreursDe(doublon).join('\n')).toMatch(/existe déjà.*ligne \d+/i);

    const inconnue = pageBase(
      'sequence "intro" :\n    plan "p" de 0 a 2 secondes :\n        regler focale a 35 millimetres',
      '',
      'quand la page se charge :\n    jouer la sequence "absente"',
    );
    expect(erreursDe(inconnue).join('\n')).toMatch(/absente.*intro/i);

    const horsEvenement = pageBase(
      'sequence "intro" :\n    plan "p" de 0 a 2 secondes :\n        regler focale a 35 millimetres',
      '',
      'jouer la sequence "intro"',
    );
    expect(erreursDe(horsEvenement).join('\n')).toMatch(/événement/i);
  });

  it('valide les noms d’animations dans le fichier .glb lié à la cible', () => {
    // Un .glb minimal valide sans animation : jouer animation "inconnue" doit être refusé par chargerModeles3d.
    const json = JSON.stringify({
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
      buffers: [{ byteLength: 36 }],
    });
    const jsonOctets = Buffer.from(json + ' '.repeat((4 - (Buffer.byteLength(json) % 4)) % 4), 'utf8');
    const binOctets = Buffer.alloc(36);
    const total = 12 + 8 + jsonOctets.length + 8 + binOctets.length;
    const glb = Buffer.alloc(total);
    glb.writeUInt32LE(0x46546c67, 0);
    glb.writeUInt32LE(2, 4);
    glb.writeUInt32LE(total, 8);
    glb.writeUInt32LE(jsonOctets.length, 12);
    glb.writeUInt32LE(0x4e4f534a, 16);
    jsonOctets.copy(glb, 20);
    const offBin = 20 + jsonOctets.length;
    glb.writeUInt32LE(binOctets.length, offBin);
    glb.writeUInt32LE(0x004e4942, offBin + 4);
    binOctets.copy(glb, offBin + 8);

    const src = pageBase(
      'sequence "s" :\n    plan "p" de 0 a 3 secondes :\n        jouer animation "inexistante" sur voiture a 1 seconde',
      '',
      '',
      'modele "coupe.glb" a voiture.x, voiture.y, voiture.z',
    );
    const r = compiler(src);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const res = chargerModeles3d(r.application!, (c) => (c === 'coupe.glb' ? new Uint8Array(glb) : undefined));
    expect(res.erreurs.map((e) => e.message).join('\n')).toMatch(/coupe\.glb.*inexistante/);
  });
});
