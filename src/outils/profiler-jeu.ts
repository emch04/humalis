/**
 * « humalis profiler jeu.humalis --cible web --duree 15 » (niveau 6, phrase 59) :
 * ouvre le jeu dans Chromium sans tête, enregistre chaque image pendant la durée demandée,
 * rattache le temps logique aux lignes Humalis quand le profil V8 le permet, puis écrit un
 * rapport en français :
 * - images au-dessus de 16,6 ms ;
 * - lignes Humalis les plus coûteuses ;
 * - modèles les plus lourds en triangles ;
 * - textures les plus lourdes.
 */
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { activerReperes, appliquerLignesHumalis } from '../cibles/lignes-humalis.js';
import { Machine } from '../machine/machine.js';
import { ressourcesDuProjet } from '../machine/lancer.js';
import { analyserProfil, lignesDeLaCarte, octets, temps, type LigneProfilee, type ProfilCpu } from './profiler.js';

export const SEUIL_IMAGE_LENTE_MS = 16.6;

export interface ImageEnregistree {
  scene?: string;
  numero: number;
  t: number;
  dureeMs: number;
  logiqueMs: number;
  physiqueMs: number;
  dessinMs: number;
  appels: number;
  triangles: number;
  texturesMo: number;
  corpsActifs: number;
}

export interface ModeleMesure {
  nom: string;
  trianglesParInstance: number;
  instances: number;
  trianglesTotaux: number;
}

export interface TextureMesure {
  nom: string;
  octets: number;
  largeur?: number;
  hauteur?: number;
}

export interface DonneesProfilJeu {
  dureeDemandee: number;
  images: ImageEnregistree[];
  modeles: ModeleMesure[];
  textures: TextureMesure[];
  lignes?: LigneProfilee[];
}

export interface ProfilJeu {
  dureeDemandee: number;
  nbImages: number;
  dureeTotaleMs: number;
  fpsMoyen: number;
  dureeMoyenneMs: number;
  dureeP95Ms: number;
  dureeMaxMs: number;
  logiqueMoyenneMs: number;
  physiqueMoyenneMs: number;
  dessinMoyenMs: number;
  appelsMoyens: number;
  trianglesMoyens: number;
  texturesMoMax: number;
  corpsActifsMax: number;
  imagesLentes: ImageEnregistree[];
  lignes: LigneProfilee[];
  modeles: ModeleMesure[];
  textures: TextureMesure[];
}

const arr1 = (v: number) => Math.round(Math.max(0, v) * 10) / 10;
const arr2 = (v: number) => Math.round(Math.max(0, v) * 100) / 100;
const nombre = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, ' ');
const pourcent = (part: number, tout: number) => (tout > 0 ? `${Math.round((part * 100) / tout)} %` : '0 %');
const colonne = (texte: string, largeur: number) => texte + ' '.repeat(Math.max(1, largeur - texte.length));

/** Calcule les statistiques d'une session de profilage de jeu. */
export function analyserProfilJeu(d: DonneesProfilJeu): ProfilJeu {
  const images = d.images;
  const n = images.length;
  let sommeDuree = 0, sommeLog = 0, sommePhy = 0, sommeDes = 0, sommeAppels = 0, sommeTri = 0;
  let texMax = 0, corpsMax = 0;
  for (const img of images) {
    sommeDuree += img.dureeMs;
    sommeLog += img.logiqueMs;
    sommePhy += img.physiqueMs;
    sommeDes += img.dessinMs;
    sommeAppels += img.appels;
    sommeTri += img.triangles;
    if (img.texturesMo > texMax) texMax = img.texturesMo;
    if (img.corpsActifs > corpsMax) corpsMax = img.corpsActifs;
  }
  const dureesTriees = images.map((i) => i.dureeMs).sort((a, b) => a - b);
  const dureeMoyenneMs = n > 0 ? arr1(sommeDuree / n) : 0;
  const dureeP95Ms = n > 0 ? arr1(dureesTriees[Math.min(n - 1, Math.floor(n * 0.95))]!) : 0;
  const dureeMaxMs = n > 0 ? arr1(dureesTriees[n - 1]!) : 0;
  const dureeTotaleMs = n > 1 ? Math.max(sommeDuree, images[n - 1]!.t - images[0]!.t) : sommeDuree;
  const fpsMoyen = dureeMoyenneMs > 0 ? Math.round(1000 / dureeMoyenneMs) : 0;

  const imagesLentes = images
    .filter((i) => i.dureeMs > SEUIL_IMAGE_LENTE_MS)
    .sort((a, b) => b.dureeMs - a.dureeMs);

  const modeles = [...d.modeles].sort((a, b) => b.trianglesTotaux - a.trianglesTotaux);
  const textures = [...d.textures].sort((a, b) => b.octets - a.octets);
  const lignes = [...(d.lignes ?? [])]
    .filter((l) => l.propre > 0)
    .sort((a, b) => b.propre - a.propre);

  return {
    dureeDemandee: d.dureeDemandee,
    nbImages: n,
    dureeTotaleMs: arr1(dureeTotaleMs),
    fpsMoyen,
    dureeMoyenneMs,
    dureeP95Ms,
    dureeMaxMs,
    logiqueMoyenneMs: n > 0 ? arr1(sommeLog / n) : 0,
    physiqueMoyenneMs: n > 0 ? arr1(sommePhy / n) : 0,
    dessinMoyenMs: n > 0 ? arr1(sommeDes / n) : 0,
    appelsMoyens: n > 0 ? Math.round(sommeAppels / n) : 0,
    trianglesMoyens: n > 0 ? Math.round(sommeTri / n) : 0,
    texturesMoMax: arr2(texMax),
    corpsActifsMax: corpsMax,
    imagesLentes,
    lignes,
    modeles,
    textures,
  };
}

/** Formate le rapport du profilage de jeu en français, pour le terminal. */
export function rapportDuProfilJeu(p: ProfilJeu, nom: string, combien = 10): string {
  const sortie: string[] = [];
  sortie.push(
    `Profil du jeu ${nom} : ${nombre(p.nbImages)} image${p.nbImages > 1 ? 's' : ''} sur ${temps(p.dureeTotaleMs)} (${nombre(p.fpsMoyen)} img/s en moyenne, image ${temps(p.dureeMoyenneMs)}, p95 ${temps(p.dureeP95Ms)}, max ${temps(p.dureeMaxMs)}).`,
  );
  sortie.push(
    `  Moyenne par image — Logique Humalis : ${temps(p.logiqueMoyenneMs)} ; Physique : ${temps(p.physiqueMoyenneMs)} ; Dessin : ${temps(p.dessinMoyenMs)} (${nombre(p.appelsMoyens)} appels, ${nombre(p.trianglesMoyens)} triangles, textures ${p.texturesMoMax.toFixed(1).replace('.', ',')} Mo, ${nombre(p.corpsActifsMax)} corps).`,
  );

  // 1. Images au-dessus de 16,6 ms
  sortie.push('');
  if (p.imagesLentes.length === 0) {
    sortie.push('Images au-dessus de 16,6 ms : aucune (toutes les images tiennent sous 16,6 ms).');
  } else {
    sortie.push(`Images au-dessus de 16,6 ms : ${nombre(p.imagesLentes.length)} sur ${nombre(p.nbImages)} (${pourcent(p.imagesLentes.length, p.nbImages)}).`);
    const pires = p.imagesLentes.slice(0, combien);
    for (const img of pires) {
      sortie.push(
        `  Image #${img.numero} : ${temps(img.dureeMs)} (logique ${temps(img.logiqueMs)}, physique ${temps(img.physiqueMs)}, dessin ${temps(img.dessinMs)}, ${nombre(img.appels)} appels, ${nombre(img.triangles)} triangles)`,
      );
    }
  }

  // 2. Lignes Humalis les plus coûteuses
  const lignes = p.lignes.slice(0, combien);
  sortie.push('');
  if (lignes.length > 0) {
    const totalLignes = p.lignes.reduce((s, l) => s + l.propre, 0);
    sortie.push('Lignes Humalis les plus coûteuses :');
    const lieux = lignes.map((l) => `${l.lieu.fichier}:${l.lieu.ligne}`);
    const largeur = Math.max(...lieux.map((l) => l.length)) + 2;
    const mesures = lignes.map((l) => `${temps(l.propre)} (${pourcent(l.propre, totalLignes)})`);
    const largeurMesure = Math.max(...mesures.map((m) => m.length)) + 2;
    lignes.forEach((l, i) => sortie.push(`  ${colonne(lieux[i]!, largeur)}${colonne(mesures[i]!, largeurMesure)}${l.texte}`));
  } else {
    sortie.push('Lignes Humalis les plus coûteuses : aucun échantillon logique rattaché aux lignes sur cette durée.');
  }

  // 3. Modèles les plus lourds en triangles
  const modeles = p.modeles.slice(0, combien);
  sortie.push('');
  if (modeles.length > 0) {
    sortie.push('Modèles les plus lourds en triangles :');
    const noms = modeles.map((m) => m.nom.replace(/^\/modeles\//, ''));
    const largeur = Math.max(...noms.map((n) => n.length)) + 2;
    modeles.forEach((m, i) => {
      const detail = m.instances > 1 ? ` (${nombre(m.instances)} × ${nombre(m.trianglesParInstance)})` : '';
      sortie.push(`  ${colonne(noms[i]!, largeur)}${nombre(m.trianglesTotaux)} triangles${detail}`);
    });
  } else {
    sortie.push('Modèles les plus lourds en triangles : aucun modèle 3D dessiné.');
  }

  // 4. Textures les plus lourdes
  const textures = p.textures.slice(0, combien);
  sortie.push('');
  if (textures.length > 0) {
    sortie.push('Textures les plus lourdes :');
    const noms = textures.map((t) => t.nom.replace(/^\/images\//, ''));
    const largeur = Math.max(...noms.map((n) => n.length)) + 2;
    textures.forEach((t, i) => {
      const dims = t.largeur && t.hauteur ? ` (${t.largeur} × ${t.hauteur})` : '';
      sortie.push(`  ${colonne(noms[i]!, largeur)}${octets(t.octets)}${dims}`);
    });
  } else {
    sortie.push('Textures les plus lourdes : aucune texture GPU chargée.');
  }

  return sortie.join('\n');
}

export interface ResultatProfilJeu {
  code: number;
  profil?: ProfilJeu;
  rapport: string;
}

/**
 * Lance un jeu Humalis dans Chromium sans tête pendant `duree` secondes, enregistre chaque image
 * ainsi que le profil CPU V8 (via CDP), et rend le rapport en français.
 */
export async function profilerJeuWeb(
  chemin: string,
  options: { duree: number; dire?: (message: string) => void },
): Promise<ResultatProfilJeu> {
  const absolu = resolve(chemin);
  const dossier = dirname(absolu);
  const nom = basename(absolu);
  let source: string;
  try {
    source = readFileSync(absolu, 'utf8');
  } catch {
    return { code: 2, rapport: `Impossible de lire le fichier « ${chemin} ».` };
  }

  // Résout Playwright comme les essais Chromium du dépôt (scripts/essai-jeux.mjs).
  let chromium: { launch: (opts?: Record<string, unknown>) => Promise<unknown> };
  try {
    const req = createRequire(import.meta.url);
    const chemins = [process.cwd(), ...(process.env.NODE_PATH ?? '').split(':').filter(Boolean)];
    const pw = req(req.resolve('playwright', { paths: chemins })) as { chromium: typeof chromium };
    chromium = pw.chromium;
  } catch {
    return {
      code: 1,
      rapport: 'Playwright est introuvable pour ouvrir Chromium sans tête : installez-le avec « npm i --no-save playwright » (ou renseignez NODE_PATH).',
    };
  }

  activerReperes(true);
  let adresse = 'http://localhost:0';
  const lireTexte = (c: string) => {
    try { return statSync(join(dossier, c)).isFile() ? readFileSync(join(dossier, c), 'utf8') : undefined; }
    catch { return undefined; }
  };
  const machine = new Machine({
    adresse: () => adresse,
    principal: absolu,
    lire: (c) => lireTexte(c),
    ressources: ressourcesDuProjet(dossier, (m) => options.dire?.(m)),
    mesurer: true,
  });
  const charge = await machine.charger(source);
  if (!charge.ok || !machine.programme) {
    const errs = charge.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `Ligne ${d.ligne} : ${d.message}`).join('\n');
    return { code: 1, rapport: `Le jeu n'a pas pu être compilé :\n${errs}` };
  }

  // Cartes de sources des pages pour relier les échantillons V8 aux lignes Humalis.
  const cartesParChemin = new Map<string, { code: string; carte: { sources: string[]; sourcesContent?: (string | null)[]; mappings: string } }>();
  const fichiersAvecCartes = appliquerLignesHumalis(machine.programme.fichiers, {
    fichiers: machine.programme.fichiersProjet.length > 0 ? machine.programme.fichiersProjet : [nom],
    versLesSources: '.',
    dossierAbsolu: dossier,
    lire: lireTexte,
  });
  for (const [k, v] of fichiersAvecCartes) {
    if (!k.endsWith('.js.map')) continue;
    const js = k.slice(0, -4);
    const code = fichiersAvecCartes.get(js);
    if (code) {
      try { cartesParChemin.set(`/${js.replace(/^src\//, '')}`, { code, carte: JSON.parse(v) }); } catch {}
    }
  }

  const serveur = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const reponse = await machine.traiter({
      methode: req.method ?? 'GET',
      chemin: url.pathname,
      requete: url.searchParams,
      entetes: {},
    });
    res.writeHead(reponse.statut, reponse.entetes);
    res.end(reponse.corps);
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
  const port = (serveur.address() as { port: number }).port;
  adresse = `http://127.0.0.1:${port}`;

  let navigateur: { newPage: () => Promise<unknown>; close: () => Promise<void> } | undefined;
  try {
    navigateur = (await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })) as typeof navigateur;
    const page = (await navigateur!.newPage()) as {
      addInitScript: (fn: () => void) => Promise<void>;
      goto: (url: string) => Promise<unknown>;
      waitForSelector: (sel: string, opts?: Record<string, unknown>) => Promise<unknown>;
      waitForTimeout: (ms: number) => Promise<void>;
      evaluate: <T>(fn: () => T) => Promise<T>;
      context: () => { newCDPSession: (p: unknown) => Promise<{ send: (m: string, p?: Record<string, unknown>) => Promise<Record<string, unknown>> }> };
    };
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__humalisProfiler = true;
    });
    const cdp = await page.context().newCDPSession(page).catch(() => undefined);
    if (cdp) {
      await cdp.send('Profiler.enable').catch(() => {});
      await cdp.send('Profiler.setSamplingInterval', { interval: 200 }).catch(() => {});
      await cdp.send('Profiler.start').catch(() => {});
    }
    await page.goto(`${adresse}/`);
    await page.waitForSelector('canvas.humalis-scene', { timeout: 15000 });
    options.dire?.(`Profilage de ${nom} pendant ${options.duree} s dans Chromium…`);
    await page.waitForTimeout(Math.max(100, Math.round(options.duree * 1000)));

    let cpu: ProfilCpu | undefined;
    if (cdp) {
      const arret = await cdp.send('Profiler.stop').catch(() => undefined);
      if (arret?.profile) cpu = arret.profile as ProfilCpu;
    }

    const collecte = await page.evaluate(() => {
      const w = window as unknown as {
        __humalisJournalImages?: ImageEnregistree[];
        __humalisActifsMesures?: Record<string, { modeles: ModeleMesure[]; textures: TextureMesure[] }>;
      };
      const images = w.__humalisJournalImages ?? [];
      const modeles = new Map<string, ModeleMesure>();
      const textures = new Map<string, TextureMesure>();
      for (const actif of Object.values(w.__humalisActifsMesures ?? {})) {
        for (const m of actif.modeles ?? []) {
          const prev = modeles.get(m.nom);
          if (!prev || m.trianglesTotaux > prev.trianglesTotaux) modeles.set(m.nom, m);
        }
        for (const t of actif.textures ?? []) {
          const prev = textures.get(t.nom);
          if (!prev || t.octets > prev.octets) textures.set(t.nom, t);
        }
      }
      return { images, modeles: [...modeles.values()], textures: [...textures.values()] };
    });

    // Rattachement du profil CPU V8 aux lignes Humalis via les cartes de sources des pages.
    const lignesFusion = new Map<string, LigneProfilee>();
    if (cpu) {
      const textes = new Map<string, string[]>();
      const texteLigne = (lieu: { fichier: string; ligne: number }) => {
        let l = textes.get(lieu.fichier);
        if (!l) {
          l = (lireTexte(lieu.fichier) ?? '').split('\n');
          textes.set(lieu.fichier, l);
        }
        return l[lieu.ligne - 1] ?? '';
      };
      for (const [cheminPage, info] of cartesParChemin) {
        const url = `${adresse}${cheminPage}`;
        const lignesCarte = lignesDeLaCarte(info.carte, info.code, dossier, dossier);
        const p = analyserProfil({ cpu, url, code: info.code, lignes: lignesCarte, texte: texteLigne });
        for (const l of p.lignes) {
          if (l.propre <= 0) continue;
          const cle = `${l.lieu.fichier}:${l.lieu.ligne}`;
          const exist = lignesFusion.get(cle);
          if (exist) exist.propre += l.propre;
          else lignesFusion.set(cle, { ...l });
        }
      }
    }

    const profil = analyserProfilJeu({
      dureeDemandee: options.duree,
      images: collecte.images,
      modeles: collecte.modeles,
      textures: collecte.textures,
      lignes: [...lignesFusion.values()],
    });
    return { code: 0, profil, rapport: rapportDuProfilJeu(profil, nom) };
  } finally {
    await navigateur?.close().catch(() => {});
    machine.arreter();
    await new Promise<void>((ok) => serveur.close(() => ok()));
    activerReperes(false);
  }
}
