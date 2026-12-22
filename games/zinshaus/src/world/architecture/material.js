/**
 * Fassaden-Shader: ein einziges Material für alle Häuser. Jede Fläche trägt ihre Art (kinds.js), Muster entstehen im Shader
 * und werden mit der Entfernung weich ausgeblendet, damit nichts flimmert. Fenster haben echte Tiefe (Laibung, Schlagschatten, Zimmer dahinter).
 * Zustand je Haus (Verfall, Leerstand, Karten-Ebene, Auswahl) steht in einer kleinen Textur und ändert sich ohne Umbau.
 */
import * as THREE from 'three';
import { withSnow } from '../env.js';
import { SHOP_SIGNS, PLOT_SIGNS, OVERLAY_RAMP, OVERLAY_NONE } from './kinds.js';

export const STATE_TEXELS = 3;

/** Schildertafel: Geschäftsnamen (Zellen 0..31, 4 Spalten), Hausnummern 1..112 (Zellen 32..143, 16 Spalten), Bautafeln (144..147). */
function signAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const faces = ['700 {}px Georgia, "Times New Roman", serif', '600 {}px "Sofia Sans Condensed Variable", "Arial Narrow", sans-serif', 'italic 700 {}px Georgia, serif', '800 {}px "Sofia Sans Variable", Arial, sans-serif'];
  SHOP_SIGNS.forEach((name, i) => {
    let size = 44; const face = faces[(i * 7) % 4], text = (i * 7) % 4 === 1 ? name.toUpperCase() : name;
    do x.font = face.replace('{}', size); while (x.measureText(text).width > 232 && (size -= 2) > 12);
    x.fillText(text, (i % 4) * 256 + 128, Math.floor(i / 4) * 64 + 34);
  });
  for (let n = 1; n <= 112; n++) { x.font = `700 ${n > 99 ? 30 : 38}px "Sofia Sans Variable", Arial, sans-serif`; x.fillText(String(n), ((n - 1) % 16) * 64 + 32, 512 + Math.floor((n - 1) / 16) * 64 + 34); }
  PLOT_SIGNS.forEach((text, i) => { let size = 44; do x.font = `800 ${size}px "Sofia Sans Variable", Arial, sans-serif`; while (x.measureText(text).width > 236 && (size -= 2) > 12); x.fillText(text, i * 256 + 128, 994); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; return t;
}

const vec = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };

const VERT_PARS = /* glsl */`
attribute vec4 aTint; attribute vec4 aMat; attribute vec2 aUv;
uniform highp sampler2D uHouse;
varying vec2 vUvM; varying float vAo; flat varying vec3 vPaint; flat varying vec4 vMat; flat varying vec4 vS0; flat varying vec4 vS1; flat varying vec4 vS2;
`;
const VERT_MAIN = /* glsl */`
{ int row = int(getIndirectIndex(gl_DrawID)); vS0 = texelFetch(uHouse, ivec2(0,row), 0); vS1 = texelFetch(uHouse, ivec2(1,row), 0); vS2 = texelFetch(uHouse, ivec2(2,row), 0);
  float al = floor(aTint.a*255.0+0.5), layer = mod(al, 4.0); vAo = floor(al/4.0)/63.0; vPaint = pow(aTint.rgb, vec3(2.2)); vMat = aMat; vUvM = aUv;
  // Auflagen rücken entlang des Sehstrahls nach vorn: am Schirm unverändert, im Tiefenpuffer eindeutig
  mvPosition.xyz *= 1.0 - 0.0006*layer; gl_Position = projectionMatrix*mvPosition; }
`;

const FRAG_PARS = /* glsl */`
varying vec2 vUvM; varying float vAo; flat varying vec3 vPaint; flat varying vec4 vMat; flat varying vec4 vS0; flat varying vec4 vS1; flat varying vec4 vS2;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uAutumn;
uniform sampler2D uSigns; uniform float uClock; uniform float uLit; uniform float uOverlay; uniform float uPulse;
float hh(float x){ return fract(sin(x*91.3458+3.17)*47453.5453); }
float hh2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float cov(float d, float r, float fw){ return clamp((r-d)/fw+0.5,0.0,1.0); }
/** Linienraster mit Abstand p und halber Breite r, wird bei Unterabtastung zum Mittelwert. */
float bars(float x, float p, float r, float fw){ float d=abs(mod(x+p*0.5,p)-p*0.5); return mix(cov(d,r,fw), min(1.0,2.0*r/p), smoothstep(0.3*p,0.9*p,fw)); }
vec3 skyMirror(vec3 R){
  float up=clamp(R.y,0.0,1.0); vec3 day=mix(vec3(0.80,0.86,0.90),vec3(0.27,0.46,0.70),pow(up,0.55))*mix(vec3(1.0),uSunColor,0.45);
  vec2 d=floor(normalize(R.xz+1e-4)*7.0); float roof=0.05+0.17*hh2(d), b=smoothstep(roof+0.025,roof-0.025,R.y);
  vec3 town=mix(vec3(0.42,0.34,0.25),vec3(0.30,0.27,0.25),hh2(d+3.0))*mix(vec3(1.0),uSunColor,0.4);
  return mix(day,town*0.55,b)*mix(1.0,0.05,uNight);
}
// Fensterarten: x Flügel, y Felder unten, z Kämpferhöhe (0 = keiner), w Felder oben
const vec4 WT[15]=vec4[15](vec4(2.,1.,.68,2.),vec4(4.,4.,0.,0.),vec4(2.,1.,0.,0.),vec4(2.,1.,0.,0.),vec4(4.,5.,0.,0.),vec4(2.,1.,.62,2.),vec4(2.,1.,.8,4.),vec4(2.,1.,.74,2.),vec4(3.,1.,.62,6.),vec4(1.,1.,0.,0.),vec4(3.,1.,0.,0.),vec4(1.,1.,.26,1.),vec4(2.,2.,0.,0.),vec4(2.,5.,0.,0.),vec4(3.,1.,.68,3.));
// x Rahmenbreite, y halbe Sprossenbreite, z Laibungstiefe, w Vorhangart (0 keiner, 1 Store, 2 Rollo, 3 modern)
const vec4 WF[15]=vec4[15](vec4(.085,.032,.20,1.),vec4(.08,.018,.22,1.),vec4(.085,.055,.13,2.),vec4(.06,.035,.14,3.),vec4(.06,.026,.24,0.),vec4(.085,.032,.22,1.),vec4(.07,.03,.28,0.),vec4(.085,.032,.20,1.),vec4(.08,.026,.18,1.),vec4(.06,.02,.08,3.),vec4(.055,.032,.16,3.),vec4(.035,.02,.06,2.),vec4(.07,.026,.18,1.),vec4(.05,.03,.12,0.),vec4(.08,.035,.3,0.));

vec3 fCol; float fRough; float fMetal; vec3 fGlow; vec3 fBump;

/** Randabstand der Öffnung (innen positiv); Bogen- und Ovalfenster als Distanzfeld. */
float opening(vec2 p, vec2 s, int t){
  if(t==5||t==14){ float r=s.x*0.5, cy=s.y-r; float side=p.y>cy? r-length(p-vec2(r,cy)) : min(p.x,s.x-p.x); return min(side,p.y); }
  if(t==12){ vec2 q=(p-s*0.5)/(s*0.5); return (1.0-length(q))*min(s.x,s.y)*0.5; }
  return min(min(p.x,s.x-p.x),min(p.y,s.y-p.y));
}
/** Zimmer hinter der Scheibe: Strahl gegen einen Quader, dazu Lampe, Bild und Türe. */
vec3 room(vec2 pf, vec2 s, vec3 d, float unit, float wseed, float lit, bool shop, float fw){
  vec3 wallC=mix(vec3(0.72,0.62,0.48),mix(vec3(0.62,0.70,0.66),vec3(0.75,0.52,0.42),hh(unit+0.7)),hh(unit+0.3)*0.7);
  if(fw>0.16) return wallC*(lit*1.05*vec3(1.0,0.64,0.30)+0.03);
  vec3 R=vec3(s.x+(shop?0.6:1.9),s.y+(shop?0.7:1.25),shop?5.5:4.2), o=vec3(pf.x+(R.x-s.x)*0.5,pf.y+(shop?0.3:0.8),0.0);
  vec3 dd=d+sign(d)*1e-4; vec3 tm=(step(0.0,dd)*R-o)/dd; float t=min(tm.x,min(tm.y,tm.z)); vec3 h=o+dd*t; vec3 c;
  if(t==tm.z){ c=wallC; vec2 q=h.xy/R.xy; float a=hh(wseed+1.3);
    c=mix(c,vec3(0.30,0.20,0.12)*(0.6+a),step(abs(q.x-0.2-0.55*a),0.13)*step(abs(q.y-0.60),0.12)); c=mix(c,vec3(0.40,0.28,0.18),step(abs(q.x-0.15-0.7*hh(wseed+4.1)),0.10)*step(q.y,0.32)); }
  else if(t==tm.x) c=wallC*0.8; else c=dd.y<0.0?mix(vec3(0.34,0.21,0.12),vec3(0.42,0.34,0.27),hh(unit+0.9)):vec3(0.86,0.83,0.78);
  if(shop){ float ts=0.9/max(d.z,0.2); vec2 g=(o+d*ts).xy; vec2 cell=vec2(0.42,0.55); vec2 id=floor(g/cell), f=fract(g/cell); float on=step(g.y,1.9)*step(0.16,hh2(id+wseed));
    vec3 item=0.35+0.65*cos(6.283*(hh2(id*1.7+wseed)+vec3(0.0,0.33,0.62))); c=mix(c,item*0.75,on*step(0.12,f.x)*step(f.x,0.85)*step(f.y,0.25+0.6*hh2(id+7.0))); c=mix(c,vec3(0.25,0.17,0.1),step(f.y,0.06)*step(g.y,1.95)); }
  vec3 lamp=vec3(R.x*0.5,R.y-0.55,R.z*0.45), L=h-lamp; float li=2.1/(1.0+dot(L,L)*0.5);
  vec3 warm=mix(vec3(1.0,0.60,0.26),vec3(1.0,0.78,0.50),hh(unit+2.2)); warm=mix(warm,vec3(0.62,0.80,1.0),step(0.95,hh(unit+5.5))*(shop?0.0:1.0));
  return c*(lit*li*warm+vec3(0.026,0.033,0.038)*exp(-h.z*0.45));
}
void window(vec2 p, vec2 s, int t, float unit, float wseed, vec3 frameC, vec3 T, vec3 B, vec3 N, vec3 V, float fw, float lit, bool vacant, float grime){
  vec4 wt=WT[t], wf=WF[t]; vec3 v=vec3(dot(V,T),dot(V,B),dot(V,N)), sd=vec3(dot(uSunDir,T),dot(uSunDir,B),dot(uSunDir,N));
  vec2 pf=p-v.xy/max(v.z,0.16)*wf.z; float e=opening(pf,s,t);
  float reveal=1.0-clamp(e/fw+0.5,0.0,1.0);
  float sh=sd.z>0.02? 1.0-clamp(opening(pf+sd.xy/max(sd.z,0.12)*wf.z,s,t)/(0.03+fw)+0.5,0.0,1.0) : 0.0; sh*=1.0-uNight;
  // Rahmen, Stulp, Kämpfer, Sprossen
  float ft=s.y*wt.z, up=wt.z>0.0?step(ft,pf.y):0.0, cw=s.x/wt.x, fr=cov(e,wf.x,fw), sm=smoothstep(0.35,0.8,fw/0.12);
  float mid=t==3? cov(abs(pf.x-s.x*(0.36+0.28*step(0.5,hh(unit+0.1)))),wf.y,fw) : bars(pf.x,cw,wf.y,fw);
  if(t==1) mid=max(mid,cov(abs(pf.x-s.x*0.5),0.042,fw));
  float row=wt.y>1.0?bars(pf.y,(wt.z>0.0?ft:s.y)/wt.y,wf.y,fw):0.0, low=max(mid,row);
  float top=wt.w>0.0?bars(pf.x,s.x/wt.w,wf.y*0.9,fw):0.0; if(t==8) top=max(top,cov(abs(pf.y-(ft+s.y)*0.5),wf.y*0.9,fw));
  fr=max(fr,mix(low,top,up)); if(wt.z>0.0) fr=max(fr,cov(abs(pf.y-ft),wf.y*1.5,fw)); if(t==7) fr=max(fr,step(pf.y,0.0));
  if(t==6||t==14) fr=max(fr,step(pf.y,0.42)*0.999);
  // Glas: Spiegelung des Himmels, dahinter Vorhang und Zimmer
  vec2 tilt=(vec2(hh(wseed+floor(pf.x/cw)*3.1),hh(wseed+7.7+floor(pf.x/cw)))-0.5)*0.035; vec3 Ng=normalize(N+T*tilt.x+B*tilt.y);
  float nv=clamp(dot(Ng,V),0.0,1.0), fres=0.20+0.80*pow(1.0-nv,3.5); vec3 R=reflect(-V,Ng), mir; if(t==11){ R.y=abs(R.y)*0.55+0.16; mir=skyMirror(R)*(0.80+0.45*smoothstep(0.35,0.75,snowNoise(vWorldP.xz*0.035+R.xy*2.4)))*(0.82+0.36*hh(wseed+5.1)); fres=max(fres,0.34); } else mir=skyMirror(R);
  bool shop=t==6||t==14; vec3 inside=room(pf,s,vec3(-v.xy,max(v.z,0.05)),unit,wseed,lit,shop,fw);
  float cur=0.0; vec3 cloth=mix(vec3(0.93,0.90,0.83),0.55+0.4*cos(6.283*(hh(unit+3.3)+vec3(0.0,0.2,0.45))),step(0.72,hh(unit+1.9))*0.6); float a=hh(wseed+0.37);
  if(!vacant&&wf.w>0.5){
    if(wf.w<1.5||wf.w>2.5){ float w=s.x*(a>0.82?0.52:0.10+0.20*a), x=min(pf.x,s.x-pf.x); cur=cov(x,w,fw)*(wf.w>2.5?step(0.4,a):1.0); cloth*=0.82+0.18*sin(x*55.0)*(1.0-sm); if(wf.w<1.5) cur=max(cur,cov(s.y-pf.y,s.y*0.13,fw)); }
    else { cur=cov(s.y-pf.y,s.y*(a>0.55?0.0:0.15+a*1.1),fw); cloth=mix(vec3(0.86,0.83,0.76),vec3(0.62,0.66,0.66),step(0.3,a))*(0.92+0.08*sin(pf.y*90.0)*(1.0-sm)); }
  }
  vec3 glassD=vec3(0.018,0.024,0.028)+cloth*cur*0.34; vec3 g=mix(inside,cloth*(0.045+0.95*lit*vec3(1.0,0.62,0.27)),cur*0.93);
  g+=mir*fres*(1.0-0.35*sh); g=mix(g,vec3(0.10,0.09,0.075)*(1.0-uNight*0.9),grime*0.55*(0.4+0.6*snowNoise(p*3.0)));
  glassD=mix(glassD,vec3(0.20,0.18,0.15),grime*0.4);
  vec3 frame=frameC*(0.90+0.10*step(0.5,fract(e*9.0)))*(1.0-0.45*sh)*(1.0-grime*0.4);
  vec3 rv=mix(vec3(0.80,0.77,0.71),fCol,0.35)*(pf.y>s.y?0.45:pf.y<0.0?1.02:0.72)*(1.0-0.3*sh);
  fCol=mix(mix(glassD*(1.0-0.5*sh),frame,fr),rv,reveal); fGlow+=g*(1.0-fr)*(1.0-reveal); fRough=mix(mix(0.12,0.6,fr),0.9,reveal);
}
/** Alterung für Putz, Stein, Beton: Pinselwolken, Spritzwasser, Rußfahnen, abgefallener Putz. */
vec3 weather(vec3 c, vec2 uv, float dirt, float plaster, float hAbove){
  float n1=snowNoise(uv*0.22+vS2.w), n2=snowNoise(uv*1.1+vS2.w*3.0), br=snowNoise(vec2(uv.x*0.8,uv.y*5.0));
  c*=0.93+0.10*n1+0.05*n2+0.03*br; c=mix(c,c*vec3(1.05,1.0,0.92),n2*0.5);
  c*=1.0-(0.10+0.34*dirt)*smoothstep(1.8,0.0,hAbove+n2*0.5);
  float st=snowNoise(vec2(uv.x*2.6,uv.y*0.16+n1))*0.65+snowNoise(vec2(uv.x*7.0,uv.y*0.3))*0.35;
  vec3 grey=vec3(dot(c,vec3(0.36,0.46,0.18)));
  c=mix(c,mix(grey,vec3(0.33,0.30,0.25),0.4),dirt*0.42); c*=1.0-dirt*0.60*smoothstep(0.42,0.82,st);
  if(plaster>0.0){ float m=snowNoise(uv*0.33+vS2.w*7.0)*0.58+snowNoise(uv*1.4+9.0)*0.30+snowNoise(uv*5.0)*0.12, th=mix(1.02,0.60,plaster), edge=smoothstep(th-0.035,th,m), hole=smoothstep(th,th+0.012,m);
    float fw=max(fwidth(uv.x),fwidth(uv.y)); float ry=floor(uv.y/0.17); float mort=max(bars(uv.y,0.17,0.016,fw),bars(uv.x+mod(ry,2.0)*0.25,0.5,0.016,fw));
    vec3 brick=mix(vec3(0.33,0.13,0.075)*(0.75+0.5*hh2(vec2(floor(uv.x/0.5+mod(ry,2.0)*0.5),ry))),vec3(0.42,0.37,0.30),mort)*(0.8+0.3*n2);
    c=mix(c*(1.0-0.35*edge*(1.0-hole)),brick,hole); }
  return c;
}
void surface(vec3 N, vec3 V){
  int k=int(vMat.x+0.5); vec2 uv=vUvM; vec2 f2=max(fwidth(uv),vec2(1e-4)); float fw=max(f2.x,f2.y), seed=vMat.y;
  float hAbove=vWorldP.y-vS2.x, cond=vS0.x, fresh=vS0.y, dirt=smoothstep(0.62,0.12,cond)*(1.0-fresh), plaster=smoothstep(0.42,0.08,cond)*(1.0-fresh), vac=vS0.z;
  fCol=vPaint; fRough=0.88; fMetal=0.0; fGlow=vec3(0.0); fBump=vec3(0.0);
  vec3 T=abs(N.y)>0.98?vec3(1.0,0.0,0.0):normalize(cross(vec3(0.0,1.0,0.0),N)), B=cross(N,T); float n=snowNoise(uv*0.9+seed);
  if(k>=32&&k<64){
    int t=k-32; vec2 s=vMat.zw/20.0; float un=floor(seed/4.0)+vS2.w*64.0, ws=seed+vS2.w*256.0+floor(vS2.w*7.0); bool vacant=hh(un+0.37)<vac; bool shop=t==6||t==14;
    float slot=floor(uClock*0.6+hh(un)*11.0), on=step(hh(un*1.31+slot*0.77),uLit)*(vacant?0.0:1.0)*smoothstep(hh(un+8.0)*0.55,hh(un+8.0)*0.55+0.25,uNight);
    if(t==11) on*=0.9; if(shop) on=(vacant?0.0:1.0)*smoothstep(0.05,0.4,uNight)*step(hh(un+1.0),uLit*1.4+0.12); if(t==13) on=max(on,0.45*uNight*step(0.35,hh(un+slot)));
    bool boards=!shop&&t<9&&hh(ws+2.0)<(vacant?0.55:0.18)&&cond<(vacant?0.34:0.24);
    if(boards){ float pl=floor(uv.y/0.24); float gap=bars(uv.y,0.24,0.014,fw); fCol=vec3(0.36,0.25,0.15)*(0.7+0.5*hh2(vec2(pl,ws)))*(0.85+0.2*snowNoise(vec2(uv.x*2.0,uv.y*22.0)))*(1.0-0.75*gap); fRough=0.95; }
    else window(uv,s,t,un,ws,fCol,T,B,N,V,fw,on,vacant,dirt);
    return;
  }
  if(k==1) fCol=weather(fCol,uv,dirt,plaster,hAbove);
  else if(k==2){ float ch=0.52, ry=floor(uv.y/ch), bw=1.25, ux=uv.x+mod(ry,2.0)*bw*0.5; float j=max(bars(uv.y,ch,0.028,fw),bars(ux,bw,0.022,fw)*0.8), near=1.0-smoothstep(0.05,0.35,fw);
    fCol=weather(fCol*(0.93+0.12*hh2(vec2(floor(ux/bw),ry))*near),uv,dirt,plaster*0.6,hAbove); float fy=mod(uv.y+ch*0.5,ch)-ch*0.5; fBump=B*near*(smoothstep(0.10,0.03,abs(fy))*sign(fy)*-0.55); fCol*=1.0-0.42*j; }
  else if(k==3||k==4){ bool tile=k==3; float rh=tile?0.42:0.34, cw=tile?0.32:0.44, ry=floor(uv.y/rh), ux=uv.x+mod(ry,2.0)*cw*0.5, near=1.0-smoothstep(0.08,0.40,fw); vec2 q=vec2(fract(ux/cw),fract(uv.y/rh)); float id=hh2(vec2(floor(ux/cw),ry));
    vec3 c=fCol*(0.90+0.20*n)*(1.0+(id-0.5)*(tile?0.42:0.26)*near); if(tile) c=mix(c,c*vec3(0.80,0.66,0.62),step(0.90,id)*near);
    float lip=tile? smoothstep(0.20,0.0,q.y-0.28*pow(abs(q.x-0.5)*2.0,3.0)) : smoothstep(0.14,0.0,q.y); c*=1.0-near*(tile?0.42:0.34)*lip*(1.0-dirt*0.3); c*=1.0-near*0.30*cov(min(q.x,1.0-q.x)*cw,0.012,fw);
    c=mix(c,vec3(0.20,0.22,0.10),dirt*0.55*smoothstep(0.45,0.8,snowNoise(uv*0.5+4.0))); c*=1.0-0.35*dirt*snowNoise(vec2(uv.x*2.0,uv.y*0.2)); fCol=c; fRough=tile?0.82:0.58; fBump=near*(B*(0.5-q.y)*0.30+T*(tile?(q.x-0.5)*0.38:0.0)); }
  else if(k==5){ float p=vMat.z>0.0?vMat.z/20.0:0.6, x=mod(uv.x+p*0.5,p)-p*0.5, near=1.0-smoothstep(0.05,0.3,fw); float st=snowNoise(vec2(uv.x*2.0,uv.y*0.25)+seed); fCol*=0.84+0.22*st+0.10*n; fCol=mix(fCol,fCol*vec3(0.75,0.7,0.62),dirt*0.5); fCol*=1.0-0.25*bars(uv.x,p,0.03,fw); fBump=T*near*smoothstep(0.07,0.02,abs(x))*sign(x)*0.6; fRough=0.52; fMetal=0.12; }
  else if(k==6){ float ry=floor(uv.y/0.17), ux=uv.x+mod(ry,2.0)*0.25, m=max(bars(uv.y,0.17,0.014,fw),bars(ux,0.5,0.014,fw)), near=1.0-smoothstep(0.03,0.2,fw); fCol*=1.0+(hh2(vec2(floor(ux/0.5),ry))-0.5)*0.42*near; fCol=weather(mix(fCol,vec3(0.50,0.45,0.38),m*0.75),uv,dirt,0.0,hAbove); fRough=0.92; }
  else if(k==7){ float near=1.0-smoothstep(0.06,0.22,fw), a=uv.x*6.2832/0.36; fBump=T*cos(a)*0.55*near; fCol*=0.92+0.08*sin(a)*near; fCol*=1.0-0.18*bars(uv.y,4.2,0.03,fw); fCol=weather(fCol,uv,dirt,0.0,hAbove); fRough=0.55; }
  else if(k==8){ vec2 s=vMat.zw/20.0; vec2 id=floor(uv/s); float j=max(bars(uv.x,s.x,0.035,fw),bars(uv.y,s.y,0.035,fw)); fCol*=0.95+0.10*hh2(id+seed); fCol=weather(fCol,uv,dirt,0.0,hAbove); float jn=max(bars(uv.x,s.x,0.16,fw),bars(uv.y,s.y,0.16,fw)); fCol*=1.0-jn*dirt*0.22; fCol*=1.0-0.45*j; }
  else if(k==9){ vec2 q=vMat.z>0.5?uv.yx:uv; float id=floor(q.x/0.19), near=1.0-smoothstep(0.05,0.25,fw); fCol*=1.0+(hh(id+seed)-0.5)*0.32*near; fCol*=0.90+0.16*snowNoise(vec2(q.x*16.0,q.y*0.7+id)); fCol*=1.0-0.5*bars(q.x,0.19,0.010,fw); fCol=mix(fCol,vec3(0.32,0.30,0.27),dirt*0.5); }
  else if(k==10){ float g=snowNoise(uv*7.0), near=1.0-smoothstep(0.1,0.4,fw); fCol*=0.86+0.18*n+0.18*(g-0.5)*near; fCol*=1.0-0.12*bars(uv.x,6.0,0.05,fw); }
  else if(k==11){ float a=snowNoise(uv*0.55+seed), b=snowNoise(uv*2.7), near=1.0-smoothstep(0.1,0.5,fw), g=snowNoise(uv*9.0); vec3 c=mix(vec3(0.085,0.150,0.045),vec3(0.205,0.245,0.085),b); c=mix(c,vec3(0.27,0.13,0.075),smoothstep(0.55,0.85,a)*(0.35+0.5*uAutumn)); fCol=c*(0.8+0.4*g*near); fRough=1.0; }
  else if(k==12){ float g=max(bars(uv.x,1.05,0.022,fw),bars(uv.y,1.7,0.022,fw)), c=max(bars(uv.x,0.175,0.006,fw),bars(uv.y,0.17,0.006,fw)); fCol=mix(mix(vec3(0.016,0.030,0.075),vec3(0.10,0.13,0.19),c*0.6),vec3(0.55,0.57,0.60),g); vec3 R=reflect(-V,N); fGlow=skyMirror(R)*(0.05+0.55*pow(1.0-clamp(dot(N,V),0.0,1.0),3.0))*(1.0-uSnow*0.9); fRough=0.18; }
  else if(k==13){ vec2 s=vMat.zw/20.0, id=floor(uv/s), p=uv-id*s; float zone=floor(id.x/3.0), un=hh2(vec2(zone,id.y)+vS2.w*40.0+seed)*97.0, ws=hh2(id+vS2.w*30.0)*83.0; bool vacant=hh(un+0.37)<vac; float slot=floor(uClock*0.5+hh(un)*9.0), on=step(hh(un+slot),uLit*0.85)*(vacant?0.0:1.0)*smoothstep(hh(un+8.0)*0.4,hh(un+8.0)*0.4+0.25,uNight);
    vec3 paint=fCol; window(p,s,11,un,ws,paint,T,B,N,V,fw,on,vacant,dirt); }
  else if(k==14){ vec2 q=uv*1.6; float a=sin(q.x*2.1+uTime*0.9+snowNoise(q+uTime*0.25)*5.0)*sin(q.y*2.3-uTime*0.7+snowNoise(q.yx-uTime*0.2)*5.0); fCol=mix(vec3(0.02,0.30,0.38),vec3(0.10,0.52,0.56),0.5+0.5*n)+0.16*smoothstep(0.55,0.95,abs(a)); fBump=vec3(snowNoise(q*2.0+uTime*0.5)-0.5,0.0,snowNoise(q*2.0-uTime*0.4)-0.5)*0.12; fGlow=skyMirror(reflect(-V,normalize(N+fBump)))*(0.06+0.6*pow(1.0-max(dot(N,V),0.0),4.0))+vec3(0.03,0.35,0.42)*uNight*0.55; fRough=0.08; fCol=mix(fCol,vec3(0.7,0.78,0.82),uSnow*0.8); }
  else if(k==15){ float a=snowNoise(uv*2.2+seed), b=snowNoise(uv*7.0), near=1.0-smoothstep(0.08,0.35,fw); fCol*=0.72+0.34*a+0.36*(b-0.5)*near; fCol=mix(fCol,vec3(0.36,0.17,0.05)*(0.7+0.6*a),uAutumn*0.35); fBump=(vec3(snowNoise(uv*5.0),snowNoise(uv*5.0+7.0),snowNoise(uv*5.0+13.0))-0.5)*0.9*near; fRough=1.0; }
  else if(k==16){ float a=snowNoise(uv*0.5+seed), b=snowNoise(uv*2.5), g=snowNoise(uv*9.0); fCol*=0.75+0.35*a+0.20*(b-0.5)+0.12*(g-0.5); float weed=smoothstep(0.55,0.75,snowNoise(uv*0.8+17.0)*0.7+b*0.3)*vMat.z/255.0; fCol=mix(fCol,mix(vec3(0.13,0.22,0.05),vec3(0.35,0.33,0.10),b)*(0.7+0.5*g),weed); fRough=1.0; }
  else if(k==17){ float p=vMat.z/50.0, s=smoothstep(0.5-fw/p,0.5+fw/p,abs(fract(uv.x/p)-0.5)*2.0); s=mix(s,0.5,smoothstep(0.5,1.0,fw/p)); fCol=mix(fCol,vec3(0.86,0.81,0.70),s); fCol*=0.93+0.10*n; fCol=mix(fCol,fCol*0.6,dirt*0.7); fCol*=vAo; fRough=0.95; }
  else if(k==18){ bool wide=vMat.z<32.0||vMat.z>143.5; float ci=vMat.z>143.5?vMat.z-84.0:vMat.z; vec2 cell=wide? vec2(mod(ci,4.0),floor(ci/4.0)) : vec2(mod(ci-32.0,16.0),floor((ci-32.0)/16.0)); vec2 sz=wide?vec2(0.25,0.0625):vec2(0.0625), o=wide?vec2(0.0,1.0):vec2(0.0,0.5); vec2 q=vec2(o.x+(cell.x+uv.x)*sz.x,o.y-(cell.y+1.0-uv.y)*sz.y);
    float a=texture2D(uSigns,q).r; vec3 ink=vMat.w>1.5?vec3(0.07,0.10,0.07):vMat.w>0.5?vec3(0.92,0.90,0.84):vec3(0.86,0.62,0.22); vec2 e=min(uv,1.0-uv)*(wide?vec2(4.0,1.0):vec2(1.0)); float rim=cov(abs(min(e.x,e.y)-0.075),0.02,max(f2.x*4.0,f2.y)); a=max(a,rim*0.9); fCol=mix(fCol,ink,a*(1.0-dirt*0.5)); fCol*=1.0-dirt*0.3; fGlow=ink*a*uNight*(vMat.z<32.0?0.75:0.12)*(1.0-dirt); fRough=0.35; }
  else if(k==19){ float p=vMat.z/20.0, hgt=vMat.w/20.0; vec2 q=vec2(mod(uv.x,p)-p*0.5,uv.y-hgt*0.5)/hgt; vec3 gold=vec3(0.62,0.40,0.10); float w=fw/hgt; float ring=cov(abs(length(q)-0.28),0.045,w), dotc=cov(length(q),0.13,w), sq=cov(max(abs(abs(q.x)-p/hgt*0.5),abs(q.y)),0.10,w), leaf=cov(abs(length(vec2(abs(q.x)-0.42,q.y))-0.16),0.035,w), edge=cov(0.5-abs(q.y),0.055,w);
    float far=smoothstep(0.2,0.6,w); vec3 c=mix(fCol,gold,max(max(ring,sq),edge)); c=mix(c,vec3(0.10,0.27,0.18),max(dotc,leaf)); fCol=mix(c,mix(fCol,gold,0.35),far)*(0.92+0.12*n); fCol=mix(fCol,vec3(dot(fCol,vec3(0.33))),dirt*0.6)*(1.0-dirt*0.3); fRough=mix(0.75,0.35,max(ring,edge)); }
  else if(k==20){ vec2 q=uv*0.55; float amp=smoothstep(4.0,15.0,uv.y); vec2 id=floor(q), g=fract(q)-0.5; float r=hh2(id+seed); vec2 o=(vec2(hh2(id+3.0),hh2(id+5.0))-0.5)*0.4; float d=length(g-o), a=atan(g.y-o.y,g.x-o.x), rose=smoothstep(0.02,-0.02,d-0.30*(0.75+0.18*sin(a*5.0+r*6.0))*step(1.0-0.35-0.5*amp,r)); float wine=abs(q.x+0.45*sin(q.y*2.2+hh(floor(q.x))*6.0)-floor(q.x)-0.5), vine=cov(wine,0.035,fw*0.55)*(0.35+0.65*amp);
    vec3 c=weather(fCol,uv,dirt,plaster,hAbove); c=mix(c,vec3(0.20,0.34,0.15),vine*0.8); c=mix(c,mix(vec3(0.62,0.16,0.19),vec3(0.80,0.42,0.42),smoothstep(0.28,0.05,d)),rose*0.85); c*=1.0-0.10*max(bars(uv.x,0.5,0.012,fw),bars(uv.y,0.5,0.012,fw)); fCol=mix(c,c*0.7,dirt*0.4); fRough=0.42; }
  else if(k==21){ float fold=sin(uv.x*2.6+sin(uv.y*0.7+uTime*0.6)*0.9)*0.5+sin(uv.x*6.1+uv.y*0.4)*0.2, near=1.0-smoothstep(0.02,0.10,fw); float mesh=max(bars(uv.x,0.09,0.018,fw),bars(uv.y,0.09,0.018,fw)); fCol*=0.86+0.16*fold; fCol=mix(fCol,fCol*0.62,(1.0-mesh)*0.7*near); fCol*=1.0-0.25*bars(uv.y,2.0,0.07,fw)-0.15*bars(uv.x,2.57,0.05,fw); fBump=T*cos(uv.x*2.6+sin(uv.y*0.7+uTime*0.6)*0.9)*0.28; fRough=0.95; }
  else if(k==22){ vec2 s=vMat.zw/20.0; float cw=s.x>1.3?s.x*0.5:s.x, x=mod(uv.x,cw), top=s.y*0.72; vec2 q=vec2(min(x,cw-x),uv.y); float ph=top/3.0, py=mod(uv.y,ph); float pan=min(q.x-0.13,min(py-0.11,ph-0.11-py)); float line=cov(abs(pan),0.02,fw), inn=step(0.0,pan)*step(uv.y,top); vec3 c=fCol*(0.88+0.16*snowNoise(vec2(uv.x*14.0,uv.y*1.2))); c*=1.0-0.45*line*step(uv.y,top); c*=1.0+0.14*inn; c*=1.0-0.6*cov(min(uv.x,abs(uv.x-s.x*0.5)),0.012,fw);
    float gl=step(top+0.10,uv.y); fGlow=gl*(vec3(1.0,0.70,0.36)*0.55*uNight+skyMirror(reflect(-V,N))*0.16); c=mix(c,vec3(0.03),gl); c*=1.0-0.5*cov(abs(uv.y-top-0.05),0.04,fw); fCol=mix(c,c*0.65+0.03,dirt*0.6); fRough=mix(0.5,0.12,gl); }
  else if(k==23){ float near=1.0-smoothstep(0.03,0.12,fw); fCol*=0.90+0.12*sin(uv.y*6.2832/0.22)*near; fBump=B*cos(uv.y*6.2832/0.22)*0.35*near; fCol=mix(fCol,vec3(0.25,0.20,0.16),dirt*0.45*snowNoise(vec2(uv.x*2.0,uv.y*0.4))); fRough=0.5; }
  else if(k==24){ float j=max(bars(uv.x,2.4,0.02,fw),bars(uv.y,1.25,0.02,fw)); vec2 h=abs(mod(uv+vec2(0.6,0.31),vec2(1.2,0.625))-vec2(0.6,0.31)); fCol*=0.90+0.14*n+0.08*snowNoise(uv*vec2(3.0,0.5)); fCol*=1.0-0.18*j; fCol*=1.0-0.35*cov(length(h),0.03,fw)*(1.0-smoothstep(0.02,0.08,fw)); }
  else if(k==25){ float nv=1.0-abs(dot(N,V)); fCol=mix(fCol,vec3(0.55,0.68,0.68),0.4)*(0.92+0.1*n); fGlow=skyMirror(reflect(-V,N))*(0.10+0.7*pow(nv,3.0)); fRough=0.15; }
  else if(k==26){ float m=snowNoise(uv*0.28+seed)*0.6+snowNoise(uv*1.5+seed)*0.4, ry=floor(uv.y/0.17), mort=max(bars(uv.y,0.17,0.016,fw),bars(uv.x+mod(ry,2.0)*0.25,0.5,0.016,fw)); vec3 br=mix(vec3(0.36,0.16,0.10)*(0.7+0.6*hh2(vec2(floor(uv.x/0.5+mod(ry,2.0)*0.5),ry))),vec3(0.45,0.40,0.34),mort); fCol=mix(weather(fCol,uv,max(dirt,0.25),0.0,hAbove),br,smoothstep(0.60-0.10*dirt,0.63-0.10*dirt,m)); fRough=0.97; }
  else if(k==27){ vec2 s=vMat.zw/20.0; float ex=min(uv.x,s.x-uv.x), ey=min(uv.y,s.y-uv.y), e=min(ex,ey), near=1.0-smoothstep(0.02,0.12,fw); float gro=cov(abs(e-0.075),0.014,fw); fCol*=0.95+0.08*n; fCol*=1.0-0.30*gro*near; fCol*=1.0-0.35*cov(e,0.016,fw); fBump=near*smoothstep(0.055,0.0,e)*(ex<ey?T*(uv.x<s.x*0.5?-1.0:1.0):B*(uv.y<s.y*0.5?-1.0:1.0))*0.7; fCol=mix(fCol,fCol*vec3(0.62,0.58,0.52),dirt*0.75*(0.5+0.5*n)); }
  else if(k==28){ vec2 s=vMat.zw/20.0; float e=min(min(uv.x,s.x-uv.x),min(uv.y,min(s.y-uv.y,abs(uv.y-s.y*0.5)))), in_=1.0-cov(e,0.07,fw), near=1.0-smoothstep(0.02,0.08,fw); float l=fract(uv.y/0.085); fCol*=1.0-in_*mix(0.26,0.45*(1.0-l),near); fBump=B*in_*near*(l-0.5)*0.9; fCol*=0.94+0.10*n; fCol=mix(fCol,fCol*0.6+0.08,dirt*(0.5+0.5*n)); fRough=0.75; }
  else if(k==29){ vec2 s=vMat.zw; vec3 v=vec3(dot(V,T),dot(V,B),dot(V,N)); vec3 d=vec3(-v.xy,-max(v.z,0.08)), dd=d+sign(d)*1e-4; float dep=4.2; vec2 tw=(step(0.0,dd.xy)*s-uv)/dd.xy; float tb=dep/-dd.z, t=min(tb,min(tw.x,tw.y)); vec3 h=vec3(uv,0.0)+dd*t; float dz=-h.z/dep; vec3 c;
    if(t==tb){ float a=snowNoise(h.xy*0.4), b=snowNoise(h.xy*2.0); c=vec3(0.30,0.21,0.13)*(0.7+0.4*a+0.2*b); c=mix(c,vec3(0.47,0.45,0.42),step(0.5,max(step(abs(mod(h.x,5.0)-2.5),0.35),step(abs(mod(h.y,5.0)-2.5),0.35)))*0.8); }
    else { float x=t==tw.x?h.y:h.x; float layer=snowNoise(vec2(x*0.3,h.z*2.2)); c=mix(vec3(0.34,0.24,0.14),vec3(0.50,0.38,0.23),layer)*(0.85+0.3*snowNoise(vec2(x,h.z)*3.0)); c*=1.0-0.4*bars(x,1.4,0.07,fw); }
    vec3 sd=vec3(dot(uSunDir,T),dot(uSunDir,B),dot(uSunDir,N)); vec2 ps=h.xy+sd.xy/max(sd.z,0.1)*(-h.z); float litp=step(0.0,min(min(ps.x,s.x-ps.x),min(ps.y,s.y-ps.y))); fCol=c*(0.38+0.62*litp)*(1.0-0.35*dz); fRough=1.0; }
  else if(k==30){ vec3 c=mix(vec3(0.045,0.105,0.022),vec3(0.10,0.20,0.05),snowNoise(uv*14.0+seed)); for(int i=0;i<2;i++){ vec2 q=uv*(i==0?9.0:12.5)+seed*(1.0+float(i)), id=floor(q); float r=hh2(id+float(i)*7.0); vec2 o=fract(q)-0.5-(vec2(hh2(id+3.0),hh2(id+5.0))-0.5)*0.4; vec3 bl=r<0.50?vec3(0.62,0.035,0.045):r<0.72?vec3(0.78,0.30,0.42):vec3(0.86,0.80,0.74); c=mix(c,bl*(1.0-0.8*dot(o,o)),cov(length(o),0.36*step(0.25,hh2(id+9.0)),fw*11.0)); }
    c=mix(c,vec3(0.24,0.085,0.055),smoothstep(0.05,0.12,fw)); fCol=mix(c,vec3(0.16,0.15,0.08),max(uSnow,uAutumn*0.6)); fRough=1.0; }
  else if(k==31){ fRough=0.38; fMetal=0.35; fCol*=0.92+0.12*n; fCol=mix(fCol,vec3(0.26,0.13,0.07),dirt*smoothstep(0.5,0.8,n)*0.8); }
  else { fCol*=0.95+0.08*n; fCol=mix(fCol,fCol*vec3(0.62,0.58,0.52),dirt*0.75*(0.45+0.55*snowNoise(vec2(uv.x*3.0,uv.y*0.6)))); }
}
vec3 overlayRamp(float x){ vec3 a=${vec(OVERLAY_RAMP[0])}, b=${vec(OVERLAY_RAMP[1])}, c=${vec(OVERLAY_RAMP[2])}, d=${vec(OVERLAY_RAMP[3])}, e=${vec(OVERLAY_RAMP[4])}; x=clamp(x,0.0,1.0)*4.0; return x<1.0?mix(a,b,x):x<2.0?mix(b,c,x-1.0):x<3.0?mix(c,d,x-2.0):mix(d,e,x-3.0); }
/** Karten-Ebene, Hervorhebung und Geschoßband; läuft nach dem Schnee, damit Farben im Winter lesbar bleiben. */
void marks(inout vec3 col, vec3 N, vec3 V){
  float lum=dot(col,vec3(0.3,0.55,0.15)), glowL=dot(fGlow,vec3(0.33));
  vec3 base=vS1.x<-0.5?${vec(OVERLAY_NONE)}:overlayRamp(vS1.x); float det=clamp(0.62+0.75*pow(max(lum,0.0),0.5),0.55,1.18);
  col=mix(col,base*det*(int(vMat.x+0.5)>=32&&int(vMat.x+0.5)<64?0.55:1.0),uOverlay*0.94); fGlow=mix(fGlow,base*(0.10+0.35*uNight)+fGlow*0.15,uOverlay);
  float hi=vS1.y; if(hi>0.01){ float rim=pow(1.0-clamp(dot(N,V),0.0,1.0),2.5); vec3 warm=vec3(1.0,0.74,0.28); col=mix(col,col*1.08+0.006,hi); fGlow+=warm*(rim*0.34+0.012)*hi*(0.45+0.55*(1.0-uNight*0.4)); }
  if(vS1.w>vS1.z&&hi>0.6){ float h=vWorldP.y-vS2.x, a=max(fwidth(h),0.01), in_=clamp((h-vS1.z)/a+0.5,0.0,1.0)*clamp((vS1.w-h)/a+0.5,0.0,1.0), edge=max(cov(abs(h-vS1.z),0.10,a),cov(abs(h-vS1.w),0.10,a)); vec3 sun=vec3(1.0,0.66,0.12); col=mix(col,col*0.55+sun*0.42,in_*0.62); fGlow+=sun*(in_*(0.10+0.05*uPulse)+edge*0.8); }
}
`;
const FRAG_COLOR = /* glsl */`
vec3 wN=normalize(vWorldN)*(gl_FrontFacing?1.0:-1.0), wV=normalize(cameraPosition-vWorldP); surface(wN,wV); diffuseColor.rgb=fCol*mix(0.42,1.0,vAo);
`;
const FRAG_ROUGH = /* glsl */`
float roughnessFactor=mix(fRough,0.92,step(0.35,vWorldN.y)*uSnow); marks(diffuseColor.rgb,wN,wV);
`;

/** Ausschnitt-Muster (Gitter, Zäune, Kranstreben) für das zweite, durchbrochene Material und seinen Schatten. */
const CUT_PARS = /* glsl */`
float cutout(vec2 uv, vec4 m, float fw){ int k=int(m.x+0.5); float h=m.w/20.0, a=0.0;
  if(k==64){ a=max(cov(abs(uv.y-h+0.03),0.035,fw),cov(abs(uv.y-0.06),0.022,fw)); a=max(a,cov(abs(uv.y-h+0.20),0.014,fw)); a=max(a,bars(uv.x,0.135,0.014,fw)); vec2 q=vec2(mod(uv.x,0.54)-0.27,uv.y-h*0.47); a=max(a,cov(abs(length(q)-0.17),0.016,fw)); a=max(a,cov(abs(length(vec2(abs(q.x)-0.27,q.y-0.02))-0.09),0.014,fw)); }
  else if(k==65){ a=max(cov(abs(uv.y-h+0.03),0.035,fw),cov(abs(uv.y-0.08),0.022,fw)); a=max(a,bars(uv.x,0.14,0.013,fw)); }
  else if(k==66){ a=max(cov(abs(uv.y-h+0.04),0.035,fw),cov(abs(uv.y-0.12),0.03,fw)); a=max(a,bars(uv.x,2.4,0.045,fw)); a=max(a,max(bars(uv.x,0.12,0.010,fw),bars(uv.y,0.24,0.010,fw))); }
  else { float w=m.z/20.0; vec2 q=vec2(uv.x,mod(uv.y,w*1.15)/(w*1.15)*w); a=max(cov(min(uv.x,w-uv.x),0.075,fw),cov(min(abs(q.x-q.y),abs(w-q.x-q.y))*0.7071,0.04,fw)); a=max(a,bars(uv.y,w*1.15,0.04,fw)); }
  return a; }
`;
const CUT_COVER = 'vec2 cf=max(fwidth(vUvM),vec2(1e-4)); float ca=cutout(vUvM,vMat,max(cf.x,cf.y)), dn=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(0.06711056,0.00583715))));';
/** Farbe: Deckung geht über die Mehrfachabtastung in weiche Kanten über; Schatten: gerastert. */
const CUT_MAIN = `{ ${CUT_COVER} ca+=(dn-0.5)*0.16; if(ca<0.1) discard; diffuseColor.a=ca; }`, CUT_SHADOW = `{ ${CUT_COVER} if(ca<0.35+0.3*dn) discard; }`;

/** Liefert { solid, cut, depth, uniforms, signs }. state: DataTexture mit STATE_TEXELS Spalten je Haus. */
export function createMaterials(env, state) {
  const uniforms = { uHouse: { value: state }, uSigns: { value: signAtlas() }, uClock: { value: 16 }, uLit: { value: 0.6 }, uOverlay: { value: 0 }, uPulse: { value: 0 } };
  const patch = (cut) => (shader) => {
    Object.assign(shader.uniforms, uniforms); for (const k of ['uSunDir', 'uSunColor', 'uAutumn']) shader.uniforms[k] = env.uniforms[k];
    shader.vertexShader = shader.vertexShader.replace('void main() {', `${VERT_PARS}void main() {`).replace('#include <project_vertex>', `#include <project_vertex>${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${FRAG_PARS}${cut ? CUT_PARS : ''}void main() {`)
      .replace('#include <color_fragment>', (cut ? CUT_MAIN : '') + FRAG_COLOR).replace('#include <roughnessmap_fragment>', FRAG_ROUGH)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=fMetal*(1.0-uOverlay);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(fBump,0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=fGlow;');
  };
  const make = (cut) => { const m = withSnow(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: cut ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: cut }), env, { extend: patch(cut) }); m.customProgramCacheKey = () => `houses-${cut ? 'cut' : 'solid'}`; m.name = cut ? 'houses-cut' : 'houses'; return m; };
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  depth.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec4 aMat; attribute vec2 aUv; varying vec2 vUvM; flat varying vec4 vMat;\nvoid main() { vUvM=aUv; vMat=aMat;');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying vec2 vUvM; flat varying vec4 vMat;
      float cov(float d, float r, float fw){ return clamp((r-d)/fw+0.5,0.0,1.0); } float bars(float x, float p, float r, float fw){ float d=abs(mod(x+p*0.5,p)-p*0.5); return mix(cov(d,r,fw), min(1.0,2.0*r/p), smoothstep(0.3*p,0.9*p,fw)); }
      ${CUT_PARS}void main() {${CUT_SHADOW}`);
  };
  depth.customProgramCacheKey = () => 'houses-cut-depth';
  return { solid: make(false), cut: make(true), depth, uniforms };
}
