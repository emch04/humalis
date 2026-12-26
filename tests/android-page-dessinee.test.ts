/** « dessinee pour » sur Android : chaque élément suit le CSS du projet, sans les composants de Material. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const CSS = `.cadre { display:grid; grid-template-columns:1fr 1fr; gap:12px; padding:16px; }
.chiffre { padding:14px; border:1px solid #ccc; border-radius:16px; background:#fff; }
.chiffre.fort { background:#111; }
.chiffre::before { content:""; width:8px; height:8px; background:#d00; }
.barre { position:fixed; left:14px; right:14px; bottom:18px; display:flex; }
@media (max-width:700px) { .cadre { grid-template-columns:1fr; } }
@media (prefers-color-scheme:dark) { .chiffre { background:#111; } }`;

function projet(vue: string, avant = '') {
  const { application, diagnostics } = compiler(`utiliser style "./essai.css"\n\n${avant}page "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n${vue}`);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const { fichiers, diagnostics: dits } = genererProjetAndroid(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./essai.css', CSS]]) } as never);
  const lire = (nom: string) => String([...fichiers].find(([c]) => c.endsWith(`/${nom}.kt`))?.[1] ?? '');
  return { fichiers, lire, dits: dits.map((d) => d.message), noms: [...fichiers.keys()] };
}

describe('Android : une page dessinée suit son CSS', () => {
  it('chaque élément est une boîte du CSS, et la page n’avertit plus', () => {
    const { lire, dits } = projet('    bloc avec style "cadre" :\n        bloc avec style "chiffre" :\n            texte "30 erreurs"\n    bloc avec style "barre" :\n        texte "Accueil"\n');
    const page = lire('PageAccueil');
    expect(page).toMatch(/PageDessinee\(\{ .+ \}, \{ .+ \}, false, false\) \{/);
    expect(page).toContain('OrnementDessine(');
    expect(page).toMatch(/TexteDessine\(\w+(\.\w+)?, "30 erreurs"\)/);
    expect(page).not.toContain('ColonneHumalis(');
    expect(lire('StylesDessines')).toContain('\\"fx\\":true');
    expect(dits.join('\n')).not.toContain('sans effet sur Android');
    for (const nom of ['Dessin', 'PlacerDessin', 'PeindreDessin']) expect(lire(nom)).toContain('package local.humalis.essai');
  });

  it('la largeur et le mode sombre choisissent le style, à l’écran', () => {
    const styles = projet('    bloc avec style "cadre" :\n        texte "a"\n').lire('StylesDessines');
    expect(styles).toMatch(/val plages = doubleArrayOf\(0\.0, 700\.01/);
    expect(styles).toContain('const val sombre = true');
  });

  it('une classe sous condition change le style de la boîte et de son texte', () => {
    const page = projet('    variable fort = faux\n    bloc avec style "chiffre" et style "fort" si fort :\n        texte "a"\n    bouton "Changer"\n    quand l\'utilisateur clique sur "Changer" :\n        changer fort par vrai\n').lire('PageAccueil');
    expect(page).toMatch(/val style\w* = \(if \(vrai\(fort\)\) .+ else .+\)/);
    expect(page).toMatch(/BoutonDessine\(\S+, \{ portee\.launch \{ quandClique\w+\(\) \} \}\)/);
  });

  it('un champ garde sa saisie, son nom et son clavier', () => {
    const page = projet('    champ email "Adresse" avec indice "toi@exemple.fr"\n    champ mot de passe "Secret"\n    case a cocher "Rester connecté"\n').lire('PageAccueil');
    expect(page).toMatch(/SaisieDessinee\(.+, champ\w+, \{ .+ = it \}, "Adresse", indice = "toi@exemple\.fr", clavier = KeyboardOptions\(keyboardType = KeyboardType\.Email\)\)/);
    expect(page).toMatch(/SaisieDessinee\(.+"Secret".+oeil = /);
    expect(page).toMatch(/EtiquetteDessinee\(.+\{\n.*CaseDessinee\(/s);
    expect(page).not.toContain('OutlinedTextField');
  });

  it('une boucle dit la place de chaque ligne ; une fenêtre se pose par-dessus la page', () => {
    const page = projet('    variable noms = ["a", "b"]\n    pour chaque nom dans noms :\n        texte "{nom}" avec style "chiffre"\n    fenetre "Détails" :\n        texte "Plus"\n    bouton "Voir"\n    quand l\'utilisateur clique sur "Voir" :\n        afficher "Détails"\n').lire('PageAccueil');
    expect(page).toMatch(/val lignes = liste\(noms\)\n\s+for \(\(depuisZero, nom\) in lignes\.withIndex\(\)\) \{/);
    expect(page).toMatch(/if \(visible\w+\) \{\n\s+(val style.+\n\s+)?FenetreDessinee\(/);
    expect(page).not.toContain('Dialog(');
  });

  it('un composant qui garde des données est dessiné à l’endroit de son appel', () => {
    const { lire, noms } = projet('    bloc avec style "chiffre" :\n        Compte\n', 'composant "Compte" :\n    variable nombre = 0\n    texte "{nombre}"\n    bouton "Plus"\n    quand l\'utilisateur clique sur "Plus" :\n        changer nombre par nombre + 1\n\n');
    expect(noms.some((n) => /Dessine1\.kt$/.test(n))).toBe(true);
    expect(lire('PageAccueil')).toMatch(/Dessine1\(nav\)/);
  });

  it('« theme est sombre » se lit dans un événement', () => {
    const { lire } = projet('    variable dit = ""\n    bouton "Dire"\n    quand l\'utilisateur clique sur "Dire" :\n        si theme est sombre :\n            changer dit par "nuit"\n');
    expect(lire('PageAccueil')).toContain('if (Apparence.sombre()) {');
    expect(lire('Theme')).toMatch(/\*\/\n    fun sombre\(\): Boolean =/);
  });

  it('« display: contents » : la boîte s’efface ; « stop-color » teinte le fond d’une courbe', () => {
    const { application } = compiler('utiliser style "./essai.css"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n    bloc avec style "suite" :\n        texte "a"\n    graphique en courbe douce et remplie [3, 5, 2] avec couleur rouge et description "Les erreurs"\n');
    const css = '.suite { display:contents; }\n.humalis-graphique-fondu.humalis-graphique-c-rouge { stop-color:#010203; }';
    const { fichiers } = genererProjetAndroid(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./essai.css', css]]) } as never);
    const lire = (nom: string) => String([...fichiers].find(([c]) => c.endsWith(`/${nom}.kt`))![1]);
    expect(lire('StylesDessines')).toContain('\\"d\\":\\"contents\\"');
    const fondu = /"l:fondu:rouge" to (?:Dessin\.varianteHumalis\()?StylesDessines\.s\((\d+)\)/.exec(lire('PageAccueil'));
    expect(fondu).not.toBeNull();
    expect(lire('StylesDessines').split('\n').filter((l) => l.trim().startsWith('"{'))[Number(fondu![1])]).toContain('\\"fl\\":[0.004,0.008,0.012,1]');
    expect([...fichiers.keys()].some((c) => c.endsWith('DESSIN-SUR-ANDROID.md'))).toBe(false);
  });

  it('« animation-timeline: scroll() » : l’arrivée de l’animation et sa plage ; une plage sans pixels est dite', () => {
    const { application } = compiler('utiliser style "./essai.css"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n    titre "Accueil"\n');
    const produire = (plage: string) => genererProjetAndroid(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./essai.css', `h1 { animation:retrecir linear both; animation-timeline:scroll(); animation-range:${plage}; }\n@keyframes retrecir { from { opacity:1; } to { transform:scale(.62); opacity:.5; } }`]]) } as never).fichiers;
    expect(String([...produire('0 60px')].find(([c]) => c.endsWith('/StylesDessines.kt'))![1])).toContain('\\"dz\\":{\\"de\\":0,\\"a\\":60,\\"op\\":[1,0.5],\\"sc\\":[1,0.62],\\"ox\\":50,\\"oy\\":50}');
    expect(String(produire('entry 0% exit 50%').get('DESSIN-SUR-ANDROID.md'))).toContain('animation-range');
  });

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile avec Compose', () => {
    const { fichiers } = projet(`    variable onglet = "un"
    variable noms = ["a", "b"]
    variable places = 1
    titre "Serveurs"
    texte "Avant" avec style "chiffre" et style "fort" si theme est sombre
    pour chaque nom dans noms :
        bloc avec style "chiffre" :
            texte "{nom}"
            badge "ok"
    Compte
    icone "plus"
    image "https://exemple.fr/a.png" avec description "Une photo"
    progression 40
    chargement
    graphique en courbe douce et remplie [3, 5, 2] avec couleur rouge et description "Les erreurs"
    graphique en camembert [3, 5, 2] avec description "Les parts"
    compteur places
    bloc avec defilement interne :
        texte "Long"
    formulaire "Entrer" :
        champ email "Adresse"
        champ mot de passe "Secret"
        champ texte long "Note"
        liste deroulante "Choix" parmi ["Haute", "Basse"]
        choix "Taille" parmi ["S", "M"]
        case a cocher "Rester connecté"
        bouton "Envoyer"
    bouton icone "plus" avec nom "Ajouter"
    menu d'options :
        option "Copier" :
            confirmer "Copier ?" avec oui "Oui" et non "Non" :
                afficher reussite "Copié"
    lien "Ici" vers "accueil"
    fenetre "Détails" :
        texte "Plus"
        bouton "Fermer la fenêtre"
    quand l'utilisateur clique sur "Fermer la fenêtre" :
        cacher "Détails"
    quand l'utilisateur clique sur "Ajouter" :
        montrer "Détails"
`, 'composant "Compte" :\n    variable nombre = 0\n    texte "{nombre}"\n    bouton "Plus"\n    quand l\'utilisateur clique sur "Plus" :\n        changer nombre par nombre + 1\n\n');
    expect(compilerCompose(fichiers)).toEqual([]);
  }, 300_000);

  it('l’heure et les icônes du système suivent ce qui est peint derrière elles', () => {
    const { lire } = projet('    texte "Bonjour"\n');
    expect(lire('MainActivity')).toMatch(/enableEdgeToEdge\(\)\s+BarreDEtat\.suivre\(this\)/);
  });

  it('une application sans page dessinée ne change pas', () => {
    const { application } = compiler('page "accueil" :\n    texte "Bonjour"\n');
    const { fichiers } = genererProjetAndroid(application!, { nom: 'essai', source: 'essai.humalis' } as never);
    expect([...fichiers.keys()].filter((c) => /Dessin|BarreDEtat/.test(c))).toEqual([]);
    expect(String([...fichiers].find(([c]) => c.endsWith('MainActivity.kt'))![1])).not.toContain('dessinee');
  });
});
