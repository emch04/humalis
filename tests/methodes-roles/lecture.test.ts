import { describe, it, expect } from 'vitest';
import { analyser } from '../../src/lexer/lexer.js';
import { analyserSyntaxe } from '../../src/parser/parser.js';
import { programme } from '../analyse/aide.js';
import type { DeclarationType, DeclarationRole, Instruction, Expression } from '../../src/parser/ast.js';

// Les méthodes et les rôles (plan du 1er décembre 2026) : la lecture des phrases. On lit ici l'arbre tel que le
// parser le donne avant le dépliage des méthodes en fonctions (option « garderMethodes »).

const lire = (...lignes: string[]) => analyserSyntaxe(analyser(programme(...lignes)), { garderMethodes: true });

const COMPTE = [
  'role affichable :',
  '>fonction description rend texte',
  '',
  'role compte_bancaire :',
  '>fonction deposer avec montant (nombre)',
  '>fonction peut_retirer avec montant (nombre) rend booleen',
  '',
  'type compte qui respecte affichable et compte_bancaire :',
  '>titulaire : texte',
  '>solde : nombre',
  '',
  '>fonction deposer avec montant (nombre) :',
  '>>changer solde par solde + montant',
  '',
  '>fonction peut_retirer avec montant (nombre) rend booleen :',
  '>>rendre solde est superieur ou egal a montant',
  '',
  '>fonction description rend texte :',
  '>>rendre "{titulaire} : {solde}"',
  '',
  '>fonction moi_meme rend compte :',
  '>>rendre ce compte',
];

const typeCompte = (p: ReturnType<typeof lire>) => p.typesDeclares!.find((t) => t.nom === 'compte') as DeclarationType;

describe('méthodes et rôles — la lecture', () => {
  it('lit les méthodes d’un type, après ses champs', () => {
    const compte = typeCompte(lire(...COMPTE, '', 'programme :', '>afficher "x"'));
    expect(compte.champs.map((c) => c.nom)).toEqual(['titulaire', 'solde']);
    expect(compte.methodes!.map((m) => m.nom)).toEqual(['deposer', 'peut_retirer', 'description', 'moi_meme']);
  });

  it('lit « qui respecte » après le nom du type', () => {
    const compte = typeCompte(lire(...COMPTE, '', 'programme :', '>afficher "x"'));
    expect(compte.respecte!.map((r) => r.nom)).toEqual(['affichable', 'compte_bancaire']);
  });

  it('lit un rôle : des signatures, sans corps', () => {
    const roles = lire(...COMPTE, '', 'programme :', '>afficher "x"').roles as DeclarationRole[];
    expect(roles.map((r) => r.nom)).toEqual(['affichable', 'compte_bancaire']);
    const bancaire = roles[1]!;
    expect(bancaire.fonctions.map((f) => f.nom)).toEqual(['deposer', 'peut_retirer']);
    expect(bancaire.fonctions[1]!.retour).toMatchObject({ genre: 'booleen' });
    expect(bancaire.fonctions[0]!.parametres[0]).toMatchObject({ nom: 'montant', type: { genre: 'nombre' } });
  });

  it('refuse une fonction écrite avec un corps dans un rôle', () => {
    expect(() => lire('role affichable :', '>fonction description rend texte :', '>>rendre "x"', '', 'programme :', '>afficher "x"')).toThrow(/un rôle ne contient que des signatures/);
  });

  it('refuse une méthode écrite avant un champ', () => {
    expect(() => lire('type compte :', '>fonction vide rend nombre :', '>>rendre 0', '>solde : nombre', '', 'programme :', '>afficher "x"')).toThrow(/les champs viennent d.abord, puis les fonctions/);
  });

  it('lit un appel de méthode, seul sur une ligne et dans une valeur', () => {
    const p = lire(...COMPTE, '', 'programme :', '>variable mien = compte avec titulaire "Camille" et solde 10', '>mien.deposer(5)', '>variable ok = mien.peut_retirer(3)', '>variable d = banque.principal.description()');
    const corps = p.programme!.corps;
    const seule = corps[1] as Extract<Instruction, { type: 'ExecutionMethode' }>;
    expect(seule.type).toBe('ExecutionMethode');
    expect(seule.appel).toMatchObject({ type: 'AppelMethode', methode: 'deposer', objet: { type: 'Reference', nom: 'mien' } });
    expect(seule.appel.arguments).toHaveLength(1);
    expect((corps[2] as { valeur: Expression }).valeur).toMatchObject({ type: 'AppelMethode', methode: 'peut_retirer' });
    expect((corps[3] as { valeur: Expression }).valeur).toMatchObject({ type: 'AppelMethode', methode: 'description', objet: { type: 'AccesChamp', champ: 'principal' } });
  });

  it('lit un appel de méthode sur une valeur entre parenthèses', () => {
    const p = lire(...COMPTE, '', 'programme :', '>variable comptes = [compte avec titulaire "Camille" et solde 10]', '>(element 1 de comptes).deposer(5)');
    expect(p.programme!.corps[1]).toMatchObject({ type: 'ExecutionMethode', appel: { methode: 'deposer', objet: { type: 'ElementDe' } } });
  });

  it('lit « ce compte » dans une méthode', () => {
    const moi = typeCompte(lire(...COMPTE, '', 'programme :', '>afficher "x"')).methodes!.find((m) => m.nom === 'moi_meme')!;
    expect(moi.corps[0]).toMatchObject({ type: 'Rendre', valeur: { type: 'CetteFiche', nomType: 'compte' } });
  });

  it('lit le type écrit sur une variable', () => {
    const p = lire(...COMPTE, '', 'programme :', '>variable choses (liste de affichables) = []');
    expect(p.programme!.corps[0]).toMatchObject({ type: 'Variable', nom: 'choses', typeAnnote: { genre: 'liste', de: { genre: 'nomme', nom: 'affichables' } } });
  });

  it('garde « role » comme nom ordinaire ailleurs', () => {
    const p = lire('programme :', '>variable role = "admin"', '>variable utilisateur = fiche avec role "membre"', '>afficher utilisateur.role', '>afficher role');
    expect(p.programme!.corps).toHaveLength(4);
    expect(p.roles ?? []).toHaveLength(0);
  });
});

describe('« afficher (…) » (défaut trouvé le 1er décembre)', () => {
  it('« afficher (x).champ » affiche le champ, au lieu d’appeler une fonction nommée « afficher »', () => {
    const p = analyserSyntaxe(analyser(programme('programme :', '>variable comptes = [fiche avec solde 3]', '>afficher (element 1 de comptes).solde')));
    expect(p.programme!.corps[1]).toMatchObject({ type: 'Action', action: 'afficher', arguments: [{ type: 'AccesChamp', champ: 'solde' }] });
  });
});

describe('une fonction d’actions nommée comme une action', () => {
  it('« ajouter(3) », collé à la parenthèse, appelle encore la fonction « ajouter »', () => {
    const p = analyserSyntaxe(analyser(programme('variable total = 0 avec partagee', '', 'fonction ajouter avec x :', '>changer total par total + x', '', 'page "a" :', '>titre "A"', '>bouton "Plus"', '>quand l\'utilisateur clique sur "Plus" :', '>>ajouter(3)')));
    const evenement = p.pages[0]!.corps.find((i) => i.type === 'Evenement') as { action: { corps: { type: string }[] } } | undefined;
    expect(JSON.stringify(evenement)).not.toContain('"action":"ajouter"');
  });
});
