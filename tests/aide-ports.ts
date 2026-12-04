import type { ChildProcess } from 'node:child_process';
import { createServer, type AddressInfo, type Server } from 'node:net';

/**
 * Les ports des serveurs lancés par les essais. Ils étaient calculés à partir du numéro du processus
 * (« 7300 + pid % 90 ») : deux fichiers d'essai, ou la même suite lancée depuis deux copies du dépôt, tombaient
 * parfois sur le même port. Le second serveur ne démarrait pas, et son script parlait sans le savoir au serveur
 * de l'autre (essais instables sous la charge de la suite complète, 3 déc. 2026). Ici, le système choisit des
 * ports libres, et chaque script attend la ligne « prêt » de SON serveur : un port pris fait échouer tout de suite.
 *
 * Ce fichier est lu par vitest et, tel quel, par les scripts .mjs lancés avec node (types effacés à la volée) :
 * il n'utilise que des types qui s'effacent.
 */

/** « nombre » ports libres et différents, choisis par le système (ils restent ouverts ensemble le temps du choix). */
export async function portsLibres(nombre: number): Promise<number[]> {
  const serveurs = await Promise.all(
    Array.from({ length: nombre }, () => new Promise<Server>((ok, echec) => {
      const serveur = createServer();
      serveur.once('error', echec);
      serveur.listen(0, '127.0.0.1', () => ok(serveur));
    })),
  );
  const ports = serveurs.map((serveur) => (serveur.address() as AddressInfo).port);
  await Promise.all(serveurs.map((serveur) => new Promise((ok) => serveur.close(ok))));
  return ports;
}

/** Un port libre, choisi par le système. */
export async function portLibre(): Promise<number> {
  return (await portsLibres(1))[0]!;
}

/**
 * Attend que ce processus écrive « prêt » (la ligne d'un serveur produit, ou du relais « entree », une fois à
 * l'écoute). S'il s'arrête avant (port déjà pris, panne au démarrage), la promesse échoue aussitôt avec son journal :
 * un essai ne parle jamais au serveur d'un autre.
 */
export function attendrePret(enfant: ChildProcess, nom: string, delaiMs = 120_000): Promise<void> {
  return new Promise<void>((ok, echec) => {
    let journal = '';
    let fini = false;
    const finir = (erreur?: Error) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      enfant.stdout?.off('data', lire);
      enfant.stderr?.off('data', lire);
      enfant.off('exit', arret);
      if (erreur) echec(erreur);
      else ok();
    };
    const lire = (morceau: Buffer | string) => {
      journal += String(morceau);
      if (/\bprêt\b/.test(journal)) finir();
    };
    const arret = (code: number | null, signal: string | null) => finir(new Error(`${nom} s'est arrêté avant d'être prêt (${signal ?? code}) :\n${journal.slice(-3000)}`));
    const minuteur = setTimeout(() => finir(new Error(`${nom} n'est pas prêt après ${delaiMs / 1000} s :\n${journal.slice(-3000)}`)), delaiMs);
    enfant.stdout?.on('data', lire);
    enfant.stderr?.on('data', lire);
    enfant.once('exit', arret);
  });
}
