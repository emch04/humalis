/**
 * Numéro 6 : « image "./dessin.svg" », les images SVG distantes et les adresses « data:image/svg+xml »
 * se dessinent en vectoriel avec IconeDessin (et src/icones-svg.ts à la compilation), sans nouvelle dépendance
 * et sans faux avertissement.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

const SVG_LOCAL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32">
  <defs>
    <linearGradient id="deg" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#0ea5e9"/>
      <stop offset="100%" stop-color="#6366f1"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="44" height="28" rx="6" fill="url(#deg)" stroke="#0f172a" stroke-width="2"/>
  <circle cx="16" cy="16" r="6" fill="#ffffff"/>
</svg>`;

const SOURCE_DESSINEE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1280 par 800 :
    variable enLigne = "https://exemple.cd/icone.svg"
    variable enData = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='40' height='20'><circle cx='10' cy='10' r='8' fill='#e11d48'/></svg>"
    image "./04-icone.svg" avec description "Icône locale"
    image enLigne avec description "Icône distante"
    image enData avec description "Icône en données"
`;

const SOURCE_ORDINAIRE = `page "accueil" :
    image "./04-icone.svg" avec description "Icône locale"
    image "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M4%2012h16%22%20stroke%3D%22%23111%22%20stroke-width%3D%222%22%2F%3E%3C%2Fsvg%3E" avec description "Trait"
`;

const CSS = `img { width: 96px; height: 64px; object-fit: contain; }`;

function produire(source: string, avecCss = true) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const medias = new Map([
    ['./04-icone.svg', { genre: 'image', contenu: Buffer.from(SVG_LOCAL, 'utf8').toString('base64') }],
  ]);
  const res = genererProjetAndroid(application!, {
    nom: 'EssaiSvg',
    source: 'essai.humalis',
    medias,
    ...(avecCss ? { fichiersStyle: new Map([['./e.css', CSS]]) } : {}),
  } as never);
  const tout = new Map([...res.fichiers].map(([c, t]) => [c, String(t)]));
  const lire = (nom: string) => [...tout].find(([c]) => c.endsWith(`/${nom}.kt`))?.[1] ?? '';
  return { tout, lire, diagnostics: res.diagnostics };
}

const OUTILS_JVM = outilsJvm(false);
const raisonJvm = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

describe('Android : images SVG locales, distantes et data:image/svg+xml (numéro 6)', () => {
  it('n’émet plus d’avertissement sur un fichier .svg local et le précompile avec src/icones-svg.ts dans DessinsSvgProjet', () => {
    const dessinee = produire(SOURCE_DESSINEE, true);
    expect(dessinee.diagnostics.map((d) => d.message).join('\n')).not.toContain('est un SVG');
    const interfaceKt = dessinee.lire('Interface');
    expect(interfaceKt).toContain('object DessinsSvgProjet');
    expect(interfaceKt).toContain('04-icone.svg');
    expect(interfaceKt).toContain('\\"largeur\\":48');
    expect(interfaceKt).toContain('\\"hauteur\\":32');
    expect(interfaceKt).toContain('degrade');

    const ordinaire = produire(SOURCE_ORDINAIRE, false);
    expect(ordinaire.diagnostics.map((d) => d.message).join('\n')).not.toContain('est un SVG');
    expect(ordinaire.lire('Interface')).toContain('class IconeDessin(');
    expect(ordinaire.lire('Interface')).toContain('chargerImageOuSvg(');
    expect(ordinaire.lire('gradle') || [...ordinaire.tout.entries()].find(([c]) => c.endsWith('app/build.gradle.kts'))?.[1] || '').not.toContain('caverock');
  });

  it.skipIf(raisonJvm !== undefined)('décode en vrai (JVM) les SVG dynamiques (distants, data: utf8, data: url-encodé, data: base64) vers le format IconeDessin', () => {
    const interfaceKt = produire(SOURCE_ORDINAIRE, false).lire('Interface');
    const debutData = interfaceKt.indexOf('internal fun lireDataUriHumalis(');
    const finData = interfaceKt.indexOf('internal suspend fun chargerImageOuSvg(');
    const debutParseur = interfaceKt.indexOf('// ─── Lecture SVG dynamique');
    const finParseur = interfaceKt.indexOf('// ─── Fin lecture SVG dynamique');
    expect(debutData).toBeGreaterThan(0);
    expect(finData).toBeGreaterThan(debutData);
    expect(debutParseur).toBeGreaterThan(0);
    expect(finParseur).toBeGreaterThan(debutParseur);

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-lot6-kt-'));
    try {
      writeFileSync(
        join(dossier, 'EssaiSvg.kt'),
        `package local.humalis.essai
import org.json.JSONArray
import org.json.JSONObject

${interfaceKt.slice(debutData, finData)}
${interfaceKt.slice(debutParseur, finParseur)}

fun main() {
    val out = JSONObject()

    // 1. data:image/svg+xml;utf8,... avec width/height sans viewBox, groupe transformé et couleurs
    val dataUtf8 = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='60' height='30'><g transform='translate(5,5)' fill='#ff0000'><rect x='0' y='0' width='20' height='10' rx='2'/><circle cx='40' cy='10' r='5' stroke='blue' stroke-width='2'/></g></svg>"
    val octetsUtf8 = lireDataUriHumalis(dataUtf8)!!
    out.put("utf8EstSvg", estSvgHumalis(octetsUtf8))
    val j1 = JSONObject(jsonDepuisSvgHumalis(String(octetsUtf8, Charsets.UTF_8))!!)
    out.put("j1Largeur", j1.getDouble("largeur"))
    out.put("j1Hauteur", j1.getDouble("hauteur"))
    out.put("j1Traces", j1.getJSONArray("traces").length())

    // 2. data:image/svg+xml,%3Csvg... URL-encodé avec viewBox décalé et style CSS
    val svgEncode = "data:image/svg+xml," + java.net.URLEncoder.encode("<svg viewBox='-10 -10 20 20'><style>.p { stroke: #00ff00; fill: none; stroke-width: 3; }</style><path class='p' d='M-5 0 L5 0 A5 5 0 1 0 -5 0 Z'/></svg>", "UTF-8").replace("+", "%20")
    val octetsEnc = lireDataUriHumalis(svgEncode)!!
    out.put("encEstSvg", estSvgHumalis(octetsEnc))
    val j2 = JSONObject(jsonDepuisSvgHumalis(String(octetsEnc, Charsets.UTF_8))!!)
    out.put("j2Largeur", j2.getDouble("largeur"))
    out.put("j2Traces", j2.getJSONArray("traces").length())
    val trace2 = j2.getJSONArray("traces").getJSONObject(0)
    out.put("j2SansRemplissage", !trace2.has("remplissage"))
    out.put("j2Epaisseur", trace2.getJSONObject("trait").getDouble("epaisseur"))

    // 3. data:image/svg+xml;base64,... avec dégradé linéaire et prologue XML
    val xmlSvg = "<?xml version='1.0' encoding='UTF-8'?><!-- icône --><svg viewBox='0 0 48 32'><defs><linearGradient id='g'><stop offset='0%' stop-color='#112233'/><stop offset='100%' stop-color='#445566'/></linearGradient></defs><polygon points='0,0 48,0 24,32' fill='url(#g)'/></svg>"
    val b64 = "data:image/svg+xml;base64," + java.util.Base64.getEncoder().encodeToString(xmlSvg.toByteArray(Charsets.UTF_8))
    val octetsB64 = lireDataUriHumalis(b64)!!
    out.put("b64EstSvg", estSvgHumalis(octetsB64))
    val j3 = JSONObject(jsonDepuisSvgHumalis(String(octetsB64, Charsets.UTF_8))!!)
    out.put("j3Degrade", j3.getJSONArray("traces").getJSONObject(0).getJSONObject("remplissage").has("degrade"))

    // 4. Un PNG binaire n'est pas confondu avec un SVG
    out.put("pngEstSvg", estSvgHumalis(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)))

    // Un dessin piégé venu de l'extérieur : illisible, ou lu sans fin, mais jamais une application qui se ferme.
    out.put("apresZ", JSONObject(jsonDepuisSvgHumalis("<svg viewBox='0 0 9 9'><path d='M0 0L5 5Z5 6 7'/></svg>")!!).getJSONArray("traces").length())
    out.put("groupes", jsonDepuisSvgHumalis("<svg viewBox='0 0 9 9'>" + "<g>".repeat(20000) + "<path d='M0 0L1 1'/></svg>") == null)
    out.put("freres", jsonDepuisSvgHumalis("<svg viewBox='0 0 9 9'>" + "<g></g>".repeat(5000) + "<path d='M0 0L1 1'/></svg>") != null)
    out.put("lourd", jsonDepuisSvgHumalis("<svg viewBox='0 0 9 9'><path d='M0 0" + "L1 1".repeat(600000) + "'/></svg>") == null)

    println(out.toString())
}
`,
      );
      const sortie = executerKotlinJvm(OUTILS_JVM, dossier, ['EssaiSvg.kt'], 'local.humalis.essai.EssaiSvgKt');
      const res = JSON.parse(sortie.trim()) as Record<string, unknown>;
      expect(res.utf8EstSvg).toBe(true);
      expect(res.j1Largeur).toBe(60);
      expect(res.j1Hauteur).toBe(30);
      expect(res.j1Traces).toBe(2);
      expect(res.encEstSvg).toBe(true);
      expect(res.j2Largeur).toBe(20);
      expect(res.j2Traces).toBe(1);
      expect(res.j2SansRemplissage).toBe(true);
      expect(res.j2Epaisseur).toBe(3);
      expect(res.b64EstSvg).toBe(true);
      expect(res.j3Degrade).toBe(true);
      expect(res.pngEstSvg).toBe(false);
      expect(res).toMatchObject({ apresZ: 1, groupes: true, freres: true, lourd: true });
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile avec Compose (page dessinée et page ordinaire)', () => {
    expect(compilerCompose(produire(SOURCE_DESSINEE, true).tout)).toEqual([]);
    expect(compilerCompose(produire(SOURCE_ORDINAIRE, false).tout)).toEqual([]);
  }, 300_000);
});
