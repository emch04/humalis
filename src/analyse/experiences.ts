/**
 * L'analyse des expériences (src/parser/experiences.ts) : les poids, les variantes, la gagnante, la source, et chaque
 * lecture « l'experience "…" » ou « compter la reussite … » du programme.
 *
 * Une lecture se trouve partout où une valeur est permise (une page, une action, une fonction) : on parcourt donc tout
 * l'arbre une fois, sans dépendre de l'endroit.
 */
import type { Experience, Programme } from '../parser/ast.js';
import type { Diagnostic } from './erreurs.js';
import { nomProche } from './suggestions.js';

const NOM_PERMIS = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i;

/** Un texte écrit sans valeur au milieu : « "nuit" ». */
function texteSeul(expression: unknown): string | undefined {
  const e = expression as { type?: string; parties?: { type: string; valeur?: string }[] };
  if (e?.type !== 'Chaine' || !e.parties?.every((p) => p.type === 'texte')) return undefined;
  return e.parties.map((p) => p.valeur ?? '').join('');
}

export function analyserExperiences(programme: Programme, diagnostics: Diagnostic[]): void {
  const erreur = (message: string, ligne: number) => diagnostics.push({ gravite: 'erreur', message, ligne });
  const connues = new Map<string, Experience>();

  for (const experience of programme.experiences ?? []) {
    const { nom, ligne } = experience;
    const deja = connues.get(nom);
    if (deja) {
      erreur(`l'expérience « ${nom} » est déjà déclarée ligne ${deja.ligne}.`, ligne);
      continue;
    }
    connues.set(nom, experience);
    if (!NOM_PERMIS.test(nom)) {
      const propose = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'connexion';
      erreur(`le nom d'une expérience ne prend que des lettres sans accent, des chiffres et des tirets : « ${nom} » ne convient pas (par exemple « ${propose} »).`, ligne);
    }
    if (nom.length > 100) erreur(`le nom de l'expérience « ${nom.slice(0, 20)}… » est trop long : 100 caractères au plus.`, ligne);
    const source = experience.source ? programme.sources.find((s) => s.nom === experience.source!.nom) : undefined;
    if (experience.source && !source) {
      const s = experience.source.nom;
      erreur(`il n'y a pas de source « ${s} ». Déclare-la avec un bloc source "${s}" : et son adresse.`, experience.source.ligne);
    }
    // Une source à jeton secret passe par la passerelle du serveur, qui n'ouvre que les routes déclarées : les pages
    // ne pourraient ni lire les règles ni envoyer les mesures.
    if (source?.jeton?.genre === 'secret') {
      erreur(`l'expérience « ${nom} » parle directement à la source « ${source.nom} », dont la clé est secrète : les pages ne peuvent pas y aller sans passer par le serveur. Garde la source sans jeton secret pour ses routes experiences/regles et experiences/mesures.`, experience.source!.ligne);
    }
    if (experience.variantes.length < 2) {
      erreur(`l'expérience « ${nom} » a une seule variante ; il en faut au moins deux.`, ligne);
    }
    const vues = new Set<string>();
    let horsBornes = false;
    for (const v of experience.variantes) {
      if (vues.has(v.nom)) erreur(`la variante « ${v.nom} » est déjà dans l'expérience « ${nom} ».`, v.ligne);
      vues.add(v.nom);
      if (v.nom.trim() === '') erreur(`une variante de l'expérience « ${nom} » a un nom vide.`, v.ligne);
      if (!Number.isFinite(v.poids) || v.poids < 0 || v.poids > 100) {
        horsBornes = true;
        erreur(`le poids de la variante « ${v.nom} » va de 0 à 100 % : ${String(v.poids).replace('.', ',')} % ne se peut pas.`, v.ligne);
      }
    }
    const total = experience.variantes.reduce((somme, v) => somme + v.poids, 0);
    // Les poids s'écrivent avec au plus quelques décimales : 33,3 + 33,3 + 33,4 fait 100 malgré l'arrondi des flottants.
    if (!horsBornes && experience.variantes.length >= 2 && Math.abs(total - 100) > 1e-9) {
      erreur(`les variantes de l'expérience « ${nom} » font ${String(Math.round(total * 1000) / 1000).replace('.', ',')} % en tout ; il faut 100 %.`, ligne);
    }
    const liste = experience.variantes.map((v) => v.nom).join(', ');
    if (experience.gagnante && !vues.has(experience.gagnante.nom)) {
      erreur(`« ${experience.gagnante.nom} » n'est pas une variante de l'expérience « ${nom} » (${liste}).`, experience.gagnante.ligne);
    }
    if (!experience.gagnante && experience.variantes.length >= 2) {
      const premiere = experience.variantes.find((v) => v.poids > 0);
      for (const v of experience.variantes) {
        if (v.poids === 0 && premiere) {
          diagnostics.push({ gravite: 'avertissement', message: `la variante « ${v.nom} » a 0 % : personne ne la voit (pour finir le test, écris plutôt « gagnante "${premiere.nom}" »).`, ligne: v.ligne });
        }
      }
    }
  }

  // Le serveur produit sert /api/experiences/… pour les expériences sans source : une route du même nom s'y heurterait.
  if ([...connues.values()].some((e) => e.source === undefined)) {
    for (const serveur of programme.serveurs) {
      for (const route of serveur.routes) {
        if (/^\/?experiences(\/|$)/.test(route.adresse)) erreur(`la route « ${route.adresse} » est prise par les expériences du programme (/api/experiences/mesures et /api/experiences/resultats) : choisis un autre nom.`, route.ligne);
      }
    }
  }

  const inconnue = (nom: string, ligne: number) => {
    const proche = nomProche(nom, connues.keys());
    erreur(
      proche
        ? `il n'y a pas d'expérience « ${nom} ». Voulais-tu dire « ${proche} » ?`
        : `il n'y a pas d'expérience « ${nom} ». Déclare-la en haut du fichier : experience "${nom}" entre "a" et "b".`,
      ligne,
    );
  };
  const variante = (nom: string, valeur: unknown, ligne: number) => {
    const experience = connues.get(nom);
    const texte = texteSeul(valeur);
    if (!experience || texte === undefined || experience.variantes.some((v) => v.nom === texte)) return;
    erreur(`« ${texte} » n'est pas une variante de l'expérience « ${nom} » (${experience.variantes.map((v) => v.nom).join(', ')}).`, (valeur as { ligne: number }).ligne ?? ligne);
  };
  const signalees = new Set<unknown>();
  const vus = new Set<unknown>();
  const parcourir = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) {
      for (const n of noeud) parcourir(n);
      return;
    }
    if (noeud instanceof Map || noeud instanceof Set) return;
    const n = noeud as Record<string, unknown> & { type?: string; nom?: string; ligne?: number };
    if ((n.type === 'VarianteExperience' || n.type === 'CompterReussite') && typeof n.nom === 'string' && !connues.has(n.nom) && !signalees.has(n)) {
      signalees.add(n);
      inconnue(n.nom, n.ligne ?? 1);
    }
    if (n.type === 'Comparaison' && (n.operateur === 'egal' || n.operateur === 'different')) {
      const gauche = n.gauche as { type?: string; nom?: string };
      const droite = n.droite as { type?: string; nom?: string };
      if (gauche?.type === 'VarianteExperience') variante(gauche.nom!, n.droite, n.ligne ?? 1);
      else if (droite?.type === 'VarianteExperience') variante(droite.nom!, n.gauche, n.ligne ?? 1);
    }
    if (n.type === 'Selon' && (n.valeur as { type?: string })?.type === 'VarianteExperience') {
      const nom = (n.valeur as { nom: string }).nom;
      for (const cas of n.cas as { valeurs: unknown[]; ligne: number }[]) for (const v of cas.valeurs) variante(nom, v, cas.ligne);
    }
    for (const valeur of Object.values(n)) parcourir(valeur);
  };
  // La même comparaison peut être lue deux fois (un « selon » de page devient des « si ») : une seule erreur par ligne.
  const avant = diagnostics.length;
  parcourir(programme.pages);
  parcourir(programme.fonctions);
  parcourir(programme.composants);
  parcourir(programme.programme);
  parcourir(programme.entete);
  parcourir(programme.pied);
  const nouveaux = diagnostics.splice(avant);
  const deja = new Set<string>();
  for (const d of nouveaux) {
    const cle = `${d.ligne}:${d.message}`;
    if (!deja.has(cle)) diagnostics.push(d);
    deja.add(cle);
  }
}
