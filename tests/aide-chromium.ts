/**
 * « chromium.launch » lance le Chromium complet sans fenêtre (channel « chromium »), pas l'ancien headless shell que
 * Playwright prend par défaut : sur un Mac dont la session est verrouillée, ce dernier ne produit plus d'images
 * (requestAnimationFrame ne se déclenche plus) et chaque clic attend en vain que l'élément soit stable. Un essai qui
 * choisit lui-même son canal le garde ; repli sur le shell quand il est seul installé (comme src/outils/tests-web.ts).
 */
export type Playwright = { chromium: { launch: (o?: unknown) => Promise<any> }; firefox?: { launch: (o?: unknown) => Promise<any> }; webkit?: { launch: (o?: unknown) => Promise<any> } };

export function avecChromiumComplet<P extends Playwright>(module: P): P {
  const lancer = module.chromium.launch.bind(module.chromium);
  const chromium = new Proxy(module.chromium, {
    get: (cible, nom) => {
      if (nom === 'launch') {
        return (options?: { channel?: string }) => (options?.channel !== undefined ? lancer(options) : lancer({ ...options, channel: 'chromium' }).catch(() => lancer(options)));
      }
      const valeur = Reflect.get(cible, nom, cible);
      return typeof valeur === 'function' ? valeur.bind(cible) : valeur;
    },
  });
  return new Proxy(module, { get: (cible, nom) => (nom === 'chromium' ? chromium : Reflect.get(cible, nom, cible)) });
}
