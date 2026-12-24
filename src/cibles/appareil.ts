/**
 * Les fonctions de l'appareil (photo, scanner, Face ID, vibration, signature,
 * hors ligne) existent sur les cibles Apple, Android et web (le navigateur),
 * pas encore sur Windows, le bureau ni le statique. Là, le compilateur le dit
 * au lieu de produire un bouton qui ne ferait rien.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';
import { nomMontre } from '../outils/cibles.js';
import { reglablesSansBord } from './commun/largeur-native.js';

/** `android` : la construction existe aussi sur la cible Android. */
/** `windows` : la construction existe aussi sur la cible Windows. */
/** `bureau` : le bureau (Electron) la prend aussi. */
/** `web` : le navigateur la prend aussi (la cible web). */
const CONSTRUCTIONS: { motif: RegExp; nom: string; android?: true; windows?: true; web?: true; bureau?: true }[] = [
  { motif: /"type":"prisePhoto"/, android: true, web: true, nom: '« photo dans … »' },
  { motif: /"type":"scanCode"/, android: true, web: true, nom: '« scanner code dans … »' },
  { motif: /"type":"verificationIdentite"/, android: true, web: true, nom: '« verifier identite »' },
  { motif: /"type":"vibration"/, android: true, web: true, nom: '« vibrer »' },
  { motif: /"type":"nombreIcone"/, android: true, windows: true, web: true, bureau: true, nom: '« afficher … sur l’icone »' },
  { motif: /"genre":"signature"/, android: true, web: true, nom: '« signature dans … »' },
  { motif: /"horsLigne":true/, android: true, web: true, nom: '« avec hors ligne »' },
  { motif: /"type":"localisation"/, android: true, web: true, nom: '« position dans … »' },
  { motif: /"enAttente":true/, android: true, web: true, nom: '« … hors ligne » sur un envoi' },
  { motif: /"declencheur":"arrierePlan"/, android: true, windows: true, nom: '« en arriere plan : »' },
  { motif: /"declencheur":"commandeMenu"/, android: true, nom: '« menu de l’application »' },
];

/**
 * La ligne de l'endroit le plus précis qui contient la construction (l'action « photo dans … », pas la page) :
 * on descend tant qu'un enfant la contient encore, et on garde la dernière ligne vue.
 */
function ligneDansLieu(lieu: unknown, motif: RegExp): number | undefined {
  let ligne: number | undefined;
  let courant: unknown = lieu;
  while (courant && typeof courant === 'object') {
    const objet = courant as Record<string, unknown>;
    if (typeof objet.ligne === 'number' && objet.ligne > 0) ligne = objet.ligne;
    const enfants = Array.isArray(courant) ? courant : Object.values(objet);
    const suivant = enfants.find((enfant) => enfant && typeof enfant === 'object' && motif.test(JSON.stringify(enfant)));
    if (suivant === undefined) break;
    courant = suivant;
  }
  return ligne;
}

/** Sur le web, presque tout existe. Ce que le navigateur ne peut pas faire est dit, jamais simulé. */
function verifierPourLeNavigateur(application: Application): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const lieux = [...application.ecrans, ...application.composants];
  const ligneDe = (motif: RegExp) => {
    const lieu = lieux.find((e) => motif.test(JSON.stringify(e)));
    return lieu ? ligneDansLieu(lieu, motif) ?? lieu.ligne : undefined;
  };
  const fond = ligneDe(/"declencheur":"arrierePlan"/);
  if (fond !== undefined) diagnostics.push({ gravite: 'erreur', ligne: fond, message: "« en arriere plan : » n'existe pas sur le web : une page fermée ne peut pas être réveillée par le navigateur. Compilez avec --cible apple, ou faites ce travail sur le serveur avec une tâche planifiée." });
  const commande = ligneDe(/"declencheur":"commandeMenu"/);
  if (commande !== undefined) diagnostics.push({ gravite: 'erreur', ligne: commande, message: "« menu de l'application » n'existe pas sur le web : un site n'a pas de barre de menus. Compilez avec --cible apple ou --cible android, ou retirez ce bloc." });
  const vibration = ligneDe(/"type":"vibration"/);
  if (vibration !== undefined) diagnostics.push({ gravite: 'avertissement', ligne: vibration, message: "« vibrer » n'a d'effet sur le web que sur les téléphones Android : rien ne se passe sur iPhone ni sur un ordinateur." });
  if (application.liensProfonds) diagnostics.push({ gravite: 'avertissement', ligne: application.liensProfonds.ligne, message: "« liens profonds » ne change rien sur le web : chaque page a déjà sa propre adresse." });
  return diagnostics;
}

/**
 * « utiliser composant "Carte" sur apple "….swift" … » sans « depuis » : le composant n'a que des vues natives.
 * Sur le web et le bureau, il n'a rien pour se dessiner : la compilation le dit.
 */
export function verifierComposantsSansWeb(application: Application, cible: string): Diagnostic[] {
  if (!['web', 'statique', 'desktop'].includes(cible)) return [];
  return application.composantsExternes
    .filter((c) => c.chemin === undefined)
    .map((c) => ({
      gravite: 'erreur' as const,
      ligne: c.ligne,
      message: `le composant « ${c.nom} » n'a que des vues natives (Swift, Kotlin ou C#) : ici, --cible ${nomMontre(cible)}, il n'a rien pour se dessiner. Écrivez-le en Humalis (« composant "${c.nom}" : »), ou donnez-lui un module JavaScript : « utiliser module "${c.nom}" depuis "./modules/${c.nom}.js" » suivi des mêmes « sur … ».`,
    }));
}

/** « envoyer requete … de la source "…" hors ligne » : la file des sources vaut sur chaque cible, sauf une page statique. */
const sansEnvoisDesSources = (application: Application): Application =>
  application.envoisGardes ? JSON.parse(JSON.stringify(application, (_, v: { enAttente?: true; source?: string } | undefined) => (v && typeof v === 'object' && v.enAttente && v.source !== undefined ? { ...v, enAttente: undefined } : v))) as Application : application;

export function verifierAppareilPourLaCible(entiere: Application, cible: string): Diagnostic[] {
  const application = cible === 'statique' ? entiere : sansEnvoisDesSources(entiere);
  const sansWeb = verifierComposantsSansWeb(application, cible);
  if (cible === 'web') return [...sansWeb, ...verifierPourLeNavigateur(application)];
  const diagnostics: Diagnostic[] = [...sansWeb];
  const lieux = [...application.ecrans, ...application.composants, ...[application.disposition?.entete?.ecran, application.disposition?.pied?.ecran, application.ouverture?.ecran].flatMap((e) => (e ? [e] : []))];
  for (const { motif, nom, android, windows, web, bureau } of CONSTRUCTIONS) {
    if (bureau && cible === 'desktop') continue;
    if (android && cible === 'android') continue;
    if (windows && cible === 'windows') continue;
    const lieu = lieux.find((e) => motif.test(JSON.stringify(e)));
    const partage = application.partages.find((p) => motif.test(JSON.stringify(p)));
    const ligne = lieu ? ligneDansLieu(lieu, motif) ?? lieu.ligne : partage ? ligneDansLieu(partage, motif) ?? partage.ligne : undefined;
    const cibles = ['apple', ...(android ? ['android'] : []), ...(windows ? ['windows'] : []), ...(web ? ['web'] : [])];
    const noms = cibles.map((c) => ({ apple: 'Apple', android: 'Android', windows: 'Windows', web: 'web' })[c]!);
    const liste = (mots: string[]) => (mots.length > 1 ? `${mots.slice(0, -1).join(', ')} ou ${mots.at(-1)}` : mots[0]!);
    if (ligne !== undefined) diagnostics.push({ gravite: 'erreur', ligne, message: cibles.length > 1 ? `${nom} n'est disponible que sur les cibles ${noms.slice(0, -1).join(', ')} et ${noms.at(-1)} pour l'instant : compilez avec ${liste(cibles.map((c) => `--cible ${c}`))} (ici, --cible ${nomMontre(cible)}).` : `${nom} n'est disponible que sur la cible Apple pour l'instant : compilez avec --cible apple (ici, --cible ${nomMontre(cible)}).` });
  }
  if (['desktop', 'statique'].includes(cible)) {
    const lieu = lieux.find((e) => /"type":"connexionApple"/.test(JSON.stringify(e)));
    if (lieu) diagnostics.push({ gravite: 'erreur', ligne: lieu.ligne, message: `« se connecter avec apple » n'existe pas pour cette cible : compilez avec --cible web ou --cible apple, ou retirez cette ligne.` });
  }
  if (application.liensProfonds && cible !== 'android') diagnostics.push({ gravite: 'erreur', ligne: application.liensProfonds.ligne, message: `« liens profonds » n'est disponible que sur les cibles Apple et Android pour l'instant : compilez avec --cible apple ou --cible android, ou retirez cette ligne.` });
  return diagnostics;
}

/** « colle un fichier dans … » : le collage du navigateur (web, bureau, site statique). Les autres cibles le disent. */
export function verifierCollagePourLaCible(application: Application, cible: string): Diagnostic[] {
  if (!['apple', 'android', 'windows'].includes(cible)) return [];
  const motif = /"type":"fichierColle"/;
  const lieu = [...application.ecrans, ...application.composants].find((e) => motif.test(JSON.stringify(e)));
  if (!lieu) return [];
  return [{ gravite: 'erreur', ligne: ligneDansLieu(lieu, motif) ?? lieu.ligne, message: `« colle un fichier dans … » n'existe que sur le web et le bureau pour l'instant : placez cet événement dans « sur site : » (ici, --cible ${nomMontre(cible)}).` }];
}

/** « demander un accord a google » : le navigateur d'un ordinateur, et un retour que lui seul voit. */
export function verifierAccordPourLaCible(application: Application, cible: string): Diagnostic[] {
  if (['apple', 'windows'].includes(cible)) return [];
  const motif = /"type":"accordGoogle"/;
  const lieu = [...application.ecrans, ...application.composants].find((e) => motif.test(JSON.stringify(e)));
  if (!lieu) return [];
  return [{ gravite: 'erreur', ligne: ligneDansLieu(lieu, motif) ?? lieu.ligne, message: `« demander un accord a google » n'existe que dans une application Mac ou Windows : placez cette ligne dans « sur macos et windows : », et écrivez « se connecter avec google » ailleurs (ici, --cible ${nomMontre(cible)}).` }];
}

/** « largeur reglable » : dans une application, le bord se glisse dans une page dessinée, ou dans une « ligne ». Ailleurs, le bloc garde sa mise en page. */
export function verifierLargeurPourLaCible(application: Application, cible: string): Diagnostic[] {
  if (!['apple', 'android', 'windows'].includes(cible)) return [];
  // Android ne dessine pas les pages d'après leur CSS.
  const lue = cible === 'android' ? { ...application, ecrans: application.ecrans.map(({ dessin: _d, ...e }) => e) } : application;
  return reglablesSansBord(lue as Application).slice(0, 1).map((ligne) => ({ gravite: 'avertissement', ligne, message: `« largeur reglable » : ce bloc n'est pas directement dans une « ligne », à côté d'un autre. Ici (--cible ${nomMontre(cible)}), son bord ne se glisse pas, et il garde la largeur de son style.` }));
}
