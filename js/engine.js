/* ---------- 부스 정의 (3개). bg·film 은 들어갈 때의 기본값 ---------- */
const BOOTHS = [
  { id:'studio', name:'스튜디오', desc:'정면에서 환하게, 배경지를 골라서', aspect:4/3, layout:'v4', frame:'#ffffff', bg:'sky', film:'clean', curtain:'#d8d9da', theme:['#e9e8e5','#ffffff','#26272a','#66676b','#d2d1ce','#26272a','#ffffff'] },
  { id:'aerial', name:'항공샷', desc:'위에서 내려다본 단색 상자', aspect:1, layout:'g22', frame:'#ffffff', bg:'own', film:'clean', curtain:'#8f9194', theme:['#3b3b38','#494945','#f3f2ee','#c2c1ba','#63625d','#f3f2ee','#22221f'] },
  { id:'cinema', name:'시네마', desc:'어두운 주름 커튼 앞, 영화 한 장면', aspect:4/3, layout:'v4', frame:'#131314', pattern:'film', bg:'curtain_black', film:'mono', curtain:'#4a4038', theme:['#1b140f','#2a2018','#eee3cc','#b9a98b','#48392b','#e6d6b4','#241a10'] },
];
const boothById = id => BOOTHS.find(b => b.id === id) || BOOTHS[0];
/* 항공샷 상자색 */
const ROOMS = [ ['#C4161C','빨강','red'], ['#1F3FA8','파랑','blue'], ['#8F9194','회색','gray'], ['#E9A3B8','분홍','pink'], ['#8E7CC3','보라','purple'], ['#EDEBE8','흰색','white'] ];
/* 배경: 단색 종이 + 커튼 + 새틴 */
const BACKDROPS = [
  { id:'own', name:'내 뒤 그대로', hex:null }, { id:'blur', name:'뒤 흐리게', hex:null },
  ...[['white','흰색','#F4F4F4'], ['cream','크림','#F3EADB'], ['butter','버터','#F6E6A8'], ['peach','복숭아','#F8CDB8'], ['pink','분홍','#F7D3E4'], ['rose','장미','#DE8FA0'],
    ['lavender','라벤더','#D9D2F0'], ['sky','하늘','#CFE2F7'], ['blue','파랑','#6E93D6'], ['mint','민트','#C6EADF'], ['green','초록','#7FA08A'], ['red','빨강','#B3262B'],
    ['gray','회색','#C9CBCE'], ['charcoal','진회색','#6E7276'], ['black','검정','#1A1A1C']].map(([id, name, hex]) => ({ id, name, hex, tex:'paper' })),
  ...[['sky','하늘 커튼','#BCD7F4'], ['pink','분홍 커튼','#EFB9CC'], ['cream','크림 커튼','#EEE2CA'], ['red','빨간 커튼','#A81F2A'], ['black','검정 커튼','#2B2A2D'], ['green','초록 커튼','#2F5E49']]
    .map(([c, name, hex]) => ({ id:'curtain_' + c, name, hex, tex:'curtain' })),
  { id:'satin_silver', name:'은회색 새틴', hex:'#C7CAD0', tex:'satin' }, { id:'satin_pink', name:'연분홍 새틴', hex:'#F0CCD6', tex:'satin' },
];
/* bg: null = 부스 기본, 'own', 'blur', 또는 BACKDROPS 의 id. film 은 FILMS 의 id (부스에 들어갈 때 앱이 boothById(id).film 을 넣는다) */
const opts = { room:0, bg:null, film:'clean', beauty:{ preset:'glow', level:70 }, subtitle:null, subSet:0, board:{}, strength:1 };
function backdropOf(booth) {
  if (opts.bg != null) return opts.bg;
  const b = opts.board[booth];
  if (b === 'blur') return 'blur';
  if (b === false || b === '') return 'own';
  return boothById(booth).bg;
}
const OWN_DEFAULT = [];
const keepsOwn = booth => booth !== 'aerial' && ['own','blur'].includes(backdropOf(booth));
/* 사람을 따내야 하는가: 정밀 분리(Matte.make)를 부를 조건 */
const wantsMatte = booth => booth === 'aerial' || backdropOf(booth) !== 'own';

/* ---------- 필름(색감). 상표 없이 느낌만 ----------
   sat 채도, con 대비(음수면 눌러 뜬 느낌), bri 중간 밝기, key 하이키, sh 그림자색(더함), mid 중간색, hi 밝은 곳 곱, mono 흑백, grain 입자, vig 가장자리, flash 정면 플래시, scratch 세로 흠 */
const FILM = (id, name, desc, swatch, p) => ({ id, name, desc, swatch, p });
const FILMS = [
  FILM('clean', '맑음', '깨끗하고 환한 기본', ['#fdfbfa','#f3d8cc'], {}),
  FILM('blue', '뽀얀 파랑', '청량하고 뽀얗게', ['#dcebff','#9fc0ee'], { sat:.9, con:-.1, bri:.14, sh:[.015,.04,.1], mid:[-.035,.006,.055], hi:[.965,.995,1.035] }),
  FILM('peach', '복숭아', '발그레 화사하게', ['#ffd9cf','#ff9f94'], { sat:1.04, bri:.1, sh:[.03,.006,.011], mid:[.022,-.007,-.006], hi:[1.01,.993,.988] }),
  FILM('cream', '크림', '따뜻한 파스텔', ['#f8edd2','#e8c9a0'], { sat:.96, con:-.08, bri:.24, sh:[.05,.03,.022], mid:[.028,.008,-.016], hi:[1,.99,.95] }),
  FILM('high', '고노출', '하얗게, 이목구비는 또렷', ['#ffffff','#f4e4e8'], { sat:1.04, con:.16, key:.62 }),
  FILM('mono', '부드러운 흑백', '밝고 고운 흑백', ['#efefef','#8d8d8f'], { mono:1, con:.2, bri:.09, sh:[0,0,.004] }),
  FILM('noir', '진한 흑백', '깊은 검정, 센 대비', ['#d8d8d8','#111113'], { mono:1, con:.75, bri:-.02, vig:.18, grain:.025 }),
  FILM('movie', '옛 영화', '세피아와 세로 흠집', ['#d9c49a','#6b5232'], { mono:1, con:.3, sh:[.075,.028,0], mid:[.115,.018,-.062], hi:[1,.935,.845], grain:.04, vig:.3, scratch:1 }),
  FILM('y90', '90년대 필름', '초록 그림자, 따뜻한 빛', ['#e9d9a8','#5f8a70'], { sat:.9, con:.12, sh:[-.005,.07,.045], mid:[.01,.012,-.035], hi:[1.02,.985,.89], grain:.03, vig:.14 }),
  FILM('instant', '즉석사진', '뜬 검정, 낮은 대비', ['#e6e2d4','#8b93a0'], { sat:.86, con:-.14, bri:.2, sh:[.05,.058,.085], mid:[.022,.006,-.016], hi:[.995,.98,.945], grain:.018, vig:.08 }),
  FILM('digi', '디카 2000', '차갑고 쨍한 플래시', ['#e8f4ff','#7aa0c8'], { sat:1.14, con:.38, mid:[-.028,0,.045], hi:[.97,.995,1.04], flash:.55, grain:.028 }),
  FILM('sunset', '노을', '주황빛 저녁 햇살', ['#ffcf8a','#e0685e'], { sat:1.04, con:.05, sh:[.03,0,.033], mid:[.05,.003,-.048], hi:[1.012,.958,.892], vig:.07 }),
  FILM('mint', '민트', '산뜻한 민트빛', ['#d8f5e8','#86cdb8'], { sat:.86, con:-.12, bri:.08, sh:[-.005,.05,.048], mid:[-.035,.022,.008], hi:[.96,1.005,.985] }),
  FILM('lilac', '라일락', '보랏빛 몽환', ['#ece0fb','#b49ad8'], { sat:.92, con:-.11, bri:.07, sh:[.03,.011,.062], mid:[.013,-.013,.032], hi:[.993,.975,1.017] }),
  FILM('night', '밤 플래시', '어둠 속 정면 플래시', ['#f2e6dc','#14131c'], { sat:1.05, con:.45, flash:1, sh:[-.01,-.008,.03], vig:.55, grain:.032 }),
];
const filmById = id => FILMS.find(f => f.id === id) || FILMS[0];
const FILM_GLSL = `uniform vec4 uF1,uF2;uniform vec3 uSh,uMid,uHi;uniform vec2 uFres;uniform float uSeed,uStr,uScr;
float fhash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 film(vec3 c0,vec2 uv){vec3 c=c0;float sat=uF1.x,con=uF1.y,bri=uF1.z,mono=uF1.w,grain=uF2.x,vig=uF2.y,key=uF2.z,fl=uF2.w;
  float l=dot(c,mono>.5?vec3(.36,.52,.12):vec3(.299,.587,.114));c=mono>.5?vec3(l):mix(vec3(l),c,sat);
  if(con>0.)c=mix(c,c*c*(3.-2.*c),con);else c=c+(.5-c)*(-con)*.45;
  c=clamp(c,0.,1.);c+=bri*c*(1.-c);
  if(key>0.){float y=max(dot(c,vec3(.299,.587,.114)),.001);float lp=smoothstep(.16,.34,c.r-c.g);float ny=mix(y,1.-pow(1.-y,1.+key),smoothstep(.14,.6,y)*(1.-.7*lp));ny=min(ny,.93+.06*y);vec3 o=c*(ny/y);float mx=max(o.r,max(o.g,o.b));if(mx>.99)o=mix(o,vec3(ny),clamp((mx-.99)/(mx-ny+.0001),0.,1.));c=o;}
  if(fl>0.){vec2 d=(uv-vec2(.5,.4))*vec2(1.,1.1);float s=exp(-dot(d,d)*5.5);c=1.-(1.-c)*(1.-s*.2*fl*smoothstep(.04,.4,l));c*=1.-fl*.34*(1.-s)*(1.-smoothstep(.55,.95,l));}
  c=clamp(c,0.,1.);l=dot(c,vec3(.299,.587,.114));
  c+=uMid*4.*l*(1.-l);c=c*uHi;c+=uSh*(1.-c)*(1.-c);
  if(uScr>.5){for(int i=0;i<2;i++){float fi=float(i);float x=fhash(vec2(fi*13.1,floor(uSeed)+3.));float d=abs(uv.x-x-sin(uv.y*9.+uSeed)*.0012)*uFres.x;
      float k=(1.-smoothstep(.3,1.2,d))*step(.55,fhash(vec2(floor(uv.y*5.+fi*3.),fi+floor(uSeed))));c=mix(c,vec3(.9),k*.14);}}
  c*=1.-vig*smoothstep(.34,.8,length((uv-.5)*vec2(1.,.95)));
  if(grain>0.)c+=(fhash(floor(uv*uFres/(uFres.x/640.+.4)))-.5)*grain*2.*(1.-.6*l);
  return clamp(mix(c0,c,uStr),0.,1.);}
`;
function filmUniforms(pr, id, o = {}) {
  const gl = GLX.gl, p = filmById(id).p;
  gl.uniform4f(pr.u('uF1'), p.sat ?? 1, p.con || 0, p.bri || 0, p.mono || 0);
  gl.uniform4f(pr.u('uF2'), p.grain || 0, o.flat ? 0 : p.vig || 0, p.key || 0, o.flat ? 0 : p.flash || 0);
  gl.uniform3f(pr.u('uSh'), ...(p.sh || [0, 0, 0])); gl.uniform3f(pr.u('uMid'), ...(p.mid || [0, 0, 0])); gl.uniform3f(pr.u('uHi'), ...(p.hi || [1, 1, 1]));
  gl.uniform2f(pr.u('uFres'), o.w || GLX.cv.width, o.h || GLX.cv.height); gl.uniform1f(pr.u('uSeed'), o.seed || 1);
  gl.uniform1f(pr.u('uStr'), o.flat ? 0 : o.strength ?? opts.strength ?? 1); gl.uniform1f(pr.u('uScr'), p.scratch && !o.flat ? 1 : 0);
}

/* ---------- 캔버스 도구 ---------- */
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
/* 다 쓴 캔버스는 바로 비운다 (아이폰 캔버스 메모리) */
const free = (...list) => { for (const c of list) if (c && c !== EMPTY) c.width = c.height = 0; };
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* ctx.filter 없이 흐리기: 작게 줄였다가 키운다 */
function soft(src, k) {
  const a = mk(src.width / k, src.height / k), g = a.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, a.width, a.height);
  const b = mk(a.width / 2, a.height / 2); b.getContext('2d').drawImage(a, 0, 0, b.width, b.height);
  g.globalAlpha = .6; g.drawImage(b, 0, 0, a.width, a.height); g.globalAlpha = 1;
  free(b);
  return a;
}

/* ---------- WebGL ---------- */
const GLX = (() => {
  const cv = mk(16, 16);
  const gl = cv.getContext('webgl', { premultipliedAlpha:false, preserveDrawingBuffer:true, antialias:false, alpha:true });
  if (!gl) return { ok:false };
  const VS = 'attribute vec2 p;attribute vec2 t;varying highp vec2 v;void main(){v=t;gl_Position=vec4(p,0.,1.);}';
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) + src); return s; };
  let progs = {}, tex = [], bufP, bufT, bufI;
  const buffers = () => { bufP = gl.createBuffer(); bufT = gl.createBuffer(); bufI = gl.createBuffer(); };
  buffers();
  /* 컨텍스트를 잃으면 되살아날 때 프로그램·텍스처·버퍼를 새로 만든다 */
  cv.addEventListener('webglcontextlost', e => e.preventDefault());
  cv.addEventListener('webglcontextrestored', () => { progs = {}; tex = []; buffers(); });
  function program(key, fs) {
    if (progs[key]) return progs[key];
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'p'); gl.bindAttribLocation(p, 1, 't'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const loc = {};
    return progs[key] = { p, u: n => n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n)) };
  }
  function texture(unit, src) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    if (!tex[unit]) {
      tex[unit] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex[unit]);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    gl.bindTexture(gl.TEXTURE_2D, tex[unit]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }
  function attrib(loc, buf, data) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); }
  const QP = new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), QT = new Float32Array([0,1, 1,1, 0,0, 1,0]);   /* v: 위=0 */
  function begin(w, h) { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); }
  function quad() { attrib(0, bufP, QP); attrib(1, bufT, QT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  function mesh(pos, uv, idx) { attrib(0, bufP, pos); attrib(1, bufT, uv); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufI); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STREAM_DRAW); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0); }
  return { get ok() { return !gl.isContextLost(); }, cv, gl, program, texture, begin, quad, mesh };
})();

/* ---------- 배경지: 단색 종이를 셰이더로 (위 가운데가 살짝 밝고 아래가 살짝 진하게, 띠 방지 디더) ---------- */
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const GLSL_DITHER = `float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float dith(){return (hash(gl_FragCoord.xy)+hash(gl_FragCoord.xy+71.37)-1.)/255.;}`;
const FS_PAPER = `precision highp float;varying vec2 v;uniform vec3 uCol;
${GLSL_DITHER}
void main(){vec2 d=(v-vec2(.5,.2))/vec2(.62,.55);float lit=exp(-dot(d,d));
  float low=smoothstep(.3,1.,v.y);vec2 e=(v-vec2(.5,.45))*vec2(1.,.8);
  vec3 c=uCol+min(uCol*.075,(vec3(1.)-uCol)*.7)*lit;
  c*=1.-.04*low-.035*smoothstep(.3,.8,length(e));
  gl_FragColor=vec4(c+dith(),1.);}`;
/* 커튼·새틴: assets/back/*.jpg(중립 회색 명암)에 색을 곱한다. 그림이 없으면 셰이더 주름 */
const FS_CURTAIN = `precision highp float;varying vec2 v;uniform sampler2D uTex;uniform vec3 uCol;uniform vec4 uCrop;uniform float uImg,uRef,uSatin,uAsp;
${GLSL_DITHER}
void main(){float s;
  if(uImg>.5){s=dot(texture2D(uTex,uCrop.xy+v*uCrop.zw).rgb,vec3(.299,.587,.114))/uRef;}
  else if(uSatin>.5){vec2 p=vec2(v.x*uAsp,v.y);float a=p.x*.8+p.y*.6;float b=p.x*.6-p.y*.8;float w=sin(b*9.+2.2*sin(a*3.1)+sin(a*7.+b*2.)*.6);
    s=1.+.13*w+.09*pow(max(0.,sin(b*9.+2.2*sin(a*3.1)+1.1)),6.)+.05*sin(a*5.+b*13.);}
  else{float x=v.x*uAsp+.014*sin(v.y*2.6+v.x*6.)*(.4+v.y);float w=sin(x*46.+1.6*sin(x*13.));float w2=sin(x*23.+4.);
    s=1.+.2*w*(.7+.3*w2)-.1*pow(1.-abs(w),3.)+.05*sin(x*97.);}
  vec2 d=(v-vec2(.5,.3))/vec2(.75,.65);s*=.86+.24*exp(-dot(d,d));
  vec3 c=uCol*min(s,1.)+(vec3(1.)-uCol)*clamp(s-1.,0.,.5)*(uSatin>.5?.75:.32);
  gl_FragColor=vec4(c+dith(),1.);}`;
const bgCache = new Map();
function background(id, w, h) {
  const item = BACKDROPS.find(b => b.id === id && b.hex) || BACKDROPS.find(b => b.id === 'white');
  const cloth = item.tex === 'curtain' || item.tex === 'satin', im = cloth ? imgNow(`assets/back/${item.tex}.jpg`) : null;
  const key = [item.id, w, h, !!im].join();
  if (bgCache.has(key)) return bgCache.get(key);
  const c = mk(w, h), g = c.getContext('2d'), col = hexRGB(item.hex);
  if (GLX.ok) {
    const gl = GLX.gl, pr = cloth ? GLX.program('curtain', FS_CURTAIN) : GLX.program('paper', FS_PAPER);
    let crop = [0, 0, 1, 1], ref = 1;
    if (im) {
      const a = w / h, cw = Math.min(im.width, im.height * a), ch = cw / a;
      crop = [(im.width - cw) / 2 / im.width, (im.height - ch) / 2 / im.height, cw / im.width, ch / im.height];
      const d = pixels(im, 16, 16); let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114; ref = Math.max(.2, s / 256 / 255);
    }
    GLX.begin(c.width, c.height); gl.useProgram(pr.p); gl.disable(gl.BLEND); gl.uniform3f(pr.u('uCol'), ...col);
    if (cloth) {
      GLX.texture(0, im || EMPTY); gl.uniform1i(pr.u('uTex'), 0); gl.uniform4f(pr.u('uCrop'), ...crop);
      gl.uniform1f(pr.u('uImg'), im ? 1 : 0); gl.uniform1f(pr.u('uRef'), ref); gl.uniform1f(pr.u('uSatin'), item.tex === 'satin' ? 1 : 0); gl.uniform1f(pr.u('uAsp'), w / h);
    }
    GLX.quad(); g.drawImage(GLX.cv, 0, 0);
  } else { g.fillStyle = item.hex; g.fillRect(0, 0, c.width, c.height); }
  if (bgCache.size >= 8) { const [k, old] = bgCache.entries().next().value; bgCache.delete(k); free(old); }
  bgCache.set(key, c); return c;
}
/* 화면 코드가 부르는 "배경 자산 미리 읽기" */
const loadBoards = () => Promise.all(['assets/cube.jpg', 'assets/cube_sq.jpg', 'assets/back/curtain.jpg', 'assets/back/satin.jpg'].map(loadImg));

/* ---------- 마스크 정제 ---------- */
function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let i = -r; i <= r; i++) s += src[o + Math.max(0, Math.min(w - 1, i))];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / n; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[Math.max(0, Math.min(h - 1, i)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}
const pixels = (im, w, h) => { const c = mk(w, h), g = c.getContext('2d', { willReadFrequently:true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data; free(c); return d; };
/* 몸에서 떨어진 작은 조각(뒤 배경이 딸려 온 것)은 지운다 */
function dropIslands(a, W, H) {
  const lab = new Int32Array(W * H), stack = new Int32Array(W * H), size = [0];
  for (let i = 0; i < W * H; i++) {
    if (a[i] < .2 || lab[i]) continue;
    const id = size.length; let n = 0, top = 0; stack[top++] = i; lab[i] = id;
    while (top) {
      const p = stack[--top], x = p % W; n++;
      for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && !lab[q] && a[q] >= .2) { lab[q] = id; stack[top++] = q; }
    }
    size.push(n);
  }
  const keep = Math.max(0, ...size) * .12;
  for (let i = 0; i < W * H; i++) if (lab[i] && size[lab[i]] < keep) a[i] = 0;
}
/* 세그 확률의 확실한 곳에서 전경색 F, 배경색 B 를 번지게 한 뒤, 경계 띠의 알파를 색으로 다시 구한다
   a = dot(I-B, F-B) / |F-B|^2  → 가이디드 필터 → 고립 조각 제거 */
function spread(rgb, sure, w, h, radii) {
  const n = w * h, out = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], got = new Uint8Array(n);
  for (const r of radii) {
    const W = boxBlur(boxBlur(sure, w, h, r), w, h, r);
    const C = rgb.map(ch => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = ch[i] * sure[i]; return boxBlur(boxBlur(t, w, h, r), w, h, r); });
    for (let i = 0; i < n; i++) if (!got[i] && W[i] > .02) { got[i] = 1; for (let c = 0; c < 3; c++) out[c][i] = C[c][i] / W[i]; }
  }
  return { c:out, got };
}
function erodeBin(a, w, h, r) { const b = boxBlur(a, w, h, r); for (let i = 0; i < w * h; i++) b[i] = b[i] > .999 ? 1 : 0; return b; }
function refineMask(img, raw) {
  /* 1) 낮은 해상도에서 확률을 정리한다: 색으로 걷어내기, 열기, 작은 조각 제거 */
  const z = 360 / Math.max(img.width, img.height), w = Math.round(img.width * z), h = Math.round(img.height * z), n = w * h;
  const di = pixels(img, w, h), dm = pixels(raw, w, h);
  const rgb = [0, 1, 2].map(c => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = di[i * 4 + c] / 255; return t; });
  const q = new Float32Array(n); for (let i = 0; i < n; i++) q[i] = dm[i * 4 + 3] / 255;
  const soft0 = q.slice();
  colorCull(q, rgb, soft0, w, h);
  const morph = (a, r, pick) => { const t = new Float32Array(n), u = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = a[y * w + x]; for (let d = -r; d <= r; d++) v = pick(v, a[y * w + Math.max(0, Math.min(w - 1, x + d))]); t[y * w + x] = v; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = t[y * w + x]; for (let d = -r; d <= r; d++) v = pick(v, t[Math.max(0, Math.min(h - 1, y + d)) * w + x]); u[y * w + x] = v; }
    return u; };
  const or = Math.max(2, Math.round(w * .011)), opened = morph(morph(q, or, Math.min), or, Math.max);
  for (let i = 0; i < n; i++) q[i] = Math.min(q[i], opened[i]);
  for (let i = 0; i < n; i++) q[i] = q[i] > .8 ? 1 : 0;
  dropIslands(q, w, h);
  /* 2) 바이큐빅(B-스플라인)으로 키우고 가우시안 뒤에 smoothstep: 격자 계단 없는 윤곽 */
  const k = Math.min(1, 1200 / Math.max(img.width, img.height)), W = Math.round(img.width * k), H = Math.round(img.height * k), N = W * H;
  const taps = (len, src) => { const at = new Int32Array(len * 4), wt = new Float32Array(len * 4);
    for (let i = 0; i < len; i++) { const f = (i + .5) * src / len - .5, i0 = Math.floor(f), t = f - i0, u = 1 - t;
      wt.set([u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6], i * 4);
      for (let j = 0; j < 4; j++) at[i * 4 + j] = Math.max(0, Math.min(src - 1, i0 - 1 + j)); }
    return { at, wt }; };
  const tx = taps(W, w), ty = taps(H, h), mid = new Float32Array(W * h), up = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { let v = 0; for (let j = 0; j < 4; j++) v += q[y * w + tx.at[x * 4 + j]] * tx.wt[x * 4 + j]; mid[y * W + x] = v; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let j = 0; j < 4; j++) v += mid[ty.at[y * 4 + j] * W + x] * ty.wt[y * 4 + j]; up[y * W + x] = v; }
  const short = Math.min(W, H), sigma = short * .007, br = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  const g3 = boxBlur(boxBlur(boxBlur(up, W, H, br), W, H, br), W, H, br);
  const al = new Float32Array(N);
  for (let i = 0; i < N; i++) { const t = Math.max(0, Math.min(1, (g3[i] - .62) / .2)); al[i] = t * t * (3 - 2 * t); }
  /* 3) 윤곽 ±1.2% 띠 안에서만 국소 색 알파를 30% 섞는다 */
  const hw = W >> 1, hh = H >> 1, hn = hw * hh, dh = pixels(img, hw, hh), band = Math.max(2, Math.round(short * .012 / 2));
  const col = [0, 1, 2].map(c => { const t = new Float32Array(hn); for (let i = 0; i < hn; i++) t[i] = dh[i * 4 + c] / 255; return t; });
  const fg = new Float32Array(hn), bg = new Float32Array(hn);
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) { const v = al[(y * 2) * W + x * 2]; fg[y * hw + x] = v > .95 ? 1 : 0; bg[y * hw + x] = v < .05 ? 1 : 0; }
  const sf = erodeBin(fg, hw, hh, band), sb = erodeBin(bg, hw, hh, band);
  const F = spread(col, sf, hw, hh, [band * 2, band * 5, band * 12]), B = spread(col, sb, hw, hh, [band * 2, band * 5, band * 12]);
  const delta = new Float32Array(hn);
  for (let i = 0; i < hn; i++) {
    if (sf[i] || sb[i] || !F.got[i] || !B.got[i]) continue;
    let dot = 0, len = 0;
    for (let c = 0; c < 3; c++) { const v = F.c[c][i] - B.c[c][i]; dot += (col[c][i] - B.c[c][i]) * v; len += v * v; }
    const conf = Math.max(0, Math.min(1, (Math.sqrt(len) - .1) / .2));
    delta[i] = (Math.max(0, Math.min(1, dot / (len + 1e-5))) - al[(i / hw | 0) * 2 * W + (i % hw) * 2]) * conf * .3;
  }
  const ds = boxBlur(delta, hw, hh, 2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, v = al[i]; if (v > .01 && v < .99) al[i] = Math.max(0, Math.min(1, v + ds[Math.min(hh - 1, y >> 1) * hw + Math.min(hw - 1, x >> 1)])); }
  const sm = boxBlur(al, W, H, Math.max(1, Math.round(short * .0015)));
  const out = mk(W, H), g = out.getContext('2d'), od = g.createImageData(W, H), dd = od.data;
  for (let i = 0; i < N; i++) { dd[i * 4] = dd[i * 4 + 1] = dd[i * 4 + 2] = 255; dd[i * 4 + 3] = sm[i] * 255; }
  g.putImageData(od, 0, 0);
  return out;
}
/* 전경색 묶음과 배경색 묶음(k-평균)을 비교해, 경계 띠에서 배경색에 훨씬 가까운 조각을 걷어낸다 */
function colorCull(al, rgb, P, w, h) {
  const n = w * h, yuv = i => { const r = rgb[0][i], g = rgb[1][i], b = rgb[2][i], y = .299 * r + .587 * g + .114 * b; return [y * .75, (b - y) * 1.3, (r - y) * 1.3]; };
  const solid = new Float32Array(n), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { solid[i] = al[i] > .9 ? 1 : 0; out[i] = al[i] < .08 ? 1 : 0; }
  const deep = erodeBin(solid, w, h, Math.max(4, Math.round(w * .035))), far = erodeBin(out, w, h, 3);
  const centers = set => {
    const pts = []; for (let i = 0; i < n; i += 3) if (set[i]) pts.push(yuv(i));
    if (pts.length < 60) return null;
    const k = 14, c = Array.from({ length:k }, (_, j) => pts[(j + .5) * pts.length / k | 0].slice());
    for (let it = 0; it < 6; it++) {
      const sum = c.map(() => [0, 0, 0, 0]);
      for (const p of pts) { let best = 0, bd = 1e9; for (let j = 0; j < k; j++) { const q = c[j], d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (d < bd) { bd = d; best = j; } } const t = sum[best]; t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; t[3]++; }
      sum.forEach((t, j) => { if (t[3]) c[j] = [t[0] / t[3], t[1] / t[3], t[2] / t[3]]; });
    }
    return c;
  };
  const F = centers(deep), B = centers(far); if (!F || !B) return;
  const near = (c, p) => { let d = 1e9; for (const q of c) d = Math.min(d, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2); return Math.sqrt(d); };
  /* 바깥과 가까운 띠에서만 걷어낸다 (머리카락 속 반짝임에 구멍이 나지 않게) */
  const open = new Float32Array(n); for (let i = 0; i < n; i++) open[i] = al[i] < .3 ? 1 : 0;
  const edge = boxBlur(open, w, h, Math.max(4, Math.round(w * .028)));
  for (let i = 0; i < n; i++) {
    if (deep[i] || al[i] <= 0 || edge[i] < .08) continue;
    const p = yuv(i), df = near(F, p), db = near(B, p), t = df / (df + db + 1e-6);
    if (t > .6) al[i] *= Math.max(0, 1 - (t - .6) / .16);
  }
}
/* 뒤 흐리게: 사람 자리를 주변 색으로 메운 뒤 깊이 흐린다. 색과 밝기는 사진 그대로 */
function ownBackdrop(pic, mask, gain) {
  const w = 240, h = Math.max(8, Math.round(240 * pic.height / pic.width)), n = w * h, dp = pixels(pic, w, h), dm = pixels(mask, w, h);
  const sure = new Float32Array(n), rgb = [0, 1, 2].map(c => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = dp[i * 4 + c]; return t; });
  for (let i = 0; i < n; i++) sure[i] = dm[i * 4 + 3] < 20 ? 1 : 0;
  const clean = erodeBin(sure, w, h, 4), fill = spread(rgb, clean, w, h, [6, 16, 40, 100]);
  const plate = fill.c.map(c => boxBlur(boxBlur(c, w, h, 4), w, h, 4));
  const k = Math.pow(gain[1], 1 / 2.2);
  const out = mk(w, h), g = out.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = plate[c][i] * k; d[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  const big = mk(pic.width, pic.height), bg = big.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(out, 0, 0, big.width, big.height);
  free(out);
  return big;
}
/* 마스크에서 정수리와 머리카락 폭을 잰다 (원본 px) */
function headExtent(mask, faces, iw, ih) {
  const N = 160, d = pixels(mask, N, N), on = (x, y) => d[(y * N + x) * 4 + 3] > 128;
  let top = 1e9, x0 = 1e9, x1 = -1e9;
  for (const f of faces) {
    const l = Math.min(f[234][0], f[454][0]), r = Math.max(f[234][0], f[454][0]), fw = r - l, fh = Math.abs(f[152][1] - f[10][1]);
    const cl = v => Math.max(0, Math.min(N - 1, v | 0));
    const a = cl((l - fw * .05) / iw * N), b = cl((r + fw * .05) / iw * N);
    let t = -1;
    for (let y = cl((f[10][1] - fh * .9) / ih * N); y <= cl(f[10][1] / ih * N) && t < 0; y++) { let c = 0; for (let x = a; x <= b; x++) c += on(x, y); if (c > (b - a) * .15) t = y / N * ih; }
    top = Math.min(top, t < 0 ? f[10][1] - fh * .35 : Math.min(t, f[10][1] - fh * .12));
    for (let y = cl((f[10][1]) / ih * N); y <= cl(f[152][1] / ih * N); y++) {
      let x = cl(l / iw * N); const lim = cl((l - fw * .55) / iw * N); while (x > lim && on(x - 1, y)) x--; x0 = Math.min(x0, x / N * iw);
      x = cl(r / iw * N); const lim2 = cl((r + fw * .55) / iw * N); while (x < lim2 && on(x + 1, y)) x++; x1 = Math.max(x1, (x + 1) / N * iw);
    }
  }
  return { top, x0, x1 };
}
/* 가장자리에 묻은 옛 배경색을 걷어내기 위한 "안쪽 전경색" 지도 */
function innerColor(pic, mask) {
  const w = Math.max(32, pic.width >> 2), h = Math.max(32, pic.height >> 2), dp = pixels(pic, w, h), dm = pixels(mask, w, h);
  const W = new Float32Array(w * h), ch = [0, 1, 2].map(() => new Float32Array(w * h));
  const solid = new Float32Array(w * h); for (let i = 0; i < w * h; i++) solid[i] = dm[i * 4 + 3] > 244 ? 1 : 0;
  const deep = erodeBin(solid, w, h, 2);
  for (let i = 0; i < w * h; i++) { const v = deep[i]; W[i] = v; for (let c = 0; c < 3; c++) ch[c][i] = dp[i * 4 + c] * v; }
  const r = Math.max(2, Math.round(w * .012));
  const bw = boxBlur(boxBlur(W, w, h, r), w, h, r), bc = ch.map(a => boxBlur(boxBlur(a, w, h, r), w, h, r));
  const out = mk(w, h), g = out.getContext('2d'), id = g.createImageData(w, h), d = id.data;
  for (let i = 0; i < w * h; i++) { const q = bw[i]; for (let c = 0; c < 3; c++) d[i * 4 + c] = q > .002 ? bc[c][i] / q : 0; d[i * 4 + 3] = q > .02 ? 255 : 0; }
  g.putImageData(id, 0, 0); return out;
}
/* R: 사람 뒤의 옅고 큰 그림자, B: 가장자리 빛 번짐용 흐린 마스크 */
function shadowMap(mask) {
  const w = 160, h = Math.max(8, Math.round(160 * mask.height / mask.width)), dm = pixels(mask, w, h), a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = dm[i * 4 + 3] / 255;
  const big = boxBlur(boxBlur(boxBlur(a, w, h, 8), w, h, 8), w, h, 8), edge = boxBlur(a, w, h, 2);
  const out = mk(w, h), g = out.getContext('2d'), id = g.createImageData(w, h), d = id.data;
  const at = (f, x, y) => f[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d[i] = at(big, x - 7, y - 5) * 255; d[i + 2] = edge[y * w + x] * 255; d[i + 3] = 255; }
  g.putImageData(id, 0, 0); return out;
}
/* ---------- 합성: 보정된 사람을 배경 위에 (보정 자체는 beauty.js) ---------- */
const FS_COMP = `precision highp float;varying vec2 v;uniform sampler2D uTex,uMask,uInner,uBg,uShadow;uniform vec2 uRes;
uniform float uComp,uDecon,uMatte,uShade,uWrap;
void main(){vec2 u=v;vec2 px=1./uRes;vec3 c=texture2D(uTex,u).rgb;float a=1.;
  if(uComp>.5){a=texture2D(uMask,u).a;
    if(uMatte>.5){
      /* 정밀 알파는 그대로 두고 가장자리 색만 모델의 전경색 쪽으로 */
      if(uDecon>.5){vec4 f=texture2D(uInner,u);c=clamp(c+(f.rgb-.50196)*2.*f.a*clamp((1.-a)*3.,0.,1.),0.,1.);}}
    else{
      /* 조인트 업샘플: 색이 비슷한 이웃의 마스크 값을 따른다 */
      vec2 r=vec2(max(2.,uRes.x*.008))/uRes;float sa=a,sw=1.;
      for(int i=0;i<16;i++){float fi=float(i)*.392699;vec2 o=u+vec2(cos(fi),sin(fi))*r*(mod(float(i),2.)<.5?1.:.55);vec3 d=texture2D(uTex,o).rgb-c;float w=.15+exp(-dot(d,d)*20.);sa+=texture2D(uMask,o).a*w;sw+=w;}
      a=smoothstep(.4,.88,sa/sw);
      if(uDecon>.5){float lo=a;vec2 q=vec2(max(3.,uRes.x*.0032))/uRes;for(int i=0;i<8;i++){float fi=float(i)*.785398;lo=min(lo,texture2D(uMask,u+vec2(cos(fi),sin(fi))*q).a);}
        if(lo<.9){vec4 in_=texture2D(uInner,u);c=mix(c,in_.rgb,in_.a*clamp((1.-lo)*1.6,0.,1.));}}}
    vec3 sh=texture2D(uShadow,u).rgb;vec3 bg=texture2D(uBg,v).rgb;
    bg*=1.-uShade*sh.r*(1.-a);
    float edge=clamp((1.-sh.b)*1.7,0.,1.)*uWrap*a;c=mix(c,bg,edge);
    c=mix(bg,c,a);}
  gl_FragColor=vec4(c,1.);}`;
const FS_LOOK = `precision highp float;varying vec2 v;uniform sampler2D uTex;
${FILM_GLSL}
void main(){gl_FragColor=vec4(film(texture2D(uTex,v).rgb,v),1.);}`;

const EMPTY = mk(2, 2);
/* img 에 필름 색감을 입혀 GLX.cv 에 그린다 */
function look(filmId, img, o = {}) {
  const w = img.width, h = img.height, gl = GLX.gl, pr = GLX.program('look', FS_LOOK);
  GLX.begin(w, h); gl.useProgram(pr.p); gl.disable(gl.BLEND);
  GLX.texture(0, img); gl.uniform1i(pr.u('uTex'), 0);
  filmUniforms(pr, filmId, { ...o, flat:false, w, h });
  GLX.quad();
}

/* ---------- 자르기: 상반신. 머리(머리카락 포함)가 칸 높이의 46%(가로 칸 56%), 정수리 위 여백 11~15% ---------- */
function cropRect(sw, sh, aspect, faces, head) {
  let w = sw, h = sw / aspect;
  if (h > sh) { h = sh; w = sh * aspect; }
  if (!faces || !faces.length) return { x:(sw - w) / 2, y:Math.max(0, Math.min(sh - h, sh * .46 - h / 2)), w, h };
  const xs = faces.flatMap(f => [f[234][0], f[454][0]]), chin = Math.max(...faces.map(f => f[152][1]));
  const fh = Math.max(...faces.map(f => Math.abs(f[152][1] - f[10][1])));
  const group = faces.length > 1, fw = Math.max(...faces.map(f => Math.abs(f[454][0] - f[234][0])));
  const top = head ? head.top : Math.min(...faces.map(f => f[10][1])) - fh * .35;
  const fx0 = Math.min(...xs), fx1 = Math.max(...xs);
  const x0 = head ? Math.min(head.x0, fx0) : fx0 - (group ? fw * .35 : (fx1 - fx0) * .2), x1 = head ? Math.max(head.x1, fx1) : fx1 + (group ? fw * .35 : (fx1 - fx0) * .2);
  const headH = chin - top;
  const tall = aspect < 1;
  const nh = Math.max(headH / (group ? (tall ? .56 : .62) : (tall ? .46 : .56)), (x1 - x0) * (group ? 1.08 : 1.14) / aspect);
  if (nh < h) { h = nh; w = h * aspect; }
  let cx = (fx0 + fx1) / 2 * .6 + (x0 + x1) / 2 * .4;
  if (group) cx = w >= x1 - x0 ? Math.max(x1 - w / 2, Math.min(x0 + w / 2, cx)) : (x0 + x1) / 2;
  /* 여럿인데 칸 폭이 모자라면: 칸은 사진으로 꽉 채우고, 온전히 들어오는 얼굴이 가장 많은 자리를 고른다 */
  if (group && fx1 - fx0 > w) {
    const mid = (fx0 + fx1) / 2, inside = l => faces.filter(f => Math.min(f[234][0], f[454][0]) >= l - 1 && Math.max(f[234][0], f[454][0]) <= l + w + 1).length;
    const lefts = faces.flatMap(f => [Math.min(f[234][0], f[454][0]) - fw * .1, Math.max(f[234][0], f[454][0]) + fw * .1 - w]).concat(mid - w / 2).map(l => Math.max(0, Math.min(sw - w, l)));
    cx = lefts.sort((p, q) => inside(q) - inside(p) || Math.abs(p + w / 2 - mid) - Math.abs(q + w / 2 - mid))[0] + w / 2;
  }
  const y = h > sh ? sh - h : Math.max(0, Math.min(sh - h, top - h * (group ? .1 : tall ? .15 : .11)));
  return { x:Math.max(0, Math.min(sw - w, cx - w / 2)), y, w, h };
}
/* 항공샷: 머리가 렌즈 가까이 크게 오도록 자른다.
   정수리(top)·얼굴 폭(fw)·턱(chin)·몸 아래 끝(bottom)을 원본 px 로. 얼굴을 모르면 사람 마스크 범위로 잡는다 */
/* 실시간 화면에서는 머리 위치를 지수 평활(약 0.25초)해 흔들림을 줄인다 */
let boxEma = null;
function smoothBox(b) {
  const t = performance.now(), o = boxEma;
  if (o && t - o.t < 800) { const k = 1 - Math.exp(-(t - o.t) / 250); for (const p in b) b[p] = o.b[p] + (b[p] - o.b[p]) * k; }
  boxEma = { b, t }; return b;
}
function headBox(src) {
  const N = 96, c = mk(N, N), g = c.getContext('2d', { willReadFrequently:true }), W = src.img.width, H = src.img.height;
  g.drawImage(src.mask, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data, on = (x, y) => d[(y * N + x) * 4 + 3] > 128;
  /* y 줄에서 x 를 품은(없으면 가장 가까운) 이어진 구간. 옆에 든 손은 빼기 위해 */
  const run = (y, x) => { let best = null, dist = 1e9; for (let a = 0; a < N; a++) { if (!on(a, y)) continue; let b = a; while (b + 1 < N && on(b + 1, y)) b++; const k = x < a ? a - x : x > b ? x - b : 0; if (k < dist) { dist = k; best = [a, b]; } a = b; } return best; };
  const faces = src.faces || [];
  let fx0, fx1, fy0, fy1, one = 0;
  if (faces.length) {
    const xs = faces.flatMap(p => [p[234][0], p[454][0]]), ys = faces.flatMap(p => [p[10][1], p[152][1]]);
    fx0 = Math.min(...xs); fx1 = Math.max(...xs); fy0 = Math.min(...ys); fy1 = Math.max(...ys);
    one = Math.max(...faces.map(p => Math.abs(p[454][0] - p[234][0])));
  }
  const lo = faces.length ? Math.max(0, fx0 / W * N | 0) : 0, hi = faces.length ? Math.min(N - 1, fx1 / W * N | 0) : N - 1;
  let top = -1, mid = 0;
  for (let y = 0; y < N && top < 0; y++) { let s = 0, n = 0; for (let x = lo; x <= hi; x++) if (on(x, y)) { s += x; n++; } if (n > 1) { top = y; mid = Math.round(s / n); } }
  if (top < 0 && !faces.length) return null;
  /* 머리 폭: 정수리에서 폭의 절반쯤 내려올 때까지 가장 넓은 곳 */
  let wide = 0;
  if (top >= 0) for (let y = top, x = mid; y < N; y++) { const s = run(y, x); if (!s) break; wide = Math.max(wide, s[1] - s[0] + 1); if ((y - top) / N * H >= .55 * wide / N * W) break; }
  const hw = wide / N * W;
  const fw = one || Math.max(W * .08, hw * .74);
  const crown = top < 0 ? fy0 - (fy1 - fy0) * .35 : top / N * H;
  const cx = faces.length ? (fx0 + fx1) / 2 : (mid + .5) / N * W;
  let bottom = top;
  for (let y = Math.max(0, top), x = cx / W * N | 0; y < N; y++) { const s = run(y, x); if (s && s[1] - s[0] + 1 >= wide * .7) bottom = y; }
  return { cx, fw, span:faces.length ? fx1 - fx0 : 0, top:faces.length ? Math.min(crown, fy0 - (fy1 - fy0) * .12) : crown,
    chin:faces.length ? fy1 : crown + fw * 1.6, bottom:(bottom + 1) / N * H };
}
/* 눈·눈썹·입술 (고노출에서 살릴 부분) */
const EYE_R = [33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246], EYE_L = [362,382,381,380,374,373,390,249,263,466,388,387,386,385,384,398];
const BROW_R = [70,63,105,66,107,55,65,52,53,46], BROW_L = [336,296,334,293,300,276,283,282,295,285];
const LIPS = [61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185];
const MOUTH_IN = [78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191];
const OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
function path(g, f, ids, sx = 1, ox = 0, oy = 0, close = true) {
  g.beginPath(); ids.forEach((i, n) => { const x = (f[i][0] - ox) * sx, y = (f[i][1] - oy) * sx; n ? g.lineTo(x, y) : g.moveTo(x, y); }); if (close) g.closePath();
}
/* ---------- 컷 한 장 그리기 ----------
   src: {img(canvas|video), mask(canvas|null), faces(px 좌표), isSample, live}. o: film, beauty, rect, flat(보정만), noDeco, strength, seed
   img 가 Retouch.apply 를 거친 것이면 .beauty(옮겨진 얼굴 점·막대 값·마스크 변형)를 쓴다 */
function renderCut(boothId, src, w, h, o = {}) {
  w = Math.round(w); h = Math.round(h);
  if (boothId === 'classic' || boothId === 'basic') boothId = 'studio';
  if (boothId === 'aerial' && !o.flat) return aerialCut(src, w, h, o);
  const info = src.img.beauty || {}, faces = info.faces || src.faces || [], live = !!src.live;
  const filmId = o.film || opts.film || boothById(boothId).film;
  const iw = src.img.videoWidth || src.img.width, ih = src.img.videoHeight || src.img.height;
  const rect = o.rect || cropRect(iw, ih, w / h, faces);
  const k = w / rect.w;
  const pick = backdropOf(boothId), comp = !o.flat && !!src.mask && pick !== 'own' && !(src.isSample && opts.bg == null);
  const out = mk(w, h), g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
  if (live && GLX.ok && !src.isSample) {
    let bg = null;
    if (comp) bg = pick === 'blur' ? soft(frameOf(src.img, rect, w, h), 14) : background(pick, w, h);
    g.drawImage(Beauty.live(src, w, h, { ...o, rect, bg, film:filmId }), 0, 0);
    if (!o.flat && !o.noDeco) decorate(g, filmId, w, h, o);
    return out;
  }
  /* 원본에서 칸 크기로 옮겨 그린다. 절반 넘게 줄일 때는 반씩 줄여 자글거림(계단 잡음)을 막는다 */
  const take = im => {
    const c = mk(w, h), cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high';
    const W = im.videoWidth || im.width, z0 = k * iw / W; let s = im, z = 1;
    while (z0 * z < .5 && (s.width || W) > 64) { const t = mk((s.videoWidth || s.width) / 2, (s.videoHeight || s.height) / 2), tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(s, 0, 0, t.width, t.height); if (s !== im) free(s); s = t; z *= 2; }
    cg.drawImage(s, -rect.x * k, -rect.y * k, iw * k, ih * k); if (s !== im) free(s); return c;
  };
  const raw = take(src.img);
  const cf = faces.map(f => f.map(p => [(p[0] - rect.x) * k, (p[1] - rect.y) * k]));
  /* 1) 보정 (그림 샘플은 손대지 않는다) */
  const pic = src.isSample ? raw : Beauty.process(raw, cf, { beauty:o.beauty, user:info.user, live });
  if (pic !== raw) free(raw);
  const rawMask = src.mask ? (info.warp ? info.warp(src.mask) : src.mask) : null;
  const mask = comp ? take(rawMask) : null;
  if (!GLX.ok || o.flat) { g.drawImage(pic, 0, 0); free(pic, mask); return out; }
  const str = o.strength ?? opts.strength;
  /* 2) 배경 합성 */
  let base = pic, inner = EMPTY, shad = EMPTY, bg = EMPTY;
  if (comp) {
    bg = pick === 'blur' ? ownBackdrop(pic, mask, [1, 1, 1]) : background(pick, w, h);
    const matte = !!src.mask.matte || !!src.isSample, fgr = matte && src.mask.fgr;
    const decon = !src.isSample && (!matte || !!fgr);
    inner = fgr ? take(fgr) : decon && !matte ? innerColor(pic, mask) : EMPTY; shad = shadowMap(mask);
    const gl = GLX.gl, pr = GLX.program('comp', FS_COMP);
    GLX.begin(w, h); gl.useProgram(pr.p); gl.disable(gl.BLEND);
    GLX.texture(0, pic); GLX.texture(1, mask); GLX.texture(2, inner); GLX.texture(3, bg); GLX.texture(4, shad);
    ['uTex','uMask','uInner','uBg','uShadow'].forEach((n, i) => gl.uniform1i(pr.u(n), i));
    gl.uniform2f(pr.u('uRes'), w, h);
    gl.uniform1f(pr.u('uComp'), 1); gl.uniform1f(pr.u('uDecon'), decon ? 1 : 0); gl.uniform1f(pr.u('uMatte'), matte ? 1 : 0);
    gl.uniform1f(pr.u('uShade'), pick === 'blur' ? 0 : .11); gl.uniform1f(pr.u('uWrap'), pick === 'blur' ? 0 : .12);
    GLX.quad();
    base = mk(w, h); base.getContext('2d').drawImage(GLX.cv, 0, 0);
  }
  /* 3) 필름 */
  look(filmId, base, { ...o, strength:str });
  g.drawImage(GLX.cv, 0, 0, w, h, 0, 0, w, h);
  if (base !== pic) free(base);
  free(pic, mask, inner, shad); if (pick === 'blur' && comp) free(bg);
  if (!o.noDeco) decorate(g, filmId, w, h, o);
  return out;
}
function frameOf(im, r, w, h) { const c = mk(w, h); c.getContext('2d').drawImage(im, r.x, r.y, r.w, r.h, 0, 0, w, h); return c; }

/* 컷 위에 얹는 것: 옛 영화 필름의 테두리와 자막뿐 */
function decorate(g, filmId, w, h, o) {
  if (filmId !== 'movie') return;
  const m = Math.min(w, h), e = m * .016;
  g.fillStyle = '#0b0a09'; g.beginPath(); g.rect(0, 0, w, h); g.roundRect(e, e, w - e * 2, h - e * 2, m * .05); g.fill('evenodd');
  const text = o.subtitle ?? (typeof subtitleFor === 'function' ? subtitleFor(o.cut || 0) : opts.subtitle);
  if (text) {
    let fs = m * .06; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (;;) { g.font = `500 ${fs}px CKSans,sans-serif`; if (g.measureText(text).width < w * .84 || fs < 6) break; fs *= .93; }
    const ty = h - m * .09;
    g.save(); g.lineJoin = 'round'; g.lineWidth = fs * .14; g.strokeStyle = 'rgba(0,0,0,.75)'; g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = fs * .25; g.shadowOffsetY = fs * .08; g.strokeText(text, w / 2, ty); g.shadowColor = 'transparent'; g.fillStyle = '#fbf5e4'; g.fillText(text, w / 2, ty); g.restore();
  }
}
