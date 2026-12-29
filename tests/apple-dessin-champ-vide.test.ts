import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

const page = (css: string, ...lignes: string[]) => {
  const r = compiler(programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 1440 par 900 :', '>titre "A"', ...lignes));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', css]]) });
  return { code: String(fichiers.get('Essai/Pages/PageAccueil.swift')), dessin: String(fichiers.get('Essai/Humalis/Dessin.swift')), rapport: String(fichiers.get('DESSIN-SUR-APPLE.md') ?? '') };
};
const ligneDe = (code: string, texte: string) => { const l = code.split('\n'); const i = l.findIndex((x) => x.includes(texte)); return l.slice(Math.max(0, i - 4), i + 1).join('\n'); };

describe('Apple, page dessinée : ce qu’une saisie change autour d’elle', () => {
  it('« :has(textarea:placeholder-shown) » : le bouton d’envoi suit le champ vide', () => {
    const { code } = page('.carte:has(textarea:placeholder-shown) .envoi{display:none}', '>bloc avec style "carte" :', '>>champ texte long "Message" avec indice "Écris"', '>>bouton "Envoyer" avec style "envoi"', '>>quand l\'utilisateur clique sur "Envoyer" :', '>>>afficher champ "Message"');
    expect(ligneDe(code, '"Envoyer"')).toMatch(/champMessage\.isEmpty \? /);
  });
  it('« input:checked » : un texte voisin suit la case', () => {
    const { code } = page('.carte:has(input:checked) .suite{color:#ff0000}', '>bloc avec style "carte" :', '>>case a cocher "Accepter"', '>>texte "Suite" avec style "suite"');
    expect(ligneDe(code, '"Suite"')).toMatch(/champAccepter \? /);
  });
  it('cinq modes qui s’excluent et une sélection : tous suivis, sans avis', () => {
    const modes = ['a', 'b', 'c', 'd', 'e'];
    const { code, dessin, rapport } = page(modes.map((m, i) => `.m-${m}{width:${10 + i}px}`).join('') + '.choisi{color:#123456}', '>variable mode = "a"', '>variable pris = faux', `>bloc avec style "x" et style "choisi" si pris et ${modes.map((m) => `style "m-${m}" si mode est egal a "${m}"`).join(' et ')} :`, '>>texte "T"');
    const largeurs = [...code.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => new RegExp(`static let ${m[1]} = .*?"la":\\{"p":(\\d+)\\}`).exec(dessin)?.[1]).filter(Boolean);
    expect(new Set(largeurs)).toEqual(new Set(['10', '11', '12', '13', '14']));
    expect(rapport).not.toContain('plus de quatre conditions');
  });
  it('un montant « null » reste absent dans un composant, jamais zéro', () => {
    const r = compiler(programme('source "s" :', '>adresse "https://a.exemple"', '>donnee poste :', '>>nom : texte', '>>cout : nombre', '>route "postes" :', '>>lire une liste de poste', '', 'composant "Cout" :', '>parametre montant', '>si montant est rien :', '>>texte "Pas mesuré"', '>sinon :', '>>texte "{montant}"', '', 'composant "Rangee" :', '>parametre poste_lu', '>Cout avec montant poste_lu.cout', '', 'page "accueil" :', '>titre "A"', '>variable lignes = []', '>quand la page se charge :', '>>envoyer requete vers "postes" de la source "s" dans lignes', '>pour chaque p dans lignes :', '>>Rangee avec poste_lu p', '>Cout avec montant rien'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis' });
    const ligne = [...fichiers].find(([n]) => /ComposantRangee/.test(n))![1] as string;
    expect(ligne).not.toMatch(/montant: [^\n]*\["cout"\]\.enNombre\)/);
  });
});

/** SwiftUI lance la tâche d'un champ dès l'ouverture : l'événement partait sans que personne n'ait écrit, et vidait une sélection. */
it('Apple : « arrete d’ecrire » attend que la personne change la valeur', () => {
  const r = compiler(programme('page "accueil" :', '>titre "A"', '>variable choix = "a"', '>champ "Chercher"', '>quand l\'utilisateur arrete d\'ecrire dans "Chercher" :', '>>changer choix par ""'));
  const code = String(genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis' }).fichiers.get('Essai/Pages/PageAccueil.swift'));
  expect(code).toMatch(/@State private var pause1ChampChercher: String\? = nil/);
  expect(code).toMatch(/\.tacheHumalis\(id: champChercher\) \{ let ecrite = champChercher; if pause1ChampChercher == nil \|\| pause1ChampChercher == ecrite[^{]*\{ pause1ChampChercher = ecrite; return \}/);
});

describe('Apple, page dessinée : ce que le style écrit arrive dans l’application', () => {
  it('chaque valeur du style est relue : aucune n’est oubliée dans la liste des clés', () => {
    const { dessin } = page('.x{color:red}', '>texte "T" avec style "x"');
    const bloc = dessin.slice(dessin.indexOf('struct DonneesStyleHumalis'));
    const [valeurs, cles] = [bloc.slice(0, bloc.indexOf('enum CodingKeys')), bloc.slice(bloc.indexOf('enum CodingKeys'), bloc.indexOf('\n    }', bloc.indexOf('enum CodingKeys')))];
    const noms = [...valeurs.matchAll(/^ {4}var (.*)$/gm)].flatMap((m) => m[1]!.split(/,\s*(?=\w+\s*:)/).map((x) => /^\s*(\w+)/.exec(x)![1]!));
    expect(noms.length).toBeGreaterThan(60);
    expect(noms.filter((n) => !new RegExp(`\\b${n}\\b`).test(cles))).toEqual([]);
  });
  it('« repeat(auto-fill, minmax(min(100%, 300px), 1fr)) » garde ses 300 points', () => {
    expect(page('.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))}', '>bloc avec style "g" :', '>>texte "T"').dessin).toContain('"co":[{"af":300}]');
  });
  it('une liste se centre en hauteur ; une zone « field-sizing: content » suit son texte', () => {
    const { dessin } = page('textarea{field-sizing:content;max-height:200px}', '>champ texte long "Message"', '>liste deroulante "Choix" parmi ["a", "b"]');
    expect(dessin).toMatch(/"au":true/);
    expect(dessin).toMatch(/"cv":true/);
  });
});

/** Un calcul écrit en haut du programme se recopie dans chaque composant : tous partaient dans une vue à part, sans les styles de l'appelant. */
describe('Apple, page dessinée : un calcul du haut du programme', () => {
  const fichiersDe = (vue: string) => {
    const r = compiler(programme('utiliser style "./page.css"', 'variable compte = 0 avec partagee', 'calcul occupe = compte est superieur a 3', '', 'composant "PointVu" :', '>parametre teinte', vue, '', 'page "accueil" dessinee pour 1440 par 900 :', '>titre "A"', '>variable en_panne = vrai', '>bloc avec style "etat" et style "rouge" si en_panne :', '>>PointVu avec teinte "x"'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    return genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', '.point{width:9px;height:9px;background:currentColor}.etat .point{color:inherit}.rouge{color:#ff0000}']]) }).fichiers;
  };
  it('ne met pas à part un composant qui ne le lit pas : il garde la couleur de l’appelant', () => {
    const f = fichiersDe('>texte "" sans traduction avec style "point"');
    expect([...f.keys()].filter((n) => /ComposantPointvuDessin/.test(n))).toEqual([]);
    expect(String(f.get('Essai/Humalis/Dessin.swift'))).toMatch(/"fo":\[\{"c":\[1,0,0,1\]\}\]/);
  });
  it('un composant qui le lit garde sa vue à part', () => {
    expect([...fichiersDe('>texte "{occupe}" avec style "point"').keys()].some((n) => /ComposantPointvuDessin/.test(n))).toBe(true);
  });
});

describe('Apple, page dessinée : « largeur reglable »', () => {
  const lire = (declaration: string, ...blocs: string[]) => page('.rang{display:flex}.menu{width:280px;min-width:220px;max-width:440px}.suite{flex:1}', `>variable l = ${declaration}`, '>bloc avec style "rang" :', ...blocs).code;
  it('sur Mac, le bord se glisse du côté du voisin et la variable garde la largeur', () => {
    const code = lire('rien', '>>bloc avec style "menu" et largeur reglable dans l :', '>>>texte "A"', '>>bloc avec style "suite" :', '>>>texte "B"');
    expect(code).toMatch(/BoiteHumalis\([^\n]*\.deLargeurHumalis\(l\)\) \{/);
    expect(code).toMatch(/\.itemHumalis\([^\n]*\.deLargeurHumalis\(l\)\)/);
    expect(code).toMatch(/PoigneeLargeurHumalis\([^\n]*depart: nil, droite: true, nom: "Régler la largeur"\)/);
    // Une fois pour le Mac, une fois pour l'iPhone et l'iPad.
    expect(code.match(/PoigneeLargeurHumalis/g)).toHaveLength(2);
  });
  it('à droite, le bord est à gauche ; une largeur déclarée est celle où revient un double-clic', () => {
    const code = lire('300', '>>bloc avec style "suite" :', '>>>texte "B"', '>>bloc avec style "menu" et largeur reglable dans l :', '>>>texte "A"');
    expect(code).toMatch(/set: \{ l = \$0 \}\), depart: 300, droite: false/);
  });
  it('seul dans sa ligne, il n’a pas de bord', () => {
    expect(lire('rien', '>>bloc avec style "menu" et largeur reglable dans l :', '>>>texte "A"')).not.toContain('PoigneeLargeurHumalis');
  });
});

/** Un composant écrit à sa place garde ses paramètres pour lui : une condition qui les lit ne sort pas de son appel. */
it('Apple, page dessinée : le paramètre d’un composant ne se lit pas dans son voisin', () => {
  const r = compiler(programme('utiliser style "./page.css"', 'composant "MontantVu" :', '>parametre montant', '>si montant est superieur a 3 :', '>>texte "Cher" avec style "cher"', '>sinon :', '>>texte "Peu"', '', 'page "accueil" dessinee pour 1440 par 900 :', '>titre "A"', '>variable prix = 5', '>bloc avec style "lieu" :', '>>texte "Coût" avec style "nom"', '>>MontantVu avec montant prix', '>>texte "Fin" avec style "fin"'));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const refus: string[] = [];
  const { fichiers, diagnostics } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', '.lieu:has(.cher) .nom{color:red}.lieu > .nom:last-child{margin:0}.lieu > .cher + .fin{color:blue}.lieu > p:nth-of-type(2){color:green}']]) }) as { fichiers: Map<string, unknown>; diagnostics?: { gravite: string; message: string }[] };
  refus.push(...(diagnostics ?? []).filter((d) => d.gravite === 'erreur').map((d) => d.message));
  expect(refus).toEqual([]);
  const code = String(fichiers.get('Essai/Pages/PageAccueil.swift'));
  // « montant » n'est lu qu'après sa déclaration, dans l'appel.
  const avant = code.slice(code.indexOf('#if os(macOS)'), code.indexOf('let montant'));
  expect(avant).not.toMatch(/\bmontant\b/);
});

describe('Apple, page dessinée : la fenêtre et ses zones', () => {
  const { dessin } = page('.a{overflow-y:auto;height:100px}.b{overflow-y:auto;height:100px;scrollbar-width:none}', '>bloc avec style "a" :', '>>texte "T"', '>bloc avec style "b" :', '>>texte "U"');
  it('une zone qui défile montre sa barre, sauf « scrollbar-width: none »', () => {
    const zones = dessin.split('\n').filter((l) => l.includes('"sc":true'));
    expect(zones.filter((l) => l.includes('"sn":true')).length * 2).toBe(zones.length);
    expect(dessin).toContain('.scrollIndicators(s.sn == true ? .never : .automatic)');
  });
  it('la barre de titre s’ajoute à la page : « 1440 par 900 » donne 900 points dessous', () => {
    expect(dessin).toContain('.background(FenetreAuDessinHumalis(hauteur: hauteur))');
    expect(dessin).toContain('cadre.size.height = min(hauteur + barre, ecran.height)');
  });
});

/** Sur Mac, « fenetre » s'ouvrait dans une petite feuille du système : cadre gris, double bord, contenu coupé. */
describe('Apple, page dessinée : « fenetre » sur Mac', () => {
  const { code, dessin } = page('.humalis-fenetre{width:680px;margin-top:12vh;margin-bottom:auto}', '>bouton "Ouvrir"', '>quand l\'utilisateur clique sur "Ouvrir" :', '>>montrer "Recherche"', '>fenetre "Recherche" :', '>>champ "Chercher"');
  it('se pose par-dessus la page, à la taille et à la place de son CSS, jamais dans une feuille', () => {
    expect(code).toContain('FenetreDessineeHumalis(ouverte:');
    expect(dessin).not.toContain('.sheet(isPresented: $ouverte) { dialogue');
    expect(dessin).toContain('.overlayPreferenceValue(CleFenetresHumalis.self)');
    expect(dessin).toContain('.keyboardShortcut(.cancelAction)');
  });
  it('l’anneau du clavier suit les coins ; un clic n’en montre pas', () => {
    expect(code.split('#else')[0]).toContain('.buttonStyle(BoutonDessineHumalis())');
    expect(dessin).toContain('.focusEffectDisabled()');
    expect(dessin).toContain('clavier = la && NSApp.currentEvent?.type == .keyDown');
  });
});

it('Apple, page dessinée : une police déjà sur l’appareil s’emploie par son nom ; « -apple-system » reste celle du système', () => {
  const { dessin } = page('body{font-family:-apple-system}.petit{font-family:"Helvetica Neue",sans-serif;font-weight:700}.autre{font-family:"Inconnue","Avenir Next",sans-serif}.code{font-family:ui-monospace}', '>texte "A" avec style "petit"', '>texte "B" avec style "autre"', '>texte "C" avec style "code"', '>texte "D"');
  expect(dessin).toContain('"f":"Helvetica Neue"');
  expect(dessin).toContain('"f":"Avenir Next"');
  expect(dessin).toContain('"f":"monospace"');
  expect(dessin).not.toMatch(/"f":"(Inconnue|-apple-system)"/);
});

it('Apple, page dessinée : « ::backdrop » fait le voile d’une fenêtre, et l’aperçu donne le titre de la fenêtre du Mac', () => {
  const r = compiler(programme('utiliser style "./page.css"', '', 'page "reglages" en pleine fenetre dessinee pour 1440 par 900 :', '>apercu :', '>>titre "Réglages"', '>titre "A"', '>bouton "Ouvrir"', '>quand l\'utilisateur clique sur "Ouvrir" :', '>>montrer "Menu"', '>fenetre "Menu" avec style "leger" :', '>>texte "T"'));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', 'dialog.leger::backdrop{background:transparent}']]) });
  const code = String(fichiers.get('Essai/Pages/PageReglages.swift'));
  expect(code).toMatch(/titre: "Réglages"\)/);
  expect(code).toMatch(/styles: \[[^\n]*"voile": /);
});

/* Vu sur un iPhone (iOS 27) : une petite application dessinée s'ouvrait toute noire. Un « GeometryReader » posé par-dessus la
   navigation, pour les messages, faisait dépendre la page d'elle-même : elle recevait une taille nulle. */
it('Apple, page dessinée : la pile des messages mesure l’écran après la mise en page, jamais par un « GeometryReader »', () => {
  const { dessin } = page('.m{color:#111}', '>texte "A" avec style "m"');
  const i = dessin.indexOf('struct PileMessagesDessineeHumalis: View {');
  const pile = dessin.slice(i, dessin.indexOf('\n}\n', i));
  expect(i).toBeGreaterThan(0);
  expect(pile.split('\n').filter((l) => !l.trim().startsWith('///')).join('\n')).not.toContain('GeometryReader');
  expect(pile).toContain('Color.clear.onGeometryChange(for: CGSize.self) { $0.size } action: { ecran = $0 }');
});
