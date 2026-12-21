/**
 * Un même message affiché plusieurs fois de suite (trois clics sur « Envoyer » d'un formulaire incomplet) : il ne
 * s'empile pas. Le message déjà à l'écran reste seul, son délai repart de zéro, il porte un instant la classe
 * « humalis-message-repete » (que le CSS peut animer), et les lecteurs d'écran l'entendent de nouveau.
 * Le site (moteur) et le site statique emploient le même script : il est joué ici dans un petit faux document.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MESSAGES_JS } from '../src/cibles/statique/projet.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';

class FauxElement {
  balise: string;
  className = '';
  type = '';
  textContent = '';
  attributs: Record<string, string> = {};
  children: FauxElement[] = [];
  parentElement: FauxElement | null = null;
  ecoutes: Record<string, ((e: Record<string, unknown>) => void)[]> = {};
  constructor(balise: string) { this.balise = balise; }
  get classList() {
    const liste = () => this.className.split(/\s+/).filter(Boolean);
    return {
      add: (c: string) => { if (!liste().includes(c)) this.className = [...liste(), c].join(' '); },
      remove: (c: string) => { this.className = liste().filter((x) => x !== c).join(' '); },
      contains: (c: string) => liste().includes(c),
    };
  }
  get firstElementChild() { return this.children[0] ?? null; }
  get offsetWidth() { return 100; }
  setAttribute(n: string, v: string) { this.attributs[n] = v; }
  getAttribute(n: string) { return this.attributs[n] ?? null; }
  append(...enfants: FauxElement[]) { for (const e of enfants) { e.remove(); e.parentElement = this; this.children.push(e); } }
  prepend(e: FauxElement) { e.remove(); e.parentElement = this; this.children.unshift(e); }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((x) => x !== this); this.parentElement = null; }
  replaceWith(autre: FauxElement) {
    const parent = this.parentElement!;
    const i = parent.children.indexOf(this);
    autre.remove();
    parent.children.splice(i, 1, autre);
    autre.parentElement = parent;
    this.parentElement = null;
  }
  addEventListener(t: string, f: (e: Record<string, unknown>) => void) { (this.ecoutes[t] ??= []).push(f); }
  emettre(t: string, e: Record<string, unknown> = {}) { for (const f of this.ecoutes[t] ?? []) f(e); }
}

function page() {
  const body = new FauxElement('body');
  const zone = new FauxElement('ul');
  zone.className = 'humalis-messages';
  body.append(zone);
  const document = {
    body,
    createElement: (b: string) => new FauxElement(b),
    querySelector: (s: string) => (s === '.humalis-messages' ? zone : null),
    querySelectorAll: () => [],
  };
  const faits: string[] = [];
  const { afficherMessage } = new Function('document', 'executer', `${MESSAGES_JS}\nreturn { afficherMessage };`)(document, (f: () => void) => { faits.push('action'); f(); }) as { afficherMessage: (texte: unknown, genre?: string, options?: unknown) => void };
  const messages = () => zone.children;
  const texte = (m: FauxElement) => m.children.find((e) => e.className === 'humalis-message-texte')!;
  return { afficherMessage, zone, messages, texte, faits };
}

describe('un message répété ne s\'empile pas', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('trois fois le même message d\'erreur : un seul à l\'écran, marqué comme répété', () => {
    const p = page();
    const texte = 'Le champ « Adresse e-mail » est obligatoire.';
    p.afficherMessage(texte, 'erreur');
    expect(p.messages()).toHaveLength(1);
    expect(p.messages()[0].classList.contains('humalis-message-repete')).toBe(false);
    p.afficherMessage(texte, 'erreur');
    p.afficherMessage(texte, 'erreur');
    expect(p.messages()).toHaveLength(1);
    expect(p.messages()[0].classList.contains('humalis-message-repete')).toBe(true);
    // La classe reste une seconde, le temps d'une animation.
    vi.advanceTimersByTime(999);
    expect(p.messages()[0].classList.contains('humalis-message-repete')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(p.messages()[0].classList.contains('humalis-message-repete')).toBe(false);
  });

  it('le délai repart de zéro à chaque répétition', () => {
    const p = page();
    p.afficherMessage('Enregistré', 'reussite');
    vi.advanceTimersByTime(3000);
    p.afficherMessage('Enregistré', 'reussite');
    expect(p.messages()).toHaveLength(1);
    vi.advanceTimersByTime(3000);
    expect(p.messages()).toHaveLength(1);
    vi.advanceTimersByTime(1100);
    expect(p.messages()).toHaveLength(0);
  });

  it('les lecteurs d\'écran l\'entendent de nouveau : le texte lu est posé à neuf, avec le même rôle', () => {
    const p = page();
    p.afficherMessage('Adresse manquante', 'erreur');
    const premier = p.texte(p.messages()[0]);
    p.afficherMessage('Adresse manquante', 'erreur');
    const second = p.texte(p.messages()[0]);
    expect(second).not.toBe(premier);
    expect(second.textContent).toBe('Adresse manquante');
    expect(second.getAttribute('role')).toBe('alert');
    expect(p.messages()[0].children[0]).toBe(second);
  });

  it('un autre texte, ou le même texte d\'un autre genre, s\'ajoute comme avant', () => {
    const p = page();
    p.afficherMessage('Adresse manquante', 'erreur');
    p.afficherMessage('Mot de passe manquant', 'erreur');
    p.afficherMessage('Adresse manquante', 'avertissement');
    expect(p.messages()).toHaveLength(3);
    expect(p.messages().some((m) => m.classList.contains('humalis-message-repete'))).toBe(false);
  });

  it('un message fermé puis redemandé revient, sans marque de répétition', () => {
    const p = page();
    p.afficherMessage('Adresse manquante', 'erreur');
    p.messages()[0].emettre('keydown', { key: 'Escape' });
    expect(p.messages()).toHaveLength(0);
    p.afficherMessage('Adresse manquante', 'erreur');
    expect(p.messages()).toHaveLength(1);
    expect(p.messages()[0].classList.contains('humalis-message-repete')).toBe(false);
  });

  it('un message à bouton répété garde un seul bouton, qui fait la dernière action demandée', () => {
    const p = page();
    const faites: string[] = [];
    p.afficherMessage('La requête a échoué', 'erreur', () => faites.push('premier'));
    p.afficherMessage('La requête a échoué', 'erreur', () => faites.push('second'));
    expect(p.messages()).toHaveLength(1);
    const boutons = p.messages()[0].children.filter((e) => e.className === 'humalis-message-action');
    expect(boutons).toHaveLength(1);
    boutons[0].emettre('click');
    expect(faites).toEqual(['second']);
  });

  it('le site et le site statique emploient ce même script', () => {
    const source = 'page "accueil" :\n    titre "Accueil"\n    bouton "Dire"\n    quand l\'utilisateur clique sur "Dire" :\n        afficher erreur "Non"\n';
    const application = compiler(source).application!;
    const moteur = [...genererProjetMoteur(application, { nom: 'essai', source: 'a.humalis' }).values()].filter((v): v is string => typeof v === 'string').join('\n');
    const statique = [...genererProjetStatique(application, { nom: 'essai', source: 'a.humalis' }).values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(moteur).toContain(MESSAGES_JS);
    expect(statique).toContain(MESSAGES_JS);
  });
});
