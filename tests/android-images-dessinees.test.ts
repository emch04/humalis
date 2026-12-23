/**
 * Une image d'une page « dessinee pour » sur Android : elle garde sa taille naturelle dans les limites du CSS, et la page lui réserve
 * exactement la place qu'elle occupe. Les cas de Windows ; le calcul Kotlin du projet produit est joué ici, sans Android.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLACER_DESSIN_KT } from '../src/cibles/android/placer-dessin.js';
import { CHAQUE, ecarts, placesDuNavigateur, styles, TAILLES } from './aide-images-dessinees.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { playwright } from './revue-400/aide-z7.js';

const PROGRAMME = `import org.json.JSONObject
import java.util.Locale

class Boite(s: String, private val x: ContexteDessin, val enfants: List<Boite> = emptyList(), var naturelle: TailleDessin? = null) : ElementDessin {
    override val style = BoiteDuStyle(JSONObject(s))
    override val remplace get() = naturelle != null
    private var contenant: Double? = null
    private fun calcul() = PlacerDessin(style, x, enfants, contenant, naturelle)
    fun placer(l: Double?, h: Double?, libre: Boolean = false) = calcul().calculer(l, h, libre)
    override fun mesurer(l: Double?, h: Double?) = placer(l, h).taille
    override fun ligneDeBase(l: Double?, h: Double?) = 0.0
    override fun minimum(hauteur: Boolean, l: Double?) = calcul().minimum(hauteur, l)
    override fun contenir(largeur: Double?) { contenant = largeur }
}

fun main() {
    val x = ContexteDessin(1.0, 450.0, 700.0)
    val cas = JSONObject(java.io.File("cas.json").readText())
    for (nom in cas.keys()) for (t in listOf(${TAILLES.map(([l, h]) => `${l} to ${h}`).join(', ')})) for (tard in listOf(false, true)) {
        val lus = cas.getJSONArray(nom)
        val vraie = TailleDessin(t.first.toDouble(), t.second.toDouble())
        val image = Boite(lus.getString(1), x, naturelle = if (tard) TailleDessin(0.0, 0.0) else vraie)
        val page = Boite("{\\"d\\":\\"block\\"}", x, listOf(Boite(lus.getString(0), x, listOf(image, Boite(lus.getString(2), x)))))
        // Arrivée tard : la page a déjà été placée sans elle.
        if (tard) { page.placer(450.0, page.mesurer(450.0, null).h, true); image.naturelle = vraie }
        fun dire(n: String, vararg c: Double) = println("§" + listOf(nom, "" + t.first + "x" + t.second, if (tard) "tard" else "non", n).joinToString("|") + "|" + c.joinToString("|") { String.format(Locale.ROOT, "%.2f", it) })
        val haut = page.mesurer(450.0, null).h
        dire("page", 0.0, 0.0, 450.0, haut)
        fun montrer(b: Boite, x0: Double, y0: Double, l: Double, h: Double, libre: Boolean, dedans: Boolean) {
            for (p in b.placer(l, h, libre).places) {
                val c = p.cadre
                dire(if (!dedans) "boite" else if (p.rang == 0) "image" else "legende", x0 + c.x, y0 + c.y, c.l, c.h)
                montrer(b.enfants[p.rang], x0 + c.x, y0 + c.y, c.l, c.h, c.libre, true)
            }
        }
        montrer(page, 0.0, 0.0, 450.0, haut, true, false)
    }
}
`;
const module = playwright(), jvm = outilsJvm();

describe.skipIf(!module || 'raison' in jvm)('Android : une image prend sa place comme dans un navigateur', async () => {
  const places = new Map<string, number[]>();
  let attendues = new Map<string, number[]>();
  if (module && !('raison' in jvm)) {
    const d = mkdtempSync(join(tmpdir(), 'humalis-images-kt-'));
    try {
      writeFileSync(join(d, 'Placer.kt'), PLACER_DESSIN_KT.replace(/^package .+$/m, '').replaceAll('#{', '${'));
      writeFileSync(join(d, 'Programme.kt'), PROGRAMME);
      writeFileSync(join(d, 'cas.json'), JSON.stringify(styles('android')));
      for (const l of executerKotlinJvm(jvm, d, ['Placer.kt', 'Programme.kt'], 'ProgrammeKt').split('\n').filter((x) => x.startsWith('§'))) { const p = l.slice(1).split('|'); places.set(p.slice(0, 4).join('|'), p.slice(4).map(Number)); }
    } finally { rmSync(d, { recursive: true, force: true }); }
    attendues = await placesDuNavigateur();
  }
  it.each(CHAQUE)('%s : %s', (nom, taille) => { expect(ecarts(places, attendues, nom, taille)).toEqual([]); });
});
