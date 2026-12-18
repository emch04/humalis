import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 76, la vraie structure du Coffre : dans une boucle, « .lieu » contient deux textes sous des « si » imbriqués,
 * puis, sous « si v.valeurPresente », un composant qui garde des données (sa vue à part) : un bouton et une fenêtre.
 * Le bouton tout le CSS remet à « min-width:0 » (« button { min-width:0 } ») : il ne doit pas couper son mot, et la date
 * n'est la dernière (alignée à droite) que si le composant est absent.
 */
const SOURCE_POUR = (dessin: string) => programme('utiliser style "./page.css"', '',
  'type version :', '>version : nombre', '>creeLe : texte', '>valeurPresente : booleen', '>retireLe : texte ou rien', '',
  'composant "AfficherVersion" :', '>parametre v', '>variable valeur_vue = ""', '>calcul copie_v = v',
  '>bouton "Afficher" avec nom "afficher_version" et style "bouton"', '>quand l\'utilisateur clique sur "afficher_version" :', '>>montrer "Afficher la valeur"',
  '>fenetre "Afficher la valeur" :', '>>texte "{valeur_vue}"', '',
  `page "accueil" dessinee pour ${dessin} :`, '>variable versions_lues = [version avec version 12 et creeLe "13 novembre 2025" et valeurPresente vrai et retireLe rien]', '>titre "Coffre"',
  '>pour chaque v dans versions_lues :',
  '>>bloc avec style "lieu" :',
  '>>>si v.retireLe est rien :', '>>>>texte "Version {v.version}, en service"', '>>>sinon :', '>>>>texte "Version {v.version}"',
  '>>>si v.valeurPresente est faux :', '>>>>texte "{v.creeLe}, valeur effacée"', '>>>sinon :', '>>>>texte "{v.creeLe}"',
  '>>>si v.valeurPresente :', '>>>>AfficherVersion avec v v');
const SOURCE = SOURCE_POUR('1440 par 900');
const CSS = [
  '.humalis-bloc, input, button { min-width:0; }',
  '.lieu { display:flex; justify-content:space-between; gap:12px; padding:9px 0; }',
  '.lieu > p:first-child { flex:none; }',
  '.lieu > p:last-child { color:#636368; text-align:right; overflow-wrap:anywhere; min-width:0; }',
  '.lieu p { overflow-wrap:anywhere; }',
  '.humalis-page .bouton { display:inline-flex; min-height:44px; padding:0 18px; }',
].join('\n');

const c = compiler(SOURCE);
const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });
const tout = [...fichiers].filter(([n, t]) => /\.swift$/.test(n) && typeof t === 'string').map(([, t]) => String(t)).join('\n');
const dessin = String(fichiers.get('Essai/Humalis/Dessin.swift'));
const styles = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as { ta?: string; ins?: boolean }]));
const lignes = tout.split('\n');
const apres = (texte: string) => lignes[lignes.findIndex((l) => l.includes(texte)) + 1]!;
const refs = (l: string) => [...l.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => styles.get(m[1]!)!);

describe('le Coffre : la ligne d’une version', () => {
  it('compile', () => expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]));

  it('le bouton du composant ne rétrécit pas sous son mot, même avec « min-width:0 »', () => {
    const bouton = lignes.find((l) => l.includes('.itemHumalis(') && lignes[lignes.indexOf(l) + 1]?.includes('afficher_version'))!;
    expect(refs(bouton).every((s) => s.ins === true)).toBe(true);
  });

  it('la date suit « v.valeurPresente » : à gauche avec le bouton, à droite sans lui', () => {
    const date = apres('Text(verbatim: "\\(v.creele)")');
    expect(date.toLowerCase()).toContain('valeurpresente');
    const alignements = refs(date).map((s) => s.ta ?? 'gauche');
    expect(alignements).toContain('e');
    expect(alignements).toContain('gauche');
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('affichée sur Mac en 402 points : « Afficher » garde sa largeur naturelle, la date passe à la ligne', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-coffre-'));
    try {
      // Dessinée pour 402 points : sur Mac, l'échelle vaut 1 dans une fenêtre de 402, comme la largeur de l'iPhone.
      // La ligne resserrée à 320 points : comme dans la carte du Coffre sur iPhone, la place manque.
      const etroit = genererProjetApple(compiler(SOURCE_POUR('402 par 900')).application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', `${CSS}\n.lieu { width:320px; }`]]) }).fichiers;
      const sources: string[] = [];
      for (const [nom, contenu] of etroit) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        // Une mesure en arrière-plan : la taille de chaque élément une fois posé.
        const ecrit = contenu.replace(/(\.accessibilityIdentifier\("(afficher_version|texte_ligne_\d+)"\))/g, '$1.background(GeometryReader { g in Color.clear.onAppear { print("$2", Int(g.size.width), Int(g.size.height)) } })');
        const chemin = join(d, nom);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, ecrit);
        sources.push(chemin);
      }
      const principal = (largeur: number) => `import SwiftUI\nimport AppKit\nMainActor.assumeIsolated {\n    NSApplication.shared.setActivationPolicy(.prohibited)\n    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: ${largeur}, height: 900), styleMask: [.titled], backing: .buffered, defer: false)\n    fenetre.contentView = NSHostingView(rootView: PageAccueil())\n    fenetre.orderFront(nil)\n    RunLoop.main.run(until: Date().addingTimeInterval(1.5))\n}\n`;
      const lancer = (largeur: number) => {
        writeFileSync(join(d, 'main.swift'), principal(largeur));
        const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
        expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error')).slice(0, 5).join('\n')).toBe(0);
        return spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      };
      const sortie = lancer(402);
      const mesure = (id: string) => (new RegExp(`^${id} (\\d+) (\\d+)`, 'm').exec(sortie) ?? []).slice(1).map(Number);
      // Le bouton à l'aise mesure 95 points : à l'étroit, il les garde, son mot entier (il s'étire en hauteur avec la ligne,
      // comme sur le site) ; c'est un texte de la ligne qui passe sur plusieurs lignes.
      const [lb] = mesure('afficher_version');
      expect(lb).toBeGreaterThanOrEqual(90);
      const textes = [...sortie.matchAll(/^texte_ligne_\d+ (\d+) (\d+)$/gm)].map((m) => Number(m[2]));
      expect(textes.some((h) => h >= 40)).toBe(true);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 900_000);
});
