import { describe, it, expect } from 'vitest';
import { analyser } from '../../src/lexer/lexer.js';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';

// Manque n° 3 du site public : un guillemet dans un texte s'écrit \" ; tout autre antislash reste tel quel.
const chaine = (source: string) => analyser(source).find((t) => t.type === 'CHAINE')!.valeur;

describe('les guillemets dans un texte', () => {
  it('\\" donne un guillemet, sans fermer le texte', () => {
    expect(chaine('texte "Il a dit \\"bonjour\\""')).toBe('Il a dit "bonjour"');
  });

  it('tout autre antislash reste tel quel, même doublé (les programmes existants ne changent pas)', () => {
    expect(chaine('texte "a\\\\b"')).toBe('a\\\\b');
    expect(chaine('texte "C:\\dossier"')).toBe('C:\\dossier');
  });

  it('un texte qui finit par \\" reste non fermé, avec le message habituel', () => {
    expect(() => analyser('texte "abc\\"')).toThrow(/guillemet manquant/);
  });

  it('le guillemet arrive tel quel dans le web et le statique', () => {
    const { application } = compiler('page "a" :\n    titre "Le mot \\"page\\""\n');
    const web = [...genererProjetMoteur(application!, { nom: 'a', adresse: 'https://a.fr', source: 'a.humalis' }).values()].join('\n');
    expect(web).toContain('Le mot "page"');
    const statique = genererProjetStatique(application!, { nom: 'a', source: 'a.humalis' }).get('index.html')!;
    expect(statique).toMatch(/Le mot (&quot;|")page(&quot;|")/);
  });
});

describe('les accolades dans un {code "…"}', () => {
  const parties = (source: string) => analyser(source).find((t) => t.type === 'CHAINE')!.parties;

  it('une accolade entre guillemets ne ferme pas le morceau de code', () => {
    expect(parties('texte "Écris {code "{prenom}"} ici"')).toContainEqual({ type: 'code', valeur: '{prenom}' });
    expect(parties('texte "a {code "}"} b {code "{"} c"')).toEqual([
      { type: 'texte', valeur: 'a ' },
      { type: 'code', valeur: '}' },
      { type: 'texte', valeur: ' b ' },
      { type: 'code', valeur: '{' },
      { type: 'texte', valeur: ' c' },
    ]);
  });

  it('une variable dans un texte reste une variable', () => {
    expect(parties('texte "Bonjour {prenom} !"')).toContainEqual({ type: 'variable', valeur: 'prenom' });
  });
});

describe('un {code "…"} est recopié tel quel', () => {
  const parties = (source: string) => analyser(source).find((t) => t.type === 'CHAINE')!.parties;

  it('guillemets et antislashs compris, jusqu\'au premier "}', () => {
    expect(parties('texte "Écris {code "\\""} pour un guillemet."')).toContainEqual({ type: 'code', valeur: '\\"' });
    expect(parties('texte "{code "a "b" c"} fin"')).toContainEqual({ type: 'code', valeur: 'a "b" c' });
  });
});

describe('un {code "…"} qui contient des accolades', () => {
  const parties = (source: string) => analyser(source).find((t) => t.type === 'CHAINE')!.parties;

  it('peut montrer un {accent "…"} entier', () => {
    expect(parties('texte "Écris {code "{accent "mot"}"} ici"')).toContainEqual({ type: 'code', valeur: '{accent "mot"}' });
  });
});
