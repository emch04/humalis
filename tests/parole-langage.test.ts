import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { codeDuMessage } from '../src/analyse/codes.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { genererProjetGodot } from '../src/cibles/godot/projet.js';
import { validerTableModelesIa } from '../src/cibles/commun/ia-appareil.js';
import { emploiDeLaParole, verifierParolePourCible, modeleDeTranscription } from '../src/cibles/commun/parole.js';

/**
 * Étape IA7 (P8 et P9) : la parole.
 * - transcrire note dans texte_dit
 * - lire a voix haute texte_dit
 */

const DICTEE = `page "dictee" :
    titre "Dictée"
    variable note = rien
    variable texte_dit = ""
    texte texte_dit
    bouton "Dicter"
    bouton "Écouter"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans texte_dit
    quand l'utilisateur clique sur "Écouter" :
        lire a voix haute texte_dit
`;

const LECTURE_SEULE = `page "lecture" :
    titre "Lecture"
    variable phrase = "Bonjour à tous"
    bouton "Écouter"
    quand l'utilisateur clique sur "Écouter" :
        lire a voix haute phrase
`;

const MODELE = { 'modeles/ggml-base-q5_1.bin': { adresse: 'https://exemple.fr/ggml-base-q5_1.bin', sha256: 'a'.repeat(64), tailleMaxMo: 100, pour: 'transcrire' as const } };

const WHISPER_WEB = new Map([['whisper-humalis.js', Buffer.from('// module')], ['whisper-humalis.wasm', Buffer.from([0, 97, 115, 109])], ['LICENSE', Buffer.from('MIT')]]);

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur');
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};
const options = { nom: 'dictee', source: 'dictee.humalis' };

describe('IA7 — P8 et P9 : langage, analyse, codes (HUM-3300+) et RI', () => {
  it('compile P8 et P9 tels que validés, et les range dans la RI', () => {
    const app = application(DICTEE);
    const [dicter, ecouter] = app.ecrans[0]!.gestionnaires;
    expect(dicter!.actions.map((a) => a.type)).toEqual(['enregistrerAudio', 'transcription']);
    expect(dicter!.actions[1]).toMatchObject({ type: 'transcription', variable: 'texte_dit', ligne: 10 });
    expect(ecouter!.actions[0]).toMatchObject({ type: 'lectureVoix', ligne: 12 });
    expect(emploiDeLaParole(app)).toEqual({ transcrire: 10, lire: 12 });
  });

  it('« lire a voix haute » accepte un texte écrit, une valeur insérée et une expression', () => {
    application(`page "p" :
    titre "P"
    variable n = 3
    bouton "Dire"
    quand l'utilisateur clique sur "Dire" :
        lire a voix haute "Il reste {n} places"
        lire a voix haute n
`);
  });

  it('« transcrire » accepte un fichier choisi par la personne', () => {
    application(`page "p" :
    titre "P"
    variable son = rien
    variable dit = ""
    fichier "Un son" dans son accepte audio
    bouton "Transcrire"
    quand l'utilisateur clique sur "Transcrire" :
        transcrire son dans dit
`);
  });

  it('refuse chaque écriture fautive avec la ligne exacte et les codes HUM-3300+', () => {
    const page = (lignes: string[], avant: string[] = []) => ['page "p" :', '    titre "P"', '    variable note = rien', '    variable dit = ""', ...avant, '    bouton "Go"', '    quand l\'utilisateur clique sur "Go" :', ...lignes.map((l) => `        ${l}`)].join('\n') + '\n';
    const carnet = (champ: string, action: string) => ['serveur "carnet" :', '    donnee memo par compte :', `        ${champ}`, '        texte : texte au depart ""', '    route "memos" :', '        connecte peut lire memo', '        connecte peut creer memo', '        connecte peut faire "transcrire" sur memo :', `            ${action}`, '            changer memo.texte par dit'].join('\n') + '\n';
    const cas: [string, number, string, string][] = [
      [page(['transcrire note']), 7, 'HUM-3300', 'transcrire note dans texte_dit'],
      [page(['transcrire dans dit']), 7, 'HUM-3300', 'transcrire note dans texte_dit'],
      [page(['transcrire note dans']), 7, 'HUM-3300', 'transcrire note dans texte_dit'],
      [page(['lire a voix haute']), 7, 'HUM-3301', 'lire a voix haute texte_dit'],
      [page(['lire a voix']), 7, 'HUM-3301', 'lire a voix haute texte_dit'],
      [page(['transcrire dit dans dit']), 7, 'HUM-3302', 'fichier'],
      [page(['transcrire 12 dans dit']), 7, 'HUM-3302', 'fichier'],
      [`serveur "s" :\n    donnee note :\n        texte : texte\n    route "notes" :\n        connecte peut lire note\n    tous les jours a 7 h :\n        transcrire "x" dans y\n`, 7, 'HUM-3308', 'n’est pas le fichier d’une fiche'],
      [`serveur "s" :\n    donnee note :\n        texte : texte\n    route "notes" :\n        connecte peut lire note\n    tous les jours a 7 h :\n        lire a voix haute "x"\n`, 7, 'HUM-3303', 'serveur'],
      [carnet('audio : fichier accepte audio avec maximum 25 Mo', 'transcrire memo.texte dans dit'), 9, 'HUM-3308', '« memo.texte » n’est pas le fichier d’une fiche'],
      [carnet('audio : fichier accepte ".pdf", ".txt" avec maximum 25 Mo', 'transcrire memo.audio dans dit'), 9, 'HUM-3309', 'le champ « memo.audio » n’accepte aucun son'],
      [carnet('audio : fichier accepte images avec maximum 25 Mo', 'transcrire memo.audio dans dit'), 9, 'HUM-3309', 'n’accepte aucun son'],
    ];
    for (const [source, ligneAttendue, codeAttendu, fragment] of cas) {
      const e = erreurs(source);
      const trouve = e.find((d) => d.message.toLowerCase().includes(fragment.toLowerCase()));
      expect(trouve, `${codeAttendu} : « ${fragment} » introuvable dans : ${e.map((x) => `L${x.ligne}: ${x.message}`).join(' | ')}`).toBeDefined();
      expect(trouve!.ligne, `ligne pour ${codeAttendu}`).toBe(ligneAttendue);
      expect(codeDuMessage(trouve!.message), `code pour « ${trouve!.message} »`).toBe(codeAttendu);
    }
  });

  it('hors d’un événement, la parole est refusée comme les autres fonctions de l’appareil', () => {
    const enregistrer = erreurs('page "p" :\n    titre "P"\n    variable note = rien\n    enregistrer audio dans note\n')[0]!;
    for (const [ligne, fragment] of [['    transcrire note dans dit', 'transcrire'], ['    lire a voix haute dit', 'lire a voix haute']] as const) {
      const e = erreurs(`page "p" :\n    titre "P"\n    variable note = rien\n    variable dit = ""\n${ligne}\n`);
      const trouve = e.find((d) => d.message.includes(fragment));
      expect(trouve, e.map((d) => d.message).join(' | ')).toBeDefined();
      expect(trouve!.ligne).toBe(5);
      expect(codeDuMessage(trouve!.message)).toBe(codeDuMessage(enregistrer.message));
    }
  });

  it('« lire » garde ses autres sens (droits, fichiers, json) et « transcrire » reste un nom ailleurs', () => {
    application(`page "p" :
    titre "P"
    variable transcrire = 2
    variable voix = "a"
    texte "{transcrire} {voix}"
`);
  });
});

describe('IA7 — humalis.modeles.json : le modèle de transcription (« pour » : « transcrire »)', () => {
  it('accepte une entrée .bin avec « pour » : « transcrire » et la retrouve', () => {
    const { table, erreurs: e } = validerTableModelesIa(MODELE);
    expect(e).toEqual([]);
    expect(table['modeles/ggml-base-q5_1.bin']).toMatchObject({ pour: 'transcrire' });
    expect(modeleDeTranscription(table)).toEqual({ chemin: 'modeles/ggml-base-q5_1.bin', reglage: table['modeles/ggml-base-q5_1.bin'] });
  });

  it('refuse un « pour » inconnu, un modèle de transcription qui n’est pas .bin et deux modèles de transcription (HUM-3304 à HUM-3306)', () => {
    const base = { adresse: 'https://exemple.fr/m', sha256: 'b'.repeat(64) };
    const cas: [unknown, string][] = [
      [{ 'modeles/m.bin': { ...base, pour: 'parler' } }, 'HUM-3304'],
      [{ 'modeles/m.gguf': { ...base, pour: 'transcrire' } }, 'HUM-3305'],
      [{ 'modeles/a.bin': { ...base, pour: 'transcrire' }, 'modeles/b.bin': { ...base, pour: 'transcrire' } }, 'HUM-3306'],
    ];
    for (const [brut, code] of cas) {
      const { erreurs: e } = validerTableModelesIa(brut);
      expect(e.length, JSON.stringify(brut)).toBe(1);
      expect(codeDuMessage(e[0]!), e[0]).toBe(code);
    }
  });
});

describe('IA7 — Code produit par cible et refus avec la ligne', () => {
  it('Web : parole.js avec whisper.cpp en WebAssembly (modèle vérifié), voix locales seulement', () => {
    const app = application(DICTEE);
    const web = genererProjetMoteur(app, { ...options, modelesIa: MODELE, whisperWeb: WHISPER_WEB });
    const js = web.get('src/humalis/parole.js');
    expect(js).toBeDefined();
    expect(js).toContain('speechSynthesis');
    expect(js).toContain('localService');
    expect(js).toContain('OfflineAudioContext');
    expect(js).toContain('telechargerModeleVerifie');
    expect(js).toContain("new Worker('/humalis/whisper/travailleur.js'");
    expect(js).not.toContain('webkitSpeechRecognition');
    // whisper.cpp construit depuis ses sources (aucun paquet npm), recopié tel que la commande l'a vérifié.
    const pkg = JSON.parse(web.get('package.json')!);
    expect(JSON.stringify(pkg)).not.toContain('whisper');
    expect(web.get('public/humalis/whisper/travailleur.js')).toContain("import creerWhisperHumalis from './whisper-humalis.js'");
    expect(web.get('public/humalis/whisper/whisper-humalis.js')).toBe('// module');
    expect(web.get('public/humalis/whisper/LICENSE')).toBe('MIT');
    expect(web.get('public/humalis/modeles.json')).toContain('ggml-base-q5_1.bin');
    // La page appelle les deux fonctions.
    const pages = [...web.entries()].filter(([k]) => k.startsWith('src/') && k.endsWith('.js')).map(([, v]) => v).join('\n');
    expect(pages).toContain('transcrireAudio(');
    expect(pages).toContain('lireAVoixHaute(');
  });

  it('Web avec la seule lecture : ni whisper.cpp ni paquet ajouté', () => {
    const web = genererProjetMoteur(application(LECTURE_SEULE), options);
    const js = web.get('src/humalis/parole.js')!;
    expect(js).toContain('speechSynthesis');
    expect(js).not.toContain('whisper');
    expect([...web.keys()].some((k) => k.includes('whisper'))).toBe(false);
  });

  it('Web et bureau : « transcrire » sans modèle déclaré est refusé à la compilation avec la ligne (HUM-3307)', () => {
    const app = application(DICTEE);
    for (const cible of ['web', 'desktop'] as const) {
      const d = verifierParolePourCible(app, cible, undefined);
      expect(d).toHaveLength(1);
      expect(d[0]!.ligne).toBe(10);
      expect(codeDuMessage(d[0]!.message)).toBe('HUM-3307');
    }
    expect(verifierParolePourCible(app, 'web', MODELE)).toEqual([]);
    expect(verifierParolePourCible(app, 'apple', undefined)).toEqual([]);
    expect(verifierParolePourCible(application(LECTURE_SEULE), 'web', undefined)).toEqual([]);
  });

  it('Bureau (Electron) : le même module et le paquet', () => {
    const desk = genererProjetDesktop(application(DICTEE), { ...options, modelesIa: MODELE, whisperWeb: WHISPER_WEB });
    expect(desk.get('src/humalis/parole.js')).toContain('speechSynthesis');
    expect(desk.get('public/humalis/whisper/travailleur.js')).toBeDefined();
    expect(desk.get('electron/principal.ts')).toContain("'Cross-Origin-Embedder-Policy', 'credentialless'");
  });

  it('Apple : Parole.swift (SpeechAnalyzer, SFSpeechRecognizer sur l’appareil, AVSpeechSynthesizer) et les autorisations', () => {
    const { fichiers, diagnostics } = genererProjetApple(application(DICTEE), options);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const swift = [...fichiers.entries()].find(([k]) => k.endsWith('Parole.swift'))?.[1];
    expect(swift).toBeDefined();
    for (const attendu of ['SpeechTranscriber', 'AssetInventory', 'analyzeSequence(from:', 'finalizeAndFinish', 'SFSpeechRecognizer', 'requiresOnDeviceRecognition = true', 'supportsOnDeviceRecognition', 'AVSpeechSynthesizer', 'AVSpeechSynthesisVoice']) {
      expect(swift, attendu).toContain(attendu);
    }
    expect(swift).not.toContain('whisper');
    const plist = [...fichiers.entries()].filter(([k]) => /Info\.plist$|project\.pbxproj$|project\.yml$/.test(k)).map(([, v]) => v).join('\n');
    expect(plist).toContain('NSSpeechRecognitionUsageDescription');
    expect(plist).toContain('NSMicrophoneUsageDescription');
    const pages = [...fichiers.values()].join('\n');
    expect(pages).toContain('transcrireAudio(');
    expect(pages).toContain('lireAVoixHaute(');
  });

  it('Apple avec la seule lecture : aucune autorisation de reconnaissance demandée', () => {
    const { fichiers } = genererProjetApple(application(LECTURE_SEULE), options);
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('AVSpeechSynthesizer');
    expect(tout).not.toContain('NSSpeechRecognitionUsageDescription');
    expect(tout).not.toContain('SpeechTranscriber');
  });

  it('Apple avec un modèle de transcription : whisper.cpp lié par le paquet WhisperHumalis, après la reconnaissance du système', () => {
    const { fichiers, diagnostics } = genererProjetApple(application(DICTEE), { ...options, modelesIa: MODELE, whisperApple: true });
    expect(diagnostics.filter((d) => d.gravite !== 'erreur' && d.message.includes('ggml'))).toEqual([]);
    const swift = [...fichiers.entries()].find(([k]) => k.endsWith('Parole.swift'))![1];
    for (const attendu of ['import whisper', 'whisper_init_from_file_with_params', 'whisper_full(', 'ModeleTranscriptionHumalis', 'SHA256()', 'ggml-base-q5_1.bin', '"' + 'a'.repeat(64) + '"']) expect(swift, attendu).toContain(attendu);
    expect(swift.indexOf('avecSFSpeechRecognizer(fichier.url')).toBeLessThan(swift.indexOf('TranscriptionWhisperHumalis.transcrire('));
    expect(fichiers.get('WhisperHumalis/Package.swift')).toContain('.binaryTarget(name: "whisper", path: "whisper.xcframework")');
    expect([...fichiers.entries()].filter(([k]) => k.endsWith('project.pbxproj')).map(([, v]) => v).join('')).toContain('WhisperHumalis');
  });

  it('Android avec un modèle de transcription : whisper.cpp compilé par le NDK, pont JNI, sans demande de téléchargement au système', () => {
    const { fichiers, diagnostics } = genererProjetAndroid(application(DICTEE), { ...options, modelesIa: MODELE, whisperAndroid: true });
    expect(diagnostics.filter((d) => d.message.includes('ggml'))).toEqual([]);
    const kt = [...fichiers.entries()].find(([k]) => k.endsWith('Parole.kt'))![1];
    for (const attendu of ['WhisperNatifHumalis', 'System.loadLibrary("whisper_humalis")', 'MessageDigest.getInstance("SHA-256")', 'WHISPER_DANS_L_APPLICATION = true', 'TranscriptionWhisperHumalis.transcrire(pcm)']) expect(kt, attendu).toContain(attendu);
    expect(fichiers.get('app/src/main/cpp/CMakeLists.txt')).toContain('add_subdirectory(whisper)');
    expect(fichiers.get('app/src/main/cpp/whisper/CMakeLists.txt')).toContain('add_subdirectory(whisper.cpp)');
    expect(fichiers.get('app/src/main/cpp/whisper/whisper_humalis_jni.cpp')).toContain('/WhisperNatifHumalis"');
    const gradle = fichiers.get('app/build.gradle.kts')!;
    expect(gradle).toContain('externalNativeBuild');
    expect(gradle).toContain('"arm64-v8a", "x86_64"');
  });

  it('Apple sans le XCFramework, et Android : un avertissement, la reconnaissance du système reste seule', () => {
    const apple = genererProjetApple(application(DICTEE), { ...options, modelesIa: MODELE });
    expect([...apple.fichiers.values()].join('\n')).not.toContain('import whisper');
    expect(apple.diagnostics.find((d) => d.gravite === 'avertissement' && d.message.includes('ggml-base-q5_1.bin'))?.ligne).toBe(10);
    const android = genererProjetAndroid(application(DICTEE), { ...options, modelesIa: MODELE });
    expect(android.diagnostics.find((d) => d.gravite === 'avertissement' && d.message.includes('ggml-base-q5_1.bin'))?.ligne).toBe(10);
  });

  it('Android : Parole.kt (reconnaissance sur l’appareil, TextToSpeech) et le manifeste', () => {
    const { fichiers, diagnostics } = genererProjetAndroid(application(DICTEE), options);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const kt = [...fichiers.entries()].find(([k]) => k.endsWith('Parole.kt'))?.[1];
    expect(kt).toBeDefined();
    for (const attendu of ['createOnDeviceSpeechRecognizer', 'isOnDeviceRecognitionAvailable', 'EXTRA_AUDIO_SOURCE', 'MediaExtractor', 'MediaCodec', 'TextToSpeech', 'QUEUE_FLUSH']) {
      expect(kt, attendu).toContain(attendu);
    }
    const manifeste = fichiers.get('app/src/main/AndroidManifest.xml')!;
    expect(manifeste).toContain('android.speech.RecognitionService');
    expect(manifeste).toContain('android.intent.action.TTS_SERVICE');
    const pages = [...fichiers.values()].join('\n');
    expect(pages).toContain('transcrireAudio(');
    expect(pages).toContain('lireAVoixHaute(');
  });

  it('Windows lit à voix haute (Windows.Media.SpeechSynthesis) et transcrit sur l’appareil (WAV D6, WinRT, whisper.cpp)', () => {
    const lecture = genererProjetWindows(application(LECTURE_SEULE), options);
    expect(lecture.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const cs = [...lecture.fichiers.values()].join('\n');
    expect(cs).toContain('Windows.Media.SpeechSynthesis');
    expect(cs).toContain('Parole.LireAVoixHaute(');
    expect(cs).toContain('net10.0-windows10.0.19041.0');

    const dictee = genererProjetWindows(application(DICTEE), { ...options, modelesIa: MODELE, whisperWindows: true });
    expect(dictee.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(dictee.fichiers.get('Pages/PageDictee.cs')).toContain('Parole.Transcrire(');
    expect(dictee.fichiers.get('Humalis/Parole.cs')).toContain('humalis_whisper_transcrire');
    expect(dictee.fichiers.get('Humalis/Parole.cs')).toContain('TelechargementBorneHumalis.Telecharger(');
    expect(dictee.fichiers.has('natif/whisper/CMakeLists.txt')).toBe(true);
    expect(dictee.fichiers.has('Humalis/TelechargementBorne.cs')).toBe(true);

    const sansWhisper = genererProjetWindows(application(DICTEE), { ...options, modelesIa: MODELE });
    expect(sansWhisper.diagnostics.find((d) => d.gravite === 'avertissement' && d.message.includes('ggml-base-q5_1.bin'))?.ligne).toBe(10);
  });

  it('Site statique et Godot refusent la parole avec la ligne et un message clair', () => {
    const app = application(DICTEE);
    const stat = verifierPourLeStatique(app).filter((d) => d.gravite === 'erreur');
    expect(stat.some((d) => d.ligne === 10 && d.message.includes('transcrire'))).toBe(true);
    expect(stat.some((d) => d.ligne === 12 && d.message.includes('lire a voix haute'))).toBe(true);
    // Godot produit un jeu : une page sans scène est refusée avant même ses événements.
    expect(genererProjetGodot(app, options).diagnostics.filter((d) => d.gravite === 'erreur').length).toBeGreaterThan(0);
  });
});
