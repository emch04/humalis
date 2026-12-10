/**
 * Les essais en simulation (Zone 5, S4) : « test "…" dans le monde "salle" avec base_mobile et cerveau : ».
 *
 * Le monde et les nœuds nommés sont cherchés dans le projet ; la simulation tourne sans fenêtre, aussi vite que
 * possible, en temps virtuel ; le monde écrit un rapport à la fin de chaque « simuler pendant … » (la pose, la vitesse
 * et le cap de chaque robot et de chaque forme qui bouge, les contacts vus, l'état de chaque nœud), et chaque
 * « verifier que … » est jugé sur le dernier rapport.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { CasTest, EtapeTest } from '../parser/ast.js';
import { libelleEtape } from '../outils/rapport-tests.js';
import type { ResultatVerification } from '../outils/tests-web.js';
import { assemblerMonde, construireMonde, construireProgramme, executerMonde, type FichierCompile } from './lanceur.js';
import { preparerMujoco } from './mujoco.js';

/** Une ligne du rapport du monde. */
export interface RapportDuMonde {
  temps: number;
  robots: Record<string, { x: number; y: number; z: number; vx: number; vy: number; vz: number; cap: number }>;
  formes: Record<string, { x: number; y: number; z: number; vx: number; vy: number; vz: number; cap: number }>;
  contacts: [string, string, number][];
  etats: Record<string, string>;
  programmes: Record<string, { arrete?: number }>;
}

const fr = (x: number, chiffres = 3) => String(Number(x.toFixed(chiffres))).replace('.', ',');

/** Juge une étape de vérification sur un rapport : undefined si elle tient, sinon ce qui ne va pas. */
export function jugerEtape(etape: Extract<EtapeTest, { type: 'VerifierMonde' | 'AucunContact' }>, rapport: RapportDuMonde): string | undefined {
  if (etape.type === 'AucunContact') {
    const vu = rapport.contacts.find(([a, b]) => (a === etape.a && b === etape.b) || (a === etape.b && b === etape.a));
    return vu ? `« ${etape.a} » a touché « ${etape.b} » à ${fr(vu[2] / 1000, 0)} ms.` : undefined;
  }
  if (etape.grandeur === 'etat') {
    const etat = rapport.etats[etape.objet];
    if (etat === undefined) return `« ${etape.objet} » n'est pas un nœud des programmes lancés. Nœuds : ${Object.keys(rapport.etats).join(', ') || 'aucun'}.`;
    return etat === etape.attendu ? undefined : `l'état de ${etape.objet} est « ${etat} », pas « ${etape.attendu} ».`;
  }
  const corps = rapport.robots[etape.objet] ?? rapport.formes[etape.objet];
  if (!corps) {
    const connus = [...Object.keys(rapport.robots), ...Object.keys(rapport.formes)];
    return `« ${etape.objet} » n'est ni un robot ni une forme du monde qui bouge. Connus : ${connus.join(', ') || 'aucun'}.`;
  }
  const attendu = etape.attendu as number;
  let valeur: number;
  let dire: (x: number) => string;
  if (etape.grandeur === 'position') {
    valeur = corps[etape.axe!];
    dire = (x) => `${fr(x)} m`;
  } else if (etape.grandeur === 'vitesse') {
    valeur = Math.hypot(corps.vx, corps.vy, corps.vz);
    dire = (x) => `${fr(x)} m/s`;
  } else {
    valeur = corps.cap;
    dire = (x) => `${fr(x * 180 / Math.PI, 1)}°`;
  }
  const tient = etape.comparaison === 'inferieur' ? valeur < attendu : valeur > attendu;
  const quoi = etape.grandeur === 'position' ? `la position de « ${etape.objet} » en ${etape.axe}` : etape.grandeur === 'vitesse' ? `la vitesse de « ${etape.objet} »` : `le cap de « ${etape.objet} »`;
  return tient ? undefined : `${quoi} vaut ${dire(valeur)} : elle devrait être ${etape.comparaison === 'inferieur' ? 'inférieure' : 'supérieure'} à ${dire(attendu)}.`;
}

/** Juge les étapes d'un essai, dans l'ordre, sur les rapports écrits à la fin de chaque « simuler pendant ». */
export function jugerEssai(fichier: string, test: CasTest, rapports: RapportDuMonde[]): ResultatVerification[] {
  const resultats: ResultatVerification[] = [];
  let k = -1;
  for (const etape of test.etapes) {
    if (etape.type === 'Simuler') {
      k++;
      const r = rapports[k];
      const arretes = r ? Object.entries(r.programmes).filter(([, p]) => p.arrete !== undefined) : [];
      const message = !r ? 'la simulation s\'est arrêtée avant la fin de cette étape.' : arretes.length ? `${libelleEtape(etape)} (${arretes.map(([n, p]) => `${n} s'est arrêté, code ${p.arrete}`).join(', ')})` : libelleEtape(etape);
      resultats.push({ fichier, test: test.nom, page: '', ligne: etape.ligne, succes: Boolean(r), message });
      continue;
    }
    if (etape.type !== 'VerifierMonde' && etape.type !== 'AucunContact') continue;
    const r = rapports[k];
    const faute = r ? jugerEtape(etape, r) : 'la simulation n\'a pas rendu de rapport.';
    resultats.push({ fichier, test: test.nom, page: '', ligne: etape.ligne, succes: faute === undefined, message: faute ?? libelleEtape(etape) });
  }
  return resultats;
}

/** Les fichiers Humalis du projet (sans les essais, les paquets ni les dossiers produits). */
function fichiersDuProjet(projet: string): string[] {
  const trouves: string[] = [];
  const dossiers = [projet];
  while (dossiers.length) {
    const dossier = dossiers.pop()!;
    let entrees;
    try { entrees = readdirSync(dossier, { withFileTypes: true }); } catch { continue; }
    for (const e of entrees) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'paquets' || e.name === 'tests') continue;
      const chemin = join(dossier, e.name);
      if (e.isDirectory()) dossiers.push(chemin);
      else if (e.isFile() && e.name.endsWith('.humalis') && !e.name.endsWith('.test.humalis')) trouves.push(chemin);
    }
  }
  return trouves.sort();
}

const echapper = (texte: string) => texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Joue les essais en simulation d'un projet. `compiler` : la compilation d'un fichier du projet (avec ses fichiers
 * utilisés), qui rend l'application ou ses erreurs. Rend les résultats, ou un refus (texte) qui arrête tout.
 */
export function executerEssaisDuMonde(projet: string, cas: { fichier: string; test: CasTest }[], compiler: (chemin: string) => FichierCompile | string): ResultatVerification[] | string {
  const fichiers = fichiersDuProjet(projet);
  const sources = new Map(fichiers.map((f) => [f, readFileSync(f, 'utf8')]));
  const trouver = (motif: RegExp) => fichiers.filter((f) => motif.test(sources.get(f)!));
  let mujoco;
  try { mujoco = preparerMujoco({ dire: (m) => console.error(m) }); } catch (erreur) { return (erreur as Error).message; }
  const compiles = new Map<string, FichierCompile>();
  const compile = (chemin: string): FichierCompile | string => {
    if (!compiles.has(chemin)) {
      const r = compiler(chemin);
      if (typeof r === 'string') return r;
      compiles.set(chemin, r);
    }
    return compiles.get(chemin)!;
  };
  const resultats: ResultatVerification[] = [];
  cas.forEach(({ fichier, test }, n) => {
    const monde = test.monde!;
    const echec = (message: string) => resultats.push({ fichier, test: test.nom, page: '', ligne: test.ligne, succes: false, message });
    const fichiersMonde = trouver(new RegExp(`^monde\\s+"${echapper(monde.nom)}"`, 'm'));
    if (fichiersMonde.length !== 1) {
      echec(fichiersMonde.length === 0 ? `le monde « ${monde.nom} » n'est décrit dans aucun fichier du projet.` : `le monde « ${monde.nom} » est décrit dans plusieurs fichiers : ${fichiersMonde.map((f) => relative(projet, f)).join(', ')}.`);
      return;
    }
    const programmes: string[] = [];
    for (const noeud of monde.avec) {
      const lesFichiers = trouver(new RegExp(`^noeud\\s+"${echapper(noeud)}"`, 'm'));
      if (lesFichiers.length !== 1) {
        echec(lesFichiers.length === 0 ? `le nœud « ${noeud} » n'est décrit dans aucun fichier du projet.` : `le nœud « ${noeud} » est décrit dans plusieurs fichiers : ${lesFichiers.map((f) => relative(projet, f)).join(', ')}.`);
        return;
      }
      if (!programmes.includes(lesFichiers[0]!)) programmes.push(lesFichiers[0]!);
    }
    const lus: FichierCompile[] = [];
    for (const chemin of [...programmes, fichiersMonde[0]!]) {
      const r = compile(chemin);
      if (typeof r === 'string') { echec(r); return; }
      lus.push(r);
    }
    const leMonde = lus.pop()!;
    const assemble = assemblerMonde(leMonde, lus, monde.nom);
    if (assemble.erreurs.length) { echec(assemble.erreurs.join('\n')); return; }
    const dossier = join(projet, '.humalis', 'tests', 'monde', String(n + 1));
    rmSync(dossier, { recursive: true, force: true });
    mkdirSync(dossier, { recursive: true });
    const executables: { nom: string; executable: string }[] = [];
    for (const [k, p] of lus.entries()) {
      const fait = construireProgramme(p, join(dossier, `programme-${k + 1}`));
      if (fait.erreur) { echec(fait.erreur); return; }
      executables.push({ nom: assemble.noms[k]!, executable: fait.executable! });
    }
    const construit = construireMonde(assemble, join(dossier, 'monde'), mujoco);
    if (construit.erreur) { echec(construit.erreur); return; }
    const points: number[] = [];
    let total = 0;
    for (const e of test.etapes) if (e.type === 'Simuler') points.push(total += e.duree);
    const rapport = join(dossier, 'rapport.jsonl');
    const fini = executerMonde({ executable: construit.executable!, modele: construit.modele }, executables, { pendant: total, vitesse: 'max', rapport, points, capturer: true });
    writeFileSync(join(dossier, 'journal.txt'), fini.stdout ?? '');
    if (fini.status !== 0 || !existsSync(rapport)) {
      echec(`la simulation n'a pas tourné jusqu'au bout (code ${fini.status ?? 'inconnu'}) : ${(fini.stderr ?? '').trim().split('\n').slice(-3).join(' ')}`);
      return;
    }
    const rapports = readFileSync(rapport, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as RapportDuMonde);
    resultats.push(...jugerEssai(fichier, test, rapports));
  });
  return resultats;
}
