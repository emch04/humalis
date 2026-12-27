/**
 * « relire la page » : le chargement de ce qui est à l'écran se refait, avec des réponses neuves. Rien de tout cela n'est écrit dans une
 * application qui n'emploie pas la phrase. « relire apres 1 minute » : la durée pendant laquelle une réponse gardée suffit.
 */
import type { Application } from '../../ri/types.js';

const connues = new WeakMap<Application, boolean>();
export function relitLaPage(application: Application): boolean {
  let oui = connues.get(application);
  if (oui === undefined) connues.set(application, (oui = JSON.stringify([application.ecrans, application.composants, application.disposition, application.fonctions]).includes('"type":"relirePage"')));
  return oui;
}

/** Sans la phrase : deux composants qui lisent la même chose ensemble ne la demandent qu'une fois. */
const PEU = 2000;
export const dureeFraiche = (application: Application): number => application.pagesGardees?.relireApres ?? PEU;

const remplacer = (code: string, avant: string, apres: string, fichier: string): string => {
  if (!code.includes(avant)) throw new Error(`${fichier} a changé : « ${avant.trim().slice(0, 60)} » n'y est plus (relecture).`);
  return code.replace(avant, () => apres);
};

export const lecturesFraichesSwift = (code: string, a: Application): string => remplacer(code, 'static var fraicheur: TimeInterval = 2', `static var fraicheur: TimeInterval = ${dureeFraiche(a) / 1000}`, 'LecturesGardees.swift');
export const lecturesFraichesKotlin = (code: string, a: Application): string => remplacer(code, 'var fraicheur = 2000L', `var fraicheur = ${dureeFraiche(a)}L`, 'LecturesGardees.kt');
export const lecturesFraichesCs = (code: string, a: Application): string => remplacer(code, 'public static TimeSpan Fraicheur = TimeSpan.FromSeconds(2);', `public static TimeSpan Fraicheur = TimeSpan.FromMilliseconds(${dureeFraiche(a)});`, 'LecturesGardees.cs');

export const relectureSwift = (gardees: boolean): string => `// Produit par Humalis : « relire la page ».
import Observation

/** Chaque « relire la page » change le tour : ce qui est à l'écran refait son chargement. */
@MainActor @Observable final class RelectureHumalis {
    static let commun = RelectureHumalis()
    private(set) var tour = 0
    func relire() {
${gardees ? '        LecturesGardees.commun.demanderDuNeuf()\n' : ''}        tour += 1
    }
}
`;

export const relectureKotlin = (gardees: boolean): string => `// Produit par Humalis : « relire la page ».
package PAQUET

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue

/** Chaque « relire la page » change le tour : ce qui est à l'écran refait son chargement. */
object RelectureHumalis {
    var tour by mutableIntStateOf(0)
        private set
    fun relire() {
${gardees ? '        LecturesGardees.demanderDuNeuf()\n' : ''}        tour++
    }
}
`;

/** Systeme.cs : chaque bloc à l'écran sait se relire ; une minuterie de son chargement remplace celle d'avant. */
export const systemeCsQuiRelit = (code: string, gardees: boolean): string => remplacer(code, '    protected Signal Visibilite(string id, bool depart = true)', `    /// <summary>« relire la page » : les blocs à l'écran, dans l'ordre où ils se sont chargés.</summary>
    private static readonly List<BlocHumalis> aRelire = new();
    private readonly Dictionary<string, IDisposable> duChargement = new();
    private bool seRelit;

    protected void SeRelire()
    {
        if (seRelit) return;
        seRelit = true;
        aRelire.Add(this);
        Arreter(new Fermeture(() => aRelire.Remove(this)));
    }

    public static void RelireLaPage()
    {
${gardees ? '        LecturesGardees.DemanderDuNeuf();\n' : ''}        foreach (var bloc in aRelire.ToArray()) if (!bloc.couverte) UI.Lancer(bloc.Charger);
    }

    /// <summary>Le chargement refait : sa minuterie prend la place de celle du tour d'avant.</summary>
    protected void ArreterDuChargement(string nom, IDisposable d)
    {
        if (duChargement.Remove(nom, out var avant)) { aArreter.Remove(avant); avant.Dispose(); }
        duChargement[nom] = d;
        Arreter(d);
    }

    protected Signal Visibilite(string id, bool depart = true)`, 'Systeme.cs');

/** outils.js, sur le web et le bureau. */
export const RELECTURE_JS = `
/** « relire la page » : les chargements de ce qui est à l'écran, refaits ensemble. */
const chargementsOuverts = new Set();
export function seRelire(charger) { chargementsOuverts.add(charger); nettoyer(() => chargementsOuverts.delete(charger)); }
export async function relireLaPage() { await Promise.all([...chargementsOuverts].map((charger) => executer(charger))); }
/** Les minuteries d'un chargement : refait, il arrête celles du tour d'avant. */
export function minuteriesDuChargement() {
  const miennes = new Set();
  const arreter = () => { for (const annuler of [...miennes]) annuler(); };
  nettoyer(arreter);
  const lancer = (faire, millisecondes, options = {}) => {
    const annuler = planifier(faire, millisecondes, { ...options, couche: true, fin: (a) => miennes.delete(a) });
    miennes.add(annuler);
    return annuler;
  };
  return Object.assign(lancer, { arreter });
}
`;

/** Les sources du web : une réponse lue depuis peu suffit, et « relire la page » demande du neuf. */
export function sourcesFraiches(code: string, a: Application): string {
  const t = remplacer(code, 'appel.deja(montree); appel.suivi?.(REPOS); }', `appel.deja(montree); appel.suivi?.(REPOS); }
      const lueA = lues.get(cle) ?? 0;
      if (connue !== undefined && lueA > neufDepuis && Date.now() - lueA < ${dureeFraiche(a)}) return montree;`, 'serveur.js');
  return remplacer(t, 'const lues = new Map();', `const lues = new Map();
/** « relire la page » : ce qui a été lu avant ne suffit plus. */
let neufDepuis = 0;
export function demanderDuNeuf() { neufDepuis = Date.now(); }`, 'serveur.js');
}
