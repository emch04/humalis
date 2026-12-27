/**
 * Un mot du langage sans couleur se voit dès qu'on ouvre un fichier. Avant la 1.6.0, la grammaire ne connaissait que les
 * mots du lexer : 38 % des lignes du guide commençaient par un mot sans couleur (« route », « fonction », « optimiser »…).
 * Cet essai lit toutes les lignes des guides et des exemples : un mot nouveau du langage, documenté mais pas colorié, le
 * fait échouer.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { colorier, porteeDe, racine, type JetonColorie } from './aide-grammaire.js';

const depot = join(racine, '..', '..');
const MOT = /^(keyword|support|constant\.language)\./;
const nom = (j: JetonColorie | undefined) => j && porteeDe(j);

/** Les programmes des guides, de la page d'exemples et du dossier exemples/. */
function programmes(): [string, string][] {
  const liste: [string, string][] = [];
  for (const f of ['docs/guide.md', 'docs/guide.en.md', 'docs/exemples.md'])
    [...readFileSync(join(depot, f), 'utf8').matchAll(/```humalis\n([\s\S]*?)```/g)].forEach((m, i) => liste.push([`${f} (bloc ${i + 1})`, m[1]!]));
  for (const f of readdirSync(join(depot, 'exemples'), { recursive: true, encoding: 'utf8' }))
    if (f.endsWith('.humalis') && !f.includes('node_modules')) liste.push([`exemples/${f}`, readFileSync(join(depot, 'exemples', f), 'utf8')]);
  return liste;
}

/** Les noms que l'auteur d'un exemple a choisis (un champ, une pièce de robot) ; un composant à lui prend une majuscule, comme le SQL. */
const NOMS_DES_EXEMPLES = new Set(['name', 'atelier']);
/** « voyant sur la broche 2 » : le début de la ligne est le nom de l'appareil branché. */
const BRANCHEMENT = /^\s*[\p{L}_][\p{L}\d_]*\s+sur\s+(?:la\s+broche|le\s+bus)\b/u;
/** « directeur et enseignant peuvent lire eleve » : la ligne commence par des rôles que l'auteur a nommés. */
const ROLES = /^\s*[\p{L}_][\p{L}\d_]*(?:\s+et\s+[\p{L}_][\p{L}\d_]*)*\s+(?:peut|peuvent)\b/u;
const simple = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

describe('grammaire : chaque phrase du langage est coloriée', () => {
  it('le premier mot de chaque ligne des guides et des exemples a une couleur', async () => {
    const sans = new Map<string, string>(); let total = 0;
    for (const [ou, source] of programmes()) {
      const texte = source.split('\n');
      (await colorier(source)).forEach((jetons, i) => {
        const ligne = texte[i]!;
        // Un nom qu'on règle, qu'on appelle ou qu'on déclare n'est pas un mot du langage : « total = 3 », « panier.ajouter », « prix : nombre ».
        if (/^\s*[\p{L}_][\p{L}\d_]*\s*(?:=|\+=|-=|\(|\.|\[|:\s*[^\s#])/u.test(ligne)) return;
        if (BRANCHEMENT.test(ligne) || ROLES.test(ligne)) return;
        const premier = /^\s*([\p{L}_][\p{L}\d_]*)/u.exec(ligne); if (!premier) return;
        const debut = premier[0].length - premier[1]!.length; let place = 0;
        const jeton = jetons.find((j) => { const ici = place <= debut && debut < place + j.texte.length; place += j.texte.length; return ici; })!;
        if (jeton.portees.some((p) => p.startsWith('string.') || p.startsWith('source.css'))) return; // un bloc « code » ou « style »
        total++;
        const composant = /^\p{Lu}/u.test(premier[1]!);
        if (!MOT.test(nom(jeton) ?? '') && !composant && !NOMS_DES_EXEMPLES.has(simple(premier[1]!))) sans.set(simple(premier[1]!), `${ou} : ${ligne.trim().slice(0, 70)}`);
      });
    }
    expect(total).toBeGreaterThan(6000);
    expect(Object.fromEntries(sans)).toEqual({});
  });

  it.each([
    ['optimiser :', ['optimiser']],
    ['    agent "coach" avec ia "locale" :', ['agent', 'avec']],
    ['        transcrire note dans texte_dit', ['transcrire', 'dans']],
    ['    route "/ventes" :', ['route']],
    ['fonction total(a, b) :', ['fonction']],
    ['donnée produit :', ['donnée']],
    ['        Planifier emploi du temps :', ['Planifier emploi du temps']],
    ['        parler à agent "x" dans r', ['parler à agent', 'dans']],
    ['    si x est vide et tout le monde peut lire', ['tout le monde']],
    ['    gerant peut lire et modifier si x', ['peut', 'lire', 'et', 'modifier']],
    ['    toutes les 10 secondes :', ['toutes', '10', 'secondes']],
    ['fonction prix(a) rend nombre :', ['rend', 'nombre']],
    ['    texte "Bonjour" avec couleur rouge et taille grande', ['couleur', 'rouge', 'taille', 'grande']],
  ])('%s', async (ligne, mots) => {
    const [jetons] = await colorier(ligne);
    for (const mot of mots) expect([mot, nom(jetons!.find((j) => j.texte.trim() === mot))]).toEqual([mot, expect.stringMatching(/^\d/.test(mot) ? /^constant\.numeric/ : MOT)]);
  });

  it.each([
    ['    couleur = 3', 'couleur'], ['    route += 1', 'route'], ['    fonction.lancer', 'fonction'], ['    plan(3)', 'plan'],
    ['    couleur : texte', 'couleur'], ['    sequence : nombre au plus 5', 'sequence'], ['    variable route = 2', 'route'], ['    texte agent', 'agent'],
    ['    optimiseur "x"', 'optimiseur'], ['    envoyer vers "a" avec prix et nom', 'nom'], ['    variable secondes = 3', 'secondes'], ['    Fiche avec nom "Livre"', 'Fiche'], ['    Carte', 'Carte'], ['    variable depuis = 3', 'depuis'], ['    changer secondes par 2', 'secondes'], ['    agent_42 "x"', 'agent_42'],
  ])('un nom reste un nom : %s', async (ligne, mot) => {
    const [jetons] = await colorier(ligne);
    expect(jetons!.filter((j) => j.texte.includes(mot)).map(nom)).not.toContainEqual(expect.stringMatching(MOT));
  });

  it('une page de 20 000 lignes se colorie vite', async () => {
    const lignes = ['    texte "Bonjour {nom}" avec couleur rouge et taille grande', '    total = prix * quantite + remise', '    si total est superieur a 10 et client est vide :', '        afficher un message tres long sans aucun mot connu ici'];
    const source = Array.from({ length: 20_000 }, (_, i) => lignes[i % 4]).join('\n');
    await colorier('x'); const debut = performance.now(); await colorier(source);
    expect(performance.now() - debut).toBeLessThan(6000);
  }, 60_000);
});
