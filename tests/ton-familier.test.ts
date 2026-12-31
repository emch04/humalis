import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { auTonFamilier, TON_FAMILIER } from '../src/i18n/ton-familier.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/** « vous », « votre » et les verbes en « -ez » : le ton poli du français. `rotatez`, `scalez` et `translatez` sont des mots de CSS. */
const POLI = /(?<![\p{L}\p{N}_])(?:[Vv]ous|[Vv]otre|[Vv]os|[Vv]ôtres?|(?!(?:chez|assez|nez|rez|diez|rotatez|scalez|translatez)(?!\p{L}))\p{L}{2,}ez)(?![\p{L}\p{N}_])/u;
const POLIS = new RegExp(POLI.source, 'gu');
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never;
const LISTE = new URL('./ton-pour-le-developpeur.txt', import.meta.url);
const lireLe = (f: string) => readFileSync(f, 'utf8');

const DOSSIERS = ['moteur', 'statique', 'apple', 'android', 'windows', 'windows/bibliotheque', 'serveur', 'commun', 'desktop', 'web'];
const SOURCES = [...DOSSIERS.flatMap((d) => readdirSync(`src/cibles/${d}`).filter((f) => f.endsWith('.ts')).map((f) => `src/cibles/${d}/${f}`)), 'src/i18n/messages.ts', 'src/ri/refus.ts'];

describe('la table du ton familier', () => {
  it('chaque paire part d’une phrase polie qui existe, et n’en garde rien', () => {
    const tout = [...SOURCES, 'src/i18n/messages-langues.ts'].map(lireLe).join('\n').replace(/\\?['’]/g, "'").replace(/\\\$/g, '$');
    for (const [poli, familier] of TON_FAMILIER) {
      expect(tout.includes(poli), `« ${poli} » n’est plus écrit nulle part : retire sa paire`).toBe(true);
      expect(familier, poli).not.toBe(poli);
      expect(familier).not.toMatch(POLI);
      expect(auTonFamilier(poli.replace(/'/g, '’')).replace(/’/g, "'")).toBe(familier);
    }
    expect(new Set(TON_FAMILIER.map(([p]) => p)).size).toBe(TON_FAMILIER.length);
  }, 60_000);
  it('toute phrase au « vous » écrite par une cible a sa paire, ou parle au développeur (tests/ton-pour-le-developpeur.txt)', () => {
    const restes = new Set<string>();
    for (const f of SOURCES) {
      for (const ligne of lireLe(f).replace(/\\\$/g, '$').split('\n')) {
        if (/^\s*(\/\/|\*|\/\*|#|<!--)/.test(ligne)) continue;
        const reste = auTonFamilier(ligne).replace(/\/\*.*?\*\//g, '').replace(/(^|[\s;{}(,])\/\/ .*$/, '');
        for (const m of reste.matchAll(POLIS)) restes.add(`${f.replace(/^src\/(cibles\/)?/, '')} | ${reste.slice(Math.max(0, m.index - 30), m.index + m[0].length + 20).trim()}`);
      }
    }
    if (process.env.REFAIRE_TON) writeFileSync(LISTE, [...restes].sort().join('\n') + '\n');
    const connus = new Set(readFileSync(LISTE, 'utf8').trim().split('\n'));
    expect([...restes].filter((r) => !connus.has(r)), 'donne une paire à cette phrase dans src/i18n/ton-familier.ts').toEqual([]);
    expect([...connus].filter((r) => !restes.has(r)), 'cette ligne n’existe plus : relance avec REFAIRE_TON=1').toEqual([]);
  }, 60_000);
});

describe('« ton familier » dans le bloc « site »', () => {
  const site = (...lignes: string[]) => ['site :', '>nom "Essai"', '>adresse "https://exemple.org"', ...lignes];
  const PAGE = [
    'page "accueil" :', '>titre "Accueil"', '>variable ville = ""', '>variable l = []',
    '>quand la page se charge :', '>>envoyer requete vers "notes" dans l',
    '>formulaire "note" :', '>>champ email "Email" avec obligatoire', '>>champ mot de passe "Secret" avec obligatoire', '>>liste deroulante "Ville" parmi ["Paris", "Lyon"] avec obligatoire', '>>case a cocher "Accord" avec obligatoire', '>>bouton "Envoyer"',
    '>quand le formulaire "note" est soumis :', '>>se connecter avec champ "Email" et champ "Secret"',
  ];
  const SERVEUR = ['serveur "s" :', '>donnee note :', '>>nom : texte', '>route "notes" :', '>>connecte peut lire note', '>emails', '>mot de passe oublie vers "accueil"'];
  const application = (source: string) => {
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
    return r.application!;
  };
  const cibles: Record<string, (s: string) => Map<string, string>> = {
    web: (s) => genererProjetMoteur(application(s), options),
    bureau: (s) => genererProjetDesktop(application(s), options),
    apple: (s) => genererProjetApple(application(s), options).fichiers,
    android: (s) => genererProjetAndroid(application(s), options).fichiers,
    windows: (s) => genererProjetWindows(application(s), options).fichiers,
    serveur: (s) => genererProjetServeur(application(s).serveurs[0]!, options),
  };
  const tout = (fichiers: Map<string, string>) => [...fichiers].filter(([n, c]) => typeof c === 'string' && !/\.md$/.test(n)).map(([, c]) => c).join('\n');
  const source = (...ton: string[]) => programme(...SERVEUR, ...site(...ton), ...PAGE);

  it.each(Object.keys(cibles))('%s : les phrases de Humalis passent au « tu », et rien d’autre ne change', (nom) => {
    const poli = cibles[nom]!(source()), familier = cibles[nom]!(source('>ton familier'));
    const phrases = nom === 'serveur' ? [/Vous avez demandé à choisir/, /Tu as demandé à choisir/] as const : [/Connectez-vous pour continuer/, /Connecte-toi pour continuer/] as const;
    expect(tout(poli)).toMatch(phrases[0]);
    expect(tout(familier)).toMatch(phrases[1]);
    expect(tout(familier)).not.toMatch(/[Cc]onnectez-vous pour|[Rr]éessayez dans|Votre session|Vous avez/);
    expect([...familier.keys()]).toEqual([...poli.keys()]);
    for (const [f, contenu] of poli) if (typeof contenu === 'string' && !/\.md$/.test(f)) expect(auTonFamilier(contenu).split('\n').length, f).toBe(familier.get(f)!.split('\n').length);
  });
  it('« ton poli » ne change rien, comme sans la ligne', () => {
    for (const nom of ['web', 'windows']) expect(tout(cibles[nom]!(source('>ton poli')))).toBe(tout(cibles[nom]!(source('>indexation oui'))));
  });
  it('un texte du programme ne change jamais, même écrit mot pour mot comme une phrase de Humalis', () => {
    const s = programme(...site('>ton familier'), 'page "accueil" :', '>titre "Accueil"', '>texte "Connectez-vous pour continuer."', '>liste deroulante "Ville" parmi ["Paris", "Lyon"] avec indice "Choisissez…"', '>bouton "Votre mot de passe"', '>quand l\'utilisateur clique sur "Votre mot de passe" :', '>>afficher "Réessayez dans un instant."');
    for (const nom of ['web', 'bureau', 'apple', 'android', 'windows']) {
      const code = tout(cibles[nom]!(s));
      for (const phrase of ['Connectez-vous pour continuer.', 'Votre mot de passe', 'Réessayez dans un instant.']) expect(code, `${nom} : ${phrase}`).toContain(phrase);
      expect(code, nom).not.toMatch(/\uE0F1/);
    }
    const page = lireLeSite(genererProjetStatique(application(s), options));
    expect(page).toContain('Connectez-vous pour continuer.');
  });
  const lireLeSite = (f: Map<string, string>) => [...f.values()].filter((c) => typeof c === 'string').join('\n');
  it('l’espagnol et le portugais suivent, l’anglais ne change pas', () => {
    const s = programme('langues :', '>francais', '>espagnol', '>portugais', '>anglais', ...site('>ton familier'), ...PAGE);
    const code = tout(cibles.web!(s.replace('envoyer requete vers "notes" dans l', 'changer ville par ""').replace(/^ *se connecter.*$/m, '        afficher "ok"')));
    expect(code).toMatch(/fr: 'Page introuvable'|Réessaie dans un instant/);
    expect(code).not.toMatch(/Inténtelo|Tente novamente/);
  });
  it('un autre mot, ou deux fois la ligne : refusé', () => {
    const dit = (...l: string[]) => compiler(programme(...site(...l), 'page "a" :', '>titre "A"')).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join('\n');
    expect(dit('>ton amical')).toMatch(/« ton » est suivi de « familier »/);
    expect(dit('>ton familier', '>ton poli')).toMatch(/« ton » est déjà donné/);
  });
});
