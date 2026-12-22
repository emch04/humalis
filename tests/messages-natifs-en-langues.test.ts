import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { MESSAGES } from '../src/i18n/messages.js';
import { programme } from './analyse/aide.js';

/**
 * Dans une application en deux langues, les messages que Humalis écrit lui-même (« Clé d'accès ajoutée. », « Le serveur n'a pas
 * répondu… », « Fermer ») restaient en français sur iPhone, iPad, Mac et Windows. Le web et Android les traduisaient déjà.
 */
const corps = [
  'source "s" :', '>adresse "https://api.exemple.org"', '>session astratra', '>donnee fiche :', '>>nom : texte', '>route "fiches" :', '>>lire une liste de fiche', '',
  'page "accueil" :', '>titre "Suivant" en anglais "My title"', '>variable fiches = []', '>quand la page se charge :', '>>envoyer requete vers "fiches" de la source "s" dans fiches',
  '>texte "{nombre de fiches}"', '>texte "Fermer" en anglais "My text"',
  '>bouton "Clé" en anglais "Key"', '>quand l\'utilisateur clique sur "Clé" :', '>>ajouter cle d\'acces', '>>activer double authentification',
  '>bouton "Effacer" en anglais "Erase"', '>quand l\'utilisateur clique sur "Effacer" :', '>>confirmer "Effacer ?" en anglais "Erase?" :', '>>>afficher "Fait" en anglais "Done"',
];
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const apple = (source: string) => genererProjetApple(compiler(source).application! as never, options).fichiers;
const windows = (source: string) => genererProjetWindows(compiler(source).application! as never, options).fichiers;
const deux = programme('langues : francais, anglais', '', ...corps);
const une = programme(...corps.map((l) => l.replace(/ en anglais "[^"]*"/, '')));
/** Les messages de Humalis encore écrits seuls dans la bibliothèque produite. */
const restes = (fichiers: Map<string, unknown>, motif: RegExp, auteur: RegExp, traduit: RegExp) =>
  [...fichiers].filter(([n]) => motif.test(n) && !auteur.test(n)).flatMap(([n, c]) => String(c).split('\n').flatMap((l) => {
    const nue = l.replace(traduit, '').replace(/^\s*(\/\/|\*|\/\*).*/, '');
    return MESSAGES.filter((m) => !m.fr.includes('${') && nue.includes(JSON.stringify(m.fr))).map((m) => `${n.split('/').pop()} : ${m.fr}`);
  }));

describe('les messages de Humalis dans la langue de la personne', () => {
  it('iPhone, iPad, Mac', () => {
    const f = apple(deux);
    expect(restes(f, /\/Humalis\/\w+\.swift$/, /(Fonctions|Partage|Configuration)\.swift$/, /messageHumalis\(\[[^\]]*\]\)/g)).toEqual([]);
    const tout = [...f].filter(([n]) => n.endsWith('.swift')).map(([, c]) => String(c)).join('\n');
    expect(tout).toContain(`Messages.commun.afficher(messageHumalis(["fr": "Clé d'accès ajoutée.", "en": "Passkey added."]), .reussite)`);
    // Une constante relit la langue à chaque emploi.
    expect(tout).toMatch(/var pasDeReponse: String \{ messageHumalis\(/);
  });
  it('Windows', () => {
    const f = windows(deux);
    const tout = [...f].filter(([n]) => n.endsWith('.cs')).map(([, c]) => String(c)).join('\n');
    expect(restes(f, /^Humalis\/\w+\.cs$/, /(Fonctions|Partage)\.cs$/, /Langues\.T\((?:\("\w+", "(?:[^"\\]|\\.)*"\)(?:, )?)+\)/g)).toEqual([]);
    expect(tout).toContain(`Messages.Afficher(Langues.T(("fr", "Clé d'accès ajoutée."), ("en", "Passkey added.")), "reussite")`);
    expect(tout).not.toMatch(/const string \w+ = Langues\.T/);
  });
  it('Android : une constante ne peut pas appeler t(), elle relit la langue à l’emploi', () => {
    const f = genererProjetAndroid(compiler(deux).application! as never, options).fichiers;
    const tout = [...f].filter(([n]) => n.endsWith('.kt')).map(([, c]) => String(c)).join('\n');
    // « const val X = t(…) » arrêtait la construction.
    expect(tout).not.toMatch(/const val \w+ = t\(/);
    expect(tout).toMatch(/private val \w+: String get\(\) = t\(mapOf\("fr" to "Ce code est incorrect\."/);
  });
  it('les mots de la personne restent les siens', () => {
    const page = [...apple(deux)].find(([n]) => n.endsWith('PageAccueil.swift'))![1];
    expect(String(page)).toContain('"My title"');
    expect(String(page)).not.toContain('"Next"');
  });
  it('une application d’une seule langue ne change pas', () => {
    expect([...apple(une).values()].filter((v) => typeof v === 'string').join('\n')).not.toContain('messageHumalis');
    expect([...windows(une)].filter(([n]) => n.endsWith('CompteSecurise.cs')).map(([, c]) => String(c)).join('')).not.toContain('Langues.T');
  });
});
