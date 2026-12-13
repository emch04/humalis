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
const vec4 B=vec4(-115.225,115.137,68.000,8.000); const float SOLEIL=-3.0;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(fract(sin(i*127.1)*43758.5453),fract(sin((i+1.)*127.1)*43758.5453),f); }
float crete(float x){ float s=0.,a=.5; for(int k=0;k<5;k++){ s+=a*(1.-abs(2.*n1(x)-1.)); x=x*2.07+17.3; a*=.5; } return s; }
void main(){ vec4 q=uInv*vec4(vP,1.,1.); vec3 d=normalize(q.xyz/q.w-uOeil); float el=degrees(asin(clamp(d.y,-1.,1.))), azi=degrees(atan(d.x,-d.z)), az=azi-(4.00);
  float eh=max(el,8.50); vec2 uv=vec2((az-B.x)/(B.y-B.x),(B.z-eh)/(B.z-B.w)); vec3 P=pow(texture(uPhoto,clamp(uv,.001,.999)).rgb,vec3(3.2)); float L=dot(P,vec3(.2126,.7152,.0722)); vec3 c=P;
  float haut=smoothstep(0.,50.,el); c=max(P*9.-vec3(.012),0.)*mix(vec3(.55,.75,1.15),vec3(.75,.85,1.05),haut); c=c*.75*smoothstep(9.,17.,el)+vec3(.0035,.009,.022)+vec3(.010,.022,.040)*exp(-max(el,0.)/10.);
  // l'aurore : trois rideaux de lumière qui ondulent
  for(int k=0;k<3;k++){ float fk=float(k), x=azi+fk*41.+uT*(.14+.05*fk)+2.4*sin(el*.16+uT*.11+fk); float pli=8.*sin(x*.047+fk*2.3+uT*.03)+4.*sin(x*.121+uT*.06+fk)+7.*(n1(x*.07+fk*9.)-.5); float b=15.+fk*9.+pli, e=el-b, l=6.5+3.*fk+5.*n1(x*.11+uT*.05+fk*5.); float ray=.58+.42*n1(x*.42+uT*.09+fk)+.30*(n1(x*1.5-uT*.16)-.5)+.14*(n1(x*4.1+uT*.2)-.5);
    float I=smoothstep(-2.6,1.2,e)*exp(-pow(max(e,0.)/l,1.15))*ray*smoothstep(74.,26.,abs(azi-(6.+fk*14.)))*(.18+.95*pow(n1(x*.05+uT*.025+fk*3.),1.3)); vec3 t=mix(vec3(.16,1.,.40),vec3(.40,.30,.95),smoothstep(3.,17.,e)); c+=t*I*(.60-.13*fk); }
  c*=1.-.55*smoothstep(4.,0.,el);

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
export function CielDeNuit({ gl, vueProjection, camera, temps, reglages, lineaire }) {
  const e = preparer(gl);
  // la photo du ciel est une image de la page : elle n'est chargée que par la page qui s'en sert
  if (!e.lue) { const i = document.querySelector('img.photo-nuit, .photo-nuit img'); if (i) { i.loading = 'eager'; if (i.complete && i.naturalWidth) { e.im = i; e.lue = true; } } }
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
