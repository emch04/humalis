// L'étape 5G des jeux, le son 3D (phrases 51 et 52 de la proposition validée, et la phrase 28 devenue spatiale) :
// - 51 : son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7
//        son "moteur.wav" sur vehicule en boucle avec portee 60 metres
// - 52 : acoustique "exterieur"
//        acoustique "grotte" avec reverberation 0,7 et murs qui etouffent le son
// - 28 : jouer le son "choc.wav" depuis caisse (spatial : avant, arrière, hauteur)
// Couvre : lecture et refus, RI, recopie des sons, formules communes (gain, Doppler, acoustique) identiques dans les
// quatre langages, code produit sur le web (PannerNode, ConvolverNode, BiquadFilter, auditeur), Apple et Android
// (miniaudio, couche C, liaison), Windows, et l'exemple exemples/jeux/son.
import { describe, it, expect } from 'vitest';
import { sinus, cosinus, puissance } from '../src/cibles/commun/maths-exactes.js';
import { existsSync, readFileSync } from 'node:fs';
import { programme, erreurs } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { son3dCs } from '../src/cibles/windows/son3d.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import { JEUX_JS } from '../src/cibles/commun/jeux-web.js';
import { PHYSIQUE_JS } from '../src/cibles/commun/physique-web.js';
import { PHYSIQUE_CPP } from '../src/cibles/commun/physique-natif.js';
import { mediasLocaux } from '../src/ri/medias.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';
import type { NoeudVue } from '../src/ri/types.js';
import {
  ACOUSTIQUES,
  COUPURE_LIBRE,
  COUPURE_OCCLUSION,
  FONDU_ARRET_SON,
  PORTEE_SON_DEFAUT,
  VITESSE_SON,
  FORMULES_SON_JS,
  FORMULES_SON_SWIFT,
  FORMULES_SON_KOTLIN,
  FORMULES_SON_CS,
  gainDistance,
  gainPonctuel,
  hauteurDoppler,
  reglagesAcoustique,
} from '../src/cibles/commun/son3d.js';
import { SON_H, SON_C, EMPREINTE_MINIAUDIO, VERSION_MINIAUDIO, emploieLeSon3d } from '../src/cibles/commun/son-natif.js';

const page = (scene: string[], image: string[] = [], variables: string[] = []) =>
  programme(
    'page "p" :',
    '>variable vehicule = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0',
    '>variable caisse = fiche avec x 0 et y 3 et z 0 et largeur 1 et hauteur 1 et profondeur 1',
    ...variables.map((v) => `>${v}`),
    '>titre "P"',
    '>scene 3d "s" de 10 par 10 avec description "s" :',
    ...scene.map((l) => `>>${l}`),
    ...(image.length ? ['>a chaque image :', ...image.map((l) => `>>${l}`)] : []),
  );

const erreursCompil = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

function formes(corps: NoeudVue[]): FormeRI[] {
  return corps.flatMap((n) => (n.type === 'forme' ? [n as FormeRI] : n.type === 'repetition' ? formes(n.corps) : n.type === 'condition' ? [...formes(n.alors), ...formes(n.sinon)] : []));
}
function scenes(corps: NoeudVue[]): SceneRI[] {
  return corps.flatMap((n) => (n.type === 'scene' ? [n as unknown as SceneRI] : 'corps' in n && Array.isArray((n as { corps?: unknown }).corps) ? scenes((n as { corps: NoeudVue[] }).corps) : []));
}

describe('Étape 5G — le son 3D (phrases 51 et 52)', () => {
  describe('1. Lecture, analyse et refus clairs', () => {
    it('accepte les tournures validées des phrases 51 et 52', () => {
      expect(
        erreursCompil(
          page([
            'camera qui suit vehicule a 6 metres derriere',
            'son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7',
            'son "moteur.wav" sur vehicule en boucle avec portee 60 metres',
            'acoustique "exterieur"',
          ]),
        ),
      ).toEqual([]);
      for (const ambiance of ['exterieur', 'foret', 'salle', 'couloir', 'grotte', 'cathedrale']) {
        expect(erreursCompil(page([`acoustique "${ambiance}" avec reverberation 0,7`])), ambiance).toEqual([]);
      }
      // « murs qui etouffent le son » : dans une scène avec physique (ici, la gravité écrite).
      const physique = page(['acoustique "grotte" avec reverberation 0,7 et murs qui etouffent le son', 'son "eau.mp3" a 1, 0, 2 en boucle']).replace('description "s" :', 'description "s" et gravite 9,81 :');
      expect(erreursCompil(physique)).toEqual([]);
    });

    it('refuse un son de scène sans « en boucle », sans place, sans guillemets, ou d’un format que miniaudio ne lit pas', () => {
      expect(erreursCompil(page(['son "riviere.wav" a 1, 0, 0']))[0]).toMatch(/en boucle/);
      expect(erreursCompil(page(['son "riviere.wav" en boucle']))[0]).toMatch(/place|sur/);
      expect(erreursCompil(page(['son riviere a 1, 0, 0 en boucle']))[0]).toMatch(/guillemets/);
      expect(erreursCompil(page(['son "riviere.ogg" a 1, 0, 0 en boucle']))[0]).toMatch(/\.wav ou \.mp3/);
      expect(erreursCompil(page(['son "riviere.m4a" a 1, 0, 0 en boucle']))[0]).toMatch(/\.wav ou \.mp3/);
    });

    it('refuse une portée nulle, un volume ou une réverbération hors de 0 à 1, un réglage inconnu', () => {
      expect(erreursCompil(page(['son "r.wav" a 1, 0, 0 en boucle avec portee 0 metres']))[0]).toMatch(/portée/);
      expect(erreursCompil(page(['son "r.wav" a 1, 0, 0 en boucle avec volume 1,5']))[0]).toMatch(/volume/);
      expect(erreursCompil(page(['son "r.wav" a 1, 0, 0 en boucle avec vitesse 2']))[0]).toMatch(/ne se règle pas/);
      expect(erreursCompil(page(['acoustique "grotte" avec reverberation 1,2']))[0]).toMatch(/réverbération/);
      expect(erreursCompil(page(['acoustique "piscine"']))[0]).toMatch(/exterieur.*foret.*salle.*couloir.*grotte.*cathedrale/);
      expect(erreursCompil(page(['acoustique grotte']))[0]).toMatch(/guillemets/);
    });

    it('refuse deux acoustiques, des murs qui étouffent sans physique, un son de scène dans une scène 2d', () => {
      expect(erreursCompil(page(['acoustique "salle"', 'acoustique "grotte"']))[0]).toMatch(/une seule acoustique/);
      expect(erreursCompil(page(['acoustique "grotte" et murs qui etouffent le son']))[0]).toMatch(/physique/);
      const deuxD = programme('page "p" :', '>scene "s" de 10 par 10 avec description "s" :', '>>son "r.wav" a 1, 0, 0 en boucle');
      expect(erreursCompil(deuxD)[0]).toMatch(/scène 3d/);
    });

    it('« sur » attend une fiche avec x, y et z', () => {
      expect(erreursCompil(page(['son "moteur.wav" sur 3 en boucle']))[0]).toMatch(/fiche/);
    });
  });

  describe('2. Représentation intermédiaire et recopie des sons', () => {
    it('produit les formes « son » et « acoustique » et recopie les sons de la scène', () => {
      const src = page([
        'son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7',
        'son "moteur.wav" sur vehicule en boucle',
        'acoustique "grotte" avec reverberation 0,7',
      ]);
      const res = compiler(src);
      expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const app = res.application!;
      const scene = scenes(app.ecrans[0]!.vue)[0]!;
      const fs = formes(scene.corps);
      const riviere = fs.find((f) => f.genre === 'son' && f.fichier === 'riviere.wav')!;
      expect(riviere.portee).toEqual({ type: 'nombre', valeur: 40 });
      expect(riviere.volume).toEqual({ type: 'nombre', valeur: 0.7 });
      expect(riviere.z).toBeDefined();
      const moteur = fs.find((f) => f.genre === 'son' && f.fichier === 'moteur.wav')!;
      expect(moteur.suivi).toBeDefined();
      const acoustique = fs.find((f) => f.genre === 'acoustique')!;
      expect(acoustique.ambiance).toBe('grotte');
      expect(acoustique.reverberation).toEqual({ type: 'nombre', valeur: 0.7 });
      const medias = mediasLocaux(app).filter((m) => m.genre === 'audio').map((m) => m.chemin);
      expect(medias).toEqual(expect.arrayContaining(['riviere.wav', 'moteur.wav']));
    });
  });

  describe('3. Formules communes, écrites une fois', () => {
    it('baisse avec la distance jusqu’à zéro à la portée', () => {
      expect(gainDistance(0, 40)).toBe(1);
      expect(gainDistance(4, 40)).toBeCloseTo(0.9, 10);
      expect(gainDistance(20, 40)).toBeCloseTo(0.1, 10);
      expect(gainDistance(40, 40)).toBe(0);
      expect(gainDistance(55, 40)).toBe(0);
      // Un son ponctuel garde la baisse du niveau 3.
      expect(gainPonctuel(1)).toBe(1);
      expect(gainPonctuel(10)).toBeCloseTo(0.2, 10);
      expect(PORTEE_SON_DEFAUT).toBe(50);
      expect(FONDU_ARRET_SON).toBe(0.05);
    });

    it('fait monter le son qui approche et descendre celui qui s’éloigne (Doppler borné)', () => {
      const auditeur = [0, 0, 0] as const;
      const repos = [0, 0, 0] as const;
      expect(hauteurDoppler([10, 0, 0], [0, 0, 0], auditeur, repos)).toBe(1);
      const approche = hauteurDoppler([10, 0, 0], [-34.3, 0, 0], auditeur, repos);
      expect(approche).toBeCloseTo(VITESSE_SON / (VITESSE_SON - 34.3), 10);
      expect(hauteurDoppler([10, 0, 0], [34.3, 0, 0], auditeur, repos)).toBeLessThan(1);
      expect(hauteurDoppler([10, 0, 0], [-1000, 0, 0], auditeur, repos)).toBe(2);
      expect(hauteurDoppler([10, 0, 0], [1000, 0, 0], auditeur, repos)).toBeCloseTo(VITESSE_SON / (VITESSE_SON * 1.5), 10);
      // L'auditeur qui avance vers la source entend plus haut.
      expect(hauteurDoppler([10, 0, 0], repos, auditeur, [20, 0, 0])).toBeGreaterThan(1);
      expect(hauteurDoppler([0, 0, 0], [5, 0, 0], auditeur, repos)).toBe(1);
    });

    it('a six ambiances et une réverbération réglable', () => {
      expect(Object.keys(ACOUSTIQUES)).toEqual(['exterieur', 'foret', 'salle', 'couloir', 'grotte', 'cathedrale']);
      expect(reglagesAcoustique('grotte').duree).toBeGreaterThan(reglagesAcoustique('salle').duree);
      expect(reglagesAcoustique('grotte', 0).humide).toBe(0);
      expect(reglagesAcoustique('grotte', 1).humide).toBeCloseTo(0.7, 10);
      expect(reglagesAcoustique('exterieur').humide).toBeLessThan(reglagesAcoustique('cathedrale').humide);
      expect(COUPURE_LIBRE).toBeGreaterThan(COUPURE_OCCLUSION);
    });

    it('la version JavaScript donne exactement les mêmes nombres', () => {
      const f = new Function(`${FORMULES_SON_JS}; return { gainDistanceHumalis, gainPonctuelHumalis, hauteurDopplerHumalis, reglagesAcoustiqueHumalis };`)();
      for (const d of [0, 0.5, 1, 3, 4, 7.5, 20, 39.9, 40, 80]) for (const p of [1, 10, 40, 60]) expect(f.gainDistanceHumalis(d, p)).toBe(gainDistance(d, p));
      for (const d of [0, 1, 2, 3, 50]) expect(f.gainPonctuelHumalis(d)).toBe(gainPonctuel(d));
      const cas: [number[], number[], number[], number[]][] = [
        [[10, 2, -3], [-5, 0, 1], [0, 1, 0], [0, 0, 0]],
        [[-4, 0, 9], [0, 0, -30], [1, 1, 1], [2, 0, 3]],
        [[0, 0, 0], [1, 1, 1], [0, 0, 0], [0, 0, 0]],
      ];
      for (const [s, vs, a, va] of cas) expect(f.hauteurDopplerHumalis(s, vs, a, va)).toBe(hauteurDoppler(s as never, vs as never, a as never, va as never));
      for (const amb of Object.keys(ACOUSTIQUES)) for (const r of [undefined, 0, 0.35, 1]) expect(f.reglagesAcoustiqueHumalis(amb, r)).toEqual(reglagesAcoustique(amb, r));
    });

    it('Swift, Kotlin et C# portent les mêmes constantes et les mêmes formules, avec leurs propres nombres', () => {
      for (const [langue, code] of [['swift', FORMULES_SON_SWIFT], ['kotlin', FORMULES_SON_KOTLIN], ['cs', FORMULES_SON_CS]] as const) {
        expect(code, langue).toContain('343.0');
        expect(code, langue).toContain('1200.0');
        expect(code, langue).toContain('20000.0');
        for (const amb of Object.keys(ACOUSTIQUES)) expect(code, langue).toContain(`"${amb}"`);
        // Aucun nombre à la française ni suffixe de flottant dans le code produit.
        expect(code, langue).not.toMatch(/\d,\d/);
        expect(code, langue).not.toMatch(/\b\d+\.\d+f\b/);
      }
    });
  });

  describe('4. Le web : Web Audio', () => {
    it('le module des jeux place l’auditeur, une source HRTF par son, un passe-bas et une réverbération', () => {
      expect(JEUX_JS).toContain('createPanner');
      expect(JEUX_JS).toContain("'HRTF'");
      expect(JEUX_JS).toContain('createConvolver');
      expect(JEUX_JS).toContain('createBiquadFilter');
      expect(JEUX_JS).toContain('playbackRate');
      expect(JEUX_JS).toMatch(/listener/);
      expect(JEUX_JS).toContain('export function sonsScene3d');
      expect(JEUX_JS).toContain('gainDistanceHumalis');
      expect(() => new Function(JEUX_JS.replace(/^import .*$/gm, '').replace(/^export /gm, ''))).not.toThrow();
      expect(JEUX3D_JS).toContain('sonsScene3d');
      expect(() => new Function(JEUX3D_JS.replace(/^import .*$/gm, '').replace(/^export /gm, ''))).not.toThrow();
    });

    it('le rayon des murs ignore le corps de la source, sur le web comme en natif (une voiture n’est pas son propre mur)', () => {
      const web = PHYSIQUE_JS.slice(PHYSIQUE_JS.indexOf('Monde.prototype.occulte'), PHYSIQUE_JS.indexOf('};', PHYSIQUE_JS.indexOf('Monde.prototype.occulte')));
      expect(web).toMatch(/memePlace\(/);
      expect(web).not.toMatch(/l - 0\.3, undefined/);
      const natif = PHYSIQUE_CPP.slice(PHYSIQUE_CPP.indexOf('int hp_occlusion('), PHYSIQUE_CPP.indexOf('int hp_contact('));
      expect(natif).toContain('t.c ? t.c->id : BodyID()');
    });

    it('une scène qui n’a que des sons en boucle se met à sonner après le premier geste', async () => {
      // Avant : le contexte audio n'était créé que par un « jouer le son » ; une scène sans lui restait muette.
      const ecoutes: Record<string, () => void> = {};
      const contextes: unknown[] = [];
      const demandes: string[] = [];
      const param = () => ({ value: 0, setTargetAtTime() {}, cancelScheduledValues() {} });
      const noeud = () => ({ connect: (n: unknown) => n, positionX: param(), positionY: param(), positionZ: param(), frequency: param(), Q: param(), gain: param(), playbackRate: param(), start() {}, stop() {} });
      class FauxContexte {
        currentTime = 0;
        destination = {};
        listener = { positionX: param(), positionY: param(), positionZ: param(), forwardX: param(), forwardY: param(), forwardZ: param(), upX: param(), upY: param(), upZ: param() };
        constructor() { contextes.push(this); }
        resume() {}
        createPanner() { return noeud(); }
        createBiquadFilter() { return noeud(); }
        createGain() { return noeud(); }
        createConvolver() { return noeud(); }
        createBufferSource() { return noeud(); }
        createBuffer() { return { getChannelData: () => new Float32Array(8) }; }
        decodeAudioData() { return Promise.resolve({}); }
        get sampleRate() { return 8000; }
      }
      const fenetre = { AudioContext: FauxContexte, addEventListener: (t: string, f: () => void) => { ecoutes[t] = f; } };
      const documentFaux = { addEventListener() {}, hidden: false };
      const fetchFaux = (a: string) => { demandes.push(a); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }); };
      const corps = JEUX_JS.replace(/^import .*$/gm, '').replace(/^export /gm, '') + '\nreturn { sonsScene3d };';
      const signal = (v: unknown) => ({ value: v });
      const rien = () => {};
      const { sonsScene3d } = new Function('window', 'document', 'fetch', 'navigator', 'signal', 'effet', 'nettoyer', 'sansSuivi', 'signalerErreur', 'imageDuSite', 'CARTES', 'sinusExactHumalis', 'cosinusExactHumalis', 'puissanceExacteHumalis', corps)(
        fenetre, documentFaux, fetchFaux, {}, signal, rien, rien, (f: () => unknown) => f(), rien, rien, {}, sinus, cosinus, puissance);
      const etat = { oeil: [0, 1.7, 6], cible: [0, 1.7, 5], acoustique: { ambiance: 'foret' }, sources: [{ cle: 'k|riviere.wav#0', adresse: 'riviere.wav', x: 12, y: 0, z: -20, portee: 40, volume: 0.7 }] };
      sonsScene3d('clairiere', etat);
      expect(contextes).toHaveLength(0); // rien avant le geste
      ecoutes.keydown!();
      sonsScene3d('clairiere', etat);
      expect(contextes).toHaveLength(1);
      expect(demandes).toEqual(['riviere.wav']);
    });

    it('le projet produit écrit les sources et l’acoustique de la scène, et recopie les sons', () => {
      const src = page([
        'camera qui suit vehicule a 6 metres derriere',
        'son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7',
        'son "moteur.wav" sur vehicule en boucle avec portee 60 metres',
        'acoustique "grotte" avec reverberation 0,7',
      ]);
      const res = compiler(src);
      expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const medias = new Map([
        ['riviere.wav', { taille: 4, genre: 'audio' as const, contenu: 'UklGRg==' }],
        ['moteur.wav', { taille: 4, genre: 'audio' as const, contenu: 'UklGRg==' }],
      ]);
      const web = genererProjetMoteur(res.application!, { nom: 'p', source: 'p.humalis', medias });
      const tout = [...web.values()].join('\n');
      expect(tout).toMatch(/g: "son"/);
      expect(tout).toMatch(/g: "acoustique"/);
      expect(tout).toContain('riviere.wav');
      expect([...web.keys()].some((k) => k.endsWith('sons/riviere.wav') || k.endsWith('riviere.wav'))).toBe(true);
    });
  });

  describe('5. Apple, Android et Windows : miniaudio', () => {
    it('la couche C de miniaudio a son moteur, son auditeur, ses sources, sa réverbération et son passe-bas', () => {
      expect(VERSION_MINIAUDIO).toBe('0.11.25');
      expect(EMPREINTE_MINIAUDIO).toMatch(/^[0-9a-f]{64}$/);
      for (const f of ['hs_ouvrir', 'hs_fermer', 'hs_ecouteur', 'hs_donnees', 'hs_source', 'hs_regler', 'hs_arreter', 'hs_ponctuel', 'hs_acoustique']) {
        expect(SON_H, f).toContain(f);
        expect(SON_C, f).toContain(f);
      }
      expect(SON_C).toContain('MINIAUDIO_IMPLEMENTATION');
      expect(SON_C).toContain('ma_reverb_node');
      expect(SON_C).toContain('ma_lpf_node');
      expect(SON_C).toContain('ma_attenuation_model_none');
      expect(SON_C).toContain('ma_sound_set_doppler_factor');
      expect(SON_C).toContain('ma_resource_manager_register_encoded_data');
    });

    it('sur iPhone, miniaudio garde la session audio de l’application (pas de micro, pas de « lecture et enregistrement »)', () => {
      // Par défaut miniaudio passe la session en PlayAndRecord : il écraserait la catégorie « ambiance » des sons du jeu.
      expect(SON_C).toContain('ma_ios_session_category_none');
      expect(SON_C).toMatch(/reglages\.pContext\s*=\s*&contexte/);
      expect(SON_C).toContain('ma_context_uninit(&contexte)');
    });

    it('chaque cible native branche son moteur de son 3d sur la caméra', () => {
      const src = page([
        'camera qui suit vehicule a 6 metres derriere',
        'son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7',
        'acoustique "salle"',
      ], ['jouer le son "choc.wav" depuis caisse']);
      const res = compiler(src);
      expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const app = res.application!;
      expect(emploieLeSon3d(app)).toBe(true);
      const sons = new Map([['miniaudio/miniaudio.h', '/* miniaudio */'], ['miniaudio/LICENSE', 'MIT-0']]);

      const apple = genererProjetApple(app, { nom: 'p', source: 'p.humalis', miniaudio: sons });
      expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const cles = [...apple.fichiers.keys()];
      expect(cles.some((k) => k.endsWith('SonHumalis/Package.swift'))).toBe(true);
      expect(cles.some((k) => k.endsWith('son_humalis.m'))).toBe(true);
      expect(cles.some((k) => k.endsWith('include/son_humalis.h'))).toBe(true);
      expect(cles.some((k) => k.endsWith('miniaudio/miniaudio.h'))).toBe(true);
      const swift = [...apple.fichiers.entries()].filter(([k]) => k.endsWith('.swift')).map(([, v]) => v).join('\n');
      expect(swift).toContain('hs_ecouteur');
      expect(swift).toContain('hs_source');

      const android = genererProjetAndroid(app, { nom: 'p', source: 'p.humalis', miniaudio: sons });
      expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const ak = [...android.fichiers.keys()];
      expect(ak.some((k) => k.endsWith('cpp/son_humalis.c'))).toBe(true);
      expect(ak.some((k) => k.endsWith('cpp/son_jni.c'))).toBe(true);
      const cmake = [...android.fichiers.entries()].find(([k]) => k.endsWith('cpp/CMakeLists.txt'))![1];
      expect(cmake).toContain('sonhumalis');
      const kt = [...android.fichiers.entries()].filter(([k]) => k.endsWith('.kt')).map(([, v]) => v).join('\n');
      expect(kt).toContain('System.loadLibrary("sonhumalis")');

      const windows = genererProjetWindows(app, { nom: 'p', source: 'p.humalis' });
      expect(windows.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const cs = [...windows.fichiers.entries()].filter(([k]) => k.endsWith('.cs')).map(([, v]) => v).join('\n');
      expect(cs).toContain('Son3dHumalis');
    });
    it('Windows : Hexa.NET.MiniAudio et HexaGen.Runtime épinglés à la version exacte, seulement quand une scène a du son 3d', () => {
      const lire = (src: string) => [...genererProjetWindows(compiler(src).application!, { nom: 'p', source: 'p.humalis' }).fichiers.entries()];
      const avec = lire(page(['son "riviere.wav" a 12, 0, -20 en boucle']));
      const csproj = avec.find(([k]) => k.endsWith('.csproj'))![1];
      expect(csproj).toContain('<PackageReference Include="Hexa.NET.MiniAudio" Version="[1.0.1]" />');
      expect(csproj).toContain('<PackageReference Include="HexaGen.Runtime" Version="[1.1.24]" />');
      const sans = lire(page(['cube a 0, 0, 0 de 1 par 1 par 1']));
      const csprojSans = sans.find(([k]) => k.endsWith('.csproj'))![1];
      expect(csprojSans).not.toContain('Hexa');
      expect(sans.find(([k]) => k === 'LISEZMOI.md')![1]).not.toContain('miniaudio');
    });

    it('Windows : miniaudio.dll se charge aussi depuis un .exe d’un seul fichier, et son absence ne fait pas tomber la scène', () => {
      // Défaut vu dans la VM Windows 11 ARM le 3 déc. : le chargeur de HexaGen ne regarde pas le dossier où un .exe
      // d'un seul fichier dépose ses bibliothèques natives ; MiniAudio levait TypeInitializationException, non rattrapée,
      // et toute la scène 3d refusait de se dessiner.
      const app = compiler(page(['son "riviere.wav" a 12, 0, -20 en boucle'])).application!;
      const cs = [...genererProjetWindows(app, { nom: 'p', source: 'p.humalis' }).fichiers.entries()]
        .filter(([k]) => k.endsWith('.cs')).map(([, v]) => v).join('\n');
      expect(cs).toMatch(/LibraryLoader\.InterceptLibraryLoad \+= \(string nom, out nint poignee\) =>\s*NativeLibrary\.TryLoad\(nom, typeof\(Son3dHumalis\)\.Assembly, DllImportSearchPath\.AssemblyDirectory, out poignee\)/);
      // Revue 4.0.0, zone 11 : la recherche s'arrête aux dossiers natifs de .NET et à celui de l'assembly (ni dossier
      // courant, ni PATH).
      const ouvrir = cs.slice(cs.indexOf('public static bool Ouvrir()'));
      expect(ouvrir.indexOf('BrancherChargeur();')).toBeGreaterThan(-1);
      expect(ouvrir.indexOf('BrancherChargeur();')).toBeLessThan(ouvrir.indexOf('MiniAudio.EngineConfigInit()'));
      expect(ouvrir).toMatch(/catch \(Exception e\) when \(e is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException or TypeInitializationException\)/);
    });

    it('le LISEZMOI produit cite miniaudio et ses paquets avec leurs licences, sur chaque cible native', () => {
      const app = compiler(page(['son "riviere.wav" a 12, 0, -20 en boucle'])).application!;
      const sons = new Map([['miniaudio/miniaudio.h', '/* miniaudio */']]);
      const windows = genererProjetWindows(app, { nom: 'p', source: 'p.humalis' }).fichiers.get('LISEZMOI.md')!;
      expect(windows).toMatch(/miniaudio 0\.11\.25.*MIT-0/s);
      expect(windows).toMatch(/Hexa\.NET\.MiniAudio 1\.0\.1.*MIT/s);
      expect(windows).toMatch(/HexaGen\.Runtime 1\.1\.24.*MIT/s);
      expect(windows).toMatch(/win-x64.*win-arm64|win-arm64.*win-x64/s);
      const apple = [...genererProjetApple(app, { nom: 'p', source: 'p.humalis', miniaudio: sons }).fichiers.entries()].find(([k]) => k.endsWith('LISEZMOI.md'))![1];
      const android = [...genererProjetAndroid(app, { nom: 'p', source: 'p.humalis', miniaudio: sons }).fichiers.entries()].find(([k]) => k.endsWith('LISEZMOI.md'))![1];
      for (const l of [apple, android]) expect(l).toMatch(/miniaudio 0\.11\.25.*MIT-0/s);
    });

    it('la même spatialisation des deux côtés : atténuation et Doppler de miniaudio coupés, ceux de Humalis appliqués', () => {
      const cs = son3dCs(false);
      const reglagesC = [...SON_C.matchAll(/ma_sound_set_(spatialization_enabled|positioning|attenuation_model|doppler_factor)\(&v->son, ([^)]+)\)/g)].map((m) => `${m[1]}=${m[2]}`);
      expect(reglagesC).toEqual(['spatialization_enabled=MA_TRUE', 'positioning=ma_positioning_absolute', 'attenuation_model=ma_attenuation_model_none', 'doppler_factor=0.0f']);
      expect(cs).toContain('SoundSetSpatializationEnabled(v.Son, 1)');
      expect(cs).toContain('SoundSetPositioning(v.Son, MaPositioning.Absolute)');
      expect(cs).toContain('SoundSetAttenuationModel(v.Son, MaAttenuationModel.None)');
      expect(cs).toContain('SoundSetDopplerFactor(v.Son, 0)');
      expect(SON_C).toContain('ma_engine_listener_set_world_up(&moteur, 0, 0.0f, 1.0f, 0.0f)');
      expect(cs).toContain('EngineListenerSetWorldUp(moteur, 0, 0, 1, 0)');
    });
  });

  describe('6. L’exemple exemples/jeux/son', () => {
    it('compile sans erreur, avec des sources qui tournent autour de la caméra', () => {
      const chemin = 'exemples/jeux/son/son.humalis';
      expect(existsSync(chemin)).toBe(true);
      const source = readFileSync(chemin, 'utf8');
      expect(source).toMatch(/son "[^"]+" sur \w+ en boucle/);
      expect(source).toContain('acoustique');
      expect(erreursCompil(source)).toEqual([]);
      const res = compiler(source);
      for (const m of mediasLocaux(res.application!).filter((x) => x.genre === 'audio')) expect(existsSync(`exemples/jeux/son/${m.chemin}`), m.chemin).toBe(true);
    });
  });
});
