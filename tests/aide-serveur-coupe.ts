import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { programme } from './analyse/aide.js';

/** L'application des essais « hors ligne vers une source » : un nom, un nombre de non lues, une liste d'avis. */
export const atelier = (base: string): string => programme(
  'source "atelier" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '>delai 2 secondes', '>enveloppe ""', '>erreur dans "message"',
  '>donnee personne :', '>>nom : texte', '>donnee dossier :', '>>profil : personne',
  '>donnee avis :', '>>titre : texte', '>>lue : booleen', '>donnee lot :', '>>avis : liste de avis',
  '>donnee compteur :', '>>nonLues : nombre',
  '>route "profil" :', '>>lire un dossier', '>>modifier personne', '>route "avis" :', '>>lire un lot', '>route "non-lues" :', '>>lire un compteur',
  '>route "avis/:id" :', '>>supprimer avis', '>route "avis/:id/lue" :', '>>creer compteur',
  '', "pages gardees sur l'appareil", '',
  'variable compte = rien avec partagee', 'variable compteur = rien avec partagee', 'variable lignes = [] avec partagee', '',
  'page "accueil" :', '>titre "Accueil"', '>variable lot = rien', '>variable suite = ""',
  '>quand la page se charge :', '>>envoyer requete vers "profil" de la source "atelier" dans compte', '>>envoyer requete vers "non-lues" de la source "atelier" dans compteur',
  '>>envoyer requete vers "avis" de la source "atelier" dans lot', ">>si lot n'est pas rien :", '>>>changer lignes par lot.avis',
  '>champ "Nom"', '>texte suite', ">si compte n'est pas rien :", '>>texte compte.profil.nom', ">si compteur n'est pas rien :", '>>texte "{compteur.nonLues}"',
  '>bouton "Changer"', '>quand l\'utilisateur clique sur "Changer" :', ">>si compte n'est pas rien :", '>>>calcul moi = compte.profil',
  '>>>changer compte.profil.nom par champ "Nom"', '>>>essayer :', '>>>>modifier moi dans "profil" de la source "atelier" avec nom = champ "Nom" hors ligne', '>>>>changer suite par "fait"', '>>>si erreur :', '>>>>changer suite par "refus : {raison}"',
  '>pour chaque ligne_lue dans lignes :', '>>texte ligne_lue.titre',
  '>>bouton "Lire"', '>>quand l\'utilisateur clique sur "Lire" :', '>>>changer ligne_lue.lue par vrai', ">>>si compteur n'est pas rien :", '>>>>changer compteur.nonLues par compteur.nonLues - 1',
  '>>>envoyer requete vers "avis/{ligne_lue.id}/lue" de la source "atelier" hors ligne',
  '>>bouton "Retirer"', '>>quand l\'utilisateur clique sur "Retirer" :', '>>>retirer ligne_lue de lignes', '>>>supprimer ligne_lue de "avis/:id" de la source "atelier" hors ligne',
);

export interface Recu { methode: string; adresse: string; compte: string; cle: string; corps: any }
type Compte = { nom: string; avis: { id: string; titre: string; lue: boolean }[] };

/**
 * Un vrai petit serveur, qu'on coupe et qu'on rallume sur le même port. La personne est dans le cookie (« qui=ada ») ou dans le
 * jeton (« Bearer jeton-ada ») ; un jeton périmé reçoit un 401. Chaque clé d'envoi n'est exécutée qu'une fois.
 */
export async function serveurCoupe() {
  const recus: Recu[] = [], faits: string[] = [], cles = new Map<string, unknown>(), perimes = new Set<string>(), comptes = new Map<string, Compte>();
  /** Le prochain envoi : exécuté, mais sa réponse se perd ; ou refusé avec ce statut. */
  const suite: { perdre?: number; refuser?: [number, unknown][]; lenteur?: number; /** Accepte la connexion et ne répond jamais ; ou un relais répond à sa place. */ muet?: boolean; relais?: number } = {};
  const compte = (id: string): Compte => comptes.get(id) ?? comptes.set(id, { nom: `${id} au départ`, avis: ['a1', 'a2', 'a3'].map((x) => ({ id: x, titre: `Avis ${x}`, lue: false })) }).get(id)!;
  /** Les petites questions « es-tu là ? », et l'heure de chacune. */
  const questions: number[] = [];
  let port = 0, serveur: Server;
  const traiter = (): Server => createServer((req, res) => {
    let texte = '';
    req.on('data', (m) => { texte += m; }).on('end', async () => {
      const rendre = (statut: number, d: unknown): void => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(d)); };
      const jeton = /^Bearer jeton-(\w+)$/.exec(req.headers.authorization ?? '')?.[1] ?? /qui=(\w+)/.exec(req.headers.cookie ?? '')?.[1] ?? '';
      const qui = jeton.replace(/\d+$/, ''), adresse = req.url!.split('?')[0]!, permis = qui !== '' && !perimes.has(jeton), corps = texte ? JSON.parse(texte) : undefined;
      if (adresse === '/auth/me') questions.push(Date.now());
      if (suite.muet) return;
      if (suite.relais) { res.writeHead(suite.relais, { connection: 'close' }); return void res.end('<html>'); }
      if (adresse === '/auth/me') return permis ? rendre(200, { data: { id: qui } }) : rendre(401, {});
      if (adresse === '/auth/refresh') { const s = /suite-(\w+)/.exec(texte)?.[1]; return s && !perimes.has(`suite-${s}`) ? rendre(200, { data: { token: `jeton-${s}9`, refreshToken: `suite-${s}` } }) : rendre(401, {}); }
      if (adresse.startsWith('/auth/')) return rendre(200, { data: {} });
      recus.push({ methode: req.method!, adresse, compte: permis ? qui : `(${jeton})`, cle: String(req.headers['idempotency-key'] ?? ''), corps });
      if (!permis) return rendre(401, { message: 'Connecte-toi.' });
      const c = compte(qui);
      if (req.method === 'GET') {
        if (suite.lenteur) await new Promise((r) => setTimeout(r, suite.lenteur));
        return rendre(200, adresse === '/profil' ? { profil: { id: `p-${qui}`, nom: c.nom } } : adresse === '/non-lues' ? { nonLues: c.avis.filter((a) => !a.lue).length } : { avis: c.avis });
      }
      const refus = suite.refuser?.shift();
      // Un portail Wi-Fi : une page à la place de la réponse.
      if (refus && typeof refus[1] === 'string' && refus[1].startsWith('<!')) { res.writeHead(refus[0], { 'content-type': 'text/html; charset=utf-8', 'access-control-allow-origin': req.headers.origin ?? '*', 'access-control-allow-credentials': 'true' }); return void res.end(refus[1]); }
      if (refus) return rendre(refus[0], refus[1]);
      const cle = String(req.headers['idempotency-key'] ?? '');
      if (!cles.has(cle)) {
        const id = adresse.split('/')[2];
        faits.push(`${qui} ${req.method} ${adresse}${corps?.nom !== undefined ? ` ${corps.nom}` : ''}`);
        if (adresse === '/profil') c.nom = corps.nom;
        else if (req.method === 'DELETE') c.avis = c.avis.filter((a) => a.id !== id);
        else c.avis = c.avis.map((a) => (a.id === id ? { ...a, lue: true } : a));
        cles.set(cle, { nonLues: c.avis.filter((a) => !a.lue).length });
      }
      if (suite.perdre) { suite.perdre--; return void res.destroy(); }
      rendre(200, cles.get(cle));
    });
  });
  const rallumer = async (): Promise<void> => { serveur = traiter(); await new Promise<void>((pret, non) => serveur.once('error', non).listen(port, '127.0.0.1', pret)); port = (serveur.address() as AddressInfo).port; };
  const couper = async (): Promise<void> => { serveur.closeAllConnections(); await new Promise<void>((fin) => serveur.close(() => fin())); };
  await rallumer();
  return {
    base: `http://127.0.0.1:${port}`, port, recus, faits, questions, perimes, comptes, compte, suite, couper, rallumer,
    /** Oublie ce qui a été reçu et fait, garde les comptes. */
    neuf: () => { recus.length = 0; faits.length = 0; questions.length = 0; },
  };
}
export type ServeurCoupe = Awaited<ReturnType<typeof serveurCoupe>>;
