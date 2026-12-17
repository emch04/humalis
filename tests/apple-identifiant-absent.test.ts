import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Une donnée d'API sans identifiant (« auteur ») : SwiftUI lui en ajoute un, vide, pour l'afficher. Il repartait vers l'API
 * avec la fiche. Il n'est écrit dans le JSON que s'il a été reçu.
 */
const SOURCE = programme('source "api" :', '>adresse "https://api.exemple.org"', '>donnee auteur :', '>>nom : texte', '>donnee mission :', '>>id : texte', '>>titre : texte', '>>ecrite_par : auteur', '>>relue_par : liste de auteur', '>route "missions" :', '>>lire une liste de mission', '>>creer mission', 'page "accueil" :', '>variable recues = []', '>titre "A"', '>quand la page se charge :', '>>envoyer requete vers "missions" de la source "api" dans recues', '>pour chaque m dans recues :', '>>texte m.ecrite_par.nom', '>>bouton "Copier"', '>>quand l\'utilisateur clique sur "Copier" :', '>>>envoyer requete vers "missions" de la source "api" avec copie = m');

describe('Apple : un identifiant que l’API n’a pas donné ne repart pas', () => {
  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('dans une fiche, au fond d’une autre, et dans une liste', () => {
    const c = compiler(SOURCE);
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis' });
    const valeurs = [...fichiers].find(([f]) => f.endsWith('/Valeurs.swift'))![1];
    const donnees = [...fichiers.values()].find((v) => typeof v === 'string' && v.includes('struct Mission: FicheHumalis')) as string;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-identifiant-swift-'));
    const mission = { id: 'm1', titre: 'T', ecritePar: { nom: 'Awa' }, reluePar: [{ nom: 'Léo' }, { nom: 'Mia', id: 'a7' }] };
    try {
      const debut = valeurs.indexOf('// ─── Décimaux exacts et octets');
      const fin = valeurs.indexOf('// ───', debut + 10);
      writeFileSync(join(dossier, 'Donnees.swift'), donnees);
      writeFileSync(join(dossier, 'Valeurs.swift'), `import Foundation
func formaterNombre(_ v: Double) -> String { String(v) }
func formaterNombre(_ v: Int) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }
${valeurs.slice(valeurs.indexOf('protocol AffichableHumalis'), valeurs.indexOf('// ─── Listes et nombres'))}
${valeurs.slice(debut, fin === -1 ? undefined : fin)}
${/func texteNombreJsHumalis[\s\S]*?\n\}\n/.exec(valeurs)![0]}`);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
let lue = try! JSONDecoder().decode(Mission.self, from: Data(${JSON.stringify(JSON.stringify(mission))}.utf8))
print(lue.reluePar.map(\\.id))
print(String(data: try! JSONEncoder().encode(ValeurHumalis(lue)), encoding: .utf8)!)
`);
      const r = spawnSync('swiftc', ['-module-cache-path', join(dossier, 'cache'), 'Valeurs.swift', 'Donnees.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
      const [ids, envoi] = spawnSync(join(dossier, 'essai'), { encoding: 'utf8' }).stdout.trim().split('\n');
      expect(ids).toBe('["", "a7"]');
      expect(JSON.parse(envoi!)).toEqual(mission);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);
});
