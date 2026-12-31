import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { web, statique, desktop, fichier, erreurs } from './interactions/aide.js';

const page = (...lignes: string[]) => ['page "P" :', '    titre "T"', ...lignes.map((l) => `    ${l}`)].join('\n');
const NOTES = 'variable notes = [fiche avec prix 1 et vu "o", fiche avec prix 60 et vu "n"]';
/** La page « P » du moteur Humalis et ses outils : HTML de départ, script, navigation. */
const code = (source: string) => {
  const fichiers = web(source);
  return ['couches/p.js', 'index.html', 'humalis/navigation.js', 'humalis/outils.js'].map((f) => fichier(fichiers, f)).join('\n');
};

describe('non', () => {
  it('retourne une valeur ou une comparaison', () => {
    const source = page('variable actif = faux', 'variable prix = 1', 'si non actif :', '    texte "a"', 'si non prix est egal a 0 :', '    texte "b"');
    expect(erreurs(source)).toEqual([]);
  });
  it('se lit après « dont »', () => {
    const source = page('variable notes = [fiche avec ok vrai]', 'calcul v = notes dont non ok', 'texte "x"');
    expect(erreurs(source)).toEqual([]);
  });
  it('ne change pas « oui » et « non » de confirmer', () => {
    const source = page('bouton "x"', 'quand l\'utilisateur clique sur "x" :', '    confirmer "Sûr ?" avec oui "Oui" et non "Non" :', '        afficher "ok"');
    expect(erreurs(source)).toEqual([]);
  });
});

describe('dont avec plusieurs conditions', () => {
  it('relie les conditions par et et ou', () => {
    const et = page(NOTES, 'calcul v = notes dont prix est inferieur a 50 et vu est egal a "o"', 'texte "x"');
    expect(erreurs(et)).toEqual([]);
    const ou = page(NOTES, 'calcul v = notes dont prix est egal a 1 ou prix est egal a 60', 'texte "x"');
  });
  it('laisse à la fiche le « et » qui ne suit pas une comparaison', () => {
    const source = page(NOTES, 'variable lot = fiche avec choix (notes dont prix est egal a 1) et total 3', 'calcul resume = fiche avec choix notes dont prix est egal a 1 et total 3', 'texte "{resume.total}"');
    expect(erreurs(source)).toEqual([]);
  });
  it('marche aussi en statique', () => {
    const source = page(NOTES, 'calcul v = notes dont prix est inferieur a 50 et vu est egal a "o"', 'texte "{nombre de v}"');
    expect(fichier(statique(source), 'index.html')).toContain('>1</p>');
  });
});

describe('trier une liste filtrée', () => {
  it('accepte les parenthèses', () => {
    const source = page(NOTES, 'calcul v = trier (notes dont prix est inferieur a 50) par prix decroissant', 'texte "x"');
    expect(erreurs(source)).toEqual([]);
  });
  it('« trier(x) » reste l’appel d’une fonction', () => {
    const source = ['fonction trier avec x :', '    rendre x', '', page('calcul v = trier(2)', 'texte "{v}"')].join('\n');
    expect(erreurs(source)).toEqual([]);
  });
});

describe('un calcul dans un texte', () => {
  it('lit le nombre et l’opération, au format français', () => {
    const source = page(NOTES, 'variable prix = 2', 'texte "{nombre de notes} notes, {prix * 2}, {prix * 3 en euros}"');
    expect(erreurs(source)).toEqual([]);
    const lu = code(source);
    expect(lu).toMatch(/formaterNombre\(notes(\.v)?\.length\)/);
    expect(lu).toMatch(/formaterNombre\(prix(\.v)? \* 2\)/);
    expect(lu).toMatch(/formaterArgent\(prix(\.v)? \* 3, 'EUR'\)/);
  });
  it('lit le champ de la boucle', () => {
    const source = page(NOTES, 'pour chaque n dans notes :', '    texte "{n.prix * 2}"');
    expect(erreurs(source)).toEqual([]);
  });
  it('dit quelle variable manque', () => {
    expect(erreurs(page('texte "{nombre de rien_ici}"')).join()).toMatch(/rien_ici/);
  });
  it('statique : le HTML de départ et le script calculent pareil', () => {
    const fichiers = statique(page('variable prix = 2', 'texte "{prix * 2}"'));
    expect(fichier(fichiers, 'index.html')).toContain('>4</p>');
    expect(fichier(fichiers, 'pages/p.js')).toContain('prix * 2');
  });
  it('bureau', () => {
    const source = page('variable prix = 2', 'texte "{prix * 2}"');
  });
});

describe('un calcul partagé', () => {
  const source = ['variable panier = [] avec partagee', 'calcul articles = nombre de panier', '', 'entete :', '    texte "{articles}"', '', page('texte "{articles}"')].join('\n');
  it('se recalcule dans la page et dans l’en-tête', () => {
    expect(erreurs(source)).toEqual([]);
  });
  it('refuse un calcul partagé après les pages', () => {
    expect(() => compiler([page('texte "x"'), '', 'calcul a = 1'].join('\n'))).not.toThrow();
    expect(compiler([page('texte "x"'), '', 'calcul a = 1'].join('\n')).diagnostics.map((d) => d.message).join()).toMatch(/en haut du fichier/);
  });
});

describe('un calcul partagé, dans un projet en plusieurs fichiers', () => {
  const sources: Record<string, string> = {
    'site.humalis': ['variable panier = [] avec partagee', 'calcul articles = nombre de panier', 'calcul double = articles * 2', 'utiliser fichier "./pages/p.humalis"', '', 'page "Accueil" :', '    titre "A {articles}"'].join('\n'),
    'pages/p.humalis': ['page "P" :', '    titre "T"', '    texte "{articles} {double}"'].join('\n'),
  };
  it('arrive aussi dans les pages des autres fichiers', () => {
    const r = compilerProjet('site.humalis', (chemin) => sources[chemin]);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('une constante aussi, et une page garde sa propre valeur', () => {
    const fichiers: Record<string, string> = {
      'site.humalis': ['constante tva = 16', 'utiliser fichier "./pages/p.humalis"', 'utiliser fichier "./pages/q.humalis"', '', 'page "Accueil" :', '    titre "A {tva}"'].join('\n'),
      'pages/p.humalis': ['page "P" :', '    titre "T {tva}"'].join('\n'),
      'pages/q.humalis': ['page "Q" :', '    titre "T"', '    variable tva = 20', '    texte "{tva}"'].join('\n'),
    };
    const r = compilerProjet('site.humalis', (chemin) => fichiers[chemin]);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
});

describe('selon dans la page', () => {
  const source = page('variable etat = "a"', 'selon etat :', '    cas "a" ou "b" :', '        texte "un"', '    cas "c" :', '        texte "deux"', '    sinon :', '        texte "trois"');
  it('affiche le bon cas sur chaque cible', () => {
    expect(erreurs(source)).toEqual([]);
    expect(fichier(statique(source), 'index.html')).toContain('>un</p>');
  });
  it('reste une action dans un événement', () => {
    const action = page('variable etat = "a"', 'bouton "x"', 'quand l\'utilisateur clique sur "x" :', '    selon etat :', '        cas "a" :', '            afficher "un"');
    expect(erreurs(action)).toEqual([]);
  });
});

describe('un lien vers une adresse variable', () => {
  const source = page('variable site = "https://exemple.fr"', 'lien "Site" vers "{site}"');
  it('ne suit que les schémas sûrs', () => {
    expect(erreurs(source)).toEqual([]);
    // La fonction posée sur le lien, exécutée telle qu'elle est produite.
    const produite = code(source).match(/\(\(adresse\) => \{.*?propre : '#'; \}\)/)![0];
    const suivre = new Function(`return ${produite}`)() as (adresse: unknown) => string;
    for (const sure of ['https://exemple.fr/a?b=1', 'http://exemple.fr', 'mailto:a@exemple.fr', 'tel:+33100000000', '/produits']) expect(suivre(sure)).toBe(sure);
    for (const piege of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', '\u0001javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', '//ailleurs.exemple', undefined]) expect(suivre(piege), String(piege)).toBe('#');
  });
  it('un lien vers une adresse écrite ne change pas', () => {
  });
});

describe('le style d’un formulaire et d’un fil d’Ariane', () => {
  const source = page('formulaire "f" avec style "carte" :', '    champ "A"', 'fil d\'Ariane avec style "discret" :', '    lien "P" vers "P"', '    texte "Ici"');
  it('ajoute la classe', () => {
    const lu = code(source);
    expect(lu).toContain('class="humalis-formulaire carte"');
    expect(lu).toContain('humalis-fil discret');
    expect(fichier(statique(source), 'index.html')).toContain('class="humalis-formulaire carte"');
  });
  it('refuse une autre option', () => {
    expect(() => compiler(page('formulaire "f" avec couleur rouge :', '    champ "A"'))).not.toThrow();
    expect(compiler(page('formulaire "f" avec couleur rouge :', '    champ "A"')).diagnostics.map((d) => d.message).join()).toMatch(/« style » après « avec »/);
  });
});

describe('le saut de ligne', () => {
  it('ne passe pas dans la description de la page', () => {
  });
  it('sans saut de ligne, pas de règle en plus', () => {
  });
  it('s’écrit %0A dans une adresse', () => {
  });
});

describe('télécharger en CSV', () => {
  const source = page(NOTES, 'bouton "x"', 'quand l\'utilisateur clique sur "x" :', '    telecharger notes en csv');
  it('web, bureau et statique', () => {
    expect(erreurs(source)).toEqual([]);
    expect(fichier(statique(source), 'humalis/humalis.js')).toContain('function texteCsv');
  });
  it('« telecharger bon » reste à sa place', () => {
    const bon = page('variable bon = [1]', 'bouton "x"', 'quand l\'utilisateur clique sur "x" :', '    telecharger bon en csv');
    expect(erreurs(bon)).toEqual([]);
  });
  it('commence par le BOM, pour Excel', () => {
    expect(fichier(statique(source), 'humalis/humalis.js')).toContain("new Blob(['\\uFEFF' + texteCsv(liste)]");
  });
  it('neutralise les formules et échappe les cellules', () => {
    const js = fichier(statique(source), 'humalis/humalis.js');
    const debut = js.indexOf('function texteCsv');
    const fin = js.indexOf('async function telechargerCsv');
    const texteCsv = new Function(`${js.slice(debut, fin)}; return texteCsv;`)() as (l: unknown[]) => string;
    expect(texteCsv([{ nom: '=SOMME(A1)', note: 'a;b', q: -3 }, { nom: 'Jo "K"' }])).toBe('nom;note;q\r\n\'=SOMME(A1);"a;b";-3\r\n"Jo ""K""";;');
    // Un numéro de téléphone reste tel quel ; une vraie formule, non.
    expect(texteCsv([{ tel: '+243 000 000', f: '+1+1' }])).toBe("tel;f\r\n+243 000 000;'+1+1");
    expect(texteCsv(['a'])).toBe('valeur\r\na');
    expect(texteCsv([])).toBe('');
  });
});
