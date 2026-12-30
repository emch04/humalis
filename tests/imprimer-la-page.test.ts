import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { avecSwift } from './aide-serveur-natif.js';

// « imprimer la page » : la page affichée part à la fenêtre d'impression du système, sur le web et dans une page dessinée.
const page = (action: string, dessin = ' dessinee pour 800 par 600') => `page "accueil"${dessin} :\n    titre "Bulletin"\n    bouton "Imprimer"\n    quand l'utilisateur clique sur "Imprimer" :\n        ${action}\n`;
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const options = { nom: 'Essai', source: 'a.humalis' };
const texte = (f: ReadonlyMap<string, unknown>) => [...f.values()].filter((x): x is string => typeof x === 'string').join('\n');

describe('« imprimer la page »', () => {
  it('se lit dans un clic ; tout autre complément est expliqué', () => {
    expect(erreurs(page('imprimer la page'))).toEqual([]);
    for (const faux of ['imprimer', 'imprimer facture', 'imprimer "Bonjour"', 'imprimer la facture', 'imprimer la page 2']) expect(erreurs(page(faux))[0]).toMatch(/^5 : on imprime la page affichée, entière : imprimer la page/);
  });
  it('demande le geste de la personne', () => {
    expect(erreurs('page "a" :\n    titre "A"\n    imprimer la page\n')[0]).toContain('« imprimer la page » demande un geste');
    expect(erreurs('page "a" :\n    titre "A"\n    quand la page se charge :\n        imprimer la page\n')[0]).toContain('personne n’a rien demandé');
    expect(erreurs('page "a" :\n    titre "A"\n    apres 3 secondes :\n        imprimer la page\n')[0]).toContain('minuterie');
  });
  it('web : la fenêtre du navigateur', () => {
    expect(texte(genererProjetMoteur(compiler(page('imprimer la page', '')).application!, options as never) as never)).toContain('window.print()');
  });
  it('une page que le CSS ne dessine pas est refusée sur Apple, Android et Windows, avec la correction', () => {
    const { application } = compiler(page('imprimer la page', ''));
    for (const [cible, produire] of [['Apple', genererProjetApple], ['Android', genererProjetAndroid], ['Windows', genererProjetWindows]] as const) {
      expect(produire(application!, options).diagnostics).toContainEqual(expect.objectContaining({ gravite: 'erreur', ligne: 5, message: expect.stringContaining(`sur ${cible} demande une page dessinée`) }));
    }
  });
  it('sans « imprimer la page » ni « @media print », rien n’est prêt pour le papier', () => {
    expect(texte(genererProjetApple(compiler(page('afficher "A"')).application!, options).fichiers)).toContain('static let imprimable = false');
    expect(texte(genererProjetApple(compiler(page('imprimer la page')).application!, options).fichiers)).toContain('static let imprimable = true');
  });
  it('Windows : le bouton et Ctrl + P', () => {
    const code = texte(genererProjetWindows(compiler(page('imprimer la page')).application!, options).fichiers);
    expect(code).toContain('ImpressionHumalis.Imprimer();');
    expect(code).toContain('(Dessin.Impression, Dessin.Imprimable) = (false, true)');
  });
  it.skipIf(!avecSwift).each(['macosx', 'iphonesimulator'])('Apple (%s) compile, menu du Mac compris', (sdk) => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-imprimer-'));
    try {
      const sources = [...genererProjetApple(compiler(page('imprimer la page')).application!, options).fichiers].filter(([n, t]) => /\.swift$/.test(n) && typeof t === 'string').map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, t as string); return f; });
      const chemin = spawnSync('xcrun', ['--sdk', sdk, '--show-sdk-path'], { encoding: 'utf8' }).stdout.trim();
      const c = spawnSync('swiftc', ['-typecheck', '-parse-as-library', '-swift-version', '6', '-sdk', chemin, ...(sdk === 'macosx' ? [] : ['-target', 'arm64-apple-ios17.0-simulator']), '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 300_000 });
      expect(c.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
  it.skipIf(manqueCompose() !== null)('Android compile', () => {
    expect(compilerCompose(genererProjetAndroid(compiler(page('imprimer la page')).application!, options).fichiers)).toEqual([]);
  }, 400_000);
});
