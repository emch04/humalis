import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProgramme, verifierPourLeProgramme } from '../src/cibles/programme/projet.js';
import { programme, erreurs } from './analyse/aide.js';

// Les limites levées (« essayer » rattrape toute erreur sur chaque cible, un type qui se contient par une liste) et le
// niveau 2 : « attendre », « en meme temps », les requêtes d'un programme et le système.

const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};
const exemple = (nom: string) => application(readFileSync(new URL(`../exemples/${nom}.humalis`, import.meta.url), 'utf8'));

/** Le programme produit, lancé pour de vrai dans un dossier neuf (avec ces fichiers et ces variables d'environnement). */
async function lancer(source: string, fichiers: Record<string, string> = {}, env: Record<string, string> = {}) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  expect(verifierPourLeProgramme(r.application!)).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-niveau-deux-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'n2', source: 'n2.humalis' }).get('programme.mjs')!);
    for (const [nom, contenu] of Object.entries(fichiers)) {
      mkdirSync(join(dossier, nom, '..'), { recursive: true });
      writeFileSync(join(dossier, nom), contenu);
    }
    const debut = Date.now();
    const fini = await new Promise<{ code: number | null; sortie: string; erreur: string }>((resolu) => {
      const p = spawn(process.execPath, ['programme.mjs'], { cwd: dossier, env: { ...process.env, ...env } });
      let sortie = '';
      let erreur = '';
      p.stdout.on('data', (d) => (sortie += d));
      p.stderr.on('data', (d) => (erreur += d));
      p.on('exit', (code) => resolu({ code, sortie, erreur }));
    });
    return { ...fini, duree: Date.now() - debut, existe: (nom: string) => existsSync(join(dossier, nom)) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('niveau 2 — le programme en ligne de commande', () => {
  it('attend, envoie deux requêtes en même temps, et rattrape une réponse en erreur', async () => {
    const serveur = createServer((requete, reponse) => {
      setTimeout(() => {
        if (requete.url === '/meteo') reponse.end(JSON.stringify({ ciel: 'soleil' }));
        else if (requete.url === '/agenda') reponse.end(JSON.stringify([1, 2, 3]));
        else {
          reponse.statusCode = 404;
          reponse.end('introuvable');
        }
      }, 400);
    });
    await new Promise<void>((pret) => serveur.listen(0, '127.0.0.1', pret));
    const adresse = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
    try {
      const r = await lancer(programme(
        'programme :',
        '>attendre 200 millisecondes',
        '>variable meteo = rien',
        '>variable agenda = rien',
        '>en meme temps :',
        `>>envoyer requete vers "${adresse}/meteo" dans meteo`,
        `>>envoyer requete vers "${adresse}/agenda" dans agenda`,
        '>afficher "{meteo.ciel}, {nombre de agenda} rendez-vous"',
        '>essayer :',
        `>>envoyer requete vers "${adresse}/absent" dans meteo`,
        '>si erreur :',
        '>>afficher raison',
      ));
      expect(r.erreur).toBe('');
      expect(r.sortie).toBe(`soleil, 3 rendez-vous\n« envoyer requete » : « ${adresse}/absent » a répondu 404 (introuvable).\n`);
      // 200 ms d'attente, deux requêtes de 400 ms ensemble (pas 800), puis une de 400 ms.
      expect(r.duree).toBeLessThan(200 + 400 + 400 + 380 + 1500);
      expect(r.duree).toBeGreaterThanOrEqual(1000);
    } finally {
      serveur.close();
    }
  }, 30_000);

  it('lit un dossier, un fichier qui existe, l’environnement, crée, supprime, et lance une commande sans shell', async () => {
    const r = await lancer(programme(
      'programme :',
      '>pour chaque nom dans fichiers du dossier "notes" :',
      '>>afficher nom',
      '>si le fichier "notes/a.txt" existe :',
      '>>afficher "a existe"',
      '>afficher "{environnement "ESSAI_HUMALIS"}"',
      '>creer le dossier "sauvegardes/2026"',
      '>ecrire "x" dans le fichier "sauvegardes/2026/x.txt"',
      '>supprimer le fichier "sauvegardes/2026/x.txt"',
      `>lancer la commande "${process.execPath.replace(/\\/g, '/')}" avec ["-e", "process.stdout.write('ok'); process.exit(3)"] dans resultat`,
      '>afficher "{resultat.sortie} {resultat.code}"',
      '>essayer :',
      '>>supprimer le fichier "absent.txt"',
      '>si erreur :',
      '>>afficher raison',
    ), { 'notes/b.txt': 'b', 'notes/a.txt': 'a' }, { ESSAI_HUMALIS: 'valeur' });
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe("a.txt\nb.txt\na existe\nvaleur\nok 3\n« supprimer le fichier » : impossible de supprimer « absent.txt » (il n'existe pas).\n");
  }, 30_000);
});

describe('niveau 2 — l’analyse', () => {
  it('« attendre » s’écrit dans un événement ou un programme ; le système, dans un programme', () => {
    // Une fonction peut attendre (niveau 5) : elle s'appelle alors dans un événement, jamais dans ce que la page affiche.
    expect(erreurs(programme('fonction lente avec n :', '>attendre 1 seconde', '>rendre n', '', 'page "a" :', '>titre "A"', '>texte "{lente(1)}"'))[0]).toContain('« lente » attend (un canal, une tâche ou une durée) : appelez-la dans un événement');
    expect(erreurs(programme('fonction lente avec n :', '>en meme temps :', '>>attendre 1 seconde', '>rendre n', '', 'programme :', '>afficher lente(1)'))[0]).toContain('une fonction calcule une valeur sans attendre');
    expect(erreurs(programme('fonction lente avec n :', '>attendre 1 seconde', '>rendre n', '', 'programme :', '>afficher lente(1)'))).toEqual([]);
    expect(erreurs(programme('page "a" :', '>titre "A"', '>calcul p = environnement "PORT"', '>texte p'))[0]).toContain('une page n\'a ni fichiers ni environnement');
    expect(erreurs(programme('programme :', '>lancer la commande "git" avec "status" dans r'))[0]).toContain('attend la liste des arguments');
  });
});

describe('niveau 2 — les pages et les cibles natives', () => {
  it('JavaScript : « attendre » et « en meme temps » dans un événement', () => {
    const page = genererProjetMoteur(exemple('en-meme-temps'), { nom: 'a', source: 'a.humalis' }).get('src/couches/accueil.js')!;
    expect(page).toContain('await attendreHumalis((1) * 1000);');
    expect(page).toContain('await Promise.all([');
  });

  it('Swift, Kotlin et C# : une tâche par ligne, et la suite attend la dernière', () => {
    const apple = [...genererProjetApple(exemple('en-meme-temps'), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(apple).toContain('try? await Task.sleep(nanoseconds: UInt64(Swift.max(0, 1) * 1000 * 1_000_000))');
    expect(apple).toContain('await withTaskGroup(of: Void.self) { groupe in');
    const android = [...genererProjetAndroid(exemple('en-meme-temps'), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(android).toContain('kotlinx.coroutines.coroutineScope {');
    const windows = [...genererProjetWindows(exemple('en-meme-temps'), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(windows).toContain('await Task.WhenAll(');
  });
});

describe('les limites levées', () => {
  it('« essayer » rattrape une position hors de la liste sur chaque cible', () => {
    const apple = [...genererProjetApple(exemple('fonctions-et-types'), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(apple).toContain('@MainActor func nomNumero(lignes: [Fiche1], rang: Double) throws -> String {');
    expect(apple).toContain('(try elementHumalisEssai(rang, lignes))');
    expect(apple).toContain('func elementHumalisEssai<T>(_ position: Double, _ liste: [T]) throws -> T {');
    const android = [...genererProjetAndroid(exemple('fonctions-et-types'), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(android).toMatch(/catch \(erreur\d+: Exception\) \{/);
    expect(android).toContain('fun raisonDe(erreur: Exception): String');
    const windows = [...genererProjetWindows(exemple('fonctions-et-types'), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(windows).toMatch(/catch \(Exception hErreur\d+\) when \(hErreur\d+ is not OperationCanceledException\)/);
    expect(windows).not.toContain('ArgumentOutOfRangeException(nameof(');
  });

  it('un type se contient par une liste (un arbre), jamais directement', async () => {
    const r = await lancer(programme(
      'type noeud :', '>nom : texte', '>enfants : liste de noeuds', '',
      'fonction taille avec arbre (noeud) rend nombre :', '>variable total = 1', '>pour chaque enfant dans arbre.enfants :', '>>changer total par total + taille(enfant)', '>rendre total', '',
      'programme :', '>variable arbre = noeud avec nom "r" et enfants [noeud avec nom "a" et enfants [], noeud avec nom "b" et enfants []]', '>afficher "{taille(arbre)}"',
    ));
    expect(r.sortie).toBe('3\n');
    expect(erreurs(programme('type maillon :', '>suivant : maillon', '', 'programme :', '>afficher "x"'))[0]).toContain('Rangez-les dans une liste');
  }, 30_000);

  it('un appel dans un texte : « {taille(arbre)} »', () => {
    expect(erreurs(programme('fonction double avec n :', '>rendre n * 2', '', 'programme :', '>variable x = 2', '>afficher "{double(x)}"'))).toEqual([]);
  });
});
