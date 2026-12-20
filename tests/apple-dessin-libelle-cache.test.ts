import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 82 : sur le site, le libellé d'un champ obligatoire est écrit dans un <span>, premier enfant du <label>
 * (« <label class="humalis-champ"><span>Adresse e-mail<span class="humalis-obligatoire"> *</span></span><input></label> »).
 * Une page cache ce libellé, l'indice suffisant à l'œil : « .humalis-champ > span:first-child » en masquage accessible,
 * ou « display: none ». Le dessin iPhone n'avait pas ce <span> : la règle tombait sur l'étoile, le libellé restait affiché.
 */
const page = (...css: string[]) => {
  const source = programme('utiliser style "./page.css"', 'utiliser style "./ios.css" sur ios', '', 'page "accueil" dessinee pour 390 par 800 :', '>titre "Porte"',
    '>bloc avec style "connexion" :', '>>champ email "Adresse e-mail" avec obligatoire et indice "Adresse e-mail"', '>>champ "Code" avec indice "Code"');
  const c = compiler(source);
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', css[0] ?? ''], ['./ios.css', css[1] ?? '']]) });
  return String(fichiers.get('Essai/Pages/PageAccueil.swift'));
};
const LIBELLE = 'Text(verbatim: "Adresse e-mail")';

describe('le libellé d’un champ dessiné se cache comme sur le site', () => {
  it('sans règle, le libellé est dessiné', () => {
    expect(page()).toContain(LIBELLE);
  });

  it('en masquage accessible : plus dessiné, toujours lu par VoiceOver : il devient le nom de la saisie', () => {
    const swift = page('.connexion .humalis-champ > span:first-child { position:absolute; width:1px; height:1px; overflow:hidden; opacity:0; white-space:nowrap; }');
    expect(swift).not.toContain(LIBELLE);
    expect(swift).toMatch(/SaisieDessineeHumalis\([^\n]*nom: "Adresse e-mail"/);
    // Le champ sans « obligatoire » n'a pas de <span> sur le site : la règle ne le touche pas.
    expect(swift).toContain('Text(verbatim: "Code")');
  });

  it('« display: none » dans une feuille chargée sur iOS seulement', () => {
    const swift = page('', '.connexion .humalis-champ > span:first-child { display:none; }');
    // Sur Mac, la feuille ne s'applique pas : le libellé reste ; sur iPhone et iPad, il est retiré.
    const [mac, ios] = swift.split('#else');
    expect(mac).toContain(LIBELLE);
    expect(ios!.split('#endif')[0]).not.toContain(LIBELLE);
    expect(ios).toMatch(/SaisieDessineeHumalis\([^\n]*nom: "Adresse e-mail"/);
  });

  it('un ::before posé sur le <label> est dessiné dans sa boîte (avant : rien, sans un mot)', () => {
    const swift = page('.connexion .humalis-champ { position: relative; } .connexion .humalis-champ::before { content: ""; position: absolute; left: 12px; top: 14px; width: 20px; height: 20px; background: #ff0000; }');
    const ios = swift.split('#else')[1] ?? swift;
    // Dans la boîte du <label>, avant le libellé : l'élément ::before, comme pour tout autre élément.
    const bloc = ios.slice(ios.lastIndexOf('BoiteHumalis(', ios.indexOf(LIBELLE)), ios.indexOf(LIBELLE));
    expect(bloc).toMatch(/BoiteHumalis\((varianteHumalis\()?StylesDessines\.s\d+[^{]*\{ EmptyView\(\) \}/);
  });

  it('le style du <span> s’applique au libellé, pas seulement à l’étoile', () => {
    const avec = page('.connexion .humalis-champ > span:first-child { font-size: 30px; }');
    const sans = page();
    // Le style du texte du libellé change (taille 30), sans toucher à la boîte du <label>.
    const style = (swift: string) => /Text\(verbatim: "Adresse e-mail"\)[^\n]*?StyleTexteHumalis\(([^)]+)\)/.exec(swift)?.[1];
    expect(style(avec)).toBeDefined();
    expect(style(avec)).not.toBe(style(sans));
  });
});
