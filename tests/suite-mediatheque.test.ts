import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { imageDuSite, imageDuSiteJs } from '../src/cibles/commun/liens-et-champs.js';
import { programme } from './analyse/aide.js';
import { Machine } from '../src/machine/machine.js';

/**
 * La suite des manques relevés en finissant le front d'une vraie application (une bibliothèque de
 * mangas et de vidéos) : deux défauts et des prolongements de phrases déjà en place.
 */
const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
const options = { nom: 'essai', source: 'essai.humalis' };
const natif = (produit: { fichiers: Map<string, string>; diagnostics: { gravite: string; message: string }[] }) => {
  expect(produit.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return tout(produit.fichiers);
};
const web = (source: string) => {
  const a = compile(source);
  return {
    web: tout(genererProjetWeb(a, { ...options, adresse: 'https://essai.test' })),
    statique: tout(genererProjetStatique(a, options)),
    moteur: tout(genererProjetMoteur(a, options)),
    bureau: tout(genererProjetDesktop(a, options)),
  };
};
const cibles = (source: string) => {
  const a = compile(source);
  return {
    ...web(source),
    apple: natif(genererProjetApple(a, options)),
    android: natif(genererProjetAndroid(a, options)),
    windows: natif(genererProjetWindows(a, options)),
  };
};

describe('une image dont le chemin vient d’une variable ou des données part de la racine du site', () => {
  const source = programme(
    'page "accueil" :',
    '>titre "Accueil"',
    '',
    'page "fiche" avec parametre serie :',
    '>titre "Fiche"',
    '>variable couverture = "images/couvertures/tome-1.jpg"',
    '>variable affiche = "/images/affiches/frieren.jpg"',
    '>image couverture avec description "Couverture"',
    '>image affiche avec description "Affiche"',
  );

  it('le chemin est lu depuis la racine : « images/x.jpg » et « /images/x.jpg » sont le même fichier', () => {
    for (const racine of ['/', ''] as const) {
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const enJs = new Function(`${imageDuSiteJs('imageDuSite', racine)}\nreturn imageDuSite;`)() as (v: unknown) => unknown;
      const cas: [unknown, unknown][] = [
        ['images/x.jpg', `${racine}images/x.jpg`],
        ['./images/x.jpg', `${racine}images/x.jpg`],
        ['/images/x.jpg', `${racine}images/x.jpg`],
        ['https://exemple.fr/x.jpg', 'https://exemple.fr/x.jpg'],
        ['http://exemple.fr/x.jpg', 'http://exemple.fr/x.jpg'],
        ['data:image/png;base64,AAAA', 'data:image/png;base64,AAAA'],
        ['blob:https://essai.test/1', 'blob:https://essai.test/1'],
        ['//ailleurs.fr/x.jpg', '//ailleurs.fr/x.jpg'],
        ['  images/x.jpg\n', `${racine}images/x.jpg`],
        ['javascript:alert(1)', undefined],
        ['  JaVaScRiPt:alert(1)', undefined],
        ['', ''],
        [null, undefined],
        [undefined, undefined],
      ];
      for (const [valeur, attendu] of cas) {
        expect(enJs(valeur), `${racine} ${String(valeur)}`).toEqual(attendu);
        expect(imageDuSite(valeur, racine), `${racine} ${String(valeur)}`).toEqual(attendu);
      }
    }
  });

  it('sur le web et le bureau, l’image passe par imageDuSite()', () => {
    const c = web(source);
    for (const code of [c.web, c.bureau]) {
      expect(code).toContain('<img src={imageDuSite(couverture)} alt="Couverture"');
      expect(code).toContain('<img src={imageDuSite(affiche)} alt="Affiche"');
      expect(code).toMatch(/import \{[^}]*\bimageDuSite\b[^}]*\} from '\.\.\/humalis\/outils';/);
      expect(code).toContain('export function imageDuSite(valeur: unknown)');
    }
  });

  it('sur le moteur (et donc « humalis lancer »), le HTML de départ et la mise à jour partent de la racine', () => {
    const c = web(source);
    expect(c.moteur).toContain("attribut(r[0], 'src', () => imageDuSite(couverture.v));");
    expect(c.moteur).toContain("attribut(r[1], 'src', () => imageDuSite(affiche.v));");
    expect(c.moteur).toContain('<img src="/images/couvertures/tome-1.jpg" alt="Couverture"');
    expect(c.moteur).toContain('<img src="/images/affiches/frieren.jpg" alt="Affiche"');
    expect(c.moteur).toMatch(/import \{[^}]*\bimageDuSite\b[^}]*\} from '\.\.\/humalis\/outils\.js';/);
    expect(c.moteur).toContain('function imageDuSite(valeur)');
  });

  it('sur le site statique, toutes les pages sont à la racine : le chemin s’écrit depuis elle, sans « / »', () => {
    const c = web(source);
    expect(c.statique).toContain("'src': imageDuSite(couverture)");
    expect(c.statique).toContain('<img src="images/couvertures/tome-1.jpg" alt="Couverture"');
    expect(c.statique).toContain('<img src="images/affiches/frieren.jpg" alt="Affiche"');
    expect(c.statique).toContain('function imageDuSite(valeur)');
  });

  it('les données de départ gardent le « / » du début', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173', ressources: { texte: () => undefined, octets: () => undefined, liste: () => undefined } });
    const resultat = await machine.charger(
      programme(
        'serveur "catalogue" :',
        '>donnee serie :',
        '>>titre : texte',
        '>>affiche : texte',
        '>route "series" :',
        '>>tout le monde peut lire serie',
        '>donnees de depart pour serie :',
        '>>titre "Frieren", affiche "/images/frieren.jpg"',
        '',
        'page "accueil" :',
        '>titre "Accueil"',
        '>variable series = []',
        '>pour chaque s dans series :',
        '>>image s.affiche avec description s.titre',
        '>quand la page se charge :',
        '>>envoyer requete vers "series" dans series',
      ),
    );
    expect(resultat.ok).toBe(true);
    const reponse = await machine.traiter({ methode: 'GET', chemin: '/api/series', requete: new URLSearchParams(), entetes: {} });
    const corps = typeof reponse.corps === 'string' ? reponse.corps : Buffer.from(reponse.corps as Uint8Array).toString();
    expect(JSON.parse(corps)[0].affiche).toBe('/images/frieren.jpg');
  });
});
