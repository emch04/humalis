import { describe, it, expect } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { auClic, p, corps, compile, web, statique, desktop, fichier, erreurs, avertissements } from './aide.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { programme } from '../analyse/aide.js';

const MESSAGES = auClic(
  [
    'afficher reussite "Enregistré"',
    'afficher "Brouillon sauvegardé" pendant 10 secondes',
    'afficher avertissement "Connexion lente"',
    'afficher erreur "Impossible d’enregistrer" sans disparaitre',
    'afficher reussite "Produit retiré" avec action "Annuler" :',
    '>ajouter "Robe" a panier',
  ],
  ['>variable panier = []'],
);

describe('messages — le parser', () => {
  it('lit le genre, la durée, « sans disparaitre » et le bouton', () => {
    const evenement = corps(MESSAGES).find((i) => i.type === 'Evenement') as any;
    const [reussite, duree, avertissement, erreur, action] = evenement.corps;
    expect(reussite.message).toEqual({ genre: 'reussite' });
    expect(duree.message.duree.unite).toBe('seconde');
    expect(avertissement.message).toEqual({ genre: 'avertissement' });
    expect(erreur.action).toBe('afficherErreur');
    expect(erreur.message).toEqual({ persistant: true });
    expect(action.message.action.libelle).toBe('Annuler');
    expect(action.message.action.corps).toHaveLength(1);
  });

  it('garde le sens des programmes d’avant : « reussite » seul est une variable', () => {
    const source = auClic(['afficher reussite'], ['>variable reussite = "ok"']);
    const evenement = corps(source).find((i) => i.type === 'Evenement') as any;
    expect(evenement.corps[0].message).toBeUndefined();
    expect(erreurs(source)).toEqual([]);
  });
});

describe('messages — l’analyse', () => {
  it('accepte les messages de l’exemple', () => {
    expect(erreurs(MESSAGES)).toEqual([]);
    expect(avertissements(MESSAGES)).toEqual([]);
  });
  it('refuse une durée hors de 1 à 60 secondes', () => {
    expect(erreurs(auClic(['afficher "Bonjour" pendant 2 minutes']))[0]).toMatch(/de 1 à 60 secondes/);
    expect(erreurs(auClic(['afficher "Bonjour" pendant 500 millisecondes']))[0]).toMatch(/de 1 à 60 secondes/);
  });
  it('refuse « pendant » avec « sans disparaitre »', () => {
    expect(erreurs(auClic(['afficher "Bonjour" pendant 5 secondes sans disparaitre']))[0]).toMatch(/se contredisent/);
  });
  it('avertit d’une erreur trop courte à lire', () => {
    expect(avertissements(auClic(['afficher erreur "Raté" pendant 2 secondes']))[0]).toMatch(/trop court pour lire une erreur/);
  });
  it('refuse un message avec durée écrit dans la page', () => {
    expect(erreurs(p('>afficher reussite "Bonjour"'))[0]).toMatch(/s’affiche dans un événement/);
  });
  it('une durée est un nombre', () => {
    expect(erreurs(auClic(['afficher "Bonjour" pendant nom secondes'], ['>variable nom = "a"']))[0]).toMatch(/une durée est un nombre/);
  });
});

describe('messages — la RI', () => {
  it('donne le genre, la durée en millisecondes, le bouton et ses actions', () => {
    const { application } = compiler(MESSAGES);
    const actions = application!.ecrans[0].gestionnaires[0].actions as any[];
    expect(actions.map((a) => a.genre)).toEqual(['reussite', 'info', 'avertissement', 'erreur', 'reussite']);
    expect(actions[1].duree).toEqual({ type: 'nombre', valeur: 10000 });
    expect(actions[3].persistant).toBe(true);
    expect(actions[4].action.libelle).toBe('Annuler');
    expect(actions[4].action.actions[0].type).toBe('ajout');
  });
});

describe('messages — les cibles', () => {

  it('desktop : comme le web', () => {
    expect(fichier(desktop(MESSAGES), 'couches/p.js')).toContain("afficherMessage('Brouillon sauvegardé', 'info', { duree: 10000 });");
  });

  it('une erreur disparaît seule, un peu après une information ; seul « sans disparaitre » la garde (web, statique)', () => {
    const erreur = auClic(['afficher erreur "Impossible d’enregistrer"']);
    expect(fichier(web(erreur), 'couches/p.js')).toContain("afficherMessage('Impossible d’enregistrer', 'erreur');");
    const composants = [fichier(web(erreur), 'humalis/outils.js'), fichier(statique(erreur), 'humalis/humalis.js')];
    for (const messages of composants) {
      expect(messages).toMatch(/info: 4000, reussite: 4000, avertissement: 8000, erreur: 8000/);
      // La durée n'est « null » (le message reste) que pour « sans disparaitre » ; la croix ferme toujours plus tôt.
      expect(messages).toContain('const duree = reglages.persistant ? null : reglages.duree ?? (reglages.action ? 6000 : DUREES[genre]);');
      expect(messages).toContain('Fermer le message');
    }
    // Sur un écran tactile, toucher le message ne le met pas en pause pour toujours.
    expect(composants[0]).toContain("message.addEventListener('pointerenter', (evenement) => evenement.pointerType !== 'touch' && clearTimeout(minuterie));");
    expect(composants[1]).toContain("message.addEventListener('pointerleave', (evenement) => evenement.pointerType !== 'touch' && attendre());");
    expect(composants[1]).not.toContain("'mouseleave'");
  });

  it('statique : la même pile, écrite en JavaScript clair', () => {
    const fichiers = statique(MESSAGES);
    const page = fichier(fichiers, 'pages/p.js');
    expect(page).toContain("afficherMessage('Brouillon sauvegardé', 'info', { duree: 10000 });");
    expect(page).toContain("action: { libelle: 'Annuler', faire() {");
    const outils = fichier(fichiers, 'humalis/humalis.js');
    expect(outils).toContain('while (zone.children.length > 3) zone.firstElementChild.remove();');
    expect(outils).toContain("lu.setAttribute('role', genre === 'erreur' ? 'alert' : 'status');");
    expect(fichier(fichiers, 'index.html')).toContain('<ul class="humalis-messages" aria-live="polite"></ul>');
  });
});

describe('messages — « erreurs pendant … » dans le bloc site', () => {
  const site = (ligne: string, ...suite: string[]) => programme('site :', '>nom "Le Fleuve"', '>adresse "https://lefleuve.cd"', `>${ligne}`, '', 'page "p" :', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>afficher erreur "Raté"', ...suite);
  // Un site avec une adresse se prérend : la commande passe la même adresse à la génération.
  const webPublie = (source: string) => genererProjetMoteur(compile(source), { nom: 'e', source: 'e.humalis', adresse: 'https://lefleuve.cd' });
  const fichiersDeMessages = (source: string) => [fichier(webPublie(source), 'humalis/outils.js'), fichier(statique(source), 'humalis/humalis.js')];

  it('donne la durée de toutes les erreurs sans durée à chaque cible, le reste ne bouge pas', () => {
    for (const messages of fichiersDeMessages(site('erreurs pendant 2 secondes'))) {
      expect(messages).toMatch(/info: 4000, reussite: 4000, avertissement: 8000, erreur: 2000 \}/);
      // Un « pendant » écrit sur le message et un bouton gardent leur durée.
      expect(messages).toContain('reglages.duree ?? (reglages.action ? 6000 : DUREES[genre])');
    }
  });

  it('la durée de tout un site est un choix : aucun avertissement, même sous 4 secondes', () => {
    expect(avertissements(site('erreurs pendant 2 secondes')).join()).not.toMatch(/trop court/);
    // Sur un seul message, l'avertissement reste.
    expect(avertissements(auClic(['afficher erreur "Raté" pendant 2 secondes'])).join()).toMatch(/trop court/);
  });

  it('refuse une durée hors de 1 à 60 secondes', () => {
    expect(erreurs(site('erreurs pendant 500 millisecondes'))[0]).toMatch(/de 1 à 60 secondes/);
    expect(erreurs(site('erreurs pendant 2 minutes'))[0]).toMatch(/de 1 à 60 secondes/);
  });

  it('refuse une ligne mal écrite ou donnée deux fois', () => {
    const faute = (...lignes: string[]) => compiler(programme('site :', ...lignes.map((l) => `>${l}`), '', 'page "p" :', '>titre "A"')).diagnostics.find((d) => d.gravite === 'erreur')?.message;
    expect(faute('erreurs 2 secondes')).toMatch(/erreurs pendant 2 secondes/);
    expect(faute('erreurs pendant 2')).toMatch(/erreurs pendant 2 secondes/);
    expect(faute('erreurs pendant duree secondes')).toMatch(/erreurs pendant 2 secondes/);
    expect(faute('erreurs pendant 2 secondes', 'erreurs pendant 3 secondes')).toMatch(/déjà donné/);
  });
});


