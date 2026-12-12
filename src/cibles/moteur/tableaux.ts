/**
 * Les tableaux de données dans une page web (et le bureau Electron) : `src/humalis/tableaux.js`, écrit seulement si
 * une page lit un tableau.
 *
 * Le moteur est celui du programme Node (src/cibles/commun/tableaux-js.ts : exécuteur de repli, SQL, règles de sens) ;
 * ici, ses primitives sont celles du navigateur : un fichier du site se lit par `fetch` (dans humalis/donnees/), un
 * fichier choisi par la personne se lit sur place (son `File`), et DuckDB-WASM, quand le site l'embarque, répond dans
 * un « worker ».
 *
 * La page est synchrone et réactive (moteur.js) : une lecture qui a besoin d'un résultat pas encore là (un fichier,
 * une réponse de DuckDB) le demande, puis lève une **attente** (AttenteTableauHumalis). Un calcul de page qui lit un
 * tableau est un calcul attendu (calculAttenduHumalis) : il se relance quand l'attente finit ; pendant ce temps, son
 * état est « chargement » (« bilan est en chargement ») ; une erreur se lit par « erreur de bilan ».
 */
import { MACROS_SQL } from '../commun/tableaux-sql.js';
import { TABLEAUX_JS } from '../commun/tableaux-js.js';

/** La version de DuckDB de DuckDB-WASM : le chemin de ses extensions (humalis/duckdb/v1.5.4/wasm_eh/…). */
export const VERSION_DUCKDB_WASM = 'v1.5.4';
/** Le paquet ajouté au projet produit quand il embarque DuckDB-WASM. */
export const PAQUET_DUCKDB_WASM = { '@duckdb/duckdb-wasm': '1.33.1-dev57.0' };
/** Les extensions que le site héberge (DuckDB-WASM ne les porte pas) : la collation française, Parquet, JSON. */
export const EXTENSIONS_DUCKDB_WASM = ['icu', 'parquet', 'json'] as const;

/** Le module `tableaux.js` ; `duckdb` : le site embarque DuckDB-WASM (et ses extensions, dans public/humalis/duckdb). */
export function tableauxJs(options: { duckdb: boolean }): string {
  return `// Produit par Humalis : les tableaux de données dans la page.
import { signal, effet, sansSuivi } from './moteur.js';
import { arrondirNombreHumalis, estDecimalHumalis, decimalHumalis, enDecimalHumalis, bornerQuotientDecimalHumalis, additionDecimaleHumalis, soustractionDecimaleHumalis, produitDecimalHumalis, divisionDecimaleHumalis, comparerDecimauxHumalis, agregatDecimalHumalis, formaterNombre, puissanceExacteHumalis } from './outils.js';
${options.duckdb ? `import wasmDuckdbHumalis from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import travailleurDuckdbHumalis from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
` : ''}${TABLEAUX_JS}
${navigateurJs(options.duckdb)}`;
}

function navigateurJs(duckdb: boolean): string {
  return String.raw`
// ─── Les tableaux de données dans la page ────────────────────────────────

const CONSEIL_DUCKDB_HUMALIS = '';

/**
 * Le calcul attend un résultat (un fichier, une réponse de DuckDB) : la page le relance quand la promesse est tenue.
 * Le moteur (moteur.js) reconnaît une attente à attenteHumalis : ce qui la lève se relance, sans erreur.
 */
export class AttenteTableauHumalis extends Error {
  constructor(promesse) {
    super('Le tableau se calcule.');
    this.promesse = promesse;
    this.attenteHumalis = promesse;
  }
}

/**
 * Rien à montrer encore : « lire tableau choisi » avant que la personne ait choisi un fichier. Ni erreur ni chargement ;
 * ce qui le lit se tait (le moteur reconnaît rienHumalis) et se relance quand le fichier est choisi.
 */
export class RienAMontrerHumalis extends Error {
  constructor() {
    super('Aucun fichier choisi.');
    this.rienHumalis = true;
  }
}

/** tableauHumalis dans une page : une lecture sans fichier (rien de choisi) n'a rien à montrer. */
function tableauDeLaPageHumalis(d) {
  if (d.op === 'lire' && (d.valeurs?.[0] ?? null) === null) throw new RienAMontrerHumalis();
  return tableauHumalis(d);
}

/** Les résultats déjà là (fichiers lus, réponses de DuckDB), par clé ; les plus anciens partent au-delà de 400. */
const reserveTableauxHumalis = new Map();

function attenduHumalis(cle, lancer) {
  let entree = reserveTableauxHumalis.get(cle);
  if (!entree) {
    entree = { etat: 'attente' };
    entree.promesse = Promise.resolve().then(lancer).then(
      (valeur) => { entree.etat = 'pret'; entree.valeur = valeur; },
      (erreur) => { entree.etat = 'erreur'; entree.erreur = erreur; },
    );
    reserveTableauxHumalis.set(cle, entree);
    if (reserveTableauxHumalis.size > 400) reserveTableauxHumalis.delete(reserveTableauxHumalis.keys().next().value);
  }
  if (entree.etat === 'pret') return entree.valeur;
  if (entree.etat === 'erreur') throw entree.erreur;
  throw new AttenteTableauHumalis(entree.promesse);
}

const RACINE_DONNEES_HUMALIS = (import.meta.env?.BASE_URL ?? '/') + 'humalis/donnees/';
const identifiantsDesFichiersHumalis = new WeakMap();
let prochainFichierHumalis = 1;

/** La clé d'une source : son chemin, ou un numéro pour un fichier choisi (le même tant que la personne le garde). */
function cleDeSourceHumalis(source) {
  if (source === null || typeof source !== 'object') return 'f' + String(source);
  const brut = source.brut ?? source;
  if (!identifiantsDesFichiersHumalis.has(brut)) identifiantsDesFichiersHumalis.set(brut, prochainFichierHumalis++);
  return 'b' + identifiantsDesFichiersHumalis.get(brut);
}

/** L'adresse d'un fichier de données du site : toujours sous humalis/donnees/, jamais ailleurs. */
function adresseDuFichierHumalis(chemin) {
  const morceaux = String(chemin).replace(/\\/g, '/').split('/').filter((m) => m && m !== '.');
  if (/^[a-z]+:/i.test(String(chemin)) || morceaux.includes('..')) throw new Error('« ' + chemin + ' » : une page lit les fichiers de données du site (à côté du fichier Humalis), ou un fichier choisi.');
  return RACINE_DONNEES_HUMALIS + morceaux.map(encodeURIComponent).join('/');
}

/**
 * Le contenu d'un fichier du site, téléchargé une fois (un GET simple, que « hors ligne » garde) : { existe, octets }.
 * Le texte et DuckDB partent de ces mêmes octets.
 */
function contenuDeSourceHumalis(source) {
  return attenduHumalis('o' + cleDeSourceHumalis(source), async () => {
    const reponse = await fetch(adresseDuFichierHumalis(source));
    if (reponse.status === 404) return { existe: false, octets: new Uint8Array(0) };
    if (reponse.ok) garderHorsLigneHumalis([adresseDuFichierHumalis(source)]);
    if (!reponse.ok) throw new Error('le fichier « ' + source + ' » n’a pas pu être lu (' + reponse.status + ').');
    return { existe: true, octets: new Uint8Array(await reponse.arrayBuffer()) };
  });
}

const estFichierChoisiHumalis = (source) => source !== null && typeof source === 'object';

/** Avec « hors ligne » : le service worker garde aussi ce que la page charge elle-même (sans effet sinon). */
function garderHorsLigneHumalis(adresses) {
  navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: 'humalis:garder', adresses: adresses.map((a) => new URL(a, location.href).href) })).catch(() => undefined);
}

/** Le texte d'une source : un fichier choisi lu sur l'appareil, ou un fichier du site. */
function texteDeSourceHumalis(source) {
  if (estFichierChoisiHumalis(source)) {
    const brut = source.brut ?? source;
    if (typeof brut.text !== 'function') throw new Error('« lire tableau » lit un fichier choisi, ou le chemin d’un fichier du site.');
    return attenduHumalis('t' + cleDeSourceHumalis(source), () => brut.text());
  }
  const contenu = contenuDeSourceHumalis(source);
  return attenduHumalis('t' + cleDeSourceHumalis(source), () => new TextDecoder().decode(contenu.octets));
}

/** Un fichier choisi existe ; un fichier du site, s'il a répondu. */
const existeSourceHumalis = (source) => estFichierChoisiHumalis(source) || contenuDeSourceHumalis(source).existe;
const premiereLigneHumalis = (source) => {
  if (estFichierChoisiHumalis(source)) {
    const brut = source.brut ?? source;
    if (typeof brut.slice === 'function') {
      return attenduHumalis('p' + cleDeSourceHumalis(source), () => brut.slice(0, 65536).text()).replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
    }
  }
  return texteDeSourceHumalis(source).replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
};

/** Une page n'écrit pas de fichier sur le disque. */
function ecrireTableauHumalis() {
  throw new Error('« ecrire … dans le fichier » s’écrit dans un programme, pas dans une page.');
}
${duckdb ? DUCKDB_NAVIGATEUR : SANS_DUCKDB}
// ─── La page : calculs attendus et élément « tableau » ───────────────────

export const REPOS_TABLEAU = { statut: 'repos', message: '' };

/** Le message d'une erreur, montré par « erreur de bilan ». */
const messageDeTableauHumalis = (erreur) => String(erreur?.message ?? erreur);

/**
 * Un calcul de page qui lit un tableau : f tourne comme un calcul (ses lectures sont suivies) ; une attente le met en
 * « chargement » et le relance à son terme ; une erreur le met en « erreur ». Un tableau rendu est calculé tout de suite
 * (son nombre de lignes), pour que « chargement » dure le temps du vrai calcul.
 */
export function calculAttenduHumalis(f, etat) {
  const valeur = signal(null);
  const relance = signal(0);
  let enCours = null;
  let derniereErreur = null;
  let vide = false;
  effet(() => {
    relance.v;
    try {
      vide = false;
      const v = f();
      if (v instanceof TableauHumalis) v.nombre();
      valeur.v = v;
      if (sansSuivi(() => etat.v.statut) !== 'repos') etat.v = REPOS_TABLEAU;
    } catch (erreur) {
      if (erreur instanceof AttenteTableauHumalis) {
        enCours = erreur.promesse;
        if (sansSuivi(() => etat.v.statut) !== 'chargement') etat.v = { statut: 'chargement', message: '' };
        erreur.promesse.then(() => { relance.v = sansSuivi(() => relance.v) + 1; });
        return;
      }
      if (erreur?.rienHumalis) {
        vide = true;
        valeur.v = null;
        if (sansSuivi(() => etat.v.statut) !== 'repos') etat.v = REPOS_TABLEAU;
        return;
      }
      derniereErreur = erreur;
      etat.v = { statut: 'erreur', message: messageDeTableauHumalis(erreur) };
    }
  });
  // Lu avant son premier résultat, il attend lui aussi ; en erreur, il transmet son erreur à ce qui le lit.
  return () => {
    const statut = etat.v.statut;
    const v = valeur.v;
    if (statut === 'erreur') throw derniereErreur;
    if (vide) throw new RienAMontrerHumalis();
    if (statut === 'chargement' && v === null && enCours) throw new AttenteTableauHumalis(enCours);
    return v;
  };
}

/** Une case montrée : un nombre et un décimal à la française, un booléen en mot, une date telle quelle. */
function caseMontreeHumalis(x, type) {
  if (x === null || x === undefined) return '';
  if (typeof x === 'boolean') return x ? 'vrai' : 'faux';
  if (typeof x === 'number') return formaterNombre(x);
  return String(x);
}

/**
 * « tableau t par 50 » : un vrai tableau (en-têtes nommés par les colonnes), parPage lignes à la fois, puis « Voir
 * plus » ; les nombres à droite ; « Chargement… » le temps du calcul, et l'erreur s'il y en a une.
 */
export function tableauDonneesHumalis(cadre, lire, { parPage, id, etat: etatDuCalcul, voirPlus = 'Voir plus', chargement = 'Chargement…', lignesSur = (n, total) => n + ' lignes sur ' + total }) {
  const pages = signal(1);
  const relance = signal(0);
  let derniere = null;
  const table = document.createElement('table');
  table.id = id;
  const tete = document.createElement('thead');
  const corps = document.createElement('tbody');
  table.append(tete, corps);
  const etat = document.createElement('p');
  etat.className = 'humalis-tableau-etat';
  etat.setAttribute('aria-live', 'polite');
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.textContent = voirPlus;
  bouton.addEventListener('click', () => { pages.v = pages.v + 1; });
  cadre.append(table, etat, bouton);
  effet(() => {
    relance.v;
    let t;
    try {
      t = lire();
    } catch (erreur) {
      bouton.hidden = true;
      if (erreur instanceof AttenteTableauHumalis) {
        table.setAttribute('aria-busy', 'true');
        etat.textContent = chargement;
        erreur.promesse.then(() => { relance.v = sansSuivi(() => relance.v) + 1; });
        return;
      }
      table.hidden = true;
      table.removeAttribute('aria-busy');
      etat.textContent = erreur?.rienHumalis ? '' : messageDeTableauHumalis(erreur);
      return;
    }
    if (t !== derniere) {
      derniere = t;
      if (pages.v !== 1) { pages.v = 1; return; }
    }
    const montre = Math.max(1, pages.v) * parPage;
    const statut = etatDuCalcul?.v ?? REPOS_TABLEAU;
    if (statut.statut === 'chargement') {
      table.setAttribute('aria-busy', 'true');
      etat.textContent = chargement;
      bouton.hidden = true;
      return;
    }
    if (statut.statut === 'erreur' || !(t instanceof TableauHumalis)) {
      table.hidden = true;
      table.removeAttribute('aria-busy');
      bouton.hidden = true;
      etat.textContent = statut.statut === 'erreur' ? statut.message : '';
      return;
    }
    try {
      const total = t.nombre();
      const colonnes = t.colonnes;
      const lignes = t.lignesDe(0, montre);
      const ligneTete = document.createElement('tr');
      for (const c of colonnes) {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = c[0];
        if (['nombre', 'entier', 'decimal'].includes(c[1])) th.className = 'humalis-nombre';
        ligneTete.append(th);
      }
      tete.replaceChildren(ligneTete);
      corps.replaceChildren(...lignes.map((l) => {
        const tr = document.createElement('tr');
        for (const c of colonnes) {
          const td = document.createElement('td');
          td.textContent = caseMontreeHumalis(l[c[0]], c[1]);
          if (['nombre', 'entier', 'decimal'].includes(c[1])) td.className = 'humalis-nombre';
          tr.append(td);
        }
        return tr;
      }));
      table.hidden = false;
      table.removeAttribute('aria-busy');
      bouton.hidden = lignes.length >= total;
      etat.textContent = total > lignes.length ? lignesSur(formaterNombre(lignes.length), formaterNombre(total)) : '';
    } catch (erreur) {
      if (erreur instanceof AttenteTableauHumalis) {
        table.setAttribute('aria-busy', 'true');
        etat.textContent = chargement;
        erreur.promesse.then(() => { relance.v = relance.v + 1; });
        return;
      }
      // Une erreur en lisant les lignes : l'ancien tableau ne reste pas affiché sous le message.
      table.hidden = true;
      table.removeAttribute('aria-busy');
      etat.textContent = messageDeTableauHumalis(erreur);
      bouton.hidden = true;
    }
  });
}

/** Les lignes debut à debut + n d'un tableau (DuckDB : une requête bornée ; le repli : ses lignes en mémoire). */
TableauHumalis.prototype.lignesDe = function (debut, n) {
  if (this.d.op === 'croise') preparerCroiseHumalis(this);
  if (moteurTableauxHumalis()) {
    const sql = (c) => (this.d.op === 'croise' && c[3] ? c[3] : c[0]);
    const noms = this.colonnes.map((c) => nomSqlHumalis(sql(c))).join(', ');
    const lignes = requeteDuckdbHumalis(this, (t) => 'SELECT ' + noms + ' FROM ' + t + ' ORDER BY __rang LIMIT ' + Math.max(0, n) + ' OFFSET ' + Math.max(0, debut));
    return lignesDecimalesHumalis(this.d.op === 'croise' ? lignes.map((l) => Object.fromEntries(this.colonnes.map((c) => [c[0], l[sql(c)]]))) : lignes, this.colonnes);
  }
  return lignesTableauHumalis(this).slice(debut, debut + n);
};

export { TableauHumalis, tableauDeLaPageHumalis as tableauHumalis, agregerHumalis, calculLigneHumalis, compareLigneHumalis, decalerLigneHumalis, fonctionLigneHumalis };
`;
}

const SANS_DUCKDB = String.raw`
// Ce site n'embarque pas DuckDB-WASM : les tableaux se calculent en mémoire (CSV, JSON, listes).
const moteurTableauxHumalis = () => null;
const cheminPourDuckdbHumalis = (source) => String(source);
`;

/** DuckDB-WASM, chargé à la première lecture d'un tableau, ses extensions hébergées par le site. */
const DUCKDB_NAVIGATEUR = String.raw`
// ─── DuckDB-WASM, chargé à la demande ────────────────────────────────────

const MACROS_DUCKDB_HUMALIS = ${JSON.stringify(MACROS_SQL)};
let avertiDuckdbHumalis = false;

/**
 * DuckDB-WASM, une fois : le module, son « worker » et son WebAssembly viennent du site ; ses extensions aussi
 * (humalis/duckdb) : l'installation et le chargement automatiques sont coupés, puis les réglages verrouillés.
 */
async function demarrerDuckdbHumalis() {
  const duckdb = await import('@duckdb/duckdb-wasm');
  const base = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(travailleurDuckdbHumalis));
  await base.instantiate(wasmDuckdbHumalis);
  await base.open({ query: { castBigIntToDouble: false, castDecimalToDouble: false } });
  const connexion = await base.connect();
  const depot = new URL((import.meta.env?.BASE_URL ?? '/') + 'humalis/duckdb', location.href).href;
  for (const reglage of ["SET autoinstall_known_extensions = false", "SET autoload_known_extensions = false", "SET custom_extension_repository = '" + depot.replace(/'/g, "''") + "'"]) await connexion.query(reglage);
  for (const extension of ${JSON.stringify(EXTENSIONS_DUCKDB_WASM)}) await connexion.query('LOAD ' + extension);
  // Avec « hors ligne » : DuckDB, son module chargé à la demande (parmi les assets lus) et ses extensions sont gardés.
  const assets = performance.getEntriesByType?.('resource').map((e) => e.name).filter((a) => new URL(a).origin === location.origin && new URL(a).pathname.includes('/assets/')) ?? [];
  garderHorsLigneHumalis([wasmDuckdbHumalis, travailleurDuckdbHumalis, ...assets, ...${JSON.stringify(EXTENSIONS_DUCKDB_WASM)}.map((e) => depot + '/${VERSION_DUCKDB_WASM}/wasm_eh/' + e + '.duckdb_extension.wasm')]);
  for (const macro of MACROS_DUCKDB_HUMALIS) await connexion.query(macro);
  await connexion.query('SET lock_configuration = true');
  return { base, connexion, protocole: duckdb.DuckDBDataProtocol };
}

/** Une ligne de DuckDB-WASM (Arrow) en valeurs de Humalis : un décimal par ses chiffres, une date en AAAA-MM-JJ. */
function lignesArrowHumalis(resultat) {
  const champs = resultat.schema.fields;
  return resultat.toArray().map((ligne) => {
    const l = {};
    for (const champ of champs) {
      const v = ligne[champ.name];
      if (v === null || v === undefined) l[champ.name] = null;
      else if (champ.type.typeId === 7) {
        // Un DECIMAL : son entier sans virgule, ses décimales dans le schéma.
        const echelle = champ.type.scale ?? 0;
        const entier = String(v);
        const negatif = entier.startsWith('-');
        const chiffres = (negatif ? entier.slice(1) : entier).padStart(echelle + 1, '0');
        l[champ.name] = decimalDeDuckdbHumalis((negatif ? '-' : '') + (echelle ? chiffres.slice(0, -echelle) + '.' + chiffres.slice(-echelle) : chiffres));
      } else if (champ.type.typeId === 8) l[champ.name] = new Date(Number(v)).toISOString().slice(0, 10);
      else if (typeof v === 'bigint') {
        if (v > 9007199254740991n || v < -9007199254740991n) throw new RangeError('un nombre entier dépasse 9 007 199 254 740 991 : il ne tient pas dans un nombre Humalis.');
        l[champ.name] = Number(v);
      } else l[champ.name] = v;
    }
    return l;
  });
}

/** DuckDB-WASM s'il démarre, sinon null (l'exécuteur de repli, dit une fois dans la console). */
function moteurTableauxHumalis() {
  try {
    attenduHumalis('duckdb', demarrerDuckdbHumalis);
  } catch (erreur) {
    if (erreur instanceof AttenteTableauHumalis) throw erreur;
    if (!avertiDuckdbHumalis) console.warn('DuckDB-WASM n’a pas démarré : les tableaux se calculent en mémoire.', erreur);
    avertiDuckdbHumalis = true;
    return null;
  }
  etatDuckdbHumalis ??= {
    requete(sql, valeurs) {
      const cle = 'q' + sql + '\u0000' + JSON.stringify(valeurs, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? { hNum: String(v) } : typeof v === 'bigint' ? { hBig: String(v) } : v));
      return attenduHumalis(cle, async () => {
        const { connexion } = attenduHumalis('duckdb', demarrerDuckdbHumalis);
        const preparee = await connexion.prepare(sql);
        try {
          return lignesArrowHumalis(await preparee.query(...valeurs));
        } catch (erreur) {
          throw new Error(messageDuckdbHumalis(String(erreur?.message ?? erreur)));
        } finally {
          await preparee.close();
        }
      });
    },
  };
  return etatDuckdbHumalis;
}

/**
 * Le nom d'une source pour DuckDB : un fichier choisi, lu sur place ; un fichier du site, ses octets déjà téléchargés
 * (une copie : DuckDB les prend pour lui). Ni requête HEAD ni lecture par morceaux : « hors ligne » le sert tel quel.
 */
function cheminPourDuckdbHumalis(source) {
  const octets = estFichierChoisiHumalis(source) ? null : contenuDeSourceHumalis(source).octets;
  return attenduHumalis('d' + cleDeSourceHumalis(source), async () => {
    const { base, protocole } = attenduHumalis('duckdb', demarrerDuckdbHumalis);
    const nom = 'humalis-' + cleDeSourceHumalis(source).replace(/[^A-Za-z0-9_.-]/g, '_') + (/\.[A-Za-z0-9]+$/.exec(nomDeSourceHumalis(source))?.[0] ?? '');
    if (octets) await base.registerFileBuffer(nom, octets.slice());
    else await base.registerFileHandle(nom, source.brut ?? source, protocole.BROWSER_FILEREADER, true);
    return nom;
  });
}
`;
