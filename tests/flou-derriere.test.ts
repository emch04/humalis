/** « backdrop-filter: blur(…) » : le verre du système sur Apple, un vrai flou sur Android pour un élément posé dans l'écran, sinon un fond presque opaque. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const { application } = compiler('utiliser style "./p.css"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n    titre "Bonjour"\n    bloc avec style "barre" :\n        texte "Accueil"\n');
const tout = (generer: unknown, css: string) => [...((generer as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) })).fichiers.values()].map(String).join('\n').replaceAll('\\"', '"');
const BARRE = '.barre { position:fixed; bottom:0; background:rgba(255,255,255,.7); -webkit-backdrop-filter:blur(20px); backdrop-filter:saturate(180%) blur(20px); }';

describe('« backdrop-filter »', () => {
  it('iPhone, Mac et Android lisent le rayon', () => {
    for (const g of [genererProjetApple, genererProjetAndroid]) expect(tout(g, BARRE)).toContain('"bl":20');
  });
  it('« none » et un filtre sans flou l’enlèvent', () => {
    expect(tout(genererProjetApple, `${BARRE}\n.barre { backdrop-filter:none; }`)).not.toContain('"bl":');
    expect(tout(genererProjetApple, `${BARRE}\n.barre { backdrop-filter:saturate(2); }`)).not.toContain('"bl":');
  });
  it('Android n’enregistre la page que si un élément la floute', () => {
    expect(tout(genererProjetAndroid, BARRE)).toContain('const val floute = true');
    expect(tout(genererProjetAndroid, '.barre { color:red; }')).toContain('const val floute = false');
  });
  it('Windows lit aussi le rayon et la saturation', () => {
    const w = tout(genererProjetWindows, BARRE);
    expect(w).toContain('"bl":20');
    expect(w).toContain('"sa":1.8');
    expect(w).not.toMatch(/Windows ne floute pas/);
  });
  it('Android : un verre écrit dans la page est posé dessus, jamais perdu dans l’image qu’il floute', () => {
    const k = tout(genererProjetAndroid, BARRE);
    expect(k).toMatch(/val dansLaPage = derriere != null && !LocalAuDessusDeLaPage\.current && !s\.fx/);
    // Derrière un voisin (« z-index » plus grand) ou derrière le texte de sa propre boîte (« z-index: -1 »), il garde sa place, sans flou.
    expect(k).toMatch(/val leve = dansLaPage && .*plan >= 0 && derriere!!\.plans\.none \{ it > plan \}/);
    expect(k).toContain('if (leve) Modifier.verreDeLaPage(derriere!!) else Modifier');
    expect(k).toContain('decor(s, if (dansLaPage && !leve) null else derriere)');
    expect(k).toMatch(/drawLayer\(derriere\.image\)\s*for \(v in derriere\.verres\)/);
    expect(k).not.toContain('enCapture');
  });
  it('« @supports » : une propriété que le dessin lit compte, son contraire non', () => {
    expect(tout(genererProjetApple, `@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) { ${BARRE} }`)).toContain('"bl":20');
    expect(tout(genererProjetApple, `@supports not (backdrop-filter: blur(1px)) { .barre { opacity:.3; } }`)).not.toContain('"op":0.3');
  });
  describe('avec « mask-image », le flou s’efface comme la couleur : pas de ligne au bord d’une barre', () => {
    const FONDU = `${BARRE}\n.barre { mask-image:linear-gradient(#000 50%, transparent); }`;
    it('iPhone et Mac : le verre passe par le même dégradé', () => {
      const a = tout(genererProjetApple, FONDU);
      expect(a).toContain('"mk":');
      expect(a).toMatch(/if let mk = s\.mk \{ verre\.mask \{ Canvas/);
    });
    it('Android : la copie floutée aussi', () => {
      expect(tout(genererProjetAndroid, FONDU)).toMatch(/clipPath\(forme\) \{ drawLayer\(copie\) \}\s*drawRect\(voile, blendMode = BlendMode\.DstIn\)/);
    });
    it.skipIf(manqueCompose())('le Kotlin produit se compile', () => {
      const p = genererProjetAndroid(application!, { nom: 'Essai', source: 'a.humalis', identifiant: 'cd.essai', fichiersStyle: new Map([['./p.css', FONDU]]) } as never) as unknown as { fichiers: Map<string, unknown> };
      expect(compilerCompose(p.fichiers as never)).toEqual([]);
    }, 300_000);
  });
});
