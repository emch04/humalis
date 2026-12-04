import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';

const moteur = (source: string) => genererProjetMoteur(compiler(source).application!, { nom: 'b', adresse: 'https://b.cd', source: 'b.humalis' });
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { programme, erreurs } from './analyse/aide.js';

// Les défauts du langage trouvés en écrivant Boutique Démo, corrigés un par un (humalis-notes, 2026-11-01).
describe('défauts trouvés avec Boutique Démo', () => {
  it('le même bouton dans « si » et dans « sinon » : chaque événement vise celui de sa branche', () => {
    const source = programme(
      'page "p" :',
      '>titre "P"',
      '>variable replie = faux',
      '>si replie est vrai :',
      '>>bouton "Se déconnecter"',
      '>>quand l\'utilisateur clique sur "Se déconnecter" :',
      '>>>changer replie par faux',
      '>sinon :',
      '>>bouton "Se déconnecter"',
      '>>quand l\'utilisateur clique sur "Se déconnecter" :',
      '>>>changer replie par vrai',
    );
    expect(erreurs(source)).toEqual([]);
    const page = moteur(source).get('src/couches/p.js')!;
    // Deux boutons, deux gestionnaires distincts.
    expect(page).toContain("ecouter(r[0], 'click', quandCliqueSeDeconnecter);");
    expect(page).toContain("ecouter(r[0], 'click', quandCliqueSeDeconnecter2);");
    expect(page).toContain('replie.v = false;');
    expect(page).toContain('replie.v = true;');
  });

  it('deux boutons de même nom au même niveau restent signalés', () => {
    const source = programme('page "p" :', '>titre "P"', '>bouton "Ok"', '>bouton "Ok"', '>quand l\'utilisateur clique sur "Ok" :', '>>afficher "a"');
    expect(erreurs(source).join('\n')).toMatch(/deux éléments s'appellent « Ok »/);
  });

  it('« arrondi de (a - b) » : la parenthèse ouvre la valeur, ce n’est pas une fonction « arrondi »', () => {
    const source = programme('page "p" :', '>variable vendus = 7', '>variable rendus = 2', '>calcul part = arrondi de (vendus - rendus) * 100 / 7', '>titre "P"', '>texte "{part}"');
    expect(erreurs(source)).toEqual([]);
    expect(JSON.stringify(compiler(source).application!.ecrans[0])).toContain('"type":"arrondi"');
  });

  it('deux dates se comparent : « jour est superieur a debut » avec debut = aujourd’hui moins 7 jours', () => {
    const source = programme(
      'serveur "s" :',
      '>donnee commande :',
      '>>nom : texte',
      '>>jour : date',
      '>route "commandes" :',
      '>>tout le monde peut creer commande',
      '>>seul admin peut lire commande',
      '>>seul admin peut modifier commande',
      '',
      'page "p" :',
      '>titre "P"',
      '>variable commandes = []',
      '>quand la page se charge :',
      '>>envoyer requete vers "commandes" dans commandes',
      '>calcul debut = aujourd\'hui moins 7 jours',
      '>calcul recentes = commandes dont jour est superieur a debut',
      '>calcul combien = nombre de recentes',
      '>texte "{combien} commandes"',
    );
    expect(erreurs(source)).toEqual([]);
    // Un nombre ne se compare toujours pas à un texte qui n'est pas une date.
    expect(erreurs(programme('page "p" :', '>titre "P"', '>variable nom = "Rey"', '>si nom est superieur a 3 :', '>>texte "x"')).join('\n')).toMatch(/compare des nombres/);
  });

  it('le titre d’une section n’est pas un second titre principal', () => {
    const avertissements = compiler(programme('page "p" :', '>titre "P"', '>section "Les CGV" :', '>>texte "Bonjour"')).diagnostics.map((d) => d.message).join('\n');
    expect(avertissements).not.toMatch(/plusieurs titres principaux/);
    const deux = compiler(programme('page "p" :', '>titre "P"', '>titre "Q"')).diagnostics.map((d) => d.message).join('\n');
    expect(deux).toMatch(/plusieurs titres principaux/);
  });

  it('dans une boucle, un événement vise un bouton par son texte à {variables} (« Voir {c.nom} »)', () => {
    const source = programme(
      'page "p" :',
      '>titre "P"',
      '>variable clients = [fiche avec nom "Awa", fiche avec nom "Rey"]',
      '>pour chaque c dans clients :',
      '>>bouton "Voir {c.nom}"',
      '>>quand l\'utilisateur clique sur "Voir {c.nom}" :',
      '>>>afficher "{c.nom}"',
    );
    expect(erreurs(source)).toEqual([]);
  });

  it('« page "mentions-legales" » a l’adresse /mentions-legales (les traits d’union restent)', () => {
    const source = programme('page "accueil" :', '>titre "Accueil"', '>lien "Mentions" vers "mentions-legales"', '', 'page "mentions-legales" :', '>titre "Mentions légales"');
    expect(erreurs(source)).toEqual([]);
    const fichiers = moteur(source);
    expect(fichiers.get('index.html')).toContain('<a href="/mentions-legales"');
    expect(fichiers.has('mentions-legales/index.html')).toBe(true);
    // Le nom du fichier du script peut garder « _ » ; l'adresse, jamais.
    expect(fichiers.get('src/humalis/navigation.js')).toContain('"mentions-legales":"/mentions-legales"');
    expect(fichiers.get('src/humalis/navigation.js')).not.toContain('"/mentions_legales"');
  });

  it('une valeur peut-être absente dans un texte à trous s’écrit vide, pas « undefined »', () => {
    const source = programme(
      'serveur "s" :',
      '>donnee reglage :',
      '>>boutique : texte',
      '>route "reglages" :',
      '>>tout le monde peut lire reglage',
      '>>seul admin peut modifier reglage',
      '',
      'page "p" :',
      '>titre "P"',
      '>variable reglages = []',
      '>quand la page se charge :',
      '>>envoyer requete vers "reglages" dans reglages',
      '>calcul reglage = premier de reglages',
      '>formulaire "f" :',
      '>>champ "Nom" avec indice "{reglage.boutique}"',
      '>>bouton "Ok"',
      '>quand le formulaire "f" est soumis :',
      // « rien » vérifié : dans un événement, la valeur peut-être absente se vérifie avant d'être lue.
      '>>si reglage est different de rien :',
      '>>>afficher "{reglage.boutique}"',
    );
    expect(erreurs(source)).toEqual([]);
    const page = moteur(source).get('src/couches/p.js')!;
    expect(page).toContain("attribut(r[1], 'placeholder', () => `${reglage()?.boutique ?? ''}`);");
    expect(page).toContain("afficherMessage(`${reglage()?.boutique ?? ''}`, 'info');");
    expect(page).not.toMatch(/\$\{reglage\(\)\?\.boutique\}/);
  });

  it('« si erreur » reçoit la raison du refus du serveur, pas toujours « Le serveur n’a pas répondu »', async () => {
    const source = programme(
      'serveur "s" :',
      '>donnee produit :',
      '>>prix : nombre',
      '>route "produits" :',
      '>>tout le monde peut lire produit',
      '>>tout le monde peut creer produit',
      '',
      'page "p" :',
      '>titre "P"',
      '>bouton "Créer"',
      '>quand l\'utilisateur clique sur "Créer" :',
      '>>essayer :',
      '>>>envoyer requete vers "produits" avec prix = 3',
      '>>si erreur :',
      '>>>afficher erreur "{raison}"',
    );
    const fichiers = moteur(source);
    expect(fichiers.get('src/couches/p.js')).toContain('return serveur.raison();');
    const serveur = fichiers.get('src/humalis/serveur.js')!;
    expect(serveur).toContain("corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.'");
    expect(serveur).toContain('raison: () => derniereRaison,');
  });

  it('une fonction du haut du fichier se lit dans le pied', () => {
    const source = 'fonction double avec x :\n    rendre x * 2\n\npied :\n    calcul d = double(2)\n    texte "{d}"\n\npage "p" :\n    titre "P"\n';
    expect(erreurs(source)).toEqual([]);
    expect(moteur(source).get('src/humalis/composants.js')).toContain("import { double } from './fonctions.js';");
  });

  it('somme de panier.prix marche sur une liste vide au départ', () => {
    const source = programme(
      'page "p" :',
      '>titre "P"',
      '>variable panier = []',
      '>calcul total = somme de panier.prix',
      '>texte "{total}"',
      '>bouton "Ajouter"',
      '>quand l\'utilisateur clique sur "Ajouter" :',
      '>>ajouter fiche avec prix 3 à panier',
    );
    expect(erreurs(source)).toEqual([]);
  });

  it('un mot de passe a son œil sur le site statique', () => {
    const source = programme('page "p" :', '>titre "P"', '>champ mot de passe "Secret"');
    expect(erreurs(source)).toEqual([]);
    const application = compiler(source).application!;
    const statique = genererProjetStatique(application, { nom: 'b', adresse: 'https://b.cd', source: 'b.humalis' } as never);
    const outils = statique.get('humalis/humalis.js')!;
    expect(outils).toContain('function activerMotsDePasse()');
    expect(outils).toContain('activerMotsDePasse();');
    expect([...statique.values()].join('\n')).toContain('.humalis-mot-de-passe-oeil');
  });
});
