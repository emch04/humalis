import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLACER_DESSIN_KT } from '../src/cibles/android/placer-dessin.js';
import { BASE_DU_NAVIGATEUR, CssExact } from '../src/cibles/commun/css-exact.js';
import { CAS, COMMUN, type Bloc } from './aide-cas-de-placement.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { playwright } from './revue-400/aide-z7.js';

// Les pages « dessinee pour » sur Android : chaque boîte à la même place que dans Chromium, à un demi-point près, avec les cas de
// Windows. Le CSS est résolu par le compilateur, la mise en page jouée par la bibliothèque Kotlin du projet produit, sans Android.

const DESSIN = { largeur: 1000, hauteur: 700 };
// « largeur reglable » se place par une ligne à elle sur Android (LargeurReglable.kt).
const MIENS = Object.entries(CAS).filter(([nom]) => !nom.startsWith('« largeur reglable »'));
interface Arbre { i: number; s: string; e: Arbre[] }
const arbres = Object.fromEntries(MIENS.map(([nom, { css, vue }]) => {
  const exact = new CssExact([{ css: COMMUN + css }], new Set());
  const lu = exact.resoudre(vue, DESSIN, 'page', 'android');
  const json = (code: string) => exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json;
  let n = 0;
  const arbre = (x: Bloc): Arbre => ({ i: n++, s: json(lu.de(x)!.code), e: (x.corps as Bloc[]).map(arbre) });
  return [nom, { i: -1, s: json(lu.page), e: vue.map(arbre) } as Arbre];
}));

const PROGRAMME = `import org.json.JSONObject
import java.util.Locale

class Boite(j: JSONObject, private val x: ContexteDessin) : ElementDessin {
    val numero = j.getInt("i")
    override val style = BoiteDuStyle(JSONObject(j.getString("s")))
    val enfants = j.getJSONArray("e").let { l -> (0 until l.length()).map { Boite(l.getJSONObject(it), x) } }
    private var contenant: Double? = null
    private var colonnes: ColonnesDessin? = null
    override fun cellules() = enfants
    override fun poserColonnes(c: ColonnesDessin?) { colonnes = c }
    fun placer(l: Double?, h: Double?, libre: Boolean = false) = PlacerDessin(style, x, enfants, contenant, null, colonnes).let { if (style.defileCote) it.derouler(l ?: style.la?.en(null, x), h) else it.calculer(l, h, libre) }
    override fun mesurer(l: Double?, h: Double?) = placer(l, h).taille
    override fun ligneDeBase(l: Double?, h: Double?) = 0.0
    override fun minimum(hauteur: Boolean, l: Double?) = PlacerDessin(style, x, enfants, contenant).minimum(hauteur, l)
    override fun contenir(largeur: Double?) { contenant = largeur }
}

fun main() {
    val x = ContexteDessin(1.0, ${DESSIN.largeur}.0, ${DESSIN.hauteur}.0)
    val cas = JSONObject(java.io.File("cas.json").readText())
    for (nom in cas.keys()) {
        val page = Boite(cas.getJSONObject(nom), x)
        fun montrer(b: Boite, x0: Double, y0: Double, l: Double, h: Double, libre: Boolean) {
            for (p in b.placer(l, h, libre).places.sortedBy { it.rang }) {
                val c = p.cadre
                println("§" + nom + "|" + b.enfants[p.rang].numero + "|" + listOf(x0 + c.x, y0 + c.y, c.l, c.h).joinToString("|") { String.format(Locale.ROOT, "%.2f", it) })
                c.colonnes?.let { b.enfants[p.rang].poserColonnes(it) }
                montrer(b.enfants[p.rang], x0 + c.x, y0 + c.y, c.l, c.h, c.libre)
            }
        }
        montrer(page, 0.0, 0.0, ${DESSIN.largeur}.0, page.mesurer(${DESSIN.largeur}.0, null).h, true)
    }
}
`;

const module = playwright(), jvm = outilsJvm();

describe.skipIf(!module || 'raison' in jvm)('Android : une page dessinée place ses boîtes comme un navigateur', async () => {
  const places = new Map<string, Map<number, number[]>>(), attendues = new Map<string, Map<number, number[]>>();
  if (module && !('raison' in jvm)) {
    const d = mkdtempSync(join(tmpdir(), 'humalis-placer-kt-'));
    try {
      writeFileSync(join(d, 'Placer.kt'), PLACER_DESSIN_KT.replace(/^package .+$/m, '').replaceAll('#{', '${'));
      writeFileSync(join(d, 'Programme.kt'), PROGRAMME);
      writeFileSync(join(d, 'cas.json'), JSON.stringify(arbres));
      for (const l of executerKotlinJvm(jvm, d, ['Placer.kt', 'Programme.kt'], 'ProgrammeKt').split('\n').filter((x) => x.startsWith('§'))) {
        const [nom, i, ...cadre] = l.slice(1).split('|');
        places.set(nom!, (places.get(nom!) ?? new Map()).set(Number(i), cadre.map(Number)));
      }
    } finally { rmSync(d, { recursive: true, force: true }); }
    const navigateur = await module.chromium.launch();
    const page = await navigateur.newPage({ viewport: { width: DESSIN.largeur, height: DESSIN.hauteur } });
    for (const [nom, { css, vue }] of MIENS) {
      let n = 0;
      const html = (x: Bloc): string => `<div data-i="${n++}" class="humalis-bloc ${x.classes.join(' ')}">${(x.corps as Bloc[]).map(html).join('')}</div>`;
      await page.setContent(`<!doctype html><html><head><style>body{margin:0}::-webkit-scrollbar{display:none}${BASE_DU_NAVIGATEUR}${COMMUN}${css}</style></head><body><div><main class="humalis-page">${vue.map(html).join('')}</main></div></body></html>`);
      const lus: [number, number[]][] = await page.evaluate(() => [...(globalThis as any).document.querySelectorAll('[data-i]')].map((e: any) => { const r = e.getBoundingClientRect(); return [Number(e.dataset.i), [r.x, r.y, r.width, r.height]]; }));
      attendues.set(nom, new Map(lus));
    }
    await navigateur.close();
  }
  it.each(MIENS.map(([nom]) => nom))('%s', (nom) => {
    const proche = (a: number[] | undefined, z: number[]) => a?.every((v, i) => Math.abs(v - z[i]!) <= 0.5) ?? false;
    expect([...attendues.get(nom)!].filter(([i, z]) => !proche(places.get(nom)?.get(i), z)).map(([i, z]) => `n° ${i} : ${places.get(nom)?.get(i)?.join(' ')} au lieu de ${z.join(' ')}`)).toEqual([]);
  });
});
