// L'appareil peut-il faire vivre la vallée de l'accueil ? Un écran large, un pointeur précis, WebGL 2, pas d'économie de
// données ni d'animations réduites.
export function peutAnimer() {
  if (!matchMedia('(min-width: 900px) and (pointer: fine)').matches) return false;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (navigator.connection?.saveData) return false;
  if ((navigator.hardwareConcurrency ?? 8) < 4) return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return false;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return true;
}
