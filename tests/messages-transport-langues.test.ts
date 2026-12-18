import { describe, expect, it } from 'vitest';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Un site en deux langues : les messages du transport (serveur.js) et de la sécurité du compte (compte-securise.js) restaient en
 * français pour la personne qui lit en anglais (connexion Google ou Apple, notifications, images jointes, limites d'un champ,
 * double authentification…). Chaque phrase montrée passe maintenant par t().
 */
const SOURCE = programme('langues :', '>francais', '>anglais', '',
  'source "centrale" :', '>adresse "https://api.exemple.org"', '>session astratra', '>donnee export :', '>>nom : texte', '>route "exports" :', '>>lire une liste de export', '',
  'page "accueil" :', '>titre "Accueil" en anglais "Home"', '>variable liste = []', '>si utilisateur est connecte :', '>>texte "Bienvenue" en anglais "Welcome"',
  '>bouton "Clé" en anglais "Key"', '>quand l\'utilisateur clique sur "Clé" :', '>>ajouter une cle d\'acces', '>>envoyer requete vers "exports" de la source "centrale" dans liste');
const c = compiler(SOURCE);
const fichiers = genererProjetMoteur(c.application!, { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });

/** Les phrases en français écrites hors de t() : ni commentaire, ni version déjà rangée (« fr: … »). */
function phrasesFrancaises(code: string): string[] {
  const sans = code.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n').replace(/\/\/ [^\n]*/g, '')
    // Ce qui est déjà traduit.
    .replace(/\bt\(\{ fr: [\s\S]*?\}\)/g, 'TRADUIT');
  const trouvees = new Set<string>();
  // Une chaîne commence après un séparateur : jamais au milieu d'une autre (une apostrophe échappée).
  for (const m of sans.matchAll(/(?<=[\s(,=:?[{!+&|])(['"`])((?:(?!\1)[^\\\n]|\\.){6,})\1/g)) {
    const s = m[2]!;
    if (/[a-zàâçéèêëîïôûùüÿœ]{2,}\s+[a-zàâçéèêëîïôûùüÿœ']{2,}/i.test(s) && /[éèàçêûôî]|\b(le|la|les|de|des|un|une|pour|vous|votre|est|pas|ne)\b/i.test(s)) trouvees.add(s);
  }
  return [...trouvees];
}

describe('les messages du transport suivent la langue de la personne', () => {
  it('compile', () => expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));
  for (const nom of ['src/humalis/serveur.js', 'src/humalis/compte-securise.js']) {
    it(`${nom} : aucune phrase en français hors de t()`, () => {
      const code = fichiers.get(nom) as string;
      expect(code).toBeDefined();
      expect(phrasesFrancaises(code)).toEqual([]);
    });
  }
  it('les boutons de la double authentification aussi', () => {
    expect(fichiers.get('src/humalis/compte-securise.js') as string).not.toMatch(/bouton\('(Activer|Désactiver|Vérifier|Annuler|Confirmer|Continuer|Copier)'/);
  });
  it('les limites d’un champ : la phrase entière, avec ses valeurs, dans les deux langues', () => {
    const code = fichiers.get('src/humalis/serveur.js') as string;
    expect(code).toContain('t({ fr: `Le champ « ${champ} » ${faute}.`, en: `The field “${champ}” ${faute}.` })');
    expect(code).toContain('t({ fr: `doit être entre ${min} et ${max}`, en: `must be between ${min} and ${max}` })');
  });
});
