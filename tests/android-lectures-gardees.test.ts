/** « pages gardees sur l'appareil », sur Android : ce que le projet produit porte, et ce qui ne reste jamais sur l'appareil. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { programme } from './analyse/aide.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const produire = (...lignes: string[]) => {
  const r = compiler(programme('source "api" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', ...lignes));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} ${d.message}`)).toEqual([]);
  const { fichiers } = genererProjetAndroid(pourLaCible(r.application!, 'android'), { nom: 'Essai', source: 'a.humalis' } as never);
  return new Map([...(fichiers as Map<string, unknown>)].map(([n, c]) => [n.split('/').pop()!, String(c)]));
};
const PAGE = ['variable espace = "" avec partagee', '', 'page "accueil" :', '>titre "A"', '>variable lignes = []', '>variable combien = 0', '>bouton "Relire"',
  '>quand la page se charge :', '>>envoyer requete vers "espaces/{espace}/clients" de la source "api" dans lignes', '>>changer combien par nombre de lignes',
  '>quand l\'utilisateur clique sur "Relire" :', '>>recharger lignes', '>texte "{combien}"'];
const f = produire("pages gardees sur l'appareil :", '>preparer "accueil"', ...PAGE);
const moteur = f.get('LecturesGardees.kt')!, serveur = f.get('Serveur.kt')!, page = f.get('PageAccueil.kt')!;

describe('les lectures gardées, sur Android', () => {
  it('sans la phrase, le projet ne change pas', () => {
    const sans = produire(...PAGE);
    expect(sans.has('LecturesGardees.kt')).toBe(false);
    expect([...sans.values()].join('\n')).not.toMatch(/LecturesGardees|chargementHumalis/);
    expect(sans.get('AndroidManifest.xml')).not.toContain('ACCESS_NETWORK_STATE');
  });
  it('au chargement, ce qui est gardé d’abord ; « recharger » demande au serveur', () => {
    expect(page).toMatch(/chargementHumalis\.commencer \{ auChargement\(\) \}/);
    expect(page).toMatch(/relances\["lignes"\] = charger1\s+val jeton2[^\n]*\s+chargementHumalis\.lire\("rejouer", /);
    expect(page).toMatch(/val charger1: suspend \(\) -> Unit = charge1@\{[\s\S]*?LecturesGardees\.lire\(/);
  });
  it('une page préparée ne lit que des copies : aucune variable de l’application ne change', () => {
    const p = f.get('Preparations.kt')!;
    expect(p).toContain('LecturesGardees.preparer(');
    expect(p).toContain('fun reperes(): List<Any?> = listOf(Partage.espace)');
    expect(p).not.toMatch(/Partage\.\w+ = /);
    expect(f.get('MainActivity.kt')).toContain('LecturesGardees.demarrer(Preparations.pages, Preparations::reperes)');
    expect(f.get('AndroidManifest.xml')).toContain('android.permission.ACCESS_NETWORK_STATE');
  });
  it('sans « preparer », rien ne part en arrière-plan', () => {
    const seule = produire("pages gardees sur l'appareil", ...PAGE);
    expect(seule.has('Preparations.kt')).toBe(false);
    expect(seule.get('MainActivity.kt')).not.toContain('LecturesGardees');
  });
});

describe('le retour du serveur', () => {
  it('sans geste : une lecture de temps en temps tant qu’il ne répond pas, puis la page ouverte relit ce qui lui a manqué', () => {
    expect(moteur).toMatch(/while \(attendu\) \{\s+delay\(if \(n < 20\) 3000L/);
    expect(moteur).toMatch(/if \(attendu && !EtatDuServeur\.horsLigne && devant\(\) && [^\n]*activeNetwork != null\) sonde\?\.invoke\(\)/);
    expect(moteur).toMatch(/attendent\.forEach \{ it\.reprendre\(\) \}/);
    // Une suite qui envoie quelque chose ne repart jamais seule ; une page quittée a sa portée fermée.
    expect(moteur).toMatch(/if \(genre == "peindre"\) return\s+coupes\.add\(this\)/);
    expect(moteur).toMatch(/internal fun reprendre\(\) \{[\s\S]*?portee\.launch \{/);
  });
});

describe('ce qui ne reste pas sur l’appareil', () => {
  it('une réponse « no-store » n’est jamais gardée, et retire celle d’avant', () => {
    expect(serveur).toMatch(/it\.prive = \(connexion\.getHeaderField\("Cache-Control"\) \?: ""\)\.contains\("no-store", ignoreCase = true\)/);
    expect(moteur).toMatch(/if \(prive \|\| lue == null \|\| etat\.statut == "introuvable"\) oublier\(cle\) else garder/);
    expect(moteur).toMatch(/if \(prive \|\| it == null\) \{ oublier\(cle\); vaines\[cle\] = System\.currentTimeMillis\(\) \} else garder\(cle, it, partie\)/);
    // Une page préparée ne la redemande pas à chaque fois, sauf après un envoi ou un quart d'heure.
    expect(moteur).toMatch(/vaine >= dernierEnvoi && System\.currentTimeMillis\(\) - vaine < FRAICHE\) return gardee\?\.valeur/);
  });
  it('la clé porte le compte : sans personne connectée, rien ne se garde', () => {
    expect(moteur).toMatch(/val compte = identifiant\(Session\.personne\?\.get\("id"\)\)\.ifEmpty \{ return null \}/);
  });
  it('la session fermée efface la clé puis les fichiers ; une réponse arrivée après ne s’écrit pas', () => {
    expect(moteur).toMatch(/Session\.quandSessionFermee\.add \{ toutOublier\(\) \}/);
    expect(moteur).toMatch(/epoque\+\+\s+memoire\.clear\(\)[\s\S]*?Coffre\.effacer\(CLE\)[\s\S]*?deleteRecursively\(\)/);
    expect(moteur).toMatch(/if \(partie != epoque \|\| !neuf\.renameTo\(fichier\)\) neuf\.delete\(\)/);
  });
  it('un droit retiré ou une fiche supprimée efface ce qui était gardé, et la page ne le montre plus', () => {
    expect(moteur).toMatch(/e\.statut in listOf\(401, 403, 404, 410\)\) oublier\(cle\)/);
    expect(moteur).toMatch(/poser\(if \(gardee\.valeur is List<\*>\) emptyList<Any\?>\(\) else null\)/);
  });
  it('les fichiers sont chiffrés, hors des sauvegardes de l’appareil', () => {
    expect(moteur).toContain('noBackupFilesDir');
    expect(moteur).toMatch(/updateAAD\(cle\.toByteArray/);
  });
  it('un envoi réussi rend à vérifier ce qui a été lu avant', () => {
    expect(serveur).toMatch(/if \(methode != "GET" && r\.code in 200\.\.299\) LecturesGardees\.envoiReussi\(\)/);
  });
});

/** Une page très longue : Java refuse une fonction de plus de 64 Ko. */
const LONGUE = [
  'variable rubrique = "r1" avec partagee', '',
  ...Array.from({ length: 60 }, (_, i) => i).flatMap((i) => [`composant "Rubrique${i}" :`, `>variable lignes${i} = []`, `>variable combien${i} = 0`, '>quand la page se charge :', `>>envoyer requete vers "rubriques/{rubrique}/r${i}" de la source "api" dans lignes${i}`,
    `>>pour chaque x dans lignes${i} :`, `>>>changer combien${i} par combien${i} + 1`, `>>si combien${i} est superieur a 2 :`, `>>>envoyer requete vers "suite/{combien${i}}/r${i}" de la source "api" dans lignes${i}`, `>texte "{combien${i}}"`, '']),
  'page "accueil" :', '>titre "A"', '>si rubrique n\'est pas "vide" :', ...Array.from({ length: 60 }, (_, i) => `>>Rubrique${i}`),
];
describe('une page préparée très longue', () => {
  const p = produire("pages gardees sur l'appareil :", '>preparer "accueil"', ...LONGUE).get('Preparations.kt')!;
  it('se coupe en plusieurs fonctions, qui partagent les mêmes copies ; aucune lecture ne se perd', () => {
    const fonctions = p.split(/\n(?= {4}(?:private )?suspend fun )/);
    expect(p.length).toBeGreaterThan(20_000);
    expect(fonctions.length).toBeGreaterThan(3);
    for (const f of fonctions.slice(1)) expect(f.length).toBeLessThan(16_000);
    expect(p.match(/LecturesGardees\.preparer\(/g)).toHaveLength(120);
    // Chaque morceau est appelé une seule fois.
    for (const [, n] of p.matchAll(/private suspend fun (partie\d+)\(\)/g)) expect(p.match(new RegExp(`^\\s+${n}\\(\\)$`, 'gm'))).toHaveLength(1);
  });
});

describe('le Kotlin produit', () => {
  const manque = manqueCompose();
  it.skipIf(manque !== null)('une page très longue se compile aussi', () => {
    const r = compiler(programme('source "api" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', "pages gardees sur l'appareil :", '>preparer "accueil"', ...LONGUE));
    const { fichiers } = genererProjetAndroid(pourLaCible(r.application!, 'android'), { nom: 'Essai', source: 'a.humalis' } as never);
    expect(compilerCompose(fichiers as Map<string, unknown>)).toEqual([]);
  }, 300_000);
  it.skipIf(manque !== null)('se compile contre le vrai Android', () => {
    const r = compiler(programme('source "api" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', "pages gardees sur l'appareil :", '>preparer "accueil"', ...PAGE,
      '>variable choix = rien', '>variable refus = ""', '>quand la page se charge :', '>>essayer :', '>>>envoyer requete vers "choix" de la source "api" dans choix', '>>si erreur :', '>>>changer refus par raison',
      '>>si choix n\'est pas rien :', '>>>envoyer requete vers "vues" de la source "api" avec refus', '>si lignes est en chargement :', '>>texte refus'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} ${d.message}`)).toEqual([]);
    const { fichiers } = genererProjetAndroid(pourLaCible(r.application!, 'android'), { nom: 'Essai', source: 'a.humalis' } as never);
    expect(compilerCompose(fichiers as Map<string, unknown>)).toEqual([]);
  }, 300_000);
});
