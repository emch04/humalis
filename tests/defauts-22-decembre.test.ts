import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { familleDeLaPolice } from '../src/medias/police.js';
import { mediasLocaux } from '../src/ri/medias.js';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

/** Des défauts trouvés en refaisant une vraie application de bureau : chacun a son exemple, écrit comme il a été trouvé. */
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never;
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
};
const lire = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, v]) => String(v)).join('\n');
const page = (...lignes: string[]) => programme('page "accueil" :', '>titre "A"', ...lignes);
const apple = (source: string, plus: object = {}) => genererProjetApple(application(source), { ...(options as object), ...plus } as never).fichiers;
const windows = (source: string, plus: object = {}) => genererProjetWindows(application(source), { ...(options as object), ...plus } as never);
const kotlin = (source: string) => lire(genererProjetAndroid(application(source), options).fichiers, /PageAccueil\.kt$/);
const web = (source: string) => lire(genererProjetMoteur(application(source), options), /couches\/accueil\.js$/);
const SWIFTC = process.platform === 'darwin' && spawnSync('swiftc', ['--version']).status === 0;

describe('une condition entre parenthèses', () => {
  const calcul = (valeur: string) => web(page('>variable actif = faux', '>variable n = 6', `>calcul ok = ${valeur}`, '>si ok est vrai :', '>>texte "oui"')).match(/const ok = calcul\(\(\) => (.*)\);/)?.[1]?.replace(/\.v\b/g, '');
  it('peut commencer par une valeur vrai ou faux, dans un calcul comme après « si »', () => {
    const evaluer = (valeur: string, actif: boolean, n: number) => new Function('actif', 'n', `return ${calcul(valeur)}`)(actif, n);
    for (const [actif, n, attendu] of [[true, 32, true], [false, 32, false], [false, 6, true], [true, 7, false]] as const) {
      expect(evaluer('(actif et n est egal a 32) ou n est egal a 6', actif, n)).toBe(attendu);
      expect(evaluer('(n est egal a 32 et actif) ou n est egal a 6', actif, n)).toBe(attendu);
    }
    expect(evaluer('(non actif ou actif) et n est egal a 6', true, 6)).toBe(true);
    expect(erreurs(page('>variable actif = faux', '>variable n = 6', '>si (actif ou n est egal a 6) et (actif ou n est egal a 7) :', '>>texte "oui"'))).toEqual([]);
  });
  it('une fonction, un choix et un calcul entre parenthèses gardent leur sens', () => {
    const code = web(page('>variable l = [1, 2]', '>variable n = 6', '>calcul double = (n + 1) * 2', '>texte "{double}"', '>calcul total = cumuler l avec (x et y donne x + y) depuis 0', '>calcul mot = ("a" si n est egal a 1 sinon "b")', '>texte "{total} {mot}"'));
    expect(code).toContain('calcul(() => (n.v + 1) * 2)');
    expect(code).toContain('(x, y) => x + y');
    expect(code).toMatch(/\(n\.v === 1\) \? 'a' : 'b'/);
  });
  it('« desactive si a ou b est egal a 0 » : « ou » continue la condition, « et » ouvre l’option suivante', () => {
    const code = web(page('>variable bloque = faux', '>variable reste = 1', '>bouton "Fin" avec desactive si bloque ou reste est egal a 0 et fond vert'));
    expect(code).toContain("attribut(r[0], 'disabled', () => (bloque.v || reste.v === 0));");
    expect(web(page('>variable bloque = faux', '>variable reste = 1', '>texte "x" avec style "a" si bloque ou reste est egal a 0'))).toContain('bloque.v || reste.v === 0');
  });
});

describe('une image ou une icône choisie par « si … sinon … »', () => {
  const IMAGE = page('>variable clair = vrai', '>image ("./dessins/a.svg" si clair sinon "./dessins/b.svg") avec description "Un dessin"');
  it('les deux fichiers sont recopiés, et chaque cible montre le bon', () => {
    expect(mediasLocaux(application(IMAGE)).map((m) => m.chemin)).toEqual(['./dessins/a.svg', './dessins/b.svg']);
    expect(web(IMAGE)).toContain('src="/images/dessins/a.svg"');
    expect(lire(apple(IMAGE), /PageAccueil\.swift$/)).toMatch(/if clair \{\s+ImageHumalis\(source: \.locale\("[^"]*a\.svg"\)[\s\S]*else \{\s+ImageHumalis\(source: \.locale\("[^"]*b\.svg"\)/);
    expect(lire(windows(IMAGE).fichiers, /PageAccueil\.cs$/)).toMatch(/UI\.Si\([\s\S]*"dessins\/a\.svg"[\s\S]*"dessins\/b\.svg"/);
    expect(kotlin(IMAGE)).toMatch(/if \(vrai\(clair\)\) \{[\s\S]*a\.svg[\s\S]*\} else \{[\s\S]*b\.svg/);
  });
  it('une image lue dans une variable reste une seule image', () => {
    expect(web(page('>variable photo = "https://a.org/x.png"', '>variable grande = vrai', '>image (photo si grande sinon "https://a.org/y.png") avec description "x"')).match(/attribut\(r\[\d\], 'src'/g)).toHaveLength(1);
  });
  const DESSINS = '<svg><symbol id="loupiote" viewBox="0 0 24 24"><path d="M1 2h3"/></symbol><symbol id="oeilbarre" viewBox="0 0 24 24"><path d="M1 2h3"/></symbol></svg>';
  it('Apple : l’icône suit son choix, dans une page ordinaire et dessinée, qu’elle vienne du système ou du projet', () => {
    const bouton = '>bouton icone ("pause" si visible sinon "lecture") avec nom "Lecture"';
    for (const tete of ['page "accueil" :', 'page "accueil" dessinee pour 1280 par 820 :']) {
      const source = programme(tete, '>variable visible = faux', '>titre "A"', bouton);
      expect(lire(apple(source), /PageAccueil\.swift$/)).toContain('Image(systemName: (visible ? "pause" : "play"))');
      const dessinee = `utiliser icones "./i.svg"\n${source.replace('"pause"', '"oeilbarre"').replace('"lecture"', '"loupiote"')}`;
      const r = compilerProjet('/projet/a.humalis', (chemin) => (chemin.endsWith('i.svg') ? DESSINS : undefined), dessinee);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      const code = lire(genererProjetApple(r.application as never, options).fichiers, /PageAccueil\.swift$/);
      expect(code).toContain('IconeDessineeHumalis(nom: (visible ? "oeilbarre" : "loupiote"))');
    }
  });
});

describe('Apple : page dessinée', () => {
  it('un bouton « desactive si … » ne se clique pas', () => {
    const code = lire(apple(programme('page "accueil" dessinee pour 1280 par 820 :', '>variable bloque = vrai', '>titre "A"', '>bouton "Fin" avec desactive si bloque')), /PageAccueil\.swift$/);
    expect(code).toContain('.disabled(bloque)');
  });
  it('« defilement interne depuis le bas » : la zone suit sa fin, et coupe ce qui en sort', () => {
    const fichiers = apple(programme('page "accueil" dessinee pour 1280 par 820 :', '>variable l = [1, 2]', '>titre "A"', '>bloc avec defilement interne depuis le bas :', '>>pour chaque n dans l :', '>>>texte "{n}"', '>bloc avec defilement interne :', '>>texte "b"'));
    const code = lire(fichiers, /PageAccueil\.swift$/), dessin = lire(fichiers, /Dessin\.swift$/);
    const boites = [...code.matchAll(/BoiteHumalis\(([^{]*?)(, depuisLeBas: true)?\) \{\n\s+(?:ForEach|BoiteHumalis)/g)];
    expect(boites.filter((b) => b[2])).not.toHaveLength(0);
    // Le style de la zone porte « défile » (sc), avec la règle du site.
    const style = /StylesDessines\.(s\d+)/.exec(boites.find((b) => b[2])![1]!)![1];
    expect(dessin).toMatch(new RegExp(`static let ${style} = .*"sc":true`));
    expect(dessin).not.toContain('scrollClipDisabled');
  });
});

describe('Apple : le Swift produit se construit', () => {
  it('une fonction écrite sur place qui lit un calcul : la capture devant la signature', () => {
    const code = lire(apple(page('>variable nombres = [1, 2, 3]', '>variable base = 1', '>calcul seuil = base + 1', '>calcul grands = filtrer nombres avec (n donne n est superieur a seuil)', '>calcul plus = transformer nombres avec (n donne n + seuil)', '>texte "{nombre de grands} {nombre de plus}"')), /PageAccueil\.swift$/);
    expect(code).toContain('{ [seuil = seuil] (n: Double) -> Bool in ');
    expect(code).not.toMatch(/\] in \(/);
  });
  it.skipIf(!SWIFTC)('… et Swift l’accepte (exécuté)', () => {
    const code = lire(apple(page('>variable nombres = [1, 2, 3]', '>variable base = 1', '>calcul seuil = base + 1', '>calcul grands = filtrer nombres avec (n donne n est superieur a seuil)', '>texte "{nombre de grands}"')), /PageAccueil\.swift$/);
    const calculs = [...code.matchAll(/private var (seuil|grands): .*/g)].map((m) => m[0].replace('private ', '')).join('\n  ');
    const d = mkdtempSync(join(tmpdir(), 'humalis-capture-'));
    writeFileSync(join(d, 'main.swift'), `struct P {\n  var nombres: [Double] = [1, 2, 3]\n  var base: Double = 1\n  ${calculs}\n}\nprint(P().grands)\n`);
    const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr).toBe(0);
    expect(spawnSync(join(d, 'p'), { encoding: 'utf8' }).stdout).toBe('[3.0]\n');
    rmSync(d, { recursive: true, force: true });
  }, 300_000);
  it('« changer x par x » ne s’écrit pas : Swift refuse d’affecter une variable à elle-même', () => {
    const code = lire(apple(page('>variable x = 1', '>texte "{x}"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>changer x par x', '>>changer x par x + 1')), /PageAccueil\.swift$/);
    expect(code).not.toMatch(/\bx = x$/m);
    expect(code).toContain('x = (x + 1)');
  });
  it('la barre des menus du Mac et le fichier dans Applications prennent le nom du bloc « site : » ; le module garde celui du projet', () => {
    const projet = (source: string) => lire(apple(source), /project\.pbxproj$/);
    const nomme = projet(`site :\n    nom "Atelier d'été"\n${page()}`);
    expect(nomme).toContain('PRODUCT_NAME = "Atelier d\'été";');
    for (const l of ['EXECUTABLE_NAME = "$(TARGET_NAME)";', 'PRODUCT_MODULE_NAME = "$(TARGET_NAME)";', 'WRAPPER_NAME = "$(TARGET_NAME).app";', '"WRAPPER_NAME[sdk=macosx*]" = "Atelier d\'été.app";']) expect(nomme).toContain(l);
    // Le script qui publie cherche l'application sous ce nom.
    expect(lire(apple(`site :\n    nom "Atelier d'été"\n${page()}`), /publier\.sh$/)).toContain('Products/Applications/Atelier d\'été.app"');
    expect(projet(page())).toContain('PRODUCT_NAME = "$(TARGET_NAME)";');
  });
});

describe('« en json de » garde les noms de l’API', () => {
  const SOURCE = programme('source "acces" :', '>adresse "https://a.exemple.org"', '>donnee ouverture :', '>>refreshToken : texte', '>>le : texte depuis "createdAt"', '>route "entrer" :', '>>creer ouverture', '>route "liste" :', '>>lire une liste de ouverture', '',
    'page "accueil" :', '>titre "A"', '>variable reponse = rien', '>variable liste = []', '>variable ecrit = ""', '>texte ecrit', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :',
    '>>envoyer requete vers "entrer" de la source "acces" avec email = "x" dans reponse', '>>changer ecrit par en json de reponse', '>>envoyer requete vers "liste" de la source "acces" dans liste', '>>changer ecrit par en json de liste', '>>changer ecrit par en json de [1, 2]');
  it('chaque cible rend à une réponse les noms que son API lui donne', () => {
    expect(web(SOURCE)).toContain('enJsonHumalis(nomsDeLApi("acces", reponse.v))');
    expect(web(SOURCE)).toContain('enJsonHumalis(nomsDeLApi("acces", liste.v))');
    expect(web(SOURCE)).toContain('enJsonHumalis([1, 2])');
    expect(lire(apple(SOURCE), /PageAccueil\.swift$/)).toContain('enJsonHumalis(Sources.acces.noms.deLApi(ValeurHumalis(reponse)))');
    expect(kotlin(SOURCE)).toContain('enJsonHumalis(Sources.acces.noms.deLApi(reponse))');
    expect(lire(windows(SOURCE).fichiers, /PageAccueil\.cs$/)).toContain('V.EcrireJson(Sources.Acces.Noms!.DeLApi(reponse.Lire()))');
  });
  it('sur le web, les noms relus sont ceux de l’API (exécuté)', () => {
    const js = lire(genererProjetMoteur(application(SOURCE), options), /humalis\/serveur\.js$/);
    const noms = /nomsDeSource|creerNoms|const noms\w* = [\s\S]*?\n\};?\n/.exec(js);
    expect(noms).not.toBeNull();
    expect(js).toContain('export const nomsDeLApi = (source, valeur) => SOURCES[source].noms.envoyes({ valeur }).valeur;');
    expect(js).toMatch(/"refreshToken",\s*"refreshtoken"/);
  });
});

describe('Windows', () => {
  it('le projet se construit dans un dépôt Git depuis un Mac : chemins en « / », sources et dépôt non recopiés', () => {
    const { fichiers } = windows(page('>texte "x"'));
    const csproj = lire(fichiers, /\.csproj$/);
    expect(csproj).toContain('<EnableSourceLink>false</EnableSourceLink>');
    expect(csproj).toContain('<EmbedUntrackedSources>false</EmbedUntrackedSources>');
  });
  /** Une police qui n'a que sa table des noms : de quoi lire sa famille. */
  const police = (noms: [genre: number, nom: string][]) => {
    const textes = noms.map(([, n]) => [...n].flatMap((c) => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 255]));
    const u16 = (n: number) => [n >> 8, n & 255], u32 = (n: number) => [...u16(n >>> 16), ...u16(n & 0xffff)];
    let place = 0;
    const entrees = noms.flatMap(([genre], i) => { const e = [...u16(3), ...u16(1), ...u16(0x409), ...u16(genre), ...u16(textes[i]!.length), ...u16(place)]; place += textes[i]!.length; return e; });
    const table = [...u16(0), ...u16(noms.length), ...u16(6 + entrees.length), ...entrees, ...textes.flat()];
    return Uint8Array.from([...u32(0x00010000), ...u16(1), ...u16(0), ...u16(0), ...u16(0), 0x6e, 0x61, 0x6d, 0x65, ...u32(0), ...u32(28), ...u32(table.length), ...table]);
  };
  it('le nom d’une police se lit dans son fichier', () => {
    expect(familleDeLaPolice(police([[1, 'Dessin Medium'], [16, 'Dessin']]))).toBe('Dessin');
    expect(familleDeLaPolice(police([[1, 'Dessin']]))).toBe('Dessin');
    expect(familleDeLaPolice(Uint8Array.from([0x77, 0x4f, 0x46, 0x32]))).toBeUndefined();
    expect(familleDeLaPolice(police([[1, 'Dessin']]).slice(0, 40))).toBeUndefined();
  });
  it('la police du thème est livrée, chargée par son vrai nom, et suit le CSS', () => {
    const source = programme('theme :', '>police texte "Ma Police" depuis "./f/dessin.ttf"', '>police titres "Georgia"', 'style :', '>.doux { font-family: "Ma Police", serif; }', ...page('>texte "x" avec style "doux"').split('\n'));
    const { fichiers } = windows(source, { polices: new Map([['./f/dessin.ttf', Buffer.from(police([[1, 'Dessin']])).toString('base64')]]) });
    expect([...fichiers.keys()]).toContain('Ressources/polices/dessin.ttf');
    const app = lire(fichiers, /App\.cs$/);
    expect(app).toContain('Polices.Texte = new System.Windows.Media.FontFamily(new Uri("pack://application:,,,/"), "./Ressources/polices/#Dessin, Segoe UI");');
    expect(app).toContain('Polices.Titres = new System.Windows.Media.FontFamily("Georgia, Segoe UI");');
    expect(app).toContain('fenetre.FontFamily = Polices.Texte;');
    expect(lire(fichiers, /Styles\.cs$/)).toContain('"./Ressources/polices/#Dessin"');
    expect(lire(fichiers, /\.csproj$/)).toContain('<Resource Include="Ressources');
  });
  it('une police que Windows ne lit pas : un avertissement, jamais le silence', () => {
    const source = programme('theme :', '>police texte "Ma Police" depuis "./dessin.woff2"', ...page().split('\n'));
    const r = windows(source, { polices: new Map([['./dessin.woff2', Buffer.from('wOF2').toString('base64')]]) });
    expect(r.diagnostics.map((d) => d.message).join()).toContain("la police « ./dessin.woff2 » n'est pas chargée sur Windows");
  });
});

describe('un raccourci avec « \\ », un signe ou une touche de fonction', () => {
  const avec = (touches: string) => page(`>bouton "Volet" avec raccourci "${touches}"`, '>quand l\'utilisateur clique sur "Volet" :', '>>afficher "a"');
  const correspond = (source: string) => {
    const outils = lire(genererProjetMoteur(application(source), options), /humalis\/outils\.js$/);
    const [touches, fonction] = [/const TOUCHES = \{[\s\S]*?\n\};/.exec(outils)![0], /function correspond\([\s\S]*?\n\}/.exec(outils)![0]];
    return new Function(`${touches}\n${fonction}\nreturn correspond;`)() as (e: object, t: string) => boolean;
  };
  const touche = (key: string, code: string, plus: object = {}) => ({ key, code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...plus });
  it('l’antislash s’écrit deux fois, et la touche qui est à sa place le remplace', () => {
    expect(erreurs(avec('controle+\\\\'))).toEqual([]);
    const vrai = correspond(avec('controle+\\\\'));
    expect(vrai(touche('\\', 'Backslash', { metaKey: true }), 'controle+\\')).toBe(true);
    expect(vrai(touche('*', 'Backslash', { ctrlKey: true }), 'controle+\\')).toBe(true);
    expect(vrai(touche('\\', 'Digit8', { ctrlKey: true, altKey: true }), 'controle+\\')).toBe(false);
    expect(vrai(touche('*', 'Backslash'), '\\')).toBe(false);
    expect(vrai(touche('k', 'KeyK', { ctrlKey: true }), 'controle+\\')).toBe(false);
    // Le remplissage automatique d'un champ envoie une frappe sans nom de touche : aucun raccourci, aucune erreur.
    expect(vrai({ type: 'keydown' } as never, 'controle+k')).toBe(false);
  });
  it('Apple écrit chaque touche du guide', () => {
    const vue = (t: string) => /\.keyboardShortcut\(.*\)/.exec(lire(apple(avec(t)), /PageAccueil\.swift$/))?.[0];
    expect(vue('controle+\\\\')).toBe('.keyboardShortcut(KeyEquivalent(Character("\\\\")), modifiers: [.command])');
    expect(vue('f1')).toBe('.keyboardShortcut(KeyEquivalent(Character("\\u{F704}")), modifiers: [])');
    expect(vue('f12')).toContain('\\u{F70F}');
    expect(vue('controle+moins')).toBe('.keyboardShortcut("-", modifiers: [.command])');
    expect(vue('debut')).toContain('.home');
  });
  it('Android et Windows lisent les signes, les touches de fonction, le début et la fin', () => {
    const android = lire(genererProjetAndroid(application(avec('controle+\\\\')), options).fichiers, /\.kt$/);
    expect(android).toContain('correspond(evenement, "controle+\\\\")');
    expect(android).toContain('"/", "?", "\\\\" -> touche');
    expect(android).toContain('KEYCODE_F1 + it - 1');
    const cs = lire(windows(avec('controle+\\\\')).fichiers, /\.cs$/);
    expect(cs).toContain('case "controle+\\\\":');
    expect(cs).toContain('\'\\\\\' => "\\\\"');
    expect(cs).toContain('Key.Home => "debut", Key.End => "fin"');
  });
});

describe('la fenêtre sous Windows', () => {
  const source = (entete: string) => programme(`page "accueil" ${entete}:`, '>titre "A"');
  it('« en pleine fenetre » enlève la marge, la largeur limitée et « Revenir »', () => {
    expect(lire(windows(source('en pleine fenetre ')).fichiers, /PageAccueil\.cs$/)).toContain('public override bool PleineFenetre => true;');
    expect(lire(windows(source('')).fichiers, /PageAccueil\.cs$/)).not.toContain('PleineFenetre');
  });
  it('« dessinee pour » donne la taille de la fenêtre qui s’ouvre', () => {
    expect(lire(windows(source('dessinee pour 1280 par 820 ')).fichiers, /App\.cs$/)).toContain('Configuration.TaillePage = new System.Windows.Size(1280, 820);');
    expect(lire(windows(source('')).fichiers, /App\.cs$/)).not.toContain('Configuration.TaillePage =');
  });
});

describe('les types d’une variable partagée et d’un paramètre', () => {
  it('une variable partagée peut contenir un type déclaré, ou une donnée d’une source', () => {
    expect(erreurs(programme('type replique :', '>texte : texte', 'variable fil (liste de repliques) = [] avec partagee', 'page "a" :', '>titre "A"', '>pour chaque r dans fil :', '>>texte r.texte'))).toEqual([]);
    expect(erreurs(programme('source "s" :', '>adresse "https://exemple.org"', '>donnee replique :', '>>contenu : texte', '>route "r" :', '>>lire une liste de replique', 'variable fil (liste de repliques) = [] avec partagee', 'page "a" :', '>titre "A"', '>quand la page se charge :', '>>envoyer requete vers "r" de la source "s" dans fil', '>pour chaque r dans fil :', '>>texte r.contenu'))).toEqual([]);
  });
  it('un type qui porte le nom d’une unité l’emporte sur elle', () => {
    const source = programme('type tour :', '>qui : texte', 'fonction compter avec l (liste de tours) rend nombre :', '>rendre nombre de l', 'page "a" :', '>titre "A"', '>variable t (liste de tours) = []', '>texte "{compter(t)}"');
    expect(erreurs(source)).toEqual([]);
    expect(lire(apple(source), /\.swift$/)).toMatch(/func compter\(\s*l: \[/);
    expect(erreurs(programme('fonction angle avec g (tours) rend nombre :', '>rendre 1', 'page "a" :', '>titre "A"'))).toEqual([]);
  });
});

it('un champ de texte long d’une page dessinée va à la ligne', () => {
  expect(lire(apple(programme('page "accueil" dessinee pour 900 par 700 :', '>titre "A"', '>champ texte long "Message"')), /\.swift$/)).not.toContain('.truncationMode(.tail)');
});

describe('une page dessinée « en pleine fenetre », sur Mac', () => {
  const source = (entete: string) => programme('style :', '>.large { display: none; }', '>@media (min-width: 1100px) { .large { display: block; } }', `page "accueil" ${entete}:`, '>titre "A"', '>texte "Large" avec style "large"');
  it('garde sa taille, suit « @media » et montre son titre', () => {
    const swift = lire(apple(source('en pleine fenetre dessinee pour 1280 par 820 ')), /\.swift$/);
    expect(swift).toMatch(/PageDessineeHumalis\(largeur: 1280, hauteur: 820, titre: /);
    expect(swift).toContain('.defaultSize(width: 1280, height: 820)');
    expect(swift.match(/static let debuts: \[CGFloat\] = \[0, 1100\]/g)).toHaveLength(2);
  });
  it('la page qui défile s’arrête au bord de la barre de titre', () => {
    const swift = lire(apple(source('en pleine fenetre dessinee pour 1280 par 820 ')), /\.swift$/);
    const page = swift.slice(swift.indexOf('private var aSaTaille'), swift.indexOf('private var aLEchelle'));
    expect(page).toMatch(/\.frame\(width: g\.size\.width, height: g\.size\.height\)\s+\.clipped\(\)/);
  });
  it('seule, « dessinee pour » suit toujours l’échelle de la fenêtre', () => {
    const swift = lire(apple(source('dessinee pour 1280 par 820 ')), /\.swift$/);
    expect(swift).not.toMatch(/PageDessineeHumalis\(largeur: 1280, hauteur: 820, titre: /);
    expect(swift).toContain('.defaultSize(width: 1049, height: 672)');
    expect(swift).toContain('static let debuts: [CGFloat] = [0]\n');
  });
});

describe('une page dessinée suit l’état de ses éléments, sur Apple', () => {
  const css = ['style :', '>.b:disabled { background: #999999; }', '>.b[aria-pressed="true"] { background: #222222; }', '>.ligne:hover .geste { opacity: 1; }', '>.geste { opacity: 0; }', '>@media (hover: hover) { .b:hover { color: #d02060; } }', '>.s:focus { border: 3px solid #d02060; }'];
  const vue = (...lignes: string[]) => lire(apple(programme(...css, 'page "accueil" dessinee pour 900 par 700 :', '>variable n = 0', '>titre "A"', ...lignes)), /PageAccueil\.swift$/);
  it('un bouton bloqué l’est vraiment, et prend son style « :disabled »', () => {
    const swift = vue('>bouton "B" avec style "b" et desactive si n est egal a 0', '>quand l\'utilisateur clique sur "B" :', '>>afficher "a"');
    expect(swift).toMatch(/\.disabled\(\(?n == 0/);
    expect(swift).toMatch(/BoiteHumalis\(.*\(n == 0\)? \? .*StylesDessines/);
    expect(swift).toContain('.buttonStyle(BoutonDessineHumalis())');
  });
  it('« avec enfonce si … » est lu par VoiceOver, et vu', () => {
    const swift = vue('>bouton "B" avec style "b" et enfonce si n est egal a 1');
    expect(swift).toMatch(/\.accessibilityAddTraits\(\(?n == 1\)? \? \.isSelected : \[\]\)/);
    expect(swift).toMatch(/BoiteHumalis\(.*\(n == 1\)? \? .*StylesDessines/);
  });
  it('un survol change ce que contient la ligne survolée, et elle seule', () => {
    const swift = vue('>pour chaque r dans ["a", "b"] :', '>>ligne avec style "ligne" :', '>>>texte r', '>>>bouton "Ouvrir" avec style "geste"', '>texte "Sans état"');
    expect(swift).toMatch(/EtatVueHumalis \{ etat1 in\n\s*BoiteHumalis\((?!\(etat)/);
    expect(swift).toMatch(/BoiteHumalis\(\(etat1\.survol \? .* : .*\)\) \{/);
    // Une fois pour le Mac, une fois pour l'iPhone.
    expect(swift.match(/EtatVueHumalis/g)).toHaveLength(2);
  });
  it('le focus d’un champ change sa bordure ; sans règle d’état, rien ne s’ajoute', () => {
    expect(vue('>champ "Nom" avec style "s"')).toMatch(/SaisieDessineeHumalis\(s: \(etat\d+\.focus \?/);
    expect(vue('>champ "Nom"', '>bouton "B"')).not.toContain('EtatVueHumalis');
  });
  it('« (hover: hover) » ne vaut que pour une souris', () => {
    const swift = vue('>bouton "B" avec style "b"');
    const [mac, ios] = swift.split('#else');
    expect(mac).toContain('EtatVueHumalis');
    expect(ios).not.toContain('EtatVueHumalis');
  });
});

it('une icône seule dans son bouton n’a pas de marge à droite', () => {
  const source = page('>bouton icone "fermer" avec nom "Fermer"', '>bouton "Ajouter" avec icone "plus"');
  const fichiers = genererProjetMoteur(application(source), options);
  expect(lire(fichiers, /index\.html$/).match(/humalis-icone-seule/g)).toHaveLength(1);
  expect(lire(fichiers, /\.css$/)).toMatch(/button \.humalis-icone-seule, a \.humalis-icone-seule \{ margin-right: 0; \}/);
});

describe('un projet en plusieurs fichiers', () => {
  const projet = (principal: string, autre: string) => compilerProjet('a.humalis', (chemin: string) => (chemin.endsWith('a.humalis') ? principal : chemin.endsWith('b.humalis') ? autre : undefined) as never);
  const PRINCIPAL = programme('utiliser fichier "./b.humalis"', 'langues :', '>francais', '>anglais', 'page "accueil" dessinee pour 900 par 700 :', '>variable l = ["x", "y"]', '>titre "Bonjour"', '>liste deroulante "Matière" parmi l avec indice "Choisir une matière"');
  const TRADUCTIONS = programme('traductions anglais :', '>"Bonjour" : "Hello"', '>"Matière" : "Subject"', '>"Choisir une matière" : "Pick a subject"');
  it('les traductions d’un autre fichier valent pour tout le projet, l’indice d’une liste compris', () => {
    const r = projet(PRINCIPAL, TRADUCTIONS);
    expect(r.diagnostics.filter((d) => /version anglaise/.test(d.message)).map((d) => d.message)).toEqual([]);
    const swift = lire(genererProjetApple(r.application!, options).fichiers, /PageAccueil\.swift$/);
    expect(swift).toContain('"en": "Hello"');
    expect(swift).toContain('indice: t(["fr": "Choisir une matière", "en": "Pick a subject"])');
  });
  it('les langues et les styles d’un autre fichier aussi ; deux blocs « langues » sont refusés', () => {
    const r = projet(programme('utiliser fichier "./b.humalis"', 'page "accueil" :', '>titre "Bonjour" en anglais "Hello"'), programme('langues :', '>francais', '>anglais'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(r.application!.langues?.map((l) => l.code)).toEqual(['fr', 'en']);
    const deux = projet(programme('utiliser fichier "./b.humalis"', 'langues :', '>francais', '>anglais', 'page "accueil" :', '>titre "A"'), programme('langues :', '>francais', '>anglais'));
    expect(deux.diagnostics.map((d) => d.message).join('\n')).toMatch(/un seul bloc « langues » par application/);
  });
});

describe('dans une fonction', () => {
  it('« {en json de x} » lit une valeur reçue et une variable locale', () => {
    const source = programme('fonction agir avec x (texte) et nombre (texte) :', '>variable numero = x', '>variable l = [1, 2]', '>afficher reussite "Question {en json de numero} {en json de x} {nombre de l} {nombre}"', 'page "accueil" :', '>titre "A"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>agir("a", "b")');
    expect(erreurs(source)).toEqual([]);
    expect(web(source)).toMatch(/Question \$\{.*JSON.*numeroAgir.*\} \$\{.*JSON.*xAgir/i);
  });
  it('une variable partagée, un type absent : le message dit la vraie règle', () => {
    expect(erreurs(programme('variable brouillon = "" avec partagee', 'fonction vide rend booleen :', '>rendre brouillon est vide', 'page "accueil" :', '>titre "A"', '>si vide() est vrai :', '>>texte "a"'))[0]).toMatch(/« brouillon » est une variable partagée/);
    expect(() => erreurs(page('>variable l = []', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>ajouter piece avec nom "a" à l'))).toThrow(/« type piece : » n'est pas déclaré/);
    // « fiche avec … » n'a pas de type à déclarer : le guide l'écrit partout.
    expect(erreurs(page('>variable l = []', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>ajouter fiche avec nom "a" et prix 2 à l'))).toEqual([]);
  });
});

it('un paramètre du même nom que la valeur reçue se construit, dans une page dessinée', () => {
  const swift = lire(apple(programme('composant "Bas" :', '>parametre site', '>texte site', 'composant "Haut" :', '>calcul site = "exemple.org"', '>Bas avec site site', 'page "accueil" dessinee pour 900 par 700 :', '>titre "A"', '>Haut')), /\.swift$/);
  expect(swift).toContain('let siteRecu: String = site');
  expect(swift).not.toContain('let site: String = site\n');
});

describe('modifier ou supprimer une fiche absente', () => {
  const source = (action: string) => programme('source "s" :', '>adresse "https://exemple.org"', '>donnee piece :', '>>nom : texte', '>route "pieces" :', '>>lire une liste de piece', '>route "pieces/:id" :', '>>modifier piece', '>>supprimer piece', 'page "accueil" :', '>variable neuve = rien', '>titre "A"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>essayer :', `>>>${action}`, '>>>afficher "Fait"', '>>si erreur :', '>>>afficher erreur "{raison}"');
  it('sans identifiant, c’est un refus que « si erreur » reçoit, sur toutes les cibles', () => {
    for (const [action, dit] of [['supprimer neuve de "pieces" de la source "s"', 'Il n\'y a rien à supprimer.'], ['modifier neuve dans "pieces" de la source "s" avec nom = "x"', 'Il n\'y a rien à modifier.']] as const) {
      expect(erreurs(source(action))).toEqual([]);
      expect(lire(apple(source(action)), /PageAccueil\.swift$/)).toContain(`throw ErreurHumalis.refus("${dit}")`);
      expect(kotlin(source(action))).toContain(dit);
      expect(lire(windows(source(action)).fichiers, /PageAccueil\.cs$/)).toContain(dit);
      expect(web(source(action))).toContain(dit.replace("'", "\\'"));
    }
  });
  it('avec l’adresse écrite en entier, l’envoi part', () => {
    const swift = lire(apple(source('modifier neuve dans "pieces/{1}" de la source "s" avec nom = "x"')), /PageAccueil\.swift$/);
    expect(swift).not.toMatch(/if neuve != nil|rien à modifier/);
    expect(swift).toContain('methode: "PATCH"');
  });
});

describe('Windows : ce qu’un vrai essai a montré', () => {
  const pageCs = (source: string, plus: object = {}) => lire(windows(source, plus).fichiers, /PageAccueil\.cs$/);
  it('« icone "sac" » montre cette icône ; celles du projet et celles que Windows n’a pas sont dessinées', () => {
    const c = compiler(page('>variable v = vrai', '>icone "sac"', '>icone "maison"', '>bouton icone "corbeille" avec nom "Peindre"', '>quand l\'utilisateur clique sur "Peindre" :', '>>changer v par faux'));
    const { fichiers } = genererProjetWindows(c.application!, options);
    expect(lire(fichiers, /PageAccueil\.cs$/)).toMatch(/Icones\.Element\("sac", 20\)[\s\S]*Icones\.Element\("maison", 20\)/);
    const app = lire(fichiers, /App\.cs$/);
    expect(app).toMatch(/Icones\.Dessins\["sac"\] = "<path/);
    expect(app).not.toContain('Icones.Dessins["maison"]');
  });
  it('« avec valeur » : le champ suit sa variable tant qu’il lui est égal, sur Windows et Android comme sur le site', () => {
    const s = page('>variable brouillon = ""', '>champ "Message" avec valeur brouillon', '>quand l\'utilisateur ecrit dans "Message" :', '>>changer brouillon par champ "Message"');
    const { fichiers } = windows(s);
    const interfaceCs = lire(fichiers, /Interface\.cs$/);
    expect(interfaceCs).toMatch(/var avant = suivie;\s+suivie = Depart\(depart\(\), sorte\);\s+if \(V\.Egal\(valeur\.Valeur, avant\)\) valeur\.Ecrire\(suivie\);/);
    expect(kotlin(s)).toMatch(/LaunchedEffect\(champMessageDepart\) \{ if \(champMessage == champMessageSuivi\) champMessage = champMessageDepart; champMessageSuivi = champMessageDepart \}/);
    expect(kotlin(s)).not.toContain('Touche');
  });
  it('un libellé que le style cache ne se voit pas ; les autres restent', () => {
    const s = (css: string) => programme('style :', `>${css}`, ...page('>bloc avec style "recherche" :', '>>ligne :', '>>>champ "Chercher" avec indice "Chercher"', '>champ "Nom"').split('\n'));
    for (const css of ['.recherche .humalis-champ { font-size: 0; }', '.recherche .humalis-ligne .humalis-champ > span:first-child { display: none; }']) {
      expect(pageCs(s(css)).match(/sansLibelle: true/g), css).toHaveLength(1);
      expect(pageCs(s(css))).toMatch(/"Chercher"[^\n]*sansLibelle: true/);
    }
    for (const css of ['.recherche .humalis-champ { font-size: 12px; }', '.autre .humalis-champ { font-size: 0; }', '.recherche .humalis-champ input { font-size: 0; }']) expect(pageCs(s(css)), css).not.toContain('sansLibelle');
  });
  it('« menu options » est un petit bouton, ou celui écrit juste au-dessus', () => {
    const seul = pageCs(page('>variable v = 1', '>texte "x"', '>menu options :', '>>option "Copier" :', '>>>changer v par 2'));
    expect(seul).toMatch(/UI\.MenuOptions\(null, "options-\d+", \(\(\) => "Copier", \(\) => \w+\(\)\)\)/);
    const bouton = pageCs(page('>variable v = 1', '>bouton "Plus"', '>menu options :', '>>option "Copier" :', '>>>changer v par 2'));
    expect(bouton).toMatch(/UI\.MenuOptions\(UI\.Bouton\(\(\) => "Plus"/);
    expect(bouton.match(/UI\.Bouton\(/g)).toHaveLength(1);
  });
  it('« text-decoration » et « accent-color » passent dans les styles', () => {
    const styles = lire(windows(programme('style :', '>.lien { color: #1a7f4b; text-decoration: none; }', '>.jauge { accent-color: #1a7f4b; }', ...page('>lien "A" vers "https://exemple.org" avec style "lien"', '>progression 4 avec style "jauge"').split('\n'))).fichiers, /Styles\.cs$/);
    expect(styles).toMatch(/Lien => new\(\) \{[^}]*Souligne = false/);
    expect(styles).toMatch(/Jauge => new\(\) \{[^}]*Accent = /);
  });
});
