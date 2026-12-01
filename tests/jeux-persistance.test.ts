import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

const programme = (...lignes: string[]) => ['programme :', ...lignes.map((ligne) => '    ' + ligne)].join('\n');
const etat = 'variable etat = fiche avec score 12,5 et libelle "Étage 🧭" et niveaux [fiche avec ouvert vrai et objets ["carte", "clé"]]';
const succes = 'succes "exploration" titre "Exploration" avec description "Trouver le passage"';
const source = programme(etat, succes,
  'si element 1 de arguments est egal a "ecrire" :',
  '    sauvegarder etat dans la partie "../étape" avec version 2',
  '    debloquer le succes "exploration"',
  'sinon :',
  '    changer etat.score par -1',
  '    essayer :',
  '        charger la partie "../étape" dans etat',
  '    si erreur :',
  '        afficher raison',
  '    afficher (en json de etat)',
  '    pour chaque emplacement dans parties sauvegardees :',
  '        afficher emplacement.nom',
  '        afficher emplacement.date',
  '        afficher emplacement.version',
  '    si la partie "../étape" existe :',
  '        afficher version de la partie "../étape"',
  '    si le succes "exploration" est debloque :',
  '        afficher (en json de succes debloques)',
  '    si element 1 de arguments est egal a "supprimer" :',
  '        supprimer la partie "../étape"',
);

function applicationDe(texte: string) {
  const resultat = compiler(texte);
  expect(resultat.diagnostics.filter((element) => element.gravite === 'erreur')).toEqual([]);
  return resultat.application!;
}

function avecProgramme(essai: (dossier: string, lancer: (mode: string, module?: string) => string) => void) {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-parties-'));
  try {
    for (const [nom, contenu] of genererProgramme(applicationDe(source), { nom: 'aventure', source: 'aventure.humalis' })) {
      writeFileSync(join(dossier, nom), contenu);
    }
    const autreDossier = join(dossier, 'execution');
    mkdirSync(autreDossier);
    essai(dossier, (mode, module) => {
      const resultat = spawnSync(process.execPath, [...(module ? ['--import', module] : []), join(dossier, 'programme.mjs'), mode], {
        cwd: autreDossier, encoding: 'utf8',
      });
      if (!module) expect(resultat.stderr).toBe('');
      if (!module) expect(resultat.status).toBe(0);
      else expect(resultat.signal, resultat.stderr).toBe('SIGKILL');
      return resultat.stdout;
    });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

function fichierPartie(dossier: string) {
  const stockage = join(dossier, 'sauvegardes');
  const nom = readdirSync(stockage).find((fichier) => fichier.startsWith('partie-'));
  expect(nom).toBeDefined();
  return join(stockage, nom!);
}

describe('sauvegardes et succès locaux', () => {
  it('relit une fiche entière, liste la date et la version, puis supprime la partie', () => {
    avecProgramme((dossier, lancer) => {
      lancer('ecrire');
      expect(readFileSync(fichierPartie(dossier), 'utf8')).toContain('Étage');
      const lignes = lancer('supprimer').trim().split('\n');
      expect(JSON.parse(lignes[0])).toEqual({ score: 12.5, libelle: 'Étage 🧭', niveaux: [{ ouvert: true, objets: ['carte', 'clé'] }] });
      expect(lignes.slice(1, 5)).toEqual(['../étape', expect.stringMatching(/^\d{4}-\d\d-\d\dT/), '2', '2']);
      expect(lignes).toHaveLength(6);
      expect(JSON.parse(lignes[5])).toEqual([{ nom: 'exploration', titre: 'Exploration', description: 'Trouver le passage' }]);
      const suite = lancer('lire');
      expect(suite).toContain('absente');
      expect(suite).toContain('"score":-1');
      expect(suite).toContain('Exploration');
    });
  });

  it('refuse une somme fausse et garde la variable ainsi que les succès', () => {
    avecProgramme((dossier, lancer) => {
      lancer('ecrire');
      const fichier = fichierPartie(dossier);
      writeFileSync(fichier, readFileSync(fichier, 'utf8').replace('Étage', 'étage'));
      const sortie = lancer('lire');
      expect(sortie).toContain('illisible');
      expect(sortie).toContain('"score":-1');
      expect(sortie).not.toContain('../étape\n');
      expect(sortie).toContain('Exploration');
    });
  });

  it('garde la sauvegarde précédente si le processus s’arrête au remplacement', () => {
    avecProgramme((dossier, lancer) => {
      lancer('ecrire');
      const fichier = fichierPartie(dossier);
      const avant = readFileSync(fichier, 'utf8');
      const sonde = join(dossier, 'interruption.mjs');
      writeFileSync(sonde, `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
        fs.renameSync = () => process.kill(process.pid, 'SIGKILL'); syncBuiltinESMExports();`);
      lancer('ecrire', sonde);
      expect(readFileSync(fichier, 'utf8')).toBe(avant);
      expect(lancer('lire')).toContain('"score":12.5');
    });
  });

  it('produit les opérations dans une page et une scène pour les trois cibles natives', () => {
    const application = applicationDe(`page "aventure" :
    ${etat}
    ${succes}
    titre "Aventure"
    scene "plateau" de 400 par 300 avec description "Le terrain" :
        cercle a 10, 10 de rayon 5
        sauvegarder etat dans la partie "depart"
    quand la page se charge :
        essayer :
            charger la partie "depart" dans etat
        si erreur :
            sauvegarder etat dans la partie "depart"
        debloquer le succes "exploration"
        si le succes "exploration" est debloque :
            variable obtenus = succes debloques
`);
    for (const resultat of [genererProjetApple(application, { nom: 'aventure' }), genererProjetAndroid(application, { nom: 'aventure' }), genererProjetWindows(application, { nom: 'aventure' })]) {
      expect(resultat.diagnostics.filter((element) => element.gravite === 'erreur')).toEqual([]);
      const fichiers = [...resultat.fichiers].filter(([nom]) => /\.(swift|kt|cs)$/.test(nom));
      expect(fichiers.some(([, contenu]) => contenu.includes('sauvegardes'))).toBe(true);
      expect(fichiers.some(([, contenu]) => contenu.includes('exploration') && contenu.includes('depart'))).toBe(true);
    }
  });
});

it('le web statique exécute les branches de la scène et relit le stockage après rechargement', async () => {
  const { Script, createContext } = await import('node:vm');
  const { genererProjetStatique } = await import('../src/cibles/statique/projet.js');
  const texte = `page "aventure" :
    ${etat}
    ${succes}
    titre "Aventure"
    scene "plateau" de 400 par 300 avec description "Le terrain" :
        cercle a 10, 10 de rayon 5
        si la partie "départ" existe :
            essayer :
                charger la partie "départ" dans etat
            si erreur :
                changer etat.score par -1
        sinon :
            sauvegarder etat dans la partie "départ"
    quand la page se charge :
        debloquer le succes "exploration"
`;
  const application = applicationDe(texte);
  const stockage = new Map<string, string>();
  const localStorage = {
    get length() { return stockage.size; },
    key: (indice: number) => [...stockage.keys()][indice] ?? null,
    getItem: (cle: string) => stockage.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => { stockage.set(cle, valeur); },
    removeItem: (cle: string) => { stockage.delete(cle); },
  };
  const ouvrir = async (nom: string) => {
    const fichiers = genererProjetStatique(application, { nom, source: 'aventure.humalis' });
    const contexte = createContext({ TextEncoder, localStorage });
    new Script(`${fichiers.get('humalis/humalis.js')}
      humalis.demarrer = page => { globalThis.charger = page.auChargement; };
    `).runInContext(contexte);
    new Script(fichiers.get('pages/aventure.js')!).runInContext(contexte);
    await contexte.charger();
    return new Script('({ parties: humalis.partiesSauvegardeesHumalis(), succes: humalis.succesDebloquesHumalis() })').runInContext(contexte);
  };
  expect(await ouvrir('aventure')).toMatchObject({
    parties: [{ nom: 'départ', version: 1 }],
    succes: [{ nom: 'exploration' }],
  });
  const avant = [...stockage.values()];
  expect(await ouvrir('aventure')).toMatchObject({ parties: [{ nom: 'départ', version: 1 }] });
  expect([...stockage.values()]).toEqual(avant);
  await ouvrir('autre jeu');
  expect(stockage.size).toBe(4);
});

it('un chargement direct dans une variable de scène se retrouve dans le dessin', async () => {
  const { Script, createContext } = await import('node:vm');
  const { genererProjetStatique } = await import('../src/cibles/statique/projet.js');
  const { camel } = await import('../src/cibles/web/noms.js');
  const application = applicationDe(`page "aventure" :
    titre "Aventure"
    variable etat = fiche avec rayon 27
    sauvegarder etat dans la partie "départ"
    scene "plateau" de 400 par 300 avec description "Le terrain" :
        variable disque = fiche avec rayon 5
        charger la partie "départ" dans disque
        cercle a 10, 10 de rayon disque.rayon
`);
  const ecran = application.ecrans[0]!;
  const cache = ecran.etat.find((variable) => variable.facultatif && variable.type.genre === 'fiche')!;
  expect(cache).toBeDefined();
  const scene = ecran.vue.find((noeud) => noeud.type === 'scene')!;
  expect(scene.corps).toContainEqual(expect.objectContaining({
    type: 'locale', nom: 'disque', valeur: { type: 'localeChargee', cache: { type: 'variable', nom: cache.nom }, depart: expect.anything() },
  }));
  const fichiers = genererProjetStatique(application, { nom: 'aventure', source: 'aventure.humalis' });
  const valeurs = new Map<string, string>();
  const contexte = createContext({
    TextEncoder,
    localStorage: {
      getItem: (cle: string) => valeurs.get(cle) ?? null,
      setItem: (cle: string, valeur: string) => { valeurs.set(cle, valeur); },
    },
  });
  new Script(`${fichiers.get('humalis/humalis.js')}
    humalis.demarrer = page => { globalThis.charger = page.auChargement; };
  `).runInContext(contexte);
  new Script(fichiers.get('pages/aventure.js')!).runInContext(contexte);
  await contexte.charger();
  expect(new Script(camel(cache.nom)).runInContext(contexte)).toEqual({ rayon: 27 });
});

it('React et le bureau produisent le stockage et le chargement rattrapable', async () => {
  const { genererProjetWeb } = await import('../src/cibles/web/projet.js');
  const { genererProjetDesktop } = await import('../src/cibles/desktop/projet.js');
  const { parseSync } = await import('rolldown/utils');
  const application = applicationDe(`page "aventure" :
    ${etat}
    titre "Aventure"
    quand la page se charge :
        essayer :
            charger la partie "départ" dans etat
        si erreur :
            sauvegarder etat dans la partie "départ"
`);
  const options = { nom: 'aventure', source: 'aventure.humalis' };
  const react = genererProjetWeb(application, options);
  const page = react.get('src/pages/Aventure.tsx')!;
  expect(page).toContain('lirePartieHumalis');
  expect(page).not.toContain('await (async');
  expect(parseSync('Aventure.tsx', page).errors).toEqual([]);
  const bureau = genererProjetDesktop(application, { ...options, moteur: 'humalis' });
  const outils = bureau.get('src/humalis/outils.js')!;
  expect(outils).toContain('humalis:aventure:jeu:');
  expect(outils).toContain('globalThis.localStorage');
  expect([...bureau].some(([nom, script]) => nom.endsWith('.js') && script.includes('lirePartieHumalis') && script.includes('départ'))).toBe(true);
});
