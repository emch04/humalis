import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

// Sur Windows, un filtre absent de l'adresse est rien, comme sur le site : « si id est rien » est vrai.

const { application, diagnostics } = compiler(['page "accueil" :', '    titre "A"', '    lien "Fiche" vers "fiche"', '', 'page "fiche" avec filtre id et filtre tome nombre :', '    titre "F"', '    si id est rien :', '        texte "Aucune fiche"'].join('\n'));
const fichiers = application ? (genererProjetWindows(application, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>) : new Map<string, unknown>();

describe('un filtre absent de l’adresse, sur Windows', () => {
  it('le programme se compile', () => { expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]); });
  it('la page le lit comme rien, jamais comme un texte vide ou zéro', () => {
    const page = String(fichiers.get('Pages/PageFiche.cs'));
    expect(page).toContain('id = new Signal(arguments.Filtre("id"));');
    expect(page).not.toMatch(/arguments\.Lire\("id"\) \?\? ""/);
  });
  it.skipIf(!avecDotnet)('absent ou vide : rien ; donné : sa valeur, un nombre s’il en attend un (exécuté)', async () => {
    const classe = /public sealed class Arguments : [\s\S]*?\n\}\n/.exec(String(fichiers.get('Humalis/Systeme.cs')))![0];
    expect(await lancerCs(application!, `
var a = new Arguments { ["id"] = "f1", ["vide"] = "", ["tome"] = "3", ["part"] = 2.5, ["mot"] = "trois" };
string D(object? v) => v is null ? "rien" : v.GetType().Name + " " + V.T(v);
Console.WriteLine("§" + string.Join(", ", D(a.Filtre("id")), D(a.Filtre("absent")), D(a.Filtre("vide"))));
Console.WriteLine("§" + string.Join(", ", D(a.Filtre("tome", nombre: true)), D(a.Filtre("part", nombre: true)), D(a.Filtre("absent", nombre: true)), D(a.Filtre("mot", nombre: true))));`,
    { 'Arguments.cs': `using System.Collections.Generic;\nnamespace Humalis;\n${classe}` })).toEqual(['String f1, rien, rien', 'Double 3, Double 2.5, rien, rien']);
  }, 240_000);
});
