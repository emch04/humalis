/** Pages dessinées : listes, fil d'Ariane, onglets, déroulants, accordéon et carrousel s'écrivent avec les boîtes du site, habillées par son CSS. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { contenuDePuce, elementsDessines, genreDePuce } from '../src/cibles/commun/elements-dessines.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { DOTNET, avecDotnet } from './api-existante/api-simple.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const SOURCE = `utiliser style "./e.css"

page "accueil" dessinee pour 900 par 700 :
    titre "École"
    liste :
        texte "Un"
        pour chaque n dans ["A", "B"] :
            texte "{n}"
    liste numerotee :
        texte "Premier"
        texte "Second"
    fil d'ariane :
        lien "Accueil" vers "accueil"
        texte "Classe"
    onglets :
        onglet "Notes" :
            texte "17"
        onglet "Absences" :
            texte "2"
    accordeon :
        deroulant "Trimestre 1" avec ouvert :
            texte "Bien"
        deroulant "Trimestre 2" :
            texte "Mieux"
    deroulant "Détails" :
        texte "Caché"
    carrousel avec visibles 2 :
        texte "Photo 1"
        texte "Photo 2"
    etat vide "Rien ici"
`;
const CSS = 'ol.humalis-liste{list-style-type:upper-roman}.humalis-onglet[aria-selected="true"]{color:#b00020}.humalis-deroulant-titre[aria-expanded="true"]{background:#dde}';
const ecran = () => { const { application, diagnostics } = compiler(SOURCE); expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]); return application!; };
const produire = (generer: unknown, source = SOURCE) => {
  const { application } = compiler(source);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const tout = (f: Map<string, string>) => [...f].filter(([c]) => /Dessin\.swift|Styles|Pages|\/Page/.test(c)).map(([, t]) => t.replaceAll('\\"', '"').replaceAll('""', '"')).join('\n');
const balises = (n: NoeudVue[]): string => n.map((x) => (x.type === 'bloc' ? `${x.balise ?? x.genre}(${balises(x.corps)})` : x.type === 'repetition' ? `*${balises(x.corps)}` : x.type === 'condition' ? `?${balises(x.alors)}` : x.type === 'element' ? x.genre : x.type)).join(' ');

describe('les boîtes, comme sur le site', () => {
  it('chaque élément a ses balises', () => {
    const e = elementsDessines(ecran().ecrans[0]!, 'android');
    expect(e.vue.map((n) => balises([n]))).toEqual([
      'titre', 'ul(li(marqueur() texte) *li(marqueur() texte))', 'ol(li(marqueur() texte) li(marqueur() texte))', 'nav(ol(li(lien) li(texte)))',
      'div(div(bouton bouton) ?div(texte) ?div(texte))', 'div(div(bouton ?div(texte)) div(bouton ?div(texte)))', 'div(bouton ?div(texte))', 'section(div(texte texte))', 'bloc(soustitre)',
    ]);
    // Un clic par onglet et par titre de déroulant.
    expect(e.gestionnaires.map((g) => g.cibles[0])).toEqual(['onglet_15_1', 'onglet_15_2', 'accordeon_20_titre_1', 'accordeon_20_titre_2', 'ouvert_25_titre']);
  });
  it('un menu d’options, un groupe à glisser et une recherche gardent ce que chaque application a déjà', () => {
    const e = compiler('page "a" :\n    variable n = 1\n    bouton "Plus"\n    menu d\'options :\n        option "Un" :\n            changer n par 2\n').application!.ecrans[0]!;
    for (const ou of ['apple', 'android', 'windows'] as const) expect(elementsDessines(e, ou)).toBe(e);
  });
  it('rien ne change pour une page sans eux', () => { const e = compiler('page "a" :\n    titre "A"\n').application!.ecrans[0]!; expect(elementsDessines(e, 'apple')).toBe(e); });
  it('les puces et les numéros du CSS', () => {
    expect(['square inside', 'none', 'url(a.png) disc', 'inherit'].map(genreDePuce)).toEqual(['square', 'none', 'disc', undefined]);
    expect([contenuDePuce('disc', 1), contenuDePuce('none', 1), contenuDePuce('lower-alpha', 28), contenuDePuce('upper-roman', 14), contenuDePuce('decimal-leading-zero', 3), contenuDePuce('lower-roman', undefined)]).toEqual(['"•"', 'none', '"ab."', '"XIV."', '"03."', 'counter(humalis-li) "."']);
  });
});

describe.each([['Apple', genererProjetApple], ['Android', genererProjetAndroid], ['Windows', genererProjetWindows]] as const)('%s', (_nom, generer) => {
  const t = tout(produire(generer));
  it('les puces, les numéros et la barre du fil sont écrits', () => { for (const mot of ['"ct":"•"', '"ct":"I."', '"ct":"II."', '"ct":"/"']) expect(t).toContain(mot); });
  it('l’onglet ouvert et le déroulant ouvert suivent « aria-selected » et « aria-expanded », sans l’allure d’un bouton enfoncé', () => {
    expect(t).toMatch(/"c":\[0\.69,0,0\.125,1\]/);
    expect(t).toMatch(/"c":\[0\.867,0\.867,0\.933,1\]/);
  });
});
it('les lecteurs d’écran disent « onglet » et sa sélection, et si un déroulant est déplié', () => {
  const apple = tout(produire(genererProjetApple)), android = tout(produire(genererProjetAndroid)), windows = tout(produire(genererProjetWindows));
  expect(apple).toContain('.modifier(OngletsLusHumalis())');
  expect(apple).toMatch(/\.accessibilityValue\(Text\(verbatim: .+ \? "Déplié" : "Replié"\)\)/);
  const pageApple = [...produire(genererProjetApple)].find(([c]) => c.endsWith('PageAccueil.swift'))![1];
  // La page est écrite deux fois : pour Mac, et pour iPhone et iPad.
  expect(pageApple.match(/\? \.isSelected : \[\]/g)?.length).toBe(4);
  expect(android.match(/ouvrant = "onglet"/g)?.length).toBe(2);
  expect(android.match(/ouvrant = "deroulant"/g)?.length).toBe(3);
  expect(windows.match(/ouvrant: "onglet"/g)?.length).toBe(2);
  expect(windows.match(/ouvrant: "deroulant"/g)?.length).toBe(3);
});
it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(produire(genererProjetAndroid))).toEqual([]); }, 300_000);
it.skipIf(!avecDotnet)('Windows : l’application produite se construit', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-elements-'));
  try {
    const { fichiers } = genererProjetWindows(ecran(), { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) } as never);
    for (const [nom, contenu] of fichiers) { mkdirSync(dirname(join(d, nom)), { recursive: true }); writeFileSync(join(d, nom), octetsAEcrire(contenu as never) as string); }
    const r = spawnSync(DOTNET, ['build', '-c', 'Debug', '-p:EnableWindowsTargeting=true', '-p:UseSharedCompilation=false', '-v', 'q', '-nologo'], { cwd: d, encoding: 'utf8', timeout: 230_000 });
    expect(r.stdout.split('\n').filter((l) => /\berror [A-Z]+\d+/.test(l)).slice(0, 5)).toEqual([]);
    expect(r.status, r.stdout.slice(-800)).toBe(0);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 240_000);
