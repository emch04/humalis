/**
 * La cible « carte » : le micrologiciel d'une carte (niveaux 1 et 4 de l'embarqué), écrit en C par la cible C.
 *
 * - `simulee` : programme.c, humalis.c, humalis.h, humalis-carte.h et carte-simulee.c, compilés pour cette machine ;
 *   le micrologiciel tourne avec un temps virtuel et un scénario (essais sans matériel).
 * - sinon : un projet ESP-IDF complet (CMakeLists.txt, sdkconfig.defaults, main/), que `idf.py build` compile.
 *
 * Chaque tâche a sa zone et sa pile, réservées dans programme.c (des tableaux statiques) : rien n'est réservé après le
 * démarrage. Ce que la cible C ne sait pas encore traduire est refusé avant d'écrire, avec la ligne.
 */
import type { Application, ChampRosRI, MicrologicielRI, PiloteRI } from '../../ri/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { GenerateurC, avecCarte, bibliothequesDeclarees, codeUtiliseMathsExactes, fichiersC, messageVisible, chaineC, type RosEnCours } from '../c/projet.js';
import { FICHIERS_MATHS_C, SOURCES_MATHS_C } from '../c/maths-core-math.js';
import { HUMALIS_C, HUMALIS_H, HUMALIS_CARTE_H } from '../c/execution.js';
import { CARTE_SIMULEE_C } from './simulee.js';
import { fichiersMldsa, REPERE_VERSION, VERSION_MLDSA_NATIVE } from '../../embarque/mise-a-jour-carte.js';
import { CARTE_ESP32_C } from './esp32.js';
import { produireInterfacesRos, produirePontMessages } from './messages-ros.js';
import { CARTE_ROS2_C, fichiersPaquetRos, nomPaquetRos } from './ros2.js';
import { carteNommee, MEMOIRE, PRIORITES, type Carte } from '../../embarque/cartes.js';
import { refusVisionPourCarte } from '../../analyse/vision.js';
import { utiliseVision } from '../../ri/actions.js';
import { C_VISION_C, C_VISION_H } from '../c/execution-vision.js';
import { HUMALIS_VISION_CPP, HUMALIS_VISION_H } from '../commun/vision-natif.js';
import { simplifier } from '../../analyse/elements.js';

const ko = (octets: number) => `${String(Math.round((octets / 1024) * 10) / 10).replace('.', ',')} ko`;
const duree = (us: number) => (us % 1_000_000 === 0 ? `${us / 1_000_000} s` : us % 1000 === 0 ? `${us / 1000} ms` : `${us} µs`);

/** Un nom C sûr, tiré d'un nom Humalis (une tâche, une variable de la carte). */
const nomC = (nom: string) => simplifier(nom).replace(/[^a-z0-9_]/g, '_') || 'x';

interface Ecrit {
  code: string;
  refus: { ligne: number; message: string }[];
  /** La mémoire réservée : chaque partie, zone et pile. */
  memoire: { nom: string; zone: number; pile: number }[];
}

/** La place de la zone commune : les textes écrits, leur table, les files des canaux et des événements. */
function zoneCommune(code: string, canaux: number, evenements: number): number {
  // Les noms des champs de fiches passent aussi par h_texte dans l’exécution C.
  const textes = [...code.matchAll(/(?:h_texte\(|\{ \.nom = )"((?:[^"\\]|\\.)*)"/g)].map((m) => Buffer.byteLength(m[1]!.replace(/\\[0-7]{3}/g, 'x').replace(/\\./g, 'x'), 'utf8'));
  let places = 256;
  while (places < textes.length * 2) places *= 2;
  const puissance = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(n, 16)));
  return 4096 + 2 * places * 16 + textes.reduce((s, n) => s + puissance(n + 64), 0) + canaux * 2048 + (evenements ? 1024 + 8 * evenements : 0);
}

function ecrireProgramme(application: Application, source: string, carte: Carte): Ecrit {
  const m = application.micrologiciel!;
  // Les fonctions des pilotes (« bme280.temperature ») s'écrivent comme celles du fichier. Seuls les pilotes branchés
  // (un appareil des branchements s'en sert) entrent dans le micrologiciel : un paquet de pilotes ne coûte que ce qui sert.
  const pilotes = (application.pilotes ?? []).filter((p) => m.appareils.some((a) => a.pilote === p.nom));
  const g = new GenerateurC({ ...application, fonctions: [...application.fonctions, ...pilotes.flatMap((p) => p.fonctions.map((f) => ({ ...f, nom: `${p.nom}.${f.nom}` })))] }, source, false, { formes: false });
  const broches = new Map(m.broches.map((b, i) => [b.nom, i]));
  const bus = new Map(m.bus.map((b, i) => [b.nom, i]));
  const appareils = new Map(m.appareils.map((a, i) => [a.nom, { place: i, pilote: a.pilote }]));
  const champsDe = new Map(pilotes.flatMap((p) => p.fonctions.map((f) => [`${p.nom}.${f.nom}`, new Map(p.champs.map((c, i) => [c.nom, i]))] as const)));
  const variables = new Map(m.variables.map((v) => [v.nom, v.sorte === 'texte' ? { c: `hct_${nomC(v.nom)}`, texte: true } : { c: `hcv_${nomC(v.nom)}`, ...(v.sorte === 'liste' ? { liste: true } : {}) }]));
  const caracteristiques = new Map((m.bluetooth?.services ?? []).flatMap((sv) => sv.caracteristiques).map((c, i) => [c.variable, i]));
  const memoire: Ecrit['memoire'] = [];
  const ros = m.ros ? rosEnCours(m) : undefined;

  // Les variables de la carte : statiques ; les canaux et les listes sont préparés au démarrage.
  const declarations: string[] = [];
  const preparations: string[] = [];
  for (const v of m.variables) {
    const c = `hcv_${nomC(v.nom)}`;
    if (v.sorte === 'canal') {
      declarations.push(`static HCanalCarte hcc_${nomC(v.nom)};`, `static HValeur ${c};`);
      preparations.push(`  ${c} = hc_canal_carte(&hcc_${nomC(v.nom)}, ${chaineC(v.nom)});`);
    } else if (v.sorte === 'liste') {
      const liste = `hcl_${nomC(v.nom)}`;
      const textes = v.de === 'texte';
      declarations.push(`static ${textes ? 'HTexteCarte' : 'HValeur'} ${liste}_elements[${v.borne}];`, `static HListe ${liste};`, `static HValeur ${c};`);
      preparations.push(`  ${c} = ${textes ? 'hc_liste_textes_carte' : 'hc_liste_carte'}(&${liste}, ${liste}_elements, ${v.borne});`);
    } else if (v.sorte === 'texte') {
      const t = String(v.depart ?? '');
      declarations.push(`static HTexteCarte hct_${nomC(v.nom)} = { ${chaineC(t)}, ${Buffer.byteLength(t, 'utf8')} };`);
    } else if (v.sorte === 'booleen') {
      declarations.push(`${v.gardee ? 'HC_GARDEE ' : ''}static HValeur ${c} = { H_BOOLEEN, { .b = ${v.depart ? 'true' : 'false'} } };`);
    } else {
      const n = Number(v.depart ?? 0);
      declarations.push(`${v.gardee ? 'HC_GARDEE ' : ''}static HValeur ${c} = { H_NOMBRE, { .n = ${Number.isInteger(n) ? `${n}.0` : String(n)} } };`);
    }
  }
  // L'adresse de la messagerie écrite dans le fichier : un texte préparé au démarrage.
  if (m.messagerie && m.messagerie.adresse.type !== 'variable') {
    declarations.push('static HValeur hc_adresse_messagerie;');
    preparations.push(`  hc_adresse_messagerie = h_texte(${chaineC(m.messagerie.adresse.type === 'texte' ? m.messagerie.adresse.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : '')});`);
  }

  // Niveau 5 : chaque message (ses champs, dans l'ordre) en tableau C, pour « changer batterie par mesure ».
  const copies = new Set(JSON.stringify(m).match(/"type":"ros","operation":"copier","noms":\["[^"]+","[^"]+"\]/g)?.flatMap((x) => x.match(/"noms":\["([^"]+)","([^"]+)"\]/)!.slice(1)) ?? []);
  for (const [nom, tableau] of ros?.messages ?? []) {
    if (!copies.has(nom)) continue;
    const champs = m.ros!.messages.find((m) => m.nom === nom)!.champs;
    declarations.push(`static const HChampRos ${tableau}[] = { ${champs.map(champRosC).join(', ')} };`);
  }

  const code = avecCarte({ variables, broches, bus, appareils, champsDe, caracteristiques, ...(ros ? { ros } : {}) }, () =>
    g.genererCarte(
      declarations.join('\n') + '\n',
      () => {
        const corps: string[] = [];
        corps.push(g.corpsCarte('hc_corps_demarrage', m.corps, m.ligne, `micrologiciel pour "${m.carte}"`));
        for (const t of m.taches) {
          corps.push(g.corpsCarte(`hc_tour_${nomC(t.nom)}`, t.corps, t.ligne, `tache ${t.nom}`));
          if (t.depasse) corps.push(g.corpsCarte(`hc_depasse_${nomC(t.nom)}`, t.depasse, t.ligne, `tache ${t.nom} : si elle depasse`));
        }
        m.evenements.forEach((e, i) => corps.push(g.corpsCarte(`hc_evenement_${i + 1}`, e.corps, e.ligne, decrireEvenement(m, e))));
        // Un abonnement : « message » y est le texte reçu.
        m.messagerie?.abonnements.forEach((a, i) => corps.push(avecMessage(() => g.corpsCarte(`hc_abonnement_${i + 1}`, a.corps, a.ligne, `quand un message arrive sur "${a.sujet}"`))));
        return corps;
      },
      (ecrit) => description(m, carte, ecrit, preparations, memoire, pilotes),
    ),
  );
  return { code, refus: g.refus, memoire };
}

/** Ce qui déclenche un événement, en Humalis (pour le journal et les erreurs). */
function decrireEvenement(m: MicrologicielRI, e: MicrologicielRI['evenements'][number]): string {
  switch (e.genre) {
    case 'interruption': return `quand ${e.broche} ${e.front}`;
    case 'wifi': return `quand le wifi ${e.etat === 'coupe' ? 'se coupe' : 'revient'}`;
    case 'minuterie': return `toutes les ${duree(e.periode)}`;
    case 'message': {
      const r = m.ros!.recevoirs[e.recevoir]!;
      return `recevoir ${r.nom} (${r.message}) sur "${r.sujet}"`;
    }
    case 'service': return `service "${m.ros!.services[e.service]!.nom}"`;
  }
}

/** Le stockage d'un champ de message est celui de la variable Humalis associée. */
function champRosC(c: ChampRosRI): string {
  const variable = nomC(c.variable);
  return `{ ${chaineC(c.chemin)}, ${c.texte ? 'NULL' : '&hcv_' + variable}, ${c.liste ? 'true' : 'false'}, ${c.texte ? '&hct_' + variable : 'NULL'}, ${c.booleen ? 'true' : 'false'}, ${c.listeTextes ? 'true' : 'false'}, ${c.twist ? 'true' : 'false'} }`;
}

/** Ce que l'écriture des corps connaît d'un nœud : les places des publications, des états, des messages reçus. */
function rosEnCours(m: MicrologicielRI): RosEnCours {
  const ros = m.ros!;
  const images = new Map<string, string>();
  for (const r of ros.recevoirs) if (r.message === 'Image') images.set(r.nom, nomC(r.nom));
  for (const p of ros.publications) if (p.message === 'Image') images.set(p.variable, nomC(p.variable));
  return {
    publications: new Map(ros.publications.map((p, i) => [`${p.variable}\0${p.sujet}`, i])),
    etats: new Map(ros.etats.map((e, i) => [e, i])),
    recevoirs: new Map(ros.recevoirs.map((r, i) => [r.nom, i])),
    messages: new Map(ros.messages.map(({ nom }) => [nom, `hcr_${nomC(nom)}`])),
    ...(images.size > 0 ? { images } : {}),
  };
}

/** Les tables C des nœuds ROS 2 (niveau 5). */
function tablesRos(m: MicrologicielRI, l: string[]): void {
  const ros = m.ros!;
  const champs = (prefixe: string, c: ChampRosRI[]) => {
    l.push(`static const HChampRos ${prefixe}[] = {`, ...c.map((x) => `  ${champRosC(x)},`), '};');
  };
  ros.recevoirs.forEach((r, i) => champs(`hc_ros_champs_recu_${i}`, r.champs));
  ros.publications.forEach((p, i) => champs(`hc_ros_champs_publie_${i}`, p.champs));
  l.push(`static const char *const hc_ros_noeuds[] = { ${ros.noeuds.map((n) => chaineC(n.nom)).join(', ')} };`);
  l.push(`static const char *const hc_ros_etats[] = { ${ros.etats.map(chaineC).join(', ')} };`);
  if (ros.recevoirs.length) {
    l.push('static const HRecevoirRos hc_ros_recevoirs[] = {');
    ros.recevoirs.forEach((r, i) => {
      const evenement = m.evenements.findIndex((e) => e.genre === 'message' && e.recevoir === i);
      l.push(`  { ${r.noeud}, ${chaineC(r.nom)}, ${chaineC(r.message)}, ${chaineC(ros.types[r.message]!.ros)}, ${chaineC(r.sujet)}, hc_ros_champs_recu_${i}, ${r.champs.length}, ${evenement}, ${r.ligne} },`);
    });
    l.push('};');
  }
  if (ros.publications.length) {
    l.push('static const HPublicationRos hc_ros_publications[] = {');
    ros.publications.forEach((p, i) => l.push(`  { ${p.noeud}, ${chaineC(p.variable)}, ${chaineC(p.message)}, ${chaineC(ros.types[p.message]!.ros)}, ${chaineC(p.sujet)}, hc_ros_champs_publie_${i}, ${p.champs.length} },`));
    l.push('};');
  }
  if (ros.services.length) {
    l.push('static const HServiceRos hc_ros_services[] = {');
    ros.services.forEach((s, i) => l.push(`  { ${s.noeud}, ${chaineC(s.nom)}, ${m.evenements.findIndex((e) => e.genre === 'service' && e.service === i)}, ${s.ligne} },`));
    l.push('};');
  }
  if (ros.parametres.length) {
    l.push('static const HParametreRos hc_ros_parametres[] = {');
    for (const q of ros.parametres) l.push(`  { ${q.noeud}, ${chaineC(q.nom)}, &hcv_${nomC(q.nom)}, ${q.ligne} },`);
    l.push('};');
  }
  const t = (nom: string, n: number) => `${n ? nom : 'NULL'}, ${n}`;
  l.push(
    'static const HRos hc_ros = {',
    `  hc_ros_noeuds, ${ros.noeuds.length},`,
    `  ${t('hc_ros_recevoirs', ros.recevoirs.length)},`,
    `  ${t('hc_ros_publications', ros.publications.length)},`,
    `  ${t('hc_ros_services', ros.services.length)},`,
    `  ${t('hc_ros_parametres', ros.parametres.length)},`,
    `  hc_ros_etats, ${ros.etats.length},`,
    '};',
    '',
  );
}

/** Écrit un corps où « message » est le texte reçu par la messagerie. */
function avecMessage<T>(f: () => T): T {
  return messageVisible(true, f);
}

/** La clé d'une variable mémorisée dans la flash (NVS : 15 caractères au plus) : son nom, raccourci au besoin. */
function cleFlash(nom: string): string {
  if (nom.length <= 15) return nom;
  let h = 0;
  for (const c of nom) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return `${nom.slice(0, 10)}_${(h & 0xffff).toString(16).padStart(4, '0')}`;
}

/** La fin de programme.c : les zones et les piles, les broches, les tâches, les événements, le micrologiciel. */
function description(m: MicrologicielRI, carte: Carte, ecrit: string, preparations: string[], memoire: Ecrit['memoire'], pilotes: PiloteRI[]): string {
  const l: string[] = ['/* ─── La carte ─────────────────────────────────────────────────────── */', ''];
  const reserver = (nom: string, octets: number) => l.push(`static _Alignas(16) unsigned char ${nom}[${octets}];`);
  // Un ordinateur sous Linux a de la mémoire : des zones plus grandes (un balayage laser compte 720 distances).
  const linux = carte.nom === 'ros2';
  const zoneTache = (octets: number) => (linux && octets === MEMOIRE.zoneTache ? 256 * 1024 : octets);
  // Une image (65 536 octets au plus, chacun une valeur de la liste) et son traitement par la vision : 16 Mo.
  const images = [...(m.ros?.recevoirs ?? []), ...(m.ros?.publications ?? [])].some((x) => x.message === 'Image');
  const zoneEvenements = linux ? (images ? 16 * 1024 * 1024 : 1024 * 1024) : MEMOIRE.zoneEvenements;
  // Le démarrage : les variables de la carte d'abord, puis le bloc « micrologiciel ».
  l.push('static void hc_demarrage(void) {', ...preparations, '  hc_corps_demarrage();', '}', '');
  reserver('hc_zone_demarrage', MEMOIRE.zoneDemarrage);
  memoire.push({ nom: 'le démarrage', zone: MEMOIRE.zoneDemarrage, pile: MEMOIRE.pileDemarrage });
  for (const t of m.taches) {
    reserver(`hc_zone_${nomC(t.nom)}`, zoneTache(t.memoire));
    reserver(`hc_pile_${nomC(t.nom)}`, MEMOIRE.pileTache);
    memoire.push({ nom: `la tâche « ${t.nom} »`, zone: zoneTache(t.memoire), pile: MEMOIRE.pileTache });
  }
  if (m.evenements.length) {
    reserver('hc_zone_evenements', zoneEvenements);
    reserver('hc_pile_evenements', MEMOIRE.pileEvenements);
    memoire.push({ nom: 'les interruptions et les minuteries', zone: zoneEvenements, pile: MEMOIRE.pileEvenements });
  }
  const commune = zoneCommune(ecrit, m.variables.filter((v) => v.sorte === 'canal').length, m.evenements.length);
  reserver('hc_zone_commune', commune);
  memoire.push({ nom: 'la zone commune (textes écrits, canaux)', zone: commune, pile: 0 });
  l.push('');

  const mode = { sortie: 'HC_SORTIE', entree: 'HC_ENTREE', modulation: 'HC_MODULATION', analogique: 'HC_ANALOGIQUE' } as const;
  if (m.broches.length) {
    l.push('static const HBroche hc_broches[] = {');
    for (const b of m.broches) {
      const tirage = b.tirage === 'haut' ? 1 : b.tirage === 'bas' ? -1 : 0;
      const adc = b.mode === 'analogique' ? carte.analogiques.get(b.numero) ?? -1 : -1;
      l.push(`  { ${chaineC(b.nom)}, ${b.numero}, ${mode[b.mode]}, ${tirage}, ${b.frequence ?? 0}, ${b.bornes?.min ?? 0}, ${b.bornes?.max ?? 100}, ${adc}, ${b.ligne} },`);
    }
    l.push('};', '');
  }
  // Les bus : leurs broches dans l'ordre de leur genre (i2c : données, horloge ; spi : horloge, données, retour, choix ;
  // série : émission, réception).
  const ordre: Record<string, string[]> = { i2c: ['donnees', 'horloge'], spi: ['horloge', 'donnees', 'retour', 'choix'], serie: ['emission', 'reception'] };
  if (m.bus.length) {
    l.push('static HBus hc_bus[] = {');
    for (const b of m.bus) {
      const numeros = [0, 1, 2, 3].map((k) => b.broches.find((r) => r.role === ordre[b.genre]![k])?.numero ?? -1);
      l.push(`  { ${chaineC(b.nom)}, ${{ i2c: 0, spi: 1, serie: 2 }[b.genre]}, { ${numeros.join(', ')} }, ${b.frequence}, ${b.ligne}, NULL },`);
    }
    l.push('};', '');
  }
  // Les appareils : les champs de leur pilote (des valeurs simples, nombre 0 ou faux au départ).
  if (m.appareils.length) {
    for (const a of m.appareils) {
      const p = pilotes.find((x) => x.nom === a.pilote)!;
      const champs = p.champs.map((c) => (c.typeValeur.genre === 'booleen' ? '{ H_BOOLEEN, { .b = false } }' : '{ H_NOMBRE, { .n = 0.0 } }'));
      l.push(`static HValeur hc_champs_${nomC(a.nom)}[${Math.max(champs.length, 1)}] = { ${champs.join(', ') || '{ H_RIEN, { .e = 0 } }'} };`);
    }
    l.push('static HAppareil hc_appareils[] = {');
    for (const a of m.appareils) {
      const p = pilotes.find((x) => x.nom === a.pilote)!;
      l.push(`  { ${chaineC(a.nom)}, ${m.bus.findIndex((b) => b.nom === a.bus)}, ${a.adresse ?? -1}, hc_champs_${nomC(a.nom)}, ${p.champs.length}, ${a.ligne} },`);
    }
    l.push('};', '');
  }
  const priorite = { haute: PRIORITES.haute, normale: PRIORITES.normale, basse: PRIORITES.basse, supervision: PRIORITES.supervision };
  if (m.taches.length) {
    l.push('static HTacheCarte hc_taches[] = {');
    for (const t of m.taches) {
      const n = nomC(t.nom);
      l.push(`  { ${chaineC(t.nom)}, ${t.periode ?? 0}, ${t.echeance ?? 0}, ${priorite[t.priorite]}, ${t.coeur ?? -1}, hc_tour_${n}, ${t.depasse ? `hc_depasse_${n}` : 'NULL'}, hc_zone_${n}, sizeof hc_zone_${n}, hc_pile_${n}, sizeof hc_pile_${n}, ${t.ligne} },`);
    }
    l.push('};', '');
  }
  if (m.evenements.length) {
    l.push('static const HEvenementCarte hc_evenements[] = {');
    m.evenements.forEach((e, i) => {
      if (e.genre === 'wifi') {
        l.push(`  { 2, -1, ${e.etat === 'revient' ? 1 : -1}, 0, hc_evenement_${i + 1}, ${chaineC(`« quand le wifi ${e.etat === 'coupe' ? 'se coupe' : 'revient'} »`)}, ${e.ligne} },`);
      } else if (e.genre === 'message') {
        l.push(`  { 3, ${e.recevoir}, 0, 0, hc_evenement_${i + 1}, ${chaineC(`« ${decrireEvenement(m, e)} »`)}, ${e.ligne} },`);
      } else if (e.genre === 'service') {
        l.push(`  { 4, ${e.service}, 0, 0, hc_evenement_${i + 1}, ${chaineC(`le service « ${m.ros!.services[e.service]!.nom} »`)}, ${e.ligne} },`);
      } else if (e.genre === 'interruption') {
        const front = { monte: 1, descend: -1, change: 0 }[e.front];
        l.push(`  { 0, ${m.broches.findIndex((b) => b.nom === e.broche)}, ${front}, 0, hc_evenement_${i + 1}, ${chaineC(`l'interruption « quand ${e.broche} ${e.front} »`)}, ${e.ligne} },`);
      } else {
        l.push(`  { 1, -1, 0, ${e.periode}, hc_evenement_${i + 1}, ${chaineC(`la minuterie « toutes les ${duree(e.periode)} »`)}, ${e.ligne} },`);
      }
    });
    l.push('};', '');
  }
  // Le niveau 3 : les variables mémorisées et gardées, la messagerie, le Bluetooth.
  const memorisees = m.variables.filter((v) => v.memorisee);
  if (memorisees.length) {
    l.push('static const HMemorisee hc_memorisees[] = {');
    for (const v of memorisees) l.push(`  { ${chaineC(cleFlash(v.nom))}, ${v.sorte === 'texte' ? 'NULL' : `&hcv_${nomC(v.nom)}`}, ${v.sorte === 'texte' ? `&hct_${nomC(v.nom)}` : 'NULL'}, ${v.secret ? 'true' : 'false'} },`);
    l.push('};', '');
  }
  const gardees = m.variables.filter((v) => v.gardee);
  if (gardees.length) l.push(`static HValeur *const hc_gardees[] = { ${gardees.map((v) => `&hcv_${nomC(v.nom)}`).join(', ')} };`, '');
  if (m.messagerie) {
    l.push('static const HAbonnement hc_abonnements[] = {');
    m.messagerie.abonnements.forEach((a, i) => l.push(`  { ${chaineC(a.sujet)}, hc_abonnement_${i + 1}, ${a.ligne} },`));
    l.push('};', '');
    reserver('hc_zone_messagerie', MEMOIRE.zoneTache);
    reserver('hc_pile_messagerie', MEMOIRE.pileTache);
    memoire.push({ nom: 'la messagerie', zone: MEMOIRE.zoneTache, pile: MEMOIRE.pileTache });
  }
  const cars = (m.bluetooth?.services ?? []).flatMap((sv) => sv.caracteristiques.map((c) => ({ ...c, service: sv.uuid })));
  if (cars.length) {
    l.push('static const HCaracteristique hc_caracteristiques[] = {');
    for (const c of cars) {
      const v = m.variables.find((x) => x.nom === c.variable)!;
      l.push(`  { ${chaineC(c.service)}, ${chaineC(c.uuid)}, ${chaineC(c.variable)}, ${v.sorte === 'texte' ? 'NULL' : `&hcv_${nomC(v.nom)}`}, ${v.sorte === 'texte' ? `&hct_${nomC(v.nom)}` : 'NULL'}, ${c.lecture}, ${c.ecriture}, ${c.notification}, ${c.ligne} },`);
    }
    l.push('};', '');
  }
  if (m.ros) tablesRos(m, l);
  const adresse = m.messagerie ? (m.messagerie.adresse.type === 'variable' ? `NULL, &hct_${nomC(m.messagerie.adresse.nom)}` : '&hc_adresse_messagerie, NULL') : 'NULL, NULL';
  l.push(
    'HMicrologiciel hc_micrologiciel = {',
    `  ${chaineC(m.carte)},`,
    `  ${m.broches.length ? 'hc_broches' : 'NULL'}, ${m.broches.length},`,
    `  ${m.bus.length ? 'hc_bus' : 'NULL'}, ${m.bus.length},`,
    `  ${m.appareils.length ? 'hc_appareils' : 'NULL'}, ${m.appareils.length},`,
    `  ${m.taches.length ? 'hc_taches' : 'NULL'}, ${m.taches.length},`,
    `  ${m.evenements.length ? 'hc_evenements' : 'NULL'}, ${m.evenements.length},`,
    `  ${m.chienDeGarde ?? 0},`,
    '  hc_demarrage,',
    '  hc_zone_demarrage, sizeof hc_zone_demarrage,',
    `  ${m.evenements.length ? 'hc_zone_evenements, sizeof hc_zone_evenements, hc_pile_evenements, sizeof hc_pile_evenements' : 'NULL, 0, NULL, 0'},`,
    '  hc_zone_commune, sizeof hc_zone_commune,',
    `  ${m.ligne},`,
    `  ${memorisees.length ? 'hc_memorisees' : 'NULL'}, ${memorisees.length},`,
    `  ${adresse},`,
    `  ${m.messagerie ? 'hc_abonnements' : 'NULL'}, ${m.messagerie?.abonnements.length ?? 0},`,
    `  ${m.messagerie ? 'hc_zone_messagerie, sizeof hc_zone_messagerie, hc_pile_messagerie, sizeof hc_pile_messagerie' : 'NULL, 0, NULL, 0'},`,
    `  ${m.bluetooth ? chaineC(m.bluetooth.nom) : 'NULL'},`,
    `  ${cars.length ? 'hc_caracteristiques' : 'NULL'}, ${cars.length},`,
    `  ${m.sommeilLeger ? 'true' : 'false'},`,
    `  ${gardees.length ? 'hc_gardees' : 'NULL'}, ${gardees.length},`,
    `  ${m.ros ? '&hc_ros' : 'NULL'},`,
    '};',
    '',
  );
  return l.join('\n');
}

/** Le LISEZMOI d'un paquet ROS 2 produit. */
function lisezmoiRos(paquet: string, source: string, m: MicrologicielRI): string {
  const ros = m.ros!;
  return `# ${paquet}

Les nœuds ROS 2 produits par Humalis depuis \`${source}\` : un paquet colcon en C (rclc), pour ROS 2 Jazzy.

\`\`\`sh
docker build -t ${paquet} .
docker run --rm -it --network host ${paquet}
\`\`\`

Ou dans un espace de travail ROS 2 (avec \`ros-jazzy-rclc\` et \`ros-jazzy-rclc-parameter\`) : \`colcon build\`, puis
\`ros2 run ${paquet} ${paquet}\`.

- Nœuds : ${ros.noeuds.map((n) => n.nom).join(', ')}.
- Reçoit : ${ros.recevoirs.map((r) => `${r.sujet} (${r.message})`).join(', ') || 'rien'}.
- Publie : ${ros.publications.map((p) => `${p.sujet} (${p.message})`).join(', ') || 'rien'} ; l'état du robot sur /diagnostics.
- Services (std_srvs/Trigger) : ${ros.services.map((s) => s.nom).join(', ') || 'aucun'}.
- Paramètres (\`ros2 param set\`) : ${ros.parametres.map((p) => p.nom).join(', ') || 'aucun'}.

Les interfaces propres au projet sont sous \`interfaces/\`. Pour compiler sans Docker quand ce
dossier existe, lancez \`colcon build --base-paths . interfaces\` depuis ce dossier après avoir
chargé ROS 2 Jazzy.

Les tâches sont des fils POSIX ; elles passent en temps réel (SCHED_FIFO) quand le système le permet
(\`docker run --cap-add sys_nice\`, ou \`ulimit -r\`). Les variables « avec memorisee » sont gardées dans
\`HUMALIS_MEMOIRE\` (par défaut \`./memoire\`).
`;
}

/** Ce que la cible carte ne sait pas faire de ce fichier : une erreur par endroit, avec sa ligne. */
export function verifierPourCarte(application: Application, source = 'micrologiciel.humalis', simulee = true): Diagnostic[] {
  const m = application.micrologiciel;
  if (!m) return [{ gravite: 'erreur', ligne: 1, message: 'ce fichier n\'a pas de bloc « micrologiciel pour "esp32-s3" : » : la cible carte produit le micrologiciel d\'une carte depuis ce bloc.' }];
  const carte = carteNommee(m.carte);
  if (!carte) return [{ gravite: 'erreur', ligne: m.ligne, message: `la carte « ${m.carte} » n'est pas encore connue.` }];
  if (carte.nom !== 'ros2') {
    const refusVision = refusVisionPourCarte(m, carte.titre);
    if (refusVision.length > 0) return refusVision;
  }
  // Les nœuds ROS 2 sur une carte passent par micro-ROS, sur la liaison série UART0 : ses broches restent libres.
  if (!simulee && m.ros && carte.nom !== 'ros2') {
    const uart0 = carte.nom === 'esp32-s3' ? [43, 44] : [1, 3];
    const prises = [...m.broches.map((b) => ({ numero: b.numero, nom: b.nom, ligne: b.ligne })), ...m.bus.flatMap((b) => b.broches.map((r) => ({ numero: r.numero, nom: b.nom, ligne: b.ligne })))];
    const prise = prises.find((b) => uart0.includes(b.numero));
    const ros = m.ros;
    const personnel = Object.values(ros.types).find((type) => type.personnel);
    if (personnel) return [{ gravite: 'erreur', ligne: personnel.ligne ?? m.ligne, message: `micro-ROS sur ESP32 accepte les messages standard : « ${personnel.nom} » est un message personnel. Compilez les nœuds avec --cible ros2.` }];
    const l = LIMITES_MICRO_ROS;
    const parametres = new Set(ros.parametres.map((q) => q.noeud)).size;
    const laser = ros.recevoirs.find((r) => r.message === 'LaserScan') ?? ros.publications.find((p) => p.message === 'LaserScan');
    if (laser) return [{ gravite: 'erreur', ligne: 'ligne' in laser ? laser.ligne : m.ligne, message: `un balayage laser (LaserScan) ne passe pas par la liaison série de micro-ROS : lisez-le sur le Raspberry Pi (un fichier de nœuds, --cible ros2), qui envoie ses ordres à la carte.` }];
    const depasse = ros.noeuds.length > l.noeuds ? `${ros.noeuds.length} nœuds (${l.noeuds} au plus)`
      : ros.publications.length + 1 + parametres > l.editeurs ? `${ros.publications.length} publications (${l.editeurs - 1 - parametres} au plus)`
      : ros.recevoirs.length > l.abonnements ? `${ros.recevoirs.length} messages reçus (${l.abonnements} au plus)`
      : ros.services.length + 6 * parametres > l.services ? `${ros.services.length} services (${l.services - 6 * parametres} au plus, les paramètres en prennent 6 par nœud)` : undefined;
    if (depasse) return [{ gravite: 'erreur', ligne: ros.noeuds[0]?.ligne ?? m.ligne, message: `micro-ROS réserve sa mémoire au départ : ce micrologiciel demande ${depasse}.` }];
    if (prise) return [{ gravite: 'erreur', ligne: prise.ligne, message: `les nœuds ROS 2 parlent à l'agent micro-ROS par la liaison série UART0 de l'${carte.titre} (broches ${uart0.join(' et ')}) : « ${prise.nom} » prend la broche ${prise.numero} ; branchez-le ailleurs.` }];
  }
  const vus = new Set<string>();
  return ecrireProgramme(application, source, carte)
    .refus.filter((r) => {
      const cle = `${r.ligne}:${r.message}`;
      if (vus.has(cle)) return false;
      vus.add(cle);
      return true;
    })
    .map((r) => ({ gravite: 'erreur' as const, ligne: r.ligne || m.ligne, message: `cible carte : ${r.message}` }));
}

/** Le rapport de mémoire : chaque partie, et le total, comparé à ce que la carte offre. */
export function rapportMemoire(application: Application, source = 'micrologiciel.humalis'): string {
  const m = application.micrologiciel!;
  const carte = carteNommee(m.carte)!;
  const { memoire } = ecrireProgramme(application, source, carte);
  const total = memoire.reduce((s, x) => s + x.zone + x.pile, 0);
  return [
    `Mémoire réservée au démarrage (${carte.titre}) :`,
    ...memoire.map((x) => `- ${x.nom} : ${ko(x.zone)} de zone${x.pile ? ` + ${ko(x.pile)} de pile` : ''}`),
    `Total : ${ko(total)} sur ${ko(carte.memoire)}.`,
  ].join('\n');
}

/** Les fichiers du micrologiciel : la carte simulée, ou un projet ESP-IDF. */
/** Les limites de micro-ROS, les mêmes pour tout projet Humalis (une copie construite une fois sert à chacun). */
export const LIMITES_MICRO_ROS = { noeuds: 4, editeurs: 16, abonnements: 16, services: 24 };

/**
 * app-colcon.meta, écrit par le CMakeLists.txt du projet : le transport série, les limites, et le chemin de microcdr
 * donné au client XRCE-DDS (colcon ne le lui transmet pas toujours).
 */
function reglagesMicroRos(microRos?: string): string {
  const composant = microRos ? JSON.stringify(microRos) : '"${CMAKE_CURRENT_LIST_DIR}/managed_components/micro-ros__micro_ros_espidf_component"';
  const l = LIMITES_MICRO_ROS;
  const meta = `{"names":{"rmw_microxrcedds":{"cmake-args":["-DRMW_UXRCE_TRANSPORT=custom","-DRMW_UXRCE_MAX_NODES=${l.noeuds}","-DRMW_UXRCE_MAX_PUBLISHERS=${l.editeurs}","-DRMW_UXRCE_MAX_SUBSCRIPTIONS=${l.abonnements}","-DRMW_UXRCE_MAX_SERVICES=${l.services}","-DRMW_UXRCE_MAX_CLIENTS=1","-DRMW_UXRCE_MAX_HISTORY=4"]},"microxrcedds_client":{"cmake-args":["-DCMAKE_PREFIX_PATH=\${MICRO_ROS_COMPOSANT}/micro_ros_src/install"]}}}`;
  return [
    '# micro-ROS (les nœuds ROS 2) : ses réglages, lus par le composant dans app-colcon.meta.',
    `set(MICRO_ROS_COMPOSANT ${composant})`,
    `file(WRITE \${CMAKE_CURRENT_LIST_DIR}/app-colcon.meta "${meta.replace(/"/g, '\\"')}")`,
    '# Chaque paquet de micro-ROS trouve ceux déjà construits (colcon ne transmet pas toujours ce chemin).',
    'set(ENV{CMAKE_PREFIX_PATH} "${MICRO_ROS_COMPOSANT}/micro_ros_src/install:$ENV{CMAKE_PREFIX_PATH}")',
    '',
  ].join('\n');
}

/** Le registre ESP-IDF n'entre que dans le projet de carte. */
export function verifierPaquetsCarte(application: Application, cible: string): Diagnostic[] {
  return cible === 'carte' ? [] : (application.paquetsCarte ?? []).map((p) => ({
    gravite: 'erreur', ligne: p.ligne,
    message: `« paquet carte » ajoute le composant ESP-IDF « ${p.nom} » à un micrologiciel : compilez avec --cible carte.`,
  }));
}

/**
 * main/idf_component.yml : les composants téléchargés par idf.py. `microRos` : une copie de micro-ROS déjà sur la
 * machine (construite une fois, réutilisée par chaque projet) ; sinon celle du registre.
 */
function manifesteComposants(m: MicrologicielRI, paquets: NonNullable<Application['paquetsCarte']>, microRos?: string): string {
  const versions = new Map<string, string>();
  if (m.messagerie) versions.set('espressif/mqtt', '^1.1.0');
  const nomMicroRos = 'micro-ros/micro_ros_espidf_component';
  if (m.ros) versions.set(nomMicroRos, '^24');
  for (const p of paquets) versions.set(p.nom, `==${p.version}`);
  const l = ['# Produit par Humalis : les composants du registre ESP-IDF.', 'dependencies:'];
  for (const [nom, version] of versions) {
    if (nom === nomMicroRos && m.ros) {
      l.push(`  ${nom}:`, `    version: "${version}"`);
      if (microRos) l.push(`    override_path: ${JSON.stringify(microRos)}`);
    } else {
      l.push(`  ${nom}: "${version}"`);
    }
  }
  return `${l.join('\n')}\n`;
}

/**
 * `version` : le numéro de ce micrologiciel (« humalis compile … --version 3 »), le même que « humalis signer
 * … --version 3 ». La carte refuse dès sa sortie d'usine une mise à jour plus ancienne ou égale (anti-retour).
 */
export function genererMicrologiciel(application: Application, options: { nom: string; source: string; simulee: boolean; microRos?: string; version?: number }): Map<string, string> {
  const m = application.micrologiciel!;
  const carte = carteNommee(m.carte)!;
  const { code } = ecrireProgramme(application, options.source, carte);
  const rapport = rapportMemoire(application, options.source);
  const natifs = fichiersC(application);
  const sources = [...natifs.keys()].filter((f) => f.endsWith('.c'));
  const bibliotheques = bibliothequesDeclarees(application);
  const avecMaths = codeUtiliseMathsExactes(code);
  const humalisH = avecMaths ? `#ifndef H_MATHS_EXACTES\n#define H_MATHS_EXACTES 1\n#endif\n${HUMALIS_H}` : HUMALIS_H;
  const maths = avecMaths ? new Map(Object.entries(FICHIERS_MATHS_C)) : new Map<string, string>();
  const sourcesMaths = avecMaths ? [...SOURCES_MATHS_C] : [];
  // La mise à jour hybride : la vérification ML-DSA-65 (mldsa-native, avec sa licence) entre dans le projet.
  const mldsa = avecMiseAJour(m) ? fichiersMldsa((message) => console.error(message)) : new Map<string, string>();
  const version = options.version;
  if (version !== undefined && (!Number.isInteger(version) || version < 1 || version > 0xffffffff)) throw new Error('le numéro de version est un entier, au moins 1 (par exemple --version 3).');
  // Le plancher de l'anti-retour, et le repère que « humalis signer » relit dans le binaire.
  const avecVersion = (carte: string) => version === undefined ? carte : `#define HM_VERSION_PROPRE ${version}u\n#define HM_VERSION_TEXTE "${REPERE_VERSION}${version}"\n${carte}`;
  if (options.simulee) {
    // La vision d'un nœud ROS 2 joué sur la carte simulée (dans un monde simulé, Zone 5) : l'enveloppe OpenCV de la
    // cible ros2, liée par le lanceur (humalis lancer --monde).
    const visionSimulee: [string, string][] = carte.nom === 'ros2' && utiliseVision([m, application.fonctions]) ? [
      ['humalis-vision.h', HUMALIS_VISION_H],
      ['humalis-vision.cpp', HUMALIS_VISION_CPP],
      ['humalis-vision-c.h', C_VISION_H],
      ['humalis-vision-c.c', C_VISION_C],
    ] : [];
    return new Map([
      ...natifs,
      ...maths,
      ...mldsa,
      ...visionSimulee,
      ['programme.c', code],
      ['humalis.h', humalisH],
      ['humalis-carte.h', HUMALIS_CARTE_H],
      ['humalis.c', HUMALIS_C],
      ['carte-simulee.c', avecVersion(CARTE_SIMULEE_C)],
      ['Makefile', makefileSimule(options.source, [...natifs.keys(), ...maths.keys()], bibliotheques, mldsa.size > 0)],
      ['LISEZMOI.md', lisezmoiSimule(options.nom, options.source, carte, rapport)],
    ]);
  }
  // Un ordinateur sous Linux (ROS 2 Jazzy) : un paquet colcon et son Dockerfile.
  if (carte.nom === 'ros2') {
    const interfaces = produireInterfacesRos(m.ros!);
    const externes = [...new Set(Object.values(m.ros!.types).filter((t) => t.externe).map((t) => t.ros.split('/')[0]!))];
    const paquet = nomPaquetRos(options.nom, [...interfaces.dependances, ...externes]);
    const avecVision = utiliseVision([m, application.fonctions]);
    const fichiersVision: [string, string][] = avecVision ? [
      ['src/humalis-vision.h', HUMALIS_VISION_H],
      ['src/humalis-vision.cpp', HUMALIS_VISION_CPP],
      ['src/humalis-vision-c.h', C_VISION_H],
      ['src/humalis-vision-c.c', C_VISION_C],
    ] : [];
    return new Map([
      ...interfaces.fichiers,
      ...fichiersPaquetRos(paquet, options.source, interfaces.dependances, externes, sourcesMaths, avecVision),
      ...[...maths].map(([nom, contenu]): [string, string] => [`src/${nom}`, contenu]),
      ...fichiersVision,
      ['src/programme.c', code],
      ['src/humalis.h', humalisH],
      ['src/humalis-carte.h', HUMALIS_CARTE_H],
      ['src/humalis.c', HUMALIS_C],
      ['src/carte-ros2.c', produirePontMessages(CARTE_ROS2_C, m.ros)],
      ['LISEZMOI.md', lisezmoiRos(paquet, options.source, m)],
    ]);
  }
  const paquets = application.paquetsCarte ?? [];
  // Le gestionnaire ESP-IDF lie les dépendances du manifeste à « main ».
  const nomsGeres = new Set(paquets.flatMap(({ nom }) => [nom.split('/')[1]!, nom.replace('/', '__')]));
  if (m.messagerie) nomsGeres.add('mqtt').add('espressif__mqtt');
  if (m.ros) nomsGeres.add('micro_ros_espidf_component').add('micro-ros__micro_ros_espidf_component');
  const liens = bibliotheques.filter((b) => !nomsGeres.has(b));
  const nom = nomC(options.nom).replace(/_/g, '-') || 'micrologiciel';
  return new Map([
    ['CMakeLists.txt', `# Produit par Humalis depuis ${options.source} : le projet ESP-IDF du micrologiciel.\n# MINIMAL_BUILD : seuls les composants dont le micrologiciel se sert sont construits.\ncmake_minimum_required(VERSION 3.22)\n${m.ros ? reglagesMicroRos(options.microRos) : ''}include($ENV{IDF_PATH}/tools/cmake/project.cmake)\nidf_build_set_property(MINIMAL_BUILD ON)\nproject(${nom})\n`],
    ['sdkconfig.defaults', sdkconfig(m, carte)],
    ...[...natifs].map(([nom, contenu]): [string, string] => [`main/${nom}`, contenu]),
    ...[...maths].map(([nom, contenu]): [string, string] => [`main/${nom}`, contenu]),
    ...[...mldsa].map(([nom, contenu]): [string, string] => [`main/${nom}`, contenu]),
    ['main/CMakeLists.txt', cmakeMain(m, [...sources, ...sourcesMaths, ...(mldsa.size ? ['hm-mldsa.c'] : [])], liens)],
    ...(partitions(m) ? [['partitions.csv', partitions(m)!] as [string, string]] : []),
    // Les composants du registre d'Espressif : le client MQTT (la messagerie), micro-ROS (les nœuds ROS 2).
    ...(m.messagerie || m.ros || paquets.length ? [['main/idf_component.yml', manifesteComposants(m, paquets, options.microRos)] as [string, string]] : []),
    ['main/programme.c', code],
    ['main/humalis.h', humalisH],
    ['main/humalis-carte.h', HUMALIS_CARTE_H],
    ['main/humalis.c', HUMALIS_C],
    ['main/carte-esp32.c', avecVersion(produirePontMessages(CARTE_ESP32_C, m.ros))],
    ['LISEZMOI.md', lisezmoiEsp(options.nom, options.source, carte, rapport, m)],
  ]);
}

/**
 * main/CMakeLists.txt : seuls les pilotes dont le micrologiciel se sert (l'ADC n'est lié, et étalonné au démarrage, que
 * s'il y a une entrée analogique ; le LEDC que s'il y a une modulation).
 */
function cmakeMain(m: MicrologicielRI, sources: string[], bibliotheques: string[]): string {
  const adc = m.broches.some((b) => b.mode === 'analogique');
  const ledc = m.broches.some((b) => b.mode === 'modulation');
  const i2c = m.bus.some((b) => b.genre === 'i2c');
  const spi = m.bus.some((b) => b.genre === 'spi');
  const uart = m.bus.some((b) => b.genre === 'serie');
  const ri = JSON.stringify(m);
  const wifi = /"operation":"wifi"/.test(ri) || Boolean(m.messagerie);
  const ota = /"operation":"(mettreAJour|valider)"/.test(ri);
  const mqtt = Boolean(m.messagerie);
  const ble = Boolean(m.bluetooth);
  const pm = Boolean(m.sommeilLeger);
  const ros = Boolean(m.ros);
  const composants = ['esp_driver_gpio', 'nvs_flash', ...(ledc ? ['esp_driver_ledc'] : []), ...(adc ? ['esp_adc'] : []), ...(i2c ? ['esp_driver_i2c'] : []), ...(spi ? ['esp_driver_spi'] : []), ...(uart ? ['esp_driver_uart'] : []), ...(wifi ? ['esp_wifi', 'esp_netif', 'esp_event'] : []), ...(mqtt ? ['espressif__mqtt', 'mbedtls'] : []), ...(ota ? ['app_update', 'esp_http_client', 'mbedtls'] : []), ...(ble ? ['bt'] : []), ...(pm ? ['esp_pm'] : []), ...(ros ? ['pthread', 'esp_driver_uart', 'micro-ros__micro_ros_espidf_component'] : []), 'esp_timer'];
  const definitions = ['H_CARTE=1', 'H_SANS_SYSTEME=1', ...(adc ? ['HC_AVEC_ADC=1'] : []), ...(ledc ? ['HC_AVEC_LEDC=1'] : []), ...(i2c ? ['HC_AVEC_I2C=1'] : []), ...(spi ? ['HC_AVEC_SPI=1'] : []), ...(uart ? ['HC_AVEC_UART=1'] : []), ...(wifi ? ['HC_AVEC_WIFI=1'] : []), ...(mqtt ? ['HC_AVEC_MQTT=1'] : []), ...(ota ? ['HC_AVEC_OTA=1'] : []), ...(ble ? ['HC_AVEC_BLE=1'] : []), ...(pm ? ['HC_AVEC_PM=1'] : []), ...(ros ? ['HC_AVEC_ROS=1'] : [])];
  return `# Le micrologiciel : programme.c (produit), humalis.c (l'exécution), carte-esp32.c (la carte).
idf_component_register(
  SRCS "programme.c" "humalis.c" "carte-esp32.c"${sources.map((f) => ` "${f}"`).join('')}
  INCLUDE_DIRS "."
  PRIV_REQUIRES ${composants.filter((c) => !['espressif__mqtt', 'micro-ros__micro_ros_espidf_component'].includes(c)).join(' ')}${ros ? ' micro_ros_espidf_component' : ''}
)
${bibliotheques.length ? `target_link_libraries(\${COMPONENT_LIB} PRIVATE ${bibliotheques.join(' ')})
` : ''}target_compile_definitions(\${COMPONENT_LIB} PRIVATE ${definitions.join(' ')})
target_compile_options(\${COMPONENT_LIB} PRIVATE -std=gnu11 -ffp-contract=off -Wno-unused-function -Wno-format-truncation)
`;
}

/** Le micrologiciel se met-il à jour à distance ? */
export function avecMiseAJour(m: MicrologicielRI): boolean {
  return /"operation":"(mettreAJour|valider)"/.test(JSON.stringify(m));
}

/**
 * La table des partitions d'un micrologiciel connecté (4 Mo de flash) : deux emplacements de 1,875 Mo quand il se met à
 * jour à distance (l'un tourne, l'autre reçoit la version suivante), un seul de 3 Mo sinon.
 */
function partitions(m: MicrologicielRI): string | undefined {
  const connecte = Boolean(m.messagerie || m.bluetooth) || /"operation":"wifi"/.test(JSON.stringify(m)) || avecMiseAJour(m);
  if (!connecte) return undefined;
  const tete = ['# Produit par Humalis : la table des partitions (4 Mo de flash).', '# Nom,     Type, SousType, Début,    Taille'];
  if (avecMiseAJour(m)) {
    return [...tete, 'nvs,      data, nvs,      0x9000,   0x6000', 'otadata,  data, ota,      0xf000,   0x2000', 'phy_init, data, phy,      0x11000,  0x1000', 'ota_0,    app,  ota_0,    0x20000,  0x1e0000', 'ota_1,    app,  ota_1,    0x200000, 0x1e0000', ''].join('\n');
  }
  return [...tete, 'nvs,      data, nvs,      0x9000,   0x6000', 'phy_init, data, phy,      0xf000,   0x1000', 'factory,  app,  factory,  0x10000,  0x300000', ''].join('\n');
}

function sdkconfig(m: MicrologicielRI, carte: Carte): string {
  return [
    `# Produit par Humalis : les réglages du micrologiciel pour l'${carte.titre}.`,
    `CONFIG_IDF_TARGET="${carte.cibleIdf}"`,
    '# Les tâches se réveillent à la milliseconde près.',
    'CONFIG_FREERTOS_HZ=1000',
    '# Le démarrage tourne dans la tâche principale : sa pile.',
    `CONFIG_ESP_MAIN_TASK_STACK_SIZE=${MEMOIRE.pileDemarrage}`,
    '# Le chien de garde des tâches : réglé par le micrologiciel (chien de garde …).',
    'CONFIG_ESP_TASK_WDT_EN=y',
    `CONFIG_ESP_TASK_WDT_PANIC=${m.chienDeGarde ? 'y' : 'n'}`,
    '# Les variables propres à chaque tâche (_Thread_local).',
    'CONFIG_FREERTOS_THREAD_LOCAL_STORAGE_POINTERS=1',
    ...(partitions(m)
      ? ['# Le Wi-Fi, le Bluetooth et TLS dépassent la partition par défaut (1 Mo) : la table de partitions.csv, sur 4 Mo de flash.', 'CONFIG_ESPTOOLPY_FLASHSIZE_4MB=y', 'CONFIG_PARTITION_TABLE_CUSTOM=y', 'CONFIG_PARTITION_TABLE_CUSTOM_FILENAME="partitions.csv"', 'CONFIG_COMPILER_OPTIMIZATION_SIZE=y']
      : []),
    ...(avecMiseAJour(m) ? ['# La mise à jour à distance : le retour à l\'ancienne version si la nouvelle n\'est pas validée.', 'CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE=y'] : []),
    ...(m.bluetooth ? ['# Le Bluetooth LE, par NimBLE.', 'CONFIG_BT_ENABLED=y', 'CONFIG_BT_NIMBLE_ENABLED=y', 'CONFIG_BT_BLUEDROID_ENABLED=n'] : []),
    ...(m.sommeilLeger ? ['# Le sommeil léger automatique.', 'CONFIG_PM_ENABLE=y', 'CONFIG_FREERTOS_USE_TICKLESS_IDLE=y'] : []),
    ...(m.ros
      ? [
          '# Les nœuds ROS 2 : micro-ROS sur Micro XRCE-DDS, par la liaison série UART0 (l\'agent est de l\'autre côté).',
          'CONFIG_MICRO_ROS_ESP_XRCE_DDS_MIDDLEWARE=y',
          'CONFIG_MICRO_ROS_ESP_UART_TRANSPORT=y',
          ...(carte.nom === 'esp32-s3'
            ? ['# Le journal passe par l\'USB de la carte (USB Serial/JTAG) : UART0 est à l\'agent.', 'CONFIG_ESP_CONSOLE_USB_SERIAL_JTAG=y']
            : ['# L\'ESP32 d\'origine n\'a qu\'une console série : UART0 est à l\'agent, le journal se tait.', 'CONFIG_ESP_CONSOLE_NONE=y']),
        ]
      : []),
    '',
  ].join('\n');
}

function makefileSimule(source: string, natifs: string[], bibliotheques: string[], mldsa = false): string {
  // La mise à jour : hm-mldsa.c (mldsa-native) vérifie ML-DSA-65 comme sur la carte.
  if (mldsa) natifs = [...natifs, 'hm-mldsa.c'];
  const ota = mldsa ? ' -DHC_AVEC_OTA' : '';
  return `# Produit par Humalis depuis ${source} : le micrologiciel sur la carte simulée.
#   make                         compile
#   ./micrologiciel scenario.txt lance, avec un scénario (les entrées et la fin)
CC ?= cc
CFLAGS ?= -O2 -std=c11 -ffp-contract=off -Wall -pthread

micrologiciel: programme.c humalis.c humalis.h humalis-carte.h carte-simulee.c${natifs.map((f) => ` ${f}`).join('')}
\t$(CC) $(CFLAGS) -DH_CARTE -DH_CARTE_SIMULEE${ota} -I. -o micrologiciel programme.c humalis.c carte-simulee.c${natifs.filter((f) => f.endsWith('.c')).map((f) => ` ${f}`).join('')} -lm${bibliotheques.filter((b) => b !== 'm').map((b) => ` -l${b}`).join('')}

clean:
\trm -f micrologiciel

.PHONY: clean
`;
}

const SCENARIO = `\`\`\`
# Les entrées, à leur heure (les lignes peuvent être dans le désordre).
0 ms : sonde a 1,65 volts
120 ms : bouton descend
130 ms : bouton monte
# Les bus : les registres d'un composant i2c, ce qu'une liaison série reçoit.
0 ms : capteurs a 0x76, registre 0xD0 = [0x60]
500 ms : gps recoit "$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47"
600 ms : air recoit [0x42, 0x4D]
# Le réseau, la messagerie, le téléphone, le serveur des mises à jour (un fichier de cette machine, signé).
1 seconde : wifi se coupe
2 secondes : wifi revient
2 secondes : messagerie station/commandes recoit "dors"
3 secondes : bluetooth ecrit intervalle = 30
0 ms : serveur "https://maj.exemple/station.signe.bin" sert "station.signe.bin"
fin a 3 secondes
\`\`\``;

function lisezmoiSimule(nom: string, source: string, carte: Carte, rapport: string): string {
  return `# ${nom} — carte simulée

Le micrologiciel produit par Humalis depuis \`${source}\`, compilé pour cette machine : il tourne avec un temps
virtuel, comme sur l'${carte.titre}, sans matériel.

\`\`\`sh
make
./micrologiciel scenario.txt
\`\`\`

Le scénario donne les entrées (une entrée monte ou descend ; une entrée analogique prend une tension ; les bus, le
réseau, le téléphone et le serveur, quand le micrologiciel s'en sert) et la fin (10 secondes sans « fin a … ») :

${SCENARIO}

Chaque ligne du journal porte son temps : \`[120 ms] led : haut\`. Seules les attentes font avancer le temps : le
temps de calcul n'est pas mesuré (une échéance se dépasse par une attente).

${rapport}
`;
}

/** Ce que le micrologiciel connecté demande à celui qui le livre : le secret, la messagerie, la signature. */
function noteConnectee(m: MicrologicielRI): string {
  const l: string[] = [];
  if (m.variables.some((v) => v.secret)) {
    l.push(
      '**Les variables « en secret »** sont rangées dans la flash (NVS). Elles ne sont chiffrées que si le chiffrement de la',
      'flash est activé : `idf.py menuconfig`, puis « Security features » → « Enable flash encryption on boot » (et',
      '« NVS encryption »). Ce réglage écrit une clé dans les fusibles de la carte : il est **irréversible**, c\'est pourquoi',
      'Humalis ne l\'active pas de lui-même. Activez-le avant de livrer une carte qui garde un mot de passe.',
      '',
    );
  }
  if (m.messagerie) l.push('**La messagerie** emploie le client MQTT d\'Espressif (`main/idf_component.yml`, version 1.x) : la première construction le télécharge depuis le registre d\'Espressif.', '');
  if (avecMiseAJour(m)) l.push(...lisezmoiMiseAJour());
  if (m.ros) {
    l.push(
      '**Les nœuds ROS 2** passent par micro-ROS : la carte parle à un agent par sa liaison série UART0, à 115 200 bauds.',
      'Cette version accepte les messages standard de la bibliothèque micro-ROS. Un type personnel demande une reconstruction de cette bibliothèque et doit tourner dans un nœud Linux avec cette version de Humalis.',
      'Sur l\'ordinateur ou le Raspberry Pi qui fait tourner ROS 2 :',
      '',
      '```sh',
      'docker run -it --rm -v /dev:/dev --privileged --net=host microros/micro-ros-agent:jazzy serial --dev /dev/ttyUSB0 -b 115200',
      '```',
      '',
      '(ou `ros2 run micro_ros_agent micro_ros_agent serial --dev /dev/ttyUSB0 -b 115200`). La carte attend l\'agent, crée ses',
      'nœuds dès qu\'il répond, et les recrée s\'il disparaît puis revient ; tant qu\'aucun ordre n\'arrive, sa supervision',
      'garde les moteurs arrêtés. Sur l\'ESP32-S3, le journal passe par le port USB de la carte ; sur l\'ESP32 d\'origine, il se',
      'tait.',
      '',
      'La première construction compile micro-ROS (plusieurs minutes). Il lui faut, dans l\'environnement Python d\'ESP-IDF :',
      '',
      '```sh',
      '. $IDF_PATH/export.sh',
      'pip3 install catkin_pkg colcon-common-extensions lark "colcon-cmake==0.2.28"',
      'export VIRTUAL_ENV="$IDF_PYTHON_ENV_PATH"   # CMake prend ce Python-là pour les paquets ROS 2',
      '```',
      '',
      '(colcon-cmake 0.2.30 ne transmet pas le chemin de microcdr au client XRCE-DDS : la 0.2.28 le fait.)',
      '`HUMALIS_MICRO_ROS` désigne une copie déjà construite (git clone -b jazzy',
      'https://github.com/micro-ROS/micro_ros_espidf_component), réutilisée par chaque projet.',
      '',
    );
  }
  return l.length ? `\n${l.join('\n')}` : '';
}

/** La mise à jour signée en hybride, l'anti-retour, et ce que Secure Boot, le chiffrement de la flash et les eFuses ajoutent. */
function lisezmoiMiseAJour(): string[] {
  return [
    '## La mise à jour à distance, signée en hybride',
    '',
    'Le fichier que la carte télécharge porte deux signatures, ECDSA P-256 et ML-DSA-65 (FIPS 204, post-quantique) : la',
    'carte n\'installe que si **les deux** tiennent. Si l\'une tombe un jour (un ordinateur quantique pour ECDSA, une faille',
    'pour ML-DSA), l\'autre protège encore.',
    '',
    '```sh',
    'humalis signer cles cles-station                                # une fois',
    'humalis compile <nom>.humalis --cible carte --sortie . --version 2  # à chaque version, le même numéro',
    'humalis signer build/<nom>.bin --cle cles-station --version 2   # puis la signature',
    '```',
    '',
    '- `cles-station/cle-publique.pem` contient les deux clés publiques : son texte va dans « signee par ». Les deux clés',
    '  privées (`cle-privee.pem`, `cle-privee-ml-dsa.pem`) restent hors du dépôt.',
    '- `--version` : un entier qui monte à chaque version, le même à la compilation et à la signature (« humalis signer »',
    '  refuse un autre numéro). La carte refuse un numéro plus petit que le sien (une ancienne version, même bien signée,',
    '  qu\'un serveur ou un réseau lui resservirait), et ne réinstalle pas le même, dès sa sortie d\'usine.',
    '- La carte lit l\'en-tête d\'abord (format, algorithmes, clés, longueur, numéro) et refuse sans rien écrire ; puis le',
    '  micrologiciel arrive en flux dans la partition libre, et rien n\'est installé tant que les deux signatures ne',
    '  tiennent pas. Ce qu\'elle accepte vient de la clé écrite dans le programme, jamais du fichier.',
    '- Un numéro plus haut n\'est retenu (dans la flash, NVS) que lorsque la nouvelle version a démarré et appelé « valider la mise a',
    '  jour » : si elle échoue, la carte revient à l\'ancienne et la même version peut être réessayée.',
    `- La vérification ML-DSA-65 vient de mldsa-native ${VERSION_MLDSA_NATIVE} (\`main/mldsa-native/\`, licence Apache-2.0, ISC ou MIT :`,
    '  voir `main/mldsa-native/LICENSE`) : environ 10 ko de tas pendant la vérification, rendus ensuite. Le journal donne le',
    '  temps de chaque empreinte et de chaque vérification, le tas et la pile. Donnez à la tâche qui met à jour au moins',
    '  16 ko de pile (« memoire 16 kilooctets ») : le client HTTPS et TLS en prennent la plus grande part, ML-DSA environ 2 ko.',
    '- Une clé ECDSA seule dans « signee par » : l\'ancien format (un projet pas encore passé à l\'hybride). Une carte qui a',
    '  déjà reçu une mise à jour hybride le refuse.',
    '',
    '**Les cartes déjà livrées** (avant le format hybride) ne savent vérifier que l\'ancien format, ECDSA seul. Elles passent',
    'à l\'hybride par **une dernière mise à jour classique** : construisez le micrologiciel dont « signee par » contient les',
    'deux clés (`humalis signer cles` complète un ancien dossier sans toucher à sa clé ECDSA), signez-le avec',
    '`humalis signer build/<nom>.bin --cle cles-station --classique`, et servez-le une fois. Ensuite, chaque mise à jour est',
    'hybride, et la carte refuse l\'ancien format. Cette dernière mise à jour classique ne vaut que tant que la signature',
    'classique est sûre : faites-la tôt, et fixez-vous une date après laquelle plus rien n\'est signé en classique.',
    '',
    '**Ce que la flash (NVS) ne protège pas.** L\'anti-retour de Humalis arrête une ancienne version servie à distance. Il',
    'n\'arrête pas quelqu\'un qui tient la carte : il peut effacer la NVS, ou écrire un autre micrologiciel par le port série.',
    'ESP-IDF a trois protections matérielles de plus, que Humalis **n\'active pas de lui-même**, car chacune écrit dans les',
    'eFuses de la puce : c\'est **irréversible** (essayez d\'abord sur une carte de rechange).',
    '',
    '| Protection (`idf.py menuconfig`) | Ce qu\'elle protège | Ce qu\'elle ne protège pas |',
    '|---|---|---|',
    '| Secure Boot v2 (« Security features » → « Enable hardware Secure Boot in bootloader ») | Le chargeur de démarrage ne lance qu\'un micrologiciel signé par votre clé (RSA-3072 sur l\'ESP32-S3) : un micrologiciel étranger écrit par le port série ne démarre pas. | Le retour à une ancienne version signée ; la lecture de la flash ; et sa signature RSA est classique, pas post-quantique. |',
    '| Chiffrement de la flash (« Enable flash encryption on boot », et « NVS encryption ») | La lecture du micrologiciel, de la NVS et des variables « en secret » par quelqu\'un qui lit la puce de flash. | Le lancement d\'un autre micrologiciel (le rôle de Secure Boot) ; le retour à une ancienne version. |',
    '| Anti-retour matériel (« Bootloader config » → « Enable app anti-rollback support », `CONFIG_BOOTLOADER_APP_SECURE_VERSION`) | Le chargeur refuse un micrologiciel dont le numéro de sécurité est plus petit que celui des eFuses, même écrit par le port série. | Rien sans Secure Boot (un chargeur étranger l\'ignore). Le compteur n\'a que 16 positions sur l\'ESP32-S3 : montez-le pour une faille corrigée, pas à chaque version (ce numéro est distinct de `--version`). |',
    '',
  ];
}

function lisezmoiEsp(nom: string, source: string, carte: Carte, rapport: string, m: MicrologicielRI): string {
  return `# ${nom}

Le micrologiciel produit par Humalis depuis \`${source}\`, pour l'${carte.titre} : un projet ESP-IDF.

\`\`\`sh
. $IDF_PATH/export.sh
idf.py set-target ${carte.cibleIdf}
idf.py build
idf.py -p /dev/cu.usbserial-0001 flash monitor
\`\`\`

- \`main/programme.c\` : le micrologiciel ; chaque tâche, chaque interruption et le démarrage sont une fonction C ;
- \`main/humalis.c\`, \`main/humalis.h\` : l'exécution (les valeurs, les zones, les tâches) ;
- \`main/carte-esp32.c\` : la carte (FreeRTOS, GPIO, LEDC, ADC, minuteries, chien de garde).

Chaque tâche a sa zone et sa pile, réservées au démarrage : rien n'est réservé ensuite. Une interruption ne fait que
déposer son numéro dans une file : la tâche des événements (priorité 20) joue son bloc.

Sans carte, le QEMU d'Espressif (\`idf_tools.py install qemu-xtensa\`, puis \`idf.py qemu monitor\`) fait tourner le
démarrage, les tâches, les minuteries et le journal ; il n'émule pas l'entrée analogique (l'ADC).
${noteConnectee(m)}
${rapport}
`;
}
