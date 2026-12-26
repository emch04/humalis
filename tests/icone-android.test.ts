import { describe, expect, it } from 'vitest';
import { iconeAdaptativeDuLogo, iconeDuLogo } from '../src/cibles/android/icone.js';
import { decoderPngRgba, encoderPngRgba, toile, type ImageRgba } from '../src/image/png.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';

const ROUGE: [number, number, number, number] = [226, 38, 44, 255];
const carre = (i: ImageRgba, x: number, y: number, l: number, h: number, c: number[]) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + l; a++) i.rgba.set(c, (b * i.largeur + a) * 4); return i; };
const lire = (octets: Buffer | undefined, x: number, y: number) => { const i = decoderPngRgba(octets!)!; return [...i.rgba.slice((y * i.largeur + x) * 4, (y * i.largeur + x) * 4 + 4)]; };

describe('l’icône Android tirée du logo', () => {
  it('un logo sur un fond uni : le fond va au bout de l’icône, le dessin reste dans le cercle sûr', () => {
    // Un dessin blanc qui va presque jusqu'aux coins du logo : le rond d'un lanceur le couperait.
    const i = iconeDuLogo(encoderPngRgba(carre(toile(512, 512, ROUGE), 40, 40, 432, 432, [255, 255, 255, 255])), '#000000')!;
    expect(i.fond).toEqual({ couleur: '#e2262c' });
    const dessin = decoderPngRgba(i.dessin!)!;
    expect([dessin.largeur, dessin.hauteur]).toEqual([432, 432]);
    for (let y = 0; y < 432; y++) for (let x = 0; x < 432; x++) {
      const k = (y * 432 + x) * 4;
      if (dessin.rgba[k + 3]! > 200 && dessin.rgba[k + 1]! > 128 && Math.hypot(x - 215.5, y - 215.5) > 135) throw new Error(`le dessin sort du cercle sûr en ${x}, ${y}`);
    }
    // Les icônes à thème : blanc là où est le dessin, rien sur le fond.
    expect(lire(i.uneCouleur, 216, 216)).toEqual([255, 255, 255, 255]);
    expect(lire(i.uneCouleur, 216, 110)[3]).toBeLessThan(10);
    expect(iconeAdaptativeDuLogo(i)).toContain('<monochrome android:drawable="@mipmap/ic_launcher_une_couleur" />');
  });

  it('un logo déjà arrondi garde son fond, ses coins vides ne comptent pas', () => {
    const logo = toile(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) if (Math.hypot(Math.max(0, 56 - x, x - 199), Math.max(0, 56 - y, y - 199)) <= 56) logo.rgba.set(ROUGE, (y * 256 + x) * 4);
    expect(iconeDuLogo(encoderPngRgba(carre(logo, 96, 96, 64, 64, [255, 255, 255, 255])), '#000000')!.fond).toEqual({ couleur: '#e2262c' });
  });

  it('un logo sans fond : blanc derrière lui, ou la marque s’il est blanc', () => {
    expect(iconeDuLogo(encoderPngRgba(carre(toile(256, 256), 80, 80, 96, 96, [20, 30, 40, 255])), '#0f766e')!.fond).toEqual({ couleur: '#ffffff' });
    expect(iconeDuLogo(encoderPngRgba(carre(toile(256, 256), 80, 80, 96, 96, [255, 255, 255, 255])), '#0f766e')!.fond).toEqual({ couleur: '#0f766e' });
  });

  it('un dégradé ou une photo : l’image va au bout de l’icône, sans couture', () => {
    const logo = toile(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) logo.rgba.set([x, y, 128, 255], (y * 256 + x) * 4);
    const i = iconeDuLogo(encoderPngRgba(logo), '#000000')!;
    expect(i.dessin).toBeUndefined();
    const fond = (i.fond as { image: Buffer }).image;
    expect(lire(fond, 0, 216)[3]).toBe(255);
    expect(lire(fond, 0, 216)[0]).toBeLessThan(5);
    expect(lire(fond, 431, 216)[0]).toBeGreaterThan(250);
  });

  it('un fichier illisible ne donne rien : le logo reste tel quel', () => {
    expect(iconeDuLogo(Buffer.from('pas un png'), '#000000')).toBeUndefined();
  });

  it('le projet porte les couches, et garde le logo entier', () => {
    const logo = encoderPngRgba(carre(toile(128, 128, ROUGE), 40, 40, 48, 48, [255, 255, 255, 255])).toString('base64');
    const { application } = compiler('site :\n    nom "Essai"\n    logo "./logo.png"\npage "accueil" :\n    titre "A"\n');
    const { fichiers } = genererProjetAndroid(application!, { nom: 'Essai', source: 'a.humalis', images: new Map([['./logo.png', logo]]) } as never);
    for (const f of ['mipmap-anydpi-v26/ic_launcher.xml', 'mipmap-xxxhdpi/ic_launcher.png', 'mipmap-xxxhdpi/ic_launcher_dessin.png', 'mipmap-xxxhdpi/ic_launcher_une_couleur.png']) expect(fichiers.has(`app/src/main/res/${f}`), f).toBe(true);
    expect(fichiers.get('app/src/main/res/values/ic_launcher_background.xml')).toContain('#e2262c');
  });

  it('la barre du haut montre le dessin en blanc, à sa taille, jamais un rond vide', () => {
    const i = iconeDuLogo(encoderPngRgba(carre(toile(512, 512, ROUGE), 156, 206, 200, 100, [255, 255, 255, 255])), '#000000')!;
    const n = decoderPngRgba(i.notification!)!;
    expect([n.largeur, n.hauteur]).toEqual([96, 96]);
    // Le dessin remplit la largeur utile, et le fond du logo reste transparent.
    expect(lire(i.notification, 48, 48)).toEqual([255, 255, 255, 255]);
    expect(lire(i.notification, 10, 48)[3]).toBeGreaterThan(200);
    expect(lire(i.notification, 85, 48)[3]).toBeGreaterThan(200);
    expect(lire(i.notification, 48, 12)[3]).toBeLessThan(10);
    expect(lire(i.notification, 2, 48)[3]).toBeLessThan(10);
  });

  it('chaque notification porte cette icône ; sans dessin détachable, une cloche', () => {
    const source = ['site :', '    nom "Essai"', '    logo "./logo.png"', '', 'serveur "alertes" :', '    donnee alerte :', '        texte : texte', '    route "alertes" :', '        connecte peut lire alerte', '',
      'page "accueil" :', '    titre "A"', '    bouton "Activer"', '    quand l\'utilisateur clique sur "Activer" :', '        activer notifications', ''].join('\n');
    const produire = (logo: Buffer | undefined) => genererProjetAndroid(pourLaCible(compiler(source).application!, 'android'), { nom: 'Essai', source: 'a.humalis', images: new Map(logo ? [['./logo.png', logo.toString('base64')]] : []) } as never).fichiers;
    const avec = produire(encoderPngRgba(carre(toile(128, 128, ROUGE), 40, 40, 48, 48, [255, 255, 255, 255])));
    expect(avec.has('app/src/main/res/drawable-xxxhdpi/ic_notification.png')).toBe(true);
    expect(avec.has('app/src/main/res/drawable/ic_notification.xml')).toBe(false);
    const degrade = toile(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) degrade.rgba.set([x * 2, y * 2, 0, 255], (y * 128 + x) * 4);
    // Une application sans notification n'emporte pas d'icône pour elles.
    const sans = genererProjetAndroid(compiler('page "accueil" :\n    titre "A"\n').application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers;
    expect([...sans.keys()].filter((f) => f.includes('ic_notification'))).toEqual([]);
    for (const f of [produire(encoderPngRgba(degrade)), produire(undefined)]) {
      expect(f.get('app/src/main/res/drawable/ic_notification.xml')).toContain('<vector');
      expect(f.has('app/src/main/res/drawable-xxxhdpi/ic_notification.png')).toBe(false);
    }
  });
});
