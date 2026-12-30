import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { compiler as compilerSource } from '../../src/compilateur.js';
import { reglagesExport } from '../../src/cibles/apple/publier.js';
import { projetXcode, schemaXcode } from '../../src/cibles/apple/xcode.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { constructionApp } from '../../src/cibles/android/gradle.js';
import { firebaseXml } from '../../src/cibles/android/comptes.js';
import { manifesteMagasin } from '../../src/cibles/windows/magasin.js';

function verifierXmlStrict(xml: string, nom = 'document.xml'): void {
  // Vérifie avec xmllint (libxml2, présent sur macOS) que le document XML est strictement bien formé (y compris aucun « -- » dans <!-- -->).
  const r = spawnSync('/usr/bin/xmllint', ['--noout', '-'], { input: xml, encoding: 'utf8' });
  expect(r.status, `${nom} XML invalide : ${r.stderr}`).toBe(0);
}

function verifierPlistStrict(plistOuPbxproj: string, nom = 'fichier.plist'): void {
  const r = spawnSync('/usr/bin/plutil', ['-lint', '-'], { input: plistOuPbxproj, encoding: 'utf8' });
  expect(r.status, `${nom} plist/pbxproj invalide : ${r.stdout || r.stderr}`).toBe(0);
}

describe('C20 — Sorties XML, plist, .xcscheme, .pbxproj, ressources Android et AppxManifest.xml', () => {
  it('échappe correctement equipe et les noms dans les plist, .xcscheme et project.pbxproj Apple', () => {
    const plist = reglagesExport('app-store-connect', 'EQUIPE&1</string><key>inj</key><string>x\x07');
    verifierPlistStrict(plist, 'ipa.plist');
    expect(plist).not.toContain('<key>inj</key>');

    const scheme = schemaXcode('MonApp" inj="1', true, {
      nom: 'Tele&"<>',
      rang: 0,
      projet: 'MonProjet" x="1',
    });
    verifierXmlStrict(scheme, 'MonApp.xcscheme');

    const pbx = projetXcode({
      nom: 'MonApp */ ; inj = 1; /*',
      nomAffiche: 'MonApp\u2028Suite',
      identifiant: 'dev.exemple.app',
      essaisUi: true,
      cibles: [
        {
          nom: 'Extension */ ; injCible = 1; /*',
          genre: 'extension',
          plateformes: 'apple',
          identifiant: 'dev.exemple.app.ext',
          nomAffiche: 'Extension',
          partageDossier: true,
          info: 'Extension-Info.plist',
          conditions: ['HUMALIS_WIDGETS'],
        },
      ],
    });
    verifierPlistStrict(pbx, 'project.pbxproj');
  });

  it('produit des fichiers XML Android bien formés (commentaires sans --, aapt2 resValue et firebase.xml)', () => {
    const code = [
      'site :',
      '    nom "@string/secret & <Atelier> \'test\'"',
      '',
      'widget "meteo--locale" :',
      '    titre "Météo"',
      '',
      'clavier "touches--rapides" :',
      '    touche "A" ecrit "Bonjour"',
      '',
      'page "accueil" :',
      '    titre "Accueil"',
    ].join('\n');
    const { application, diagnostics } = compilerSource(code);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const android = genererProjetAndroid(application!, { nom: 'Essai', source: 'essai.humalis' });
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    for (const [chemin, contenu] of android.fichiers) {
      if (chemin.endsWith('.xml')) verifierXmlStrict(contenu, chemin);
    }

    // La valeur écrite dans resValue("string", "app_name", "...") part dans gradleResValues.xml, où AGP échappe lui-même « & » et « < » :
    // l'échapper ici aussi afficherait « Tom &amp; Jerry » sous l'icône.
    const gradle = constructionApp('local.humalis.essai', "@string/secret & <Atelier> 'test'");
    const m = /resValue\("string", "app_name", ("(?:[^"\\]|\\.)*")\)/.exec(gradle);
    expect(m).not.toBeNull();
    const valeurJava = JSON.parse(m![1]!.replace(/\\\$/g, '$')) as string;
    const gradleResValuesXml = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="app_name" translatable="false">${valeurJava.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</string>\n</resources>\n`;
    verifierXmlStrict(gradleResValuesXml, 'gradleResValues.xml');
    expect(valeurJava.startsWith('\\@')).toBe(true);
    expect(valeurJava).toContain("\\'");
    expect(valeurJava).toContain(' & <Atelier> ');

    const fb = firebaseXml({
      application: '1:123:android:abc',
      expediteur: '123',
      cleApi: '@string/autre\\fin\x07',
      projet: 'mon-projet>test',
    });
    verifierXmlStrict(fb, 'firebase.xml');
    expect(fb).toContain('\\@string/autre\\\\fin');
    expect(fb).toContain('mon-projet&gt;test');
  });

  it('échappe executable, les extensions et la version dans magasin/AppxManifest.xml sur Windows', () => {
    const { application } = compilerSource(
      [
        'lancer au demarrage de l\'ordinateur',
        'page "accueil" :',
        '    titre "Accueil"',
      ].join('\n'),
    );
    application!.site = { nom: 'Atelier', version: '1.0.0" Publisher="CN=Autre', ligne: 1 };
    application!.formes!.fichiersOuverts.push({
      extensions: ['.txt</uap:FileType><uap:FileType>.bat'],
      ecran: application!.ecrans[0]!,
      ligne: 1,
    });
    const manifeste = manifesteMagasin(application!, {
      executable: 'Atelier" EntryPoint="Autre',
      nomAffiche: 'Atelier',
      identifiant: 'local.humalis.atelier',
      micro: false,
      camera: false,
    });
    verifierXmlStrict(manifeste, 'AppxManifest.xml');
    expect(manifeste).not.toContain('Publisher="CN=Autre');
    expect(manifeste).not.toContain('<uap:FileType>.bat');
  });
});
