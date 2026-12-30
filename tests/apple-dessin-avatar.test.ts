import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/** Dans une page dessinée, l'avatar prend la boîte que son CSS dessine, comme sur le site. */
const SOURCE = [
  'utiliser style "./site.css"',
  '',
  'page "profil" dessinee pour 1440 par 900 :',
  '    variable adresse = "https://exemple.fr/photo.jpg"',
  '    avatar "Ada Lovelace" avec style "grand"',
  '    avatar "Grace Hopper" avec photo "{adresse}" et style "grand"',
  '',
].join('\n');

const CSS = '.grand{width:108px;height:108px;font-size:36px}';

const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
const page = fichiers.get('Essai/Pages/PageProfil.swift')!;
const dessin = fichiers.get('Essai/Humalis/Dessin.swift')!;
const ios = page.split('#else')[1] ?? page;
const table = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2]) as Record<string, unknown>]));

describe('l’avatar d’une page dessinée', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('suit la taille de son style, pas un rond fixe de 48 points', () => {
    expect(ios).not.toContain('AvatarHumalis(');
    const refs = [...ios.matchAll(/BoiteHumalis\((?:varianteHumalis\()?StylesDessines\.(s\d+)/g)].map((m) => table.get(m[1]!)!);
    const grand = refs.find((s) => JSON.stringify(s).includes('108'));
    expect(grand).toBeDefined();
    expect(JSON.stringify(grand)).toMatch(/"t":36/);
  });

  it('sans photo, ses initiales au centre, dans la police de sa boîte', () => {
    expect(ios).toContain('Text(verbatim: initialesDe("Ada Lovelace"))');
    expect(ios).toMatch(/initialesDe\("Ada Lovelace"\)\)\s*\.modifier\(StyleTexteHumalis/);
  });

  it('avec photo, l’image remplit la boîte', () => {
    expect(ios).toMatch(/ImageHumalis\(source: \.adresse\(.*adresse.*\), description: "Grace Hopper", ajustement: \.remplir\)/);
  });

  it('dans une ligne, l’icône d’un bouton est centrée sur son texte (vertical-align du site)', () => {
    expect(dessin).toContain('(auDebut ? 0 : (haut - t.height) / 2)');
  });
});
