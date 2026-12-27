/** « envoyer notification … et lien vers "probleme" avec id commande.id » : le serveur joint l'adresse de la page, chaque service la porte. */
import { describe, expect, it } from 'vitest';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { cheminsDesPages } from '../src/cibles/web/projet.js';
import { compiler } from '../src/compilateur.js';

const source = (envoi: string) => `serveur "suivi" :
    roles gerant
    donnee probleme :
        titre : texte
        compte : texte
    route "problemes" :
        connecte peut lire et creer probleme
        quand probleme est cree :
            ${envoi}

page "accueil" :
    titre "Suivi"

page "probleme" avec parametre num_probleme et filtre vue_detail :
    titre "Problème {num_probleme}"
`;
const serveur = (envoi: string) => {
  const { application, diagnostics } = compiler(source(envoi));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return [...genererProjetServeur(application!.serveurs[0]!, { nom: 'suivi', source: 'a.humalis', chemins: cheminsDesPages(application!) })].map(([, t]) => String(t)).join('\n');
};
const DEBUT = 'envoyer notification a probleme.compte avec titre "Nouveau" et texte "{probleme.titre}"';

describe('une notification avec un lien', () => {
  it('l’adresse de la page, ses valeurs protégées, puis ses filtres', () => {
    expect(serveur(`${DEBUT} et lien vers "probleme" avec num_probleme probleme.id et vue_detail "trace & suite"`)).toMatch(/lien: "\/probleme\/" \+ encodeURIComponent\(enTexte\([^\n]*"id"[^\n]*\)\) \+ "\?vue_detail=" \+ encodeURIComponent\(enTexte\([^\n]*trace & suite/);
    expect(serveur(`${DEBUT} et lien vers "accueil"`)).toContain('lien: "/" }');
  });
  it('avec des boutons, dans les deux ordres', () => {
    for (const suite of ['et boutons "Voir" et "Plus tard" et lien vers "accueil"', 'et lien vers "probleme" avec num_probleme probleme.id et boutons "Voir" et "Plus tard"']) {
      const s = serveur(`${DEBUT} ${suite}`);
      expect(s).toMatch(/boutons: \["Voir","Plus tard"\]/);
      expect(s).toMatch(/lien: "\//);
    }
  });
  it('Apple, Android et le web le reçoivent avec le compte ; sans lien, rien ne change', () => {
    const s = serveur(`${DEBUT} et lien vers "accueil"`);
    expect(s).toMatch(/compte, \.\.\.\(n\.lien \? \{ lien: n\.lien \} : \{\}\)/);
    expect(serveur(DEBUT)).not.toMatch(/const envoi = \{[^\n]*lien:/);
  });
  it('une page inconnue, un paramètre oublié ou de trop se disent', () => {
    const messages = (envoi: string) => compiler(source(envoi)).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join('\n');
    expect(messages(`${DEBUT} et lien vers "problemes"`)).toMatch(/« lien vers "problemes" » : cette page n'existe pas/);
    expect(messages(`${DEBUT} et lien vers "probleme"`)).toMatch(/la page « probleme » attend « num_probleme »/);
    expect(messages(`${DEBUT} et lien vers "accueil" avec num 3`)).toMatch(/la page « accueil » n'attend pas « num »/);
    expect(messages(`${DEBUT} et lien vers "https://exemple.test"`)).toMatch(/cette page n'existe pas/);
  });
});
