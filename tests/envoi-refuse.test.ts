import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { pageJouable, type Reponse } from './aide-page-web.js';
import { programme } from './analyse/aide.js';

/**
 * « envoyer requete vers "avis" avec note = 5 » puis « afficher reussite "Merci" » : le serveur refuse, l'erreur s'affiche,
 * et « Merci » s'affichait aussi. Après un envoi refusé, la suite de l'événement ne s'exécute pas ; « essayer » la garde.
 */
const ACTIONS: Record<string, string[]> = {
  envoyer: ['envoyer requete vers "avis" avec note = 5'],
  envoyerdans: ['envoyer requete vers "avis" avec note = 5 dans recu'],
  boucle: ['pour chaque celui dans [1, 2, 3] :', '>envoyer requete vers "avis" avec note = celui'],
  confirme: ['confirmer "Sûr ?" :', '>envoyer requete vers "avis" avec note = 5'],
  condition: ['si vrai est vrai :', '>envoyer requete vers "avis" avec note = 5'],
  ensemble: ['en meme temps :', '>envoyer requete vers "avis" avec note = 5', '>envoyer requete vers "avis" avec note = 6'],
  modifier: ['modifier recu dans "avis" avec note = 4'],
  supprimer: ['supprimer recu de "avis"'],
  faire: ['faire "valider" sur recu'],
  fichier: ['envoyer fichier choisie vers "photos"'],
  source: ['envoyer requete vers "notes" de la source "suivi" avec titre = "x"'],
};
const Maj = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const evenement = (nom: string, corps: string[]) => [`>bouton "${Maj(nom)}"`, `>quand l'utilisateur clique sur "${Maj(nom)}" :`, ...corps.map((l) => `>>${l}`)];
const SOURCE = (lignes: string[], natif = false) => programme(
  'serveur "boutique" :', '>donnee avis :', '>>note : nombre', '>donnee photo :', '>>image_recue : fichier accepte images avec maximum 5 Mo', '>route "avis" :', '>>connecte peut lire avis', '>>connecte peut creer avis', '>>connecte peut modifier avis', '>>connecte peut supprimer avis', '>>connecte peut faire "valider" sur avis :', '>>>changer avis.note par 5', '>route "photos" :', '>>connecte peut lire photo', '>>connecte peut creer photo', '',
  'source "suivi" :', '>adresse "https://api.exemple.org"', '>essais 0', '>donnee note :', '>>titre : texte', '>route "notes" :', '>>creer note', '',
  'page "accueil" :', '>variable recu = rien', ...(natif ? [] : ['>variable choisie = rien', '>fichier "Photo" dans choisie accepte images']), '>titre "Essai"', '>quand la page se charge :', '>>envoyer requete vers "avis" avec id "7" dans recu', ...lignes,
);
const TOUTES = Object.entries(ACTIONS).flatMap(([nom, corps]) => evenement(nom, [...corps, 'afficher reussite "Merci"']));
const AUTRES = [
  ...evenement('tente', ['essayer :', '>envoyer requete vers "avis" avec note = 5', '>afficher reussite "Merci"', 'si erreur :', '>afficher erreur "Raté"', 'afficher "Suite"']),
  ...evenement('lit', ['envoyer requete vers "avis" avec id "7" dans recu', 'afficher "Suite"']),
  ...evenement('rattrape', ['essayer :', '>refuser "non"', 'si erreur :', '>envoyer requete vers "avis" avec note = 5', 'afficher "Suite"']),
  ...evenement('plustard', ['apres 2 secondes :', '>envoyer requete vers "avis" avec note = 5', '>afficher reussite "Merci"', 'afficher "Suite"']),
];

afterEach(() => { vi.unstubAllGlobals(); });

describe('le web : après un envoi refusé, la suite ne s’exécute pas', () => {
  const REFUS: [string, Reponse][] = [['un refus', { statut: 403 }], ['un serveur en panne', { statut: 503 }], ['une coupure', { coupure: true }]];
  const jouable = (r: Reponse) => pageJouable(SOURCE([...TOUTES, ...AUTRES]), () => r);
  const reussites = (m: string[]) => m.filter((x) => x.startsWith('reussite'));

  for (const [nom, reponse] of REFUS) {
    it(`${nom} : une erreur, jamais « Merci »`, async () => {
      const p = await jouable(reponse);
      for (const action of Object.keys(ACTIONS)) {
        if (action === 'modifier' || action === 'supprimer' || action === 'faire' || action === 'fichier') continue;
        const messages = await p.jouer(`quandClique${Maj(action)}`);
        expect(reussites(messages), action).toEqual([]);
        expect(messages.filter((m) => m.startsWith('erreur')).length, action).toBeGreaterThan(0);
      }
    });
  }
  it('une boucle s’arrête au premier refus', async () => {
    const p = await jouable({ statut: 403 });
    p.recus.length = 0;
    await p.jouer('quandCliqueBoucle');
    expect(p.recus).toHaveLength(1);
  });
  it('un envoi accepté continue, même si une lecture échoue au même moment', async () => {
    const p = await pageJouable(SOURCE([...TOUTES, ...evenement('lecture', ['envoyer requete vers "avis" avec id "7" dans recu'])]), (methode) => (methode === 'GET' ? { statut: 503, attente: 5 } : { attente: 30 }));
    const envoi = p.jouer('quandCliqueEnvoyer');
    await p.evenements.find(([, f]) => f.name === 'quandCliqueLecture')![1]();
    await envoi;
    expect(p.messages.map(([genre]) => genre)).toContain('reussite');
  });
  it('« essayer » garde la suite ; une lecture ratée aussi ; un refus dans « si erreur » l’arrête', async () => {
    const p = await jouable({ statut: 403 });
    expect(await p.jouer('quandCliqueTente')).toEqual(['erreur Raté', 'info Suite']);
    expect((await p.jouer('quandCliqueLit')).at(-1)).toBe('info Suite');
    expect((await p.jouer('quandCliqueRattrape')).filter((m) => m.includes('Suite'))).toEqual([]);
  });
  it('« apres 2 secondes » : la minuterie s’arrête, l’événement a déjà continué', async () => {
    const p = await jouable({ statut: 403 });
    expect(await p.jouer('quandCliquePlustard')).toEqual(['info Suite']);
    p.messages.length = 0;
    await p.planifiees.at(-1)!();
    expect(p.messages.map(([g]) => g)).toEqual(['erreur']);
  });
  it('deux « quand la page se charge » : un refus dans le premier n’arrête pas le second', async () => {
    const charge = (suite: string) => ['>quand la page se charge :', '>>envoyer requete vers "avis" avec note = 1', `>>afficher "${suite}"`];
    const source = programme('serveur "boutique" :', '>donnee avis :', '>>note : nombre', '>route "avis" :', '>>tout le monde peut creer avis', '', 'page "accueil" :', '>titre "Essai"', ...charge('Un'), '>quand la page se charge :', '>>afficher "Deux"');
    const p = await pageJouable(source, () => ({ statut: 403 }));
    await p.charger();
    expect(p.messages.map((m) => m[1])).toContain('Deux');
    expect(p.messages.map((m) => m[1])).not.toContain('Un');
  });
  it('modifier, supprimer, faire et envoyer un fichier', async () => {
    const p = await pageJouable(SOURCE(TOUTES), (methode) => (methode === 'GET' ? { corps: { id: '7', note: 1 } } : { statut: 403 }));
    await p.charger();
    for (const action of ['modifier', 'supprimer', 'faire']) {
      p.recus.length = 0;
      expect(await p.jouer(`quandClique${Maj(action)}`), action).toEqual(['erreur Refusé.']);
      expect(p.recus.map(([m]) => m), action).toEqual([action === 'supprimer' ? 'DELETE' : 'PATCH']);
    }
    // Aucun fichier choisi : rien ne part, et la suite non plus.
    expect(await p.jouer('quandCliqueFichier')).toEqual(["erreur Choisissez d'abord un fichier."]);
    for (const [action, appel] of [['modifier', 'serveur.modifier('], ['supprimer', 'serveur.supprimer('], ['faire', 'serveur.modifier('], ['fichier', 'televerser(']] as const) {
      const corps = new RegExp(`async function quandClique${Maj(action)}\\(\\) \\{[\\s\\S]*?\\n  \\}`).exec(p.page)![0];
      expect(corps.indexOf(appel), action).toBeGreaterThan(0);
      expect(corps.indexOf('refuse) return;'), action).toBeGreaterThan(corps.indexOf(appel));
      expect(corps.indexOf('Merci'), action).toBeGreaterThan(corps.indexOf('refuse) return;'));
    }
  });
});

describe('les applications : la même règle', () => {
  const options = { nom: 'Essai', source: 'a.humalis' };
  const application = () => {
    const natives = Object.entries(ACTIONS).filter(([n]) => n !== 'fichier').flatMap(([nom, corps]) => evenement(nom, [...corps, 'afficher reussite "Merci"']));
    const c = compiler(SOURCE([...natives, ...AUTRES], true));
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    return c.application! as never;
  };
  const page = (f: Map<string, unknown>, motif: RegExp) => [...f].find(([n]) => motif.test(n))![1] as string;
  const cibles: [string, () => string, (nom: string) => RegExp, RegExp][] = [
    ['Apple', () => page(genererProjetApple(application(), options).fichiers, /PageAccueil\.swift$/), (n) => new RegExp(`func quandClique${n}\\(\\) async \\{[\\s\\S]*?\\n  \\}`), /else \{ return \}|if ensemble\d+\.refuse \{ return \}/],
    ['Android', () => page(genererProjetAndroid(application(), options as never).fichiers, /PageAccueil\.kt$/), (n) => new RegExp(`suspend fun quandClique${n}\\(\\) \\{[\\s\\S]*?\\n    \\}`), /\) return\b/],
    ['Windows', () => page(genererProjetWindows(application(), options as never).fichiers, /PageAccueil\.cs$/), (n) => new RegExp(`Task QuandCliqueBouton${n}\\(\\)[\\s\\S]*?\\n    \\}`), /\) return;/],
  ];
  for (const [cible, code, fonction, arret] of cibles) {
    it(`${cible} : chaque envoi arrête l’événement avant « Merci »`, () => {
      const texte = code();
      for (const action of Object.keys(ACTIONS).filter((a) => a !== 'fichier')) {
        const corps = fonction(Maj(action)).exec(texte)?.[0];
        expect(corps, `${cible} ${action}`).toBeDefined();
        const merci = corps!.indexOf('Merci');
        expect(corps!.slice(0, merci), `${cible} ${action}`).toMatch(arret);
      }
      const tente = fonction('Tente').exec(texte)![0];
      expect(tente.slice(tente.indexOf('Raté')), `${cible} : « essayer » garde la suite`).toContain('Suite');
      expect(tente.slice(tente.indexOf('Raté'), tente.indexOf('Suite')), cible).not.toMatch(/return/);
    });
  }
});
