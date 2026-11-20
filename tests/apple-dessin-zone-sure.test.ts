import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';

/**
 * « env(safe-area-inset-top) » dans une page dessinée, comme le web avec « viewport-fit=cover » :
 * la page passe sous la barre d'état de l'iPhone, et env() vaut la vraie hauteur de la zone sûre.
 * Une page qui ne s'en sert pas reste dans la zone sûre.
 */
const SOURCE = [
  'utiliser style "./site.css"',
  '',
  'page "accueil" dessinee pour 1440 par 900 :',
  '    bloc avec style "affiche" :',
  '        titre "Bonjour"',
  '',
  'page "autre" dessinee pour 1440 par 900 :',
  '    titre "Autre"',
  '',
].join('\n');
const CSS = '.affiche{padding-top:calc(env(safe-area-inset-top) + 12px)}';
const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
const dessin = fichiers.get('Essai/Humalis/Dessin.swift')!;

describe('la zone sûre de l’iPhone dans une page dessinée', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('la page qui lit env(safe-area-inset-top) passe sous la barre d’état, sur iPhone seulement', () => {
    const page = fichiers.get('Essai/Pages/PageAccueil.swift')!;
    const [mac, ios] = page.split('#else');
    expect(ios).toContain('pleinEcran: true');
    expect(mac).not.toContain('pleinEcran');
  });
  it('une page qui ne s’en sert pas reste dans la zone sûre', () => {
    expect(fichiers.get('Essai/Pages/PageAutre.swift')!).not.toContain('pleinEcran');
  });
  it('env() devient une mesure lue à l’écran', () => {
    expect(dessin).toMatch(/"pa":\[12,0,0,0\],"pz":1|"pz":1/);
  });
  it('le moteur lit la hauteur de la zone sûre', () => {
    expect(DESSIN_SWIFT).toContain('zoneHautHumalis');
    expect(DESSIN_SWIFT).toContain('(zt ?? 0) * x.zoneHaut');
    // La barre d'état seule : pas la barre de navigation d'une page ouverte par-dessus une autre.
    expect(DESSIN_SWIFT).toContain('zoneHautEcranHumalis(g.safeAreaInsets.top)');
  });
});
