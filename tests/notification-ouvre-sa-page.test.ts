/** Toucher une notification du serveur ouvre la page de son « lien », l'accueil derrière elle : seulement une page de l'application, seulement pour son compte. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { compiler } from '../src/compilateur.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { avecSwift } from './aide-serveur-natif.js';

const SOURCE = `serveur "alertes" :
    donnee alerte :
        texte : texte
    route "alertes" :
        connecte peut lire alerte

page "accueil" reservee a connecte sinon vers "connexion" :
    titre "Alertes"
    bouton "Recevoir les notifications"
    quand l'utilisateur clique sur "Recevoir les notifications" :
        activer notifications

page "connexion" :
    titre "Connexion"

page "probleme" reservee a connecte sinon vers "connexion" avec parametre id et filtre vue :
    titre "Problème {id}"

page "aide" :
    titre "Aide"
`;
const compile = () => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return application!;
};
const options = { nom: 'Essai', source: 'a.humalis', serveur: 'https://exemple.test' } as never;
/** Le lien reçu, et la page ouverte ; « accueil » : le lien n'est pas une page de l'application. */
const LIENS: [string, string][] = [
  ['/probleme/42', 'probleme 42'],
  ['/probleme/42?vue=trace', 'probleme 42 trace'],
  ['/probleme/a%20b?vue=x%26y', 'probleme a b x&y'],
  ['/aide', 'aide'],
  ['/aide/', 'aide'],
  ['/', 'accueil'],
  ['/probleme', 'accueil'],
  ['/probleme/42/suite', 'accueil'],
  ['/probleme/%2e%2e', 'accueil'],
  ['/probleme/a%2Fb', 'accueil'],
  ['/probleme/%00', 'accueil'],
  [`/probleme/${'9'.repeat(300)}`, 'accueil'],
  ['/inconnue', 'accueil'],
  ['//ailleurs.test/probleme/42', 'accueil'],
  ['/\\ailleurs.test/aide', 'accueil'],
  ['https://ailleurs.test/aide', 'accueil'],
  ['javascript:alert(1)', 'accueil'],
  ['aide', 'accueil'],
  ['/%zz', 'accueil'],
  ['', 'accueil'],
];

describe('une notification touchée', () => {
  it.skipIf(!avecSwift)('Swift : le lien devient une page, ou l’accueil', () => {
    const { fichiers } = genererProjetApple(compile(), options);
    const d = mkdtempSync(join(tmpdir(), 'lien-'));
    try {
      const sources: string[] = [];
      mkdirSync(join(d, 's'));
      for (const [nom, texte] of fichiers as Map<string, unknown>) {
        if (!nom.endsWith('.swift') || typeof texte !== 'string') continue;
        const f = join(d, 's', basename(nom));
        writeFileSync(f, texte.replace(/^@main\n/m, ''));
        sources.push(f);
      }
      writeFileSync(join(d, 'main.swift'), `import Foundation\nfor lien in ${JSON.stringify(LIENS.map(([l]) => l)).replaceAll('\\u0000', '')} {\n    switch Routeur.routeDeLAdresse(lien) ?? .accueilHumalis {\n    case .probleme(let id, let vue): print(["probleme", id, vue].compactMap { $0 }.joined(separator: " "))\n    case .aide: print("aide")\n    case .connexion: print("connexion")\n    case .accueil: print("accueil")\n    }\n}\nlet un = compteDeLaNotificationHumalis(["compte": "ada", "lien": "/aide"]), sept = compteDeLaNotificationHumalis(["compte": 7])\nprint("montrée :", LienDeNotification.estPour(un, ici: "ada"), LienDeNotification.estPour(un, ici: "bob"), LienDeNotification.estPour(un, ici: nil), LienDeNotification.estPour(sept, ici: "7"), LienDeNotification.estPour(compteDeLaNotificationHumalis([:]), ici: "bob"))\n`);
      const c = spawnSync('swiftc', ['-swift-version', '6', '-Onone', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), ...sources, join(d, 'main.swift')], { encoding: 'utf8', timeout: 300_000 });
      expect(c.status, c.stderr.slice(-2500)).toBe(0);
      const lues = spawnSync(join(d, 'essai'), { encoding: 'utf8' }).stdout.trim().split('\n');
      // Reçue pendant qu'une autre personne utilise l'application : jamais montrée.
      expect(lues.pop()).toBe('montrée : true false false true true');
      expect(lues.map((l, i) => [LIENS[i]![0], l])).toEqual(LIENS);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin : le lien devient une route, ou rien', () => {
    const code = String([...genererProjetAndroid(compile(), options).fichiers].find(([c]) => c.endsWith('/LienDeNotification.kt'))![1]);
    const pur = code.slice(code.indexOf('// Le lien, puis sa route'));
    const d = mkdtempSync(join(tmpdir(), 'lien-kt-'));
    try {
      writeFileSync(join(d, 'Essai.kt'), `${pur}\nfun main() { for (l in listOf(${LIENS.map(([l]) => JSON.stringify(l)).join(', ')})) println(routeDeLAdresse(l) ?: "rien") }\n`);
      const attendu = (page: string) => (page === 'accueil' ? null : page);
      const lues = executerKotlinJvm(jvm, d, ['Essai.kt'], 'EssaiKt').trim().split('\n');
      expect(lues.slice(0, 4)).toEqual(['probleme/42?vue=', 'probleme/42?vue=trace', 'probleme/a%20b?vue=x%26y', 'aide']);
      expect(lues.slice(6).every((l) => l === 'rien')).toBe(true);
      expect(LIENS.slice(6).every(([, p]) => attendu(p) === null)).toBe(true);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 180_000);

  it('web : le travailleur ouvre la page, dans la fenêtre déjà là s’il y en a une', async () => {
    const code = String([...genererProjetMoteur(compile(), options)].find(([c]) => c.endsWith('humalis/notifications.js'))![1]);
    const jouer = async (lien: unknown, fenetres: unknown[] = []) => {
      const ecoutes = new Map<string, (e: unknown) => void>(), faits: string[] = [];
      const self = { location: { origin: 'https://exemple.test' }, addEventListener: (n: string, f: (e: unknown) => void) => ecoutes.set(n, f), registration: { showNotification: (titre: string, o: unknown) => { faits.push(JSON.stringify([titre, o])); } }, clients: { matchAll: async () => fenetres, openWindow: async (a: string) => { faits.push(`ouvre ${a}`); } } };
      new Function('self', 'URL', code)(self, URL);
      let attente: Promise<unknown> = Promise.resolve();
      ecoutes.get('push')!({ data: { json: () => ({ titre: 'T', texte: 'X', lien }) }, waitUntil: (p: Promise<unknown>) => { attente = p; } });
      await attente;
      ecoutes.get('notificationclick')!({ notification: { close: () => {}, data: { lien } }, waitUntil: (p: Promise<unknown>) => { attente = p; } });
      await attente;
      return faits;
    };
    expect(await jouer('/probleme/42?vue=trace')).toEqual([JSON.stringify(['T', { body: 'X', data: { lien: '/probleme/42?vue=trace' } }]), 'ouvre /probleme/42?vue=trace']);
    for (const [lien, page] of LIENS.slice(6)) expect([lien, (await jouer(lien)).at(-1)]).toEqual([lien, page === 'accueil' ? 'ouvre /' : '']);
    const suivis: string[] = [];
    const fenetre = { url: 'https://exemple.test/aide', focus: async () => { suivis.push('focus'); return fenetre; }, navigate: async (a: string) => { suivis.push(a); return fenetre; } };
    expect((await jouer('/aide', [fenetre])).length).toBe(1);
    expect(suivis).toEqual(['focus', '/aide']);
  });

  it('chaque cible reçoit le toucher, app fermée comprise', () => {
    const apple = [...(genererProjetApple(compile(), options).fichiers as Map<string, unknown>).values()].map(String).join('\n');
    expect(apple).toContain('UNUserNotificationCenter.current().delegate = self');
    expect(apple).toMatch(/didReceive reponse: UNNotificationResponse/);
    // À la sortie, l'appareil ne reçoit plus rien d'Apple ; il se réinscrit quand la même personne revient.
    expect(apple).toMatch(/quandSessionFermee\.append \{[\s\S]{0,200}?NSApplication\.shared\.unregisterForRemoteNotifications\(\)[\s\S]{0,80}?UIApplication\.shared\.unregisterForRemoteNotifications\(\)/);
    expect(apple).toMatch(/quandOuverte = \{ await reprendreNotifications\(\) \}/);
    expect(apple).toMatch(/willPresent notification[\s\S]{0,900}?estPourIci\(compte\) \? \[\.banner, \.sound, \.badge\] : \[\]/);
    expect(apple).toContain('.modifier(SuivreLeLienHumalis())');
    const android = [...(genererProjetAndroid(compile(), options).fichiers as Map<string, unknown>).values()].map(String).join('\n');
    expect(android).toMatch(/if \(savedInstanceState == null\) LienDeNotification\.recevoir\(intent\)/);
    expect(android).toMatch(/override fun onNewIntent\(intent: Intent\) \{\s+super\.onNewIntent\(intent\)[\s\S]{0,200}LienDeNotification\.recevoir\(intent\)/);
    expect(android).toContain('SuivreLeLien(nav, actuelle)');
  });

  it('une application sans « activer notifications » ne change pas', () => {
    const { application } = compiler('page "accueil" :\n    titre "Bonjour"\n');
    for (const g of [genererProjetApple, genererProjetAndroid]) expect([...(g(application!, options).fichiers as Map<string, unknown>).values()].map(String).join('\n')).not.toMatch(/SuivreLeLien|routeDeLAdresse/);
  });
});
