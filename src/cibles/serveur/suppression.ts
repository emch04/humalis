/**
 * « connecte peut supprimer son compte » : ce que deviennent les fiches de la personne, donnée par donnée
 * (« a la suppression du compte : effacer | anonymiser | garder », ou la règle par défaut lue dans la RI).
 */
import type { ServeurRI } from '../../ri/types.js';
import { camel } from '../web/noms.js';
import { slugTempsReel } from '../../parser/temps-reel.js';

const chaine = (texte: string) => JSON.stringify(texte);

/** Le titre d'une conversation dont la personne a supprimé son compte. */
export const COMPTE_SUPPRIME = 'Compte supprimé';

/** Les champs qui retrouvent les fiches de la personne : « auteur_nom » la nomme sans la désigner. */
const cherches = (champs: string[]) => champs.filter((c) => c !== 'auteur_nom');

/** Les deux fonctions de serveur.ts : effacerLesDonnees, dans une seule transaction, et le travail d'une donnée. */
export function codeEffacerLesDonnees(serveur: ServeurRI): string {
  const discussions = (serveur.discussions ?? []).map((d) => ({ nom: d.nom, cle: slugTempsReel(d.nom) }));
  // Les discussions d'abord : ses pièces jointes, ses lectures, ses messages et ses conversations.
  const lignesDiscussions = discussions.flatMap(({ nom, cle }) => {
    const table = (genre: string) => `s.${camel(`${genre}_${cle}`)}`;
    return [
      `    // « discussion "${nom.replace(/[\\\`$]/g, '')}" » : ses pièces jointes et ses traces de lecture effacées, ses messages anonymes et sans pièce, ses conversations sans son nom.`,
      `    await fichesDeLaPersonne(${table('piece')}, id, ["auteur"], [], true, null);`,
      `    await fichesDeLaPersonne(${table('lecture')}, id, ["compte"], [], true, null);`,
      `    await fichesDeLaPersonne(${table('ecriture')}, id, ["compte"], [], true, null);`,
      `    await fichesDeLaPersonne(${table('message')}, id, ["auteur"], ["auteur","auteurNom","piece","pieceNom","pieceType","pieceAdresse"], false, null);`,
      `    await fichesDeLaPersonne(${table('conversation')}, id, ["personne"], ["personne"], false, null, { titre: ${chaine(COMPTE_SUPPRIME)} });`,
    ];
  });
  // Le reste du temps réel : ses appels (l'autre personne garde sa trace, avec « Compte supprimé »), sa présence, ses exclusions.
  const tableDe = (nom: string) => serveur.donnees.some((d) => d.nom === nom && !d.reponseSeule);
  const lignesTempsReel = [
    ...(tableDe('appel_humalis')
      ? [
          '    // Ses appels : son identifiant vidé, son nom remplacé ; un appel qui sonne ou en cours s’arrête.',
          `    await fichesDeLaPersonne(s.appelHumalis, id, ["auteur"], ["auteur"], false, null, { auteurNom: ${chaine(COMPTE_SUPPRIME)} }, appelFini);`,
          '    await fichesDeLaPersonne(s.appelHumalis, id, ["appele"], ["appele"], false, null, {}, appelFini);',
        ]
      : []),
    ...(tableDe('presence_vue') ? ['    // Sa présence en ligne.', '    await fichesDeLaPersonne(s.presenceVue, id, ["compte"], [], true, null);'] : []),
    ...(tableDe('exclusion_salle') ? ['    // Ses exclusions des réunions.', '    await fichesDeLaPersonne(s.exclusionSalle, id, ["compte"], [], true, null);'] : []),
  ];
  const traitees = new Set(discussions.map((d) => `message_${d.cle}`));
  const lignesDonnees = serveur.donnees.flatMap((donnee) => {
    if (traitees.has(donnee.nom)) return [];
    const champs = donnee.champsDeLaPersonne ?? [];
    if (!donnee.suppressionCompte || donnee.suppressionCompte === 'garder' || champs.length === 0) return [];
    // Une fiche payée reste pour la comptabilité : elle devient anonyme, jamais effacée.
    const payee = donnee.champs.find((c) => c.regle?.genre === 'depart' && c.regle.paiement === true);
    const effacer = donnee.suppressionCompte === 'effacer';
    // Une fiche effacée qui a un fichier : le fichier part aussi, une fois la transaction faite.
    const fichier = effacer ? donnee.champs.find((c) => c.type.genre === 'fichier') : undefined;
    const partis = fichier ? `, {}, () => ({}), (fiche) => fichiersPartis.push(fiche[${chaine(camel(fichier.nom))}])` : '';
    return [
      `    // « ${donnee.nom} » : ${effacer ? `effacer${payee ? ', sauf une fiche payée, rendue anonyme' : ''}` : 'anonymiser'}.`,
      `    await fichesDeLaPersonne(s.${camel(donnee.nom)}, id, ${JSON.stringify(cherches(champs).map(camel))}, ${JSON.stringify(champs.map(camel))}, ${effacer}, ${payee ? chaine(camel(payee.nom)) : 'null'}${partis})`.replace(/\)$/, ');'),
    ];
  });
  const lignes = [...lignesDiscussions, ...lignesTempsReel, ...lignesDonnees];
  // Les données en cache : la suppression les vide (« en cache pendant … »).
  const enCache = [...new Set(serveur.routes.filter((r) => r.cache !== undefined).map((r) => r.donnee))];
  const fin = tableDe('appel_humalis') ? "\n/** Un appel qui sonne ou en cours, dont la personne a supprimé son compte : il s'arrête. */\nconst appelFini = (fiche: Record<string, unknown>) => (fiche.etat === 'sonne' || fiche.etat === 'en_cours' ? { etat: 'fini' } : {});\n" : '';
  const avecFichiers = lignes.some((l) => l.includes('fichiersPartis'));
  const parametreRangement = serveur.donnees.some((d) => d.champs.some((c) => c.type.genre === 'fichier')) ? ', rangement?: Rangement' : '';
  if (lignes.length === 0) {
    return `
/** « connecte peut supprimer son compte » : aucune donnée de ce serveur ne retient qui l'a écrite. */
async function effacerLesDonnees(_id: string, _transaction: Transaction<OptionsDuServeur['stockages']>${parametreRangement.replace('rangement', '_rangement')}): Promise<void> {}
`;
  }
  return `
/**
 * « connecte peut supprimer son compte » : les fiches de la personne, toutes dans la même transaction. Une panne
 * n'en laisse aucune à moitié traitée ; le compte n'est vidé qu'ensuite (src/humalis/comptes.ts).
 */
async function effacerLesDonnees(id: string, transaction: Transaction<OptionsDuServeur['stockages']>${parametreRangement}): Promise<void> {${avecFichiers ? '\n  const fichiersPartis: unknown[] = [];' : ''}
  await transaction(async (s) => {
${avecFichiers ? '    fichiersPartis.length = 0;\n' : ''}${lignes.join('\n')}
  });${avecFichiers ? `
  // Les fichiers des fiches effacées, sur le disque ou dans le seau : après la transaction, qui ne les rendrait pas.
  if (rangement) for (const fichier of fichiersPartis) await effacerFichier(rangement, fichier);` : ''}${enCache.length ? `
  // Ses fiches effacées ou rendues anonymes ne se relisent plus dans le cache, ici ni ailleurs.
  await Promise.all(${JSON.stringify(enCache)}.map((espace) => cacheHumalis.viderPartout(espace)));` : ''}
}

/**
 * Les fiches où ce compte est nommé, par lots de 500, quel que soit leur nombre : effacées, ou rendues anonymes
 * (les champs qui désignent la personne sont vidés, d'autres prennent une valeur neutre). Une fiche traitée ne porte
 * plus ce compte : chaque lot se relit depuis le début, jusqu'à ce qu'il n'en reste aucune. Le journal de la
 * synchronisation suit ces écritures comme les autres : les appareils les reçoivent au prochain échange.
 * Une image gardée dans une fiche part avec elle ; une fiche anonyme garde la sienne, comme son texte.
 */
async function fichesDeLaPersonne(stockage: Stockage, id: string, cherches: string[], vides: string[], effacer: boolean, payee: string | null, neutres: Record<string, string> = {}, selon: (fiche: Record<string, unknown>) => Record<string, unknown> = () => ({}), quandEffacee: (fiche: Record<string, unknown>) => void = () => undefined): Promise<void> {
  const anonyme = { ...Object.fromEntries(vides.map((champ) => [champ, ''])), ...neutres };
  for (const champ of cherches) {
    const vues = new Set<string>();
    for (;;) {
      const lot = await stockage.lister({ egal: { [champ]: id }, limite: 500 });
      if (lot.length === 0) break;
      for (const fiche of lot) {
        // Une fiche relue après avoir été traitée : elle n'a pas changé, la transaction est annulée plutôt que de tourner sans fin.
        if (vues.has(fiche.id)) throw new Error('une fiche garde le compte supprimé : rien n’est changé');
        vues.add(fiche.id);
        if (effacer && !(payee !== null && fiche[payee] === true)) {
          await stockage.supprimer(fiche.id);
          quandEffacee(fiche);
        }
        else await stockage.modifier(fiche.id, { ...anonyme, ...selon(fiche) });
      }
    }
  }
}
${fin}`;
}
