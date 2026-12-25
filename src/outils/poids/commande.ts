/** « humalis peser » : ce que pèse une application construite, pourquoi, et ce qui a changé. Rien n'est envoyé nulle part. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ErreurPoids, lireApplication } from './lire.js';
import { enTexte, juger, lireBudget, lireRapport, lireTaille, peser, type RapportPoids } from './rapport.js';

const UTILISATION = 'Utilisation : humalis peser <application> [--reference <rapport.json>] [--budget <poids.json>] [--limite "80 Mo"] [--json <fichier>] [--accepter "<raison>"] [--exiger]';
const AVEC_VALEUR = ['--reference', '--budget', '--limite', '--json', '--accepter'] as const;

/** 0 : tout va bien ; 1 : bloqué, ou une erreur ; 2 : la commande est mal écrite. */
export function peserCommande(arguments_: string[], dossier = process.cwd(), dire: (t: string) => void = console.log, erreur: (t: string) => void = console.error): number {
  const options = new Map<string, string>();
  let chemin: string | undefined, exiger = false;
  for (let i = 0; i < arguments_.length; i++) {
    const a = arguments_[i]!;
    if (a === '--exiger') exiger = true;
    else if ((AVEC_VALEUR as readonly string[]).includes(a)) {
      const v = arguments_[++i];
      if (v === undefined || v.startsWith('--')) { erreur(`« ${a} » attend une valeur.\n${UTILISATION}`); return 2; }
      options.set(a, v);
    } else if (a.startsWith('--') || chemin !== undefined) { erreur(`« ${a} » n'est pas attendu ici.\n${UTILISATION}`); return 2; }
    else chemin = a;
  }
  if (chemin === undefined) { erreur(UTILISATION); return 2; }
  const limite = options.has('--limite') ? lireTaille(options.get('--limite')!) : undefined;
  if (options.has('--limite') && !limite) { erreur('« --limite » s\'écrit "80 Mo" (ou Ko, Go).'); return 2; }
  const raison = options.get('--accepter')?.trim();
  if (options.has('--accepter') && !raison) { erreur('« --accepter » attend la raison de la hausse.'); return 2; }

  const lireFichier = (f: string, quoi: string): string => { try { return readFileSync(resolve(dossier, f), 'utf8'); } catch { throw new ErreurPoids(`${quoi} « ${f} » est illisible.`); } };
  const ecrire = (f: string, contenu: unknown): void => { const ou = resolve(dossier, f); mkdirSync(dirname(ou), { recursive: true }); writeFileSync(ou, `${JSON.stringify(contenu, null, 2)}\n`); };
  try {
    const application = lireApplication(resolve(dossier, chemin));
    let rapport: RapportPoids;
    try { rapport = peser(application); } finally { application.fermer(); }
    // Le budget et la référence se rangent avec le projet : tout le monde compare avec les mêmes.
    const budget = options.get('--budget') ?? (existsSync(join(dossier, 'poids.json')) ? 'poids.json' : undefined);
    const reglage = { ...(budget ? lireBudget(lireFichier(budget, 'Le budget'))[rapport.plateforme] : undefined), ...(limite ? { maximum: limite } : {}) };
    const rangee = options.get('--reference') ?? join('poids', `${rapport.plateforme}.json`);
    const avant = options.has('--reference') && !raison || existsSync(resolve(dossier, rangee)) ? lireRapport(lireFichier(rangee, 'La référence')) : undefined;
    const verdict = juger(rapport, avant, reglage);
    dire(enTexte(rapport, verdict));
    if (options.has('--json')) ecrire(options.get('--json')!, rapport);
    if (raison) {
      ecrire(rangee, { ...rapport, raison });
      dire(`\nC'est la nouvelle référence, dans « ${rangee} ».`);
      // Une hausse acceptée ne bloque plus ; un poids maximal, si.
      return reglage.maximum !== undefined && rapport.total > reglage.maximum ? 1 : 0;
    }
    return verdict.bloque.length || (exiger && (rapport.avis.length || verdict.avertit.length)) ? 1 : 0;
  } catch (e) {
    if (!(e instanceof ErreurPoids)) throw e;
    erreur(e.message);
    return 1;
  }
}
