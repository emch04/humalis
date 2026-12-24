/**
 * « refus dans "message" » et « texte du refus … en anglais … » : la clé JSON et les textes
 * (français par défaut, anglais selon Accept-Language) des refus du serveur. Les refus de
 * session et d'anti-CSRF venus des paquets gardent leur forme ({ success: false, code, … }).
 */
import type { ServeurRI } from '../../ri/types.js';

export const avecRefusPersonnalises = (serveur: ServeurRI): boolean =>
  serveur.refusDans !== undefined || (serveur.textesRefus !== undefined && Object.keys(serveur.textesRefus).length > 0);

export const avecReponseEnrichie = (serveur: ServeurRI): boolean =>
  serveur.routes.some((r) => Boolean(r.enveloppe?.avecRole || r.enveloppe?.message || r.enveloppe?.messageCreation || r.enveloppe?.messageModification));

export const avecModuleRefus = (serveur: ServeurRI): boolean => avecRefusPersonnalises(serveur) || avecReponseEnrichie(serveur) || Boolean(serveur.journauxScelles?.length);

/** src/humalis/refus.ts */
export const REFUS_TS = String.raw`import type { Request, RequestHandler, Response } from 'express';

export interface TexteBilingue {
  fr: string;
  en?: string;
}
export type SorteRefus = 'introuvable' | 'interdit' | 'donnees' | 'session' | 'csrf';
export type TextesRefus = Partial<Record<SorteRefus, TexteBilingue>>;

/** Résout la langue de la requête depuis Accept-Language : anglais si demandé avant le français, français par défaut. */
export function langueDe(req: Request): 'fr' | 'en' {
  const brut = req.headers['accept-language'];
  const entete = Array.isArray(brut) ? brut.join(',') : typeof brut === 'string' ? brut : '';
  if (!entete) return 'fr';
  const choix = entete
    .split(',')
    .map((morceau, ordre) => {
      const [tagBrut, ...params] = morceau.trim().split(';');
      const tag = (tagBrut ?? '').trim().toLowerCase();
      let q = 1;
      for (const p of params) {
        const m = /^q\s*=\s*([0-9.]+)$/i.exec(p.trim());
        if (m) q = Number(m[1]);
      }
      return { tag, q: Number.isFinite(q) ? q : 0, ordre };
    })
    .filter((c) => c.tag !== '' && c.q > 0)
    .sort((a, b) => b.q - a.q || a.ordre - b.ordre);
  for (const c of choix) {
    const base = c.tag.split('-')[0];
    if (base === 'en') return 'en';
    if (base === 'fr') return 'fr';
  }
  return 'fr';
}

export function choisirTexte(req: Request, texte: TexteBilingue): string {
  return langueDe(req) === 'en' && texte.en !== undefined ? texte.en : texte.fr;
}

/** Remplace les marqueurs « {champ} » d'un message de réponse depuis la fiche rendue. */
export function rendreMessage(req: Request, modele: TexteBilingue, fiche: Record<string, unknown>): string {
  return choisirTexte(req, modele).replace(/\{([^}]+)\}/g, (_, cle: string) => String(fiche[cle] ?? ''));
}

/** Met les clés dans l'ordre du programme : id, puis les champs déclarés, puis le rôle (si demandé). */
export function ordonnerFiche(fiche: Record<string, unknown>, champs: readonly string[], role?: string): Record<string, unknown> {
  const sortie: Record<string, unknown> = { id: fiche.id };
  for (const champ of champs) if (Object.hasOwn(fiche, champ)) sortie[champ] = fiche[champ];
  if (role !== undefined) sortie.role = role;
  return sortie;
}

/** Retire le champ « role » envoyé par le client sur une route où le rôle est calculé par le serveur. */
export function sansRoleEnvoye(corps: unknown): unknown {
  if (!corps || typeof corps !== 'object' || Array.isArray(corps) || !Object.hasOwn(corps, 'role')) return corps;
  const copie = { ...(corps as Record<string, unknown>) };
  delete copie.role;
  return copie;
}

/** Vrai si le corps JSON contient un octet nul (refusé par PostgreSQL dans les textes). */
export function contientOctetNul(valeur: unknown, profondeur = 0): boolean {
  if (typeof valeur === 'string') return valeur.includes('\0');
  if (profondeur > 32 || valeur === null || typeof valeur !== 'object') return false;
  if (Array.isArray(valeur)) return valeur.some((v) => contientOctetNul(v, profondeur + 1));
  for (const [cle, element] of Object.entries(valeur)) {
    if (contientOctetNul(cle, profondeur + 1) || contientOctetNul(element, profondeur + 1)) return true;
  }
  return false;
}

function extraireChamp(message: string): string {
  const champ = /le champ « ([^»]+) »/.exec(message) ?? /précisez « ([^»]+) »/.exec(message) ?? /« ([^»]+) » :/.exec(message);
  if (champ?.[1]) return champ[1];
  if (/caractère Unicode|mal formé/i.test(message)) return 'caracteres';
  if (/l'adresse|morceau de l'adresse/i.test(message)) return 'adresse';
  return 'donnees';
}

function codeDuPaquet(statut: number, corps: Record<string, unknown>): string | undefined {
  if (typeof corps.code === 'string' && corps.code) return corps.code;
  const texte = String(corps.message ?? corps.error ?? '').trim();
  if (/csrf/i.test(texte)) return 'CSRF_INVALID';
  if (/^session expired/i.test(texte)) return 'SESSION_EXPIRED';
  if (/^unauthorized/i.test(texte) || statut === 401) return 'UNAUTHORIZED';
  return undefined;
}

/**
 * À monter avant le routeur du pack : met chaque refus dans la clé demandée (ex. « message »)
 * et applique les textes français / anglais du programme. Les refus de session et d'anti-CSRF
 * venus des paquets gardent leur forme ({ success: false, code, … }).
 */
export function formaterRefus(cle: string, textes: TextesRefus): RequestHandler {
  return (req, res, next) => {
    const json = res.json.bind(res) as Response['json'];
    res.json = ((corps: unknown) => {
      if (res.statusCode < 400 || !corps || typeof corps !== 'object' || Array.isArray(corps)) return json(corps);
      const brut = typeof (corps as { toJSON?: unknown }).toJSON === 'function' ? (corps as { toJSON: () => unknown }).toJSON() : corps;
      if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return json(corps);
      const objet = brut as Record<string, unknown>;
      if (objet.success === false) {
        const code = codeDuPaquet(res.statusCode, objet);
        if ((code === 'UNAUTHORIZED' || code === 'SESSION_EXPIRED') && textes.session) {
          const t = choisirTexte(req, textes.session);
          return json({ success: false, code, [cle]: t, error: t });
        }
        if (code === 'CSRF_INVALID' && textes.csrf) {
          const t = choisirTexte(req, textes.csrf);
          return json({ success: false, code, [cle]: t, error: t });
        }
        if (cle !== 'message' && typeof objet.message === 'string') {
          const sortie: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(objet)) sortie[k === 'message' ? cle : k] = v;
          return json(sortie);
        }
        return json(objet);
      }
      if (typeof objet.erreur === 'string') {
        let texte = objet.erreur;
        if (res.statusCode === 404 && textes.introuvable) texte = choisirTexte(req, textes.introuvable);
        else if (res.statusCode === 403 && textes.interdit) texte = choisirTexte(req, textes.interdit);
        else if (res.statusCode === 400 && textes.donnees) {
          const champs = typeof res.locals.humalisChamps === 'string' && res.locals.humalisChamps ? res.locals.humalisChamps : extraireChamp(objet.erreur);
          texte = choisirTexte(req, textes.donnees).replaceAll('{champs}', champs);
        } else if (res.statusCode === 401 && textes.session) texte = choisirTexte(req, textes.session);
        return json({ [cle]: texte });
      }
      return json(objet);
    }) as Response['json'];
    next();
  };
}
`;
