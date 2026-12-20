import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique, verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProgramme, verifierPourLeProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';

/**
 * Ce que chaque cible produit pour une expérience. Les constructions réelles (vite build, xcodebuild, gradle,
 * dotnet build) et le lancement sont faits à part ; ici, le texte produit et le programme Node.
 */
const AVEC_SERVEUR = `experience "connexion" entre "nuit" et "rouge"

serveur "app" :
    donnee note :
        texte : texte
    route "notes" :
        tout le monde peut lire note

page "accueil" :
    titre "Connexion"
    selon l'experience "connexion" :
        cas "nuit" :
            texte "Content de te revoir"
        cas "rouge" :
            texte "Bon retour"
    si l'experience "connexion" est "nuit" :
        texte "Bonne soirée"
    sinon :
        texte "Bonne journée"
    bouton "Entrer"
    quand l'utilisateur clique sur "Entrer" :
        compter la reussite de l'experience "connexion"
`;

const AVEC_SOURCE = `source "centrale" :
    adresse "https://api.exemple.fr"
    donnee p :
        id : texte
    route "projets" :
        lire une liste de p dans "projets"

experience "connexion" depuis la source "centrale" :
    variante "nuit" pour 70 %
    variante "rouge" pour 30 %

page "accueil" :
    titre "Connexion"
    si l'experience "connexion" est "rouge" :
        texte "Bon retour"
    bouton "Entrer"
    quand l'utilisateur clique sur "Entrer" :
        compter la reussite de l'experience "connexion"
`;

const application = (source: string) => {
  const { application: a, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return a!;
};
const texte = (fichiers: Map<string, string | Buffer>, fin: string) => String([...fichiers].find(([c]) => c.endsWith(fin))?.[1] ?? '');

describe('les expériences sur le web (moteur)', () => {
  const fichiers = genererProjetMoteur(application(AVEC_SERVEUR), { nom: 'essai', adresse: 'https://exemple.fr', source: 'essai.humalis' });

  it('tire avec @astratra/flags, garde la clé et envoie les mesures au serveur', () => {
    const module = texte(fichiers, 'src/humalis/experiences.js');
    expect(module).toContain("import { createFlagProvider, createMemorySource } from '@astratra/flags';");
    expect(module).toContain("import { envoyerMesureExperience, lireReglesExperiences } from './serveur.js';");
    expect(module).toContain('"mesures":"serveur"');
    expect(JSON.parse(texte(fichiers, 'package.json')).dependencies['@astratra/flags']).toBe('1.1.1');
    expect(texte(fichiers, 'src/humalis/serveur.js')).toContain("BASE + '/api/experiences/mesures'");
  });

  it('laisse la place vide dans le HTML de départ, et la page lit la variante au démarrage', () => {
    const html = texte(fichiers, 'index.html');
    expect(html).not.toContain('Content de te revoir');
    expect(html).not.toContain('Bonne journée');
    expect(html).toContain('<!--[0--><!--]--><!--[1--><!--]-->');
    const couche = texte(fichiers, 'src/couches/accueil.js');
    expect(couche).toContain("import { varianteExperience, reussiteExperience } from '../humalis/experiences.js';");
    expect(couche).toContain('reussiteExperience("connexion");');
  });

  it('relie une expérience à sa source : règles et mesures', () => {
    const avecSource = genererProjetMoteur(application(AVEC_SOURCE), { nom: 'essai', adresse: 'https://exemple.fr', source: 'essai.humalis' });
    expect(texte(avecSource, 'src/humalis/experiences.js')).toContain('"source":"centrale","mesures":{"source":"centrale"}');
    const serveur = texte(avecSource, 'src/humalis/serveur.js');
    expect(serveur).toContain("source.base + '/experiences/mesures'");
    expect(serveur).toContain("source.base + '/experiences/regles'");
  });

  it('sans serveur ni source, rien n\'est envoyé et serveur.js n\'est pas produit', () => {
    const seule = genererProjetMoteur(application('experience "accueil" entre "a" et "b"\npage "accueil" :\n    titre "A"\n    si l\'experience "accueil" est "a" :\n        texte "A"'), { nom: 'essai', adresse: 'https://exemple.fr', source: 'essai.humalis' });
    expect(texte(seule, 'src/humalis/experiences.js')).toContain('function mesurer() { /* Ni serveur ni source');
    expect(seule.has('src/humalis/serveur.js')).toBe(false);
  });

  it('une gagnante : tout le monde la voit, plus de mesure ni de source', () => {
    const fini = genererProjetMoteur(application(AVEC_SOURCE.replace('pour 30 %\n', 'pour 30 %\n    gagnante "rouge"\n')), { nom: 'essai', adresse: 'https://exemple.fr', source: 'essai.humalis' });
    const module = texte(fini, 'src/humalis/experiences.js');
    expect(module).toContain('"source":null,"mesures":null');
    expect(module).toContain('{"name":"nuit","value":"nuit","weight":0},{"name":"rouge","value":"rouge","weight":100}');
  });
});

describe('les expériences sur le site statique', () => {
  it('tire la variante dans le navigateur et prévient que les mesures ne partent pas', () => {
    const a = application(AVEC_SERVEUR);
    expect(verifierPourLeStatique(a).map((d) => d.message)).toContain("le site statique tire les variantes de l'expérience « connexion » sans envoyer ses mesures : pour les compter, compile le site avec le moteur (--cible web, sans --statique).");
    const fichiers = genererProjetStatique(a, { nom: 'essai', adresse: 'https://exemple.fr', source: 'essai.humalis' });
    expect(texte(fichiers, 'humalis/humalis.js')).toContain('globalThis.varianteExperience = (nom) =>');
    expect(texte(fichiers, 'index.html')).not.toContain('Content de te revoir');
  });
});

describe('les expériences dans le serveur produit', () => {
  it('produit le module, la dépendance et les routes', () => {
    const fichiers = genererProjetServeur(application(AVEC_SERVEUR).serveurs[0]!, { nom: 'essai', source: 'essai.humalis' });
    expect(texte(fichiers, 'src/humalis/experiences.ts')).toContain("routeur.post('/mesures', ...acces.toutLeMonde");
    expect(texte(fichiers, 'src/humalis/experiences.ts')).toContain("routeur.get('/resultats', ...acces.seulAdmin");
    expect(JSON.parse(texte(fichiers, 'package.json')).dependencies['@astratra/flags']).toBe('1.1.0');
    expect(texte(fichiers, 'src/serveur.ts')).toContain("app.use('/api/experiences', routesExperiences(magasinExperiences, acces));");
  });

  it('une expérience reliée à une source ne touche pas le serveur Humalis', () => {
    const source = AVEC_SOURCE.replace('page "accueil" :', 'serveur "app" :\n    donnee note :\n        texte : texte\n    route "notes" :\n        tout le monde peut lire note\n\npage "accueil" :');
    const fichiers = genererProjetServeur(application(source).serveurs[0]!, { nom: 'essai', source: 'essai.humalis' });
    expect(fichiers.has('src/humalis/experiences.ts')).toBe(false);
  });
});

describe('les expériences dans les applications natives', () => {
  it('Apple : le seau recopié, la clé dans UserDefaults, les mesures par Serveur', () => {
    const { fichiers } = genererProjetApple(application(AVEC_SERVEUR), { nom: 'essai', source: 'essai.humalis' });
    const swift = texte(fichiers, '/Humalis/Experiences.swift');
    expect(swift).toContain('empreinte = empreinte &* 0x01000193');
    expect(swift).toContain('Serveur.commun.brut("/api/experiences/mesures"');
    expect(swift).toContain('"connexion": Description(variantes: ["nuit", "rouge"], defaut: "nuit", regle: Regle(graine: "connexion", variantes: [(nom: "nuit", poids: 50.0), (nom: "rouge", poids: 50.0)]), source: nil, mesures: .serveur)');
    expect(texte(fichiers, '/Pages/PageAccueil.swift')).toContain('ExperiencesHumalis.reussite("connexion")');
  });

  it('Android : le seau recopié, la clé dans les préférences', () => {
    const { fichiers } = genererProjetAndroid(application(AVEC_SOURCE), { nom: 'essai', source: 'essai.humalis' });
    const kotlin = texte(fichiers, '/Experiences.kt');
    expect(kotlin).toContain('Mesures.Source(Sources.centrale)');
    expect(kotlin).toContain('Serveur.appel("experiences/regles", source = source)');
    expect(texte(fichiers, '/PageAccueil.kt')).toContain('ExperiencesHumalis.variante("connexion")');
  });

  it('Windows : le seau recopié, la clé dans la mémoire de l\'appareil', () => {
    const { fichiers } = genererProjetWindows(application(AVEC_SERVEUR), { nom: 'essai', source: 'essai.humalis' });
    const cs = texte(fichiers, 'Humalis/Experiences.cs');
    expect(cs).toContain('empreinte = unchecked(empreinte * 0x01000193);');
    expect(cs).toContain('await Serveur.Brut("/api/experiences/mesures", "POST", corps);');
    expect(texte(fichiers, 'Pages/PageAccueil.cs')).toContain('ExperiencesHumalis.Reussite("connexion");');
  });
});

describe('les expériences dans un programme', () => {
  it('tire la même variante d\'un lancement à l\'autre, sans rien envoyer', () => {
    const source = `experience "accueil" :
    variante "a" pour 25 %
    variante "b" pour 75 %

programme :
    afficher "variante {l'experience "accueil"}"
    compter la reussite de l'experience "accueil"
`.replace('{l\'experience "accueil"}', '{variante}').replace('    afficher', '    calcul variante = l\'experience "accueil"\n    afficher');
    const a = application(source);
    expect(verifierPourLeProgramme(a).filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-experience-programme-'));
    try {
      for (const [chemin, contenu] of genererProgramme(a, { nom: 'essai', source: 'essai.humalis' })) {
        mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu);
      }
      const premier = execFileSync('node', ['programme.mjs'], { cwd: dossier, encoding: 'utf8' }).trim();
      const second = execFileSync('node', ['programme.mjs'], { cwd: dossier, encoding: 'utf8' }).trim();
      expect(premier).toMatch(/^variante [ab]$/);
      expect(second).toBe(premier);
      expect(JSON.parse(readFileSync(join(dossier, 'sauvegardes', 'experiences.json'), 'utf8')).cle).toMatch(/^[0-9a-f-]{36}$/);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('une source : le programme le dit, et tire avec les poids écrits', () => {
    const a = application(AVEC_SOURCE.replace(/page "accueil" :[\s\S]*$/, 'programme :\n    afficher l\'experience "connexion"\n'));
    expect(verifierPourLeProgramme(a).map((d) => d.message)).toContain("l'expérience « connexion » est reliée à la source « centrale » : un programme en ligne de commande tire avec les poids écrits dans le fichier, sans lire la source ni lui envoyer de mesures.");
  });
});
