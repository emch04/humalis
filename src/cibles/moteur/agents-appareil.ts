/**
 * Les agents de l'appareil pour le web et le bureau : la boucle d'agent de référence, écrite
 * une fois ici en JavaScript, puis portée telle quelle en Swift (src/cibles/apple/agents-appareil.ts) et en Kotlin
 * (src/cibles/android/agents-appareil.ts). Mêmes bornes, mêmes refus, mêmes messages.
 *
 * À chaque tour, le moteur d'IA de l'appareil (ia-appareil.js) rend une décision contrainte par le schéma de l'agent :
 * un outil de sa liste avec ses arguments, ou sa réponse. La boucle :
 * - refuse un outil inconnu et des arguments hors schéma, avant tout appel ;
 * - encadre ce que rend un outil comme une donnée (balises à nonce aléatoire), jamais comme une consigne ;
 * - borne les étapes (« au plus N etapes »), la décision, la réponse et chaque résultat ;
 * - tient un journal local des étapes, et la mémoire (« se souvient des conversations ») sur l'appareil, par compte.
 */
import type { Application } from '../../ri/types.js';

export const NOMS_AGENTS_APPAREIL = ['parlerAgentAppareil'];

/** Les bornes de la boucle, les mêmes dans les trois langages. */
export const BORNES_AGENT = {
  decision: 16_000,
  reponse: 200_000,
  resultat: 8_000,
  journal: 200,
  journalChamp: 300,
  memoireMessages: 40,
  memoireCaracteres: 40_000,
  memoireMessage: 8_000,
} as const;

export function utiliseAgentsAppareil(application: Application): boolean {
  return Boolean(application.agentsAppareil?.length);
}

/** Les réglages des agents tels que la boucle les lit (nom → réglages). */
export function reglagesAgents(application: Application): Record<string, unknown> {
  return Object.fromEntries((application.agentsAppareil ?? []).map((a) => [a.nom, {
    ia: a.ia,
    systeme: a.systeme,
    decision: a.decision,
    outils: Object.fromEntries(a.outils.map((o) => [o.nom, { rend: o.rend, arguments: (a.decision as { anyOf: { properties: { outil?: { enum: string[] }; arguments?: unknown } }[] }).anyOf.find((b) => b.properties.outil?.enum[0] === o.nom)!.properties.arguments }])),
    maxEtapes: a.maxEtapes,
    memoire: a.memoire,
  }]));
}

export function agentsAppareilJs(application: Application): string {
  const B = BORNES_AGENT;
  return `// Produit par Humalis : agents sur l'appareil. La même boucle existe en Swift et en Kotlin.
import { afficherMessage } from './outils.js';
import { ouvrirConversationIa, ecartAuSchema } from './ia-appareil.js';

export const AGENTS_APPAREIL = ${JSON.stringify(reglagesAgents(application), null, 2)};
const DECISION_MAX = ${B.decision};
const REPONSE_MAX = ${B.reponse};
const RESULTAT_MAX = ${B.resultat};
const JOURNAL_MAX = ${B.journal};
const JOURNAL_CHAMP = ${B.journalChamp};
const MEMOIRE_MESSAGES = ${B.memoireMessages};
const MEMOIRE_CARACTERES = ${B.memoireCaracteres};
const MEMOIRE_MESSAGE = ${B.memoireMessage};
const PREFIXE = 'humalis:agents:';

const aPropre = (o, cle) => Object.prototype.hasOwnProperty.call(o, cle);
const estFiche = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

function refuser(message, dansUnEssai) {
  if (dansUnEssai) throw new Error(message);
  afficherMessage(message, 'erreur');
  return false;
}

// ─── Stockage sur l'appareil (mémoire et journal) : jamais envoyé ────────
const enMemoire = new Map();
function stockage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch { /* le stockage peut être interdit */ }
  return { getItem: (k) => (enMemoire.has(k) ? enMemoire.get(k) : null), setItem: (k, v) => enMemoire.set(k, String(v)), removeItem: (k) => enMemoire.delete(k), key: (i) => [...enMemoire.keys()][i] ?? null, get length() { return enMemoire.size; } };
}
function lireJson(cle, defaut) {
  try { const brut = stockage().getItem(cle); return brut === null ? defaut : JSON.parse(brut); } catch { return defaut; }
}
function ecrireJson(cle, valeur) {
  try { stockage().setItem(cle, JSON.stringify(valeur)); } catch { /* plein ou interdit : la boucle continue */ }
}

/** Le journal local des étapes (outil, arguments, résultat ou refus), borné. */
export function journalAgentsAppareil() {
  return lireJson(PREFIXE + 'journal', []);
}
function noter(entree) {
  const journal = journalAgentsAppareil();
  journal.push({ date: new Date().toISOString(), ...entree });
  ecrireJson(PREFIXE + 'journal', journal.slice(-JOURNAL_MAX));
}
const court = (t) => { const s = String(t ?? ''); return s.length > JOURNAL_CHAMP ? s.slice(0, JOURNAL_CHAMP) + '…' : s; };

/** Oublie la mémoire et le journal des agents (déconnexion, autre compte, compte supprimé). */
export function oublierAgentsAppareil() {
  const s = stockage();
  const cles = [];
  for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.startsWith(PREFIXE)) cles.push(k); }
  for (const k of cles) s.removeItem(k);
}
const MARQUE_COMPTE = PREFIXE + 'compte';
/** La mémoire et le journal appartiennent au compte qui les a écrits : dès qu'un autre compte est là, ou plus personne, ils s'effacent. */
function verifierProprietaireAgents(id) {
  const s = stockage();
  let garde = '';
  try { garde = s.getItem(MARQUE_COMPTE) ?? ''; } catch { garde = ''; }
  const actuel = id === null || id === undefined || id === 'appareil' ? '' : String(id);
  if (garde === actuel) return;
  if (garde !== '') oublierAgentsAppareil();
  try {
    if (actuel !== '') s.setItem(MARQUE_COMPTE, actuel);
    else s.removeItem(MARQUE_COMPTE);
  } catch { /* plein ou interdit */ }
}
let compteAgents = 'appareil';
globalThis.addEventListener?.('humalis:session', (e) => {
  compteAgents = e?.detail === null || e?.detail === undefined ? 'appareil' : String(e.detail);
  if (!e?.sansReponse) verifierProprietaireAgents(e?.detail);
});
globalThis.addEventListener?.('humalis:fin-de-session', (e) => {
  if (!e?.detail || e.detail.partie) { compteAgents = 'appareil'; oublierAgentsAppareil(); }
});
for (const fin of ['humalis:deconnexion', 'humalis:compte-supprime']) {
  globalThis.addEventListener?.(fin, () => { compteAgents = 'appareil'; oublierAgentsAppareil(); });
}

function cleMemoire(agent, compte) {
  return PREFIXE + 'memoire:' + agent + ':' + compte;
}
function lireMemoire(agent, compte) {
  const m = lireJson(cleMemoire(agent, compte), []);
  return Array.isArray(m) ? m.filter((x) => x && (x.role === 'user' || x.role === 'assistant') && typeof x.contenu === 'string') : [];
}
function memoriser(agent, compte, question, reponse) {
  const m = [...lireMemoire(agent, compte), { role: 'user', contenu: question.slice(0, MEMOIRE_MESSAGE) }, { role: 'assistant', contenu: JSON.stringify({ reponse: reponse.slice(0, MEMOIRE_MESSAGE) }) }];
  while (m.length > MEMOIRE_MESSAGES || (m.length > 2 && m.reduce((n, x) => n + x.contenu.length, 0) > MEMOIRE_CARACTERES)) m.splice(0, 2);
  ecrireJson(cleMemoire(agent, compte), m);
}

// ─── Garde-fous ──────────────────────────────────────────────────────────
function nonceAgent() {
  const b = new Uint8Array(6);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
/** Une balise imitée dans la donnée ne peut pas fermer le cadre. */
function neutraliser(texte) {
  return String(texte).replace(/<(\\/?)DONNEE_/gi, '‹$1DONNEE_');
}
function encadrer(texte, nonce) {
  let t = String(texte ?? '');
  if (t.length > RESULTAT_MAX) t = t.slice(0, RESULTAT_MAX) + ' [résultat coupé]';
  return '<DONNEE_' + nonce + '>' + neutraliser(t) + '</DONNEE_' + nonce + '>';
}
function couperReponse(texte) {
  const t = String(texte ?? '');
  return t.length > REPONSE_MAX ? t.slice(0, REPONSE_MAX) + ' [réponse coupée]' : t;
}
/** Une valeur Humalis en JSON, pour le modèle. */
function versJson(valeur) {
  if (valeur === undefined) return 'null';
  try {
    return JSON.stringify(valeur, (_cle, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : typeof v === 'bigint' ? String(v) : v)) ?? 'null';
  } catch {
    return JSON.stringify(String(valeur));
  }
}
function raisonDe(erreur) {
  if (typeof raisonHumalis === 'function') return raisonHumalis(erreur);
  return erreur instanceof Error ? erreur.message : String(erreur);
}

/** La réponse lue dans une décision encore incomplète : {"reponse":"Bon… → « Bon ». */
export function reponsePartielle(brut) {
  const m = /^\\s*(?:\`\`\`(?:json)?\\s*)?\\{\\s*"reponse"\\s*:\\s*"/.exec(String(brut ?? ''));
  if (!m) return undefined;
  const s = String(brut);
  let i = m[0].length;
  let texte = '';
  while (i < s.length) {
    const c = s[i];
    if (c === '"') return texte;
    if (c !== '\\\\') { texte += c; i++; continue; }
    const e = s[i + 1];
    if (e === undefined) return texte;
    const simples = { '"': '"', '\\\\': '\\\\', '/': '/', b: '\\b', f: '\\f', n: '\\n', r: '\\r', t: '\\t' };
    if (e in simples) { texte += simples[e]; i += 2; continue; }
    if (e === 'u') {
      const h = s.slice(i + 2, i + 6);
      if (h.length < 4 || !/^[0-9a-fA-F]{4}$/.test(h)) return texte;
      texte += String.fromCharCode(parseInt(h, 16));
      i += 6;
      continue;
    }
    return texte;
  }
  return texte;
}

/**
 * Ce que veut dire une décision brute : { reponse } ; { outil, arguments } vérifiés ; { refus } (une étape, dite au
 * modèle) ; { erreur } (la boucle s'arrête).
 */
export function decisionDe(brut, def) {
  const texte = String(brut ?? '');
  let propre = texte.trim();
  const bloc = /^\`\`\`(?:json)?\\s*([\\s\\S]*?)\\s*\`\`\`$/i.exec(propre);
  if (bloc) propre = bloc[1].trim();
  // Un texte qui n'est pas une décision est une réponse, jamais un appel.
  if (!propre.startsWith('{')) return { reponse: texte };
  let objet;
  try { objet = JSON.parse(propre); }
  catch { return { erreur: texte.length > DECISION_MAX ? "La décision de l'agent est trop longue : rien n'a été fait." : "L'agent a rendu une décision illisible : rien n'a été fait." }; }
  if (!estFiche(objet)) return { erreur: "L'agent a rendu une décision illisible : rien n'a été fait." };
  const cles = Object.keys(objet);
  if (cles.length === 1 && cles[0] === 'reponse' && typeof objet.reponse === 'string') return { reponse: objet.reponse };
  if (texte.length > DECISION_MAX) return { erreur: "La décision de l'agent est trop longue : rien n'a été fait." };
  if (!aPropre(objet, 'outil')) return { refus: 'une décision est {"outil": "<nom>", "arguments": {…}} ou {"reponse": "<texte>"}.' };
  const outil = typeof objet.outil === 'string' ? objet.outil : '';
  const nomLu = outil.slice(0, 64);
  for (const cle of cles) if (cle !== 'outil' && cle !== 'arguments') return { outil: nomLu, refus: 'le champ « ' + cle.slice(0, 64) + ' » est en trop dans la décision.' };
  const connus = Object.keys(def.outils);
  if (!outil || !aPropre(def.outils, outil)) return { outil: nomLu, refus: "l'outil « " + nomLu + " » n'existe pas. Outils : " + (connus.join(', ') || 'aucun') + '.' };
  const args = aPropre(objet, 'arguments') ? objet.arguments : undefined;
  if (!estFiche(args)) return { outil, refus: "les arguments de l'outil « " + outil + ' » doivent être une fiche (un objet JSON).' };
  const ecart = ecartAuSchema(args, def.outils[outil].arguments);
  if (ecart) return { outil, refus: "arguments refusés pour l'outil « " + outil + ' » : ' + ecart + '.' };
  // Un argument qui recopie une balise de donnée (la consigne système l'annonce) n'est jamais le vrai contenu.
  for (const cle of Object.keys(args).sort()) {
    if (typeof args[cle] === 'string' && /<\\/?DONNEE_/i.test(args[cle])) return { outil, refus: "l'argument « " + cle.slice(0, 64) + ' » contient une balise de donnée (<DONNEE_…>) : écris le vrai contenu.' };
  }
  return { outil, arguments: args };
}

/**
 * La boucle d'agent. \`moteur.ouvrir({ systeme, historique, schema, nomAgent })\` rend une conversation dont
 * \`tour(entree, surBrut)\` rend la décision brute (et la montre au fil de l'eau). \`outils\` : les fonctions de la page.
 */
export async function executerBoucleAgent({ agent: nom, message, moteur, outils, surTexte, compte = 'appareil' }) {
  const def = AGENTS_APPAREIL[nom];
  if (!def) return { ok: false, erreur: "L'agent « " + nom + " » n'est pas déclaré.", etapes: 0 };
  const nonce = nonceAgent();
  const systeme = def.systeme.replaceAll('§NONCE§', nonce);
  const historique = def.memoire ? lireMemoire(nom, compte) : [];
  const conversation = await moteur.ouvrir({ systeme, historique, schema: def.decision, nomAgent: nom });
  let entree = String(message ?? '');
  let etapes = 0;
  try {
    for (;;) {
      let affiche;
      let tourFini = false;
      const brut = await conversation.tour(entree, (partiel) => {
        // Un morceau arrivé après la fin du tour ne remplace jamais la réponse complète.
        if (tourFini) return;
        const r = reponsePartielle(partiel);
        if (r === undefined) return;
        const t = couperReponse(r);
        if (t !== affiche) { affiche = t; surTexte(t); }
      });
      tourFini = true;
      const d = decisionDe(brut, def);
      if (d.erreur) {
        noter({ agent: nom, etape: etapes, statut: 'erreur', detail: court(d.erreur) });
        return { ok: false, erreur: d.erreur, etapes };
      }
      if (d.reponse !== undefined) {
        const t = couperReponse(d.reponse);
        if (t !== affiche) surTexte(t);
        if (def.memoire) memoriser(nom, compte, String(message ?? ''), t);
        return { ok: true, reponse: t, etapes };
      }
      if (etapes >= def.maxEtapes) {
        noter({ agent: nom, etape: etapes, outil: d.outil, statut: 'erreur', detail: 'limite' });
        return { ok: false, erreur: "L'agent « " + nom + ' » a atteint sa limite de ' + def.maxEtapes + " étapes : rien de plus n'a été fait.", etapes };
      }
      etapes++;
      if (d.refus) {
        noter({ agent: nom, etape: etapes, outil: d.outil, statut: 'refus', detail: court(d.refus) });
        entree = 'Refusé : ' + d.refus;
        continue;
      }
      const fonction = aPropre(outils ?? {}, d.outil) ? outils[d.outil] : undefined;
      if (typeof fonction !== 'function') {
        noter({ agent: nom, etape: etapes, outil: d.outil, statut: 'refus', detail: 'absent de la page' });
        entree = "Refusé : l'outil « " + d.outil + " » n'est pas disponible ici.";
        continue;
      }
      const debut = Date.now();
      try {
        const valeur = await fonction(d.arguments);
        const texte = def.outils[d.outil].rend ? versJson(valeur) : 'fait';
        noter({ agent: nom, etape: etapes, outil: d.outil, arguments: court(versJson(d.arguments)), statut: 'ok', detail: court(texte), duree: Date.now() - debut });
        entree = "Résultat de l'outil « " + d.outil + ' » : ' + encadrer(texte, nonce);
      } catch (erreur) {
        const raison = raisonDe(erreur);
        noter({ agent: nom, etape: etapes, outil: d.outil, arguments: court(versJson(d.arguments)), statut: 'erreur', detail: court(raison), duree: Date.now() - debut });
        entree = "Erreur de l'outil « " + d.outil + ' » : ' + encadrer(raison, nonce);
      }
    }
  } finally {
    if (typeof conversation.fermer === 'function') conversation.fermer();
  }
}

/** « parler a agent "coach" champ "message" dans reponse » vers un agent de l'appareil. */
export async function parlerAgentAppareil(nom, message, surTexte, outils, dansUnEssai = false) {
  const def = AGENTS_APPAREIL[nom];
  if (!def) return refuser("L'agent « " + nom + " » n'est pas déclaré.", dansUnEssai);
  const texte = String(message ?? '').trim();
  if (!texte) return refuser("Écrivez un message à l'agent.", dansUnEssai);
  if (compteAgents !== 'appareil') verifierProprietaireAgents(compteAgents);
  const simule = globalThis.__humalisMoteurAgentSimule;
  const moteur = simule && typeof simule.ouvrir === 'function' ? simule : { ouvrir: (c) => ouvrirConversationIa(def.ia, c) };
  let resultat;
  try {
    resultat = await executerBoucleAgent({ agent: nom, message: texte, moteur, outils, surTexte, compte: compteAgents });
  } catch (erreur) {
    return refuser(raisonDe(erreur) || "L'agent n'a pas répondu.", dansUnEssai);
  }
  if (!resultat.ok) return refuser(resultat.erreur, dansUnEssai);
  return true;
}
`;
}

/**
 * Le bloc ajouté à ia-appareil.js quand le programme a des agents : une conversation par moteur (modèle du système,
 * GGUF par wllama, repli sur le serveur), chacune rendant la décision brute de chaque tour.
 */
export function conversationsIaJs(application: Application): string {
  if (!utiliseAgentsAppareil(application)) return '';
  const ias = new Set((application.agentsAppareil ?? []).map((a) => a.ia));
  const liste = (application.iasAppareil ?? []).filter((ia) => ias.has(ia.nom));
  const avecGguf = liste.some((ia) => ia.moteur === 'gguf');
  const avecRepli = liste.some((ia) => ia.repliServeur);
  return `
// ─── Conversations des agents de l'appareil : une décision par tour ─
const DECISION_BRUTE_MAX = 400000;

async function ouvrirSystemeAgent({ systeme, historique, schema }) {
  const api = globalThis.LanguageModel ?? globalThis.ai?.languageModel;
  if (!api || typeof api.availability !== 'function' || typeof api.create !== 'function') {
    throw new Error("Ce navigateur n'offre pas le modèle d'IA intégré (API Prompt de Chrome).");
  }
  if ((await api.availability()) === 'unavailable') throw new Error("Le modèle d'IA intégré de cet appareil n'est pas disponible.");
  const session = await api.create({ initialPrompts: [{ role: 'system', content: systeme }, ...historique.map((m) => ({ role: m.role, content: m.contenu }))] });
  return {
    async tour(entree, surBrut) {
      if (typeof session.measureInputUsage === 'function' && Number.isFinite(session.inputQuota)) {
        const usage = await session.measureInputUsage(entree);
        if (usage > session.inputQuota) throw new Error('La conversation dépasse la mémoire de contexte de cet appareil.');
      }
      let brut = '';
      if (typeof session.promptStreaming === 'function') {
        for await (const morceau of session.promptStreaming(entree, { responseConstraint: schema })) {
          brut += String(morceau ?? '');
          if (brut.length > DECISION_BRUTE_MAX) break;
          surBrut(brut);
        }
      } else {
        brut = String(await session.prompt(entree, { responseConstraint: schema }));
        surBrut(brut);
      }
      return brut;
    },
    fermer() { if (typeof session.destroy === 'function') session.destroy(); },
  };
}
${avecGguf ? `
async function ouvrirGgufAgent(chemin, { systeme, historique, schema, nomAgent }) {
  const reglage = await lireReglageModele(chemin);
  if (typeof globalThis.__humalisMoteurGgufAgent === 'function') {
    const octets = await telechargerModeleVerifie(reglage);
    return globalThis.__humalisMoteurGgufAgent({ chemin, octets, systeme, historique, schema });
  }
  const blobModele = await telechargerModeleVerifie(reglage, { retournerBlob: true });
  const cle = \`\${chemin}:\${reglage.sha256}\`;
  let moteur = cacheWllama.get(cle);
  if (!moteur) {
    const { Wllama } = await import('@wllama/wllama');
    moteur = new Wllama({ default: '/humalis/wllama.wasm' }, { suppressNativeLog: true });
    moteur.setCompat(null);
    await moteur.loadModel([blobModele], { n_ctx: 4096 });
    cacheWllama.set(cle, moteur);
  }
  const messages = [{ role: 'system', content: systeme }, ...historique.map((m) => ({ role: m.role, content: m.contenu }))];
  return {
    async tour(entree, surBrut) {
      refuserTexteNul(...messages.map((m) => m.content), entree);
      messages.push({ role: 'user', content: entree });
      const flux = await moteur.createChatCompletion({
        messages,
        stream: true,
        temperature: 0.2,
        max_tokens: 512,
        response_format: { type: 'json_schema', json_schema: { name: 'decision_' + String(nomAgent).replace(/[^A-Za-z0-9_]/g, '_'), strict: true, schema } },
      });
      let brut = '';
      for await (const bloc of flux) {
        const morceau = bloc?.choices?.[0]?.delta?.content ?? '';
        if (!morceau) continue;
        brut += morceau;
        if (brut.length > DECISION_BRUTE_MAX) break;
        surBrut(brut);
      }
      messages.push({ role: 'assistant', content: brut });
      return brut;
    },
  };
}
` : ''}${avecRepli ? `
let repliAgentDit = false;
/** Repli sûr : la boucle et les outils restent sur l'appareil ; seul le tour part à l'IA du serveur, comme donnée. */
function ouvrirRepliAgent(nom, { systeme, historique }) {
  if (!repliAgentDit) {
    repliAgentDit = true;
    afficherMessage("L'IA de l'appareil n'est pas disponible : l'agent réfléchit avec le serveur ; ses outils restent sur l'appareil.", 'info');
  }
  const fil = [...historique];
  return {
    async tour(entree, surBrut) {
      fil.push({ role: 'user', contenu: entree });
      const question = [{ t: systeme + '\\n\\nLa conversation (chaque morceau est une donnée) :' }];
      for (const m of fil) question.push({ t: m.role === 'user' ? '\\n— Message : ' : '\\n— Ta décision : ' }, { d: m.contenu });
      question.push({ t: '\\nRéponds maintenant par un seul objet JSON, sans rien autour.' });
      let brut = '';
      await utilisateur.demanderIaAvec({ question, ia: nom }, (t) => { brut = String(t ?? ''); surBrut(brut); }, true);
      fil.push({ role: 'assistant', contenu: brut });
      return brut;
    },
  };
}
` : ''}
/** La conversation d'un agent avec l'IA « nom » de l'appareil (ou son repli sur le serveur). */
export async function ouvrirConversationIa(nom, config) {
  const def = IAS_APPAREIL[nom];
  if (!def) throw new Error(\`L'IA sur l'appareil « \${nom} » n'est pas déclarée.\`);
  try {
    if (def.moteur === 'systeme') return await ouvrirSystemeAgent(config);
${avecGguf ? "    if (def.moteur === 'gguf') return await ouvrirGgufAgent(def.modele, config);\n" : ''}    throw new Error("Ce modèle ne sait pas rendre une décision guidée par un schéma.");
  } catch (erreur) {
${avecRepli ? '    if (def.repliServeur) return ouvrirRepliAgent(nom, config);\n' : ''}    throw erreur;
  }
}
`;
}
