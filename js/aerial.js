/* ---------- 항공샷: 단색 상자 위에, 찍힌 그대로의 사람을 얹는다 ---------- */
const imgCache = {};
function loadImg(src) {
  return imgCache[src] || (imgCache[src] = new Promise(ok => { const im = new Image(); im.onload = () => { imgCache[src].im = im; ok(im); }; im.onerror = () => ok(null); im.src = src; }));
}
const imgNow = src => { loadImg(src); return imgCache[src].im || null; };
/* 상자: assets/cube*.jpg(중립 회색 명암)에 상자색을 곱한다. 없으면 셰이더로 세 면을 그린다 */
const FS_BOX = `precision highp float;varying vec2 v;uniform sampler2D uTex;uniform vec3 uCol;uniform vec4 uCrop;uniform vec2 uRes;uniform float uImg,uRef,uCorner;
${GLSL_DITHER}
void main(){float s;
  if(uImg>.5){float g=dot(texture2D(uTex,uCrop.xy+v*uCrop.zw).rgb,vec3(.299,.587,.114));s=g/uRef;}
  else{float asp=uRes.y/uRes.x;vec2 p=vec2(v.x-.5,(v.y-uCorner)*asp);float soft=1.5/uRes.x;
    float edge=abs(p.x)*.56;float fl=smoothstep(-soft,soft,p.y-edge);
    float rightW=smoothstep(-soft,soft,p.x);
    float wall=mix(.99,.86,rightW)*(.93+.1*smoothstep(-.9,0.,p.y-edge));
    float floorS=1.09-.06*smoothstep(.2,1.,length(p-vec2(0.,.5)));
    s=mix(wall,floorS,fl);
    float dEdge=abs(p.y-edge)*.87;float dV=p.y<0.?abs(p.x):1.;
    s*=1.-.13*exp(-dEdge/.045)-.11*exp(-dV/.05)*(1.-fl);}
  vec3 c=uCol*min(s,1.)+(vec3(1.)-uCol)*clamp(s-1.,0.,.5)*.55;
  gl_FragColor=vec4(c+dith(),1.);}`;
const cubeSpot = (name, fallback, W, H) => {
  const c = window.__SCENE && window.__SCENE.cube, p = c && (c[name] || (c.cube && c.cube[name]));
  return !p ? fallback : p[0] > 1 || p[1] > 1 ? [p[0] / W, p[1] / H] : p;
};
const boxCache = new Map();
function boxPlate(hex, w, h) {
  const im = imgNow(w / h > .9 ? 'assets/cube_sq.jpg' : 'assets/cube.jpg') || imgNow('assets/cube.jpg');
  const key = [hex, w, h, !!im].join();
  if (boxCache.has(key)) return boxCache.get(key);
  const c = mk(w, h), g = c.getContext('2d');
  if (GLX.ok) {
    const gl = GLX.gl, pr = GLX.program('box', FS_BOX);
    let crop = [0, 0, 1, 1], ref = 1;
    if (im) {
      const a = w / h, cw = Math.min(im.width, im.height * a), ch = cw / a;
      crop = [(im.width - cw) / 2 / im.width, (im.height - ch) / 2 / im.height, cw / im.width, ch / im.height];
      const d = pixels(im, 16, 16); let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114; ref = Math.max(.2, s / 256 / 255);
    }
    GLX.begin(c.width, c.height); gl.useProgram(pr.p); gl.disable(gl.BLEND);
    GLX.texture(0, im || EMPTY); gl.uniform1i(pr.u('uTex'), 0);
    gl.uniform3f(pr.u('uCol'), ...hexRGB(hex)); gl.uniform4f(pr.u('uCrop'), ...crop); gl.uniform2f(pr.u('uRes'), c.width, c.height);
    gl.uniform1f(pr.u('uImg'), im ? 1 : 0); gl.uniform1f(pr.u('uRef'), ref); gl.uniform1f(pr.u('uCorner'), .3);
    GLX.quad(); g.drawImage(GLX.cv, 0, 0);
  } else { g.fillStyle = hex; g.fillRect(0, 0, c.width, c.height); }
  if (boxCache.size >= 4) { const [k, old] = boxCache.entries().next().value; boxCache.delete(k); free(old); }
  boxCache.set(key, c); return c;
}
/* 마스크에서 사람이 차지한 범위 (원본 px) */
function maskBounds(mask, W, H) {
  const N = 128, d = pixels(mask, N, N), col = new Int32Array(N), row = new Int32Array(N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (d[(y * N + x) * 4 + 3] > 128) { col[x]++; row[y]++; }
  const first = a => a.findIndex(v => v > 1), last = a => { for (let i = N - 1; i >= 0; i--) if (a[i] > 1) return i; return -1; };
  if (first(row) < 0) return null;
  return { x0:first(col) / N * W, x1:(last(col) + 1) / N * W, y0:first(row) / N * H, y1:(last(row) + 1) / N * H };
}
let placeEma = null;
/* 원본 px -> 칸(0..1). 비틀지 않고 크기와 위치만 정한다. 잘린 가장자리는 칸 밖/끝까지 이어진다 */
function aerialMap(src, w = 1000, h = 1000) {
  if (!src.mask) return null;
  const W = src.img.width, H = src.img.height, b = maskBounds(src.mask, W, H);
  if (!b) return null;
  const faces = src.faces || [], head = faces.length ? null : (src._box || headBox(src));
  const faceH = faces.length ? Math.max(...faces.map(f => Math.abs(f[152][1] - f[10][1]))) : head ? head.fw * 1.3 : (b.y1 - b.y0) * .25;
  const headCx = faces.length ? faces.reduce((s, f) => s + (f[234][0] + f[454][0]) / 2, 0) / faces.length : head ? head.cx : (b.x0 + b.x1) / 2;
  const cutB = b.y1 > H * .975, cutT = b.y0 < H * .02, cutL = b.x0 < W * .02, cutR = b.x1 > W * .98, full = !cutB;
  const spot = cubeSpot('floorCenter', [.5, .72], 1600, w / h > .9 ? 1600 : 2000), feet = Math.max(.72, Math.min(.92, spot[1])) * h;
  let s, ox, oy;
  if (full) {                                     /* 전신: 발을 바닥 중심에 */
    s = (feet - h * .12) / (b.y1 - b.y0);
    if (!cutL && !cutR) s = Math.min(s, w * .9 / (b.x1 - b.x0));
  } else {
    /* 상반신: 정수리 위 15%, 얼굴 가운데가 위에서 1/3, 몸은 아래 가장자리 밖으로 */
    const faceCy = faces.length ? faces.reduce((t, f) => t + (f[10][1] + f[152][1]) / 2, 0) / faces.length : b.y0 + faceH * .9;
    const reach = h * .85 / (H - b.y0);           /* 이보다 작으면 아래가 뜬다 */
    s = Math.max(reach, Math.min((1 / 3 - .15) * h / Math.max(1, faceCy - b.y0), h * .42 / faceH));
    /* 여럿이면 몸은 좌우로 잘려도 얼굴은 모두 들어오게, 혼자면 몸 폭에 맞추되 아래가 뜨지 않게 */
    if (faces.length > 1) { const xs = faces.flatMap(f => [f[234][0], f[454][0]]), fw = Math.max(...faces.map(f => Math.abs(f[454][0] - f[234][0]))); s = Math.min(s, w * .98 / (Math.max(...xs) - Math.min(...xs) + fw * .5)); }
    else if (!cutL && !cutR) s = Math.max(reach, Math.min(s, w * .96 / (b.x1 - b.x0)));
  }
  if (cutL && cutR) s = Math.max(s, w / W);
  if (cutB && cutT) s = Math.max(s, h / H);
  ox = w / 2 - (full ? (b.x0 + b.x1) / 2 : headCx) * s;
  if (cutL) ox = Math.min(ox, 0);
  if (cutR) ox = Math.max(ox, w - W * s);
  oy = full ? feet - b.y1 * s : cutT ? h - H * s : Math.max(h - H * s, h * .15 - b.y0 * s);
  if (src.live) {
    const t = performance.now(), o = placeEma;
    if (o && t - o.t < 800 && o.w === w && o.h === h) { const k = 1 - Math.exp(-(t - o.t) / 250); s = o.s + (s - o.s) * k; ox = o.ox + (ox - o.ox) * k; oy = o.oy + (oy - o.oy) * k; }
    placeEma = { t, w, h, s, ox, oy };
  }
  return { map:p => [(p[0] * s + ox) / w, (p[1] * s + oy) / h], s, ox, oy, full, bounds:b, box:head };
}
/* 칸 크기의 투명한 층에 사람만. 보정은 불투명한 그림에 한 뒤 알파를 다시 씌운다 */
function personLayer(src, A, w, h, o) {
  const info = src.img.beauty || {}, faces = info.faces || src.faces || [];
  const cut = Matte.cutout(src.img, src.mask), dw = src.img.width * A.s, dh = src.img.height * A.s;
  const flat = mk(w, h), g = flat.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(src.img, A.ox, A.oy, dw, dh); g.drawImage(cut, A.ox, A.oy, dw, dh);
  const pic = src.isSample ? flat : Beauty.process(flat, faces.map(f => f.map(p => [p[0] * A.s + A.ox, p[1] * A.s + A.oy])), { beauty:o.beauty, user:info.user, live:!!src.live });
  const out = mk(w, h), og = out.getContext('2d'); og.imageSmoothingQuality = 'high';
  og.drawImage(pic, 0, 0); og.globalCompositeOperation = 'destination-in'; og.drawImage(cut, A.ox, A.oy, dw, dh); og.globalCompositeOperation = 'source-over';
  free(flat); if (pic !== flat) free(pic);
  return out;
}
function aerialCut(src, w, h, o = {}) {
  const c = mk(w, h), g = c.getContext('2d'), hex = ROOMS[opts.room][0]; g.imageSmoothingQuality = 'high';
  g.drawImage(boxPlate(hex, c.width, c.height), 0, 0);
  if (src.isSample && src.rendered) { const S = Math.max(w, h); g.drawImage(src.img, (w - S) / 2, (h - S) / 2, S, S); return c; }
  const A = aerialMap(src, c.width, c.height);
  if (!A) {
    /* 아직 사람을 못 따냈으면 찍은 사진을 그대로 */
    const r = cropRect(src.img.width, src.img.height, w / h, src.faces);
    g.drawImage(src.img, r.x, r.y, r.w, r.h, 0, 0, w, h); return c;
  }
  const person = personLayer(src, A, c.width, c.height, o);
  const sil = mk(w / 6, h / 6), sg = sil.getContext('2d'); sg.drawImage(person, 0, 0, sil.width, sil.height); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#000'; sg.fillRect(0, 0, sil.width, sil.height);
  const wide = soft(sil, 4), near = soft(sil, 2);
  g.globalAlpha = .2; g.drawImage(wide, w * .035, h * .03, w, h);
  g.globalAlpha = .18; g.drawImage(near, w * .006, h * .008, w, h); g.globalAlpha = 1;
  if (A.full) {
    const [fx, fy] = A.map([(A.bounds.x0 + A.bounds.x1) / 2, A.bounds.y1]), rx = Math.max(w * .12, (A.bounds.x1 - A.bounds.x0) * A.s * .55);
    g.save(); g.translate(fx * w, fy * h); g.scale(1, .26); const r = g.createRadialGradient(0, 0, 0, 0, 0, rx); r.addColorStop(0, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
  }
  /* 바닥에서 되비치는 상자색을 아래쪽에만 약하게 */
  const pg = person.getContext('2d'), n = parseInt(hex.slice(1), 16), rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
  const l = pg.createLinearGradient(0, h, 0, h * .55); l.addColorStop(0, `rgba(${rgb},.12)`); l.addColorStop(1, `rgba(${rgb},0)`);
  pg.globalCompositeOperation = 'source-atop'; pg.fillStyle = l; pg.fillRect(0, 0, w, h); pg.globalCompositeOperation = 'source-over';
  g.drawImage(person, 0, 0);
  free(person, sil, wide, near);
  const filmId = o.film || opts.film || 'clean';
  if (filmId !== 'clean' && GLX.ok) { look(filmId, c, o); g.drawImage(GLX.cv, 0, 0, w, h, 0, 0, w, h); }
  if (!o.noDeco) decorate(g, filmId, w, h, o);
  return c;
}
