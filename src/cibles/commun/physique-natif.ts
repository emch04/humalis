/**
 * La physique des scènes 3d sur Apple et Android (niveau 4 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : Jolt 5.7.0
 * (licence MIT), ses sources recopiées dans le projet produit et compilées avec lui, et notre couche C
 * (`physique_humalis.h` et `.cpp`) que Swift appelle directement et que Kotlin appelle par JNI.
 *
 * La marche est celle du web (commun/physique-web.ts) : la scène rapproche ses formes solides de leurs corps à chaque
 * lecture ; « avancer » fait un pas de 1/60 s ; un corps se retrouve par la place que sa fiche garde.
 *
 * Les sources de Jolt sont téléchargées une fois (l'archive de la version 5.7.0 sur GitHub, vérifiée par son
 * empreinte SHA-256), gardées dans le cache de Humalis (HUMALIS_CACHE, sinon le dossier des caches de l'utilisateur),
 * puis recopiées.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join, relative } from 'node:path';

export const VERSION_JOLT = '5.7.0';
const ADRESSE_JOLT = `https://github.com/jrouwe/JoltPhysics/archive/refs/tags/v${VERSION_JOLT}.tar.gz`;
const EMPREINTE_JOLT = '9a0a405f2375dc4bd9f72486c56e1cbc7794c6a62e42fc48fadea45dfc93dacc';

/** Le dossier des caches de Humalis. */
function dossierCache(): string {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

/**
 * Les sources de Jolt (le dossier « Jolt » de l'archive : .h, .cpp, .inl ; sans les calculs sur Direct3D 12, Vulkan
 * et Metal, que la physique n'emploie pas), par chemin relatif (« Jolt/Physics/Body/Body.cpp »).
 */
export function sourcesDeJolt(dire: (message: string) => void = () => {}): Map<string, Buffer> {
  const dossier = join(dossierCache(), 'jolt', `JoltPhysics-${VERSION_JOLT}`);
  if (!existsSync(join(dossier, 'Jolt', 'Jolt.h'))) {
    const parent = join(dossierCache(), 'jolt');
    mkdirSync(parent, { recursive: true });
    const archive = join(parent, `JoltPhysics-${VERSION_JOLT}.tar.gz`);
    if (!existsSync(archive) || empreinte(archive) !== EMPREINTE_JOLT) {
      dire(`Téléchargement des sources de Jolt ${VERSION_JOLT} (la physique, licence MIT), une seule fois…`);
      try {
        execFileSync('curl', ['-sSfL', '-o', archive, ADRESSE_JOLT], { stdio: ['ignore', 'ignore', 'pipe'] });
      } catch {
        throw new Error(`les sources de Jolt ${VERSION_JOLT} (la physique) n'ont pas pu être téléchargées depuis ${ADRESSE_JOLT} : vérifiez la connexion, puis recompilez.`);
      }
      if (empreinte(archive) !== EMPREINTE_JOLT) {
        rmSync(archive, { force: true });
        throw new Error(`l'archive de Jolt ${VERSION_JOLT} téléchargée n'a pas l'empreinte attendue : elle a été écartée.`);
      }
    }
    execFileSync('tar', ['-xzf', archive, '-C', parent, `JoltPhysics-${VERSION_JOLT}/Jolt`, `JoltPhysics-${VERSION_JOLT}/LICENSE`], { stdio: 'ignore' });
  }
  const fichiers = new Map<string, Buffer>();
  const parcourir = (d: string) => {
    for (const nom of readdirSync(d)) {
      const chemin = join(d, nom);
      const rel = relative(dossier, chemin).split('\\').join('/');
      if (statSync(chemin).isDirectory()) {
        if (/^Jolt\/Compute\/(DX12|VK|MTL)$/.test(rel)) continue;
        parcourir(chemin);
      } else if (/\.(h|cpp|inl)$/.test(nom)) fichiers.set(rel, readFileSync(chemin));
    }
  };
  parcourir(join(dossier, 'Jolt'));
  fichiers.set('Jolt/LICENSE', readFileSync(join(dossier, 'LICENSE')));
  return fichiers;
}

/** Vrai si le programme emploie la physique (le pas « avancer » est écrit en tête de « a chaque image »). */
export function emploieLaPhysique(application: unknown): boolean {
  return /"type":"physique"/.test(JSON.stringify((application as { ecrans?: unknown }).ecrans ?? application));
}

/** Les sources de Jolt en texte (elles le sont toutes), pour les projets produits. */
export function sourcesDeJoltTexte(dire?: (message: string) => void): Map<string, string> {
  return new Map([...sourcesDeJolt(dire)].map(([c, octets]) => [c, octets.toString('utf8')]));
}

function empreinte(fichier: string): string {
  return createHash('sha256').update(readFileSync(fichier)).digest('hex');
}

/** L'en-tête C : ce que Swift (par l'en-tête de liaison) et le JNI d'Android appellent. */
export const PHYSIQUE_H = `// Produit par Humalis : la physique des scènes 3d (Jolt ${VERSION_JOLT}), vue depuis C.
#ifndef PHYSIQUE_HUMALIS_H
#define PHYSIQUE_HUMALIS_H
#ifdef __cplusplus
extern "C" {
#endif

typedef struct HPMonde HPMonde;

/** Un monde par scène 3d qui a de la physique. */
HPMonde *hp_monde_creer(void);
void hp_monde_fermer(HPMonde *monde);

/** La forme d'un modèle, donnée une fois : ses sommets (x, y, z) et ses triangles, dans son repère. */
void hp_modele(const char *cle, const float *points, int nombrePoints, const unsigned int *indices, int nombreIndices);
/** La grille d'altitudes [0..1] d'un terrain (.hterr), donnée une fois pour son HeightFieldShape. */
void hp_terrain(const char *cle, const float *hauteurs, int nombreHauteurs, int colonnes, int lignes);
/** Sphères (x, y, z, rayon) des zones non encore chargées (niveau 5E) : suspend les corps mobiles qui y entrent. */
void hp_zones_non_chargees(HPMonde *monde, const double *spheres, int nombre);

/**
 * La lecture de la scène : chaque forme solide, puis la fin, qui rapproche les formes de leurs corps.
 * genre : 0 cube, 1 sphère, 2 plan, 3 modèle, 4 véhicule, 5 personnage ; role : 0 fixe, 1 mobile.
 * Rend le numéro de la forme dans cette lecture.
 */
void hp_lecture_debut(HPMonde *monde, double gravite);
int hp_lecture_forme(HPMonde *monde, int cle, int genre, int role, double x, double y, double z, double rx, double ry, double rz,
                     double l, double h, double p, double r, double e, double masse, double rebond, double frottement,
                     int roues, double rayonRoues, const char *modele);
void hp_lecture_fin(HPMonde *monde);
/** La rotation (x, y, z, w) du corps de la forme numéro \`forme\` de la dernière lecture : 1 si elle suit un corps qui bouge. */
int hp_orientation(HPMonde *monde, int forme, double *q);
/** « sans traverser les murs » : l'œil ramené devant le premier mur entre la cible et lui. */
void hp_camera(HPMonde *monde, double cx, double cy, double cz, double ox, double oy, double oz, double *sortie);

/** Un pas de 1/60 s de chaque monde. */
void hp_avancer(void);
/** Le corps à cette place, relu : x, y, z, vitesse x, y, z, rotation (cap en degrés), au sol (0 ou 1). Rend 1 s'il existe. */
int hp_corps(double x, double y, double z, double *etat);
void hp_pousser(double x, double y, double z, double vx, double vy, double vz);
void hp_force(double x, double y, double z, double fx, double fy, double fz);
void hp_conduire(double x, double y, double z, double acceleration, double direction, double frein);
void hp_deplacer(double x, double y, double z, double dx, double dy, double dz);
double hp_vitesse(double x, double y, double z);
/** Le rayon : touche (0 ou 1), distance, x, y, z. */
void hp_rayon(double x, double y, double z, double dx, double dy, double dz, double longueur, double *sortie);
/** Le son 3d (niveau 5G) : 1 si un mur ou le terrain (un corps immobile) coupe le segment de l'auditeur a vers la source b. */
int hp_occlusion(double ax, double ay, double az, double bx, double by, double bz);
/** -1 : l'une des deux n'est pas un corps ; 0 : pas de contact ; 1 : contact. */
int hp_contact(double ax, double ay, double az, double bx, double by, double bz);

#ifdef __cplusplus
}
#endif
#endif
`;

/** La couche C++ sur Jolt : la même marche que humalis/physique.js (commun/physique-web.ts). */
export const PHYSIQUE_CPP = String.raw`// Produit par Humalis : la physique des scènes 3d, sur Jolt (licence MIT).
#include "physique_humalis.h"

#include <Jolt/Jolt.h>
#include <Jolt/RegisterTypes.h>
#include <Jolt/Core/Factory.h>
#include <Jolt/Core/TempAllocator.h>
#include <Jolt/Core/JobSystemSingleThreaded.h>
#include <Jolt/Physics/PhysicsSettings.h>
#include <Jolt/Physics/PhysicsSystem.h>
#include <Jolt/Physics/Collision/Shape/BoxShape.h>
#include <Jolt/Physics/Collision/Shape/SphereShape.h>
#include <Jolt/Physics/Collision/Shape/CapsuleShape.h>
#include <Jolt/Physics/Collision/Shape/ConvexHullShape.h>
#include <Jolt/Physics/Collision/Shape/MeshShape.h>
#include <Jolt/Physics/Collision/Shape/HeightFieldShape.h>
#include <Jolt/Physics/Collision/Shape/RotatedTranslatedShape.h>
#include <Jolt/Physics/Collision/Shape/OffsetCenterOfMassShape.h>
#include <Jolt/Physics/Collision/ObjectLayerPairFilterTable.h>
#include <Jolt/Physics/Collision/BroadPhase/BroadPhaseLayerInterfaceTable.h>
#include <Jolt/Physics/Collision/BroadPhase/ObjectVsBroadPhaseLayerFilterTable.h>
#include <Jolt/Physics/Collision/RayCast.h>
#include <Jolt/Physics/Collision/CastResult.h>
#include <Jolt/Physics/Collision/CollisionCollectorImpl.h>
#include <Jolt/Physics/Collision/ContactListener.h>
#include <Jolt/Physics/Body/BodyCreationSettings.h>
#include <Jolt/Physics/Body/BodyFilter.h>
#include <Jolt/Physics/Vehicle/VehicleConstraint.h>
#include <Jolt/Physics/Vehicle/WheeledVehicleController.h>
#include <Jolt/Physics/Vehicle/VehicleCollisionTester.h>
#include <Jolt/Physics/Character/CharacterVirtual.h>

#include <algorithm>
#include <cmath>
#include <map>
#include <memory>
#include <mutex>
#include <set>
#include <string>
#include <vector>

using namespace JPH;

namespace {

constexpr ObjectLayer FIXE = 0, MOBILE = 1;
constexpr float PAS = 1.0f / 60.0f;
constexpr double RAD = 3.14159265358979323846 / 180.0;

/** Une rotation en degrés, appliquée en y, puis x, puis z (la même que le dessin). */
Quat quaternionDe(double rx, double ry, double rz) {
  return Quat::sRotation(Vec3::sAxisY(), float(ry * RAD)) * Quat::sRotation(Vec3::sAxisX(), float(rx * RAD)) * Quat::sRotation(Vec3::sAxisZ(), float(rz * RAD));
}
/** Le cap (en degrés) : l'angle de l'avant (+z) autour de y. */
double cap(Quat q) {
  Vec3 a = q * Vec3::sAxisZ();
  return std::atan2(double(a.GetX()), double(a.GetZ())) / RAD;
}

struct Modele {
  std::vector<float> points;
  std::vector<unsigned int> indices;
};
std::map<std::string, Modele> &modeles() {
  static std::map<std::string, Modele> m;
  return m;
}
struct TerrainPhysique {
  std::vector<float> hauteurs;
  int colonnes = 0, lignes = 0;
};
std::map<std::string, TerrainPhysique> &terrains() {
  static std::map<std::string, TerrainPhysique> t;
  return t;
}

/** Une forme solide lue dans la scène. */
struct Forme {
  int cle, genre, role;
  double x, y, z, rx, ry, rz, l, h, p, r, e, masse, rebond, frottement, rayonRoues;
  int roues;
  std::string modele;
  std::string signature() const {
    std::string s = std::to_string(genre) + "|" + std::to_string(role) + "|" + std::to_string(l) + "|" + std::to_string(h) + "|" + std::to_string(p) + "|" + std::to_string(r) + "|" + std::to_string(e) + "|" +
                    std::to_string(masse) + "|" + std::to_string(rebond) + "|" + std::to_string(frottement) + "|" + std::to_string(roues) + "|" + std::to_string(rayonRoues) + "|" + modele;
    if (role == 0) s += "|" + std::to_string(rx) + "|" + std::to_string(ry) + "|" + std::to_string(rz);
    return s;
  }
};

/** Un corps : sa ligne, sa signature, la place que sa fiche garde, ce qu'il est dans Jolt. */
struct Corps {
  int cle = 0, genre = 0, role = 0;
  std::string sig;
  double dernier[3] = {0, 0, 0};
  long lu = -1;
  BodyID id;
  double yC = 0;
  int nombreRoues = 0;
  Ref<VehicleConstraint> vehicule;
  WheeledVehicleController *controle = nullptr;
  float commande[3] = {0, 0, 0};
  float avantPrecedent = 1;
  Ref<CharacterVirtual> perso;
  Vec3 vitesse = Vec3::sZero(), voulu = Vec3::sZero();
  bool memePlace(double x, double y, double z) const { return dernier[0] == x && dernier[1] == y && dernier[2] == z; }
};

uint64_t cleDePaire(uint32_t a, uint32_t b) { return a < b ? (uint64_t(a) << 32) | b : (uint64_t(b) << 32) | a; }

class Ecouteur final : public ContactListener {
public:
  std::map<uint64_t, int> paires;
  void OnContactAdded(const Body &a, const Body &b, const ContactManifold &, ContactSettings &) override {
    paires[cleDePaire(a.GetID().GetIndexAndSequenceNumber(), b.GetID().GetIndexAndSequenceNumber())]++;
  }
  void OnContactRemoved(const SubShapeIDPair &paire) override {
    auto k = cleDePaire(paire.GetBody1ID().GetIndexAndSequenceNumber(), paire.GetBody2ID().GetIndexAndSequenceNumber());
    auto i = paires.find(k);
    if (i != paires.end() && --i->second <= 0) paires.erase(i);
  }
};

void preparerJolt() {
  static std::once_flag fait;
  std::call_once(fait, [] {
    RegisterDefaultAllocator();
    Factory::sInstance = new Factory();
    RegisterTypes();
  });
}

}  // namespace

struct HPMonde {
  ObjectLayerPairFilterTable paires{2};
  BroadPhaseLayerInterfaceTable couches{2, 2};
  std::unique_ptr<ObjectVsBroadPhaseLayerFilterTable> filtreObjetsCouches;
  PhysicsSystem sys;
  TempAllocatorImpl memoire{10 * 1024 * 1024};
  JobSystemSingleThreaded travaux{cMaxPhysicsJobs};
  Ecouteur ecouteur;
  std::set<uint64_t> pairesPersonnages;
  std::vector<std::unique_ptr<Corps>> corps;
  std::vector<Forme> lecture;
  std::vector<Corps *> corpsDeLaLecture;
  struct ZoneAttente { double x, y, z, r; };
  std::vector<ZoneAttente> zonesNonChargees;
  long pas = 0;
  double gravite = 9.81, graviteAppliquee = -1;

  bool estDansZoneNonChargee(double x, double y, double z) const {
    for (const auto &zn : zonesNonChargees) {
      double dx = x - zn.x, dy = y - zn.y, dz = z - zn.z;
      if (dx * dx + dy * dy + dz * dz <= zn.r * zn.r) return true;
    }
    return false;
  }

  HPMonde() {
    paires.EnableCollision(FIXE, MOBILE);
    paires.EnableCollision(MOBILE, MOBILE);
    couches.MapObjectToBroadPhaseLayer(FIXE, BroadPhaseLayer(0));
    couches.MapObjectToBroadPhaseLayer(MOBILE, BroadPhaseLayer(1));
    filtreObjetsCouches = std::make_unique<ObjectVsBroadPhaseLayerFilterTable>(couches, 2, paires, 2);
    sys.Init(4096, 0, 8192, 4096, couches, *filtreObjetsCouches, paires);
    sys.SetContactListener(&ecouteur);
  }
  ~HPMonde() {
    while (!corps.empty()) retirer(corps.back().get());
  }

  BodyInterface &bi() { return sys.GetBodyInterface(); }
  Vec3 decalage(const Corps &c) const { return c.genre == 4 ? Vec3(0, float(c.yC), 0) : Vec3::sZero(); }

  Quat rotation(const Corps &c) { return c.perso ? Quat::sIdentity() : bi().GetRotation(c.id); }

  void retirer(Corps *c) {
    if (c->vehicule) {
      sys.RemoveStepListener(c->vehicule);
      sys.RemoveConstraint(c->vehicule);
    }
    if (c->perso) c->perso = nullptr;
    else {
      bi().RemoveBody(c->id);
      bi().DestroyBody(c->id);
    }
    corps.erase(std::remove_if(corps.begin(), corps.end(), [c](const std::unique_ptr<Corps> &x) { return x.get() == c; }), corps.end());
  }

  void teleporter(Corps &c, const Forme &f) {
    RVec3 place(f.x, f.y, f.z);
    if (c.perso) c.perso->SetPosition(place);
    else {
      Quat q = c.role == 0 ? quaternionDe(f.rx, f.ry, f.rz) : rotation(c);
      bi().SetPositionAndRotation(c.id, place + q * decalage(c), q, EActivation::Activate);
    }
    c.dernier[0] = f.x; c.dernier[1] = f.y; c.dernier[2] = f.z;
  }

  std::unique_ptr<Corps> creer(const Forme &f) {
    auto c = std::make_unique<Corps>();
    c->cle = f.cle; c->genre = f.genre; c->role = f.role; c->sig = f.signature();
    c->dernier[0] = f.x; c->dernier[1] = f.y; c->dernier[2] = f.z;
    const bool mobile = f.role == 1;
    const float e = float(f.e);
    if (f.genre == 5) {
      // Un personnage : une capsule debout dont les pieds sont à sa place.
      float h = std::max(0.5f, float(f.h)), r = std::min(0.3f, h / 4);
      RefConst<Shape> forme = RotatedTranslatedShapeSettings(Vec3(0, h / 2, 0), Quat::sIdentity(), new CapsuleShape(std::max(0.01f, h / 2 - r), r)).Create().Get();
      Ref<CharacterVirtualSettings> s = new CharacterVirtualSettings();
      s->mShape = forme;
      s->mInnerBodyShape = forme;
      s->mInnerBodyLayer = MOBILE;
      s->mMaxSlopeAngle = float(50 * RAD);
      s->mSupportingVolume = Plane(Vec3::sAxisY(), -r);
      c->perso = new CharacterVirtual(s, RVec3(f.x, f.y, f.z), Quat::sIdentity(), 0, &sys);
      c->id = c->perso->GetInnerBodyID();
      return c;
    }
    RefConst<Shape> forme;
    Quat q = quaternionDe(f.rx, f.ry, f.rz);
    RVec3 centre(f.x, f.y, f.z);
    if (f.genre == 0) {
      Vec3 d(std::max(0.005f, float(f.l) * e / 2), std::max(0.005f, float(f.h) * e / 2), std::max(0.005f, float(f.p) * e / 2));
      forme = new BoxShape(d, std::min(0.05f, 0.5f * d.ReduceMin()));
    } else if (f.genre == 1) {
      forme = new SphereShape(std::max(0.005f, float(f.r) * e));
    } else if (f.genre == 2) {
      Vec3 d(std::max(0.005f, float(f.l) * e / 2), 0.05f, std::max(0.005f, float(f.p) * e / 2));
      forme = RotatedTranslatedShapeSettings(Vec3(0, -0.05f, 0), Quat::sIdentity(), new BoxShape(d, 0.02f)).Create().Get();
    } else if (f.genre == 3) {
      auto m = modeles().find(f.modele);
      if (m == modeles().end()) return nullptr;
      const auto &g = m->second;
      if (!std::isfinite(e) || e <= 0.0f) return nullptr;
      if (mobile) {
        Array<Vec3> points;
        for (size_t i = 0; i + 2 < g.points.size(); i += 3) {
          float px = g.points[i] * e, py = g.points[i + 1] * e, pz = g.points[i + 2] * e;
          if (!std::isfinite(px) || !std::isfinite(py) || !std::isfinite(pz)) return nullptr;
          points.push_back(Vec3(px, py, pz));
        }
        auto r = ConvexHullShapeSettings(points).Create();
        if (r.HasError()) return nullptr;
        forme = r.Get();
      } else {
        const size_t nPoints = g.points.size() / 3;
        if (nPoints == 0 || g.indices.size() < 3) return nullptr;
        TriangleList t;
        for (size_t i = 0; i + 2 < g.indices.size(); i += 3) {
          unsigned int a = g.indices[i], b = g.indices[i + 1], d = g.indices[i + 2];
          if (a >= nPoints || b >= nPoints || d >= nPoints) return nullptr;
          auto s = [&](unsigned int k, Float3 &out) {
            size_t p = size_t(k) * 3;
            float px = g.points[p] * e, py = g.points[p + 1] * e, pz = g.points[p + 2] * e;
            if (!std::isfinite(px) || !std::isfinite(py) || !std::isfinite(pz)) return false;
            out = Float3(px, py, pz);
            return true;
          };
          Float3 va, vb, vd;
          if (!s(a, va) || !s(b, vb) || !s(d, vd)) return nullptr;
          t.push_back(Triangle(va, vb, vd));
        }
        auto r = MeshShapeSettings(t).Create();
        if (r.HasError()) return nullptr;
        forme = r.Get();
      }
    } else if (f.genre == 4) {
      // Un véhicule : la caisse (la boîte de sa fiche, au-dessus des roues), le centre de masse abaissé, ses roues.
      float r = std::max(0.05f, float(f.rayonRoues));
      float l = std::max(0.2f, float(f.l)), h = std::max(r + 0.1f, float(f.h)), p = std::max(0.4f, float(f.p));
      float hy = (h - r) / 2;
      c->yC = r + hy;
      forme = OffsetCenterOfMassShapeSettings(Vec3(0, -hy * 0.8f, 0), new BoxShapeSettings(Vec3(l / 2, hy, p / 2), 0.05f)).Create().Get();
      centre = centre + q * Vec3(0, float(c->yC), 0);
    } else if (f.genre == 6) {
      auto it = terrains().find(f.modele);
      if (it == terrains().end() || it->second.colonnes < 2 || it->second.lignes < 2) return nullptr;
      const auto &tp = it->second;
      int cols = tp.colonnes, rows = tp.lignes;
      if (tp.hauteurs.size() < size_t(cols) * size_t(rows)) return nullptr;
      int n = cols;
      std::vector<float> echantillons;
      const float *src = tp.hauteurs.data();
      if (cols != rows || (cols & (cols - 1)) != 0) {
        int p2 = 2;
        int maxDim = std::min(256, std::max(cols, rows));
        while (p2 < maxDim) p2 <<= 1;
        n = p2;
        echantillons.resize(size_t(n) * size_t(n));
        for (int iz = 0; iz < n; iz++) {
          float fz = float(iz) / float(n - 1) * float(rows - 1);
          int z0 = std::min(rows - 1, int(fz)), z1 = std::min(rows - 1, z0 + 1);
          float tz = fz - float(z0);
          for (int ix = 0; ix < n; ix++) {
            float fx = float(ix) / float(n - 1) * float(cols - 1);
            int x0 = std::min(cols - 1, int(fx)), x1 = std::min(cols - 1, x0 + 1);
            float tx = fx - float(x0);
            float h0 = src[size_t(z0) * size_t(cols) + size_t(x0)] * (1.0f - tx) + src[size_t(z0) * size_t(cols) + size_t(x1)] * tx;
            float h1 = src[size_t(z1) * size_t(cols) + size_t(x0)] * (1.0f - tx) + src[size_t(z1) * size_t(cols) + size_t(x1)] * tx;
            float hv = h0 * (1.0f - tz) + h1 * tz;
            if (!std::isfinite(hv)) return nullptr;
            echantillons[size_t(iz) * size_t(n) + size_t(ix)] = hv;
          }
        }
        src = echantillons.data();
      }
      if (!std::isfinite(f.l) || !std::isfinite(f.h) || !std::isfinite(f.p)) return nullptr;
      float l = std::max(0.1f, float(f.l)), h = std::max(0.01f, float(f.h)), p = std::max(0.1f, float(f.p));
      if (!std::isfinite(l) || !std::isfinite(h) || !std::isfinite(p)) return nullptr;
      auto r = HeightFieldShapeSettings(src, Vec3(-l / 2.0f, 0.0f, -p / 2.0f), Vec3(l / float(n - 1), h, p / float(n - 1)), uint32(n)).Create();
      if (r.HasError()) return nullptr;
      forme = r.Get();
    } else return nullptr;
    BodyCreationSettings s(forme, centre, q, mobile ? EMotionType::Dynamic : EMotionType::Static, mobile ? MOBILE : FIXE);
    s.mRestitution = float(std::max(0.0, std::min(1.0, f.rebond)));
    s.mFriction = float(std::max(0.0, f.frottement));
    if (mobile) {
      s.mOverrideMassProperties = EOverrideMassProperties::CalculateInertia;
      s.mMassPropertiesOverride.mMass = float(std::max(0.001, f.masse));
    }
    Body *corps = bi().CreateBody(s);
    if (!corps) return nullptr;
    c->id = corps->GetID();
    bi().AddBody(c->id, EActivation::Activate);
    if (f.genre == 4) vehicule(*c, *corps, f);
    return c;
  }

  /** Les roues d'un véhicule : les premières tournent, toutes tirent ; le moteur suit sa masse. */
  void vehicule(Corps &c, Body &corps, const Forme &f) {
    float r = std::max(0.05f, float(f.rayonRoues));
    float l = std::max(0.2f, float(f.l)), p = std::max(0.4f, float(f.p));
    int n = std::max(2, std::min(8, f.roues));
    c.nombreRoues = n;
    VehicleConstraintSettings reglages;
    reglages.mMaxPitchRollAngle = float(60 * RAD);
    float largeurRoue = std::min(0.4f, l * 0.2f);
    int essieux = n / 2;
    for (int i = 0; i < essieux; i++) {
      float z = essieux == 1 ? 0 : (p / 2 - r * 1.3f) - (i * (p - r * 2.6f)) / (essieux - 1);
      for (int cote : {1, -1}) {
        WheelSettingsWV *w = new WheelSettingsWV();
        w->mPosition = Vec3(cote * (l / 2 - largeurRoue / 2), r - float(c.yC) + 0.2f, z);
        w->mMaxSteerAngle = i == 0 ? float(30 * RAD) : 0;
        w->mMaxHandBrakeTorque = i == 0 ? 0 : 4000;
        w->mRadius = r;
        w->mWidth = largeurRoue;
        w->mSuspensionMinLength = 0.05f;
        w->mSuspensionMaxLength = 0.35f;
        w->mSuspensionSpring.mFrequency = 1.5f;
        reglages.mWheels.push_back(w);
      }
    }
    Ref<WheeledVehicleControllerSettings> controle = new WheeledVehicleControllerSettings();
    controle->mEngine.mMaxTorque = 500 * std::max(0.2f, float(f.masse) / 1500);
    controle->mDifferentials.clear();
    for (int i = 0; i < essieux; i++) {
      VehicleDifferentialSettings d;
      d.mLeftWheel = i * 2;
      d.mRightWheel = i * 2 + 1;
      d.mEngineTorqueRatio = 1.0f / essieux;
      controle->mDifferentials.push_back(d);
    }
    reglages.mController = controle;
    c.vehicule = new VehicleConstraint(corps, reglages);
    c.vehicule->SetVehicleCollisionTester(new VehicleCollisionTesterCastCylinder(MOBILE, 0.05f));
    sys.AddConstraint(c.vehicule);
    sys.AddStepListener(c.vehicule);
    c.controle = static_cast<WheeledVehicleController *>(c.vehicule->GetController());
  }

  /** La lecture de la scène : chaque forme garde son corps, en reprend un déplacé, ou en crée un. */
  void finLecture() {
    std::vector<Corps *> libres;
    for (auto &c : corps) libres.push_back(c.get());
    corpsDeLaLecture.assign(lecture.size(), nullptr);
    auto prendre = [&](Corps *c) { libres.erase(std::find(libres.begin(), libres.end(), c)); };
    std::vector<size_t> restent, nouvelles;
    for (size_t i = 0; i < lecture.size(); i++) {
      const Forme &f = lecture[i];
      std::string s = f.signature();
      auto c = std::find_if(libres.begin(), libres.end(), [&](Corps *c) { return c->cle == f.cle && c->sig == s && c->memePlace(f.x, f.y, f.z); });
      if (c != libres.end()) { corpsDeLaLecture[i] = *c; prendre(*c); } else restent.push_back(i);
    }
    for (size_t i : restent) {
      const Forme &f = lecture[i];
      std::string s = f.signature();
      auto c = std::find_if(libres.begin(), libres.end(), [&](Corps *c) { return c->cle == f.cle && c->sig == s; });
      if (c != libres.end()) { Corps *k = *c; prendre(k); teleporter(*k, f); corpsDeLaLecture[i] = k; } else nouvelles.push_back(i);
    }
    for (Corps *c : libres) retirer(c);
    for (size_t i : nouvelles) {
      auto c = creer(lecture[i]);
      if (c) { corpsDeLaLecture[i] = c.get(); corps.push_back(std::move(c)); }
    }
  }

  /** L'état d'un corps : sa place d'origine, sa vitesse, son cap, au sol ou non. */
  void lire(Corps &c, double *etat) {
    RVec3 place; Vec3 v; Quat q = Quat::sIdentity(); bool auSol = false;
    if (c.perso) {
      place = c.perso->GetPosition();
      v = c.perso->GetLinearVelocity();
      auSol = c.perso->GetGroundState() == CharacterBase::EGroundState::OnGround;
    } else {
      q = rotation(c);
      place = bi().GetPosition(c.id) - q * decalage(c);
      v = bi().GetLinearVelocity(c.id);
      if (c.vehicule) for (int i = 0; i < c.nombreRoues; i++) if (c.vehicule->GetWheel(i)->HasContact()) auSol = true;
    }
    etat[0] = place.GetX(); etat[1] = place.GetY(); etat[2] = place.GetZ();
    etat[3] = v.GetX(); etat[4] = v.GetY(); etat[5] = v.GetZ();
    etat[6] = cap(q); etat[7] = auSol ? 1 : 0;
  }

  void avancer() {
    pas++;
    if (gravite != graviteAppliquee) { graviteAppliquee = gravite; sys.SetGravity(Vec3(0, -float(gravite), 0)); }
    pairesPersonnages.clear();
    DefaultBroadPhaseLayerFilter filtreBp(*filtreObjetsCouches, MOBILE);
    DefaultObjectLayerFilter filtreObjet(paires, MOBILE);
    BodyFilter filtreCorps;
    ShapeFilter filtreForme;
    CharacterVirtual::ExtendedUpdateSettings reglagesPerso;
    struct CorpsSuspendu { Corps *c; RVec3 pos; Quat rot; };
    std::vector<CorpsSuspendu> suspendus;
    for (auto &k : corps) {
      Corps &c = *k;
      if (c.perso) {
        RVec3 pp = c.perso->GetPosition();
        if (estDansZoneNonChargee(pp.GetX(), pp.GetY(), pp.GetZ())) {
          c.vitesse = Vec3::sZero();
          c.voulu = Vec3::sZero();
          c.perso->SetLinearVelocity(Vec3::sZero());
          continue;
        }
        bool auSol = c.perso->GetGroundState() == CharacterBase::EGroundState::OnGround;
        // L'élan gardé : la pesanteur en l'air, freiné au sol.
        if (auSol && c.vitesse.GetY() <= 0) c.vitesse = Vec3(c.vitesse.GetX() * 0.8f, 0, c.vitesse.GetZ() * 0.8f);
        else c.vitesse.SetY(c.vitesse.GetY() - float(gravite) * PAS);
        c.perso->SetLinearVelocity(c.vitesse + c.voulu / PAS);
        c.perso->ExtendedUpdate(PAS, sys.GetGravity(), reglagesPerso, filtreBp, filtreObjet, filtreCorps, filtreForme, memoire);
        c.voulu = Vec3::sZero();
        uint32_t moi = c.id.GetIndexAndSequenceNumber();
        for (const auto &contact : c.perso->GetActiveContacts())
          if (contact.mHadCollision) pairesPersonnages.insert(cleDePaire(moi, contact.mBodyB.GetIndexAndSequenceNumber()));
      } else if (c.role == 1) {
        RVec3 pc = bi().GetPosition(c.id);
        if (estDansZoneNonChargee(pc.GetX(), pc.GetY(), pc.GetZ())) {
          suspendus.push_back({&c, pc, rotation(c)});
          bi().SetLinearAndAngularVelocity(c.id, Vec3::sZero(), Vec3::sZero());
          bi().DeactivateBody(c.id);
          if (c.vehicule) c.commande[0] = c.commande[1] = c.commande[2] = 0;
          continue;
        }
        if (c.vehicule) {
          float avant = c.commande[0], droite = c.commande[1], frein = c.commande[2];
          // Repartir en sens inverse : d'abord freiner, jusqu'à l'arrêt.
          if (c.avantPrecedent * avant < 0) {
            float vitesseAvant = (rotation(c).Conjugated() * bi().GetLinearVelocity(c.id)).GetZ();
            if ((avant > 0 && vitesseAvant < -0.1f) || (avant < 0 && vitesseAvant > 0.1f)) { avant = 0; frein = 1; }
            else c.avantPrecedent = avant;
          }
          if (avant != 0 || droite != 0 || frein != 0) bi().ActivateBody(c.id);
          c.controle->SetDriverInput(avant, droite, frein, 0);
          c.commande[0] = c.commande[1] = c.commande[2] = 0;
        }
      }
    }
    sys.Update(PAS, 1, &memoire, &travaux);
    for (const auto &s : suspendus) {
      bi().SetPositionAndRotation(s.c->id, s.pos, s.rot, EActivation::DontActivate);
      bi().SetLinearAndAngularVelocity(s.c->id, Vec3::sZero(), Vec3::sZero());
    }
  }

  /** Le rayon le plus proche : sa fraction, ou -1. Les murs seuls : les corps immobiles. */
  float lancer(RVec3 o, Vec3 d, float l, BodyID ignore, bool mursSeuls) {
    RRayCast rayon(o, d * l);
    RayCastResult coup;
    DefaultBroadPhaseLayerFilter filtreBp(*filtreObjetsCouches, MOBILE);
    DefaultObjectLayerFilter filtreObjet(paires, MOBILE);
    SpecifiedObjectLayerFilter filtreMurs(FIXE);
    IgnoreSingleBodyFilter filtreUn(ignore);
    BodyFilter tous;
    const BodyFilter &filtre = ignore.IsInvalid() ? tous : static_cast<const BodyFilter &>(filtreUn);
    bool touche = sys.GetNarrowPhaseQuery().CastRay(rayon, coup, filtreBp, mursSeuls ? static_cast<const ObjectLayerFilter &>(filtreMurs) : static_cast<const ObjectLayerFilter &>(filtreObjet), filtre);
    return touche ? coup.mFraction : -1;
  }

  /** L'œil ramené devant le premier mur ; trop près, il monte au-dessus de la cible et regarde vers le bas. */
  void camera(const double *cible, const double *oeil, double *sortie) {
    auto devant = [&](const double *de, const double *vers, double *res) {
      double v[3] = {vers[0] - de[0], vers[1] - de[1], vers[2] - de[2]};
      double l = std::sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
      for (int i = 0; i < 3; i++) res[i] = vers[i];
      if (l < 1e-3) return;
      Vec3 d(float(v[0] / l), float(v[1] / l), float(v[2] / l));
      float f = lancer(RVec3(de[0], de[1], de[2]), d, float(l), BodyID(), true);
      if (f < 0) return;
      double recul = std::max(0.0, f * l - 0.25);
      for (int i = 0; i < 3; i++) res[i] = de[i] + v[i] / l * recul;
    };
    double libre[3];
    devant(cible, oeil, libre);
    auto distance = [&](const double *a) { return std::sqrt((a[0] - cible[0]) * (a[0] - cible[0]) + (a[1] - cible[1]) * (a[1] - cible[1]) + (a[2] - cible[2]) * (a[2] - cible[2])); };
    double voulu = distance(oeil), garde = distance(libre);
    if (garde >= voulu - 1e-3) { for (int i = 0; i < 3; i++) sortie[i] = oeil[i]; return; }
    double haut[3] = {libre[0], libre[1] + (voulu - garde) * 0.8, libre[2]};
    devant(cible, haut, sortie);
  }
};

namespace {
std::vector<HPMonde *> &mondes() {
  static std::vector<HPMonde *> m;
  return m;
}
struct Trouve { HPMonde *monde; Corps *c; };
Trouve trouver(double x, double y, double z, bool pourRelire = false) {
  for (HPMonde *m : mondes())
    for (auto &c : m->corps)
      if (c->memePlace(x, y, z) && (!pourRelire || (c->role == 1 && c->lu != m->pas))) return {m, c.get()};
  return {nullptr, nullptr};
}
double borne(double v) { return std::isfinite(v) ? std::max(-1.0, std::min(1.0, v)) : 0; }
/** Android dessine sur un fil et joue sur un autre : chaque appel prend ce verrou. */
std::recursive_mutex &verrou() {
  static std::recursive_mutex v;
  return v;
}
}  // namespace

#define VERROU std::lock_guard<std::recursive_mutex> garde(verrou())

extern "C" {

HPMonde *hp_monde_creer(void) {
  VERROU;
  preparerJolt();
  auto *m = new HPMonde();
  mondes().push_back(m);
  return m;
}
void hp_monde_fermer(HPMonde *m) {
  VERROU;
  if (!m) return;
  mondes().erase(std::remove(mondes().begin(), mondes().end(), m), mondes().end());
  delete m;
}
void hp_modele(const char *cle, const float *points, int nombrePoints, const unsigned int *indices, int nombreIndices) {
  VERROU;
  constexpr int MAX_POINTS = 16 * 1024 * 1024;
  constexpr int MAX_INDICES = 32 * 1024 * 1024;
  if (!cle || !points || nombrePoints <= 0 || nombrePoints > MAX_POINTS || nombreIndices < 0 || nombreIndices > MAX_INDICES) return;
  if (nombreIndices > 0 && (!indices || (nombreIndices % 3) != 0)) return;
  const size_t totalPoints = size_t(nombrePoints) * 3;
  for (size_t k = 0; k < totalPoints; k++) {
    if (!std::isfinite(points[k])) return;
  }
  const unsigned int limite = static_cast<unsigned int>(nombrePoints);
  for (int k = 0; k < nombreIndices; k++) {
    if (indices[k] >= limite) return;
  }
  Modele m;
  m.points.assign(points, points + totalPoints);
  if (nombreIndices > 0) m.indices.assign(indices, indices + size_t(nombreIndices));
  modeles()[cle] = std::move(m);
}
void hp_terrain(const char *cle, const float *hauteurs, int nombreHauteurs, int colonnes, int lignes) {
  VERROU;
  constexpr int MAX_GRILLE = 4096;
  if (!cle || !hauteurs || nombreHauteurs <= 0 || colonnes < 2 || lignes < 2 || colonnes > MAX_GRILLE || lignes > MAX_GRILLE) return;
  const size_t attendu = size_t(colonnes) * size_t(lignes);
  if (size_t(nombreHauteurs) < attendu) return;
  for (size_t k = 0; k < attendu; k++) {
    if (!std::isfinite(hauteurs[k])) return;
  }
  TerrainPhysique t;
  t.colonnes = colonnes;
  t.lignes = lignes;
  t.hauteurs.assign(hauteurs, hauteurs + attendu);
  terrains()[cle] = std::move(t);
}
void hp_lecture_debut(HPMonde *m, double gravite) {
  VERROU;
  if (!m) return;
  m->gravite = std::isfinite(gravite) ? gravite : 9.81;
  m->lecture.clear();
}
int hp_lecture_forme(HPMonde *m, int cle, int genre, int role, double x, double y, double z, double rx, double ry, double rz, double l, double h, double p, double r, double e, double masse, double rebond, double frottement, int roues, double rayonRoues, const char *modele) {
  VERROU;
  if (!m) return -1;
  m->lecture.push_back(Forme{cle, genre, role, x, y, z, rx, ry, rz, l, h, p, r, e, masse, rebond, frottement, rayonRoues, roues, modele ? modele : ""});
  return int(m->lecture.size()) - 1;
}
void hp_lecture_fin(HPMonde *m) {
  VERROU;
  if (!m) return;
  m->finLecture();
}
int hp_orientation(HPMonde *m, int forme, double *q) {
  VERROU;
  if (!m || !q || forme < 0 || size_t(forme) >= m->corpsDeLaLecture.size()) return 0;
  Corps *c = m->corpsDeLaLecture[size_t(forme)];
  if (!c || c->role != 1 || c->perso) return 0;
  Quat r = m->rotation(*c);
  q[0] = r.GetX(); q[1] = r.GetY(); q[2] = r.GetZ(); q[3] = r.GetW();
  return 1;
}
void hp_camera(HPMonde *m, double cx, double cy, double cz, double ox, double oy, double oz, double *sortie) {
  VERROU;
  if (!m || !sortie) return;
  double cible[3] = {cx, cy, cz}, oeil[3] = {ox, oy, oz};
  m->camera(cible, oeil, sortie);
}
void hp_avancer(void) {
  VERROU;
  for (HPMonde *m : mondes()) m->avancer();
}
int hp_corps(double x, double y, double z, double *etat) {
  VERROU;
  if (!etat) return 0;
  Trouve t = trouver(x, y, z, true);
  if (!t.c) return 0;
  t.monde->lire(*t.c, etat);
  t.c->dernier[0] = etat[0]; t.c->dernier[1] = etat[1]; t.c->dernier[2] = etat[2];
  t.c->lu = t.monde->pas;
  return 1;
}
void hp_pousser(double x, double y, double z, double vx, double vy, double vz) {
  VERROU;
  Trouve t = trouver(x, y, z);
  if (!t.c || t.c->role != 1) return;
  Vec3 dv = Vec3(float(vx), float(vy), float(vz));
  if (t.c->perso) { t.c->vitesse += dv; return; }
  t.monde->bi().SetLinearVelocity(t.c->id, t.monde->bi().GetLinearVelocity(t.c->id) + dv);
  t.monde->bi().ActivateBody(t.c->id);
}
void hp_force(double x, double y, double z, double fx, double fy, double fz) {
  VERROU;
  Trouve t = trouver(x, y, z);
  if (!t.c || t.c->role != 1) return;
  Vec3 f = Vec3(float(fx), float(fy), float(fz));
  // Un personnage pèse 70 kg.
  if (t.c->perso) { t.c->vitesse += f / 70 * PAS; return; }
  t.monde->bi().AddForce(t.c->id, f, EActivation::Activate);
}
void hp_conduire(double x, double y, double z, double acceleration, double direction, double frein) {
  VERROU;
  Trouve t = trouver(x, y, z);
  if (!t.c || !t.c->vehicule) return;
  t.c->commande[0] = float(borne(acceleration));
  t.c->commande[1] = float(borne(direction));
  t.c->commande[2] = float(std::max(0.0, borne(frein)));
}
void hp_deplacer(double x, double y, double z, double dx, double dy, double dz) {
  VERROU;
  Trouve t = trouver(x, y, z);
  if (!t.c || !t.c->perso) return;
  t.c->voulu += Vec3(float(dx), float(dy), float(dz));
}
double hp_vitesse(double x, double y, double z) {
  VERROU;
  Trouve t = trouver(x, y, z);
  if (!t.c) return 0;
  double etat[8];
  t.monde->lire(*t.c, etat);
  return std::sqrt(etat[3] * etat[3] + etat[4] * etat[4] + etat[5] * etat[5]);
}
void hp_rayon(double x, double y, double z, double dx, double dy, double dz, double longueur, double *sortie) {
  VERROU;
  if (!sortie) return;
  double l = std::max(0.0, std::isfinite(longueur) ? longueur : 0);
  double n = std::sqrt(dx * dx + dy * dy + dz * dz);
  if (n < 1e-12) n = 1;
  double d[3] = {dx / n, dy / n, dz / n};
  sortie[0] = 0; sortie[1] = l; sortie[2] = x + d[0] * l; sortie[3] = y + d[1] * l; sortie[4] = z + d[2] * l;
  Trouve t = trouver(x, y, z);
  HPMonde *m = t.monde ? t.monde : (mondes().empty() ? nullptr : mondes().front());
  if (!m || l == 0) return;
  float f = m->lancer(RVec3(x, y, z), Vec3(float(d[0]), float(d[1]), float(d[2])), float(l), t.c ? t.c->id : BodyID(), false);
  if (f < 0) return;
  sortie[0] = 1; sortie[1] = f * l; sortie[2] = x + d[0] * f * l; sortie[3] = y + d[1] * f * l; sortie[4] = z + d[2] * f * l;
}
int hp_occlusion(double ax, double ay, double az, double bx, double by, double bz) {
  VERROU;
  double d[3] = {bx - ax, by - ay, bz - az};
  double l = std::sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
  if (!std::isfinite(l) || l < 0.5) return 0;
  // Le monde de la source s'il est un corps, sinon le premier ; le rayon s'arrête 30 cm avant elle (sa propre forme).
  Trouve t = trouver(bx, by, bz);
  HPMonde *m = t.monde ? t.monde : (mondes().empty() ? nullptr : mondes().front());
  if (!m) return 0;
  float f = m->lancer(RVec3(ax, ay, az), Vec3(float(d[0] / l), float(d[1] / l), float(d[2] / l)), float(l - 0.3), t.c ? t.c->id : BodyID(), true);
  return f < 0 ? 0 : 1;
}
int hp_contact(double ax, double ay, double az, double bx, double by, double bz) {
  VERROU;
  Trouve a = trouver(ax, ay, az), b = trouver(bx, by, bz);
  if (!a.c || !b.c || a.monde != b.monde) return -1;
  uint64_t k = cleDePaire(a.c->id.GetIndexAndSequenceNumber(), b.c->id.GetIndexAndSequenceNumber());
  return a.monde->ecouteur.paires.count(k) || a.monde->pairesPersonnages.count(k) ? 1 : 0;
}
void hp_zones_non_chargees(HPMonde *monde, const double *spheres, int nombre) {
  VERROU;
  if (!monde) return;
  monde->zonesNonChargees.clear();
  if (!spheres || nombre <= 0) return;
  monde->zonesNonChargees.reserve(size_t(nombre));
  for (int i = 0; i < nombre; i++) {
    monde->zonesNonChargees.push_back({spheres[i * 4], spheres[i * 4 + 1], spheres[i * 4 + 2], spheres[i * 4 + 3]});
  }
}

}  // extern "C"
`;

/** Le lien JNI d'Android : la classe Kotlin PhysiqueNatif (son chemin remplace CLASSE_HUMALIS). */
export const PHYSIQUE_JNI_CPP = String.raw`// Produit par Humalis : la physique des scènes 3d, vue depuis Kotlin (JNI).
#include <jni.h>
#include "physique_humalis.h"

namespace {
HPMonde *monde(jlong m) { return reinterpret_cast<HPMonde *>(m); }

jlong mondeCreer(JNIEnv *, jclass) { return reinterpret_cast<jlong>(hp_monde_creer()); }
void mondeFermer(JNIEnv *, jclass, jlong m) { hp_monde_fermer(monde(m)); }
void modele(JNIEnv *env, jclass, jstring cle, jfloatArray points, jintArray indices) {
  if (!cle || !points || !indices) return;
  const char *c = env->GetStringUTFChars(cle, nullptr);
  if (!c) return;
  const jsize np = env->GetArrayLength(points);
  const jsize ni = env->GetArrayLength(indices);
  jfloat *p = env->GetFloatArrayElements(points, nullptr);
  if (!p) { env->ReleaseStringUTFChars(cle, c); return; }
  jint *i = env->GetIntArrayElements(indices, nullptr);
  if (!i) { env->ReleaseFloatArrayElements(points, p, JNI_ABORT); env->ReleaseStringUTFChars(cle, c); return; }
  hp_modele(c, p, int(np) / 3, reinterpret_cast<const unsigned int *>(i), int(ni));
  env->ReleaseIntArrayElements(indices, i, JNI_ABORT);
  env->ReleaseFloatArrayElements(points, p, JNI_ABORT);
  env->ReleaseStringUTFChars(cle, c);
}
void terrain(JNIEnv *env, jclass, jstring cle, jfloatArray hauteurs, jint colonnes, jint lignes) {
  if (!cle || !hauteurs) return;
  const char *c = env->GetStringUTFChars(cle, nullptr);
  if (!c) return;
  const jsize nh = env->GetArrayLength(hauteurs);
  jfloat *h = env->GetFloatArrayElements(hauteurs, nullptr);
  if (!h) { env->ReleaseStringUTFChars(cle, c); return; }
  hp_terrain(c, h, int(nh), int(colonnes), int(lignes));
  env->ReleaseFloatArrayElements(hauteurs, h, JNI_ABORT);
  env->ReleaseStringUTFChars(cle, c);
}
void lectureDebut(JNIEnv *, jclass, jlong m, jdouble gravite) { hp_lecture_debut(monde(m), gravite); }
jint lectureForme(JNIEnv *env, jclass, jlong m, jint cle, jint genre, jint role, jdoubleArray nombres, jint roues, jstring modele) {
  if (!m || !nombres || env->GetArrayLength(nombres) < 15) return -1;
  jdouble n[15] = {0};
  env->GetDoubleArrayRegion(nombres, 0, 15, n);
  if (env->ExceptionCheck()) return -1;
  const char *c = modele ? env->GetStringUTFChars(modele, nullptr) : nullptr;
  if (modele && !c) return -1;
  jint r = hp_lecture_forme(monde(m), cle, genre, role, n[0], n[1], n[2], n[3], n[4], n[5], n[6], n[7], n[8], n[9], n[10], n[11], n[12], n[13], roues, n[14], c);
  if (c) env->ReleaseStringUTFChars(modele, c);
  return r;
}
void lectureFin(JNIEnv *, jclass, jlong m) { hp_lecture_fin(monde(m)); }
jboolean orientation(JNIEnv *env, jclass, jlong m, jint forme, jdoubleArray q) {
  if (!m || !q || env->GetArrayLength(q) < 4) return JNI_FALSE;
  jdouble r[4] = {0, 0, 0, 1};
  int ok = hp_orientation(monde(m), forme, r);
  env->SetDoubleArrayRegion(q, 0, 4, r);
  return ok ? JNI_TRUE : JNI_FALSE;
}
void camera(JNIEnv *env, jclass, jlong m, jdoubleArray entree, jdoubleArray sortie) {
  if (!m || !entree || !sortie || env->GetArrayLength(entree) < 6 || env->GetArrayLength(sortie) < 3) return;
  jdouble e[6] = {0}, s[3] = {0};
  env->GetDoubleArrayRegion(entree, 0, 6, e);
  if (env->ExceptionCheck()) return;
  hp_camera(monde(m), e[0], e[1], e[2], e[3], e[4], e[5], s);
  env->SetDoubleArrayRegion(sortie, 0, 3, s);
}
void avancer(JNIEnv *, jclass) { hp_avancer(); }
jboolean corps(JNIEnv *env, jclass, jdouble x, jdouble y, jdouble z, jdoubleArray etat) {
  if (!etat || env->GetArrayLength(etat) < 8) return JNI_FALSE;
  jdouble e[8] = {0};
  int ok = hp_corps(x, y, z, e);
  env->SetDoubleArrayRegion(etat, 0, 8, e);
  return ok ? JNI_TRUE : JNI_FALSE;
}
void pousser(JNIEnv *, jclass, jdouble x, jdouble y, jdouble z, jdouble a, jdouble b, jdouble c) { hp_pousser(x, y, z, a, b, c); }
void force(JNIEnv *, jclass, jdouble x, jdouble y, jdouble z, jdouble a, jdouble b, jdouble c) { hp_force(x, y, z, a, b, c); }
void conduire(JNIEnv *, jclass, jdouble x, jdouble y, jdouble z, jdouble a, jdouble b, jdouble c) { hp_conduire(x, y, z, a, b, c); }
void deplacer(JNIEnv *, jclass, jdouble x, jdouble y, jdouble z, jdouble a, jdouble b, jdouble c) { hp_deplacer(x, y, z, a, b, c); }
jdouble vitesse(JNIEnv *, jclass, jdouble x, jdouble y, jdouble z) { return hp_vitesse(x, y, z); }
void rayon(JNIEnv *env, jclass, jdouble x, jdouble y, jdouble z, jdouble dx, jdouble dy, jdouble dz, jdouble l, jdoubleArray sortie) {
  if (!sortie || env->GetArrayLength(sortie) < 5) return;
  jdouble s[5] = {0};
  hp_rayon(x, y, z, dx, dy, dz, l, s);
  env->SetDoubleArrayRegion(sortie, 0, 5, s);
}
jint contact(JNIEnv *, jclass, jdouble ax, jdouble ay, jdouble az, jdouble bx, jdouble by, jdouble bz) { return hp_contact(ax, ay, az, bx, by, bz); }
jboolean occlusion(JNIEnv *, jclass, jdouble ax, jdouble ay, jdouble az, jdouble bx, jdouble by, jdouble bz) { return hp_occlusion(ax, ay, az, bx, by, bz) ? JNI_TRUE : JNI_FALSE; }
void zonesNonChargees(JNIEnv *env, jclass, jlong m, jdoubleArray spheres) {
  if (!m) return;
  int n = spheres ? int(env->GetArrayLength(spheres)) / 4 : 0;
  jdouble *s = n > 0 ? env->GetDoubleArrayElements(spheres, nullptr) : nullptr;
  if (n > 0 && !s) return;
  hp_zones_non_chargees(monde(m), s, n);
  if (s) env->ReleaseDoubleArrayElements(spheres, s, JNI_ABORT);
}

const JNINativeMethod METHODES[] = {
    {const_cast<char *>("mondeCreer"), const_cast<char *>("()J"), reinterpret_cast<void *>(mondeCreer)},
    {const_cast<char *>("mondeFermer"), const_cast<char *>("(J)V"), reinterpret_cast<void *>(mondeFermer)},
    {const_cast<char *>("modele"), const_cast<char *>("(Ljava/lang/String;[F[I)V"), reinterpret_cast<void *>(modele)},
    {const_cast<char *>("terrain"), const_cast<char *>("(Ljava/lang/String;[FII)V"), reinterpret_cast<void *>(terrain)},
    {const_cast<char *>("lectureDebut"), const_cast<char *>("(JD)V"), reinterpret_cast<void *>(lectureDebut)},
    {const_cast<char *>("lectureForme"), const_cast<char *>("(JIII[DILjava/lang/String;)I"), reinterpret_cast<void *>(lectureForme)},
    {const_cast<char *>("lectureFin"), const_cast<char *>("(J)V"), reinterpret_cast<void *>(lectureFin)},
    {const_cast<char *>("orientation"), const_cast<char *>("(JI[D)Z"), reinterpret_cast<void *>(orientation)},
    {const_cast<char *>("camera"), const_cast<char *>("(J[D[D)V"), reinterpret_cast<void *>(camera)},
    {const_cast<char *>("avancer"), const_cast<char *>("()V"), reinterpret_cast<void *>(avancer)},
    {const_cast<char *>("corps"), const_cast<char *>("(DDD[D)Z"), reinterpret_cast<void *>(corps)},
    {const_cast<char *>("pousser"), const_cast<char *>("(DDDDDD)V"), reinterpret_cast<void *>(pousser)},
    {const_cast<char *>("force"), const_cast<char *>("(DDDDDD)V"), reinterpret_cast<void *>(force)},
    {const_cast<char *>("conduire"), const_cast<char *>("(DDDDDD)V"), reinterpret_cast<void *>(conduire)},
    {const_cast<char *>("deplacer"), const_cast<char *>("(DDDDDD)V"), reinterpret_cast<void *>(deplacer)},
    {const_cast<char *>("vitesse"), const_cast<char *>("(DDD)D"), reinterpret_cast<void *>(vitesse)},
    {const_cast<char *>("rayon"), const_cast<char *>("(DDDDDDD[D)V"), reinterpret_cast<void *>(rayon)},
    {const_cast<char *>("contact"), const_cast<char *>("(DDDDDD)I"), reinterpret_cast<void *>(contact)},
    {const_cast<char *>("occlusion"), const_cast<char *>("(DDDDDD)Z"), reinterpret_cast<void *>(occlusion)},
    {const_cast<char *>("zonesNonChargees"), const_cast<char *>("(J[D)V"), reinterpret_cast<void *>(zonesNonChargees)},
};
}  // namespace

extern "C" JNIEXPORT jint JNI_OnLoad(JavaVM *vm, void *) {
  JNIEnv *env = nullptr;
  if (vm->GetEnv(reinterpret_cast<void **>(&env), JNI_VERSION_1_6) != JNI_OK) return JNI_ERR;
  jclass classe = env->FindClass("CLASSE_HUMALIS");
  if (!classe || env->RegisterNatives(classe, METHODES, sizeof(METHODES) / sizeof(METHODES[0])) != 0) return JNI_ERR;
  return JNI_VERSION_1_6;
}
`;

/** Le CMakeLists.txt d'Android : Jolt et la couche C, en une bibliothèque partagée « physiquehumalis ». */
export const CMAKE_ANDROID = `# Produit par Humalis : la physique (Jolt ${VERSION_JOLT}, licence MIT) et sa couche C, compilées pour Android.
cmake_minimum_required(VERSION 3.22.1)
project(physiquehumalis CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
file(GLOB_RECURSE SOURCES_JOLT CONFIGURE_DEPENDS \${CMAKE_CURRENT_SOURCE_DIR}/Jolt/*.cpp)
add_library(physiquehumalis SHARED physique_humalis.cpp physique_jni.cpp \${SOURCES_JOLT})
target_include_directories(physiquehumalis PRIVATE \${CMAKE_CURRENT_SOURCE_DIR})
target_compile_options(physiquehumalis PRIVATE -O2)
target_compile_definitions(physiquehumalis PRIVATE NDEBUG)
target_link_libraries(physiquehumalis log)
`;
