import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift } from './aide-serveur-natif.js';

/** Une réponse dont un seul élément est abîmé : la liste garde les bons, comme sur le site, au lieu de se vider sans rien dire. */
const PROGRAMME = String.raw`import Foundation
func lue(_ json: String) -> String { let l = (try? JSONDecoder().decode(Lot.self, from: Data(json.utf8))) ?? Lot(); return "\(l.avis.map { $0.titre }) \(l.mots)" }
print("§" + lue(#"{"avis":[{"id":"1","titre":"un"},{"id":"2","titre":"deux"}],"mots":["a","b"]}"#))
print("§" + lue(#"{"avis":[null,{"id":7,"titre":{"a":1}},"texte",{"id":"b","titre":"bonne"}],"mots":["a",3,null,"b"]}"#))
print("§" + lue(#"{"avis":"non","mots":{"a":1}}"#))
print("§" + lue(#"{}"#))
`;

describe('une liste reçue avec un élément abîmé, sur Apple', () => {
  it.skipIf(!avecSwift)('les bons éléments restent (exécuté)', () => {
    const { application, diagnostics } = compiler(programme('source "s" :', '>adresse "https://api.exemple.fr"', '>donnee avis_recu :', '>>titre : texte', '>donnee lot :', '>>avis : liste de avis_recu', '>>mots : liste de texte', '>route "lot" :', '>>lire un lot', '', 'page "accueil" :', '>titre "A"', '>variable recu = rien', '>quand la page se charge :', '>>envoyer requete vers "lot" de la source "s" dans recu', '>si recu n\'est pas rien :', '>>pour chaque un_avis dans recu.avis :', '>>>texte un_avis.titre'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const d = mkdtempSync(join(tmpdir(), 'humalis-liste-abimee-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' }).fichiers as Map<string, unknown>) {
        if (!nom.endsWith('.swift')) continue;
        const f = join(d, `${sources.length}-${basename(nom)}`);
        writeFileSync(f, String(texte).replace(/^@main\n/m, ''));
        sources.push(f);
      }
      writeFileSync(join(d, 'main.swift'), PROGRAMME);
      mkdirSync(join(d, 'cache'));
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), ...sources, join(d, 'main.swift')], { encoding: 'utf8', timeout: 400_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const r = spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } });
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))).toEqual(['["un", "deux"] ["a", "b"]', '["", "bonne"] ["a", "b"]', '[] []', '[] []']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 520_000);
});
