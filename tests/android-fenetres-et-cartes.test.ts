import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

// Retours d'une vraie tablette : une carte se touche partout et pas seulement sur son mot, une fenêtre et une liste plus hautes que
// l'écran défilent, et tourner l'appareil ne vide rien.
const SOURCE = `utiliser style "./e.css"

page "accueil" dessinee pour 1138 par 711 :
    variable dit = "rien"
    texte dit
    pour chaque n dans ["un", "deux"] :
        bloc avec style "carte" :
            bloc avec style "titre" :
                bouton n avec nom "ouvrir"
                quand l'utilisateur clique sur "ouvrir" :
                    changer dit par n
            texte "Toute la carte répond"
    bouton "Ajouter" avec nom "ajouter"
    quand l'utilisateur clique sur "ajouter" :
        montrer "Ajouter une clé"
    fenetre "Ajouter une clé" :
        liste deroulante "Service" parmi ["A", "B", "C"]
`;
const CSS = '.carte { position:relative; padding:16px; } .carte button::after { content:""; position:absolute; inset:0; }';
const { application, diagnostics } = compiler(SOURCE);
const fichiers = new Map([...(genererProjetAndroid(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) } as never) as unknown as { fichiers: Map<string, unknown> }).fichiers].map(([c, t]) => [c, String(t)]));
const lire = (fin: string) => [...fichiers].find(([c]) => c.endsWith(fin))?.[1] ?? '';

describe('Android, pages dessinées', () => {
  it('la source est juste', () => expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]));
  it('la carte se sait positionnée, et la zone vide du bouton la rejoint', () => {
    expect([...fichiers.values()].join('\n')).toMatch(/\\?"re\\?":true/);
    expect(lire('/Dessin.kt')).toMatch(/carte\.noeud !== LocalNoeudDessin\.current && !style\.seVoit[\s\S]*carte\.zones\.add\(zone\)/);
  });
  it('une fenêtre plus haute que l\'écran défile, une liste aussi', () => {
    const d = lire('/Dessin.kt');
    expect(d.slice(d.indexOf('fun FenetreDessinee'))).toMatch(/verticalScroll\(defilement\)/);
    expect(d).toMatch(/DropdownMenu\(ouvert, fermer, auToucherDesCouches\(\)\.heightIn\(max = /);
  });
  it('tourner l\'appareil ne relance pas l\'application', () => {
    expect(lire('AndroidManifest.xml')).toMatch(/configChanges="orientation\|screenSize/);
  });
  it.skipIf(manqueCompose())('le Kotlin produit se compile', () => expect(compilerCompose(fichiers as never)).toEqual([]), 300_000);
});
