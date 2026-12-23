/** « colonne avec nom "…" et aide "…" et largeur reglable dans l : » : l'aide du bloc est lue sur son bord, après son nom. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { construireWeb, ecrireStatique, playwright, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

const CSS = `.rang { display:flex; height:200px; }
.liste { width:300px; min-width:200px; }
.suite { flex:1; }`;
const source = (options: string, dessinee = false) => `${dessinee ? 'utiliser style "./e.css"\n\n' : ''}page "accueil"${dessinee ? ' en pleine fenetre dessinee pour 1000 par 600' : ' a l\'adresse "/"'} :
    variable l = 300
    variable geste = "Glisse"
    titre "Accueil"
    ligne avec style "rang" :
        colonne avec style "liste" et ${options} :
            texte "Les conversations"
        colonne avec style "suite" :
            texte "La conversation"
    bouton "Autre geste"
    quand l'utilisateur clique sur "Autre geste" :
        changer geste par "Tire"
`;
const AVEC = 'nom "Largeur de la liste" et aide "{geste} pour agrandir" et largeur reglable dans l';
const erreurs = (s: string) => compiler(s).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
function projet(generer: unknown, dessinee: boolean, options = AVEC): Map<string, unknown> {
  const { application } = compiler(source(options, dessinee));
  expect(erreurs(source(options, dessinee))).toEqual([]);
  return (generer as (...x: unknown[]) => { fichiers: Map<string, unknown> })(dessinee ? application! : { ...application!, css: [CSS] }, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers;
}
const page = (f: Map<string, unknown>) => String([...f].find(([c]) => /PageAccueil\.(swift|kt|cs)$/.test(c))![1]).replace(/\s+/g, ' ');
const tout = (f: Map<string, unknown>) => [...f.values()].filter((c) => typeof c === 'string').join('\n');

describe('la phrase', () => {
  it('va avec « largeur reglable », dans tous les ordres', () => {
    for (const o of [AVEC, 'largeur reglable dans l et aide "Glisse"', 'aide "Glisse" et largeur reglable dans l']) expect(erreurs(source(o)), o).toEqual([]);
  });
  it('sans « largeur reglable », elle est refusée', () => {
    for (const g of ['bloc', 'ligne', 'colonne', 'section']) expect(erreurs(`page "accueil" a l'adresse "/" :\n    titre "A"\n    ${g} avec aide "Glisse" :\n        texte "x"\n`).join(), g).toContain('« aide » va avec « largeur reglable »');
  });
  it('sans son texte, le message le demande', () => {
    expect(erreurs(source('aide et largeur reglable dans l')).join()).toContain("il manque le texte de l'aide, entre guillemets");
  });
  it('une valeur inconnue est dite', () => {
    expect(erreurs(source('aide "Vers {autre}" et largeur reglable dans l')).join()).toMatch(/« autre » n'est pas déclarée/);
  });
  it('« aide » reste un nom libre : variable, paramètre d’un composant', () => {
    expect(erreurs('composant "Bord" :\n    parametre aide\n    texte aide\n\npage "accueil" a l\'adresse "/" :\n    variable aide = "x"\n    titre "A"\n    texte aide\n    Bord avec aide "Glisse"\n')).toEqual([]);
  });
});

describe('les applications', () => {
  it('Mac et iPhone : le conseil de VoiceOver', () => {
    for (const dessinee of [true, false]) {
      const f = projet(genererProjetApple, dessinee);
      expect(page(f)).toMatch(/(PoigneeLargeur|BlocReglable)Humalis\([^{]*(\{[^}]*\}[^{]*)*aide: "\\\(geste\) pour agrandir"/);
      expect(tout(f)).toContain('.accessibilityHint(Text(verbatim: aide ?? ""))');
    }
  });
  it('Windows : le texte d’aide du Narrateur', () => {
    for (const dessinee of [true, false]) {
      const f = projet(genererProjetWindows, dessinee);
      expect(page(f)).toMatch(/aide: \(\) => \(?V\.T\(geste\.Lire\(\)\) \+ " pour agrandir"/);
      expect(tout(f)).toContain('protected override string GetHelpTextCore() => bord.aide?.Invoke() ?? base.GetHelpTextCore();');
    }
  });
  it('Android : après le nom, que TalkBack lit d’une traite', () => {
    const f = projet(genererProjetAndroid, false);
    expect(page(f)).toMatch(/BlocReglableHumalis\(.*aide = "\$\{texte\(geste\)\} pour agrandir"/);
    expect(tout(f)).toContain('BordHumalis(reglage, if (aide == null) nom else "$nom, $aide"');
  });
  it('sans aide, la page produite ne change pas', () => {
    for (const g of [genererProjetApple, genererProjetWindows, genererProjetAndroid]) expect(page(projet(g, false, 'largeur reglable dans l'))).not.toMatch(/aide( =|:)/);
  });
});

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('dans un navigateur, cible %s', (cible) => {
  let site: Site, nav: any;
  beforeAll(async () => {
    const dossier = cible === 'web' ? await construireWeb('largeur-aide', projetWeb(source(AVEC))) : ecrireStatique('largeur-aide-statique', siteStatique(source(AVEC)));
    site = await servir(dossier, { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });
  it('le lecteur d’écran reçoit le nom, puis l’aide, qui suit sa valeur ; rien de plus ne se voit', async () => {
    const p = await (await nav.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
    await p.goto(site.url);
    await p.getByRole('separator', { name: 'Largeur de la liste' }).waitFor();
    const cdp = await p.context().newCDPSession(p);
    const lue = async () => (await cdp.send('Accessibility.getFullAXTree')).nodes.filter((n: any) => n.role?.value === 'splitter' || n.role?.value === 'separator').map((n: any) => [n.name?.value, n.description?.value]);
    expect(await lue()).toEqual([['Largeur de la liste', 'Glisse pour agrandir']]);
    expect(await p.getByText('pour agrandir').isVisible().catch(() => false)).toBe(false);
    await p.getByRole('button', { name: 'Autre geste' }).click();
    await expect.poll(lue).toEqual([['Largeur de la liste', 'Tire pour agrandir']]);
  });
});
