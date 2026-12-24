import { describe, expect, it } from 'vitest';
import { compilerProjet, type Lecteur } from '../src/fichiers.js';

/**
 * Un serveur rangé en plusieurs fichiers : chaque fichier écrit « serveur "ecole" : », avec ses données et ses routes.
 * Humalis les réunit : c'est un seul serveur, comme si tout était dans le même bloc.
 */
const disque = (fichiers: Record<string, string>): Lecteur => (chemin) => fichiers[chemin];
const PAGE = '\npage "accueil" :\n    titre "Accueil"\n';
const compiler = (fichiers: Record<string, string>) => {
  const principal = Object.keys(fichiers).filter((f) => f !== 'a.humalis').map((f) => `utiliser fichier "./${f}"\n`).join('') + (fichiers['a.humalis'] ?? '') + PAGE;
  const r = compilerProjet('a.humalis', disque({ ...fichiers, 'a.humalis': principal }));
  return { r, erreurs: r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.fichier}:${d.ligne} ${d.message}`), serveur: r.application?.serveurs[0] };
};
const SOCLE = `serveur "ecole" :
    roles directeur et enseignant
    emails
    donnee classe :
        nom : texte
    route "classes" :
        seul directeur peut lire classe
        directeur peut creer classe
`;
const ELEVES = `serveur "ecole" :
    compte :
        telephone : texte
    donnee eleve :
        nom : texte
    route "eleves" :
        enseignant peut lire eleve
        seuls directeur et enseignant peuvent creer eleve
        quand eleve est cree :
            envoyer email aux admins avec sujet "Nouvel élève" et texte "{eleve.nom}"
`;

describe('un serveur en plusieurs fichiers', () => {
  it('« roles … dans chaque boutique », « refus dans » et « texte du refus » valent d’un fichier à l’autre', () => {
    const donnees = `serveur "ecole" :
    donnee boutique :
        nom : texte
    donnee membre par boutique :
        compte : texte
        role : texte
    route "boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier et supprimer boutique
    route "membres" :
        seul gerant peut lire et creer et modifier et supprimer membre
`;
    const roles = `serveur "ecole" :
    roles gerant et vendeur dans chaque boutique selon membre
    refus dans "message"
    texte du refus introuvable "Rien ici."
`;
    for (const fichiers of [{ 'a.humalis': donnees, 'b.humalis': roles }, { 'a.humalis': roles, 'b.humalis': donnees }] as Record<string, string>[]) {
      const { erreurs, serveur } = compiler(fichiers);
      expect(erreurs).toEqual([]);
      // Perdu, « gerant » deviendrait un rôle partout, et les fiches d'une boutique ne seraient plus gardées par ses rôles.
      expect(serveur?.rolesDans).toMatchObject({ groupe: 'boutique', selon: 'membre' });
      expect(serveur?.donnees.find((d) => d.nom === 'membre')?.membres).toBe('fiche');
      expect(serveur?.routes.find((r) => r.adresse === 'boutiques')?.droits.lire).toBe('role:gerant,vendeur');
      expect(serveur?.refusDans).toBe('message');
      expect(serveur?.textesRefus?.introuvable?.fr).toBe('Rien ici.');
    }
    expect(compiler({ 'a.humalis': donnees }).erreurs.join('\n')).toContain('« ses membres » demande des rôles par groupe');
    expect(compiler({ 'a.humalis': donnees, 'b.humalis': roles, 'c.humalis': 'serveur "ecole" :\n    refus dans "erreur"\n' }).erreurs.join('\n')).toContain('« refus dans » est déjà écrit');
  });

  it('« quand on recoit » et « journal scelle » d’un autre fichier ne se perdent pas', () => {
    const { erreurs, serveur } = compiler({
      'a.humalis': SOCLE,
      'b.humalis': `serveur "ecole" :
    quand on recoit GET "/ping" :
        connecte peut l'appeler
        repondre 204
    journal scelle trace :
        "classe.creation" donne "Classe créée"
        seul directeur peut lire trace
`,
    });
    expect(erreurs).toEqual([]);
    expect(serveur?.requetesLibres?.map((r) => r.chemin)).toEqual(['/ping']);
    expect(serveur?.journauxScelles?.map((j) => j.nom)).toEqual(['trace']);
  });

  it('réunit les données, les routes, les rôles et les comptes, dans les deux ordres', () => {
    for (const fichiers of [{ 'socle.humalis': SOCLE, 'eleves.humalis': ELEVES }, { 'eleves.humalis': ELEVES, 'socle.humalis': SOCLE }]) {
      const { erreurs, r, serveur } = compiler(fichiers);
      expect(erreurs).toEqual([]);
      expect(r.application!.serveurs).toHaveLength(1);
      expect(serveur!.donnees.map((d) => d.nom).sort()).toEqual(['classe', 'eleve']);
      expect(serveur!.routes.map((x) => x.adresse).sort()).toEqual(['classes', 'eleves']);
      expect(serveur!.routes.find((x) => x.adresse === 'eleves')!.droits).toMatchObject({ lire: 'role:enseignant', creer: 'role:directeur,enseignant' });
      expect(serveur!.champsCompte?.map((c) => c.nom)).toEqual(['telephone']);
    }
  });

  it('donne le même serveur que le même texte dans un seul fichier', () => {
    const corps = (t: string) => t.split('\n').slice(1).join('\n');
    const sansLignes = (v: unknown) => JSON.parse(JSON.stringify(v, (cle, x) => (/^ligne/.test(cle) ? undefined : x)));
    const ensemble = compiler({ 'tout.humalis': SOCLE + corps(ELEVES) });
    expect(ensemble.erreurs).toEqual([]);
    expect(sansLignes(compiler({ 'socle.humalis': SOCLE, 'eleves.humalis': ELEVES }).serveur)).toEqual(sansLignes(ensemble.serveur));
  });

  it('réunit aussi deux blocs du même fichier', () => {
    const { erreurs, r, serveur } = compiler({ 'b.humalis': `${SOCLE}\n${ELEVES}` });
    expect(erreurs).toEqual([]);
    expect(r.application!.serveurs).toHaveLength(1);
    expect(serveur!.routes.map((x) => x.adresse)).toEqual(['classes', 'eleves']);
  });

  it('garde à côté les autres serveurs du projet, chacun avec ses morceaux', () => {
    const { erreurs, r } = compiler({
      'socle.humalis': SOCLE,
      'frais1.humalis': 'serveur "frais" :\n    comptes du serveur "ecole"\n    donnee facture :\n        total : nombre\n',
      'eleves.humalis': ELEVES,
      'frais2.humalis': 'serveur "frais" :\n    route "factures" :\n        directeur peut lire facture\n',
    });
    expect(erreurs).toEqual([]);
    expect(r.application!.serveurs.map((s) => [s.nom, s.donnees.map((d) => d.nom)])).toEqual([['ecole', ['classe', 'eleve']], ['frais', ['facture']]]);
  });

  it('une route lit une donnée écrite dans un autre fichier : auteur, paiement et comptes compris', () => {
    const { erreurs, serveur } = compiler({
      'donnees.humalis': 'serveur "ecole" :\n    paiements\n    donnee note :\n        texte : texte\n    donnee frais :\n        total : nombre\n    compte :\n        telephone : texte\n',
      'notes.humalis': 'serveur "ecole" :\n    route "notes" :\n        connecte peut lire note\n        connecte peut creer note\n        seul son auteur peut modifier note\n',
      'frais.humalis': 'serveur "ecole" :\n    route "frais" :\n        connecte peut lire frais\n        connecte peut creer frais\n        quand frais est payee :\n            changer frais.total par 0\n',
      'comptes.humalis': 'serveur "ecole" :\n    compte :\n        classe : texte\n    route "comptes" :\n        seul admin peut lire comptes\n',
    });
    expect(erreurs).toEqual([]);
    const champs = (nom: string) => serveur!.donnees.find((d) => d.nom === nom)!.champs.map((c) => c.nom);
    expect(champs('note')).toEqual(['texte', 'auteur']);
    expect(champs('frais')).toEqual(['total', 'paye']);
    expect(serveur!.champsCompte?.map((c) => c.nom)).toEqual(['telephone', 'classe']);
    expect(serveur!.routeComptes).toBeDefined();
  });

  it('deux discussions dans deux fichiers partagent ce qu’elles ont en commun', () => {
    const { erreurs } = compiler({
      'a1.humalis': 'serveur "ecole" :\n    roles parent et enseignant\n    discussion "suivi" entre parent et enseignant\n',
      'b1.humalis': 'serveur "ecole" :\n    discussion "equipe" entre enseignant\n    salle "conseil" pour enseignant\n',
      'c1.humalis': 'serveur "ecole" :\n    salle "reunion" pour parent et enseignant\n',
    });
    expect(erreurs).toEqual([]);
  });

  it('dit ce qui est écrit deux fois, avec le fichier et la ligne', () => {
    const double = (phrase: string, suite = '') => compiler({ 'b.humalis': `serveur "ecole" :\n    ${phrase}\n${suite}`, 'c.humalis': `serveur "ecole" :\n    ${phrase}\n${suite}` }).erreurs;
    expect(double('donnee eleve :', '        nom : texte\n')).toEqual(['c.humalis:2 la donnée « eleve » est déjà déclarée (ligne 2 de b.humalis).']);
    expect(double("documentation de l'api")).toEqual(["c.humalis:2 « documentation de l'api » est déjà écrit dans le serveur « ecole » (ligne 2 de b.humalis) : une seule fois suffit."]);
    expect(double('mot de passe oublie vers "accueil"').join()).toContain('« mot de passe oublie » est déjà écrit dans le serveur « ecole » (ligne 2 de b.humalis)');
    // Dire deux fois que le serveur envoie des e-mails, ou reprendre un rôle, ne gêne personne.
    expect(double('emails')).toEqual([]);
    expect(double('roles directeur et parent')).toEqual([]);
  });

  it('un rôle sans « seul », déclaré nulle part, garde son message', () => {
    expect(compiler({ 'b.humalis': 'serveur "ecole" :\n    donnee d :\n        x : texte\n    route "d" :\n        visiteurs peut lire d\n' }).erreurs).toEqual([
      'b.humalis:5 qui peut agir ? Écrivez « tout le monde », « connecte » ou « seul admin », puis « peut … »',
    ]);
  });

  it('un paquet n’ajoute rien au serveur du projet, et deux noms restent deux serveurs', () => {
    const r = compilerProjet('a.humalis', disque({
      'a.humalis': `utiliser paquet "intrus"\n${SOCLE}${PAGE}`,
      'paquets/intrus/paquet.humalis.json': JSON.stringify({ nom: 'intrus', version: '1.0.0', description: 'x', principal: 'intrus.humalis' }),
      'paquets/intrus/intrus.humalis': 'serveur "ecole" :\n    donnee porte :\n        x : texte\n    route "portes" :\n        tout le monde peut lire porte\n',
    }));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join()).not.toBe('');
    expect(r.application?.serveurs.flatMap((s) => s.routes.map((x) => x.adresse)) ?? []).not.toContain('portes');
    expect(compiler({ 'b.humalis': SOCLE, 'c.humalis': ELEVES.replace('"ecole"', '"autre"').replace('enseignant peut lire', 'seul enseignant peut lire') }).r.application?.serveurs.map((s) => s.nom) ?? ['erreur']).not.toEqual(['ecole']);
  });
});
