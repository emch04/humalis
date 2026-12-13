// Le ciel photographié de l'accueil : une vraie photo à 150°, de l'heure bleue au premier rayon (réglage « aube », de 0 à 1).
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
const vec4 B=vec4(-129.639,129.551,62.000,-8.000); const float SOLEIL=-3.0;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(fract(sin(i*127.1)*43758.5453),fract(sin((i+1.)*127.1)*43758.5453),f); }
float crete(float x){ float s=0.,a=.5; for(int k=0;k<5;k++){ s+=a*(1.-abs(2.*n1(x)-1.)); x=x*2.07+17.3; a*=.5; } return s; }
void main(){ vec4 q=uInv*vec4(vP,1.,1.); vec3 d=normalize(q.xyz/q.w-uOeil); float el=degrees(asin(clamp(d.y,-1.,1.))), az=degrees(atan(d.x,-d.z))-SOLEIL;
  float derive=uT*.02; float eh=max(el,0.)+1.6*exp(-max(el,0.)/1.6); vec2 uv=vec2((az+derive*smoothstep(3.,30.,el)-B.x)/(B.y-B.x),(B.z-eh)/(B.z-B.w));
  vec3 P=pow(texture(uPhoto,clamp(uv,.001,.999)).rgb,vec3(3.2))*16.; float L=dot(P,vec3(.2126,.7152,.0722));
  vec3 nuit=(vec3(L)*.62+P*.38)*vec3(.22,.40,.68)*.20*mix(1.,.45,smoothstep(8.,48.,el));
  vec3 jour=P*mix(vec3(1.12,.74,.50),vec3(.70,.74,.82),smoothstep(2.,26.,el))*mix(.34,.20,smoothstep(4.,40.,el));
  float r=length(vec2(az/42.,max(el+1.,0.)/8.)); vec3 braise=vec3(1.,.36,.10)*exp(-pow(r,1.35))*.75+vec3(1.,.66,.30)*exp(-pow(length(vec2(az/15.,(el-.5)/4.)),1.3))*mix(.35,1.5,uAube);
  vec3 c=mix(nuit,jour,uAube*.85)+braise*mix(.8,1.,uAube);
  // Au loin, des chaînes de montagnes dans la brume : la vallée n'est pas seule au monde.
  vec3 brume=mix(vec3(.20,.25,.34),vec3(.86,.60,.40)*.72+braise*.25,uAube*(.45+.55*exp(-pow(az/38.,2.)))); vec3 froid=mix(vec3(.075,.10,.15),vec3(.30,.31,.40),uAube);
  for(int k=0;k<5;k++){ float fk=float(k); float pied=.9-fk*2.15-fk*fk*.35, ht=1.5+fk*.75; float cr=pied-ht*.35+ht*crete(az*(.085-.009*fk)+fk*31.7); float dans=smoothstep(-.06,.06,cr-el); vec3 teinte=mix(brume,froid,.16+.13*fk); teinte=mix(teinte,brume*1.02,smoothstep(0.,ht*1.5,cr-el)*.75); c=mix(c,teinte,dans*(.72+.07*fk)); }
  // le disque, qui se lève derrière la crête
  float hs=mix(-2.,4.2,uAube), ds=length(vec2(az,el-hs)); c+=vec3(1.,.80,.50)*(smoothstep(.62,.42,ds)*22.+exp(-ds*1.1)*1.6*uAube);
  // les dernières étoiles
  vec2 g=vec2(az*2.2,el*2.2), i=floor(g); float s=h(i); vec2 o=vec2(h(i+3.1),h(i+7.7))*.7+.15; float et=step(.972,s)*smoothstep(.085,.0,length(fract(g)-o)); c+=vec3(.75,.88,1.)*et*(.35+.65*h(i+1.3))*(1.-uAube)*(1.-uAube)*smoothstep(14.,34.,el)*.9;
  c+=(h(gl_FragCoord.xy+fract(uT))-.5)*.004;
  sortie=vec4(uLin>.5?max(c,0.):pow(max(c,0.)/(1.+max(c,0.)),vec3(1./2.2)),1.); }`));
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
export function Firmament({ gl, vueProjection, camera, temps, reglages, lineaire }) {
  const e = preparer(gl);
  // la photo du ciel est une image de la page : elle n'est chargée que par la page qui s'en sert
  if (!e.lue) { const i = document.querySelector('img.photo-aube, .photo-aube img'); if (i) { i.loading = 'eager'; if (i.complete && i.naturalWidth) { e.im = i; e.lue = true; } } }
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
