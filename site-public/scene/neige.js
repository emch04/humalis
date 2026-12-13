// La page introuvable : une plaine de neige dans la brume, au lever du jour. Quelqu'un d'invisible s'éloigne : ses pas s'enfoncent
// un par un, puis le vent les efface. Tout est calculé par la carte graphique : le relief, les pas, le ciel et la brume.
const etats = new WeakMap();
const SOMMETS = `#version 300 es
out vec2 vP; void main(){ vec2 q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vP=q; gl_Position=vec4(q,0.9999,1.); }`;
const PIXELS = `#version 300 es
precision highp float; in vec2 vP; out vec4 sortie;
uniform mat4 uInv, uVP; uniform vec3 uOeil; uniform float uT, uLin; uniform vec4 uMarche; uniform vec2 uPanneau;
const float PAS=.72, DEPART=1.90, TAILLE=1.55; // la marche : longueur d'un pas, premier pas, pointure
const vec3 SOLEIL=normalize(vec3(.335,.088,-.94)); const vec3 LUMIERE=normalize(vec3(.46,.27,-.80));
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float b(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
float nuee(vec2 p){ float s=0., a=.5; for(int k=0;k<5;k++){ s+=a*b(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
// le chemin : il part du bas de l'image et s'en va vers la lumière
float chemin(float z){ return .02+.052*z+.16*sin(z*.33+.4); }
// un pas, vu du dessus : x de côté, y vers l'avant ; négatif à l'intérieur de la semelle
float semelle(vec2 q){ q.x-=.010*sin(q.y*9.); float v=clamp(q.y,-.145,.155); float l=mix(.040,.054,smoothstep(-.06,.07,v))-.010*smoothstep(-.10,-.02,v)*(1.-smoothstep(-.02,.06,v)); float a=q.y>.0?.155-.054:.145-.040; float y=max(abs(q.y)-a,0.); return length(vec2(q.x,y*(q.y>0.?1.:1.05)))-l; }
// la hauteur laissée par les pas autour de p : (relief, creux)
vec2 pas(vec2 p){ float z=-p.y, k0=floor((z-DEPART)/PAS+.5); vec2 r=vec2(0.);
  for(float j=-1.;j<=1.;j++){ float k=k0+j; if(k<0.||k>=uMarche.x) continue; float ne=uMarche.y-k*uMarche.z; float p0=smoothstep(0.,.16,ne); if(p0<=0.) continue; p0*=uMarche.w;
    float zk=DEPART+k*PAS+(h(vec2(k,3.))-.5)*.07, cote=mod(k,2.)<.5?-1.:1.; vec2 c=vec2(chemin(zk)+cote*.15+(h(vec2(k,9.))-.5)*.03,-zk); float a=atan(chemin(zk+.1)-chemin(zk-.1),.2)+cote*.12+(h(vec2(k,5.))-.5)*.10;
    vec2 q=p-c; q=vec2(q.x*cos(a)+q.y*sin(a),-(-q.x*sin(a)+q.y*cos(a))*-1.); q/=TAILLE; q.x*=cote; float bord=(b(p*30.)-.5)*.010+(b(p*85.)-.5)*.0025; float d=semelle(q)+bord; if(d>.16) continue;
    float creux=1.-smoothstep(-.024,.008,d); float dess=creux*(.5+.5*sin((q.y+abs(q.x)*.55)*205.))*smoothstep(-.012,-.024,d)*step(.018,abs(q.y+.045)); float talon=creux*smoothstep(.018,.010,abs(q.y+.045));
    float bourrelet=exp(-pow((d-.016)/.016,2.))*(.35+1.1*b(p*26.+k)); float mottes=smoothstep(.62,.95,b(p*30.+k*3.))*smoothstep(.10,.02,d)*step(0.,d);
    float rel=-creux*.056+dess*.010+talon*.014+bourrelet*.016+mottes*.006; if(abs(rel)*p0>abs(r.x)) r.x=rel*p0; r.y=max(r.y,creux*p0); }
  return r; }
float sol(vec2 p){ float s=.16*(b(p*.16)-.5)+.05*(b(p*vec2(.35,.8)+3.)-.5); vec2 v=mat2(.94,.34,-.34,.94)*p; s+=.016*(b(v*vec2(1.1,4.2))-.5)+.0045*(b(v*vec2(5.,17.))-.5); return s; }
float butte(vec2 p){ vec2 q=p-uPanneau; float r=length(q*vec2(.82,1.)); if(r>1.3) return 0.; return .085*exp(-r*r/.050)+.050*exp(-r*r/.26)*(.75+.5*b(p*5.))+.006*(b(p*24.)-.5)*exp(-r*r/.12); }
vec2 relief(vec2 p,bool pied){ vec2 r=pas(p); if(pied) r.x+=butte(p); return r; }
vec3 ciel(vec3 d){ float el=d.y, az=atan(d.x,-d.z), sa=atan(SOLEIL.x,-SOLEIL.z); float mu=max(dot(d,SOLEIL),0.), an=acos(min(mu,1.)); float chaud=smoothstep(-.62,.42,az-.06);
  vec3 bas=mix(vec3(.085,.115,.185),vec3(.50,.29,.22),chaud), haut=mix(vec3(.034,.056,.104),vec3(.17,.135,.155),chaud*.9); vec3 c=mix(bas,haut,smoothstep(.0,.34,el));
  vec2 q=vec2(az*2.2,el*6.5); float n=nuee(q*1.5+vec2(uT*.010,uT*.003)), m=nuee(q*vec2(1.2,2.2)+vec2(uT*.016,9.)+n*1.1); float voile=mix(.45,smoothstep(.28,.74,m),smoothstep(.015,.16,el));
  float lueur=exp(-an*3.6)*.80+exp(-an*10.)*1.1; c+=vec3(1.,.43,.13)*lueur*(.50+.95*voile); c+=vec3(1.,.63,.34)*exp(-an*2.0)*.10; c*=mix(1.,.74+.50*m,.75*smoothstep(.02,.18,el));
  float disque=smoothstep(.0150,.0085,an); c+=vec3(1.,.78,.46)*(disque*9.+exp(-an*60.)*2.6+exp(-an*22.)*.5); return c; }
float carre(vec2 q,vec2 c,vec2 t,float f){ vec2 e=smoothstep(-f,f,t-abs(q-c)); return e.x*e.y; }
void main(){
  vec4 w=uInv*vec4(vP,1.,1.); vec3 o=uOeil, d=normalize(w.xyz/w.w-o); vec3 c; float prof=.99999; vec3 fond=ciel(normalize(vec3(d.x,max(d.y,.004),d.z)));
  float sous=-d.y; c=fond;
  if(sous>.0012){
    float t=o.y/sous; for(int k=0;k<4;k++){ float y=sol((o+d*t).xz); t=mix(t,(o.y-y)/sous,.9); } t=clamp(t,0.,400.); vec3 p=o+d*t; vec2 r=vec2(0.); bool pied=length(p.xz-uPanneau)<1.6, pres=pied||(t<30.&&abs(p.x-chemin(-p.z))<.62);
    if(pres){ // on descend dans les pas : la vue rasante cache le fond derrière le bord
      float haut=pied?.165:.035, av=haut/sous, dt=(haut+.085)/sous/26.; float u=t-av; for(int k=0;k<29;k++){ vec3 q=o+d*u; float e=q.y-sol(q.xz)-relief(q.xz,pied).x; if(e<0.){ float x=u-dt, y=u; for(int m=0;m<4;m++){ float z=(x+y)*.5; vec3 g=o+d*z; if(g.y-sol(g.xz)-relief(g.xz,pied).x<0.) y=z; else x=z; } u=(x+y)*.5; break; } u+=dt; } t=u; p=o+d*t; r=relief(p.xz,pied); }
    float e=max(.0016,t*.0011); vec2 x=vec2(e,0.); float y0=sol(p.xz), yx=sol(p.xz+x.xy), yz=sol(p.xz+x.yx); if(pres){ y0+=r.x; yx+=relief(p.xz+x.xy,pied).x; yz+=relief(p.xz+x.yx,pied).x; }
    float grain=1./(1.+t*t*.09); vec2 g=p.xz*210.; vec2 gr=vec2(b(g)-b(g+vec2(1.,0.)),b(g)-b(g+vec2(0.,1.)))*.42+vec2(b(g*.31)-b(g*.31+vec2(.7,0.)),b(g*.31)-b(g*.31+vec2(0.,.7)))*.30; vec3 n=normalize(vec3(-(yx-y0)/e+gr.x*grain,1.,-(yz-y0)/e+gr.y*grain));
    // l'ombre : celle du relief tout proche, puis celle du panneau
    float om=1.; if(pres){ for(int k=1;k<=7;k++){ float s=float(k)*.020; vec3 q=p+LUMIERE*s; om=min(om,1.-.8*smoothstep(0.,.030,sol(q.xz)+relief(q.xz,pied).x-q.y-.004)); } }
    vec2 pl=p.xz-uPanneau; float s=-(pl.y)/LUMIERE.z*1.; if(s>0.){ vec3 q=p+LUMIERE*s; vec2 u=vec2(q.x-uPanneau.x,q.y); float f=.012+s*.035; u.x+=-.10*(u.y); float a=max(carre(u,vec2(0.,.72),vec2(.062,.76),f),carre(vec2(u.x,u.y-u.x*.20),vec2(.0,1.22),vec2(.52,.17),f)); om*=1.-a*.62*exp(-s*.16); }
    float chaud=smoothstep(-.62,.42,atan(d.x,-d.z)-.06); float nl=dot(n,LUMIERE); float dif=max(nl,0.)*1.0+.16*max(nl*.5+.5,0.);
    vec3 amb=mix(vec3(.095,.140,.250),vec3(.170,.172,.245),chaud)*(.72+.28*n.y); vec3 sun=mix(vec3(.20,.16,.18),vec3(1.25,.62,.36),chaud*.9); float ao=1.-r.y*.20;
    vec3 rebond=mix(vec3(.10,.16,.30),vec3(.30,.27,.36),chaud)*(r.y*.85+(1.-n.y)*1.15); c=.90*(amb*ao*1.10+rebond+sun*dif*om); c+=vec3(.05,.10,.19)*r.y*.30; // la neige laisse passer un peu de bleu au fond des pas
    vec3 hv=normalize(LUMIERE-d); c+=sun*pow(max(dot(n,hv),0.),22.)*.10*om;
    if(t<9.){ vec2 q=p.xz*130., i=floor(q); float z=h(i); vec3 nf=normalize(vec3(h(i+4.1)-.5,.55,h(i+8.7)-.5)); float ec=step(.968,z)*pow(max(dot(nf,hv),0.),60.)*smoothstep(.42,.05,length(fract(q)-.5)); c+=vec3(1.,.82,.62)*ec*2.4*om*(1.-t/9.); }
    // le vent couche un peu de neige au ras du sol
    vec2 v=mat2(.94,.34,-.34,.94)*p.xz; float file=nuee(vec2(v.x*.55-uT*.85,v.y*2.6)+b(p.xz*.5+uT*.1)*.6); c+=(fond*.55+.04)*smoothstep(.50,.80,file)*.30*smoothstep(1.5,7.,t);
    float br=1.-exp(-pow(t/17.,1.45)*(.75+.5*b(p.xz*.11+vec2(-uT*.06,uT*.02)))); c=mix(c,fond,br);
    vec4 cl=uVP*vec4(p,1.); prof=clamp(cl.z/cl.w*.5+.5,0.,.99999);
  }
  // des bancs de brume passent devant
  float az=atan(d.x,-d.z); float ba=nuee(vec2(az*2.4-uT*.020,d.y*9.+uT*.006)+3.); c=mix(c,fond*1.04,smoothstep(.36,.75,ba)*.34*exp(-pow((d.y+.035)/.075,2.)));
  // le petit nuage de neige que soulève le dernier pas
  { float k=floor(uMarche.y/uMarche.z); if(k>=0.&&k<uMarche.x&&uMarche.w>.9){ float ne=uMarche.y-k*uMarche.z, zk=DEPART+k*PAS; vec3 q=vec3(chemin(zk)+(mod(k,2.)<.5?-1.:1.)*.15,.04+ne*.10,-zk); vec3 v=q-o; float l=dot(v,d); float r=length(v-d*l); float ra=.07+ne*.34; c+=(fond*.6+.10)*exp(-r*r/(ra*ra))*exp(-ne*4.6)*smoothstep(0.,.05,ne)*.55*(.5+b((d.xy*90.)+ne*3.)); } }
  c+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)*.0045; gl_FragDepth=prof;
  sortie=vec4(uLin>.5?max(c,0.):pow(1.-exp(-max(c,0.)*1.3),vec3(1./2.2)),1.);
}`;
function preparer(gl) {
  let e = etats.get(gl); if (e) return e;
  const etape = (g, code) => { const s = gl.createShader(g); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('neige : ' + gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, etape(gl.VERTEX_SHADER, SOMMETS)); gl.attachShader(p, etape(gl.FRAGMENT_SHADER, PIXELS)); gl.linkProgram(p);
  const lieux = new Map(); e = { p, vao: gl.createVertexArray(), l: (n) => { if (!lieux.has(n)) lieux.set(n, gl.getUniformLocation(p, n)); return lieux.get(n); } }; etats.set(gl, e); return e;
}
function inverse(m) {
  const A = [0, 1, 2, 3].map((i) => [m[i], m[4 + i], m[8 + i], m[12 + i], ...[0, 1, 2, 3].map((j) => (i === j ? 1 : 0))]), r = new Float32Array(16);
  for (let c = 0; c < 4; c++) { let q = c; for (let i = c; i < 4; i++) if (Math.abs(A[i][c]) > Math.abs(A[q][c])) q = i; [A[c], A[q]] = [A[q], A[c]]; const v = A[c][c]; for (let j = 0; j < 8; j++) A[c][j] /= v; for (let i = 0; i < 4; i++) if (i !== c) { const f = A[i][c]; for (let j = 0; j < 8; j++) A[i][j] -= f * A[c][j]; } }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) r[j * 4 + i] = A[i][4 + j]; return r;
}
/** pas : le nombre de pas ; rythme : les secondes entre deux pas ; x et z : la place du panneau. */
export function NeigeEtPas({ gl, vueProjection, camera, temps, reglages, lineaire }) {
  const e = preparer(gl), nombre = reglages.pas ?? 34, rythme = reglages.rythme ?? 0.8;
  // la marche, un repos, puis le vent efface tout et elle recommence ; les cinq premiers pas sont déjà là
  const marche = nombre * rythme, tour = marche + 16; const t = (temps + 4.6 * rythme) % tour; const reste = 1 - Math.min(1, Math.max(0, (t - marche - 5) / 9));
  gl.useProgram(e.p); gl.uniformMatrix4fv(e.l('uInv'), false, inverse(vueProjection)); gl.uniformMatrix4fv(e.l('uVP'), false, vueProjection); gl.uniform3f(e.l('uOeil'), camera[0], camera[1], camera[2]);
  gl.uniform1f(e.l('uT'), temps); gl.uniform1f(e.l('uLin'), lineaire ? 1 : 0); gl.uniform4f(e.l('uMarche'), nombre, t, rythme, reste * reste * (3 - 2 * reste)); gl.uniform2f(e.l('uPanneau'), reglages.x ?? 1.6, reglages.z ?? -5);
  const masque = gl.getParameter(gl.DEPTH_WRITEMASK), fonction = gl.getParameter(gl.DEPTH_FUNC), dos = gl.isEnabled(gl.CULL_FACE);
  gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.bindVertexArray(e.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  gl.depthMask(masque); gl.depthFunc(fonction); if (dos) gl.enable(gl.CULL_FACE);
}
