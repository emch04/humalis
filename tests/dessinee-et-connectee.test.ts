import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

/**
 * Une application dessinée ET connectée, avec tout ce qui s'ajoute autour (Google, code, clé d'accès, notifications, pages gardées, copie) :
 * les pièces écrites chacune de leur côté doivent vivre ensemble. Deux d'entre elles portaient le même nom, et rien ne se compilait plus.
 */
const SOURCE = (windows = false) => `langues : francais, anglais

pages gardees sur l'appareil :
    preparer "notes"

serveur "carnet" :
    emails
    connexion google
    connexion par cle d'acces
    double authentification par application et email
    appareils de confiance pendant 30 jours
    donnee note par compte :
        titre : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut supprimer note

page "accueil" dessinee pour 390 par 844 :
    titre "Carnet"
    variable jeton = "abc"
    si utilisateur est connecte :
        texte "Bonjour"
        bouton "Sortir"
        quand l'utilisateur clique sur "Sortir" :
            se deconnecter
${windows ? '' : `        bouton "Prévenir"
        quand l'utilisateur clique sur "Prévenir" :
            activer notifications
`}    bouton "Google"
    quand l'utilisateur clique sur "Google" :
        se connecter avec google
    bouton "Copier"
    quand l'utilisateur clique sur "Copier" :
        copier jeton
    fenetre "Lire l'aide" :
        texte "De l'aide"
    bouton "Aide"
    quand l'utilisateur clique sur "Aide" :
        confirmer "Lire l'aide ?" avec oui "Lire" et non "Plus tard" :
            changer jeton par "lu"

page "notes" dessinee pour 390 par 844 :
    titre "Notes"
    variable notes = []
    quand la page se charge :
        envoyer requete vers "notes" dans notes
    pour chaque n dans notes :
        texte n.titre
`;
const options = { nom: 'Essai', source: 'a.humalis', identifiant: 'org.exemple.essai' } as never;
const fichiers = (faire: unknown, windows = false) => {
  const { application, diagnostics } = compiler(SOURCE(windows));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return (faire as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, options).fichiers;
};
/** Les types écrits au premier niveau de plusieurs fichiers, même « private » : Swift les confond dans tout le module. */
const doublons = (f: Map<string, unknown>, fin: string, declaration: RegExp) => {
  const ou = new Map<string, string[]>();
  for (const [n, t] of f) if (n.endsWith(fin)) for (const m of String(t).matchAll(declaration)) ou.set(m[1]!, [...(ou.get(m[1]!) ?? []), basename(n)]);
  return [...ou].filter(([, noms]) => new Set(noms).size > 1).map(([nom, noms]) => `${nom} : ${noms.join(', ')}`);
};

describe('une application dessinée et connectée', () => {
  it('ne déclare aucun type deux fois', () => {
    expect(doublons(fichiers(genererProjetApple), '.swift', /^(?:@\w+(?:\([^)]*\))? )*(?:(?:private|fileprivate|public|final|nonisolated) )*(?:struct|class|enum|actor|protocol) (\w+)/gm)).toEqual([]);
    expect(doublons(fichiers(genererProjetAndroid), '.kt', /^(?:(?:private|internal|public|open|data|sealed|abstract|enum|annotation) )*(?:class|object|interface) (\w+)/gm)).toEqual([]);
    expect(doublons(fichiers(genererProjetWindows, true), '.cs', /^(?:(?:public|internal|sealed|static|abstract|readonly) )*(?:class|struct|enum|interface|record(?: struct)?) (\w+)/gm)).toEqual([]);
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('xcrun', ['-sdk', 'iphoneos', '--show-sdk-path']).status !== 0).each([['iPhone', 'iphoneos', 'arm64-apple-ios17.0'], ['Mac', 'macosx', 'arm64-apple-macosx14.0']])('le Swift se vérifie : %s', (_, sdk, cible) => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-dessinee-connectee-'));
    try {
      const sources: string[] = [];
      for (const [n, t] of fichiers(genererProjetApple)) if (n.endsWith('.swift')) { const f = join(d, `${sources.length}-${basename(n)}`); writeFileSync(f, String(t)); sources.push(f); }
      const r = spawnSync('xcrun', ['-sdk', sdk, 'swiftc', '-typecheck', '-swift-version', '6', '-parse-as-library', '-target', cible, '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 280_000 });
      expect(r.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
      expect(r.status).toBe(0);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 300_000);

  it.skipIf(manqueCompose() !== null)('le Kotlin se compile contre le vrai Android', () => { 
    // ZXing et Firebase ne sont pas parmi les bibliothèques de l'essai : ces deux fichiers-là se vérifient dans une vraie construction Gradle.
    expect(compilerCompose(fichiers(genererProjetAndroid)).filter((l) => !/-(?:Qr|Notifications)\.kt:/.test(l))).toEqual([]);
  }, 300_000);
});
