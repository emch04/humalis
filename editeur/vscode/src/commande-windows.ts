/**
 * Les commandes lancées sous Windows par le débogueur (« npm.cmd », « humalis.cmd ») : elles passent par
 * l'interpréteur de commandes, dont les règles sont écrites ici, sans dépendre de VS Code (les essais les rejouent).
 */
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

/**
 * Ce que lance Windows : l'interpréteur de commandes, comme `shell: true`, avec `/v:off` en plus (un « ! » dans un nom
 * de dossier reste du texte même si l'expansion retardée est activée dans le registre) ; `/s` retire les guillemets
 * extérieurs, la ligne garde ceux de pourCmd.
 */
export function commandeCmd(commande: string, args: string[]): [string, string[]] {
  const ligne = [commande, ...args].map(pourCmd).join(' ');
  return [process.env.ComSpec || 'cmd.exe', ['/d', '/v:off', '/s', '/c', `"${ligne}"`]];
}

/**
 * Un morceau de commande pour cmd.exe, puis pour le « .cmd » qui le reçoit (`%*`) et pour le programme au bout :
 * - entre guillemets dès qu'il contient autre chose que des caractères sûrs : `&`, `|`, `<`, `>`, `^`, `(`, `)`
 *   y restent du texte, et le guillemet est doublé ;
 * - chaque `%` devient `%%cd:~,%` : cmd.exe développe `%NOM%` même entre guillemets (un dossier nommé
 *   « %USERPROFILE% » changeait de chemin) ; `%cd:~,%` vaut toujours le texte vide et casse la paire ;
 * - les barres obliques inverses qui précèdent le guillemet final sont doublées : sinon « C:\dossier\ » se lisait
 *   « C:\dossier" » et avalait l'argument suivant (règles d'analyse de la ligne de commande des programmes Windows).
 * Un retour à la ligne ou un caractère nul couperait la commande : refusé.
 */
export function pourCmd(morceau: string): string {
  if (/[\0\r\n]/.test(morceau)) throw new Error(`Ce chemin contient un retour à la ligne : il ne peut pas être passé à la commande (${JSON.stringify(morceau)}).`);
  if (/^[\w\-.:\\/=@]+$/.test(morceau)) return morceau;
  const interieur = morceau.replace(/"/g, '""').replace(/%/g, '%%cd:~,%').replace(/(\\+)$/, '$1$1');
  return `"${interieur}"`;
}

/**
 * Le compilateur du projet, lancé sans interpréteur de commandes : `node.exe` (chemin complet) et le `cli.js` du
 * paquet `humalis` du projet. Le « humalis.cmd » que npm écrit dans `node_modules/.bin` commence par
 * `SET dp0=%~dp0`, sans guillemets : un dossier de projet nommé « a & calc » y lançait `calc` (essai de la séance
 * Windows, zone 11). Rend null s'il manque l'un des deux.
 */
export function compilateurDuProjet(dossierProjet: string, chemins: string | undefined = process.env.PATH ?? process.env.Path): [string, string[]] | null {
  const paquet = join(dossierProjet, 'node_modules', 'humalis', 'package.json');
  if (!existsSync(paquet)) return null;
  let bin: unknown;
  try {
    bin = (JSON.parse(readFileSync(paquet, 'utf8')) as { bin?: unknown }).bin;
  } catch {
    return null;
  }
  const relatif = typeof bin === 'string' ? bin : typeof bin === 'object' && bin !== null ? (bin as Record<string, unknown>).humalis : undefined;
  if (typeof relatif !== 'string' || isAbsolute(relatif) || relatif.split(/[\\/]/).includes('..')) return null;
  const cli = join(dossierProjet, 'node_modules', 'humalis', relatif);
  const node = nodeDuPath(chemins);
  return existsSync(cli) && node ? [node, [cli]] : null;
}

/**
 * `node.exe` cherché dans les dossiers absolus du PATH seulement : lancé par son nom, Windows (libuv) regarderait
 * d'abord le dossier courant, c'est-à-dire le projet.
 */
export function nodeDuPath(chemins: string | undefined, nom = 'node.exe'): string | null {
  for (const dossier of (chemins ?? '').split(';')) {
    const propre = dossier.trim().replace(/^"(.*)"$/, '$1');
    if (!propre || !isAbsolute(propre)) continue;
    const candidat = join(propre, nom);
    if (existsSync(candidat)) return candidat;
  }
  return null;
}
