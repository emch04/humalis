// Quelques flocons, portés par le vent : des points autour de la caméra, entièrement animés par la carte graphique.
const etats = new WeakMap();
const NOMBRE = 5200;
function preparer(gl) {
  let e = etats.get(gl);
  if (e) return e;
  const etape = (genre, code) => { const s = gl.createShader(genre); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('flocons : ' + gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, etape(gl.VERTEX_SHADER, `#version 300 es
uniform mat4 uVP; uniform vec3 uOeil; uniform float uT; uniform float uH; uniform float uForce; out float vA;
float h(float n){ return fract(sin(n*91.345)*47453.5453); }
void main(){ float i=float(gl_VertexID); vec3 g=vec3(h(i),h(i+.37),h(i+.71)), B=vec3(38.,20.,38.); float v=.55+.5*h(i+.9);
  vec3 q=g*B+vec3(uT*.55+sin(uT*.7+i)*.45,-uT*v,uT*.12+cos(uT*.6+i*1.7)*.4); q=mod(q-uOeil+B*.5,B)-B*.5; vec4 c=uVP*vec4(uOeil+q,1.); gl_Position=c;
  float d=length(q); gl_PointSize=clamp(uH*.05*(.6+.7*h(i+.2))/max(d,.5),1.2,uH*.011); vA=uForce*(1.-smoothstep(8.,19.,d))*smoothstep(1.5,4.,d)*(.5+.5*h(i+.5)); if(h(i+.13)>uForce) vA=0.; }`));
  gl.attachShader(p, etape(gl.FRAGMENT_SHADER, `#version 300 es
precision mediump float; in float vA; out vec4 sortie; uniform vec3 uC;
void main(){ float r=length(gl_PointCoord-.5); float a=vA*(1.-smoothstep(.1,.5,r)); if(a<.01) discard; sortie=vec4(uC,a); }`));
  gl.linkProgram(p); e = { p, vao: gl.createVertexArray(), l: (n) => gl.getUniformLocation(p, n) }; etats.set(gl, e); return e;
}
export function Flocons({ gl, vueProjection, camera, temps, reglages, lineaire }) {
  const force = reglages.force ?? 1; if (force <= 0) return;
  const e = preparer(gl), j = reglages.jour ?? 0, g = lineaire ? 1 : 0.8;
  gl.useProgram(e.p); gl.uniformMatrix4fv(e.l('uVP'), false, vueProjection); gl.uniform3f(e.l('uOeil'), camera[0], camera[1], camera[2]); gl.uniform1f(e.l('uT'), temps); gl.uniform1f(e.l('uH'), gl.drawingBufferHeight); gl.uniform1f(e.l('uForce'), force);
  gl.uniform3f(e.l('uC'), (0.6 + 1.0 * j) * g, (0.7 + 0.75 * j) * g, (0.86 + 0.4 * j) * g);
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); gl.bindVertexArray(e.vao); gl.drawArrays(gl.POINTS, 0, NOMBRE); gl.bindVertexArray(null); gl.depthMask(true); gl.disable(gl.BLEND);
}
