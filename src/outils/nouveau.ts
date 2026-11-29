import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function creerProjet(racine: string, nom: string): string {
  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9_-]*$/u.test(nom)) throw new Error('Le nom doit commencer par une lettre et contenir seulement des lettres, chiffres, _ ou -.');
  const dossier = join(racine, nom);
  if (existsSync(dossier)) throw new Error(`Le dossier « ${dossier} » existe déjà.`);
  mkdirSync(join(dossier, 'tests'), { recursive: true });
  const fichiers = new Map([
    ['humalis.projet.json', JSON.stringify({ principal: `${nom}.humalis` }, null, 2) + '\n'],
    [`${nom}.humalis`, 'utiliser style "./theme.css"\n\npage "accueil" :\n    titre "Bienvenue"\n    texte "Mon premier site Humalis"\n    bouton "Dire bonjour"\n    quand l\'utilisateur clique sur "Dire bonjour" :\n        afficher "Bonjour !"\n'],
    ['theme.css', 'h1 { color: #174274; }\nbutton { border-radius: 0.5rem; }\n'],
    ['tests/accueil.test.humalis', 'test "la page d\'accueil présente le site" de page "accueil" :\n    verifier que texte "Bienvenue" est visible\n    verifier que texte "Mon premier site Humalis" est visible\n    verifier que page est "accueil"\n\ntest "le bouton dit bonjour" de page "accueil" :\n    cliquer sur "Dire bonjour"\n    verifier que texte "Bonjour !" est visible\n'],
    ['LISEZMOI.md', `# ${nom}\n\nExécutez \`humalis developper ${nom}.humalis\`, puis installez les dépendances dans .humalis/web avec \`npm install\` et relancez.\n\nFormatez avec \`humalis formater ${nom}.humalis\`. Lancez les tests avec \`humalis tester\`.\n`],
    ['.gitignore', '.humalis/\nnode_modules/\n'],
  ]);
  for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
  return dossier;
}

/**
 * « humalis paquet nouveau dates-fr » : paquets/dates-fr/ à côté du projet, avec son point d'entrée (paquet.humalis),
 * un package.json pour le publier sur npm, et son mode d'emploi. Un projet s'en sert avec « utiliser paquet ».
 */
export function creerPaquet(racine: string, nom: string): string {
  if (!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(nom)) throw new Error('Le nom d\'un paquet est en minuscules, chiffres et tirets (« dates-fr »), comme sur npm.');
  const dossier = join(racine, 'paquets', nom);
  if (existsSync(dossier)) throw new Error(`Le dossier « ${dossier} » existe déjà.`);
  mkdirSync(dossier, { recursive: true });
  const fichiers = new Map([
    ['paquet.humalis', `paquet "${nom}" version "1.0.0"\n\n# Les fonctions et les types écrits ici servent dans chaque projet qui écrit : utiliser paquet "${nom}"\n\nfonction double avec n (nombre) rend nombre :\n    rendre n * 2\n\ntest "double" :\n    verifier que double(2) vaut 4\n`],
    ['package.json', JSON.stringify({ name: nom, version: '1.0.0', description: `Un paquet Humalis : utiliser paquet "${nom}".`, keywords: ['humalis', 'humalis-paquet'], files: ['*.humalis', 'LISEZMOI.md'] }, null, 2) + '\n'],
    ['LISEZMOI.md', `# ${nom}\n\nUn paquet Humalis. Dans un projet :\n\n\`\`\`humalis\nutiliser paquet "${nom}"\n\`\`\`\n\nHumalis le cherche dans \`paquets/${nom}/\` à côté du projet, puis dans \`node_modules/${nom}/\` (après \`npm install ${nom}\`).\nLa version est écrite deux fois, dans \`paquet.humalis\` et dans \`package.json\` : changez les deux ensemble.\n`],
  ]);
  for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
  return dossier;
}
