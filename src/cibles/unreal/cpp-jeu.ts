/**
 * La logique d'un jeu en C++ (cible Unreal, étapes U6 et U7) : `HumalisLogique.h` et `HumalisLogique.cpp`, la classe
 * `HumalisLogique` qui garde l'état de la page (ses variables sont des membres), joue ses événements (« a chaque
 * image » 60 fois par seconde, le chargement, les touchers, les clics) et rend, à chaque image, les formes de la scène
 * et les éléments de l'interface (des fiches, comme `_formes` et `_interface` de la cible Godot).
 *
 * Le modèle d'exécution est celui des jeux de Godot (src/cibles/godot/jeux2d.ts et jeux3d.ts) : le moteur du jeu
 * d'Unreal (`AHumalisJeu`, cpp-moteur.ts) accorde avec ces fiches des acteurs natifs (StaticMeshActor, lumières,
 * caméra cinéma, corps de Chaos, véhicules, personnages) et les widgets de l'interface. Ce qui est écrit en toutes
 * lettres au premier niveau de la scène est posé dans le niveau par le script Python d'éditeur (le projet U1) : le jeu
 * le laisse tel qu'il est (« fixe »), on le voit et on le déplace dans Unreal Editor.
 *
 * La logique ne parle au moteur que par l'interface `hm::Jeu` (cpp-jeu-interface.ts) : elle se compile et se lance
 * aussi sans Unreal, ce que font les essais.
 */
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Action, Application, Ecran, Gestionnaire, NoeudVue, Option, Valeur } from '../../ri/types.js';
import type { ActionSonRI, EntreeParDessus, FormeRI, SceneRI, ValeurJeuRI } from '../../ri/jeux.js';
import { ligneLocale } from '../../fichiers.js';
import { estFichierLocal, nomDeLaCopie } from '../../ri/medias.js';
import { repereNonLu } from '../../ri/jeux.js';
import { camel } from '../web/noms.js';
import { constante } from '../godot/jeux2d.js';
import { placeBandeauMesures } from '../commun/mesures-scene.js';
import { CHAMPS_CORPS_NOMBRES } from '../../analyse/physique.js';
import { GenerateurCpp, PorteeCpp, SANS_CONTRACTION, chaineCpp, commentaireCpp, nombreCpp, nomVariableCpp } from './cpp-logique.js';
import { nomActifSequence } from './sequences.js';

/** Le nom d'actif Unreal d'un fichier ou d'un matériau : la règle de `_nom_actif` du script Python d'éditeur. */
export function nomActif(texte: string, prefixe = 'Actif'): string {
  let propre = texte.replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!propre || !/^[A-Za-z]/.test(propre)) propre = propre ? `${prefixe}_${propre}` : prefixe;
  return propre.slice(0, 48);
}

/** Le nom de base d'un fichier, sans dossier ni extension. */
function base(fichier: string): string {
  return (fichier.split('/').pop() ?? fichier).replace(/\.[^.]+$/, '');
}

/** Le dossier d'un modèle glTF importé par Interchange : `/Game/Modeles/<nom>`. */
export function dossierModele(fichier: string): string {
  return `/Game/Modeles/${nomActif(base(fichier), 'Modele')}`;
}

/** L'actif d'un son importé : `/Game/Sons/<nom>.<nom>`. */
export function actifSon(fichier: string): string {
  const n = nomActif(base(fichier), 'Son');
  return `/Game/Sons/${n}.${n}`;
}

/** L'actif d'un matériau de la page : `/Game/Materiaux/<nom>.<nom>`. */
export function actifMateriau(nom: string): string {
  const n = nomActif(nom, 'Mat');
  return `/Game/Materiaux/${n}.${n}`;
}

/** Les sons qu'Unreal importe (USoundWave) : le WAV ; le MP3, l'OGG et le M4A ne passent pas par l'import d'Unreal. */
const SONS_UNREAL = /\.wav$/i;

/** Les formes qu'une scène 3d pose dans le niveau quand elles sont écrites en toutes lettres (premier niveau). */
const FORMES_POSABLES = new Set(['cube', 'sphere', 'plan', 'eau', 'modele', 'modeles', 'soleil', 'lumiere', 'ambiante', 'ciel', 'brouillard', 'vue']);

/**
 * Les formes que le script d'éditeur pose toujours dans le niveau (étapes U2 et U3), même quand une valeur change : le jeu
 * ne les suit pas encore, elles gardent leur valeur de départ (un avertissement le dit).
 */
/** Parmi elles, celles que le jeu suit quand une valeur change : il met à jour les acteurs que le script a posés. */
const FORMES_SUIVIES = new Set(['ciel', 'brouillard', 'eau']);

const FORMES_DU_NIVEAU = new Set(['ciel', 'brouillard', 'eau', 'modeles', 'projecteur', 'panneau', 'terrain', 'morceau', 'zone', 'reflets', 'miseAuPoint']);

/** Les champs d'une forme qui portent une valeur (évaluée à chaque image quand elle n'est pas écrite en toutes lettres). */
const CHAMPS_VALEURS: (keyof FormeRI)[] = ['x', 'y', 'z', 'largeur', 'hauteur', 'profondeur', 'rayon', 'couleur', 'echelle', 'intensite', 'portee', 'champ', 'focale', 'ouverture', 'heure', 'nuages', 'debut', 'fin', 'vagues', 'animationModele', 'porteeOmbres'];

/**
 * Une forme que le script Python d'éditeur pose dans le niveau (et que le jeu laisse telle qu'elle est) : au premier
 * niveau de la scène, d'un genre posable, sans corps qui bouge, et dont chaque valeur est écrite en toutes lettres.
 * « modeles … selon » (des instances) est toujours posé dans le niveau.
 */
export function formeFixeUnreal(f: FormeRI): boolean {
  if (FORMES_DU_NIVEAU.has(f.genre)) return true;
  if (!FORMES_POSABLES.has(f.genre)) return false;
  if (f.physique === 'mobile' || f.natif) return false;
  // Un modèle animé est placé par le jeu, qui joue son animation.
  if (f.animationModele || f.melangeAnimation) return false;
  for (const champ of CHAMPS_VALEURS) {
    const v = f[champ] as Valeur | undefined;
    if (v !== undefined && constante(v) === undefined) return false;
  }
  for (const triplet of [f.rotation3, f.cible, f.direction]) {
    if (triplet && triplet.some((v) => constante(v) === undefined)) return false;
  }
  return true;
}

/** Vrai si le programme est un jeu interactif (le projet a alors un module C++) ; sinon scène et vidéo, sans C++. */
export function estJeuInteractif(application: Application, ecran: Ecran, scene: SceneRI): boolean {
  if (ecran.gestionnaires.length > 0) return true;
  if (scene.physique) return true;
  if (scene.parDessus?.length) return true;
  const natifs = JSON.stringify(scene.corps).includes('"genre":"natif"');
  if (natifs && (application.dessins3d ?? []).some((d) => (d as { unreal?: string }).unreal)) return true;
  return false;
}

/** Une entrée de l'interface : un élément de la page (place « page ») ou de « par-dessus la scene ». */
type EntreeInterface = { place: EntreeParDessus['place'] | 'page'; noeud: NoeudVue };

/** Ce que la logique d'un jeu rend au projet Unreal. */
export interface JeuCpp {
  logiqueH: string;
  logiqueCpp: string;
  diagnostics: Diagnostic[];
  /** Les modèles glTF que le jeu place lui-même (à importer par le script Python même s'ils ne sont pas posés). */
  modeles: string[];
  /** Les sons du jeu (.wav), importés par le script Python sous /Game/Sons. */
  sons: string[];
  /** Les dessins écrits à la main pour Unreal (P13) : leur nom et leur fichier .cpp. */
  natifs: { nom: string; fichier: string }[];
  /** Le jeu a de la physique, des véhicules (et le rayon de leurs roues), une interface, des séquences. */
  physique: boolean;
  vehicules: boolean;
  rayonRoues: number;
  interface: boolean;
  sequences: boolean;
  /** Le jeu joue dans les salons du serveur Humalis (WebSocket). */
  salons: boolean;
}

export class GenerateurJeuCpp extends GenerateurCpp {
  protected override etape = 'étapes U6 et U7 : les jeux interactifs en C++ et la physique Chaos';
  private readonly modeles = new Set<string>();
  private readonly sons = new Set<string>();
  private readonly natifs = new Map<string, string>();
  private vehicules = false;
  private salons = false;
  private rayonRoues: number | undefined;
  private sequences = false;

  constructor(application: Application, source: string, private readonly ecran: Ecran, private readonly scene: SceneRI) {
    super(application, source);
    this.nomsPris = new Set([...ecran.etat.map((e) => nomVariableCpp(e.nom)), ...ecran.calculs.map((c) => nomVariableCpp(c.nom))]);
  }

  /** Le nom d'actif de chaque séquence de la page, comme extraireSequencesUnreal (sequences.ts) le donne. */
  private actifsSequences(): Map<string, string> {
    const r = new Map<string, string>();
    const pris = new Set<string>();
    for (const seq of this.ecran.sequences ?? []) {
      let actif = nomActifSequence(seq.nom);
      let suffixe = 2;
      while (pris.has(actif)) actif = `${nomActifSequence(seq.nom).slice(0, 44)}_${suffixe++}`;
      pris.add(actif);
      if (!r.has(seq.nom)) r.set(seq.nom, actif);
    }
    return r;
  }

  /** Le plus grand numéro de manette lu (1 à 4) : le jeu crée autant de joueurs locaux. */
  private manettes = 1;
  private manette(n: number | undefined): void {
    if (n !== undefined) this.manettes = Math.max(this.manettes, Math.min(4, Math.max(1, Math.floor(n))));
  }

  private avertir(message: string, ligne = this.ligne): void {
    if (!this.diagnostics.some((d) => d.ligne === ligne && d.message === message)) this.diagnostics.push({ gravite: 'avertissement', ligne, message });
  }

  /** Une portée qui voit les variables et les calculs de la page (les membres de la classe). */
  private portee(retourneValeur = false): PorteeCpp {
    const p = new PorteeCpp(retourneValeur, this.nomsPris);
    const voir = (nom: string, type: Parameters<PorteeCpp['types']['set']>[1], facultatif?: boolean) => {
      p.blocs[0]!.add(nomVariableCpp(nom));
      p.types.set(nom, type);
      if (facultatif) p.facultatives.add(nom);
    };
    for (const e of this.ecran.etat) voir(e.nom, e.type, e.facultatif);
    for (const c of this.ecran.calculs) voir(c.nom, c.type, c.facultatif);
    return p;
  }

  private son(fichier: string | undefined): string | undefined {
    if (fichier === undefined || !estFichierLocal(fichier)) {
      this.refuser(`le son « ${fichier ?? ''} », qui n'est pas un fichier posé à côté du jeu`);
      return undefined;
    }
    if (!SONS_UNREAL.test(fichier)) {
      this.refuser(`le son « ${fichier} » : Unreal importe les sons .wav (convertissez le .mp3, le .ogg ou le .m4a en .wav)`);
      return undefined;
    }
    this.sons.add(fichier);
    return chaineCpp(actifSon(fichier));
  }

  // ─── Les valeurs et les retours d'une partie ──────────────────────────

  protected override valeurJeu(v: ValeurJeuRI, p: PorteeCpp): string {
    const x = (w: Valeur | undefined) => (w ? this.valeur(w, p) : 'hm::Valeur()');
    const memeScene = (): string | undefined => (v.scene !== undefined && v.scene !== this.scene.id ? this.refuser(`la scène « ${v.scene.replace(/^scene-/, '')} » (le projet Unreal ne traduit que la première scène 3d du fichier)`) : undefined);
    switch (v.operation) {
      case 'touche': return `hm::Valeur(jeu_.touche(${chaineCpp(v.touche ?? '')}))`;
      case 'bouton': this.manette(v.manette); return `hm::Valeur(jeu_.bouton(${chaineCpp(v.bouton ?? 'a')}, ${v.manette ?? 1}))`;
      case 'axe': this.manette(v.manette); return `hm::Valeur(jeu_.axe(${chaineCpp(v.axe ?? 'horizontal')}, ${v.manette ?? 1}))`;
      case 'souris': return `hm::Valeur(jeu_.souris(${chaineCpp(v.axe ?? 'horizontal')}))`;
      case 'sceneTouchee': return memeScene() ?? 'hm::Valeur(jeu_.scene_touchee())';
      case 'point': return memeScene() ?? 'jeu_.point()';
      case 'doigts': return memeScene() ?? 'jeu_.doigts()';
      case 'mesures': return memeScene() ?? 'jeu_.mesures()';
      case 'collision': return `hm::Valeur(hm::collision(jeu_, ${x(v.gauche)}, ${x(v.droite)}))`;
      case 'collisions': return `hm::collisions(jeu_, ${x(v.gauche)}, ${x(v.droite)}, ${Boolean(v.negation)})`;
      case 'objetTouche': return `hm::Valeur(jeu_.objet_touche(${x(v.gauche)}))`;
      case 'vitesse': return `hm::Valeur(jeu_.vitesse_de(${x(v.gauche)}))`;
      case 'corps': {
        const champs = `{${(v.champs ?? ['x', 'y', 'z']).map((c) => chaineCpp(camel(c))).join(', ')}}`;
        return `jeu_.relire${v.liste ? '_liste' : ''}(${x(v.gauche)}, ${champs})`;
      }
      case 'rayon': {
        const [dx, dy, dz] = v.vecteur ?? [];
        return `jeu_.rayon(${x(v.gauche)}, ${x(dx)}, ${x(dy)}, ${x(dz)}, ${v.distance ? x(v.distance) : 'hm::Valeur(1.0)'})`;
      }
      case 'deplacer':
      case 'rebondir': return this.refuser(`« ${v.operation} » (un jeu 2d : la cible unreal ne traduit que les scènes 3d)`);
      case 'hauteurTerrain': {
        // L'altitude du maillage du terrain posé par le script d'éditeur (U3), lue par un rayon vers le bas.
        const terrain = nomActif(nomDeLaCopie(v.fichier ?? '').replace(/\.[^.]+$/, ''), 'Modele');
        return `hm::Valeur(jeu_.hauteur_terrain(${chaineCpp(`/Game/Modeles/${terrain}_`)}, ${x(v.gauche)}, ${x(v.droite)}))`;
      }
      // Unreal charge tout le niveau d'un coup : une zone est toujours chargée.
      case 'zoneChargee': return 'hm::Valeur(true)';
      case 'chemin':
        this.avertir('« chemin de … a … » : le jeu Unreal n\'a pas encore de navigation ; le chemin rendu va tout droit du départ à l\'arrivée.');
        return `hm::Valeur(hm::Liste{${x(v.gauche)}, ${x(v.droite)}})`;
      case 'repere': return this.refuser(repereNonLu(v).message.replace(/\.$/, ''));
      default: return this.refuser(`« ${v.operation} » (une valeur de jeu)`);
    }
  }

  protected override actionJeu(a: Extract<Action, { type: 'son' | 'physique' | 'jouerSequence' }>, p: PorteeCpp, l: string[], r: string): void {
    const x = (v: Valeur | undefined) => (v ? this.valeur(v, p) : 'hm::Valeur(0.0)');
    const instruction = (code: string) => l.push(`${r}${this.poserLigne()} ${code};`);
    if (a.type === 'jouerSequence') {
      this.sequences = true;
      // L'actif ULevelSequence que construit le script d'éditeur des séquences (U5), même règle de nom.
      const actif = this.actifsSequences().get(a.nom) ?? nomActifSequence(a.nom);
      instruction(`jeu_.jouer_sequence(${chaineCpp(`/Game/Sequences/${actif}.${actif}`)})`);
      return;
    }
    if (a.type === 'physique') {
      switch (a.operation) {
        case 'avancer': instruction('jeu_.avancer_physique()'); return;
        case 'pousser': instruction(`jeu_.pousser(${x(a.objet)}, ${(a.vecteur ?? []).map(x).join(', ')})`); return;
        case 'force': instruction(`jeu_.appliquer_force(${x(a.objet)}, ${(a.vecteur ?? []).map(x).join(', ')})`); return;
        case 'conduire': instruction(`jeu_.conduire(${x(a.objet)}, ${x(a.acceleration)}, ${x(a.direction)}, ${x(a.frein)})`); return;
        case 'deplacer': instruction(`jeu_.deplacer_personnage(${x(a.objet)}, ${(a.vecteur ?? []).map(x).join(', ')})`); return;
        default: this.refuser(`« ${(a as { operation: string }).operation} » (la physique)`); return;
      }
    }
    const s = a as ActionSonRI & { ligne?: number };
    switch (s.operation) {
      case 'son': {
        const chemin = this.son(s.fichier);
        if (!chemin) return;
        if (s.depuis) instruction(`jeu_.jouer_son_3d(${chemin}, ${s.volume ? x(s.volume) : 'hm::Valeur()'}, ${x(s.depuis)})`);
        else instruction(`jeu_.jouer_son(${chemin}, ${s.volume ? x(s.volume) : 'hm::Valeur()'})`);
        return;
      }
      case 'musique': {
        const chemin = this.son(s.fichier);
        if (chemin) instruction(`jeu_.jouer_musique(${chemin}, ${Boolean(s.boucle)}, ${s.volume ? x(s.volume) : 'hm::Valeur()'})`);
        return;
      }
      case 'arreterMusique': instruction('jeu_.arreter_musique()'); return;
      case 'vibrer': this.manette(s.manette); instruction(`jeu_.vibrer(${s.duree ? x(s.duree) : 'hm::Valeur(0.2)'}, ${s.manette ?? 1})`); return;
      case 'tourner': instruction(`jeu_.tourner_camera(${x(s.angle)})`); return;
    }
  }

  protected override valeurInterface(v: Extract<Valeur, { type: 'salon' | 'champ' }>, p: PorteeCpp): string {
    if (v.type === 'champ') return `jeu_.champ(${chaineCpp(v.id)})`;
    this.salons = true;
    return { joueurs: 'jeu_.salon_joueurs()', connecte: 'hm::Valeur(jeu_.salon_connecte())', code: 'hm::Valeur(jeu_.salon_code())', evenement: 'jeu_.salon_evenement()', expediteur: 'hm::Valeur(jeu_.salon_expediteur())' }[v.operation];
  }

  protected override actionInterface(a: Extract<Action, { type: 'salon' | 'viderChamp' | 'remplirChamp' }>, p: PorteeCpp, l: string[], r: string): void {
    if (a.type === 'viderChamp') l.push(`${r}${this.poserLigne()} jeu_.remplir_champ(${chaineCpp(a.id)}, hm::Valeur());`);
    else if (a.type === 'remplirChamp') l.push(`${r}${this.poserLigne()} jeu_.remplir_champ(${chaineCpp(a.id)}, ${this.valeur(a.valeur, p)});`);
    else {
      // Les salons du serveur Humalis (comme Godot et le web) : entrer attend la réponse du serveur ; un refus est une
      // erreur qu'« essayer » rattrape.
      this.salons = true;
      const x = (w: Valeur) => this.valeur(w, p);
      const nom = chaineCpp(a.salon ?? '');
      let code: string;
      switch (a.operation) {
        case 'creer': code = `jeu_.salon_entrer(${nom}, "creer", hm::Valeur())`; break;
        case 'rejoindre': code = a.code ? `jeu_.salon_entrer(${nom}, "code", ${x(a.code)})` : `jeu_.salon_entrer(${nom}, "ouvert", hm::Valeur())`; break;
        case 'quitter': code = 'jeu_.salon_quitter()'; break;
        case 'partager': code = `jeu_.salon_partager(${x(a.valeur!)})`; break;
        default: code = `jeu_.salon_envoyer(${chaineCpp(a.evenement ?? '')}, ${a.valeur ? x(a.valeur) : 'hm::Valeur()'})`;
      }
      l.push(`${r}${this.poserLigne()} ${code};`);
    }
  }

  // ─── Les formes de la scène ───────────────────────────────────────────

  /** La fiche d'une forme, telle que `formes` la rend au moteur du jeu ; undefined si elle n'est pas traduite. */
  private descripteur(f: FormeRI, cle: string, p: PorteeCpp): string | undefined {
    const x = (v: Valeur) => this.valeur(v, p);
    const champs: string[] = [`{"cle", hm::Valeur(${cle})}`, `{"forme", hm::Valeur(${chaineCpp(f.genre)})}`];
    const ajouter = (nom: string, v: Valeur | undefined) => {
      if (v) champs.push(`{${chaineCpp(nom)}, ${x(v)}}`);
    };
    const texte = (nom: string, t: string) => champs.push(`{${chaineCpp(nom)}, hm::Valeur(${chaineCpp(t)})}`);
    const drapeau = (nom: string, oui: boolean | undefined) => {
      if (oui) champs.push(`{${chaineCpp(nom)}, hm::Valeur(true)}`);
    };
    const place = () => {
      ajouter('x', f.x);
      ajouter('y', f.y);
      ajouter('z', f.z);
      ajouter('rx', f.rotation3?.[0]);
      ajouter('ry', f.rotation3?.[1]);
      ajouter('rz', f.rotation3?.[2]);
      ajouter('echelle', f.echelle);
    };
    const physique = () => {
      if (!f.physique) return;
      texte('ph', f.physique);
      texte('k', String(f.cle ?? f.ligne));
      ajouter('masse', f.masse);
      ajouter('rebond', f.rebond);
      ajouter('frottement', f.frottement);
      if (f.roues) champs.push(`{"roues", hm::Valeur(${f.roues.nombre})}`);
      ajouter('rayon_roues', f.roues?.rayon);
    };
    const modele = (fichier: string | undefined): boolean => {
      if (fichier === undefined || !estFichierLocal(fichier) || !/\.(glb|gltf)$/i.test(fichier)) {
        this.refuser(`le modèle « ${fichier ?? ''} », qui n'est pas un fichier glTF posé à côté du jeu`);
        return false;
      }
      this.modeles.add(fichier);
      texte('modele', dossierModele(fichier));
      return true;
    };
    switch (f.genre) {
      case 'vue':
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('cx', f.cible?.[0]);
        ajouter('cy', f.cible?.[1]);
        ajouter('cz', f.cible?.[2]);
        ajouter('champ', f.champ);
        ajouter('focale', f.focale);
        ajouter('ouverture', f.ouverture);
        break;
      case 'poursuite':
        ajouter('suit', f.suivi);
        ajouter('distance', f.distance);
        ajouter('champ', f.champ);
        ajouter('focale', f.focale);
        ajouter('ouverture', f.ouverture);
        drapeau('sans_traverser', f.sansTraverser);
        break;
      case 'cube':
      case 'sphere':
      case 'plan':
        place();
        ajouter('largeur', f.largeur);
        ajouter('hauteur', f.hauteur);
        ajouter('profondeur', f.profondeur);
        ajouter('rayon', f.rayon);
        if (f.materiau !== undefined) texte('materiau', actifMateriau(f.materiau));
        ajouter('couleur', f.couleur);
        drapeau('sans_ombre', f.sansOmbre);
        physique();
        break;
      case 'personnage':
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('hauteur', f.hauteur);
        physique();
        break;
      case 'modele':
      case 'vehicule':
        if (!modele(f.fichier)) return undefined;
        place();
        ajouter('largeur', f.largeur);
        ajouter('hauteur', f.hauteur);
        ajouter('profondeur', f.profondeur);
        physique();
        drapeau('sans_ombre', f.sansOmbre);
        if (f.genre === 'vehicule') {
          this.vehicules = true;
          const r = f.roues ? constante(f.roues.rayon) : 0.35;
          if (typeof r === 'number') {
            if (this.rayonRoues !== undefined && this.rayonRoues !== r) this.avertir(`les roues des véhicules d'un même jeu ont le même rayon dans le projet Unreal (${String(this.rayonRoues).replace('.', ',')} m) : celui de ce véhicule est ramené à ce rayon.`, f.ligne);
            else this.rayonRoues = r;
          } else this.avertir('le rayon des roues d\'un véhicule s\'écrit en toutes lettres pour Unreal (les roues de Chaos sont réglées à la compilation) : 0,35 m est pris.', f.ligne);
        }
        // L'animation du .glb (importée par Interchange avec ses maillages squelettiques) : son nom, sa vitesse, une fois.
        ajouter('animation', f.animationModele);
        ajouter('vitesse_animation', f.vitesseAnimation);
        drapeau('sans_boucle', f.sansBoucle);
        if (f.melangeAnimation) this.avertir('le mélange de deux animations n\'est pas encore traduit pour Unreal (comme pour Godot) : le modèle joue la première.', f.ligne);
        if (f.melangeAnimation && !f.animationModele) ajouter('animation', f.melangeAnimation.premiere);
        break;
      case 'soleil':
        ajouter('dx', f.direction?.[0]);
        ajouter('dy', f.direction?.[1]);
        ajouter('dz', f.direction?.[2]);
        ajouter('intensite', f.intensite);
        ajouter('couleur', f.couleur);
        break;
      case 'lumiere':
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('couleur', f.couleur);
        ajouter('intensite', f.intensite);
        ajouter('portee', f.portee);
        break;
      case 'ambiante':
        ajouter('couleur', f.couleur);
        ajouter('intensite', f.intensite);
        break;
      case 'son': {
        const chemin = this.son(f.fichier);
        if (!chemin) return undefined;
        champs.push(`{"son", hm::Valeur(${chemin})}`);
        texte('k', String(f.ligne));
        if (f.suivi) ajouter('suit', f.suivi);
        else {
          ajouter('x', f.x);
          ajouter('y', f.y);
          ajouter('z', f.z);
        }
        ajouter('portee', f.portee);
        ajouter('volume', f.volume);
        break;
      }
      case 'acoustique':
        drapeau('murs', f.mursEtouffent);
        if (f.ambiance !== undefined || f.reverberation) this.avertir('la réverbération d\'une acoustique n\'est pas encore traduite pour Unreal : seuls les murs qui étouffent le son le sont (occlusion par rayon).', f.ligne);
        break;
      case 'natif': {
        const nom = f.natif?.nom ?? '';
        const dessin = (this.application.dessins3d ?? []).find((d) => d.nom === nom) as { unreal?: string } | undefined;
        if (!dessin?.unreal) {
          this.avertir(`le dessin écrit à la main « ${nom} » n'a pas de fichier pour Unreal : déclarez-le avec utiliser dessin 3d "${nom}" sur web "…" et sur unreal "./natif/${nom}.cpp" ; le projet s'ouvre sans lui.`, f.ligne);
          return undefined;
        }
        this.natifs.set(nom, dessin.unreal);
        texte('classe', base(dessin.unreal));
        texte('nom', nom);
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        champs.push(`{"reglages", hm::Valeur(hm::Fiche{${(f.natif?.reglages ?? []).map((r) => `{${chaineCpp(r.nom)}, ${x(r.valeur)}}`).join(', ')}})}`);
        break;
      }
      case 'ciel':
        // Le ciel du niveau (U2) : l'heure tourne le soleil, les nuages se montrent ou non.
        ajouter('heure', f.heure);
        ajouter('nuages', f.nuages);
        break;
      case 'brouillard':
        ajouter('debut', f.debut);
        ajouter('fin', f.fin);
        ajouter('couleur', f.couleur);
        drapeau('rayons', f.rayons);
        break;
      case 'eau':
        place();
        ajouter('largeur', f.largeur);
        ajouter('profondeur', f.profondeur ?? f.hauteur);
        ajouter('couleur', f.couleur);
        ajouter('vagues', f.vagues);
        break;
      case 'modeles':
      case 'projecteur':
      case 'panneau':
      case 'terrain':
      case 'morceau':
      case 'zone':
        this.avertir(`« ${f.genre} » dans une condition ou une répétition n'est pas encore suivi par le jeu Unreal : le projet s'ouvre sans lui (écrit au premier niveau de la scène, il est posé dans le niveau).`, f.ligne);
        return undefined;
      case 'miseAuPoint':
      case 'navigation':
      case 'reflets':
      case 'dessus':
        return undefined;
      default:
        this.refuser(`la forme « ${f.genre} » dans une scène 3d`);
        return undefined;
    }
    return `hm::Valeur(hm::Fiche{${champs.join(', ')}})`;
  }

  /** Les formes d'un niveau de la scène : chacune ajoute sa fiche à `_dessin` ; `prefixe` : la clé du niveau. */
  private formes(noeuds: NoeudVue[], p: PorteeCpp, l: string[], r: string, prefixe: string | undefined, premierNiveau: boolean): void {
    const cle = (morceau: string) => (prefixe === undefined ? `std::string(${chaineCpp(morceau)})` : `${prefixe} + ${chaineCpp(morceau)}`);
    noeuds.forEach((n, j) => {
      const ligne = (n as { ligne?: number }).ligne;
      if (ligne !== undefined) this.ligne = ligne;
      if (n.type === 'forme') {
        const f = n as FormeRI;
        if (premierNiveau && prefixe === undefined && formeFixeUnreal(f)) {
          // Posée dans le niveau par le script d'éditeur : le jeu ne la dessine pas, mais garde ses valeurs (son corps
          // invisible dans la physique, la caméra qu'on tourne).
          if (FORMES_DU_NIVEAU.has(f.genre) && !FORMES_SUIVIES.has(f.genre) && [...CHAMPS_VALEURS.map((c) => f[c] as Valeur | undefined), ...(f.rotation3 ?? []), ...(f.cible ?? []), ...(f.direction ?? [])].some((v) => v !== undefined && constante(v) === undefined)) {
            this.avertir(`« ${f.genre} » dont une valeur change pendant la partie est posé une fois dans le niveau, avec sa valeur de départ (le jeu Unreal ne le change pas encore).`, f.ligne);
          }
          const d = FORMES_DU_NIVEAU.has(f.genre) && !FORMES_SUIVIES.has(f.genre) ? undefined : this.descripteur(f, cle(`f${j}`), p);
          const fixe = d ? `${d.slice(0, -2)}, {"fixe", hm::Valeur(true)}})` : `hm::Valeur(hm::Fiche{{"cle", hm::Valeur("f${j}")}, {"forme", hm::Valeur(${chaineCpp(f.genre)})}, {"fixe", hm::Valeur(true)}})`;
          l.push(`${r}${this.poserLigne()} _dessin.push_back(${fixe});  // posée dans le niveau`);
          return;
        }
        const d = this.descripteur(f, cle(`f${j}`), p);
        if (d) l.push(`${r}${this.poserLigne()} _dessin.push_back(${d});`);
      } else if (n.type === 'condition') {
        l.push(`${r}${this.poserLigne()}`, `${r}if (${this.test(n.test, p)}) {`);
        p.dans(() => this.formes(n.alors, p, l, `${r}\t`, prefixe === undefined ? `std::string("f${j}o_")` : `${prefixe} + "f${j}o_"`, false));
        if (n.sinon.length) {
          l.push(`${r}} else {`);
          p.dans(() => this.formes(n.sinon, p, l, `${r}\t`, prefixe === undefined ? `std::string("f${j}n_")` : `${prefixe} + "f${j}n_"`, false));
        }
        l.push(`${r}}`);
      } else if (n.type === 'repetition') {
        const rang = p.temporaire('rang');
        const t = p.temporaire('element');
        l.push(`${r}${this.poserLigne()}`, `${r}{`, `${r}\tint ${rang} = 0;`, `${r}\tfor (const hm::Valeur& ${t} : hm::parcourir(${this.valeur(n.liste, p)})) {`);
        p.dans(() => {
          const declaration = p.declarer(n.variable);
          l.push(`${r}\t\t${declaration} = ${t};`);
          p.types.set(n.variable, n.typeVariable);
          p.facultatives.delete(n.variable);
          const dedans = `${prefixe === undefined ? '' : `${prefixe} + `}"f${j}_" + std::to_string(${rang}) + "_"`;
          this.formes(n.corps, p, l, `${r}\t\t`, prefixe === undefined ? `std::string(${dedans})` : dedans, false);
          l.push(`${r}\t\t${rang}++;`);
        });
        l.push(`${r}\t}`, `${r}}`);
      } else if (n.type === 'locale') {
        this.action({ type: 'locale', nom: n.nom, typeValeur: n.typeValeur, valeur: n.valeur, ligne: n.ligne } as Action, p, l, r);
      } else {
        this.refuser(`« ${n.type} » dans une scène`);
      }
    });
  }

  // ─── L'interface : la page autour de la scène, et « par-dessus la scene » ──

  private entreesDeLInterface(): { titre?: string; entrees: EntreeInterface[] } {
    let titre: string | undefined;
    const entrees: EntreeInterface[] = [];
    for (const n of this.ecran.vue) {
      if (n === this.scene) continue;
      if (n.type === 'element' && n.genre === 'titre' && titre === undefined && typeof constante(n.contenu) === 'string') titre = constante(n.contenu) as string;
      else if (n.type === 'scene') this.avertir(`la scène « ${n.nom} » n'est pas encore traduite pour Unreal : le projet ne contient que la première scène 3d du fichier (« ${this.scene.nom} »).`, n.ligne);
      else entrees.push({ place: 'page', noeud: n });
    }
    for (const e of this.scene.parDessus ?? []) entrees.push(e);
    if (this.scene.bandeauMesures) entrees.push({ place: placeBandeauMesures((this.scene.parDessus ?? []).map((e) => e.place)), noeud: { type: 'mesuresScene', ligne: this.scene.ligne } as unknown as NoeudVue });
    return { ...(titre !== undefined ? { titre } : {}), entrees };
  }

  private optionsUi(options: Option[]): string {
    return `hm::Valeur(hm::Fiche{${options.map((o) => `{${chaineCpp(o.nom)}, hm::Valeur(${chaineCpp(o.valeur)})}`).join(', ')}})`;
  }

  private descripteurUi(n: NoeudVue, place: string, cle: string, p: PorteeCpp): string | undefined {
    const x = (v: Valeur) => this.valeur(v, p);
    const ligne = (n as { ligne?: number }).ligne ?? this.ecran.ligne;
    const pasTraduit = (quoi: string) => {
      this.avertir(`${quoi} n'est pas encore traduit pour Unreal dans l'interface d'un jeu : le projet s'ouvre sans cette ligne.`, ligne);
      return undefined;
    };
    const champs = [`{"cle", hm::Valeur(${cle})}`, `{"place", hm::Valeur(${chaineCpp(place)})}`];
    const texte = (nom: string, t: string) => champs.push(`{${chaineCpp(nom)}, hm::Valeur(${chaineCpp(t)})}`);
    if (n.type === 'element') {
      texte('id', n.id);
      champs.push(`{"options", ${this.optionsUi(n.options)}}`);
      switch (n.genre) {
        case 'titre':
        case 'soustitre':
        case 'texte':
          texte('genre', n.genre);
          champs.push(`{"texte", ${x(n.contenu)}}`, `{"taille_defaut", hm::Valeur(${n.genre === 'titre' ? 28 : n.genre === 'soustitre' ? 20 : 16})}`);
          break;
        case 'bouton':
          texte('genre', 'bouton');
          champs.push(`{"texte", ${x(n.contenu)}}`);
          if (n.desactive) champs.push(`{"desactive", hm::Valeur(${n.desactive === true ? 'true' : this.test(n.desactive, p)})}`);
          break;
        case 'champ':
          texte('genre', 'champ');
          champs.push(`{"texte", ${x(n.contenu)}}`);
          if (n.saisie?.indice) texte('indice', n.saisie.indice);
          if (n.saisie?.valeur) champs.push(`{"valeur", ${x(n.saisie.valeur)}}`);
          break;
        default:
          return pasTraduit(`« ${n.genre} »`);
      }
      return `hm::Valeur(hm::Fiche{${champs.join(', ')}})`;
    }
    if (n.type === 'widget') {
      texte('id', n.id);
      champs.push(`{"options", ${this.optionsUi(n.options)}}`);
      switch (n.genre) {
        case 'progression':
          texte('genre', 'progression');
          champs.push(`{"valeur", ${x(n.contenu)}}`, `{"maximum", ${n.maximumValeur ? x(n.maximumValeur) : `hm::Valeur(${nombreCpp(n.maximum ?? 100)})`}}`);
          break;
        case 'badge':
        case 'compteur':
          texte('genre', 'texte');
          champs.push(`{"texte", ${x(n.contenu)}}`, '{"taille_defaut", hm::Valeur(16)}');
          break;
        default:
          return pasTraduit(`« ${n.genre} »`);
      }
      return `hm::Valeur(hm::Fiche{${champs.join(', ')}})`;
    }
    if ((n as { type: string }).type === 'mesuresScene') {
      texte('genre', 'texte');
      champs.push('{"texte", hm::Valeur(jeu_.texte_mesures())}', '{"taille_defaut", hm::Valeur(13)}');
      return `hm::Valeur(hm::Fiche{${champs.join(', ')}})`;
    }
    return pasTraduit(`« ${n.type} »`);
  }

  private elementsUi(noeuds: NoeudVue[], place: string, p: PorteeCpp, l: string[], r: string, prefixe: string): void {
    noeuds.forEach((n, j) => {
      const ligne = (n as { ligne?: number }).ligne;
      if (ligne !== undefined) this.ligne = ligne;
      if (n.type === 'condition') {
        l.push(`${r}${this.poserLigne()}`, `${r}if (${this.test(n.test, p)}) {`);
        p.dans(() => this.elementsUi(n.alors, place, p, l, `${r}\t`, `${prefixe} + "${j}o_"`));
        if (n.sinon.length) {
          l.push(`${r}} else {`);
          p.dans(() => this.elementsUi(n.sinon, place, p, l, `${r}\t`, `${prefixe} + "${j}n_"`));
        }
        l.push(`${r}}`);
      } else if (n.type === 'repetition') {
        const rang = p.temporaire('rang');
        const t = p.temporaire('element');
        l.push(`${r}${this.poserLigne()}`, `${r}{`, `${r}\tint ${rang} = 0;`, `${r}\tfor (const hm::Valeur& ${t} : hm::parcourir(${this.valeur(n.liste, p)})) {`);
        p.dans(() => {
          l.push(`${r}\t\t${p.declarer(n.variable)} = ${t};`);
          p.types.set(n.variable, n.typeVariable);
          p.facultatives.delete(n.variable);
          this.elementsUi(n.corps, place, p, l, `${r}\t\t`, `${prefixe} + "${j}_" + std::to_string(${rang}) + "_"`);
          l.push(`${r}\t\t${rang}++;`);
        });
        l.push(`${r}\t}`, `${r}}`);
      } else if (n.type === 'locale') {
        this.action({ type: 'locale', nom: n.nom, typeValeur: n.typeValeur, valeur: n.valeur, ligne: n.ligne } as Action, p, l, r);
      } else if ((n.type === 'bloc' || n.type === 'formulaire') && Array.isArray((n as { corps?: unknown }).corps)) {
        this.elementsUi((n as { corps: NoeudVue[] }).corps, place, p, l, r, `${prefixe} + "${j}b_"`);
      } else {
        const d = this.descripteurUi(n, place, `${prefixe} + "${j}"`, p);
        if (d) l.push(`${r}${this.poserLigne()} _ui.push_back(${d});`);
      }
    });
  }

  // ─── La classe de la logique ─────────────────────────────────────────

  private methode(nom: string, commentaire: string, actions: Action[]): string {
    const l = [`// ${commentaireCpp(commentaire)}`, `void HumalisLogique::${nom}() {`];
    this.actions(actions, this.portee(), l, '\t');
    l.push('}');
    return l.join('\n');
  }

  generer(): JeuCpp {
    const { scene, ecran } = this;
    const origine = (ligne: number) => `(${commentaireCpp(this.source)}, ligne ${ligneLocale(ligne)})`;
    const { entrees } = this.entreesDeLInterface();
    const par = (d: Gestionnaire['declencheur']) => ecran.gestionnaires.filter((g) => g.declencheur === d);
    const images = par('image');
    const chargements = par('chargement');
    const clics = par('clic');
    const touchers = par('toucheScene').filter((g) => g.cibles[0] === scene.id);
    for (const g of ecran.gestionnaires) {
      if (g.declencheur === 'toucheScene' && g.cibles[0] !== scene.id) this.avertir(`« quand l'utilisateur touche \"${(g.cibles[0] ?? '').replace(/^scene-/, '')}\" » vise une autre scène que « ${scene.nom} », la seule traduite pour Unreal : le projet s'ouvre sans ce bloc.`, g.ligne);
      else if (!['image', 'toucheScene', 'chargement', 'clic', 'evenementSalon'].includes(g.declencheur)) this.avertir('ce bloc « quand … » n\'est pas encore traduit pour Unreal (un jeu y traduit « a chaque image », les touchers, les clics et le chargement) : le projet s\'ouvre sans lui.', g.ligne);
    }
    for (const autre of this.application.ecrans) {
      if (autre === ecran) continue;
      for (const g of autre.gestionnaires) this.avertir(`la page « ${autre.nom} » n'est pas traduite pour Unreal (seule celle de la scène l'est) : le projet s'ouvre sans ce bloc.`, g.ligne);
    }
    const memorisees = ecran.etat.filter((e) => e.memorisee);

    const corps: string[] = [];
    // L'état de départ, puis les variables mémorisées relues.
    {
      const l = [`// L'état de départ de la page « ${commentaireCpp(ecran.nom)} » ${origine(ecran.ligne)}.`, 'void HumalisLogique::etat_de_depart() {'];
      const p = this.portee();
      for (const e of ecran.etat) {
        this.ligne = (e as { ligne?: number }).ligne ?? ecran.ligne;
        l.push(`\t${this.poserLigne()} ${nomVariableCpp(e.nom)} = ${this.valeur(e.initiale, p)};`);
      }
      for (const e of memorisees) l.push(`\t${nomVariableCpp(e.nom)} = jeu_.lire_memoire(${chaineCpp(`${ecran.nom}:${e.nom}`)}, ${nomVariableCpp(e.nom)});`);
      l.push('}');
      corps.push(l.join('\n'));
    }
    corps.push([
      '// Les variables mémorisées, gardées dès qu\'elles changent.',
      'void HumalisLogique::garder() {',
      ...memorisees.map((e) => `\tjeu_.garder_memoire(${chaineCpp(`${ecran.nom}:${e.nom}`)}, ${nomVariableCpp(e.nom)});`),
      '}',
    ].join('\n'));
    {
      const l = ['// Les calculs de la page, recalculés après chaque événement.', 'void HumalisLogique::calculer() {'];
      const p = this.portee();
      for (const c of ecran.calculs) {
        this.ligne = c.ligne ?? ecran.ligne;
        l.push(`\t${this.poserLigne()} ${nomVariableCpp(c.nom)} = ${this.valeur(c.valeur, p)};`);
      }
      l.push('}');
      corps.push(l.join('\n'));
    }
    // Les événements.
    const evenement = (nom: string, titre: string, liste: Gestionnaire[], tantQue = false) => {
      const l = [`// ${commentaireCpp(titre)}`, `void HumalisLogique::${nom}() {`];
      liste.forEach((g, i) => {
        this.ligne = g.ligne;
        const p = this.portee();
        if (tantQue && g.tantQue) {
          l.push(`\t// « a chaque image tant que … » ${origine(g.ligne)} : arrêtée dès que le test est faux.`);
          l.push(`\tif (!images_arretees_[${i}]) {`, `\t\t${this.poserLigne()}`, `\t\tif (!(${this.test(g.tantQue, p)})) images_arretees_[${i}] = true;`, '\t}');
          l.push(`\tif (!images_arretees_[${i}]) {`);
        } else l.push(`\t{  // ${origine(g.ligne)}`);
        p.dans(() => this.actions(g.actions, p, l, '\t\t'));
        l.push('\t}');
      });
      l.push('}');
      corps.push(l.join('\n'));
    };
    evenement('a_chaque_image', '« a chaque image » : 60 fois par seconde.', images, true);
    evenement('au_chargement', '« au chargement » de la page.', chargements);
    evenement('quand_touche', `« quand l'utilisateur touche "${scene.nom}" ».`, touchers);
    {
      const evenements = ecran.gestionnaires.filter((g) => g.declencheur === 'evenementSalon');
      if (evenements.length) this.salons = true;
      const l = ['// « quand un evenement … arrive » : un événement du salon, par son nom.', 'void HumalisLogique::evenement_salon(const std::string& nom) {'];
      evenements.forEach((g) => {
        this.ligne = g.ligne;
        const p = this.portee();
        l.push(`\tif (nom == ${chaineCpp(g.cibles[0] ?? '')}) {  // ${origine(g.ligne)}`);
        p.dans(() => this.actions(g.actions, p, l, '\t\t'));
        l.push('\t}');
      });
      if (!evenements.length) l.push('\t(void)nom;');
      l.push('}');
      corps.push(l.join('\n'));
    }
    {
      const l = ['// « quand l\'utilisateur clique sur … » : les gestionnaires qui visent cet élément.', 'void HumalisLogique::clic(const std::string& id) {'];
      clics.forEach((g) => {
        this.ligne = g.ligne;
        const p = this.portee();
        l.push(`\tif (${g.cibles.map((c) => `id == ${chaineCpp(c)}`).join(' || ') || 'false'}) {  // ${origine(g.ligne)}`);
        p.dans(() => this.actions(g.actions, p, l, '\t\t'));
        l.push('\t}');
      });
      if (!clics.length) l.push('\t(void)id;');
      l.push('}');
      corps.push(l.join('\n'));
    }
    // Les formes.
    {
      const l = [`// La scène « ${commentaireCpp(scene.nom)} » ${origine(scene.ligne)} : ses formes, dans l'ordre du dessin.`, 'hm::Liste HumalisLogique::formes() {', '\thm::Liste _dessin;'];
      this.formes(scene.corps, this.portee(), l, '\t', undefined, true);
      l.push('\treturn _dessin;', '}');
      corps.push(l.join('\n'));
    }
    // La gravité de la scène (m/s²), lue à chaque pas de la physique.
    {
      const l = ['// La gravité de la scène (m/s², vers le bas).', 'hm::Valeur HumalisLogique::gravite() {'];
      this.ligne = scene.ligne;
      l.push(`\treturn ${scene.gravite ? this.valeur(scene.gravite, this.portee()) : 'hm::Valeur(9.81)'};`, '}');
      corps.push(l.join('\n'));
    }
    // L'interface.
    {
      const l = [`// L'interface de la page « ${commentaireCpp(ecran.nom)} » ${origine(ecran.ligne)} : la page autour de la scène, puis « par-dessus la scene ».`, 'hm::Liste HumalisLogique::interface_humalis() {', '\thm::Liste _ui;'];
      const p = this.portee();
      entrees.forEach((e, i) => this.elementsUi([e.noeud], e.place, p, l, '\t', `std::string("${e.place === 'page' ? 'p' : 'd'}${i}_")`));
      l.push('\treturn _ui;', '}');
      corps.push(l.join('\n'));
    }
    // Les fonctions du fichier.
    for (const f of this.application.fonctions) corps.push(this.fonction(f, 'HumalisLogique'));

    const membres = [
      ...ecran.etat.map((e) => `\thm::Valeur ${nomVariableCpp(e.nom)};${e.memorisee ? '  // mémorisée : gardée d\'une partie à l\'autre' : ''}`),
      ...ecran.calculs.map((c) => `\thm::Valeur ${nomVariableCpp(c.nom)};  // calculée après chaque événement`),
    ];
    const logiqueH = [
      `// Produit par Humalis depuis « ${commentaireCpp(this.source)} » : la logique du jeu (la page « ${commentaireCpp(ecran.nom)} », la scène « ${commentaireCpp(scene.nom)} »).`,
      '// L\'état du jeu (les variables de la page), ses événements, puis à chaque image les formes de la scène et les éléments',
      '// de l\'interface, que le moteur du jeu (HumalisJeu.cpp) accorde avec des acteurs et des widgets d\'Unreal.',
      '#pragma once',
      '',
      '#include "HumalisJeuInterface.h"',
      '',
      'class HumalisLogique {',
      'public:',
      `\texplicit HumalisLogique(hm::Jeu& jeu) : jeu_(jeu), images_arretees_(${Math.max(1, images.length)}, false) {}`,
      '',
      ...(membres.length ? [`\t// L'état de la page « ${commentaireCpp(ecran.nom)} ».`, ...membres, ''] : []),
      '\tvoid etat_de_depart();',
      '\tvoid garder();',
      '\tvoid calculer();',
      '\tvoid a_chaque_image();',
      '\tvoid au_chargement();',
      '\tvoid quand_touche();',
      '\tvoid clic(const std::string& id);',
      '\tvoid evenement_salon(const std::string& nom);',
      '\thm::Liste formes();',
      '\thm::Liste interface_humalis();',
      '\thm::Valeur gravite();',
      `\tstatic constexpr bool a_des_images = ${images.length > 0};`,
      `\tstatic constexpr bool a_des_salons = ${this.salons};`,
      `\t/** Les manettes lues (1 à 4) : un joueur local par manette. */`,
      `\tstatic constexpr int manettes = ${this.manettes};`,
      `\tstatic constexpr bool a_une_interface = ${entrees.length > 0};`,
      `\tstatic constexpr double largeur = ${nombreCpp(scene.largeur)};`,
      `\tstatic constexpr double hauteur = ${nombreCpp(scene.hauteur)};`,
      ...(this.application.fonctions.length ? ['', '\t// Les fonctions du fichier.', ...this.application.fonctions.map((f) => `\t${this.declarationFonction(f)}`)] : []),
      '',
      'private:',
      '\thm::Jeu& jeu_;',
      '\tstd::vector<bool> images_arretees_;',
      '};',
      '',
    ].join('\n');
    const logiqueCpp = [
      `// Produit par Humalis depuis « ${commentaireCpp(this.source)} » : la logique du jeu, en C++ (le moteur d'exécution : HumalisValeur.h).`,
      SANS_CONTRACTION,
      '',
      '#include "HumalisLogique.h"',
      '',
      '#include <cmath>',
      '#include <filesystem>',
      '#include <limits>',
      '',
      ...corps.flatMap((c) => [c, '']),
    ].join('\n');
    return {
      logiqueH,
      logiqueCpp,
      diagnostics: this.diagnostics,
      modeles: [...this.modeles],
      sons: [...this.sons],
      natifs: [...this.natifs].map(([nom, fichier]) => ({ nom, fichier })),
      physique: Boolean(scene.physique),
      vehicules: this.vehicules,
      rayonRoues: this.rayonRoues ?? 0.35,
      interface: entrees.length > 0,
      sequences: this.sequences,
      salons: this.salons,
    };
  }
}

/** La logique C++ du jeu d'une scène 3d. */
export function genererLogiqueJeu(application: Application, ecran: Ecran, scene: SceneRI, source: string): JeuCpp {
  return new GenerateurJeuCpp(application, source, ecran, scene).generer();
}

void CHAMPS_CORPS_NOMBRES;
