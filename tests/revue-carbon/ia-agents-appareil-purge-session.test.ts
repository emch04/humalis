import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';

const SOURCE_AVEC_AGENT_ET_COMPTES = `ia "locale" sur l'appareil

fonction lire_dossier rend texte :
    rendre "Dossier confidentiel"

agent "coach" avec ia "locale" :
    consignes "Tu aides la personne connectée."
    peut utiliser lire_dossier
    au plus 3 etapes
    se souvient des conversations

serveur "cabinet" :
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note

page "accueil" :
    titre "Accueil"
    bouton "Quitter"
    quand l'utilisateur clique sur "Quitter" :
        se deconnecter

page "assistant" :
    titre "Assistant"
    variable reponse = ""
    champ "message"
    bouton "Demander"
    texte "{reponse}"
    quand l'utilisateur clique sur "Demander" :
        parler a agent "coach" champ "message" dans reponse
`;

function creerStockage() {
  const m = new Map<string, string>();
  return {
    map: m,
    api: {
      getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
      setItem: (k: string, v: string) => void m.set(k, String(v)),
      removeItem: (k: string) => void m.delete(k),
      key: (i: number) => [...m.keys()][i] ?? null,
      get length() { return m.size; },
      clear: () => m.clear(),
    },
  };
}

describe('Revue Carbon — persistance inter-comptes de la mémoire et du journal des agents sur l’appareil (Web / Bureau)', () => {
  it('efface la mémoire et le journal localStorage d’Alice à la réouverture après expiration de session ou bascule vers Bob, tout en les conservant tant qu’Alice reste connectée', async () => {
    const r = compiler(SOURCE_AVEC_AGENT_ET_COMPTES);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetMoteur(r.application!, { nom: 'cabinet', source: 'cabinet.humalis' });

    const racineTmp = tmpdir();
    mkdirSync(racineTmp, { recursive: true });
    const ici = mkdtempSync(join(racineTmp, 'agents-purge-'));
    writeFileSync(join(ici, 'outils.js'), 'export function afficherMessage() {}\n');
    writeFileSync(join(ici, 'serveur.js'), 'export const utilisateur = { demanderIa: async () => false, demanderIaAvec: async () => false };\n');
    writeFileSync(join(ici, 'ia-appareil.js'), fichiers.get('src/humalis/ia-appareil.js')!);
    writeFileSync(join(ici, 'agents-appareil.js'), fichiers.get('src/humalis/agents-appareil.js')!);

    const stockage = creerStockage();
    const ecouteurs = new Map<string, Set<(e: unknown) => void>>();
    const origLocalStorage = (globalThis as Record<string, unknown>).localStorage;
    const origAdd = globalThis.addEventListener;
    const origDispatch = globalThis.dispatchEvent;

    (globalThis as Record<string, unknown>).localStorage = stockage.api;
    (globalThis as Record<string, unknown>).addEventListener = (type: string, fn: (e: unknown) => void) => {
      if (!ecouteurs.has(type)) ecouteurs.set(type, new Set());
      ecouteurs.get(type)!.add(fn);
    };
    const emettre = (type: string, detail?: unknown) => {
      for (const fn of ecouteurs.get(type) ?? []) fn({ type, detail });
    };
    (globalThis as Record<string, unknown>).dispatchEvent = (ev: { type: string; detail?: unknown }) => {
      emettre(ev.type, ev.detail);
      return true;
    };

    try {
      const mod = await import(pathToFileURL(join(ici, 'agents-appareil.js')).href) as {
        parlerAgentAppareil: (nom: string, msg: string, surTexte: (t: string) => void, outils: Record<string, () => Promise<unknown>>, essai?: boolean) => Promise<boolean>;
        journalAgentsAppareil: () => unknown[];
      };

      // 1. Alice ouvre une session et échange avec l'agent sur l'appareil.
      emettre('humalis:session', 'alice');
      let tour = 0;
      (globalThis as Record<string, unknown>).__humalisMoteurAgentSimule = {
        ouvrir: async () => ({
          tour: async () => {
            tour++;
            return tour === 1
              ? '{"outil":"lire_dossier","arguments":{}}'
              : '{"reponse":"Votre dossier confidentiel contient le contrat A-42."}';
          },
        }),
      };
      await mod.parlerAgentAppareil('coach', 'Résume mon dossier secret', () => {}, {
        lire_dossier: async () => 'Contrat confidentiel Alice A-42',
      }, true);

      expect(mod.journalAgentsAppareil().length).toBe(1);
      expect(JSON.stringify(mod.journalAgentsAppareil())).toContain('Contrat confidentiel Alice A-42');
      expect(stockage.api.getItem('humalis:agents:memoire:coach:alice')).toContain('A-42');

      // 2. La session d'Alice expire alors que l'onglet était fermé.
      //    Un visiteur rouvre le navigateur partagé : /auth/me rend 401 (humalis:session avec detail = null,
      //    sans humalis:cache-session-vide car ici === null et apres === null).
      emettre('humalis:session', null);

      const clesRestantes = [...stockage.map.keys()].filter((k) => k.startsWith('humalis:agents:'));
      expect(clesRestantes).toEqual([]);
      expect(mod.journalAgentsAppareil()).toEqual([]);

      // 3. Inversement, lorsqu'Alice est connectée et recharge simplement l'onglet (serveur.js émet
      //    humalis:cache-session-vide car ici === null -> apres === 'alice', puis humalis:session 'alice'),
      //    sa mémoire « se souvient des conversations » doit être conservée tant qu'Alice reste connectée.
      emettre('humalis:session', 'alice');
      tour = 0;
      await mod.parlerAgentAppareil('coach', 'Résume mon dossier secret', () => {}, {
        lire_dossier: async () => 'Contrat confidentiel Alice A-42',
      }, true);
      emettre('humalis:cache-session-vide');
      emettre('humalis:session', 'alice');
      expect(stockage.api.getItem('humalis:agents:memoire:coach:alice')).toContain('A-42');
    } finally {
      delete (globalThis as Record<string, unknown>).__humalisMoteurAgentSimule;
      if (origLocalStorage === undefined) delete (globalThis as Record<string, unknown>).localStorage;
      else (globalThis as Record<string, unknown>).localStorage = origLocalStorage;
      globalThis.addEventListener = origAdd;
      globalThis.dispatchEvent = origDispatch;
    }
  });

  it('purge humalis:agents:* dans serveur.js lors d’une déconnexion ou d’une réouverture hors session sur une page MPA n’important pas agents-appareil.js', async () => {
    const r = compiler(SOURCE_AVEC_AGENT_ET_COMPTES);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetMoteur(r.application!, { nom: 'cabinet', source: 'cabinet.humalis' });
    const serveurBrut = fichiers.get('src/humalis/serveur.js')!;

    // On transforme uniquement les imports/exports ESM de serveur.js pour l'exécuter dans un contexte isolé simulant la page « accueil » (sans agents-appareil.js).
    const codeVm = serveurBrut
      .replace(/^import\s+[^\n]+$/gm, '')
      .replace(/^export\s+\{[^}]+\};?\s*$/gm, '')
      .replace(/^export\s+(async\s+function|function|const|let)\s+/gm, '$1 ')
      .replaceAll('import.meta.env', '({})');

    const local = creerStockage();
    const session = creerStockage();
    // État laissé par Alice après sa visite sur /assistant :
    local.api.setItem('humalis:agents:compte', 'alice');
    local.api.setItem('humalis:agents:journal', JSON.stringify([{ agent: 'coach', detail: 'Secret Alice' }]));
    local.api.setItem('humalis:agents:memoire:coach:alice', JSON.stringify([{ role: 'user', contenu: 'Secret Alice' }]));

    let coupe = false;
    const ecouteurs = new Map<string, Set<(e: unknown) => void>>();
    const contexte = vm.createContext({
      console,
      URL,
      URLSearchParams,
      Headers,
      CustomEvent: class CustomEvent {
        type: string;
        detail: unknown;
        constructor(type: string, init?: { detail?: unknown }) {
          this.type = type;
          this.detail = init?.detail;
        }
      },
      localStorage: local.api,
      sessionStorage: session.api,
      location: { origin: 'http://127.0.0.1:4173', pathname: '/', href: 'http://127.0.0.1:4173/' },
      document: { cookie: '', visibilityState: 'visible', addEventListener: () => {}, querySelectorAll: () => [] },
      navigator: { onLine: true },
      setTimeout,
      clearTimeout,
      createSessionClient: () => ({
        call: async (_chemin: string, lancer: () => Promise<{ status: number }>) => {
          const reponse = await lancer();
          if (reponse.status === 401) throw Object.assign(new Error('401'), { status: 401 });
          return reponse;
        },
      }),
      SessionExpiredError: class SessionExpiredError extends Error {},
      signal: (v: unknown) => ({ v }),
      nettoyer: () => {},
      afficherMessage: () => {},
      aller: () => {},
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        if (!ecouteurs.has(type)) ecouteurs.set(type, new Set());
        ecouteurs.get(type)!.add(fn);
      },
      dispatchEvent: (ev: { type: string; detail?: unknown }) => {
        for (const fn of ecouteurs.get(ev.type) ?? []) fn(ev);
        return true;
      },
      fetch: async () => {
        if (coupe) throw new TypeError('fetch failed');
        return {
        ok: false,
        status: 401,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ error: { message: 'Non connecté' } }),
        };
      },
    });
    (contexte as Record<string, unknown>).globalThis = contexte;
    (contexte as Record<string, unknown>).window = contexte;

    vm.runInContext(codeVm, contexte);
    // La page « accueil » (qui n'a pas chargé agents-appareil.js) appelle relireSession() à l'ouverture (/auth/me -> 401).
    await (contexte.relireSession as () => Promise<void>)();

    const apresExpiration = [...local.map.keys()].filter((k) => k.startsWith('humalis:agents:'));
    expect(apresExpiration).toEqual([]);

    // Un visiteur sans compte garde la sienne : un refus (401) ne lui prend rien.
    local.api.setItem('humalis:agents:memoire:coach:appareil', '[{"role":"user","contenu":"visiteur"}]');
    await (contexte.relireSession as () => Promise<void>)();
    if (typeof contexte.finDeSession === 'function') (contexte.finDeSession as () => unknown)();
    else (contexte.finirDonneesPrivees as () => void)();
    expect(local.api.getItem('humalis:agents:memoire:coach:appareil')).toContain('visiteur');

    // La page s'ouvre sans réseau : personne n'est sorti, la mémoire d'Alice reste.
    local.api.setItem('humalis:agents:compte', 'alice');
    local.api.setItem('humalis:agents:memoire:coach:alice', '[{"role":"user","contenu":"Alice hors ligne"}]');
    coupe = true;
    await (contexte.relireSession as () => Promise<void>)();
    coupe = false;
    expect(local.api.getItem('humalis:agents:memoire:coach:alice')).toContain('Alice hors ligne');

    // Même contrôle sur une déconnexion explicite depuis la page « accueil » :
    local.api.setItem('humalis:agents:compte', 'alice');
    local.api.setItem('humalis:agents:journal', JSON.stringify([{ agent: 'coach', detail: 'Secret Alice 2' }]));
    (contexte.dispatchEvent as (e: unknown) => boolean)(new (contexte.CustomEvent as new (t: string) => unknown)('humalis:deconnexion'));

    const apresDeconnexion = [...local.map.keys()].filter((k) => k.startsWith('humalis:agents:'));
    expect(apresDeconnexion).toEqual([]);
  });
});
