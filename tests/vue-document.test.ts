/**
 * « vue document modele avec description "Aperçu du courriel" » : un document écrit par le programme, montré dans un
 * cadre isolé : ni réseau, ni formulaire, ni accès à la page ; sans scripts, sauf « avec scripts ».
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { VUE_DOCUMENT_JS, POLITIQUE_DOCUMENT_ISOLE } from '../src/cibles/commun/vue-document.js';
import { programme, erreurs } from './analyse/aide.js';

const exemple = (options = 'avec description "Aperçu du courriel" et hauteur ecran') => programme(
  'page "lettre" :',
  '>variable modele = "<h1>Bonjour</h1><p>Votre commande est partie.</p>"',
  '>titre "Aperçu du courriel"',
  '>champ texte long "Modèle" avec valeur modele',
  '>quand l\'utilisateur arrete d\'ecrire dans "Modèle" :',
  '>>changer modele par champ "Modèle"',
  `>vue document modele ${options}`,
);
const options = { nom: 'lettre', source: 'lettre.humalis' };

describe('vue document : la phrase', () => {
  it('se lit comme un élément d\'écran, avec son contenu et ses options', () => {
    const corps = analyserSyntaxe(analyser(exemple('avec scripts et description "Aperçu" et nom "apercu"'))).pages[0].corps;
    const vue = corps.find((i) => i.type === 'Element' && i.element === 'vueDocument');
    expect(vue).toMatchObject({ element: 'vueDocument', contenu: { type: 'Reference', nom: 'modele' }, nom: 'apercu' });
    expect(erreurs(exemple())).toEqual([]);
    expect(erreurs(exemple('avec scripts et description "Aperçu"'))).toEqual([]);
  });

  it('demande une description, et un texte', () => {
    expect(erreurs(exemple('avec hauteur ecran')).join('\n')).toMatch(/décrivez l.aperçu/);
    expect(erreurs(programme('page "a" :', '>variable n = 3', '>titre "A"', '>vue document n avec description "D"')).join('\n')).toMatch(/le contenu d.une vue document est un texte/);
  });

  it('« vue » et « document » seuls restent des noms', () => {
    expect(erreurs(programme('page "a" :', '>variable document = "x"', '>variable vue = 2', '>titre "A"', '>texte document'))).toEqual([]);
  });

  it('« scripts » ne vaut que pour une vue document', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>texte "T" avec scripts')).length).toBeGreaterThan(0);
  });
});

describe('vue document : le web, le site statique et le bureau', () => {
  it('le web produit le cadre isolé, la page relais et sa politique à part', () => {
    const application = compiler(exemple('avec scripts et description "Aperçu du courriel"')).application!;
    const fichiers = genererProjetMoteur(application, options);
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('data-humalis-vue-document');
    expect(tout).toContain('activerVueDocument(');
    const relais = fichiers.get('public/humalis/apercu.html')!;
    expect(relais).toContain("evenement.source !== parent");
    // Le relais n'écrit jamais le document dans sa page : il le montre dans un cadre intérieur, qu'il garde, et
    // seulement quand il n'a aucune origine (revue 4.0.0, R400-Z7-1 et R400-Z7-2).
    expect(relais).not.toContain('document.write');
    expect(relais).toContain("self.origin !== 'null'");
    expect(relais).toContain("cadre.setAttribute('sandbox', 'allow-scripts')");
    expect(relais).toContain(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'`);
    const entetes = fichiers.get('public/_headers')!;
    expect(entetes).toMatch(/\/humalis\/apercu\.html\n {2}! Content-Security-Policy\n {2}Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'/);
    expect(entetes).toMatch(/\/humalis\/apercu\n {2}! Content-Security-Policy/);
    expect(entetes).toMatch(/connect-src 'none'; form-action 'none'.*frame-ancestors 'self'/);
  });

  it('sans « avec scripts », pas de page relais : un cadre sans aucun droit', () => {
    const application = compiler(exemple()).application!;
    const fichiers = genererProjetMoteur(application, options);
    expect(fichiers.has('public/humalis/apercu.html')).toBe(false);
    expect([...fichiers.values()].join('\n')).toContain('data-humalis-vue-document');
  });

  it('le site statique et le bureau aussi', () => {
    const application = compiler(exemple('avec scripts et description "Aperçu"')).application!;
    const statique = genererProjetStatique(application, options);
    expect(statique.get('humalis/apercu.html')).toContain('cadre.srcdoc = evenement.data');
    expect(statique.get('_headers')).toMatch(/\/humalis\/apercu\.html\n {2}! Content-Security-Policy/);
    expect([...statique.values()].join('\n')).toContain('activerVuesDocument()');
    const bureau = genererProjetDesktop(application, options);
    expect([...bureau.values()].join('\n')).toContain('humalis/apercu.html');
  });

  it('le cadre est rebâti à chaque document, sans droit d\'origine, et la politique précède tout le document', () => {
    // Un faux navigateur réduit à ce que l'outil emploie.
    const cadres: Record<string, unknown>[] = [];
    let observe: (() => void) | undefined;
    const conteneur = {
      attributs: { 'data-document': '<!doctype html><p>Un</p>', 'data-scripts': '', 'data-titre': 'Aperçu' } as Record<string, string>,
      getAttribute(nom: string) { return this.attributs[nom] ?? null; },
      hasAttribute(nom: string) { return nom in this.attributs; },
      setAttribute(nom: string, valeur: string) { this.attributs[nom] = valeur; },
      replaceChildren(cadre?: Record<string, unknown>) { if (cadre) cadres.push(cadre); },
    };
    const fenetre = {
      document: { createElement: () => ({ attributs: {} as Record<string, string>, setAttribute(n: string, v: string) { this.attributs[n] = v; }, addEventListener() {} }) },
      MutationObserver: class { constructor(f: () => void) { observe = f; } observe() {} disconnect() {} },
    };
    new Function('window', 'document', 'MutationObserver', `${VUE_DOCUMENT_JS}\nactiverVueDocument(window.conteneur);`)({ ...fenetre, conteneur }, fenetre.document, fenetre.MutationObserver);
    expect(cadres).toHaveLength(1);
    const premier = cadres[0] as { attributs: Record<string, string>; srcdoc?: string };
    expect(premier.attributs.sandbox).toBe('allow-scripts');
    expect(premier.attributs.sandbox).not.toContain('allow-same-origin');
    expect(premier.attributs.src).toBe('/humalis/apercu.html');
    conteneur.attributs['data-document'] = '<p>Deux</p>';
    observe!();
    expect(cadres).toHaveLength(2);
    // Sans scripts : un srcdoc, la politique en tête, et un cadre sans aucun droit.
    delete conteneur.attributs['data-scripts'];
    observe!();
    const sansScripts = cadres[2] as { attributs: Record<string, string>; srcdoc: string };
    expect(sansScripts.attributs.sandbox).toBe('');
    // Le cadre de garde : sa politique, puis le document dans un cadre intérieur sans aucun droit, la politique en tête.
    expect(sansScripts.srcdoc.startsWith('<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'')).toBe(true);
    expect(sansScripts.srcdoc).toContain('<iframe sandbox="" referrerpolicy="no-referrer" title="Aperçu" srcdoc="<meta http-equiv=&quot;Content-Security-Policy&quot; content=&quot;default-src \'none\'');
    expect(sansScripts.srcdoc).toContain('&lt;p&gt;Deux&lt;/p&gt;'.replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
    expect(sansScripts.srcdoc).not.toContain('script-src');
    // Un document ne sort pas de l'attribut qui le porte.
    conteneur.attributs['data-document'] = '"></iframe><script>alert(1)</script>&quot;';
    observe!();
    const hostile = (cadres[3] as { srcdoc: string }).srcdoc;
    expect(hostile).toContain('&quot;></iframe><script>alert(1)</script>&amp;quot;');
    expect(hostile.match(/<iframe /g)).toHaveLength(1);
  });

  it('la politique coupe le réseau, les formulaires et le changement d\'adresse de base', () => {
    for (const scripts of [false, true]) {
      const politique = POLITIQUE_DOCUMENT_ISOLE(scripts);
      expect(politique).toContain("default-src 'none'");
      expect(politique).toContain("connect-src 'none'");
      expect(politique).toContain("form-action 'none'");
      expect(politique).toContain("base-uri 'none'");
      expect(politique.includes("script-src 'unsafe-inline'")).toBe(scripts);
      expect(politique).not.toMatch(/https?:/);
    }
  });
});

describe('vue document : les applications', () => {
  it('Apple et Android montrent le document dans une vue web sans réseau ; Windows refuse', () => {
    const application = compiler(exemple('avec scripts et description "Aperçu"')).application!;
    const apple = genererProjetApple(application, options);
    expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const swift = [...apple.fichiers.values()].join('\n');
    expect(swift).toMatch(/VueDocumentHumalis\(contenu: [^,]+, description: "Aperçu", scripts: true\)/);
    expect(swift).toContain('allowsContentJavaScript');
    expect(swift).toContain('loadHTMLString');
    const android = genererProjetAndroid(application, options);
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const kotlin = [...android.fichiers.values()].join('\n');
    expect(kotlin).toMatch(/VueDocumentHumalis\(contenu = [^,]+, description = "Aperçu", scripts = true/);
    expect(kotlin).toContain('blockNetworkLoads = true');
    expect(kotlin).toContain('loadDataWithBaseURL(null');
    const windows = genererProjetWindows(application, options);
    expect(windows.diagnostics.some((d) => d.gravite === 'erreur' && /vue document/.test(d.message))).toBe(true);
  });
});
