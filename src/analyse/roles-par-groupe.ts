/**
 * « roles gerant et vendeur dans chaque boutique selon membre » : le même compte a un rôle dans une boutique et un autre
 * ailleurs. La donnée « membre » dit qui est où ; le serveur la relit à chaque requête. Ce qui ne sait pas encore de quelle
 * boutique on parle est refusé ici, plutôt que d'ouvrir un droit partout.
 */
import type { Serveur } from '../parser/ast.js';
import { proposerNom } from './suggestions.js';
import { rolesDe } from './roles.js';

type Erreur = (message: string, ligne: number) => void;

export function verifierRolesParGroupe(serveur: Serveur, erreur: Erreur): void {
  const dans = serveur.rolesDans;
  if (!dans) return;
  const { groupe, selon, ligne } = dans;
  const roles = serveur.roles ?? [];
  const membre = serveur.donnees.find((d) => d.nom === selon);
  if (roles.length === 0) {
    // Les conseils qui suivent citent les rôles : sans aucun rôle, ils ne diraient rien.
    erreur(`nommez au moins un rôle : roles gerant et vendeur dans chaque ${groupe} selon ${selon}`, ligne);
    return;
  }
  if (!membre) {
    erreur(`la donnée « ${selon} » n'existe pas dans ce serveur : elle garde le compte, la ${groupe} et le rôle de chacun.${proposerNom(selon, serveur.donnees.map((d) => d.nom))}`, ligne);
    return;
  }
  if (membre.par !== groupe) erreur(`« ${selon} » dit qui est dans chaque ${groupe} : écrivez donnee ${selon} par ${groupe} : …`, membre.ligne);
  for (const nom of ['compte', 'role']) {
    const champ = membre.champs.find((c) => c.nom === nom);
    if (!champ || champ.type.genre !== 'texte') erreur(`« ${selon} » a besoin d'un champ « ${nom} : texte » : il garde ${nom === 'compte' ? 'le compte de la personne' : 'son rôle'}.`, champ?.ligne ?? membre.ligne);
    else if (champ.enSecret) erreur(`« ${nom} » se lit à chaque requête pour savoir qui a quel droit : il ne peut pas être « en secret ».`, champ.ligne);
  }
  const dedans = (nom: string | undefined) => nom === groupe || serveur.donnees.find((d) => d.nom === nom)?.par === groupe;
  const conseil = `« ses membres peuvent … », ou l'un des rôles : ${roles.join(', ')}`;
  for (const route of serveur.routes) {
    const donnee = serveur.donnees.find((d) => d.nom === route.regles[0]?.donnee);
    for (const regle of route.regles) {
      const aDesRoles = rolesDe(regle.qui).length > 0;
      if (aDesRoles && !dedans(regle.donnee)) {
        erreur(`« ${rolesDe(regle.qui).join(', ')} » est un rôle dans une ${groupe}, et « ${regle.donnee} » n'est pas rangée par ${groupe} : écrivez donnee ${regle.donnee} par ${groupe} : …, ou une autre règle (« connecte », « seul admin »).`, regle.ligne);
      }
      const creeLeGroupe = regle.donnee === groupe && regle.actions.every((a) => a === 'creer');
      if (!aDesRoles && dedans(regle.donnee) && !(creeLeGroupe && regle.qui === 'connecte') && regle.qui !== 'tout_le_monde') {
        erreur(`« ${regle.donnee} » appartient à une ${groupe} : dites qui, dans cette ${groupe} (${conseil}).${regle.donnee === groupe ? ` « connecte peut creer ${groupe} » reste possible : la personne en devient « ${roles[0]} ».` : ''}`, regle.ligne);
      }
      if (regle.qui === 'tout_le_monde' && dedans(regle.donnee)) erreur(`« ${regle.donnee} » appartient à une ${groupe} : « tout le monde » l'ouvrirait à toutes. Dites qui, dans cette ${groupe} (${conseil}).`, regle.ligne);
      if ((regle.si || regle.auteur) && dedans(regle.donnee)) erreur(`« si » et « seul son auteur » ne se combinent pas encore avec un rôle par ${groupe}.`, regle.ligne);
    }
    for (const action of route.actions ?? []) {
      if (rolesDe(action.qui).length === 0 && donnee && dedans(donnee.nom)) erreur(`« faire "${action.nom}" » agit dans une ${groupe} : dites qui, dans cette ${groupe} (${conseil}).`, action.ligne);
    }
    if (donnee && dedans(donnee.nom)) {
      if (route.cache) erreur(`« en cache » garderait une réponse après un changement de rôle : les données d'une ${groupe} se lisent toujours sur le serveur.`, route.ligne);
    }
    // Un agent externe a sa propre route, sans règle : la donnée qu'il touche est dans son droit.
    const externe = route.droitsMcp?.find((d) => dedans(d.donnee));
    if (externe) erreur(`un agent externe ne sait pas encore dans quelle ${groupe} il agit.`, externe.ligne);
  }
  for (const libre of serveur.requetesLibres ?? []) {
    if (rolesDe(libre.qui).length && !libre.chemin.toLowerCase().split('/').includes(`:${groupe}`)) erreur(`« ${rolesDe(libre.qui).join(', ')} » est un rôle dans une ${groupe} : l'adresse doit dire laquelle, par exemple « /${groupe}s/:${groupe}/… ».`, libre.ligneDroit ?? libre.ligne);
  }
  const prevenus = (noeud: unknown): void => {
    if (Array.isArray(noeud)) return noeud.forEach(prevenus);
    if (!noeud || typeof noeud !== 'object') return;
    const n = noeud as { destinataire?: { genre?: string; roles?: string[] }; ligne?: number };
    if (n.destinataire?.genre === 'roles' && n.destinataire.roles?.some((r) => roles.includes(r))) erreur(`« ${n.destinataire.roles.join(', ')} » est un rôle dans une ${groupe} : prévenez chaque personne (pour chaque m dans ${selon} ou ${groupe} est … : envoyer notification a m.compte …).`, n.ligne ?? ligne);
    Object.values(noeud).forEach(prevenus);
  };
  prevenus(serveur);
  if (serveur.agents?.length) erreur(`les agents ne savent pas encore dans quelle ${groupe} ils agissent quand un compte peut être dans plusieurs.`, serveur.agents[0]!.ligne);
  if (serveur.inscriptionLibre && roles.includes(serveur.inscriptionLibre.role)) erreur(`« ${serveur.inscriptionLibre.role} » est un rôle dans une ${groupe} : l'inscription donne un compte simple (« inscription libre comme membre »), et la ${groupe} donne le rôle.`, serveur.inscriptionLibre.ligne);
  // Une discussion ou une salle réunit des rôles : ceux du compte, alors qu'ici chacun change de rôle d'un groupe à l'autre.
  const parle = serveur.salons?.[0] ?? serveur.discussions?.find((d) => d.entre.some((r) => roles.includes(r))) ?? serveur.salles?.find((s) => [...s.pour, ...(s.animateurs ?? [])].some((r) => roles.includes(r)));
  if (parle) erreur(`un salon ou une discussion ne sait pas encore dans quelle ${groupe} parle chacun.`, parle.ligne);
}

/** Dans une page, un rôle par groupe ne se lit pas : la page ne sait pas de quelle boutique il s'agit. Le serveur, lui, vérifie toujours. */
export function rolesParGroupeDansLesPages(noeuds: unknown, serveurs: Serveur[], erreur: Erreur): void {
  const roles = new Map(serveurs.flatMap((s) => (s.rolesDans ? (s.roles ?? []).map((r) => [r, s.rolesDans!.groupe] as const) : [])));
  if (roles.size === 0) return;
  // Une route dont la donnée appartient à un groupe : elle ne s'annonce pas « en direct ».
  const fermees = new Set(serveurs.flatMap((s) => (s.rolesDans ? s.routes.filter((r) => { const d = s.donnees.find((x) => x.nom === r.regles[0]?.donnee); return d && (d.par === s.rolesDans!.groupe || d.nom === s.rolesDans!.groupe); }).map((r) => r.adresse.replace(/^\//, '')) : [])));
  const visiter = (noeud: unknown): void => {
    if (Array.isArray(noeud)) return noeud.forEach(visiter);
    if (!noeud || typeof noeud !== 'object') return;
    const n = noeud as { type?: string; qui?: string; etat?: string; role?: unknown; ligne?: number };
    if (n.type === 'Serveur') return;
    const lue = noeud as { direct?: unknown; adresse?: unknown };
    if (lue.direct === true && typeof lue.adresse === 'string' && fermees.has(lue.adresse.replace(/^\//, ''))) erreur(`« en direct » ne sait pas encore à qui annoncer « ${lue.adresse} » quand chacun peut être dans plusieurs groupes : relisez-la sans « en direct ».`, n.ligne ?? 1);
    const nommes = [...rolesDe(n.qui), ...(n.type === 'EtatUtilisateur' ? rolesDe(n.etat) : []), ...(n.type === 'Invitation' && typeof n.role === 'string' ? [n.role] : [])];
    for (const r of nommes) if (roles.has(r)) erreur(`« ${r} » est un rôle dans une ${roles.get(r)} : la page ne sait pas laquelle. Affichez selon la réponse du serveur (par exemple le rôle qu'il renvoie avec chaque ${roles.get(r)}) ; c'est lui qui protège.`, n.ligne ?? 1);
    Object.values(noeud).forEach(visiter);
  };
  visiter(noeuds);
}
