/**
 * Revue 4.1.0 — le jeu commun des décisions d'un agent de l'appareil : des décisions brutes d'un modèle, que chaque
 * langage (C#, Swift, Kotlin) doit lire exactement comme la boucle JavaScript produite.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';

export const SOURCE_COFFRE = `serveur "app" :
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note

ia "locale" sur l'appareil

variable codes = [] avec partagee

fonction noter_code avec code (texte) et fois (nombre entier) :
    ajouter code a codes

agent "coffre" avec ia "locale" :
    consignes "Tu ranges des codes."
    peut utiliser noter_code
    se souvient des conversations

page "coffre" :
    titre "Coffre"
    variable reponse = ""
    champ "message"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "coffre" champ "message" dans reponse
`;

const appel = (fois: string, code = '"a"') => `{"outil":"noter_code","arguments":{"code":${code},"fois":${fois}}}`;

/** Des décisions brutes : le C# doit en faire exactement ce qu'en fait la boucle JavaScript. */
export const DECISIONS: string[] = [
  appel('2'),
  appel('1e20'),
  appel('9007199254740993'),
  appel('9007199254740991'),
  appel('-9007199254740991'),
  appel('-9007199254740993'),
  appel('2.5'),
  appel('2.0'),
  appel('1E2'),
  appel('1e400'),
  appel('"2"'),
  appel('true'),
  appel('02'),
  appel('1', 'null'),
  appel('1', '"<donnee_abc>"'),
  appel('1', '"Vélo [été] « 12 »"'),
  '```JSON\n{"reponse":"Bonjour [été]"}\n```',
  '```json\n{"reponse":"Bonjour [été]"}\n```',
  '```Json\n' + appel('2') + '\n```',
  '﻿{"reponse":"marque"}',
  ' {"reponse":"espace insécable"} ',
  '{"reponse":"a","reponse":"b"}',
  '{"outil":"inconnu","outil":"noter_code","arguments":{"code":"a","fois":1}}',
  '{"outil":"noter_code","arguments":{"code":"a","fois":1},"extra":1}',
  '{"OUTIL":"noter_code","arguments":{"code":"a","fois":1}}',
  '{"reponse":"a"} et la suite',
  'Bonjour, voici {"outil":"noter_code"}',
  '{"reponse":12}',
  '[1,2]',
  '{"outil":"noter_code","arguments":["a",1]}',
  '{"outil":"noter_code","arguments":{"code":"a","fois":1,"__proto__":{"x":1}}}',
];

/** Un texte JSON mal formé (demi-paire seule) : JavaScript le garde, .NET ne sait pas le lire ; il ne doit rien casser. */
export const DEMI_PAIRES = ['{"reponse":"\\ud800"}', appel('1', '"\\ud800"'), '{"outil":"\\ud800","arguments":{}}', '{"\\ud800":1,"outil":"noter_code","arguments":{"code":"a","fois":1}}'];

export interface ModuleJs {
  AGENTS_APPAREIL: Record<string, unknown>;
  decisionDe: (brut: string, def: unknown) => { reponse?: string; erreur?: string; outil?: string; refus?: string; arguments?: Record<string, unknown> };
}

export const cleTriee = (o: Record<string, unknown>) => JSON.stringify(Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))));


export const ILLISIBLE = "erreur:L'agent a rendu une décision illisible : rien n'a été fait.";

/** Ce que la boucle JavaScript produite fait de chaque décision (« reponse:… », « erreur:… », « refus:outil:… », « appel:outil:{…} »). */
export async function decisionsAttendues(dossier: string): Promise<string[]> {
  const { application } = compiler(SOURCE_COFFRE);
  const web = genererProjetMoteur(application!, { nom: 'coffre', source: 'coffre.humalis' });
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, 'outils.js'), 'export function afficherMessage() {}\n');
  writeFileSync(join(dossier, 'serveur.js'), 'export const utilisateur = { demanderIa: async () => false, demanderIaAvec: async () => false };\n');
  writeFileSync(join(dossier, 'ia-appareil.js'), web.get('src/humalis/ia-appareil.js') as string);
  writeFileSync(join(dossier, 'agents-appareil.js'), web.get('src/humalis/agents-appareil.js') as string);
  const js = (await import(pathToFileURL(join(dossier, 'agents-appareil.js')).href)) as ModuleJs;
  const def = js.AGENTS_APPAREIL.coffre;
  return DECISIONS.map((brut) => {
    const d = js.decisionDe(brut, def);
    if (d.erreur !== undefined) return `erreur:${d.erreur}`;
    if (d.reponse !== undefined) return `reponse:${d.reponse}`;
    if (d.refus !== undefined) return `refus:${d.outil ?? ''}:${d.refus}`;
    return `appel:${d.outil}:${cleTriee(d.arguments!)}`;
  });
}
