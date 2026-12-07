/**
 * Les jeux 2D pour Godot (cible Godot, étape G3) : le script racine `jeu.gd` d'une scène 2D, et ses formes fixes
 * écrites dans `principale.tscn`.
 *
 * Le modèle d'exécution de Humalis est traduit tel quel. Le script racine garde l'état du jeu (les variables de la
 * page sont ses variables), joue « a chaque image » 60 fois par seconde dans `_physics_process`, puis redessine la
 * scène : la fonction `_formes` rend la liste des formes, et le moteur des jeux (`humalis_jeux.gd`) accorde avec
 * elle les nœuds du nœud `Formes` (une forme = un nœud, repéré par sa place et son rang dans un « pour chaque »).
 * Une forme dont tout est écrit en toutes lettres, au premier niveau de la scène, est écrite dans la scène `.tscn` :
 * on la voit et on la déplace dans l'éditeur de Godot, et le jeu la laisse telle qu'elle est.
 */
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Action, Application, Ecran, Gestionnaire, NoeudVue, TypeValeur, Valeur } from '../../ri/types.js';
import type { ActionSonRI, FormeRI, SceneRI, ValeurJeuRI } from '../../ri/jeux.js';
import { nomDeLaCopie } from '../../ri/medias.js';
import { ligneLocale } from '../../fichiers.js';
import { GenerateurGd, Portee, chaineGd, nombreGd, nomGd } from './gdscript.js';

/** Ce que la compilation d'un jeu 2D rend au projet. */
export interface Jeu2dGodot {
  /** Le script racine. */
  jeu: string;
  /** Les nœuds de `principale.tscn` sous la racine (formes fixes, textes de la page). */
  noeuds: string[];
  /** `cartes.gd` : les cartes de Tiled du jeu, s'il en a. */
  cartes?: string;
  /** Le titre de la page, pour le nom de la fenêtre. */
  titre?: string;
  diagnostics: Diagnostic[];
}

/** Les sons que Godot importe ; .m4a et .aac ne le sont pas. */
const SONS_GODOT = /\.(wav|ogg|mp3)$/i;

/** Les valeurs de jeu de la 3d, de la physique et des autres étapes : refusées avec leur ligne. */
const VALEURS_PLUS_TARD: Partial<Record<ValeurJeuRI['operation'], string>> = {
  objetTouche: '« … touche quelque chose » (la physique, étape G5)', vitesse: '« vitesse de … » (la physique, étape G5)',
  rayon: '« rayon depuis … » (la physique, étape G5)', corps: 'un corps de la physique (étape G5)',
  hauteurTerrain: '« hauteur du terrain » (la 3d, étape G4)', zoneChargee: '« la zone … est chargee » (les décors, étape G6)',
  repere: '« repere … » (les décors, étape G6)', chemin: '« chemin de … a … » (la navigation, étape G6)',
  mesures: '« mesures de la scene » (étape G8)',
};

/**
 * Un nombre écrit dans la scène .tscn : Godot range les places en nombres de 32 bits ; l'écriture la plus courte du
 * nombre de 32 bits (9 chiffres au plus) est lue juste par Godot (voir nombreGd).
 */
export function nombreTscn(n: number): string {
  const f = Math.fround(n);
  if (Number.isInteger(f) && Math.abs(f) < 1e15) return String(f);
  for (let chiffres = 1; chiffres < 9; chiffres++) {
    const ecrit = String(Number(f.toPrecision(chiffres)));
    if (Math.fround(Number(ecrit)) === f) return ecrit;
  }
  return String(Number(f.toPrecision(9)));
}

/** Une couleur "#rrggbb" ou "#rgb" en Color de Godot (ses composantes sont des nombres de 32 bits). */
function couleurTscn(hexa: string): string | undefined {
  const court = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hexa);
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hexa);
  const h = long ? [long[1]!, long[2]!, long[3]!] : court ? [court[1]! + court[1]!, court[2]! + court[2]!, court[3]! + court[3]!] : undefined;
  return h ? `Color(${h.map((x) => nombreTscn(parseInt(x, 16) / 255)).join(', ')}, 1)` : undefined;
}

/** La valeur d'une expression écrite en toutes lettres (nombres, textes, calculs de nombres), sinon undefined. */
export function constante(v: Valeur | undefined): number | string | undefined {
  if (!v) return undefined;
  if (v.type === 'nombre') return v.valeur;
  if (v.type === 'texte') return v.parties.every((q) => 'texte' in q) ? v.parties.map((q) => (q as { texte: string }).texte).join('') : undefined;
  if (v.type === 'calcul') {
    const a = constante(v.gauche);
    const b = constante(v.droite);
    if (typeof a !== 'number' || typeof b !== 'number') return undefined;
    return v.operateur === '+' ? a + b : v.operateur === '-' ? a - b : v.operateur === '*' ? a * b : a / b;
  }
  return undefined;
}

/** Le nom d'une scène dans un nom de fonction GDScript. */
function suffixe(id: string): string {
  return nomGd(id.replace(/^scene-/, '').replace(/-/g, '_'));
}

export class GenerateurJeu2d extends GenerateurGd {
  protected override etape = 'étape G3 : les jeux 2D ; la 3d, la physique, l’interface par-dessus la scène et le multijoueur viennent aux étapes suivantes';
  /** Les attentes (tâches, canaux, durées) : pas encore dans le script d'un jeu, dont les événements ne sont pas des tâches. */
  protected override attentesPermises = false;
  protected readonly noeuds: string[] = [];

  constructor(application: Application, source: string, protected readonly ecran: Ecran, protected readonly scene: SceneRI) {
    super(application, source);
    // Les variables de la page sont celles du script : une variable locale d'une fonction ne les cache pas.
    this.nomsPris = new Set([...ecran.etat.map((e) => nomGd(e.nom)), ...ecran.calculs.map((c) => nomGd(c.nom))]);
  }

  // ─── Les valeurs et les retours d'une partie ──────────────────────────

  protected override valeurJeu(v: ValeurJeuRI, p: Portee): string {
    const x = (w: Valeur) => this.valeur(w, p);
    const memeScene = (): string | undefined => (v.scene !== undefined && v.scene !== this.scene.id ? this.refuser(`la scène « ${v.scene.replace(/^scene-/, '')} » (le projet Godot ne traduit que la première scène du fichier)`) : undefined);
    switch (v.operation) {
      case 'touche': return `_jeu.touche(${chaineGd(v.touche ?? '')})`;
      case 'bouton': return `_jeu.bouton(${chaineGd(v.bouton ?? 'a')}, ${v.manette ?? 1})`;
      case 'axe': return `_jeu.axe(${chaineGd(v.axe ?? 'horizontal')}, ${v.manette ?? 1})`;
      case 'souris': return `_jeu.souris(${chaineGd(v.axe ?? 'horizontal')})`;
      case 'sceneTouchee': return memeScene() ?? '_jeu.scene_touchee()';
      case 'point': return memeScene() ?? '_jeu.point()';
      case 'doigts': return memeScene() ?? '_jeu.doigts()';
      case 'collision': return `J.collision(${x(v.gauche!)}, ${x(v.droite!)})`;
      case 'collisions': return `J.collisions(${x(v.gauche!)}, ${x(v.droite!)}${v.negation ? ', true' : ''})`;
      case 'rebondir': return `J.rebondir(${x(v.gauche!)}, ${x(v.droite!)})`;
      case 'deplacer': return `_jeu.deplacer(${x(v.gauche!)}, ${chaineGd(v.fichier ?? '')}, ${chaineGd(v.couche ?? '')})`;
      default: return this.refuser(VALEURS_PLUS_TARD[v.operation] ?? `« ${v.operation} »`);
    }
  }

  /** Le chemin d'un son du jeu dans le projet (« res://sons/rebond.wav »), ou un refus. */
  protected son(fichier: string | undefined): string | undefined {
    if (fichier === undefined || /^([a-z][a-z0-9+.-]*:|\/)/i.test(fichier)) {
      this.refuser(`le son « ${fichier ?? ''} », qui n'est pas un fichier posé à côté du jeu`);
      return undefined;
    }
    if (!SONS_GODOT.test(fichier)) {
      this.refuser(`le son « ${fichier} » : Godot lit les .wav, .ogg et .mp3 (pas les .m4a ni les .aac)`);
      return undefined;
    }
    return chaineGd(`res://sons/${nomDeLaCopie(fichier)}`);
  }

  protected override actionJeu(a: Extract<Action, { type: 'son' | 'physique' }>, p: Portee, l: string[], r: string): void {
    if (a.type === 'physique') {
      this.refuser('la physique (étape G5)');
      return;
    }
    const s = a as ActionSonRI & { ligne?: number };
    const x = (w: Valeur) => this.valeur(w, p);
    const volume = s.volume ? x(s.volume) : 'null';
    let code: string | undefined;
    switch (s.operation) {
      case 'son': {
        const chemin = this.son(s.fichier);
        if (chemin) code = `_jeu.jouer_son(${chemin}, ${volume})`;
        break;
      }
      case 'musique': {
        const chemin = this.son(s.fichier);
        if (chemin) code = `_jeu.jouer_musique(${chemin}, ${Boolean(s.boucle)}, ${volume})`;
        break;
      }
      case 'arreterMusique':
        code = '_jeu.arreter_musique()';
        break;
      case 'vibrer':
        code = `_jeu.vibrer(${s.duree ? x(s.duree) : '0.2'}, ${s.manette ?? 1})`;
        break;
      default:
        this.refuser('« tourner la camera » (la 3d, étape G4)');
    }
    if (code) l.push(`${r}${this.poserLigne(a)}; ${code}`);
  }

  // ─── Les noms de la page ──────────────────────────────────────────────

  /** Une portée qui voit les variables et les calculs de la page (les variables du script racine). */
  protected portee(): Portee {
    const p = new Portee('', this.fonctions);
    const voir = (nom: string, type: TypeValeur, facultatif?: boolean) => {
      p.blocs[0]!.add(nomGd(nom));
      p.types.set(nom, type);
      if (facultatif) p.facultatives.add(nom);
    };
    for (const e of this.ecran.etat) voir(e.nom, e.type, e.facultatif);
    for (const c of this.ecran.calculs) voir(c.nom, c.type, c.facultatif);
    return p;
  }

  /** Une fonction du script racine, faite d'actions Humalis. */
  protected fonctionDActions(entete: string[], nom: string, actions: Action[]): string {
    const l = [...entete, `func ${nom}() -> void:`];
    const avant = l.length;
    this.actions(actions, this.portee(), l, '\t', 'retour', true);
    if (l.length === avant) l.push('\tpass');
    return l.join('\n');
  }

  protected origine(ligne: number): string {
    return `(${this.source}, ligne ${ligneLocale(ligne)})`;
  }

  // ─── Les formes de la scène ───────────────────────────────────────────

  /** Une forme écrite en toutes lettres, au premier niveau : ses réglages pour la scène .tscn, sinon undefined. */
  protected formeFixe(f: FormeRI, cle: string): string | undefined {
    if (!['rectangle', 'cercle', 'ligne', 'texte'].includes(f.genre)) return undefined;
    const lus: Record<string, number | string | undefined> = {};
    for (const champ of ['x', 'y', 'largeur', 'hauteur', 'rayon', 'x2', 'y2', 'contenu', 'couleur', 'rotation', 'opacite'] as const) {
      const v = f[champ];
      if (v === undefined) continue;
      const c = constante(v);
      if (c === undefined) return undefined;
      lus[champ] = c;
    }
    const n = (champ: string) => lus[champ] as number;
    if ([n('x'), n('y')].some((v) => typeof v !== 'number' || !Number.isFinite(v))) return undefined;
    const couleur = couleurTscn(typeof lus.couleur === 'string' ? lus.couleur : f.genre === 'texte' ? '#1d1d1f' : '#1d1d1f');
    if (!couleur) return undefined;
    const opacite = lus.opacite === undefined ? undefined : Math.max(0, Math.min(1, Number(lus.opacite) || 0));
    const rotation = typeof lus.rotation === 'number' && lus.rotation !== 0 ? lus.rotation : undefined;
    const commun = [
      ...(rotation !== undefined ? [`rotation = ${nombreTscn(rotation)}`] : []),
      ...(opacite !== undefined && opacite !== 1 ? [`modulate = Color(1, 1, 1, ${nombreTscn(Math.fround(opacite))})`] : []),
      `metadata/forme = "${f.genre}"`,
      `metadata/cle = "${cle}"`,
    ];
    const nom = `${{ rectangle: 'Rectangle', cercle: 'Cercle', ligne: 'Ligne', texte: 'Texte' }[f.genre as 'rectangle']}_${cle}`;
    if (f.genre === 'rectangle') {
      if (typeof lus.largeur !== 'number' || typeof lus.hauteur !== 'number') return undefined;
      const [x, y, l, h] = [n('x'), n('y'), n('largeur'), n('hauteur')];
      const [dx, dy] = [Math.max(0, l) / 2, Math.max(0, h) / 2];
      return [`[node name="${nom}" type="Polygon2D" parent="Formes"]`, `position = Vector2(${nombreTscn(x + l / 2)}, ${nombreTscn(y + h / 2)})`, `color = ${couleur}`, 'antialiased = true',
        `polygon = PackedVector2Array(${[-dx, -dy, dx, -dy, dx, dy, -dx, dy].map(nombreTscn).join(', ')})`, ...commun].join('\n');
    }
    if (f.genre === 'cercle') {
      if (typeof lus.rayon !== 'number') return undefined;
      const r = Math.max(0, n('rayon'));
      const cotes = Math.max(24, Math.min(96, Math.ceil(r * 0.75)));
      const points: number[] = [];
      for (let i = 0; i < cotes; i++) {
        const angle = (2 * Math.PI * i) / cotes;
        points.push(i === 0 ? r : Math.fround(r * Math.cos(angle)), i === 0 ? 0 : Math.fround(r * Math.sin(angle)));
      }
      return [`[node name="${nom}" type="Polygon2D" parent="Formes"]`, `position = Vector2(${nombreTscn(n('x'))}, ${nombreTscn(n('y'))})`, `color = ${couleur}`, 'antialiased = true',
        `polygon = PackedVector2Array(${points.map(nombreTscn).join(', ')})`, ...commun].join('\n');
    }
    if (f.genre === 'ligne') {
      if (typeof lus.x2 !== 'number' || typeof lus.y2 !== 'number') return undefined;
      const [mx, my] = [(n('x') + n('x2')) / 2, (n('y') + n('y2')) / 2];
      return [`[node name="${nom}" type="Line2D" parent="Formes"]`, `position = Vector2(${nombreTscn(mx)}, ${nombreTscn(my)})`,
        `points = PackedVector2Array(${[n('x') - mx, n('y') - my, n('x2') - mx, n('y2') - my].map(nombreTscn).join(', ')})`, 'width = 2.0', `default_color = ${couleur}`,
        'begin_cap_mode = 2', 'end_cap_mode = 2', 'antialiased = true', ...commun].join('\n');
    }
    if (typeof lus.contenu !== 'string') return undefined;
    return [`[node name="${nom}" type="Label" parent="Formes"]`, `offset_left = ${nombreTscn(n('x'))}`, `offset_top = ${nombreTscn(n('y'))}`, `offset_right = ${nombreTscn(n('x'))}`, `offset_bottom = ${nombreTscn(n('y'))}`,
      'mouse_filter = 2', `theme_override_colors/font_color = ${couleur}`, `theme_override_font_sizes/font_size = ${f.taille ?? 20}`, `text = ${chaineGd(lus.contenu)}`, ...commun].join('\n');
  }

  /** Le dictionnaire d'une forme, tel que `_formes` le rend au moteur des jeux. */
  protected descripteur(f: FormeRI, cle: string, p: Portee): string | undefined {
    const x = (v: Valeur) => this.valeur(v, p);
    const champs: string[] = [`"cle": ${cle}`, `"forme": ${chaineGd(f.genre)}`];
    const ajouter = (nom: string, v: Valeur | undefined) => {
      if (v) champs.push(`${chaineGd(nom)}: ${x(v)}`);
    };
    switch (f.genre) {
      case 'rectangle':
      case 'cercle':
      case 'ligne':
      case 'texte':
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('largeur', f.largeur);
        ajouter('hauteur', f.hauteur);
        ajouter('rayon', f.rayon);
        ajouter('x2', f.x2);
        ajouter('y2', f.y2);
        if (f.genre === 'texte') {
          ajouter('texte', f.contenu);
          champs.push(`"taille": ${f.taille ?? 20}`);
        }
        break;
      case 'image':
      case 'animation':
        if (f.locale === undefined) {
          this.refuser(`${f.genre === 'image' ? 'une image' : 'une animation'} dont le fichier n'est pas écrit en toutes lettres, à côté du jeu`);
          return undefined;
        }
        champs.push(`"image": ${chaineGd(`res://images/${nomDeLaCopie(f.locale)}`)}`);
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('largeur', f.largeur);
        ajouter('hauteur', f.hauteur);
        if (f.case) {
          ajouter('case', f.case.numero);
          champs.push(`"cases": ${f.case.total}`);
        }
        if (f.cases) {
          ajouter('debut', f.cases.debut);
          ajouter('fin', f.cases.fin);
          ajouter('vitesse', f.cases.vitesse);
        }
        break;
      case 'camera':
        ajouter('suit', f.suivi);
        ajouter('monde_largeur', f.mondeLargeur);
        ajouter('monde_hauteur', f.mondeHauteur);
        ajouter('zoom', f.zoom);
        break;
      case 'tuiles':
        champs.push(`"carte": ${chaineGd(f.fichier ?? '')}`);
        ajouter('x', f.x);
        ajouter('y', f.y);
        break;
      case 'particules':
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('nombre', f.nombre);
        ajouter('duree', f.duree);
        break;
      case 'dessus':
        this.refuser('« vue de dessus » (l’interface par-dessus la scène, étape G8)');
        return undefined;
      default:
        this.refuser(f.genre === 'natif' ? `le dessin écrit à la main « ${f.natif?.nom ?? ''} »` : `la forme « ${f.genre} »`);
        return undefined;
    }
    ajouter('couleur', f.couleur);
    ajouter('rotation', f.rotation);
    ajouter('opacite', f.opacite);
    return `{${champs.join(', ')}}`;
  }

  /** Les formes d'un niveau de la scène : chacune ajoute son dictionnaire à `f` ; `prefixe` : la clé du niveau. */
  private formes(noeuds: NoeudVue[], p: Portee, l: string[], r: string, prefixe: string | undefined, premierNiveau: boolean): void {
    const cle = (morceau: string) => (prefixe === undefined ? chaineGd(morceau) : `${prefixe} + ${chaineGd(morceau)}`);
    noeuds.forEach((n, j) => {
      const ligne = (n as { ligne?: number }).ligne;
      if (ligne !== undefined) this.ligne = ligne;
      if (n.type === 'forme') {
        const f = n as FormeRI;
        const fixe = premierNiveau && prefixe === undefined ? this.formeFixe(f, `f${j}`) : undefined;
        if (fixe) {
          this.noeuds.push(fixe);
          l.push(`${r}_dessin.append(${this.descripteurFixe(f, `f${j}`, p)})  # écrite dans principale.tscn`);
          return;
        }
        const d = this.descripteur(f, cle(`f${j}`), p);
        if (d) l.push(`${r}H.ligne = ${ligneLocale(this.ligne)}; _dessin.append(${d})`, `${r}if H.e: return _dessin`);
        // Une forme qui en contient d'autres (une zone, étape G6) : ses formes suivent, puis la marque de sa fin.
        const enfants = d ? this.formesDeLaForme(f) : undefined;
        if (enfants) {
          this.formes(enfants, p, l, r, prefixe === undefined ? `"f${j}z_"` : `${prefixe} + "f${j}z_"`, false);
          l.push(`${r}_dessin.append({"forme": "fin_zone"})`);
        }
      } else if (n.type === 'condition') {
        l.push(`${r}H.ligne = ${ligneLocale(this.ligne)}`, `${r}if ${this.test(n.test, p)}:`);
        const avant = l.length;
        p.dans(() => this.formes(n.alors, p, l, `${r}\t`, prefixe === undefined ? `"f${j}o_"` : `${prefixe} + "f${j}o_"`, false));
        if (l.length === avant) l.push(`${r}\tpass`);
        if (n.sinon.length) {
          l.push(`${r}else:`);
          p.dans(() => this.formes(n.sinon, p, l, `${r}\t`, prefixe === undefined ? `"f${j}n_"` : `${prefixe} + "f${j}n_"`, false));
        }
      } else if (n.type === 'repetition') {
        const rang = p.temporaire('rang');
        l.push(`${r}H.ligne = ${ligneLocale(this.ligne)}`, `${r}var ${rang} := 0`);
        const liste = `J.a_parcourir(${this.valeur(n.liste, p)})`;
        p.dans(() => {
          if (p.declaree(n.variable)) {
            const t = p.temporaire(nomGd(n.variable));
            l.push(`${r}for ${t} in ${liste}:`, `${r}\t${p.nom(n.variable)} = ${t}`);
          } else l.push(`${r}for ${p.declarer(n.variable).replace(/^var /, '')} in ${liste}:`);
          p.types.set(n.variable, n.typeVariable);
          p.facultatives.delete(n.variable);
          const dedans = `${prefixe === undefined ? '' : `${prefixe} + `}"f${j}_" + str(${rang}) + "_"`;
          this.formes(n.corps, p, l, `${r}\t`, dedans, false);
          l.push(`${r}\t${rang} += 1`);
        });
        l.push(`${r}if H.e: return _dessin`);
      } else if (n.type === 'locale') {
        this.action({ type: 'locale', nom: n.nom, typeValeur: n.typeValeur, valeur: n.valeur, ligne: n.ligne }, p, l, r, 'retour');
        l.push(`${r}if H.e: return _dessin`);
      } else {
        this.refuser(`« ${n.type} » dans une scène`);
      }
    });
  }

  /** Les formes que contient une forme (les formes d'une zone, dans une scène 3d) ; aucune en 2D. */
  protected formesDeLaForme(_f: FormeRI): NoeudVue[] | undefined {
    return undefined;
  }

  /** Ce que `_formes` dit d'une forme écrite dans principale.tscn : le jeu la laisse telle qu'elle est. */
  protected descripteurFixe(f: FormeRI, cle: string, _p: Portee): string {
    return `{"cle": "${cle}", "forme": ${chaineGd(f.genre)}, "fixe": true}`;
  }

  // ─── Ce que la 3d ajoute (jeux3d.ts) ──────────────────────────────────

  /** Vrai pour une scène 3d : le script racine prolonge Node3D, et son moteur est humalis_jeux3d.gd. */
  protected get troisD(): boolean {
    return false;
  }

  /** Les lignes en tête de `_physics_process`, avant le pas de la scène (la 3d y attend le premier pas de la physique). */
  protected debutDuPas(): string[] {
    return [];
  }

  /** Les réglages du moteur des jeux, dans `_ready`, juste après sa création. */
  protected reglagesDuMoteur(): string[] {
    return [];
  }

  /** Dans `_apres_evenement`, juste avant de dessiner la scène. */
  protected avantLeDessin(): string[] {
    return [];
  }

  /** Les fonctions de plus du script racine. */
  protected fonctionsEnPlus(): string[] {
    return [];
  }

  /** `_formes` : les formes de la scène, dans l'ordre du dessin (la dernière par-dessus). */
  private dessiner(): string {
    const p = this.portee();
    const l = [
      `## La scène « ${this.scene.nom} » ${this.origine(this.scene.ligne)} : ses formes, dans l'ordre du dessin.`,
      'func _formes() -> Array:',
      '\tvar _dessin := []',
    ];
    this.formes(this.scene.corps, p, l, '\t', undefined, true);
    l.push('\treturn _dessin');
    return l.join('\n');
  }

  // ─── Le script racine ─────────────────────────────────────────────────

  /** Les textes de la page autour de la scène : en haut de la fenêtre, par-dessus la scène. */
  private textesDeLaPage(diagnostics: Diagnostic[]): { titre?: string; textes: { noeud: string; valeur: Valeur; ligne: number }[] } {
    let titre: string | undefined;
    const textes: { noeud: string; valeur: Valeur; ligne: number }[] = [];
    const pasTraduit = (ligne: number, quoi: string) => diagnostics.push({ gravite: 'avertissement', ligne, message: `${quoi} n'est pas encore traduit pour Godot (l'interface autour de la scène vient à l'étape G8) : le projet s'ouvre sans cette ligne.` });
    for (const n of this.ecran.vue) {
      if (n === this.scene) continue;
      const ligne = (n as { ligne?: number }).ligne ?? this.ecran.ligne;
      if (n.type === 'element' && n.genre === 'titre' && titre === undefined && typeof constante(n.contenu) === 'string') titre = constante(n.contenu) as string;
      else if (n.type === 'element' && (n.genre === 'texte' || n.genre === 'soustitre' || n.genre === 'titre')) textes.push({ noeud: `Texte${textes.length + 1}`, valeur: n.contenu, ligne });
      else if (n.type === 'scene') diagnostics.push({ gravite: 'avertissement', ligne, message: `la scène « ${n.nom} » n'est pas encore traduite pour Godot : le projet ne contient que la première scène du fichier (« ${this.scene.nom} »).` });
      else pasTraduit(ligne, n.type === 'element' ? `« ${n.genre} »` : `« ${n.type} »`);
    }
    return { ...(titre !== undefined ? { titre } : {}), textes };
  }

  genererJeu(options: { cartes?: string }): Jeu2dGodot {
    const diagnostics: Diagnostic[] = [];
    const { scene, ecran } = this;
    const { titre, textes } = this.textesDeLaPage(diagnostics);
    const images = ecran.gestionnaires.filter((g) => g.declencheur === 'image');
    const touchers = ecran.gestionnaires.filter((g) => g.declencheur === 'toucheScene');
    const chargements = ecran.gestionnaires.filter((g) => g.declencheur === 'chargement');
    for (const g of ecran.gestionnaires) {
      if (g.declencheur === 'toucheScene' && g.cibles[0] !== scene.id) {
        diagnostics.push({ gravite: 'avertissement', ligne: g.ligne, message: `« quand l'utilisateur touche "${(g.cibles[0] ?? '').replace(/^scene-/, '')}" » vise une autre scène que « ${scene.nom} », la seule traduite pour Godot : le projet s'ouvre sans ce bloc.` });
      } else if (!['image', 'toucheScene', 'chargement'].includes(g.declencheur)) {
        diagnostics.push({ gravite: 'avertissement', ligne: g.ligne, message: `ce bloc « quand … » n'est pas encore traduit pour Godot (l'interface autour de la scène vient à l'étape G8) : le projet s'ouvre sans lui.` });
      }
    }
    for (const autre of this.application.ecrans) {
      if (autre === ecran) continue;
      for (const g of autre.gestionnaires) diagnostics.push({ gravite: 'avertissement', ligne: g.ligne, message: `la page « ${autre.nom} » n'est pas traduite pour Godot (seule celle de la scène l'est) : le projet s'ouvre sans ce bloc.` });
    }
    const touchersDeLaScene = touchers.filter((g) => g.cibles[0] === scene.id);
    const memorisees = ecran.etat.filter((e) => e.memorisee);
    const fondCalcule = scene.fond && typeof constante(scene.fond) !== 'string';

    const morceaux: string[] = [];
    const ajouter = (...m: string[]) => morceaux.push(...m);
    ajouter(
      `extends ${this.troisD ? 'Node3D' : 'Node2D'}`,
      `## Produit par Humalis depuis « ${this.source} » : le script racine de la scène « ${scene.nom} ».`,
      '## Il garde l\'état du jeu (les variables de la page), joue « a chaque image » 60 fois par seconde dans',
      '## _physics_process, puis redessine la scène : le nœud Formes est accordé avec les formes qu\'elle dessine.',
      '',
      'const H = preload("res://humalis.gd")',
      `const J = preload("res://${this.troisD ? 'humalis_jeux3d.gd' : 'humalis_jeux.gd'}")`,
      ...(options.cartes ? ['const Cartes = preload("res://cartes.gd")'] : []),
      '',
    );
    if (ecran.etat.length || ecran.calculs.length) {
      ajouter(`# ─── L'état de la page « ${ecran.nom} » ───`);
      for (const e of ecran.etat) ajouter(`var ${nomGd(e.nom)}${e.memorisee ? '  ## mémorisée : gardée d\'une partie à l\'autre' : ''}`);
      for (const c of ecran.calculs) ajouter(`var ${nomGd(c.nom)}  ## calculée à chaque changement`);
      ajouter('');
    }
    ajouter(this.troisD ? '## Le moteur des jeux 3D de cette scène (humalis_jeux3d.gd, qui prolonge humalis_jeux.gd).' : '## Le moteur des jeux 2D de cette scène (humalis_jeux.gd).', 'var _jeu: J', '', '');

    // _ready
    ajouter('func _ready() -> void:', '\tEngine.physics_ticks_per_second = 60', `\t_jeu = J.new(self, ${nombreGd(scene.largeur)}, ${nombreGd(scene.hauteur)})`);
    if (options.cartes) ajouter('\t_jeu.cartes = Cartes.CARTES');
    ajouter(...this.reglagesDuMoteur());
    ajouter('\t_etat_de_depart()');
    chargements.forEach((_, i) => ajouter(`\tif not H.e: _au_chargement${i ? `_${i + 1}` : ''}()`));
    ajouter('\t_jeu.dire_erreur()', '\t_apres_evenement()', '', '');

    // _physics_process
    ajouter('func _physics_process(_delta: float) -> void:', ...this.debutDuPas(), '\t_jeu.avancer()');
    if (images.length) {
      ajouter('\tif not _jeu.boucle_arretee:');
      images.forEach((g, i) => {
        const nom = `_a_chaque_image${i ? `_${i + 1}` : ''}`;
        if (g.tantQue) {
          this.ligne = g.ligne;
          ajouter(`\t\tH.ligne = ${ligneLocale(g.ligne)}`, `\t\tif _jeu.pas_voulu(${i}, ${this.test(g.tantQue, this.portee())}):`, `\t\t\t${nom}()`);
        } else ajouter(`\t\t${nom}()`);
        ajouter('\t\t_jeu.erreur_de_partie()');
      });
    }
    ajouter('\t_apres_evenement()', '', '');

    // _unhandled_input
    ajouter('func _unhandled_input(event: InputEvent) -> void:', '\tif _jeu.evenement(event):');
    if (touchersDeLaScene.length) touchersDeLaScene.forEach((_, i) => ajouter(`\t\t_quand_touche_${suffixe(scene.id)}${i ? `_${i + 1}` : ''}()`, '\t\t_jeu.dire_erreur()'));
    ajouter('\t\t_apres_evenement()', '', '');

    // _apres_evenement
    ajouter(
      '## Après chaque événement : les variables mémorisées sont gardées, puis la scène est redessinée.',
      'func _apres_evenement() -> void:',
      ...(memorisees.length ? ['\t_garder()'] : []),
      ...(ecran.calculs.length ? ['\t_calculer()', '\t_jeu.dire_erreur()'] : []),
      ...(fondCalcule ? [`\tH.ligne = ${ligneLocale(scene.ligne)}; _jeu.fond(${this.valeur(scene.fond!, this.portee())})`] : []),
      ...this.avantLeDessin(),
      '\tvar _dessin := _formes()',
      '\tif H.e:',
      '\t\t# Une forme fausse : la scène ne se dessine pas, et l\'erreur est dite.',
      '\t\t_jeu.dire_erreur()',
      '\t\t_dessin = []',
      '\t_jeu.accorder(_dessin)',
      '\t_jeu.dire_erreur()',
      ...(textes.length ? ['\t_page()', '\t_jeu.dire_erreur()'] : []),
      '',
      '',
    );

    // L'état de départ
    const depart: Action[] = [];
    for (const e of ecran.etat) {
      depart.push({ type: 'affectation', nom: e.nom, valeur: e.initiale, ligne: e.ligne } as Action);
    }
    morceaux.push(this.fonctionDActions([`## L'état de départ de la page « ${ecran.nom} » ${this.origine(ecran.ligne)}.`], '_etat_de_depart', depart));
    if (memorisees.length) {
      const l = morceaux.pop()!.split('\n');
      if (l[l.length - 1] === '\tpass') l.pop();
      l.push('\tif H.e: return');
      for (const e of memorisees) l.push(`\t${nomGd(e.nom)} = _jeu.lire_memoire(${chaineGd(`${ecran.nom}:${e.nom}`)}, ${nomGd(e.nom)})`);
      morceaux.push(l.join('\n'));
    }
    ajouter('', '');
    if (memorisees.length) {
      ajouter('## Les variables mémorisées, gardées dès qu\'elles changent.', 'func _garder() -> void:');
      for (const e of memorisees) ajouter(`\t_jeu.garder_memoire(${chaineGd(`${ecran.nom}:${e.nom}`)}, ${nomGd(e.nom)})`);
      ajouter('', '');
    }
    if (ecran.calculs.length) {
      morceaux.push(this.fonctionDActions(['## Les calculs de la page, recalculés après chaque événement.'], '_calculer', ecran.calculs.map((c) => ({ type: 'affectation', nom: c.nom, valeur: c.valeur, ligne: c.ligne }) as Action)));
      ajouter('', '');
    }

    // Les gestionnaires
    const gestionnaire = (g: Gestionnaire, nom: string, titreG: string) => {
      this.ligne = g.ligne;
      morceaux.push(this.fonctionDActions([`## ${titreG} ${this.origine(g.ligne)}`], nom, g.actions));
      ajouter('', '');
    };
    images.forEach((g, i) => gestionnaire(g, `_a_chaque_image${i ? `_${i + 1}` : ''}`, g.tantQue ? '« a chaque image tant que … »' : '« a chaque image »'));
    touchersDeLaScene.forEach((g, i) => gestionnaire(g, `_quand_touche_${suffixe(scene.id)}${i ? `_${i + 1}` : ''}`, `« quand l'utilisateur touche "${scene.nom}" »`));
    chargements.forEach((g, i) => gestionnaire(g, `_au_chargement${i ? `_${i + 1}` : ''}`, '« au chargement »'));

    // Le dessin
    morceaux.push(this.dessiner());
    ajouter('', '');
    for (const f of this.fonctionsEnPlus()) {
      morceaux.push(f);
      ajouter('', '');
    }

    // Les textes de la page
    if (textes.length) {
      const p = this.portee();
      const l = ['## Les textes de la page, en haut de la fenêtre.', 'func _page() -> void:'];
      for (const t of textes) {
        this.ligne = t.ligne;
        const v = this.valeur(t.valeur, p);
        l.push(`\tH.ligne = ${ligneLocale(t.ligne)}; $Page/Textes/${t.noeud}.text = ${t.valeur.type === 'texte' ? v : `H.en_texte(${v})`}`, '\tif H.e: return');
      }
      morceaux.push(l.join('\n'));
      ajouter('', '');
    }

    // Les fonctions du fichier
    for (const f of this.application.fonctions) {
      morceaux.push(this.fonction(f));
      ajouter('', '');
    }

    const noeuds = [...this.noeuds];
    noeuds.push(`[node name="Orphelines" type="${this.troisD ? 'Node3D' : 'Node2D'}" parent="."]`);
    if (textes.length) {
      noeuds.push(
        '[node name="Page" type="CanvasLayer" parent="."]',
        ['[node name="Textes" type="VBoxContainer" parent="Page"]', 'offset_left = 12.0', 'offset_top = 8.0', 'offset_right = 12.0', 'offset_bottom = 8.0', 'mouse_filter = 2'].join('\n'),
        ...textes.map((t) => [`[node name="${t.noeud}" type="Label" parent="Page/Textes"]`, 'layout_mode = 2', 'mouse_filter = 2', 'theme_override_colors/font_color = Color(1, 1, 1, 1)',
          'theme_override_colors/font_shadow_color = Color(0, 0, 0, 0.85)', 'theme_override_constants/shadow_offset_x = 1', 'theme_override_constants/shadow_offset_y = 1', 'theme_override_font_sizes/font_size = 16'].join('\n')),
      );
    }
    const jeu = morceaux.join('\n').replace(/\n{4,}/g, '\n\n\n').replace(/\n+$/, '\n');
    return {
      jeu,
      noeuds,
      ...(options.cartes ? { cartes: options.cartes } : {}),
      ...(titre !== undefined ? { titre } : {}),
      diagnostics: [...diagnostics, ...this.diagnostics],
    };
  }
}

/** `cartes.gd` : les cartes de Tiled du jeu, telles que la commande les a lues (images renommées comme leurs copies). */
export function cartesGd(application: Application): string | undefined {
  const cartes = application.cartesTuiles;
  if (!cartes || Object.keys(cartes).length === 0) return undefined;
  const avecCopies = Object.fromEntries(Object.entries(cartes).map(([f, c]) => [f, { ...c, jeux: c.jeux.map((j) => ({ ...j, image: nomDeLaCopie(j.image) })) }]));
  return `extends RefCounted\n## Produit par Humalis : les cartes de Tiled du jeu, lues à la compilation.\n\nconst CARTES = ${JSON.stringify(avecCopies, null, '\t')}\n`;
}

/** Le jeu 2D d'une scène : son script racine, ses formes fixes et ce que la compilation doit dire. */
export function genererJeu2d(application: Application, ecran: Ecran, scene: SceneRI, source: string): Jeu2dGodot {
  const cartes = cartesGd(application);
  return new GenerateurJeu2d(application, source, ecran, scene).genererJeu(cartes ? { cartes } : {});
}
