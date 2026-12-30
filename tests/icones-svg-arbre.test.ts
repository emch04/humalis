import { describe, expect, it } from 'vitest';
import { lireChemin, lireIconesSvg } from '../src/icones-svg.js';

/**
 * Défauts 84 et 85 : un SVG est lu comme un navigateur le lit. Un groupe transmet sa couleur, son trait et sa place ;
 * le <style> du SVG compte (plus fort que les attributs, moins que « style="" ») ; un dégradé radial, un flou et des
 * tirets sont gardés ; les @keyframes deviennent une animation jouée dans l'application, et « réduire les animations »
 * a sa propre lecture. Ce qui n'est pas dessiné est nommé.
 */
const icone = (interieur: string, entete = 'viewBox="0 0 100 100"') => lireIconesSvg(`<svg><symbol id="i" ${entete}>${interieur}</symbol></svg>`)[0]!;

const POULS = `<style>
.lumiere{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:150 2000;stroke-dashoffset:150;animation:course 3.2s linear infinite}
.halo{stroke:#FFFFFF;stroke-width:18;opacity:.75;filter:url(#flou)}
.coeur{stroke:#FFFFFF;stroke-width:5.5}
.eclat{fill:url(#eclat);transform-origin:558px 454px;transform:scale(.2);opacity:0;animation:eclat 3.2s linear infinite}
@keyframes course{from{stroke-dashoffset:150}to{stroke-dashoffset:-1056}}
@keyframes eclat{0%,35.9%{opacity:0;transform:scale(.2)}39.4%{opacity:1;transform:scale(1.25)}48.4%,100%{opacity:0;transform:scale(.4)}}
@media (prefers-reduced-motion:reduce){.lumiere,.eclat{animation:none;opacity:0}}
</style>
<defs><filter id="flou" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
<radialGradient id="eclat"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs>
<path fill="none" stroke="none" class="lumiere halo" d="M270 575 L470 575 L558 454 L864 575"/>
<path fill="none" stroke="none" class="lumiere coeur" d="M270 575 L470 575 L558 454 L864 575"/>
<circle opacity="0" class="eclat" cx="558" cy="454" r="64"/>`;

describe('un SVG lu comme un navigateur', () => {
  it('84 : un groupe transmet sa couleur, son trait, son opacité et sa place', () => {
    const i = icone('<g fill="#fff" stroke="#E1262D" stroke-width="4" opacity=".5" transform="translate(-30 -22)"><circle cx="40" cy="42" r="10"/><g fill-opacity=".5"><rect x="30" y="22" width="10" height="10"/></g></g>');
    expect(i.traces[0]!.remplissage?.couleur).toEqual([1, 1, 1, 1]);
    expect(i.traces[0]!.trait?.epaisseur).toBe(4);
    expect(i.traces[0]!.trait?.couleur?.map((v) => Math.round(v * 255))).toEqual([225, 38, 45, 255]);
    expect(i.traces[0]!.op).toBeCloseTo(0.5);
    // Le cercle de centre (40, 42) est déplacé de (-30, -22) : il commence à (0, 20).
    expect(i.traces[0]!.valeurs.slice(0, 2)).toEqual([0, 20]);
    expect(i.traces[1]!.remplissage?.opacite).toBeCloseTo(0.5);
    expect(i.traces[1]!.valeurs.slice(0, 2)).toEqual([0, 0]);
  });

  it('le <style> passe avant les attributs, « style="" » avant le <style>, #id avant .classe', () => {
    const i = icone('<style>.a{fill:#ff0000;stroke:#00ff00} #b{fill:#0000ff} path{stroke-width:3}</style><path class="a" fill="#000" d="M0 0L1 1"/><path id="b" class="a" d="M0 0L1 1"/><path class="a" style="fill:#ffffff" d="M0 0L1 1"/>');
    expect(i.traces.map((t) => t.remplissage?.couleur)).toEqual([[1, 0, 0, 1], [0, 0, 1, 1], [1, 1, 1, 1]]);
    expect(i.traces[0]!.trait).toMatchObject({ epaisseur: 3, couleur: [0, 1, 0, 1] });
  });

  it('85 : le pouls, ses tirets, son flou, son dégradé radial et son cadrage', () => {
    const i = icone(POULS, 'viewBox="0 0 864 1152" preserveAspectRatio="xMidYMax slice"');
    expect(i.cadrage).toBe('couvre');
    expect(i.alignement).toEqual([0.5, 1]);
    const [halo, coeur, eclat] = i.traces;
    // « fill: none » et « stroke: #FFFFFF » du <style> l'emportent sur les attributs « fill="none" stroke="none" ».
    expect(halo!.remplissage).toBeUndefined();
    expect(halo!.trait).toMatchObject({ epaisseur: 18, couleur: [1, 1, 1, 1], tirets: [150, 2000], decalage: 150, bout: 'round', jointure: 'round' });
    expect(halo!.op).toBeCloseTo(0.75);
    expect(halo!.flou).toBe(5);
    expect(coeur!.trait?.epaisseur).toBe(5.5);
    expect(coeur!.flou).toBeUndefined();
    expect(eclat!.remplissage?.radial).toMatchObject({ cx: 0.5, cy: 0.5, r: 0.5 });
    expect(eclat!.remplissage?.radial?.arrets).toHaveLength(3);
    expect(eclat!.op).toBe(0);
  });

  it('85 : les @keyframes deviennent une animation, et « réduire les animations » sa propre lecture', () => {
    const i = icone(POULS, 'viewBox="0 0 864 1152" preserveAspectRatio="xMidYMax slice"');
    const [halo, , eclat] = i.traces;
    expect(halo!.anim).toMatchObject({ duree: 3.2, boucles: 0 });
    expect(halo!.anim!.images.map((m) => [m.p, m.decalage])).toEqual([[0, 150], [1, -1056]]);
    expect(eclat!.anim!.origine).toEqual([558, 454]);
    // 0 % et 35,9 % : deux images de la même valeur ; l'éclat grandit jusqu'à 39,4 %.
    expect(eclat!.anim!.images.map((m) => m.p)).toEqual([0, 0.359, 0.394, 0.484, 1]);
    expect(eclat!.anim!.images[2]).toMatchObject({ opacite: 1, echelle: [1.25, 1.25] });
    expect(eclat!.echelle).toEqual([0.2, 0.2]);
    // Lecture « réduire les animations » : plus d'animation, et l'opacité tombe à 0.
    expect(i.reduit).toBeDefined();
    expect(i.reduit!.every((t) => t.anim === undefined)).toBe(true);
    expect(i.reduit![0]!.op).toBe(0);
  });

  it('dit ce qu’il ne dessine pas', () => {
    const i = icone('<text x="1" y="2">Bonjour</text><image href="a.png"/><path d="M0 0L1 1" filter="url(#ombre)"/><filter id="ombre"><feDropShadow dx="1"/></filter>');
    expect(i.nonLus).toEqual(expect.arrayContaining(['<text>', '<image>', 'filtre « ombre »']));
  });
});

it('un tour entier reste un tour : « rotate(360deg) » fait tourner un rond de chargement', () => {
  const tours = (images: string) => icone(`<style>.r{animation:t 1s linear infinite}@keyframes t{${images}}</style><path class="r" d="M0 0L1 1"/>`).traces[0]!.anim!.images.map((i) => i.rotation);
  expect(tours('from{transform:rotate(0deg)}to{transform:rotate(360deg)}')).toEqual([undefined, 360]);
  expect(tours('to{transform:translate(2px,0) rotate(-1turn) scale(2)}')).toEqual([-360]);
  expect(tours('to{transform:rotate(90deg)}')).toEqual([90]);
});

describe('ce qu’une icône emprunte au reste du fichier', () => {
  const lues = (defs: string, interieur: string) => lireIconesSvg(`<svg>${defs}<symbol id="i" viewBox="0 0 100 100">${interieur}</symbol><symbol id="seule" viewBox="0 0 10 10"><path d="M0 0L1 1"/></symbol></svg>`);
  const icone = (defs: string, interieur: string) => lues(defs, interieur)[0]!;
  it('<use> recopie la forme à sa place, avec la couleur donnée là où elle sert', () => {
    const i = icone('<defs><rect id="b" width="10" height="20"/></defs>', '<use href="#b" x="5" y="7" fill="#fff"/><use xlink:href="#b" transform="scale(2)"/>');
    expect(i.traces.map((t) => t.valeurs.slice(0, 2))).toEqual([[5, 7], [0, 0]]);
    expect(i.traces[0]!.remplissage?.couleur).toEqual([1, 1, 1, 1]);
    expect(i.traces[1]!.valeurs).toContain(40);
    expect(i.nonLus).toBeUndefined();
  });
  it('une copie d’elle-même, ou des copies de copies par milliers, ne font pas gonfler le dessin', () => {
    expect(icone('<defs><g id="a"><path d="M0 0L1 1"/><use href="#a"/></g></defs>', '<use href="#a"/>').traces.length).toBeLessThan(3);
    const etages = Array.from({ length: 12 }, (_, k) => `<g id="e${k + 1}">${`<use href="#e${k}"/>`.repeat(10)}</g>`).join('');
    const debut = Date.now(), i = icone(`<defs><path id="e0" d="M0 0L1 1"/>${etages}</defs>`, '<use href="#e12"/>');
    expect(i.traces.length).toBeLessThan(6000);
    expect(Date.now() - debut).toBeLessThan(5000);
  });
  it('« clip-path » et un « mask » blanc coupent le tracé ; un masque en dégradé est nommé', () => {
    const defs = '<defs><clipPath id="c"><circle cx="50" cy="50" r="30"/></clipPath><mask id="m"><rect width="50" height="100" fill="white"/></mask><mask id="gris"><rect width="50" height="100" fill="#777"/></mask></defs>';
    expect(icone(defs, '<g clip-path="url(#c)"><rect width="100" height="100" mask="url(#m)"/></g>').traces[0]!.coupes?.map((c) => c.valeurs.slice(0, 2))).toEqual([[20, 50], [0, 0]]);
    expect(icone(defs, '<rect width="100" height="100" mask="url(#gris)"/>').nonLus).toEqual(['mask']);
  });
  it('le site reçoit les dégradés, les découpes et le <style> que l’icône nomme, et eux seuls', () => {
    const [i, seule] = lues('<style>.t{animation:t 1s}@keyframes t{to{opacity:0}}</style><defs><linearGradient id="g" href="#h"/><linearGradient id="h"><stop offset="0" stop-color="red"/></linearGradient><filter id="libre"/></defs>', '<rect class="t" fill="url(#g)" width="9" height="9"/>');
    expect(i!.svg).toMatch(/^<style>\.t\{.*<\/style><defs><linearGradient id="g" href="#h"><\/linearGradient><linearGradient id="h"><stop/s);
    expect(i!.svg).not.toContain('libre');
    expect(seule!.svg).toBe('<path d="M0 0L1 1"/>');
  });
  it('un tracé piégé se lit quand même, et un dessin sans fond se refuse en français', () => {
    // Un nombre après « Z » se relisait sans fin ; un arc coupé arrêtait la commande.
    expect(lireChemin('M0 0L5 5Z5 6 7')).toEqual({ commandes: 'MLZ', valeurs: [0, 0, 5, 5] });
    expect(lireChemin('5 6M1 1').commandes).toBe('M');
    expect(() => lireChemin('M0 0a1 1 0')).not.toThrow();
    expect(() => lireIconesSvg(`<svg><symbol id="a" viewBox="0 0 9 9">${'<g>'.repeat(20_000)}</symbol></svg>`)).toThrow(/plus de 200 groupes l'un dans l'autre/);
  });
});
