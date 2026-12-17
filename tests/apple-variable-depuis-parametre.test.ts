import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « variable note = m.note » dans un composant qui reçoit m : Swift interdit qu'une propriété en initialise une autre
 * (« cannot use instance member 'm' within property initializer »), et l'application ne se construisait pas.
 */
const vue = (motif: RegExp, ...lignes: string[]) => {
  const c = compiler(programme(...lignes));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return [...genererProjetApple(c.application! as never, { nom: 'Essai', source: 'a.humalis' } as never).fichiers].find(([n]) => motif.test(n))![1] as string;
};
const ACTION = ['>bouton "Plus"', '>quand l\'utilisateur clique sur "Plus" :', '>>changer note par note + 1'];

describe('Apple : une variable qui commence par ce que la vue reçoit', () => {
  it('un paramètre de composant, un de ses champs, un texte fait avec lui', () => {
    const code = vue(/ComposantAvis\.swift$/, 'composant "Avis" :', '>parametre m', '>parametre nom_recu', '>variable note = m.note', '>variable salut = "Bonjour {nom_recu}"', '>variable suite_lue = salut', '>texte "{note} {suite_lue}"', ...ACTION, '', 'page "accueil" :', '>variable un_avis = fiche avec note 3', '>titre "Essai"', '>Avis avec m un_avis et nom_recu "Ada"');
    expect(code).not.toMatch(/@State private var \w+: [^=\n]+ = .*\b(m|nomRecu)\b/);
    expect(code).toMatch(/init\(m: [^,]+, nomRecu: String\) \{[\s\S]*?self\.m = m[\s\S]*?_note = State\(initialValue: note\)[\s\S]*?_suiteLue = State\(initialValue: suiteLue\)/);
  });
  it('le paramètre de l’adresse d’une page', () => {
    const code = vue(/PageProduit\.swift$/, 'page "accueil" :', '>titre "Essai"', '>lien "Voir" vers "produit" avec id "7"', 'page "produit" avec parametre id :', '>variable choisi = id', '>titre "Produit"', '>texte choisi', '>bouton "Autre"', '>quand l\'utilisateur clique sur "Autre" :', '>>changer choisi par "8"');
    expect(code).toMatch(/init\(id: String[^)]*\) \{[\s\S]*?_choisi = State\(initialValue: choisi\)/);
  });
  it('un champ d’une fiche facultative rangé dans une variable souple : la valeur entière, pas ses lettres', () => {
    const code = vue(/PageAccueil\.swift$/, 'source "suivi" :', '>adresse "https://api.exemple.org"', '>donnee lot_lu :', '>>suivant : texte', '>route "signaux" :', '>>lire un lot_lu', 'page "accueil" :', '>variable lot = rien', '>variable curseur = rien', '>titre "Essai"', '>texte "{curseur}"', '>bouton "Plus"', '>quand l\'utilisateur clique sur "Plus" :', '>>envoyer requete vers "signaux" de la source "suivi" dans lot', '>>changer curseur par lot.suivant');
    expect(code).toContain('curseur = (lot?.suivant).map { ValeurHumalis($0) }');
  });
  it('« n’est pas introuvable », « n’est pas en erreur » : toute la comparaison est niée', () => {
    const code = vue(/PageAccueil\.swift$/, 'source "suivi" :', '>adresse "https://api.exemple.org"', '>donnee lot_lu :', '>>suivant : texte', '>route "signaux" :', '>>lire un lot_lu', 'page "accueil" :', '>variable lot = rien', '>titre "Essai"', '>quand la page se charge :', '>>envoyer requete vers "signaux" de la source "suivi" dans lot', '>si lot n\'est pas introuvable :', '>>texte "Là"', '>si lot n\'est pas en erreur et lot n\'est pas en chargement :', '>>texte "Bien"');
    expect(code).toContain('!(etatLot.statut == .introuvable)');
    expect(code).not.toMatch(/!etatLot\.statut ==/);
  });
  it('une vue qui n’en a pas besoin garde son code simple', () => {
    expect(vue(/ComposantAvis\.swift$/, 'composant "Avis" :', '>parametre m', '>variable note = 1', '>texte "{note} {m}"', ...ACTION, '', 'page "accueil" :', '>titre "Essai"', '>Avis avec m 3')).not.toContain('init(');
  });
});
