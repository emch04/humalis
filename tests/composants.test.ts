import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from './aide-qualite.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { dependancesDesModules, paquetsImportes } from '../src/cibles/web/modules.js';
import { programme, erreurs, avertissements } from './analyse/aide.js';

const avecCarte = programme(
  'utiliser module "Carte" depuis "./modules/carte.js"',
  '',
  'page "accueil" :',
  '>variable prix = 12',
  '>Carte avec titre "Bienvenue" et prix prix',
  '>Carte',
);

const avecFiche = programme(
  'composant "Fiche" :',
  '>parametre nom',
  '>parametre prix',
  '>texte nom',
  '>texte "{prix} €"',
  '',
  'page "boutique" :',
  '>Fiche avec nom "Livre" et prix 12',
  '>Fiche avec nom "Stylo" et prix 2',
);

describe('modules et composants — parser', () => {
  it('lit « utiliser module … depuis … »', () => {
    expect(analyserSyntaxe(analyser(avecCarte)).composantsExternes).toEqual([
      { type: 'ComposantExterne', nom: 'Carte', chemin: './modules/carte.js', ligne: 1, module: true },
    ]);
  });

  it('lit un usage avec des propriétés, et sans', () => {
    const [, carte, seule] = analyserSyntaxe(analyser(avecCarte)).pages[0].corps;
    expect(carte).toMatchObject({
      type: 'Composant',
      nom: 'Carte',
      proprietes: [
        { nom: 'titre', valeur: { type: 'Chaine' } },
        { nom: 'prix', valeur: { type: 'Reference', nom: 'prix' } },
      ],
    });
    expect(seule).toMatchObject({ type: 'Composant', nom: 'Carte', proprietes: [] });
  });

  it('explique un « depuis » oublié', () => {
    expect(() => analyserSyntaxe(analyser('utiliser composant "Carte" "./Carte"\npage "a" :\n    titre "A"'))).toThrow(
      /il manque « sur apple », « sur android » ou « sur windows » suivi du fichier natif/,
    );
  });
});

describe('composants — analyse', () => {
  it('accepte un composant déclaré', () => {
    expect(erreurs(avecCarte)).toEqual([]);
  });

  it('refuse un composant inconnu et dit comment le déclarer', () => {
    expect(erreurs('page "a" :\n    Crate avec titre "x"')).toEqual([
      '2 : le composant « Crate » n\'est pas déclaré. Écrivez-le en haut du fichier avec composant "Crate" :, ou ajoutez utiliser module "Crate" depuis "…" pour un module JavaScript.',
    ]);
  });

  it('vérifie les variables données aux propriétés', () => {
    expect(erreurs('utiliser module "Carte" depuis "./carte.js"\npage "a" :\n    Carte avec prix totl')).toEqual([
      "3 : la variable « totl » n'est pas déclarée. Déclarez-la avec : variable totl = …",
    ]);
  });

  it('refuse un composant créé dans un événement', () => {
    expect(
      erreurs('utiliser module "Carte" depuis "./carte.js"\npage "a" :\n    bouton "Go"\n    quand utilisateur clique sur "Go" :\n        Carte'),
    ).toEqual([
      '5 : un composant ne peut pas être créé dans un événement. Placez-le dans la page, puis utilisez montrer "…" pour le faire apparaître.',
    ]);
  });

  it('voit les paramètres dans un composant Humalis', () => {
    expect(erreurs(avecFiche)).toEqual([]);
  });

  it('refuse une propriété qui n’est pas un paramètre du composant Humalis', () => {
    expect(erreurs(avecFiche.replace('et prix 2', 'et couleur 2'))).toEqual([
      '9 : « couleur » n\'est pas un paramètre du composant « Fiche ». Paramètres : nom, prix.',
    ]);
  });

  it('avertit d’un paramètre oublié', () => {
    expect(avertissements(avecFiche.replace(' et prix 2', ''))).toEqual([
      '9 : le paramètre « prix » du composant « Fiche » n\'est pas donné.',
    ]);
  });

  it('exige une majuscule au nom d’un composant', () => {
    expect(erreurs('composant "fiche" :\n    texte "x"\npage "a" :\n    titre "A"')).toEqual([
      '1 : le nom d\'un composant commence par une majuscule : « Fiche ».',
    ]);
  });
});

describe('modules — paquets', () => {
  it('lit les paquets importés, sans chemins relatifs ni modules de Node', () => {
    expect(paquetsImportes(`
import * as THREE from "three";
import './style.css';
import x from './x';
import { readFile } from 'node:fs';
const g = await import('gsap/ScrollTrigger');
`)).toEqual(['gsap', 'three']);
  });

  it('un paquet inconnu part en latest ; sans import, rien n\'est ajouté', () => {
    expect(dependancesDesModules(["import x from 'inconnu';"]).dependances).toEqual({ inconnu: 'latest' });
    expect(dependancesDesModules(['export default function A() {}'])).toEqual({ dependances: {}, dependancesDev: {} });
  });
});

describe('utiliser module — JavaScript sans framework', () => {
  const source = 'utiliser module "Scene3D" depuis "./modules/Scene3D"\n\npage "accueil" :\n    variable c = "#fff"\n    Scene3D avec couleur c\n';
  const genere = () =>
    genererProjetMoteur(compiler(source).application!, {
      nom: 'b', adresse: 'http://localhost', source: 'b.humalis',
      externes: new Map([['./modules/Scene3D', { nom: 'Scene3D.js', contenu: "import * as THREE from 'three';\nimport gsap from 'gsap';\nexport default function Scene3D(e) { return () => {}; }" }]]),
    });

  it('se lit, avec le genre module', () => {
    expect(analyserSyntaxe(analyser(source)).composantsExternes).toEqual([
      { type: 'ComposantExterne', nom: 'Scene3D', chemin: './modules/Scene3D', ligne: 1, module: true },
    ]);
  });

  it('dit ce qui manque', () => {
    expect(() => analyserSyntaxe(analyser('utiliser module "A" "./a"\npage "a" :\n    titre "A"'))).toThrow(/depuis/);
  });

  it('le moteur recopie le module, le monte par le contrat commun et ajoute ses paquets', () => {
    const fichiers = genere();
    expect(fichiers.get('src/externes/Scene3D.js')).toContain('export default function Scene3D');
    expect(fichiers.get('src/humalis/adaptateurs.js')).toContain('export function monterModule(element, charger, lire)');
    expect(fichiers.get('src/humalis/adaptateurs.js')).not.toMatch(/react|vue|svelte/i);
    expect(fichiers.get('src/couches/accueil.js')).toContain("monterModule(");
    expect(fichiers.get('src/couches/accueil.js')).toContain("import('../externes/Scene3D.js')");
    const paquet = JSON.parse(fichiers.get('package.json')!);
    expect(paquet.dependencies.three).toBe('0.187.0');
    expect(paquet.dependencies.gsap).toBe('3.15.0');
    expect(paquet.devDependencies['@types/three']).toBe('0.187.0');
    expect(fichiers.get('vite.config.js')).not.toMatch(/react|vue|svelte/i);
  });
});
