float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a<.001?-min(r.x,min(r.y,r.z)):a*(a-1.)/b;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float cap(vec3 p,vec3 a,vec3 b,float r){p-=a;b-=a;return length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.))-r;}
float box(vec3 p,vec3 b,float r){p=abs(p)-b+r;return length(max(p,0.))+min(max(p.x,max(p.y,p.z)),0.)-r;}
float cylx(vec3 p,float r,float h,float e){vec2 d=vec2(length(p.yz)-r+e,abs(p.x)-h+e);return min(max(d.x,d.y),0.)+length(max(d,0.))-e;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float strand(vec3 p,float d,float f){vec3 q=p;q.y+=max(d,0.)*1.1;vec3 u=normalize(q-vec3(0,.05,-.1));float tuft=ns(u*f*.22+7.);u+=(vec3(ns(u*f*.3),ns(u*f*.3+31.),ns(u*f*.3+57.))-.5)*.05;return pow(ns(u*f),1.4)*.75+.25*tuft;}
float furD(vec3 p,float d,float L,float f){return d>L?d-L*.7:d-L*strand(p,d,f);}
vec3 toHead(vec3 p){p.y+=.75;p.xy=rot(TILT)*p.xy;p.xz=rot(TURN)*p.xz;p.y-=.75;return p;}
vec3 toCap(vec3 p){p-=vec3(0,.43,-.02);p.yz=rot(-.1)*p.yz;p.xy=rot(.07)*p.xy;p.z/=.96;return p;}
float sq(vec2 v){vec2 w=v*v;return mix(length(v),sqrt(sqrt(w.x*w.x+w.y*w.y)),.55);}
float mouth2(vec2 m){m.x=abs(m.x);float a=length(vec2(m.x,m.y+.45-clamp(m.y+.45,0.,.07)));vec2 c=m-vec2(.105,-.45);float b=c.y<0.?abs(length(c)-.105):min(length(c-vec2(.105,0)),length(c+vec2(.105,0)));return min(a,b);}
float lip(float x){float v=min(abs(x),.21)-.105;return -.45-sqrt(max(.105*.105-v*v,0.));}
const vec3 EY=vec3(.36,-.03,.73);
vec2 U(vec2 a,float d,float m){return d<a.x?vec2(d,m):a;}
vec2 paw(vec2 r,vec3 p){ // palm looks at +z
 float d=ell(p,vec3(.25,.24,.17));vec3 q=p;q.x=abs(q.x);
 d=smin(d,length(q-vec3(.085,.21,.03))-.095,.06);d=smin(d,length(q-vec3(.22,.1,.03))-.09,.06);
#ifdef FUR
 d=furD(p*3.6,d*1.,.03,38.);
#endif
 r=U(r,d,1.);
 float k=ell(p-vec3(0,-.05,.16),vec3(.12,.095,.07));k=min(k,ell(q-vec3(.08,.2,.145),vec3(.048,.05,.032)));k=min(k,ell(q-vec3(.205,.095,.13),vec3(.044,.048,.032)));
 return U(r,k,18.);}
vec2 head(vec2 r,vec3 p){
 float bd=length(p-vec3(0,.15,0))-1.75;if(bd>.3)return U(r,bd,0.);
 vec3 q=vec3(abs(p.x),p.yz);
 float h=ell(p-vec3(0,-.02,0),vec3(1.02,.9,.86));
 h=smin(h,ell(q-vec3(.5,-.36,.26),vec3(.52,.42,.47)),.2);
 vec3 t=q-vec3(.93,-.42,.16);t.xy=rot(-.4)*t.xy;h=smin(h,ell(t,vec3(.25,.13,.17)),.16);
 t=q-vec3(.8,-.62,.2);t.xy=rot(-.75)*t.xy;h=smin(h,ell(t,vec3(.21,.12,.16)),.15);
 vec3 e=q-vec3(.95,.47,.1);e.xy=rot(.25)*e.xy;float ear=ell(e,vec3(.3,.31,.16));float dent=ell(e-vec3(0,-.01,.17),vec3(.2,.21,.12));
 h=smin(h,smax(ear,-dent,.05),.06);
 float mz=ell(q-vec3(.17,-.42,.8),vec3(.27,.205,.2));mz=smin(mz,ell(p-vec3(0,-.6,.7),vec3(.22,.13,.17)),.08);
 h=smin(h,mz,.05);
 h=smin(h,ell(q-vec3(.36,.24,.72),vec3(.24,.07,.1)),.12);
#ifdef FUR
 {float L=.018+.085*smoothstep(-.01,.2,mz)*smoothstep(.0,.1,ell(q-EY,vec3(.225,.265,.2)))*(p.y>.3&&dent<.05?.35:1.);h=furD(p,h,L,62.);}
#endif
#if MOUTH==1
 float mo=max(ell(p-vec3(0,-.56,.98),vec3(.17,.14,.22)),(p.y-lip(p.x))*.6);h=smax(h,-mo,.025);
 r=U(r,ell(p-vec3(0,-.675,.86),vec3(.1,.06,.14)),16.);
#endif
 if(h<.08&&p.z>.5){
#if MOUTH==3
  float m2=min(length(vec2(p.x-clamp(p.x,-.1,.1),p.y+.53)),length(vec2(p.x,p.y+.43-clamp(p.y+.43,0.,.06))));
#elif MOUTH==2
  vec2 c=p.xy-vec2(0,-.6);float m2=c.y>0.?abs(length(c)-.1):9.;m2=min(m2,length(vec2(p.x,p.y+.43-clamp(p.y+.43,0.,.06))));
#else
  float m2=mouth2(p.xy);
#endif
  h+=.03*smoothstep(.028,.004,m2);}
 r=U(r,h,1.);
 // eyes
 for(int i=0;i<2;i++){float s=i==0?-1.:1.;float lid=i==0?LIDL:LIDR;vec3 o=p-EY*vec3(s,1,1);
  if(lid<.99){float ey=ell(o,vec3(.225,.265,.2));r=U(r,ey,4.);
   float l=ell(o-vec3(0,0,-.005),vec3(.25,.29,.222));vec3 c=o;c.xy=rot(s*SLANT)*c.xy;float pl=mix(.3,-.28,lid);l=smax(l,pl-c.y,.02);r=U(r,l,1.);}
  else{vec2 c=o.xy-vec2(0,-.12);float w=.17;float a=abs(length(vec2(c.x,c.y))-w);if(c.y<0.)a=min(length(c-vec2(w,0)),length(c+vec2(w,0)));
   float surf=abs(h)-.012;r=U(r,max(length(vec2(a,max(h,0.)))-.024,h-.02),20.);}
 }
 r=U(r,ell(p-vec3(0,-.3,.985),vec3(.115,.075,.075))-.005,5.);
#ifdef DROP
 vec3 dr=p-vec3(.78,.1,.72);float dy=clamp((dr.y+.12)/.3,0.,1.);r=U(r,(length(vec2(length(dr.xz),dr.y-clamp(dr.y,-.02,.16)))-mix(.1,.012,smoothstep(.25,1.,dy)))*.7,26.);
#endif
 // do'ppi
 vec3 c=toCap(p);float rr=sq(c.xz);float ang=atan(c.x,c.z);
 float k=pow(pow(max(rr,0.)/.9,2.6)+pow(max(c.y,0.)/.84,2.6),1./2.6);float cr=(k-1.)*.6;cr=smax(cr,-c.y,.03);
 float sd=min(abs(abs(c.x)-abs(c.z)),1.)*.707;cr-=.022*smoothstep(.05,0.,sd)*smoothstep(.1,.3,c.y);
 if(cr<.05){float v=atan(c.y,rr*.8)/1.45;float g=texture(T0,vec2(fract(ang/1.5708+.5),v)).r;cr-=.012*g*step(.22,c.y);}
 r=U(r,cr*.85,6.);
 vec2 b=vec2(rr-.9,c.y-.1);b=abs(b)-vec2(.03,.12);float hm=length(max(b,0.))+min(max(b.x,b.y),0.)-.02;
 if(hm<.04){hm-=.012*texture(T1,vec2(ang/6.2832*30.,(c.y+.02)/.24)).r;}
 r=U(r,hm*.85,7.);
 // headset
 vec3 a=p-vec3(0,.02,-.2);float R=1.17;float bnd=length(vec2(length(a.xy*vec2(1.,.97))-R,a.z))-.0;bnd=length(max(abs(vec2(length(a.xy*vec2(1.,.98))-R,a.z))-vec2(.012,.075),0.))-.035;if(a.y<0.)bnd=max(bnd,-a.y-.1);
 r=U(r,bnd,8.);
 vec3 u=q-vec3(1.12,-.13,-.06);u.xy=rot(.06)*u.xy;
 r=U(r,cylx(u+vec3(.05,0,0),.33,.1,.08),9.);r=U(r,cylx(u-vec3(.1,0,0),.3,.09,.06),8.);
 float ring=length(vec2(length(u.yz)-.19,u.x-.19))-.024;r=U(r,ring,10.);r=U(r,cylx(u-vec3(.17,0,0),.12,.04,.03),12.);
 vec3 m=p;m.x=-m.x;m=p*vec3(1,1,1);vec3 A=vec3(-1.2,-.32,.05),B=vec3(-1.02,-.74,.62),C=vec3(-.42,-.7,1.1);
 float mb=min(cap(m,A,mix(A,B,.55)+vec3(-.06,-.02,.02),.03),cap(m,mix(A,B,.55)+vec3(-.06,-.02,.02),B,.03));mb=smin(mb,cap(m,B,C,.03),.05);r=U(r,mb,8.);
 r=U(r,cap(m,C,C+vec3(.1,.012,.03),.075),19.);
 return r;}
vec2 bodyD(vec2 r,vec3 p){
 vec3 q=vec3(abs(p.x),p.yz);
#ifdef FULL
 float t=ell(p-vec3(0,-1.6,-.05),vec3(.66,.8,.5));
 t=smax(t,-(p.y+2.12),.08);
#else
 float t=ell(p-vec3(0,-1.78,-.05),vec3(.98,.86,.62));
 t=smax(t,-(p.y+2.02),.14);
#endif
 r=U(r,t,11.);
 float W=.0;
#ifdef FULL
 float vx=.47;
#else
 float vx=.6;
#endif
 float v=t-.045;v=smax(v,q.x-vx-.1*(p.y+1.6),.05);v=smax(v,p.y+1.12-.32*q.x,.05);
 v=smax(v,-(abs(p.x)-.012-.0)*1.+ -8.*step(p.z,0.),.02);
 r=U(r,v,12.);
#ifdef FULL
 vec3 po=q-vec3(.24,-1.86,.47);float px=.15,py=.13;
#else
 vec3 po=q-vec3(.32,-1.72,.6);float px=.19,py=.16;
#endif
 po.yz=rot(PT)*po.yz;po.xz=rot(-.3)*po.xz;float pk=box(po,vec3(px,py,.07),.035);r=U(r,pk,13.);
 r=U(r,box(po-vec3(0,py*.55,.03),vec3(px+.012,py*.42,.062),.03),12.);r=U(r,length(po-vec3(0,py*.35,.1))-.024,17.);
 vec3 n=p-vec3(0,-1.0,.05);n.yz=rot(.25)*n.yz;r=U(r,length(vec2(length(n.xz*vec2(1,1.1))-.47,n.y))-.075,21.);r=U(r,cap(p,vec3(0,-1.4,0),vec3(0,-.7,0),.4),1.);
 // arms
#ifdef FULL
 vec3 s0=vec3(.5,-1.32,0);
#else
 vec3 s0=vec3(.72,-1.4,0);
#endif
 float ar;
#ifdef WAVE
 vec3 wL=vec3(-s0.x-.42,-1.62,.12),wP=vec3(-s0.x-.72,-1.12,.3);
 ar=cap(p,vec3(-s0.x,s0.yz),wL,.2);ar=smin(ar,cap(p,wL,wP,.2),.12);r=U(r,ar,22.);
 r=U(r,cap(p,wP-vec3(-.02,.06,.01),wP+vec3(-.012,.03,.01),.215),21.);
 vec3 pp=p-wP-vec3(-.09,.3,.05);pp.xy=rot(-.25)*pp.xy;r=paw(r,pp);
#else
 #ifdef FULL
 ar=cap(p,vec3(-s0.x,s0.yz),vec3(-.78,-1.8,.22),.19);r=U(r,ar,22.);r=paw(r,(p-vec3(-.82,-2.02,.3))*vec3(1,-1,1));
 #endif
#endif
#ifdef FULL
 vec3 e1=vec3(.86,-1.68,.12),e2=vec3(.62,-1.95,.5);
 ar=cap(p,s0,e1,.19);ar=smin(ar,cap(p,e1,e2,.18),.1);r=U(r,ar,22.);
 vec3 pr=p-vec3(.5,-2.0,.62);r=U(r,ell(pr,vec3(.2,.19,.18)),1.);
 // legs
 float lg=cap(q,vec3(.27,-2.1,-.02),vec3(.31,-2.5,0),.25);r=U(r,smax(lg,-(p.y+2.55),.06),23.);
 float ft=ell(q-vec3(.33,-2.72,.16),vec3(.27,.2,.38));ft=smax(ft,-(p.y+2.86),.05);
 for(int i=0;i<3;i++)ft=smin(ft,length(q-vec3(.33+(float(i)-1.)*.14,-2.74,.44))-.1,.05);
 r=U(r,ft,1.);
 r=U(r,length(vec2(length(p.xz*vec2(1,1.25)+vec2(0,.05))-.6,p.y+2.13))-.06,24.);
 // tail
 float tl=1e3;vec3 l=vec3(-.2,-2.2,-.45);for(int i=1;i<9;i++){float f=float(i)/8.;vec3 n2=vec3(-.2+(.0-1.25)*sin(f*1.75),-2.2-.35*sin(f*3.1)+.95*f*f*f,-.5-.25*f);tl=smin(tl,cap(p,l,n2,.12+.03*f),.05);l=n2;}
 r=U(r,tl,25.);
#endif
 return r;}
vec2 map(vec3 p){vec2 r=vec2(1e3,0.);r=bodyD(r,p);return head(r,toHead(p));}
struct M{vec3 c;float ro,sp;vec3 em;};
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 stripes(float u){u=fract(u);vec3 c=vec3(.13,.27,.86);if(u>.23&&u<.41)c=vec3(1,.74,.18);else if(u>=.41&&u<.5)c=vec3(.9,.22,.22);else if(u>.62&&u<.85)c=vec3(.06,.6,.5);else if(u>=.86&&u<.91)c=vec3(.97);return lin(c);}
M mat(vec3 w,float id){M m;m.em=vec3(0);m.ro=.45;m.sp=.04;vec3 p=toHead(w);vec3 q=vec3(abs(p.x),p.yz);vec3 FURC=lin(vec3(.93,.94,.97));vec3 SP=lin(vec3(.24,.27,.37));int i=int(id+.5);
 if(i==1){m.c=FURC;
  if(p.y>-1.02){vec3 e=q-vec3(.95,.47,.1);e.xy=rot(.25)*e.xy;
   if(ell(e-vec3(0,-.01,.17),vec3(.2,.21,.12))<.035&&e.z>-.02)m.c=lin(vec3(.95,.68,.7));
   else{float mz=ell(q-vec3(.17,-.42,.8),vec3(.27,.205,.2));mz=min(mz,ell(p-vec3(0,-.6,.7),vec3(.22,.13,.17)));float wh=smoothstep(.05,.02,mz);
    float a=atan(p.x,p.z);vec4 t=texture(T2,vec2(a/6.2832+.5,(p.y+1.)/2.));m.c=mix(m.c,SP,t.r*(1.-wh));m.c=mix(m.c,vec3(.93),wh);
    if(p.z>.5){
#if MOUTH==1
     if(ell(p-vec3(0,-.56,.98),vec3(.17,.14,.22))<.012&&p.y<lip(p.x))m.c=lin(vec3(.45,.09,.12));
#endif
#if MOUTH==3
     float m2=min(length(vec2(p.x-clamp(p.x,-.1,.1),p.y+.53)),length(vec2(p.x,p.y+.43-clamp(p.y+.43,0.,.06))));
#elif MOUTH==2
     vec2 c=p.xy-vec2(0,-.6);float m2=c.y>0.?abs(length(c)-.1):9.;m2=min(m2,length(vec2(p.x,p.y+.43-clamp(p.y+.43,0.,.06))));
#else
     float m2=mouth2(p.xy);
#endif
#if MOUTH==1
     if(p.y<lip(p.x)-.012)m2=9.;
#endif
     m.c=mix(m.c,SP,smoothstep(.016,.008,m2));
     vec2 d=q.xy;float ds=min(length(d-vec2(.24,-.4)),min(length(d-vec2(.31,-.45)),length(d-vec2(.24,-.49))));m.c=mix(m.c,SP,smoothstep(.016,.01,ds));}
   }}
  m.ro=.5;
#ifdef GLOSS
  m.ro=.22;m.sp=.05;
#endif
#ifdef FUR
  m.ro=1.;m.sp=.0;{vec3 u=normalize(p-vec3(0,.05,-.1));m.c*=.9+.16*ns(u*62.);}
#endif
 }
 else if(i==4){vec3 o=p-EY*vec3(sign(p.x),1,1);vec2 e=o.xy-vec2(LOOKX,LOOKY);float d=length(e*vec2(1.05,1.));m.c=vec3(.95);
  vec3 g=mix(lin(vec3(.36,.86,.6)),lin(vec3(.06,.4,.3)),smoothstep(-.12,.13,e.y));g*=.85+.3*ns(vec3(atan(e.x,e.y)*9.,d*8.,0));m.c=mix(m.c,g,smoothstep(.163,.157,d));m.c=mix(m.c,lin(vec3(.04,.2,.17)),smoothstep(.142,.16,d)*smoothstep(.168,.162,d));m.c=mix(m.c,vec3(.004),smoothstep(.094,.088,d));
  float hl=smoothstep(.05,.044,length(e-vec2(.055,.075)))+.8*smoothstep(.026,.021,length(e-vec2(-.05,-.06)));m.em=vec3(1.1)*min(hl,1.);m.ro=.05;m.sp=.05;}
 else if(i==5){m.c=lin(vec3(.9,.4,.46));m.ro=.18;}
 else if(i==6||i==7){vec3 c=toCap(p);float rr=sq(c.xz),ang=atan(c.x,c.z),t;if(i==6){float v=atan(c.y,rr*.8)/1.45;t=texture(T0,vec2(fract(ang/1.5708+.5),v)).r*step(.22,c.y);}else{t=texture(T1,vec2(ang/6.2832*30.,(c.y+.02)/.24)).r;}
  m.c=mix(lin(vec3(.075,.08,.12)),lin(vec3(.97,.94,.87)),t);m.ro=.75;m.sp=.03;}
 else if(i==8){m.c=lin(vec3(.13,.155,.22));m.ro=.28;m.sp=.05;}
 else if(i==9){m.c=lin(vec3(.24,.28,.38));m.ro=.6;}
 else if(i==10){m.c=lin(vec3(.3,.42,1.));m.em=vec3(.12,.24,1.6);}
 else if(i==11){float a=atan(w.x,w.z+.05);m.c=stripes(a*2.1+.1);m.ro=.3;m.sp=.05;}
 else if(i==12||i==13){m.c=i==12?lin(vec3(.15,.18,.26)):lin(vec3(.25,.295,.4));m.ro=.6;if(i==12&&w.z>0.){vec2 k=(w.xy-PATCH)/.34;if(abs(k.x)<.5&&abs(k.y)<.5&&w.x>.03)m.c=mix(m.c,lin(vec3(.97,.94,.87)),texture(T3,k+.5).r);}}
 else if(i==14||i==21){m.c=lin(vec3(.96,.93,.87));m.ro=.7;}
 else if(i==16){m.c=lin(vec3(.98,.5,.5));m.ro=.25;}
 else if(i==17){m.c=lin(vec3(1,.77,.24));m.ro=.25;m.sp=.2;}
 else if(i==18){m.c=lin(vec3(.95,.66,.69));m.ro=.35;}
 else if(i==19){m.c=lin(vec3(.09,.1,.14));m.ro=.9;}
 else if(i==20){m.c=SP*.5;m.ro=.4;}
 else if(i==22){vec3 a=vec3(.5,-1.32,0);float s=sign(w.x);float k=w.x*.0+atan(w.z-.1,w.x-s*.85-0.);m.c=stripes((w.x*s*.75+w.y*.75)*1.9+.1);m.ro=.3;m.sp=.05;}
 else if(i==23){m.c=lin(vec3(.17,.2,.29));m.ro=.7;}
 else if(i==24){m.c=mix(lin(vec3(.9,.22,.22)),lin(vec3(1,.77,.24)),step(.5,fract(atan(w.x,w.z)*5.)));m.ro=.5;}
 else if(i==25){float f=fract(length(w-vec3(-.2,-2.2,-.45))*2.6);m.c=mix(FURC,SP,smoothstep(.55,.6,f)*smoothstep(.98,.92,f));m.ro=.55;}
 else if(i==26){m.c=lin(vec3(.45,.78,1.));m.ro=.06;m.sp=.12;m.em=vec3(.02,.1,.2);}
 else m.c=vec3(.5);
#ifdef CLAY
 m.ro=.85;m.sp=.025;
#endif
 return m;}
