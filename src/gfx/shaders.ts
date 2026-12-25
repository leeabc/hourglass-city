/**
 * GLSL for the whole picture. Colours are linear HDR until the last pass.
 * "City" space is fixed to the glass and the screen; "world" space holds the sky and turns around it.
 */
import { WAIST } from "./glass.ts";
import { MAX_MATS } from "./kit.ts";
import { HIPS, WEARERS, stuff } from "./models/scenery.ts";

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DShadow; precision highp samplerCube;
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);}
vec3 sat(vec3 x){return clamp(x,0.,1.);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
/* HDR is stored compressed so that MSAA resolves bright edges cleanly. */
vec3 enc(vec3 c){return c/(1.+.2*max(c.r,max(c.g,c.b)));}
vec3 dec(vec3 c){return c/max(1.-.2*max(c.r,max(c.g,c.b)),.02);}
/* The render targets keep six bits of red and green and five of blue. A grain of one step hides the stairs in smooth skies. */
vec3 grit(vec3 c,vec2 p){return c*(1.+(ign(p)-.5)*vec3(.016,.016,.032));}
`;

/** The heavens. Clouds are marched once into a cube map: r cover, g lit by a high sun, b by a low one, a silver lining. */
const SKY = `
uniform samplerCube uClouds; uniform mat3 uSpin; uniform vec3 uSunW,uMoonW,uZenith,uHorizon,uNadir,uGlare,uCloudLit,uCloudDark; uniform float uLow,uStars;
vec3 air(vec3 w){
  vec3 c=mix(uHorizon,uZenith,pow(sat(w.y),.5)); c=mix(c,uNadir,pow(sat(-w.y*1.5),.5));
  float s=sat(dot(w,uSunW)); return c+uGlare*(pow(s,5.)*.10+pow(s,40.)*.3); }
/* Clouds over air: lit side, dark side, silver lining, and haze towards the horizon. */
vec3 veiled(vec3 w,vec4 k){
  float lit=mix(k.g,k.b,uLow),s=sat(dot(w,uSunW)); vec3 c=mix(uCloudDark,uCloudLit,smoothstep(.02,.85,lit))+uGlare*k.a*(pow(s,7.)*.9+pow(s,60.)*1.6);
  c=mix(c,uHorizon,.42*exp(-abs(w.y+.04)*11.)); return mix(air(w),c,k.r); }
vec3 sky(vec3 w,float lod){
  vec4 k=textureLod(uClouds,w,lod);
  return veiled(w,k); }
`;

/** Soft shadows from sun or moon. */
const SHADOW = `
uniform sampler2DShadow uShadow; uniform mat4 uShadowVP;
float shadow(vec3 p,vec3 n,vec2 px,float wide){
  vec4 s=uShadowVP*vec4(p+n*.02,1.); vec3 c=s.xyz*.5+.5; if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
  c.z-=.0009; float a=ign(px)*6.283,r=0.;
  for(int i=0;i<8;i++){ float f=(float(i)+.5)/8.,q=float(i)*2.39996+a; r+=texture(uShadow,vec3(c.xy+vec2(cos(q),sin(q))*sqrt(f)*wide,c.z)); }
  return r/8.; }
`;

/** Marches the clouds: a sea far below, towers on the horizon, thin veils above. Rounded cells carve the billows. */
export const CLOUDS_FS = `${HEAD}
uniform sampler3D uNoise,uCrack; uniform mat3 uFace; uniform vec3 uSunA,uSunB; in vec2 uv; out vec4 o;
/* Towers stand to both sides so that the middle of the sky stays open. */
float tower(vec2 p,vec2 c,float r,float h){ vec2 d=(p-c)/r; return h*exp(-dot(d,d)); }
float dens(vec3 p){
  float far=length(p.xz),hill=texture(uNoise,vec3(p.xz*.011,.4)).w,swell=texture(uNoise,vec3(p.xz*.045,.8)).w;
  float rise=tower(p.xz,vec2(-9.6,-15.),3.9,6.2)+tower(p.xz,vec2(-14.5,-18.),4.5,8.)+tower(p.xz,vec2(-5.4,-21.),3.6,3.)+tower(p.xz,vec2(11.2,-16.),3.6,5.2)+tower(p.xz,vec2(16.5,-19.),4.6,8.5)+tower(p.xz,vec2(6.8,-24.),4.6,3.1)+smoothstep(-6.,4.,p.z)*smoothstep(7.,16.,far)*pow(smoothstep(.40,.85,hill),1.4)*8.5;
  float top=-1.25+swell*.9+rise*(.75+.5*swell); float shape=top-p.y;
  float veil=smoothstep(4.6,5.2,p.y)*smoothstep(6.6,5.8,p.y);
  if(shape<-1.&&veil<=0.) return 0.;
  vec3 e=p*(1.-.52*smoothstep(5.,15.,far)); float puff=texture(uCrack,e*.055).w*.50+texture(uCrack,e*.131+.3).w*.28+texture(uCrack,e*.31+.7).w*.14+texture(uCrack,e*.71+.1).w*.08;
  float wisp=texture(uNoise,p*vec3(.020,.05,.011)+.2).w*.6+texture(uNoise,p*vec3(.07,.12,.031)).w*.4;
  float k=sat((shape*mix(.55,.40,smoothstep(5.,15.,far))+(puff-.52)*2.1)*2.4)*smoothstep(-4.2,-2.8,p.y); return max(k,veil*sat((wisp-.56)*3.)*.28); }
float light(vec3 p,vec3 l){ float t=0.,s=1.+.11*length(p.xz); for(int i=1;i<=6;i++) t+=dens(p+l*float(i*i)*.085*s)*float(i)*.17; return exp(-t*1.9)*.8+exp(-t*.32)*.2; }
void main(){
  vec3 d=normalize(uFace*vec3(uv*2.-1.,1.)); float T=1.,g=0.,b=0.,silver=0.,t=.6+.4*h21(gl_FragCoord.xy);
  for(int i=0;i<128&&T>.02;i++){ vec3 p=d*t; float k=dens(p),st=.08+t*.023;
    if(k>.01){ float a=1.-exp(-k*st*3.2),A=light(p,uSunA),B=light(p,uSunB),edge=.45+.55*(1.-exp(-k*3.));
      g+=T*a*A*edge; b+=T*a*B*edge; silver+=T*a*(1.-k)*B; T*=1.-a; }
    t+=st; }
  float c=1.-T; o=vec4(c,c>0.?g/c:0.,c>0.?b/c:0.,c>0.?silver/c:0.); }`;

export const FULL_VS = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,1.,1.); }`;

/** How far the painted backdrop reaches, and how much wider than the lens the sky is shown. */
export const BACKDROP = 1.25;
export const BACK_FS = `${HEAD}${SKY}
uniform mat4 uInvVP; uniform vec3 uEye; uniform float uTime,uSunDisc,uMoonDisc; uniform vec3 uAura; uniform sampler3D uNoise; uniform sampler2D uBackdrop; in vec2 uv; out vec4 o;
/* Northern lights: folded curtains with a sharp hem and rays that climb and fade. */
vec3 aurora(vec3 w){ vec2 p=w.xy/max(-w.z,.25); vec3 c=vec3(0.);
  for(int i=0;i<2;i++){ float f=float(i),n=texture(uNoise,vec3(p.x*.13+f*.37,uTime*.006+f*.3,uTime*.004)).w,m=texture(uNoise,vec3(p.x*.42+n,.6-f*.2,uTime*.011)).w; float hem=.02+f*.30+(n-.5)*1.5+(m-.5)*.35,h=p.y-hem;
    float ray=texture(uNoise,vec3(p.x*2.1+m*.9,f*.5+.1,uTime*.03)).w; float a=smoothstep(-.03,.05,h)*exp(-max(h,0.)*(2.1+2.6*ray))*(.12+2.6*ray*ray*ray); c+=mix(vec3(.10,.95,.55),vec3(.50,.22,1.05),sat(h*1.7+f*.25))*a*(1.-.35*f); }
  return c; }
float stars(vec3 w){ float s=0.; for(int k=0;k<2;k++){ vec3 q=w*(38.+float(k)*37.),c=floor(q); vec3 f=fract(q)-.5; float h=h21(c.xy+c.z*17.3+float(k)*5.); if(h>.86){ vec3 j=(vec3(h11(h*91.),h11(h*37.),h11(h*53.))-.5)*.6; float d=length(f-j); s+=exp(-d*d*300.)*(.5+pow(h11(h*777.),5.)*7.)*(.75+.25*sin(uTime*2.+h*900.)); } } return s; }
void main(){
  vec4 a=uInvVP*vec4(uv*2.-1.,1.,1.); vec3 d=normalize(a.xyz/a.w-uEye); d.xy*=2.1; vec3 w=normalize(uSpin*d);
  vec2 bq=w.xy/max(-w.z,.05); bq+=(texture(uNoise,vec3(bq*.9,uTime*.006)).xy-.5)*.010; vec2 bu=bq*${(0.5 / BACKDROP).toFixed(3)}+.5,bt=.9/vec2(textureSize(uBackdrop,0)); vec4 near=(texture(uBackdrop,bu+bt*vec2(1.,.4))+texture(uBackdrop,bu+bt*vec2(-.4,1.))+texture(uBackdrop,bu+bt*vec2(-1.,-.4))+texture(uBackdrop,bu+bt*vec2(.4,-1.)))*.25; vec4 k=mix(textureLod(uClouds,w,0.),near,step(max(abs(bq.x),abs(bq.y)),${(BACKDROP - 0.01).toFixed(2)})*step(w.z,0.));
  vec3 c=veiled(w,k); float clear=1.-k.r;
  if(uStars>.001){ float band=pow(sat(1.-abs(dot(w,normalize(vec3(.5,.35,-.8))))*1.9),2.); vec3 q=w*1.3;
    float milk=band*pow(texture(uNoise,q*.8).w*.6+texture(uNoise,q*2.3).w*.4,2.6)*2.4;
    c+=uStars*clear*(stars(w)*vec3(.85,.92,1.1)*1.5+milk*vec3(.30,.34,.62)+band*milk*vec3(.5,.22,.3)*.6)*smoothstep(-.25,.15,w.y+.2); if(w.z<0.) c+=aurora(w)*uStars*uAura*(.30+.70*clear); }
  float s=dot(w,uSunW); c+=uGlare*uSunDisc*clear*(smoothstep(.99955,.99985,s)*26.+pow(sat(s),900.)*3.);
  /* Measured on the picture plane, so that the disc stays round wherever it hangs. */
  vec2 mq=(w.xy/max(-w.z,.05)+uMoonW.xy/uMoonW.z)/.062; float mr=dot(mq,mq);
  if(w.z<0.&&uMoonDisc>0.){ float crater=texture(uNoise,vec3(mq*.21,.3)).w*.6+texture(uNoise,vec3(mq*.55,.7)).w*.4; c=mix(c,vec3(.78,.82,.90)*(.30+1.1*crater)*(1.15-.5*mr),uMoonDisc*smoothstep(1.04,.97,mr)*(clear*.7+.3)); c+=uMoonDisc*vec3(.35,.42,.62)*exp(-mr*.16)*.30*(.5+.5*clear); }
  o=vec4(grit(enc(max(c,0.)),gl_FragCoord.xy),1.); }`;

/** Buildings and scenery. Parts move by matrix; a smashed body moves by shard, each vertex following its nearest seed. */
export const SCENE_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aTag;
uniform mat4 uVP,uModel,uParts[12]; uniform mat4 uShards[12]; uniform vec3 uSeeds[12]; uniform float uBreak;
out vec3 vPos,vNrm,vRest,vRestN,vView; out vec2 vUv; flat out int vMat,vShard; out float vShardF; flat out float vSeed; uniform vec3 uEye;
void main(){
  int part=int(aTag.y*255.+.5); mat4 P=uParts[part]; vec4 q=P*vec4(aPos,1.); vec3 n=mat3(P)*aNrm.xyz; mat4 M=uModel; vShard=0;
  if(uBreak>0.){ float best=9.; for(int i=0;i<12;i++){ vec3 e=q.xyz-uSeeds[i]; float d=dot(e,e); if(d<best){best=d;vShard=i;} } M=uShards[vShard]; }
  vShardF=float(vShard); vec4 p=M*q; vPos=p.xyz; mat3 R=mat3(M); vNrm=R*n; vRest=aPos; vRestN=aNrm.xyz; vUv=aUv; vMat=int(aNrm.w*127.+.5); vSeed=aTag.x;
  /* The eye as the piece itself sees it, for rooms behind windows. */
  mat3 A=R*mat3(P); vView=(uEye-vPos)*A/dot(A[0],A[0]); gl_Position=uVP*p; }`;

/** Most things cast a plain shadow; `cut` ones are half built or in pieces. Without `discard` the hardware can skip hidden pixels. */
export const shadowFs = (cut: boolean) => !cut ? `${HEAD}
void main(){}` : `${HEAD}
in vec3 vPos,vNrm,vRest,vRestN,vView; in vec2 vUv; flat in int vMat,vShard; in float vShardF; flat in float vSeed; uniform float uBreak,uRise;
void main(){ if(uBreak>0.&&abs(vShardF-float(vShard))>.01) discard; if(vRest.y+.5>uRise) discard; }`;

/** Lighting shared by everything solid. */
const LIT = `
uniform vec3 uEye,uKey,uKeyCol,uFillCol,uAmbUp,uAmbDown,uUp; uniform sampler2D uGlow; uniform float uTime;
/* Light that lit windows throw on their surroundings, one soft texel per cell. */
vec3 glowAt(vec3 p){ return texture(uGlow,vec2(p.x/11.+.5,p.y/11.+.5)).rgb*exp(-max(0.,abs(p.z)-.3)*1.5); }
vec3 ambient(vec3 n){ float h=dot(n,uUp)*.5+.5; return mix(uAmbDown,uAmbUp,h*h*(3.-2.*h)); }
float D(float nh,float a){ float b=nh*nh*(a*a-1.)+1.; return a*a/(PI*b*b+1e-6); }
vec3 ggx(vec3 N,vec3 V,vec3 L,vec3 F0,float r){ vec3 H=normalize(V+L); float a=max(r*r,.003),nl=sat(dot(N,L)),nv=max(dot(N,V),1e-3),nh=sat(dot(N,H)),vh=sat(dot(V,H)),k=a*.5; vec3 F=F0+(1.-F0)*pow(1.-vh,5.); return min(D(nh,a)*F/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k)),vec3(24.))*nl; }
vec3 shade(vec3 p,vec3 N,vec3 V,vec3 alb,float rough,float metal,float ao,vec3 bent,float sh,float trans,vec3 warm){
  vec3 F0=mix(vec3(.04),alb,metal),dif=alb*(1.-metal); float nl=dot(N,uKey);
  vec3 c=(dif/PI*sat(nl)+ggx(N,V,uKey,F0,rough))*uKeyCol*sh;
  c+=dif*trans*uKeyCol*sat(-nl*.7+.3)*(.35+.65*sh)*.30;
  c+=dif*ambient(normalize(mix(N,bent,.35)))*ao;
  vec3 F=vec3(0.,0.,1.); c+=(dif*.32*sat(dot(N,normalize(vec3(-.25,.1,1.)))*.6+.4)+ggx(N,V,normalize(vec3(-.4,.35,1.)),F0,max(rough,.35))*.5)*uFillCol*ao;
  c+=dif*warm*(.3+.7*ao); float fr=pow(1.-sat(dot(N,V)),5.); vec3 E=F0+(max(vec3(1.-rough),F0)-F0)*fr,R=reflect(-V,N);
  c+=(sky(normalize(uSpin*R),rough*7.)*.9+warm*.6)*E*mix(ao,1.,metal*.4)*(1.-rough*.55);
  return c; }
`;

export const sceneFs = (cut: boolean) => `${HEAD}${cut ? "#define CUT\n" : ""}${SKY}${SHADOW}${LIT}
in vec3 vPos,vNrm,vRest,vRestN,vView; in vec2 vUv; flat in int vMat,vShard; in float vShardF; flat in float vSeed; out vec4 oCol;
uniform vec4 uMatA[${MAX_MATS}],uMatB[${MAX_MATS}]; uniform sampler3D uNoise,uAO; uniform vec3 uAoMin,uAoSize,uFlash,uRim,uTint; uniform float uLit,uBreak,uRise,uGhost;
float gN(vec3 p){ return texture(uNoise,p).w; }
/* Pattern coordinates on whichever plane the surface faces. */
vec2 plane(vec3 p,vec3 n){ vec3 a=abs(n); return a.y>max(a.x,a.z)?p.xz:a.x>a.z?p.zy:p.xy; }
float rows(vec2 u,vec2 size,float gap,out vec2 id){ float r=floor(u.y/size.y); u.x+=mod(r,2.)*size.x*.5; id=vec2(floor(u.x/size.x),r); vec2 f=abs(fract(u/size)-.5)*size; vec2 e=size*.5-f; float w=fwidth(u.x)+fwidth(u.y); return smoothstep(gap*.3,gap+w,min(e.x,e.y)); }
/* A furnished room behind the glass: the view ray is followed to the walls of a unit box. */
vec3 room(vec2 uv,vec3 v,float seed){
  vec3 d=normalize(vec3(-v.xy,max(abs(v.z),.05))); vec3 p=vec3(uv,0.),inv=1./d; vec3 t=(step(0.,d)*vec3(1.,1.,.9)-p)*inv; float k=min(t.x,min(t.y,t.z)); vec3 h=p+d*k;
  float hue=h11(seed*91.7),dim=.55+.45*h11(seed*37.1); vec3 wall=mix(vec3(1.,.62,.28),mix(vec3(1.,.78,.5),vec3(.95,.45,.25),h11(seed*13.)),hue);
  float l=1./(.35+4.*dot(h-vec3(.5,.86,.45),h-vec3(.5,.86,.45))); vec3 c=wall*l*dim*(k==t.z?1.:.72);
  if(k==t.z){ float shelf=step(.12,abs(fract(h.y*3.)-.5))*.35+.65; float man=smoothstep(.10,.06,abs(h.x-.3-.4*h11(seed*7.)))*step(h.y,.52)+smoothstep(.09,.07,length(vec2(h.x-.3-.4*h11(seed*7.),(h.y-.58)))); c*=mix(shelf,1.,step(.5,hue)); c*=1.-.82*sat(man)*step(.72,h11(seed*61.)); }
  if(k==t.y&&d.y<0.) c*=vec3(.8,.55,.4); float cur=smoothstep(.0,.03,abs(uv.x-.5)-.30-.12*h11(seed*5.)); c=mix(c,wall*.32*(.7+.3*sin(uv.x*70.)),cur*step(.45,h11(seed*23.))); return c; }
void main(){
#ifdef CUT
  if(uBreak>0.&&abs(vShardF-float(vShard))>.01) discard;
  float top=uRise-(vRest.y+.5); if(top<0.) discard;
#endif
  vec4 A=uMatA[vMat],B=uMatB[vMat]; int ty=int(B.y+.5); float sc=B.w,metal=B.x,rough=A.a; vec3 alb=A.rgb,emi=vec3(0.);
  vec3 N=normalize(vNrm),V=normalize(uEye-vPos),rn=normalize(vRestN); if(!gl_FrontFacing){ N=-N; rn=-rn; }
  vec3 q=vRest*sc; float n1=gN(q*.9),n2=gN(q*4.1+.3),n3=gN(q*13.+.7); float cell=max(uAoSize.x,max(uAoSize.y,uAoSize.z))/40.; vec4 occ=texture(uAO,(vRest+rn*max(.045,cell*1.3)-uAoMin)/uAoSize); float ao=sat(occ.a*1.75-.12); vec3 bent=normalize(mat3(1.)*(occ.rgb*2.-1.)+rn*.4);
  bent=normalize(N+(bent-rn)*.6); ao*=ao*.35+.65; float trans=0.,bumpy=.0,foot=length(fwidth(vRest))*sc; vec2 u=plane(vRest,rn),id; float tone=vSeed-.5;
  if(ty==1){ float g=rows(u,vec2(.17,.085)/sc,.006,id); float k=h21(id+floor(vSeed*99.)); alb*=(.82+.3*k+.18*(n2-.5))*mix(.55,1.,g); alb=mix(alb,alb*vec3(.72,.74,.62),smoothstep(.55,.8,n1+(1.-ao)*.35)*.6); bumpy=.5; }
  else if(ty==2){ float g=rows(u,vec2(.078,.034)/sc,.0045,id); float k=h21(id*1.7+3.); alb*=.62+.66*k; alb=mix(vec3(.36,.31,.26)*(.7+.3*n2),alb,g); alb=mix(alb,vec3(.62,.57,.5),smoothstep(.62,.85,n1)*.35); bumpy=.6; }
  else if(ty==3){ alb*=.86+.24*n1+.08*(n3-.5); float dirt=smoothstep(.35,.0,ao)+smoothstep(.62,.9,n2)*.35; alb=mix(alb,alb*vec3(.62,.54,.45),sat(dirt)*.7); bumpy=.35; }
  else if(ty==4){ vec3 g=vRest*vec3(9.,9.,9.)*sc; float r=gN(vec3(g.x*1.6,g.y*.16,g.z*1.6)+vSeed),w=gN(vec3(g.x*.16,g.y*1.6,g.z*1.6)+vSeed*2.); r=abs(rn.y)>.7?w:r; alb*=(.62+.62*r)*(1.+tone*.5); rough+=.12*(r-.5); bumpy=.4; }
  else if(ty==5){ alb*=(1.+tone*.7)*(1.-.35*step(.9,h11(vSeed*53.))); alb=mix(alb,vec3(dot(alb,vec3(.4))),.3*h11(vSeed*17.)); alb*=.80+.36*n2; alb=mix(alb,vec3(.13,.15,.08),smoothstep(.58,.86,n1+(1.-ao)*.25)*.6); rough+=.14*(n2-.5); bumpy=.35; }
  else if(ty==6){ float pat=smoothstep(.34,.72,n1*.75+n2*.35+(1.-ao)*.30+tone*.2); vec3 raw=alb; alb=mix(raw*.8,vec3(.17,.42,.36)*(.75+.5*n2),pat); metal=mix(.95,.1,pat); rough=mix(rough,.72,pat); bumpy=.3; }
  else if(ty==7){ float w=smoothstep(.35,.8,n2*.6+n3*.4+(1.-ao)*.35); alb*=mix(1.06,.52,w*.75)*(1.+tone*.14); rough=sat(rough+(n3-.5)*.2+w*.22); bumpy=.16; }
  else if(ty==8){ vec3 v=vView,X=normalize(abs(rn.y)>.8?vec3(1,0,0):cross(vec3(0,1,0),rn)),Y=cross(rn,X); vec3 r=room(vUv,vec3(dot(v,X),dot(v,Y),dot(v,rn)),vSeed); float on=smoothstep(vSeed*.8,vSeed*.8+.2,uLit)*step(.06,vSeed); emi=r*uTint*on*(3.6+.35*sin(uTime*3.+vSeed*70.)); alb=r*.035+vec3(.012,.018,.022); rough=.07; metal=0.; ao=max(ao,.5); }
  else if(ty==9){ float on=.12+uLit; emi=A.rgb*B.z*on*(.9+.1*sin(uTime*4.+vSeed*40.))*(.7+.5*pow(sat(dot(N,V)),1.5)); alb*=.4; rough=.3; }
  else if(ty==10){ alb*=(.62+.75*vSeed)*(.8+.4*n1); alb=mix(alb,alb*vec3(1.5,1.12,.5),step(.86,h11(vSeed*61.))*.7); trans=1.; rough=.62; ao=ao*.7+.3; }
  else if(ty==11){ vec3 rd=refract(-V,N,.68); vec3 e=sky(normalize(uSpin*rd),1.5+3.*n2); float f=abs(sin((dot(N,V)*5.+n1*4.+vSeed*6.)*2.)); vec3 ir=.5+.5*cos(6.283*(dot(N,V)*1.4+vec3(0.,.33,.67)+vSeed)); emi=e*A.rgb*(.40+.22*f)+ir*A.rgb*.10*(uKeyCol*.12+.35)+A.rgb*uTint*uLit*B.z*(.35+.65*f); alb*=.08; rough=.05; }
  else if(ty==12){ float w=sin(u.x*420.*sc)*sin(u.y*420.*sc); alb*=(.9+.1*w*sat(1.-foot*160.))*(.82+.36*n1); trans=1.2; rough=.9; }
  else if(ty==13){ float ve=abs(sin((q.x*3.+q.y*5.+q.z*2.)+n1*9.+n2*2.5)); alb=mix(alb*.62,alb,smoothstep(.0,.16,ve))*(.92+.14*n2); bumpy=.05; }
  else if(ty==14){ vec2 c=u*sc*13.,i=floor(c),f=fract(c); float a=9.,b=9.; vec2 w=vec2(0.); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),o=vec2(h21(i+g),h21(i+g+7.))*.7+.15; float d=length(g+o-f); if(d<a){b=a;a=d;w=i+g;} else if(d<b) b=d; } float blur=sat(foot*9.),e=mix(smoothstep(.03,.19,b-a),.86,blur); alb*=mix(.7+.55*h21(w+3.),.97,blur)*mix(.42,1.,e)*(.8+.4*n1); rough-=.12*e; bumpy=.3; }
  else if(ty==15){ alb*=.7+.5*n2; }
  else if(ty==16){ alb*=.80+.30*n1+.08*(n2-.5);
    if(B.z>.5&&rn.z>.5){ /* the wall behind a great house: threads of gold on silk, then gold rosettes, then night-blue enamel with a sun and living stars */
      vec2 w=vRest.xy; float px=fwidth(w.x)+fwidth(w.y),au=0.;
      if(B.z<1.5){ float s=abs(fract(w.x*10.8)-.5)/10.8; au=smoothstep(.0016+px,.0010,s)*.75; }
      else if(B.z<2.5){ vec2 p=w*6.6; p.x+=.5*mod(floor(p.y),2.); vec2 g=fract(p)-.5; float an=atan(g.y,g.x),r=length(g),e=px*6.6; alb*=.72; au=max(smoothstep(.022+e,.0,abs(r-.30-.11*cos(an*4.))),smoothstep(.018+e,.0,abs(r-.12-.05*cos(an*8.)))); }
      else { vec2 p=w+vec2(0.,.06); float an=atan(p.y,p.x),r=length(p),k=fract(an*5.0930),ray=abs(k-.5); alb*=.34; au=smoothstep(.11+px/max(r,.05)*2.5,.07,ray)*smoothstep(.215,.225,r)*(.55+.45*step(.5,fract(an*2.5465)))+smoothstep(.003+px,.0015,abs(r-.21))+smoothstep(.002+px,.001,abs(r-.19)); au=min(au,1.);
        vec2 c=floor(w*30.),f=fract(w*30.)-.5; float h=h21(c+7.); float star=step(.86,h)*exp(-dot(f,f)*70.)*(.55+.45*sin(uTime*2.4+h*90.)); emi+=vec3(2.6,1.9,1.)*star*(1.-au)+vec3(1.,.66,.22)*au*(.05+.30*uLit)*(.7+.3*sin(uTime*1.6-r*16.)); }
      alb=mix(alb,vec3(.86,.60,.22),au); metal=mix(metal,1.,au); rough=mix(rough,.26,au); } }
  float fade=sat(1.-foot*26.); if(bumpy>0.){ vec3 g1=texture(uNoise,q*4.1+.3).xyz*2.-1.,g2=texture(uNoise,q*13.+.7).xyz*2.-1.; vec3 g=(g1*.55+g2*.45*fade)*bumpy*.55; N=normalize(N-(g-N*dot(g,N))); }
  vec3 dN=fwidth(N); rough=sqrt(sat(rough*rough+min(dot(dN,dN)*.35,.18)));
  float sh=shadow(vPos,normalize(vNrm),gl_FragCoord.xy,.0017); vec3 warm=glowAt(vPos+N*.35);
  vec3 col=shade(vPos,N,V,max(alb,0.),clamp(rough,.05,1.),metal,ao,bent,sh,trans,warm)+emi;
  float fr=pow(1.-sat(dot(normalize(gl_FrontFacing?vNrm:-vNrm),V)),2.); col+=uRim*(fr*1.2+.12)+uFlash*(.3+fr);
#ifdef CUT
  if(uBreak>0.&&!gl_FrontFacing) col*=.35;
  if(uRise<1.1){ float e=exp(-top*26.); col+=vec3(3.4,1.9,.7)*e; }
  if(uGhost>0.){ /* a blueprint: pale lines on tinted air */
    float g=max(smoothstep(.94,.99,abs(fract(vRest.y*12.)-.5)*2.),smoothstep(.94,.99,abs(fract(vRest.x*12.)-.5)*2.)); float lum=dot(col,vec3(.3,.5,.2));
    col=mix(col,uTint*(.25+lum*1.1+fr*1.6+g*.22),.72); if(ign(gl_FragCoord.xy)>uGhost*(ty==16?.18:.80+.4*fr+.25*g)) discard; }
#endif
  oCol=vec4(enc(max(col,0.)),1.); }`;

/** The people and their animals: one model drawn many times. What someone does not wear is folded away, and limbs, tails and umbrellas are posed here. */
export const FOLK_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aTag;
layout(location=4) in vec4 aAt; /* xyz, scale */ layout(location=5) in vec4 aPose; /* yaw, roll, stride, umbrella */ layout(location=6) in vec4 aLook; /* coat, trouser, lantern, walk phase */ layout(location=7) in vec4 aMood; /* left arm up, right arm up, crouch, lean */ layout(location=8) in vec4 aWho; /* trade, tail, nod, light in the staff */
uniform mat4 uVP; out vec3 vPos,vNrm; flat out int vMat; flat out int vJob; flat out vec2 vCoat; out float vLamp; flat out float vOpen; flat out float vOrb; out vec3 vRest;
const int WHO[${WEARERS.length}]=int[${WEARERS.length}](${WEARERS.join(",")});
mat3 rx(float a){ float s=sin(a),c=cos(a); return mat3(1,0,0,0,c,s,0,-s,c); }
void main(){ vec3 p=aPos,n=aNrm.xyz; int part=int(aTag.y*255.+.5),job=int(aWho.x+.5),mat=int(aNrm.w*127.+.5); float w=sin(aLook.w)*aPose.z;
  vRest=aPos; vMat=mat; vJob=job; vCoat=aLook.xy; vLamp=aLook.z; vOpen=aPose.w; vOrb=aWho.w; vPos=vNrm=vec3(0.);
  if(((WHO[mat]>>job)&1)==0){ gl_Position=vec4(2.,2.,2.,1.); return; }
  bool beast=job>7; float hip=job==8?${HIPS.cat}:job==9?${HIPS.dog.toFixed(2)}:${HIPS.rabbit}; mat3 r2=mat3(1.);
  if(beast&&part!=5){ vec3 h=vec3(0.);
    if(part==7||part==8){ h=vec3(0.,hip,p.z>0.?.13:-.13); r2=rx((part==7?w:-w)*.55); }
    else if(part==9){ h=vec3(0.,hip+.1,-.16); float s=sin(aWho.y),c=cos(aWho.y); r2=mat3(c,s,0,-s,c,0,0,0,1); }
    else if(part==10){ h=vec3(0.,hip+.1,.12); r2=rx(aWho.z); }
    p=r2*(p-h)+h; n=r2*n;
    /* Sitting: the front stays up, the back goes down. */
    if(part!=7&&part!=8||p.z<0.){ float q=aMood.z*(part==7||part==8?1.:sat(.6-p.z*2.)); p.y-=q*hip*.62; p.y=max(p.y,0.); } }
  else if(part==1){ vec3 h=vec3(0.,.42,0.); mat3 r=rx(w*.7); p=r*(p-h)+h; n=r*n; } else if(part==2){ vec3 h=vec3(0.,.42,0.); mat3 r=rx(-w*.7); p=r*(p-h)+h; n=r*n; }
  else if(part==3){ vec3 h=vec3(0.,.74,0.); mat3 r=rx(mix(-w*.6,-2.75,aMood.x)); p=r*(p-h)+h; n=r*n; } else if(part==4){ vec3 h=vec3(0.,.74,0.); mat3 r=rx(mix(mix(w*.6,-2.5,sat(aPose.w*2.+aLook.z*.35)),-2.75,aMood.y)); p=r*(p-h)+h; n=r*n; }
  else if(part==5){ float u=sat(aPose.w); vec3 h=vec3(.13,1.12,.06); vec3 e=p-h; e.xz*=.06+1.34*u; e.y*=mix(1.5,1.15,u); e*=u>0.?1.:0.; p=h+e; n.y=mix(.1,n.y,u); if(beast) p-=vec3(.13,.95-hip*1.6,.06); }
  else if(part==6) p=mix(vec3(.13,.62,.1),p,aLook.z);
  if(!beast){ if(part!=1&&part!=2){ vec3 h=vec3(0.,.36,0.); mat3 r=rx(aMood.w); p=r*(p-h)+h; n=r*n; } p.y*=1.-.34*aMood.z; }
  p.y+=abs(cos(aLook.w))*aPose.z*.03; float s=sin(aPose.x),c=cos(aPose.x); mat3 Y=mat3(c,0,-s,0,1,0,s,0,c); float a=sin(aPose.y),b=cos(aPose.y); mat3 Z=mat3(b,a,0,-a,b,0,0,0,1);
  vNrm=Z*(Y*n); vPos=aAt.xyz+Z*(Y*p)*aAt.w; gl_Position=uVP*vec4(vPos,1.); }`;
export const FOLK_FS = `${HEAD}${SKY}${SHADOW}${LIT}
in vec3 vPos,vNrm,vRest; flat in int vMat; flat in int vJob; flat in vec2 vCoat; in float vLamp; flat in float vOpen; flat in float vOrb; uniform vec4 uMatA[${MAX_MATS}],uMatB[${MAX_MATS}]; uniform float uLit; out vec4 oCol;
/* Umbrella silk, lit from inside like a lantern while it carries someone. */
vec3 silk(float h){ return h<.2?vec3(1.,.42,.12):h<.4?vec3(.10,.75,.80):h<.6?vec3(1.,.72,.20):h<.8?vec3(.95,.25,.42):vec3(.55,.36,1.); }
/* Coats by tone \`h\`, in one, two or three colours. */
vec3 fur(int job,float h){ vec3 p=vRest; float patchy=step(.18,sin(p.z*19.+h*40.)*sin(p.x*21.+p.y*15.+h*17.)),stripe=smoothstep(.1,.5,sin(p.z*62.+p.y*18.)); vec3 pale=vec3(.62,.56,.47);
  if(job==8) return h<.34?mix(vec3(.58,.25,.06),vec3(.30,.10,.02),stripe):h<.52?vec3(.035,.033,.04):h<.74?mix(vec3(.26,.25,.24),vec3(.09,.085,.085),stripe):mix(pale,mix(vec3(.50,.20,.05),vec3(.05,.04,.04),step(0.,p.z)),patchy);
  if(job==9) return h<.36?vec3(.52,.30,.10):h<.58?vec3(.17,.075,.03):h<.8?mix(pale,vec3(.22,.10,.04),patchy):mix(pale,vec3(.10,.10,.11),step(.33,p.y));
  return h<.45?vec3(.70,.66,.60):h<.75?vec3(.32,.20,.11):mix(vec3(.24,.23,.23),pale,patchy); }
vec3 dye(float h){ return h<.2?vec3(.42,.10,.07):h<.4?vec3(.10,.17,.24):h<.55?vec3(.46,.30,.10):h<.7?vec3(.12,.22,.15):h<.85?vec3(.36,.33,.28):vec3(.24,.10,.20); }
void main(){ vec3 N=normalize(vNrm),V=normalize(uEye-vPos); if(!gl_FrontFacing) N=-N; vec4 A=uMatA[vMat],B=uMatB[vMat]; vec3 alb=A.rgb,emi=vec3(0.); float trans=.2; int ty=int(B.y+.5);
  if(vMat==${stuff("coat")}) alb=vJob==1?vec3(.30,.25,.19):vJob==3?vec3(.05,.10,.24):vJob==4?vec3(.05,.035,.14):vJob==6?silk(vCoat.y)*.45:dye(vCoat.x)*.62;
  else if(vMat==${stuff("trousers")}||vMat==${stuff("hat")}) alb=dye(vCoat.y)*.55;
  else if(vMat>=${stuff("cat")}&&vMat<=${stuff("rabbit")}) alb=fur(vJob,vCoat.y);
  else if(vMat==${stuff("catCollar")}||vMat==${stuff("dogCollar")}) alb=silk(vCoat.x)*.5;
  else if(vMat==${stuff("balloon")}){ alb=silk(vCoat.x)*.6; trans=1.2; emi=alb*.12; }
  else if(vMat==${stuff("orb")}) emi=A.rgb*(1.2+5.*vOrb);
  else if(vMat==${stuff("paper")}){ alb=silk(vCoat.x)*.55; float rib=abs(sin(atan(vRest.z-.06,vRest.x-.13)*4.)); alb*=.55+.45*smoothstep(0.,.2,rib); trans=1.8; emi=alb*vOpen*1.3; } else if(ty==9) emi=A.rgb*B.z*(.15+vLamp);
  float sh=shadow(vPos,N,gl_FragCoord.xy,.0013); vec3 col=shade(vPos,N,V,alb,.75,0.,.9,N,sh,trans,glowAt(vPos+N*.2))+emi; oCol=vec4(enc(max(col,0.)),1.); }`;
export const FOLK_SHADOW_FS = `${HEAD}
void main(){}`;

/** Sand behind the city, seen through an inner pane. Everything beyond \`uLevel\` along gravity is sand, in both bulbs. */
export const SAND_VS = `${HEAD}
uniform mat4 uVP; uniform float uZ; out vec3 vPos; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vPos=vec3(p.x*4.2,p.y*4.55,uZ); gl_Position=uVP*vec4(vPos,1.); }`;
export const SAND_FS = `${HEAD}${WAIST}${SKY}${SHADOW}${LIT}
in vec3 vPos; uniform vec4 uLevel; /* low bulb, high bulb, flow 0..1, slope */ uniform vec2 uG; uniform sampler3D uNoise; out vec4 oCol;
void main(){
  vec2 w=waist(vPos.y); float reach=w.x*sqrt(max(0.,1.-(vPos.z*vPos.z)/(w.y*w.y)))-.01; if(abs(vPos.x)>reach) discard;
  bool high=vPos.y>0.; float along=dot(vPos.xy,uG),lv=high?uLevel.y:uLevel.x,down=high?uG.y:-uG.y; float side=dot(vPos.xy,vec2(uG.y,-uG.x));
  /* The bulb being emptied has a funnel in its surface, the one being filled a heap. */
  float funnel=down<0.?1.:-1.,tip=min(uLevel.w*.42,funnel<0.?max(0.,4.5-lv)*.8:1.); lv+=funnel*(tip*(abs(side)<1.8?(1.-abs(side)/1.8)*(1.-abs(side)/1.8):0.)-abs(side)*.05*min(1.,tip*8.));
  float d=along-lv+(texture(uNoise,vPos*.4).w-.5)*.10; vec2 st=vec2(side,along); float stream=0.;
  float neck=abs(vPos.y); if(d<0.){ if(uLevel.z<=0.||abs(side)>.055+.012*sin(uTime*9.+along*4.)+.03*texture(uNoise,vec3(along*.7-uTime*1.6,side*2.,.5)).w+neck*.006||(along<-.05&&funnel>0.&&high)||(along<0.&&!high&&funnel>0.)) discard; stream=1.; }
  float run=uTime*(stream>0.?3.2:.25*uLevel.z*exp(-abs(side)*1.4)*(funnel>0.?1.:.3)); vec3 q=vec3(st.x,st.y-run,.3);
  float a=texture(uNoise,q*vec3(1.3,.42,1.)).w,b=texture(uNoise,q*vec3(6.,2.2,1.)).w,g=h21(floor(vec2(st.x,st.y-run)*150.)); vec3 hgrad=texture(uNoise,q*vec3(2.6,1.1,1.)).xyz*2.-1.;
  float lay=.5+.5*sin((along*7.+a*5.)*1.6); vec3 alb=mix(vec3(.25,.12,.035),vec3(.60,.34,.115),a*.55+lay*.3+b*.15)*(.80+.40*g); vec3 N=normalize(vec3(hgrad.xy*.35,1.)),V=normalize(uEye-vPos);
  float sh=shadow(vPos,vec3(0,0,1),gl_FragCoord.xy,.003),rim=exp(-max(d,0.)*9.); vec3 col=shade(vPos,N,V,alb,.8,0.,.75+.25*rim,N,sh,1.1,glowAt(vPos)*.8);
  float edge=smoothstep(.0,.55,reach-abs(vPos.x)); col*=mix(.55,1.,edge); col+=alb*rim*(uKeyCol*.10+uAmbUp*.35);
  float glint=step(.996,h21(floor(vPos.xy*170.)+floor(run*3.)))*pow(sat(dot(reflect(-V,normalize(vec3(h21(floor(vPos.xy*170.))-.5,h21(floor(vPos.xy*170.)+9.)-.5,.9))),uKey)),6.); col+=vec3(1.,.8,.5)*glint*uKeyCol*.9;
  if(stream>0.) col*=1.15; oCol=vec4(enc(max(col,0.)),1.); }`;

/** Loose grains falling through the neck: thousands of sparks whose whole life is a function of time. */
export const GRAIN_VS = `${HEAD}${WAIST}
uniform mat4 uVP; uniform vec2 uView,uG; uniform float uTime,uFlow,uDrop,uSpread; out vec2 q; out float vA; out float vH;
void main(){ float id=float(gl_InstanceID),h=h11(id*.731),k=h11(id*1.37+3.),sp=.75+.5*h11(id*2.1); float t=fract(uTime*sp*.62+h); float fall=t*t*uDrop; vec3 p=vec3((k-.5)*(.13+uSpread*t*t*h*.9),0.,-.62-.35*h11(id*3.3)); vec2 g=uG; vec2 s=vec2(g.y,-g.x); vec2 b=g*(fall-.12)+s*p.x; vec4 c=uVP*vec4(b,p.z,1.);
  q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; float r=(.004+.007*h11(id*5.7)); c.xy+=(g*q.y*r*(1.+t*7.)+s*q.x*r)*vec2(uView.y/uView.x,1.)*2.6*c.w*.045*2.; gl_Position=c; vA=uFlow*smoothstep(1.,.9,t)*step(h11(id*9.1),uFlow); vH=k; }`;
export const GRAIN_FS = `${HEAD}
in vec2 q; in float vA,vH; uniform vec3 uKeyCol,uAmbUp; uniform sampler2D uDepth; out vec4 o; void main(){ if(gl_FragCoord.z>texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r) discard; float a=exp(-dot(q,q)*2.6)*vA; a*=.55; o=vec4(mix(vec3(.72,.42,.14),vec3(.95,.70,.36),vH)*(uKeyCol*.12+uAmbUp*.6+.04)*a,a); }`;

/** Mist inside the glass, lit by the sun and by the windows, at half resolution. */
export const FOG_FS = `${HEAD}${WAIST}
uniform sampler2DShadow uShadow; uniform mat4 uShadowVP,uInvVP; uniform sampler2D uDepth,uGlow; uniform sampler3D uNoise; uniform vec3 uEye,uKey,uKeyCol,uAmbUp; uniform float uTime,uMist; uniform int uSteps;
in vec2 uv; out vec4 o;
void main(){ float z=texture(uDepth,uv).r; vec4 h=uInvVP*vec4(uv*2.-1.,z*2.-1.,1.); vec3 end=h.xyz/h.w,d=end-uEye; float L=length(d); d/=L; float n=(2.3-uEye.z)/d.z,f=min(L,(-2.3-uEye.z)/d.z); if(f<=n){ o=vec4(0,0,0,1); return; }
  float st=(f-n)/float(uSteps),t=n+st*ign(gl_FragCoord.xy),T=1.,mu=dot(d,uKey),ph=.11+.5*pow(sat(mu*.5+.5),7.); vec3 acc=vec3(0.);
  for(int i=0;i<uSteps;i++){ vec3 p=uEye+d*t; vec2 w=waist(p.y); float in_=1.-(p.x*p.x)/(w.x*w.x)-(p.z*p.z)/(w.y*w.y); if(in_>0.&&abs(p.y)<4.5){ float den=uMist*smoothstep(0.,.35,in_)*(.55+.9*texture(uNoise,p*.13+vec3(uTime*.008,0.,uTime*.005)).w);
      vec4 s=uShadowVP*vec4(p,1.); vec3 c=s.xyz*.5+.5; float sh=texture(uShadow,vec3(c.xy,c.z-.001)); vec3 g=texture(uGlow,vec2(p.x/11.+.5,p.y/11.+.5)).rgb*exp(-abs(p.z)*1.2);
      float a=1.-exp(-den*st); acc+=T*a*(uKeyCol*ph*sh+uAmbUp*.16+g*.42); T*=1.-a; } t+=st; }
  o=vec4(acc,T); }`;

/** Screen-space occlusion from depth alone, at half resolution. */
export const SSAO_FS = `${HEAD}
uniform sampler2D uDepth; uniform mat4 uInvVP,uVP; uniform vec2 uTexel; uniform vec3 uEye; in vec2 uv; out vec4 o;
vec3 at(vec2 q){ vec4 h=uInvVP*vec4(q*2.-1.,texture(uDepth,q).r*2.-1.,1.); return h.xyz/h.w; }
void main(){ vec3 p=at(uv); if(p.z<-3.){ o=vec4(1.); return; } vec3 a=at(uv+vec2(uTexel.x,0.))-p,b=p-at(uv-vec2(uTexel.x,0.)),c=at(uv+vec2(0.,uTexel.y))-p,e=p-at(uv-vec2(0.,uTexel.y));
  vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e)); float r=ign(gl_FragCoord.xy)*6.283,s=0.;
  for(int i=0;i<12;i++){ float f=(float(i)+.6)/12.,k=float(i)*2.39996+r; vec3 v=vec3(cos(k)*sqrt(f),sin(k)*sqrt(f),(h11(float(i)+r)-.5)); v=v*sign(dot(v,n))*(.04+.26*f*f)+n*.012; vec4 q=uVP*vec4(p+v,1.); vec2 t=q.xy/q.w*.5+.5; vec3 x=at(t)-uEye; float dz=length(p+v-uEye)-length(x); s+=smoothstep(.0,.02,dz)*smoothstep(.55,.15,dz); }
  o=vec4(1.-s/12.); }`;
/** Lays occlusion and mist over the resolved scene. */
export const MERGE_FS = `${HEAD}
uniform sampler2D uScene,uFog,uAoTex,uDepth; uniform vec2 uTexel,uFine; uniform float uNear,uFar; in vec2 uv; layout(location=0) out vec4 o; layout(location=1) out vec4 o2;
float far(vec2 q){ float z=texture(uDepth,q).r*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
void main(){ vec4 f=texture(uFog,uv)*2.; float me=far(uv),a=texture(uAoTex,uv).r*.02,n=.02;
  for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; f+=texture(uFog,uv+d*uTexel); /* shade only spreads between points at the same depth, or outlines would smear */ vec2 q=uv+d*uFine*.75; float w=1./(1.+60.*abs(far(q)-me)); a+=texture(uAoTex,q).r*w; n+=w; } f/=6.; a/=n;
  vec3 c=dec(texelFetch(uScene,ivec2(gl_FragCoord.xy),0).rgb); o=o2=vec4(grit(c*mix(vec3(.08,.055,.05),vec3(1.),sat(a*1.25-.12))*f.a+f.rgb,gl_FragCoord.yx+37.),1.); }`;

/** The glass itself, bending what is behind it and mirroring the sky. Cracks spread from three wounds. */
export const GLASS_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; uniform mat4 uVP; out vec3 vPos,vNrm; void main(){ vPos=aPos; vNrm=aNrm; gl_Position=uVP*vec4(aPos,1.); }`;
export const GLASS_FS = `${HEAD}${SKY}
in vec3 vPos,vNrm; uniform sampler2D uScene,uDepth; uniform sampler3D uNoise,uCrack; uniform vec3 uEye,uKey,uKeyCol,uAmbUp; uniform vec2 uRes; uniform vec4 uWounds[3]; uniform float uTime; out vec4 o;
void main(){ vec3 N=normalize(vNrm),V=normalize(uEye-vPos); float nv=dot(N,V); if(nv<0.||gl_FragCoord.z>texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r) discard;
  float wave=(texture(uNoise,vPos*.11).w-.5)*.5; vec3 M=normalize(N+(texture(uNoise,vPos*.14).xyz*2.-1.)*.035); vec3 scar=vec3(0.); float line=0.;
  /* Each wound splits the glass into wedges: jagged rays, a few broken rings between them, and every splinter tilted its own way. */
  for(int i=0;i<3;i++){ vec4 w=uWounds[i]; vec2 e=(vPos-w.xyz).xy; float r=length(e),grow=w.w*3.1; if(w.w<=0.||r>grow||vPos.z<0.) continue; float seed=float(i)*31.7;
    for(int k=0;k<2;k++){ float n=k==0?11.:27.,s=(atan(e.y,e.x)/6.28319+.5)*n+(texture(uNoise,vec3(e*.3,seed*.1+float(k)*.3)).w-.5)*(k==0?.55:.9),id=mod(floor(s),n)+seed+float(k)*57.,f=fract(s);
      float at_=.5+(h11(id*1.7)-.5)*.55,len=grow*(k==0?.42+.58*h11(id*3.1):.20+.34*h11(id*3.1)),d=abs(f-at_)*r*6.28319/n; line=max(line,smoothstep(.012,.002,d)*smoothstep(len,len*.5,r)*smoothstep(0.,.12,r)*(k==0?1.:.45));
      if(k==0){ for(int j=0;j<3;j++){ float R=(.26+.42*float(j)+.16*(h11(id*5.3+float(j))-.5))*w.w; line=max(line,smoothstep(.010,.002,abs(r*cos((f-.5)*6.28319/n)-R))*step(.5,h11(id*7.9+float(j)*3.))*.6); }
        scar+=vec3(h11(id*2.3)-.5,h11(id*4.9)-.5,0.)*smoothstep(len*.9,.1,r)*.55; } }
    line=max(line,smoothstep(.09,.0,r)*.7); }
  M=normalize(M+scar*.9); vec3 R=reflect(-V,M); /* Less mirror than real glass has face on: a true four percent would lie over the city like milk. */ float F=.008+.992*pow(1.-nv,4.6); vec3 ref=sky(normalize(uSpin*R),1.);
  /* Two tall soft lights, as in a studio: one down the left shoulder, a thin one on the right. */
  float side=N.x/max(length(N.xz),.01),spec=(exp(-pow((side+.74)*18.,2.))*.12+exp(-pow((side-.84)*30.,2.))*.10)*smoothstep(.0,.9,abs(vPos.y))*(.75+wave*1.2); vec2 uv=gl_FragCoord.xy/uRes; float bend=pow(1.-nv,2.2)*.05; vec2 off=(M.xy*bend+scar.xy*.02+wave*.0006)*vec2(uRes.y/uRes.x,1.);
  /* A shift of less than a pixel only blurs. */ off*=smoothstep(.6,1.8,length(off*uRes));
  vec3 T=vec3(texture(uScene,uv-off*.92).r,texture(uScene,uv-off).g,texture(uScene,uv-off*1.1).b);
  float thick=pow(1.-nv,3.); vec3 tint=mix(vec3(1.),vec3(.72,.86,.84),sat(thick*1.4)); vec3 c=T*tint*(1.-F*.85);
  float dust=smoothstep(.52,.9,texture(uNoise,vPos*.5).w)*.006; c+=ref*F+(uKeyCol*.10+uAmbUp)*spec+dust*(uKeyCol*.12+uAmbUp);
  /* The rim of a thick vessel: a dark line inside a bright one. */
  float rim=1.-nv; c*=1.-.55*smoothstep(.62,.86,rim)*smoothstep(1.,.9,rim); c+=(uKeyCol*.10+uAmbUp*.75+ref*.35)*smoothstep(.86,.99,rim);
  c=mix(c,c*.45+ref*.4+uKeyCol*.045+uAmbUp*.45,line*.85); o=vec4(max(c,0.),1.); }`;

/** Sparks, dust, embers and rings, placed in the city and facing the camera. */
export const SPRITE_VS = `${HEAD}
layout(location=0) in vec4 aAt; /* xyz, spin */ layout(location=1) in vec4 aCol; layout(location=2) in vec4 aEtc; /* half width, half height, kind, seed */
uniform mat4 uVP; uniform vec2 uView; uniform float uZoom; out vec2 q; out vec4 vC; flat out vec2 vE; out float vD;
void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vC=aCol; vE=aEtc.zw; vec4 c=uVP*vec4(aAt.xyz,1.); vD=c.w; vec2 p=q*aEtc.xy; float s=sin(aAt.w),k=cos(aAt.w); p=mat2(k,s,-s,k)*p; c.xy+=p*uZoom*vec2(uView.y/uView.x,1.); gl_Position=c; }`;
export const SPRITE_FS = `${HEAD}
in vec2 q; in vec4 vC; flat in vec2 vE; in float vD; uniform sampler3D uNoise; uniform sampler2D uDepth; uniform vec2 uRes; uniform float uTime,uNear,uFar; out vec4 o;
#define LINE(D,W) smoothstep(W+w*1.3,W*.4,abs(D))
/* One sign of the old script: an upright, and strokes chosen by lot. \`w\` is the width of a pixel. */
float glyph(vec2 g,float h,float w){ if(abs(g.y)>.045||abs(g.x)>.045) return 0.; float v=g.y/.045,s=LINE(g.x+.018,.0020); s=max(s,LINE(g.x-.012-v*(h>.5?.012:-.012),.0018)*step(.3,h)); s=max(s,LINE((g.y-(h-.5)*.05-g.x*.9)*.74,.0018)*step(abs(g.x),.024)); return max(s,LINE((g.y+(fract(h*7.)-.5)*.06+g.x*.7)*.82,.0018)*step(abs(g.x-.004),.022)*step(.5,fract(h*3.))); }
float seg(vec2 p,vec2 a,vec2 b){ vec2 e=b-a; return length(p-a-e*sat(dot(p-a,e)/dot(e,e))); }
/* Small pictures people think in: heart, note, alarm, tear, star, and three dots of talk. */
float icon(vec2 p,int i){
  if(i==0){ p=vec2(abs(p.x),p.y+.62)*.76; vec2 e=p-vec2(.25,.75),f=p-vec2(0.,1.),g=p-.5*max(p.x+p.y,0.); return (p.y+p.x>1.?length(e)-.3536:sqrt(min(dot(f,f),dot(g,g)))*sign(p.x-p.y))*1.3; }
  if(i==1) return min(length((p-vec2(-.22,-.45))*vec2(.85,1.1))-.24,min(seg(p,vec2(0.,-.4),vec2(0.,.6)),seg(p,vec2(0.,.6),vec2(.4,.28)))-.07);
  if(i==2) return min(seg(p,vec2(0.,.62),vec2(0.,-.08))-.13,length(p+vec2(0.,.5))-.15);
  if(i==3){ float t=sat((p.y+.25)/.95); return length(vec2(p.x,max(0.,abs(p.y+.25)*step(p.y,-.25))))-.36*(1.-t*t); }
  if(i==4){ float a=atan(p.x,p.y),m=1.2566; a=abs(mod(a+m*.5,m)-m*.5); vec2 e=length(p)*vec2(cos(a),sin(a)); return dot(e-vec2(.68,0.),vec2(.588,.809)); }
  return min(length(p+vec2(.42,0.)),min(length(p),length(p-vec2(.42,0.))))-.14; }
void main(){ int k=int(vE.x+.5); if(vC.a<.004||((k==8||k==15||k==16||k==4)&&dot(q,q)>1.)) discard; float z=texture(uDepth,gl_FragCoord.xy/uRes).r*2.-1.; float scene=2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); float soft=sat((scene-vD)*5.+.6); float a=0.,add=1.; vec3 c=vC.rgb;
  if(k==0){ float r=length(q); a=exp(-r*r*5.)*.35+exp(-r*r*60.)*2.; a*=smoothstep(1.,.8,r); }
  else if(k==1){ a=exp(-q.x*q.x*28.)*pow(1.-abs(q.y),1.5)*1.6; }
  else if(k==2){ float r=length(q),n=texture(uNoise,vec3(q*.22+vE.y,vE.y*.3+uTime*.02)).w; a=smoothstep(1.,.15,r+(n-.5)*1.1)*smoothstep(.25,.7,n); add=0.; }
  else if(k==3){ float r=length(q); a=exp(-r*3.2)*.9+exp(-abs(q.y)*40.)*pow(1.-abs(q.x),2.)*1.4+exp(-abs(q.x)*40.)*pow(1.-abs(q.y),2.)*.7; a*=smoothstep(1.,.6,r); }
  else if(k==4){ float r=length(q); a=smoothstep(.10,.0,abs(r-.9))*smoothstep(1.,.97,r)+exp(-pow((r-.86)*9.,2.))*.35; }
  else if(k==5){ vec2 e=abs(q); a=step(e.x+e.y*.6,1.)*.9; add=0.; }
  else if(k==7){ /* a splinter of glass: three to a side, clear inside, bright along its edges, flashing as it tumbles */
    vec2 A=vec2(-.95,-.9+.5*h11(vE.y*13.)),B=vec2(.9*h11(vE.y*29.)+.05,.95),C=vec2(.7,-.95+.6*h11(vE.y*47.)); vec3 s=vec3((B.x-A.x)*(q.y-A.y)-(B.y-A.y)*(q.x-A.x),(C.x-B.x)*(q.y-B.y)-(C.y-B.y)*(q.x-B.x),(A.x-C.x)*(q.y-C.y)-(A.y-C.y)*(q.x-C.x)); float in_=min(-s.x,min(-s.y,-s.z)),aa=fwidth(in_)+1e-4;
    float flash=pow(abs(sin(uTime*(1.5+4.*h11(vE.y*7.))+vE.y*90.)),18.); a=smoothstep(-aa,aa,in_)*(.10+.75*smoothstep(.16+aa,0.,in_)+flash*.9); }
  else if(k==8){ /* a spell circle that draws itself: rings, a scale, a band of signs and a star, turning against each other */
    float r=length(q),w=fwidth(length(q)),an=atan(q.y,q.x),turn=uTime*.45*(vE.y<.5?1.:-1.),sweep=smoothstep(0.,.12,vC.a*1.12-fract(an/6.2832+vE.y));
    float s=LINE(r-.968,.0022)+LINE(r-.945,.0008)*.6+LINE(r-.80,.0022)+LINE(r-.782,.0008)*.6+LINE(r-.36,.0014); float tick=(abs(fract((an+turn)*11.459)-.5))/11.459*r; s+=LINE(tick,.0010)*step(.945,r)*step(r,.968);
    float cell=(an-turn*.6)*5.0930,id=floor(cell); s+=glyph(vec2((fract(cell)-.5)*.171,r-.872),h11(mod(id,32.)+floor(vE.y*31.)*7.),w);
    /* A star polygon with as many points as the lot says. */
    float n=5.+floor(vE.y*3.99),R=.762,step_=n<5.5?2.:n<6.5?2.:3.,d=R*cos(3.14159*step_/n),st=0.; for(int i=0;i<8;i++){ if(float(i)>=n) break; float b=6.2832*float(i)/n-turn*.5; vec2 u=vec2(cos(b),sin(b)); st=max(st,LINE(dot(q,u)-d,.0014)); } s+=st*step(r,R)*.8;
    /* Drawn half as light, half as ink, so that it keeps its colour against a bright sky. */
    float halo=(exp(-abs(r-.872)*16.)*.16+exp(-r*r*5.)*.05)*vC.a*smoothstep(1.,.96,r); a=min(s,1.4)*sweep*.8+halo; add=.62; }
  else if(k==9){ float r=length(q); a=exp(-r*r*70.)*2.+(exp(-abs(q.y)*34.-abs(q.x)*3.5)+exp(-abs(q.x)*34.-abs(q.y)*3.5))*.9; a*=smoothstep(1.,.4,r)*(.6+.4*sin(uTime*11.+vE.y*50.)); }
  else if(k==10){ float t=abs(cos(uTime*(1.6+vE.y*2.)+vE.y*40.)); vec2 e=vec2(q.x/max(.22,t),q.y+.3*q.x*q.x); a=smoothstep(1.,.8,length(vec2(e.x*1.7,e.y)))*.9; c*=.7+.5*t; add=0.; }
  else if(k==11){ float r=length(q); a=exp(-r*r*26.)*2.6+exp(-r*4.)*.55; a*=smoothstep(1.,.6,r); }
  else if(k==12){ /* a pillar: a white core, light streaming along it, two strands winding round */
    float n=texture(uNoise,vec3(q.x*.5+vE.y*5.,q.y*.55-uTime*.9,.2)).w,m=texture(uNoise,vec3(q.x*1.7,q.y*1.3-uTime*2.1,vE.y)).w,x=q.x*(1.+.25*(n-.5));
    a=exp(-x*x*160.)*.75+exp(-x*x*9.)*(.03+.75*n*n*n)+exp(-x*x*4.)*smoothstep(.58,.8,m)*.28; for(int i=0;i<2;i++){ float t=q.y*7.+uTime*5.+float(i)*3.14159; a+=exp(-pow((q.x-.42*sin(t))*24.,2.))*(.3+.7*step(0.,cos(t)))*.6; } a*=smoothstep(1.,.55,abs(q.y))*smoothstep(1.,.7,abs(q.x)); }
  else if(k==13){ /* lightning between two points, never twice the same */
    float t=floor(uTime*17.+vE.y*9.),n=(texture(uNoise,vec3(q.y*.33+vE.y*7.,t*.137,.3)).w-.5)*2.6+(texture(uNoise,vec3(q.y*1.4+vE.y*3.,t*.211,.7)).w-.5)*.9; n*=1.-q.y*q.y; float d=abs(q.x-n);
    a=(exp(-d*55.)*2.6+exp(-d*8.)*.4)*(.65+.35*h11(t+vE.y*31.))*smoothstep(1.,.8,abs(q.x)); }
  else if(k==14){ int i=int(vE.y*6.); float d=icon(q*1.18,i),w=fwidth(q.x)*1.3; a=smoothstep(.15+w,.15,d)*.92; c=mix(vec3(.05,.025,.03),c,smoothstep(w,-w,d)); add=0.; }
  else if(k==15){ /* a wave of force: a torn ring with threads streaming outward behind it */
    float r=length(q); vec2 e=q/max(r,1e-4); float n=texture(uNoise,vec3(e*.55+vE.y*9.,r*.35-uTime*.25)).w,m=texture(uNoise,vec3(e*2.3+vE.y*3.,r*.12)).w,d=r-.80-(n-.5)*.22; a=exp(-d*d*2600.)*(.15+1.7*n*n)+exp(-d*d*90.)*.09+smoothstep(.60,.88,m)*smoothstep(.25,.78,r)*smoothstep(.86,.76,r)*.34; a*=smoothstep(1.,.92,r); }
  else if(k==16){ /* rays, two sheaves turning against each other */
    float r=length(q); vec2 e=q/max(r,1e-4); float s=uTime*.12,n=texture(uNoise,vec3(mat2(cos(s),sin(s),-sin(s),cos(s))*e*.9,vE.y)).w,m=texture(uNoise,vec3(mat2(cos(s),-sin(s),sin(s),cos(s))*e*2.1,vE.y+.4)).w; a=smoothstep(.42,.84,n*.62+m*.42)*exp(-r*2.1)*smoothstep(.02,.16,r)*.95+exp(-r*r*26.)*.35; a*=smoothstep(1.,.55,r); }
  else if(k==17){ /* darkness with an eye in it, so that the spell inside is all there is to look at */ float r=length(q); a=mix(.5,1.,smoothstep(.035,.13,r))*smoothstep(1.,.85,max(abs(q.x),abs(q.y))); add=0.; }
  else if(k==18){ float w=fwidth(q.x)*.05; a=glyph(q*.05,h11(vE.y*97.),w)*1.5+exp(-dot(q,q)*3.5)*.22; a*=smoothstep(1.,.7,length(q)); }
  else { float r=length(q); a=smoothstep(1.,.0,r); a*=a; }
  a*=vC.a*soft; o=vec4(c*a,a*(1.-add)); }`;

/** The far wall: only what it mirrors at its edges, added to the scene. */
export const GLASS_BACK_FS = `${HEAD}${SKY}
in vec3 vPos,vNrm; uniform vec3 uEye; out vec4 o; void main(){ vec3 N=-normalize(vNrm),V=normalize(uEye-vPos); float nv=dot(N,V); if(nv<0.) discard; o=vec4(enc(sky(normalize(uSpin*reflect(-V,N)),2.5)*pow(1.-nv,4.6)*.35),1.); }`;
export const DOWN_FS = `${HEAD}
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uFirst; in vec2 uv; out vec4 o;
vec3 s(vec2 d){ return min(texture(uTex,uv+d*uTexel).rgb,vec3(80.)); }
void main(){ vec3 a=s(vec2(0.)),b=s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)),c=s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)),d=s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2));
  vec3 r=a*.125+b*.125+c*.0625+d*.03125; if(uFirst>.5){ float l=max(r.r,max(r.g,r.b)); r*=.03+.97*smoothstep(1.,3.2,l); } o=vec4(max(r,0.),1.); }`;
export const UP_FS = `${HEAD}
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uGain; in vec2 uv; out vec4 o;
void main(){ vec3 c=texture(uTex,uv).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; c+=texture(uTex,uv+d*uTexel).rgb; vec2 e=i<2?vec2(d.x,0.):vec2(0.,d.x); c+=2.*texture(uTex,uv+e*uTexel).rgb; } o=vec4(c/16.*uGain,1.); }`;

/** Lens blur: a disc of samples whose size follows how far each point is from the plane in focus. */
export const BOKEH_FS = `${HEAD}
uniform sampler2D uTex,uDepth; uniform vec2 uTexel; uniform float uFocus,uAperture,uNear,uFar; in vec2 uv; out vec4 o;
float coc(vec2 q){ float z=texture(uDepth,q).r*2.-1.,d=2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); return clamp((d-uFocus)/d*uAperture,-1.,1.); }
void main(){ float me=abs(coc(uv)); vec3 c=texture(uTex,uv).rgb; float w=1.;
  for(int i=1;i<=18;i++){ float r=sqrt(float(i)/18.),t=float(i)*2.39996; vec2 q=uv+vec2(cos(t),sin(t))*r*uTexel*13.; float k=abs(coc(q)); float in_=smoothstep(r-.12,r+.02,max(k,min(me,k+.25))); vec3 s=min(texture(uTex,q).rgb,vec3(30.)); float b=1.+max(0.,dot(s,vec3(.33))-1.2)*.5; c+=s*in_*b; w+=in_*b; }
  o=vec4(c/w,1.); }`;

/** Lays the blur over whatever is out of focus. Depth is read at full resolution, so what stands in focus keeps a clean outline. */
export const FOCUS_FS = `${HEAD}
uniform sampler2D uSoft,uDepth; uniform float uFocus,uAperture,uNear,uFar; in vec2 uv; out vec4 o;
void main(){ float z=texture(uDepth,uv).r*2.-1.,d=2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)),k=smoothstep(.05,.3,abs(d-uFocus)/d*uAperture); if(k<=0.) discard; o=vec4(texture(uSoft,uv).rgb,k); }`;

/** Sharpening, bloom, tone, grade, grain. */
export const FINAL_FS = `${HEAD}
uniform sampler2D uTex,uBloom; uniform vec2 uRes; uniform float uTime,uHit,uFade,uGain,uChill,uSharp;
/* Brings out fine detail without ever leaving the range of the neighbours, so edges grow no halos. */
vec3 T(vec2 q){ return enc(texture(uTex,q).rgb); }
vec3 crisp(vec2 q){ vec2 t=1./uRes; vec3 n=T(q-vec2(0.,t.y)),s=T(q+vec2(0.,t.y)),w=T(q-vec2(t.x,0.)),e=T(q+vec2(t.x,0.)),x=T(q),lo=min(x,min(min(n,s),min(e,w))),hi=max(x,max(max(n,s),max(e,w))),room=(hi-lo)*.1; return dec(clamp(x+(x-(n+s+e+w)*.25)*uSharp,max(lo-room,0.),hi+room)); }
uniform vec3 uTintHi,uTintLo; uniform vec4 uShock[3]; in vec2 uv; out vec4 o;
vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
void main(){ vec2 p=uv,asp=vec2(uRes.x/uRes.y,1.);
  for(int i=0;i<3;i++){ vec4 s=uShock[i]; if(s.w<=0.) continue; vec2 d=(p-s.xy)*asp; float r=length(d),w=exp(-pow((r-s.z)*18.,2.))*s.w; p-=normalize(d+1e-5)/asp*w*.03; }
  vec2 c=p-.5; float ca=.004*uHit*dot(c,c)*4.; vec3 col=crisp(p); if(uHit>.01) col=vec3(texture(uTex,p-c*ca).r,col.g,texture(uTex,p+c*ca).b);
  col+=texture(uBloom,p).rgb*.34; col*=1.-dot(c,c)*.8; col=aces(col*uGain); col=mix(col,col*col*(3.-2.*col),.42); float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l),col,mix(1.,.35,uChill)); col*=mix(uTintLo,uTintHi,smoothstep(0.,.75,l));
  col=pow(max(col,0.),vec3(1./2.2)); col+=(ign(gl_FragCoord.xy+fract(uTime*7.)*97.)-.5)*.022*(1.-l*.6); o=vec4(col*uFade,1.); }`;
