/**
 * Android : un geste commencé (se déconnecter, envoyer, payer) va au bout, même si son bouton quitte l'écran dès sa première ligne,
 * comme sur le web, Apple et Windows. Ce qui n'est qu'un affichage (une minuterie, une écoute) s'arrête avec ce qui le montrait.
 * Les gestes, la vie de la page et la session sont ceux que produit Humalis, exécutés sur la JVM contre un serveur lent.
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { jouerKotlin, jvm } from './aide-serveur-natif.js';

const app = (base: string) => {
  const { application, diagnostics } = compiler(programme(
    'source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '>donnee achat :', '>>objet : texte', '>route "achats" :', '>>creer achat',
    'variable compte = "lui" avec partagee', 'variable etape = "rien" avec partagee', '',
    'page "accueil" :', '>titre "A"', '>si compte n\'est pas rien :', '>>Menu', '>si utilisateur est connecte :', '>>texte "Bonjour"', '',
    'page "connexion" :', '>titre "Connexion"', '>bouton "Finir"', '>quand l\'utilisateur clique sur "Finir" :', '>>attendre 1 seconde', '>>revenir', '',
    'composant "Menu" :', '>variable vu = 0', '>toutes les 1 secondes :', '>>changer vu par vu + 1',
    '>bouton "Sortir"', '>quand l\'utilisateur clique sur "Sortir" :', '>>changer compte par rien', '>>se deconnecter', '>>rediriger vers "connexion"',
    '>bouton "Payer"', '>quand l\'utilisateur clique sur "Payer" :', '>>changer compte par rien', '>>envoyer requete vers "achats" de la source "api" avec objet = "livre"', '>>changer etape par "payé"',
  ));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return application!;
};
const produits = (base: string) => genererProjetAndroid(app(base), { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>;
const lire = (f: Map<string, unknown>, nom: string) => String([...f].find(([n]) => n.endsWith(`/${nom}`))![1]);
/** Une fonction du code produit, de son en-tête à son accolade. */
const fonction = (texte: string, nom: string) => new RegExp(`^( *)suspend fun ${nom}\\(\\) \\{[\\s\\S]*?^\\1\\}`, 'm').exec(texte)![0];

it.skipIf('raison' in jvm)('le bouton quitte l’écran dès la première ligne : la suite du geste a lieu, la minuterie s’arrête (exécuté)', async () => {
  const recus: string[] = [];
  const api = createServer((req, res) => {
    req.resume().on('end', () => {
      recus.push(`${req.method} ${req.url} ${req.headers.authorization ?? 'personne'}`);
      const connu = req.headers.authorization === 'Bearer jeton-a';
      setTimeout(() => { res.writeHead(req.url === '/auth/me' && !connu ? 401 : 200, { 'content-type': 'application/json', connection: 'close' }).end(req.url === '/auth/me' ? '{"data":{"id":"a"}}' : '{}'); }, 500);
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  try {
    const base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`, f = produits(base), menu = lire(f, 'ComposantMenu.kt');
    // « gestesHumalis » et la classe, telles qu'elles sont écrites.
    const vie = lire(f, 'PagesGardees.kt'), portees = [...vie.matchAll(/^(?:private |internal )?val \w+Humalis = CoroutineScope\(.*$/gm)].map((m) => m[0].replace(/^(private|internal) /, '')).join('\n');
    const minuterie = /^ *(?:portee|vieHumalis\.affichage)\.launch \{ while .*$/m.exec(menu)![0];
    expect(await jouerKotlin(app(base), base, `
    val AndroidUiDispatcher = object { val Main = kotlinx.coroutines.Dispatchers.Default.limitedParallelism(1) }
    fun kotlinx.coroutines.Job.cancelChildren() = children.forEach { it.cancel() }
    fun CoroutineScope(contexte: kotlin.coroutines.CoroutineContext) = kotlinx.coroutines.CoroutineScope(contexte)
    fun SupervisorJob(parent: kotlinx.coroutines.Job? = null) = kotlinx.coroutines.SupervisorJob(parent)
    suspend fun delay(ms: Long) = kotlinx.coroutines.delay(ms)
    class JetonsRequetes
    class Devant(var value: Boolean) { suspend fun first(voulu: (Boolean) -> Boolean) { while (!voulu(value)) delay(20) } }
    open class Entree { val devant = Devant(true); var quittee = false; fun suivre(v: Any) {}; fun oublier(v: Any) {} }
    class EntreeHumalis : Entree()
${portees}
${/class VieHumalis\([\s\S]*?\n\}\n/.exec(vie)![0].replace(/\bJob\?/g, 'kotlinx.coroutines.Job?').replace(/: CoroutineScope\b/g, ': kotlinx.coroutines.CoroutineScope')}
    var ici = "accueil"
    val nav = 0
    fun allerVers(nav: Int, route: String) { ici = route }
    val Partage = object { var compte: Any? = "lui"; var etape: Any? = "rien" }
    fun dire(t: String) = println("§" + t)
    // Le menu, une fois à l'écran : ses gestes, et sa minuterie.
    class Menu {
        val vieHumalis = VieHumalis(EntreeHumalis())
        val portee = vieHumalis.portee
        var tours = 0
        suspend fun minuterie1() { tours++ }
        suspend fun minuterie2() { tours++ }
        suspend fun minuterie3() { tours++ }
        suspend fun minuterie4() { tours++ }
${fonction(menu, 'quandCliqueSortir')}
${fonction(menu, 'quandCliquePayer')}
        fun montrer() { vieHumalis.suivre()
${minuterie.replace(/delay\([^;]*\);/, 'delay(100);')}
        }
    }
    // « si compte n'est pas rien » : dès que la variable est vide, le menu quitte l'écran.
    suspend fun toucher(menu: Menu, geste: suspend () -> Unit) {
        menu.portee.launch { geste() }
        while (Partage.compte != null) delay(2)
        menu.vieHumalis.retirer()
    }
    Session.ouvrir(mapOf("token" to "jeton-a", "refreshToken" to "suite-a"))
    val menu = Menu(); menu.montrer(); delay(450)
    toucher(menu) { menu.quandCliquePayer() }
    val alors = menu.tours
    delay(1500)
    dire("payer : " + Partage.etape + ", minuterie " + (if (alors > 0 && menu.tours <= alors + 1) "arrêtée" else "de " + alors + " à " + menu.tours))
    Partage.compte = "lui"
    val autre = Menu(); autre.montrer()
    toucher(autre) { autre.quandCliqueSortir() }
    delay(150)
    dire("tout de suite : jeton " + (Coffre.lire("humalis.jeton") ?: "rien") + ", compte " + (Session.compteGarde ?: "rien"))
    delay(2000)
    dire("sortir : " + ici + ", jeton " + (Coffre.lire("humalis.jeton") ?: "rien") + ", suite " + (Coffre.lire("humalis.renouvellement") ?: "rien"))`)).toEqual([
      'payer : payé, minuterie arrêtée',
      'tout de suite : jeton rien, compte rien',
      'sortir : connexion, jeton rien, suite rien',
    ]);
    // Le serveur ferme la bonne session : le jeton effacé de l'appareil est parti avec la demande.
    expect(recus).toContain('POST /auth/logout Bearer jeton-a');
  } finally { api.closeAllConnections(); api.close(); }
}, 240_000);

it('« revenir » ne recule pas une seconde fois quand la personne a déjà quitté la page', () => {
  expect(lire(produits('https://api.exemple.org'), 'PageConnexion.kt')).toContain('if (!vieHumalis.quittee) revenirHumalis(nav)');
});

it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile', () => {
  expect(compilerCompose(produits('https://api.exemple.org'))).toEqual([]);
}, 180_000);
