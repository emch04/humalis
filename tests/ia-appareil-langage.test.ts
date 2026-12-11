import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { codeDuMessage } from '../src/analyse/codes.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { verifierPourC } from '../src/cibles/c/projet.js';
import { genererProjetGodot } from '../src/cibles/godot/projet.js';
import { verifierPourLeProgramme } from '../src/cibles/programme/projet.js';

/**
 * Étape IA5 (P2 et P3) : modèles sur l'appareil.
 * - ia "locale" sur l'appareil
 * - ia "assistant" sur l'appareil sinon sur le serveur
 * - ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"
 */

const PAGE_NOTES = (nomIa = 'locale', suite = '') => `page "notes" :
    titre "Notes"
    variable notes = "Acheter du pain et du lait"
    variable resume = ""
    texte resume
    bouton "Résumer"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "${nomIa}" "Résume mes notes : {notes}" dans resume
${suite}`;

const SERVEUR_ASSISTANT = `serveur "carnet" :
    ia "assistant"
    connecte peut demander a ia
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note
`;

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur');
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

describe('IA5 — P2 et P3 : langage, analyse, codes (HUM-3100+) et RI', () => {
  it('compile P2 (sur l’appareil sans serveur) exactement tel que validé', () => {
    const source = `ia "locale" sur l'appareil\n\n${PAGE_NOTES('locale')}`;
    const app = application(source);
    expect(app.iasAppareil).toEqual([
      { nom: 'locale', moteur: 'systeme', repliServeur: false, ligne: 1 },
    ]);
    const action = app.ecrans[0]!.gestionnaires[0]!.actions[0] as { type: string; ia?: string; appareil?: boolean; variable?: string };
    expect(action).toMatchObject({ type: 'demandeIa', ia: 'locale', appareil: true, variable: 'resume' });
  });

  it('compile P2 avec repli (sinon sur le serveur) lorsque le serveur a la même IA et le droit', () => {
    const source = `ia "assistant" sur l'appareil sinon sur le serveur\n\n${SERVEUR_ASSISTANT}\n${PAGE_NOTES('assistant')}`;
    const app = application(source);
    expect(app.iasAppareil).toEqual([
      { nom: 'assistant', moteur: 'systeme', repliServeur: true, ligne: 1 },
    ]);
  });

  it('compile P3 (avec le modele GGUF et ONNX) et la combinaison P2+P3', () => {
    const source = `ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"
ia "classeur" sur l'appareil avec le modele "modeles/classif.onnx"
ia "hybride" sur l'appareil avec le modele "modeles/hybride.gguf" sinon sur le serveur

serveur "carnet" :
    ia "hybride"
    connecte peut demander a ia
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note

${PAGE_NOTES('maison')}`;
    const app = application(source);
    expect(app.iasAppareil).toEqual([
      { nom: 'maison', moteur: 'gguf', modele: 'modeles/petit.gguf', repliServeur: false, ligne: 1 },
      { nom: 'classeur', moteur: 'onnx', modele: 'modeles/classif.onnx', repliServeur: false, ligne: 2 },
      { nom: 'hybride', moteur: 'gguf', modele: 'modeles/hybride.gguf', repliServeur: true, ligne: 3 },
    ]);
  });

  it('accepte « comme <type> » sur une IA sur l’appareil sans serveur et porte son schéma dans la RI', () => {
    const source = `ia "locale" sur l'appareil

type demande :
    produit : texte
    quantite : nombre
    urgent : booleen

page "notes" :
    titre "Notes"
    variable message = "3 vélos urgent"
    variable d = rien
    bouton "Extraire"
    quand l'utilisateur clique sur "Extraire" :
        demander a ia "locale" "Extrais : {message}" comme demande dans d
`;
    const app = application(source);
    expect(app.schemasIaAppareil?.demande).toMatchObject({
      type: 'object',
      required: ['produit', 'quantite', 'urgent'],
      additionalProperties: false,
    });
  });

  it('refuse chaque écriture fautive avec la ligne exacte et les codes HUM-3100+', () => {
    const cas: [string, number, string, string][] = [
      // HUM-3100 : sans nom
      [`ia sur l'appareil\n\n${PAGE_NOTES('locale')}`, 1, 'HUM-3100', 'nom'],
      // HUM-3101 : sans « sur l'appareil » en haut du fichier
      [`ia "locale"\n\n${PAGE_NOTES('locale')}`, 1, 'HUM-3101', "sur l'appareil"],
      // HUM-3102 : nom invalide
      [`ia "2locale" sur l'appareil\n\n${PAGE_NOTES('locale')}`, 1, 'HUM-3102', 'commence par une lettre'],
      // HUM-3103 : déclarée deux fois
      [`ia "locale" sur l'appareil\nia "locale" sur l'appareil\n\n${PAGE_NOTES('locale')}`, 2, 'HUM-3103', 'déjà déclarée'],
      // HUM-3104 : chemin de modèle invalide (URL dans le programme ou traversée ..)
      [`ia "maison" sur l'appareil avec le modele "https://exemple.fr/p.gguf"\n\n${PAGE_NOTES('maison')}`, 1, 'HUM-3104', 'chemin'],
      [`ia "maison" sur l'appareil avec le modele "../secret.gguf"\n\n${PAGE_NOTES('maison')}`, 1, 'HUM-3104', 'chemin'],
      // HUM-3105 : format non reconnu
      [`ia "maison" sur l'appareil avec le modele "modeles/petit.bin"\n\n${PAGE_NOTES('maison')}`, 1, 'HUM-3105', '.gguf'],
      // HUM-3106 : sinon mal écrit
      [`ia "assistant" sur l'appareil sinon ailleurs\n\n${PAGE_NOTES('assistant')}`, 1, 'HUM-3106', 'sinon sur le serveur'],
      // HUM-3107 : sur l'appareil dans un serveur
      [`serveur "s" :\n    ia "locale" sur l'appareil\n    connecte peut demander a ia\n    donnee x :\n        nom : texte\n    route "x" :\n        connecte peut lire x\n`, 2, 'HUM-3107', 'en haut du fichier'],
      // HUM-3108 : sinon sur le serveur sans serveur
      [`ia "assistant" sur l'appareil sinon sur le serveur\n\n${PAGE_NOTES('assistant')}`, 1, 'HUM-3108', 'serveur'],
      // HUM-3109 : sinon sur le serveur mais IA absente du serveur
      [`ia "autre" sur l'appareil sinon sur le serveur\n\n${SERVEUR_ASSISTANT}\n${PAGE_NOTES('autre')}`, 1, 'HUM-3109', 'autre'],
      // HUM-3110 : sinon sur le serveur mais serveur sans droit
      [`ia "assistant" sur l'appareil sinon sur le serveur\n\nserveur "s" :\n    ia "assistant"\n    donnee n :\n        t : texte\n    route "n" :\n        connecte peut lire n\n\n${PAGE_NOTES('assistant')}`, 1, 'HUM-3110', 'peut demander a ia'],
      // HUM-3111 : même nom qu'une IA du serveur sans « sinon sur le serveur »
      [`ia "assistant" sur l'appareil\n\n${SERVEUR_ASSISTANT}\n${PAGE_NOTES('assistant')}`, 1, 'HUM-3111', 'sinon sur le serveur'],
      // HUM-3112 : avec l'image sur une IA sur l'appareil
      [`ia "locale" sur l'appareil\n\npage "p" :\n    titre "P"\n    variable photo = ""\n    variable r = ""\n    bouton "Voir"\n    quand l'utilisateur clique sur "Voir" :\n        demander a ia "locale" "Quoi ?" avec l'image photo dans r\n`, 9, 'HUM-3112', 'image'],
      // HUM-3113 : comme <type> sur un modèle ONNX
      [`ia "maison" sur l'appareil avec le modele "modeles/m.onnx"\n\ntype d :\n    nom : texte\n\npage "p" :\n    titre "P"\n    variable r = d avec nom ""\n    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n        demander a ia "maison" "Go" comme d dans r\n`, 11, 'HUM-3113', 'ONNX'],
      // HUM-3114 : comme inconnu sur une IA d'appareil sans serveur
      [`ia "locale" sur l'appareil\n\npage "p" :\n    titre "P"\n    variable r = ""\n    bouton "Go"\n    quand l'utilisateur clique sur "Go" :\n        demander a ia "locale" "Go" comme inexistant dans r\n`, 8, 'HUM-3114', 'inexistant'],
      // HUM-3115 : avec le modele répété
      [`ia "maison" sur l'appareil avec le modele "a.gguf" avec le modele "b.gguf"\n\n${PAGE_NOTES('maison')}`, 1, 'HUM-3115', 'deux fois'],
      // HUM-3116 : demander a ia "inconnue" sans serveur quand des IA d'appareil existent
      [`ia "locale" sur l'appareil\n\n${PAGE_NOTES('loclae')}`, 10, 'HUM-3116', 'locale'],
    ];

    for (const [source, ligneAttendue, codeAttendu, fragment] of cas) {
      const e = erreurs(source);
      expect(e.length, `attendu erreur pour ${codeAttendu}`).toBeGreaterThanOrEqual(1);
      const trouve = e.find((d) => d.message.toLowerCase().includes(fragment.toLowerCase()));
      expect(trouve, `fragment "${fragment}" introuvable dans: ${e.map((x) => `L${x.ligne}: ${x.message}`).join(' | ')}`).toBeDefined();
      expect(trouve!.ligne, `ligne pour ${codeAttendu}`).toBe(ligneAttendue);
      expect(codeDuMessage(trouve!.message), `code pour "${trouve!.message}"`).toBe(codeAttendu);
    }
  });
});

describe('IA5 — Code produit par cible et refus explicites avec la ligne', () => {
  const SOURCE_TOUT = `ia "locale" sur l'appareil
ia "assistant" sur l'appareil sinon sur le serveur
ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"

type demande :
    produit : texte
    quantite : nombre

${SERVEUR_ASSISTANT}
page "notes" :
    titre "Notes"
    variable notes = "3 vélos"
    variable resume = ""
    variable fiche = rien
    texte resume
    bouton "Local"
    bouton "Repli"
    bouton "Modele"
    bouton "Fiche"
    quand l'utilisateur clique sur "Local" :
        demander a ia "locale" "Résume : {notes}" dans resume
    quand l'utilisateur clique sur "Repli" :
        demander a ia "assistant" "Aide : {notes}" dans resume
    quand l'utilisateur clique sur "Modele" :
        demander a ia "maison" "Résume : {notes}" dans resume
    quand l'utilisateur clique sur "Fiche" :
        demander a ia "locale" "Extrais : {notes}" comme demande dans fiche
`;

  it('Web (moteur) et Bureau (Electron) produisent ia-appareil.js (Chrome Prompt API, wllama, SHA-256, repli, schéma)', () => {
    const app = application(SOURCE_TOUT);
    const web = genererProjetMoteur(app, { nom: 'notes', source: 'notes.humalis' });
    const iaJs = web.get('src/humalis/ia-appareil.js');
    expect(iaJs).toBeDefined();
    expect(iaJs).toContain('LanguageModel');
    expect(iaJs).toContain('availability');
    expect(iaJs).toContain('promptStreaming');
    expect(iaJs).toContain('responseConstraint');
    expect(iaJs).toContain('telechargerModeleVerifie');
    expect(iaJs).toContain('@wllama/wllama');
    expect(iaJs).toContain('ecartAuSchema');
    expect(iaJs).toContain('demanderIaAvec'); // repli serveur
    const pkg = JSON.parse(web.get('package.json')!);
    expect(pkg.dependencies['@wllama/wllama']).toBeDefined();
    // Sans modèle ONNX, onnxruntime-web n'est PAS ajouté
    expect(pkg.dependencies['onnxruntime-web']).toBeUndefined();

    // Bureau Electron embarque le même module et garde le paquet
    const desktop = genererProjetDesktop(app, { nom: 'notes', source: 'notes.humalis' });
    expect(desktop.get('src/humalis/ia-appareil.js')).toBeDefined();
    const pkgDesk = JSON.parse(desktop.get('package.json')!);
    expect(pkgDesk.devDependencies['@wllama/wllama']).toBeDefined();
  });

  it('Web sans modèle externe n’ajoute ni @wllama/wllama ni onnxruntime-web', () => {
    const app = application(`ia "locale" sur l'appareil\n\n${PAGE_NOTES('locale')}`);
    const web = genererProjetMoteur(app, { nom: 'notes', source: 'notes.humalis' });
    expect(web.get('src/humalis/ia-appareil.js')).toBeDefined();
    const pkg = JSON.parse(web.get('package.json')!);
    expect(pkg.dependencies?.['@wllama/wllama']).toBeUndefined();
    expect(pkg.dependencies?.['onnxruntime-web']).toBeUndefined();
  });

  it('Apple produit IaAppareil.swift (FoundationModels, DynamicGenerationSchema, CryptoKit SHA256, repli Serveur)', () => {
    const app = application(SOURCE_TOUT);
    const { fichiers, diagnostics } = genererProjetApple(app, { nom: 'notes', source: 'notes.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const swift = [...fichiers.entries()].find(([k]) => k.endsWith('IaAppareil.swift'))?.[1];
    expect(swift).toBeDefined();
    expect(swift).toContain('#if canImport(FoundationModels)');
    expect(swift).toContain('SystemLanguageModel');
    expect(swift).toContain('LanguageModelSession');
    expect(swift).toContain('streamResponse');
    expect(swift).toContain('DynamicGenerationSchema');
    expect(swift).toContain('CryptoKit');
    expect(swift).toContain('SHA256');
    expect(swift).toContain('Serveur.commun.demanderIa');
  });

  it('Android produit IaAppareil.kt (ML Kit GenAI, MessageDigest SHA-256, repli Serveur)', () => {
    const app = application(SOURCE_TOUT);
    const { fichiers, diagnostics } = genererProjetAndroid(app, { nom: 'notes', source: 'notes.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const kt = [...fichiers.entries()].find(([k]) => k.endsWith('IaAppareil.kt'))?.[1];
    expect(kt).toBeDefined();
    expect(kt).toContain('com.google.mlkit.genai.prompt');
    expect(kt).toContain('MessageDigest.getInstance("SHA-256")');
    expect(kt).toContain('Serveur.demanderIa');
  });

  it('Windows produit IaAppareil.cs ; Site statique, C, Godot et Programme CLI refusent « sur l’appareil » avec la ligne', () => {
    const source = `ia "locale" sur l'appareil\n\n${PAGE_NOTES('locale')}`;
    const app = application(source);

    const win = genererProjetWindows(app, { nom: 'notes', source: 'notes.humalis' });
    expect(win.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(win.fichiers.has('Humalis/IaAppareil.cs')).toBe(true);
    expect(win.fichiers.has('Humalis/TelechargementBorne.cs')).toBe(true);

    const stat = verifierPourLeStatique(app).filter((d) => d.gravite === 'erreur');
    expect(stat.some((d) => d.ligne === 1 && /sur l'appareil|appareil/i.test(d.message))).toBe(true);

    const cProg = application(`ia "locale" sur l'appareil\n\nprogramme :\n    afficher "ok"\n`);
    const cErr = verifierPourC(cProg).filter((d) => d.gravite === 'erreur');
    expect(cErr.some((d) => d.ligne === 1 && /sur l'appareil|appareil/i.test(d.message))).toBe(true);

    const progErr = verifierPourLeProgramme(cProg).filter((d) => d.gravite === 'erreur');
    expect(progErr.some((d) => d.ligne === 1 && /sur l'appareil|appareil/i.test(d.message))).toBe(true);

    const godot = genererProjetGodot(app, { nom: 'notes', source: 'notes.humalis' }).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(godot.some((d) => d.ligne === 1 && /sur l'appareil|appareil/i.test(d.message))).toBe(true);
  });
});
