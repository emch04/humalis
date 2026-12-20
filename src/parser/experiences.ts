/**
 * Les expériences : chaque personne tombe, de façon stable, sur une variante parmi plusieurs.
 *
 *   experience "connexion" :
 *       variante "nuit" pour 50 %
 *       variante "rouge" pour 50 %
 *       gagnante "nuit"                     (facultatif : la fin du test)
 *
 *   experience "connexion" entre "nuit" et "rouge"            (à parts égales)
 *   experience "connexion" depuis la source "centrale" :      (les poids et les mesures passent par la source)
 *
 * Dans une page ou une action : la valeur « l'experience "connexion" » (le nom de la variante tirée), que « selon » et
 * « si … est … » lisent comme une autre valeur ; et l'action « compter la reussite de l'experience "connexion" ».
 * Les petits mots (« l' », « la », « de ») sont déjà écartés par le lexer.
 */
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { estLeMot } from './miseEnPage.js';
import type { CompterReussite, Experience, VarianteExperience } from './ast.js';

/** « experience "…" » en tête d'une ligne du haut du fichier. */
export function estExperience(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'experience') && flux.regarder(1).type === 'CHAINE';
}

/** Le poids d'une variante : « 50 % » (un nombre suivi de « % »), « -5 % » se lit pour être refusé par l'analyse. */
function poids(flux: FluxTokens, variante: string): number {
  const ligne = flux.actuel().ligne;
  const negatif = flux.accepter('PONCTUATION', '-');
  const nombre = flux.actuel();
  const pourcent = flux.regarder(1);
  if (nombre.type !== 'NOMBRE' || nombre.ligne !== ligne || pourcent.type !== 'PONCTUATION' || pourcent.valeur !== '%' || pourcent.ligne !== ligne) {
    throw new ErreurSyntaxique(`le poids de la variante « ${variante} » s'écrit en pourcentage : variante "${variante}" pour 50 %`, ligne);
  }
  flux.avancer();
  flux.avancer();
  return (negatif ? -1 : 1) * Number(nombre.valeur);
}

/** Une ligne finie : rien d'autre après. */
function finDeLigne(flux: FluxTokens, quoi: string): void {
  const t = flux.actuel();
  if (t.type !== 'FIN_LIGNE' && t.type !== 'FIN_FICHIER' && t.type !== 'DEDENT') {
    throw new ErreurSyntaxique(`« ${t.valeur || t.type} » est de trop après ${quoi}.`, t.ligne);
  }
}

export function analyserExperience(flux: FluxTokens): Experience {
  const debut = flux.avancer();
  const nom = flux.avancer().valeur;
  const experience: Experience = { type: 'Experience', nom, variantes: [], ligne: debut.ligne };

  // « entre "nuit" et "rouge" », « entre "a", "b" et "c" » : à parts égales, le reste de la division à la première.
  if (estLeMot(flux.actuel(), 'entre')) {
    flux.avancer();
    const noms: { nom: string; ligne: number }[] = [];
    do {
      const t = flux.attendre('CHAINE', undefined, `le nom d'une variante entre guillemets : experience "${nom}" entre "a" et "b"`);
      noms.push({ nom: t.valeur, ligne: t.ligne });
    } while (flux.accepter('PONCTUATION', ',') || flux.accepter('MOT_CLE', 'et'));
    finDeLigne(flux, `les variantes de l'expérience « ${nom} »`);
    const part = Math.floor(100 / noms.length);
    experience.variantes = noms.map((v, i) => ({ nom: v.nom, poids: part + (i === 0 ? 100 - part * noms.length : 0), ligne: v.ligne }));
    return experience;
  }

  // « depuis la source "centrale" » : les poids viennent de la source, les mesures y vont.
  if (estLeMot(flux.actuel(), 'depuis')) {
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'source')) {
      throw new ErreurSyntaxique(`après « depuis », on attend la source : experience "${nom}" depuis la source "centrale" :`, flux.actuel().ligne);
    }
    flux.avancer();
    const source = flux.attendre('CHAINE', undefined, 'le nom de la source entre guillemets');
    experience.source = { nom: source.valeur, ligne: source.ligne };
  }

  flux.attendre('PONCTUATION', ':', `deux-points après le nom de l'expérience, puis ses variantes décalées (ou : experience "${nom}" entre "a" et "b")`);
  flux.sauterFinsDeLigne();
  flux.attendre('INDENT', undefined, `les variantes de l'expérience « ${nom} », décalées : variante "a" pour 50 %`);
  flux.sauterFinsDeLigne();
  while (!flux.verifier('DEDENT') && !flux.estFini()) {
    const ligne = flux.actuel().ligne;
    if (estLeMot(flux.actuel(), 'variante')) {
      flux.avancer();
      const variante = flux.attendre('CHAINE', undefined, 'le nom de la variante entre guillemets');
      if (!flux.accepter('MOT_CLE', 'pour')) {
        throw new ErreurSyntaxique(`le poids de la variante « ${variante.valeur} » s'écrit en pourcentage : variante "${variante.valeur}" pour 50 %`, ligne);
      }
      experience.variantes.push({ nom: variante.valeur, poids: poids(flux, variante.valeur), ligne });
      finDeLigne(flux, `la variante « ${variante.valeur} »`);
    } else if (estLeMot(flux.actuel(), 'gagnante')) {
      flux.avancer();
      if (experience.gagnante) throw new ErreurSyntaxique(`l'expérience « ${nom} » a déjà sa gagnante (ligne ${experience.gagnante.ligne}).`, ligne);
      const gagnante = flux.attendre('CHAINE', undefined, 'le nom de la variante gagnante entre guillemets');
      experience.gagnante = { nom: gagnante.valeur, ligne };
      finDeLigne(flux, 'la gagnante');
    } else {
      throw new ErreurSyntaxique(`dans l'expérience « ${nom} », chaque ligne est « variante "…" pour …% » ou « gagnante "…" ».`, ligne);
    }
    flux.sauterFinsDeLigne();
  }
  flux.accepter('DEDENT');
  return experience;
}

/** « l'experience "connexion" » là où une valeur est attendue : le nom de la variante tirée. */
export function analyserValeurExperience(flux: FluxTokens): VarianteExperience | undefined {
  if (!estLeMot(flux.actuel(), 'experience') || flux.regarder(1).type !== 'CHAINE') return undefined;
  const debut = flux.avancer();
  return { type: 'VarianteExperience', nom: flux.avancer().valeur, ligne: debut.ligne };
}

/** « compter la reussite de l'experience "connexion" » en tête d'une ligne d'action. */
export function estCompterReussite(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'compter') && estLeMot(flux.regarder(1), 'reussite') && estLeMot(flux.regarder(2), 'experience') && flux.regarder(3).type === 'CHAINE';
}

export function analyserCompterReussite(flux: FluxTokens): CompterReussite {
  const debut = flux.avancer();
  flux.avancer();
  flux.avancer();
  return { type: 'CompterReussite', nom: flux.avancer().valeur, ligne: debut.ligne };
}
