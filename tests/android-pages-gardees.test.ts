import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';

// Sur Android, « revenir » retrouve la page telle qu'elle était : son état et ses actions sont gardés avec son entrée d'historique.

const fichiers = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return [...genererProjetAndroid(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>].filter(([n]) => n.endsWith('.kt')).map(([n, c]) => [n.split('/').pop()!, String(c)] as const);
};
const lus = new Map(fichiers([
  'page "accueil" :', '    titre "A"', '    lien "P" vers "p"', '',
  'page "p" :', '    titre "P"', '    variable etat = "neuf"', '    champ "Nom"', '    case a cocher "Accord"',
  '    quand la page se charge :', '        changer etat par "ouverte"', '        apres 3 secondes :', '            changer etat par "prête"',
  '    toutes les 2 secondes :', '        changer etat par "vue"',
  '    fenetre "Détails" :', '        texte "Dedans"', '    bouton "Voir"', '    quand l\'utilisateur clique sur "Voir" :', '        afficher "Détails"', '',
].join('\n')));
const p = lus.get('PageP.kt')!, garde = lus.get('PagesGardees.kt')!;

describe('les pages de l’historique, sur Android', () => {
  it('chaque page est posée avec son entrée d’historique', () => {
    expect(lus.get('MainActivity.kt')).toMatch(/PageGardeeHumalis\(nav, e\) \{ PageAccueil\(nav\) \}/);
    expect(lus.get('MainActivity.kt')).toMatch(/PageGardeeHumalis\(nav, e\) \{ PageP\(nav\) \}/);
  });
  it('ses variables et ses champs sont gardés ; une fenêtre ouverte se ferme', () => {
    expect(p).toContain('var etat by garder { mutableStateOf<Any?>("neuf") }');
    expect(p).toContain('var champNom by garder { mutableStateOf("") }');
    expect(p).toContain('var champAccord by garder { mutableStateOf(false) }');
    expect(p).toMatch(/var \w*[Dd]etails\w* by remember \{ mutableStateOf\(false\) \}/);
  });
  it('ses actions vont au bout ; elles s’arrêtent quand elle est quittée, ou quand l’écran est refait', () => {
    expect(p).toContain('val portee = vieHumalis.portee');
    expect(garde).toMatch(/override fun onCleared\(\) = finir\(\)/);
    expect(garde).toMatch(/if \(ecran != null\) finir\(\)/);
    expect(garde).toMatch(/fun retirer\(\) \{ if \(entree == null \|\| entree\.devant\.value\) arreter\(\) \}/);
  });
  it('couverte, ses minuteries attendent ; au retour, celles de la page ne sont pas doublées, celles du chargement repartent seules', () => {
    expect(p).toMatch(/if \(!vieHumalis\.premiere\("auChargement2"\)\) return[\s\S]*?portee\.launch \{ while \(true\) \{ delay\([^)]*\)\); vieHumalis\.devant\(\); if \(true\) minuterie\d\(\) \} \}|portee\.launch \{ while \(true\) \{ delay\([^;]*; vieHumalis\.devant\(\);/);
    expect(p).toMatch(/suspend fun auChargement1\(\) \{\s*val departHumalis = vieHumalis\.departs\(\)[\s\S]*?departHumalis\.launch \{ delay\([^;]*; vieHumalis\.devant\(\);/);
    expect(garde).toMatch(/fun departs\(\): CoroutineScope \{\s*depart\?\.cancel\(\)/);
  });
});

describe('la même page avec un autre filtre, sur Android', () => {
  const m = String(new Map(fichiers('page "accueil" :\n    titre "A"\n    lien "R" vers "reglages" avec vue "x"\n\npage "reglages" avec filtre vue :\n    titre "R"\n    bouton "Revenir"\n    quand l\'utilisateur clique sur "Revenir" :\n        revenir\n')).get('MainActivity.kt'));
  it('elle remplace la précédente ; un autre paramètre d’adresse se pose dessus', () => {
    expect(m).toMatch(/if \(ici != null && avant != null && avant\.substringBefore\('\?'\) == route\.substringBefore\('\?'\)\) \{[\s\S]+?launchSingleTop = true[\s\S]+?\} else nav\.navigate\(route\)/);
  });
  it('« revenir » retrouve le filtre d’avant ; cinquante au plus sont retenus', () => {
    expect(String(new Map(fichiers('page "a" :\n    titre "A"\n    bouton "Revenir"\n    quand l\'utilisateur clique sur "Revenir" :\n        revenir\n')).get('PageA.kt'))).toContain('revenirHumalis(nav)');
    expect(garde).toContain('val filtres = ArrayDeque<String>()');
    expect(m).toContain('if (size > 50) removeFirst()');
  });
});
