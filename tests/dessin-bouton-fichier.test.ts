/** Pages dessinées : « fichier "…" » montre le bouton que le CSS dessine, avec l'icône que « ::before » pose devant son mot. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable photo = rien
    titre "Accueil"
    fichier "Une image" dans photo accepte images avec style "choisir"
`;
const CSS = '.choisir .humalis-fichier-bouton{display:flex;gap:12px;width:100%;padding:6px 10px;border:0}.choisir .humalis-fichier-bouton::before{content:"";width:21px;height:23px;background:#f00}';
const produire = (generer: unknown, feuille = CSS) => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const lu = (generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown>; avertissements?: unknown })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', feuille]]) });
  return { tout: new Map([...lu.fichiers].map(([c, t]) => [c, String(t)])), avis: JSON.stringify(lu.avertissements ?? []) };
};
const page = (f: Map<string, string>) => [...f.values()].find((t) => t.includes('Une image') && /ChoixFichierHumalis\(|Fichiers\.Choix\(/.test(t))!;

describe('le bouton d’un choix de fichier', () => {
  it('Apple : l’icône est devant le mot', () => {
const code = page(produire(genererProjetApple).tout);
    const bouton = code.slice(code.indexOf('etiquette: AnyView('));
    expect(bouton).toMatch(/^etiquette: AnyView\(BoiteHumalis\(.*?\{ BoiteHumalis\(.*?\) \{ EmptyView\(\) \}.*?; Text\(verbatim: "Une image"\)/);
  });
  it('Android : la boîte, l’icône, le mot, et plus le bouton du système', () => {
    const { tout, avis } = produire(genererProjetAndroid);
    expect(page(tout)).toMatch(/bouton = \{ ouvrir -> BoutonDessine\(.*?, ouvrir, nom = "Une image"\) \{ OrnementDessine\(.*?; TexteDessine\(.*?"Une image"\) \} \}/);
    expect(avis).not.toContain('« fichier »');
  });
  it('Windows : de même', () => {
    const { tout, avis } = produire(genererProjetWindows);
    expect(page(tout)).toMatch(/dessine: ouvrir => Dessin\.Bouton\([\s\S]*?Dessin\.Ornement\([\s\S]*?Dessin\.Texte\(/);
    expect(avis).not.toContain('« fichier »');
  });
  it('sans « ::before », le mot seul', () => {
    const feuille = CSS.split('.choisir .humalis-fichier-bouton::before')[0];
    expect(page(produire(genererProjetAndroid, feuille).tout)).not.toContain('OrnementDessine');
    expect(page(produire(genererProjetWindows, feuille).tout)).not.toContain('Dessin.Ornement');
  });
  it('le bouton s’éclaire sous la souris, sur Mac et Windows', () => {
    const feuille = `${CSS}.choisir .humalis-fichier-bouton:hover{background:#0f0}`;
    expect(page(produire(genererProjetApple, feuille).tout)).toMatch(/etiquette: AnyView\(EtatVueHumalis \{ (survole\d+) in BoiteHumalis\(\(\1\.survol \? /);
    expect(page(produire(genererProjetWindows, feuille).tout)).toMatch(/ouvrir => Dessin\.AvecEtat\(survole => Dessin\.Bouton\([\s\S]*?survole\.survol \? /);
    expect(page(produire(genererProjetApple).tout)).not.toContain('EtatVueHumalis');
  });
  it('une icône seule : le nom du fichier ne s’ajoute pas à côté', () => {
    const lire = (generer: unknown) => { const { application } = compiler(SOURCE.replace('avec style', 'avec icone "dossier" et style')); return [...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers].filter(([n]) => /Page\w*\.(swift|kt|cs)$/.test(n)).map(([, t]) => String(t)).join('\n'); };
    expect(lire(genererProjetApple)).toContain('iconeSeule: true');
    expect(lire(genererProjetAndroid)).toContain('iconeSeule = true');
    expect(lire(genererProjetWindows)).not.toContain('Fichiers.Nom(');
  });
  it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(produire(genererProjetAndroid).tout)).toEqual([]); }, 300_000);
});
