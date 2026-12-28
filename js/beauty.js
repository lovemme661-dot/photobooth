/* ---------- 보정 엔진: 주파수 분리 피부 + 톤 + 눈·입술·치아 + 글로우. 사진과 실시간이 같은 셰이더를 쓴다 ----------
   순서: (1) 윤곽 변형 → (2) 작은 해상도에서 피부만 가장자리 보존 흐림(L2) → (3) 번짐(bloom) → (4) 합성 한 패스
   부동소수 텍스처를 쓰지 않는다 (RGBA 8비트 FBO 만) */
const BEAUTY_PRESETS = [['natural','자연스럽게'], ['glow','뽀샤시'], ['doll','또렷 인형'], ['baby','맑은 피부'], ['off','원본']];
const Beauty = (() => {
  /* level 70 일 때의 값. shape = 윤곽·눈(Retouch 막대 단위), 나머지는 0~100 */
  const SKIN_KEYS = ['smooth','spot','undereye','bright','blush','lip','teeth','eye','glow'];
  const P = {
    natural:{ skin:[55, 70, 45, 35, 18, 22, 45, 35, 18], shape:{ eyes:10, 'contour.vline':16, 'nose.alae':-9, 'mid.philtrum':-7 } },
    glow:   { skin:[82, 95, 75, 62, 42, 42, 65, 60, 62], shape:{ eyes:22, 'contour.vline':32, 'nose.alae':-18, 'mid.philtrum':-15, 'contour.jaw':10 } },
    doll:   { skin:[78, 95, 75, 52, 50, 70, 65, 100, 35], shape:{ eyes:42, 'eyes.width':10, 'contour.vline':44, 'nose.alae':-26, 'mid.philtrum':-28, 'contour.jaw':16, 'mouth.corner':10 } },
    baby:   { skin:[100, 100, 85, 55, 25, 18, 55, 35, 48], shape:{ eyes:14, 'contour.vline':16, 'nose.alae':-10, 'mid.philtrum':-8, 'contour.chin':-8 } },
    off:    { skin:[0, 0, 0, 0, 0, 0, 0, 0, 0], shape:{} },
  };
  const setting = b => { b = b || (typeof opts !== 'undefined' && opts.beauty) || { preset:'glow', level:70 }; const p = P[b.preset] || P.glow; return { p, id:P[b.preset] ? b.preset : 'glow', k:Math.max(0, Math.min(100, b.level ?? 70)) / 70 }; };
  /* 프리셋 기본값 + 사람이 막대로 더한 값 (Retouch 가 쓰는 키) */
  function merge(user, b) {
    if (Array.isArray(user)) return user.map(u => merge(u, b));
    const { p, k } = setting(b), out = {};
    const add = (key, v) => out[key] = Math.round(((out[key] || 0) + v) * 10) / 10;
    for (const [key, v] of Object.entries(p.shape)) {
      if (key === 'eyes' || key === 'eyes.width') { const n = key === 'eyes' ? 'size' : 'width'; add(`eyes.${n}.R`, v * k); add(`eyes.${n}.L`, v * k); }
      else add(key, v * k);
    }
    SKIN_KEYS.forEach((s, i) => { if (s !== 'glow' && p.skin[i]) add('skin.' + s, p.skin[i] * k); });
    for (const [key, v] of Object.entries(user || {})) if (v) add(key, v);
    return out;
  }
  /* 사람 한 명의 피부 세기 (0~1.5) */
  function amounts(user, b) {
    const { p, k } = setting(b), a = {};
    SKIN_KEYS.forEach((s, i) => a[s] = Math.max(0, Math.min(1.5, (p.skin[i] * k + ((user && user['skin.' + s]) || 0)) / 100)));
    return a;
  }

  /* ----- GLSL ----- */
  const HEAD = `precision highp float;varying vec2 v;
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
`;
  /* 피부색 판정: 밝기로 나눈 색차라 어두운 피부·누런 조명에도 같은 자리에 온다. uRef = 이 사진 얼굴의 색차, uRefY = 밝기 */
  const SKIN = `uniform vec2 uRef;uniform float uRefY,uHasFace;
float faceW(float r){return smoothstep(0.,.6,r);}
float skinness(vec3 c,float face,float excl){float y=L(c);float n=y+.15;vec2 k=vec2((c.r-y)*.713,(c.b-y)*.564)/n;
  float gen=smoothstep(.022,.055,k.x)*(1.-smoothstep(.25,.34,k.x))*smoothstep(.004,.03,-k.y)*smoothstep(.09,.2,y);
  if(uHasFace<.5)return gen*(1.-excl);
  float d=length((k-uRef)*vec2(1.,.85));
  float dark=smoothstep(.4,.68,y/uRefY);
  float inF=max(1.-smoothstep(.055,.125,d),gen*.4)*dark;
  float outF=(1.-smoothstep(.06,.135,d))*gen*smoothstep(.42,.7,y/uRefY)*.9;
  return mix(outF,inF,face)*(1.-excl);}
`;
  /* 사람별 기준 피부색(볼 두 곳·콧대)과 견주기. FACE: xy=얼굴 가운데(uv), z=얼굴 폭(uv x), w=화면비 w/h */
  const REF = `uniform vec4 uFc[6];uniform vec3 uFk[6];
void faceRef(vec2 p,out vec3 ref,out vec4 fc){float best=1e5;ref=vec3(0.);fc=vec4(0.);
  for(int i=0;i<6;i++){vec4 f=uFc[i];if(f.z<=0.)continue;float d=length((p-f.xy)*vec2(1.,1./f.w))/f.z;if(d<best){best=d;ref=uFk[i];fc=f;}}}
vec2 chroma(vec3 c){float y=L(c);return vec2((c.r-y)*.713,(c.b-y)*.564)/(y+.15);}
/* 0 = 기준 피부와 같다, 1 = 밝기나 색이 다르다. lo = 어두운 쪽 허용치 */
float offSkin(vec3 c,vec3 ref,float lo){float r=(L(c)+.02)/(L(ref)+.02);
  /* 기준보다 밝은 곳은 번들거림이라 색이 빠진다: 색이 옅어지는 방향은 봐준다 */
  vec2 k=chroma(c),kr=chroma(ref);float sat=clamp(dot(k,kr)/max(dot(kr,kr),1e-4),1.-clamp((r-1.)*4.,0.,.65),1.+.6*(1.-smoothstep(.6,.7,L(ref))));   /* 짙은 피부의 그늘은 같은 색상으로 진해진다 */
  return max(max(1.-smoothstep(lo-.09,lo+.07,r),smoothstep(1.65,2.,r)),smoothstep(.028,.058,length((k-kr*sat)*vec2(1.,.85))));}
`;
  const FS_COPY = HEAD + `uniform sampler2D uImg,uMask;uniform vec4 uCrop;uniform float uHasMask;
void main(){vec2 u=uCrop.xy+v*uCrop.zw;gl_FragColor=vec4(texture2D(uImg,u).rgb,uHasMask>.5?texture2D(uMask,u).a:1.);}`;
  const FS_DOWN = HEAD + SKIN + REF + `uniform sampler2D uImg,uM1;uniform vec2 uPx,uFar;uniform float uNoise;
/* 이마 확장·얼굴 가장자리에서 머리카락 찾기: 색이 다르거나 가는 결이 있는 점이 둘레에 얼마나 되는지 */
float strand(vec2 p,vec3 ref,vec4 fc){vec2 d=vec2(1.,fc.w)*fc.z*.011;
  vec3 c=texture2D(uImg,p).rgb,a=texture2D(uImg,p+vec2(d.x,0.)).rgb,b=texture2D(uImg,p-vec2(d.x,0.)).rgb,e=texture2D(uImg,p+vec2(0.,d.y)).rgb,f=texture2D(uImg,p-vec2(0.,d.y)).rgb;
  float y=L(c),tex=(abs(L(a)-y)+abs(L(b)-y)+abs(L(e)-y)+abs(L(f)-y))*.25/(y+.25);
  return max(offSkin((c*2.+a+b+e+f)/6.,ref,.74),smoothstep(.045+uNoise*.6,.09+uNoise*.6,tex));}
float hairW(vec2 p,float mr){float edge=1.-smoothstep(.68,.94,mr);if(edge<.01)return 0.;
  vec3 ref;vec4 fc;faceRef(p,ref,fc);if(fc.z<=0.)return 0.;
  float s=strand(p,ref,fc)*2.;for(int i=0;i<8;i++){float an=float(i)*.785398;s+=strand(p+vec2(cos(an),sin(an)*fc.w)*fc.z*(mod(float(i),2.)<.5?.045:.025),ref,fc);}
  return edge*smoothstep(.1,.42,s/10.);}
void main(){vec3 c=(texture2D(uImg,v+uPx*vec2(-1.,-1.)).rgb+texture2D(uImg,v+uPx*vec2(1.,-1.)).rgb+texture2D(uImg,v+uPx*vec2(-1.,1.)).rgb+texture2D(uImg,v+uPx).rgb)*.25;
  float yc=L(c);vec4 t=vec4(L(texture2D(uImg,v+vec2(uFar.x,0.)).rgb),L(texture2D(uImg,v-vec2(uFar.x,0.)).rgb),L(texture2D(uImg,v+vec2(0.,uFar.y)).rgb),L(texture2D(uImg,v-vec2(0.,uFar.y)).rgb))-yc;
  /* 머리카락처럼 더 밝은 결과 더 어두운 결이 함께 있으면 피부가 아니다 (점 잡티는 한쪽뿐이라 남는다) */
  float hair=min(max(max(t.x,t.y),max(t.z,t.w)),max(max(-t.x,-t.y),max(-t.z,-t.w)))/(yc+.1);
  vec3 m=texture2D(uM1,v).rgb;gl_FragColor=vec4(c,skinness(c,faceW(m.r),m.g)*(1.-smoothstep(.045+uNoise,.12+uNoise,hair)*(1.-smoothstep(.72,.95,m.r)))*(1.-hairW(v,m.r)));}`;
  /* 분리형 바이래터럴. 이웃은 '피부인 만큼만' 섞어 머리카락·눈이 번지지 않게. 기준색은 잡티(주위보다 어두움)를 주위 값으로 본다 */
  const bilateral = n => HEAD + `uniform sampler2D uImg;uniform vec2 uStep;
void main(){vec4 c=texture2D(uImg,v);
  vec4 a=texture2D(uImg,v+uStep*2.6),b=texture2D(uImg,v-uStep*2.6),d=texture2D(uImg,v+uStep.yx*2.6),e=texture2D(uImg,v-uStep.yx*2.6);
  float ws=a.a+b.a+d.a+e.a;vec3 ref=c.rgb;
  if(ws>.6){vec3 mean=(a.rgb*a.a+b.rgb*b.a+d.rgb*d.a+e.rgb*e.a)/ws;float dk=L(mean)-L(c.rgb);ref=mix(c.rgb,mean,smoothstep(.005,.04,dk)*(1.-smoothstep(.16,.3,dk))*min(ws*.5,1.));}
  vec3 sum=c.rgb*(c.a+.02);float w=c.a+.02;
  for(int i=1;i<=${n};i++){float f=float(i)/${n}.;float g=exp(-f*f*2.2);vec2 o=uStep*float(i);
    vec4 p=texture2D(uImg,v+o),q=texture2D(uImg,v-o);vec3 dp=p.rgb-ref,dq=q.rgb-ref;
    float wp=g*p.a*exp(-dot(dp,dp)*38.),wq=g*q.a*exp(-dot(dq,dq)*38.);sum+=p.rgb*wp+q.rgb*wq;w+=wp+wq;}
  gl_FragColor=vec4(sum/w,c.a);}`;
  /* 점 잡티 따로: 작은 해상도에서 '둥글고 어두운 점'(지름 얼굴폭 1~4%)만 찾는다. 고리 16곳 중 13곳 이상이 중심보다 밝고,
     마주 보는 두 곳이 함께 어두운 방향이 없어야 점. 선(콧방울·팔자·입꼬리·속눈썹·안경테)은 여기서 걸러진다 */
  const FS_SPOT = HEAD + SKIN + REF + `uniform sampler2D uImg,uM1,uM2,uM4;uniform vec2 uPx,uR;uniform float uNoise;
void main(){vec3 m=texture2D(uM1,v).rgb;float keep=(1.-smoothstep(.4,.75,m.g))*(1.-smoothstep(.1,.35,texture2D(uM2,v).r))*smoothstep(.55,.9,texture2D(uM4,v).b);
  vec3 ref;vec4 fc;faceRef(v,ref,fc);
  if(keep>.01){if(fc.z<=0.)keep=0.;else{float hard=0.,soft=0.;
    /* 둘레 두 겹이 전부 기준 피부색이고 눈·눈썹에 닿지 않을 때만 */
    for(int i=0;i<16;i++){float an=float(i)*.392699;vec2 d=vec2(cos(an),sin(an));
      vec3 p=texture2D(uImg,v+d*uR).rgb,q=texture2D(uImg,v+d*uR*1.8).rgb;hard=max(hard,max(offSkin(p,ref,.62),offSkin(q,ref,.62)));soft+=offSkin(p,ref,.76)+offSkin(q,ref,.74);
      keep*=1.-smoothstep(.15,.45,texture2D(uM1,v+d*uR*1.4).g);}
    keep*=(1.-smoothstep(.45,.9,hard))*(1.-smoothstep(.1,.22,soft/32.));}}
  if(keep<.01){gl_FragColor=vec4(0.);return;}
  vec3 c=(texture2D(uImg,v+uPx*vec2(-1.,-1.)).rgb+texture2D(uImg,v+uPx*vec2(1.,-1.)).rgb+texture2D(uImg,v+uPx*vec2(-1.,1.)).rgb+texture2D(uImg,v+uPx).rgb)*.25;
  float yc=L(c),line=10.,mean=0.,fail=0.,n=0.,lo=.03+uNoise;vec3 sum=vec3(0.);
  for(int i=0;i<8;i++){float an=float(i)*.392699;vec2 o=vec2(cos(an),sin(an))*uR;
    vec3 p=texture2D(uImg,v+o).rgb,q=texture2D(uImg,v-o).rgb;float yp=L(p),yq=L(q),dp=(yp-yc)/(yp+.06),dq=(yq-yc)/(yq+.06);
    line=min(line,(dp+dq)*.5);mean+=(dp+dq)/16.;float wp=step(lo,dp),wq=step(lo,dq);sum+=p*wp+q*wq;n+=wp+wq;fail+=2.-wp-wq;}
  sum/=max(n,1.);
  /* 마주 본 두 곳의 평균을 쓰면 한쪽으로 기운 선 가장자리·음영 기울기는 상쇄된다. 대비가 아주 큰 것(안경테)은 점이 아니다 */
  float a=smoothstep(lo,lo+.032,line)*(1.-step(4.5,fail))*smoothstep(.36,.58,line/max(mean,.001))*(1.-smoothstep(.45,.6,mean));
  gl_FragColor=vec4(sum,a*keep*smoothstep(.4,.8,skinness(sum,faceW(m.r),0.)));}`;
  /* 점 가장자리까지 덮도록 한 번 넓힌다 */
  const FS_GROW = HEAD + `uniform sampler2D uImg;uniform vec2 uStep;
void main(){vec4 c=texture2D(uImg,v);float a=c.a,w=c.a*2.;vec3 s=c.rgb*w;
  for(int i=0;i<8;i++){float an=float(i)*.785398;vec4 q=texture2D(uImg,v+vec2(cos(an),sin(an))*uStep);a=max(a,q.a);s+=q.rgb*q.a;w+=q.a;}
  gl_FragColor=vec4(s/max(w,.001),a);}`;
  const FS_FILL = HEAD + `uniform sampler2D uImg,uSpotT;uniform float uK;
void main(){vec4 c=texture2D(uImg,v),s=texture2D(uSpotT,v);
  float a=min(s.a*1.35,1.)*uK*smoothstep(-.02,.012,L(s.rgb)-L(c.rgb));gl_FragColor=vec4(mix(c.rgb,s.rgb,a),c.a);}`;
  const FS_BLUR = HEAD + `uniform sampler2D uImg;uniform vec2 uStep;
void main(){vec3 s=texture2D(uImg,v).rgb*.227;
  s+=(texture2D(uImg,v+uStep*1.385).rgb+texture2D(uImg,v-uStep*1.385).rgb)*.316;
  s+=(texture2D(uImg,v+uStep*3.231).rgb+texture2D(uImg,v-uStep*3.231).rgb)*.0705;
  gl_FragColor=vec4(s,1.);}`;

  const final = live => HEAD + SKIN + FILM_GLSL + `uniform sampler2D uImg,uL2,uM1,uM2,uM3,uM4,uBloom,uBg;uniform vec2 uR1,uRa;uniform vec3 uGain;
uniform float uWarm,uOn,uSm,uSpot,uBright,uGlow,uDen,uDeep,uComp,uShade;
vec3 expose(vec3 c,vec3 g){vec3 x=pow(c,vec3(2.2))*g;float m=max(x.r,max(x.g,x.b));
  if(max(g.r,g.g)>1.001&&m>.6)x*=(.6+.4*(1.-exp(-(m-.6)/.4)))/m;return pow(clamp(x,0.,1.),vec3(1./2.2));}
void main(){vec4 s0=texture2D(uImg,v);vec3 c=s0.rgb;
  vec3 t1=texture2D(uImg,v+uR1*vec2(-.75,-.75)).rgb,t2=texture2D(uImg,v+uR1*vec2(.75,-.75)).rgb,t3=texture2D(uImg,v+uR1*vec2(-.75,.75)).rgb,t4=texture2D(uImg,v+uR1*vec2(.75,.75)).rgb;
  vec3 l1=(t1+t2+t3+t4)*.25;
  ${live ? 'l1=mix(l1,c,.15);' : `l1=l1*.6+(texture2D(uImg,v+vec2(uR1.x*1.6,0.)).rgb+texture2D(uImg,v-vec2(uR1.x*1.6,0.)).rgb+texture2D(uImg,v+vec2(0.,uR1.y*1.6)).rgb+texture2D(uImg,v-vec2(0.,uR1.y*1.6)).rgb)*.1;`}
  float skin=0.,tint=0.;
  if(uOn>.5){
    vec3 m4=texture2D(uM4,v).rgb;
    vec4 s2=texture2D(uL2,v);vec3 l2=s2.rgb,m1=texture2D(uM1,v).rgb,m2=texture2D(uM2,v).rgb*1.5,m3=texture2D(uM3,v).rgb*1.5;
    float sa2=(s2.a*2.+texture2D(uL2,v+uR1*2.).a+texture2D(uL2,v-uR1*2.).a)*.25;float dn=clamp(uDen*1.5,0.,1.);float nearSkin=smoothstep(.2,.6,sa2);vec3 ls=mix(l1,l2,dn*nearSkin);skin=skinness(ls,faceW(m1.r),m1.g)*clamp((sa2-.08)*1.55,0.,1.);
    float amt=mix(uSm*.8,m3.b,uHasFace*faceW(m1.r))*(1.-.25*uDen);
    /* 결 분리: l2(바탕) + 중간 대역(잡티·얼룩) + 고운 결 */
    vec3 d=l1-l2,h=c-l1;float dl=L(d),red=d.r-(d.g+d.b)*.5;
    float spot=max(smoothstep(.002,.022,-dl),smoothstep(.004,.026,red));
    float kMid=mix(1.,.32,min(amt,1.));kMid=mix(kMid,.02,spot*min(uSpot,1.));
    kMid=mix(kMid,1.,smoothstep(.14,.27,abs(dl)));
    /* 코: 옆선·콧방울 음영은 절반 넘게 남긴다 */
    kMid=max(kMid,.72*m4.g);spot*=1.-.45*m4.g;
    float kHi=mix(1.,.56,min(amt,1.))*(1.-.75*uDen);
    float hl=L(h);vec3 hh=h*kHi;hh*=1.-.75*min(uSpot,1.)*max(spot*smoothstep(.004,.03,abs(hl)),smoothstep(.012,.05,-hl))*(1.-smoothstep(.13,.24,abs(hl)));
    /* 얼굴 가장자리(턱선·이마 끝)의 뚜렷한 경계는 원래 결을 남긴다: 섞으면 끊어진 선 조각과 계단이 생긴다 */
    float rim=(1.-smoothstep(.3,.9,m4.b))*uHasFace*smoothstep(.015,.05,max(abs(dl),abs(L(c-l2))));
    c=mix(c,l2+d*kMid+hh,skin*clamp(amt*1.5,0.,1.)*(1.-rim));
    float lips=min(m1.b*1.5,1.5);
    /* 팔자: 지우지 않고 길이 전체의 그늘만 고르게 절반 */
    float fo=m4.r*(1.-min(lips,1.))*(1.-min(m2.g*1.5,1.))*uOn*min(amt*2.,1.);
    if(fo>.003){float wy=0.;for(int i=0;i<8;i++){float an=float(i)*.785398;wy+=L(texture2D(uImg,v+vec2(cos(an),sin(an))*uR1*8.).rgb);}
      float yf=L(l1),dd=clamp(wy/8.-yf,0.,.16);vec3 o2=l1*(1.+dd*.5/max(yf,.2))+h*.55;c=mix(c,o2,fo);}
    /* 목·귀·손: 얼굴과 같은 색·밝기 방향으로 */
    float fw1=faceW(m1.r);
    {float y1=L(ls);vec2 k=vec2((ls.r-y1)*.713,(ls.b-y1)*.564)/(y1+.15);
      float body=smoothstep(.015,.045,k.x)*(1.-smoothstep(.26,.36,k.x))*(1.-smoothstep(.09,.17,length((k-uRef)*vec2(1.,.85))))*smoothstep(.34,.6,y1/uRefY)*(1.-m1.g)*uHasFace;
      tint=max(skin,body*smoothstep(.03,.4,sa2));}
    /* 붉은기·누런기를 고르게 (밝기는 그대로) */
    float y=L(c);vec2 ref=uRef*(y+.15);vec3 tg=vec3(y+ref.x/.713,0.,y+ref.y/.564);tg.g=(y-.299*tg.r-.114*tg.b)/.587;
    c=mix(c,tg,tint*uHasFace*min(amt,1.)*mix(.68,.38,fw1)*(1.-min(lips,1.))*(1.-.5*min(m3.r,1.)));
    /* 눈 밑·팔자 그늘: 주위보다 어두운 만큼만 올린다 */
    float yl=L(l2);float def=clamp(uRefY*1.02-yl,0.,.22);c*=1.+m2.b*skin*(def*.75+.025)/max(yl,.2);
    /* 눈 밑의 번진 화장·그늘 점: 눈 안은 빼고, 바로 아래 피부색 쪽으로 눌러 점처럼 끊겨 보이지 않게 */
    float un=min(m2.b,1.)*(1.-min(m1.g*1.6,1.))*(1.-min(m2.r*1.5,1.))*min(amt*1.6,1.)*uHasFace;
    if(un>.01){vec3 be=(texture2D(uL2,v+uR1*vec2(0.,9.)).rgb+texture2D(uL2,v+uR1*vec2(-5.,8.)).rgb+texture2D(uL2,v+uR1*vec2(5.,8.)).rgb)/3.;
      c=mix(c,be,un*.7*smoothstep(.02,.12,L(be)-L(c)));}
    /* 피부가 아닌 곳: 어두운 사진의 잡음은 누르고, 아니면 살짝 또렷하게 */
    float other=1.-skin;c=mix(c,l1,.2*uDen*other*(1.-min(m2.r,1.)));
    /* 윤곽선 둘레(피부 판정이 반쯤인 곳)의 자글거림: 바탕과 차이가 잡음만 한 곳은 바탕으로 */
    c=mix(c,l2,.25*dn*nearSkin*fw1*other*(1.-min(m2.r,1.))*(1.-min(m1.b*5.,1.))*(1.-smoothstep(.07,.17,length(c-l2))));c+=h*.18*other*(1.-uDen);
    /* 눈빛·속눈썹·눈썹 */
    float e=m2.r;if(e>.003){vec3 o=s0.rgb;vec3 hp=clamp(o-l1,-.16,.16);hp*=L(hp)<0.?.55:.95;c+=hp*e*(1.-uDen*1.4);float ye=L(c);
      c=mix(c,c*c*(3.-2.*c),min(e*.45,.6));
      float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));float white=smoothstep(.3,.55,ye)*(1.-smoothstep(.14,.32,sat));
      /* 흰자: 살짝만. 빛점은 원래 있을 때만 */
      float yo=L(o);c=mix(c,vec3(min(L(c),mix(yo,L(c),.5)))*vec3(.995,1.,1.012)+.01,min(e,1.)*white*.6);
      c+=smoothstep(.72,.92,yo)*smoothstep(.1,.24,yo-L(l1))*min(e,1.)*.07;}
    /* 치아 */
    float te=m2.g*smoothstep(.3,.52,L(c))*(1.-smoothstep(.16,.32,c.r-c.g));
    if(te>.003){c.b+=max(c.g-c.b,0.)*min(te,1.)*.7;c=mix(c,vec3(L(c)),min(te,1.)*.25);c+=(1.-c)*te*.12;}
    /* 입술 */
    if(lips>.003){c=mix(c,l1+h*.6,min(lips,1.)*.35);float yp=L(c);vec3 lc=clamp(mix(vec3(yp),c,1.22)*vec3(1.05,.93,.99)+vec3(.012,0.,.006),0.,1.);c=mix(c,lc,min(lips,1.)*(1.-.6*uDeep));}
    float yPre=max(L(clamp(c,0.,1.)),.02);c=expose(clamp(c,0.,1.),uGain);
    /* 형광 분홍·주황 방지: 피부 채도는 부드럽게 눌러 둔다 */
    {float mx0=max(c.r,max(c.g,c.b)),sa0=(mx0-min(c.r,min(c.g,c.b)))/max(mx0,.001);float top0=mix(.375,.62,uDeep),knee=top0-.09;
      if(sa0>knee){float s1=knee+(top0-knee)*(1.-exp(-(sa0-knee)/(top0-knee)));vec3 ds=mx0-(mx0-c)*(s1/sa0);ds*=L(c)/max(L(ds),.02);c=mix(c,ds,max(max(tint,skin),fw1*.6)*(1.-min(lips*3.,1.)));}}
    /* 비례 밝기: 검은 머리는 그대로, 색상비 유지 */
    y=max(L(c),.001);float ny=y+uBright*.5*(1.-.55*min(m2.r,1.))*y*(1.-y)*smoothstep(.07,.42,y)*(1.-.7*smoothstep(.66,.9,y));
    ny+=m3.g*.11*(1.-.7*uDeep)*(1.-ny)*smoothstep(.15,.5,y)*(.4+.6*skin);
    ny+=uBright*.03*(1.-ny)*tint*(1.-fw1);
    /* 뽀샤시: 피부만 한 겹 더 환하게 */
    /* 넓고 부드러운 영역으로 올려야 목에 조각 경계가 안 생긴다 */
    {float yb=max(L(ls),.02);vec2 kb=vec2((ls.r-yb)*.713,(ls.b-yb)*.564)/(yb+.15);
      float gw=max(fw1,smoothstep(0.,.7,sa2)*(1.-smoothstep(.04,.2,length(kb-uRef))))*(1.-min(m1.g,1.))*(1.-min(lips,1.));
      ny+=min(uGlow,1.)*.15*(1.-uDeep)*(1.-ny)*gw*smoothstep(.25,.65,y)*(1.-.75*smoothstep(.7,.84,y));}
    vec3 o=c*(ny/y);float mx=max(o.r,max(o.g,o.b));if(mx>.985)o=mix(o,vec3(ny),clamp((mx-.985)/(mx-ny+.0001),0.,1.));c=o;
    /* 뽀샤시할수록 누런기를 살짝 분홍 쪽으로 */
    float pk=(1.-uDeep)*tint*min(uGlow,1.)*(1.-min(lips,1.));c.g-=max(c.g-c.b,0.)*.09*pk;c.b+=max(c.g-c.b,0.)*.12*pk;c.r+=(1.-c.r)*.05*pk;
    float bl=(1.-.65*uDeep)*m3.r*skin*(1.-min(lips,1.))*.8;c=mix(c,c*vec3(1.02,.86,.89)+vec3(.035,0.,.014),min(bl,1.)*.75);
    /* 은은한 번짐: 밝은 곳만 */
    if(uGlow>0.){vec3 b=expose(texture2D(uBloom,v).rgb,uGain);float yb=L(b);
      vec3 hi=b*smoothstep(.5,.95,yb);c=1.-(1.-c)*(1.-hi*uGlow*.22);
      c=mix(c,max(c,b),uGlow*.28*smoothstep(.3,.7,L(c))*(.25+.75*skin)*(1.-.8*m4.g));}
    /* 피부 하이라이트 롤오프: .93 위로 뭉치지 않게 */
    {float sk=max(max(tint,skin),uOn*smoothstep(0.,.5,texture2D(uL2,v).a)),yy=L(c);if(yy>.8){float n2=.8+.125*(1.-exp(-(yy-.8)/.125));c*=mix(1.,n2/yy,sk);}
      float mx2=max(c.r,max(c.g,c.b));if(mx2>.93){float y2=L(c),t2=.93+.055*(1.-exp(-(mx2-.93)/.055));c=mix(c,y2+(c-y2)*((t2-y2)/max(mx2-y2,.001)),sk);}}
    /* 짙은 피부: 색상은 원본(고르게 편 바탕)에서 가져오고, 밝기는 원본의 +12% 를 넘기지 않는다 */
    if(uDeep>0.){float keep=(1.-min(lips,1.))*(1.-min(m2.r+m2.g,1.));
      float yo=max(L(l1),.02),yc=max(L(c),.02);
      /* 색상: 고르게 편 원본 바탕의 색비를 쓴다 */
      vec3 base=expose(mix(l1,l2,skin),uGain);c=mix(c,base*(yc/max(L(base),.02)),uDeep*max(tint,skin)*keep);
      /* 밝기: 얼굴·피부는 원본의 +11% 까지 */
      float g=uDeep*max(max(tint,skin),faceW(m1.r))*keep;/* 흐린 바탕과 견주는 건 피부에서만. 머리카락·눈은 제 자리 밝기와 견줘야 결이 점선으로 깨지지 않는다 */
      c*=mix(1.,min(1.,(mix(yPre,yo,smoothstep(.2,.8,skin))*pow(dot(uGain,vec3(.299,.587,.114)),1./2.2)*1.08+.006)/max(L(c),.02)),g);}
    c=clamp(c,0.,1.);
  }
  ${live ? `if(uComp>.5){
    /* 마스크를 사진 색으로 다듬는 조인트 업샘플 */
    float sa=s0.a*2.,gx=0.,gy=0.;
    for(int i=0;i<12;i++){float an=float(i)*.523599;vec2 d=vec2(cos(an),sin(an));
      float q=texture2D(uImg,v+d*uRa*(mod(float(i),2.)<.5?1.4:.7)).a;sa+=q;float f=texture2D(uImg,v+d*uRa*3.).a;gx+=d.x*f;gy+=d.y*f;}
    float a=smoothstep(.16,.9,sa/14.);
    vec2 gd=vec2(gx,gy);
    if(a<.99&&a>.01&&length(gd)>.2){vec3 inner=texture2D(uImg,v+normalize(gd)*uRa*3.5).rgb;float yi=L(inner);
      float wk=smoothstep(.02,.18,L(c)-yi)*(1.-smoothstep(.22,.42,yi))*(1.-smoothstep(.8,1.,a));c=mix(c,inner,wk*.85);}
    vec3 bg=texture2D(uBg,v).rgb;c=mix(bg,c,a);}
  c=film(c,v);` : ''}
  gl_FragColor=vec4(c,1.);}`;

  /* ----- GL 도우미 ----- */
  const fbos = {};
  let hooked = false;
  function fbo(name, w, h) {
    const gl = GLX.gl; let f = fbos[name];
    if (!hooked) { hooked = true; GLX.cv.addEventListener('webglcontextrestored', () => { for (const k in fbos) delete fbos[k]; bgUp = null; }); }
    if (!f) {
      f = fbos[name] = { tex:gl.createTexture(), fb:gl.createFramebuffer(), w:0, h:0 };
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, f.tex);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    if (f.w !== w || f.h !== h) {
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, f.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.tex, 0);
      f.w = w; f.h = h; gl.bindTexture(gl.TEXTURE_2D, null);
    }
    return f;
  }
  const bind = (unit, f) => { const gl = GLX.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, f.tex); };
  const QP = new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), UP = new Float32Array([0,0, 1,0, 0,1, 1,1]), QI = new Uint16Array([0,1,2, 2,1,3]);
  function use(key, fs, samplers) {
    const gl = GLX.gl, pr = GLX.program(key, fs); gl.useProgram(pr.p); gl.disable(gl.BLEND);
    samplers.forEach((n, i) => gl.uniform1i(pr.u(n), n === 'uBg' ? 6 : i)); return pr;
  }
  /* f 에 그린다 (FBO 안에서는 v=0 이 0번 줄 = 그림 위) */
  function into(f) { const gl = GLX.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.viewport(0, 0, f.w, f.h); }
  const full = () => GLX.mesh(QP, UP, QI);

  /* ----- 얼굴 마스크 (2D 캔버스 세 장) ----- */
  const pads = {};
  const pad = (name, w, h) => { const c = pads[name] || (pads[name] = mk(w, h)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; };
  function feather(c, name) {
    const s = pad(name + 's', Math.max(1, c.width >> 1), Math.max(1, c.height >> 1)), sg = s.getContext('2d'), t = pad(name + 't', Math.max(1, c.width >> 2), Math.max(1, c.height >> 2)), tg = t.getContext('2d'), g = c.getContext('2d');
    sg.drawImage(c, 0, 0, s.width, s.height); tg.drawImage(s, 0, 0, t.width, t.height); sg.globalAlpha = .6; sg.drawImage(t, 0, 0, s.width, s.height); sg.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over'; g.drawImage(s, 0, 0, c.width, c.height);
  }
  const INNER = [70,105,107,9,336,334,300,383,345,352,411,416,394,378,377,152,148,149,169,192,187,123,116,156];
  const TOP = new Set([10,338,297,332,284,251,109,67,103,54,21]);
  function paint(faces, amts, w, h, z) {
    const cw = Math.max(8, Math.round(w * z)), ch = Math.max(8, Math.round(h * z));
    const M = [0, 1, 2, 3].map(i => { const c = pad('m' + i, cw, ch), g = c.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch); g.globalCompositeOperation = 'lighter'; return g; });
    const col = (ch, a) => { const v = Math.round(Math.max(0, Math.min(1, a)) * 255); return `rgb(${ch === 0 ? v : 0},${ch === 1 ? v : 0},${ch === 2 ? v : 0})`; };
    const order = faces.map((_, i) => i).sort((a, b) => Math.abs(faces[a][454][0] - faces[a][234][0]) - Math.abs(faces[b][454][0] - faces[b][234][0]));
    for (const n of order) {
      const f = faces[n], a = amts[n] || amts[0], p = i => [f[i][0] * z, f[i][1] * z];
      const R = Retouch.frame(f), D = R.D * z, down = R.uy, side = R.ux;
      const poly = (g, pts) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
      const blob = (g, c, at, rx, ry, a0) => { if (a0 <= .004) return; g.save(); g.translate(at[0], at[1]); g.rotate(Math.atan2(side[1], side[0])); g.scale(rx, ry); const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1); rg.addColorStop(0, col(c, a0)); rg.addColorStop(.55, col(c, a0 * .75)); rg.addColorStop(1, col(c, 0)); g.fillStyle = rg; g.fillRect(-1, -1, 2, 2); g.restore(); };
      const off = (q, x, y) => [q[0] + (side[0] * x + down[0] * y) * D, q[1] + (side[1] * x + down[1] * y) * D];
      /* 윤곽: 이마 쪽은 위로 넓힌다 (머리카락은 색으로 다시 거른다) */
      const hgt = Math.hypot(f[152][0] - f[10][0], f[152][1] - f[10][1]) * z;
      const oval = OVAL.map(i => { const q = p(i); return TOP.has(i) ? [q[0] - down[0] * hgt * .11, q[1] - down[1] * hgt * .11] : q; });
      M[0].fillStyle = col(0, .6); poly(M[0], oval); M[0].fill();
      M[0].fillStyle = col(0, .4); poly(M[0], INNER.map(p)); M[0].fill();
      M[2].fillStyle = col(2, a.smooth / 1.5); poly(M[2], oval); M[2].fill();
      /* 빼는 곳: 눈·눈썹·입술·콧구멍 */
      const g0 = M[0]; g0.fillStyle = g0.strokeStyle = col(1, 1); g0.lineJoin = g0.lineCap = 'round';
      for (const ids of [EYE_R, EYE_L]) { poly(g0, ids.map(p)); g0.fill(); g0.lineWidth = D * .09; g0.stroke(); }
      for (const ids of [BROW_R, BROW_L]) { poly(g0, ids.map(p)); g0.fill(); g0.lineWidth = D * .07; g0.stroke(); }
      poly(g0, LIPS.map(p)); g0.fill(); g0.lineWidth = D * .045; g0.stroke();
      for (const i of [98, 327]) blob(g0, 1, off(p(i), i === 98 ? .045 : -.045, .0), D * .085, D * .06, 1);
      /* 입술 (입 안은 빼고) */
      g0.fillStyle = col(2, a.lip / 1.5); g0.beginPath();
      for (const ids of [LIPS, MOUTH_IN]) { ids.forEach((i, k) => { const q = p(i); k ? g0.lineTo(...q) : g0.moveTo(...q); }); g0.closePath(); }
      g0.fill('evenodd');
      /* 눈·속눈썹·눈썹, 치아, 눈 밑·팔자 */
      const g1 = M[1]; g1.lineJoin = g1.lineCap = 'round';
      for (const ids of [EYE_R, EYE_L]) { g1.fillStyle = g1.strokeStyle = col(0, a.eye / 1.5); poly(g1, ids.map(p)); g1.fill(); g1.lineWidth = D * .075; g1.stroke(); }
      for (const ids of [BROW_R, BROW_L]) { g1.fillStyle = col(0, a.eye * .3 / 1.5); poly(g1, ids.map(p)); g1.fill(); }
      g1.fillStyle = col(1, a.teeth / 1.5); poly(g1, MOUTH_IN.map(p)); g1.fill();
      for (const ids of [[33,145,133], [362,374,263]]) { const m = ids.map(p), c = [(m[0][0] + m[2][0]) / 2, (m[0][1] + m[2][1]) / 2]; blob(g1, 2, off(m[1], 0, .14), D * .3, D * .13, a.undereye / 1.5); }
      /* 팔자(콧방울→입가 아래) 길고 부드럽게, 코 */
      const g3 = M[3];
      /* 점을 메워도 되는 곳(파랑): 윤곽에서 안으로 얼굴폭 6% 이상. 콧구멍·입꼬리는 다시 뺀다 */
      const oc = OVAL.map(p), cx = oc.reduce((t, q) => t + q[0], 0) / oc.length, cy = oc.reduce((t, q) => t + q[1], 0) / oc.length;
      g3.globalCompositeOperation = 'source-over'; g3.fillStyle = col(2, 1); poly(g3, oc.map(q => [cx + (q[0] - cx) * .85, cy + (q[1] - cy) * .85])); g3.fill();
      const no = (at, rx, ry) => { g3.save(); g3.translate(at[0], at[1]); g3.rotate(Math.atan2(side[1], side[0])); g3.scale(rx, ry); const rg = g3.createRadialGradient(0, 0, 0, 0, 0, 1); rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(.7, 'rgba(0,0,0,.85)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g3.fillStyle = rg; g3.fillRect(-1, -1, 2, 2); g3.restore(); };
      for (const [i, j] of [[98, 97], [327, 326]]) no(off([(p(i)[0] + p(j)[0]) / 2, (p(i)[1] + p(j)[1]) / 2], 0, -.015), D * .12, D * .085);
      for (const i of [61, 291]) no(p(i), D * .09, D * .075);
      g3.globalCompositeOperation = 'lighter';
      g3.lineJoin = g3.lineCap = 'round';
      for (const ids of [[129,203,206,216,212], [358,423,426,436,432]]) for (let n2 = 0; n2 < 7; n2++) {
        g3.strokeStyle = col(0, .17); g3.lineWidth = D * (.44 - n2 * .05); g3.beginPath(); ids.forEach((i, k) => { const q = p(i); k ? g3.lineTo(...q) : g3.moveTo(...q); }); g3.stroke(); }
      const mid = (i, j, t) => [p(i)[0] + (p(j)[0] - p(i)[0]) * t, p(i)[1] + (p(j)[1] - p(i)[1]) * t];
      const soft1 = (at, rx, ry) => { g3.save(); g3.translate(at[0], at[1]); g3.rotate(Math.atan2(side[1], side[0])); g3.scale(rx, ry); const rg = g3.createRadialGradient(0, 0, 0, 0, 0, 1); rg.addColorStop(0, col(1, 1)); rg.addColorStop(.7, col(1, .8)); rg.addColorStop(1, col(1, 0)); g3.fillStyle = rg; g3.fillRect(-1, -1, 2, 2); g3.restore(); };
      soft1(mid(6, 4, .55), D * .34, D * .7); soft1(mid(4, 2, .3), D * .47, D * .3);
      /* 볼 생기(넓고 옅게), 가운데 빛 */
      for (const [i, s] of [[50, -1], [280, 1]]) blob(M[2], 0, off(p(i), s * .02, -.02), D * .66, D * .5, a.blush * .55 / 1.5);
      blob(M[2], 1, off(p(151), 0, .05), D * .65, D * .38, a.bright / 1.5);
      blob(M[2], 1, p(195), D * .15, D * .55, a.bright * .9 / 1.5);
      blob(M[2], 1, off(p(199), 0, 0), D * .28, D * .2, a.bright * .8 / 1.5);
      for (const i of [50, 280]) blob(M[2], 1, off(p(i), 0, -.1), D * .4, D * .26, a.bright * .45 / 1.5);
    }
    return M.map((g, i) => { feather(g.canvas, 'm' + i); return g.canvas; });
  }

  /* ----- 사람별 기준 피부색: 볼 두 곳(50·280)과 콧대(197)의 작은 조각. 채널마다 가운데 값이라 한쪽 볼이 머리에 가려도 버틴다 ----- */
  function skinRefs(img, faces, crop) {
    const big = faces.map((f, i) => [Math.hypot(f[454][0] - f[234][0], f[454][1] - f[234][1]), i]).sort((a, b) => b[0] - a[0]).slice(0, 6);
    if (!big.length) return [];
    const c = pad('ref', 12, 6), g = c.getContext('2d', { willReadFrequently:true });
    g.clearRect(0, 0, 12, 6);
    big.forEach(([fw, n], row) => [50, 280, 197].forEach((i, k) => { const s = Math.max(2, fw * (i === 197 ? .05 : .09)); g.drawImage(img, faces[n][i][0] - s / 2, faces[n][i][1] - s / 2, s, s, k * 4, row, 4, 1); }));
    const d = g.getImageData(0, 0, 12, 6).data;
    return big.map(([fw, n], row) => {
      /* 잘린 그림 밖의 조각(투명)은 버린다. 셋이면 채널마다 가운데 값, 둘이면 평균. 밝기 차가 크면 밝은 쪽 (어두운 쪽은 머리카락일 수 있다) */
      const got = [];
      for (let k = 0; k < 3; k++) { const t = [0, 0, 0]; let m = 0; for (let x = 0; x < 4; x++) { const i = (row * 12 + k * 4 + x) * 4; if (d[i + 3] > 240) { for (let ch = 0; ch < 3; ch++) t[ch] += d[i + ch]; m++; } } if (m > 1) got.push(t.map(v => v / m / 255)); }
      if (!got.length) return null;
      const lum = q => q[0] * .299 + q[1] * .587 + q[2] * .114;
      const rgb = got.length === 3 ? [0, 1, 2].map(ch => got.map(q => q[ch]).sort((a, b) => a - b)[1]) : got.length === 2 && Math.min(lum(got[0]), lum(got[1])) > .72 * Math.max(lum(got[0]), lum(got[1])) ? got[0].map((v, ch) => (v + got[1][ch]) / 2) : got.sort((a, b) => lum(b) - lum(a))[0];
      const f = faces[n];
      return { rgb, x:((f[234][0] + f[454][0]) / 2 - crop[0]) / crop[2], y:((f[10][1] + f[152][1]) / 2 - crop[1]) / crop[3] };
    }).filter(Boolean);
  }

  /* ----- 톤 측정: 작은 표본 한 장 (실시간은 0.4초에 한 번) ----- */
  let toneLive = null, bgUp = null;
  const midMean = list => { const t = list.slice().sort((a, b) => a[0] - b[0]), mid = t.slice(t.length * .25 | 0, Math.ceil(t.length * .8)); return [0, 1, 2, 3].map(j => mid.reduce((n, q) => n + q[j], 0) / mid.length); };
  /* 눈 안(흰자)과 입 안(치아)의 밝은 값: 얼굴과 같은 조명을 받는 흰색 기준 */
  function whiteOf(img, f) {
    const c = pad('white', 16, 8), g = c.getContext('2d', { willReadFrequently:true });
    let best = 0;
    for (const ids of [EYE_R, EYE_L, MOUTH_IN]) {
      const xs = ids.map(i => f[i][0]), ys = ids.map(i => f[i][1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
      if (w < 3 || h < 2) continue;
      g.clearRect(0, 0, 16, 8); g.drawImage(img, x, y, w, h, 0, 0, 16, 8);
      const d = g.getImageData(0, 0, 16, 8).data, l = [];
      for (let i = 0; i < d.length; i += 4) l.push((d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255);
      l.sort((a, b) => a - b); best = Math.max(best, l[l.length * .85 | 0]);
    }
    return best;
  }
  function measure(img, faces, crop) {
    const w = 96, h = Math.max(8, Math.round(96 * crop[3] / crop[2])), c = pad('tone', w, h), g = c.getContext('2d', { willReadFrequently:true });
    g.drawImage(img, crop[0], crop[1], crop[2], crop[3], 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, lum = [], s = w / crop[2];
    for (let i = 0; i < d.length; i += 4) lum.push(d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114);
    lum.sort((a, b) => a - b);
    /* 조명색은 장면의 밝은 쪽에서 본다 */
    let R = 0, B = 0; const hiAt = lum[lum.length * .7 | 0];
    for (let i = 0; i < d.length; i += 4) if (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114 >= hiAt) { R += d[i]; B += d[i + 2]; }
    const p98 = lum[lum.length * .98 | 0] / 255, top = lum[lum.length * .995 | 0] / 255, smp = [];
    const take = (x, y) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4, r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255; smp.push([r * .299 + gg * .587 + b * .114, r, gg, b]); };
    const per = [];
    for (const f of faces) { const from = smp.length; for (const i of [50,280,205,425,101,330,151,108,337,195,5,199,187,411]) { const x = (f[i][0] - crop[0]) * s, y = (f[i][1] - crop[1]) * s; take(x, y); take(x + 1, y); take(x, y + 1); } if (smp.length - from > 8) per.push({ f, q:midMean(smp.slice(from)) }); }
    let has = per.length > 0;
    let y = .55, nr = .12, nb = -.085, rgb = null, deep = 0, white = .7, dk = 0;
    if (has) {
      const m = midMean(smp); y = m[0]; rgb = m.slice(1); nr = (rgb[0] - y) * .713 / (y + .15); nb = (rgb[2] - y) * .564 / (y + .15);
      /* 피부 짙기: 같은 빛을 받는 눈 흰자·치아가 얼굴보다 얼마나 밝은가. 조명 밝기·색, 배경색, 역광에 흔들리지 않는다. 밝은 피부는 0 */
      const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      /* 여럿이면 가장 밝은 피부에 맞춘다 (노출이 넘치지 않게) */
      const ws = per.slice(0, 4).map(({ f, q }) => { const wh = whiteOf(img, f); return { wh, r:wh / Math.max(.05, q[0]) }; }).sort((a, b) => a.r - b.r);
      white = ws[0].wh; deep = ss(1.1, 1.42, ws[0].r); dk = ss(.95, 1.42, ws[0].r);
    }
    /* 장면이 정말 어두운가 (밝은 곳이 없다) */
    const dim = Math.max(0, Math.min(1, (.86 - p98) / .16));
    const ramp = (x, a, w) => Math.max(0, Math.min(1, (x - a) / w));
    let gg, warm = 0, cast = 0, wb = [1, 1, 1];
    if (has) {
      /* 화이트밸런스: 얼굴색이 자연스러운 살구·분홍에서 벗어난 만큼 80% 되돌린다. 조금 벗어난 것(사람마다 다른 색)은 둔다 */
      const off = (v, dz) => Math.sign(v) * Math.max(0, Math.abs(v) - dz), lim = (v, a, b) => Math.max(a, Math.min(b, v));
      const [r0, g0, b0] = rgb.map(v => Math.max(.02, v));
      const ga = lim(-.8 * off(Math.log(g0 / r0) - Math.log(.8 - .1 * dk), .015), -.16, .14);
      const gb = lim(-.8 * off(Math.log(b0 / g0) - Math.log(.92 - .1 * dk), .015), -.16, .3);
      const k = [1, Math.exp(ga), Math.exp(ga + gb)], keep = (r0 * .299 + g0 * .587 + b0 * .114) / (r0 * .299 * k[0] + g0 * .587 * k[1] + b0 * .114 * k[2]);
      wb = k.map(v => v * keep);
      /* 노출: 밝은·중간 피부는 얼굴 평균 .71 까지 (밝은 장면 최대 약 +1.3EV, 어두운 장면 +2EV). 짙은 피부는 거의 그대로 */
      gg = Math.max(y > .8 ? .91 : 1, Math.min(1.51 + .65 * dim, .735 / Math.max(.12, y)));
      /* 짙은 피부: 얼굴이 아니라 흰자·치아가 제 밝기가 되도록만 올린다 → 짙은 색은 그대로 */
      gg += (Math.min(gg, Math.max(1, Math.min(1.45 + .65 * dim, .74 / Math.max(.2, white)))) - gg) * deep;
    } else {
      gg = Math.max(1, Math.min(2.1, 1.06 / Math.max(.2, p98), .75 / y));
      const night = dim, rb = R / Math.max(1, B);
      cast = ramp(rb, 1.3 - .1 * night, .4 - .08 * night); warm = ramp(-nb, .1 - .015 * night, .055 - .01 * night) * cast;
      wb = [1 - .04 * warm, 1, 1 + .12 * warm];
    }
    const gain = wb.map(v => Math.pow(gg * v, 2.2));
    /* 잡음은 어두운 사진을 많이 올렸을 때만 */
    const den = Math.max(0, Math.min(.85, (gg - 1.2) * 1.6)) * (.25 + .75 * dim);
    return { y, ye:Math.min(.85, y * gg), nr, nb, has, gain, den, gg, p98, top, warm, cast, deep, refs:skinRefs(img, faces, crop) };
  }

  /* ----- 윤곽 변형 메시 (실시간: 성긴 격자) ----- */
  const MN = 36;
  const MIDX = (() => { const a = new Uint16Array(MN * MN * 6); let k = 0; for (let j = 0; j < MN; j++) for (let i = 0; i < MN; i++) { const p = j * (MN + 1) + i; a.set([p, p + 1, p + MN + 1, p + 1, p + MN + 2, p + MN + 1], k); k += 6; } return a; })();
  function warpMesh(face, p, others, crop) {
    const f = Retouch.field(face, p, others); if (f.empty) return null;
    const n = MN + 1, pos = new Float32Array(n * n * 2), uv = new Float32Array(n * n * 2), mv = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 2, x = -1.9 + 3.8 * i / MN, y = -1.8 + 4.7 * j / MN, m = f.at(x, y), a = f.F.from([x, y]), b = f.F.from([x + m[0], y + m[1]]);
      uv[k] = a[0]; uv[k + 1] = a[1]; pos[k] = (b[0] - crop[0]) / crop[2] * 2 - 1; pos[k + 1] = (b[1] - crop[1]) / crop[3] * 2 - 1;
    }
    const moved = face.map(pt => { const q = f.F.to(pt), d = f.at(q[0], q[1]); return f.F.from([q[0] + d[0], q[1] + d[1]]); });
    return { pos, uv, moved };
  }

  /* ----- 공통 파이프라인: 'src' FBO(= 잘라낸 그림)에서 캔버스까지 ----- */
  function pipeline(o) {
    let { src } = o; const gl = GLX.gl, { w, h, faces, tone, user, live, set } = o;
    const amts = (faces.length ? faces : [null]).map((_, i) => amounts(user && user[i], set));
    const avg = k => amts.reduce((s, a) => s + a[k], 0) / amts.length;
    const on = SKIN_KEYS.some(k => avg(k) > .001);
    const fw = faces.length ? faces.reduce((s, f) => s + Math.hypot(f[454][0] - f[234][0], f[454][1] - f[234][1]), 0) / faces.length : w * .35;
    const M = paint(faces, amts, w, h, live ? Math.min(1, 200 / w) : Math.min(.5, 720 / w));
    M.slice(0, 3).forEach((c, i) => GLX.texture(2 + i, c));
    const ref = [tone.nr, tone.nb];
    /* 노출 전 색 기준 (셰이더의 고르기는 노출 앞에서 한다) */
    const setSkin = pr => { gl.uniform2f(pr.u('uRef'), ref[0], ref[1]); gl.uniform1f(pr.u('uRefY'), tone.y); gl.uniform1f(pr.u('uHasFace'), tone.has ? 1 : 0); };
    /* 사람별 기준색과 지금 위치를 가장 가까운 것끼리 짝짓는다 (실시간은 색을 0.4초에 한 번만 잰다) */
    const fc = new Float32Array(24), fk = new Float32Array(18), refs = tone.refs || [];
    faces.slice(0, 6).forEach((f, i) => {
      const x = (f[234][0] + f[454][0]) / 2 / w, y = (f[10][1] + f[152][1]) / 2 / h;
      let best = null, bd = 1e9; for (const r of refs) { const d = (r.x - x) ** 2 + (r.y - y) ** 2; if (d < bd) { bd = d; best = r; } }
      if (best) { fc.set([x, y, Math.hypot(f[454][0] - f[234][0], f[454][1] - f[234][1]) / w, w / h], i * 4); fk.set(best.rgb, i * 3); }
    });
    const setRef = pr => { gl.uniform4fv(pr.u('uFc[0]'), fc); gl.uniform3fv(pr.u('uFk[0]'), fk); };
    let l2 = src, bloom = src;
    if (on && tone.has && avg('spot') > .001) {
      const div = live ? Math.max(1.8, fw / 150) : Math.max(1, fw / 220);
      const sw = Math.max(16, Math.round(w / div)), sh = Math.max(16, Math.round(h / div)), sa = fbo('sa', sw, sh), sb = fbo('sb', sw, sh), out = fbo('src2', w, h);
      let pr = use('bSpot', FS_SPOT, ['uImg']); GLX.texture(7, M[3]); gl.uniform1i(pr.u('uM1'), 2); gl.uniform1i(pr.u('uM2'), 3); gl.uniform1i(pr.u('uM4'), 7); setSkin(pr); setRef(pr);
      bind(0, src); gl.uniform2f(pr.u('uPx'), div / 4 / w, div / 4 / h); gl.uniform2f(pr.u('uR'), fw * .024 / w, fw * .024 / h); gl.uniform1f(pr.u('uNoise'), tone.den * .02); into(sa); full();
      pr = use('bGrow', FS_GROW, ['uImg']); bind(0, sa); gl.uniform2f(pr.u('uStep'), Math.max(1.2 * div, fw * .01) / w, Math.max(1.2 * div, fw * .01) / h); into(sb); full();
      pr = use('bFill', FS_FILL, ['uImg', 'uSpotT']); bind(0, src); bind(1, sb); gl.uniform1f(pr.u('uK'), Math.min(1, avg('spot') * 1.5)); into(out); full();
      src = out;
    }
    if (on) {
      const div = live ? Math.max(3, Math.round(w / 180)) : Math.max(2, Math.round(w / 640));
      const sw = Math.max(16, Math.round(w / div)), sh = Math.max(16, Math.round(h / div));
      const a = fbo('a', sw, sh), b = fbo('b', sw, sh);
      let pr = use('bDown', FS_DOWN, ['uImg', 'uM0', 'uM1']); gl.uniform1i(pr.u('uM1'), 2); setSkin(pr); setRef(pr);
      bind(0, src); gl.uniform2f(pr.u('uPx'), div / 4 / w, div / 4 / h); gl.uniform1f(pr.u('uNoise'), tone.den * .14); gl.uniform2f(pr.u('uFar'), Math.max(2, fw * .016) / w, Math.max(2, fw * .016) / h); into(a); full();
      /* 반경 ≈ 0.06 × 얼굴 폭 */
      const R = Math.max(3, fw * .065) / div, n = live ? 5 : 8;
      pr = use('bBil' + n, bilateral(n), ['uImg']);
      let from = a, to = b;
      const step = (sx, sy) => { into(to); bind(0, from); gl.uniform2f(pr.u('uStep'), sx, sy); full(); [from, to] = [to, from]; };
      const s = R / n; step(s / sw, 0); step(0, s / sh);
      if (!live) { step(s * .55 / sw, s * .35 / sh); step(-s * .35 / sw, s * .55 / sh); }
      l2 = from;
      if (avg('glow') > .001) {
        const bw = Math.max(16, Math.round(w / (live ? 8 : 5))), bh = Math.max(16, Math.round(h / (live ? 8 : 5)));
        const c = fbo('c', bw, bh), d = fbo('d', bw, bh);
        const bp = use('bBlur', FS_BLUR, ['uImg']), rad = Math.max(1, fw * .035 / (w / bw)) / 2;
        into(c); bind(0, a); gl.uniform2f(bp.u('uStep'), rad / bw, 0); full();
        into(d); bind(0, c); gl.uniform2f(bp.u('uStep'), 0, rad / bh); full();
        bloom = d;
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    GLX.begin(w, h);
    const pr = use(live ? 'bFinalL' : 'bFinal', final(live), ['uImg', 'uL2', 'uM1', 'uM2', 'uM3', 'uBloom', 'uBg']);
    GLX.texture(7, M[3]); gl.uniform1i(pr.u('uM4'), 7);
    bind(0, src); bind(1, l2); bind(5, bloom); setSkin(pr);
    const r1 = Math.max(1, fw * (live ? .007 : .009));
    gl.uniform2f(pr.u('uR1'), r1 / w, r1 / h);
    gl.uniform3f(pr.u('uGain'), ...(on ? tone.gain : [1, 1, 1]));
    gl.uniform1f(pr.u('uOn'), on ? 1 : 0); gl.uniform1f(pr.u('uSm'), avg('smooth')); gl.uniform1f(pr.u('uSpot'), avg('spot'));
    const k = tone.has ? 1 : .45, lit = tone.has ? Math.max(0, Math.min(1, (tone.ye - .54) / .16)) : 0; gl.uniform1f(pr.u('uBright'), avg('bright') * k * (1 - .7 * lit) * (1 - .8 * (tone.deep || 0))); gl.uniform1f(pr.u('uGlow'), avg('glow') * k * (1 - .6 * (tone.deep || 0))); gl.uniform1f(pr.u('uDen'), tone.den); gl.uniform1f(pr.u('uWarm'), tone.warm); gl.uniform1f(pr.u('uDeep'), tone.deep || 0);
    return pr;
  }

  /* 사진 한 장 보정 (배경·필름 없이). canvas 와 faces 는 같은 좌표계. 새 캔버스를 돌려준다 */
  function process(canvas, faces, o = {}) {
    const w = canvas.width, h = canvas.height, out = mk(w, h), g = out.getContext('2d');
    const set = o.beauty || opts.beauty;
    if (!GLX.ok || (setting(set).id === 'off' && !(o.user || []).some(u => u && Object.keys(u).some(k => k.startsWith('skin.') && u[k])))) { g.drawImage(canvas, 0, 0); return out; }
    const gl = GLX.gl, src = fbo('src', w, h), crop = [0, 0, w, h];
    let tone;
    if (o.live) { const t = performance.now(); if (!toneLive || t - toneLive.t > 400) toneLive = { t, v:measure(canvas, faces, crop) }; tone = toneLive.v; }
    else tone = measure(canvas, faces, crop);
    GLX.texture(0, canvas);
    const pr = use('bCopy', FS_COPY, ['uImg', 'uMask']); gl.uniform4f(pr.u('uCrop'), 0, 0, 1, 1); gl.uniform1f(pr.u('uHasMask'), 0); into(src); full();
    pipeline({ src, w, h, faces, tone, user:o.user, live:!!o.live, set });
    if (o.live) { const q = GLX.program('bFinalL', final(true)); gl.uniform1f(q.u('uComp'), 0); filmUniforms(q, 'clean', { flat:true }); }
    GLX.quad(); g.drawImage(GLX.cv, 0, 0);
    return out;
  }

  /* 실시간: src = { img(video|canvas), mask(canvas|null), faces(img px) }. GLX.cv 를 돌려주므로 바로 drawImage 한다
     o: rect, film, beauty, bg(배경 캔버스), user, booth, flat, seed */
  function live(src, w, h, o = {}) {
    w = Math.round(w); h = Math.round(h);
    const img = src.img, iw = img.videoWidth || img.width, ih = img.videoHeight || img.height;
    if (!GLX.ok || !iw) { const c = mk(w, h); if (iw) c.getContext('2d').drawImage(img, 0, 0, w, h); return c; }
    const gl = GLX.gl, faces = src.faces || [], r = o.rect || cropRect(iw, ih, w / h, faces), crop = [r.x, r.y, r.w, r.h];
    const set = o.beauty || opts.beauty, t = performance.now();
    if (!toneLive || t - toneLive.t > 400 || toneLive.n !== faces.length) {
      const v = measure(img, faces, crop), old = toneLive && toneLive.n === faces.length && toneLive.v;
      if (old) { v.gain = v.gain.map((x, i) => old.gain[i] + (x - old.gain[i]) * .5); }
      toneLive = { t, v, n:faces.length };
    }
    const sb = fbo('src', w, h);
    GLX.texture(0, img);
    const mask = !o.flat && src.mask;
    GLX.texture(1, mask || EMPTY);
    const cp = use('bCopy', FS_COPY, ['uImg', 'uMask']);
    gl.uniform4f(cp.u('uCrop'), r.x / iw, r.y / ih, r.w / iw, r.h / ih); gl.uniform1f(cp.u('uHasMask'), mask ? 1 : 0); into(sb); full();
    /* 윤곽 */
    const moved = faces.map((f, i) => {
      const p = merge(o.user && o.user[i], set), m = warpMesh(f, p, faces.filter(x => x !== f), crop);
      if (!m) return f;
      gl.uniform4f(cp.u('uCrop'), 0, 0, 1, 1);
      const uv = new Float32Array(m.uv.length); for (let k = 0; k < uv.length; k += 2) { uv[k] = m.uv[k] / iw; uv[k + 1] = m.uv[k + 1] / ih; }
      GLX.mesh(m.pos, uv, MIDX);
      return m.moved;
    });
    const cf = moved.map(f => f.map(p => [(p[0] - r.x) / r.w * w, (p[1] - r.y) / r.h * h]));
    const pr = pipeline({ src:sb, w, h, faces:cf, tone:toneLive.v, user:o.user, live:true, set });
    const comp = !!mask && !!o.bg;
    /* 배경은 바뀔 때만 올린다 (6번 자리는 여기만 쓴다) */
    const bgc = comp ? o.bg : EMPTY; if (bgUp !== bgc) { GLX.texture(6, bgc); bgUp = bgc; }
    gl.uniform1f(pr.u('uComp'), comp ? 1 : 0); const ra = w * .012; gl.uniform2f(pr.u('uRa'), ra / w, ra / h);
    filmUniforms(pr, o.flat ? 'clean' : o.film || opts.film, { ...o, w, h });
    GLX.quad();
    live.faces = moved;
    return GLX.cv;
  }

  /* 실시간 배경 합성용 마스크: m(알파=사람)을 그 자리에서 매끈하게. 정확함보다 가장자리가 안 떨리는 쪽.
     app.js 의 tighten(m, frame) 대신 Beauty.softMask(m, frame) 로 부른다 */
  let hist = [], histAt = 0;
  function softMask(m, frame) {
    const w = m.width, h = m.height, n = w * h, g = m.getContext('2d', { willReadFrequently:true }), im = g.getImageData(0, 0, w, h), d = im.data;
    let a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = d[i * 4 + 3] / 255;
    if (frame) { const px = pixels(frame, w, h); colorCull(a, [0, 1, 2].map(c => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = px[i * 4 + c] / 255; return t; }), a.slice(), w, h); }
    /* 두세 프레임 평균. 크게 움직인 곳은 새 값을 따른다 */
    const now = performance.now(); if (now - histAt > 700 || (hist[0] && hist[0].length !== n)) hist = []; histAt = now;
    const raw = a.slice(), [p1, p2 = hist[0]] = hist;
    if (p1) for (let i = 0; i < n; i++) if (Math.abs(raw[i] - p1[i]) < .7) a[i] = raw[i] * .5 + p1[i] * .3 + p2[i] * .2;
    hist = [raw, ...hist].slice(0, 2);
    const u = Math.max(1, Math.round(w / 128));
    const bin = (src, r, t) => { const b = boxBlur(src, w, h, r); for (let i = 0; i < n; i++) b[i] = b[i] > t ? 1 : 0; return b; };
    let b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = a[i] > .5 ? 1 : 0;
    b = bin(bin(b, u, .06), u, .94);          /* 닫기: 갉아먹은 자리 메움 */
    b = bin(bin(b, u, .9), u, .1);            /* 열기: 달라붙은 조각 떼기 */
    dropIslands(b, w, h);
    const s = boxBlur(boxBlur(b, w, h, u + 1), w, h, u);
    let top = h, bot = 0; for (let i = 0; i < n; i++) if (b[i]) { const y = i / w | 0; if (y < top) top = y; if (y > bot) bot = y; }
    const sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    for (let y = 0; y < h; y++) { const head = 1 - sm(top + (bot - top) * .4, top + (bot - top) * .6, y), lo = .27 + .19 * head, hi = .9 + .07 * head; for (let x = 0; x < w; x++) { const i = y * w + x; d[i * 4 + 3] = sm(lo, hi, s[i]) * 255; } }
    g.putImageData(im, 0, 0); return m;
  }

  return { merge, amounts, process, live, softMask, setting, measure, presets:P };
})();
