/** Capture des exceptions WPF et .NET, écrite seulement quand la forme est présente. */
import { CHEMIN_RELAIS_ERREURS, FILE_ENVOIS_MAX, LIMITES_RAPPORT, MASQUES, ecrireValeur, envoisCible, type CaptureClient, type EcritureCapture } from '../capture-erreurs.js';
import { chaineCs } from './noms.js';

const ECRITURE: EcritureCapture = {
  erreur: (champ) => `rapport.${champ}`,
  fixe: (valeur) => (typeof valeur === 'string' ? chaineCs(valeur) : String(valeur)),
  identifiant: 'Guid.NewGuid().ToString()',
  maintenant: 'Instant()',
  acces: (objet, champ) => `Champ(${objet}, ${chaineCs(champ)})`,
  fiche: (champs) => `new Dictionary<string, object?> { ${champs.map(([nom, valeur]) => `[${chaineCs(nom)}] = ${valeur}`).join(', ')} }`,
  liste: (elements) => `new List<object?> { ${elements.join(', ')} }`,
  transformer: (liste, element, corps) => `Transformer(${liste}, ${element} => ${corps})`,
  inverse: (liste) => `Inverse(${liste})`,
};

/** Les fonctions de valeurs que ce code appelle, et seulement elles. */
function outils(code: string): string {
  return [
    ['Champ(', '    private static object? Champ(object? fiche, string nom) => fiche is Dictionary<string, object?> f && f.TryGetValue(nom, out var valeur) ? valeur : "";'],
    ['Transformer(', '    private static object? Transformer(object? liste, Func<object?, object?> valeur) => (liste as List<object?> ?? new()).Select(valeur).ToList();'],
    ['Inverse(', '    private static object? Inverse(object? liste) => Enumerable.Reverse(liste as List<object?> ?? new()).ToList();'],
    ['Borner(', `    /** Le rapport au serveur tient dans ses 16 ko : les appels les plus anciens partent d'abord, puis la fin des textes. */
    private static string Borner(Dictionary<string, object?> rapport)
    {
        if (rapport.TryGetValue("appels", out var recus)) rapport["appels"] = new List<object?>(recus as List<object?> ?? new());
        var texte = JsonSerializer.Serialize(rapport);
        while (Encoding.UTF8.GetByteCount(texte) > ${LIMITES_RAPPORT.relais})
        {
            if (rapport.TryGetValue("appels", out var gardes) && gardes is List<object?> { Count: > 0 } appels) appels.RemoveAt(appels.Count - 1);
            else
            {
                string pile = rapport["pile"] as string ?? "", message = rapport["message"] as string ?? "";
                var coupe = pile.Length >= message.Length ? pile : message;
                if (coupe.Length < 100) break;
                rapport[pile.Length >= message.Length ? "pile" : "message"] = coupe[..(coupe.Length / 2)];
            }
            texte = JsonSerializer.Serialize(rapport);
        }
        return texte;
    }`],
  ].filter(([nom]) => code.includes(nom!)).map(([, fonction]) => `${fonction}\n\n`).join('');
}

/** Un rapport qui porte un secret part vers le serveur Humalis (Configuration.Serveur), qui ajoute la clé. */
export function captureErreursCs(capture: CaptureClient, version = '1.0.0'): string {
  const calculs = capture.calculs.map((c) => `            object? ${c.code} = ${ecrireValeur(c.valeur, ECRITURE)};\n`).join('');
  const envois = envoisCible(capture, chaineCs, `Configuration.Serveur.TrimEnd('/') + ${chaineCs(CHEMIN_RELAIS_ERREURS)}`).map((r) => `            try {
                using var corps = new StringContent(${r.auRelais ? 'Borner(' : 'JsonSerializer.Serialize('}${ecrireValeur(r.corps, ECRITURE)}), Encoding.UTF8, "application/json");
                using var demande = new HttpRequestMessage(HttpMethod.Post, ${r.adresse}) { Content = corps };
${r.entetes.map(([n, v]) => `                demande.Headers.TryAddWithoutValidation(${chaineCs(n)}, ${chaineCs(v)});\n`).join('')}                _ = Client.SendAsync(demande).GetAwaiter().GetResult();
            } catch { /* L'envoi ne doit pas déclencher une nouvelle exception. */ }`).join('\n');
  return `// Produit par Humalis : capture des exceptions de Windows, sans lire les formulaires.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;

namespace Humalis;

public static class CaptureErreurs
{
    private static readonly HttpClient Client = new() { Timeout = TimeSpan.FromSeconds(3) };
    private static readonly object Verrou = new();
    private static readonly Dictionary<string, List<DateTime>> Passages = new();
    /** La file des envois, hors du fil de la fenêtre : un service lent ne la fige pas, et une erreur qui arrive pendant un envoi attend son tour. */
    private static Task derniere = Task.CompletedTask;
    private static int enAttente;

    private static string Couper(string texte, int max)
    {
        if (texte.Length <= max) return texte;
        var fin = max > 0 && char.IsHighSurrogate(texte[max - 1]) ? max - 1 : max;
        return texte[..fin];
    }

    /** Masque les secrets, les paramètres d'adresse et le nom du dossier personnel. */
    private static string Nettoyer(string? texte, int longueur = ${LIMITES_RAPPORT.texte})
    {
        var resultat = Regex.Replace(texte ?? "", "[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f\\u202a-\\u202e\\u2066-\\u2069]", "");
        resultat = Couper(resultat, ${LIMITES_RAPPORT.texte});
${MASQUES.map(([motif, remplacement, casse]) => `        resultat = Regex.Replace(resultat, ${chaineCs(motif)}, ${chaineCs(remplacement)}${casse ? ', RegexOptions.IgnoreCase' : ''});\n`).join('')}        return Couper(resultat, longueur);
    }

    /** « 2026-01-31T08:15:00.000Z ». */
    private static string Instant() => DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    /** La pile en liste, le plus récent d'abord : celle de l'exception interne quand c'est elle qui vient d'une ligne Humalis. */
    private static List<object?> AppelsDe(Exception exception)
    {
        static bool Humalis(StackFrame cadre) => cadre.GetFileName()?.EndsWith(".humalis", StringComparison.OrdinalIgnoreCase) == true;
        var piles = new List<StackFrame[]>();
        for (Exception? e = exception; e is not null && piles.Count < 10; e = e.InnerException) piles.Add(new StackTrace(e, true).GetFrames() ?? Array.Empty<StackFrame>());
        var cadres = piles.FirstOrDefault(p => p.Any(Humalis)) ?? piles.FirstOrDefault(p => p.Length > 0) ?? Array.Empty<StackFrame>();
        return cadres.Take(${LIMITES_RAPPORT.appels}).Select(cadre =>
        {
            var methode = cadre.GetMethod();
            var classe = methode?.DeclaringType;
            // Une méthode « async » est une classe « <Charger>d__5 » dont la méthode est « MoveNext ».
            var asynchrone = methode?.Name == "MoveNext" ? Regex.Match(classe?.Name ?? "", "^<([^>]+)>") : Match.Empty;
            var nom = asynchrone.Success ? $"{classe?.DeclaringType?.Name}.{asynchrone.Groups[1].Value}" : $"{classe?.Name}.{methode?.Name}";
            var chemin = cadre.GetFileName();
            return (object?)new Dictionary<string, object?>
            {
                ["fichier"] = Nettoyer(Humalis(cadre) ? HumalisLignes.NomDe(chemin!) : chemin ?? classe?.Assembly.GetName().Name, ${LIMITES_RAPPORT.fichier}),
                ["fonction"] = Nettoyer(nom.Trim('.'), ${LIMITES_RAPPORT.fonction}),
                ["ligne"] = Math.Max(0, cadre.GetFileLineNumber()),
                ["du_projet"] = Humalis(cadre),
            };
        }).ToList();
    }

${outils(calculs + envois)}    public static void Installer(Application application)
    {
        application.DispatcherUnhandledException += (_, evenement) => Signaler(evenement.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, evenement) => { Signaler(evenement.ExceptionObject as Exception); Vider(); };
        AppDomain.CurrentDomain.ProcessExit += (_, _) => Vider();
        TaskScheduler.UnobservedTaskException += (_, evenement) => { Signaler(evenement.Exception); evenement.SetObserved(); };
        HumalisLignes.ErreurRattrapee += Signaler;
    }

    private static void Signaler(Exception? exception)
    {
        if (exception is null) return;
        var rapport = new Rapport(Nettoyer(exception.Message), Nettoyer(exception.GetType().Name, ${LIMITES_RAPPORT.type}), Nettoyer(HumalisLignes.Pile(exception)), AppelsDe(exception), HumalisLignes.Ligne(exception), Nettoyer(Routeur.Page?.GetType().Name ?? ""), ${chaineCs(version)}, Instant(), "bureau");
        var cle = rapport.message + "|" + rapport.pile.Split('\\n')[0];
        lock (Verrou) {
            var maintenant = DateTime.UtcNow;
            if (!Passages.TryGetValue(cle, out var dates)) Passages[cle] = dates = new();
            dates.RemoveAll(date => maintenant - date >= TimeSpan.FromMinutes(1));
            if (dates.Count >= 3 || enAttente >= ${FILE_ENVOIS_MAX}) return;
            dates.Add(maintenant);
            if (Passages.Count > 500) {
                foreach (var k in Passages.Where(p => p.Value.All(d => maintenant - d >= TimeSpan.FromMinutes(1))).Select(p => p.Key).ToList()) Passages.Remove(k);
                if (Passages.Count > 500) Passages.Remove(Passages.Keys.First());
            }
            enAttente++;
            derniere = derniere.ContinueWith(_ => Envoyer(rapport), CancellationToken.None, TaskContinuationOptions.None, TaskScheduler.Default);
        }
    }

    /** L'application s'arrête : ce qui attend a quatre secondes pour partir. */
    private static void Vider()
    {
        Task attendue;
        lock (Verrou) attendue = derniere;
        try { attendue.Wait(TimeSpan.FromSeconds(4)); } catch { }
    }

    private static void Envoyer(Rapport rapport)
    {
        try {
${calculs}${envois}
        }
        catch { /* Un échec d'envoi ne devient pas une nouvelle erreur. */ }
        finally { lock (Verrou) enAttente--; }
    }

    private sealed record Rapport(string message, string type, string pile, List<object?> appels, string ligne, string page, string version, string date, string plateforme);
}
`;
}
