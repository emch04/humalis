import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { idCible } from '../src/cibles/apple/xcode.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { creerKtx2Rgba8 } from '../src/medias/ktx2.js';
import { pourLaCible } from '../src/ri/plateforme.js';

const jeu2d = `page "accueil" :
    titre "Terrain"
    scene "plateau" de 400 par 300 avec description "Le terrain" :
        cercle a 100, 100 de rayon 10
`;
const jeu3d = (texture: string) => `page "accueil" :
    materiau "sol" avec texture "${texture}"
    variable caisse = fiche avec x 0 et y 3 et z 0
    titre "Terrain"
    scene 3d "plateau" de 400 par 300 avec description "Le terrain" :
        cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec materiau "sol" et masse 2
`;
const formes = `
page "minuteur" sur montre :
    titre "Minuteur"
page "salon" sur tele :
    titre "Salon"
mini application "rapide" :
    page "minuteur"
widget "menu" :
    titre "Menu"
quand on partage vers l'application :
    afficher partage.texte
clavier "Réponses" :
    touche "Oui" ecrit "Oui"
`;
const texture = creerKtx2Rgba8(4, 4, new Uint8Array(64).fill(180));
const medias = new Map([['sol.ktx2', {
  genre: 'image' as const, largeur: 4, hauteur: 4, octets: texture.byteLength,
  contenu: Buffer.from(texture).toString('base64'),
}]]);
const options = { nom: 'Essai', source: 'essai.humalis' };

function application(source: string, cible: 'apple' | 'windows') {
  const resultat = compiler(source);
  expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return pourLaCible(resultat.application!, cible);
}

describe('jeux et cibles secondaires sur Apple', () => {
  it.each([
    { nom: '2D', source: jeu2d, exclus: ['Jeux.swift', 'CartesTuiles.swift'], absents: ['Jeux3D.swift', 'Physique.swift', 'TexturesKtx2.swift'] },
    { nom: '3D avec physique et texture KTX2', source: jeu3d('sol.ktx2'), exclus: ['Jeux.swift', 'CartesTuiles.swift', 'Jeux3D.swift', 'Physique.swift', 'Dessins3D.swift', 'TexturesKtx2.swift'], absents: [] },
  ])('isole le jeu $nom dans la cible principale', ({ nom, source, exclus, absents }) => {
    const projet = genererProjetApple(application(source + formes, 'apple'), { ...options, ...(nom === '2D' ? {} : { medias }) });
    expect(projet.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const pbx = projet.fichiers.get('Essai.xcodeproj/project.pbxproj')!;
    const dossier = pbx.match(/1A0000000000000000000006 \/\* Essai \*\/ = \{[^}]+\};/)?.[0];
    expect(dossier).toContain('exceptions = (');
    // Les widgets ont leur propre dossier : seules les cibles qui montrent des pages reprennent celui de l'application.
    const cibles = ['Montre', 'Tele', 'Clip', 'Widgets', 'Partage', 'Clavier1'];
    const indices = cibles.map((nomCible) => {
      const objet = pbx.match(new RegExp(`(1C[0-9A-F]{22}) /\\* Essai${nomCible} \\*/ = \\{\\s+isa = PBXNativeTarget;`));
      expect(objet).toBeDefined();
      return Number.parseInt(objet![1]!.slice(2, 4), 16);
    });
    expect(pbx.match(/isa = PBXFileSystemSynchronizedBuildFileExceptionSet;/g)).toHaveLength(3);
    for (const indice of indices.slice(0, 3)) {
      const exception = idCible(indice, 13);
      expect(dossier).toContain(exception);
      const bloc = pbx.match(new RegExp(`${exception} = \\{[^}]+\\};`))?.[0];
      expect(bloc).toContain(`target = ${idCible(indice, 6)};`);
      for (const fichier of exclus) {
        expect(projet.fichiers.has(`Essai/Humalis/${fichier}`)).toBe(true);
        expect(bloc).toContain(`Humalis/${fichier}`);
      }
      for (const fichier of absents) expect(bloc).not.toContain(`Humalis/${fichier}`);
      if (nom !== '2D') expect(bloc).toContain('Ressources/sol.ktx2');
    }
    for (const indice of indices.slice(3)) expect(dossier).not.toContain(idCible(indice, 13));
    // Le jeu n'arrive pas dans les widgets par un autre chemin.
    for (const fichier of exclus) expect(projet.fichiers.has(`EssaiWidgets/Humalis/${fichier}`), fichier).toBe(false);
    const pageJeu = projet.fichiers.get('Essai/Pages/PageAccueil.swift')!;
    expect(pageJeu).toMatch(/#if !HUMALIS_AUTRE_CIBLE[\s\S]+Scene(?:3d)?Humalis\([\s\S]+#else[\s\S]+EmptyView\(\)/);
    expect(projet.fichiers.get('Essai/Pages/PageMinuteur.swift')).not.toMatch(/HUMALIS_AUTRE_CIBLE|JeuHumalis|Scene(?:3d)?Humalis|PhysiqueHumalis/);
    expect(projet.fichiers.get('EssaiMontre/EssaiMontreApp.swift')).toContain('PageMinuteur()');
    if (nom !== '2D') {
      for (const paquet of ['JoltHumalis', 'TexturesHumalis']) {
        expect(projet.fichiers.has(`${paquet}/Package.swift`)).toBe(true);
        expect(pbx).toContain(`relativePath = ${paquet};`);
      }
      expect(pbx.match(/packageProductDependencies = \(/g)).toHaveLength(1);
    }
  });
});

describe('construction du transcodeur KTX2 sur Windows', () => {
  it('toute prête par défaut : ni sources ni CMake dans le projet, la DLL de natif/dll à côté du .exe', () => {
    const { fichiers, moteurs } = genererProjetWindows(application(jeu3d('sol.ktx2'), 'windows'), { ...options, medias });
    expect(moteurs).toEqual(['textures']);
    expect(fichiers.get('Essai.csproj')).toContain('natif/dll/$(CibleDllHumalis)/textures_humalis.dll');
    expect(fichiers.get('Essai.csproj')).not.toMatch(/cmake/i);
    expect([...fichiers.keys()].some((chemin) => chemin.startsWith('Natif/textures'))).toBe(false);
    expect(fichiers.get('Humalis/TexturesKtx2.cs')).toContain('DllImport("textures_humalis"');
  });

  it('à la main : construit et copie la DLL avec MSBuild sur Windows et saute CMake ailleurs', () => {
    const { fichiers, diagnostics, moteurs } = genererProjetWindows(application(jeu3d('sol.ktx2'), 'windows'), { ...options, medias, dllALaMain: true });
    expect(moteurs).toEqual([]);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const projet = fichiers.get('Essai.csproj')!;
    expect(projet).toMatch(/<Target Name="ConstruireTexturesHumalis"[^>]+Inputs="[^"]+"[^>]+Outputs="[^"]+"/);
    expect(projet).toContain('Natif/textures/**/*');
    expect(projet).toContain('cmake -S');
    expect(projet).toContain('cmake --build');
    expect(projet).toContain('win-x64');
    expect(projet).toContain('win-arm64');
    expect(projet).toContain('IsOSPlatform(\'Windows\')');
    expect(projet).toContain('Textures KTX2 : construction native ignorée hors Windows.');
    expect(projet).toContain('outils de construction C++ de Visual Studio');
    expect(projet).toContain('<Link>textures_humalis.dll</Link>');
    expect(projet).toContain('<CopyToOutputDirectory>PreserveNewest</CopyToOutputDirectory>');
    expect(projet).toContain('<CopyToPublishDirectory>PreserveNewest</CopyToPublishDirectory>');
    expect(projet).toContain('<ExcludeFromSingleFile>true</ExcludeFromSingleFile>');
    expect(fichiers.get('Humalis/TexturesKtx2.cs')).toContain('DllImport("textures_humalis"');
    expect(fichiers.get('Natif/textures/CMakeLists.txt')).toContain('WINDOWS_EXPORT_ALL_SYMBOLS ON');
    expect(fichiers.get('LISEZMOI.md')).toContain('construisent automatiquement `textures_humalis.dll`');
  });

  it('génère un projet 3D ordinaire sans cible CMake ni dossier natif', () => {
    const { fichiers, diagnostics } = genererProjetWindows(application(jeu3d('sol.png'), 'windows'), options);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(fichiers.get('Essai.csproj')).not.toMatch(/cmake|textures_humalis/i);
    expect([...fichiers.keys()].some((chemin) => chemin.startsWith('Natif/'))).toBe(false);
    expect(fichiers.get('LISEZMOI.md')).not.toContain('CMake');
  });

  it('inclut la DLL publiée dans l’installateur avec le jeu KTX2', () => {
    const { fichiers } = genererProjetWindows(application(jeu3d('sol.ktx2'), 'windows'), { ...options, medias, dllALaMain: true });
    expect(fichiers.get('installateur/Application.wxs')).toContain('Source="$(var.SourceTextures)" Name="textures_humalis.dll"');
    expect(fichiers.get('installateur/Application.wxs')).toContain('<ComponentRef Id="TexturesHumalis" />');
    expect(fichiers.get('publier.ps1')).toContain('-d "SourceTextures=$textures"');
  });
});
