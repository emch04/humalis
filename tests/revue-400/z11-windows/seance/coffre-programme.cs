// Revue 4.0.0, zone 11, partie 4 : le coffre DPAPI sous Windows.
// Ce programme contient la classe Coffre EXACTE du code produit (Coffre.cs, recopiée de Systeme.cs par
// preparer-seance.ts) et la met à l'épreuve :
//   Z11Coffre.exe essai                         les essais de la personne connectée
//   Z11Coffre.exe preparer-systeme <dossier>     écrit une valeur et le script que lance la tâche SYSTEM
//   Z11Coffre.exe lire-fichier <fichier> <identifiant> <cle> <journal>   (lancé par SYSTEM)
//   Z11Coffre.exe application                    relit le secret écrit par Z11Dll.exe (partie 1, après)
using System;
using System.IO;
using System.Security.Principal;
using System.Text;
using Humalis;

namespace Humalis
{
    public static class Configuration { public static string Identifiant = "humalis.z11-coffre"; }

    public static class Memoire
    {
        internal static string Dossier
        {
            get
            {
                var dossier = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Configuration.Identifiant);
                Directory.CreateDirectory(dossier);
                return dossier;
            }
        }
    }
}

internal static class Programme
{
    private static int echecs;

    private static string Chemin(string identifiant, string cle)
    {
        Configuration.Identifiant = identifiant;
        var nom = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(cle)));
        var dossier = Path.Combine(Memoire.Dossier, "coffre");
        Directory.CreateDirectory(dossier);
        return Path.Combine(dossier, nom + ".bin");
    }

    private static string? Lire(string identifiant, string cle)
    {
        Configuration.Identifiant = identifiant;
        return Coffre.Lire(cle);
    }

    private static void Verifier(string quoi, string attendu, string obtenu)
    {
        var bon = attendu == obtenu;
        if (!bon) echecs++;
        Console.WriteLine($"{(bon ? "OK   " : "ECHEC")} {quoi} : attendu {attendu}, obtenu {obtenu}");
    }

    private static string Etat(string? valeur, string attendue) => valeur is null ? "ILLISIBLE" : valeur == attendue ? "LU" : "AUTRE VALEUR (" + valeur + ")";

    private static int Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;
        var commande = args.Length > 0 ? args[0] : "essai";
        switch (commande)
        {
            case "essai": return Essai();
            case "preparer-systeme": return PreparerSysteme(args[1]);
            case "lire-fichier": return LireFichier(args[1], args[2], args[3], args[4]);
            case "application":
                {
                    var v = Lire("humalis.z11-dll", "accueil.secret");
                    Verifier("le secret que Z11Dll.exe a écrit (partie 1, après), relu par la même classe Coffre", "LU", Etat(v, "\"z11-secret\""));
                    return echecs == 0 ? 0 : 1;
                }
            default:
                Console.WriteLine("Commandes : essai, preparer-systeme <dossier>, lire-fichier <fichier> <identifiant> <cle> <journal>, application");
                return 2;
        }
    }

    private static int Essai()
    {
        Console.WriteLine($"Compte : {WindowsIdentity.GetCurrent().Name}");
        const string A = "humalis.z11-coffre", B = "humalis.z11-autre-application", K = "essai.cle", K2 = "autre.cle", V = "valeur-z11";
        foreach (var id in new[] { A, B }) { Configuration.Identifiant = id; try { Directory.Delete(Path.Combine(Memoire.Dossier, "coffre"), true); } catch (Exception) { } }

        Configuration.Identifiant = A;
        Coffre.Ecrire(K, V);
        var fichier = Chemin(A, K);
        Verifier("1. écrit puis relu par la même application et la même clé", "LU", Etat(Lire(A, K), V));

        var octets = File.ReadAllBytes(fichier);
        // Le blob DPAPI : version (4), fournisseur (16), version de la clé maîtresse (4), clé maîtresse (16), drapeaux (4).
        var cleMaitresse = new Guid(octets.AsSpan(24, 16));
        var drapeaux = BitConverter.ToUInt32(octets, 40);
        Verifier("2. portée : la personne, pas l'ordinateur (CRYPTPROTECT_LOCAL_MACHINE absent)", "0", ((drapeaux & 0x4) != 0 ? 1 : 0).ToString());
        var sid = WindowsIdentity.GetCurrent().User!.Value;
        var protect = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Microsoft", "Protect", sid, cleMaitresse.ToString());
        Verifier("3. la clé maîtresse du blob est celle du profil de la personne (%APPDATA%\\Microsoft\\Protect\\<SID>)", "PRESENTE", File.Exists(protect) ? "PRESENTE" : "ABSENTE (" + protect + ")");

        Verifier("4. une autre application de la même personne (CryptUnprotectData sans l'entropie)", "ILLISIBLE", Coffre.Transformer(octets, false) is null ? "ILLISIBLE" : "LU");

        File.Copy(fichier, Chemin(A, K2), true);
        Verifier("5. le fichier recopié sous une autre clé de la même application", "ILLISIBLE", Etat(Lire(A, K2), V));

        File.Copy(fichier, Chemin(B, K), true);
        Verifier("6. le fichier recopié dans une autre application, même clé", "ILLISIBLE", Etat(Lire(B, K), V));

        var altere = (byte[])octets.Clone();
        altere[altere.Length - 30] ^= 0x01;
        File.WriteAllBytes(fichier, altere);
        Verifier("7. un octet changé dans le fichier", "ILLISIBLE", Etat(Lire(A, K), V));

        // Un coffre écrit avant la zone 11 (sans entropie) : relu une fois, puis réécrit lié.
        Configuration.Identifiant = A;
        File.WriteAllBytes(fichier, Coffre.Transformer(Encoding.UTF8.GetBytes(V), true)!);
        Verifier("8. un coffre d'avant la zone 11 se relit", "LU", Etat(Lire(A, K), V));
        Verifier("9. puis il est réécrit lié (illisible sans l'entropie)", "ILLISIBLE", Coffre.Transformer(File.ReadAllBytes(fichier), false) is null ? "ILLISIBLE" : "LU");
        Verifier("10. et toujours lisible par l'application", "LU", Etat(Lire(A, K), V));

        Console.WriteLine();
        Console.WriteLine(echecs == 0 ? "RESULTAT : COFFRE CONFORME (10 essais)" : $"RESULTAT : {echecs} ECHEC(S)");
        return echecs == 0 ? 0 : 1;
    }

    /// <summary>Écrit une valeur dans le coffre de la personne et le script que la tâche planifiée lancera en SYSTEM.</summary>
    private static int PreparerSysteme(string dossier)
    {
        const string A = "humalis.z11-coffre", K = "systeme.cle";
        Configuration.Identifiant = A;
        Coffre.Ecrire(K, "valeur-de-la-personne");
        var fichier = Chemin(A, K);
        var journal = Path.Combine(dossier, "coffre-systeme.txt");
        File.Delete(journal);
        var exe = Environment.ProcessPath!;
        File.WriteAllText(Path.Combine(dossier, "coffre-systeme.cmd"), $"@echo off\r\n\"{exe}\" lire-fichier \"{fichier}\" {A} {K} \"{journal}\"\r\n");
        Console.WriteLine($"Valeur écrite par {WindowsIdentity.GetCurrent().Name} : {fichier}");
        Console.WriteLine(Lire(A, K) == "valeur-de-la-personne" ? "Relue par la personne : LU" : "Relue par la personne : ILLISIBLE (anormal)");
        return 0;
    }

    /// <summary>Lancé par la tâche SYSTEM : essaie de relire le fichier de la personne, avec et sans l'entropie.</summary>
    private static int LireFichier(string fichier, string identifiant, string cle, string journal)
    {
        string texte;
        try
        {
            Configuration.Identifiant = identifiant;
            var octets = File.ReadAllBytes(fichier);
            var avec = Coffre.Transformer(octets, false, Coffre.Entropie(cle));
            var sans = Coffre.Transformer(octets, false);
            texte = $"Compte : {WindowsIdentity.GetCurrent().Name}\r\nAvec l'entropie : {(avec is null ? "ILLISIBLE" : "LU")}\r\nSans l'entropie : {(sans is null ? "ILLISIBLE" : "LU")}\r\n"
                + (avec is null && sans is null ? "RESULTAT : UN AUTRE COMPTE NE RELIT PAS LE COFFRE\r\n" : "RESULTAT : DEFAUT, UN AUTRE COMPTE A RELU LE COFFRE\r\n");
        }
        catch (Exception e)
        {
            texte = $"Compte : {WindowsIdentity.GetCurrent().Name}\r\nErreur : {e.GetType().Name} : {e.Message}\r\n";
        }
        File.WriteAllText(journal, texte);
        return 0;
    }
}
