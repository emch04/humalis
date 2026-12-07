/**
 * Une simulation des règles de l'interpréteur de commandes de Windows (cmd.exe), pour l'essai Z11-3, sur un Mac.
 *
 * Elle suit le chemin d'une commande du débogueur VS Code sous Windows :
 *   1. `cmd.exe /d /v:off /s /c "<ligne>"` : `/s` retire le premier et le dernier guillemet ;
 *   2. phase 1, les pourcentages (contexte « ligne de commande ») : `%NOM%` défini est remplacé, même entre
 *      guillemets ; `%NOM:~début,longueur%` prend un morceau ; un nom inconnu laisse le `%` et l'analyse reprend au
 *      caractère suivant (la lecture la plus défavorable : la fermeture peut ouvrir un autre nom) ;
 *   3. phase 2 : les guillemets basculent l'état « entre guillemets » ; dehors, `^` rend littéral le caractère suivant
 *      et `&`, `|`, `<`, `>` séparent ou redirigent (ce que l'essai appelle une commande injectée) ;
 *   4. le « .cmd » (gabarit de npm, cmd-shim) reçoit le reste de la ligne dans `%*`, sans nouveau développement des
 *      pourcentages, et sa ligne `"node" "…\cli.js" %*` repasse par la phase 2 ;
 *   5. node.exe découpe sa ligne de commande selon les règles des programmes Windows (CommandLineToArgvW) :
 *      2n barres obliques inverses + `"` → n barres et bascule ; 2n+1 → n barres et un `"` ; `""` entre guillemets → `"`.
 *
 * Ce n'est qu'un modèle : la séance Windows (LISEZMOI-SEANCE.txt, partie 3) rejoue les mêmes noms dans le vrai cmd.exe.
 */

export interface Environnement { [nom: string]: string }

/** L'argument de `/c`, tel que cmd.exe le lit après `/s`. */
export function apresS(argumentC: string): string {
  const premier = argumentC.indexOf('"');
  const dernier = argumentC.lastIndexOf('"');
  if (premier < 0 || dernier <= premier) return argumentC;
  return argumentC.slice(0, premier) + argumentC.slice(premier + 1, dernier) + argumentC.slice(dernier + 1);
}

function variable(nom: string, env: Environnement): string | undefined {
  const morceau = /^([^:]+):~(-?\d*),?(-?\d*)$/.exec(nom);
  const base = morceau ? morceau[1]! : nom;
  const cle = Object.keys(env).find((k) => k.toLowerCase() === base.toLowerCase());
  if (cle === undefined) return undefined;
  const valeur = env[cle]!;
  if (!morceau) return valeur;
  let debut = morceau[2] === '' ? 0 : Number(morceau[2]);
  if (debut < 0) debut = Math.max(0, valeur.length + debut);
  const longueurTexte = morceau[3];
  if (!nom.includes(',')) return valeur.slice(debut);
  let longueur = longueurTexte === '' ? 0 : Number(longueurTexte);
  if (longueur < 0) return valeur.slice(debut, Math.max(debut, valeur.length + longueur));
  return valeur.slice(debut, debut + longueur);
}

/** Phase 1, contexte « ligne de commande ». */
export function pourcentages(ligne: string, env: Environnement): string {
  let sortie = '';
  let i = 0;
  while (i < ligne.length) {
    const c = ligne[i]!;
    if (c !== '%') { sortie += c; i++; continue; }
    const fin = ligne.indexOf('%', i + 1);
    if (fin < 0) { sortie += ligne.slice(i); break; }
    const nom = ligne.slice(i + 1, fin);
    const valeur = nom === '' ? undefined : variable(nom, env);
    if (valeur === undefined) { sortie += '%'; i++; continue; }
    sortie += valeur;
    i = fin + 1;
  }
  return sortie;
}

export interface Analyse { /** Le texte après la phase 2 (`^` retirés, guillemets gardés). */ texte: string; /** Opérateurs hors guillemets. */ operateurs: string[] }

/** Phase 2 : guillemets, `^` et opérateurs. */
export function phase2(ligne: string): Analyse {
  let texte = '';
  const operateurs: string[] = [];
  let entre = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i]!;
    if (c === '"') { entre = !entre; texte += c; continue; }
    if (!entre && c === '^') { if (i + 1 < ligne.length) texte += ligne[++i]!; continue; }
    if (!entre && '&|<>'.includes(c)) operateurs.push(c);
    texte += c;
  }
  return { texte, operateurs };
}

/** Le premier mot (le programme) et le reste, découpés comme cmd.exe : au premier blanc hors guillemets. */
export function programmeEtReste(texte: string): { programme: string; reste: string } {
  let entre = false;
  let i = 0;
  while (i < texte.length && texte[i] === ' ') i++;
  const debut = i;
  for (; i < texte.length; i++) {
    const c = texte[i]!;
    if (c === '"') entre = !entre;
    else if (!entre && (c === ' ' || c === '\t')) break;
  }
  return { programme: texte.slice(debut, i).replace(/"/g, ''), reste: texte.slice(i).replace(/^[ \t]/, '') };
}

/** CommandLineToArgvW (règles de 2008, celles de node.exe). */
export function argv(ligne: string): string[] {
  const args: string[] = [];
  let courant = '';
  let dedans = false;
  let commence = false;
  for (let i = 0; i < ligne.length; ) {
    const c = ligne[i]!;
    if (!dedans && (c === ' ' || c === '\t')) {
      if (commence) { args.push(courant); courant = ''; commence = false; }
      i++;
      continue;
    }
    commence = true;
    if (c === '\\') {
      let n = 0;
      while (ligne[i] === '\\') { n++; i++; }
      if (ligne[i] === '"') {
        courant += '\\'.repeat(Math.floor(n / 2));
        if (n % 2 === 1) { courant += '"'; i++; }
      } else courant += '\\'.repeat(n);
      continue;
    }
    if (c === '"') {
      if (dedans && ligne[i + 1] === '"') { courant += '"'; i += 2; continue; }
      dedans = !dedans;
      i++;
      continue;
    }
    courant += c;
    i++;
  }
  if (commence) args.push(courant);
  return args;
}

export interface Parcours {
  /** Le programme que cmd.exe lance (le .cmd). */
  programme: string;
  /** Les opérateurs hors guillemets vus par cmd.exe, puis par le .cmd. */
  injections: string[];
  /** Ce que reçoit le compilateur (process.argv.slice(2) de cli.js). */
  arguments: string[];
}

/**
 * Le chemin complet d'une commande : `cmd.exe` puis le « .cmd » de npm (`"node" "…\cli.js" %*`) puis node.exe.
 * `argsCmd` : les arguments donnés à cmd.exe (après son nom), comme `commandeCmd` les rend.
 */
export function parcourir(argsCmd: string[], env: Environnement): Parcours {
  const c = argsCmd.indexOf('/c');
  const s = argsCmd.slice(0, c).includes('/s');
  // Node, avec windowsVerbatimArguments, colle les arguments sans rien ajouter : cmd.exe lit le reste après /c.
  const argumentC = argsCmd.slice(c + 1).join(' ');
  const ligne = s ? apresS(argumentC) : argumentC;
  const dynamiques: Environnement = { CMDCMDLINE: `C:\\Windows\\system32\\cmd.exe ${argsCmd.join(' ')}`, CD: 'C:\\Projets' };
  const premiere = phase2(pourcentages(ligne, { ...dynamiques, ...env }));
  const { programme, reste } = programmeEtReste(premiere.texte);
  // Le .cmd : %* reçoit « reste » tel quel ; la ligne repasse par la phase 2, pas par la phase 1.
  const ligneLot = `"C:\\Program Files\\nodejs\\node.exe"  "C:\\Projets\\node_modules\\humalis\\dist\\cli.js" ${reste}`;
  const seconde = phase2(ligneLot);
  const tous = argv(seconde.texte);
  return { programme, injections: [...premiere.operateurs, ...seconde.operateurs], arguments: tous.slice(2) };
}
