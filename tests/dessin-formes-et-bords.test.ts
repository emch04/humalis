/** Pages dessinées : bords en tirets et en points, « clip-path » rond ou rogné, « caret-color », boîte effacée et nom d'une icône, sur les trois cibles. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 900 par 700 :
    titre "Formes"
    bloc avec style "rang" :
        bloc avec style "fondu" :
            bouton "Un"
        bouton "Deux"
    texte "Tirets" avec style "tirets"
    texte "Points" avec style "points"
    texte "Melange" avec style "melange"
    bloc avec style "rond" :
        texte "O"
    bloc avec style "creux" :
        texte "I"
    icone "supprimer" avec description "Supprimer" et style "ic"
    champ texte "Nom" avec style "nom"
`;
const CSS = `.rang{display:flex}.fondu{display:contents}.tirets{border:2px dashed #c00}.points{border:3px dotted #00c}.melange{border:1px dashed #000;border-left:3px solid #f00}
.rond{clip-path:circle(50%);width:60px;height:60px}.creux{clip-path:inset(5px 10px);width:100px;height:50px}.nom,.nom input{caret-color:#c0c}`;
const { application, diagnostics } = compiler(SOURCE);
const options = { nom: 'Essai', source: 'a.humalis', identifiant: 'fr.essai.a', fichiersStyle: new Map([['./e.css', CSS]]) } as never;
const cibles = { apple: genererProjetApple, android: genererProjetAndroid, windows: genererProjetWindows };
const lire = (cible: keyof typeof cibles) => (cibles[cible](application!, options) as unknown as { fichiers: Map<string, unknown> }).fichiers;

describe.each(['apple', 'android', 'windows'] as const)('%s', (cible) => {
  const texte = [...lire(cible)].filter(([n, t]) => typeof t === 'string' && !n.endsWith('.md')).map(([, t]) => t).join('\n').replaceAll('\\"', '"').replaceAll('""', '"');
  it('le CSS arrive au dessin', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(texte.match(/"bt":"t"/g)?.length).toBeGreaterThan(0);
    expect(texte.match(/"bt":"p"/g)?.length).toBeGreaterThan(0);
    // Des côtés différents : un trait plein, jamais des tirets à moitié.
    expect(texte).not.toMatch(/"bd":\[\[1,[^\n]*\[3,\[1,0,0,1\]\]\][^\n}]*"bt"/);
    expect(texte).toMatch(/"po":\[\[\{"p":10\},\{"p":5\}\],\[\{"c":100,"p":-10\},\{"p":5\}\],\[\{"c":100,"p":-10\},\{"c":100,"p":-5\}\],\[\{"p":10\},\{"c":100,"p":-5\}\]\]/);
    // Un cercle : son bord droit au milieu de la hauteur.
    expect(texte).toMatch(/"po":\[\[\{"c":100,"p":0\},\{"c":50,"p":0\}\]/);
    expect(texte).toContain('"cr":[0.8,0,0.8,1]');
    expect(texte).toContain('"d":"contents"');
  });
  it('l’icône décrite a son nom', () => {
    expect(texte).toMatch({ apple: /\.accessibilityLabel\(Text\(verbatim: "Supprimer"\)\)/, android: /contentDescription = |IconeDessinee\([^\n]*"Supprimer"/, windows: /Dessin\.Icone\([^\n]*\(\) => "Supprimer"\)/ }[cible]);
  });
});
it.skipIf(manqueCompose() !== null)('Android se compile', () => { expect(compilerCompose(lire('android'))).toEqual([]); }, 600_000);
