/**
 * Les commandes lancées sous Windows par le débogueur (« npm.cmd », « humalis.cmd ») : elles passent par
 * l'interpréteur de commandes, dont les règles sont écrites ici, sans dépendre de VS Code (les essais les rejouent).
 */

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
