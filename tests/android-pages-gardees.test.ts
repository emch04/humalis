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
  it('ses gestes vont au bout ; ses affichages s’arrêtent quand elle est quittée, ou quand l’écran est refait', () => {
    expect(p).toContain('val portee = vieHumalis.portee');
    expect(garde).toMatch(/override fun onCleared\(\) \{ quittee = true; finir\(\) \}/);
    expect(garde).toMatch(/val portee get\(\) = gestesHumalis/);
    expect(garde).toMatch(/if \(ecran != null\) finir\(\)/);
    expect(garde).toMatch(/fun retirer\(\) \{ if \(entree == null \|\| entree\.devant\.value\) arreter\(\) \}/);
  });
  it('couverte, ses minuteries attendent ; au retour, celles de la page ne sont pas doublées, celles du chargement repartent seules', () => {
    expect(p).toMatch(/if \(!vieHumalis\.premiere\("auChargement2"\)\) return[\s\S]*?affichage\.launch \{ while \(true\) \{ delay\([^)]*\)\); vieHumalis\.devant\(\); if \(true\) minuterie\d\(\) \} \}|affichage\.launch \{ while \(true\) \{ delay\([^;]*; vieHumalis\.devant\(\);/);
    expect(p).toMatch(/suspend fun auChargement1\(\) \{\s*val departHumalis = vieHumalis\.departs\(\)[\s\S]*?departHumalis\.launch \{ delay\([^;]*; vieHumalis\.devant\(\);/);
    expect(garde).toMatch(/fun departs\(\): CoroutineScope \{\s*depart\?\.cancel\(\)/);
  });
});

describe('la même page avec un autre filtre, sur Android', () => {
  const m = String(new Map(fichiers('page "accueil" :\n    titre "A"\n    lien "R" vers "reglages" avec vue "x"\n\npage "reglages" avec filtre vue :\n    titre "R"\n    bouton "Revenir"\n    quand l\'utilisateur clique sur "Revenir" :\n        revenir\n')).get('MainActivity.kt'));
  it('elle reste à l’écran et change de filtre ; un autre paramètre d’adresse se pose dessus', () => {
    // « navigate » referait la page entière : l'écran serait vide un instant.
    expect(m).toMatch(/fun allerVers\([^)]*\) \{\s*val nav = aLEcran\(navDuGeste\)\s*if \(!surPlace\(nav\.currentBackStackEntry, route\)\) nav\.navigate\(route\)\s*\}/);
    expect(m).toMatch(/if \(avant\.substringBefore\('\?'\) != route\.substringBefore\('\?'\)\) return false/);
    expect(m).toContain('vueLu = filtreDe(e, "vue")');
    expect(garde).toMatch(/fun montrer\(route: String\) \{ adresse\.value = route; tours\.intValue\+\+ \}/);
  });
  it('montrée de nouveau, elle refait son chargement ; un composant garde le sien', () => {
    const f = new Map(fichiers('page "a" avec filtre vue :\n    variable n = 0\n    quand la page se charge :\n        changer n par 1\n    titre "A {n}"\n    Bloc\n\ncomposant "Bloc" :\n    variable k = 0\n    quand la page se charge :\n        changer k par 1\n    texte "{k}"\n'));
    expect(String(f.get('PageA.kt'))).toContain('LaunchedEffect(vueLu, toursDePageHumalis())');
    expect([...f].filter(([c]) => /Composant/.test(c)).map(([, t]) => String(t)).join()).toContain('LaunchedEffect(Unit) { auChargement() }');
  });
  it('« revenir » retrouve le filtre d’avant ; cinquante au plus sont retenus', () => {
    expect(String(new Map(fichiers('page "a" :\n    titre "A"\n    bouton "Revenir"\n    quand l\'utilisateur clique sur "Revenir" :\n        revenir\n')).get('PageA.kt'))).toContain('revenirHumalis(nav)');
    expect(garde).toContain('val filtres = ArrayDeque<String>()');
    expect(m).toContain('if (size > 50) removeFirst()');
  });
});
