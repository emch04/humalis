import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { ONDE_JS } from '../src/cibles/commun/onde-web.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { projetWeb } from './revue-400/aide-z7.js';

// « audio … avec onde », « onde du micro », « annuler l'enregistrement ».

const PROGRAMME = [
  'page "voix" :', '    titre "Voix"', '    variable note = rien', '    bouton "Parler"', '    bouton "Jeter"',
  '    si un enregistrement est en cours :', '        onde du micro',
  "    quand l'utilisateur clique sur \"Parler\" :", '        enregistrer audio dans note sans fenetre',
  "    quand l'utilisateur clique sur \"Jeter\" :", "        annuler l'enregistrement",
  '    si note n\'est pas rien :', '        audio note.apercu avec onde et description "Ta note"',
  '    audio "cloche.mp3" avec onde et boucle et description "La cloche"',
].join('\n');
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
const page = (corps: string) => `page "p" :\n    titre "P"\n${corps}`;

describe('les phrases', () => {
  it('se lisent, et disent ce qu’elles font', () => {
    const { application, diagnostics } = compiler(PROGRAMME);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const lu = JSON.stringify(application);
    expect(lu.match(/"onde":true/g)).toHaveLength(2);
    expect(lu).toContain('"genre":"ondeMicro"');
    expect(lu).toContain('"operation":"annulerEnregistrement"');
  });
  it('« onde » reste un nom pour une variable, et un nom de style', () => {
    expect(erreurs(page('    variable onde = "a"\n    texte onde'))).toEqual([]);
  });
  it('« avec onde » est pour un son ; la description reste demandée', () => {
    expect(erreurs(page('    texte "a" avec onde')).join()).toContain('onde');
    expect(erreurs(page('    audio "cloche.mp3" avec onde')).join()).toContain('décrivez');
  });
});

describe('le code produit pour le web', () => {
  const f = projetWeb(PROGRAMME);
  const code = [...f.entries()].find(([n, c]) => n.endsWith('.js') && String(c).includes('ondeDuMicro()') && !n.endsWith('onde.js'))?.[1] as string;
  it('emploie le module, et lui seul remplace le lecteur du navigateur', () => {
    expect(code).toMatch(/import \{ [^}]*lecteurOnde[^}]* \} from '\.\.?\/(?:humalis\/)?onde\.js'/);
    expect(code).toContain('annulerEnregistrement();');
    expect(code).not.toContain('<audio');
    expect(String(f.get('src/humalis/onde.js'))).toBe(ONDE_JS);
    expect(String(f.get('src/humalis/styles.css'))).toContain('.humalis-lecteur-onde {');
  });
  it('sans ces phrases, rien ne change : le lecteur du navigateur, aucun module de plus', () => {
    const avant = projetWeb(page('    audio "cloche.mp3" avec description "La cloche"'));
    expect(avant.has('src/humalis/onde.js')).toBe(false);
    expect([...avant.values()].join('\n')).toContain('<audio');
    expect(String(avant.get('src/humalis/styles.css'))).not.toContain('lecteur-onde');
  });
});

describe('les cibles natives, en attendant leur dessin', () => {
  const produire = { apple: genererProjetApple, android: genererProjetAndroid, windows: genererProjetWindows };
  it.each(['apple', 'android', 'windows'] as const)('%s : compile, jette l’enregistrement, et dit ce qui n’est pas dessiné', (cible) => {
    const { fichiers, diagnostics } = produire[cible](compiler(PROGRAMME).application!, { nom: 'Essai', source: 'a.humalis' } as never);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const avertis = diagnostics.filter((d) => d.gravite === 'avertissement').map((d) => d.message).join();
    expect(avertis).toContain('« onde du micro »');
    expect(avertis).toContain('« avec onde »');
    expect([...fichiers.values()].join('\n')).toMatch(cible === 'windows' ? /EnregistrementSansFenetre\.Annuler\(\)/ : /EnregistrementHumalis(?:\.commun)?\.jeter\(\)/);
  });
});

describe('le lecteur et l’onde, en marche', () => {
  /** Le module, avec juste ce qu'il touche d'un navigateur. */
  function charger() {
    class Noeud extends EventTarget {
      enfants: Noeud[] = []; dataset: Record<string, string> = {}; attributs: Record<string, string> = {}; style = { setProperty() {} }; className = ''; textContent = ''; innerHTML = ''; hidden = false;
      appendChild(n: Noeud) { this.enfants.push(n); return n; }
      append(...n: Noeud[]) { this.enfants.push(...n); }
      setAttribute(c: string, v: string) { this.attributs[c] = v; }
      removeAttribute(c: string) { delete this.attributs[c]; }
      toggleAttribute() {}
    }
    class Son extends Noeud {
      static dernier: Son; paused = true; ended = false; duration = 8; currentTime = 0; loop = false; src = '';
      constructor() { super(); Son.dernier = this; }
      async play() { this.paused = false; this.ended = false; this.dispatchEvent(new Event('play')); }
      pause() { if (!this.paused) { this.paused = true; this.dispatchEvent(new Event('pause')); } }
      load() {}
      auBout() { this.ended = true; this.currentTime = 8; this.pause(); this.dispatchEvent(new Event('ended')); }
    }
    const monde: Record<string, unknown> = {}, fermer: (() => void)[] = [];
    const code = ONDE_JS.replace(/^import .*$/m, '').replace(/^export /gm, '');
    const module = new Function('globalThis', 'document', 'Audio', 'nettoyer', 'requestAnimationFrame', 'cancelAnimationFrame', `${code}\nreturn { lecteurOnde, ondeDuMicro };`)(
      monde, { documentElement: { lang: 'fr' }, createElement: () => new Noeud() }, Son, (f: () => void) => fermer.push(f), () => 0, () => {},
    ) as { lecteurOnde: (a: string, d: string, b?: boolean) => Noeud; ondeDuMicro: () => Noeud };
    return { ...module, monde, fermer, Son };
  }
  it('lu jusqu’au bout, il le dit ; en pause, non ; relu, il l’oublie', async () => {
    const { lecteurOnde, Son } = charger();
    const zone = lecteurOnde('/a.mp3', 'A'), son = Son.dernier;
    await son.play();
    son.pause();
    expect('fini' in zone.dataset).toBe(false);
    await son.play();
    son.auBout();
    expect('fini' in zone.dataset).toBe(true);
    expect(son.currentTime).toBe(0);
    await son.play();
    expect('fini' in zone.dataset).toBe(false);
  });
  it('un seul son à la fois, et « jouer le son x » trouve son lecteur jusqu’à la fermeture', async () => {
    const { lecteurOnde, Son, monde, fermer } = charger();
    lecteurOnde('/a.mp3', 'A');
    const premier = Son.dernier;
    lecteurOnde('/b.mp3', 'B');
    const second = Son.dernier, connus = monde.humalisOndes as Map<string, { jouer: () => Promise<void> }>;
    await connus.get('/a.mp3')!.jouer();
    await connus.get('/b.mp3')!.jouer();
    expect([premier.paused, second.paused]).toEqual([true, false]);
    for (const f of fermer) f();
    expect([second.paused, connus.size]).toEqual([true, 0]);
  });
  it('l’onde du micro ne se montre que pendant l’écoute', () => {
    const { ondeDuMicro, monde } = charger();
    const zone = ondeDuMicro(), dire = monde.humalisMicro as (e: unknown) => void;
    expect(zone.hidden).toBe(true);
    dire({ attente: true });
    expect(zone.hidden).toBe(false);
    dire(null);
    expect(zone.hidden).toBe(true);
  });
});
