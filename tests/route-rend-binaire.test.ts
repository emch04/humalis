import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { analyse, erreurs, programme } from './analyse/aide.js';
import { siteSimple } from './api-existante/api-simple.js';

afterEach(() => { vi.unstubAllGlobals(); });

const options = { nom: 'e', source: 'e.humalis', adresse: 'https://e.exemple.org' };
const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');

const CURIE = programme(
  'source "centrale" :',
  '>adresse "https://api.exemple.org"',
  '>donnee demande :',
  '>>texte : texte',
  '>route "voix" :',
  '>>creer demande et rend un son',
  'page "curie" :',
  '>variable reponse_voix = rien',
  '>titre "Curie"',
  '>bouton "Écouter"',
  '>quand l\'utilisateur clique sur "Écouter" :',
  '>>envoyer requete vers "voix" de la source "centrale" avec texte = "Bonjour" dans reponse_voix',
  '>>jouer le son reponse_voix',
  '>audio reponse_voix avec description "Réponse de Curie"',
);

const IMAGE = programme(
  'source "centrale" :',
  '>adresse "https://api.exemple.org"',
  '>donnee demande :',
  '>>texte : texte',
  '>route "photo" :',
  '>>creer demande et rend une image',
  'page "galerie" :',
  '>variable apercu = rien',
  '>titre "Galerie"',
  '>bouton "Générer"',
  '>quand l\'utilisateur clique sur "Générer" :',
  '>>envoyer requete vers "photo" de la source "centrale" avec texte = "Chat" dans apercu',
  '>image apercu avec description "Image générée"',
);

const FICHIER = programme(
  'source "centrale" :',
  '>adresse "https://api.exemple.org"',
  '>donnee demande :',
  '>>texte : texte',
  '>route "rapport" :',
  '>>creer demande et rend un fichier',
  'page "rapports" :',
  '>variable doc = rien',
  '>titre "Rapports"',
  '>bouton "Produire"',
  '>quand l\'utilisateur clique sur "Produire" :',
  '>>envoyer requete vers "rapport" de la source "centrale" avec texte = "2026" dans doc',
);

describe('défaut 11 : une route qui rend un son, une image ou un fichier', () => {
  it('accepte l’exemple exact de Curie (son) à l’analyse et sur toutes les cibles', () => {
    expect(erreurs(CURIE)).toEqual([]);
    const app = compiler(CURIE).application;

    const web = genererProjetMoteur(app, options);
    const pageWeb = String(web.get('src/couches/curie.js'));
    const serveurWeb = String(web.get('src/humalis/serveur.js'));
    expect(pageWeb).toContain("rend: 'son'");
    expect(pageWeb).toContain('new Audio(');
    expect(serveurWeb).toContain('URL.createObjectURL');
    expect(serveurWeb).toContain('URL.revokeObjectURL');
    expect(serveurWeb).toContain('mediasSources.delete');
    expect(serveurWeb).toContain('TYPE_IMAGE_OCTETS');
    expect(serveurWeb).toContain('Ajoutez « et rend un son », « et rend une image » ou « et rend un fichier »');

    const appleFichiers = genererProjetApple(app, options).fichiers;
    const apple = tout(appleFichiers);
    const serveurSwift = String([...appleFichiers.entries()].find(([k]) => k.endsWith('Humalis/Serveur.swift'))?.[1] ?? '');
    expect(apple).toContain('rend: "son"');
    expect(serveurSwift).toContain('@MainActor enum LecteurMediaSource');
    expect(serveurSwift.slice(serveurSwift.indexOf('@MainActor enum LecteurMediaSource'), serveurSwift.indexOf('@MainActor final class Serveur'))).not.toContain('nonisolated(unsafe)');
    expect(serveurSwift).toContain('static func liberer(');
    expect(apple).toContain('LecteurMediaSource.jouer');
    expect(apple).toContain('AVAudioPlayer');
    expect(apple).toContain('Ajoutez « et rend un son »');

    const android = tout(genererProjetAndroid(app, options as never).fichiers);
    expect(android).toContain('rend = "son"');
    expect(android).toContain('MediasSources.jouer');
    expect(android).toContain('MediaPlayer');
    expect(android).toContain('Ajoutez « et rend un son »');

    const windows = tout(genererProjetWindows(app, options as never).fichiers);
    expect(windows).toContain('rend: "son"');
    expect(windows).toContain('MediasSources.Jouer');
    expect(windows).toContain('MediaPlayer');
    expect(windows).toContain('Ajoutez « et rend un son »');
  });

  it('accepte rend une image et rend un fichier', () => {
    expect(erreurs(IMAGE)).toEqual([]);
    expect(erreurs(FICHIER)).toEqual([]);
    const pageImg = String(genererProjetMoteur(compiler(IMAGE).application, options).get('src/couches/galerie.js'));
    expect(pageImg).toContain("rend: 'image'");
    const pageDoc = String(genererProjetMoteur(compiler(FICHIER).application, options).get('src/couches/rapports.js'));
    expect(pageDoc).toContain("rend: 'fichier'");
  });

  it('refuse un mot inconnu après rend avec la ligne', () => {
    const code = programme(
      'source "centrale" :',
      '>adresse "https://api.exemple.org"',
      '>donnee demande :',
      '>>texte : texte',
      '>route "voix" :',
      '>>creer demande et rend un ballon',
    );
    expect(() => analyse(code)).toThrow(/Ligne 6 : après « rend », écrivez « un son », « une image », « un fichier » ou « une suite de … »/);
  });

  it('Web : vérifie à l’exécution les octets WAV, PNG, une fausse image et une réponse binaire sans rend', async () => {
    const serveurWeb = String(genererProjetMoteur(compiler(CURIE).application, options).get('src/humalis/serveur.js'));
    expect(serveurWeb).toContain("if (o[0] === 0x89 && texte(1, 4) === 'PNG') return 'image/png';");
    expect(serveurWeb).toContain("if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return 'image/jpeg';");
    expect(serveurWeb).toContain("if (texte(0, 3) === 'GIF') return 'image/gif';");
    expect(serveurWeb).toContain("if (texte(0, 4) === 'RIFF' && texte(8, 12) === 'WEBP') return 'image/webp';");
    expect(serveurWeb).toContain("La réponse n'est pas une image (JPEG, PNG, WebP ou GIF attendu).");

    // siteSimple construit new Response(corps) depuis une chaîne UTF-8 : un en-tête WebP ou GIF reste pur ASCII 1 octet.
    const webp = 'RIFF$\x00\x00\x00WEBPVP8 ';
    const { serveur, messages } = await siteSimple(compiler(CURIE).application!, {
      '/voix': { type: 'audio/wav', corps: 'RIFF$\x00\x00\x00WAVEfmt ' },
      '/photo': { type: 'image/webp', corps: webp },
      '/fausse': { type: 'image/png', corps: 'pas une image' },
    });
    const urlSon = await serveur.envoyer('/voix', { texte: 'Bonjour' }, null, { source: 'centrale', rend: 'son' });
    expect(typeof urlSon).toBe('string');
    expect(String(urlSon)).toMatch(/^blob:/);

    const urlImg = await serveur.envoyer('/photo', { texte: 'Chat' }, null, { source: 'centrale', rend: 'image' });
    expect(String(urlImg)).toMatch(/^blob:/);

    messages.length = 0;
    const fausse = await serveur.envoyer('/fausse', { texte: 'Chat' }, 'avant', { source: 'centrale', rend: 'image' });
    expect(fausse).toBe('avant');
    expect(messages).toEqual(["La réponse n'est pas une image (JPEG, PNG, WebP ou GIF attendu)."]);

    // Réponse binaire sur une route scalaire sans « rend » : message explicite, variable préservée, état en erreur.
    messages.length = 0;
    const etats: { statut: string; message: string }[] = [];
    const sansRend = await serveur.envoyer('/voix', { texte: 'Bonjour' }, 'avant', {
      source: 'centrale',
      suivi: (e: { statut: string; message: string }) => etats.push(e),
    });
    const attenduBinaire = 'La route a renvoyé un contenu binaire (audio/wav) mais n’annonce pas ce qu’elle rend. Ajoutez « et rend un son », « et rend une image » ou « et rend un fichier » sur la route.';
    expect([sansRend, messages, etats.at(-1)]).toEqual(['avant', [attenduBinaire], { statut: 'erreur', message: attenduBinaire }]);

    // Sans variable réceptrice, un envoi réussi reste réussi.
    messages.length = 0;
    await serveur.envoyer('/voix', { texte: 'Bonjour' }, undefined, { source: 'centrale' });
    expect(messages).toEqual([]);
  });

  it('garde le serveur indépendant de l’interface (Windows/Android) et n’écrit rien quand le programme ne s’en sert pas', () => {
    const app = compiler(CURIE).application!;
    const androidFichiers = genererProjetAndroid(app, options as never).fichiers;
    const serveurKt = String([...androidFichiers.entries()].find(([k]) => k.endsWith('/Serveur.kt'))?.[1] ?? '');
    expect(serveurKt).not.toContain('android.media');

    const windowsFichiers = genererProjetWindows(app, options as never).fichiers;
    const serveurCs = String(windowsFichiers.get('Humalis/Serveur.cs') ?? '');
    expect(serveurCs).not.toContain('System.Windows');

    const sansRend = compiler(programme(
      'source "centrale" :',
      '>adresse "https://api.exemple.org"',
      '>donnee export :',
      '>>nom : texte',
      '>route "exports" :',
      '>>lire une liste de export',
      'page "accueil" :',
      '>variable liste = []',
      '>titre "Accueil"',
      '>quand la page se charge :',
      '>>envoyer requete vers "exports" de la source "centrale" dans liste',
    )).application!;
    expect(String(genererProjetMoteur(sansRend, options).get('src/humalis/serveur.js'))).not.toContain('TYPE_IMAGE_OCTETS');
    expect(tout(genererProjetApple(sansRend, options).fichiers)).not.toContain('LecteurMediaSource');
    expect(tout(genererProjetAndroid(sansRend, options as never).fichiers)).not.toContain('MediasSources');
    expect(tout(genererProjetWindows(sansRend, options as never).fichiers)).not.toContain('MediasSources');
  });

  it('traduit les messages des réponses binaires par t() sur un programme multilingue', () => {
    const bilingue = compiler(programme(
      'langues :',
      '>francais',
      '>anglais',
      CURIE,
    )).application!;
    const serveurWeb = String(genererProjetMoteur(bilingue, options).get('src/humalis/serveur.js'));
    expect(serveurWeb).toContain('The answer is not an image (JPEG, PNG, WebP or GIF expected).');
    expect(serveurWeb).toContain('The route returned binary content (');

    // Vérifie qu'aucune phrase française ne reste hors de t() dans serveur.js.
    const sans = serveurWeb.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n').replace(/\/\/ [^\n]*/g, '')
      .replace(/\bt\(\{ fr: [\s\S]*?\}\)/g, 'TRADUIT');
    const restes: string[] = [];
    for (const m of sans.matchAll(/(?<=[\s(,=:?[{!+&|])(['"`])((?:(?!\1)[^\\\n]|\\.){6,})\1/g)) {
      const s = m[2]!;
      if (/[a-zàâçéèêëîïôûùüÿœ]{2,}\s+[a-zàâçéèêëîïôûùüÿœ']{2,}/i.test(s) && /[éèàçêûôî]|\b(le|la|les|de|des|un|une|pour|vous|votre|est|pas|ne)\b/i.test(s)) restes.push(s);
    }
    expect(restes).toEqual([]);

    expect(tout(genererProjetApple(bilingue, options).fichiers)).toContain('The answer is not an image (JPEG, PNG, WebP or GIF expected).');
    expect(tout(genererProjetAndroid(bilingue, options as never).fichiers)).toContain('The answer is not an image (JPEG, PNG, WebP or GIF expected).');
    expect(tout(genererProjetWindows(bilingue, options as never).fichiers)).toContain('The answer is not an image (JPEG, PNG, WebP or GIF expected).');
  });
});
