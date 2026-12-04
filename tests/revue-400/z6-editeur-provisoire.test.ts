// Revue de sécurité 4.0.0, zone 6 (R400-Z6-6) : « humalis editer » enregistre un décor en écrivant d'abord un fichier
// provisoire à côté (« village.hscene.<pid>.enregistrement »), puis en le renommant. L'écriture suivait un lien
// symbolique posé à ce nom par un pack de décors piégé (le numéro du processus se devine ou se couvre de liens) :
// l'enregistrement d'un décor écrasait un fichier hors du dossier du jeu.
//
// Rejouer : npx vitest run tests/revue-400/z6-editeur-provisoire.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { cpSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { demarrerEditeur, type EditeurLance } from '../../src/editeur-scene/serveur.js';

let racine: string;
let jeu: string;
let editeur: EditeurLance;
let base: string;

beforeAll(async () => {
  racine = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-provisoire-'));
  jeu = join(racine, 'village');
  cpSync('exemples/jeux/village', jeu, { recursive: true });
  const lance = await demarrerEditeur(join(jeu, 'village.humalis'), { port: 0, ouvrir: false, dire: () => undefined });
  if (!lance) throw new Error('l’éditeur n’a pas démarré');
  editeur = lance;
  base = editeur.adresse.replace('/__editeur', '');
}, 60_000);

afterAll(async () => {
  await editeur?.arreter();
  rmSync(racine, { recursive: true, force: true });
});

const enregistrer = (texte: string) =>
  fetch(`${base}/__editeur/enregistrer`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-humalis-editeur': editeur.jeton },
    body: JSON.stringify({ fichier: 'village.hscene', texte }),
  });

describe('R400-Z6-6 : l’enregistrement d’un décor n’écrit jamais hors du dossier du jeu', () => {
  it('un lien symbolique posé au nom du fichier provisoire n’est pas suivi', async () => {
    const victime = join(racine, 'precieux.txt');
    writeFileSync(victime, 'à garder\n');
    // Le pack piégé pose des liens pour les numéros de processus probables ; ici, le bon.
    for (const pid of [process.pid, process.pid + 1, process.pid - 1]) symlinkSync(victime, join(jeu, `village.hscene.${pid}.enregistrement`));
    const texte = readFileSync(join(jeu, 'village.hscene'), 'utf8') + 'repere "ajout" a 1, 0, 1\n';
    const reponse = await enregistrer(texte);
    expect(reponse.status).toBe(200);
    expect(readFileSync(victime, 'utf8')).toBe('à garder\n');
    // Le décor est bien enregistré, en fichier ordinaire, et aucun provisoire ne traîne.
    expect(lstatSync(join(jeu, 'village.hscene')).isSymbolicLink()).toBe(false);
    expect(readFileSync(join(jeu, 'village.hscene'), 'utf8')).toBe(texte);
    expect(readdirSync(jeu).filter((n) => n.endsWith('.enregistrement') && !lstatSync(join(jeu, n)).isSymbolicLink())).toEqual([]);
  });

  it('deux enregistrements de suite passent (le provisoire ne gêne pas le suivant)', async () => {
    const texte = readFileSync(join(jeu, 'village.hscene'), 'utf8');
    expect((await enregistrer(texte + 'repere "b" a 2, 0, 2\n')).status).toBe(200);
    expect((await enregistrer(texte + 'repere "c" a 3, 0, 3\n')).status).toBe(200);
    expect(readFileSync(join(jeu, 'village.hscene'), 'utf8')).toContain('repere "c"');
    expect(existsSync(join(racine, 'precieux.txt'))).toBe(true);
  });
});
