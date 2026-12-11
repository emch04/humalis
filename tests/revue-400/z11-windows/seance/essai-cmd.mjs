// Revue 4.0.0, zone 11, partie 3 : pourCmd dans le vrai cmd.exe (Windows, Node 24).
//   node essai-cmd.mjs
// Pour chaque nom de dossier piégé, crée dans %TEMP%\z11-cmd un faux projet dont node_modules\.bin\humalis.cmd a la
// forme de ceux de npm (cmd-shim) et appelle un faux compilateur qui écrit les arguments reçus. Lance ce .cmd comme
// le débogueur VS Code : avec la commande d'avant la revue (shell: true, ancienne pourCmd), puis avec celle d'après
// (commande-windows.mjs, copie de editeur/vscode/src/commande-windows.ts : node et cli.js, sans le .cmd de npm). Compare les arguments reçus à ceux
// envoyés, et cherche le dossier qu'une commande injectée (« mkdir z11-piege-… ») aurait créé.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { commandeCmd, compilateurDuProjet } from './commande-windows.mjs';

const racine = join(process.env.TEMP ?? 'C:\\Windows\\Temp', 'z11-cmd');
const NOMS = [
  'Jean Dupont',
  'a & mkdir z11-piege-esperluette',
  '%USERPROFILE%',
  '50% de 100%',
  'x%CMDCMDLINE%y & mkdir z11-piege-cmdcmdline',
  '%Z11IMPAIR% & mkdir z11-piege-impair',
  'a^&b ^^ c',
  '(essai) & mkdir z11-piege-parenthese',
  'Bonjour!',
  'été, hiver; printemps=ok',
  'sortie finie par une barre',
];

const ancienPourCmd = (m) => (/^[\w\-.:\\/=@]+$/.test(m) ? m : `"${m.replace(/"/g, '""')}"`);
const avant = (commande, args, options) => spawn([commande, ...args].map(ancienPourCmd).join(' '), [], { ...options, shell: true, windowsVerbatimArguments: true });
// Après : comme lancerProcessus et commandeHumalis de l'extension (node.exe et cli.js du projet, sans cmd.exe).
const apres = (commande, args, options) => {
  const direct = compilateurDuProjet(options.cwd);
  if (direct) return spawn(direct[0], [...direct[1], ...args], options);
  return spawn(...commandeCmd(commande, args), { ...options, windowsVerbatimArguments: true });
};

// Le .cmd de npm (cmd-shim), réduit à ce qui compte : node, le script, puis %*.
const SHIM = '@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\nSET "_prog=node"\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\..\\humalis\\dist\\cli.js" %*\r\n';
const CLI = "require('node:fs').writeFileSync(process.env.Z11_SORTIE, JSON.stringify(process.argv.slice(2)));\n";

function lancer(facon, commande, args, cwd, sortie) {
  return new Promise((ok) => {
    // Un PATH qui finit par un guillemet ouvert : un nombre impair de guillemets, comme après certains installateurs.
    const env = { ...process.env, Z11_SORTIE: sortie, Z11IMPAIR: 'C:\\outil"' };
    const p = facon(commande, args, { cwd, env });
    let texte = '';
    p.stdout?.on('data', (d) => { texte += d; });
    p.stderr?.on('data', (d) => { texte += d; });
    p.on('close', () => ok(texte));
    p.on('error', (e) => ok(String(e)));
  });
}

rmSync(racine, { recursive: true, force: true });
mkdirSync(racine, { recursive: true });
const bilan = { avant: { justes: 0, faux: 0, injections: 0 }, apres: { justes: 0, faux: 0, injections: 0 } };
const lignes = [];
let n = 0;
for (const nom of NOMS) {
  for (const [version, facon] of [['avant', avant], ['apres', apres]]) {
    n++;
    const projet = join(racine, `${String(n).padStart(2, '0')}-${version}`, nom);
    const bin = join(projet, 'node_modules', '.bin');
    try {
      mkdirSync(bin, { recursive: true });
    } catch (e) {
      lignes.push(`${version.padEnd(5)} NOM REFUSE PAR WINDOWS  dossier « ${nom} » (${e.code})`);
      continue;
    }
    mkdirSync(join(projet, 'node_modules', 'humalis', 'dist'), { recursive: true });
    writeFileSync(join(bin, 'humalis.cmd'), SHIM);
    writeFileSync(join(projet, 'node_modules', 'humalis', 'dist', 'cli.js'), CLI);
    writeFileSync(join(projet, 'node_modules', 'humalis', 'package.json'), JSON.stringify({ name: 'humalis', bin: { humalis: 'dist/cli.js' } }));
    const sortie = join(racine, `resultat-${n}.json`);
    // Une sortie finie par « \ » : avant la revue, elle avalait l'argument suivant.
    const barre = nom === 'sortie finie par une barre';
    const args = ['compile', join(projet, 'app.humalis'), '--sortie', join(projet, '.humalis', 'web') + (barre ? '\\' : ''), '--cible', 'web'];
    const texte = await lancer(facon, join(bin, 'humalis.cmd'), args, projet, sortie);
    const recus = existsSync(sortie) ? JSON.parse(readFileSync(sortie, 'utf8')) : null;
    const juste = JSON.stringify(recus) === JSON.stringify(args);
    const pieges = ['esperluette', 'cmdcmdline', 'impair', 'parenthese'].filter((p) => existsSync(join(projet, `z11-piege-${p}`)) || existsSync(join(projet, '..', `z11-piege-${p}`)));
    bilan[version][juste ? 'justes' : 'faux']++;
    if (pieges.length) bilan[version].injections++;
    lignes.push(`${version.padEnd(5)} ${juste ? 'JUSTE' : 'FAUX '} ${pieges.length ? 'INJECTION(' + pieges.join(',') + ')' : 'sans injection'}  dossier « ${nom} »`);
    if (!juste) lignes.push(`        reçu : ${recus ? JSON.stringify(recus) : '(rien : le .cmd n\'a pas été lancé) ' + texte.trim().slice(0, 200)}`);
  }
}
console.log(lignes.join('\n'));
console.log('');
console.log(`AVANT : ${bilan.avant.justes} justes, ${bilan.avant.faux} faux, ${bilan.avant.injections} commandes injectées`);
console.log(`APRES : ${bilan.apres.justes} justes, ${bilan.apres.faux} faux, ${bilan.apres.injections} commandes injectées`);
const reussi = bilan.apres.faux === 0 && bilan.apres.injections === 0;
console.log(reussi ? 'RESULTAT : APRES JUSTE PARTOUT, SANS INJECTION' : 'RESULTAT : ECHEC APRES (voir les lignes ci-dessus)');
writeFileSync(join(racine, 'bilan.txt'), lignes.join('\r\n') + '\r\n' + JSON.stringify(bilan) + '\r\n');
process.exitCode = reussi ? 0 : 1;
