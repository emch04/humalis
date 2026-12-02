import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as zlib from 'node:zlib';
import { expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { lireArchiveNode } from '../src/cibles/commun/archives-node.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { Machine } from '../src/machine/machine.js';
import { fabriquerZip } from './aide-archives.js';
import { dossierDEssai } from './aide-installation.js';

it('lit un flux XML archivé dans une tâche du serveur et range ses titres', async () => {
  const parent = dossierDEssai('xml-archives-serveur');
  mkdirSync(parent, { recursive: true });
  const dossier = mkdtempSync(join(parent, 'flux-'));
  const archive = join(dossier, 'flux.zip');
  writeFileSync(archive, fabriquerZip([{ nom: 'flux.xml', octets: "<rss><canal><titre>Été &amp; thé</titre></canal></rss>" }], zlib, { zip64: true }));
  const chemin = JSON.stringify(archive);
  const source = `serveur "atelier" :
    donnee lecture :
        titre : texte
        texte_lu : texte
        taille : nombre
    route "lectures" :
        tout le monde peut lire lecture
    tous les jours a 4 h :
        lire l'archive ${chemin} dans inventaire
        lire le fichier "flux.xml" de l'archive ${chemin} dans flux
        lire les octets du fichier "flux.xml" de l'archive ${chemin} dans brut
        calcul doc = lire xml flux
        calcul canal = premier enfant "canal" de doc
        si canal est different de rien :
            ajouter xml "titre" avec texte "Suite" a canal
            pour chaque titre dans enfants "titre" de canal :
                creer lecture avec titre = texte de titre et texte_lu = doc.nom et taille = nombre de brut
`;
  const machine = new Machine({ adresse: () => 'http://localhost:5173', lireArchive: lireArchiveNode });
  try {
    const resultat = compiler(source);
    expect(resultat.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
    const produit = genererProjetServeur(resultat.application!.serveurs[0]!, { nom: 'atelier', source: 'atelier.humalis' });
    expect(produit.get('src/serveur.ts')).toContain('lireFichierArchiveHumalis');
    const module = join(dossier, 'archives-programme.mjs');
    writeFileSync(module, produit.get('src/humalis/archives-programme.mjs')!);
    const lecture = await import(pathToFileURL(module).href);
    expect(lecture.lireArchiveHumalis(archive, 9)).toMatchObject([{ nom: 'flux.xml', taille: 57 }]);
    expect(lecture.lireFichierArchiveHumalis('flux.xml', archive, true, 11)).toBeInstanceOf(Uint8Array);
    expect(() => lecture.lireFichierArchiveHumalis('absent.xml', archive, false, 11)).toThrow(/ligne 11.*absent\.xml/i);

    await machine.charger(source);
    expect(machine.erreurs).toBe('');
    const serveur = machine.serveur!;
    expect(await serveur.lancerTache(serveur.etat().taches[0]!)).toEqual({ ok: true });
    const reponse = await machine.traiter({ methode: 'GET', chemin: '/api/lectures', requete: new URLSearchParams(), entetes: {} });
    expect(reponse.statut).toBe(200);
    expect(JSON.parse(String(reponse.corps))).toMatchObject([
      { titre: 'Été & thé', texteLu: 'rss', taille: 57 },
      { titre: 'Suite', texteLu: 'rss', taille: 57 },
    ]);
  } finally {
    machine.arreter();
    rmSync(dossier, { recursive: true, force: true });
  }
});
