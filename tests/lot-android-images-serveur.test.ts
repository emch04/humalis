/**
 * Numéro 5 : les images servies par le serveur du projet en chemin relatif (« /api/fichiers/… »)
 * ou protégées par la session partent vers le serveur avec « Authorization: Bearer », et le jeton
 * ne part jamais vers un autre site, un autre port, en clair hors local, ni après une redirection.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1280 par 800 :
    variable avatar = "/api/fichiers/avatar.png"
    image "/api/fichiers/couverture.png" avec description "Couverture"
    image avatar avec description "Avatar"
`;

const CSS = `img { width: 120px; height: 120px; object-fit: cover; }`;

function produire(serveur = 'https://api.exemple.cd') {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const { fichiers } = genererProjetAndroid(application!, {
    nom: 'EssaiImagesServeur',
    source: 'essai.humalis',
    serveur,
    fichiersStyle: new Map([['./e.css', CSS]]),
  } as never);
  const tout = new Map([...fichiers].map(([c, t]) => [c, String(t)]));
  const lire = (nom: string) => [...tout].find(([c]) => c.endsWith(`/${nom}.kt`))?.[1] ?? '';
  return { tout, lire };
}

const OUTILS_JVM = outilsJvm(false);
const raisonJvm = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

describe('Android : images du serveur et sécurité du jeton (numéro 5)', () => {
  it('résout les chemins relatifs « /… » sur le serveur du projet, désactive les redirections automatiques et vide le cache à la déconnexion', () => {
    const { lire } = produire();
    const interfaceKt = lire('Interface');

    expect(interfaceKt).toContain('fun memeServeurPourJetonHumalis(');
    expect(interfaceKt).toContain('fun lireImageDistanteHumalis(');
    expect(interfaceKt).toContain('instanceFollowRedirects = false');
    expect(interfaceKt).toContain('Configuration.SERVEUR.trimEnd(\'/\')');
    expect(interfaceKt).toContain('Session.quandPersonnePartie.add { imagesLues.clear(); dessinsSvgLus.clear() }');
  });

  it.skipIf(raisonJvm !== undefined)('essai d’attaque (JVM) : le jeton ne part que vers l’adresse exacte du serveur et jamais après redirection vers un autre hôte, port ou schéma', () => {
    const interfaceKt = produire().lire('Interface');
    const debut = interfaceKt.indexOf('internal fun memeServeurPourJetonHumalis(');
    const fin = interfaceKt.indexOf('internal fun lireDataUriHumalis(');
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeGreaterThan(debut);
    const extrait = interfaceKt.slice(debut, fin);

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-lot5-kt-'));
    try {
      writeFileSync(
        join(dossier, 'Attaque.kt'),
        `package local.humalis.essai
import java.io.ByteArrayInputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLConnection
import java.net.URLStreamHandler
import org.json.JSONArray
import org.json.JSONObject

class Trace(val url: String, val auth: String?, val mobile: String?)
val traces = mutableListOf<Trace>()

class FausseConnexion(u: URL) : HttpURLConnection(u) {
    private val entetes = LinkedHashMap<String, String>()
    override fun setRequestProperty(k: String, v: String?) { if (v != null) entetes[k] = v }
    override fun addRequestProperty(k: String, v: String?) { if (v != null) entetes[k] = v }
    override fun connect() {}
    override fun disconnect() {}
    override fun usingProxy(): Boolean = false

    private var enregistre = false
    private fun noter() {
        if (!enregistre) {
            enregistre = true
            traces.add(Trace(url.toString(), entetes["Authorization"], entetes["x-humalis-mobile"]))
        }
    }

    override fun getResponseCode(): Int {
        noter()
        val p = url.path ?: ""
        return when {
            p == "/redir-meme" -> 302
            p == "/redir-attaquant" -> 302
            p == "/redir-port" -> 302
            p == "/redir-http" -> 302
            p == "/redir-fichier" -> 302
            p.startsWith("/boucle") -> 302
            else -> 200
        }
    }

    override fun getHeaderField(name: String?): String? {
        if (!name.equals("Location", ignoreCase = true)) return null
        val p = url.path ?: ""
        return when {
            p == "/redir-meme" -> "/api/fichiers/final.png"
            p == "/redir-attaquant" -> "https://attaquant.exemple.org/piege.png"
            p == "/redir-port" -> "https://api.exemple.cd:9443/piege.png"
            p == "/redir-http" -> "http://api.exemple.cd/piege.png"
            p == "/redir-fichier" -> "file:///etc/passwd"
            p.startsWith("/boucle") -> "/boucle-suite"
            else -> null
        }
    }

    override fun getInputStream(): InputStream {
        noter()
        return ByteArrayInputStream("PNG_OK".toByteArray(Charsets.UTF_8))
    }
}

${extrait}

fun main() {
    val gestionnaire = object : URLStreamHandler() {
        override fun openConnection(u: URL): URLConnection = FausseConnexion(u)
    }
    URL.setURLStreamHandlerFactory { proto -> if (proto == "http" || proto == "https") gestionnaire else null }

    val srv = "https://api.exemple.cd"
    val jeton = "SECRET_BEARER_999"
    val lire = { flux: InputStream -> flux.readBytes() }

    fun tester(url: String, base: String = srv): Pair<Int, List<Trace>> {
        traces.clear()
        val res = lireImageDistanteHumalis(url, base, jeton, lire)
        return res.first to traces.toList()
    }

    val out = JSONObject()

    // 1. Légitimes : même serveur HTTPS (port implicite ou 443) et serveur local Android 10.0.2.2:3000
    val (_, tMeme) = tester("https://api.exemple.cd/api/fichiers/1.png")
    out.put("memeHoteAuth", tMeme.single().auth)
    val (_, tPort443) = tester("https://API.EXEMPLE.CD:443/api/fichiers/1.png")
    out.put("port443Auth", tPort443.single().auth)
    val (_, tLocal) = tester("http://10.0.2.2:3000/api/fichiers/1.png", "http://10.0.2.2:3000")
    out.put("localAuth", tLocal.single().auth)

    // 2. Attaques directes : autre site, suffixe trompeur, userInfo @, autre port, http en clair non local
    out.put("autreSiteAuth", tester("https://cdn.autre.org/a.png").second.single().auth ?: JSONObject.NULL)
    out.put("suffixeTrompeurAuth", tester("https://api.exemple.cd.attaquant.org/a.png").second.single().auth ?: JSONObject.NULL)
    out.put("userInfoAuth", tester("https://api.exemple.cd@attaquant.org/a.png").second.single().auth ?: JSONObject.NULL)
    out.put("autrePortAuth", tester("https://api.exemple.cd:8443/a.png").second.single().auth ?: JSONObject.NULL)
    out.put("autrePortLocalAuth", tester("http://10.0.2.2:4000/a.png", "http://10.0.2.2:3000").second.single().auth ?: JSONObject.NULL)
    out.put("httpDistantRetrogradeAuth", tester("http://api.exemple.cd/a.png").second.single().auth ?: JSONObject.NULL)
    out.put("httpDistantMemeSiServeurHttpAuth", tester("http://api.exemple.cd/a.png", "http://api.exemple.cd").second.single().auth ?: JSONObject.NULL)
    out.put("autreCheminBaseAuth", tester("https://api.exemple.cd/voisin/a.png", "https://api.exemple.cd/mon-app").second.single().auth ?: JSONObject.NULL)

    // 3. Redirection interne légitime : le jeton est conservé sur le même hôte
    val (codeInterne, tRedirMeme) = tester("https://api.exemple.cd/redir-meme")
    out.put("redirMemeCode", codeInterne)
    out.put("redirMemeAuths", JSONArray(tRedirMeme.map { it.auth }))

    // 4. Attaques par redirection : autre hôte, autre port, rétrogradation HTTP, schéma file://, boucle infinie
    val (codeAtt, tRedirAtt) = tester("https://api.exemple.cd/redir-attaquant")
    out.put("redirAttaquantCode", codeAtt)
    out.put("redirAttaquantSaut1", tRedirAtt[0].auth)
    out.put("redirAttaquantSaut2Auth", tRedirAtt[1].auth ?: JSONObject.NULL)
    out.put("redirAttaquantSaut2Mobile", tRedirAtt[1].mobile ?: JSONObject.NULL)

    val (_, tRedirPort) = tester("https://api.exemple.cd/redir-port")
    out.put("redirPortSaut2Auth", tRedirPort[1].auth ?: JSONObject.NULL)

    val (_, tRedirHttp) = tester("https://api.exemple.cd/redir-http")
    out.put("redirHttpSaut2Auth", tRedirHttp[1].auth ?: JSONObject.NULL)

    val (codeFichier, tRedirFichier) = tester("https://api.exemple.cd/redir-fichier")
    out.put("redirFichierCode", codeFichier)
    out.put("redirFichierSauts", tRedirFichier.size)

    val (codeBoucle, tBoucle) = tester("https://api.exemple.cd/boucle")
    out.put("boucleCode", codeBoucle)
    out.put("boucleSauts", tBoucle.size)

    println(out.toString())
}
`,
      );
      const sortie = executerKotlinJvm(OUTILS_JVM, dossier, ['Attaque.kt'], 'local.humalis.essai.AttaqueKt');
      const res = JSON.parse(sortie.trim()) as Record<string, unknown>;

      // Cas légitimes
      expect(res.memeHoteAuth).toBe('Bearer SECRET_BEARER_999');
      expect(res.port443Auth).toBe('Bearer SECRET_BEARER_999');
      expect(res.localAuth).toBe('Bearer SECRET_BEARER_999');
      expect(res.redirMemeCode).toBe(200);
      expect(res.redirMemeAuths).toEqual(['Bearer SECRET_BEARER_999', 'Bearer SECRET_BEARER_999']);

      // Attaques directes bloquées
      expect(res.autreSiteAuth).toBeNull();
      expect(res.suffixeTrompeurAuth).toBeNull();
      expect(res.userInfoAuth).toBeNull();
      expect(res.autrePortAuth).toBeNull();
      expect(res.autrePortLocalAuth).toBeNull();
      expect(res.httpDistantRetrogradeAuth).toBeNull();
      expect(res.httpDistantMemeSiServeurHttpAuth).toBeNull();
      expect(res.autreCheminBaseAuth).toBeNull();

      // Attaques par redirection bloquées
      expect(res.redirAttaquantCode).toBe(200);
      expect(res.redirAttaquantSaut1).toBe('Bearer SECRET_BEARER_999');
      expect(res.redirAttaquantSaut2Auth).toBeNull();
      expect(res.redirAttaquantSaut2Mobile).toBeNull();
      expect(res.redirPortSaut2Auth).toBeNull();
      expect(res.redirHttpSaut2Auth).toBeNull();
      expect(res.redirFichierCode).toBe(0);
      expect(res.redirFichierSauts).toBe(1);
      expect(res.boucleCode).toBe(0);
      expect(res.boucleSauts).toBe(6);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile avec Compose', () => {
    expect(compilerCompose(produire().tout)).toEqual([]);
  }, 300_000);
});
