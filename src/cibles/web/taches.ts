/**
 * Les tâches et les canaux (niveau 5) en JavaScript : un programme Node, une page du navigateur, une application de
 * bureau. Une tâche est une fonction « async » qui travaille à côté ; elle avance chaque fois que les autres attendent.
 * La tâche en cours est passée à chaque fonction qui attend, en dernier paramètre (« tacheHumalis ») : « arreter t »
 * l'arrête à sa prochaine attente, et la réveille si elle attend un canal.
 */

/** Les noms des outils, exportés par humalis.js et lus par les pages. */
export const NOMS_TACHES = ['CanalHumalis', 'lancerTacheHumalis', 'attendreTacheHumalis', 'arreterTacheHumalis', 'envoyerCanalHumalis', 'recevoirCanalHumalis', 'valeursDuCanalHumalis', 'fermerCanalHumalis', 'verifierArretHumalis', 'tachesHumalis'];

export const TACHES_JS = `
  // ─── Les tâches et les canaux (niveau 5) ───────────────────────────────

  /** « arreter t » : levée dans la tâche à sa prochaine attente ; elle finit sans erreur. */
  class ArretTacheHumalis {}

  /** Toutes les tâches lancées : à la fin d'un programme, l'erreur de celles que personne n'a attendues est dite. */
  const tachesHumalis = [];

  /** Une attente dans une tâche arrêtée l'arrête. */
  function verifierArretHumalis(tache) {
    if (tache && tache.arretee) throw new ArretTacheHumalis();
  }

  /** L'erreur d'une tâche que personne n'attend : dans une page, un message ; un programme la dit en finissant. */
  function erreurDeTacheHumalis(tache) {
    if (typeof window === 'undefined') return;
    setTimeout(function () {
      if (tache.attendue) return;
      const raison = typeof raisonHumalis === 'function' ? raisonHumalis(tache.erreur) : String(tache.erreur);
      console.error('Erreur dans la tâche « ' + tache.nom + ' » (lancée ligne ' + tache.ligne + ') : ' + raison);
      if (typeof afficherMessage === 'function') afficherMessage(raison, 'erreur');
    }, 0);
  }

  /** « lancer tache f(x) dans t avec relance 3 fois » : f travaille à côté ; une erreur la relance, au plus « relances » fois. */
  function lancerTacheHumalis(nom, ligne, relances, fonction, valeurs) {
    const tache = { nom: nom, ligne: ligne, arretee: false, attendue: false, erreur: undefined, reveiller: undefined, promesse: undefined };
    tache.promesse = (async function () {
      for (let essai = 0; ; essai++) {
        await Promise.resolve();
        try {
          verifierArretHumalis(tache);
          return await fonction(...valeurs, tache);
        } catch (erreur) {
          if (erreur instanceof ArretTacheHumalis || tache.arretee) return undefined;
          const quitte = typeof QuitterHumalis !== 'undefined' && erreur instanceof QuitterHumalis;
          if (quitte || essai >= relances) {
            tache.erreur = erreur;
            throw erreur;
          }
        }
      }
    })();
    tache.promesse.catch(function () {
      if (!tache.attendue) erreurDeTacheHumalis(tache);
    });
    tachesHumalis.push(tache);
    return tache;
  }

  function tacheLueHumalis(mot, tache) {
    if (!tache || typeof tache !== 'object' || !tache.promesse) throw new TypeError('« ' + mot + ' » attend une tâche (lancer tache compter(10) dans t) ; ' + extraitHumalis(tache) + " n'en est pas une.");
    return tache;
  }

  /** « attendre t » : la suite attend que la tâche finisse ; son erreur remonte ici (« essayer » la rattrape). */
  async function attendreTacheHumalis(tache, courante) {
    const t = tacheLueHumalis('attendre', tache);
    t.attendue = true;
    verifierArretHumalis(courante);
    await t.promesse;
    verifierArretHumalis(courante);
  }

  /** « arreter t » : la tâche s'arrête à sa prochaine attente (réveillée si elle attend un canal). */
  function arreterTacheHumalis(tache) {
    const t = tacheLueHumalis('arreter', tache);
    t.arretee = true;
    if (t.reveiller) t.reveiller();
  }

  /** « variable m = canal » : une file de valeurs ; « envoyer » ne fait jamais attendre, « recevoir » attend une valeur. */
  class CanalHumalis {
    constructor() {
      this.valeurs = [];
      this.attentes = [];
      this.ferme = false;
    }
    [Symbol.iterator]() {
      throw new TypeError("« pour chaque … dans » un canal attend chaque valeur : il s'écrit dans un événement, le programme, ou une fonction lancée avec « lancer tache ».");
    }
  }

  function canalLuHumalis(mot, canal) {
    if (!(canal instanceof CanalHumalis)) throw new TypeError('« ' + mot + ' » attend un canal (variable m = canal) ; ' + extraitHumalis(canal) + " n'en est pas un.");
    return canal;
  }

  /** « envoyer v dans m ». */
  function envoyerCanalHumalis(canal, valeur, courante) {
    const c = canalLuHumalis('envoyer … dans', canal);
    if (c.ferme) throw new Error("« envoyer … dans » : ce canal est fermé, il ne reçoit plus rien.");
    verifierArretHumalis(courante);
    const attente = c.attentes.shift();
    if (attente) attente.recevoir({ valeur: valeur });
    else c.valeurs.push(valeur);
  }

  /** La prochaine valeur, ou { fini: true } quand le canal est fermé et vide. */
  async function prochaineValeurHumalis(c, courante) {
    verifierArretHumalis(courante);
    if (c.valeurs.length) return { valeur: c.valeurs.shift() };
    if (c.ferme) return { fini: true };
    const lu = await new Promise(function (recevoir) {
      const attente = { recevoir: recevoir };
      c.attentes.push(attente);
      // « arreter t » pendant que la tâche attend : elle se réveille, et s'arrête.
      if (courante) courante.reveiller = function () {
        const place = c.attentes.indexOf(attente);
        if (place >= 0) c.attentes.splice(place, 1);
        recevoir({ arret: true });
      };
    });
    if (courante) courante.reveiller = undefined;
    if (lu.arret) throw new ArretTacheHumalis();
    return lu;
  }

  /** « recevoir v depuis m » : attend une valeur ; une erreur si le canal est fermé et vide. */
  async function recevoirCanalHumalis(canal, courante) {
    const lu = await prochaineValeurHumalis(canalLuHumalis('recevoir … depuis', canal), courante);
    if (lu.fini) throw new Error("« recevoir … depuis » : ce canal est fermé et vide, plus rien n'y arrivera.");
    return lu.valeur;
  }

  /** « pour chaque v dans m » : chaque valeur, jusqu'à ce que le canal soit fermé et vide (une liste se lit telle quelle). */
  async function* valeursDuCanalHumalis(canal, courante) {
    if (!(canal instanceof CanalHumalis)) {
      for (const v of collectionLueHumalis('pour chaque … dans', canal)) yield v;
      return;
    }
    for (;;) {
      const lu = await prochaineValeurHumalis(canal, courante);
      if (lu.fini) return;
      yield lu.valeur;
    }
  }

  /** « fermer m » : plus rien n'y entre ; ceux qui attendent finissent leur « pour chaque ». */
  function fermerCanalHumalis(canal) {
    const c = canalLuHumalis('fermer', canal);
    c.ferme = true;
    for (const attente of c.attentes.splice(0)) attente.recevoir({ fini: true });
  }

`;

/** Le programme lance des tâches ou ouvre des canaux : le moteur Humalis les fait, React ne les fait pas. */
export function utiliseTaches(application: unknown): boolean {
  const TYPES = new Set(['lancementTache', 'finDeTache', 'canal', 'canalVide', 'tacheLancee', 'reception']);
  const parcourir = (noeud: unknown): boolean => {
    if (!noeud || typeof noeud !== 'object') return false;
    if (Array.isArray(noeud)) return noeud.some(parcourir);
    if (TYPES.has((noeud as { type?: string }).type ?? '')) return true;
    return Object.values(noeud).some(parcourir);
  };
  return parcourir(application);
}

export const REFUS_TACHES_REACT = 'les tâches et les canaux (« lancer tache », « canal ») se font avec le moteur Humalis, pas avec React : retirez --moteur react.';
