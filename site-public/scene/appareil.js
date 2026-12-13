// L'appareil peut-il faire vivre la vallée de l'accueil ? Un écran large, un pointeur précis, WebGL 2, pas d'économie de
// données ni d'animations réduites.
export function peutAnimer() {
  if (!matchMedia('(min-width: 900px) and (pointer: fine)').matches) return false;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (navigator.connection?.saveData) return false;
  if ((navigator.hardwareConcurrency ?? 8) < 4) return false;
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return false;
  // sans vraie carte graphique, le processeur dessinerait tout et la page se figerait : elle garde son image fixe
  const nom = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(nom))) return false;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  attendreLaScene();
  return true;
}

// Les fichiers d'une scène (modèles, textures, ciel) arrivent un par un : sans attendre, on verrait des chalets blancs et des
// sapins gris. L'image fixe reste donc devant jusqu'à ce que plus rien ne soit en route (20 secondes au plus), puis « scene-prete » montre la scène.
let enRoute = 0, dernier = 0, suivi = false;
const suivre = (objet, nom) => {
  const vraie = objet[nom];
  objet[nom] = function (...a) {
    enRoute++; dernier = performance.now();
    const fini = () => { enRoute--; dernier = performance.now(); };
    const p = vraie.apply(this, a); p.then(fini, fini); return p;
  };
};
function attendreLaScene() {
  if (!suivi) { suivi = true; suivre(window, 'fetch'); suivre(window, 'createImageBitmap'); suivre(Response.prototype, 'arrayBuffer'); suivre(Response.prototype, 'blob'); }
  const page = document.documentElement, debut = performance.now(); dernier = debut; page.classList.remove('scene-prete');
  const voir = () => {
    if (!document.querySelector('.hero-scene') && performance.now() - debut > 3000) return; // on a changé de page
    const images = [...document.querySelectorAll('.cartes-scene img')].every((i) => i.complete);
    const calme = images && enRoute === 0 && performance.now() - dernier > 1200;
    // Un fichier qui n'arrive jamais ne cache pas la scène pour toujours : au bout de 20 secondes, elle se montre telle qu'elle est.
    if (document.querySelector('.hero-scene canvas') && (calme || performance.now() - debut > 20000)) page.classList.add('scene-prete');
    else if (performance.now() - debut < 60000) setTimeout(voir, 80);
  };
  voir();
}
