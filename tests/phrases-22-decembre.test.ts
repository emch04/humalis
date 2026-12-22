import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { INTERFACE_SWIFT } from '../src/cibles/apple/bibliotheque.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

/** « sinon si », les refus de « contient », l'icône reçue, la graisse d'une police et l'œil du mot de passe. */
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never;
const diagnostics = (source: string) => compiler(source).diagnostics.map((d) => `${d.gravite} ${d.ligne} : ${d.message}`);
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
};
const lire = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, v]) => String(v)).join('\n');
const page = (...lignes: string[]) => programme('page "accueil" :', '>titre "A"', ...lignes);
const plus = (source: string, autres: object) => [application(source), { ...(options as object), ...autres } as never] as const;
const cibles = {
  web: (s: string, o = {}) => lire(genererProjetMoteur(...plus(s, o)), /couches\/accueil\.js$/),
  apple: (s: string, o = {}) => lire(genererProjetApple(...plus(s, o)).fichiers, /PageAccueil\.swift$/),
  android: (s: string, o = {}) => lire(genererProjetAndroid(...plus(s, o)).fichiers, /PageAccueil\.kt$/),
  windows: (s: string, o = {}) => lire(genererProjetWindows(...plus(s, o)).fichiers, /PageAccueil\.cs$/),
};
const SWIFTC = process.platform === 'darwin' && spawnSync('swiftc', ['--version']).status === 0;

describe('« sinon si »', () => {
  const CHAINE = page('>variable n = 1', '>si n est egal a 1 :', '>>texte "un"', '>sinon si n est egal a 2 :', '>>texte "deux"', '>sinon si n est egal a 3 :', '>>texte "trois"', '>sinon :', '>>texte "autre"');
  it('vaut un « si » rangé dans le « sinon » : le même programme produit, sur chaque cible', () => {
    const imbrique = page('>variable n = 1', '>si n est egal a 1 :', '>>texte "un"', '>sinon :', '>>si n est egal a 2 :', '>>>texte "deux"', '>>sinon :', '>>>si n est egal a 3 :', '>>>>texte "trois"', '>>>sinon :', '>>>>texte "autre"');
    const sansLignes = (code: string) => code.replace(/(ligne|line|Ligne)\D{0,4}\d+/g, '');
    for (const [nom, cible] of Object.entries(cibles)) expect(sansLignes(cible(CHAINE)), nom).toBe(sansLignes(cible(imbrique)));
  });
  it('marche dans un geste, dans une fonction et sans « sinon » à la fin', () => {
    const source = programme('fonction dire avec n (nombre) rend texte :', '>si n est egal a 1 :', '>>rendre "un"', '>sinon si n est egal a 2 :', '>>rendre "deux"', '>rendre "beaucoup"', ...page('>variable n = 1', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>si n est egal a 1 :', '>>>changer n par 2', '>>sinon si n est egal a 2 :', '>>>changer n par 3', '>texte dire(n)').split('\n'));
    expect(erreurs(source)).toEqual([]);
    expect(cibles.web(source)).toMatch(/if \(n\.v === 1\)[\s\S]*else[\s\S]*if \(n\.v === 2\)/);
  });
  it('marche dans une règle de serveur', () => {
    expect(erreurs(programme('serveur "s" :', '>donnee note :', '>>nom : texte', '>>rang : nombre', '>route "notes" :', '>>connecte peut creer note', '>>quand note est cree :', '>>>si note.nom ne contient pas "a" :', '>>>>refuser "Il faut un a."', '>>>sinon si note.nom ne commence pas par "b" :', '>>>>changer note.rang par 2', '>>>sinon :', '>>>>changer note.rang par 3'))).toEqual([]);
  });
  it('rien ne suit un « sinon » : le message le dit', () => {
    const source = page('>variable n = 1', '>si n est egal a 1 :', '>>texte "a"', '>sinon :', '>>texte "b"', '>sinon si n est egal a 2 :', '>>texte "c"');
    expect(diagnostics(source).join('\n')).toMatch(/prend tous les cas qui restent[\s\S]*« sinon si … : »/);
  });
});

describe('« ne contient pas », « ne commence pas par », « ne finit pas par »', () => {
  it('sont le contraire exact de leur phrase, dans une condition, un calcul, un filtre et une option', () => {
    const calcul = (valeur: string) => cibles.web(page('>variable t = "bonjour"', `>calcul ok = ${valeur}`, '>si ok est vrai :', '>>texte "oui"')).match(/const ok = calcul\(\(\) => (.*)\);/)![1]!;
    for (const [non, oui] of [['ne contient pas "z"', 'contient "z"'], ['ne commence pas par "b"', 'commence par "b"'], ['ne finit pas par "r"', 'finit par "r"']]) {
      expect(calcul(`t ${non}`), non).toBe(calcul(`non (t ${oui})`));
    }
    expect(erreurs(page('>variable t = "a"', '>bouton "B" avec desactive si t ne contient pas "o" et fond vert'))).toEqual([]);
    const serveur = ['serveur "s" :', '>donnee note :', '>>nom : texte', '>route "notes" :', '>>tout le monde peut lire note'];
    const filtre = (phrase: string) => cibles.web(programme(...serveur, ...page('>variable l = []', '>quand la page se charge :', '>>envoyer requete vers "/notes" dans l', `>calcul autres = l dont nom ${phrase}`, '>pour chaque n dans autres :', '>>texte n.nom').split('\n'))).match(/const autres = .*/)![0];
    expect(filtre('ne finit pas par ".pdf"')).toMatch(/!\(?.*endsWith|!.*finit/i);
  });
  it('« ne contient "z" », sans « pas », est refusé', () => {
    expect(diagnostics(page('>variable t = "a"', '>si t ne contient "z" :', '>>texte "x"')).join('\n')).toMatch(/se finit par « pas »/);
  });
});

describe('l’icône reçue par un composant', () => {
  const CARTE = ['composant "Carte" :', '>parametre dessin', '>parametre nom', '>icone dessin', '>texte nom avec icone dessin', '>bouton icone dessin avec nom "Ouvrir"', '>quand l\'utilisateur clique sur "Ouvrir" :', '>>afficher nom'];
  const avec = (...lignes: string[]) => programme(...CARTE, ...page(...lignes).split('\n'));
  const entiere = (source: string, generer: (...x: never[]) => { fichiers: Map<string, unknown> }) => [...generer(...(plus(source, {}) as never))!.fichiers.values()].join('\n');
  it('chaque appel montre la sienne, un choix compris', () => {
    const source = avec('>variable nuit = faux', '>Carte avec dessin "maison" et nom "Un"', '>Carte avec dessin ("lune" si nuit sinon "soleil") et nom "Deux"');
    expect(diagnostics(source).filter((d) => d.startsWith('erreur'))).toEqual([]);
    const ecrites = compiler(programme('page "accueil" :', '>titre "A"', '>icone "maison"', '>icone "lune"', '>icone "soleil"')).application!;
    const symboles = [...lire(genererProjetApple(ecrites, options).fichiers, /PageAccueil\.swift$/).matchAll(/systemName: "([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(symboles).size).toBe(3);
    const swift = entiere(source, genererProjetApple as never);
    for (const s of symboles) expect(swift).toContain(`"${s}"`);
    for (const generer of [genererProjetAndroid, genererProjetWindows]) expect(() => entiere(source, generer as never)).not.toThrow();
  });
  it('une icône qui n’existe pas est refusée, à la ligne de l’appel', () => {
    const d = diagnostics(avec('>Carte avec dessin "nimporte" et nom "Un"')).filter((x) => x.startsWith('erreur'));
    expect(d).toHaveLength(1);
    expect(d[0]).toMatch(/^erreur 11 .*nimporte/);
  });
  it('un avis sur le composant ne se dit qu’une fois, même appelé avec deux icônes', () => {
    const tous = diagnostics(avec('>Carte avec dessin "maison" et nom "Un"', '>Carte avec dessin "panier" et nom "Deux"'));
    expect(new Set(tous).size).toBe(tous.length);
  });
});

describe('« police "…" graisse N depuis "…" »', () => {
  const theme = (...polices: string[]) => ['theme :', ...polices.map((p) => `>${p}`)];
  const TROIS = programme(
    ...theme('police titres "Dessin" graisse 500 depuis "./moyen.ttf"', 'police texte "Dessin" depuis "./normal.ttf"', 'police "Dessin" graisse 600 depuis "./gras.ttf"', 'police "Lettre" depuis "./lettre.ttf"'),
    'style :', '>.copie { font-family: "Lettre", serif; font-size: 20px; }', ...page('>texte "x" avec style "copie"').split('\n'),
  );
  const polices = new Map(['moyen', 'normal', 'gras', 'lettre'].map((n) => [`./${n}.ttf`, Buffer.from(n).toString('base64')]));
  it('le web écrit une fiche par fichier, avec sa graisse', () => {
    const css = lire(genererProjetMoteur(...plus(TROIS, { polices })), /styles\.css$/);
    const fiches = [...css.matchAll(/@font-face \{([^}]*)\}/g)].map((m) => `${m[1]!.match(/font-family: '([^']+)'/)![1]} ${m[1]!.match(/font-weight: (\d+)/)?.[1] ?? ''}`.trim());
    expect(fiches).toEqual(['Dessin 500', 'Dessin', 'Dessin 600', 'Lettre']);
    expect(css).toMatch(/h1, h2[^}]*font-weight: 500;/);
  });
  it('Apple, Android et Windows livrent chaque fichier avec sa graisse, et le CSS nomme la police en plus', () => {
    const { fichiers } = genererProjetApple(...plus(TROIS, { polices }));
    expect([...fichiers.values()].join('\n')).toMatch(/"Dessin", 500\.0\)[^\n]*"Dessin", 400\.0\)[^\n]*"Dessin", 600\.0\)[^\n]*"Lettre", 400\.0\)/);
    expect(lire(fichiers, /PageAccueil\.swift$/)).toContain('PolicesHumalis.vrai("Lettre")');
    const kt = [...genererProjetAndroid(...plus(TROIS, { polices })).fichiers.values()].join('\n');
    for (const g of [400, 500, 600]) expect(kt).toMatch(new RegExp(`Font\\(R\\.font\\.\\w+, androidx\\.compose\\.ui\\.text\\.font\\.FontWeight\\(${g}\\)\\)`));
    expect(kt).toMatch(/fontFamily = Polices\.\w*lettre/);
    expect(lire(genererProjetWindows(...plus(TROIS, { polices })).fichiers, /App\.cs$/)).toContain('Polices.GraisseTitres = FontWeight.FromOpenTypeWeight(500);');
  });
  it('sans fichier, avec une graisse impossible ou en double : refusé ; une police que rien ne nomme : un avis', () => {
    const dit = (...p: string[]) => diagnostics(programme(...theme(...p), ...page('>texte "x"').split('\n'))).join('\n');
    expect(dit('police "Dessin"')).toMatch(/erreur 2 .*depuis "\.\/dessin\.ttf"/);
    expect(dit('police "Dessin" graisse 50 depuis "./a.ttf"')).toMatch(/erreur 2 .*de 100 à 900/);
    expect(dit('police texte "Dessin" depuis "./a.ttf"', 'police "Dessin" graisse 400 depuis "./b.ttf"')).toMatch(/erreur 3 .*graisse 400 \(ligne 2\)/);
    expect(dit('police texte "Dessin" depuis "./a.ttf"', 'police "Dessin" graisse 600 depuis "./b.ttf"')).not.toMatch(/Dessin/);
    expect(dit('police "Dessin" depuis "./a.ttf"')).toMatch(/avertissement 2 .*aucun style ne la nomme/);
  });
  it.runIf(SWIFTC)('Apple choisit le fichier le plus proche, comme un navigateur', () => {
    const debut = INTERFACE_SWIFT.indexOf('enum PolicesHumalis {');
    const type = INTERFACE_SWIFT.slice(debut, INTERFACE_SWIFT.indexOf('\n}\n', debut) + 3);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-graisses-'));
    try {
      writeFileSync(join(dossier, 'main.swift'), `import SwiftUI\n${type}\nPolicesHumalis.fichiers["D"] = [(400, "n"), (500, "m"), (700, "g")]\nprint([100, 300, 400, 500, 600, 700, 900].map { PolicesHumalis.vrai("D", $0) }.joined(), PolicesHumalis.vrai("Autre", 600))\n`);
      const c = spawnSync('swiftc', ['-swift-version', '6', join(dossier, 'main.swift'), '-o', join(dossier, 'essai')], { encoding: 'utf8' });
      expect(c.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
      expect(spawnSync(join(dossier, 'essai'), { encoding: 'utf8' }).stdout.trim()).toBe('nnnmggg Autre');
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 120_000);
});

describe('l’œil du mot de passe', () => {
  const ENTREE = page('>variable garde = ""', '>formulaire "acces" :', '>>champ email "Adresse" avec obligatoire', '>>champ mot de passe "Secret" avec obligatoire', '>>bouton "Entrer"', '>quand le formulaire "acces" est soumis :', '>>changer garde par champ "Secret"');
  it('chaque cible le donne, et le mot de passe se cache de nouveau à l’envoi', () => {
    expect(cibles.apple(ENTREE)).toMatch(/MotDePasseHumalis/);
    expect(cibles.apple(ENTREE)).toContain('SecretsHumalis');
    expect(cibles.android(ENTREE)).toContain('OeilHumalis');
    expect(cibles.android(ENTREE)).toContain('SecretsHumalis');
    expect(cibles.windows(ENTREE)).toContain('UI.CacherSecrets();');
    expect(lire(genererProjetWindows(...plus(ENTREE, {})).fichiers, /Humalis\/.*\.cs$/)).toContain('AvecOeil(secret');
    expect([...genererProjetStatique(...plus(ENTREE, {})).values()].join('\n')).toMatch(/aria-pressed/);
  });
  it('dans une page dessinée, le champ prend la largeur de sa boîte : à la taille de son texte, un mot de passe caché serait invisible', () => {
    const swift = [...genererProjetApple(...plus(ENTREE.replace('page "accueil" :', 'page "accueil" dessinee pour 900 par 700 :'), {})).fichiers.values()].join('\n');
    const champ = swift.slice(swift.indexOf('struct SaisieDessineeHumalis'), swift.indexOf('struct EtatDeVueHumalis'));
    expect(champ).toMatch(/maxWidth: \.infinity, alignment: \.leading\)\s+\.itemHumalis\(\.ligne\)/);
    expect(champ).toContain('OeilHumalis(visible: $visible)');
  });
  it('une page sans mot de passe n’en porte rien', () => {
    const sans = page('>champ "Nom"', '>texte champ "Nom"');
    for (const [nom, cible] of Object.entries(cibles)) expect(cible(sans), nom).not.toMatch(/Oeil|Secrets/);
  });
});
