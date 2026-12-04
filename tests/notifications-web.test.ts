import { describe, expect, it } from 'vitest';
import { stripTypeScriptTypes } from 'node:module';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';

/**
 * « activer notifications » sur le web (vérifications des notifications de bout en bout, 4 déc. 2026). Dans Chromium,
 * le premier clic échouait : « Subscription failed - no active Service Worker ». navigator.serviceWorker.register()
 * rend la main dès que l'installation commence ; s'abonner avant que le worker soit actif est refusé (le second clic
 * marchait, le worker étant devenu actif entre-temps). Et l'échec ne donnait aucun message à la personne.
 *
 * Ici, la vraie fonction produite (moteur Humalis et moteur React) tourne face à un faux navigateur qui fait comme
 * Chromium : le worker s'active 30 ms après l'enregistrement, et l'abonnement est refusé tant qu'il n'est pas actif.
 */
const SOURCE = [
  'serveur "alertes" :',
  '    donnee alerte :',
  '        texte : texte',
  '    route "alertes" :',
  '        connecte peut lire alerte',
  '',
  'page "accueil" :',
  '    titre "Alertes"',
  '    bouton "Recevoir les notifications"',
  '    quand l\'utilisateur clique sur "Recevoir les notifications" :',
  '        activer notifications',
  '',
].join('\n');

const application = () => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return application!;
};

/** Une fonction de premier niveau du code produit, par son nom (jusqu'à la ligne fermante au même retrait). */
function extraire(code: string, nom: string): string {
  const debut = code.search(new RegExp(`^( *)(async )?function ${nom}\\b`, 'm'));
  expect(debut, nom).toBeGreaterThanOrEqual(0);
  const retrait = /^ */.exec(code.slice(debut))![0];
  const fin = code.indexOf('\n' + retrait + '}', debut);
  return code.slice(debut, fin + retrait.length + 2);
}

/** Un faux navigateur : le worker s'active 30 ms après l'enregistrement ; l'abonnement exige un worker actif. */
function fauxNavigateur(lenteur = 30) {
  const journal: string[] = [];
  const worker = { state: 'installing', ecouteurs: [] as (() => void)[], addEventListener(_: string, f: () => void) { this.ecouteurs.push(f); }, removeEventListener(_: string, f: () => void) { this.ecouteurs = this.ecouteurs.filter((g) => g !== f); } };
  const enregistrement: Record<string, unknown> = {
    installing: worker,
    waiting: null,
    active: null,
    pushManager: {
      subscribe: async () => {
        if (!enregistrement.active) throw new DOMException("Failed to execute 'subscribe' on 'PushManager': Subscription failed - no active Service Worker", 'AbortError');
        journal.push('abonné');
        return { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'p', auth: 'a' } }) };
      },
    },
  };
  const navigateur = {
    serviceWorker: {
      register: async (adresse: string) => {
        journal.push('enregistré ' + adresse);
        setTimeout(() => {
          worker.state = 'activated';
          enregistrement.installing = null;
          enregistrement.active = worker;
          for (const f of [...worker.ecouteurs]) f();
        }, lenteur);
        return enregistrement;
      },
    },
  };
  return { navigateur, journal };
}

/** Exécute activerNotifications (et ses outils) avec ce faux navigateur ; rend le résultat, les messages et le journal. */
async function jouer(code: string, outils: string[]) {
  const { navigateur, journal } = fauxNavigateur();
  const messages: string[] = [];
  const corps = stripTypeScriptTypes([...outils, 'activerNotifications'].map((n) => extraire(code, n)).join('\n'));
  const fabrique = new Function(
    'navigator', 'window', 'Notification', 'fetch', 'atob', 'BASE', 'BASE_AUTH', 'afficherMessage', 'dire', 'envoyerAuCompte', 'refuser',
    `${corps}\nreturn activerNotifications;`,
  );
  const reponse = (valeur: unknown) => ({ json: async () => valeur });
  const activer = fabrique(
    navigateur,
    { PushManager: function PushManager() {} },
    { requestPermission: async () => 'granted' },
    async () => reponse({ cle: 'BAAB' }),
    (texte: string) => Buffer.from(texte, 'base64').toString('binary'),
    '',
    '',
    (texte: string) => messages.push(texte),
    (texte: string) => messages.push(texte),
    async (_adresse: string, corps: unknown) => {
      journal.push('inscrit ' + JSON.stringify(corps).slice(0, 40));
      return true;
    },
    (texte: string) => {
      messages.push(texte);
      return false;
    },
  ) as (dansUnEssai?: boolean) => Promise<boolean>;
  const resultat = await activer(false);
  return { resultat, messages, journal };
}

describe('« activer notifications » sur le web : l’abonnement attend que le service worker soit actif', () => {
  it('moteur Humalis : le premier clic abonne et inscrit l’appareil', async () => {
    const code = genererProjetMoteur(application(), { nom: 'essai', source: 'essai.humalis' }).get('src/humalis/serveur.js')!;
    const outils = /async function travailleurActif\b/.test(code) ? ['travailleurActif'] : [];
    const { resultat, messages, journal } = await jouer(code, outils);
    expect(messages).toEqual([]);
    expect(journal).toEqual(['enregistré /humalis/notifications.js', 'abonné', expect.stringMatching(/^inscrit \{"web":/)]);
    expect(resultat).toBe(true);
  });

  it('moteur React : de même', async () => {
    const fichiers = genererProjetWeb(application(), { nom: 'essai', source: 'essai.humalis', moteur: 'react' } as Parameters<typeof genererProjetWeb>[1]);
    const brut = [...fichiers.entries()].find(([, contenu]) => /async function activerNotifications\b/.test(contenu));
    expect(brut, 'activerNotifications dans le projet React').toBeDefined();
    const code = brut![1];
    const outils = /async function travailleurActif\b/.test(code) ? ['travailleurActif'] : [];
    const { resultat, messages, journal } = await jouer(code, outils);
    expect(messages).toEqual([]);
    expect(journal).toEqual(['enregistré /humalis/notifications.js', 'abonné', expect.stringMatching(/^inscrit \{"web":/)]);
    expect(resultat).toBe(true);
  });
});
