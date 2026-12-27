/**
 * Deux composants posent la même question au serveur pour la même variable partagée (un menu dessiné deux fois), et la vue du
 * dernier est remplacée : iOS et Android annulent sa demande. La réponse de l'autre était jetée (« la dernière requête gagne »), et
 * la variable restait vide pour toujours. Pour la même question, la première réponse arrivée sert ; jamais après une plus récente.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INTERFACE_KT } from '../src/cibles/android/bibliotheque.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { MINUTERIES_SWIFT } from '../src/cibles/apple/systeme.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { avecSwift } from './aide-serveur-natif.js';
import { programme } from './analyse/aide.js';

const ATTENDU = [
  'annulée : premier oui',
  'puis la plus récente : oui, le premier en retard : non',
  'autre question : non, la dernière : oui',
  'un envoi entre les deux : non',
  'un envoi d’avant : oui',
  'session finie : non',
  'sans question : non',
];

/** Le même déroulé, écrit pour les deux langages. */
const DEROULE = (soit: string, creer: string, dire: (t: string) => string, sessionFinie: string) => `
${soit} j = ${creer}
${soit} a1 = j.nouveau("x", "api", "/statut")
${soit} a2 = j.nouveau("x", "api", "/statut")
${dire('annulée : premier #(oui(j.prendre("x", a1)))')}
${dire('puis la plus récente : #(oui(j.prendre("x", a2))), le premier en retard : #(oui(j.prendre("x", a1)))')}
${soit} b1 = j.nouveau("x", "api", "/org/a")
${soit} b2 = j.nouveau("x", "api", "/org/b")
${dire('autre question : #(oui(j.prendre("x", b1))), la dernière : #(oui(j.prendre("x", b2)))')}
${soit} c1 = j.nouveau("x", "api", "/liste")
JetonsRequetes.unEnvoi()
${soit} c2 = j.nouveau("x", "api", "/liste")
${dire('un envoi entre les deux : #(oui(j.prendre("x", c1)))')}
${soit} d2 = j.nouveau("x", "api", "/liste")
${dire('un envoi d’avant : #(oui(j.prendre("x", c2)))')}
${soit} e1 = j.nouveau("x", "api", "/moi")
${sessionFinie}
${dire('session finie : #(oui(j.prendre("x", e1)))')}
${soit} f1 = j.nouveau("x")
${soit} f2 = j.nouveau("x")
${dire('sans question : #(oui(j.prendre("x", f1)))')}
`;
const classe = (texte: string, debut: RegExp) => { const i = texte.search(debut); return texte.slice(i, texte.indexOf('\n}\n', i) + 3); };

describe('la même question posée deux fois', () => {
  it.skipIf(!avecSwift)('Apple, exécuté (swiftc)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-question-swift-'));
    try {
      const corps = DEROULE('let', 'JetonsRequetes()', (t) => `print("${t.replaceAll('#(', '\\(')}")`, 'JetonsRequetes.fins += 1');
      writeFileSync(join(d, 'main.swift'), `import Foundation\nenum ErreurHumalis: Error { case annulee }\nfunc oui(_ b: Bool) -> String { b ? "oui" : "non" }\n${classe(MINUTERIES_SWIFT, /@MainActor final class JetonsRequetes/)}\n@MainActor func jouer() {${corps}_ = (d2, f2)\n}\nawait jouer()\n`);
      const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), join(d, 'main.swift')], { encoding: 'utf8' });
      expect(c.status, c.stderr.slice(0, 1500)).toBe(0);
      expect(spawnSync(join(d, 'essai'), { encoding: 'utf8' }).stdout.trim().split('\n')).toEqual(ATTENDU);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 120_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Android, exécuté (Kotlin)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-question-kt-'));
    try {
      const corps = DEROULE('val', 'JetonsRequetes()', (t) => `println("${t.replace(/#\((oui\(j\.prendre\("x", \w+\)\))\)/g, '${$1}')}")`, 'Session.fins += 1');
      writeFileSync(join(d, 'Essai.kt'), `object Session { var fins = 0 }\nfun oui(b: Boolean) = if (b) "oui" else "non"\n${classe(INTERFACE_KT, /class JetonsRequetes/)}\n@Suppress("UNUSED_VARIABLE")\nfun main() {${corps}}\n`);
      expect(executerKotlinJvm(jvm, d, ['Essai.kt'], 'EssaiKt').trim().split('\n')).toEqual(ATTENDU);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);

  it('le code produit pose la question avec son adresse, ses filtres et sa source, et prend la réponse', () => {
    const r = compiler(programme('source "s" :', '>adresse "https://api.exemple.org"', '>donnee bilan :', '>>nom : texte', '>route "bilans/:org" :', '>>lire un bilan', '',
      'variable vue = rien avec partagee', '',
      'page "accueil" :', '>titre "T"', '>variable org = "a"', '>quand la page se charge :', '>>envoyer requete vers "bilans/{org}" de la source "s" filtrant par mois = org dans vue', '>texte "x"'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const options = { nom: 'Essai', source: 'a.humalis' };
    const tout = (f: Map<string, unknown>, m: RegExp) => [...f].filter(([n]) => m.test(n)).map(([, c]) => String(c)).join('\n');
    const swift = tout(genererProjetApple(r.application as never, options).fichiers, /PageAccueil\.swift$/);
    expect(swift).toMatch(/partages\.nouveau\("vue", "s", [^\n]*bilans[^\n]*, "mois", org\)/);
    expect(swift).toMatch(/, JetonsRequetes\.partages\.prendre\("vue", jeton\d+\) \{/);
    const kotlin = tout(genererProjetAndroid(r.application as never, options).fichiers, /PageAccueil\.kt$/);
    expect(kotlin).toMatch(/partages\.nouveau\("vue", "s", [^\n]*bilans[^\n]*, "mois", /);
    expect(kotlin).toMatch(/if \(JetonsRequetes\.partages\.prendre\("vue", jeton\d+\)\) Partage\.vue = it/);
  });
});
