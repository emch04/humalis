import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Le dépôt se lit sans connaître la façon dont il a été construit : ni numéro d'étape, ni renvoi vers un plan, dans la
 * documentation, le site, les exemples, les messages, le compilateur et le code qu'il produit.
 */
const racine = fileURLToPath(new URL('..', import.meta.url));
const SUIVIS = ['docs', 'site-public', 'exemples', 'catalogue', 'src', 'scripts', 'editeur', 'paquets', 'README.md', 'README.en.md', 'CONTRIBUER.md', 'llms.txt', 'competences'];
const INTERDITS: [string, RegExp][] = [
  ['une étape numérotée', /\b(?:[ée]tapes?|[ÉE]tapes?|[pP]aliers?|[dD]écisions?|[tT]rous?|[cC]hoix|[pP]hrases?|[sS]teps?) [A-Z]{1,2}\d{1,2}\b/],
  ['une zone numérotée', /\b[zZ]ones? \d\b(?! \w*[(=])/],
  ['un sigle de chantier', /\b(?:IA\d{1,2}|PQ\d|R400(?:-Z\d+)?|Z\d\.\d)\b/],
  ['un renvoi vers un plan', /\bplans? 20\d\d-\d\d|[fF]euille de route|session centrale/],
  ['qui a décidé ou relu', /\b(?:[vV]alid|[dD]écid|[tT]ranch)ée?s? (?:par|avec) (?:le|la) (?:responsable|mainteneur)|[dD]écision du (?:responsable|mainteneur|\d)|(?:[rR]evue?|relue?) (?:par )?Codex/],
  ['un niveau de notre plan', /\((?:du |des )?[nN]iveaux? [1-6][A-Z]?(?: (?:et|à) [1-6])?(?: (?:des jeux|de l['’]embarqué))?[),]|\bLe niveau [1-6](?: :|\.| de l['’]embarqué)|\bdu niveau [1-6] (?:des jeux|de l['’]embarqué)/],
  ['un état d’avancement', /État actuel \(|Current status \(|pas encore traduite? en [A-Z]\d|arrivent? (?:à l['’]étape|aux étapes)/],
];

describe('aucune note de chantier dans ce qui se lit', () => {
  it('ni étape, ni zone, ni plan numérotés', () => {
    const fichiers = execFileSync('git', ['ls-files', '--', ...SUIVIS], { cwd: racine, encoding: 'utf8' }).split('\n')
      .filter((f) => /\.(?:ts|mjs|js|md|humalis|py|css|html|txt)$/.test(f) && !/licences\//.test(f));
    expect(fichiers.length).toBeGreaterThan(400);
    const trouves: string[] = [];
    for (const f of fichiers) {
      readFileSync(`${racine}/${f}`, 'utf8').split('\n').forEach((ligne, i) => {
        for (const [quoi, motif] of INTERDITS) {
          const m = motif.exec(ligne);
          if (m) trouves.push(`${f}:${i + 1} (${quoi}) ${ligne.slice(Math.max(0, m.index - 40), m.index + 60).trim()}`);
        }
      });
    }
    expect(trouves).toEqual([]);
  });
});
