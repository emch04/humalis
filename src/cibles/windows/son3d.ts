/**
 * Le son 3d sous Windows (niveau 5G des jeux, phrases 51 et 52) : `Humalis/Son3D.cs` appelle miniaudio par le paquet
 * NuGet Hexa.NET.MiniAudio (miniaudio déjà compilé pour Windows, licence MIT), comme Jolt passe par JoltPhysicsSharp.
 * La chaîne de chaque voix est celle d'Apple et d'Android (son → passe-bas → séparateur → haut-parleurs et
 * réverbération) ; la réverbération partagée est l'algorithme de verblib (Freeverb), écrit ici en C# comme un nœud
 * miniaudio, puisque le paquet ne contient pas les nœuds « extras ». L'auditeur est la caméra ; gain, Doppler et murs
 * viennent des formules communes.
 */
import { FORMULES_SON_CS } from '../commun/son3d.js';
import { VERSION_MINIAUDIO } from '../commun/son-natif.js';

/** Le paquet NuGet : miniaudio 0.11.25 compilé pour win-x64 et win-arm64. */
export const PAQUET_SON_WINDOWS = { nom: 'Hexa.NET.MiniAudio', version: '1.0.1' } as const;
/** Sa dépendance, épinglée elle aussi : la version que Hexa.NET.MiniAudio 1.0.1 demande. */
export const PAQUET_RUNTIME_SON_WINDOWS = { nom: 'HexaGen.Runtime', version: '1.1.24' } as const;

/** `Humalis/Son3D.cs`. Avec la physique, les murs coupent le son (rayon « murs seuls » de Jolt). */
export function son3dCs(physique: boolean): string {
  const occulte = physique ? 'PhysiqueHumalis.Occulte(a, b)' : 'false';
  return `// Produit par Humalis : le son 3d des scènes (miniaudio ${VERSION_MINIAUDIO}, par Hexa.NET.MiniAudio).
#nullable enable
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Windows;
using Hexa.NET.MiniAudio;

namespace Humalis;

${FORMULES_SON_CS}
/// <summary>
/// La réverbération partagée : l'algorithme de verblib (Freeverb, domaine public), le même que sur Apple et Android.
/// Huit filtres en peigne en parallèle, puis quatre passe-tout en série, pour chaque côté.
/// </summary>
internal sealed unsafe class ReverbeHumalis
{
    private sealed class Peigne
    {
        public readonly float[] Tampon;
        public int Rang;
        public float Memoire, Retour, Amorti1, Amorti2;
        public Peigne(int taille) => Tampon = new float[taille];
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public float Traiter(float entree)
        {
            var sortie = Tampon[Rang];
            Memoire = sortie * Amorti2 + Memoire * Amorti1;
            if (Math.Abs(Memoire) < 1e-30f) Memoire = 0;
            Tampon[Rang] = entree + Memoire * Retour;
            if (++Rang >= Tampon.Length) Rang = 0;
            return sortie;
        }
    }
    private sealed class PasseTout
    {
        public readonly float[] Tampon;
        public int Rang;
        public PasseTout(int taille) => Tampon = new float[taille];
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public float Traiter(float entree)
        {
            var b = Tampon[Rang];
            Tampon[Rang] = entree + b * 0.5f;
            if (++Rang >= Tampon.Length) Rang = 0;
            return -entree + b;
        }
    }

    private static readonly int[] AccordsPeignes = { 1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617 };
    private static readonly int[] AccordsPasseTout = { 556, 441, 341, 225 };
    private const int Ecart = 23;
    private const float Gain = 0.015f;
    private readonly Peigne[] peignesG, peignesD;
    private readonly PasseTout[] passeToutG, passeToutD;
    private readonly int canaux;

    public ReverbeHumalis(int frequence, int canaux)
    {
        this.canaux = canaux;
        int Taille(int accord) => Math.Max(1, (int)(accord * (frequence / 44100.0)));
        peignesG = Array.ConvertAll(AccordsPeignes, a => new Peigne(Taille(a)));
        peignesD = Array.ConvertAll(AccordsPeignes, a => new Peigne(Taille(a + Ecart)));
        passeToutG = Array.ConvertAll(AccordsPasseTout, a => new PasseTout(Taille(a)));
        passeToutD = Array.ConvertAll(AccordsPasseTout, a => new PasseTout(Taille(a + Ecart)));
        Regler(0, 0.5f);
    }

    /// <summary>La taille de la pièce (0 à 1) et l'amorti (0 à 1), comme verblib_set_room_size et verblib_set_damping.</summary>
    public void Regler(float salle, float amorti)
    {
        var retour = salle * 0.28f + 0.7f;
        var a = amorti * 0.8f;
        foreach (var p in peignesG) { p.Retour = retour; p.Amorti1 = a; p.Amorti2 = 1 - a; }
        foreach (var p in peignesD) { p.Retour = retour; p.Amorti1 = a; p.Amorti2 = 1 - a; }
    }

    /// <summary>Seule la part « humide » sort (largeur 1, sec 0), comme le nœud de réverbération d'Apple et d'Android.</summary>
    public void Traiter(float* entree, float* sortie, uint images)
    {
        for (uint i = 0; i < images; i++)
        {
            var e = canaux == 2 ? (entree[2 * i] + entree[2 * i + 1]) * Gain : entree[i] * 2 * Gain;
            float g = 0, d = 0;
            for (var k = 0; k < peignesG.Length; k++) { g += peignesG[k].Traiter(e); if (canaux == 2) d += peignesD[k].Traiter(e); }
            for (var k = 0; k < passeToutG.Length; k++) { g = passeToutG[k].Traiter(g); if (canaux == 2) d = passeToutD[k].Traiter(d); }
            if (canaux == 2) { sortie[2 * i] = g; sortie[2 * i + 1] = d; }
            else sortie[i] = g;
        }
    }
}

/// <summary>Le moteur de miniaudio et ses voix : la même couche que son_humalis.c sur Apple et Android.</summary>
internal static unsafe class MoteurSonHumalis
{
    private const int NombreVoix = 64;
    /// <summary>MA_SOUND_FLAG_DECODE : le son est décodé une fois, en mémoire.</summary>
    private const uint DecoderEnMemoire = 0x00000002;
    /// <summary>MA_NODE_FLAG_CONTINUOUS_PROCESSING : la traîne de la réverbération continue après le silence.</summary>
    private const uint TraitementContinu = 0x00000001;

    private struct Voix
    {
        public bool Occupee, Boucle, Arret;
        public MaSound* Son;
        public MaLpfNode* PasseBas;
        public MaSplitterNode* Separateur;
        public double Coupure;
    }

    private static MaEngine* moteur;
    private static MaNodeBase* noeudReverbe;
    private static MaNodeVtable* tableReverbe;
    private static ReverbeHumalis? reverbe;
    private static bool ouvert, enEchec;
    private static readonly Voix[] voix = new Voix[NombreVoix];
    private static readonly Dictionary<string, (IntPtr Nom, IntPtr Octets)> noms = new();
    private static double humideActuel;
    private static uint canaux, frequence;

    private static float Borne(double v, double a, double b) => (float)(v < a ? a : v > b ? b : v);

    [UnmanagedCallersOnly(CallConvs = new[] { typeof(CallConvCdecl) })]
    private static void TraiterReverbe(void* noeud, float** entrees, uint* nombreEntrees, float** sorties, uint* nombreSorties)
    {
        var r = reverbe;
        if (r is null) { new Span<float>(sorties[0], (int)(*nombreSorties * canaux)).Clear(); return; }
        r.Traiter(entrees[0], sorties[0], *nombreSorties);
    }

    private static bool chargeurBranche;

    /// <summary>Un .exe d'un seul fichier dépose miniaudio.dll dans un dossier que le chargeur de HexaGen ne regarde pas :
    /// on lui passe le chargement de .NET, qui connaît ce dossier. La recherche s'arrête aux dossiers natifs de .NET et à
    /// celui de l'assembly : ni le dossier courant, ni le PATH, ni une DLL homonyme ailleurs (revue de sécurité, zone 11).</summary>
    private static void BrancherChargeur()
    {
        if (chargeurBranche) return;
        chargeurBranche = true;
        HexaGen.Runtime.LibraryLoader.InterceptLibraryLoad += (string nom, out nint poignee) =>
            NativeLibrary.TryLoad(nom, typeof(Son3dHumalis).Assembly, DllImportSearchPath.AssemblyDirectory, out poignee);
    }

    public static bool Ouvrir()
    {
        if (ouvert) return true;
        if (enEchec) return false;
        try
        {
            BrancherChargeur();
            moteur = (MaEngine*)NativeMemory.AllocZeroed((nuint)sizeof(MaEngine));
            var reglages = MiniAudio.EngineConfigInit();
            if (MiniAudio.EngineInit(&reglages, moteur) != MaResult.Success) { NativeMemory.Free(moteur); moteur = null; enEchec = true; return false; }
        }
        catch (Exception e) when (e is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException or TypeInitializationException)
        {
            Debug.WriteLine($"Humalis : miniaudio est introuvable ({e.Message}).");
            enEchec = true;
            return false;
        }
        canaux = MiniAudio.EngineGetChannels(moteur);
        frequence = MiniAudio.EngineGetSampleRate(moteur);
        // La réverbération partagée : seule sa part « humide » sort (chaque voix y envoie ce que l'acoustique demande).
        if (canaux is 1 or 2)
        {
            reverbe = new ReverbeHumalis((int)frequence, (int)canaux);
            tableReverbe = (MaNodeVtable*)NativeMemory.AllocZeroed((nuint)sizeof(MaNodeVtable));
            tableReverbe->OnProcess = (void*)(delegate* unmanaged[Cdecl]<void*, float**, uint*, float**, uint*, void>)&TraiterReverbe;
            tableReverbe->InputBusCount = 1;
            tableReverbe->OutputBusCount = 1;
            tableReverbe->Flags = TraitementContinu;
            noeudReverbe = (MaNodeBase*)NativeMemory.AllocZeroed((nuint)sizeof(MaNodeBase));
            var c = canaux;
            var config = MiniAudio.NodeConfigInit();
            config.Vtable = tableReverbe;
            config.PInputChannels = &c;
            config.POutputChannels = &c;
            if (MiniAudio.NodeInit(MiniAudio.EngineGetNodeGraph(moteur), &config, (MaAllocationCallbacks*)null, noeudReverbe) == MaResult.Success)
            {
                MiniAudio.NodeAttachOutputBus(noeudReverbe, 0, MiniAudio.EngineGetEndpoint(moteur), 0);
            }
            else
            {
                NativeMemory.Free(noeudReverbe);
                noeudReverbe = null;
            }
        }
        // Le haut du monde est +y, comme les scènes 3d de Humalis.
        MiniAudio.EngineListenerSetWorldUp(moteur, 0, 0, 1, 0);
        ouvert = true;
        return true;
    }

    public static void Pause(bool enPause)
    {
        if (!ouvert) return;
        if (enPause) MiniAudio.EngineStop(moteur);
        else MiniAudio.EngineStart(moteur);
    }

    public static bool Connu(string nom) => ouvert && noms.ContainsKey(nom);

    /// <summary>Un fichier son (.wav ou .mp3) donné en octets, copiés, sous un nom.</summary>
    public static bool Donnees(string nom, byte[] octets)
    {
        if (!ouvert || octets.Length == 0) return false;
        if (noms.ContainsKey(nom)) return true;
        var copie = (IntPtr)NativeMemory.Alloc((nuint)octets.Length);
        Marshal.Copy(octets, 0, copie, octets.Length);
        var nomC = Marshal.StringToCoTaskMemUTF8(nom);
        if (MiniAudio.ResourceManagerRegisterEncodedData(MiniAudio.EngineGetResourceManager(moteur), (byte*)nomC, (void*)copie, (nuint)octets.Length) != MaResult.Success)
        {
            NativeMemory.Free((void*)copie);
            Marshal.FreeCoTaskMem(nomC);
            return false;
        }
        noms[nom] = (nomC, copie);
        return true;
    }

    public static void Ecouteur(double x, double y, double z, double ax, double ay, double az)
    {
        if (!ouvert) return;
        MiniAudio.EngineListenerSetPosition(moteur, 0, (float)x, (float)y, (float)z);
        if (Math.Abs(ax) + Math.Abs(ay) + Math.Abs(az) > 1e-9) MiniAudio.EngineListenerSetDirection(moteur, 0, (float)ax, (float)ay, (float)az);
    }

    private static void Liberer(ref Voix v)
    {
        if (!v.Occupee) return;
        MiniAudio.SoundUninit(v.Son);
        MiniAudio.LpfNodeUninit(v.PasseBas, (MaAllocationCallbacks*)null);
        MiniAudio.SplitterNodeUninit(v.Separateur, (MaAllocationCallbacks*)null);
        NativeMemory.Free(v.Son);
        NativeMemory.Free(v.PasseBas);
        NativeMemory.Free(v.Separateur);
        v = default;
    }

    /// <summary>Libère les voix qui se sont tues (un son ponctuel fini, une source éteinte après son fondu).</summary>
    private static void Nettoyer()
    {
        for (var i = 0; i < NombreVoix; i++)
            if (voix[i].Occupee && (voix[i].Arret || !voix[i].Boucle) && MiniAudio.SoundIsPlaying(voix[i].Son) == 0) Liberer(ref voix[i]);
    }

    /// <summary>Une voix neuve : le son, son passe-bas, son séparateur (haut-parleurs + réverbération). -1 si rien n'est libre.</summary>
    private static int NouvelleVoix(string nom, bool boucle)
    {
        Nettoyer();
        var i = Array.FindIndex(voix, v => !v.Occupee);
        if (i < 0 || !noms.TryGetValue(nom, out var connu)) return -1;
        var graphe = MiniAudio.EngineGetNodeGraph(moteur);
        var v = new Voix
        {
            Son = (MaSound*)NativeMemory.AllocZeroed((nuint)sizeof(MaSound)),
            PasseBas = (MaLpfNode*)NativeMemory.AllocZeroed((nuint)sizeof(MaLpfNode)),
            Separateur = (MaSplitterNode*)NativeMemory.AllocZeroed((nuint)sizeof(MaSplitterNode)),
        };
        var cl = MiniAudio.LpfNodeConfigInit(canaux, frequence, FormulesSonHumalis.CoupureLibre, 2);
        var cs = MiniAudio.SplitterNodeConfigInit(canaux);
        var lpf = MiniAudio.LpfNodeInit(graphe, &cl, (MaAllocationCallbacks*)null, v.PasseBas) == MaResult.Success;
        var sep = lpf && MiniAudio.SplitterNodeInit(graphe, &cs, (MaAllocationCallbacks*)null, v.Separateur) == MaResult.Success;
        var son = sep && MiniAudio.SoundInitFromFile(moteur, (byte*)connu.Nom, DecoderEnMemoire, (MaSound*)null, (MaFence*)null, v.Son) == MaResult.Success;
        if (!son)
        {
            if (sep) MiniAudio.SplitterNodeUninit(v.Separateur, (MaAllocationCallbacks*)null);
            if (lpf) MiniAudio.LpfNodeUninit(v.PasseBas, (MaAllocationCallbacks*)null);
            NativeMemory.Free(v.Son); NativeMemory.Free(v.PasseBas); NativeMemory.Free(v.Separateur);
            return -1;
        }
        // miniaudio place le son (direction) ; la baisse avec la distance et le Doppler viennent des formules communes.
        MiniAudio.SoundSetSpatializationEnabled(v.Son, 1);
        MiniAudio.SoundSetPositioning(v.Son, MaPositioning.Absolute);
        MiniAudio.SoundSetAttenuationModel(v.Son, MaAttenuationModel.None);
        MiniAudio.SoundSetDopplerFactor(v.Son, 0);
        MiniAudio.SoundSetLooping(v.Son, boucle ? 1u : 0u);
        MiniAudio.NodeAttachOutputBus(v.Son, 0, v.PasseBas, 0);
        MiniAudio.NodeAttachOutputBus(v.PasseBas, 0, v.Separateur, 0);
        MiniAudio.NodeAttachOutputBus(v.Separateur, 0, MiniAudio.EngineGetEndpoint(moteur), 0);
        if (noeudReverbe != null) MiniAudio.NodeAttachOutputBus(v.Separateur, 1, noeudReverbe, 0);
        MiniAudio.NodeSetOutputBusVolume(v.Separateur, 1, (float)humideActuel);
        v.Occupee = true;
        v.Boucle = boucle;
        v.Coupure = FormulesSonHumalis.CoupureLibre;
        voix[i] = v;
        return i;
    }

    private static void ReglerCoupure(ref Voix v, double coupure)
    {
        double voulu = Borne(coupure, 200, frequence * 0.45);
        if (Math.Abs(voulu - v.Coupure) < v.Coupure * 0.02) return;
        var c = MiniAudio.LpfConfigInit(MaFormat.F32, canaux, frequence, voulu, 2);
        if (MiniAudio.LpfNodeReinit(&c, v.PasseBas) == MaResult.Success) v.Coupure = voulu;
    }

    /// <summary>Une source qui joue en boucle : son numéro, ou -1. Un fondu d'entrée de 50 ms évite le claquement.</summary>
    public static int Source(string nom)
    {
        if (!ouvert) return -1;
        var i = NouvelleVoix(nom, true);
        if (i < 0) return -1;
        MiniAudio.SoundSetVolume(voix[i].Son, 0);
        MiniAudio.SoundSetFadeInMilliseconds(voix[i].Son, 0, 1, 50);
        MiniAudio.SoundStart(voix[i].Son);
        return i;
    }

    public static void Regler(int source, double x, double y, double z, double gain, double hauteur, double coupure)
    {
        if (!ouvert || source < 0 || source >= NombreVoix || !voix[source].Occupee || voix[source].Arret) return;
        var s = voix[source].Son;
        MiniAudio.SoundSetPosition(s, (float)x, (float)y, (float)z);
        MiniAudio.SoundSetVolume(s, Borne(gain, 0, 1));
        MiniAudio.SoundSetPitch(s, Borne(hauteur, 0.5, 2));
        ReglerCoupure(ref voix[source], coupure);
    }

    public static void Arreter(int source, double fondu)
    {
        if (!ouvert || source < 0 || source >= NombreVoix || !voix[source].Occupee || voix[source].Arret) return;
        voix[source].Arret = true;
        MiniAudio.SoundStopWithFadeInMilliseconds(voix[source].Son, (ulong)(Borne(fondu, 0, 10) * 1000));
    }

    public static void Ponctuel(string nom, double x, double y, double z, double gain, double coupure)
    {
        if (!ouvert) return;
        var i = NouvelleVoix(nom, false);
        if (i < 0) return;
        MiniAudio.SoundSetPosition(voix[i].Son, (float)x, (float)y, (float)z);
        MiniAudio.SoundSetVolume(voix[i].Son, Borne(gain, 0, 1));
        ReglerCoupure(ref voix[i], coupure);
        MiniAudio.SoundStart(voix[i].Son);
    }

    /// <summary>L'acoustique du lieu : la durée de la traîne (en secondes) et la part du son qui y passe (0 à 0,7).</summary>
    public static void Acoustique(double duree, double humide)
    {
        if (!ouvert) return;
        humideActuel = Borne(humide, 0, 1);
        // Freeverb : la taille de la pièce règle la longueur de la traîne (0,5 s à 6 s environ).
        reverbe?.Regler(Borne((duree - 0.4) / 5.6, 0, 1), 0.5f);
        for (var i = 0; i < NombreVoix; i++) if (voix[i].Occupee) MiniAudio.NodeSetOutputBusVolume(voix[i].Separateur, 1, (float)humideActuel);
    }
}

/// <summary>Le son des scènes 3d : l'auditeur suit la caméra, chaque « son "…" … en boucle » est une source placée.</summary>
public static class Son3dHumalis
{
    private sealed class Source
    {
        public int Numero;
        public double[] Place = new double[3];
        public double[] Vitesse = new double[3];
        public double Occlusion, Derriere, ProchainRayon;
    }
    private static bool? ouvert;
    private static readonly Dictionary<string, Source> sources = new();
    private static object? scene;
    private static double[]? oeil;
    private static double[] vitesseOeil = new double[3];
    private static readonly Stopwatch horloge = Stopwatch.StartNew();
    private static double dernier = -1;
    private static bool murs;
    private static double duree, humide, humideEnvoye = -1;

    /// <summary>Branché au lancement de l'application.</summary>
    public static void Installer()
    {
        Camera3dHumalis.SonPas = Pas;
        Camera3dHumalis.SonFin = Fin;
        JeuHumalis.SonSpatial = Ponctuel;
    }

    private static bool Ouvrir()
    {
        if (ouvert is bool deja) return deja;
        var ok = MoteurSonHumalis.Ouvrir();
        ouvert = ok;
        if (!ok) { Debug.WriteLine("Humalis : le son 3d n'a pas pu s'ouvrir ; les sons des scènes 3d restent muets."); return false; }
        // La fenêtre réduite : le son s'arrête, et reprend quand elle revient.
        if (Application.Current?.MainWindow is Window fenetre)
            fenetre.StateChanged += (_, _) => MoteurSonHumalis.Pause(fenetre.WindowState == WindowState.Minimized);
        return true;
    }

    /// <summary>Les octets d'un son de l'application (dans ses ressources), donnés une fois à miniaudio.</summary>
    private static bool Charger(string nom)
    {
        if (MoteurSonHumalis.Connu(nom)) return true;
        try
        {
            var ressource = Application.GetResourceStream(new Uri("pack://application:,,,/Ressources/" + nom.TrimStart('.', '/').Replace('\\\\', '/')));
            if (ressource is null) { Debug.WriteLine($"Humalis : le son « {nom} » est introuvable dans l'application."); return false; }
            using var lecture = new System.IO.MemoryStream();
            ressource.Stream.CopyTo(lecture);
            return MoteurSonHumalis.Donnees(nom, lecture.ToArray());
        }
        catch (Exception e) when (e is System.IO.IOException or UriFormatException)
        {
            Debug.WriteLine($"Humalis : le son « {nom} » est introuvable dans l'application.");
            return false;
        }
    }

    private static bool Occulte(double[] a, double[] b) => ${occulte};
    private static double Distance(double[] a, double[] b) => Math.Sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]));

    /// <summary>Chaque image d'une scène 3d : la caméra, les sources lues, l'acoustique.</summary>
    private static void Pas(object id, List<Forme3dJeu> liste, double[] o, double[] cible)
    {
        // Une seule scène 3d s'entend à la fois : la première qui joue, jusqu'à ce qu'elle parte.
        if (scene is not null && !ReferenceEquals(scene, id)) return;
        if (scene is null && !liste.Exists(f => f.Genre is "son" or "acoustique")) return;
        if (!Ouvrir()) return;
        scene = id;
        var maintenant = horloge.Elapsed.TotalSeconds;
        var dt = dernier < 0 ? 1.0 / 60 : Math.Min(0.25, Math.Max(1.0 / 240, maintenant - dernier));
        dernier = maintenant;
        if (oeil is double[] ancien) for (var k = 0; k < 3; k++) vitesseOeil[k] += ((o[k] - ancien[k]) / dt - vitesseOeil[k]) * FormulesSonHumalis.LissageVitesse;
        oeil = (double[])o.Clone();
        MoteurSonHumalis.Ecouteur(o[0], o[1], o[2], cible[0] - o[0], cible[1] - o[1], cible[2] - o[2]);

        // L'acoustique du lieu : la traîne change aussitôt, sa force glisse en une seconde.
        var acoustique = liste.Find(f => f.Genre == "acoustique");
        murs = acoustique?.Murs ?? false;
        var reglages = acoustique is not null ? FormulesSonHumalis.ReglagesAcoustique(acoustique.Ambiance ?? "exterieur", acoustique.Reverberation) : (Duree: duree, Humide: 0.0);
        duree = reglages.Duree;
        humide += (reglages.Humide - humide) * (1 - Math.Exp(-dt * 3 / FormulesSonHumalis.TransitionAcoustique));
        if (Math.Abs(humide - humideEnvoye) > 0.001)
        {
            MoteurSonHumalis.Acoustique(duree, humide);
            humideEnvoye = humide;
        }

        var vus = new HashSet<string>();
        var rangs = new Dictionary<string, int>();
        foreach (var f in liste)
        {
            if (f.Genre != "son" || f.Son is not string nom) continue;
            var base0 = $"{f.K}|{nom}";
            var rang = rangs.TryGetValue(base0, out var r) ? r : 0;
            rangs[base0] = rang + 1;
            var cle = $"{base0}#{rang}";
            var p = f.Suivi is not null && Boite3d.De(f.Suivi) is Boite3d b ? b.C : new[] { f.X, f.Y, f.Z };
            if (sources.TryGetValue(cle, out var s))
            {
                for (var k = 0; k < 3; k++) s.Vitesse[k] += ((p[k] - s.Place[k]) / dt - s.Vitesse[k]) * FormulesSonHumalis.LissageVitesse;
                s.Place = p;
            }
            else
            {
                if (!Charger(nom)) continue;
                var numero = MoteurSonHumalis.Source(nom);
                if (numero < 0) continue;
                s = new Source { Numero = numero, Place = p };
                sources[cle] = s;
            }
            vus.Add(cle);
            var portee = f.Portee > 0 ? f.Portee : FormulesSonHumalis.PorteeDefaut;
            var d = Distance(p, o);
            // Les murs : un rayon caméra → source dix fois par seconde, et un glissement de 0,15 s.
            if (murs && d < portee)
            {
                s.ProchainRayon -= dt;
                if (s.ProchainRayon <= 0) { s.ProchainRayon = 0.1; s.Derriere = Occulte(o, p) ? 1 : 0; }
            }
            else s.Derriere = 0;
            s.Occlusion += (s.Derriere - s.Occlusion) * Math.Min(1, dt / FormulesSonHumalis.LissageOcclusion);
            var gain = FormulesSonHumalis.GainDistance(d, portee) * Math.Max(0, Math.Min(1, f.Volume)) * (1 - (1 - FormulesSonHumalis.GainOcclusion) * s.Occlusion);
            var coupure = FormulesSonHumalis.CoupureLibre * Math.Pow(FormulesSonHumalis.CoupureOcclusion / FormulesSonHumalis.CoupureLibre, s.Occlusion);
            var hauteur = FormulesSonHumalis.HauteurDoppler(p, s.Vitesse, o, vitesseOeil);
            MoteurSonHumalis.Regler(s.Numero, p[0], p[1], p[2], gain, hauteur, coupure);
        }
        // Une ligne disparue (un « si ») : un fondu de 50 ms, sans claquement.
        foreach (var cle in new List<string>(sources.Keys))
        {
            if (vus.Contains(cle)) continue;
            MoteurSonHumalis.Arreter(sources[cle].Numero, FormulesSonHumalis.FonduArret);
            sources.Remove(cle);
        }
    }

    /// <summary>La scène part : ses sons s'éteignent en fondu, la réverbération aussi.</summary>
    private static void Fin(object id)
    {
        if (!ReferenceEquals(scene, id)) return;
        foreach (var s in sources.Values) MoteurSonHumalis.Arreter(s.Numero, FormulesSonHumalis.FonduArret);
        sources.Clear();
        scene = null;
        oeil = null;
        dernier = -1;
        vitesseOeil = new double[3];
        humide = 0;
        humideEnvoye = 0;
        MoteurSonHumalis.Acoustique(duree, 0);
    }

    /// <summary>« jouer le son "choc.wav" depuis caisse » dans une scène 3d : placé dans l'espace, une fois.</summary>
    private static bool Ponctuel(string source, double volume, object depuis)
    {
        if (oeil is not double[] o || source.StartsWith("https://") || source.StartsWith("http://")) return false;
        if (Boite3d.De(depuis) is not Boite3d b || !Ouvrir() || !Charger(source)) return false;
        var p = b.C;
        var derriere = murs && Occulte(o, p);
        var gain = FormulesSonHumalis.GainPonctuel(Distance(p, o)) * Math.Max(0, Math.Min(1, volume)) * (derriere ? FormulesSonHumalis.GainOcclusion : 1);
        MoteurSonHumalis.Ponctuel(source, p[0], p[1], p[2], gain, derriere ? FormulesSonHumalis.CoupureOcclusion : FormulesSonHumalis.CoupureLibre);
        return true;
    }
}
`;
}
