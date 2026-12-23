/** « pages gardees sur l'appareil » : la phrase et ses erreurs. */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { erreurs, programme } from './analyse/aide.js';

const PAGES = ['page "accueil" :', '>titre "A"', 'page "codes" :', '>titre "C"', 'page "fiche" avec parametre id :', '>titre "F"'];
const avec = (...lignes: string[]) => programme(...lignes, ...PAGES);
const messages = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`).join('\n');

describe('la phrase « pages gardees sur l’appareil »', () => {
  it('seule, tout est gardé et rien n’est préparé', () => {
    const r = compiler(avec("pages gardees sur l'appareil"));
    expect(r.application!.pagesGardees).toEqual({ preparer: [], jamais: [], ligne: 1 });
  });
  it('les pages à préparer gardent leur ordre, avec des virgules ou « et »', () => {
    const r = compiler(avec("pages gardees sur l'appareil :", '>preparer "codes" et "accueil"'));
    expect(r.application!.pagesGardees?.preparer).toEqual(['codes', 'accueil']);
  });
  it('« preparer » et « jamais » ensemble', () => {
    const r = compiler(avec("pages gardees sur l'appareil :", '>preparer "accueil"', '>jamais "codes", "fiche"'));
    expect(r.application!.pagesGardees).toEqual({ preparer: ['accueil'], jamais: ['codes', 'fiche'], ligne: 1 });
  });
  it('sans la phrase, rien ne change', () => {
    expect(compiler(avec()).application!.pagesGardees).toBeUndefined();
  });
});

describe('ses erreurs', () => {
  it.each([
    ['une page inconnue', ["pages gardees sur l'appareil :", '>preparer "accueill"'], '2 : la page « accueill » n’existe pas'],
    ['deux fois dans la même liste', ["pages gardees sur l'appareil :", '>preparer "accueil", "accueil"'], 'citée deux fois'],
    ['dans les deux listes', ["pages gardees sur l'appareil :", '>preparer "codes"', '>jamais "codes"'], '3 : la page « codes » est citée deux fois'],
    ['une page à paramètre', ["pages gardees sur l'appareil :", '>preparer "fiche"'], '2 : la page « fiche » attend « id »'],
  ])('%s', (_, lignes, attendu) => expect(erreurs(avec(...lignes)).join('\n')).toContain(attendu));
  it.each([
    ['deux fois la phrase', ["pages gardees sur l'appareil", "pages gardees sur l'appareil"], '2 : « pages gardees sur l’appareil » ne s’écrit qu’une fois'],
    ['une phrase coupée', ['pages gardees'], 'se lit en entier'],
    ['un mot de trop', ["pages gardees sur l'appareil toujours"], 'rien ne suit'],
    ['un bloc vide', ["pages gardees sur l'appareil :"], 'attend une ligne en dessous'],
    ['une ligne inconnue', ["pages gardees sur l'appareil :", '>oublier "codes"'], '2 : « oublier » ne se lit pas'],
    ['un nom sans guillemets', ["pages gardees sur l'appareil :", '>preparer accueil'], 'entre guillemets'],
    ['deux noms sans virgule', ["pages gardees sur l'appareil :", '>preparer "accueil" "codes"'], 'une virgule ou « et »'],
  ])('%s', (_, lignes, attendu) => expect(messages(avec(...lignes))).toContain(attendu));
});

/** Les lectures d'un écran, et comment chacune se garde ; les pages préparées, avec les adresses lues. */
const SERVEUR = ['source "api" :', '>adresse "https://api.exemple.fr"', '>session astratra', ''];
const relever = (...lignes: string[]) => {
  const r = compiler(programme(...SERVEUR, ...lignes));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} ${d.message}`)).toEqual([]);
  const app = pourLaCible(r.application!, 'android');
  const lectures = (v: unknown): string[] => {
    if (Array.isArray(v)) return v.flatMap(lectures);
    if (!v || typeof v !== 'object') return [];
    const o = v as { type?: string; adresse?: string; garde?: string };
    return [...(o.type === 'requete' ? [`${o.garde ?? 'non'} ${o.adresse}`] : []), ...Object.values(o).flatMap(lectures)];
  };
  return {
    app,
    ecrans: Object.fromEntries([...app.ecrans, ...app.composants].map((e) => [e.nom, lectures(e.gestionnaires)])),
    preparations: Object.fromEntries((app.preparations ?? []).map((p) => [p.page, lectures(p.actions).map((l) => l.replace('preparer ', ''))])),
  };
};
const GARDEES = "pages gardees sur l'appareil";
const lire = (chemin: string, dans: string) => `>>envoyer requete vers "${chemin}" de la source "api" dans ${dans}`;
const PAGE = (nom: string, ...lignes: string[]) => [`page "${nom}" :`, '>titre "T"', ...lignes];

describe('comment chaque lecture se garde', () => {
  it('au chargement, elle se montre ; faite par un geste, le serveur passe d’abord ; sans la phrase, rien ne change', () => {
    const page = PAGE('accueil', '>variable liste = []', '>bouton "Relire"', '>quand la page se charge :', lire('clients', 'liste'), '>quand l\'utilisateur clique sur "Relire" :', lire('clients', 'liste'));
    expect(relever(GARDEES, ...page).ecrans.accueil.sort()).toEqual(['montrer /clients', 'noter /clients']);
    expect(relever(...page).ecrans.accueil).toEqual(['non /clients', 'non /clients']);
  });
  it('la suite se sert de la réponse : le chargement se rejoue ; elle envoie quelque chose : elle attend le serveur', () => {
    const variables = ['>variable liste = []', '>variable combien = 0', '>quand la page se charge :', lire('clients', 'liste')];
    expect(relever(GARDEES, ...PAGE('accueil', ...variables, '>>changer combien par nombre de liste')).ecrans.accueil).toEqual(['rejouer /clients']);
    expect(relever(GARDEES, ...PAGE('accueil', ...variables, '>>changer combien par nombre de liste', '>>envoyer requete vers "vues" de la source "api" avec combien')).ecrans.accueil).toEqual(['peindre /clients', 'non /vues']);
    // Un compteur qui s'ajoute à lui-même ne se rejoue pas.
    expect(relever(GARDEES, ...PAGE('accueil', ...variables, '>>changer combien par combien + nombre de liste')).ecrans.accueil).toEqual(['peindre /clients']);
  });
  it('un geste qui lit une adresse jamais chargée par une page ne garde rien (révéler un code)', () => {
    const r = relever(GARDEES, ...PAGE('accueil', '>variable code = rien', '>bouton "Voir"', '>quand l\'utilisateur clique sur "Voir" :', lire('codes/valeur', 'code')));
    expect(r.ecrans.accueil).toEqual(['non /codes/valeur']);
  });
  it('« jamais » : rien de la page, sauf ce qu’une autre page charge aussi ; la connexion n’est jamais gardée', () => {
    const r = relever(`${GARDEES} :`, '>jamais "codes"',
      ...PAGE('codes', '>variable codes = []', '>variable liste = []', '>quand la page se charge :', lire('codes', 'codes'), lire('clients', 'liste')),
      ...PAGE('accueil', '>variable liste = []', '>variable moyens = []', '>bouton "Codes"', '>quand la page se charge :', lire('clients', 'liste'), lire('auth/moyens', 'moyens'), '>quand l\'utilisateur clique sur "Codes" :', lire('codes', 'moyens')));
    expect(r.ecrans.codes).toEqual(['non /codes', 'non /clients']);
    expect(r.ecrans.accueil.sort()).toEqual(['montrer /clients', 'non /auth/moyens', 'non /codes']);
  });
});

describe('les pages préparées d’avance', () => {
  const composant = ['composant "LignesDe" :', '>parametre quoi', '>variable lignes = []', '>quand la page se charge :', '>>si quoi n\'est pas vide :', '>>>envoyer requete vers "{quoi}/lignes" de la source "api" dans lignes', '>pour chaque l dans lignes :', '>>texte l', ''];
  it('ses lectures et celles de ses composants, sans rien changer aux variables de l’application', () => {
    const r = relever('variable vue = "" avec partagee', `${GARDEES} :`, '>preparer "accueil"', ...composant,
      ...PAGE('accueil', '>variable liste = []', '>quand la page se charge :', '>>changer vue par "accueil"', lire('clients', 'liste'), '>si vue est "accueil" :', '>>LignesDe avec quoi "clients"'));
    expect(r.preparations.accueil).toHaveLength(2);
    expect(r.preparations.accueil[0]).toBe('/clients');
    // « changer vue » écrit dans une copie : la vraie variable n'est que lue, au départ.
    const actions = JSON.stringify(r.app.preparations![0].actions);
    expect(actions.match(/"nom":"vue"/g)).toHaveLength(1);
  });
  it('un champ lu dans un texte (« {projet.id} ») suit la copie de sa variable', () => {
    const r = relever(`${GARDEES} :`, '>preparer "accueil"', 'composant "Fiche" :', '>parametre projet', '>variable lignes = []', '>quand la page se charge :', '>>envoyer requete vers "cles" de la source "api" filtrant par origine = "projet {projet.id}" dans lignes', '',
      ...PAGE('accueil', '>variable tous = []', '>quand la page se charge :', lire('projets', 'tous'), '>pour chaque t dans tous :', '>>Fiche avec projet t'));
    expect(r.preparations.accueil).toEqual(['/projets', '/cles']);
    expect(JSON.stringify(r.app.preparations![0].actions)).toMatch(/"variable":"prepare_\d+_projet\.id"/);
  });
  it('un envoi arrête la préparation : ce qui le suit ne se lit pas, et il ne part pas', () => {
    const r = relever(`${GARDEES} :`, '>preparer "accueil"', ...PAGE('accueil', '>variable premiers_lus = []', '>variable deux = []', '>quand la page se charge :', lire('a', 'premiers_lus'), '>>envoyer requete vers "vues" de la source "api" avec 1', lire('b', 'deux')));
    expect(r.preparations.accueil).toEqual(['/a']);
  });
  it('sous une condition, la suite dépend de l’arrêt', () => {
    const r = relever(`${GARDEES} :`, '>preparer "accueil"', ...PAGE('accueil', '>variable premiers_lus = []', '>variable deux = []', '>quand la page se charge :', lire('a', 'premiers_lus'), '>>si premiers_lus est vide :', '>>>envoyer requete vers "vues" de la source "api" avec 1', lire('b', 'deux')));
    expect(r.preparations.accueil).toEqual(['/a', '/b']);
    expect(JSON.stringify(r.app.preparations![0].actions)).toMatch(/"operateur":"faux"\},"alors":\[\{"type":"requete"/);
  });
  it('une page à filtre se prépare aussi sous chaque vue qu’un lien ouvre ; une valeur calculée ne compte pas', () => {
    const r = relever('variable rubrique = "" avec partagee', `${GARDEES} :`, '>preparer "parametres"', ...composant,
      ...PAGE('accueil', '>lien "Équipe" vers "parametres" avec vue "equipe"', '>lien "Encore" vers "parametres" avec vue "equipe"', '>variable choix = "x"', '>lien "Choix" vers "parametres" avec vue choix', '>quand la page se charge :', '>>rediriger vers "parametres" avec vue "aide"'),
      'page "parametres" avec filtre vue :', '>titre "P"', '>quand la page se charge :', '>>changer rubrique par vue', '>si vue est "equipe" :', '>>LignesDe avec quoi "membres"');
    const [boucle, ...reste] = r.app.preparations![0]!.actions.filter((a) => a.type === 'repetition') as any[];
    expect(reste).toEqual([]);
    expect(boucle.liste.elements.map((e: any) => e.parties[0]?.texte ?? '')).toEqual(['', 'equipe', 'aide']);
    expect(r.preparations.parametres).toHaveLength(1);
    expect(JSON.stringify(boucle.corps)).toContain(`"nom":"${boucle.variable}"`);
  });
  it('sous chaque vue, une variable partagée repart de sa vraie valeur ; elle reste un repère de la préparation', () => {
    const r = relever('variable organisation = "" avec partagee', `${GARDEES} :`, '>preparer "parametres"',
      ...PAGE('accueil', '>lien "Équipe" vers "parametres" avec vue "equipe"'),
      'page "parametres" avec filtre vue :', '>titre "P"', '>variable l = []', '>quand la page se charge :', '>>envoyer requete vers "{organisation}/membres" de la source "api" dans l', '>>changer organisation par "autre"', '>>envoyer requete vers "{organisation}/roles" de la source "api" dans l');
    const actions = r.app.preparations![0]!.actions as any[];
    const depart = actions.find((a) => a.type === 'locale' && a.valeur.nom === 'organisation');
    expect(depart).toBeDefined();
    expect(actions.find((a) => a.type === 'repetition').corps[0]).toMatchObject({ type: 'affectation', nom: depart.nom, valeur: { type: 'variable', nom: 'organisation' } });
  });
  it('un composant qui s’appelle lui-même ne tourne pas sans fin', () => {
    const r = relever(`${GARDEES} :`, '>preparer "accueil"', 'composant "Arbre" :', '>variable l = []', '>quand la page se charge :', lire('a', 'l'), '>si l n\'est pas vide :', '>>Arbre', '', ...PAGE('accueil', '>Arbre'));
    expect(r.preparations.accueil).toEqual(['/a']);
  });
});
