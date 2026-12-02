import * as fs from 'node:fs';
import * as zlib from 'node:zlib';
import { creerAccesArchiveNode } from './archives-acces.js';
import {
  LIMITES_ZIP, lireDonneesZip, lireRepertoireZip, nomZip, refusZip, verifierDonneesZip,
} from './archives-lecture.js';

const { lireArchiveHumalis, lireFichierArchiveHumalis } = creerAccesArchiveNode(
  lireRepertoireZip, lireDonneesZip, verifierDonneesZip, nomZip, refusZip, LIMITES_ZIP, fs, zlib,
);

/** La machine en ligne de commande dispose du même lecteur ZIP que les programmes produits. */
export function lireArchiveNode(archive: unknown, ligne: number, membre?: unknown, binaire?: boolean): unknown {
  if (arguments.length < 3) return lireArchiveHumalis(archive, ligne);
  return lireFichierArchiveHumalis(membre, archive, binaire === true, ligne);
}
