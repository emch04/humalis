import { describe, expect, it } from 'vitest';
import { verifierVoixPourLaCible } from '../src/cibles/voix.js';
import { compiler } from '../src/compilateur.js';
import { avertissements, erreurs, programme } from './analyse/aide.js';

/** « dicter dans champ "Message" » : le texte s'écrit pendant que la personne parle. */
export const page = (phrase: string, ...plus: string[]) => programme('page "message" a l\'adresse "/" :', '>variable brouillon = ""', '>variable n = 0', '>titre "Message"', '>champ texte long "Message"', '>champ nombre "Âge"', '>champ mot de passe "Code"',
  '>si une dictee est en cours :', '>>texte "Je t\'écoute"', '>bouton "Micro"', ">quand l'utilisateur clique sur \"Micro\" :", `>>${phrase}`, ...plus);
const fautes = (texte: string) => { try { return erreurs(texte).join('\n'); } catch (e) { return (e as Error).message; } };
const actions = (texte: string) => JSON.stringify(compiler(texte).application!.ecrans[0]!.gestionnaires);

describe('dicter — la phrase', () => {
  it('écrit dans un champ ou dans une variable, dans une langue, sur l’appareil ou en ligne', () => {
    for (const p of ['dicter dans champ "Message"', 'dicter dans brouillon', 'dicter en anglais dans champ "Message"', 'dicter dans champ "Message" sinon en ligne', 'dicter en espagnol dans brouillon sinon en ligne', 'arreter la dictee']) expect([p, erreurs(page(p))]).toEqual([p, []]);
    expect(actions(page('dicter en anglais dans champ "Message" sinon en ligne'))).toContain('"type":"voix","operation":"dicter","champ":"champ_message","langue":"en","enLigne":true');
    expect(actions(page('dicter dans brouillon'))).toContain('"type":"voix","operation":"dicter","variable":"brouillon","langue":"fr","ligne"');
  });
  it('la langue est celle de l’application', () => {
    const dans = (tete: string, p: string) => actions(programme(tete, 'page "a" :', '>variable t = ""', '>titre "A" sans traduction', '>bouton "Micro" sans traduction', ">quand l'utilisateur clique sur \"Micro\" :", `>>${p}`));
    expect(dans('langues : anglais', 'dicter dans t')).toContain('"variable":"t","langue":"en","ligne"');
    expect(dans('langues : francais, anglais', 'dicter dans t')).toContain('"variable":"t","langue":"fr","suitLaLangue":true,"ligne"');
    expect(dans('langues : francais, anglais', 'dicter en espagnol dans t')).toContain('"variable":"t","langue":"es","ligne"');
  });
  it('ses états se lisent dans une page', () => {
    const vue = JSON.stringify(compiler(page('arreter la dictee', '>si la dictee est possible :', '>>texte "Prêt"', '>si une dictee n\'est pas en cours :', '>>texte "Silence"', '>si la dictee n\'est pas possible :', '>>texte "Clavier"')).application!.ecrans[0]!.vue);
    for (const t of ['"etat":"dicte"},"operateur":"vrai"', '"etat":"dicte"},"operateur":"faux"', '"etat":"dicteePossible"},"operateur":"vrai"', '"etat":"dicteePossible"},"operateur":"faux"']) expect(vue).toContain(t);
  });
  it('dans « essayer », et dans une fonction : comme les autres phrases du micro', () => {
    expect(erreurs(page('essayer :', '>>>dicter dans champ "Message"', '>>si erreur :', '>>>afficher "{raison}"'))).toEqual([]);
  });
  it.each<[string, string, RegExp]>([
    ['sans « dans »', 'dicter champ "Message"', /dicter dans champ "Message"/],
    ['la langue après', 'dicter dans brouillon en anglais', /dicter en anglais dans/],
    ['une langue inconnue', 'dicter en klingon dans brouillon', /« klingon » n'est pas une langue.*francais, anglais/],
    ['un mot de trop', 'dicter dans brouillon vite', /« vite » est de trop/],
    ['« sinon » sans « en ligne »', 'dicter dans brouillon sinon sur le serveur', /« sinon en ligne »/],
    ['un nombre', 'dicter dans n', /« n » est un nombre ; elle reçoit le texte dicté/],
    ['un champ de nombre', 'dicter dans champ "Âge"', /« Âge ».*la dictée écrit du texte/],
    ['un mot de passe', 'dicter dans champ "Code"', /« Code ».*la dictée écrit du texte/],
    ['un champ absent', 'dicter dans champ "Absent"', /Absent/],
  ])('%s : la faute dit quoi écrire', (_nom, phrase, motif) => { expect(fautes(page(phrase))).toMatch(motif); });
  it('ouvre le micro : il lui faut un geste', () => {
    expect(fautes(programme('page "a" :', '>variable t = ""', '>titre "A"', '>quand la page se charge :', '>>dicter dans t'))).toMatch(/« dicter » ouvre le micro : il lui faut le geste de la personne/);
    expect(fautes(programme('page "a" :', '>variable t = ""', '>titre "A"', '>dicter dans t'))).not.toBe('');
  });
  it('« sinon en ligne » : la voix peut partir, et le compilateur le rappelle', () => {
    expect(avertissements(page('dicter dans brouillon sinon en ligne')).join()).toMatch(/la voix peut partir vers un service extérieur.*confidentialité/);
    expect(avertissements(page('dicter dans brouillon')).join()).not.toMatch(/confidentialité/);
  });
  it('les mots restent libres pour les variables', () => {
    expect(erreurs(programme('page "a" :', '>variable dictee = "x"', '>variable possible = "x"', '>titre "A"', '>texte dictee', '>si dictee est possible :', '>>texte "même"'))).toEqual([]);
  });
  it('une cible sans micro la refuse avec sa ligne ; Windows et le bureau Linux disent ce qu’il leur manque', () => {
    const app = (p: string) => compiler(page(p)).application!;
    for (const cible of ['web', 'apple', 'android']) expect(verifierVoixPourLaCible(app('dicter dans brouillon'), cible)).toEqual([]);
    expect(verifierVoixPourLaCible(app('dicter dans brouillon sinon en ligne'), 'windows')).toEqual([]);
    expect(verifierVoixPourLaCible(app('dicter dans brouillon'), 'windows')[0]).toMatchObject({ gravite: 'erreur', ligne: 12, message: expect.stringMatching(/Windows.*sinon en ligne/) });
    expect(verifierVoixPourLaCible(app('dicter dans brouillon sinon en ligne'), 'desktop')[0]).toMatchObject({ gravite: 'erreur', ligne: 12 });
    expect(verifierVoixPourLaCible(app('dicter dans brouillon'), 'statique')[0]).toMatchObject({ gravite: 'erreur', ligne: 12, message: expect.stringMatching(/« dicter »/) });
  });
});
