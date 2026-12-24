import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { mouvementHorsBloc } from '../src/cibles/commun/mouvement.js';
import { programme } from './analyse/aide.js';

/** L'interrupteur, les accès d'une vue native, « supprimer tout » et le bloc cliquable. */
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never;
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
};
const lire = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, v]) => String(v)).join('\n');
const page = (...lignes: string[]) => programme('page "accueil" :', '>titre "A"', ...lignes);
const web = (s: string) => genererProjetMoteur(application(s), options);
const statique = (s: string) => genererProjetStatique(application(s), options);
const apple = (s: string, plus: object = {}) => genererProjetApple(application(s), { ...(options as object), ...plus } as never).fichiers;
const android = (s: string, plus: object = {}) => genererProjetAndroid(application(s), { ...(options as object), ...plus } as never).fichiers;
const windows = (s: string) => genererProjetWindows(application(s), options).fichiers;
const PAGES = { apple: /PageAccueil\.swift$/, android: /PageAccueil\.kt$/, windows: /PageAccueil\.cs$/ };

describe('« case a cocher … avec interrupteur »', () => {
  const S = page('>case a cocher "Notifications" avec interrupteur', '>case a cocher "Simple"');
  it('le site : la même case, annoncée comme un interrupteur, dessinée seulement si elle sert', () => {
    for (const fichiers of [web(S), statique(S)]) {
      const tout = [...fichiers.values()].join('\n');
      expect(tout).toMatch(/type="checkbox"[^>]*role="switch"/);
      expect(tout.match(/class="humalis-case humalis-interrupteur"/g)!.length).toBeGreaterThan(0);
      const css = lire(fichiers, /styles\.css$/);
      expect(css).toContain('.humalis-interrupteur input:checked');
      expect(mouvementHorsBloc(css)).toEqual([]);
    }
    expect(lire(web(page('>case a cocher "Simple"')), /styles\.css$/)).not.toContain('humalis-interrupteur');
  });
  it('les applications : l’interrupteur du système, page dessinée comprise', () => {
    expect(lire(apple(S), PAGES.apple).match(/\.toggleStyle\(\.switch\)/g)).toHaveLength(1);
    expect(lire(apple(S.replace('page "accueil" :', 'page "accueil" dessinee pour 900 par 700 :')), /\.swift$/)).toMatch(/InterrupteurDessineHumalis\(s: [^\n]+, coche: \$champNotifications\)/);
    expect(lire(android(S), PAGES.android)).toMatch(/role = Role\.Switch[\s\S]*Switch\(checked =[\s\S]*Checkbox\(checked =/);
    expect(lire(windows(S), PAGES.windows)).toMatch(/"Notifications"[^\n]*interrupteur: true/);
    expect(lire(windows(S), PAGES.windows)).not.toMatch(/"Simple"[^\n]*interrupteur/);
  });
  it('sur autre chose qu’une case : refusé', () => {
    expect(erreurs(page('>champ "Nom" avec interrupteur')).join()).toMatch(/case à cocher/);
  });
});

describe('« utiliser composant … avec microphone "raison" »', () => {
  const S = (suite: string) => programme(`utiliser composant "Dictee" sur apple "./Dictee.swift" et sur android "./Dictee.kt" ${suite}`, ...page('>Dictee').split('\n'));
  const vues = {
    vuesNatives: new Map([['./Dictee.swift', 'import SwiftUI\nstruct Dictee: View { var body: some View { Text("x") } }'], ['./Dictee.kt', 'package natif\nimport androidx.compose.runtime.Composable\n@Composable fun Dictee() { }']]),
  };
  it('Apple : la raison, et le droit sur le Mac ; Android : la permission', () => {
    const s = S('avec microphone "Pour écrire <ce que> tu dis." et parole "Pour lire ta voix." et camera "Pour te voir." et position "Pour te situer."');
    const a = apple(s, vues);
    const info = a.get('Info.plist')!;
    for (const [cle, raison] of [['NSMicrophoneUsageDescription', 'Pour écrire &lt;ce que&gt; tu dis.'], ['NSSpeechRecognitionUsageDescription', 'Pour lire ta voix.'], ['NSCameraUsageDescription', 'Pour te voir.'], ['NSLocationWhenInUseUsageDescription', 'Pour te situer.']]) expect(info).toMatch(new RegExp(`<key>${cle}</key>\\s*<string>${raison}</string>`));
    for (const droit of ['device.audio-input', 'device.camera', 'personal-information.location']) expect(lire(a, /\.entitlements$/)).toContain(`com.apple.security.${droit}`);
    const manifeste = lire(android(s, vues), /AndroidManifest\.xml$/);
    for (const p of ['RECORD_AUDIO', 'CAMERA', 'ACCESS_FINE_LOCATION']) expect(manifeste).toContain(`android.permission.${p}`);
    expect(manifeste).toContain('android.speech.RecognitionService');
  });
  it('sans demande, aucun accès n’est ajouté ; un seul accès n’en amène pas un autre', () => {
    expect(apple(S(''), vues).get('Info.plist')).not.toContain('UsageDescription');
    const micro = apple(S('avec micro "Pour écrire."'), vues);
    expect(micro.get('Info.plist')).not.toMatch(/NSCamera|NSSpeech|NSLocation/);
    expect(lire(android(S('avec micro "Pour écrire."'), vues), /AndroidManifest\.xml$/)).not.toMatch(/permission\.(CAMERA|ACCESS)/);
  });
  it('sans raison, inconnu, en double, ou pour un module du web : refusé', () => {
    expect(erreurs(S('avec microphone')).join()).toMatch(/donne sa raison entre guillemets/);
    expect(erreurs(S('avec microphone "  "')).join()).toMatch(/donne sa raison entre guillemets/);
    expect(erreurs(S('avec contacts "x"')).join()).toMatch(/« microphone », « camera », « position » ou « parole »/);
    expect(erreurs(S('avec micro "a" et microphone "b"')).join()).toMatch(/demandé deux fois/);
    expect(erreurs(programme('utiliser module "Carte" depuis "./carte.js" avec microphone "x"', ...page('>Carte').split('\n'))).join()).toMatch(/c'est la page qui demande/);
  });
});

describe('« supprimer tout dans "…" »', () => {
  const SOURCE = ['source "api" :', '>adresse "https://exemple.org/api"', '>donnee souvenir :', '>>id : nombre', '>>texte : texte', '>route "souvenirs" :', '>>lire une liste de souvenir', '>>supprimer tout', '>route "souvenirs/:id" :', '>>supprimer souvenir', '>route "espaces/:espace/notes" :', '>>supprimer tout'];
  const S = (...geste: string[]) => programme(...SOURCE, ...page('>variable espace = "7"', '>variable l = []', '>quand la page se charge :', '>>envoyer requete vers "souvenirs" de la source "api" dans l', '>bouton "Vider"', '>quand l\'utilisateur clique sur "Vider" :', ...geste, '>pour chaque s dans l :', '>>bouton "Oter {s.texte}"', '>>quand l\'utilisateur clique sur "Oter {s.texte}" :', '>>>supprimer s de "souvenirs" de la source "api"').split('\n'));
  const BON = S('>>confirmer "Tout effacer ?" :', '>>>supprimer tout dans "souvenirs" de la source "api"', '>>>supprimer tout dans "espaces/{espace}/notes" de la source "api" avec confirmation = "oui"');
  it('la route elle-même, sans identifiant ; un élément garde le sien', () => {
    const js = lire(web(BON), /couches\/accueil\.js$/);
    expect(js).toMatch(/supprimer\('souvenirs', null, \{ source: 'api', seul: true/);
    expect(js).toMatch(/supprimer\('souvenirs', s\.id, \{ source: 'api' \}/);
    expect(js).toMatch(/supprimer\(adresseAvec\(\['espaces\/', '\/notes'\], espace\.v\), null, [^\n]*'confirmation': 'oui'/);
    expect(lire(apple(BON), PAGES.apple)).toContain('appelReussi("souvenirs", methode: "DELETE", source: Sources.api)');
    expect(lire(android(BON), PAGES.android)).toContain('Serveur.appelReussi("souvenirs", methode = "DELETE", source = Sources.api)');
    expect(lire(windows(BON), PAGES.windows)).toContain('Serveur.Reussi("souvenirs", "DELETE", source: Sources.Api)');
  });
  it('hors d’une question, ou dans la réponse « non » : refusé', () => {
    expect(erreurs(S('>>supprimer tout dans "souvenirs" de la source "api"')).join()).toMatch(/sous « confirmer »/);
    expect(erreurs(S('>>confirmer "Garder ?" :', '>>>afficher "ok"', '>>sinon :', '>>>supprimer tout dans "souvenirs" de la source "api"')).join()).toMatch(/sous « confirmer »/);
  });
  it('une route qui ne le dit pas, ou qui dit les deux ; le serveur du fichier : refusés', () => {
    expect(erreurs(BON.replace(/^ {8}supprimer tout$/m, '        creer souvenir')).join()).toMatch(/ne dit pas « supprimer tout »/);
    expect(erreurs(BON.replace(/^ {8}supprimer tout$/m, '        supprimer tout\n        supprimer souvenir')).join()).toMatch(/ne peut pas dire les deux/);
    expect(erreurs(S('>>confirmer "Tout ?" :', '>>>supprimer tout dans "souvenirs"')).join()).toMatch(/de la source/);
  });
  it('une variable nommée « tout » reste une variable', () => {
    expect(erreurs(programme(...SOURCE, ...page('>variable l = []', '>quand la page se charge :', '>>envoyer requete vers "souvenirs" de la source "api" dans l', '>pour chaque tout dans l :', '>>bouton "Oter {tout.texte}"', '>>quand l\'utilisateur clique sur "Oter {tout.texte}" :', '>>>supprimer tout de "souvenirs" de la source "api"').split('\n')))).toEqual([]);
  });
});

describe('un bloc « cliquable »', () => {
  const S = page(
    '>variable vu = ""', '>pour chaque p dans ["Lune", "Mars"] :', '>>ligne avec nom "Ouvrir {p}" et cliquable et style "carte" :', '>>>texte p', '>>>bouton icone "corbeille" avec nom "Supprimer {p}"',
    '>>>quand l\'utilisateur clique sur "Supprimer {p}" :', '>>>>changer vu par "supprimer {p}"', '>>quand l\'utilisateur clique sur "Ouvrir {p}" :', '>>>changer vu par "ouvrir {p}"',
  );
  it('le site : un vrai bouton couvre le bloc, avant son contenu', () => {
    const js = lire(web(S), /couches\/accueil\.js$/);
    expect(js).toMatch(/<div class="humalis-ligne humalis-cliquable carte"><button type="button"[^>]*class="humalis-couvre"/);
    expect(lire(web(S), /styles\.css$/)).toContain('.humalis-cliquable > .humalis-couvre {');
    expect(lire(web(page('>ligne :', '>>texte "x"')), /styles\.css$/)).not.toContain('humalis-couvre');
  });
  it('les applications : le bloc reçoit le clic sous son nom, sans bouton de plus à l’écran', () => {
    expect(lire(apple(S), PAGES.apple)).toMatch(/\.modifier\(BlocCliquableHumalis\(nom: "Ouvrir \\\([^)]*p\)*", identifiant: "[^"]+"\) \{ \S/);
    expect(lire(apple(S), PAGES.apple).match(/Ouvrir/g)).toHaveLength(1);
    expect(lire(apple(S.replace('page "accueil" :', 'page "accueil" dessinee pour 900 par 700 :')), /\.swift$/)).toMatch(/\.modifier\(BlocCliquableHumalis\(nom: "Ouvrir/);
    expect(lire(android(S), PAGES.android)).toMatch(/LigneHumalis\(Modifier\.semantics \{ contentDescription = "Ouvrir [^"]*" \}\.clickable\(role = Role\.Button\) \{ portee\.launch/);
    expect(lire(windows(S), PAGES.windows)).toMatch(/UI\.Cliquable\(UI\.Ligne\([\s\S]*\("Ouvrir " \+ V\.T\(p\)\), \(\) => \w+\(p\)/);
  });
  it('sans nom, ou sur un autre bloc : refusé', () => {
    expect(erreurs(page('>ligne avec cliquable :', '>>texte "x"')).join()).toMatch(/a un nom, lu par le lecteur d'écran/);
    expect(erreurs(page('>grille avec nom "x" et cliquable :', '>>texte "x"')).join()).toMatch(/« bloc », « ligne » ou « colonne »/);
  });
  it('un bloc nommé sans « cliquable » ne change pas', () => {
    const s = page('>variable n = 1', '>bloc avec nom "liste" :', '>>texte "x"', '>quand l\'utilisateur arrive en bas de "liste" :', '>>changer n par n + 1');
    expect(lire(web(s), /couches\/accueil\.js$/)).not.toContain('humalis-couvre');
  });
});

describe('le nom d’un bouton qui n’a qu’une icône', () => {
  const S = page('>variable vu = ""', '>pour chaque p dans ["Lune", "Mars"] :', '>>bouton icone "corbeille" avec nom "Supprimer {p}"', '>>quand l\'utilisateur clique sur "Supprimer {p}" :', '>>>changer vu par p');
  it('lit ses {valeurs}, partout : le lecteur d’écran dit « Supprimer Lune », jamais « Supprimer {p} »', () => {
    expect(lire(web(S), /couches\/accueil\.js$/)).toMatch(/'aria-label', \(\) => `Supprimer \$\{p\.v\}`/);
    expect([...statique(S).values()].join('\n')).toMatch(/aria-label="Supprimer Lune"[\s\S]*aria-label="Supprimer Mars"/);
    for (const [cible, fichiers] of [['apple', apple(S)], ['android', android(S)], ['windows', windows(S)]] as const) expect(lire(fichiers, PAGES[cible]), cible).not.toContain('Supprimer {p}');
  });
  it('et celui d’un avatar qui se clique', () => {
    const s = S.replace('bouton icone "corbeille" avec nom "Supprimer {p}"', 'avatar p avec nom "Supprimer {p}"');
    expect(lire(web(s), /couches\/accueil\.js$/)).toMatch(/'aria-label', \(\) => `Supprimer \$\{p\.v\}`/);
    expect([...statique(s).values()].join('\n')).toMatch(/aria-label="Supprimer Lune"/);
    for (const [cible, fichiers] of [['apple', apple(s)], ['android', android(s)], ['windows', windows(s)]] as const) expect(lire(fichiers, PAGES[cible]), cible).not.toContain('Supprimer {p}');
  });
  it('suit la langue', () => {
    const s = programme('langues :', '>francais', '>anglais', ...page('>variable n = 1', '>bouton icone "fermer" avec nom "Fermer" en anglais "Close"', '>quand l\'utilisateur clique sur "Fermer" :', '>>changer n par 2').split('\n'));
    expect(lire(web(s), /couches\/accueil\.js$/)).toMatch(/aria-label', \(\) => t\(\{ fr: 'Fermer', en: 'Close' \}\)/);
  });
});
