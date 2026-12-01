/**
 * « journal "…" avec … » : un événement d'exploitation, écrit aussi en production
 * (contrairement à « noter »). Quatre niveaux, du plus fin au plus grave : detail,
 * information, avertissement, erreur.
 *
 * - Seuil : la variable HUMALIS_JOURNAL l'emporte, puis « journal a partir de … »,
 *   sinon information en production (NODE_ENV=production) et detail ailleurs.
 * - Format : une ligne lisible (« 2026-12-01T22:14:03.120Z AVERTISSEMENT Stock bas ;
 *   stock = 3 [boutique.humalis:12] »), ou une ligne JSON avec « journal en json ».
 * - Les secrets ne s'écrivent jamais : un libellé ou un champ qui nomme un mot de
 *   passe, un secret, un jeton, une clé (ou leurs noms anglais) vaut « «masqué» ».
 * - Information et détail vont sur la sortie standard ; avertissement et erreur sur
 *   la sortie d'erreur.
 *
 * Le serveur écrit sa ligne lisible par createLogger de @astratra/core ; le
 * programme, la cible C et les applications écrivent la leur eux-mêmes.
 */
import type { NiveauJournal } from '../../parser/ast.js';


/** Le motif des noms secrets, sur un nom sans accent ni majuscule (le même dans toutes les cibles). */
export const MOTIF_SECRET = String.raw`(^|[^a-z0-9])(mot_?de_?passe|motdepasse|password|passwd|secret|secrets|jeton|jetons|token|tokens|cle|cles|clef|clefs|apikey|api_key)($|[^a-z0-9])`;

/** Le JavaScript commun (programme, navigateur) : la mise en forme d'un événement, sans la sortie. */
export const JOURNAL_COMMUN_JS = `const NIVEAUX_JOURNAL = { detail: 0, information: 1, avertissement: 2, erreur: 3 };
const SECRET_JOURNAL = new RegExp(${JSON.stringify(MOTIF_SECRET)});
const reglageJournal = { seuil: undefined, json: false };

/** « journal a partir de … », « journal en json ». */
function reglerJournalHumalis(reglage) {
  if (reglage.seuil) reglageJournal.seuil = reglage.seuil;
  if (reglage.json) reglageJournal.json = true;
}

/** Vrai si le nom désigne un secret (mot de passe, jeton, clé…). */
function estSecretJournal(nom) {
  return SECRET_JOURNAL.test(String(nom).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase());
}

/** Une valeur sans ses secrets, pour le JSON. */
function sansSecretsJournal(valeur, profondeur = 0) {
  if (Array.isArray(valeur)) return profondeur > 4 ? '[…]' : valeur.map((v) => sansSecretsJournal(v, profondeur + 1));
  if (valeur && typeof valeur === 'object' && !(valeur instanceof Date)) {
    if (profondeur > 4) return '{…}';
    const copie = {};
    for (const [nom, v] of Object.entries(valeur)) copie[nom] = estSecretJournal(nom) ? '«masqué»' : sansSecretsJournal(v, profondeur + 1);
    return copie;
  }
  return valeur;
}

/** Une valeur lisible, sans ses secrets. */
function apercuJournal(valeur, profondeur = 0) {
  if (valeur === null || valeur === undefined) return 'rien';
  if (typeof valeur === 'boolean') return valeur ? 'vrai' : 'faux';
  if (typeof valeur === 'number') return Number.isFinite(valeur) ? valeur.toLocaleString('fr-FR', { maximumFractionDigits: 6 }).replace(/[\\u202f\\u00a0]/g, ' ') : String(valeur);
  if (typeof valeur === 'string') return JSON.stringify(valeur);
  if (valeur instanceof Date) return valeur.toISOString();
  if (Array.isArray(valeur)) {
    if (profondeur > 0) return '[' + valeur.length + (valeur.length > 1 ? ' éléments]' : ' élément]');
    const debut = valeur.slice(0, 5).map((v) => apercuJournal(v, profondeur + 1)).join(', ');
    return '[' + debut + (valeur.length > 5 ? ', … (' + valeur.length + ' éléments)' : '') + ']';
  }
  if (typeof valeur === 'object') {
    if (profondeur > 1) return '{…}';
    const champs = Object.entries(valeur);
    return '{ ' + champs.slice(0, 8).map(([nom, v]) => nom + ': ' + (estSecretJournal(nom) ? '«masqué»' : apercuJournal(v, profondeur + 1))).join(', ') + (champs.length > 8 ? ', …' : '') + ' }';
  }
  return String(valeur);
}

/** Vrai si l'événement passe le seuil (HUMALIS_JOURNAL, puis le réglage, puis le mode). */
function journalOuvert(niveau, production, variable) {
  const seuil = variable in NIVEAUX_JOURNAL ? variable : reglageJournal.seuil ?? (production ? 'information' : 'detail');
  return NIVEAUX_JOURNAL[niveau] >= NIVEAUX_JOURNAL[seuil];
}

/** Le message et les valeurs d'un événement : [message, « a = 1 ; b = 2 », { a: 1, b: 2 }]. */
function partiesJournal(valeurs) {
  const [premier, ...suite] = valeurs;
  const message = premier ? String(premier[1] ?? '') : '';
  const lisibles = suite.map(([libelle, valeur, titre]) => (titre ? String(valeur) : libelle + ' = ' + (estSecretJournal(libelle) ? '«masqué»' : apercuJournal(valeur))));
  const champs = {};
  for (const [libelle, valeur, titre] of suite) if (!titre) champs[libelle] = estSecretJournal(libelle) ? '«masqué»' : sansSecretsJournal(valeur);
  return [message, lisibles.join(' ; '), champs];
}

/** La ligne d'un événement : lisible, ou JSON. */
function ligneJournal(niveau, lieu, valeurs, avecHeure = true) {
  const [message, lisibles, champs] = partiesJournal(valeurs);
  const moment = new Date().toISOString();
  if (reglageJournal.json) return JSON.stringify({ moment, niveau, message, ...(lieu ? { ligne: lieu } : {}), ...champs });
  return (avecHeure ? moment + ' ' + niveau.toUpperCase() + ' ' : '') + message + (lisibles ? ' ; ' + lisibles : '') + (lieu ? ' [' + lieu + ']' : '');
}
`;

/** Le programme (Node) : la sortie standard ou la sortie d'erreur. */
export const JOURNAL_PROGRAMME_JS = `${JOURNAL_COMMUN_JS}
/** « journal … » : écrit aussi en production. */
function journalHumalis(niveau, lieu, valeurs) {
  if (!journalOuvert(niveau, process.env.NODE_ENV === 'production', process.env.HUMALIS_JOURNAL)) return;
  const ligne = ligneJournal(niveau, lieu, valeurs);
  if (NIVEAUX_JOURNAL[niveau] >= NIVEAUX_JOURNAL.avertissement) console.error(ligne);
  else console.log(ligne);
}
`;

/** Le navigateur (site, bureau) : la console, aussi dans le site construit. */
export const JOURNAL_NAVIGATEUR_JS = `${JOURNAL_COMMUN_JS}
/** « journal … » : la console du navigateur, aussi en production (information et plus ; tout en développement). */
function journalHumalis(niveau, lieu, valeurs) {
  const developpement = Boolean(import.meta.env.DEV);
  if (!journalOuvert(niveau, !developpement, undefined)) return;
  const ligne = ligneJournal(niveau, lieu, valeurs);
  if (niveau === 'erreur') console.error(ligne);
  else if (niveau === 'avertissement') console.warn(ligne);
  else if (niveau === 'detail') console.debug(ligne);
  else console.info(ligne);
}
`;

/** Le serveur (TypeScript) : createLogger de @astratra/core pour la ligne lisible, Humalis pour le JSON. */
export const JOURNAL_SERVEUR_TS = `/**
 * « journal … » : les événements d'exploitation du serveur, écrits aussi en production.
 * La ligne lisible passe par createLogger de @astratra/core ; « journal en json » écrit une
 * ligne JSON par événement. HUMALIS_JOURNAL (detail, information, avertissement, erreur)
 * l'emporte sur le seuil écrit dans le fichier.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { createLogger } from '@astratra/core';

type Niveau = 'detail' | 'information' | 'avertissement' | 'erreur';
type Valeurs = [string, unknown, boolean?][];

const NIVEAUX_JOURNAL: Record<Niveau, number> = { detail: 0, information: 1, avertissement: 2, erreur: 3 };
const SECRET_JOURNAL = new RegExp(${JSON.stringify(MOTIF_SECRET)});
const reglageJournal: { seuil?: Niveau; json: boolean } = { json: false };
let ecrivain: ReturnType<typeof createLogger> | undefined;

/** Le numéro de la requête en cours, posé par le serveur pour chaque requête. */
export const requeteJournal = new AsyncLocalStorage<string>();

/** « journal a partir de … », « journal en json » (sous « serveur … : »). */
export function reglerJournalHumalis(reglage: { seuil?: Niveau; json?: boolean }): void {
  if (reglage.seuil) reglageJournal.seuil = reglage.seuil;
  if (reglage.json) reglageJournal.json = true;
}

/** Le nom du service dans la ligne lisible. */
export function nommerJournalHumalis(nom: string): void {
  ecrivain = createLogger(nom);
}

function estSecretJournal(nom: string): boolean {
  return SECRET_JOURNAL.test(nom.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase());
}

function sansSecretsJournal(valeur: unknown, profondeur = 0): unknown {
  if (Array.isArray(valeur)) return profondeur > 4 ? '[…]' : valeur.map((v) => sansSecretsJournal(v, profondeur + 1));
  if (valeur && typeof valeur === 'object' && !(valeur instanceof Date)) {
    if (profondeur > 4) return '{…}';
    const copie: Record<string, unknown> = {};
    for (const [nom, v] of Object.entries(valeur)) copie[nom] = estSecretJournal(nom) ? '«masqué»' : sansSecretsJournal(v, profondeur + 1);
    return copie;
  }
  return valeur;
}

function apercuJournal(valeur: unknown, profondeur = 0): string {
  if (valeur === null || valeur === undefined) return 'rien';
  if (typeof valeur === 'boolean') return valeur ? 'vrai' : 'faux';
  if (typeof valeur === 'number') return Number.isFinite(valeur) ? valeur.toLocaleString('fr-FR', { maximumFractionDigits: 6 }).replace(/[\\u202f\\u00a0]/g, ' ') : String(valeur);
  if (typeof valeur === 'string') return JSON.stringify(valeur);
  if (valeur instanceof Date) return valeur.toISOString();
  if (Array.isArray(valeur)) {
    if (profondeur > 0) return '[' + valeur.length + (valeur.length > 1 ? ' éléments]' : ' élément]');
    const debut = valeur.slice(0, 5).map((v) => apercuJournal(v, profondeur + 1)).join(', ');
    return '[' + debut + (valeur.length > 5 ? ', … (' + valeur.length + ' éléments)' : '') + ']';
  }
  if (typeof valeur === 'object') {
    if (profondeur > 1) return '{…}';
    const champs = Object.entries(valeur as Record<string, unknown>);
    return '{ ' + champs.slice(0, 8).map(([nom, v]) => nom + ': ' + (estSecretJournal(nom) ? '«masqué»' : apercuJournal(v, profondeur + 1))).join(', ') + (champs.length > 8 ? ', …' : '') + ' }';
  }
  return String(valeur);
}

/** « journal … » : écrit aussi en production, au-dessus du seuil. */
export function journalHumalis(niveau: Niveau, lieu: string, valeurs: Valeurs): void {
  const variable = process.env.HUMALIS_JOURNAL as Niveau | undefined;
  const seuil: Niveau = variable && variable in NIVEAUX_JOURNAL ? variable : reglageJournal.seuil ?? (process.env.NODE_ENV === 'production' ? 'information' : 'detail');
  if (NIVEAUX_JOURNAL[niveau] < NIVEAUX_JOURNAL[seuil]) return;
  const [premier, ...suite] = valeurs;
  const message = premier ? String(premier[1] ?? '') : '';
  const requete = requeteJournal.getStore();
  if (reglageJournal.json) {
    const champs: Record<string, unknown> = {};
    for (const [libelle, valeur, titre] of suite) if (!titre) champs[libelle] = estSecretJournal(libelle) ? '«masqué»' : sansSecretsJournal(valeur);
    const ligne = JSON.stringify({ moment: new Date().toISOString(), niveau, message, ...(lieu ? { ligne: lieu } : {}), ...(requete ? { requete } : {}), ...champs });
    if (NIVEAUX_JOURNAL[niveau] >= NIVEAUX_JOURNAL.avertissement) console.error(ligne);
    else console.log(ligne);
    return;
  }
  const lisibles = suite.map(([libelle, valeur, titre]) => (titre ? String(valeur) : libelle + ' = ' + (estSecretJournal(libelle) ? '«masqué»' : apercuJournal(valeur))));
  const texte = message + (lisibles.length ? ' ; ' + lisibles.join(' ; ') : '') + (requete ? ' [requête ' + requete + ']' : '') + (lieu ? ' [' + lieu + ']' : '');
  ecrivain ??= createLogger('serveur');
  ({ detail: ecrivain.debug, information: ecrivain.info, avertissement: ecrivain.warn, erreur: ecrivain.error } as const)[niveau](texte);
}
`;

/** Apple : Logger d'os (Console.app, sous-système = identifiant de l'application), même en Release. */
export const JOURNAL_SWIFT = `// Produit par Humalis : « journal … », les événements d'exploitation de l'application.
import Foundation
import os

/** « journal … » : Console.app (sous-système = identifiant de l'application), aussi en Release. */
enum HumalisJournal {
    enum Niveau { case detail, information, avertissement, erreur }

    static let ecrivain = Logger(subsystem: Bundle.main.bundleIdentifier ?? "humalis", category: "journal")
    private static let motifSecret = ${JSON.stringify(MOTIF_SECRET)}

    static func ecrire(_ niveau: Niveau, _ lieu: String, _ valeurs: [(String, Any?, Bool)]) {
        guard let premier = valeurs.first else { return }
        let message = HumalisNotes.apercu(premier.1, guillemets: false)
        let suite = valeurs.dropFirst().map { valeur in
            valeur.2 ? HumalisNotes.apercu(valeur.1, guillemets: false) : "\\(valeur.0) = \\(estSecret(valeur.0) ? "«masqué»" : HumalisNotes.apercu(valeur.1))"
        }
        let texte = message + (suite.isEmpty ? "" : " ; " + suite.joined(separator: " ; ")) + (lieu.isEmpty ? "" : " [\\(lieu)]")
        switch niveau {
        case .detail: ecrivain.debug("\\(texte, privacy: .public)")
        case .information: ecrivain.notice("\\(texte, privacy: .public)")
        case .avertissement: ecrivain.warning("\\(texte, privacy: .public)")
        case .erreur: ecrivain.error("\\(texte, privacy: .public)")
        }
    }

    /** Vrai si le nom désigne un secret (mot de passe, jeton, clé…) : sa valeur ne s'écrit jamais. */
    static func estSecret(_ nom: String) -> Bool {
        let simple = nom.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "fr_FR")).lowercased()
        return simple.range(of: motifSecret, options: .regularExpression) != nil
    }
}
`;

/** Android : Logcat (étiquette Humalis), aussi dans une application publiée. */
export const JOURNAL_KOTLIN = `
/** « journal … » : Logcat (étiquette Humalis), aussi dans une application publiée. */
object HumalisJournal {
    private val motifSecret = Regex(${JSON.stringify(MOTIF_SECRET)})

    fun ecrire(niveau: String, lieu: String, valeurs: List<Triple<String, Any?, Boolean>>) {
        val premier = valeurs.firstOrNull() ?: return
        val message = HumalisNotes.apercu(premier.second, false)
        val suite = valeurs.drop(1).map { (libelle, valeur, titre) ->
            if (titre) HumalisNotes.apercu(valeur, false) else "\$libelle = \${if (estSecret(libelle)) "«masqué»" else HumalisNotes.apercu(valeur)}"
        }
        val texte = message + (if (suite.isEmpty()) "" else " ; " + suite.joinToString(" ; ")) + (if (lieu.isEmpty()) "" else " [\$lieu]")
        when (niveau) {
            "detail" -> Log.d("Humalis", texte)
            "avertissement" -> Log.w("Humalis", texte)
            "erreur" -> Log.e("Humalis", texte)
            else -> Log.i("Humalis", texte)
        }
    }

    /** Vrai si le nom désigne un secret (mot de passe, jeton, clé…) : sa valeur ne s'écrit jamais. */
    fun estSecret(nom: String): Boolean =
        motifSecret.containsMatchIn(java.text.Normalizer.normalize(nom, java.text.Normalizer.Form.NFD).replace(Regex("\\\\p{Mn}+"), "").lowercase())
}
`;

/** Windows : Trace (fenêtre Sortie) et un fichier par jour dans %LOCALAPPDATA%\\<application>\\journal (7 gardés). */
export const JOURNAL_CS = `// Produit par Humalis : « journal … », les événements d'exploitation de l'application.
using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace Humalis;

/** « journal … » : Trace (fenêtre Sortie) et un fichier par jour, aussi en Release. */
public static class HumalisJournal
{
    private static readonly Regex MotifSecret = new(${JSON.stringify(MOTIF_SECRET)}, RegexOptions.Compiled);
    private static readonly object Verrou = new();
    private const int JoursGardes = 7;

    /** Le dossier du journal : %LOCALAPPDATA%\\\\<application>\\\\journal. */
    public static string Dossier { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        System.Reflection.Assembly.GetEntryAssembly()?.GetName().Name ?? "Humalis",
        "journal");

    public static void Ecrire(string niveau, string lieu, params (string libelle, object? valeur, bool titre)[] valeurs)
    {
        if (valeurs.Length == 0) return;
        var message = HumalisNotes.Apercu(valeurs[0].valeur, false);
        var suite = valeurs.Skip(1).Select(v => v.titre ? HumalisNotes.Apercu(v.valeur, false) : $"{v.libelle} = {(EstSecret(v.libelle) ? "«masqué»" : HumalisNotes.Apercu(v.valeur))}").ToList();
        var texte = message + (suite.Count == 0 ? "" : " ; " + string.Join(" ; ", suite)) + (lieu.Length == 0 ? "" : $" [{lieu}]");
        var ligne = $"{DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture)} {niveau.ToUpperInvariant()} {texte}";
        Trace.WriteLine(ligne);
        lock (Verrou)
        {
            try
            {
                Directory.CreateDirectory(Dossier);
                File.AppendAllText(Path.Combine(Dossier, $"journal-{DateTime.UtcNow:yyyy-MM-dd}.log"), ligne + Environment.NewLine, Encoding.UTF8);
                foreach (var ancien in Directory.GetFiles(Dossier, "journal-*.log").OrderByDescending(f => f, StringComparer.Ordinal).Skip(JoursGardes)) File.Delete(ancien);
            }
            catch (IOException) { /* Un disque plein ou un fichier pris : la ligne reste dans Trace. */ }
            catch (UnauthorizedAccessException) { /* Un dossier interdit : la ligne reste dans Trace. */ }
        }
    }

    /** Vrai si le nom désigne un secret (mot de passe, jeton, clé…) : sa valeur ne s'écrit jamais. */
    public static bool EstSecret(string nom)
    {
        var decompose = nom.Normalize(NormalizationForm.FormD);
        var simple = new string(decompose.Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray()).ToLowerInvariant();
        return MotifSecret.IsMatch(simple);
    }
}
`;
