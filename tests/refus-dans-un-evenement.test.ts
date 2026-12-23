import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';
import { programme } from './analyse/aide.js';

/**
 * « refuser "…" » dans un événement, hors de « essayer » : le guide dit que l'événement s'arrête avec un message.
 * L'application Mac se fermait (« fatalError »), Android et Windows aussi, et le web ne disait rien.
 */
const PAGE = programme(
  'fonction retirer avec solde (nombre) et montant (nombre) rend nombre :',
  '>si montant est superieur a solde :', '>>refuser "Solde insuffisant"', '>rendre solde - montant', '',
  'fonction deux_fois avec solde (nombre) rend nombre :', '>rendre retirer(retirer(solde, 30), 30)', '',
  'page "accueil" :', '>titre "Compte"', '>variable solde = 50', '>variable suite = "rien"', '>texte "Solde : [{solde}] suite : [{suite}]"',
  '>bouton "Direct"', '>quand l\'utilisateur clique sur "Direct" :', '>>changer suite par "avant"', '>>refuser "Renseignez ce champ"', '',
  '>bouton "Fonction"', '>quand l\'utilisateur clique sur "Fonction" :', '>>changer solde par deux_fois(solde)', '>>changer suite par "retire"',
  '>bouton "Permis"', '>quand l\'utilisateur clique sur "Permis" :', '>>changer solde par retirer(solde, 10)', '>>changer suite par "retire"',
  '>bouton "Ensemble"', '>quand l\'utilisateur clique sur "Ensemble" :', '>>en meme temps :', '>>>changer suite par "ensemble"', '>>>refuser "Pas ensemble"', '>>changer suite par "apres"',
  '>bouton "Plus tard"', '>quand l\'utilisateur clique sur "Plus tard" :', '>>apres 0,1 seconde :', '>>>refuser "Trop tard"',
  '>bouton "Rattrape"', '>quand l\'utilisateur clique sur "Rattrape" :', '>>essayer :', '>>>refuser "Doucement"', '>>si erreur :', '>>>changer suite par raison',
  '>formulaire "envoi" :', '>>champ "Ville"', '>>bouton "Envoyer"',
  '>quand le formulaire "envoi" est soumis :', '>>si champ "Ville" est egal a "Lille" :', '>>>refuser "Pas Lille"', '>>changer suite par "envoyee"',
);
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
};
const accueil = (fichiers: Map<string, unknown>) => [...fichiers].filter(([n]) => /PageAccueil\.(swift|kt|cs)$/.test(n)).map(([, v]) => String(v)).join('\n');
/** Le corps d'une fonction du code natif, jusqu'à la suivante. */
const corps = (code: string, nom: string) => code.split(new RegExp(`func ${nom}\\b|fun ${nom}\\b|Task ${nom}\\b`)).at(-1)!.split(/private func|suspend fun|private async Task|\n {4}\w+\(/)[0]!;

describe.skipIf(SANS_NAVIGATEUR)('« refuser » dans un événement : dans un navigateur', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('refus-evenement-web', projetWeb(PAGE)));
    sites.statique = await servir(ecrireStatique('refus-evenement-statique', genererProjetStatique(application(PAGE) as never, options) as never));
    nav = await chromium();
  }, 240_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });

  for (const cible of ['web', 'statique']) {
    it(`${cible} : le message s'affiche et la suite ne s'exécute pas`, async () => {
      const page = await (await nav.newContext()).newPage();
      const fautes: string[] = [];
      page.on('pageerror', (e: Error) => fautes.push(e.message));
      await page.goto(sites[cible]!.url);
      await page.waitForTimeout(300);
      const lire = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
      const cliquer = async (nom: string) => { await page.getByRole('button', { name: nom, exact: true }).click(); await page.waitForTimeout(250); return lire(); };
      let vu = await cliquer('Direct');
      expect(vu).toContain('Renseignez ce champ');
      expect(vu).toContain('suite : [avant]');
      vu = await cliquer('Fonction');
      expect(vu).toContain('Solde insuffisant');
      expect(vu).toContain('Solde : [50] suite : [avant]');
      expect(await cliquer('Permis')).toContain('Solde : [40] suite : [retire]');
      vu = await cliquer('Ensemble');
      expect(vu).toContain('Pas ensemble');
      expect(vu).toContain('suite : [ensemble]');
      expect(await cliquer('Plus tard')).toContain('Trop tard');
      expect(await cliquer('Rattrape')).toContain('suite : [Doucement]');
      // Un formulaire refusé garde ce qui est écrit.
      await page.getByLabel('Ville').fill('Lille');
      vu = await cliquer('Envoyer');
      expect(vu).toContain('Pas Lille');
      expect(vu).toContain('suite : [Doucement]');
      expect(await page.getByLabel('Ville').inputValue()).toBe('Lille');
      await page.getByLabel('Ville').fill('Lyon');
      expect(await cliquer('Envoyer')).toContain('suite : [envoyee]');
      expect(await page.getByLabel('Ville').inputValue()).toBe('');
      expect(fautes).toEqual([]);
    }, 60_000);
  }
});

describe('« refuser » dans un événement : natif', () => {
  it('Swift : jamais « fatalError » ni « try! » ; le message, puis l’arrêt', () => {
    const code = accueil(genererProjetApple(application(PAGE), options).fichiers);
    expect(code).not.toMatch(/fatalError|try!/);
    for (const nom of ['quandCliqueDirect', 'quandCliqueFonction', 'quandCliqueEnsemble']) expect(corps(code, nom)).toMatch(/\} catch \{\s+if Task\.isCancelled \{ return \}\s+let raison = raisonDe\(error\)\s+Messages\.commun\.afficher\(raison, \.erreur\)\s+return\s+\}/);
    // Un « essayer » écrit par la personne reste seul.
    expect(corps(code, 'quandCliqueRattrape')).not.toContain('Messages');
  });
  it('Kotlin et C# : l’erreur est rattrapée et dite', () => {
    const kotlin = accueil(genererProjetAndroid(application(PAGE), options).fichiers), cs = accueil(genererProjetWindows(application(PAGE), options).fichiers);
    for (const nom of ['quandCliqueDirect', 'quandCliqueFonction']) expect(corps(kotlin, nom)).toMatch(/catch \(erreur\d+: Exception\)[\s\S]*Messages\.afficher\(texte\(raisonErreur\d+\), "erreur"\)\s+return/);
    for (const nom of ['QuandCliqueBoutonDirect', 'QuandCliqueBoutonFonction']) expect(corps(cs, nom)).toMatch(/catch \(Exception hErreur\d+\)[\s\S]*Messages\.Afficher\(V\.T\(hRaison\d+\), "erreur"\);\s+return;/);
  });
  it('un envoi garde son propre message : le refus écrit autour ne change pas sa forme', () => {
    const code = accueil(genererProjetApple(application(programme(
      'source "s" :', '>adresse "https://s.exemple.org"', '>donnee note :', '>>titre : texte', '>route "notes" :', '>>creer note', '',
      'page "accueil" :', '>titre "A"', '>champ "Titre"', '>bouton "Envoyer"', '>quand l\'utilisateur clique sur "Envoyer" :',
      '>>si champ "Titre" est vide :', '>>>refuser "Un titre"', '>>envoyer requete vers "notes" de la source "s" avec titre = champ "Titre"', '>>afficher "Envoyée"')), options).fichiers);
    expect(corps(code, 'quandCliqueEnvoyer')).toMatch(/guard await Serveur\.commun\.appelReussi[\s\S]*else \{ return \}/);
  });
  it('C# : un refus plus tard, dans un « si erreur », ne déclare pas deux fois le même nom', () => {
    const cs = accueil(genererProjetWindows(application(programme('page "accueil" :', '>titre "A"', '>variable x = ""', '>texte x', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :',
      '>>essayer :', '>>>refuser "un"', '>>si erreur :', '>>>changer x par raison', '>>>apres 1 seconde :', '>>>>refuser "deux"')), options).fichiers);
    const noms = [...cs.matchAll(/object\? (\w+) = hErreur/g)].map((m) => m[1]);
    expect(noms).toHaveLength(2);
    expect(new Set(noms).size).toBe(2);
  });
});
