import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { pageJouable } from './aide-page-web.js';
import { programme } from './analyse/aide.js';

/**
 * Deux demandes remplissent la même variable, la première est lente : sa réponse arrivait après la seconde et la remplaçait (on
 * change d'organisation, l'écran montre les serveurs de l'ancienne). Seule la dernière demande partie écrit la valeur et son état.
 */
const SOURCE = ['source "s" :', '>adresse "https://api.exemple.org"', '>donnee bilan :', '>>nom : texte', '>route "bilans/:org" :', '>>lire un bilan', ''];
const PAGE = programme(...SOURCE, 'page "accueil" :', '>titre "T"', '>variable org = "lente"', '>variable vue = rien',
  '>quand la page se charge :', '>>envoyer requete vers "bilans/{org}" de la source "s" dans vue',
  '>si vue est en chargement :', '>>texte "…"',
  '>bouton "Changer"', '>quand l\'utilisateur clique sur "Changer" :', '>>changer org par "rapide"', '>>envoyer requete vers "bilans/{org}" de la source "s" dans vue',
  '>bouton "Lire"', '>quand l\'utilisateur clique sur "Lire" :', '>>si vue est en chargement :', '>>>afficher "en chargement"', '>>sinon :', '>>>si vue est different de rien :', '>>>>afficher "{vue.nom}"');
afterEach(() => { vi.unstubAllGlobals(); });

describe('une réponse en retard n’écrase pas la bonne', () => {
  it('web, exécuté : la page se charge lentement, on change d’organisation pendant ce temps', async () => {
    const p = await pageJouable(PAGE, (_m, chemin) => (chemin.endsWith('/lente') ? { corps: { nom: 'ancienne' }, attente: 60 } : { corps: { nom: 'nouvelle' } }));
    const chargement = p.charger();
    await new Promise((fin) => setTimeout(fin, 5));
    await p.jouer('quandCliqueChanger');
    expect(await p.jouer('quandCliqueLire')).toEqual(['info nouvelle']);
    await chargement;
    // La réponse lente est arrivée ensuite : elle n'écrit ni la valeur, ni l'état « en chargement ».
    expect(await p.jouer('quandCliqueLire')).toEqual(['info nouvelle']);
  });

  it('web, exécuté : une réponse lente ne remet pas « en chargement » après la bonne', async () => {
    const p = await pageJouable(PAGE, (_m, chemin) => (chemin.endsWith('/lente') ? { statut: 500, attente: 60 } : { corps: { nom: 'nouvelle' } }));
    const chargement = p.charger();
    await new Promise((fin) => setTimeout(fin, 5));
    await p.jouer('quandCliqueChanger');
    await chargement;
    expect(await p.jouer('quandCliqueLire')).toEqual(['info nouvelle']);
  });

  const PARTAGE = programme(...SOURCE, 'variable accueil = rien avec partagee', 'variable org = "a" avec partagee', '',
    'composant "Haut" :', '>quand la page se charge :', '>>envoyer requete vers "bilans/{org}" de la source "s" dans accueil', '>texte "h"', '',
    'composant "Bas" :', '>bouton "Changer"', '>quand l\'utilisateur clique sur "Changer" :', '>>changer org par "b"', '>>envoyer requete vers "bilans/{org}" de la source "s" dans accueil', '',
    'page "accueil" :', '>titre "T"', '>Haut', '>Bas');
  const r = compiler(PARTAGE);
  const options = { nom: 'Essai', source: 'a.humalis' };
  const tout = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');
  it('une variable partagée : un seul registre, quel que soit le composant qui demande', () => {
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const web = tout(genererProjetMoteur(r.application!, { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' }), /composants\.js$/);
    // La boîte partagée elle-même sert de clé : la même dans les deux composants.
    expect(web.match(/derniereRequete\(accueil\)/g)!.length).toBe(2);
    const swift = tout(genererProjetApple(r.application as never, options).fichiers, /Composant(Haut|Bas)\.swift$/);
    expect(swift.match(/JetonsRequetes\.partages\.nouveau\("accueil", "s", /g)!.length).toBe(2);
    expect(swift).toMatch(/JetonsRequetes\.partages\.prendre\("accueil", jeton\d+\)/);
    const kotlin = tout(genererProjetAndroid(r.application as never, options).fichiers, /Composant(Haut|Bas)\.kt$/);
    expect(kotlin.match(/JetonsRequetes\.partages\.nouveau\("accueil", "s", /g)!.length).toBe(2);
    const cs = tout(genererProjetWindows(r.application as never, options).fichiers, /Composant(Haut|Bas)\.cs$/);
    expect(cs.match(/Jeton\("partage:accueil"\)/g)!.length).toBeGreaterThanOrEqual(2);
  });
  it('une variable d’une vue : son propre registre, une variable suivie ne change d’état que pour la dernière demande', () => {
    const p = compiler(PAGE);
    const swift = tout(genererProjetApple(p.application as never, options).fichiers, /PageAccueil\.swift$/);
    expect(swift).toMatch(/suivi: \{ if jetons\.estDernier\("vue", jeton\d+\) \{ etatVue = \$0 \} \}/);
    expect(swift).toContain('@State private var jetons = JetonsRequetes()');
    const kotlin = tout(genererProjetAndroid(p.application as never, options).fichiers, /PageAccueil\.kt$/);
    expect(kotlin).toMatch(/suivi = \{ if \(jetons\.estDernier\("vue", jeton\d+\)\) etatVue = it \}/);
    const cs = tout(genererProjetWindows(p.application as never, options).fichiers, /PageAccueil\.cs$/);
    expect(cs).toMatch(/suivi: Etat\("vue"\)\.Si\(\(\) => EstDernier\("vue", hJeton\d+\)\)/);
  });
});
