/** « relire apres 1 minute » et « relire la page » : la durée pendant laquelle une page revue ne demande rien, et la forcer. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { programme } from './analyse/aide.js';
import { PAGE_KOTLIN } from './aide-page-kotlin.js';
import { pageJouable } from './aide-page-web.js';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { jouerKotlin, jvm } from './aide-serveur-natif.js';

const messages = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`).join('\n');
const bloc = (...lignes: string[]) => programme("pages gardees sur l'appareil :", ...lignes.map((l) => `>${l}`), '', 'page "accueil" :', '>titre "A"');

describe('« relire apres »', () => {
  it.each([['30 secondes', 30_000], ['1 minute', 60_000], ['1,5 minute', 90_000], ['2 heures', 7_200_000], ['24 heures', 86_400_000]])('%s', (duree, ms) => {
    const r = compiler(bloc('preparer "accueil"', `relire apres ${duree}`));
    expect(messages(bloc(`relire apres ${duree}`))).toBe('');
    expect(r.application!.pagesGardees).toEqual({ preparer: ['accueil'], jamais: [], relireApres: ms, ligne: 1 });
  });
  it.each([
    ['sans durée', ['relire'], '2 : sous « pages gardees sur l’appareil », « relire » attend une durée'],
    ['sans unité', ['relire apres 30'], '2 : « relire apres » attend un nombre et son unité'],
    ['trop court', ['relire apres 200 millisecondes'], 'va d’une seconde à 24 heures'],
    ['trop long', ['relire apres 25 heures'], 'va d’une seconde à 24 heures'],
    ['deux fois', ['relire apres 1 minute', 'relire apres 2 minutes'], '3 : « relire apres » est déjà écrit (ligne 2)'],
    ['un mot de trop', ['relire apres 1 minute environ'], 'rien ne suit la durée'],
  ])('%s', (_, lignes, attendu) => expect(messages(bloc(...lignes))).toContain(attendu));
});

describe('« relire la page »', () => {
  const page = (...lignes: string[]) => programme('page "accueil" :', '>titre "A"', ...lignes);
  it('dans un clic', () => expect(messages(page('>bouton "Actualiser"', '>quand l\'utilisateur clique sur "Actualiser" :', '>>relire la page'))).toBe(''));
  it('hors d’un événement', () => expect(messages(page('>relire la page'))).toContain('relire la page'));
  it('dans son propre chargement', () => expect(messages(page('>quand la page se charge :', '>>relire la page'))).toContain('elle se relirait sans fin'));
  it('« relire » reste un nom', () => expect(messages(page('>variable relire = 1', '>texte "{relire}"'))).toBe(''));
});

/** L'atelier des essais, avec une durée, et un bouton qui force. */
const PHRASE = "pages gardees sur l'appareil\n";
const avecDuree = (base: string, relit = true, duree = "pages gardees sur l'appareil :\n    relire apres 1 minute\n") =>
  atelier(base).replace(PHRASE, () => duree) + (relit ? '\n    bouton "Actualiser"\n    quand l\'utilisateur clique sur "Actualiser" :\n        relire la page\n' : '');

describe('le code produit', () => {
  const o = { nom: 'Essai', source: 'a.humalis' };
  const produire = (source: string) => {
    const a = (cible: 'ios' | 'android' | 'windows' | 'web') => { const r = compiler(source); expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]); return pourLaCible(r.application!, cible); };
    const lire = (f: Map<string, unknown>) => (fin: string) => String([...f].find(([n]) => n.endsWith(fin))?.[1] ?? '');
    return { apple: lire(genererProjetApple(a('ios'), o).fichiers), android: lire(genererProjetAndroid(a('android'), o).fichiers), windows: lire(genererProjetWindows(a('windows'), o).fichiers), web: lire(genererProjetMoteur(a('web'), o)) };
  };
  it('la durée est celle qui est écrite, sur chaque plateforme', () => {
    const p = produire(avecDuree('https://api.exemple.fr'));
    expect(p.apple('LecturesGardees.swift')).toContain('static var fraicheur: TimeInterval = 60\n');
    expect(p.android('LecturesGardees.kt')).toContain('var fraicheur = 60000L');
    expect(p.windows('LecturesGardees.cs')).toContain('Fraicheur = TimeSpan.FromMilliseconds(60000);');
    expect(p.web('humalis/serveur.js')).toContain('Date.now() - lueA < 60000');
  });
  it('« relire la page » refait chaque chargement', () => {
    const p = produire(avecDuree('https://api.exemple.fr'));
    expect(p.apple('PageAccueil.swift')).toContain('.tacheHumalis(id: RelectureHumalis.commun.tour, auRetour: true)');
    expect(p.android('PageAccueil.kt')).toContain('LaunchedEffect(toursDePageHumalis(), RelectureHumalis.tour)');
    expect(p.windows('PageAccueil.cs')).toContain('SeRelire();');
    expect(p.web('couches/accueil.js')).toContain('seRelire(auChargement);');
  });
  it('sans les phrases, rien de plus', () => {
    const p = produire(atelier('https://api.exemple.fr'));
    expect(p.apple('Relecture.swift') + p.android('Relecture.kt')).toBe('');
    expect(p.apple('LecturesGardees.swift')).toContain('static var fraicheur: TimeInterval = 2\n');
    expect(p.windows('Systeme.cs')).not.toContain('SeRelire');
    expect(p.web('humalis/serveur.js')).not.toContain('neufDepuis');
    expect(p.web('humalis/outils.js')).not.toContain('relireLaPage');
  });
  it('une minuterie du chargement remplace celle du tour d’avant', () => {
    const source = programme('page "accueil" :', '>titre "A"', '>variable n = 0', '>quand la page se charge :', '>>toutes les 5 secondes :', '>>>changer n par n + 1', '>bouton "Actualiser"', '>quand l\'utilisateur clique sur "Actualiser" :', '>>relire la page', '>texte "{n}"');
    const p = produire(source);
    if (/planifierAuDepart/.test(p.web('couches/accueil.js'))) expect(p.web('couches/accueil.js')).toMatch(/function auChargement\(\) \{\n\s*planifierAuDepart\.arreter\(\);/);
    expect(p.windows('PageAccueil.cs')).not.toMatch(/async Task Chargement\w*\(\)[\s\S]*?\bArreter\(\w*[mM]inuterie/);
  });
});

describe('devant un vrai serveur', () => {
  let s: ServeurCoupe;
  const vrai = globalThis.fetch;
  beforeEach(async () => { s = await serveurCoupe(); });
  afterEach(async () => { vi.unstubAllGlobals(); globalThis.fetch = vrai; await s.couper().catch(() => {}); });
  const comptes: number[] = [];
  const lectures = () => s.recus.filter((r) => r.methode === 'GET').length;

  it('le web : revue dans la minute, la page ne demande rien ; un envoi, ou « relire la page », et elle demande', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('addEventListener', () => {});
    const p = await pageJouable(avecDuree(s.base), () => ({}), 'accueil', undefined, { cookie: () => 'qui=ada', garde: new Map() });
    await p.preparer();
    await p.charger();
    expect(lectures()).toBe(3);
    await p.charger();
    expect(lectures()).toBe(3);
    await p.jouer('quandCliqueActualiser');
    expect(lectures()).toBe(6);
    await p.charger();
    expect(lectures()).toBe(6);
    p.boites[0]!.v = 'Lin';
    await p.jouer('quandCliqueChanger');
    await p.charger();
    expect(lectures()).toBe(9);
  }, 30_000);

  it.skipIf('raison' in jvm)('Android : la même chose (exécuté)', async () => {
    const application = pourLaCible(compiler(avecDuree(s.base, false)).application!, 'android');
    const lues = await jouerKotlin(application, s.base, `${PAGE_KOTLIN}
    ouvrirCompte("ada")
    val p = Page(); p.charger(); demander("compter"); attendre(2500)
    val q = Page(); q.charger(); attendre(300); demander("compter")
    LecturesGardees.demanderDuNeuf(); val r = Page(); r.charger(); attendre(400); demander("compter")
    ecrit(r.vue)`, { compter: () => { comptes.push(lectures()); } });
    expect(lues).toEqual(['ada au départ, 3 non lues, a1 a2 a3']);
    expect(comptes).toEqual([3, 3, 6]);
  }, 240_000);
});
