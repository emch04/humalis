/**
 * Numéro 52 : pendant le chargement ou en cas d'échec d'une « image », Android conserve toujours
 * sa « contentDescription » (et Role.Image) pour TalkBack, affiche un indicateur pendant le chargement
 * et une icône d'erreur (ainsi que le texte alternatif en page ordinaire) en cas d'échec.
 */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const CSS = `img { width: 140px; height: 100px; border-radius: 8px; }`;

const SOURCE_DESSINEE = `utiliser style "./e.css"

page "medias" en pleine fenetre dessinee pour 1280 par 800 :
    image "https://exemple.cd/absente.png" avec description "Photo du campus"
    image "https://exemple.cd/decor.png" avec decoratif
`;

const SOURCE_ORDINAIRE = `page "medias" :
    image "https://exemple.cd/absente.png" avec description "Photo du campus"
    image "https://exemple.cd/decor.png" avec decoratif
`;

function produire(source: string, avecCss = true) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetAndroid(application!, {
    nom: 'EssaiImageEtats',
    source: 'essai.humalis',
    ...(avecCss ? { fichiersStyle: new Map([['./e.css', CSS]]) } : {}),
  } as never);
  const tout = new Map([...fichiers].map(([c, t]) => [c, String(t)]));
  const lire = (nom: string) => [...tout].find(([c]) => c.endsWith(`/${nom}.kt`))?.[1] ?? '';
  return { tout, lire };
}

describe('Android : chargement, échec et TalkBack des images (numéro 52)', () => {
  it('distingue chargement et échec, conserve contentDescription pour TalkBack et dessine une icône d’erreur', () => {
    const { lire } = produire(SOURCE_DESSINEE, true);
    const interfaceKt = lire('Interface');
    const dessinKt = lire('Dessin');

    // État à 3 cas (en chargement / chargée / en échec)
    expect(interfaceKt).toContain('class EtatImageHumalis(');
    expect(interfaceKt).toContain('fun peindreImageEnEchecHumalis(');

    // Dans ImageHumalis : semantics conservée hors image chargée, indicateur de chargement, icône d'erreur et texte alt
    const fnImage = interfaceKt.slice(interfaceKt.indexOf('fun ImageHumalis('), interfaceKt.indexOf('class IconeDessin('));
    expect(fnImage).toContain('contentDescription = description');
    expect(fnImage).toContain('Role.Image');
    expect(fnImage).toContain('CircularProgressIndicator(');
    expect(fnImage).toContain('peindreImageEnEchecHumalis(');

    // Dans ImageDessinee : dessine aussi l'icône d'échec quand l'image n'a pas pu être lue et garde contentDescription
    const fnDessinee = dessinKt.slice(dessinKt.indexOf('fun ImageDessinee('), dessinKt.indexOf('fun Modifier.auClicDessin'));
    expect(fnDessinee).toContain('EtatImageHumalis');
    expect(fnDessinee).toContain('contentDescription = description');
    expect(fnDessinee).toContain('peindreImageEnEchecHumalis(');
  });

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile avec Compose (page dessinée et page ordinaire)', () => {
    expect(compilerCompose(produire(SOURCE_DESSINEE, true).tout)).toEqual([]);
    expect(compilerCompose(produire(SOURCE_ORDINAIRE, false).tout)).toEqual([]);
  }, 300_000);
});
