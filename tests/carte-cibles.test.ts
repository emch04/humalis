import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { LEAFLET_JS, LEAFLET_CSS } from '../src/cibles/statique/leaflet-donnees.js';
import { programme } from './analyse/aide.js';

const p = (...lignes: string[]) => programme('page "p" :', ...lignes);
const POSITION = p('>carte "Le restaurant Le Fleuve, avenue de la Gombe" avec latitude -4,3250 et longitude 15,3222 et zoom 15');
const MARQUEURS = p(
  '>variable agences = [fiche avec nom "Gombe" et adresse "12 avenue du Port" et latitude -4,3047 et longitude 15,3070, fiche avec nom "Limete" et adresse "5 avenue des Poids Lourds" et latitude -4,3353 et longitude 15,3446]',
  '>carte "Nos deux agences à Kinshasa" :',
  '>>pour chaque agence dans agences :',
  '>>>marqueur agence.nom avec adresse agence.adresse et latitude agence.latitude et longitude agence.longitude',
  '>>marqueur "Entrepôt" avec latitude -4,3902 et longitude 15,2611',
);
const SANS_CARTE = p('>texte "Bonjour"', '>bouton "Réserver"');

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const web = (source: string) => genererProjetMoteur(compile(source), { nom: 'e', adresse: 'https://x.cd', source: 'e.humalis' });
const statique = (source: string) => genererProjetStatique(compile(source), { nom: 'e', source: 'e.humalis' });
const desktop = (source: string) => genererProjetDesktop(compile(source), { nom: 'e', source: 'e.humalis' });
const fichier = (fichiers: Map<string, string>, fin: string) => [...fichiers.entries()].find(([n]) => n.endsWith(fin))?.[1] ?? '';

describe('carte — le web', () => {
  const fichiers = web(MARQUEURS);
  const page = fichier(fichiers, 'src/couches/p.js');
  it('dessine la carte avec ses lieux : un objet par marqueur, un flatMap par « pour chaque »', () => {
    expect(page).toContain("import { carteLieux } from '../humalis/outils.js';");
    expect(page).toContain("carteLieux('carte_ligne_3', 'Nos deux agences à Kinshasa', {}, [");
    expect(page).toContain('...agences.v.flatMap((agence) => [');
    expect(page).toContain('{ nom: agence.nom, adresse: agence.adresse, latitude: agence.latitude, longitude: agence.longitude },');
    expect(page).toContain("{ nom: 'Entrepôt', latitude: -4.3902, longitude: 15.2611 },");
  });
  it('le HTML de départ porte déjà la carte nommée, et Leaflet est recopié sans CDN', () => {
    const html = fichier(fichiers, 'index.html');
    expect(html).toContain('<section aria-label="Nos deux agences à Kinshasa" class="humalis-carte">');
    expect(html).toContain('<script src="/humalis/leaflet.js" defer></script>');
    for (const [nom, code] of fichiers) if (!nom.includes('leaflet')) expect(code, nom).not.toMatch(/unpkg\.com|cdnjs|jsdelivr/);
  });
  it('le CSS de la carte masque la liste des lieux à l’œil seulement', () => {
    const css = fichier(fichiers, 'src/humalis/styles.css');
    expect(css).toContain('.humalis-carte-lieux { position: absolute; width: 1px');
    expect(css).toContain('.humalis-carte-zone { position: relative; z-index: 0; height: 24rem');
  });
});

describe('carte — le site statique', () => {
  const fichiers = statique(MARQUEURS);
  it('recopie Leaflet 1.9.4 et sa feuille de style, sans CDN', () => {
    expect(fichier(fichiers, 'humalis/leaflet.js')).toBe(LEAFLET_JS);
    expect(fichier(fichiers, 'humalis/leaflet.css')).toBe(LEAFLET_CSS);
    expect(LEAFLET_JS).toContain('Leaflet 1.9.4');
    const html = fichier(fichiers, 'index.html');
    expect(html).toContain('<script src="humalis/leaflet.js" defer></script>');
    expect(html).toContain('<link rel="stylesheet" href="humalis/leaflet.css">');
    for (const [nom, code] of fichiers) if (!nom.includes('leaflet')) expect(code, nom).not.toMatch(/unpkg\.com|cdnjs|jsdelivr/);
  });
  it('le HTML de départ contient déjà la liste des lieux et le nom de la carte', () => {
    const html = fichier(fichiers, 'index.html');
    expect(html).toContain('<section aria-label="Nos deux agences à Kinshasa" class="humalis-carte">');
    expect(html).toContain('<li><strong>Gombe</strong><span>12 avenue du Port</span><a href="https://www.openstreetmap.org/?mlat=-4.3047&amp;mlon=15.307#map=15/-4.3047/15.307" aria-label="Ouvrir dans OpenStreetMap : Gombe">Ouvrir dans OpenStreetMap</a></li>');
    expect(html).toContain('<strong>Entrepôt</strong>');
  });
  it('le script redessine la même carte', () => {
    expect(fichier(fichiers, 'pages/p.js')).toContain("carteLieux('carte_ligne_");
    expect(fichier(fichiers, 'pages/p.js')).toContain('...agences.flatMap((agence) => [');
    expect(fichier(fichiers, 'humalis/humalis.js')).toContain('function carteLieux(');
  });
  it('les seules transitions de la feuille de Leaflet sont sous des classes que la carte ne pose pas quand les animations sont réduites', () => {
    const regles = [...LEAFLET_CSS.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*transition[^{}]*)\}/g)].map((m) => m[1].trim().replace(/\s+/g, ' '));
    expect(regles).toEqual([
      '.leaflet-fade-anim .leaflet-popup',
      '.leaflet-zoom-anim .leaflet-zoom-animated',
      '.leaflet-zoom-anim .leaflet-tile, .leaflet-pan-anim .leaflet-tile',
    ]);
    // Le script de la carte coupe le fondu et le zoom animé quand « réduire les animations » est demandé.
    const script = fichier(fichiers, 'humalis/humalis.js');
    expect(script).toContain("matchMedia('(prefers-reduced-motion: reduce)').matches");
    expect(script).toContain('zoomAnimation: !calme, fadeAnimation: !calme, markerZoomAnimation: !calme, inertia: !calme');
  });
  it('sans carte, aucun fichier de Leaflet ni fonction de carte', () => {
    const sans = statique(SANS_CARTE);
    expect([...sans.keys()].some((n) => n.includes('leaflet'))).toBe(false);
    expect(fichier(sans, 'humalis/humalis.js')).not.toContain('carteLieux');
    expect(fichier(sans, 'index.html')).not.toContain('leaflet');
  });
  it('une page sans carte du même site n’appelle pas Leaflet', () => {
    const deux = statique(programme('page "a" :', '>carte "Plan" avec latitude 1 et longitude 2', 'page "b" :', '>texte "Bonjour"'));
    expect(fichier(deux, 'index.html')).toContain('leaflet.js');
    expect(fichier(deux, 'b.html')).not.toContain('leaflet');
  });
});

describe('carte — le desktop', () => {
  it('reprend le web : Leaflet recopié, img-src https: pour les tuiles', () => {
    const fichiers = desktop(MARQUEURS);
    expect(fichier(fichiers, 'index.html')).toContain('<script src="/humalis/leaflet.js" defer></script>');
    expect(fichier(fichiers, 'src/couches/p.js')).toContain("carteLieux('carte_ligne_3'");
    expect(fichier(fichiers, 'electron/principal.ts')).toContain(`"img-src 'self' data: https:`);
  });
  it('sans carte, rien de plus', () => {
    expect(fichier(desktop(SANS_CARTE), 'package.json')).not.toContain('leaflet');
  });
});

describe('carte — un programme sans carte produit les mêmes octets', () => {
  it('aucun fichier ni mot de la carte dans les quatre cibles', () => {
    for (const fichiers of [web(SANS_CARTE), statique(SANS_CARTE), desktop(SANS_CARTE)]) {
      for (const [nom, code] of fichiers) {
        expect(nom, nom).not.toMatch(/carte-lieux|leaflet/);
        expect(code, nom).not.toMatch(/CarteLieux|carteLieux|leaflet|react-native-maps|humalis-carte/);
      }
    }
  });
});

describe('carte : les langues (plan qualité, T10)', () => {
  const AVEC = programme('langues :', '>francais', '>anglais', '') + '\n' + MARQUEURS;
  it('avec un bloc « langues », les textes de la carte passent par t()', () => {
    const outils = fichier(web(AVEC), 'src/humalis/outils.js');
    expect(outils).toContain("zoomInTitle: t({ fr: 'Agrandir', en: 'Zoom in' })");
    expect(outils).toContain("zoomOutTitle: t({ fr: 'Réduire', en: 'Zoom out' })");
    expect(outils).toContain('Open in OpenStreetMap');
    const sortieStatique = fichier(statique(AVEC), 'humalis/humalis.js');
    expect(sortieStatique).toContain("zoomInTitle: t({ fr: 'Agrandir', en: 'Zoom in' })");
    expect(sortieStatique).toContain('Places on the map: ${nom}');
  });
});
