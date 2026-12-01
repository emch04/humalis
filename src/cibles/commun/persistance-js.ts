/** Le bloc partagé par le navigateur et Node. Le stockage publie chaque enregistrement d'un seul coup. */
export const PERSISTANCE_JS = String.raw`
  const prefixePartiesHumalis = 'humalis:jeu:';
  const stockagePartiesHumalis = {
    lire(cle) { return globalThis.localStorage.getItem(prefixePartiesHumalis + cle); },
    ecrire(cle, texte) { globalThis.localStorage.setItem(prefixePartiesHumalis + cle, texte); },
    supprimer(cle) { globalThis.localStorage.removeItem(prefixePartiesHumalis + cle); },
    cles() {
      const stockage = globalThis.localStorage;
      return Array.from({ length: stockage.length }, (_, i) => stockage.key(i))
        .filter(cle => cle && cle.startsWith(prefixePartiesHumalis))
        .map(cle => cle.slice(prefixePartiesHumalis.length));
    },
  };
  const titresSuccesHumalis = new Map();

  function clePartieHumalis(genre, nom) {
    return genre + '-' + empreinteHumalis(nom) + '.json';
  }
  function fichePartieHumalis(valeur) {
    if (typeof valeur === 'string' || typeof valeur === 'boolean' || Number.isFinite(valeur)) return true;
    if (Array.isArray(valeur)) return valeur.every(fichePartieHumalis);
    if (!valeur || typeof valeur !== 'object') return false;
    const prototype = Object.getPrototypeOf(valeur);
    return (prototype === Object.prototype || prototype === null) && Object.values(valeur).every(fichePartieHumalis);
  }
  function ecrirePartieHumalis(cle, valeur) {
    const texte = JSON.stringify(valeur);
    try {
      stockagePartiesHumalis.ecrire(cle, empreinteHumalis(texte) + '\n' + texte);
    } catch {
      throw new Error('Impossible d’écrire dans le stockage local.');
    }
  }
  function lireFichierPartieHumalis(cle, obligatoire) {
    let source;
    try {
      source = stockagePartiesHumalis.lire(cle);
      if (source !== null) {
        const texte = source.slice(65);
        if (source[64] === '\n' && empreinteHumalis(texte) === source.slice(0, 64)) {
          const fiche = JSON.parse(texte);
          const partie = cle.startsWith('partie-');
          if (typeof fiche?.nom === 'string' && cle === clePartieHumalis(partie ? 'partie' : 'succes', fiche.nom) &&
              (partie ? (typeof fiche.date === 'string' && Number.isSafeInteger(fiche.version) && fiche.version > 0 &&
                        fiche.etat && !Array.isArray(fiche.etat) && typeof fiche.etat === 'object' && fichePartieHumalis(fiche.etat))
                      : (typeof fiche.titre === 'string' && typeof fiche.description === 'string'))) return fiche;
        }
      }
    } catch {}
    if (obligatoire) throw new Error(source === null ? 'La partie est absente.' : 'La partie est illisible.');
    return null;
  }
  function enregistrerPartieHumalis(etat, nom, version) {
    if (!etat || typeof etat !== 'object' || Array.isArray(etat) || !fichePartieHumalis(etat)) throw new Error('La partie doit contenir une fiche sérialisable.');
    if (!Number.isSafeInteger(version) || version < 1) throw new Error('La version de la partie doit être un entier positif.');
    ecrirePartieHumalis(clePartieHumalis('partie', nom), { nom, date: new Date().toISOString(), version, etat });
  }
  function lirePartieHumalis(nom) {
    return lireFichierPartieHumalis(clePartieHumalis('partie', nom), true).etat;
  }
  function versionPartieHumalis(nom) {
    return lireFichierPartieHumalis(clePartieHumalis('partie', nom), true).version;
  }
  function partieExisteHumalis(nom) {
    return lireFichierPartieHumalis(clePartieHumalis('partie', nom), false) !== null;
  }
  function supprimerPartieHumalis(nom) {
    try {
      stockagePartiesHumalis.supprimer(clePartieHumalis('partie', nom));
    } catch {
      throw new Error('Impossible de supprimer la partie.');
    }
  }
  function enumererPartiesHumalis(genre) {
    let cles;
    try { cles = stockagePartiesHumalis.cles(); } catch { return []; }
    const fiches = cles.filter(cle => cle.startsWith(genre + '-') && cle.endsWith('.json'))
      .map(cle => lireFichierPartieHumalis(cle, false)).filter(fiche => fiche !== null);
    return fiches.sort((gauche, droite) => gauche.nom < droite.nom ? -1 : gauche.nom > droite.nom ? 1 : 0);
  }
  function metadonneesPartieHumalis(fiche) {
    const { nom, date, version } = fiche;
    return { nom, date, version };
  }
  function partiesSauvegardeesHumalis() {
    return enumererPartiesHumalis('partie').map(metadonneesPartieHumalis);
  }
  function declarerSuccesHumalis(nom, titre, description) {
    titresSuccesHumalis.set(nom, { nom, titre, description });
  }
  function debloquerSuccesHumalis(nom) {
    if (succesEstDebloqueHumalis(nom)) return;
    const succes = titresSuccesHumalis.get(nom) ?? { nom, titre: nom, description: '' };
    ecrirePartieHumalis(clePartieHumalis('succes', nom), succes);
  }
  function succesEstDebloqueHumalis(nom) {
    return lireFichierPartieHumalis(clePartieHumalis('succes', nom), false) !== null;
  }
  function metadonneesSuccesHumalis(fiche) {
    return titresSuccesHumalis.get(fiche.nom) ?? fiche;
  }
  function succesDebloquesHumalis() {
    return enumererPartiesHumalis('succes').map(metadonneesSuccesHumalis);
  }
`;

/** Node ouvre son propre dossier, indépendamment du répertoire d'exécution. */
export const PERSISTANCE_NODE_JS = String.raw`
const dossierPartiesHumalis = new URL('./sauvegardes/', import.meta.url);
const cheminPartieHumalis = cle => new URL(cle, dossierPartiesHumalis);
Object.assign(stockagePartiesHumalis, {
  lire(cle) {
    try { return readFileSync(cheminPartieHumalis(cle), 'utf8'); }
    catch (erreur) { if (erreur.code === 'ENOENT') return null; throw erreur; }
  },
  ecrire(cle, texte) {
    mkdirSync(dossierPartiesHumalis, { recursive: true, mode: 0o700 });
    const temporaire = cheminPartieHumalis('.' + identifiantUniqueHumalis() + '.tmp');
    try {
      const fichier = openSync(temporaire, 'wx', 0o600);
      try {
        writeFileSync(fichier, texte, 'utf8');
        fsyncSync(fichier);
      } finally { closeSync(fichier); }
      renameSync(temporaire, cheminPartieHumalis(cle));
    } finally { rmSync(temporaire, { force: true }); }
    if (process.platform !== 'win32') {
      const dossier = openSync(dossierPartiesHumalis, 'r');
      try { fsyncSync(dossier); } finally { closeSync(dossier); }
    }
  },
  supprimer(cle) { rmSync(cheminPartieHumalis(cle), { force: true }); },
  cles() { return existsSync(dossierPartiesHumalis) ? readdirSync(dossierPartiesHumalis) : []; },
});
`;
