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
  it('la barre des menus du Mac prend le nom du bloc « site : » ; le fichier et le module gardent celui du projet', () => {
    const projet = (source: string) => lire(apple(source), /project\.pbxproj$/);
    const nomme = projet(`site :\n    nom "Atelier d'été"\n${page()}`);
    expect(nomme).toContain('PRODUCT_NAME = "Atelier d\'été";');
    for (const l of ['EXECUTABLE_NAME = "$(TARGET_NAME)";', 'PRODUCT_MODULE_NAME = "$(TARGET_NAME)";', 'WRAPPER_NAME = "$(TARGET_NAME).app";']) expect(nomme).toContain(l);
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
