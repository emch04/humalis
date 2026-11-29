import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * « object-fit: contain » dans une page dessinée : comme dans le navigateur (object-position au centre), l'image
 * tient entière dans sa boîte et s'y centre, au lieu de rester collée en haut.
 */
const SOURCE = [
  'utiliser style "./site.css"',
  '',
  'page "lecteur" dessinee pour 1440 par 900 :',
  '    titre "Lecteur"',
  '    image "https://exemple.test/page.jpg" avec description "Page" et style "planche"',
  '    image "https://exemple.test/vignette.jpg" avec description "Vignette" et style "vignette"',
  '    image "https://exemple.test/logo.jpg" avec description "Logo"',
  '',
].join('\n');
const CSS = '.planche{width:300px;aspect-ratio:2/3;object-fit:contain} .vignette{width:120px;height:80px;object-fit:cover}';
const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
const page = fichiers.get('Essai/Pages/PageLecteur.swift')!;
const ligne = (nom: string) => page.split('\n').find((l) => l.includes(`ImageHumalis(source: .adresse("https://exemple.test/${nom}")`))!;
const CADRE = '.frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity)';

describe('une image contenue', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('« contain » : la boîte entière, l’image au centre', () => {
    expect(ligne('page.jpg')).toContain(`ajustement: .contenir)${CADRE}`);
  });
  it('« cover » garde son cadre rogné ; sans object-fit, rien ne change', () => {
    expect(ligne('vignette.jpg')).toContain(`ajustement: .remplir)${CADRE}.clipped()`);
    expect(ligne('logo.jpg')).not.toContain(CADRE);
  });
});
