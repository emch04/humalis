/**
 * Les expériences dans les applications natives : Apple (Swift), Android (Kotlin), Windows (C#).
 *
 * Chaque cible recopie le seau de `@astratra/flags` (FNV-1a 32 bits sur les octets UTF-8 de « graine \0 clé »,
 * divisé par 2³², puis les poids cumulés `curseur += poids / 100`, comparaison `fraction < curseur`), avec les
 * mêmes opérations en nombres à virgule double, dans le même ordre : le tirage est identique à celui du pack
 * (tests/experiences-seau.test.ts le vérifie sur des milliers de clés).
 *
 * Le reste suit le module des pages (experiences-js.ts) : une clé anonyme gardée sur l'appareil, la dernière copie
 * valide des règles d'une source (lue au lancement suivant), une mesure par personne et par événement, envoyée sans
 * retenir l'écran et retentée au lancement suivant.
 */
import type { Application } from '../../ri/types.js';
import { poidsEffectifs } from '../../ri/experiences.js';
import { descriptionDesExperiences } from './experiences-js.js';
import { chaineSwift, nomSwift } from '../apple/noms.js';
import { chaineKotlin, nomKotlin } from '../android/noms.js';
import { chaineCs } from '../windows/noms.js';
import { sourceCs } from '../windows/actions.js';

/** Un poids écrit comme un nombre à virgule de chaque langage (50 → 50.0). */
const double = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));

interface Entree {
  nom: string;
  variantes: string[];
  defaut: string;
  poids: { nom: string; poids: number }[];
  source: string | null;
  mesures: 'serveur' | { source: string } | null;
}

function entrees(application: Application): Entree[] {
  const description = descriptionDesExperiences(application);
  return (application.experiences ?? []).map((e) => ({ nom: e.nom, ...description[e.nom]!, poids: poidsEffectifs(e) }));
}

/** Les expériences envoient-elles quelque chose (mesures ou lecture des règles) ? Le client réseau doit alors exister. */
export function experiencesParlentAuReseau(application: Application): boolean {
  return entrees(application).some((e) => e.mesures !== null || e.source !== null);
}

/**
 * Le seau de chaque langage, écrit une seule fois : l'application produite et l'essai qui le compare au pack
 * (tests/experiences-seau.test.ts) emploient exactement ce texte. Il vit dans le type `ExperiencesHumalis`, qui
 * déclare aussi `Regle` (graine, variantes avec leur poids).
 */
export const SEAU_SWIFT = `    /** Le seau de @astratra/flags : FNV-1a 32 bits sur les octets UTF-8 de « graine \\0 clé », divisé par 2³². */
    static func seau(_ graine: String, _ cle: String) -> Double? {
        if cle.isEmpty { return nil }
        var empreinte: UInt32 = 0x811c9dc5
        for octet in (graine + "\\u{0}" + cle).utf8 {
            empreinte ^= UInt32(octet)
            empreinte = empreinte &* 0x01000193
        }
        return Double(empreinte) / 4294967296.0
    }

    /** Les poids cumulés, dans l'ordre : la variante dont la part contient le seau. */
    static func tirer(_ regle: Regle, _ cle: String, defaut: String) -> String {
        guard let fraction = seau(regle.graine, cle) else { return defaut }
        var curseur = 0.0
        for variante in regle.variantes {
            curseur += variante.poids / 100
            if fraction < curseur { return variante.nom }
        }
        return defaut
    }`;
export const SEAU_KOTLIN = `    /** Les octets UTF-8, avec U+FFFD pour un demi-caractère seul (comme TextEncoder ; toByteArray mettrait « ? »). */
    private fun utf8(texte: String): ByteArray {
        val encodeur = Charsets.UTF_8.newEncoder()
            .onMalformedInput(java.nio.charset.CodingErrorAction.REPLACE)
            .onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPLACE)
            .replaceWith(byteArrayOf(0xEF.toByte(), 0xBF.toByte(), 0xBD.toByte()))
        val tampon = encodeur.encode(java.nio.CharBuffer.wrap(texte))
        return ByteArray(tampon.remaining()).also { tampon.get(it) }
    }

    /** Le seau de @astratra/flags : FNV-1a 32 bits sur les octets UTF-8 de « graine \\0 clé », divisé par 2³². */
    fun seau(graine: String, cle: String): Double? {
        if (cle.isEmpty()) return null
        var empreinte = 0x811c9dc5L
        for (octet in utf8(graine + "\\u0000" + cle)) {
            empreinte = empreinte xor (octet.toLong() and 0xffL)
            empreinte = (empreinte * 0x01000193L) and 0xffffffffL
        }
        return empreinte.toDouble() / 4294967296.0
    }

    /** Les poids cumulés, dans l'ordre : la variante dont la part contient le seau. */
    fun tirer(regle: Regle, cle: String, defaut: String): String {
        val fraction = seau(regle.graine, cle) ?: return defaut
        var curseur = 0.0
        for ((nom, poids) in regle.variantes) {
            curseur += poids / 100
            if (fraction < curseur) return nom
        }
        return defaut
    }`;
export const SEAU_CS = `    /// <summary>Le seau de @astratra/flags : FNV-1a 32 bits sur les octets UTF-8 de « graine \\0 clé », divisé par 2³².</summary>
    public static double? Seau(string graine, string cle)
    {
        if (cle.Length == 0) return null;
        uint empreinte = 0x811c9dc5;
        foreach (var octet in Encoding.UTF8.GetBytes(graine + "\\0" + cle))
        {
            empreinte ^= octet;
            empreinte = unchecked(empreinte * 0x01000193);
        }
        return empreinte / 4294967296.0;
    }

    /// <summary>Les poids cumulés, dans l'ordre : la variante dont la part contient le seau.</summary>
    public static string Tirer(Regle regle, string cle, string defaut)
    {
        if (Seau(regle.Graine, cle) is not double fraction) return defaut;
        var curseur = 0.0;
        foreach (var (nom, poids) in regle.Variantes)
        {
            curseur += poids / 100;
            if (fraction < curseur) return nom;
        }
        return defaut;
    }`;

// ─── Swift ─────────────────────────────────────────────────────────────────

export function experiencesSwift(application: Application): string {
  const liste = entrees(application);
  const reseau = experiencesParlentAuReseau(application);
  const source = (s: string | null) => (s === null ? 'nil' : `Sources.${nomSwift(s)}`);
  const mesures = (m: Entree['mesures']) => (m === null ? 'nil' : m === 'serveur' ? '.serveur' : `.source(Sources.${nomSwift(m.source)})`);
  const decrire = (e: Entree) =>
    `        ${chaineSwift(e.nom)}: Description(variantes: [${e.variantes.map(chaineSwift).join(', ')}], defaut: ${chaineSwift(e.defaut)}, regle: Regle(graine: ${chaineSwift(e.nom)}, variantes: [${e.poids.map((p) => `(nom: ${chaineSwift(p.nom)}, poids: ${double(p.poids)})`).join(', ')}]), source: ${source(e.source)}, mesures: ${mesures(e.mesures)}),`;
  return `// Produit par Humalis : les expériences. Chaque personne tombe, de façon stable, sur une variante.
// Le tirage se fait sur l'appareil, avec le seau de @astratra/flags : l'écran s'affiche tout de suite, même hors ligne.
import Foundation

enum ExperiencesHumalis {
    struct Regle: Sendable {
        let graine: String
        let variantes: [(nom: String, poids: Double)]
    }
    enum Mesures: Sendable {
        case serveur
        case source(SourceHumalis)
    }
    struct Description: Sendable {
        let variantes: [String]
        let defaut: String
        let regle: Regle
        let source: SourceHumalis?
        let mesures: Mesures?
    }

    static let liste: [String: Description] = [
${liste.map(decrire).join('\n')}
    ]

${SEAU_SWIFT}
    private final class Etat: @unchecked Sendable {
        let verrou = NSLock()
        var pret = false
        var cle = ""
        var tirees: [String: String] = [:]
        var envoyes: Set<String> = []
        var tentees: Set<String> = []
        func avec<T>(_ faire: () -> T) -> T {
            verrou.lock()
            defer { verrou.unlock() }
            return faire()
        }
    }
    private static let etat = Etat()
    private static let prefixe = "humalis:experiences:"

    /** La clé de la personne : tirée au hasard au premier lancement, gardée sur l'appareil, la même après la connexion. */
    private static func preparer() {
        if etat.pret { return }
        etat.pret = true
        let defauts = UserDefaults.standard
        if let gardee = defauts.string(forKey: prefixe + "cle"), UUID(uuidString: gardee) != nil, gardee == gardee.lowercased() {
            etat.cle = gardee
            etat.envoyes = Set(defauts.stringArray(forKey: prefixe + "envoyes") ?? [])
        } else {
            etat.cle = UUID().uuidString.lowercased()
            defauts.set(etat.cle, forKey: prefixe + "cle")
            defauts.removeObject(forKey: prefixe + "envoyes")
        }
        for (nom, d) in liste {
            var regle = d.regle
            if let s = d.source, let donnees = defauts.data(forKey: prefixe + "regles:" + s.nom), let recues = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees), let lue = regleRecue(nom, recues, d) { regle = lue }
            etat.tirees[nom] = tirer(regle, etat.cle, defaut: d.defaut)
        }
${reseau ? `        // Les nouvelles règles des sources servent au lancement suivant : jamais de changement sous les yeux de la personne.
        for s in Set(liste.values.compactMap { $0.source?.nom }) {
            guard let source = liste.values.compactMap({ $0.source }).first(where: { $0.nom == s }) else { continue }
            Task { @MainActor in
                guard let recues = try? await Serveur.commun.appel("experiences/regles", comme: ValeurHumalis.self, source: source), let donnees = try? JSONEncoder().encode(recues) else { return }
                UserDefaults.standard.set(donnees, forKey: prefixe + "regles:" + s)
            }
        }
` : ''}    }

    /** Les règles reçues pour une expérience : seulement des variantes connues, des poids de 0 à 100 ; sinon nil. */
    private static func regleRecue(_ nom: String, _ recues: ValeurHumalis, _ d: Description) -> Regle? {
        guard case .fiche(let tout) = recues, case .fiche(let flags)? = tout["flags"], case .fiche(let f)? = flags[nom],
              case .texte("string")? = f["type"], case .liste(let variants)? = f["variants"], !variants.isEmpty else { return nil }
        var total = 0.0
        var lues: [(nom: String, poids: Double)] = []
        for v in variants {
            guard case .fiche(let champs) = v, case .texte(let n)? = champs["name"], d.variantes.contains(n),
                  case .nombre(let p)? = champs["weight"], p.isFinite, p >= 0, p <= 100 else { return nil }
            if let valeur = champs["value"], valeur != .texte(n) { return nil }
            total += p
            lues.append((nom: n, poids: p))
        }
        if total > 100 + 1e-9 { return nil }
        if case .texte(let graine)? = f["namespace"], !graine.isEmpty { return Regle(graine: graine, variantes: lues) }
        return Regle(graine: nom, variantes: lues)
    }

    /** « l'experience "…" » : la variante de cette personne ; la première lecture compte l'affichage. */
    static func variante(_ nom: String) -> String {
        let (valeur, cle, envoyer) = etat.avec { () -> (String, String, Bool) in
            preparer()
            let valeur = etat.tirees[nom] ?? liste[nom]?.defaut ?? ""
            return (valeur, etat.cle, marquer(nom + ":affichage"))
        }
        if envoyer { mesurer(nom, "affichage", valeur, cle) }
        return valeur
    }

    /** « compter la reussite de l'experience "…" ». */
    static func reussite(_ nom: String) {
        let (valeur, cle, envoyer) = etat.avec { () -> (String, String, Bool) in
            preparer()
            return (etat.tirees[nom] ?? liste[nom]?.defaut ?? "", etat.cle, marquer(nom + ":reussite"))
        }
        if envoyer { mesurer(nom, "reussite", valeur, cle) }
    }

    /** Une mesure par personne et par événement ; un échec se retente au lancement suivant, pas à chaque dessin. */
    private static func marquer(_ cle: String) -> Bool {
        let nom = String(cle.split(separator: ":").first ?? "")
        guard liste[nom]?.mesures != nil, !etat.envoyes.contains(cle), !etat.tentees.contains(cle) else { return false }
        etat.tentees.insert(cle)
        return true
    }

    private static func mesurer(_ nom: String, _ evenement: String, _ variante: String, _ cle: String) {
${reseau ? `        guard let mesures = liste[nom]?.mesures else { return }
        let corps: [String: ValeurHumalis] = ["experience": .texte(nom), "variante": .texte(variante), "cle": .texte(cle), "evenement": .texte(evenement)]
        Task { @MainActor in
            var reussi = false
            switch mesures {
            case .serveur:
                if let reponse = try? await Serveur.commun.brut("/api/experiences/mesures", methode: "POST", envoi: corps) { reussi = (200..<300).contains(reponse.statut) }
            case .source(let source):
                do {
                    _ = try await Serveur.commun.appel("experiences/mesures", comme: ValeurHumalis.self, methode: "POST", envoi: corps, source: source)
                    reussi = true
                } catch {}
            }
            guard reussi else { return }
            let envoyes = etat.avec { () -> [String] in
                etat.envoyes.insert(nom + ":" + evenement)
                return Array(etat.envoyes)
            }
            UserDefaults.standard.set(envoyes, forKey: prefixe + "envoyes")
        }` : '        // Ni serveur ni source : rien n\'est envoyé.\n        _ = (nom, evenement, variante, cle)'}
    }
}
`;
}

// ─── Kotlin ────────────────────────────────────────────────────────────────

export function experiencesKotlin(application: Application, paquet: string): string {
  const liste = entrees(application);
  const reseau = experiencesParlentAuReseau(application);
  const source = (s: string | null) => (s === null ? 'null' : `Sources.${nomKotlin(s)}`);
  const mesures = (m: Entree['mesures']) => (m === null ? 'null' : m === 'serveur' ? 'Mesures.Serveur' : `Mesures.Source(Sources.${nomKotlin(m.source)})`);
  const decrire = (e: Entree) =>
    `        ${chaineKotlin(e.nom)} to Description(listOf(${e.variantes.map(chaineKotlin).join(', ')}), ${chaineKotlin(e.defaut)}, Regle(${chaineKotlin(e.nom)}, listOf(${e.poids.map((p) => `${chaineKotlin(p.nom)} to ${double(p.poids)}`).join(', ')})), ${source(e.source)}, ${mesures(e.mesures)}),`;
  return `// Produit par Humalis : les expériences. Chaque personne tombe, de façon stable, sur une variante.
// Le tirage se fait sur l'appareil, avec le seau de @astratra/flags : l'écran s'affiche tout de suite, même hors ligne.
package ${paquet}

import android.content.Context
import java.util.UUID
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

object ExperiencesHumalis {
    class Regle(val graine: String, val variantes: List<Pair<String, Double>>)
    sealed class Mesures {
        object Serveur : Mesures()
        class Source(val source: SourceHumalis) : Mesures()
    }
    class Description(val variantes: List<String>, val defaut: String, val regle: Regle, val source: SourceHumalis?, val mesures: Mesures?)

    val liste: Map<String, Description> = mapOf(
${liste.map(decrire).join('\n')}
    )

${SEAU_KOTLIN}
    private val verrou = Any()
    private var pret = false
    private var cle = ""
    private val tirees = mutableMapOf<String, String>()
    private val envoyes = mutableSetOf<String>()
    private val tentees = mutableSetOf<String>()
    // Sur le fil principal, comme les autres appels du client réseau (Serveur.kt).
    private val portee = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val preferences by lazy { Appli.contexte.getSharedPreferences("humalis.experiences", Context.MODE_PRIVATE) }
    private val FORME_CLE = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")

    /** La clé de la personne : tirée au hasard au premier lancement, gardée sur l'appareil, la même après la connexion. */
    private fun preparer() {
        if (pret) return
        pret = true
        val gardee = preferences.getString("cle", null)
        if (gardee != null && FORME_CLE.matches(gardee)) {
            cle = gardee
            envoyes.addAll(preferences.getStringSet("envoyes", emptySet()) ?: emptySet())
        } else {
            cle = UUID.randomUUID().toString()
            preferences.edit().putString("cle", cle).remove("envoyes").apply()
        }
        for ((nom, d) in liste) {
            val texte = d.source?.let { preferences.getString("regles:" + it.nom, null) }
            val regle = texte?.let { lireJson(it) }?.let { regleRecue(nom, it, d) } ?: d.regle
            tirees[nom] = tirer(regle, cle, d.defaut)
        }
${reseau ? `        // Les nouvelles règles des sources servent au lancement suivant : jamais de changement sous les yeux de la personne.
        for (source in liste.values.mapNotNull { it.source }.distinctBy { it.nom }) {
            portee.launch {
                val recues = try { Serveur.appel("experiences/regles", source = source) } catch (e: Exception) { null } ?: return@launch
                preferences.edit().putString("regles:" + source.nom, versJson(recues)).apply()
            }
        }
` : ''}    }

    /** Les règles reçues pour une expérience : seulement des variantes connues, des poids de 0 à 100 ; sinon null. */
    private fun regleRecue(nom: String, recues: Any?, d: Description): Regle? {
        val f = ((recues as? Map<*, *>)?.get("flags") as? Map<*, *>)?.get(nom) as? Map<*, *> ?: return null
        if (f["type"] != "string") return null
        val variants = f["variants"] as? List<*> ?: return null
        if (variants.isEmpty()) return null
        var total = 0.0
        val lues = mutableListOf<Pair<String, Double>>()
        for (v in variants) {
            val champs = v as? Map<*, *> ?: return null
            val n = champs["name"] as? String ?: return null
            if (n !in d.variantes) return null
            val p = (champs["weight"] as? Number)?.toDouble() ?: return null
            if (p.isNaN() || p.isInfinite() || p < 0 || p > 100) return null
            if (champs.containsKey("value") && champs["value"] != n) return null
            total += p
            lues.add(n to p)
        }
        if (total > 100 + 1e-9) return null
        val graine = (f["namespace"] as? String)?.takeIf { it.isNotEmpty() } ?: nom
        return Regle(graine, lues)
    }

    /** « l'experience "…" » : la variante de cette personne ; la première lecture compte l'affichage. */
    fun variante(nom: String): String {
        val (valeur, envoyer) = synchronized(verrou) {
            preparer()
            (tirees[nom] ?: liste[nom]?.defaut ?: "") to marquer("$nom:affichage")
        }
        if (envoyer) mesurer(nom, "affichage", valeur)
        return valeur
    }

    /** « compter la reussite de l'experience "…" ». */
    fun reussite(nom: String) {
        val (valeur, envoyer) = synchronized(verrou) {
            preparer()
            (tirees[nom] ?: liste[nom]?.defaut ?: "") to marquer("$nom:reussite")
        }
        if (envoyer) mesurer(nom, "reussite", valeur)
    }

    /** Une mesure par personne et par événement ; un échec se retente au lancement suivant, pas à chaque dessin. */
    private fun marquer(cleMesure: String): Boolean {
        val nom = cleMesure.substringBefore(':')
        if (liste[nom]?.mesures == null || cleMesure in envoyes || cleMesure in tentees) return false
        tentees.add(cleMesure)
        return true
    }

    @Suppress("UNUSED_PARAMETER")
    private fun mesurer(nom: String, evenement: String, variante: String) {
${reseau ? `        val mesures = liste[nom]?.mesures ?: return
        val corps = mapOf<String, Any?>("experience" to nom, "variante" to variante, "cle" to cle, "evenement" to evenement)
        portee.launch {
            val reussi = try {
                when (mesures) {
                    is Mesures.Serveur -> Serveur.statut("/api/experiences/mesures", "POST", corps) in 200..299
                    is Mesures.Source -> {
                        Serveur.appel("experiences/mesures", "POST", corps, source = mesures.source)
                        true
                    }
                }
            } catch (e: Exception) {
                false
            }
            if (!reussi) return@launch
            val tous = synchronized(verrou) {
                envoyes.add("$nom:$evenement")
                envoyes.toSet()
            }
            preferences.edit().putStringSet("envoyes", tous).apply()
        }` : '        // Ni serveur ni source : rien n\'est envoyé.'}
    }
}
`;
}

// ─── C# ────────────────────────────────────────────────────────────────────

export function experiencesCs(application: Application): string {
  const liste = entrees(application);
  const reseau = experiencesParlentAuReseau(application);
  const source = (s: string | null) => (s === null ? 'null' : sourceCs(s));
  const mesures = (m: Entree['mesures']) => (m === null ? 'null' : m === 'serveur' ? '"serveur"' : chaineCs(m.source));
  const sourceDesMesures = liste.filter((e) => e.mesures !== null && e.mesures !== 'serveur').map((e) => (e.mesures as { source: string }).source);
  const decrire = (e: Entree) =>
    `        [${chaineCs(e.nom)}] = new(new[] { ${e.variantes.map(chaineCs).join(', ')} }, ${chaineCs(e.defaut)}, new(${chaineCs(e.nom)}, new (string, double)[] { ${e.poids.map((p) => `(${chaineCs(p.nom)}, ${double(p.poids)})`).join(', ')} }), ${source(e.source)}, ${mesures(e.mesures)}),`;
  return `// Produit par Humalis : les expériences. Chaque personne tombe, de façon stable, sur une variante.
// Le tirage se fait sur l'appareil, avec le seau de @astratra/flags : la fenêtre s'affiche tout de suite, même hors ligne.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace Humalis;

// L'attribut DebuggerNonUserCode est ajouté par le projet Windows, comme pour les autres fichiers de Humalis/.
public static class ExperiencesHumalis
{
    public sealed record Regle(string Graine, (string Nom, double Poids)[] Variantes);
    /// <summary>Mesures : « serveur », le nom d'une source, ou null (rien n'est envoyé).</summary>
    public sealed record Description(string[] Variantes, string Defaut, Regle Regle, Source? Source, string? Mesures);

    public static readonly Dictionary<string, Description> Liste = new()
    {
${liste.map(decrire).join('\n')}
    };

${SEAU_CS}
    private static readonly object Verrou = new();
    private static bool pret;
    private static string cle = "";
    private static readonly Dictionary<string, string> Tirees = new();
    private static readonly HashSet<string> Envoyes = new();
    private static readonly HashSet<string> Tentees = new();
    private static readonly Regex FormeCle = new("^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$");

    /// <summary>La clé de la personne : tirée au hasard au premier lancement, gardée sur l'appareil, la même après la connexion.</summary>
    private static void Preparer()
    {
        if (pret) return;
        pret = true;
        if (Memoire.Lire("humalis:experiences:cle") is string gardee && FormeCle.IsMatch(gardee))
        {
            cle = gardee;
            if (Memoire.Lire("humalis:experiences:envoyes") is IEnumerable<object?> deja) foreach (var e in deja) if (e is string texte) Envoyes.Add(texte);
        }
        else
        {
            cle = Guid.NewGuid().ToString("D");
            Memoire.Ecrire("humalis:experiences:cle", cle);
            Memoire.Ecrire("humalis:experiences:envoyes", new List<object?>());
        }
        foreach (var (nom, d) in Liste)
        {
            var regle = d.Source is not null && Memoire.Lire("humalis:experiences:regles:" + d.Source.Nom) is { } recues ? RegleRecue(nom, recues, d) ?? d.Regle : d.Regle;
            Tirees[nom] = Tirer(regle, cle, d.Defaut);
        }
${reseau ? `        // Les nouvelles règles des sources servent au lancement suivant : jamais de changement sous les yeux de la personne.
        // Lancé depuis le fil de l'interface, comme les autres appels : la réponse y revient, la mémoire y est écrite.
        foreach (var source in Liste.Values.Select(d => d.Source).OfType<Source>().DistinctBy(s => s.Nom)) _ = LireRegles(source);
` : ''}    }

${reseau ? `    private static async Task LireRegles(Source source)
    {
        try
        {
            if (await Serveur.Appel("experiences/regles", source: source) is { } recues) Memoire.Ecrire("humalis:experiences:regles:" + source.Nom, recues);
        }
        catch (Exception) { }
    }

` : ''}    private static double? Nombre(object? v) => v switch { double d => d, float f => f, int i => i, long l => l, decimal m => (double)m, _ => null };

    /// <summary>Les règles reçues pour une expérience : seulement des variantes connues, des poids de 0 à 100 ; sinon null.</summary>
    private static Regle? RegleRecue(string nom, object recues, Description d)
    {
        if (V.Champ(V.Champ(recues, "flags"), nom) is not Fiche f) return null;
        if (V.Champ(f, "type") is not string type || type != "string") return null;
        if (V.Champ(f, "variants") is not IEnumerable<object?> variants) return null;
        var total = 0.0;
        var lues = new List<(string, double)>();
        foreach (var v in variants)
        {
            if (v is not Fiche champs || V.Champ(champs, "name") is not string n || !d.Variantes.Contains(n)) return null;
            if (Nombre(V.Champ(champs, "weight")) is not double p || double.IsNaN(p) || double.IsInfinity(p) || p < 0 || p > 100) return null;
            if (champs.ContainsKey("value") && V.Champ(champs, "value") as string != n) return null;
            total += p;
            lues.Add((n, p));
        }
        if (lues.Count == 0 || total > 100 + 1e-9) return null;
        var graine = V.Champ(f, "namespace") is string g && g.Length > 0 ? g : nom;
        return new Regle(graine, lues.ToArray());
    }

    /// <summary>« l'experience "…" » : la variante de cette personne ; la première lecture compte l'affichage.</summary>
    public static string Variante(string nom)
    {
        string valeur;
        bool envoyer;
        lock (Verrou)
        {
            Preparer();
            valeur = Tirees.TryGetValue(nom, out var t) ? t : Liste.TryGetValue(nom, out var d) ? d.Defaut : "";
            envoyer = Marquer(nom + ":affichage");
        }
        if (envoyer) Mesurer(nom, "affichage", valeur);
        return valeur;
    }

    /// <summary>« compter la reussite de l'experience "…" ».</summary>
    public static void Reussite(string nom)
    {
        string valeur;
        bool envoyer;
        lock (Verrou)
        {
            Preparer();
            valeur = Tirees.TryGetValue(nom, out var t) ? t : Liste.TryGetValue(nom, out var d) ? d.Defaut : "";
            envoyer = Marquer(nom + ":reussite");
        }
        if (envoyer) Mesurer(nom, "reussite", valeur);
    }

    /// <summary>Une mesure par personne et par événement ; un échec se retente au lancement suivant, pas à chaque dessin.</summary>
    private static bool Marquer(string cleMesure)
    {
        var nom = cleMesure.Split(':')[0];
        if (!Liste.TryGetValue(nom, out var d) || d.Mesures is null || Envoyes.Contains(cleMesure) || Tentees.Contains(cleMesure)) return false;
        Tentees.Add(cleMesure);
        return true;
    }

    private static void Mesurer(string nom, string evenement, string variante)
    {
${reseau ? `        // Depuis le fil de l'interface, sans l'attendre : la réponse y revient, la mémoire y est écrite.
        _ = Envoyer(nom, evenement, new Fiche { ["experience"] = nom, ["variante"] = variante, ["cle"] = cle, ["evenement"] = evenement });
    }

    private static async Task Envoyer(string nom, string evenement, Fiche corps)
    {
        var mesures = Liste[nom].Mesures;
        {
            var reussi = false;
            try
            {
                if (mesures == "serveur")
                {
                    var (statut, _) = await Serveur.Brut("/api/experiences/mesures", "POST", corps);
                    reussi = statut >= 200 && statut < 300;
                }
                else
                {
                    await Serveur.Appel("experiences/mesures", "POST", corps, source: SourceDesMesures(mesures));
                    reussi = true;
                }
            }
            catch (Exception) { }
            if (!reussi) return;
            List<object?> tous;
            lock (Verrou)
            {
                Envoyes.Add(nom + ":" + evenement);
                tous = Envoyes.Cast<object?>().ToList();
            }
            Memoire.Ecrire("humalis:experiences:envoyes", tous);
        }` : '        // Ni serveur ni source : rien n\'est envoyé.\n        _ = (nom, evenement, variante);'}
    }
${reseau ? `
    private static Source? SourceDesMesures(string? nom) => nom switch
    {
${[...new Set(sourceDesMesures)].map((s) => `        ${chaineCs(s)} => ${sourceCs(s)},`).join('\n')}
        _ => null,
    };
` : ''}}
`;
}
