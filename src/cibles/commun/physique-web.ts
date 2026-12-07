/**
 * La physique des scènes 3d sur le web et le bureau (niveau 4 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : le
 * module `humalis/physique.js` du moteur, sur Jolt (JoltPhysics.js, en WebAssembly, paquet npm « jolt-physics »,
 * licence MIT), chargé seulement quand une page a une scène qui a de la physique.
 *
 * La même marche sur chaque cible (C++ pour Apple et Android, C# pour Windows) :
 * - à chaque lecture de la scène, ses formes solides sont rapprochées de leurs corps : une forme garde son corps tant
 *   que sa place est celle que le corps a écrite (ou qu'il avait en naissant) ; une forme déplacée par le programme
 *   reprend un corps libre de la même ligne (téléporté) ; les autres corps sont retirés, les formes restantes en créent ;
 * - « avancer » (en tête de « a chaque image ») fait un pas de 1/60 s ; puis chaque corps est relu dans sa fiche
 *   (`jeuCorps`), retrouvé par la place qu'il y avait écrite ;
 * - pousser, appliquer une force, conduire, deplacer, la vitesse, un rayon, et « touche » retrouvent un corps de la
 *   même façon : par la place de sa fiche.
 *
 * Repère : des mètres, y vers le haut ; un véhicule avance vers +z (rotation 0) ; « rotation » (en degrés) est son cap.
 */

import { filtrerMesures } from './mesures-scene.js';

/** Les noms que le module exporte : une variable du programme ne peut pas les cacher. */
export const NOMS_PHYSIQUE = ['mondePhysique', 'jeuAvancer', 'jeuCorps', 'jeuCorpsListe', 'jeuPousser', 'jeuForce', 'jeuConduire', 'jeuDeplacerPersonnage', 'jeuVitesse', 'jeuRayon'];

/** La version de JoltPhysics.js écrite dans le package.json produit. */
export const VERSION_JOLT_JS = '1.1.2';

const PHYSIQUE_JS_SOURCE = String.raw`// Produit par Humalis : la physique des scènes 3d (Jolt, par JoltPhysics.js en WebAssembly).
import { signalerErreur } from './moteur.js';
import { sinusExactHumalis, cosinusExactHumalis, atan2ExactHumalis } from './outils.js';
import { definirContacts } from './jeux.js';
import { noterTempsPhysique, definirCorpsActifsMesures } from './mesures.js'; // @mesures

const PAS = 1 / 60;
const FIXE = 0, MOBILE = 1;
const RAD = Math.PI / 180;
const nombre = (v, defaut = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : defaut);

let J;
let chargement;
const mondes = new Set();

function charger() {
  chargement ??= import('jolt-physics/wasm-compat')
    .then((m) => (m.default ?? m)())
    .then((jolt) => {
      J = jolt;
      for (const monde of mondes) monde.preparer();
    })
    .catch((erreur) => signalerErreur(new Error('la physique (Jolt) ne se charge pas : ' + (erreur?.message ?? erreur))));
  return chargement;
}

/** Une rotation en degrés, appliquée en y, puis x, puis z : un quaternion (le même que le dessin). */
function quaternionDe(rx, ry, rz) {
  const q = (axe, a) => { const s = sinusExactHumalis((a * RAD) / 2); return [axe[0] * s, axe[1] * s, axe[2] * s, cosinusExactHumalis((a * RAD) / 2)]; };
  const m = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  return m(m(q([0, 1, 0], ry), q([1, 0, 0], rx)), q([0, 0, 1], rz));
}
/** Le vecteur v tourné par le quaternion q. */
function tourner(q, v) {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}
/** Le cap (en degrés) : l'angle de l'avant (+z) autour de y, 0 vers +z, 90 vers +x. */
const cap = (q) => { const a = tourner(q, [0, 0, 1]); return atan2ExactHumalis(a[0], a[2]) / RAD; };
const memePlace = (c, f) => c.dernier[0] === nombre(f.x) && c.dernier[1] === nombre(f.y) && c.dernier[2] === nombre(f.z);

/** Ce qui distingue deux corps d'une même ligne : changer sa taille, sa masse ou sa matière en crée un autre. */
function signature(f) {
  const base = [f.g, f.ph, nombre(f.l, 1), nombre(f.h, 1), nombre(f.p, 1), nombre(f.r, 1), nombre(f.e, 1), nombre(f.ma), nombre(f.rb), nombre(f.fr, 0.5), f.m ?? f.ht ?? '', f.nr ?? 0, nombre(f.rr)];
  // Un corps immobile tourné autrement est recréé ; un corps qui bouge garde sa rotation (celle d'écrite n'est que la première).
  if (f.ph === 'fixe') base.push(nombre(f.rx), nombre(f.ry), nombre(f.rz));
  return base.join('|');
}

class Monde {
  constructor(gravite) {
    this.gravite = gravite;
    this.corps = [];
    this.pas = 0;
    this.paires = new Map();
    this.pairesPersonnages = new Set();
    /** Zones non encore chargées (niveau 5E) : suspend les corps mobiles qui y entrent pour éviter toute chute à travers un sol manquant. */
    this.zonesNonChargees = [];
    this.pret = false;
  }

  definirZonesNonChargees(zones) {
    this.zonesNonChargees = Array.isArray(zones) ? zones : [];
  }

  estDansZoneNonChargee(x, y, z) {
    for (let i = 0; i < this.zonesNonChargees.length; i++) {
      const zn = this.zonesNonChargees[i];
      const dx = x - zn.x, dy = y - zn.y, dz = z - zn.z;
      if (dx * dx + dy * dy + dz * dz <= zn.r * zn.r) return true;
    }
    return false;
  }

  nbCorps() {
    return this.corps.length;
  }

  preparer() {
    if (this.pret || this.ferme) return;
    const r = new J.JoltSettings();
    const paires = new J.ObjectLayerPairFilterTable(2);
    paires.EnableCollision(FIXE, MOBILE);
    paires.EnableCollision(MOBILE, MOBILE);
    const couches = new J.BroadPhaseLayerInterfaceTable(2, 2);
    couches.MapObjectToBroadPhaseLayer(FIXE, new J.BroadPhaseLayer(0));
    couches.MapObjectToBroadPhaseLayer(MOBILE, new J.BroadPhaseLayer(1));
    r.mObjectLayerPairFilter = paires;
    r.mBroadPhaseLayerInterface = couches;
    r.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(couches, 2, paires, 2);
    this.jolt = new J.JoltInterface(r);
    J.destroy(r);
    this.sys = this.jolt.GetPhysicsSystem();
    this.bi = this.sys.GetBodyInterface();
    this.v = new J.Vec3(0, 0, 0);
    this.rv = new J.RVec3(0, 0, 0);
    this.q = new J.Quat(0, 0, 0, 1);
    this.filtreBp = new J.DefaultBroadPhaseLayerFilter(this.jolt.GetObjectVsBroadPhaseLayerFilter(), MOBILE);
    this.filtreObjet = new J.DefaultObjectLayerFilter(this.jolt.GetObjectLayerPairFilter(), MOBILE);
    this.filtreMurs = new J.SpecifiedObjectLayerFilter(FIXE);
    this.filtreCorps = new J.BodyFilter();
    this.filtreForme = new J.ShapeFilter();
    this.reglagesPerso = new J.ExtendedUpdateSettings();
    // Les contacts : comptés par paire de corps (une paire a un contact par morceau de forme touché).
    const ecouteur = new J.ContactListenerJS();
    const cle = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
    ecouteur.OnContactValidate = () => J.ValidateResult_AcceptAllContactsForThisBodyPair;
    ecouteur.OnContactAdded = (b1, b2) => {
      const k = cle(J.wrapPointer(b1, J.Body).GetID().GetIndexAndSequenceNumber(), J.wrapPointer(b2, J.Body).GetID().GetIndexAndSequenceNumber());
      this.paires.set(k, (this.paires.get(k) ?? 0) + 1);
    };
    ecouteur.OnContactPersisted = () => {};
    ecouteur.OnContactRemoved = (paire) => {
      const p = J.wrapPointer(paire, J.SubShapeIDPair);
      const k = cle(p.GetBody1ID().GetIndexAndSequenceNumber(), p.GetBody2ID().GetIndexAndSequenceNumber());
      const n = (this.paires.get(k) ?? 1) - 1;
      if (n > 0) this.paires.set(k, n); else this.paires.delete(k);
    };
    this.sys.SetContactListener(ecouteur);
    this.cle = cle;
    this.pret = true;
    if (this.attente) {
      const [liste, geometrie] = this.attente;
      this.attente = undefined;
      this.synchroniser(liste, geometrie);
    }
  }

  vec(x, y, z) { this.v.Set(x, y, z); return this.v; }
  rvec(x, y, z) { this.rv.Set(x, y, z); return this.rv; }
  quat(q) { this.q.Set(q[0], q[1], q[2], q[3]); return this.q; }

  /** Les formes solides de la scène, à cette lecture : chacune retrouve son corps, ou en crée un. */
  synchroniser(liste, geometrie) {
    if (!this.pret) { this.attente = [liste, geometrie]; return; }
    const formes = liste.filter((f) => f.ph);
    const libres = new Set(this.corps);
    const restent = [];
    for (const f of formes) {
      const s = signature(f);
      const c = this.corps.find((c) => libres.has(c) && c.cle === f.k && c.sig === s && memePlace(c, f));
      if (c) { libres.delete(c); f.$c = c; } else restent.push(f);
    }
    const nouvelles = [];
    for (const f of restent) {
      const s = signature(f);
      const c = this.corps.find((c) => libres.has(c) && c.cle === f.k && c.sig === s);
      if (c) { libres.delete(c); this.teleporter(c, f); f.$c = c; } else nouvelles.push(f);
    }
    for (const c of libres) this.retirer(c);
    for (const f of nouvelles) {
      try {
        const c = this.creer(f, geometrie);
        if (c) { this.corps.push(c); f.$c = c; }
      } catch (erreur) {
        signalerErreur(erreur);
      }
    }
  }

  /** La place d'origine d'un corps (là où la forme se dessine) et son centre dans Jolt. */
  decalage(c) { return c.genre === 'veh' ? [0, c.yC, 0] : [0, 0, 0]; }

  teleporter(c, f) {
    const place = [nombre(f.x), nombre(f.y), nombre(f.z)];
    if (c.perso) {
      c.perso.SetPosition(this.rvec(...place));
    } else {
      const q = c.role === 'fixe' ? quaternionDe(nombre(f.rx), nombre(f.ry), nombre(f.rz)) : this.rotation(c);
      const d = tourner(q, this.decalage(c));
      this.bi.SetPositionAndRotation(c.id, this.rvec(place[0] + d[0], place[1] + d[1], place[2] + d[2]), this.quat(q), J.EActivation_Activate);
    }
    c.dernier = place;
  }

  retirer(c) {
    if (c.vehicule) {
      this.sys.RemoveStepListener(c.ecouteurVehicule);
      this.sys.RemoveConstraint(c.vehicule);
    }
    if (c.perso) {
      J.destroy(c.perso);
    } else {
      this.bi.RemoveBody(c.id);
      this.bi.DestroyBody(c.id);
    }
    this.corps.splice(this.corps.indexOf(c), 1);
  }

  creer(f, geometrie) {
    const place = [nombre(f.x), nombre(f.y), nombre(f.z)];
    const e = nombre(f.e, 1);
    const mobile = f.ph === 'mobile';
    const c = { cle: f.k, sig: signature(f), genre: f.g, role: f.ph, dernier: place, lu: -1 };
    if (f.g === 'perso') {
      // Un personnage : une capsule debout dont les pieds sont à sa place ; il glisse le long des murs, monte les marches.
      const h = Math.max(0.5, nombre(f.h, 1.8)), r = Math.min(0.3, h / 4);
      const capsule = new J.CapsuleShapeSettings(Math.max(0.01, h / 2 - r), r);
      const forme = new J.RotatedTranslatedShapeSettings(new J.Vec3(0, h / 2, 0), J.Quat.prototype.sIdentity(), capsule).Create().Get();
      const s = new J.CharacterVirtualSettings();
      s.mShape = forme;
      s.mInnerBodyShape = forme;
      s.mInnerBodyLayer = MOBILE;
      s.mMaxSlopeAngle = 50 * RAD;
      s.mSupportingVolume = new J.Plane(J.Vec3.prototype.sAxisY(), -r);
      c.perso = new J.CharacterVirtual(s, new J.RVec3(...place), J.Quat.prototype.sIdentity(), this.sys);
      J.destroy(s);
      c.vitesse = [0, 0, 0];
      c.voulu = [0, 0, 0];
      c.id = c.perso.GetInnerBodyID();
      return c;
    }
    let forme;
    let q = quaternionDe(nombre(f.rx), nombre(f.ry), nombre(f.rz));
    let centre = place;
    if (f.g === 'cube') {
      const d = [nombre(f.l, 1) * e / 2, nombre(f.h, 1) * e / 2, nombre(f.p, 1) * e / 2].map((v) => Math.max(0.005, v));
      forme = new J.BoxShape(new J.Vec3(...d), Math.min(0.05, 0.5 * Math.min(...d)), null);
    } else if (f.g === 'sphere') {
      forme = new J.SphereShape(Math.max(0.005, nombre(f.r, 1) * e), null);
    } else if (f.g === 'plan') {
      // Un plan : une dalle de 10 cm sous sa surface.
      const d = [Math.max(0.005, nombre(f.l, 1) * e / 2), 0.05, Math.max(0.005, nombre(f.p, 1) * e / 2)];
      forme = new J.RotatedTranslatedShapeSettings(new J.Vec3(0, -0.05, 0), J.Quat.prototype.sIdentity(), new J.BoxShapeSettings(new J.Vec3(...d), 0.02)).Create().Get();
    } else if (f.g === 'mod') {
      const g = geometrie?.(f);
      if (!g) return undefined;
      if (mobile) {
        // Avec masse : son enveloppe (la plus petite forme convexe qui contient ses sommets).
        const s = new J.ConvexHullShapeSettings();
        for (let i = 0; i < g.points.length; i += 3) s.mPoints.push_back(new J.Vec3(g.points[i] * e, g.points[i + 1] * e, g.points[i + 2] * e));
        forme = s.Create().Get();
      } else {
        // Sans masse : ses triangles.
        const t = new J.TriangleList();
        t.resize(g.indices.length / 3);
        for (let i = 0; i < g.indices.length / 3; i++) {
          const tri = t.at(i);
          for (let k = 0; k < 3; k++) {
            const p = g.indices[i * 3 + k] * 3, v = tri.get_mV(k);
            v.x = g.points[p] * e; v.y = g.points[p + 1] * e; v.z = g.points[p + 2] * e;
          }
        }
        forme = new J.MeshShapeSettings(t, new J.PhysicsMaterialList()).Create().Get();
      }
    } else if (f.g === 'terrain') {
      const g = geometrie?.(f);
      if (!g || !g.hauteurs) return undefined;
      const cols = g.colonnes, rows = g.lignes, hauteurs = g.hauteurs;
      const l = Math.max(0.1, nombre(f.l, g.largeurDefaut ?? 100));
      const p = Math.max(0.1, nombre(f.p, g.profondeurDefaut ?? 100));
      const h = Math.max(0.01, nombre(f.h, g.hauteurDefaut ?? 20));
      // Jolt HeightFieldShape demande une grille carrée N×N avec N multiple de mBlockSize (2) >= 2.
      let n = cols;
      let echantillons = hauteurs;
      if (cols !== rows || cols < 2 || (cols & (cols - 1)) !== 0) {
        let p2 = 2;
        const maxDim = Math.min(256, Math.max(cols, rows));
        while (p2 < maxDim) p2 <<= 1;
        n = p2;
        echantillons = new Float32Array(n * n);
        for (let iz = 0; iz < n; iz++) {
          const v = iz / (n - 1);
          const fz = v * (rows - 1);
          const z0 = Math.min(rows - 1, Math.floor(fz));
          const z1 = Math.min(rows - 1, z0 + 1);
          const tz = fz - z0;
          for (let ix = 0; ix < n; ix++) {
            const u = ix / (n - 1);
            const fx = u * (cols - 1);
            const x0 = Math.min(cols - 1, Math.floor(fx));
            const x1 = Math.min(cols - 1, x0 + 1);
            const tx = fx - x0;
            const h0 = hauteurs[z0 * cols + x0] * (1 - tx) + hauteurs[z0 * cols + x1] * tx;
            const h1 = hauteurs[z1 * cols + x0] * (1 - tx) + hauteurs[z1 * cols + x1] * tx;
            echantillons[iz * n + ix] = h0 * (1 - tz) + h1 * tz;
          }
        }
      }
      const s = new J.HeightFieldShapeSettings();
      s.mOffset = new J.Vec3(-l / 2, 0, -p / 2);
      s.mScale = new J.Vec3(l / (n - 1), h, p / (n - 1));
      s.mSampleCount = n;
      for (let i = 0; i < n * n; i++) s.mHeightSamples.push_back(echantillons[i]);
      const res = s.Create();
      forme = res.Get();
      J.destroy(s);
    } else if (f.g === 'veh') {
      // Un véhicule : la caisse (la boîte de sa fiche, au-dessus des roues), le centre de masse abaissé, et ses roues.
      const r = Math.max(0.05, nombre(f.rr, 0.35));
      const l = Math.max(0.2, nombre(f.l, 2)), h = Math.max(r + 0.1, nombre(f.h, 1.4)), p = Math.max(0.4, nombre(f.p, 4));
      const hy = (h - r) / 2;
      c.yC = r + hy;
      forme = new J.OffsetCenterOfMassShapeSettings(new J.Vec3(0, -hy * 0.8, 0), new J.BoxShapeSettings(new J.Vec3(l / 2, hy, p / 2), 0.05)).Create().Get();
      const d = tourner(q, [0, c.yC, 0]);
      centre = [place[0] + d[0], place[1] + d[1], place[2] + d[2]];
      c.roues = { r, l, p, hy, n: Math.max(2, Math.min(8, f.nr ?? 4)) };
    } else return undefined;
    const s = new J.BodyCreationSettings(forme, new J.RVec3(...centre), new J.Quat(...q), mobile ? J.EMotionType_Dynamic : J.EMotionType_Static, mobile ? MOBILE : FIXE);
    s.mRestitution = Math.max(0, Math.min(1, nombre(f.rb, 0)));
    s.mFriction = Math.max(0, nombre(f.fr, f.g === 'veh' ? 0.5 : 0.5));
    if (mobile) {
      s.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
      s.mMassPropertiesOverride.mMass = Math.max(0.001, nombre(f.ma, 1));
    }
    const corps = this.bi.CreateBody(s);
    J.destroy(s);
    c.id = corps.GetID();
    this.bi.AddBody(c.id, J.EActivation_Activate);
    if (f.g === 'veh') this.vehicule(c, corps, nombre(f.ma, 1200));
    return c;
  }

  /** Les roues d'un véhicule : les premières tournent, toutes tirent ; le moteur suit sa masse. */
  vehicule(c, corps, masse) {
    const { r, l, p, hy, n } = c.roues;
    const reglages = new J.VehicleConstraintSettings();
    reglages.mMaxPitchRollAngle = 60 * RAD;
    const largeurRoue = Math.min(0.4, l * 0.2);
    const essieux = n / 2;
    for (let i = 0; i < essieux; i++) {
      const z = essieux === 1 ? 0 : (p / 2 - r * 1.3) - (i * (p - r * 2.6)) / (essieux - 1);
      for (const cote of [1, -1]) {
        const w = new J.WheelSettingsWV();
        // Le haut de la suspension : 20 cm au-dessus du centre de la roue au repos (au ras du sol).
        w.mPosition = new J.Vec3(cote * (l / 2 - largeurRoue / 2), r - c.yC + 0.2, z);
        w.mMaxSteerAngle = i === 0 ? 30 * RAD : 0;
        w.mMaxHandBrakeTorque = i === 0 ? 0 : 4000;
        w.mRadius = r;
        w.mWidth = largeurRoue;
        w.mSuspensionMinLength = 0.05;
        w.mSuspensionMaxLength = 0.35;
        w.mSuspensionSpring.mFrequency = 1.5;
        reglages.mWheels.push_back(w);
      }
    }
    const controle = new J.WheeledVehicleControllerSettings();
    controle.mEngine.mMaxTorque = 500 * Math.max(0.2, masse / 1500);
    for (let i = 0; i < essieux; i++) {
      const d = new J.VehicleDifferentialSettings();
      d.mLeftWheel = i * 2;
      d.mRightWheel = i * 2 + 1;
      d.mEngineTorqueRatio = 1 / essieux;
      controle.mDifferentials.push_back(d);
    }
    reglages.mController = controle;
    c.vehicule = new J.VehicleConstraint(corps, reglages);
    c.vehicule.SetVehicleCollisionTester(new J.VehicleCollisionTesterCastCylinder(MOBILE, 0.05));
    this.sys.AddConstraint(c.vehicule);
    c.ecouteurVehicule = new J.VehicleConstraintStepListener(c.vehicule);
    this.sys.AddStepListener(c.ecouteurVehicule);
    c.controle = J.castObject(c.vehicule.GetController(), J.WheeledVehicleController);
    c.commande = [0, 0, 0];
    c.avantPrecedent = 1;
  }

  rotation(c) {
    if (c.perso) return [0, 0, 0, 1];
    const q = this.bi.GetRotation(c.id);
    return [q.GetX(), q.GetY(), q.GetZ(), q.GetW()];
  }

  /** L'état d'un corps lu dans Jolt : sa place d'origine, sa vitesse, son cap, au sol ou non. */
  lire(c) {
    let place, vitesse, q = [0, 0, 0, 1], auSol = false;
    if (c.perso) {
      const p = c.perso.GetPosition(), v = c.perso.GetLinearVelocity();
      place = [p.GetX(), p.GetY(), p.GetZ()];
      vitesse = [v.GetX(), v.GetY(), v.GetZ()];
      auSol = c.perso.GetGroundState() === J.EGroundState_OnGround;
    } else {
      const p = this.bi.GetPosition(c.id), v = this.bi.GetLinearVelocity(c.id);
      q = this.rotation(c);
      const d = tourner(q, this.decalage(c));
      place = [p.GetX() - d[0], p.GetY() - d[1], p.GetZ() - d[2]];
      vitesse = [v.GetX(), v.GetY(), v.GetZ()];
      if (c.vehicule) for (let i = 0; i < c.roues.n; i++) if (c.vehicule.GetWheel(i).HasContact()) auSol = true;
    }
    return { x: place[0], y: place[1], z: place[2], vitesseX: vitesse[0], vitesseY: vitesse[1], vitesseZ: vitesse[2], rotation: cap(q), auSol, q };
  }

  /** Un pas de 1/60 s : les personnages, les véhicules, puis le monde. */
  avancer() {
    if (!this.pret) return;
    this.pas++;
    const g = nombre(typeof this.gravite === 'function' ? this.gravite() : this.gravite, 9.81);
    if (g !== this.g) { this.g = g; this.sys.SetGravity(this.vec(0, -g, 0)); }
    this.pairesPersonnages.clear();
    const suspendus = [];
    for (const c of this.corps) {
      if (c.perso) {
        const pPerso = c.perso.GetPosition();
        if (this.estDansZoneNonChargee(pPerso.GetX(), pPerso.GetY(), pPerso.GetZ())) {
          c.vitesse = [0, 0, 0];
          c.voulu = [0, 0, 0];
          c.perso.SetLinearVelocity(this.vec(0, 0, 0));
          continue;
        }
        const auSol = c.perso.GetGroundState() === J.EGroundState_OnGround;
        // L'élan gardé : la pesanteur en l'air, freiné au sol.
        if (auSol && c.vitesse[1] <= 0) c.vitesse = [c.vitesse[0] * 0.8, 0, c.vitesse[2] * 0.8];
        else c.vitesse[1] -= g * PAS;
        const v = [c.vitesse[0] + c.voulu[0] / PAS, c.vitesse[1] + c.voulu[1] / PAS, c.vitesse[2] + c.voulu[2] / PAS];
        c.perso.SetLinearVelocity(this.vec(v[0], v[1], v[2]));
        c.perso.ExtendedUpdate(PAS, this.sys.GetGravity(), this.reglagesPerso, this.filtreBp, this.filtreObjet, this.filtreCorps, this.filtreForme, this.jolt.GetTempAllocator());
        c.voulu = [0, 0, 0];
        const contacts = c.perso.GetActiveContacts();
        const moi = c.id.GetIndexAndSequenceNumber();
        for (let i = 0; i < contacts.size(); i++) {
          const k = contacts.at(i);
          if (k.mHadCollision) this.pairesPersonnages.add(this.cle(moi, k.mBodyB.GetIndexAndSequenceNumber()));
        }
      } else if (c.role === 'mobile') {
        const pCorps = this.bi.GetPosition(c.id);
        if (this.estDansZoneNonChargee(pCorps.GetX(), pCorps.GetY(), pCorps.GetZ())) {
          suspendus.push({ c, pos: [pCorps.GetX(), pCorps.GetY(), pCorps.GetZ()], q: this.rotation(c) });
          this.bi.SetLinearAndAngularVelocity(c.id, this.vec(0, 0, 0), this.vec(0, 0, 0));
          this.bi.DeactivateBody(c.id);
          if (c.vehicule) c.commande = [0, 0, 0];
          continue;
        }
        if (c.suspenduZone) {
          c.suspenduZone = false;
          this.bi.ActivateBody(c.id);
        }
        if (c.vehicule) {
          let [avant, droite, frein] = c.commande;
          // Repartir en sens inverse : d'abord freiner, jusqu'à l'arrêt.
          if (c.avantPrecedent * avant < 0) {
            const q = this.rotation(c), v = this.bi.GetLinearVelocity(c.id);
            const vitesseAvant = tourner([-q[0], -q[1], -q[2], q[3]], [v.GetX(), v.GetY(), v.GetZ()])[2];
            if ((avant > 0 && vitesseAvant < -0.1) || (avant < 0 && vitesseAvant > 0.1)) { avant = 0; frein = 1; } else c.avantPrecedent = avant;
          }
          if (avant !== 0 || droite !== 0 || frein !== 0) this.bi.ActivateBody(c.id);
          c.controle.SetDriverInput(avant, droite, frein, 0);
          c.commande = [0, 0, 0];
        }
      }
    }
    this.jolt.Step(PAS, 1);
    for (const s of suspendus) {
      s.c.suspenduZone = true;
      this.bi.SetPositionAndRotation(s.c.id, this.rvec(s.pos[0], s.pos[1], s.pos[2]), this.quat(s.q), J.EActivation_DontActivate);
      this.bi.SetLinearAndAngularVelocity(s.c.id, this.vec(0, 0, 0), this.vec(0, 0, 0));
    }
  }

  fermer() {
    this.ferme = true;
    mondes.delete(this);
    if (this.pret) {
      for (const c of [...this.corps]) this.retirer(c);
      J.destroy(this.jolt);
    }
  }
}

/** Un corps de n'importe quel monde, retrouvé par la place de sa fiche ; pour la relire, un corps pas encore relu à ce pas. */
function trouver(fiche, pourRelire = false) {
  if (fiche == null || typeof fiche !== 'object') return undefined;
  for (const monde of mondes) {
    if (!monde.pret) continue;
    for (const c of monde.corps) if (memePlace(c, fiche) && (!pourRelire || (c.role === 'mobile' && c.lu !== monde.pas))) return { monde, c };
  }
  return undefined;
}

/** Une scène 3d qui a de la physique : son monde (sa gravité est relue à chaque pas). */
export function mondePhysique(gravite) {
  const monde = new Monde(gravite);
  mondes.add(monde);
  if (J) monde.preparer(); else charger();
  return monde;
}

/** « avancer » : un pas de chaque monde, en tête de « a chaque image ». */
export function jeuAvancer() {
  // @mesures:debut
  const tPhysique = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let actifs = 0;
  // @mesures:fin
  for (const monde of mondes) {
    try {
      monde.avancer();
      // @mesures:debut
      if (monde.pret) {
        for (const c of monde.corps) {
          if (c.perso || (c.role === 'mobile' && monde.bi?.IsActive?.(c.id))) actifs++;
        }
      }
      // @mesures:fin
    } catch (erreur) {
      signalerErreur(erreur);
    }
  }
  // @mesures:debut
  noterTempsPhysique((typeof performance !== 'undefined' ? performance.now() : Date.now()) - tPhysique);
  definirCorpsActifsMesures(actifs);
  // @mesures:fin
}

/** La fiche, relue dans son corps : les champs donnés (x, y, z, vitesseX…, rotation, auSol) prennent leur nouvelle valeur. */
export function jeuCorps(fiche, champs) {
  const t = trouver(fiche, true);
  if (!t) return fiche;
  const etat = t.monde.lire(t.c);
  t.c.dernier = [etat.x, etat.y, etat.z];
  t.c.lu = t.monde.pas;
  const r = { ...fiche };
  for (const k of champs) if (k in etat) r[k] = etat[k];
  return r;
}
export function jeuCorpsListe(liste, champs) {
  return Array.isArray(liste) ? liste.map((f) => jeuCorps(f, champs)) : liste;
}

/** « pousser caisse de 0, 6, 0 » : la vitesse ajoutée d'un coup, en m/s. */
export function jeuPousser(fiche, x, y, z) {
  const t = trouver(fiche);
  if (!t || t.c.role !== 'mobile') return;
  const [vx, vy, vz] = [nombre(x), nombre(y), nombre(z)];
  if (t.c.perso) { t.c.vitesse = [t.c.vitesse[0] + vx, t.c.vitesse[1] + vy, t.c.vitesse[2] + vz]; return; }
  const v = t.monde.bi.GetLinearVelocity(t.c.id);
  t.monde.bi.SetLinearVelocity(t.c.id, t.monde.vec(v.GetX() + vx, v.GetY() + vy, v.GetZ() + vz));
  t.monde.bi.ActivateBody(t.c.id);
}

/** « appliquer une force de 0, 0, -20 a caisse » : en newtons, pendant l'image. */
export function jeuForce(fiche, x, y, z) {
  const t = trouver(fiche);
  if (!t || t.c.role !== 'mobile') return;
  if (t.c.perso) {
    // Un personnage pèse 70 kg.
    t.c.vitesse = t.c.vitesse.map((v, i) => v + (nombre([x, y, z][i]) / 70) * PAS);
    return;
  }
  t.monde.bi.AddForce(t.c.id, t.monde.vec(nombre(x), nombre(y), nombre(z)), J.EActivation_Activate);
}

/** « conduire voiture avec acceleration a et direction d et frein f » : pour ce pas, chacun de -1 à 1. */
export function jeuConduire(fiche, acceleration, direction, frein) {
  const t = trouver(fiche);
  if (!t?.c.vehicule) return;
  const borne = (v) => Math.max(-1, Math.min(1, nombre(v)));
  t.c.commande = [borne(acceleration), borne(direction), Math.max(0, borne(frein))];
}

/** « deplacer heros de dx, dy, dz » : le pas voulu d'un personnage, en mètres, pour cette image. */
export function jeuDeplacerPersonnage(fiche, x, y, z) {
  const t = trouver(fiche);
  if (!t?.c.perso) return;
  t.c.voulu = [t.c.voulu[0] + nombre(x), t.c.voulu[1] + nombre(y), t.c.voulu[2] + nombre(z)];
}

/** « vitesse de caisse » : en m/s. */
export function jeuVitesse(fiche) {
  const t = trouver(fiche);
  if (!t) return 0;
  const e = t.monde.lire(t.c);
  return Math.hypot(e.vitesseX, e.vitesseY, e.vitesseZ);
}

/** « ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres » : { touche, distance, x, y, z }. */
export function jeuRayon(fiche, dx, dy, dz, longueur) {
  const o = [nombre(fiche?.x), nombre(fiche?.y), nombre(fiche?.z)];
  const l = Math.max(0, nombre(longueur));
  const n = Math.hypot(nombre(dx), nombre(dy), nombre(dz)) || 1;
  const d = [nombre(dx) / n, nombre(dy) / n, nombre(dz) / n];
  const rate = { touche: false, distance: l, x: o[0] + d[0] * l, y: o[1] + d[1] * l, z: o[2] + d[2] * l };
  const t = trouver(fiche);
  const monde = t?.monde ?? [...mondes].find((m) => m.pret);
  if (!monde || l === 0) return rate;
  const coup = monde.lancer(o, d, l, t?.c.id, false);
  return coup === undefined ? rate : { touche: true, distance: coup * l, x: o[0] + d[0] * coup * l, y: o[1] + d[1] * coup * l, z: o[2] + d[2] * coup * l };
}

/** Le rayon le plus proche : sa fraction (0 à 1), ou undefined. Les murs seuls : les corps immobiles. */
Monde.prototype.lancer = function (o, d, l, ignore, mursSeuls) {
  const rayon = new J.RRayCast(new J.RVec3(o[0], o[1], o[2]), new J.Vec3(d[0] * l, d[1] * l, d[2] * l));
  const reglages = new J.RayCastSettings();
  const collecteur = new J.CastRayClosestHitCollisionCollector();
  const filtre = ignore ? new J.IgnoreSingleBodyFilter(ignore) : this.filtreCorps;
  this.sys.GetNarrowPhaseQuery().CastRay(rayon, reglages, collecteur, this.filtreBp, mursSeuls ? this.filtreMurs : this.filtreObjet, filtre, this.filtreForme);
  const fraction = collecteur.HadHit() ? collecteur.mHit.mFraction : undefined;
  J.destroy(rayon);
  J.destroy(reglages);
  J.destroy(collecteur);
  if (ignore) J.destroy(filtre);
  return fraction;
};

/**
 * « murs qui etouffent le son » (niveau 5G) : vrai si un corps immobile (un mur, le terrain) coupe le segment de a
 * vers b. Le rayon ignore le corps de la source et s'arrête 30 cm avant b.
 */
Monde.prototype.occulte = function (a, b) {
  if (!this.pret) return false;
  const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(v[0], v[1], v[2]);
  if (l < 0.5) return false;
  // Une source posée sur un corps (une voiture, une cloche) ne se cache pas derrière lui : son corps est ignoré.
  const source = this.corps.find((c) => memePlace(c, { x: b[0], y: b[1], z: b[2] }));
  return this.lancer(a, [v[0] / l, v[1] / l, v[2] / l], l - 0.3, source?.id, true) !== undefined;
};

/**
 * « camera qui suit … sans traverser les murs » : l'œil ramené devant le premier mur entre la cible et lui ; s'il
 * s'en trouve trop près, il monte au-dessus de la cible (autant qu'il a perdu de recul) et regarde vers le bas.
 */
Monde.prototype.camera = function (cible, oeil) {
  if (!this.pret) return oeil;
  const devant = (de, vers) => {
    const v = [vers[0] - de[0], vers[1] - de[1], vers[2] - de[2]];
    const l = Math.hypot(...v);
    if (l < 1e-3) return vers;
    const d = v.map((x) => x / l);
    const f = this.lancer(de, d, l, undefined, true);
    if (f === undefined) return vers;
    const recul = Math.max(0, f * l - 0.25);
    return [de[0] + d[0] * recul, de[1] + d[1] * recul, de[2] + d[2] * recul];
  };
  const libre = devant(cible, oeil);
  const voulu = Math.hypot(oeil[0] - cible[0], oeil[1] - cible[1], oeil[2] - cible[2]);
  const garde = Math.hypot(libre[0] - cible[0], libre[1] - cible[1], libre[2] - cible[2]);
  if (garde >= voulu - 1e-3) return oeil;
  return devant(cible, [libre[0], libre[1] + (voulu - garde) * 0.8, libre[2]]);
};

/** La rotation d'une forme qui suit son corps (pour la dessiner), ou undefined. */
Monde.prototype.orientation = function (f) {
  const c = f.$c;
  if (!this.pret || !c || c.role !== 'mobile' || c.perso || !this.corps.includes(c)) return undefined;
  return this.rotation(c);
};

// « si caisse touche mur » : un vrai contact quand les deux fiches sont des corps.
definirContacts((a, b) => {
  const ta = trouver(a), tb = trouver(b);
  if (!ta || !tb || ta.monde !== tb.monde) return undefined;
  const k = ta.monde.cle(ta.c.id.GetIndexAndSequenceNumber(), tb.c.id.GetIndexAndSequenceNumber());
  return ta.monde.paires.has(k) || ta.monde.pairesPersonnages.has(k);
});
`;

export const PHYSIQUE_JS = filtrerMesures(PHYSIQUE_JS_SOURCE, false);
export const physiqueJsSource = (avecMesures = false): string => filtrerMesures(PHYSIQUE_JS_SOURCE, avecMesures);
