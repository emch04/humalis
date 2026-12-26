/**
 * La session d'une API existante (« session astratra » sur une source), sur le web et le bureau : elle dure tant que la
 * personne agit. Le jeton d'accès des packs vit une heure ; `POST /auth/renew` (@astratra/saas-kit, `sessionRenewal`) en
 * rend un neuf contre un jeton encore bon, et l'API borne la durée totale.
 *
 * La demande part d'un geste, jamais d'une minuterie : une page qui se relit toute seule dans un onglet oublié ne garde
 * pas une session ouverte. Une API sans cette route est laissée tranquille après sa première réponse.
 */
export const SESSION_ACTIVE_JS = String.raw`// Produit par Humalis : la session dure tant que la personne agit.

/** Un renouvellement au plus toutes les cinq minutes ; après une panne, une demi-minute d'attente. */
const PAUSE = 5 * 60 * 1000, APRES_UNE_PANNE = 30 * 1000;
const SUIVI = 'humalis.session.suivi';
const GESTES = ['pointerdown', 'keydown', 'wheel'];

/** o : { page, document, garde, ouverte(), renouveler(), relire(), finie() } ; la garde est commune aux onglets. */
export function suivreLaSession(o) {
  let absente = false, enCours = false, reprise = 0, reveil, memoire = {};
  const lu = () => {
    try { const suivi = JSON.parse(o.garde.getItem(SUIVI)); if (suivi && typeof suivi === 'object') return suivi; } catch { return memoire; }
    return {};
  };
  const ecrire = (suivi) => { memoire = suivi; try { o.garde.setItem(SUIVI, JSON.stringify(suivi)); } catch { /* garde interdite : cet onglet seul */ } };
  const effacer = () => { memoire = {}; clearTimeout(reveil); try { o.garde.removeItem(SUIVI); } catch { /* idem */ } };

  /** La session est-elle finie ? L'API seule le sait : on la relit. */
  async function relire() {
    await o.relire();
    if (o.ouverte()) return false;
    effacer();
    o.finie();
    return true;
  }
  function armer() {
    clearTimeout(reveil);
    const { jusque } = lu();
    if (Number.isFinite(jusque)) reveil = setTimeout(verifier, Math.min(Math.max(jusque - Date.now(), 0) + 1000, 2 ** 31 - 1));
  }
  async function verifier() {
    if (!o.ouverte()) return;
    const { jusque } = lu();
    if (!Number.isFinite(jusque)) return;
    // Un autre onglet a renouvelé la session entre-temps.
    if (jusque > Date.now()) return armer();
    await relire();
  }
  async function agir() {
    if (absente || enCours || !o.ouverte() || Date.now() < reprise) return;
    const { a } = lu(), maintenant = Date.now();
    if (a <= maintenant && maintenant - a < PAUSE) return;
    enCours = true;
    try {
      const reponse = await o.renouveler();
      if (reponse.ok) {
        const corps = await reponse.json().catch(() => null);
        const jusque = Number(corps?.data?.expiresAt);
        ecrire({ a: maintenant, ...(jusque > maintenant ? { jusque } : {}) });
        armer();
      } else if (reponse.status === 404 || reponse.status === 405) absente = true;
      else if (reponse.status === 401) {
        // Refusé, mais la session est encore ouverte : ce jeton ne se renouvelle pas.
        if (!(await relire())) absente = true;
      } else reprise = Date.now() + APRES_UNE_PANNE;
    } catch { reprise = Date.now() + APRES_UNE_PANNE; }
    finally { enCours = false; }
  }

  for (const geste of GESTES) o.page.addEventListener(geste, agir, { capture: true, passive: true });
  o.document.addEventListener('visibilitychange', () => { if (o.document.visibilityState === 'visible') void verifier(); });
  o.page.addEventListener('humalis:session', (e) => {
    if (e.detail === null || e.detail === undefined) return effacer();
    armer();
  });
  o.page.addEventListener('humalis:deconnexion', effacer);
}
`;

/** Dans serveur.js : la session de la source, son cookie et son jeton CSRF. */
export const SUIVRE_SESSION_JS = String.raw`
const direLaFin = () => dire('Votre session a expiré. Connectez-vous de nouveau.', 'avertissement');
let finEnCours = null;
sessionDuSite = {
  ouverte: () => personne.v !== null,
  finie: () => (finEnCours ??= (async () => {
    if (personne.v === null) return;
    await relireSession({ doux: true });
    if (personne.v === null) direLaFin();
  })().finally(() => { finEnCours = null; })),
};
if (globalThis.document && globalThis.addEventListener) suivreLaSession({
  page: globalThis, document: globalThis.document, garde: { getItem: (c) => localStorage.getItem(c), setItem: (c, v) => localStorage.setItem(c, v), removeItem: (c) => localStorage.removeItem(c) },
  ouverte: () => personne.v !== null,
  renouveler: () => envoyerAvecJeton(BASE_AUTH + '/auth/renew', { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH }),
  relire: relireSession,
  finie: direLaFin,
});
`;
