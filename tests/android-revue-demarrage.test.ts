import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { NOTIFICATIONS } from '../src/cibles/serveur/logique.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';

/**
 * Le système réveille une application Android de bien des façons : son icône, un widget, une tâche de fond, une notification, une
 * autre application. Chacune doit trouver le contexte et les états prêts, et rien de ce qu'une autre application envoie n'est cru.
 */
const CODE = 'app/src/main/java/local/humalis/essai';
const produire = (source: string, options: Record<string, unknown> = {}) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetAndroid(application!, { nom: 'essai', source: 'essai.humalis', ...options } as never).fichiers;
};
const MELANGE = `liens profonds "essai"
langues : francais, anglais
variable solde = 120 avec partagee et memorisee

widget "Solde" avec taille petite vers "compte" :
    texte "{solde}"
    actualiser toutes les 30 minutes

tuile "Pointer" avec icone "clock" :
    changer solde par solde + 1

quand on partage vers l'application :
    rediriger vers "compte"

quand on ouvre un fichier ".csv" :
    rediriger vers "compte"

page "accueil" :
    texte "Bonjour"
page "compte" :
    texte "Compte"
`;
const DESSINEE = `utiliser style "./site.css"
langues : francais, anglais
variable erreurs = 3 avec partagee et memorisee
widget "Suivi" avec taille petite :
    bloc avec style "carte" :
        texte "{erreurs}"
    actualiser toutes les 30 minutes
page "accueil" dessinee pour 393 par 852 :
    titre "Accueil"
`;

describe('Android : chaque réveil du système trouve l’application prête', () => {
  const f = produire(MELANGE);

  it('le processus prépare le contexte et les états avant toute activité, tâche, widget ou service', () => {
    expect(f.get('app/src/main/AndroidManifest.xml')).toMatch(/<application\s+android:name="\.ProcessusHumalis"/);
    const code = f.get(`${CODE}/ProcessusHumalis.kt`)!;
    expect(code).toMatch(/class ProcessusHumalis : Application\(\)/);
    expect(code.indexOf('Appli.contexte = this')).toBeGreaterThan(0);
    expect(code.indexOf('EtatsPrets.preparer()')).toBeGreaterThan(code.indexOf('Appli.contexte = this'));
  });

  it('la langue choisie et les vues dessinées comptent aussi parmi les états', () => {
    expect(f.get(`${CODE}/EtatsPrets.kt`)).toMatch(/\bLangues\b/);
    const d = produire(DESSINEE, { fichiersStyle: new Map([['./site.css', '.carte { width:100%; }']]) }).get(`${CODE}/EtatsPrets.kt`)!;
    for (const objet of ['Dessin', 'ImagesDeWidgets', 'Langues', 'Apparence']) expect(d).toMatch(new RegExp(`\\b${objet}\\b`));
  });
});

describe('Android : une autre application n’ouvre pas ce qu’elle veut', () => {
  const f = produire(MELANGE);
  const activite = f.get(`${CODE}/MainActivity.kt`)!;
  const formes = f.get(`${CODE}/Formes.kt`)!;

  it('chaque intention est nettoyée avant d’être lue, au lancement comme en route', () => {
    const depart = activite.slice(activite.indexOf('override fun onCreate'), activite.indexOf('setContent {'));
    expect(depart.indexOf('IntentionRecue.nettoyer(intent)')).toBeGreaterThan(0);
    for (const lue of ['lireLien(intent)', 'FormesHumalis.recevoir(']) expect(depart.indexOf('IntentionRecue.nettoyer(intent)')).toBeLessThan(depart.indexOf(lue));
    const enRoute = activite.slice(activite.indexOf('override fun onNewIntent'));
    expect(enRoute).toMatch(/super\.onNewIntent\(intent\)\n\s+IntentionRecue\.nettoyer\(intent\)/);
  });

  it('une application sans lien ni forme la nettoie aussi : sa navigation lit l’intention toute seule', () => {
    const simple = produire('page "accueil" :\n    texte "a"\n').get(`${CODE}/MainActivity.kt`)!;
    expect(simple.indexOf('IntentionRecue.nettoyer(intent)')).toBeGreaterThan(0);
    expect(simple.indexOf('IntentionRecue.nettoyer(intent)')).toBeLessThan(simple.indexOf('setContent {'));
  });

  it('le nettoyage retire ce que la navigation prendrait pour un ordre de l’application', () => {
    const code = f.get(`${CODE}/IntentionRecue.kt`)!;
    expect(code).toContain('"android-support-nav:controller:" + it');
    for (const cle of ['deepLinkIds', 'deepLinkArgs', 'deepLinkExtras']) expect(code).toContain(`"${cle}"`);
    expect(code).toContain('"androidx.navigation"');
    expect(code).toContain('replaceExtras');
  });

  it('une page inconnue demandée de dehors n’ouvre rien et ne ferme rien', () => {
    expect(formes).toMatch(/humalis\.page[\s\S]{0,300}catch \(e: IllegalArgumentException\)/);
  });

  it('un partage reçu va jusqu’au bout : l’écran qui se redessine ne le coupe pas, et une erreur ne ferme rien', () => {
    expect(activite).toContain('FormesHumalis.enAttente = null; portee.launch { actionHumalis { it(nav) } }');
  });

  it('rouverte depuis les applications récentes, elle ne refait pas le partage ni l’ouverture d’avant', () => {
    expect(formes).toMatch(/fun recevoir\(contexte: Context, intent: Intent\?\) \{\n\s+if \(intent == null \|\| intent\.flags and Intent\.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0\) return/);
  });

  it('un fichier partagé se copie à côté de l’écran, s’efface s’il est incomplet, et un gros fichier ne remplit pas la mémoire', () => {
    expect(formes).toMatch(/portee\.launch \{\n\s+val partage = withContext\(Dispatchers\.IO\) \{ lirePartage\(contexte, intent\) \}/);
    expect(formes).toContain('usableSpace');
    expect(formes).toMatch(/catch \(e: Exception\) \{\n\s+copie\.delete\(\)/);
    expect(formes).toMatch(/copie\.length\(\) > 10_000_000L\) ""/);
  });
});

describe('Android : une question au système trouve sa réponse', () => {
  const systeme = produire('page "accueil" :\n    variable p = rien\n    bouton "x"\n    quand l\'utilisateur clique sur "x" :\n        photo dans p\n').get(`${CODE}/Systeme.kt`)!;

  it('l’activité recréée pendant la question reprend l’attente', () => {
    expect(systeme).toMatch(/var courante: FragmentActivity\? = null\n\s+set\(/);
    expect(systeme).toContain('attentes');
  });

  it('une réponse d’avant l’arrêt de l’application ne répond jamais à une nouvelle question', () => {
    expect(systeme).toMatch(/private val processus = UUID\.randomUUID\(\)/);
  });
});

describe('Android : le coffre et les réponses tordues', () => {
  const f = produire(MELANGE);
  it('deux fils qui ouvrent le coffre ensemble ne créent qu’une clé', () => {
    expect(produire('page "accueil" :\n    texte "a"\nvariable s = "" avec partagee et memorisee en secret\n').get(`${CODE}/Memoire.kt`)!).toMatch(/@Synchronized\n\s+private fun cle\(\): SecretKey/);
  });
  it('une réponse trop profonde se refuse au lieu de fermer l’application', () => {
    const v = f.get(`${CODE}/Valeurs.kt`)!;
    expect(v).toMatch(/fun jsonTropProfond\(texte: String\): Boolean/);
    expect(v).toMatch(/fun lireJson\(texte: String\): Any\? = if \(jsonTropProfond\(texte\)\) null else try/);
  });
});

describe('Android : un widget se dessine sans toucher à l’application ouverte', () => {
  const f = produire(DESSINEE, { fichiersStyle: new Map([['./site.css', '.carte { width:100%; }']]) });
  const images = f.get(`${CODE}/ImagesDeWidgets.kt`)!;

  it('il attend que l’application ne soit plus à l’écran : le clair puis le sombre qu’il impose s’y verraient', () => {
    expect(images).toMatch(/while \(devant\(\)\) delay\(\d+\)/);
    expect(images.indexOf('while (devant())')).toBeLessThan(images.indexOf('Apparence.imposer(sombre)'));
  });

  it('l’application qui revient reprend aussitôt son thème et sa largeur', () => {
    const activite = f.get(`${CODE}/MainActivity.kt`)!;
    expect(activite).toMatch(/override fun onStart\(\) \{\n\s+ImagesDeWidgets\.ceder\(\)\n\s+super\.onStart\(\)/);
    const fin = images.slice(images.indexOf('val finir = {'));
    for (const rendu of ['Apparence.imposer(null)', 'Dessin.remettre(avant)', 'vueCompose?.disposeComposition()']) expect(fin.indexOf(rendu)).toBeGreaterThan(0);
  });
});

describe('Android : ce que l’appareil refuse ou perd', () => {
  const f = produire(`page "accueil" :
    variable p = rien
    variable c = ""
    vue web "https://exemple.fr/aide" avec description "Aide"
    bouton "x"
    quand l'utilisateur clique sur "x" :
        photo dans p
        scanner code dans c
`);
  const appareil = f.get(`${CODE}/Appareil.kt`)!;
  const web = f.get(`${CODE}/VueWeb.kt`)!;

  it('l’appareil photo demande d’abord la permission quand le scanner l’a mise dans le manifeste, et son absence se dit', () => {
    const photo = appareil.slice(appareil.indexOf('suspend fun prendrePhoto()'), appareil.indexOf('return fiche('));
    expect(photo).toContain('requestedPermissions');
    expect(photo.indexOf('permission(Manifest.permission.CAMERA)')).toBeLessThan(photo.indexOf('ActivityResultContracts.TakePicture()'));
    expect(photo).toContain('ActivityNotFoundException');
  });

  it('une page web quittée se tait, et celle qui tombe ne ferme pas l’application', () => {
    expect(web).toMatch(/onRelease = \{ vue -> .*vue\.destroy\(\)/);
    expect((web.match(/override fun onRenderProcessGone/g) ?? []).length).toBe(2);
    const vueWeb = web.slice(web.indexOf('fun VueWebHumalis'), web.indexOf('fun documentIsoleHumalis'));
    expect(vueWeb).toContain('settings.allowFileAccess = false');
    expect(vueWeb).toContain('settings.allowContentAccess = false');
  });
});

const NOTIFIE = ['serveur "alertes" :', '    donnee alerte :', '        texte : texte', '    route "alertes" :', '        connecte peut lire alerte', 'page "accueil" :', '    bouton "Activer"', '    quand l\'utilisateur clique sur "Activer" :', '        activer notifications', ''].join('\n');

describe('Android : ce que la personne a coupé, et ce qu’une tuile change', () => {
  it('des notifications coupées dans les réglages se disent, au lieu d’un accord sans effet (avant Android 13 aussi)', () => {
    const n = produire(NOTIFIE).get(`${CODE}/Notifications.kt`)!;
    const activer = n.slice(n.indexOf('suspend fun activerNotifications()'));
    expect(activer).toContain('areNotificationsEnabled()');
    expect(activer.indexOf('areNotificationsEnabled()')).toBeLessThan(activer.indexOf('NotificationsHumalis.demander()'));
  });

  it('une tuile touchée sans ouvrir l’application remet ses widgets à jour', () => {
    const formes = produire(MELANGE).get(`${CODE}/Formes.kt`)!;
    const hors = formes.slice(formes.indexOf('object HorsPage {'));
    expect(hors).toContain('if (Activite.courante == null) FormesHumalis.actualiser(contexte.applicationContext)');
  });

  it('ce que la tâche de fond vient de lire se voit sur les widgets, application fermée', () => {
    const fond = produire(MELANGE.replace('page "accueil" :\n', 'page "accueil" :\n    en arriere plan :\n        changer solde par solde + 1\n')).get(`${CODE}/ArrierePlan.kt`)!;
    expect(fond).toMatch(/tacheArrierePlan\(\)\n[^\n]*\n\s+FormesHumalis\.actualiser\(applicationContext\)/);
  });
});

describe('Android : une notification est pour quelqu’un', () => {
  it('celle d’une personne sortie sans réseau ne se montre pas à la suivante', () => {
    const service = produire(NOTIFIE).get(`${CODE}/Notifications.kt`)!.split('override fun onMessageReceived')[1]!;
    const garde = service.indexOf('if (compte != null && compte != Session.compteGarde) return');
    expect(service).toContain('val compte = message.data["compte"]');
    expect(garde).toBeGreaterThan(0);
    // Avant tout ce qui montre, boutons compris.
    expect(service.indexOf('NotificationsHumalis.montrer')).toBeGreaterThan(garde);
  });

  it('application fermée, c’est Android qui montre : à la sortie, l’appareil se retire chez Google, tout de suite ou au retour du réseau', () => {
    const f = produire(NOTIFIE), n = f.get(`${CODE}/Notifications.kt`)!;
    expect(n).toContain('Session.quandSessionFermee.add { quitter() }');
    const quitter = n.slice(n.indexOf('private fun quitter()'), n.indexOf('suspend fun seRetirer()'));
    // Écrit d'abord : l'application peut s'arrêter avant la réponse de Google.
    expect(quitter.indexOf('Coffre.ecrire(CLE_A_RETIRER')).toBeLessThan(quitter.indexOf('DepartDesNotifications.prevoir('));
    expect(n).toMatch(/FirebaseMessaging\.getInstance\(\)\.unregister\(\)\)\.also \{ if \(it\) Coffre\.effacer\(CLE_A_RETIRER\) \}/);
    expect(n).toContain('setRequiredNetworkType(android.app.job.JobInfo.NETWORK_TYPE_ANY)');
    expect(f.get('app/src/main/AndroidManifest.xml')).toContain('<service android:name=".DepartDesNotifications" android:permission="android.permission.BIND_JOB_SERVICE" android:exported="false" />');
    // La même personne revient : elle reste inscrite. Une autre : l'appareil se retire.
    expect(n).toContain('if (Session.compteGarde != null && Coffre.lire(CLE_NOTIFIE) == Session.compteGarde) joindre() else seRetirer()');
  });

  it('une autre personne active les siennes et notre serveur ne répond pas : l’appareil reste à retirer, il n’est pas resté à la première', () => {
    const n = produire(NOTIFIE).get(`${CODE}/Notifications.kt`)!;
    const de = (debut: string, fin: string) => n.slice(n.indexOf(debut), n.indexOf(fin, n.indexOf(debut)));
    // Google accepte d'abord : la marque ne part que pour la même personne, ou une fois l'inscription écrite au serveur.
    expect(de('private suspend fun joindre()', 'private fun quitter()')).toContain('if (Coffre.lire(CLE_NOTIFIE) == Session.compteGarde) Coffre.effacer(CLE_A_RETIRER)');
    const inscrire = de('suspend fun inscrire(', 'private const val CLE_NOTIFIE');
    expect(inscrire.indexOf('Coffre.effacer(CLE_A_RETIRER)')).toBeGreaterThan(inscrire.indexOf('Coffre.ecrire(CLE_NOTIFIE, compte)'));
    // Un retrait en attente ne passe pas au milieu de cette inscription ; il reprend à la sortie ou au lancement suivant.
    expect(de('suspend fun seRetirer()', 'suspend fun inscrire(')).toContain('if (demandee) return@withLock false');
    expect(de('private fun quitter()', 'suspend fun seRetirer()')).toContain('demandee = false');
  });

  it('le serveur dit toujours pour qui elle est, avec ou sans lien', () => {
    expect(NOTIFICATIONS).toContain('const pour = { compte, ...(n.lien ? { lien: n.lien } : {}) };');
    expect(NOTIFICATIONS).toContain('body: n.texte }, data: pour }');
    expect(NOTIFICATIONS).toMatch(/envoyerAPNs\(jeton, 'alert', \{ aps, [^\n]*, compte, /);
  });
});

describe('Android : le mode sombre du soir n’efface pas ce que la personne écrit', () => {
  const f = produire('page "accueil" :\n    champ texte "Nom"\n');
  it('le thème, la taille du texte et la densité changent sans refaire l’écran', () => {
    const prises = /android:configChanges="([^"]+)"/.exec(f.get('app/src/main/AndroidManifest.xml')!)![1]!.split('|');
    for (const c of ['uiMode', 'fontScale', 'density', 'orientation', 'screenSize', 'keyboardHidden']) expect(prises).toContain(c);
    // La langue, elle, refait l'écran : ses textes viennent des ressources du système.
    expect(prises).not.toContain('locale');
  });
  it('les barres du système suivent le nouveau thème', () => {
    expect(f.get(`${CODE}/MainActivity.kt`)!).toMatch(/override fun onConfigurationChanged\(neuve: android\.content\.res\.Configuration\) \{\n\s+super\.onConfigurationChanged\(neuve\)\n\s+enableEdgeToEdge\(\)/);
  });
});

describe('Android : un mélange de phrases se construit', () => {
  it('une photo, une position ou une vibration sans « verifier identite » a tout ce que son code appelle', () => {
    for (const phrase of ['photo dans p', 'position dans p', 'vibrer']) {
      const f = produire(`page "accueil" :\n    variable p = rien\n    bouton "x"\n    quand l'utilisateur clique sur "x" :\n        ${phrase}\n`);
      const code = [...f].filter(([n]) => n.endsWith('.kt')).map(([, c]) => c).join('\n');
      expect(code, phrase).toMatch(/suspend fun proposerVerrouillage\(/);
      expect(code, phrase).toMatch(/val VERROUILLAGE_POUR_IDENTITE/);
    }
  });

  it('« attendre » marche aussi hors d’une page : partage, tuile, fichier, commande, bouton de notification, tâche de fond', () => {
    const attente = '    attendre 1 seconde\n';
    const f = produire(MELANGE.replace('    changer solde par solde + 1\n', attente + '    changer solde par solde + 1\n').replaceAll('    rediriger vers "compte"\n', attente + '    rediriger vers "compte"\n')
      .replace('page "accueil" :\n', `quand l'utilisateur touche "Oui" dans une notification :\n${attente}    changer solde par 1\ncommande vocale "Aller" :\n${attente}    changer solde par 2\npage "accueil" :\n    en arriere plan :\n    ${attente}        changer solde par 3\n`));
    const fautifs = [...f].filter(([n, c]) => n.endsWith('.kt') && /(?<![.\w])delay\(/.test(c) && !/import kotlinx\.coroutines\.(delay|\*)/.test(c) && !/kotlinx\.coroutines\.delay\(/.test(c)).map(([n]) => n.split('/').pop());
    expect(fautifs).toEqual([]);
  });
});
