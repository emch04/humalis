/**
 * Revue 4.0.0, zone 11 : prépare l'image de disque de la séance Windows (programmes publiés, fausses DLL à
 * construire, adresses piégées, essais pas à pas). Rien ne s'y lance : tout se fait dans la machine virtuelle.
 *
 *   npm run build
 *   npx tsx tests/revue-400/z11-windows/preparer-seance.ts <dossier de travail> <image.iso> --avant <source d'avant>
 *
 * <source d'avant> : un dossier qui contient le `src/` du compilateur d'avant la zone 11 (par exemple
 * `git archive <commit> src | tar -x -C <dossier>`), pour publier les programmes « avant » qui prouvent que chaque
 * essai attrape le défaut. Variables : HUMALIS_DOTNET (le programme dotnet), NUGET_PACKAGES, DOTNET_CLI_HOME.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { SYSTEME_CS } from '../../../src/cibles/windows/bibliotheque/systeme.js';
import { ADRESSES_PIEGEES } from './adresses-piegees.js';

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = resolve(ICI, '..', '..', '..');
const SEANCE = join(ICI, 'seance');

const [travailArg, imageArg] = process.argv.slice(2).filter((a, i, t) => !a.startsWith('--') && t[i - 1] !== '--avant');
const avantArg = process.argv[process.argv.indexOf('--avant') + 1];
if (!travailArg || !imageArg || !process.argv.includes('--avant') || !avantArg) {
  console.error('Usage : preparer-seance.ts <dossier de travail> <image.iso> --avant <source du compilateur d\'avant>');
  process.exit(2);
}
const travail = resolve(travailArg);
const image = resolve(imageArg);
const avant = resolve(avantArg);
const dotnet = process.env.HUMALIS_DOTNET ?? join(homedir(), '.dotnet', 'dotnet');
const environnement = { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1' };

const contenu = join(travail, 'image');
const sources = join(travail, 'sources');
rmSync(travail, { recursive: true, force: true });
mkdirSync(contenu, { recursive: true });
mkdirSync(sources, { recursive: true });

function etape(texte: string) {
  console.log(`— ${texte}`);
}

function executer(programme: string, args: string[], cwd: string) {
  const r = spawnSync(programme, args, { cwd, encoding: 'utf8', env: environnement, maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`${basename(programme)} ${args.join(' ')} : ${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

/** Les fins de ligne de Windows, pour les .cmd, les .txt et les .c lus dans la machine virtuelle. */
function versWindows(texte: string): string {
  return texte.replace(/\r?\n/g, '\r\n');
}

// ─── 1. Les programmes Humalis ───

/** Une chaîne JSON lisible par `lire json` dans un texte Humalis : les guillemets et accolades passent par \uXXXX. */
function chaineJson(texte: string): string {
  let sortie = '';
  for (const c of texte) {
    const code = c.codePointAt(0)!;
    if (c === '\\') sortie += '\\\\';
    else if (c === '"' || c === '{' || c === '}' || code < 0x20 || code > 0x7e) sortie += code > 0xffff ? c : `\\u${code.toString(16).padStart(4, '0')}`;
    else sortie += c;
  }
  return `"${sortie}"`;
}

function programmeLiens(): string {
  const json = `[${ADRESSES_PIEGEES.map((a) => chaineJson(a.adresse)).join(', ')}]`;
  const lignes = [
    '# Revue 4.0.0, zone 11, partie 2 : un lien par adresse piégée. Les adresses viennent d\'une donnée (lire json),',
    '# comme celles qu\'une application reçoit de son serveur.',
    'page "accueil" :',
    `    calcul adresses = lire json "${json.replace(/"/g, '\\"')}"`,
    ...ADRESSES_PIEGEES.map((_, i) => `    calcul a${i + 1} = element ${i + 1} de adresses`),
    '    titre "Z11 : adresses piégées"',
    '    texte "Cliquer sur chaque lien, dans l\'ordre. Le résultat attendu de chacun est dans adresses-piegees.txt."',
    ...ADRESSES_PIEGEES.map((a, i) => `    lien "${i + 1}. ${a.titre.replace(/"/g, '\\"')}" vers a${i + 1}`),
  ];
  return lignes.join('\n') + '\n';
}

const programmes = [
  { nom: 'Z11Dll', fichier: 'z11-dll', dossier: 'dll', source: readFileSync(join(ICI, 'z11-dll.humalis'), 'utf8'), architectures: ['arm64', 'x64'] },
  { nom: 'Z11Liens', fichier: 'z11-liens', dossier: 'liens', source: programmeLiens(), architectures: ['arm64'] },
];

const compilateurs = {
  apres: (fichier: string, sortie: string) => executer(process.execPath, [join(RACINE, 'dist', 'cli.js'), 'compile', fichier, '--cible', 'windows', '--sortie', sortie], travail),
  avant: (fichier: string, sortie: string) => executer('npx', ['tsx', join(avant, 'src', 'cli.ts'), 'compile', fichier, '--cible', 'windows', '--sortie', sortie], travail),
};

for (const p of programmes) {
  // Le nom du fichier fait l'identifiant de l'application (humalis.z11-dll), que les scripts emploient.
  const fichier = join(sources, `${p.fichier}.humalis`);
  writeFileSync(fichier, p.source);
  for (const version of ['avant', 'apres'] as const) {
    const projet = join(sources, `${p.nom}-${version}`);
    etape(`${p.nom} (${version}) : compilation`);
    compilateurs[version](fichier, projet);
    for (const arch of p.architectures) {
      etape(`${p.nom} (${version}) : publication win-${arch}`);
      const sortie = join(contenu, p.dossier, version, arch);
      executer(dotnet, ['publish', '-c', 'Release', '-r', `win-${arch}`, '-o', sortie, '-nologo', '-v', 'q'], projet);
      for (const f of readdirSync(sortie)) if (f.endsWith('.pdb')) rmSync(join(sortie, f));
      if (!readdirSync(sortie).includes(`${p.nom}.exe`)) throw new Error(`${p.nom}.exe manque dans ${sortie} : ${readdirSync(sortie).join(', ')}`);
      const app = readFileSync(join(sources, `${p.nom}-${version}`, 'App.cs'), 'utf8');
      if (!app.includes(`Configuration.Identifiant = "humalis.${p.fichier}"`)) throw new Error(`identifiant inattendu dans ${p.nom}-${version}/App.cs`);
    }
  }
}

// ─── 2. L'outil du coffre : la classe Coffre exacte du code produit ───

etape('Z11Coffre : la classe Coffre de Systeme.cs, publiée pour win-arm64 et win-x64');
const coffreProjet = join(sources, 'Z11Coffre');
mkdirSync(coffreProjet, { recursive: true });
const classeCoffre = SYSTEME_CS.slice(SYSTEME_CS.indexOf('/// <summary>Le coffre : chiffré par Windows'));
writeFileSync(join(coffreProjet, 'Coffre.cs'), `// Recopié tel quel de Systeme.cs (code produit par Humalis pour Windows).
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace Humalis;

${classeCoffre}`);
copyFileSync(join(SEANCE, 'coffre-programme.cs'), join(coffreProjet, 'Programme.cs'));
writeFileSync(join(coffreProjet, 'Z11Coffre.csproj'), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
    <SelfContained>true</SelfContained>
    <PublishSingleFile>true</PublishSingleFile>
    <InvariantGlobalization>true</InvariantGlobalization>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <NoWarn>CA1416</NoWarn>
  </PropertyGroup>
</Project>
`);
for (const arch of ['arm64', 'x64']) {
  const sortie = join(contenu, 'coffre', arch);
  executer(dotnet, ['publish', '-c', 'Release', '-r', `win-${arch}`, '-o', sortie, '-nologo', '-v', 'q'], coffreProjet);
  for (const f of readdirSync(sortie)) if (f.endsWith('.pdb')) rmSync(join(sortie, f));
}

// ─── 3. Les outils et les scripts ───

etape('scripts, fausses DLL à construire, essai de pourCmd');
const outils = join(contenu, 'outils');
mkdirSync(outils, { recursive: true });
for (const f of readdirSync(SEANCE)) {
  const texte = readFileSync(join(SEANCE, f), 'utf8');
  if (f === 'coffre-programme.cs') continue;
  const racineImage = /^\d-/.test(f) || f === 'LISEZMOI-SEANCE.txt';
  const dest = join(racineImage ? contenu : outils, f);
  writeFileSync(dest, /\.(cmd|txt|c)$/.test(f) ? versWindows(texte) : texte);
}
// pourCmd et commandeCmd tels que l'extension les emploie, en JavaScript pour le Node de la machine virtuelle.
const commande = readFileSync(join(RACINE, 'editeur', 'vscode', 'src', 'commande-windows.ts'), 'utf8');
writeFileSync(join(outils, 'commande-windows.mjs'), stripTypeScriptTypes(commande));

// Les adresses piégées, numérotées comme les liens de Z11Liens.exe.
const adresses = ADRESSES_PIEGEES.map((a, i) => {
  const visible = JSON.stringify(a.adresse).slice(1, -1);
  return `${String(i + 1).padStart(2)}. ${a.titre}\r\n    adresse : ${visible}\r\n    attendu : ${a.attendu === null ? 'REFUSEE (message rouge en francais, rien ne s\'ouvre)' : `ouverte, Windows recoit ${a.attendu}`}`;
});
writeFileSync(join(contenu, 'adresses-piegees.txt'), versWindows(`Revue 4.0.0, zone 11, partie 2 : les adresses piegees de Z11Liens.exe.\n\n`) + adresses.join('\r\n\r\n') + '\r\n');

// ─── 4. L'image ───

const taille = (d: string): number => readdirSync(d).reduce((t, f) => t + (statSync(join(d, f)).isDirectory() ? taille(join(d, f)) : statSync(join(d, f)).size), 0);
etape(`image : ${(taille(contenu) / 1e6).toFixed(0)} Mo`);
rmSync(image, { force: true });
execFileSync('hdiutil', ['makehybrid', '-iso', '-joliet', '-default-volume-name', 'Z11SEANCE', '-o', image, contenu], { stdio: 'inherit' });
console.log(`Image écrite : ${image}`);
