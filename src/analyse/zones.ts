/**
 * L'analyse sémantique du monde par morceaux (niveau 5E, phrase 48) :
 * - « zone "village" autour de 200, 0, -150 de rayon 180 metres : »
 * - « morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres »
 * et le décor du niveau 6C (phrase 53) : « decor "village.hscene" [a x, y, z] », la ligne « repere "…" a … »
 * (acceptée seulement dans un fichier .hscene) et la valeur « repere "…" dans "….hscene" ».
 */
import type { Instruction } from '../parser/ast.js';
import type { FormeScene } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';

const EXTENSION_HSCENE = /\.hscene$/i;

const INTERDITS_DANS_ZONE = new Set(['zone', 'morceau', 'vue', 'poursuite', 'soleil', 'ciel', 'brouillard', 'ambiante', 'navigation']);

function parcourirCorps(instructions: Instruction[], f: (i: Instruction) => void): void {
  for (const i of instructions) {
    f(i);
    const r = i as unknown as Record<string, unknown>;
    for (const champ of ['corps', 'alors', 'sinon', 'siErreur']) {
      if (Array.isArray(r[champ])) parcourirCorps(r[champ] as Instruction[], f);
    }
    if (i.type === 'Selon') for (const c of i.cas) parcourirCorps(c.corps, f);
  }
}

/** Vérifie une forme « zone » ou « morceau » : nom/fichier, contenu autorisé, interdiction d'imbrication. */
export function formeZone(hote: Hote, forme: FormeScene): void {
  if (forme.genre === 'zone') {
    if (!forme.nomZone || forme.nomZone.trim() === '') {
      hote.erreur('une zone porte un nom non vide : zone "village" autour de 200, 0, -150 de rayon 180 metres :', forme.ligne);
    }
    let aUneForme = false;
    parcourirCorps(forme.corps ?? [], (i) => {
      if (i.type !== 'FormeScene') return;
      aUneForme = true;
      if (i.genre === 'morceau' && i.toujours) {
        hote.erreur(`un décor est toujours chargé : il ne se place pas dans une zone. Écrivez « decor "${i.fichier ?? 'village.hscene'}" » directement dans la scène 3d.`, i.ligne);
      } else if (i.genre === 'zone' || i.genre === 'morceau') {
        hote.erreur(`une zone ne peut pas contenir une autre zone ni un morceau : placez « ${i.nomZone ?? i.fichier ?? i.genre} » directement dans la scène 3d.`, i.ligne);
      } else if (INTERDITS_DANS_ZONE.has(i.genre)) {
        const nom = i.genre === 'vue' || i.genre === 'poursuite' ? 'la caméra' : i.genre === 'soleil' ? 'le soleil' : i.genre === 'ambiante' ? 'la lumière ambiante' : `le ${i.genre}`;
        hote.erreur(`${nom} règle toute la scène 3d et ne se place pas dans une zone : écrivez cette ligne au premier niveau de la scène 3d.`, i.ligne);
      }
    });
    if (!aUneForme) {
      hote.avertissement(`la zone « ${forme.nomZone ?? ''} » ne contient aucune forme.`, forme.ligne);
    }
    return;
  }

  if (forme.genre === 'repere') {
    hote.erreur(`un repère se pose dans un fichier .hscene (préparé dans l’éditeur de scène, puis posé par decor "village.hscene") : il se lit ensuite par repere "${forme.nomRepere ?? 'depart'}" dans "village.hscene".`, forme.ligne);
    return;
  }

  if (forme.genre === 'morceau' && forme.toujours) {
    if (forme.fichier !== undefined && !EXTENSION_HSCENE.test(forme.fichier)) {
      hote.erreur(`« ${forme.fichier} » n’est pas un décor : un décor est un fichier .hscene, préparé dans l’éditeur de scène (ex. decor "village.hscene").`, forme.ligne);
    }
    // Le décor est converti à la compilation : sa place est faite de nombres écrits.
    for (const e of [forme.x, forme.y, forme.z]) {
      if (e && e.type !== 'Nombre') {
        hote.erreur('la place d’un décor est faite de nombres écrits (le décor est posé à la compilation) : decor "village.hscene" a 100, 0, -50', forme.ligne);
        break;
      }
    }
    return;
  }

  if (forme.genre === 'morceau') {
    if (forme.fichier !== undefined && !EXTENSION_HSCENE.test(forme.fichier)) {
      hote.erreur(`« ${forme.fichier} » n’est pas un morceau de scène : un morceau est un fichier .hscene (ex. morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres).`, forme.ligne);
    }
    if (!forme.nomZone || forme.nomZone.trim() === '') {
      hote.erreur('un morceau porte un nom de fichier .hscene non vide : morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres', forme.ligne);
    }
  }
}
