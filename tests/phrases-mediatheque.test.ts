import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';
import { chercherIcone } from '../src/vocabulaire/icones.js';
import { FORMES_LUCIDE } from '../src/cibles/icones-donnees.js';
import { SYMBOLES } from '../src/cibles/apple/icones.js';
import { lireDossiersMedias, type InfoMedia } from '../src/ri/medias.js';
import { Machine } from '../src/machine/machine.js';

/**
 * Les petites phrases demandées par une vraie application (une bibliothèque de mangas et de vidéos) :
 * chacune vérifiée sur le web, le site statique, le moteur de « humalis lancer », le bureau, Apple, Android et Windows.
 */
const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
const options = { nom: 'essai', source: 'essai.humalis' };
const natif = (produit: { fichiers: Map<string, string>; diagnostics: { gravite: string; message: string }[] }) => {
  expect(produit.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return tout(produit.fichiers);
};
const cibles = (source: string, { statique = true } = {}) => {
  const a = compile(source);
  return {
    web: tout(genererProjetWeb(a, { ...options, adresse: 'https://essai.test' })),
    // Le site statique refuse le choix d'un fichier avant de produire (cibles/sources.ts).
    statique: statique ? tout(genererProjetStatique(a, options)) : '',
    moteur: tout(genererProjetMoteur(a, options)),
    bureau: tout(genererProjetDesktop(a, options)),
    apple: natif(genererProjetApple(a, options)),
    android: natif(genererProjetAndroid(a, options)),
    windows: natif(genererProjetWindows(a, options)),
  };
};

describe('« bouton "E" avec description "Ouvrir le profil" »', () => {
  const source = programme('page "accueil" :', '>titre "Accueil"', '>bouton "E" avec description "Ouvrir le profil"', '>quand l\'utilisateur clique sur "E" :', '>>afficher "Profil"');

  it('donne son nom au lecteur d’écran sur chaque cible, le texte restant visible', () => {
    const c = cibles(source);
    expect(c.web).toMatch(/<button type="button"[^>]*aria-label="Ouvrir le profil"[^>]*>E<\/button>/);
    expect(c.bureau).toMatch(/<button type="button"[^>]*aria-label="Ouvrir le profil"[^>]*>E<\/button>/);
    expect(c.statique).toMatch(/<button[^>]*aria-label="Ouvrir le profil"[^>]*>E<\/button>/);
    expect(c.statique).toContain("'aria-label': 'Ouvrir le profil'");
    expect(c.moteur).toContain('Ouvrir le profil');
    expect(c.apple).toContain('.accessibilityLabel(Text(verbatim: "Ouvrir le profil"))');
    expect(c.android).toContain('semantics { contentDescription = "Ouvrir le profil" }');
    expect(c.windows).toContain('nom: () => "Ouvrir le profil"');
    expect(c.windows).toContain('AutomationProperties.SetName(b, (nom ?? texte)())');
  });

  it('traduit la description dans chaque langue', () => {
    const c = cibles(programme('langues :', '>francais', '>anglais', '', 'page "accueil" :', '>titre "Accueil"', '>bouton "E" avec description "Ouvrir le profil" en anglais "Open the profile"'));
    expect(c.web).toContain('Open the profile');
    expect(c.apple).toContain('"en": "Open the profile"');
    expect(c.android).toContain('"en" to "Open the profile"');
    expect(c.windows).toContain('("en", "Open the profile")');
  });

  it('ne vaut pas pour un titre', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "Accueil" avec description "x"')).join('\n')).toContain('« description » se règle seulement sur');
  });
});

describe('« quand l’utilisateur clique sur » un avatar qui a un nom', () => {
  const source = programme(
    'page "accueil" :',
    '>titre "Accueil"',
    '>avatar "Camille Martin" avec nom "Ouvrir le profil"',
    '>quand l\'utilisateur clique sur "Ouvrir le profil" :',
    '>>afficher "Profil"',
  );

  it('devient un bouton accessible, qui porte son nom, sur chaque cible', () => {
    const c = cibles(source);
    for (const code of [c.web, c.bureau]) {
      expect(code).toMatch(/<button type="button" className="humalis-avatar-bouton" aria-label="Ouvrir le profil" onClick=\{[^}]+\}>\s*<Avatar nom=\{'Camille Martin'\}/);
      expect(code).toContain('.humalis-avatar-bouton {');
    }
    expect(c.statique).toMatch(/creer\('button', \{ type: 'button', class: 'humalis-avatar-bouton', 'aria-label': 'Ouvrir le profil', onclick: /);
    expect(c.statique).toContain('<button type="button" class="humalis-avatar-bouton" aria-label="Ouvrir le profil">');
    expect(c.statique).toContain('.humalis-avatar-bouton {');
    expect(c.moteur).toContain('<button type="button" class="humalis-avatar-bouton" aria-label="Ouvrir le profil"');
    expect(c.moteur).toContain("ecouter(r[0], 'click', quandCliqueOuvrirLeProfil);");
    expect(c.apple).toMatch(/Button \{ [^}]+ \} label: \{\s*AvatarHumalis\(nom: "Camille Martin"\)/);
    expect(c.apple).toContain('.accessibilityLabel(Text(verbatim: "Ouvrir le profil"))');
    expect(c.android).toMatch(/Box\(Modifier\.clickable\(role = Role\.Button\) \{ portee\.launch \{ quandCliqueOuvrirLeProfil\(\) \} \}\.semantics \{ contentDescription = "Ouvrir le profil" \}\)/);
    expect(c.windows).toMatch(/UI\.BoutonAutour\(UI\.Badge\(\(\) => V\.Initiales\("Camille Martin"\)\), .+, "Ouvrir le profil", "ouvrir_le_profil"\)/);
    expect(c.windows).toContain('public static Button BoutonAutour(');
  });

  it('sans nom, le compilateur demande d’en donner un', () => {
    const sansNom = programme('page "accueil" :', '>titre "Accueil"', '>avatar "Camille Martin"', '>quand l\'utilisateur clique sur "Camille Martin" :', '>>afficher "Profil"');
    expect(erreurs(sansNom)).toEqual(['4 : un avatar se clique par son nom : écrivez avatar "…" avec nom "Ouvrir le profil", puis quand l\'utilisateur clique sur "Ouvrir le profil".']);
  });
});

describe('« bouton "Reprendre" vers "lecteur" »', () => {
  const source = programme(
    'page "accueil" :',
    '>titre "Accueil"',
    '>variable tomes = [3, 4]',
    '>bouton "Reprendre" vers "lecteur"',
    '>pour chaque t dans tomes :',
    '>>bouton "Lire" vers "tome" avec id t',
    '',
    'page "lecteur" :',
    '>titre "Lecteur"',
    '',
    'page "tome" avec parametre id :',
    '>titre "Tome"',
  );

  it('mène à la page, avec ses paramètres, sur chaque cible', () => {
    const c = cibles(source);
    for (const code of [c.web, c.bureau]) {
      expect(code).toContain('<button type="button" data-humalis="bouton_reprendre" onClick={quandCliqueReprendre}>Reprendre</button>');
      expect(code).toContain('<button type="button" data-humalis="bouton_lire" onClick={() => quandCliqueLire(t)}>Lire</button>');
    }
    expect(c.web).toContain("naviguer('/lecteur');");
    expect(c.web).toContain('naviguer(`/tome/${encodeURIComponent(String(t))}`);');
    expect(c.statique).toContain("creer('button', { type: 'button', 'data-humalis': 'bouton_reprendre', onclick: quandCliqueReprendre }, 'Reprendre')");
    expect(c.statique).toContain("location.assign('lecteur.html');");
    expect(c.moteur).toContain("ecouter(r[0], 'click', quandCliqueReprendre);");
    expect(c.moteur).toContain("naviguer('/lecteur');");
    expect(c.apple).toContain('Button { quandCliqueReprendre() } label: {');
    expect(c.apple).toContain('Routeur.commun.aller(.lecteur)');
    expect(c.apple).toContain('Routeur.commun.aller(.tome(id: texteDe(t_)))');
    expect(c.android).toContain('Button(onClick = { portee.launch { quandCliqueReprendre() } }) {');
    expect(c.android).toContain('allerVers(nav, "lecteur")');
    expect(c.windows).toContain('UI.Bouton(() => "Reprendre", () => QuandCliqueBoutonReprendre(), "bouton_reprendre")');
    expect(c.windows).toContain('Routeur.Aller("tome", new Arguments { ["id"] = t });');
  });

  it('dans un formulaire, il mène à la page au lieu d’envoyer le formulaire', () => {
    const web = cibles(programme('page "accueil" :', '>titre "Accueil"', '>formulaire "f" :', '>>champ "Nom"', '>>bouton "Annuler" vers "lecteur"', '>>bouton "Envoyer"', '>quand le formulaire "f" est soumis :', '>>afficher "Merci"', '', 'page "lecteur" :', '>titre "Lecteur"')).web;
    expect(web).toContain('<button type="button" data-humalis="bouton_annuler" onClick={quandCliqueAnnuler}>Annuler</button>');
  });

  it('vérifie la page et ses paramètres comme un lien', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "Accueil"', '>bouton "Reprendre" vers "lecteur"')).join('\n') + compiler(programme('page "accueil" :', '>titre "Accueil"', '>bouton "Reprendre" vers "lecteur"')).diagnostics.map((d) => d.message).join('\n')).toContain('la page « lecteur » n\'existe pas');
    expect(erreurs(programme('page "accueil" :', '>titre "Accueil"', '>bouton "Lire" vers "tome"', '', 'page "tome" avec parametre id :', '>titre "Tome"')).join('\n')).toContain('id');
  });

  it('n’a pas en plus son propre clic', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "Accueil"', '>bouton "Reprendre" vers "lecteur"', '>quand l\'utilisateur clique sur "Reprendre" :', '>>afficher "a"', '', 'page "lecteur" :', '>titre "Lecteur"')))
      .toEqual(['4 : le bouton « Reprendre » mène déjà à une page (vers "…") : retirez « vers », et écrivez rediriger vers "…" à la fin de l\'événement.']);
  });

  it('« vers » ne vaut que pour un lien ou un bouton', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "Accueil" vers "lecteur"', '', 'page "lecteur" :', '>titre "Lecteur"')))
      .toEqual(['2 : « vers "lecteur" » s\'applique à un lien ou à un bouton, pas à un titre.']);
  });
});

describe('les icônes du lecteur vidéo', () => {
  const attendues: [string, string, string, string][] = [
    // nom écrit, nom canonique, Lucide, SF Symbol
    ['sous-titres', 'sous_titres', 'captions', 'captions.bubble'],
    ['reculer', 'reculer', 'rewind', 'backward'],
    ['avancer', 'avancer', 'fast-forward', 'forward'],
    ['plein-ecran', 'plein_ecran', 'maximize', 'arrow.up.left.and.arrow.down.right'],
    ['plein écran', 'plein_ecran', 'maximize', 'arrow.up.left.and.arrow.down.right'],
    ['lecture', 'lecture_media', 'play', 'play'],
    ['marque-page', 'signet', 'bookmark', 'bookmark'],
  ];
  it('existent, avec leur dessin et leur équivalent Apple', () => {
    for (const [ecrit, nom, lucide, symbole] of attendues) {
      expect(chercherIcone(ecrit)?.nom, ecrit).toBe(nom);
      expect(chercherIcone(ecrit)?.lucide, ecrit).toBe(lucide);
      expect(FORMES_LUCIDE[lucide], lucide).toBeTruthy();
      expect(SYMBOLES[nom], nom).toBe(symbole);
    }
  });
  it('se dessinent sur chaque cible', () => {
    const c = cibles(programme('page "accueil" :', '>titre "Lecteur"', '>bouton icone "sous-titres" avec nom "Sous-titres"', '>bouton "Reculer" avec icone "reculer"', '>bouton icone "plein-ecran" avec nom "Plein écran"', '>bouton icone "lecture" avec nom "Lecture"'));
    expect(c.web).toContain('CaptionsIcon');
    expect(c.web).toContain('RewindIcon');
    expect(c.web).toContain('MaximizeIcon');
    expect(c.web).toContain('PlayIcon');
    expect(c.statique).toContain('M7 15h4M15 15h2M7 11h2M13 11h4');
    expect(c.apple).toContain('Image(systemName: "captions.bubble")');
    expect(c.apple).toContain('Image(systemName: "backward")');
    expect(c.android).toContain('val sousTitres by lazy { icone("sous_titres", ');
    expect(c.windows).toContain('["sous_titres"] = "\\uE7F0"');
    expect(c.windows).toContain('["plein_ecran"] = "\\uE740"');
  });
});

describe('« fichier "Choisir" dans f accepte ".cbz", ".cbr", ".pdf" »', () => {
  const source = programme('page "accueil" :', '>titre "Import"', '>variable f = rien', '>fichier "Choisir" dans f accepte ".cbz", ".cbr", ".PDF" avec plusieurs');

  it('passe les extensions à la RI, en minuscules, sans aperçu', () => {
    const a = compile(source);
    const choix = a.ecrans[0]!.vue.find((n) => n.type === 'widget' && n.genre === 'fichier');
    expect(choix?.type === 'widget' && choix.fichier).toMatchObject({ familles: [{ nom: 'extensions', mime: [], extensions: ['.cbz', '.cbr', '.pdf'] }], apercu: false, plusieurs: true });
  });

  it('se mêle aux familles : « accepte images ou ".cbz" »', () => {
    const a = compile(programme('page "accueil" :', '>titre "Import"', '>variable f = rien', '>fichier "Choisir" dans f accepte images ou ".cbz"'));
    const choix = a.ecrans[0]!.vue.find((n) => n.type === 'widget' && n.genre === 'fichier');
    expect(choix?.type === 'widget' && choix.fichier?.familles.map((x) => x.nom)).toEqual(['images', 'extensions']);
  });

  it('filtre et vérifie l’extension sur chaque cible', () => {
    const c = cibles(source, { statique: false });
    for (const code of [c.web, c.bureau]) {
      expect(code).toContain('familles={[{ nom: \'extensions\', mime: [], extensions: [\'.cbz\', \'.cbr\', \'.pdf\'] }]}');
      expect(code).toContain("accept={familles.flatMap((f) => [...f.mime, ...(f.extensions ?? [])]).join(',') || undefined}");
      expect(code).toContain('const extension = extensionDe(fichier.name);');
    }
    expect(c.moteur).toContain('"extensions":[".cbz",".cbr",".pdf"]');
    expect(c.moteur).toContain("entree.accept = familles.flatMap((famille) => [...famille.mime, ...(famille.extensions ?? [])]).join(',');");
    expect(c.apple).toContain('FamilleFichier(nom: "extensions", mime: [], extensions: [".cbz", ".cbr", ".pdf"])');
    expect(c.apple).toContain('UTType(filenameExtension: String($0.dropFirst()))');
    expect(c.android).toContain('ChoixFichierHumalis("Choisir", f, { f = it }, listOf(), plusieurs = true, apercu = false, extensions = listOf(".cbz", ".cbr", ".pdf"))');
    expect(c.android).toContain('val parExtension = extension.isNotEmpty() && extension in extensions');
    expect(c.windows).toContain('new (string, string[])[] {  }, plusieurs: true, apercu: false, id: "fichier_choisir", extensions: new[] { ".cbz", ".cbr", ".pdf" })');
    expect(c.windows).toContain('var parExtension = extension.Length > 0 && autres.Contains(extension);');
  });

  it('refuse une extension mal écrite, ou qui pourrait porter du script', () => {
    const base = (accepte: string) => erreurs(programme('page "accueil" :', '>titre "Import"', '>variable f = rien', `>fichier "Choisir" dans f accepte ${accepte}`));
    expect(base('"cbz"')).toEqual(['4 : « cbz » n\'est pas une extension : écrivez-la avec son point, par exemple ".cbz".']);
    expect(base('".svg"')).toEqual(['4 : l\'extension « .svg » n\'est pas acceptée : un tel fichier peut contenir du script.']);
  });
});

describe('« couleur fond » et « couleur texte » dans le thème', () => {
  const theme = ['theme :', '>couleur fond clair "#F4F6F8" sombre "#0A0C0F"', '>couleur texte clair "#0A0C0F" sombre "#E6EAEE"', ''];
  const source = programme(...theme, 'page "accueil" :', '>titre "Accueil"', '>bouton "Nuit"', '>quand l\'utilisateur clique sur "Nuit" :', '>>basculer theme');

  it('passe dans la RI', () => {
    expect(compile(source).theme).toMatchObject({ page: { clair: '#f4f6f8', sombre: '#0a0c0f' }, encre: { clair: '#0a0c0f', sombre: '#e6eaee' }, couleurs: [] });
  });

  it('peint le fond et l’encre de toutes les pages, dans les deux modes et dans le mode choisi', () => {
    const c = cibles(source);
    for (const code of [c.web, c.statique, c.moteur, c.bureau]) {
      expect(code).toMatch(/:root \{\n {2}--humalis-page: #f4f6f8;\n {2}--humalis-encre: #0a0c0f;/);
      expect(code).toMatch(/@media \(prefers-color-scheme: dark\) \{\n {2}:root \{\n {4}--humalis-page: #0a0c0f;\n {4}--humalis-encre: #e6eaee;/);
      expect(code).toMatch(/:root\[data-theme="sombre"\] \{\n {2}color-scheme: dark;\n {2}--humalis-page: #0a0c0f;\n {2}--humalis-encre: #e6eaee;/);
    }
    expect(c.bureau).toContain("backgroundColor: nativeTheme.shouldUseDarkColors ? '#0a0c0f' : '#f4f6f8'");
    expect(c.apple).toContain('static let page: Color? = couleurHumalis(0xF4F6F8, 0x0A0C0F)');
    expect(c.apple).toContain('static let encre: Color? = couleurHumalis(0x0A0C0F, 0xE6EAEE)');
    expect(c.apple).toContain('.fondDePageHumalis()');
    expect(c.android).toContain('background = Couleurs.page.lue(), onBackground = Couleurs.encre.lue(), surface = Couleurs.page.lue(), onSurface = Couleurs.encre.lue()');
    expect(c.android).toContain('val page = CouleurHumalis(0xFFF4F6F8, 0xFF0A0C0F)');
    expect(c.windows).toContain('Configuration.FondPage = ("#f4f6f8", "#0a0c0f");');
    expect(c.windows).toContain('Configuration.EncrePage = ("#0a0c0f", "#e6eaee");');
    expect(c.windows).toContain('Apparence.PeindreFenetre(fenetre);');
  });

  it('sans eux, rien ne change sur les apps', () => {
    const c = cibles(programme('page "accueil" :', '>titre "Accueil"'));
    expect(c.apple).toContain('static let page: Color? = nil');
    expect(c.android).not.toContain('background = Couleurs.page');
    expect(c.windows).not.toContain('Configuration.FondPage = (');
    expect(c.bureau).toContain("backgroundColor: nativeTheme.shouldUseDarkColors ? '#141416' : '#ffffff'");
  });

  it('vérifie le contraste du texte sur le fond, et des couleurs du thème sur ce fond', () => {
    const mauvais = compiler(programme('theme :', '>couleur fond clair "#FFFFFF" sombre "#0A0C0F"', '>couleur texte clair "#DDDDDD" sombre "#E6EAEE"', '', 'page "accueil" :', '>titre "Accueil"'));
    expect(mauvais.diagnostics.map((d) => d.message)).toContain('le texte du thème se lit mal sur le fond de la page en mode clair (contraste 1,4 pour 1, il en faut au moins 4,5) : choisissez un texte plus foncé ou un fond plus clair.');
    const couleur = compiler(programme('theme :', '>couleur fond clair "#202020" sombre "#0A0C0F"', '>couleur texte clair "#FFFFFF" sombre "#E6EAEE"', '>couleur marque "#303030"', '', 'page "accueil" :', '>titre "Accueil"', '>texte "Promo" avec couleur marque'));
    expect(couleur.diagnostics.map((d) => d.message).join('\n')).toContain('la couleur « marque » (mode clair) se voit mal sur le fond de la page');
  });

  it('demande ses deux modes', () => {
    expect(erreurs(programme('theme :', '>couleur fond "#F4F6F8"', '', 'page "accueil" :', '>titre "Accueil"'))).toEqual(['2 : « couleur fond » demande ses deux modes : couleur fond clair "#F4F6F8" sombre "#…".']);
  });
});

describe('« avec style "allume" si nuit »', () => {
  const source = programme(
    'style "allume" :',
    '>fond jaune',
    '',
    'page "accueil" :',
    '>titre "Accueil"',
    '>variable nuit = faux',
    '>bouton "Lune" avec style "rond" et style "allume" si nuit',
    '>quand l\'utilisateur clique sur "Lune" :',
    '>>changer nuit par non nuit',
  );

  it('passe dans la RI avec sa condition', () => {
    const a = compile(source);
    const bouton = a.ecrans[0]!.vue.find((n) => n.type === 'element' && n.genre === 'bouton');
    expect(bouton?.type === 'element' && bouton.classesSi).toMatchObject([{ classes: ['allume'], si: {} }]);
  });

  it('suit sa condition sur le web, le bureau, le statique et le moteur', () => {
    const a = compile(source);
    const c = {
      web: tout(genererProjetWeb(a, { ...options, adresse: 'https://essai.test' })),
      bureau: tout(genererProjetDesktop(a, options)),
      statique: tout(genererProjetStatique(a, options)),
      moteur: tout(genererProjetMoteur(a, options)),
    };
    for (const code of [c.web, c.bureau]) expect(code).toContain('className={`rond${nuit ? \' allume\' : \'\'}`}');
    expect(c.statique).toContain("class: 'rond' + ((nuit) ? ' allume' : '')");
    expect(c.statique).toContain('class="rond"');
    expect(c.moteur).toMatch(/attribut\(r\[\d\], 'class', \(\) => 'rond' \+ \(\(nuit\.v\) \? ' allume' : ''\)\)/);
  });

  it('Android et Windows le refusent clairement, avec la ligne (Apple le produit : tests/apple-styles-si.test.ts)', () => {
    const a = compile(source);
    expect(genererProjetApple(a, options).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const produit of [genererProjetAndroid(a, options), genererProjetWindows(a, options)]) {
      expect(produit.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`).join('\n')).toContain('7 : « avec style "allume" si … »');
    }
  });

  it('vérifie la condition', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "Accueil"', '>bouton "Lune" avec style "allume" si inconnue')).join('\n')).toContain('inconnue');
  });
});

describe('« utiliser dossier "./images" »', () => {
  const source = programme(
    'utiliser dossier "./images"',
    '',
    'page "accueil" :',
    '>titre "Bibliothèque"',
    '>variable couverture = "images/couvertures/tome-1.jpg"',
    '>image couverture avec description "Couverture du tome 1"',
  );
  // Un dossier « images » : deux couvertures, un son, une police, et ce qui n'est pas un média.
  const disque: Record<string, Uint8Array> = {
    'images/couvertures/tome-1.jpg': new Uint8Array([0xff, 0xd8, 0xff, 1]),
    'images/couvertures/tome 2.png': new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
    'images/sons/page.mp3': new Uint8Array([1, 2]),
    'images/polices/titres.woff2': new Uint8Array([3]),
    'images/notes.txt': new Uint8Array([4]),
    'images/.DS_Store': new Uint8Array([5]),
  };
  const lister = (dossier: string) => {
    const prefixe = dossier.replace(/^(\.\/)+/, '').replace(/\/$/, '') + '/';
    const noms = Object.keys(disque).filter((c) => c.startsWith(prefixe));
    return noms.length ? noms.map((c) => c.slice(prefixe.length)) : undefined;
  };
  const lire = (chemin: string) => disque[chemin.replace(/^(\.\/)+/, '')];
  const lus = () => {
    const a = compile(source);
    const r = lireDossiersMedias(a, lister, lire);
    expect(r.erreurs).toEqual([]);
    return { a, medias: r.medias };
  };

  it('passe dans la RI', () => {
    expect(compile(source).dossiersMedias).toEqual([{ chemin: './images', ligne: 1 }]);
  });

  it('lit seulement les médias du dossier (images, sons, vidéos, polices)', () => {
    const { medias } = lus();
    expect([...medias.keys()].sort()).toEqual(['images/couvertures/tome 2.png', 'images/couvertures/tome-1.jpg', 'images/polices/titres.woff2', 'images/sons/page.mp3']);
    expect(medias.get('images/couvertures/tome-1.jpg')).toMatchObject({ dossier: true, genre: 'image', octets: 4 });
  });

  it('dit clairement quand le dossier n’existe pas, ou qu’il est trop gros', () => {
    const a = compile(source);
    expect(lireDossiersMedias(a, () => undefined, lire).erreurs).toEqual([{ ligne: 1, message: 'le dossier « ./images » est introuvable (il est cherché à côté du programme).' }]);
    const gros = lireDossiersMedias(a, lister, () => new Uint8Array(201 * 1024 * 1024));
    expect(gros.erreurs[0]?.message).toContain('plus de 200 Mo');
  });

  it('refuse un dossier hors du projet', () => {
    expect(erreurs(programme('utiliser dossier "../photos"', '', 'page "accueil" :', '>titre "A"'))).toEqual(['1 : « utiliser dossier » prend un dossier à côté du programme, par exemple "./images" : pas d\'adresse, de chemin absolu ni de « .. ».']);
  });

  it('recopie tout le dossier, au même chemin, dans le site et dans les apps', () => {
    const { a, medias } = lus();
    const o = { ...options, medias };
    const web = genererProjetWeb(a, { ...o, adresse: 'https://essai.test' });
    expect(web.has('public/images/couvertures/tome-1.jpg')).toBe(true);
    expect(web.has('public/images/sons/page.mp3')).toBe(true);
    expect(genererProjetStatique(a, o).has('images/couvertures/tome 2.png')).toBe(true);
    expect(genererProjetMoteur(a, o).has('public/images/polices/titres.woff2')).toBe(true);
    expect(genererProjetDesktop(a, o).has('public/images/couvertures/tome-1.jpg')).toBe(true);
    const apple = genererProjetApple(a, o).fichiers;
    expect([...apple.keys()].some((k) => k.endsWith('Ressources/images_couvertures_tome-1.jpg'))).toBe(true);
    expect(tout(apple)).toContain('var fichierLocal: URL?');
    expect(genererProjetAndroid(a, o).fichiers.has('app/src/main/assets/images/couvertures/tome-1.jpg')).toBe(true);
    expect(genererProjetWindows(a, o).fichiers.has('Ressources/images/couvertures/tome-1.jpg')).toBe(true);
  });

  it('« humalis lancer » sert le dossier', async () => {
    const machine = new Machine({
      adresse: () => 'http://localhost:5173',
      ressources: { texte: () => undefined, octets: (c) => lire(c), liste: lister },
    });
    const resultat = await machine.charger(source);
    expect(resultat.ok).toBe(true);
    const reponse = await machine.traiter({ methode: 'GET', chemin: '/images/couvertures/tome-1.jpg', requete: new URLSearchParams(), entetes: {} });
    expect(reponse.statut).toBe(200);
    const absent = new Machine({ adresse: () => 'http://localhost:5173', ressources: { texte: () => undefined, octets: () => undefined, liste: () => undefined } });
    const refus = await absent.charger(source);
    expect(refus.ok).toBe(false);
    expect(refus.diagnostics.map((d) => d.message).join('\n')).toContain('le dossier « ./images » est introuvable');
  });
});
