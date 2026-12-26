import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { pageJouable } from './aide-page-web.js';
import { programme } from './analyse/aide.js';

/**
 * Le réseau manque à l'ouverture d'une page : « si erreur » écrit « Impossible de charger ». Il revient : la page se relit seule, et
 * cette phrase ne reste pas à côté de la liste revenue. Le programme n'a rien à écrire pour cela.
 */
const source = (base: string, ...suite: string[]) => programme(
  'source "atelier" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '>delai 2 secondes', '>enveloppe ""', '>erreur dans "message"',
  '>donnee avis :', '>>titre : texte', '>donnee lot :', '>>avis : liste de avis', '>route "avis" :', '>>lire un lot', '>route "avis/:id/lue" :', '>>creer avis', '',
  "pages gardees sur l'appareil", '', 'variable annonce = "" avec partagee', '',
  'page "accueil" :', '>titre "Accueil"', '>variable lot = rien', '>variable refus = ""', '>variable essais = 0',
  '>quand la page se charge :', '>>essayer :', '>>>envoyer requete vers "avis" de la source "atelier" dans lot', ...suite, '>>si erreur :', '>>>changer refus par raison', '>>>changer annonce par "coupé"',
  '>texte refus', '>texte annonce', ">si lot n'est pas rien :", '>>pour chaque recu dans lot.avis :', '>>>texte recu.titre',
);
let s: ServeurCoupe, ecouteurs = new Map<string, (() => void)[]>();
const vrai = globalThis.fetch;
beforeEach(async () => {
  s = await serveurCoupe();
  ecouteurs = new Map();
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('addEventListener', (nom: string, f: () => void) => void ecouteurs.set(nom, [...(ecouteurs.get(nom) ?? []), f]));
});
afterEach(async () => { vi.unstubAllGlobals(); globalThis.fetch = vrai; await s.couper().catch(() => {}); });

const ouvrir = async (...suite: string[]) => {
  globalThis.fetch = vrai;
  const p = await pageJouable(source(s.base, ...suite), () => ({}), 'accueil', undefined, { cookie: () => 'qui=ada', garde: new Map() });
  const partages = (await import(/* @vite-ignore */ p.adresses.partages)) as Record<string, { v: unknown }>;
  await p.preparer();
  return { p, annonce: partages.annonce! };
};

describe('un chargement refait au retour du réseau', () => {
  it('efface ce que son « si erreur » avait écrit', async () => {
    const { p, annonce } = await ouvrir();
    await s.couper();
    await p.charger();
    expect(p.valeur('refus')).not.toBe('');
    expect(annonce.v).toBe('coupé');
    await s.rallumer();
    await vi.waitFor(() => expect(p.valeur('refus')).toBe(''), 9000);
    expect(annonce.v).toBe('');
    expect((p.valeur('lot') as { avis: unknown[] }).avis).toHaveLength(3);
  }, 25_000);
  const MARQUER = ['>>>envoyer requete vers "avis/a1/lue" de la source "atelier" avec titre = "vu"', '>>>changer essais par essais + 1'];
  it('même quand il envoie quelque chose : coupé avant, il se refait en entier, et l’envoi part une seule fois', async () => {
    const { p } = await ouvrir(...MARQUER);
    await s.couper();
    await p.charger();
    expect(p.valeur('refus')).not.toBe('');
    s.neuf();
    await s.rallumer();
    await vi.waitFor(() => expect([p.valeur('refus'), p.valeur('essais')]).toEqual(['', 1]), 9000);
    await new Promise((fin) => setTimeout(fin, 500));
    expect(s.recus.filter((r) => r.methode === 'POST')).toHaveLength(1);
  }, 25_000);
  it('son envoi déjà parti, il ne se refait pas : rien n’est envoyé deux fois', async () => {
    const { p } = await ouvrir(...MARQUER);
    await p.charger();
    expect(p.valeur('essais')).toBe(1);
    await s.couper();
    for (const f of ecouteurs.get('offline') ?? []) f();
    await s.rallumer();
    for (const f of ecouteurs.get('online') ?? []) f();
    await new Promise((fin) => setTimeout(fin, 2500));
    expect(s.recus.filter((r) => r.methode === 'POST')).toHaveLength(1);
    expect(p.valeur('essais')).toBe(1);
  }, 25_000);
  it('réussi du premier coup, il ne touche pas à ce qu’une autre page avait écrit', async () => {
    const { p, annonce } = await ouvrir();
    annonce.v = 'venue d’ailleurs';
    await p.charger();
    expect(annonce.v).toBe('venue d’ailleurs');
  }, 25_000);
  it('vaut pour les applications, sans rien écrire deux fois quand le programme sert à plusieurs cibles', () => {
    const { application } = compiler(source('https://api.exemple.fr'));
    const o = { nom: 'Essai', source: 'a.humalis' } as never;
    const tout = (f: Map<string, unknown>, fin: string) => [...f].filter(([n]) => n.endsWith(fin)).map(([, c]) => String(c)).join('\n');
    const produits = [
      tout(genererProjetApple(pourLaCible(application!, 'apple'), o).fichiers, '.swift'),
      tout(genererProjetAndroid(pourLaCible(application!, 'android'), o).fichiers, '.kt'),
      tout(genererProjetWindows(pourLaCible(application!, 'windows'), o).fichiers, '.cs'),
    ];
    for (const code of produits) expect([...code.matchAll(/echecDuChargement\w*(?: = true|\.Ecrire\(true\))/g)].length, code.slice(0, 80)).toBe(1);
  });
});
