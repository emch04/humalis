import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/** Le choix d'une photo sur iPhone : le bouton suit le CSS de la page, et la photothèque s'ouvre. */
const SOURCE = [
  'utiliser style "./site.css"',
  '',
  'page "profil" dessinee pour 1440 par 900 :',
  '    variable photo = rien',
  '    fichier "Changer la photo" dans photo accepte images avec maximum 5 Mo et style "changer"',
  '',
].join('\n');

const CSS = '.changer .humalis-fichier-bouton{border:0;padding:4px 10px;color:rgb(200,0,0);font-weight:600}';

const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
const page = fichiers.get('Essai/Pages/PageProfil.swift')!;
const dessin = fichiers.get('Essai/Humalis/Dessin.swift')!;
const choix = fichiers.get('Essai/Humalis/Fichiers.swift')!;
const ios = page.split('#else')[1] ?? page;
const table = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2]) as Record<string, unknown>]));

describe('le choix d’une photo sur iPhone', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('dans une page dessinée, le bouton suit le CSS de la page', () => {
    const lu = /etiquette: AnyView\(BoiteHumalis\((?:varianteHumalis\()?StylesDessines\.(s\d+)/.exec(ios);
    expect(lu).not.toBeNull();
    const style = table.get(lu![1]!)!;
    expect((style.c as number[])[0]).toBeCloseTo(200 / 255, 2);
    expect(style.g).toBe(600);
    expect(JSON.stringify(style.bd ?? [])).not.toMatch(/"e":1/);
  });

  it('sur iPhone, des images seules ouvrent la photothèque, et la photo part en JPEG', () => {
    expect(choix).toContain('import PhotosUI');
    expect(choix).toContain('PhotosPicker(');
    expect(choix).toContain('jpegData(compressionQuality:');
    expect(choix).toMatch(/#if os\(iOS\)/);
  });
});
