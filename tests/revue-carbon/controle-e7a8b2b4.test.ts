import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { lireIconesSvg } from '../../src/icones-svg.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { executerKotlinJvm, outilsJvm } from '../aide-kotlin-jvm.js';

const OUTILS_JVM = outilsJvm(false);
const raisonJvm = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

describe('lecteurs SVG : balises à milliers d’attributs et explosion des sélecteurs <style>', () => {
  it('le compilateur refuse en quelques millisecondes un petit SVG (< 100 Ko) dont <style> multiplie les sélecteurs', () => {
    const piege = `<svg><symbol id="a" viewBox="0 0 9 9"><style>${'g,'.repeat(15_000)}g{fill:red}</style>${'<g/>'.repeat(10_000)}</symbol></svg>`;
    const debut = performance.now();
    expect(() => lireIconesSvg(piege)).toThrow(/sélecteurs/);
    expect(performance.now() - debut).toBeLessThan(300);
  });

  it.skipIf(raisonJvm !== undefined)(
    'Android : jsonDepuisSvgHumalis lit 4 000 attributs sans déborder de la pile et refuse 15 000 sélecteurs <style> sans se figer',
    () => {
      const { application } = compiler('page "accueil" :\n    image "https://exemple.test/a.svg" avec description "A"\n');
      const res = genererProjetAndroid(application!, { nom: 'EssaiSvgPiege', source: 'a.humalis' } as never);
      const interfaceKt = [...res.fichiers].find(([c]) => c.endsWith('/Interface.kt'))![1] as string;
      const debutParseur = interfaceKt.indexOf('// ─── Lecture SVG dynamique');
      const finParseur = interfaceKt.indexOf('// ─── Fin lecture SVG dynamique');
      expect(debutParseur).toBeGreaterThan(0);
      expect(finParseur).toBeGreaterThan(debutParseur);

      const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-svg-'));
      try {
        writeFileSync(
          join(dossier, 'EssaiSvgPiege.kt'),
          `package local.humalis.essai
import org.json.JSONObject

${interfaceKt.slice(debutParseur, finParseur)}

fun main() {
    val out = JSONObject()

    var pileOk = true
    var tracesAttributs = 0
    try {
        val lu = jsonDepuisSvgHumalis("<svg viewBox='0 0 9 9'><path " + "data-x='1' ".repeat(4000) + "d='M0 0L1 1'/></svg>")
        tracesAttributs = if (lu == null) 0 else JSONObject(lu).getJSONArray("traces").length()
    } catch (_: StackOverflowError) {
        pileOk = false
    }
    out.put("pileOk", pileOk)
    out.put("tracesAttributs", tracesAttributs)

    val t1 = System.nanoTime()
    val styles = "<svg viewBox='0 0 9 9'><style>" + "g,".repeat(15000) + "g{fill:red}</style>" + "<g/>".repeat(5000) + "</svg>"
    val refuseStyles = jsonDepuisSvgHumalis(styles) == null
    val msStyles = (System.nanoTime() - t1) / 1_000_000
    out.put("refuseStyles", refuseStyles)
    out.put("msStyles", msStyles)

    println(out.toString())
}
`,
        );
        const sortie = executerKotlinJvm(OUTILS_JVM as Exclude<typeof OUTILS_JVM, { raison: string }>, dossier, ['EssaiSvgPiege.kt'], 'local.humalis.essai.EssaiSvgPiegeKt');
        const lu = JSON.parse(sortie.trim()) as { pileOk: boolean; tracesAttributs: number; refuseStyles: boolean; msStyles: number };
        expect(lu.pileOk).toBe(true);
        expect(lu.tracesAttributs).toBe(1);
        expect(lu.refuseStyles).toBe(true);
        expect(lu.msStyles).toBeLessThan(400);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    60_000,
  );
});
