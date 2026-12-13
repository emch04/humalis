// Les traînées de lumière : une par langage, à la vitesse mesurée dans les bancs d'essai (spectral-norm, 1 000 ; plus le temps est
// court, plus la lumière va vite). Le départ est donné au fond de la vallée ; après l'arrivée de la première, la course recommence.
const TRACE = [26.0,7.04,-430.0,26.83,7.27,-425.04,27.62,7.54,-420.08,28.41,7.84,-415.12,29.19,8.17,-410.16,29.98,8.53,-405.2,30.77,8.92,-400.23,31.58,9.34,-395.27,32.4,9.78,-390.32,33.23,10.25,-385.36,34.09,10.73,-380.41,34.96,11.23,-375.46,35.86,11.74,-370.52,36.79,12.27,-365.58,37.75,12.81,-360.65,38.76,13.36,-355.73,39.82,13.93,-350.82,40.99,14.51,-345.93,42.34,15.1,-341.09,43.83,15.69,-336.3,45.43,16.28,-331.53,47.11,16.85,-326.8,48.83,17.41,-322.08,50.57,17.93,-317.36,52.3,18.39,-312.64,53.99,18.77,-307.91,55.61,19.06,-303.16,57.12,19.23,-298.37,58.51,19.27,-293.54,59.72,19.18,-288.66,60.72,18.94,-283.74,61.46,18.57,-278.77,61.9,18.08,-273.76,61.98,17.49,-268.74,61.63,16.8,-263.73,60.86,16.05,-258.77,59.76,15.26,-253.87,58.4,14.44,-249.03,56.83,13.61,-244.26,55.12,12.81,-239.53,53.31,12.05,-234.84,51.45,11.35,-230.18,49.57,10.74,-225.52,47.72,10.21,-220.85,45.95,9.77,-216.15,44.29,9.42,-211.4,42.8,9.16,-206.6,41.56,9.0,-201.74,40.62,8.92,-196.8,40.08,8.93,-191.81,39.97,9.01,-186.79,40.15,9.17,-181.77,40.58,9.38,-176.76,41.23,9.64,-171.78,42.08,9.96,-166.83,43.1,10.32,-161.91,44.28,10.71,-157.02,45.58,11.14,-152.17,46.99,11.61,-147.35,48.49,12.09,-142.55,50.06,12.59,-137.78,51.69,13.07,-133.03,53.34,13.54,-128.28,55.01,13.97,-123.54,56.68,14.37,-118.8,58.33,14.71,-114.06,60.18,15.01,-109.39,62.31,15.26,-104.84,64.64,15.45,-100.38,67.11,15.59,-96.01,69.69,15.67,-91.7,72.31,15.69,-87.41,74.93,15.64,-83.13,77.5,15.52,-78.81,79.96,15.34,-74.43,82.25,15.09,-69.96,84.29,14.78,-65.37,85.99,14.41,-60.64,87.24,13.99,-55.77,87.94,13.52,-50.8,87.96,13.0,-45.78,87.28,12.46,-40.81,86.07,11.89,-35.93,84.48,11.31,-31.17,82.63,10.72,-26.5,80.6,10.15,-21.9,78.47,9.59,-17.35,76.29,9.07,-12.83,74.12,8.58,-8.29,72.03,8.13,-3.72,70.09,7.73,0.91,68.37,7.38,5.63,67.0,7.09,10.46,66.15,6.87,15.41,66.02,6.7,20.43,66.78,6.58,25.39,68.29,6.5,30.18,70.37,6.45,34.75,72.83,6.43,39.13,75.55,6.42,43.35,78.41,6.41,47.48,81.34,6.41,51.56,84.24,6.41,55.66,87.04,6.41,59.84,89.61,6.41,64.15,91.8,6.41,68.67,93.37,6.41,73.44,94.01,6.42,78.41,93.57,6.42,83.41,92.25,6.42,88.26,90.34,6.42,92.9,88.04,6.43,97.37,85.5,6.43,101.7,82.84,6.44,105.96,80.14,6.44,110.2,77.49,6.45,114.47,74.99,6.47,118.82,72.77,6.49,123.33,71.02,6.51,128.04,70.07,6.53,132.96,70.24,6.55,137.97,71.52,6.58,142.82,73.54,6.6,147.42,76.01,6.62,151.79,78.72,6.64,156.02,81.51,6.65,160.2,84.24,6.66,164.42,86.74,6.67,168.78,88.79,6.67,173.36,90.06,6.66,178.21,90.12,6.65,183.22,88.79,6.64,188.05,86.46,6.62,192.5,83.58,6.6,196.61,80.38,6.57,200.48,77.0,6.55,204.2,73.51,6.52,207.82,69.99,6.49,211.4,66.48,6.47,215.0,63.03,6.45,218.65,59.72,6.43,222.43,56.65,6.42,226.41,54.02,6.42,230.68,52.16,6.42,235.34,51.54,6.43,240.31,52.11,6.45,245.29,53.54,6.47,250.1,55.53,6.49,254.72,57.83,6.51,259.18,60.27,6.54,263.57,62.71,6.56,267.97,64.96,6.58,272.46,66.81,6.6,277.13,67.89,6.61,282.03,67.84,6.62,287.04,66.89,6.63,291.97,65.28,6.63,296.72,63.21,6.63,301.3,60.9,6.63,305.76,58.53,6.63,310.19,56.25,6.62,314.67,54.21,6.62,319.26,52.55,6.62,324.0,51.29,6.62,328.87,50.14,6.63,333.75,49.05,6.64,338.66,48.04,6.66,343.58,47.13,6.68,348.52,46.31,6.72,353.48,45.61,6.76,358.46,45.02,6.81,363.45,44.56,6.86,368.45,44.23,6.93,373.46,44.03,6.99,378.48,44.0,7.06,383.51,44.14,7.14,388.53,44.4,7.22,393.55,44.76,7.31,398.56,45.19,7.41,403.56,45.67,7.51,408.56,46.19,7.62,413.56,46.75,7.73,418.56,47.33,7.85,423.55,47.94,7.97,428.53,48.55,8.09,433.52,49.16,8.21,438.51,49.75,8.33,443.5];
const LONGUEUR = 937.1;
// nom, temps mesuré (ms), couleur, place sur la route (m), éclat
const COUREURS = [
  ['Humalis', 23.7, [0.46, 1.0, 0.03], 1.9, 1.5],
  ['Rust', 26.2, [1.0, 0.42, 0.10], -1.9, 0.9],
  ['Go', 34.2, [0.30, 0.62, 1.0], 0.7, 0.8],
  ['C++', 34.3, [1.0, 0.86, 0.66], -0.7, 0.8],
  ['JavaScript', 49.0, [1.0, 0.70, 0.16], 3.0, 0.7],
  ['Python', 3187.3, [1.0, 0.14, 0.06], -3.0, 0.9],
];
const VITESSE = 66; // m/s pour le plus rapide
const etats = new WeakMap();
function preparer(gl) {
  let e = etats.get(gl); if (e) return e;
  const etape = (g, c) => { const s = gl.createShader(g); gl.shaderSource(s, c); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('trainees : ' + gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, etape(gl.VERTEX_SHADER, `#version 300 es
layout(location=0) in vec4 aP; layout(location=1) in vec3 aN; layout(location=2) in float aC; // place et distance ; travers ; côté
uniform mat4 uVP; uniform vec3 uOeil; uniform float uTravers,uLarge,uHaut,uSol,uPixel; out float vS,vC; out float vD;
void main(){ vec3 p=aP.xyz+aN*uTravers+vec3(0.,uHaut,0.); float d=length(p-uOeil); vD=d; vS=aP.w; vC=aC;
  if(uSol>.5) p+=aN*aC*uLarge; else { vec3 t=normalize(cross(aN,vec3(0.,1.,0.))); vec3 c=normalize(cross(p-uOeil,t)); p+=c*aC*max(uLarge,d*uPixel); }
  gl_Position=uVP*vec4(p,1.); }`));
  gl.attachShader(p, etape(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; in float vS,vC,vD; out vec4 sortie; uniform vec3 uC; uniform float uT,uV,uTour,uSol,uForce,uLong;
float trace(float t){ float x=t*uV-vS;
  // au sol, la lueur précède un peu la lumière et monte en douceur : sans cela, elle avancerait avec un bord net
  if(uSol>.5){ float y=max(x,0.), g=y/uV; return smoothstep(-30.,18.,x)*(exp(-y/46.)*1.6+exp(-g/3.2)*.42+exp(-g/11.)*.17)+exp(-x*x/420.)*.8; }
  if(x<0.) return 0.; float age=x/uV; return exp(-x/46.)*1.6+exp(-age/3.2)*.42+exp(-age/11.)*.17+exp(-x*x/18.)*5.; }
void main(){ float b=trace(uT)+step(uV*uTour,uLong*50.)*trace(uT+uTour)*step(.0,uT); b*=smoothstep(0.,40.,vS)*(1.-smoothstep(uLong-6.,uLong,vS)); float a=uSol>.5?pow(max(1.-abs(vC),0.),2.2):exp(-vC*vC*4.5);
  float brume=exp(-vD/620.); vec3 c=uC*b*a*uForce*brume; if(uSol<.5) c+=vec3(1.)*b*a*a*uForce*.07*brume; sortie=vec4(c,0.); }`));
  gl.linkProgram(p);
  const n0 = TRACE.length / 3, k = 4, pts = []; const v = (i, c) => TRACE[Math.max(0, Math.min(n0 - 1, i)) * 3 + c];
  for (let i = 0; i < n0 - 1; i++) for (let j = 0; j < k; j++) { const u = j / k, q = []; for (let c = 0; c < 3; c++) { const a = v(i - 1, c), b = v(i, c), d = v(i + 1, c), f = v(i + 2, c); q.push(0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - f) * u * u + (3 * b - a - 3 * d + f) * u * u * u)); } pts.push(q); }
  const P = [], N = [], C = []; let s = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let tx = b[0] - a[0], tz = b[2] - a[2]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]); for (const c of [-1, 1]) { P.push(...pts[i], s); N.push(-tz, 0, tx); C.push(c); } }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const att = (i, d, t) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, t, gl.FLOAT, false, 0, 0); }; att(0, P, 4); att(1, N, 3); att(2, C, 1); gl.bindVertexArray(null);
  const lieux = new Map(); e = { p, vao, n: C.length, l: (x) => { if (!lieux.has(x)) lieux.set(x, gl.getUniformLocation(p, x)); return lieux.get(x); } }; etats.set(gl, e); return e;
}
export function Trainees({ gl, vueProjection, camera, temps, reglages }) {
  const e = preparer(gl), l = e.l, tour = LONGUEUR / VITESSE + 2.5, t = (temps + (reglages.avance ?? 6)) % tour;
  gl.useProgram(e.p); gl.uniformMatrix4fv(l('uVP'), false, vueProjection); gl.uniform3f(l('uOeil'), camera[0], camera[1], camera[2]); gl.uniform1f(l('uT'), t); gl.uniform1f(l('uTour'), tour); gl.uniform1f(l('uLong'), LONGUEUR); gl.uniform1f(l('uPixel'), 0.0011);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.bindVertexArray(e.vao);
  for (const [, ms, c, travers, eclat] of COUREURS) {
    gl.uniform1f(l('uV'), Math.max(VITESSE * COUREURS[0][1] / ms, 0.6)); gl.uniform3f(l('uC'), ...c);
    gl.uniform1f(l('uSol'), 1); gl.uniform1f(l('uLarge'), 13); gl.uniform1f(l('uHaut'), 0.55); gl.uniform1f(l('uTravers'), travers * 0.5); gl.uniform1f(l('uForce'), 0.12 * eclat); gl.drawArrays(gl.TRIANGLE_STRIP, 0, e.n);
    gl.uniform1f(l('uSol'), 0); gl.uniform1f(l('uLarge'), 0.075); gl.uniform1f(l('uForce'), 2.1 * eclat);
    for (const d of [-0.28, 0.28]) { gl.uniform1f(l('uHaut'), 0.72); gl.uniform1f(l('uTravers'), travers + d); gl.drawArrays(gl.TRIANGLE_STRIP, 0, e.n); }
  }
  gl.bindVertexArray(null); gl.depthMask(true); gl.disable(gl.BLEND);
}
