/**
 * La carte graphique en JavaScript (plan 2026-12-01-jeux-et-gpu) : WebGPU quand le navigateur l'a (site,
 * bureau), sinon le processeur, en précision simple (navigateur sans WebGPU, programme Node, serveur).
 * `CARTE_JS` est le module partagé ; `paralleleJs` et `valeurGpuJs` écrivent l'appel depuis une page ou une
 * fonction. Les noyaux viennent de src/cibles/commun/gpu.ts.
 */
import type { Valeur } from '../../ri/types.js';
import type { ActionParalleleRI, ValeurGpuRI } from '../../ri/gpu.js';
import { ecrireNoyau, noyauProduitMatrices, noyauSomme, noyauTransformer, GROUPE, PARTIELLES, RANGEE } from './gpu.js';

/** Les noms que le module définit : une variable du programme ne peut pas les cacher. */
export const NOMS_CARTE = ['noyauHumalis', 'sommeCarteHumalis', 'produitCarteHumalis', 'transformerCarteHumalis', 'enSimpleHumalis', 'noyauNatifHumalis'];

const somme = { wgsl: noyauSomme('wgsl').code, js: noyauSomme('js', 'sommeProcesseurHumalis').code };
const produit = { wgsl: noyauProduitMatrices('wgsl').code, js: noyauProduitMatrices('js', 'produitProcesseurHumalis').code };

/** Le module : sans import (il marche dans le navigateur et dans Node). */
export const CARTE_JS = String.raw`// ─── La carte graphique (WebGPU quand il est là ; sinon le processeur, en précision simple) ───
let appareilCarteHumalis;
async function carteHumalis() {
  if (appareilCarteHumalis !== undefined) return appareilCarteHumalis;
  appareilCarteHumalis = null;
  try {
    const adaptateur = await globalThis.navigator?.gpu?.requestAdapter();
    if (adaptateur) {
      appareilCarteHumalis = await adaptateur.requestDevice();
      appareilCarteHumalis.lost.then(() => { appareilCarteHumalis = undefined; });
    }
  } catch {
    appareilCarteHumalis = null;
  }
  return appareilCarteHumalis;
}
const pipelinesCarteHumalis = new Map();
let refusCarteHumalis = false;
/** Le noyau sur la carte : vrai s'il a tourné (les listes sont alors remplies), faux pour le processeur. */
async function surCarteHumalis(wgsl, p, listes, tours) {
  const app = await carteHumalis();
  if (!app || tours <= 0) return false;
  const tampons = [];
  const lectures = [];
  try {
    let lu = pipelinesCarteHumalis.get(wgsl);
    if (!lu) {
      const visibility = globalThis.GPUShaderStage.COMPUTE;
      const disposition = app.createBindGroupLayout({ entries: [{ binding: 0, visibility, buffer: { type: 'read-only-storage' } }, ...listes.map((_, k) => ({ binding: k + 1, visibility, buffer: { type: 'storage' } }))] });
      app.pushErrorScope('validation');
      let pipeline;
      try {
        const module = app.createShaderModule({ code: wgsl });
        pipeline = await app.createComputePipelineAsync({ layout: app.createPipelineLayout({ bindGroupLayouts: [disposition] }), compute: { module, entryPoint: 'principal' } });
      } finally {
        const erreur = await app.popErrorScope();
        if (erreur) throw new Error(erreur.message);
      }
      lu = { pipeline, disposition };
      pipelinesCarteHumalis.set(wgsl, lu);
    }
    const U = globalThis.GPUBufferUsage;
    const tampon = (donnees) => {
      const t = app.createBuffer({ size: Math.max(16, Math.ceil(donnees.byteLength / 16) * 16), usage: U.STORAGE | U.COPY_SRC | U.COPY_DST });
      tampons.push(t);
      if (donnees.byteLength) app.queue.writeBuffer(t, 0, donnees);
    };
    [p, ...listes].forEach(tampon);
    const groupe = app.createBindGroup({ layout: lu.disposition, entries: tampons.map((buffer, binding) => ({ binding, resource: { buffer } })) });
    const commandes = app.createCommandEncoder();
    const passe = commandes.beginComputePass();
    passe.setPipeline(lu.pipeline);
    passe.setBindGroup(0, groupe);
    const groupes = Math.max(1, Math.ceil(tours / ${GROUPE}));
    passe.dispatchWorkgroups(Math.min(groupes, ${RANGEE}), Math.ceil(groupes / ${RANGEE}));
    passe.end();
    listes.forEach((_, k) => {
      const r = app.createBuffer({ size: tampons[k + 1].size, usage: U.MAP_READ | U.COPY_DST });
      lectures.push(r);
      commandes.copyBufferToBuffer(tampons[k + 1], 0, r, 0, tampons[k + 1].size);
    });
    app.queue.submit([commandes.finish()]);
    await Promise.all(lectures.map((r) => r.mapAsync(globalThis.GPUMapMode.READ)));
    lectures.forEach((r, k) => {
      listes[k].set(new Float32Array(r.getMappedRange()).subarray(0, listes[k].length));
      r.unmap();
    });
    return true;
  } catch (erreur) {
    if (!refusCarteHumalis) console.warn('Humalis : la carte graphique a refusé le calcul ; il se fait sur le processeur.', erreur);
    refusCarteHumalis = true;
    return false;
  } finally {
    for (const t of [...lectures, ...tampons]) t.destroy();
  }
}
/** Une liste de nombres, en précision simple. */
function enSimpleHumalis(liste) {
  if (liste !== null && liste !== undefined && !Array.isArray(liste)) throw new TypeError('sur la carte graphique, une liste de nombres est attendue.');
  return Float32Array.from(liste ?? [], (v) => (typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : Number(v)));
}
/** « pour chaque i … sur la carte graphique » : la carte, sinon le processeur ; les listes sont remplies sur place. */
async function noyauHumalis(noyau, p, listes) {
  if (noyau.wgsl && (await surCarteHumalis(noyau.wgsl, p, listes, p[1]))) return;
  noyau.cpu(p, listes);
}
/** Le noyau d'une fonction écrite à la main. Le résultat absent laisse jouer le corps Humalis. */
async function noyauNatifHumalis(source, valeurs, positionsListes, rendListe) {
  const listes = positionsListes.map((i) => enSimpleHumalis(valeurs[i]));
  const tours = rendListe ? listes[0].length : 1;
  if (tours === 0) return [];
  const p = Float32Array.of(tours, ...valeurs.map((v, i) => positionsListes.includes(i) ? v.length : Number(v)));
  const sortie = new Float32Array(tours);
  if (!(await surCarteHumalis(source, p, [...listes, sortie], tours))) return undefined;
  return rendListe ? Array.from(sortie) : sortie[0];
}
${somme.js}
${produit.js}
const SOMME_WGSL_HUMALIS = ${JSON.stringify(somme.wgsl)};
const PRODUIT_WGSL_HUMALIS = ${JSON.stringify(produit.wgsl)};
/** « somme de l sur la carte graphique » : ${PARTIELLES} sommes partielles, puis leur somme dans l'ordre, en précision simple. */
async function sommeCarteHumalis(liste) {
  const l = enSimpleHumalis(liste);
  const partielles = new Float32Array(${PARTIELLES});
  const p = Float32Array.of(l.length);
  if (!(await surCarteHumalis(SOMME_WGSL_HUMALIS, p, [l, partielles], ${PARTIELLES}))) sommeProcesseurHumalis(p, [l, partielles]);
  let s = 0;
  for (const x of partielles) s = Math.fround(s + x);
  return s;
}
/** « m fois n sur la carte graphique ». */
async function produitCarteHumalis(m, n) {
  const lire = (x, quoi) => {
    if (!Array.isArray(x) || x.length === 0 || !x.every((l) => Array.isArray(l) && l.length === x[0].length && l.length > 0)) throw new TypeError('« ' + quoi + ' fois … sur la carte graphique » : une matrice est une liste de lignes de nombres, toutes de même longueur.');
    return x;
  };
  const a = lire(m, 'm');
  const b = lire(n, 'n');
  if (a[0].length !== b.length) throw new RangeError('« a fois b » : la première matrice a ' + a[0].length + ' colonne' + (a[0].length > 1 ? 's' : '') + ', la seconde ' + b.length + ' ligne' + (b.length > 1 ? 's' : '') + ' ; il en faut autant.');
  const lignes = a.length, colonnes = b[0].length, communs = b.length;
  const p = Float32Array.of(lignes, colonnes, communs);
  const r = new Float32Array(lignes * colonnes);
  const listes = [enSimpleHumalis(a.flat()), enSimpleHumalis(b.flat()), r];
  if (!(await surCarteHumalis(PRODUIT_WGSL_HUMALIS, p, listes, lignes * colonnes))) produitProcesseurHumalis(p, listes);
  return Array.from({ length: lignes }, (_, l) => Array.from(r.subarray(l * colonnes, (l + 1) * colonnes)));
}
/** « transformer l avec f sur la carte graphique ». */
async function transformerCarteHumalis(liste, noyau) {
  const e = enSimpleHumalis(liste);
  const s = new Float32Array(e.length);
  await noyauHumalis(noyau, Float32Array.of(1, e.length, e.length, s.length), [e, s]);
  return Array.from(s);
}
`;

export interface TraduireJsGpu {
  x(v: Valeur): string;
  /** Lire (et écrire, à gauche d'un « = ») une variable. */
  lu(nom: string): string;
  /** Un numéro unique pour nommer le noyau. */
  numero(): number;
  /** Faux sur une cible sans WebGPU (programme Node, serveur) : seul le processeur est écrit. */
  carte: boolean;
}

/** « pour chaque i de a a b sur la carte graphique : » en JavaScript : les listes, p, le noyau, puis les listes écrites. */
export function paralleleJs(a: ActionParalleleRI, t: TraduireJsGpu): string[] {
  const n = t.numero();
  const nom = `noyau${n}Humalis`;
  const cpu = ecrireNoyau('js', a.noyau, a.corps, a.variable, a.noyau.definitions ?? [], nom).code;
  const wgsl = t.carte ? ecrireNoyau('wgsl', a.noyau, a.corps, a.variable, a.noyau.definitions ?? []).code : undefined;
  const listes = a.noyau.listes.map((l, k) => `const $l${n}_${k} = enSimpleHumalis(${t.lu(l.nom)});`);
  const debut = `$debut${n}`;
  const p = [
    `const ${debut} = Math.trunc(${t.x(a.debut)});`,
    `const $p${n} = Float32Array.of(${debut}, Math.max(0, Math.trunc(${t.x(a.fin)}) - ${debut} + 1)${a.noyau.listes.map((_, k) => `, $l${n}_${k}.length`).join('')}${a.noyau.scalaires.map((s) => `, ${s.genre === 'booleen' ? `(${t.lu(s.nom)} ? 1 : 0)` : t.lu(s.nom)}`).join('')});`,
  ];
  const ecrites = a.noyau.listes.flatMap((l, k) => (l.ecrite ? [`${t.lu(l.nom)} = Array.from($l${n}_${k});`] : []));
  return [
    '{',
    ...listes.map((l) => `  ${l}`),
    ...p.map((l) => `  ${l}`),
    `  await noyauHumalis({ ${wgsl ? `wgsl: ${JSON.stringify(wgsl)}, ` : ''}cpu: ${cpu.replace(/\n/g, '\n  ')} }, $p${n}, [${a.noyau.listes.map((_, k) => `$l${n}_${k}`).join(', ')}]);`,
    ...ecrites.map((l) => `  ${l}`),
    '}',
  ];
}

/** « m fois n », « transformer … avec f », « somme de … » sur la carte graphique : une valeur attendue. */
export function valeurGpuJs(v: ValeurGpuRI, t: Omit<TraduireJsGpu, 'lu'>): string {
  switch (v.operation) {
    case 'somme':
      return `(await sommeCarteHumalis(${t.x(v.liste!)}))`;
    case 'produitMatrices':
      return `(await produitCarteHumalis(${t.x(v.gauche!)}, ${t.x(v.droite!)}))`;
    case 'transformer': {
      const k = noyauTransformer(v.fonction!, v.noyau.fonctions);
      const nom = `noyau${t.numero()}Humalis`;
      const cpu = ecrireNoyau('js', k.noyau, k.corps, k.variable, v.noyau.definitions ?? [], nom).code;
      const wgsl = t.carte ? ecrireNoyau('wgsl', k.noyau, k.corps, k.variable, v.noyau.definitions ?? []).code : undefined;
      return `(await transformerCarteHumalis(${t.x(v.liste!)}, { ${wgsl ? `wgsl: ${JSON.stringify(wgsl)}, ` : ''}cpu: ${cpu} }))`;
    }
  }
}
