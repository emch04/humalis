import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { cssEcran } from '../src/cibles/web/css-ecran.js';
import { dependancesDesComposantsReact, paquetsSansVersion, versionsDesModules } from '../src/cibles/web/composants-react.js';
import { programme } from './analyse/aide.js';

// Quatre manques trouvés en écrivant un site vitrine en deux langues, avec un module JavaScript et un en-tête fixe.

const sansErreur = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

const SITE = programme(
  'utiliser module "Globe" depuis "./modules/Globe"',
  '',
  'site :',
  '>nom "Exemple"',
  '>logo "./images/symbole.png"',
  '>description "Un site d’exemple en deux langues, avec un module et un en-tête fixe."',
  '',
  'langues : francais, anglais avec adresse par langue',
  '',
  'entete avec fixe :',
  '>lien "Accueil" en anglais "Home" vers "accueil"',
  '',
  'pied :',
  '>texte "© 2026 Exemple" en anglais "© 2026 Example"',
  '',
  'page "accueil" :',
  '>titre "Bienvenue" en anglais "Welcome"',
  '',
  'page "produits" :',
  '>apercu :',
  '>>titre "Produits, Exemple" en anglais "Products, Example"',
  '>>description "Les produits d’Exemple : des outils pour les écoles." en anglais "Example products: tools for schools."',
  '>titre "Nos produits, pensés avec leur IA" en anglais "Our products, built with their AI"',
  '>Globe',
);

const GLOBE = "import createGlobe from 'cobe';\nexport default function Globe(element) { createGlobe(element, {}); }\n";

const moteur = (versions?: Record<string, string>) =>
  genererProjetMoteur(sansErreur(SITE), {
    nom: 'exemple',
    source: 'exemple.humalis',
    adresse: 'https://exemple.test',
    externes: new Map([['./modules/Globe', { nom: 'Globe.js', contenu: GLOBE, ...(versions ? { versions } : {}) }]]),
    images: new Map([['./images/symbole.png', 'iVBORw0KGgo=']]),
  } as never);

describe('1. la version des paquets d’un module', () => {
  it('le package.json à côté du module fixe la version ; sans lui, la commande le dit', () => {
    expect(dependancesDesComposantsReact([GLOBE], { cobe: '0.6.3' }).dependances).toEqual({ cobe: '0.6.3' });
    expect(paquetsSansVersion([GLOBE], {})).toEqual(['cobe']);
    expect(paquetsSansVersion([GLOBE], { cobe: '0.6.3' })).toEqual([]);
    // Un paquet que Humalis connaît garde sa version essayée.
    expect(paquetsSansVersion(["import gsap from 'gsap';"])).toEqual([]);
    expect(versionsDesModules([{ versions: { cobe: '0.6.3' } }, { versions: { cobe: '2.0.0', gsap: '3.0.0' } }, {}])).toEqual({ cobe: '0.6.3', gsap: '3.0.0' });
  });

  it('le projet produit installe la version écrite', () => {
    expect(JSON.parse(moteur({ cobe: '0.6.3' }).get('package.json')!).dependencies.cobe).toBe('0.6.3');
  });
});

describe('2. l’icône et le manifeste', () => {
  it('partent de la racine du site, depuis /en/ et depuis une page intérieure', () => {
    const f = moteur({ cobe: '0.6.3' });
    for (const page of ['index.html', 'produits/index.html', 'en/index.html', 'en/produits/index.html']) {
      const html = f.get(page)!;
      expect(html, page).toContain('<link rel="icon" type="image/png" href="/images/symbole.png" />');
      expect(html, page).toContain('<link rel="apple-touch-icon" href="/images/symbole.png" />');
      expect(html, page).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    }
  });
});

describe('3. le titre et la description des pages anglaises', () => {
  it('les pages /en/ prennent l’aperçu anglais (onglet, moteurs de recherche, partage)', () => {
    const f = moteur({ cobe: '0.6.3' });
    const en = f.get('en/produits/index.html')!;
    // Le nom du site s'ajoute quand le titre ne le contient pas, comme en français.
    expect(en).toContain('<title>Products, Example | Exemple</title>');
    expect(en).toContain('<meta name="description" content="Example products: tools for schools.">');
    expect(en).toContain('<meta property="og:title" content="Products, Example | Exemple" />');
    expect(en).toContain('<meta property="og:description" content="Example products: tools for schools." />');
    const fr = f.get('produits/index.html')!;
    expect(fr).toContain('<title>Produits, Exemple</title>');
  });

  it('quand la langue change sans recharger, l’onglet suit l’aperçu, pas le premier titre', () => {
    const couche = moteur({ cobe: '0.6.3' }).get('src/couches/produits.js')!;
    expect(couche).toContain("titreDeLaPage(() => ((titre) => (titre.includes('Exemple') ? titre : titre + ' | Exemple'))(String(t({ fr: 'Produits, Exemple', en: 'Products, Example' }))));");
    expect(couche).toContain("descriptionDeLaPage(() => t({ fr: 'Les produits d’Exemple : des outils pour les écoles.', en: 'Example products: tools for schools.' }));");
  });
});

describe('4. deux styles par défaut', () => {
  it('un lien garde sa largeur, mais « align-self: stretch » d’une classe l’étire dans une colonne', () => {
    const styles = genererProjetWeb(sansErreur(programme('page "accueil" :', '>titre "Accueil"', '>lien "Suite" vers "accueil"')), { nom: 'a' }).get('src/humalis/styles.css')!;
    expect(styles).toContain(':where(.humalis-page) a:where([data-humalis]) { display: table; align-self: flex-start; justify-self: start;');
    expect(styles).not.toContain('width: fit-content; margin: 0.75rem 0');
  });

  it('avec un en-tête fixe, la zone qui défile a la hauteur de l’écran et le pied y reste atteignable', () => {
    const css = cssEcran(['<footer className="humalis-pied">', '<header className="humalis-entete humalis-fixe-oui">']);
    // La racine défile : sa hauteur est celle de l'écran, sans le « min-height: 100vh » ajouté à sa marge du haut.
    expect(css).toContain('#racine:has(> .humalis-fixe-oui) { position: fixed; inset: 0; min-height: 0; padding-top:');
    // Le pied ne « colle » plus à 100vh dans cette zone : il suit le contenu, et descend en bas d'une page courte.
    expect(css).toContain('#racine:not(:has(> .humalis-fixe-oui)) > .humalis-pied { position: sticky; top: 100vh; }');
    expect(css).toContain(':where(#racine:has(> .humalis-fixe-oui)) > .humalis-pied { margin-top: auto; }');
  });
});
