// Un ciel photographié, derrière la scène.
const etats = new WeakMap();
function preparer(gl) {
  let e = etats.get(gl);
  if (e) return e;
  const etape = (genre, code) => { const s = gl.createShader(genre); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('ciel : ' + gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, etape(gl.VERTEX_SHADER, `#version 300 es
out vec2 vP; void main(){ vec2 q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vP=q; gl_Position=vec4(q,0.999999,1.); }`));
  gl.attachShader(p, etape(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; in vec2 vP; out vec4 sortie; uniform mat4 uInv; uniform vec3 uOeil; uniform sampler2D uPhoto; uniform float uAube; uniform float uT; uniform float uLin;
const vec4 B=vec4(-115.225,115.137,68.000,-2.000); const float SOLEIL=-3.0;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(fract(sin(i*127.1)*43758.5453),fract(sin((i+1.)*127.1)*43758.5453),f); }
float crete(float x){ float s=0.,a=.5; for(int k=0;k<5;k++){ s+=a*(1.-abs(2.*n1(x)-1.)); x=x*2.07+17.3; a*=.5; } return s; }
void main(){ vec4 q=uInv*vec4(vP,1.,1.); vec3 d=normalize(q.xyz/q.w-uOeil); float el=degrees(asin(clamp(d.y,-1.,1.))), azi=degrees(atan(d.x,-d.z)), az=azi-(2.00);
  float eh=max(el,-1.50); vec2 uv=vec2((az-B.x)/(B.y-B.x),(B.z-eh)/(B.z-B.w)); vec3 P=pow(texture(uPhoto,clamp(uv,.001,.999)).rgb,vec3(3.2)); float L=dot(P,vec3(.2126,.7152,.0722)); vec3 c=P;
  float haut=smoothstep(1.,40.,el); c=mix(vec3(L),P,.45)*mix(vec3(.36,.40,.62),vec3(.10,.19,.44),haut)*mix(.62,.26,haut);
  float g0=exp(-pow(length(vec2((az-2.)/26.,(el-.5)/6.)),1.3)); c+=vec3(.95,.40,.22)*.15*g0+vec3(.40,.22,.34)*.07*exp(-pow(length(vec2(az/52.,el/14.)),1.3));
  vec2 g=vec2(azi*2.,el*2.), i=floor(g); float s=h(i); vec2 o=vec2(h(i+3.1),h(i+7.7))*.7+.15; c+=vec3(.75,.86,1.)*step(.95,s)*smoothstep(.10,.0,length(fract(g)-o))*(.15+.85*h(i+1.3))*smoothstep(9.,26.,el)*.55;

  c+=(h(gl_FragCoord.xy+fract(uT))-.5)*.003; sortie=vec4(uLin>.5?max(c,0.):pow(max(c,0.)/(1.+max(c,0.)),vec3(1./2.2)),1.); }`));
  gl.linkProgram(p);
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([60, 70, 80]));
  e = { p, vao: gl.createVertexArray(), t, l: (n) => gl.getUniformLocation(p, n) };
  etats.set(gl, e); return e;
}
function inverse(m) {
  const a = Array.from(m), r = new Array(16), s = [];
  const A = [0, 1, 2, 3].map((i) => [a[i], a[4 + i], a[8 + i], a[12 + i], ...[0, 1, 2, 3].map((j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < 4; c++) { let q = c; for (let i = c; i < 4; i++) if (Math.abs(A[i][c]) > Math.abs(A[q][c])) q = i; [A[c], A[q]] = [A[q], A[c]]; const v = A[c][c]; for (let j = 0; j < 8; j++) A[c][j] /= v; for (let i = 0; i < 4; i++) if (i !== c) { const f = A[i][c]; for (let j = 0; j < 8; j++) A[i][j] -= f * A[c][j]; } }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) r[j * 4 + i] = A[i][4 + j];
  return new Float32Array(r);
}
export function CielDuSoir({ gl, vueProjection, camera, temps, reglages, lineaire }) {
  const e = preparer(gl);
  // la photo du ciel est une image de la page : elle n'est chargée que par la page qui s'en sert
  if (!e.lue) { const i = document.querySelector('img.photo-soir, .photo-soir img'); if (i) { i.loading = 'eager'; if (i.complete && i.naturalWidth) { e.im = i; e.lue = true; } } }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.t);
  if (e.im) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, e.im); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); e.im = null; }
  gl.useProgram(e.p);
  const o = Array.isArray(camera) || ArrayBuffer.isView(camera) ? camera : camera.position ?? [camera.x, camera.y, camera.z];
  gl.uniformMatrix4fv(e.l('uInv'), false, inverse(vueProjection)); gl.uniform3f(e.l('uOeil'), o[0], o[1], o[2]); gl.uniform1i(e.l('uPhoto'), 0); gl.uniform1f(e.l('uAube'), reglages.aube ?? 0); gl.uniform1f(e.l('uT'), temps); gl.uniform1f(e.l('uLin'), lineaire ? 1 : 0);
  if (!e.avant) e.avant = [gl.getParameter(gl.DEPTH_WRITEMASK), gl.getParameter(gl.DEPTH_FUNC), gl.isEnabled(gl.CULL_FACE)];
  const [masque, fonction, dos] = e.avant;
  gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.bindVertexArray(e.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  gl.depthMask(masque); gl.depthFunc(fonction); if (dos) gl.enable(gl.CULL_FACE);
}
