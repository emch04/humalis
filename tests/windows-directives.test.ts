import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

// Vu en construisant une vraie application en version finale : le fichier des clés d'accès citait « IDictionary<…> » sans
// « using System.Collections.Generic ». Le projet produit n'a pas de directive d'office : chaque fichier écrit les siennes.
const SOURCE = `serveur "carnet" :
    emails
    double authentification par email
    appareils de confiance pendant 30 jours
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note

page "accueil" :
    formulaire "entree" :
        champ email "Email"
        champ mot de passe "Mot de passe"
        champ mot de passe "Nouveau"
        bouton "Entrer"
    quand le formulaire "entree" est soumis :
        se connecter avec champ "Email" et champ "Mot de passe"
        changer le mot de passe avec champ "Mot de passe" et champ "Nouveau"
`;
/** Un type générique, et l'espace de noms qui le porte. */
const ESPACES: [RegExp, string][] = [
  [/(?<![\w.])(?:IDictionary|IEnumerable|ICollection|IList|IReadOnlyList|IReadOnlyDictionary|Dictionary|List|HashSet|Queue|Stack|KeyValuePair|SortedDictionary)</, 'System.Collections.Generic'],
  [/(?<![\w.])(?:ConcurrentDictionary|ConcurrentQueue)</, 'System.Collections.Concurrent'],
  [/(?<![\w.])Task(?:<|\.Run|\.Delay|\.CompletedTask)/, 'System.Threading.Tasks'],
];
const sansTextes = (code: string) => code.replace(/\/\/[^\n]*/g, '').replace(/"(?:\\.|[^"\\\n])*"/g, '""');

describe('le C# produit écrit toutes ses directives', () => {
  const { application, diagnostics } = compiler(SOURCE);
  it('chaque fichier nomme les espaces de noms des types qu’il emploie', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const fichiers = [...(genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis', serveur: 'https://essai.exemple.cd' } as never).fichiers as Map<string, unknown>)].filter((f): f is [string, string] => f[0].endsWith('.cs') && typeof f[1] === 'string');
    const communs = new Set(fichiers.flatMap(([, c]) => [...c.matchAll(/^global using ([\w.]+);/gm)].map((m) => m[1])));
    const manques = fichiers.flatMap(([chemin, code]) => ESPACES.filter(([type, espace]) => type.test(sansTextes(code)) && !communs.has(espace) && !code.includes(`using ${espace};`)).map(([, espace]) => `${chemin} : ${espace}`));
    expect(fichiers.length).toBeGreaterThan(10);
    expect(manques).toEqual([]);
  });
});
