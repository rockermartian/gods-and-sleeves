// Effets plein écran dessinés par shader, dans un rendu « peint à la main » : aplats de quatre tons cernés d'encre,
// animés à 12 images par seconde. Un seul contexte WebGL2 alimente trois calques (plateau, arrière, avant).
const HEAD = `#version 300 es
precision highp float;
in vec2 p; out vec4 o;
uniform float t, k, sd; uniform vec2 c, res; uniform vec4 q, rc; uniform vec3 c0, c1, c2, c3; uniform sampler2D tx;
float h1(vec2 v){ v=fract(v*vec2(123.34,456.21)); v+=dot(v,v+45.32); return fract(v.x*v.y); }
vec2 h2(vec2 v){ float n=h1(v); return vec2(n,h1(v+n+7.1)); }
float ns(vec2 v){ vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 v){ float r=0.,a=.5; for(int i=0;i<4;i++){ r+=a*ns(v); v=v*2.03+17.1; a*=.5; } return r/.9375; }
float sat(float x){ return clamp(x,0.,1.); }
float ss(float a,float b,float x){ return smoothstep(a,b,x); }
float eo(float x){ x=1.-sat(x); return 1.-x*x*x; }
float ed(float v,float th){ float w=max(fwidth(v),1e-4); return sat((v-th)/w+.5); }
vec2 dir(vec2 d){ return d/max(length(d),1e-4); }
// quatre tons : encre, ombre, couleur, lumière
vec4 cel(float v,float a1,float a2,float a3){ vec3 col=mix(c0,c1,ed(v,a1)); col=mix(col,c2,ed(v,a2)); col=mix(col,c3,ed(v,a3)); float al=ed(v,0.); return vec4(col*al,al); }
`;
const MAIN = '\nvoid main(){ o=fx(); }';
const K = {
  // tache d'encre colorée qui s'ouvre derrière une carte
  blot: `vec4 fx(){ vec2 d=(p-c)/q.x; float r=length(d); vec2 e=dir(d); float g=eo(k*q.y/.26)*(1.+.03*sin(t*3.));
    float sp=pow(ns(e*3.4+sd),3.)*.62+ns(e*9.+sd*2.)*.12+pow(ns(e*17.+sd),5.)*.5; float R=g*(.62+.2*fb(d*2.2+sd)+sp);
    float off=ss(q.z,1.,k); float v=R-r-off*(.35+1.3*fb(d*4.+sd)); vec2 u=d*7.+sd,f=fract(u)-.5; float dr=h1(floor(u)); vec2 j=(h2(floor(u)+3.)-.5)*.5;
    float dots=(.3*step(.9,dr)*h1(floor(u)+9.)*step(r,1.2*g)*step(.6*g,r)-length(f-j)); v=max(v,dots*.14*(1.-off));
    float ray=ns(e*7.+sd+t*.25)+.35*ns(e*23.-t*.4)-.3*r; float hair=ns(vec2(atan(d.y,d.x)*26.,r*2.)+sd); ray+=(hair-.5)*.16;
    vec3 col=mix(c1,c2,ed(ray+.28*(1.-r/g),.62)); col=mix(col,c3,ed(ray+.75*(1.-r/max(g,.01)),1.16)); col*=.9+.2*hair; col=mix(col,c0,.55*ss(.5,1.1,r/max(R,.01)));
    col=mix(c0,col,ed(v,.03)); float al=ed(v,0.); return vec4(col*al,al); }`,
  // flammes montant du bas de la zone
  flame: `vec4 fx(){ float H=rc.w, up=(rc.y+H-p.y)/H; float env=eo(k/.2)*(1.-ss(.55,1.,k)); float A=H/q.x; float x0=p.x/q.x; float v=-.2;
    for(int l=0;l<3;l++){ float L=float(l), cw=.62+.2*L; float X=x0/cw+L*3.7+sd; float id=floor(X);
      for(int j=-1;j<2;j++){ float i=id+float(j); float r1=h1(vec2(i,L+2.3)), r2=h1(vec2(i+9.1,L)); float side=q.y>0.?pow(max(0.,1.-pow(abs(((i+.5-sd-L*3.7)*cw*q.x-c.x)/(rc.z*.5)),2.)),.7):1.;
        float cyc=fract(r2+t*(.55+.5*r1)); float hh=env*side*(.42+.5*r1)*(.78+.3*sin(t*5.*(.6+r2)+r1*40.)); if(hh<.02) continue; float y=up/hh;
        float sway=(sin(up*A*1.7-t*6.5+r1*30.)*.2+sin(up*A*3.4-t*9.+r2*20.)*.08)*min(1.,y*1.2); float dx=abs(X-i-.5-(r2-.5)*.5-sway); float hw=(.62+.2*r2)*pow(max(0.,1.-y),.72)*(.72+.5*sin(min(1.,y*1.5)*3.14));
        float f=y<1.?(hw-dx)*(1.-y*.35):-1.; vec2 fl=vec2(X-i-.5-sway*2.2,(up/hh-.82-cyc*.55)*hh*A*.8); float sz=.17*(1.-cyc)*env*side; f=max(f,sz-length(fl*vec2(1.25,.7))); v=max(v,f); } }
    v+=(fb(vec2(x0*5.,up*A*2.6-t*5.)+sd)-.5)*.2*ss(.02,.2,up); v=max(v,(q.y>0.?0.:.3+.4*ns(vec2(x0*2.6,t*1.4)+sd))*env-up*A*.95); return cel(v,.035,.17+.22*up,.38+.45*up); }`,
  // brume épaisse et rampante
  mist: `vec4 fx(){ float H=rc.w, up=(rc.y+H-p.y)/H; float env=eo(k/.3)*(1.-ss(.6,1.,k)); vec2 u=p/q.x; u.y*=1.5;
    vec2 w=vec2(fb(u*1.3+vec2(t*.3,sd)),fb(u*1.3+vec2(sd,-t*.35))); float n=fb(u*1.7+w*2.6+vec2(-t*.35,t*.3)); float v=env*.62-up*.95+(n-.5)*1.25; v-=ss(.72,1.,up)*.8+(1.-env)*.35; float ln=abs(fract(n*6.+t*.15)-.5);
    vec4 a=cel(v,.04,.26+.28*ln,.62+.2*ln); return a*.9; }`,
  // déferlante : monte, recouvre, se retire
  wave: `vec4 fx(){ float H=rc.w; float y=mix(rc.y+H+90.,rc.y+H*q.y,sin(sat(k*1.25)*1.5708)); y+=ss(.52,1.,k)*H*1.25; float x=p.x/q.x;
    float cr=sin(x*1.1+t*2.6+sd)*.5+sin(x*2.3-t*1.9+sd*2.)*.28; cr+=-.9*pow(abs(sin(x*.9+t*1.3+sd)),6.); float d=(p.y-y)/q.x+cr*.34+(fb(vec2(x*3.,p.y/q.x*3.-t))-.5)*.3;
    float foam=.2+.16*ns(vec2(x*5.,t*2.)); vec2 cu=vec2(x*5.,d*9.-t*1.5); vec2 ci=floor(cu),cf=fract(cu); float m=9.; for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){ vec2 g=vec2(i,j); m=min(m,length(g+h2(ci+g)-cf)); }
    float fo=ed(foam-d+(.5-m)*.26,0.); float band=fb(vec2(x*1.5+d*.9,d*2.6-t*.5+sd)); vec3 col=mix(c1,c2,ed(band-d*.16,.47)); col=mix(col,c3,ed(1.-abs(band-.52)*26.-d*.25,0.)*.9);
    col=mix(col,vec3(.95,1.,1.),fo*step(0.,d)); col=mix(c0,col,ed(d,.045)); float al=ed(d,0.); al*=mix(1.,.72,ss(.4,3.,d)); return vec4(col*al,al); }`,
  // onde de choc hérissée
  shock: `vec4 fx(){ vec2 d=(p-c)/q.x; float r=length(d); vec2 e=dir(d); float R=eo(k)*.96; float w=(1.-k)*.2*q.y; float n=pow(ns(e*q.z+sd),2.)*1.15+.35*ns(e*q.z*3.1+sd);
    float s=r-R*(.8+.24*n); float v=w*(.08+n*.8)-abs(s+w*.5*n)*(s>0.?1.5:.62); v-=ss(.25,1.,k)*fb(vec2(e*9.)+r*5.+sd)*.16; return cel(v,.01,.03,.062); }`,
  // rayons taillés au pinceau
  rays: `vec4 fx(){ vec2 d=(p-c)/q.x; float r=length(d); vec2 e=dir(d); float a=t*q.y; e=mat2(cos(a),-sin(a),sin(a),cos(a))*e; float env=eo(k/.25)*(1.-ss(.6,1.,k));
    float n=ns(e*4.2+sd)+.45*ns(e*12.+sd); float v=(n-.74)*env-max(0.,r-env)*.9-(1.-env)*.3-.05*ns(d*9.+t); vec4 a4=cel(v,-.5,.11,.27); return a4*(.35+.6*(1.-sat(r)))*q.z; }`,
  // tourbillon
  vortex: `vec4 fx(){ vec2 d=(p-c)/q.x; float r=length(d); vec2 e=dir(d); float env=eo(k/.3)*(1.-ss(.6,1.,k)); float a=log(r+.08)*q.y-t*2.6; vec2 f=mat2(cos(a),-sin(a),sin(a),cos(a))*e;
    float n=fb(f*q.z+vec2(r*2.2,sd)); float ring=1.-abs(r-.55*env-.08)/(.5*env+.02); float v=ring*.55+(n-.56)*1.7-.1; return cel(v,.05,.26,.52); }`,
  // fissures ardentes
  crack: `vec4 fx(){ vec2 d=(p-c)/q.x; float r=length(d); float R=eo(k/.3)*1.15; vec2 u=d*q.y+(vec2(ns(d*9.+sd),ns(d*9.+sd+40.))-.5)*.75+(vec2(ns(d*23.+sd),ns(d*23.+sd+40.))-.5)*.34+sd; u+=dir(d)*.3; vec2 i=floor(u),f=fract(u); vec2 mg,mr; float md=9.;
    for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(x,y); vec2 z=g+h2(i+g)-f; float l=dot(z,z); if(l<md){ md=l; mr=z; mg=g; } } md=9.;
    for(int y=-2;y<3;y++)for(int x=-2;x<3;x++){ vec2 g=mg+vec2(x,y); vec2 z=g+h2(i+g)-f; if(dot(mr-z,mr-z)>1e-5) md=min(md,dot(.5*(mr+z),normalize(z-mr))); }
    float w=.17*pow(sat(1.-r/max(R,.01)),1.35)*(1.-ss(.55,1.,k)); w*=ss(.38,.74,ns(dir(d)*3.1+sd)*.75+ns(d*4.+sd)*.35+.22*(1.-r))*(.5+ns(d*5.+sd)); float v=w-md; vec4 a=cel(v,.014,.03+.02*sin(t*9.),.075); float gl=sat((w*2.6-md)*2.2)*.34; return a+vec4(c2*gl*(1.-a.a),gl*.25*(1.-a.a)); }`,
  // image d'impact : lignes de vitesse
  speed: `vec4 fx(){ vec2 d=(p-c)/q.x; d.y*=.72; float r=length(d); vec2 e=dir(d); float s=floor(t*12.)*3.7+sd; float n=ns(e*15.+s)*.62+ns(e*52.+s)*.5; float v=n-.66-(q.y-r)*.9+(ns(e*30.-s)-.5)*.2; float l=ed(v,0.);
    vec3 col=mix(c1,c0,l); float bg=q.z; float al=max(l,bg); return vec4(col*al,al); }`,
  // coup de pinceau tranchant
  slash: `vec4 fx(){ vec2 d=p-c; float a=q.y; d=mat2(cos(a),-sin(a),sin(a),cos(a))*d; float x=d.x/q.x, y=d.y/q.x; float s=eo(k/.34); float y2=y-.16*(1.-x*x); float w=q.z*pow(max(0.,1.-x*x),.8);
    float hair=ns(vec2(x*2.+sd,y2*90.)); float cut=ss(.3,1.,k); float v=w*(1.-cut*.9)-abs(y2+w*.2); v-=(x*.5+.5-s*1.2)>0.?9.:0.; v-=cut*hair*w*1.5+.3*w*hair*ss(-.2,1.,-x+.2); return cel(v,.006,.016,w*.52); }`,
  // égide : alvéoles qui s'allument au passage de l'onde
  shield: `vec4 fx(){ vec2 d=(p-c)/q.x; float r=length(d); vec2 u=p/q.y; vec2 s=vec2(1.,1.7320508); vec2 a=mod(u,s)-s*.5,b=mod(u-s*.5,s)-s*.5; vec2 g=dot(a,a)<dot(b,b)?a:b; vec2 id=u-g; vec2 ag=abs(g); float hx=.5-max(dot(ag,s*.5),ag.x);
    float R=eo(k)*1.25; float hit=exp(-pow((length((id*q.y-c)/q.x)-R)*4.5,2.)); float on=hit*(1.1-r)*1.1+.34*(1.-ss(.5,1.,k))*step(r,min(1.,R))*(.4+.6*h1(id+sd)); float ln=1.-ed(hx,.05); float fill=ed(on,.3)*.5+ed(on,.66)*.4;
    vec3 col=mix(c1,c2,ed(on,.5)); col=mix(col,c3,ln*ed(on,.2)); float al=sat(fill+ln*ed(on,.14))*ed(1.-r,0.); return vec4(col*al,al); }`,
  // une carte se consume
  burn: `vec4 fx(){ vec2 u=(p-rc.xy-rc.zw*.16)/(rc.zw*.68); vec2 a=u*vec2(1.,1.54); float n=fb(a*3.4+sd)*.75+.25*ns(a*13.+sd); float in1=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); float e=n-mix(-.05,1.05,k)+(1.-u.y)*.12*k;
    vec4 im=texture(tx,u); float lit=ed(e,0.)*in1*im.a; vec3 col=mix(c1,c2,ed(e,.02)); col=mix(col,c3,1.-ed(e,.018)); col=mix(col,c0,ed(e,.05)); col=mix(col,im.rgb,ed(e,.09)); vec4 r=vec4(col*lit,lit);
    vec2 fu=vec2(a.x*4.,a.y*3.+t*2.4)+sd; float ef=fb(a*3.4+sd+vec2(0.,.12+.1*ns(fu)))*.75+.25*ns(a*13.+sd)-mix(-.05,1.05,k); float fl=(1.-abs(ef)*9.)-.25+(fb(fu)-.5)*1.3; float wi=ss(-.12,.02,u.x)*ss(1.12,.98,u.x)*ss(-.2,0.,u.y)*ss(1.05,1.,u.y); vec4 f=cel(fl*wi-.02,.02,.3,.6)*sin(k*3.1416); return f+r*(1.-f.a); }`,
  // liseré de flammèches autour d'une carte jouable
  aura: `vec4 fx(){ vec2 d=p-c; float a=q.w; d=mat2(cos(a),sin(a),-sin(a),cos(a))*d; vec2 b=q.xy; float rr=a>8.?b.x:b.x*.13; vec2 w=abs(d)-b+rr; float s=length(max(w,0.))+min(max(w.x,w.y),0.)-rr;
    if(s<-3.) return vec4(0.); float z=q.z; vec2 u=p/(z*1.5); float n=fb(vec2(u.x,u.y+t*1.5)+sd); float lift=.7+.75*sat(-d.y/b.y*.5+.5); float v=1.-s/(z*lift*(.25+1.75*n*n*1.4)); float al=ed(v,0.);
    vec3 col=mix(c1,c2,ed(v,.34)); col=mix(col,c3,ed(v,.72)); al*=mix(.62,1.,ed(v,.3)); float gl=sat(1.-s/(z*2.2)); gl=gl*gl*.42; return vec4(col*al,al)+vec4(c2*gl,gl*.4)*(1.-al); }`,
};
const VS = `#version 300 es
in vec2 a; out vec2 p; uniform vec4 rc; uniform vec2 res;
void main(){ p=rc.xy+(a*.5+.5)*rc.zw; gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0,1); }`;
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const UN = ['t', 'k', 'sd', 'c', 'res', 'q', 'rc', 'c0', 'c1', 'c2', 'c3', 'tx'];

export const cv = document.createElement('canvas');
let gl = null, prog = {}, W = 1, H = 1, S = 1, tex = new Map();
export const ready = () => !!gl && !gl.isContextLost();
function build(name) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const g = gl.createProgram(), f = mk(gl.FRAGMENT_SHADER, HEAD + K[name] + MAIN);
  gl.attachShader(g, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(g, f); gl.bindAttribLocation(g, 0, 'a'); gl.linkProgram(g);
  return (prog[name] = { g, f, u: null });
}
function use(name) {
  const P = prog[name] || build(name);
  if (!P.u) { // l'état n'est lu qu'au premier usage, pour laisser le pilote compiler en parallèle
    if (!gl.getProgramParameter(P.g, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error(name, gl.getShaderInfoLog(P.f)); P.bad = true; }
    P.u = Object.fromEntries(UN.map((n) => [n, gl.getUniformLocation(P.g, n)]));
  }
  if (P.bad) return null;
  gl.useProgram(P.g); return P.u;
}
function setup() {
  prog = {}; tex = new Map();
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST);
  for (const n in K) build(n);
}
export function init() {
  try { gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); } catch { gl = null; }
  if (!gl) return;
  cv.addEventListener('webglcontextlost', (e) => e.preventDefault());
  cv.addEventListener('webglcontextrestored', setup);
  setup();
}
/** Trois calques empilés dans la même surface : 0 plateau, 1 arrière, 2 avant. */
export function resize(w, h, scale) { W = w; H = h; S = scale; cv.width = Math.ceil(W * S); cv.height = Math.ceil(H * S) * 3; }
export const src = (layer) => [0, layer * (cv.height / 3), cv.width, cv.height / 3];
function texture(img) {
  let x = tex.get(img.src);
  if (x) return x;
  x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  if (tex.size > 6) { const [k0, v] = tex.entries().next().value; gl.deleteTexture(v); tex.delete(k0); }
  tex.set(img.src, x); return x;
}
/** Redessine un calque. items : { kind, k, t, sd, c:[x,y], rc:[x,y,w,h], q:[4], col:[encre, ombre, couleur, lumière] } */
export function paint(layer, items) {
  const h = cv.height / 3, y0 = cv.height - (layer + 1) * h;
  gl.viewport(0, y0, cv.width, h); gl.scissor(0, y0, cv.width, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  for (const i of items) {
    const u = use(i.kind); if (!u) continue;
    const [x, y, w, hh] = i.rc, a = Math.max(0, Math.floor(x * S)), b = Math.min(cv.width, Math.ceil((x + w) * S)), c = Math.max(0, Math.floor(y * S)), d = Math.min(h, Math.ceil((y + hh) * S));
    if (b <= a || d <= c) continue;
    gl.scissor(a, y0 + h - d, b - a, d - c); // le triangle dépasse du rectangle, la découpe le limite
    gl.uniform1f(u.t, i.t); gl.uniform1f(u.k, i.k); gl.uniform1f(u.sd, i.sd); gl.uniform2f(u.c, i.c[0], i.c[1]); gl.uniform2f(u.res, W, H); gl.uniform4f(u.rc, x, y, w, hh);
    gl.uniform4f(u.q, i.q[0], i.q[1] ?? 0, i.q[2] ?? 0, i.q[3] ?? 0);
    i.rgb ||= i.col.map(hex); i.rgb.forEach((v, n) => gl.uniform3f(u[`c${n}`], v[0], v[1], v[2]));
    if (i.img) { gl.bindTexture(gl.TEXTURE_2D, texture(i.img)); gl.uniform1i(u.tx, 0); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
