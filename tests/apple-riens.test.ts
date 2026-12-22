import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { programme } from './analyse/aide.js';

/**
 * Une valeur absente (« null » d'une API, « variable accueil = rien », un composant qui reçoit « rien ») restait invisible en
 * Swift : le champ devenait un texte vide, « si analyse est rien » devenait « if false », et l'écran montrait une fiche vide.
 */
const SOURCE = programme(
  'variable accueil = rien avec partagee', '',
  'source "suivi" :', '>adresse "https://api.exemple.org"',
  '>donnee cause_lue :', '>>titre : texte', '>>cause : texte', '>>total : nombre', '>>relue : booleen', '>>lieu : lieu_lu',
  '>donnee lieu_lu :', '>>ville : texte',
  '>donnee analyse_lue :', '>>nom : texte', '>>detail : cause_lue', '>>suite : cause_lue',
  '>route "analyses" :', '>>lire une analyse_lue', '',
  'fonction titre_clair avec titre (texte) et phrase (texte) :', '>si phrase n\'est pas rien :', '>>rendre phrase', '>rendre titre', '',
  'composant "Cause" :', '>parametre analyse', '>calcul total_lu = analyse.total',
  '>si analyse est rien :', '>>texte "Pas encore"',
  '>sinon :',
  '>>si analyse.cause est rien :', '>>>texte "Cherche"',
  '>>sinon :', '>>>texte analyse.cause',
  '>>si total_lu n\'est pas rien :', '>>>texte "total {total_lu}"',
  '>>si analyse.relue est different de rien :', '>>>texte "relue"',
  '>>si analyse.lieu est rien :', '>>>texte "nulle part"',
  '>>texte titre_clair(analyse.titre, analyse.cause)', '',
  'composant "Relais" :', '>parametre detail', '>Cause avec analyse detail', '',
  'page "accueil" :', '>titre "Essai"',
  '>quand la page se charge :', '>>envoyer requete vers "analyses" de la source "suivi" dans accueil',
  '>si accueil est rien :', '>>texte "Attente"',
  '>sinon :', '>>Relais avec detail accueil.detail', '>>Cause avec analyse accueil.suite', '>>texte accueil.nom',
  '>texte titre_clair("seul", rien)',
  '>bouton "Vider"', '>quand l\'utilisateur clique sur "Vider" :', '>>changer accueil par rien',
);
const produit = (cible: typeof genererProjetAndroid | typeof genererProjetApple | typeof genererProjetWindows, source = SOURCE) => {
  const c = compiler(source);
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const r = cible(c.application! as never, { nom: 'Essai', source: 'a.humalis' } as never);
  return (motif: RegExp) => [...r.fichiers].find(([n]) => motif.test(n))![1] as string;
};
const complet = { titre: 'T', cause: 'Disque plein', total: 0, relue: false, lieu: { ville: 'Lyon' } };

describe('Apple : ce qui est comparé à « rien » peut vraiment être rien', () => {
  it('aucune condition figée, et ce que personne ne compare garde sa valeur simple', () => {
    const lire = produit(genererProjetApple);
    const tout = [/ComposantCause\.swift$/, /ComposantRelais\.swift$/, /PageAccueil\.swift$/, /Fonctions\.swift$/, /Partage\.swift$/].map(lire).join('\n');
    expect(tout).not.toMatch(/\(false\)|\bif (true|false)\b|nil \?\?/);
    expect(lire(/Partage\.swift$/)).toContain('var accueil: AnalyseLue? = nil');
    // Le composant du milieu ne compare rien lui-même : il transmet l'absence.
    expect(lire(/ComposantRelais\.swift$/)).toContain('let detail: CauseLue?');
    expect(lire(/Donnees\.swift$/)).toContain('var titre: String = ""');
    expect(lire(/Donnees\.swift$/)).toContain('var id: String = ""');
  });

  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('exécuté : null, champ absent, fiche absente, zéro et faux ne se confondent pas', () => {
    const lire = produit(genererProjetApple);
    const valeurs = lire(/\/Valeurs\.swift$/);
    const d = mkdtempSync(join(tmpdir(), 'humalis-riens-'));
    /** La vue telle qu'elle est écrite, où chaque texte montré est noté et chaque composant joué. */
    const vue = (nom: string) => lire(new RegExp(`${nom}\\.swift$`)).replace(/^[\s\S]*?struct \w+: View \{/, `struct ${nom} {`)
      .replace(/^\s*#sourceLocation.*\n/gm, '').replace(/^\s*\.(accessibility|environment).*\n/gm, '')
      .replace('var body: some View {', 'func jouer() {').replace('Group {', 'do {')
      .replace(/Text\(verbatim: (.*)\)$/gm, 'montrer($1)').replace(/^(\s*Composant\w+\(.*\))$/gm, '$1.jouer()');
    try {
      const debut = valeurs.indexOf('// ─── Décimaux exacts et octets');
      const fin = valeurs.indexOf('// ───', debut + 10);
      writeFileSync(join(d, 'Donnees.swift'), lire(/\/Donnees\.swift$/));
      writeFileSync(join(d, 'Vues.swift'), `import Foundation\nnonisolated(unsafe) var lus: [String] = []\nfunc montrer(_ t: String) { lus.append(t) }\n${vue('ComposantCause')}\n${vue('ComposantRelais')}\n${lire(/\/Fonctions\.swift$/).replace('import SwiftUI', '').replaceAll('@MainActor ', '').replace(/^\s*#sourceLocation.*\n/gm, '')}`);
      writeFileSync(join(d, 'Valeurs.swift'), `import Foundation
func formaterNombre(_ v: Double?) -> String { v.map { String($0) } ?? "" }
func formaterNombre(_ v: Int) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }
${valeurs.slice(valeurs.indexOf('protocol AffichableHumalis'), valeurs.indexOf('// ─── Listes et nombres'))}
${valeurs.slice(debut, fin === -1 ? undefined : fin)}
${/func texteNombreJsHumalis[\s\S]*?\n\}\n/.exec(valeurs)![0]}`);
      const cas = [complet, { ...complet, cause: null, total: null, relue: null, lieu: null }, { titre: 'T' }, null, { ...complet, cause: '' }];
      writeFileSync(join(d, 'main.swift'), `import Foundation
for json in ${JSON.stringify(cas.map((detail) => JSON.stringify({ nom: 'N', detail })))} {
  let a = try! JSONDecoder().decode(AnalyseLue.self, from: Data(json.utf8))
  lus = []
  ComposantRelais(detail: a.detail).jouer()
  print(lus.joined(separator: "|"))
}
print(texteDe(titreClair(titre: "seul", phrase: nil)))
`);
      const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), 'Valeurs.swift', 'Donnees.swift', 'Vues.swift', 'main.swift', '-o', 'essai'], { cwd: d, encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
      expect(r.stderr).not.toContain('will never be executed');
      expect(spawnSync(join(d, 'essai'), { encoding: 'utf8' }).stdout.split('\n').slice(0, -1)).toEqual([
        'Disque plein|total 0.0|relue|Disque plein',
        'Cherche|nulle part|T',
        'Cherche|nulle part|T',
        'Pas encore',
        // Un texte vide n'est pas « rien » : l'API l'a donné.
        '|total 0.0|relue|',
        'seul',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);

  it('« changer lot.phrase par rien » : le champ se vide vraiment, dans une fiche qui peut manquer ou non', () => {
    const lire = produit(genererProjetApple, SOURCE.replace('changer accueil par rien', 'si accueil est different de rien :\n            changer accueil.nom par rien'));
    expect(lire(/PageAccueil\.swift$/)).toContain('Partage.commun.accueil?.nom = nil');
    expect(lire(/Donnees\.swift$/)).toContain('var nom: String? = nil');
  });

  it('une fonction passée comme valeur transmet l’absence', () => {
    const lire = produit(genererProjetApple, programme('fonction clair avec phrase (texte) :', '>si phrase est rien :', '>>rendre "vide"', '>rendre phrase', '', 'page "accueil" :', '>titre "Essai"', '>texte appliquer(clair, "a")', '', 'fonction appliquer avec regle (fonction) et mot (texte) :', '>rendre regle(mot)'));
    expect(lire(/PageAccueil\.swift$/)).toMatch(/clair\(phrase: \w+\[0\]\.estRien \? nil : \w+\[0\]\.enTexte\)/);
  });

  it('« changer note par rien » et « (texte ou rien) » : l’absence passe aussi', () => {
    const lire = produit(genererProjetApple, programme('fonction clair avec phrase (texte ou rien) :', '>si phrase est rien :', '>>rendre "vide"', '>rendre "plein"', '', 'page "accueil" :', '>titre "Essai"', '>variable note = "x"', '>texte clair(note)', '>bouton "Vider"', '>quand l\'utilisateur clique sur "Vider" :', '>>changer note par rien'));
    const page = lire(/PageAccueil\.swift$/);
    expect(page).toContain('private var note: String? = "x"');
    expect(page).toContain('note = nil');
    expect(page).toContain('clair(phrase: note)');
  });
});

describe('Android et Windows gardaient déjà l’absence', () => {
  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin, exécuté', () => {
    if ('raison' in jvm) return;
    const d = mkdtempSync(join(tmpdir(), 'humalis-riens-kt-'));
    try {
      const fonction = /fun titreClair[\s\S]*?\n\}/.exec(produit(genererProjetAndroid)(/Fonctions\.kt$/))![0];
      writeFileSync(join(d, 'Essai.kt'), `${fonction}\nfun main() { println(titreClair("seul", null)); println(titreClair("seul", "dit")) }\n`);
      const r = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Essai.kt'], { cwd: d, encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
      expect(spawnSync(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), 'EssaiKt'], { cwd: d, encoding: 'utf8' }).stdout.trim().split(/\r?\n/)).toEqual(['seul', 'dit']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
  it('C# : la comparaison porte sur la valeur reçue', () => {
    const lire = produit(genererProjetWindows);
    expect(lire(/ComposantCause\.cs$/)).toContain('analyse() is null');
    expect(lire(/Fonctions\.cs$/)).toContain('object? phrase');
  });
});

/** « variable pire = rien », changée dans une boucle, puis rendue : la valeur souple prend le type annoncé, Swift refusait le retour. */
it('Apple : une variable partie de « rien » et rendue prend le type de la fonction', () => {
  const source = programme(
    'source "atelier" :', '>adresse "https://api.exemple.org"', '>donnee Commande :', '>>nom : texte', '>>retard : nombre', '>route "commandes" :', '>>lire une liste de Commande', '',
    'fonction plus_tardive avec commandes (liste de Commande) rend Commande ou rien :', '>variable pire = rien', '>pour chaque c dans commandes :', '>>si pire est rien :', '>>>changer pire par c', '>>sinon :', '>>>si c.retard est superieur a pire.retard :', '>>>>changer pire par c', '>rendre pire', '',
    'page "accueil" :', '>titre "Accueil"', '>variable commandes = []', '>quand la page se charge :', '>>envoyer requete vers "commandes" de la source "atelier" dans commandes', '>calcul pire = plus_tardive(commandes)', '>si pire n\'est pas rien :', '>>texte pire.nom',
  );
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis' });
  const code = [...fichiers].filter(([n]) => n.endsWith('.swift')).map(([, c]) => String(c)).find((c) => c.includes('func plusTardive'))!;
  expect(code).toMatch(/func plusTardive\(commandes: \[Commande\]\) -> Commande\?/);
  expect(code).toMatch(/return pire\.map \{ \$0\.converti\(sinon: Commande\(\)\) \}/);
});

/** « cle_commande » du programme et la clé de la ligne « commande » avaient le même nom en Swift : la ligne cachait la fonction. */
it('Apple : une fonction du programme garde son nom dans une boucle qui en ferait un semblable', () => {
  const r = compiler(programme('fonction cle_commande avec commande (texte) rend texte :', '>rendre "c-{commande}"', '', 'page "accueil" :', '>titre "Accueil"', '>variable commandes = ["a", "b"]', '>pour chaque commande dans commandes :', '>>texte cle_commande(commande)'));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const page = String(genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis' }).fichiers.get('Essai/Pages/PageAccueil.swift'));
  expect(page).toContain('cleCommande(commande: commande)');
  expect(page).toMatch(/commande, totalCommande, cleCommandeHumalis in/);
});
