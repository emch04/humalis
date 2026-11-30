/**
 * « humalis essayer » : la ligne de commande interactive (REPL). On tape une ligne Humalis, on voit le résultat ; les
 * variables, les fonctions et les types restent d'une entrée à l'autre.
 *
 * Chaque entrée est ajoutée au programme déjà écrit, qui est vérifié en entier (les types et les erreurs sont ceux
 * d'un vrai fichier), puis relancé : seule la sortie nouvelle s'affiche. Comme tout est relancé, ce qui agit hors du
 * programme (écrire un fichier, lancer une commande, envoyer une requête, quitter) est refusé ici : on l'essaie dans
 * un fichier, avec « humalis lancer ». Une valeur seule (« 2 + 3 ») s'affiche.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { compiler } from '../compilateur.js';
import { genererProgramme, verifierPourLeProgramme } from '../cibles/programme/projet.js';
import { sousActions } from '../ri/actions.js';
import type { Action } from '../ri/types.js';

/** Ce qui ne se relance pas sans dommage : refusé dans « humalis essayer ». */
const AGISSENT_DEHORS = new Set<Action['type']>(['systeme', 'requete', 'quitter', 'attente', 'enMemeTemps', 'reseau']);

interface Session {
  /** Les fonctions, les types et les constantes : en haut du programme. */
  definitions: string[];
  /** Les lignes du programme, dans l'ordre. */
  corps: string[];
  /** Ce que le programme a déjà affiché : seule la suite est montrée. */
  sortie: string;
}

const decaler = (bloc: string) => bloc.split('\n').map((l) => `    ${l}`).join('\n');

function source(session: Session): string {
  return `${session.definitions.join('\n\n')}${session.definitions.length ? '\n\n' : ''}programme :\n${session.corps.length ? session.corps.map(decaler).join('\n') : '    variable humalis_essai = 0'}\n`;
}

/** Ce qui sort de cette entrée : la nouvelle sortie, ou les erreurs (la session ne change pas). */
export function evaluer(session: Session, entree: string): { sortie: string; erreur?: string } {
  const texte = entree.replace(/\s+$/, '');
  if (!texte.trim()) return { sortie: '' };
  const definition = /^(interne\s+)?(fonction|type|constante)\b/.test(texte.trim());
  const essais = definition ? [{ ...session, definitions: [...session.definitions, texte] }] : [{ ...session, corps: [...session.corps, texte] }, { ...session, corps: [...session.corps, `afficher ${texte.trim()}`] }];
  let premiereErreur: string | undefined;
  for (const essai of essais) {
    const resultat = compiler(source(essai));
    const erreurs = resultat.diagnostics.filter((d) => d.gravite === 'erreur');
    if (erreurs.length || !resultat.application) {
      premiereErreur ??= erreurs.map((d) => d.message).join('\n');
      continue;
    }
    const refus = verifierPourLeProgramme(resultat.application);
    if (refus.length) {
      premiereErreur ??= refus.map((d) => d.message).join('\n');
      continue;
    }
    const agit = (actions: Action[]): boolean => actions.some((a) => AGISSENT_DEHORS.has(a.type) || (a.type === 'fichier' && a.operation !== 'lire') || sousActions(a).some(agit));
    if (agit(resultat.application.programme?.corps ?? []) || resultat.application.fonctions.some((f) => agit(f.corps))) {
      return { sortie: '', erreur: "« humalis essayer » relance chaque ligne : ce qui agit hors du programme (écrire un fichier, lancer une commande, envoyer une requête, attendre, quitter) s'essaie dans un fichier, avec « humalis lancer »." };
    }
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-essayer-'));
    try {
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(resultat.application, { nom: 'essai', source: 'essai.humalis' }).get('programme.mjs')!);
      const fini = spawnSync(process.execPath, [join(dossier, 'programme.mjs')], { encoding: 'utf8', cwd: process.cwd() });
      if (fini.status !== 0) return { sortie: fini.stdout.startsWith(session.sortie) ? fini.stdout.slice(session.sortie.length) : '', erreur: (fini.stderr || 'Le programme s\'est arrêté.').trim() };
      const nouvelle = fini.stdout.startsWith(session.sortie) ? fini.stdout.slice(session.sortie.length) : fini.stdout;
      Object.assign(session, essai, { sortie: fini.stdout });
      return { sortie: nouvelle };
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }
  return { sortie: '', erreur: premiereErreur };
}

export function nouvelleSession(): Session {
  return { definitions: [], corps: [], sortie: '' };
}

/** La boucle interactive : une ligne, ou un bloc (une ligne qui finit par « : », puis ses lignes décalées, puis une ligne vide). */
export async function essayer(): Promise<number> {
  const session = nouvelleSession();
  const lecteur = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  console.log('Humalis — tapez une ligne (« 2 + 3 », « variable x = 4 », « afficher x * 2 »). Un bloc finit par une ligne vide. « quitter » pour sortir.');
  let bloc: string[] = [];
  lecteur.setPrompt('humalis> ');
  lecteur.prompt();
  for await (const ligne of lecteur) {
    if (!bloc.length && ['quitter', 'sortir', '.exit'].includes(ligne.trim())) break;
    if (bloc.length || ligne.trimEnd().endsWith(':')) {
      if (ligne.trim() === '' && bloc.length) {
        afficher(evaluer(session, bloc.join('\n')));
        bloc = [];
        lecteur.setPrompt('humalis> ');
      } else {
        bloc.push(ligne);
        lecteur.setPrompt('...> ');
      }
    } else {
      afficher(evaluer(session, ligne));
    }
    lecteur.prompt();
  }
  if (bloc.length) afficher(evaluer(session, bloc.join('\n')));
  lecteur.close();
  return 0;
}

function afficher(resultat: { sortie: string; erreur?: string }): void {
  if (resultat.sortie) process.stdout.write(resultat.sortie);
  if (resultat.erreur) console.error(resultat.erreur);
}
