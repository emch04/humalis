import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWeb, styles } from '../src/cibles/web/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { lireCible } from '../src/analyse/navigation.js';
import { prefixesEnPremier } from '../src/cibles/web/prefixes-css.js';
import { programme } from './analyse/aide.js';

// Deux défauts trouvés en mettant en ligne un site vitrine, le 1er décembre 2026.

const sansErreur = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r;
};

// Le compresseur de CSS de Vite (lightningcss), quand il est installé : il fait partie de Vite, pas de Humalis.
const compresseur = (() => {
  try {
    return createRequire(import.meta.url)('lightningcss') as { transform: (o: { filename: string; code: Uint8Array; minify: boolean }) => { code: Uint8Array } };
  } catch {
    return undefined;
  }
})();
const compresser = (css: string) => new TextDecoder().decode(compresseur!.transform({ filename: 'styles.css', code: new TextEncoder().encode(css), minify: true }).code);

/** La position de la propriété standard (pas celle qui commence par -webkit-). */
const standard = (css: string, propriete: string) => css.search(new RegExp(`(?<![-\\w])${propriete}\\s*:`));

describe('1. le flou de « fond translucide » survit à la compression du CSS', () => {
  it('Humalis écrit -webkit-backdrop-filter avant backdrop-filter', () => {
    const css = styles();
    const regle = css.split('\n').find((l) => l.startsWith('.humalis-fond-translucide'))!;
    expect(regle).toContain('-webkit-backdrop-filter: blur(16px)');
    expect(regle.indexOf('-webkit-backdrop-filter')).toBeLessThan(standard(regle, 'backdrop-filter'));
  });

  it.skipIf(!compresseur)('compressé comme par Vite, il reste la propriété standard (celle de Chrome)', () => {
    const regle = styles().split('\n').find((l) => l.startsWith('.humalis-fond-translucide'))!;
    expect(standard(compresser(regle), 'backdrop-filter')).toBeGreaterThan(-1);
  });

  it('le CSS de l’auteur dans l’ordre fautif est remis dans le bon ordre, sans rien changer d’autre', () => {
    expect(prefixesEnPremier('.entete { backdrop-filter: blur(8px); color: red; -webkit-backdrop-filter: blur(8px); }')).toBe(
      '.entete { -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); color: red; }',
    );
    // Dernière déclaration sans point-virgule, plusieurs lignes, plusieurs règles.
    expect(prefixesEnPremier('.a {\n  backdrop-filter: blur(4px);\n  -webkit-backdrop-filter: blur(4px)\n}\n.b { -webkit-backdrop-filter: none; backdrop-filter: none; }')).toBe(
      '.a {\n  -webkit-backdrop-filter: blur(4px);\n  backdrop-filter: blur(4px)\n}\n.b { -webkit-backdrop-filter: none; backdrop-filter: none; }',
    );
    // Dans une règle @media, et avec un point-virgule dans une adresse ou une chaîne.
    expect(prefixesEnPremier('@media (min-width: 40rem) { .c { mask: url("data:image/svg+xml;utf8,<svg/>"); -webkit-mask: url("data:image/svg+xml;utf8,<svg/>"); } }')).toBe(
      '@media (min-width: 40rem) { .c { -webkit-mask: url("data:image/svg+xml;utf8,<svg/>"); mask: url("data:image/svg+xml;utf8,<svg/>"); } }',
    );
    // Un CSS déjà dans le bon ordre, ou sans préfixe, revient tel quel.
    const bon = '/* { ; } */\n.d { -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px); content: "a;b{c}"; }\n';
    expect(prefixesEnPremier(bon)).toBe(bon);
  });

  it('le projet web et le moteur natif recopient le CSS de l’auteur dans le bon ordre', () => {
    const source = programme(
      'utiliser style "./site.css"',
      '',
      'style :',
      '>.entete { backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }',
      '',
      'page "accueil" :',
      '>titre "Bienvenue"',
    );
    const application = sansErreur(source).application!;
    const fichiersStyle = new Map([['./site.css', '.barre { backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }\n']]);
    const web = genererProjetWeb(application, { nom: 'essai', source: 'essai.humalis', fichiersStyle } as never);
    const moteur = genererProjetMoteur(application, { nom: 'essai', source: 'essai.humalis', fichiersStyle } as never);
    for (const [nom, fichiers] of [['web', web], ['moteur', moteur]] as const) {
      const enLigne = fichiers.get('src/styles/style.css')!;
      const fichier = fichiers.get('src/styles/site.css')!;
      expect(enLigne.indexOf('-webkit-backdrop-filter'), nom).toBeLessThan(standard(enLigne, 'backdrop-filter'));
      expect(fichier.indexOf('-webkit-backdrop-filter'), nom).toBeLessThan(standard(fichier, 'backdrop-filter'));
    }
  });
});

describe('2. un lien vers un fichier du site reste un lien vers ce fichier', () => {
  const SITE = programme(
    'page "accueil" :',
    '>lien "Télécharger le logo" vers "/images/logo.svg"',
    '>lien "Le dossier de presse" vers "/documents/presse-2026.pdf"',
    '>lien "Contact" vers "contact"',
    '',
    'page "contact" :',
    '>titre "Contact"',
  );

  it('« /images/logo.svg » est une adresse de fichier, pas une page', () => {
    for (const fichier of ['/images/logo.svg', '/logo.png', '/photos/equipe.JPG', '/documents/presse-2026.pdf', '/archives/site.zip', '/documents/guide.pdf#page=2']) {
      expect(lireCible(fichier), fichier).toEqual({ externe: true });
    }
    // Une page, une page avec ancre et une adresse sans extension restent des pages.
    expect(lireCible('contact')).toEqual({ page: 'contact' });
    expect(lireCible('carte#desserts')).toEqual({ page: 'carte', ancre: 'desserts' });
    expect(lireCible('/a-propos')).toEqual({ page: '/a-propos' });
  });

  it('sans avertissement « la page … n’existe pas »', () => {
    const r = sansErreur(SITE);
    expect(r.diagnostics.filter((d) => /n'existe pas/.test(d.message))).toEqual([]);
  });

  it('le lien produit garde l’adresse telle quelle', () => {
    const application = sansErreur(SITE).application!;
    const web = [...genererProjetWeb(application, { nom: 'essai', source: 'essai.humalis' } as never).values()].join('\n');
    expect(web).toContain('href="/images/logo.svg"');
    expect(web).toContain('href="/documents/presse-2026.pdf"');
    expect(web).not.toContain('images_logo_svg');
    const moteur = [...genererProjetMoteur(application, { nom: 'essai', source: 'essai.humalis' } as never).values()].join('\n');
    expect(moteur).toContain('href="/images/logo.svg"');
    expect(moteur).not.toContain('images_logo_svg');
  });
});

describe('un lien vers un fichier du site, dans une application native', () => {
  const avec = (site: string) => compiler(`${site}page "accueil" :\n    titre "A"\n    lien "Logo" vers "/images/logo.svg"\n`).application!;

  it('ouvre le fichier à l’adresse du site, sinon celle du serveur ; sans adresse de site, le compilateur prévient', async () => {
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    const { genererProjetAndroid } = await import('../src/cibles/android/projet.js');
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    for (const [nom, generer] of [['Apple', genererProjetApple], ['Android', genererProjetAndroid], ['Windows', genererProjetWindows]] as const) {
      const sans = generer(avec(''), { nom: 'a', source: 'a.humalis' });
      expect(sans.diagnostics.map((d) => d.message).join('\n')).toContain(`dans l'application ${nom}, « /images/logo.svg » s'ouvre sur le serveur`);
      const site = generer(avec('site :\n    nom "Essai"\n    adresse "https://exemple.fr/"\n\n'), { nom: 'a', source: 'a.humalis' });
      expect(site.diagnostics.filter((d) => d.message.includes('/images/logo.svg'))).toEqual([]);
      const code = [...site.fichiers.values()].join('\n');
      expect(code).toContain('https://exemple.fr');
    }
    const apple = [...genererProjetApple(avec(''), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(apple).toContain('let complete = propre.hasPrefix("/") && !propre.hasPrefix("//") ? site + propre : propre');
  }, 60_000);
});
