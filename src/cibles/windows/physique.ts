/**
 * La physique sur Windows (niveau 4 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : `Humalis/Physique.cs`, sur Jolt par le
 * paquet NuGet JoltPhysicsSharp (licence MIT), ajouté au .csproj seulement quand une page a une scène qui a de la
 * physique. La marche est celle du web et de la couche C (src/cibles/commun/physique-natif.ts).
 */

/** Le paquet de Jolt pour .NET (il apporte la bibliothèque native joltc pour Windows x64 et ARM64). */
export const PAQUET_PHYSIQUE_WINDOWS = { nom: 'JoltPhysicsSharp', version: '2.30.0' };

export const PHYSIQUE_CS = String.raw`// Produit par Humalis : la physique des scènes 3d (Jolt, par JoltPhysicsSharp).
#nullable enable
using System;
using System.Collections.Generic;
using System.Linq;
using System.Numerics;
using JoltPhysicsSharp;

namespace Humalis;

/// <summary>Le monde d'une scène 3d qui a de la physique : la même marche que sur le web, Apple et Android.</summary>
public sealed class MondePhysiqueHumalis : MondePhysique3d
{
    private const float Pas = 1f / 60f;
    private static readonly ObjectLayer Fixe = 0, Mobile = 1;
    // Jolt s'initialise avant tout objet du monde (les champs ci-dessous en créent).
    static MondePhysiqueHumalis() => Foundation.Init(false);
    internal static readonly List<MondePhysiqueHumalis> Mondes = new();

    private sealed class Couches : BroadPhaseLayerFilter { protected override bool ShouldCollide(BroadPhaseLayer couche) => true; }
    private sealed class Objets(bool mursSeuls) : ObjectLayerFilter { protected override bool ShouldCollide(ObjectLayer couche) => !mursSeuls || couche.Value == 0; }
    private sealed class SaufUn(BodyID ignore) : BodyFilter
    {
        protected override bool ShouldCollide(BodyID id) => id != ignore;
        protected override bool ShouldCollideLocked(Body corps) => corps.ID != ignore;
    }

    internal sealed class Corps
    {
        public int Cle, Genre, Role;
        public string Sig = "";
        public double[] Dernier = new double[3];
        public long Lu = -1;
        public BodyID Id;
        public double YC;
        public int NombreRoues;
        public VehicleConstraint? Vehicule;
        public WheeledVehicleController? Controle;
        public float[] Commande = new float[3];
        public float AvantPrecedent = 1;
        public CharacterVirtual? Perso;
        public Vector3 Vitesse, Voulu;
        public bool MemePlace(double x, double y, double z) => Dernier[0] == x && Dernier[1] == y && Dernier[2] == z;
    }

    private readonly PhysicsSystem sys;
    // Les tables de couches, gardées tant que le monde vit (Jolt les lit à chaque pas).
    private readonly ObjectLayerPairFilterTable pairesObjets = new(2);
    private readonly BroadPhaseLayerInterfaceTable couches = new(2, 2);
    private readonly ObjectVsBroadPhaseLayerFilterTable objetsCouches;
    private readonly TempAllocator memoire = TempAllocator.CreateDefault();
    private readonly JobSystem travaux = new JobSystemThreadPool();
    internal readonly List<Corps> Liste = new();
    private readonly Dictionary<ulong, int> paires = new();
    private readonly HashSet<ulong> pairesPersonnages = new();
    private readonly object verrou = new();
    private Corps?[] lecture = Array.Empty<Corps?>();
    internal long PasFaits;
    private double gravite = 9.81, graviteAppliquee = -1;
    private static readonly Dictionary<string, (float[] Points, uint[] Indices)> modeles = new();
    private static readonly Dictionary<string, (float[] Hauteurs, int Colonnes, int Lignes)> terrains = new();
    public static void EnregistrerTerrain(string cle, float[] hauteurs, int colonnes, int lignes) => terrains[cle] = (hauteurs, colonnes, lignes);
    private double[] zonesNonChargees = Array.Empty<double>();

    public MondePhysiqueHumalis()
    {
        pairesObjets.EnableCollision(Fixe, Mobile);
        pairesObjets.EnableCollision(Mobile, Mobile);
        couches.MapObjectToBroadPhaseLayer(Fixe, 0);
        couches.MapObjectToBroadPhaseLayer(Mobile, 1);
        objetsCouches = new ObjectVsBroadPhaseLayerFilterTable(couches, 2, pairesObjets, 2);
        sys = new PhysicsSystem(new PhysicsSystemSettings
        {
            MaxBodies = 4096, MaxBodyPairs = 8192, MaxContactConstraints = 4096,
            ObjectLayerPairFilter = pairesObjets, BroadPhaseLayerInterface = couches,
            ObjectVsBroadPhaseLayerFilter = objetsCouches,
        });
        // Les contacts, comptés par paire de corps (ils arrivent des fils de Jolt : sous verrou).
        sys.OnContactAdded += (PhysicsSystem _, in Body a, in Body b, in ContactManifold _, ref ContactSettings _) =>
        {
            var k = CleDePaire(a.ID, b.ID);
            lock (verrou) paires[k] = paires.TryGetValue(k, out var n) ? n + 1 : 1;
        };
        sys.OnContactRemoved += (PhysicsSystem _, ref SubShapeIDPair p) =>
        {
            var k = CleDePaire(p.Body1ID, p.Body2ID);
            lock (verrou) { if (paires.TryGetValue(k, out var n)) { if (n <= 1) paires.Remove(k); else paires[k] = n - 1; } }
        };
        Mondes.Add(this);
        JeuHumalis.Contacts = Contact;
    }

    private static ulong CleDePaire(BodyID a, BodyID b) { uint x = a.ID, y = b.ID; return x < y ? ((ulong)x << 32) | y : ((ulong)y << 32) | x; }
    private BodyInterface Bi => sys.BodyInterface;

    public void Fermer()
    {
        foreach (var c in Liste.ToList()) Retirer(c);
        Mondes.Remove(this);
        sys.Dispose();
    }

    private static Quaternion QuaternionDe(double rx, double ry, double rz) =>
        Quaternion.CreateFromAxisAngle(Vector3.UnitY, (float)(ry * Math.PI / 180)) * Quaternion.CreateFromAxisAngle(Vector3.UnitX, (float)(rx * Math.PI / 180)) * Quaternion.CreateFromAxisAngle(Vector3.UnitZ, (float)(rz * Math.PI / 180));
    private static double Cap(Quaternion q) { var a = Vector3.Transform(Vector3.UnitZ, q); return Math.Atan2(a.X, a.Z) * 180 / Math.PI; }
    private Vector3 Decalage(Corps c) => c.Genre == 4 ? new Vector3(0, (float)c.YC, 0) : Vector3.Zero;
    private Quaternion Rotation(Corps c) => c.Perso is not null ? Quaternion.Identity : Bi.GetRotation(c.Id);

    private static string Signature(Forme3dJeu f)
    {
        var s = string.Join("|", f.Genre, f.Ph, f.L, f.H, f.P, f.R, f.E, f.Masse, f.Rebond, f.Frottement, f.Roues, f.RayonRoues, f.Modele ?? "", f.Terrain ?? "");
        return f.Ph == 0 ? s + "|" + string.Join("|", f.Rx, f.Ry, f.Rz) : s;
    }

    /// <summary>Les formes de la scène : chacune garde son corps, en reprend un déplacé, ou en crée un.</summary>
    public void Lire(List<Forme3dJeu> liste, double gravite, Func<string, Modele3dHumalis?> modele, Func<string, Terrain3dHumalis?>? terrain = null)
    {
        this.gravite = double.IsFinite(gravite) ? gravite : 9.81;
        var libres = new List<Corps>(Liste);
        lecture = new Corps?[liste.Count];
        var restent = new List<int>();
        for (var i = 0; i < liste.Count; i++)
        {
            var f = liste[i];
            if (f.Ph < 0) continue;
            var s = Signature(f);
            var c = libres.FirstOrDefault(c => c.Cle == f.K && c.Sig == s && c.MemePlace(f.X, f.Y, f.Z));
            if (c is not null) { libres.Remove(c); lecture[i] = c; } else restent.Add(i);
        }
        var nouvelles = new List<int>();
        foreach (var i in restent)
        {
            var f = liste[i];
            var s = Signature(f);
            var c = libres.FirstOrDefault(c => c.Cle == f.K && c.Sig == s);
            if (c is not null) { libres.Remove(c); Teleporter(c, f); lecture[i] = c; } else nouvelles.Add(i);
        }
        foreach (var c in libres) Retirer(c);
        foreach (var i in nouvelles)
        {
            var f = liste[i];
            if (f.Genre == "mod" && f.Modele is string nom && !modeles.ContainsKey(nom) && modele(nom) is Modele3dHumalis m) modeles[nom] = m.Geometrie();
            if (f.Genre == "terrain" && f.Terrain is string nomT && !terrains.ContainsKey(nomT) && terrain?.Invoke(nomT) is Terrain3dHumalis tr) terrains[nomT] = (tr.Hauteurs, tr.Colonnes, tr.Lignes);
            var c = Creer(f);
            if (c is not null) { Liste.Add(c); lecture[i] = c; }
        }
    }

    public float[]? Orientation(int i)
    {
        if (i < 0 || i >= lecture.Length || lecture[i] is not Corps c || c.Role != 1 || c.Perso is not null) return null;
        var q = Rotation(c);
        return new[] { q.X, q.Y, q.Z, q.W };
    }

    private void Teleporter(Corps c, Forme3dJeu f)
    {
        var place = new Vector3((float)f.X, (float)f.Y, (float)f.Z);
        if (c.Perso is not null) c.Perso.Position = place;
        else
        {
            var q = c.Role == 0 ? QuaternionDe(f.Rx, f.Ry, f.Rz) : Rotation(c);
            Bi.SetPositionAndRotation(c.Id, place + Vector3.Transform(Decalage(c), q), q, Activation.Activate);
        }
        c.Dernier = new[] { f.X, f.Y, f.Z };
    }

    private void Retirer(Corps c)
    {
        if (c.Vehicule is not null) { sys.RemoveStepListener(c.Vehicule); sys.RemoveConstraint(c.Vehicule); }
        if (c.Perso is not null) c.Perso.Dispose();
        else Bi.RemoveAndDestroyBody(c.Id);
        Liste.Remove(c);
    }

    private Corps? Creer(Forme3dJeu f)
    {
        var c = new Corps { Cle = f.K, Genre = Array.IndexOf(new[] { "cube", "sphere", "plan", "mod", "veh", "perso", "terrain" }, f.Genre), Role = f.Ph, Sig = Signature(f), Dernier = new[] { f.X, f.Y, f.Z } };
        var mobile = f.Ph == 1;
        var e = (float)f.E;
        if (c.Genre == 5)
        {
            // Un personnage : une capsule debout dont les pieds sont à sa place.
            float h = Math.Max(0.5f, (float)f.H), r = Math.Min(0.3f, h / 4);
            var forme = new RotatedTranslatedShapeSettings(new Vector3(0, h / 2, 0), Quaternion.Identity, new CapsuleShape(Math.Max(0.01f, h / 2 - r), r)).Create();
            var s = new CharacterVirtualSettings { Shape = forme, InnerBodyShape = forme, InnerBodyLayer = Mobile, MaxSlopeAngle = (float)(50 * Math.PI / 180), SupportingVolume = new Plane(Vector3.UnitY, -r) };
            c.Perso = new CharacterVirtual(s, new Vector3((float)f.X, (float)f.Y, (float)f.Z), Quaternion.Identity, 0, sys);
            c.Id = c.Perso.InnerBodyID;
            return c;
        }
        Shape forme3d;
        var q = QuaternionDe(f.Rx, f.Ry, f.Rz);
        var centre = new Vector3((float)f.X, (float)f.Y, (float)f.Z);
        switch (c.Genre)
        {
            case 0:
            {
                var d = new Vector3(Math.Max(0.005f, (float)f.L * e / 2), Math.Max(0.005f, (float)f.H * e / 2), Math.Max(0.005f, (float)f.P * e / 2));
                forme3d = new BoxShape(d, Math.Min(0.05f, 0.5f * Math.Min(d.X, Math.Min(d.Y, d.Z))));
                break;
            }
            case 1:
                forme3d = new SphereShape(Math.Max(0.005f, (float)f.R * e));
                break;
            case 2:
                forme3d = new RotatedTranslatedShapeSettings(new Vector3(0, -0.05f, 0), Quaternion.Identity, new BoxShape(new Vector3(Math.Max(0.005f, (float)f.L * e / 2), 0.05f, Math.Max(0.005f, (float)f.P * e / 2)), 0.02f)).Create();
                break;
            case 3:
            {
                if (f.Modele is not string nom || !modeles.TryGetValue(nom, out var g)) return null;
                if (mobile)
                {
                    var points = new Vector3[g.Points.Length / 3];
                    for (var i = 0; i < points.Length; i++) points[i] = new Vector3(g.Points[i * 3] * e, g.Points[i * 3 + 1] * e, g.Points[i * 3 + 2] * e);
                    forme3d = new ConvexHullShapeSettings(points).Create();
                }
                else
                {
                    var triangles = new Triangle[g.Indices.Length / 3];
                    Vector3 S(uint k) => new(g.Points[k * 3] * e, g.Points[k * 3 + 1] * e, g.Points[k * 3 + 2] * e);
                    for (var i = 0; i < triangles.Length; i++) triangles[i] = new Triangle(S(g.Indices[i * 3]), S(g.Indices[i * 3 + 1]), S(g.Indices[i * 3 + 2]));
                    forme3d = new MeshShapeSettings(triangles.AsSpan()).Create();
                }
                break;
            }
            case 4:
            {
                // Un véhicule : la caisse (la boîte de sa fiche, au-dessus des roues), le centre de masse abaissé, ses roues.
                float r = Math.Max(0.05f, (float)f.RayonRoues);
                float l = Math.Max(0.2f, (float)f.L), h = Math.Max(r + 0.1f, (float)f.H), p = Math.Max(0.4f, (float)f.P);
                var hy = (h - r) / 2;
                c.YC = r + hy;
                forme3d = new OffsetCenterOfMassShapeSettings(new Vector3(0, -hy * 0.8f, 0), new BoxShapeSettings(new Vector3(l / 2, hy, p / 2), 0.05f)).Create();
                centre += Vector3.Transform(new Vector3(0, (float)c.YC, 0), q);
                break;
            }
            case 6:
            {
                if ((f.Terrain ?? f.Modele) is not string nomT || !terrains.TryGetValue(nomT, out var tp) || tp.Colonnes < 2 || tp.Lignes < 2) return null;
                int cols = tp.Colonnes, rows = tp.Lignes, n = cols;
                var echantillons = tp.Hauteurs;
                if (cols != rows || (cols & (cols - 1)) != 0)
                {
                    int p2 = 2, maxDim = Math.Min(256, Math.Max(cols, rows));
                    while (p2 < maxDim) p2 <<= 1;
                    n = p2;
                    echantillons = new float[n * n];
                    for (int iz = 0; iz < n; iz++)
                    {
                        float fz = (float)iz / (n - 1) * (rows - 1);
                        int z0 = Math.Min(rows - 1, (int)fz), z1 = Math.Min(rows - 1, z0 + 1);
                        float tz = fz - z0;
                        for (int ix = 0; ix < n; ix++)
                        {
                            float fx = (float)ix / (n - 1) * (cols - 1);
                            int x0 = Math.Min(cols - 1, (int)fx), x1 = Math.Min(cols - 1, x0 + 1);
                            float tx = fx - x0;
                            float h0 = tp.Hauteurs[z0 * cols + x0] * (1f - tx) + tp.Hauteurs[z0 * cols + x1] * tx;
                            float h1 = tp.Hauteurs[z1 * cols + x0] * (1f - tx) + tp.Hauteurs[z1 * cols + x1] * tx;
                            echantillons[iz * n + ix] = h0 * (1f - tz) + h1 * tz;
                        }
                    }
                }
                float lt = Math.Max(0.1f, (float)f.L), ht = Math.Max(0.01f, (float)f.H), pt = Math.Max(0.1f, (float)f.P);
                forme3d = new HeightFieldShapeSettings(echantillons.AsSpan(), new Vector3(-lt / 2f, 0f, -pt / 2f), new Vector3(lt / (n - 1), ht, pt / (n - 1)), (uint)n).Create();
                break;
            }
            default:
                return null;
        }
        using var reglages = new BodyCreationSettings(forme3d, centre, q, mobile ? MotionType.Dynamic : MotionType.Static, mobile ? Mobile : Fixe)
        {
            Restitution = (float)Math.Max(0, Math.Min(1, f.Rebond)),
            Friction = (float)Math.Max(0, f.Frottement),
        };
        if (mobile)
        {
            reglages.OverrideMassProperties = OverrideMassProperties.CalculateInertia;
            reglages.MassPropertiesOverride = new MassProperties { Mass = (float)Math.Max(0.001, f.Masse) };
        }
        var corps = Bi.CreateBody(reglages);
        c.Id = corps.ID;
        Bi.AddBody(c.Id, Activation.Activate);
        if (c.Genre == 4) Vehicule(c, corps, f);
        return c;
    }

    /// <summary>Les roues d'un véhicule : les premières tournent, toutes tirent ; le moteur suit sa masse.</summary>
    private void Vehicule(Corps c, Body corps, Forme3dJeu f)
    {
        float r = Math.Max(0.05f, (float)f.RayonRoues), l = Math.Max(0.2f, (float)f.L), p = Math.Max(0.4f, (float)f.P);
        var n = Math.Max(2, Math.Min(8, f.Roues));
        c.NombreRoues = n;
        var largeurRoue = Math.Min(0.4f, l * 0.2f);
        var essieux = n / 2;
        var roues = new WheelSettings[n];
        for (var i = 0; i < essieux; i++)
        {
            var z = essieux == 1 ? 0 : (p / 2 - r * 1.3f) - (i * (p - r * 2.6f)) / (essieux - 1);
            for (var k = 0; k < 2; k++)
            {
                var cote = k == 0 ? 1 : -1;
                roues[i * 2 + k] = new WheelSettingsWV
                {
                    Position = new Vector3(cote * (l / 2 - largeurRoue / 2), r - (float)c.YC + 0.2f, z),
                    MaxSteerAngle = i == 0 ? (float)(30 * Math.PI / 180) : 0,
                    MaxHandBrakeTorque = i == 0 ? 0 : 4000,
                    Radius = r,
                    Width = largeurRoue,
                    SuspensionMinLength = 0.05f,
                    SuspensionMaxLength = 0.35f,
                    SuspensionSpring = new SpringSettings(SpringMode.FrequencyAndDamping, 1.5f, 0.5f),
                };
            }
        }
        var controle = new WheeledVehicleControllerSettings();
        var moteur = controle.Engine;
        moteur.MaxTorque = 500 * Math.Max(0.2f, (float)f.Masse / 1500);
        controle.Engine = moteur;
        controle.DifferentialsCount = essieux;
        for (var i = 0; i < essieux; i++) controle.SetDifferential(i, new VehicleDifferentialSettings { LeftWheel = i * 2, RightWheel = i * 2 + 1, EngineTorqueRatio = 1f / essieux });
        var reglages = new VehicleConstraintSettings { MaxPitchRollAngle = (float)(60 * Math.PI / 180), Wheels = roues, Controller = controle };
        c.Vehicule = new VehicleConstraint(corps, reglages);
        c.Vehicule.SetVehicleCollisionTester(new VehicleCollisionTesterCastCylinder(Mobile, 0.05f));
        sys.AddConstraint(c.Vehicule);
        sys.AddStepListener(c.Vehicule);
        c.Controle = c.Vehicule.GetController<WheeledVehicleController>();
    }

    /// <summary>L'état d'un corps : sa place d'origine, sa vitesse, son cap, au sol ou non.</summary>
    internal double[] LireCorps(Corps c)
    {
        Vector3 place, v;
        var q = Quaternion.Identity;
        var auSol = false;
        if (c.Perso is not null)
        {
            place = c.Perso.Position;
            v = c.Perso.LinearVelocity;
            auSol = c.Perso.GroundState == GroundState.OnGround;
        }
        else
        {
            q = Rotation(c);
            place = Bi.GetPosition(c.Id) - Vector3.Transform(Decalage(c), q);
            v = Bi.GetLinearVelocity(c.Id);
            if (c.Vehicule is not null) for (var i = 0; i < c.NombreRoues; i++) if (c.Vehicule.GetWheel(i).HasContact) auSol = true;
        }
        return new[] { (double)place.X, place.Y, place.Z, v.X, v.Y, v.Z, Cap(q), auSol ? 1 : 0 };
    }

    public void ZonesNonChargees(double[] spheres)
    {
        zonesNonChargees = spheres ?? Array.Empty<double>();
    }

    private bool EstDansZoneNonChargee(double x, double y, double z)
    {
        for (var i = 0; i + 3 < zonesNonChargees.Length; i += 4)
        {
            var dx = x - zonesNonChargees[i];
            var dy = y - zonesNonChargees[i + 1];
            var dz = z - zonesNonChargees[i + 2];
            var r = zonesNonChargees[i + 3];
            if (dx * dx + dy * dy + dz * dz <= r * r) return true;
        }
        return false;
    }

    /// <summary>Un pas de 1/60 s : les personnages, les véhicules, puis le monde.</summary>
    internal void Avancer()
    {
        PasFaits++;
        if (gravite != graviteAppliquee) { graviteAppliquee = gravite; sys.Gravity = new Vector3(0, -(float)gravite, 0); }
        pairesPersonnages.Clear();
        var suspendus = new List<(Corps C, Vector3 Pos, Quaternion Rot)>();
        foreach (var c in Liste)
        {
            if (c.Perso is CharacterVirtual perso)
            {
                var pp = perso.Position;
                if (EstDansZoneNonChargee(pp.X, pp.Y, pp.Z))
                {
                    c.Vitesse = Vector3.Zero;
                    c.Voulu = Vector3.Zero;
                    perso.LinearVelocity = Vector3.Zero;
                    continue;
                }
                var auSol = perso.GroundState == GroundState.OnGround;
                // L'élan gardé : la pesanteur en l'air, freiné au sol.
                if (auSol && c.Vitesse.Y <= 0) c.Vitesse = new Vector3(c.Vitesse.X * 0.8f, 0, c.Vitesse.Z * 0.8f);
                else c.Vitesse.Y -= (float)gravite * Pas;
                perso.LinearVelocity = c.Vitesse + c.Voulu / Pas;
                perso.ExtendedUpdate(Pas, new ExtendedUpdateSettings(), Mobile, sys, memoire);
                c.Voulu = Vector3.Zero;
                foreach (var contact in perso.GetActiveContacts()) if (contact.HadCollision) pairesPersonnages.Add(CleDePaire(c.Id, contact.BodyB));
            }
            else if (c.Role == 1)
            {
                var pc = Bi.GetPosition(c.Id);
                if (EstDansZoneNonChargee(pc.X, pc.Y, pc.Z))
                {
                    suspendus.Add((c, pc, Rotation(c)));
                    Bi.SetLinearVelocity(c.Id, Vector3.Zero);
                    if (c.Vehicule is not null) c.Commande = new float[3];
                    continue;
                }
                if (c.Vehicule is not null && c.Controle is not null)
                {
                    float avant = c.Commande[0], droite = c.Commande[1], frein = c.Commande[2];
                    // Repartir en sens inverse : d'abord freiner, jusqu'à l'arrêt.
                    if (c.AvantPrecedent * avant < 0)
                    {
                        var vitesseAvant = Vector3.Transform(Bi.GetLinearVelocity(c.Id), Quaternion.Conjugate(Rotation(c))).Z;
                        if ((avant > 0 && vitesseAvant < -0.1f) || (avant < 0 && vitesseAvant > 0.1f)) { avant = 0; frein = 1; }
                        else c.AvantPrecedent = avant;
                    }
                    if (avant != 0 || droite != 0 || frein != 0) Bi.ActivateBody(c.Id);
                    c.Controle.SetDriverInput(avant, droite, frein, 0);
                    c.Commande = new float[3];
                }
            }
        }
        sys.Update(Pas, 1, memoire, travaux);
        foreach (var s in suspendus)
        {
            Bi.SetPositionAndRotation(s.C.Id, s.Pos, s.Rot, Activation.DontActivate);
            Bi.SetLinearVelocity(s.C.Id, Vector3.Zero);
        }
    }

    /// <summary>Le rayon le plus proche : sa fraction (0 à 1), ou -1. Les murs seuls : les corps immobiles.</summary>
    internal float Lancer(Vector3 o, Vector3 d, float l, BodyID? ignore, bool mursSeuls)
    {
        using var couches = new Couches();
        using var objets = new Objets(mursSeuls);
        using var filtre = new SaufUn(ignore ?? BodyID.Invalid);
        return sys.NarrowPhaseQuery.CastRay(new Ray(o, d * l), out var coup, couches, objets, filtre) ? coup.Fraction : -1;
    }

    /// <summary>« sans traverser les murs » : l'œil devant le premier mur ; trop près, il monte au-dessus de la cible.</summary>
    public double[] Camera(double[] cible, double[] oeil)
    {
        double[] Devant(double[] de, double[] vers)
        {
            var v = new[] { vers[0] - de[0], vers[1] - de[1], vers[2] - de[2] };
            var l = Math.Sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
            if (l < 1e-3) return vers;
            var f = Lancer(new Vector3((float)de[0], (float)de[1], (float)de[2]), new Vector3((float)(v[0] / l), (float)(v[1] / l), (float)(v[2] / l)), (float)l, null, true);
            if (f < 0) return vers;
            var recul = Math.Max(0, f * l - 0.25);
            return new[] { de[0] + v[0] / l * recul, de[1] + v[1] / l * recul, de[2] + v[2] / l * recul };
        }
        double Distance(double[] a) => Math.Sqrt((a[0] - cible[0]) * (a[0] - cible[0]) + (a[1] - cible[1]) * (a[1] - cible[1]) + (a[2] - cible[2]) * (a[2] - cible[2]));
        var libre = Devant(cible, oeil);
        double voulu = Distance(oeil), garde = Distance(libre);
        if (garde >= voulu - 1e-3) return oeil;
        return Devant(cible, new[] { libre[0], libre[1] + (voulu - garde) * 0.8, libre[2] });
    }

    internal void Pousser(Corps c, Vector3 dv) { Bi.SetLinearVelocity(c.Id, Bi.GetLinearVelocity(c.Id) + dv); Bi.ActivateBody(c.Id); }
    internal void Force(Corps c, Vector3 force) { Bi.AddForce(c.Id, force); Bi.ActivateBody(c.Id); }
    // @mesures:debut
    internal int CorpsActifs()
    {
        var n = 0;
        foreach (var c in Liste) if (c.Perso is not null || (c.Role == 1 && Bi.IsActive(c.Id))) n++;
        return n;
    }
    // @mesures:fin

    internal bool? Contact(object? a, object? b)
    {
        var ta = PhysiqueHumalis.Trouver(a);
        var tb = PhysiqueHumalis.Trouver(b);
        if (ta is null || tb is null || ta.Value.Monde != tb.Value.Monde) return null;
        var k = CleDePaire(ta.Value.Corps.Id, tb.Value.Corps.Id);
        lock (ta.Value.Monde.verrou) return ta.Value.Monde.paires.ContainsKey(k) || ta.Value.Monde.pairesPersonnages.Contains(k);
    }
}

/// <summary>Ce que les pages appellent : le pas, la relecture d'un corps, pousser, conduire, la vitesse, un rayon.</summary>
public static class PhysiqueHumalis
{
    private static readonly Dictionary<string, (int Rang, string Cle)> rangs = new()
    {
        ["x"] = (0, "x"), ["y"] = (1, "y"), ["z"] = (2, "z"), ["vitesse_x"] = (3, "vitesseX"), ["vitesse_y"] = (4, "vitesseY"), ["vitesse_z"] = (5, "vitesseZ"), ["rotation"] = (6, "rotation"), ["au_sol"] = (7, "auSol"),
    };

    private static double[]? Place(object? f) =>
        V.Champ(f, "x") is double or int or long or float && V.Champ(f, "y") is double or int or long or float && V.Champ(f, "z") is double or int or long or float
            ? new[] { V.N(V.Champ(f, "x")), V.N(V.Champ(f, "y")), V.N(V.Champ(f, "z")) } : null;

    internal static (MondePhysiqueHumalis Monde, MondePhysiqueHumalis.Corps Corps)? Trouver(object? f, bool pourRelire = false)
    {
        if (Place(f) is not double[] p) return null;
        foreach (var m in MondePhysiqueHumalis.Mondes)
            foreach (var c in m.Liste)
                if (c.MemePlace(p[0], p[1], p[2]) && (!pourRelire || (c.Role == 1 && c.Lu != m.PasFaits))) return (m, c);
        return null;
    }

    /// <summary>Un pas de 1/60 s de chaque monde, en tête de « a chaque image ».</summary>
    public static void Avancer()
    {
        // @mesures:debut
        var tPhysique = MesuresHumalis.MaintenantMs();
        var actifs = 0;
        // @mesures:fin
        foreach (var m in MondePhysiqueHumalis.Mondes.ToList())
        {
            m.Avancer();
            actifs += m.CorpsActifs(); // @mesures
        }
        // @mesures:debut
        MesuresHumalis.NoterPhysique(MesuresHumalis.MaintenantMs() - tPhysique);
        MesuresHumalis.DefinirCorpsActifs(actifs);
        // @mesures:fin
    }

    /// <summary>La fiche, relue dans son corps : seuls les champs donnés changent.</summary>
    public static object? Relire(object? f, string[] champs)
    {
        if (Trouver(f, true) is not var (m, c)) return f;
        var e = m.LireCorps(c);
        c.Dernier = new[] { e[0], e[1], e[2] };
        c.Lu = m.PasFaits;
        var r = new Fiche((Fiche)f!);
        foreach (var champ in champs)
        {
            if (!rangs.TryGetValue(champ, out var k)) continue;
            r[r.ContainsKey(champ) ? champ : k.Cle] = champ == "au_sol" ? e[k.Rang] != 0 : e[k.Rang];
        }
        return r;
    }
    public static object? RelireListe(object? l, string[] champs) => l is Liste liste ? new Liste(liste.Select(f => Relire(f, champs))) : l;

    public static void Pousser(object? f, double vx, double vy, double vz)
    {
        if (Trouver(f) is not var (m, c) || c.Role != 1) return;
        var dv = new Vector3((float)vx, (float)vy, (float)vz);
        if (c.Perso is not null) { c.Vitesse += dv; return; }
        m.Pousser(c, dv);
    }
    public static void Force(object? f, double fx, double fy, double fz)
    {
        if (Trouver(f) is not var (m, c) || c.Role != 1) return;
        var force = new Vector3((float)fx, (float)fy, (float)fz);
        // Un personnage pèse 70 kg.
        if (c.Perso is not null) { c.Vitesse += force / 70 / 60; return; }
        m.Force(c, force);
    }
    public static void Conduire(object? f, double acceleration, double direction, double frein)
    {
        if (Trouver(f) is not var (_, c) || c.Vehicule is null) return;
        static float Borne(double v) => double.IsFinite(v) ? (float)Math.Max(-1, Math.Min(1, v)) : 0;
        c.Commande = new[] { Borne(acceleration), Borne(direction), Math.Max(0, Borne(frein)) };
    }
    public static void Deplacer(object? f, double dx, double dy, double dz)
    {
        if (Trouver(f) is not var (_, c) || c.Perso is null) return;
        c.Voulu += new Vector3((float)dx, (float)dy, (float)dz);
    }
    public static double Vitesse(object? f)
    {
        if (Trouver(f) is not var (m, c)) return 0;
        var e = m.LireCorps(c);
        return Math.Sqrt(e[3] * e[3] + e[4] * e[4] + e[5] * e[5]);
    }

    /// <summary>« ce que touche le rayon … » : une fiche { touche, distance, x, y, z }.</summary>
    public static object? Rayon(object? f, double dx, double dy, double dz, double longueur)
    {
        var o = Place(f) ?? new double[3];
        var l = Math.Max(0, double.IsFinite(longueur) ? longueur : 0);
        var n = Math.Sqrt(dx * dx + dy * dy + dz * dz);
        if (n < 1e-12) n = 1;
        var d = new[] { dx / n, dy / n, dz / n };
        var t = Trouver(f);
        var m = t?.Monde ?? MondePhysiqueHumalis.Mondes.FirstOrDefault();
        var fraction = m is null || l == 0 ? -1 : m.Lancer(new Vector3((float)o[0], (float)o[1], (float)o[2]), new Vector3((float)d[0], (float)d[1], (float)d[2]), (float)l, t?.Corps.Id, false);
        var k = fraction < 0 ? l : fraction * l;
        return V.FicheDe(("touche", fraction >= 0), ("distance", k), ("x", o[0] + d[0] * k), ("y", o[1] + d[1] * k), ("z", o[2] + d[2] * k));
    }

    /// <summary>Le son 3d (niveau 5G) : vrai si un mur ou le terrain (un corps immobile) coupe le segment de l'auditeur a vers la source b.</summary>
    public static bool Occulte(double[] a, double[] b)
    {
        double dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
        var l = Math.Sqrt(dx * dx + dy * dy + dz * dz);
        if (!double.IsFinite(l) || l < 0.5) return false;
        // Le monde de la source si elle est un corps, sinon le premier ; le rayon s'arrête 30 cm avant elle (sa propre forme).
        (MondePhysiqueHumalis Monde, MondePhysiqueHumalis.Corps Corps)? t = null;
        foreach (var m in MondePhysiqueHumalis.Mondes)
            foreach (var c in m.Liste)
                if (t is null && c.MemePlace(b[0], b[1], b[2])) t = (m, c);
        var monde = t?.Monde ?? MondePhysiqueHumalis.Mondes.FirstOrDefault();
        if (monde is null) return false;
        var direction = new Vector3((float)(dx / l), (float)(dy / l), (float)(dz / l));
        return monde.Lancer(new Vector3((float)a[0], (float)a[1], (float)a[2]), direction, (float)(l - 0.3), t?.Corps.Id, true) >= 0;
    }
}
`;

