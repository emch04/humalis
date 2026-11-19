import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { programme, erreurs, avertissements } from './analyse/aide.js';

const p = (...lignes: string[]) => programme('page "abonnement" :', '>titre "Se connecter"', ...lignes);
const corps = (source: string) => analyserSyntaxe(analyser(source)).pages[0].corps;
const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

/** Le programme de la proposition validée (plan du 19 novembre 2026, lot 1). */
export const ABONNEMENT = p(
  '>vue web "https://exemple.fr/connexion" avec description "Page de connexion du service" et hauteur ecran et nom "service"',
  '>quand la vue web "service" change d\'adresse :',
  '>>afficher "Page : {adresse}"',
);

describe('vue web — le parser', () => {
  it('lit l’adresse, la description, la hauteur et le nom', () => {
    const [, vue] = corps(ABONNEMENT) as any[];
    expect(vue.type).toBe('Element');
    expect(vue.element).toBe('vueWeb');
    expect(vue.contenu.parties[0].valeur).toBe('https://exemple.fr/connexion');
    expect(vue.nom).toBe('service');
    expect(vue.styles.map((s: any) => `${s.propriete} ${s.valeur}`)).toEqual(['description Page de connexion du service', 'hauteur ecran']);
  });
  it('lit l’événement « change d’adresse »', () => {
    const [, , evenement] = corps(ABONNEMENT) as any[];
    expect(evenement.type).toBe('Evenement');
    expect(evenement.genre).toBe('adresseVueWeb');
    expect(evenement.cible).toBe('service');
    expect(evenement.corps).toHaveLength(1);
  });
  it('accepte une adresse lue dans une variable', () => {
    const [, , vue] = corps(p('>variable chapitre = "https://exemple.fr/lecture"', '>vue web chapitre avec description "Lecture en ligne"')) as any[];
    expect(vue.element).toBe('vueWeb');
    expect(vue.contenu.type).toBe('Reference');
  });
  it('« vue » et « web » restent des noms ailleurs', () => {
    expect(erreurs(p('>variable vue = 3', '>variable web = 2', '>texte "{vue} {web}"'))).toEqual([]);
  });
});

describe('vue web — l’analyse', () => {
  it('le programme de la proposition passe sans erreur ni avertissement', () => {
    expect(erreurs(ABONNEMENT)).toEqual([]);
    expect(avertissements(ABONNEMENT)).toEqual([]);
  });
  it('la description est obligatoire', () => {
    expect(erreurs(p('>vue web "https://exemple.org"'))).toEqual([
      '3 : décrivez la vue web pour les personnes qui ne la voient pas : « vue web "https://…" avec description "Page de connexion du service" ».',
    ]);
  });
  it('refuse une adresse écrite en dur qui ne commence pas par https://', () => {
    expect(erreurs(p('>vue web "http://exemple.org" avec description "Site de lecture"'))).toEqual([
      '3 : une vue web n’ouvre que des adresses sûres, qui commencent par https:// (ici, « http://exemple.org ») : écrivez « https://… ».',
    ]);
    expect(erreurs(p('>vue web "exemple.org" avec description "Site de lecture"'))[0]).toContain('commencent par https://');
  });
  it('l’adresse lue dans une variable est un texte', () => {
    expect(erreurs(p('>variable chapitre = "https://exemple.fr/lecture"', '>vue web chapitre avec description "Lecture en ligne"'))).toEqual([]);
    expect(erreurs(p('>variable chapitre = 3', '>vue web chapitre avec description "Lecture en ligne"'))).toEqual([
      '4 : l’adresse d’une vue web est un texte (ici, un nombre) : vue web "https://…" ou vue web chapitre.',
    ]);
  });
  it('« adresse » se lit dans l’événement, et seulement là', () => {
    expect(erreurs(p('>vue web "https://a.cd" avec description "A" et nom "service"', '>texte "{adresse}"'))[0]).toContain('« adresse » n\'est pas déclarée');
  });
  it('l’événement vise une vue web de la page', () => {
    expect(erreurs(p('>vue web "https://a.cd" avec description "A" et nom "service"', '>quand la vue web "autre" change d\'adresse :', '>>afficher "{adresse}"'))).toEqual([
      '4 : aucune vue web ne s’appelle « autre » dans cette page. Donnez-lui ce nom : vue web "https://…" avec description "…" et nom "autre".',
    ]);
  });
  it('« hauteur ecran » et « description » se règlent sur une vue web', () => {
    expect(erreurs(p('>vue web "https://a.cd" avec description "A" et hauteur ecran'))).toEqual([]);
  });
});

describe('vue web — la représentation intermédiaire', () => {
  it('un élément d’écran, et un événement qui vise son identifiant', () => {
    const application = compile(ABONNEMENT);
    const ecran = application.ecrans[0];
    const vue = ecran.vue.find((n) => n.type === 'widget' && n.genre === 'vueWeb') as any;
    expect(vue).toBeDefined();
    expect(vue.id).toBe('service');
    expect(vue.reglages.description).toBe('Page de connexion du service');
    expect(vue.options).toEqual([{ nom: 'hauteur', valeur: 'ecran' }]);
    const gestionnaire = ecran.gestionnaires.find((g) => g.declencheur === 'adresseVueWeb');
    expect(gestionnaire?.cibles).toEqual(['service']);
  });
});

// ─── Les cibles ────────────────────────────────────────────────────────────

import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { verifierVueWebPourLaCible } from '../src/cibles/commun/vue-web.js';

const fichier = (fichiers: Map<string, string>, fin: string) => [...fichiers.entries()].find(([n]) => n.endsWith(fin))?.[1] ?? '';
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
const VARIABLE = p('>variable chapitre = "https://exemple.org"', '>vue web chapitre avec description "Site de lecture"');

describe('vue web — le web (React)', () => {
  const code = tout(genererProjetWeb(compile(ABONNEMENT), { nom: 'e', adresse: 'https://x.cd', source: 'e.humalis' }));
  it('un cadre sans droits superflus, nommé par sa description, et le lien « Ouvrir le site »', () => {
    expect(code).toContain('<iframe src="https://exemple.fr/connexion" title="Page de connexion du service" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" referrerPolicy="strict-origin-when-cross-origin" loading="lazy"');
    expect(code).toContain('href="https://exemple.fr/connexion" target="_blank" rel="noopener noreferrer">Ouvrir le site</a>');
    expect(code).toContain('humalis-vue-web humalis-hauteur-ecran');
    expect(code).toContain('.humalis-vue-web-cadre {');
  });
  it('une adresse en variable n’ouvre que du https://', () => {
    const variable = tout(genererProjetWeb(compile(VARIABLE), { nom: 'e', adresse: 'https://x.cd', source: 'e.humalis' }));
    expect(variable).toMatch(/<iframe src=\{\(\(a\) => \(\/\^https:\\\/\\\/\/i\.test\(a\) \? a : 'about:blank'\)\)\(String\(chapitre \?\? ''\)\.trim\(\)\)\}/);
  });
  it('la politique de contenu permet le cadre (frame-src https:)', () => {
    const fichiers = genererProjetWeb(compile(ABONNEMENT), { nom: 'e', adresse: 'https://x.cd', source: 'e.humalis' });
    const entetes = fichier(fichiers, '_headers');
    if (entetes) expect(entetes).toContain('frame-src https:');
  });
  it('l’événement « change d’adresse » : un avertissement sur les cibles web, pas une erreur', () => {
    for (const cible of ['web', 'statique', 'desktop'] as const) {
      const diagnostics = verifierVueWebPourLaCible(compile(ABONNEMENT), cible);
      expect(diagnostics).toEqual([{ gravite: 'avertissement', ligne: 4, message: '« quand la vue web … change d\'adresse » n\'existe pas sur la cible ' + cible + ' : un navigateur ne laisse pas lire l\'adresse d\'un autre site affiché dans un cadre. La vue web s\'affiche, l\'événement n\'arrive jamais.' }]);
    }
    expect(verifierVueWebPourLaCible(compile(ABONNEMENT), 'apple')).toEqual([]);
    expect(verifierVueWebPourLaCible(compile(ABONNEMENT), 'android')).toEqual([]);
    expect(verifierVueWebPourLaCible(compile(p('>vue web "https://a.cd" avec description "A"')), 'web')).toEqual([]);
  });
});

describe('vue web — le site statique et le moteur', () => {
  it('le statique écrit le cadre dans le HTML de départ', () => {
    const fichiers = genererProjetStatique(compile(ABONNEMENT), { nom: 'e', source: 'e.humalis' });
    const html = tout(fichiers);
    expect(html).toMatch(/<iframe[^>]*src="https:\/\/exemple\.fr\/connexion"/);
    expect(html).toMatch(/<iframe[^>]*sandbox="allow-scripts allow-same-origin allow-forms allow-popups"/);
    expect(html).toMatch(/<iframe[^>]*referrerpolicy="strict-origin-when-cross-origin"/);
    expect(html).toMatch(/rel="noopener noreferrer">\s*Ouvrir le site\s*<\/a>/);
    // Les droits du cadre sont posés avant son adresse, aussi quand le script le redessine.
    expect(html).toMatch(/creer\('iframe', \{ sandbox: [^}]*src: 'https:/);
    const entetes = fichier(fichiers, '_headers');
    if (entetes) expect(entetes).toContain('frame-src https:');
  });
  it('le moteur aussi', () => {
    const code = tout(genererProjetMoteur(compile(ABONNEMENT), { nom: 'e', source: 'e.humalis' }));
    expect(code).toContain('iframe');
    expect(code).toContain('allow-scripts allow-same-origin allow-forms allow-popups');
    expect(code).toContain('Ouvrir le site');
  });
});

describe('vue web — l’application de bureau (Electron)', () => {
  it('le cadre est permis par la politique de contenu, seulement quand une page en a un', () => {
    const avec = tout(genererProjetDesktop(compile(ABONNEMENT), { nom: 'e', source: 'e.humalis' }));
    expect(avec).toContain('"frame-src https:"');
    expect(avec).toContain('Ouvrir le site');
    const sans = tout(genererProjetDesktop(compile(p('>texte "a"')), { nom: 'e', source: 'e.humalis' }));
    expect(sans).not.toContain('frame-src');
  });
});

describe('vue web — Apple (SwiftUI)', () => {
  const { fichiers, diagnostics } = genererProjetApple(compile(ABONNEMENT), { nom: 'essai', source: 'essai.humalis' });
  const page = fichier(fichiers, 'PageAbonnement.swift');
  const vueWeb = fichier(fichiers, 'Humalis/VueWeb.swift');
  it('compile sans erreur', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('la page pose la vue web et reçoit les adresses visitées', () => {
    expect(page).toContain('VueWebHumalis(adresse: "https://exemple.fr/connexion", description: "Page de connexion du service", quandAdresseChange: { adresse in quandAdresseChangeService(adresse) })');
    expect(page).toMatch(/private func quandAdresseChangeService\(_ adresse: String\)/);
    expect(page).toContain('.containerRelativeFrame(.vertical)');
  });
  it('WKWebView, le magasin par défaut, le délégué de navigation, iOS et macOS', () => {
    expect(vueWeb).toContain('import WebKit');
    expect(vueWeb).toContain('configuration.websiteDataStore = .default()');
    expect(vueWeb).toContain('WKNavigationDelegate');
    expect(vueWeb).toContain('func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!)');
    expect(vueWeb).toContain('struct CadreWebHumalis: UIViewRepresentable');
    expect(vueWeb).toContain('struct CadreWebHumalis: NSViewRepresentable');
    expect(vueWeb).toContain('#if os(iOS)');
    expect(vueWeb).not.toMatch(/WKUserScript|evaluateJavaScript|addUserScript|WKScriptMessageHandler/);
    expect(vueWeb).toContain('url.scheme?.lowercased() == "https"');
  });
  it('le fichier n’est recopié que si une page s’en sert', () => {
    const sans = genererProjetApple(compile(p('>texte "a"')), { nom: 'essai', source: 'essai.humalis' }).fichiers;
    expect([...sans.keys()].some((k) => k.endsWith('VueWeb.swift'))).toBe(false);
  });
});

describe('vue web — Android (Compose)', () => {
  const { fichiers, diagnostics } = genererProjetAndroid(compile(ABONNEMENT), { nom: 'essai', source: 'essai.humalis' });
  const code = tout(fichiers);
  it('compile sans erreur', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('AndroidView et WebView, les cookies gardés, le WebViewClient pour l’événement', () => {
    expect(code).toContain('AndroidView(');
    expect(code).toContain('WebView(');
    expect(code).toContain('CookieManager.getInstance().setAcceptCookie(true)');
    expect(code).toContain('WebViewClient()');
    expect(code).toContain('javaScriptEnabled = true');
    expect(code).not.toMatch(/addJavascriptInterface|evaluateJavascript/);
    expect(code).toMatch(/VueWebHumalis\(adresse = "https:\/\/exemple\.fr\/connexion", description = "Page de connexion du service"/);
    expect(code).toMatch(/quandAdresseChange = \{ nouvelleAdresse -> portee\.launch \{ quandAdresseChangeService\(nouvelleAdresse\) \} \}/);
    expect(code).toMatch(/suspend fun quandAdresseChangeService\(adresse: Any\?\)/);
  });
  it('la permission Internet est demandée', () => {
    expect(fichier(fichiers, 'AndroidManifest.xml')).toContain('android.permission.INTERNET');
  });
});

describe('vue web — Windows', () => {
  it('s’arrête avec un message clair qui donne la ligne', () => {
    const { diagnostics } = genererProjetWindows(compile(ABONNEMENT), { nom: 'essai', source: 'essai.humalis' });
    const erreursWindows = diagnostics.filter((d) => d.gravite === 'erreur');
    expect(erreursWindows).toContainEqual({ gravite: 'erreur', ligne: 3, message: '« vue web » n\'existe pas encore sur la cible Windows : compilez avec une autre cible, ou retirez cette ligne.' });
    expect(erreursWindows).toContainEqual({ gravite: 'erreur', ligne: 4, message: '« quand la vue web … change d\'adresse » n\'existe pas encore sur la cible Windows : compilez avec une autre cible, ou retirez cette ligne.' });
  });
});
