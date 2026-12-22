import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { pageJouable } from './aide-page-web.js';
import { programme } from './analyse/aide.js';

/** « Dans un formulaire, les champs restent remplis » après un refus reçu par « si erreur », quel que soit ce qui a été refusé. */
const ESSAIS: Record<string, string[]> = {
  connecter: ['se connecter avec champ "Nom connecter" et champ "Ville connecter"'],
  refuser: ['refuser "non"'],
  envoyer: ['envoyer requete vers "avis" avec note = 5'],
  lire: ['envoyer requete vers "avis" dans lus'],
};
const SOURCE = programme(
  'serveur "boutique" :', '>donnee avis :', '>>note : nombre', '>route "avis" :', '>>connecte peut lire avis', '>>connecte peut creer avis', '',
  'page "accueil" :', '>variable lus = []', '>variable depart = "avant"', '>titre "Essai"', '>pour chaque un_avis dans lus :', '>>texte "{un_avis.note}"',
  ...Object.entries(ESSAIS).flatMap(([nom, corps]) => [
    `>formulaire "${nom}" :`, `>>champ "Nom ${nom}" avec valeur depart`, `>>champ "Ville ${nom}"`, '>>bouton "Aller"',
    `>quand le formulaire "${nom}" est soumis :`, '>>essayer :', ...corps.map((l) => `>>>${l}`), '>>si erreur :', '>>>changer depart par "pendant"', '>>>afficher erreur "{raison}"',
  ]),
);
const Maj = (t: string) => t[0]!.toUpperCase() + t.slice(1);

afterEach(() => { vi.unstubAllGlobals(); });

describe('un formulaire garde ses champs après « si erreur »', () => {
  for (const [i, nom] of Object.keys(ESSAIS).entries()) {
    it(`web : « ${nom} »`, async () => {
      const p = await pageJouable(SOURCE, () => ({ statut: 401, corps: { erreur: 'refusé' } }));
      const [avecValeur, simple] = p.champs.slice(i * 2, i * 2 + 2);
      avecValeur!.v = 'tapé';
      simple!.v = 'Lyon';
      const messages = await p.jouer(`quandSoumis${Maj(nom)}`);
      expect(messages).toHaveLength(1);
      // La valeur de départ change pendant l'envoi : ce que la personne a tapé reste. Seul un mot de passe s'efface, dès l'envoi.
      expect([avecValeur!.v, simple!.v]).toEqual(['tapé', nom === 'connecter' ? '' : 'Lyon']);
    });
  }
  it('web : accepté, le formulaire se vide et reprend sa valeur de départ', async () => {
    const p = await pageJouable(SOURCE, () => ({ corps: { id: '1', note: 5 } }));
    const [avecValeur, simple] = p.champs.slice(4, 6);
    avecValeur!.v = 'tapé';
    simple!.v = 'Lyon';
    expect(await p.jouer('quandSoumisEnvoyer')).toEqual([]);
    expect([avecValeur!.v, simple!.v]).toEqual(['avant', '']);
  });

  const application = () => {
    const c = compiler(SOURCE);
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    return c.application! as never;
  };
  const options = { nom: 'Essai', source: 'a.humalis' } as never;
  const page = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, t]) => t).join('\n');
  const cibles: [string, () => string, (n: string) => RegExp][] = [
    ['site statique', () => page(genererProjetStatique(application(), options) as never, /\.js$/), (n) => new RegExp(`function quandSoumis${n}\\(\\) \\{[\\s\\S]*?\\n\\}`)],
    ['Apple', () => page(genererProjetApple(application(), options).fichiers, /PageAccueil\.swift$/), (n) => new RegExp(`func quandSoumis${n}\\(\\)(?: async)? \\{[\\s\\S]*?\\n  \\}`)],
    ['Android', () => page(genererProjetAndroid(application(), options).fichiers, /PageAccueil\.kt$/), (n) => new RegExp(`fun quandSoumisFormulaire${n}\\(\\) \\{[\\s\\S]*?\\n    \\}`)],
  ];
  for (const [cible, code, fonction] of cibles) {
    it(`${cible} : le retour vient avant de vider les champs`, () => {
      const texte = code();
      for (const nom of Object.keys(ESSAIS)) {
        const corps = fonction(Maj(nom)).exec(texte)?.[0];
        expect(corps, `${cible} ${nom}`).toBeDefined();
        // La dernière fois : « se connecter » efface aussi le mot de passe avant l'envoi.
        const vide = [...corps!.matchAll(/champVille\w+ = (''|"")/g)].at(-1)?.index ?? -1;
        expect(vide, `${cible} ${nom}`).toBeGreaterThan(0);
        // Le retour vient après le message de « si erreur », avant les champs vidés.
        const apres = corps!.slice(corps!.search(/afficherMessage\(|Messages\.(commun\.)?afficher\(/), vide);
        expect(apres, `${cible} ${nom}`).toMatch(/\breturn\b/);
      }
    });
  }
  it('Windows ne vide pas un formulaire refusé', () => {
    const texte = page(genererProjetWindows(application(), options).fichiers, /PageAccueil\.cs$/);
    const corps = /Task QuandEnvoieFormulaireConnecter\(\)[\s\S]*?\n {4}\}/.exec(texte)![0];
    // Le retour d'un refus vient avant les champs vidés.
    const vide = corps.search(/champVille\w*\.Ecrire/);
    expect(vide).toBeGreaterThan(0);
    expect(corps.slice(0, vide)).toMatch(/\breturn\b/);
  });
});
