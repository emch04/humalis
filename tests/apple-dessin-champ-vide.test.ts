import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

const page = (css: string, ...lignes: string[]) => {
  const r = compiler(programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 1440 par 900 :', '>titre "A"', ...lignes));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', css]]) });
  return { code: String(fichiers.get('Essai/Pages/PageAccueil.swift')), dessin: String(fichiers.get('Essai/Humalis/Dessin.swift')), rapport: String(fichiers.get('DESSIN-SUR-APPLE.md') ?? '') };
};
const ligneDe = (code: string, texte: string) => { const l = code.split('\n'); const i = l.findIndex((x) => x.includes(texte)); return l.slice(Math.max(0, i - 4), i + 1).join('\n'); };

describe('Apple, page dessinée : ce qu’une saisie change autour d’elle', () => {
  it('« :has(textarea:placeholder-shown) » : le bouton d’envoi suit le champ vide', () => {
    const { code } = page('.carte:has(textarea:placeholder-shown) .envoi{display:none}', '>bloc avec style "carte" :', '>>champ texte long "Message" avec indice "Écris"', '>>bouton "Envoyer" avec style "envoi"', '>>quand l\'utilisateur clique sur "Envoyer" :', '>>>afficher champ "Message"');
    expect(ligneDe(code, '"Envoyer"')).toMatch(/champMessage\.isEmpty \? /);
  });
  it('« input:checked » : un texte voisin suit la case', () => {
    const { code } = page('.carte:has(input:checked) .suite{color:#ff0000}', '>bloc avec style "carte" :', '>>case a cocher "Accepter"', '>>texte "Suite" avec style "suite"');
    expect(ligneDe(code, '"Suite"')).toMatch(/champAccepter \? /);
  });
  it('cinq modes qui s’excluent et une sélection : tous suivis, sans avis', () => {
    const modes = ['a', 'b', 'c', 'd', 'e'];
    const { code, dessin, rapport } = page(modes.map((m, i) => `.m-${m}{width:${10 + i}px}`).join('') + '.choisi{color:#123456}', '>variable mode = "a"', '>variable pris = faux', `>bloc avec style "x" et style "choisi" si pris et ${modes.map((m) => `style "m-${m}" si mode est egal a "${m}"`).join(' et ')} :`, '>>texte "T"');
    const largeurs = [...code.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => new RegExp(`static let ${m[1]} = .*?"la":\\{"p":(\\d+)\\}`).exec(dessin)?.[1]).filter(Boolean);
    expect(new Set(largeurs)).toEqual(new Set(['10', '11', '12', '13', '14']));
    expect(rapport).not.toContain('plus de quatre conditions');
  });
  it('un montant « null » reste absent dans un composant, jamais zéro', () => {
    const r = compiler(programme('source "s" :', '>adresse "https://a.exemple"', '>donnee poste :', '>>nom : texte', '>>cout : nombre', '>route "postes" :', '>>lire une liste de poste', '', 'composant "Cout" :', '>parametre montant', '>si montant est rien :', '>>texte "Pas mesuré"', '>sinon :', '>>texte "{montant}"', '', 'composant "Rangee" :', '>parametre poste_lu', '>Cout avec montant poste_lu.cout', '', 'page "accueil" :', '>titre "A"', '>variable lignes = []', '>quand la page se charge :', '>>envoyer requete vers "postes" de la source "s" dans lignes', '>pour chaque p dans lignes :', '>>Rangee avec poste_lu p', '>Cout avec montant rien'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis' });
    const ligne = [...fichiers].find(([n]) => /ComposantRangee/.test(n))![1] as string;
    expect(ligne).not.toMatch(/montant: [^\n]*\["cout"\]\.enNombre\)/);
  });
});

/** SwiftUI lance la tâche d'un champ dès l'ouverture : l'événement partait sans que personne n'ait écrit, et vidait une sélection. */
it('Apple : « arrete d’ecrire » attend que la personne change la valeur', () => {
  const r = compiler(programme('page "accueil" :', '>titre "A"', '>variable choix = "a"', '>champ "Chercher"', '>quand l\'utilisateur arrete d\'ecrire dans "Chercher" :', '>>changer choix par ""'));
  const code = String(genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis' }).fichiers.get('Essai/Pages/PageAccueil.swift'));
  expect(code).toMatch(/@State private var pause1ChampChercher: String\? = nil/);
  expect(code).toMatch(/\.task\(id: champChercher\) \{ let ecrite = champChercher; if pause1ChampChercher == nil \|\| pause1ChampChercher == ecrite[^{]*\{ pause1ChampChercher = ecrite; return \}/);
});

describe('Apple, page dessinée : ce que le style écrit arrive dans l’application', () => {
  it('chaque valeur du style est relue : aucune n’est oubliée dans la liste des clés', () => {
    const { dessin } = page('.x{color:red}', '>texte "T" avec style "x"');
    const bloc = dessin.slice(dessin.indexOf('struct DonneesStyleHumalis'));
    const [valeurs, cles] = [bloc.slice(0, bloc.indexOf('enum CodingKeys')), bloc.slice(bloc.indexOf('enum CodingKeys'), bloc.indexOf('\n    }', bloc.indexOf('enum CodingKeys')))];
    const noms = [...valeurs.matchAll(/^ {4}var (.*)$/gm)].flatMap((m) => m[1]!.split(/,\s*(?=\w+\s*:)/).map((x) => /^\s*(\w+)/.exec(x)![1]!));
    expect(noms.length).toBeGreaterThan(60);
    expect(noms.filter((n) => !new RegExp(`\\b${n}\\b`).test(cles))).toEqual([]);
  });
  it('« repeat(auto-fill, minmax(min(100%, 300px), 1fr)) » garde ses 300 points', () => {
    expect(page('.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))}', '>bloc avec style "g" :', '>>texte "T"').dessin).toContain('"co":[{"af":300}]');
  });
  it('une liste se centre en hauteur ; une zone « field-sizing: content » suit son texte', () => {
    const { dessin } = page('textarea{field-sizing:content;max-height:200px}', '>champ texte long "Message"', '>liste deroulante "Choix" parmi ["a", "b"]');
    expect(dessin).toMatch(/"au":true/);
    expect(dessin).toMatch(/"cv":true/);
  });
});
