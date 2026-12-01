// Un fanion qui flotte, dessiné à la main avec WebGL 2 :
//   utiliser dessin 3d "Fanion" sur web "./natif/fanion.js" et sur apple "./natif/Fanion.swift"
// Humalis l'appelle à chaque image, dans la passe de la scène 3d, avec { gl, vueProjection, camera, modele, temps, reglages }.
const programmes = new WeakMap();

function preparer(gl) {
  let p = programmes.get(gl);
  if (p) return p;
  const etape = (genre, code) => {
    const s = gl.createShader(genre);
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('fanion : ' + gl.getShaderInfoLog(s));
    return s;
  };
  const programme = gl.createProgram();
  gl.attachShader(programme, etape(gl.VERTEX_SHADER, `#version 300 es
layout(location = 0) in vec2 aPoint;
uniform mat4 uVueProjection;
uniform mat4 uModele;
uniform float uTemps;
uniform float uVent;
out float vClair;
void main() {
  float onde = sin(aPoint.x * 4.0 - uTemps * 6.0) * 0.15 * uVent * aPoint.x;
  vClair = 0.75 + onde;
  gl_Position = uVueProjection * uModele * vec4(aPoint.x, aPoint.y, onde, 1.0);
}`));
  gl.attachShader(programme, etape(gl.FRAGMENT_SHADER, `#version 300 es
precision mediump float;
in float vClair;
uniform vec3 uCouleur;
out vec4 sortie;
void main() { sortie = vec4(uCouleur * vClair, 1.0); }`));
  gl.linkProgram(programme);
  // Un triangle découpé en bandes, la pointe à droite : il ondule avec le temps.
  const points = [];
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n, ha = 0.5 * (1 - a), hb = 0.5 * (1 - b);
    points.push(a, -ha, b, -hb, a, ha, a, ha, b, -hb, b, hb);
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  p = { programme, vao, n: points.length / 2, lieu: (nom) => gl.getUniformLocation(programme, nom) };
  programmes.set(gl, p);
  return p;
}

export function Fanion({ gl, vueProjection, modele, temps, reglages }) {
  const p = preparer(gl);
  gl.useProgram(p.programme);
  gl.uniformMatrix4fv(p.lieu('uVueProjection'), false, vueProjection);
  gl.uniformMatrix4fv(p.lieu('uModele'), false, modele);
  gl.uniform1f(p.lieu('uTemps'), temps);
  gl.uniform1f(p.lieu('uVent'), reglages.vent ?? 1);
  gl.uniform3fv(p.lieu('uCouleur'), [0.95, 0.75, 0.1]);
  gl.bindVertexArray(p.vao);
  gl.drawArrays(gl.TRIANGLES, 0, p.n);
  gl.bindVertexArray(null);
}
