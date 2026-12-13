// La Terre vue de l'espace, pour la page « Pourquoi ». Deux images de la NASA (le sol ; les nuages au-dessus des villes) sont
// déjà dans la page : la carte graphique fait le reste, en un seul passage : lumière, atmosphère, villes, nuages et ombres.
const etats = new WeakMap();
const SOMMETS = `#version 300 es
out vec2 vP; void main(){ vec2 q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vP=q; gl_Position=vec4(q,0.9999,1.); }`;
const PIXELS = `#version 300 es
precision highp float; in vec2 vP; out vec4 sortie;
uniform sampler2D uJour, uNuit; uniform float uT, uLever, uRapport, uLin, uPret; uniform vec2 uCentre; uniform float uRayon;
const float PI=3.14159265; const float HA=1.026; // l'atmosphère, un peu plus haute que la vraie pour qu'on la voie
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec2 sphere(vec3 o,vec3 d,float r){ float b=dot(o,d),c=dot(o,o)-r*r,e=b*b-c; if(e<0.) return vec2(1.,-1.); e=sqrt(e); return vec2(-b-e,-b+e); }
vec2 carte(vec3 n,float tour){ n=vec3(n.x,n.y*.906+n.z*.423,n.z*.906-n.y*.423); n=vec3(n.x*.966-n.y*.259,n.y*.966+n.x*.259,n.z); float lon=atan(n.x,n.z)+tour, lat=asin(clamp(n.y,-1.,1.)); return vec2(fract(lon/(2.*PI)+.5),.5-lat/PI); }
vec4 lire(sampler2D s,vec2 uv,vec2 dx,vec2 dy){ return textureGrad(s,uv,dx,dy); }
float densite(vec3 p,float e){ return exp(-max(length(p)-1.,0.)/(.0052*e)); }
// l'épaisseur d'air entre un point et le Soleil, approchée : rasante, elle rougit la lumière
float air(vec3 p,vec3 s){ float r=length(p), m=dot(p,s)/r, h=max(r-1.,0.)/.0052; float a=exp(-h); float x=max(m,0.); float v=a/(x+.15*pow(1.65+degrees(acos(clamp(m,-1.,1.)))*-.0+93.885-degrees(acos(clamp(x,0.,1.))),-1.253)); if(m<0.){ float b=r*sqrt(max(1.-m*m,0.)); v=b<1.?60.:2.*exp(-(b-1.)/.0052)*38.-v*.0; } return min(v,60.); }
vec3 transmis(float a){ return exp(-a*vec3(.028,.072,.19)); }
void main(){
  vec2 q=vP*vec2(uRapport,1.); vec3 d=normalize(vec3(q*.46,-1.)), C=vec3(uCentre.x,uCentre.y,-uRayon*1.72), o=-C/uRayon;
  // le Soleil : derrière la Terre, il sort au bord gauche
  vec3 haut=normalize(vec3(-.50,.86,0.)); float a=mix(-.20,.062,uLever); vec3 vers=normalize(C); vec3 cote=normalize(haut-dot(haut,vers)*vers); float demi=asin(clamp(1./length(o),0.,1.)); vec3 s=normalize(vers*cos(demi+a)+cote*sin(demi+a));
  vec3 c=vec3(0.); vec2 t=sphere(o,d,1.), ta=sphere(o,d,HA); bool sol=t.y>0.&&t.x>0.;
  // les étoiles
  if(!sol){ for(int k=0;k<2;k++){ vec2 g=vP*vec2(uRapport,1.)*(k==0?26.:64.)+float(k)*17.; vec2 i=floor(g); float x=h2(i); vec2 u=vec2(h2(i+3.1),h2(i+7.7))*.8+.1; float e=step(k==0?.90:.93,x)*exp(-pow(length(fract(g)-u)*(k==0?24.:14.),2.)); c+=mix(vec3(.65,.78,1.),vec3(1.,.86,.7),h2(i+9.2))*e*(.06+.94*pow(h2(i+1.7),6.))*(k==0?1.7:.55); } }
  float mu=dot(d,s);
  if(sol){
    vec3 p=o+d*t.x, n=normalize(p); float tour=uT*.006+PREMIER; float nl=dot(n,s)+.30*uLever;
    vec2 uv=carte(n,tour); vec3 px=normalize(o+d*t.x+dFdx(p)), py=normalize(o+d*t.x+dFdy(p)); vec2 ux=carte(px,tour)-uv, uy=carte(py,tour)-uv; ux.x-=round(ux.x); uy.x-=round(uy.x);
    vec3 sol3=pow(lire(uJour,uv,ux,uy).rgb,vec3(2.2)); float ocean=clamp((sol3.b-sol3.r*1.4)*14.,0.,1.)*step(dot(sol3,vec3(.33)),.12);
    vec2 un=carte(n,tour+uT*.0012); vec2 demiY=vec2(1.,.5); float nua=lire(uNuit,un*demiY,ux*demiY,uy*demiY).r; float ville=lire(uNuit,uv*demiY+vec2(0.,.5),ux*demiY,uy*demiY).r;
    // l'ombre et le relief des nuages : on regarde un peu vers le Soleil
    vec3 tg=normalize(s-nl*n); vec2 us=carte(normalize(n+tg*.006),tour+uT*.0012); float nuS=lire(uNuit,us*demiY,ux*demiY,uy*demiY).r; float relief=clamp((nua-nuS)*1.6,-.5,.9);
    vec3 lum=mix(vec3(1.,.34,.10),vec3(1.,.86,.70),smoothstep(.0,.26,nl))*smoothstep(-.08,.10,nl)*mix(2.2,3.6,smoothstep(0.,.3,nl)); float jour=smoothstep(-.02,.22,nl);
    float diff=max(nl,0.)+.035*smoothstep(-.12,.1,nl);
    vec3 surface=sol3*1.15*diff*(1.-nuS*.55); vec3 hv=normalize(s-d); surface+=ocean*pow(max(dot(n,hv),0.),70.)*.9*vec3(1.,.8,.55);
    vec3 nuages=vec3(.86,.88,.92)*(diff*(1.+relief)+.10*smoothstep(-.10,.15,nl)+max(relief,0.)*.22*smoothstep(-.06,.05,nl)*(1.-jour));
    c=lum*mix(surface,nuages,nua*.94);
    // la nuit : la Lune donne un peu de bleu aux nuages, les villes percent en dessous
    float nuit=1.-smoothstep(-.16,.015,nl); vec3 lune=normalize(vec3(.55,.35,.75)); float nm=max(dot(n,lune),0.);
    c+=nuit*(sol3*vec3(.10,.16,.28)*.16+nua*vec3(.030,.042,.066)*(.5+1.1*relief+.3))*(.35+nm);
    float v=ville*ville; vec3 or=mix(vec3(1.,.42,.10),vec3(1.,.70,.36),clamp(v*1.1,0.,1.)); c+=nuit*or*(v*v*2.6+v*.42)*(1.-nua*.80);
    float flou=textureLod(uNuit,uv*demiY+vec2(0.,.5),4.2).r; c+=nuit*vec3(1.,.50,.18)*flou*.16*(1.-nua*.35);
    ta.y=t.x;
  }
  // l'atmosphère : douze pas dans l'air
  if(ta.y>0.&&ta.y>ta.x){ float t0=max(ta.x,0.), pas=(ta.y-t0)/12.; vec3 R=vec3(0.), M=vec3(0.); float od=0.; for(int k=0;k<12;k++){ vec3 p=o+d*(t0+pas*(float(k)+.5)); float dr=densite(p,1.)*pas, dm=densite(p,.35)*pas; od+=dr*190.; vec3 tr=transmis(air(p,s)+od*.35); float omb=smoothstep(-.012,.012,length(p-dot(p,s)*s)-1.+max(dot(p,s),0.)*9.); R+=dr*tr*omb; M+=dm*tr*omb; }
    float pr=.75*(1.+mu*mu), g=.80, pm=.12*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5); vec3 air3=R*vec3(5.8,13.5,33.1)*pr*2.3+M*vec3(21.)*pm*2.2; c=c*exp(-od*vec3(.010,.022,.05))+air3; }
  // le Soleil et sa lumière, cachés par la Terre
  float cache=1.; { vec2 x=sphere(o,s,1.); float b=length(o-dot(o,s)*s); cache=smoothstep(.9985,1.0045,b); } if(!sol){ float ang=degrees(acos(clamp(mu,-1.,1.))); c+=vec3(1.,.88,.68)*smoothstep(.62,.40,ang)*60.*transmis(air(o+d*max(-dot(o,d),0.),s)*.25); }
  { float ang=degrees(acos(clamp(mu,-1.,1.))); vec3 halo=vec3(1.,.66,.36)*(exp(-ang*.62)*1.5+exp(-ang*.17)*.17)+vec3(1.,.85,.62)*exp(-ang*2.2)*3.; float ec=atan(dot(d-s*mu,normalize(cross(s,vec3(0.,1.,0.)))),dot(d-s*mu,vec3(0.,1.,0.))); halo*=1.+.22*sin(ec*9.+1.3)*sin(ec*5.)*exp(-ang*.25); c+=halo*(cache*.9+.10*uLever); }
  c*=uPret; c+=(h2(gl_FragCoord.xy+fract(uT))-.5)*.0035;
  sortie=vec4(uLin>.5?max(c,0.):pow(1.-exp(-max(c,0.)),vec3(1./2.2)),1.);
}`;
function preparer(gl) {
  let e = etats.get(gl); if (e) return e;
  const etape = (g, code) => { const s = gl.createShader(g); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('terre : ' + gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, etape(gl.VERTEX_SHADER, SOMMETS)); gl.attachShader(p, etape(gl.FRAGMENT_SHADER, PIXELS.replace('PREMIER', '(.62)'))); gl.linkProgram(p);
  const image = (nom) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); return { t, nom, prete: false }; };
  e = { p, vao: gl.createVertexArray(), jour: image('terre-jour'), nuit: image('terre-nuit'), depuis: 0, lieux: new Map() };
  e.l = (n) => { if (!e.lieux.has(n)) e.lieux.set(n, gl.getUniformLocation(p, n)); return e.lieux.get(n); };
  etats.set(gl, e); return e;
}
function charger(gl, i) {
  if (i.prete) return; const im = document.querySelector('img.' + i.nom + ', .' + i.nom + ' img'); if (!im || !im.complete || !im.naturalWidth) { if (im) im.loading = 'eager'; return; }
  const ani = gl.getExtension('EXT_texture_filter_anisotropic'); gl.bindTexture(gl.TEXTURE_2D, i.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (ani) gl.texParameterf(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 8); i.prete = true;
}
export function Terre({ gl, temps, reglages, lineaire }) {
  const e = preparer(gl); gl.activeTexture(gl.TEXTURE0); charger(gl, e.jour); charger(gl, e.nuit);
  if (e.jour.prete && e.nuit.prete && !e.depuis) e.depuis = temps || 0.001;
  const v = gl.getParameter(gl.VIEWPORT); const age = e.depuis ? temps - e.depuis : 0; const u = Math.min(1, Math.max(0, (age - 0.6) / (reglages.duree ?? 9))); const lever = 1 - (1 - u) ** 3;
  gl.useProgram(e.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.jour.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, e.nuit.t); gl.uniform1i(e.l('uJour'), 0); gl.uniform1i(e.l('uNuit'), 1);
  gl.uniform1f(e.l('uT'), temps); gl.uniform1f(e.l('uLever'), lever); gl.uniform1f(e.l('uRapport'), v[2] / v[3]); gl.uniform1f(e.l('uLin'), lineaire ? 1 : 0); gl.uniform1f(e.l('uPret'), Math.min(1, age / 1.2)); gl.uniform2f(e.l('uCentre'), reglages.x ?? 1.35, reglages.y ?? -1.1); gl.uniform1f(e.l('uRayon'), reglages.rayon ?? 1.55);
  gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(e.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.depthMask(true); gl.activeTexture(gl.TEXTURE0);
}
