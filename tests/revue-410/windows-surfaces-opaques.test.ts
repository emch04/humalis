import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { pourLaCible } from '../../src/ri/plateforme.js';

/**
 * Sous Windows, la couleur « carte » du système est presque transparente : elle est faite pour une carte posée dans la
 * page. Une surface posée par-dessus (carte d'accord, message, fenêtre, petite fenêtre de la barre) laissait lire la page au
 * travers : un texte de la page pouvait se mêler aux arguments sur lesquels la personne donne son accord.
 */
const PROGRAMME = `serveur "boutique" :
    ia "rapide"
    donnee commande :
        article : texte
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        connecte peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
    agent "conseiller" avec ia "rapide" :
        consignes "Tu aides."
        peut faire "rembourser" sur commande avec accord
    route "aide" :
        connecte peut parler a agent "conseiller"

page "accueil" :
    titre "Accueil"
    variable reponse = ""
    bouton "Demander"
    fenetre "Détails" :
        texte "Le détail"
    quand l'utilisateur clique sur "Demander" :
        parler a agent "conseiller" "Rembourse" dans reponse
        montrer "Détails"
`;

function produit(): Map<string, string> {
  const r = compiler(PROGRAMME);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const { fichiers } = genererProjetWindows(pourLaCible(r.application!, 'windows'), { nom: 'essai', source: 'essai.humalis' });
  return new Map([...fichiers].map(([chemin, contenu]) => [chemin, String(contenu)]));
}

describe('Windows : ce qui se pose sur la page la cache vraiment', () => {
  it('la carte d’accord, les messages et les fenêtres ont un fond opaque', () => {
    const fichiers = produit();
    const tout = [...fichiers.values()].join('\n');
    const agents = fichiers.get('Humalis/Agents.cs')!;
    expect(agents).toContain('Background = Apparence.FondFlottant');
    const systeme = fichiers.get('Humalis/Systeme.cs')!;
    expect(systeme.match(/Background = Apparence\.FondFlottant/g)).toHaveLength(2);
    // Aucune surface du socle ne reprend la couleur transparente comme fond posé.
    expect(tout).not.toContain('Background = Apparence.FondCarte');
  });

  it('le fond flottant refuse une couleur du système qui laisse voir au travers', () => {
    const systeme = produit().get('Humalis/Systeme.cs')!;
    const ligne = systeme.split('\n').find((l) => l.includes('Brush FondFlottant'))!;
    expect(ligne).toContain('Color.A: 255');
    expect(ligne).toContain('"#2C2C2C" : "#FFFFFF"');
  });
});
