/* ---------- 액자 v6: 단위는 인화 픽셀(600dpi). 엔진의 mk, rng 를 쓴다 ----------
   부르는 순서: drawFrame → 칸에 사진 → drawFooter (사진 위 꾸밈 drawOverlay 는 drawFooter 가 알아서 부른다.
   따로 불렀다면 drawFooter 는 건너뛴다) */
/* 안쪽 도구 이름이 다른 파일과 겹치지 않게 감싼다. 밖에는 아래 목록만 내놓는다 */
const { LAYOUTS, DESIGN_CATS, DESIGNS, DESIGN_BY, FRAMES, PATTERNS, FRAME_COLORS, DEFAULT_COLORS, FRAME_SHAPES, FRAME_OPT, FRAME_FONT, frameInk, frameStyle, plan, cellAspect, frameNeed, drawFrame, drawOverlay, drawFooter, frameThumb, frameFonts, frameText, frameWrap, frameDay, stripSheet } = (() => {
const LAYOUTS = [['v4','세로 네컷'],['g22','2x2'],['g23','여섯 컷'],['h4','가로 2x2'],['v4x2','두 줄 인화'],['v3','세 컷'],['b13','큰 1 + 작은 3'],['one','한 컷'],['z4','엇갈린 네컷']];
const DESIGN_CATS = [['basic','기본'],['film','필름·카메라'],['paper','종이·인쇄'],['pattern','패턴'],['ribbon','리본·레이스'],['screen','화면'],['season','계절·기념일'],['over','사진 위 꾸밈']];
const DESIGNS = [];
const PAINT = {};
/* paper 바탕색, ink/soft 글자색, top 글자 띠가 위, fixed 글자가 따로 된 바탕 위라 색을 바꿔도 그대로,
   inset 칸 안쪽으로 사진을 줄이는 비율(칸 너비 기준 좌,상,우,하), m 여백, radius 사진 모서리, f 쓰는 글꼴 */
function addDesign(cat, id, name, o, bg, foot, over) {
  const d = { id, name, cat, paper:'#fbfaf8', ink:'#1f1e21', soft:'#6c696c', top:false, f:[], ...o };
  DESIGNS.push(d); PAINT[id] = { bg, foot, over };
}

/* ===== 그리기 도구 (모두 인화 픽셀 좌표, g 는 scale(s) 된 상태) ===== */
let FZ = 1; /* 지금 배율: 그림자는 변환을 안 따라가서 곱해 준다 */
const TAU = Math.PI * 2;
function frameInk(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) > 140 ? '#232325' : '#efeee9'; }
const isLight = hex => frameInk(hex) === '#232325';
/* k>0 밝게, k<0 어둡게 */
function shade(hex, k, a = 1) { const n = parseInt(hex.slice(1), 16), t = k > 0 ? 255 : 0, q = Math.abs(k); const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (t - v) * q)); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
const fbox = (g, x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
const rbox = (g, x, y, w, h, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const sbox = (g, x, y, w, h, color, lw, r = 0) => { g.strokeStyle = color; g.lineWidth = lw; g.beginPath(); r ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.stroke(); };
const dot = (g, x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const line = (g, x1, y1, x2, y2, color, lw) => { g.strokeStyle = color; g.lineWidth = lw; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
function shadow(g, blur, dy, color = 'rgba(0,0,0,.3)') { g.shadowColor = color; g.shadowBlur = blur * FZ; g.shadowOffsetY = dy * FZ; g.shadowOffsetX = 0; }
const noShadow = g => { g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetY = 0; };
function lin(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => Array.isArray(c) ? gr.addColorStop(c[0], c[1]) : gr.addColorStop(i / (stops.length - 1), c)); return gr; }
function rad(g, x, y, r0, r1, stops) { const gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((c, i) => Array.isArray(c) ? gr.addColorStop(c[0], c[1]) : gr.addColorStop(i / (stops.length - 1), c)); return gr; }

const TILES = new Map();
function tile(key, w, h, fn) {
  let t = TILES.get(key);
  if (!t) { t = mk(w, h); fn(t.getContext('2d'), w, h); TILES.set(key, t); if (TILES.size > 60) TILES.delete(TILES.keys().next().value); }
  return t;
}
/* 무늬 타일을 인화 좌표에 깐다. k 는 타일 1px 이 인화 몇 px 인지 */
function tiled(g, t, x, y, w, h, k = 1) { const p = g.createPattern(t, 'repeat'); if (k !== 1) p.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0])); g.fillStyle = p; g.fillRect(x, y, w, h); }
function grain(c, a = 1, x = 0, y = 0, w = c.W, h = c.H) {
  if (FZ < .12) return; /* 작은 그림에서는 안 보인다 */
  const t = tile('grain', 256, 256, (q, W, H) => {
    const r = rng(11), im = q.createImageData(W, H), p = im.data;
    for (let i = 0; i < p.length; i += 4) { const v = r(); p[i] = p[i + 1] = p[i + 2] = v < .5 ? 0 : 255; p[i + 3] = Math.abs(v - .5) * 34; }
    q.putImageData(im, 0, 0);
    for (let i = 0; i < 260; i++) { q.strokeStyle = `rgba(${r() < .5 ? '90,70,50' : '255,255,255'},.14)`; q.lineWidth = .8; const X = r() * W, Y = r() * H, a2 = r() * TAU, l = 3 + r() * 9; q.beginPath(); q.moveTo(X, Y); q.quadraticCurveTo(X + Math.cos(a2) * l, Y, X + Math.cos(a2) * l, Y + Math.sin(a2) * l); q.stroke(); }
  });
  c.g.save(); c.g.globalAlpha = a; tiled(c.g, t, x, y, w, h, 2); c.g.restore();
}
function paperFill(c, color = c.d.paper, ga = 1) { fbox(c.g, 0, 0, c.W, c.H, color); grain(c, ga); }
function vignette(c, a = .18) { const g = c.g; fbox(g, 0, 0, c.W, c.H, rad(g, c.W / 2, c.H / 2, Math.min(c.W, c.H) * .3, Math.hypot(c.W, c.H) * .56, ['rgba(0,0,0,0)', `rgba(0,0,0,${a})`])); }
/* 사진 둘레 테두리(종이 띠) */
function mats(c, color, t, sh = 0, r = 0) {
  const g = c.g; g.save(); if (sh) shadow(g, sh, sh * .35, 'rgba(0,0,0,.28)');
  for (const [x, y, w, h] of c.cells) rbox(g, x - t, y - t, w + t * 2, h + t * 2, r, color);
  g.restore();
}
function hair(c, color, off, lw = 3) { for (const [x, y, w, h] of c.cells) sbox(c.g, x - off, y - off, w + off * 2, h + off * 2, color, lw); }
/* 장식 막대 (바코드 모양) */
function bars(g, x, y, w, h, color, vertical = false, seed = 7) {
  g.fillStyle = color; const r = rng(seed), len = vertical ? h : w, u = len / 90; let p = 0;
  while (p < len - u * 2) { const t = u * (r() < .3 ? 2.2 : .8); vertical ? g.fillRect(x, y + p, w, t) : g.fillRect(x + p, y, t, h); p += t + u * (r() < .25 ? 1.8 : .9); }
}
function heartPath(g, x, y, r) { g.beginPath(); g.moveTo(x, y + r * .9); g.bezierCurveTo(x - r * 1.5, y - r * .05, x - r * .9, y - r * 1.15, x, y - r * .42); g.bezierCurveTo(x + r * .9, y - r * 1.15, x + r * 1.5, y - r * .05, x, y + r * .9); g.closePath(); }
/* 네 갈래 반짝임 (가늘고 뾰족하게) */
function glint(g, x, y, r, color = '#fff', glow = true) {
  g.save();
  if (glow) dot(g, x, y, r * .9, rad(g, x, y, 0, r * .9, ['rgba(255,255,255,.55)', 'rgba(255,255,255,0)']));
  g.fillStyle = color; g.beginPath(); g.moveTo(x, y - r);
  for (const [cx, cy, ex, ey] of [[0, 0, r * .62, 0], [0, 0, 0, r], [0, 0, -r * .62, 0], [0, 0, 0, -r]]) g.quadraticCurveTo(x + cx + Math.sign(ex || 0) * r * .05, y + cy, x + ex, y + ey);
  g.fill(); g.restore();
}
function petalPath(g, len, wid) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wid, -len * .15, wid * .95, -len * .9, wid * .28, -len); g.lineTo(0, -len * .86); g.lineTo(-wid * .28, -len); g.bezierCurveTo(-wid * .95, -len * .9, -wid, -len * .15, 0, 0); g.closePath(); }
function petal(g, x, y, len, ang, c1 = '#f6c6d2', c2 = '#fdeef1', squash = 1) { g.save(); g.translate(x, y); g.rotate(ang); g.scale(squash, 1); petalPath(g, len, len * .48); g.fillStyle = lin(g, 0, 0, 0, -len, [c1, c2]); g.fill(); g.restore(); }
function blossom(g, x, y, r, ang = 0) {
  for (let i = 0; i < 5; i++) petal(g, x, y, r, ang + i * TAU / 5, '#e99ab0', '#fbe3e9');
  dot(g, x, y, r * .13, '#c4627c');
  for (let i = 0; i < 7; i++) { const a = ang + i * TAU / 7, X = x + Math.cos(a) * r * .34, Y = y + Math.sin(a) * r * .34; line(g, x, y, X, Y, 'rgba(160,70,95,.55)', r * .025); dot(g, X, Y, r * .04, '#e7b65a'); }
}
function leaf(g, x, y, len, ang, color) {
  g.save(); g.translate(x, y); g.rotate(ang); shadow(g, len * .08, len * .04, 'rgba(60,30,10,.25)');
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * .45, -len * .2, len * .4, -len * .75, 0, -len); g.bezierCurveTo(-len * .4, -len * .75, -len * .45, -len * .2, 0, 0);
  g.fillStyle = lin(g, -len * .3, 0, len * .3, -len, [shade(color, .18), color, shade(color, -.22)]); g.fill(); noShadow(g);
  line(g, 0, len * .14, 0, -len * .82, shade(color, -.35), len * .022);
  for (let i = 1; i < 5; i++) for (const k of [-1, 1]) { g.lineWidth = len * .009; g.beginPath(); g.moveTo(0, -len * i * .16); g.quadraticCurveTo(k * len * .1, -len * (i * .16 + .03), k * len * (.23 - i * .025), -len * (i * .16 + .14)); g.stroke(); }
  g.restore();
}
/* 진주 한 알 */
function pearl(g, x, y, r, tint = '#efe8df') {
  dot(g, x + r * .1, y + r * .35, r * 1.02, 'rgba(0,0,0,.22)');
  dot(g, x, y, r, rad(g, x - r * .35, y - r * .4, r * .05, r * 1.5, [[0, '#ffffff'], [.35, tint], [1, shade(tint, -.42)]]));
  dot(g, x + r * .28, y + r * .42, r * .22, 'rgba(255,236,232,.55)');
}
/* 리본 띠(새틴): 가로 또는 세로 */
function satinBand(g, x, y, w, h, color, vertical = h > w) {
  const stops = [shade(color, -.4), shade(color, -.08), shade(color, .34), color, shade(color, -.14), shade(color, .1), shade(color, -.45)];
  g.save(); shadow(g, 18, 8, 'rgba(0,0,0,.28)');
  fbox(g, x, y, w, h, vertical ? lin(g, x, 0, x + w, 0, stops) : lin(g, 0, y, 0, y + h, stops)); g.restore();
  const t = vertical ? w : h;
  for (const o of [t * .08, t * .9]) vertical ? fbox(g, x + o, y, t * .025, h, shade(color, .28, .55)) : fbox(g, x, y + o, w, t * .025, shade(color, .28, .55));
}
/* 리본 매듭 */
function bow(g, x, y, r, color) {
  const fill = (path, gr) => { g.beginPath(); path(); g.closePath(); g.fillStyle = gr; g.fill(); };
  g.save(); shadow(g, r * .16, r * .07, 'rgba(0,0,0,.3)');
  for (const k of [-1, 1]) { /* 꼬리 */
    fill(() => { g.moveTo(x + k * r * .05, y); g.bezierCurveTo(x + k * r * .25, y + r * .35, x + k * r * .3, y + r * .6, x + k * r * .72, y + r * .95); g.lineTo(x + k * r * .48, y + r * .86); g.lineTo(x + k * r * .34, y + r * 1.08); g.bezierCurveTo(x + k * r * .18, y + r * .7, x, y + r * .4, x - k * r * .1, y + r * .1); },
      lin(g, x, y, x + k * r * .7, y + r, [shade(color, -.3), shade(color, .2), shade(color, -.12)]));
  }
  for (const k of [-1, 1]) { /* 고리 */
    fill(() => { g.moveTo(x, y - r * .08); g.bezierCurveTo(x + k * r * .35, y - r * .55, x + k * r * 1.02, y - r * .62, x + k * r, y - r * .08); g.bezierCurveTo(x + k * r * .98, y + r * .42, x + k * r * .42, y + r * .34, x, y + r * .1); },
      lin(g, x, y + r * .3, x + k * r, y - r * .5, [shade(color, -.35), shade(color, .05), shade(color, .38), shade(color, -.1)]));
    noShadow(g);
    fill(() => { g.moveTo(x + k * r * .14, y - r * .02); g.bezierCurveTo(x + k * r * .4, y - r * .3, x + k * r * .72, y - r * .3, x + k * r * .72, y - r * .06); g.bezierCurveTo(x + k * r * .6, y + r * .08, x + k * r * .34, y + r * .06, x + k * r * .14, y + r * .05); }, shade(color, -.38, .65));
    shadow(g, r * .16, r * .07, 'rgba(0,0,0,.3)');
  }
  g.beginPath(); g.roundRect(x - r * .17, y - r * .18, r * .34, r * .36, r * .12); g.fillStyle = lin(g, x - r * .17, 0, x + r * .17, 0, [shade(color, -.3), shade(color, .3), shade(color, -.2)]); g.fill();
  g.restore();
}
/* 바느질 땀 */
function stitches(g, x, y, w, h, color, lw = 7, dash = 26) {
  g.save(); g.lineCap = 'round'; g.setLineDash([dash, dash * .65]);
  shadow(g, 3, 3, 'rgba(0,0,0,.45)'); sbox(g, x, y, w, h, color, lw); g.restore();
}
/* 왁스 도장 */
function waxSeal(g, x, y, r, color = '#8c2327') {
  const q = rng(5); g.save(); shadow(g, r * .2, r * .09, 'rgba(0,0,0,.35)'); g.beginPath();
  for (let i = 0; i <= 26; i++) { const a = i / 26 * TAU, k = 1 + (i === 26 ? 0 : (q() - .5) * .14); g.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k); }
  g.fillStyle = rad(g, x - r * .4, y - r * .4, 0, r * 1.6, [shade(color, .22), color, shade(color, -.3)]); g.fill(); g.restore();
  g.save(); g.lineWidth = r * .08; g.strokeStyle = shade(color, -.3); g.beginPath(); g.arc(x, y, r * .68, 0, TAU); g.stroke();
  g.strokeStyle = shade(color, .25, .8); g.lineWidth = r * .03; g.beginPath(); g.arc(x, y + r * .04, r * .68, 0, TAU); g.stroke();
  heartPath(g, x, y + r * .02, r * .3); g.fillStyle = shade(color, -.28); g.fill(); heartPath(g, x, y - r * .03, r * .28); g.fillStyle = shade(color, .12); g.fill(); g.restore();
}
/* 찢은 마스킹 테이프 */
function tape(g, x, y, len, wid, ang, color, kind = 0, a = .84) {
  const q = rng(Math.round(x + y * 3) | 1);
  g.save(); g.translate(x, y); g.rotate(ang); shadow(g, 6, 3, 'rgba(0,0,0,.2)');
  g.beginPath(); g.moveTo(-len / 2, -wid / 2); g.lineTo(len / 2, -wid / 2);
  for (let i = 1; i < 6; i++) g.lineTo(len / 2 + (q() - .5) * wid * .22, -wid / 2 + wid * i / 6);
  g.lineTo(len / 2, wid / 2); g.lineTo(-len / 2, wid / 2);
  for (let i = 5; i > 0; i--) g.lineTo(-len / 2 + (q() - .5) * wid * .22, -wid / 2 + wid * i / 6);
  g.closePath(); g.fillStyle = shade(color, 0, a); g.fill(); noShadow(g); g.clip();
  g.fillStyle = 'rgba(255,255,255,.5)'; g.strokeStyle = 'rgba(255,255,255,.45)';
  if (kind === 1) for (let i = -len / 2; i < len / 2; i += wid * .34) dot(g, i + wid * .2, ((i / wid / .34 | 0) % 2 ? .17 : -.17) * wid, wid * .055, 'rgba(255,255,255,.75)');
  else if (kind === 2) { g.lineWidth = wid * .1; for (let i = -len; i < len; i += wid * .42) { g.beginPath(); g.moveTo(i, -wid); g.lineTo(i + wid, wid); g.stroke(); } }
  else if (kind === 3) { g.lineWidth = wid * .035; for (let i = -len / 2; i < len / 2; i += wid * .28) line(g, i, -wid, i, wid, 'rgba(255,255,255,.55)', wid * .03); line(g, -len, 0, len, 0, 'rgba(255,255,255,.55)', wid * .03); }
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,255,255,${q() * .14})`; g.fillRect(-len / 2 + q() * len, -wid / 2, 2 + q() * 5, wid); }
  g.restore();
}

/* ===== 글자 ===== */
/* 열쇠: [스타일+굵기, 글꼴 목록, 크기 보정, 내려받을 것] */
const FRAME_FONT = {
  sans:['500', 'CKSans,sans-serif', 1], bold:['700', 'CKSans,sans-serif', 1], heavy:['900', 'CKSans,sans-serif', 1],
  body:['700', 'CKSans,sans-serif', 1], num:['500', 'CKSans,sans-serif', 1],
  serif:['700', 'CKSerif,CKBatang,CKSans,serif', 1],
  batang:['400', 'CKBatang,CKSans,serif', 1], pen:['400', 'CKPen,CKSans,cursive', 1.32], hand:['700', 'CKHand,CKSans,cursive', 1.14],
  poster:['400', 'CKPoster,CKSans,sans-serif', 1.04], disp:['700', 'CKDisplay,CKBatang,CKSans,serif', 1], ital:['italic 400', 'CKDisplay,CKBatang,CKSans,serif', 1.04],
  tall:['400', 'CKTall,CKPoster,CKSans,sans-serif', 1.16], mono:['400', 'CKMono,CKSans,monospace', .92],
};
const fontStr = (key, px) => { const [w, fam, k] = FRAME_FONT[key]; return `${w} ${px * k}px ${fam}`; };
function setFont(g, key, px, space = 0) { g.font = fontStr(key, px); g.letterSpacing = `${px * space}px`; }
/* 폭에 맞춰 줄여 한 줄 쓰기. y 는 글자 몸통 가운데 */
function frameText(g, t, x, y, size, font, color, maxW, space = 0, align = 'center') {
  let fs = size, w;
  for (;;) { setFont(g, font, fs, space); w = g.measureText(t).width - fs * space; if (w <= maxW || fs < 4) break; fs *= .95; }
  g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillText(t, align === 'left' ? x : align === 'right' ? x - w : x - w / 2, y + fs * .36 * FRAME_FONT[font][2]); g.letterSpacing = '0px';
  return { w, fs };
}
function frameWrap(g, t, size, font, maxW, space = 0) {
  setFont(g, font, size, space); const lines = []; let lineStr = '';
  for (const word of String(t).split(/\s+/).filter(Boolean)) {
    const next = lineStr ? lineStr + ' ' + word : word;
    if (g.measureText(next).width <= maxW) { lineStr = next; continue; }
    if (lineStr) lines.push(lineStr); lineStr = '';
    for (const ch of word) { if (lineStr && g.measureText(lineStr + ch).width > maxW) { lines.push(lineStr); lineStr = ''; } lineStr += ch; }
  }
  if (lineStr) lines.push(lineStr);
  return lines;
}
/* 여러 덩이 글을 네모 R 안에 반드시 넣는다. item {t, f 글꼴, s 크기, c 색, sp 자간, n 최대 줄, gap 위 간격, lh} */
function stack(g, R, items, align = 'center', valign = 'middle') {
  items = items.filter(i => i && i.t);
  if (!items.length) return null;
  let k = 1, set, total, wide;
  for (;;) {
    total = 0; wide = 0;
    set = items.map((it, i) => {
      const size = it.s * k, lines = frameWrap(g, it.t, size, it.f, R.w, it.sp), lh = size * (it.lh || 1.28), gap = i ? (it.gap ?? it.s * .28) * k : 0;
      total += gap + lines.length * lh;
      const need = String(it.t).split(/\s+/).join(' ').length;
      /* 낱말이 글자 단위로 잘게 쪼개지면 더 줄인다 */
      if (lines.length > (it.n || 2) || (lines.length > 1 && need / lines.length < 3)) wide = 1;
      /* 짧은 낱말은 중간에서 끊지 않는다 */
      if (String(it.t).split(/\s+/).some(w => w.length <= 9 && g.measureText(w).width > R.w)) wide = 1;
      return { ...it, size, lines, lh, gapPx:gap };
    });
    if ((total <= R.h && !wide) || k < .12) break;
    k *= .93;
  }
  let y = valign === 'top' ? R.y : valign === 'bottom' ? R.y + R.h - total : R.y + (R.h - total) / 2, maxw = 0;
  const x = align === 'left' ? R.x : align === 'right' ? R.x + R.w : R.x + R.w / 2;
  for (const it of set) {
    y += it.gapPx;
    for (const t of it.lines) { const m = frameText(g, t, x, y + it.lh / 2, it.size, it.f, it.c, R.w, it.sp, align); maxw = Math.max(maxw, m.w); y += it.lh; }
  }
  return { bottom:y, top:y - total, w:maxw, h:total, set };
}
const frameDay = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return { d, yy:d.getFullYear(), y:String(d.getFullYear()), m:d.getMonth() + 1, day:d.getDate(), md:`${p(d.getMonth() + 1)}. ${p(d.getDate())}`, full:`${d.getFullYear()}. ${p(d.getMonth() + 1)}. ${p(d.getDate())}` }; };

/* 글자 띠 안쪽의 안전한 네모 */
function textRect(P) {
  const [bx, by, bw, bh] = P.band, side = bh > bw, m = Math.max(P.m, 60);
  if (side) { const px = Math.max(34, m * .42); return { x:bx + px, y:by + m + 30, w:bw - px * 2, h:bh - m * 2 - 60, side }; }
  const px = Math.max(m, 72), out = Math.max(34, m * .5), inn = bw > 1500 ? 40 : 24, atTop = by < P.H / 2;
  return { x:bx + px, y:by + (atTop ? out : inn), w:bw - px * 2, h:bh - out - inn, side };
}
const inner = (R, ax, ay = ax) => ({ ...R, x:R.x + ax, y:R.y + ay, w:R.w - ax * 2, h:R.h - ay * 2 });
/* 기본 글 배치: 쓴 말이 있으면 그 말이 제목, 아래에 가게 이름·날짜 */
function lockup(c, R = c.R, o = {}) {
  const { g, cap, day, date } = c, side = R.side;
  const T = o.size || (side ? R.w * .24 : Math.min(R.h * .42, R.w * .095));
  const S2 = o.subSize || Math.max(30, Math.min(side ? R.w * .12 : T * .4, 62));
  const ink = o.ink || c.ink, soft = o.soft || c.soft, title = o.title || '찰칵부스';
  const sub = cap ? (date ? `찰칵부스  ·  ${day.full}` : '찰칵부스') : (o.sub ?? (date ? day.full : ''));
  return stack(g, R, [
    o.kicker && { t:o.kicker, f:o.subFont || 'sans', s:S2 * .82, c:soft, sp:.28, n:side ? 3 : 1 },
    { t:cap || title, f:cap ? (o.capFont || 'bold') : (o.titleFont || 'serif'), s:cap ? T * .9 : T, c:ink, sp:cap ? 0 : (o.sp ?? .12), n:side ? 9 : 2, gap:S2 * .3 },
    sub && { t:sub, f:o.subFont || 'sans', s:S2, c:soft, sp:.14, n:side ? 4 : 1, gap:S2 * .55 },
  ], o.align, o.valign);
}
/* 글 받침(종이 라벨) */
function plate(c, R, fill, o = {}) {
  const g = c.g, px = o.px ?? (R.side ? 8 : Math.max(0, (R.w - Math.min(R.w, o.w || R.w * .72)) / 2));
  let h = R.side ? Math.min(R.h, o.sh || R.w * 2.4) : R.h;
  const gapTop = R.side ? 0 : 14, x = R.x + px, y = R.y + (R.h - h) / 2 + gapTop, w = R.w - px * 2;
  h -= gapTop;
  g.save(); shadow(g, 22, 8, 'rgba(0,0,0,.25)'); rbox(g, x, y, w, h, o.r ?? 18, fill); g.restore();
  if (o.line) sbox(g, x + 14, y + 14, w - 28, h - 28, o.line, 3, Math.max(0, (o.r ?? 18) - 8));
  return { x:x + Math.min(40, w * .08), y:y + Math.min(26, h * .08), w:w - 2 * Math.min(40, w * .08), h:h - 2 * Math.min(26, h * .08), side:R.side, bx:x, by:y, bw:w, bh:h };
}

/* ===== 1. 기본 ===== */
function solid(id, name, o, extra) {
  addDesign('basic', id, name, o, c => {
    paperFill(c);
    if (FRAME_OPT.shape !== 'oval') hair(c, isLight(c.paper) ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.14)', 1.5);
    extra?.(c);
  }, c => {
    const r = lockup(c, c.R, { titleFont:o.tf || 'serif', capFont:o.cf || 'bold' });
    if (!r || c.R.side || !c.P.top) return;
    const len = 90, y = r.bottom - r.set.at(-1).lh / 2, hw = r.set.at(-1).lines.length ? frameWidth(c.g, r.set.at(-1)) / 2 + 40 : 0;
    if (r.set.length > 1 && hw + len < c.R.w / 2) { c.g.globalAlpha = .45; for (const k of [-1, 1]) fbox(c.g, c.R.x + c.R.w / 2 + k * hw - (k < 0 ? len : 0), y - 1.5, len, 3, c.soft); c.g.globalAlpha = 1; }
  });
}
function frameWidth(g, it) { setFont(g, it.f, it.size, it.sp); const w = g.measureText(it.lines[0]).width - it.size * (it.sp || 0); g.letterSpacing = '0px'; return w; }
solid('none', '흰 종이', { paper:'#fbfaf8', ink:'#1c1b1d', soft:'#77736f', top:true });
solid('black', '검은 종이', { paper:'#131315', ink:'#f1efea', soft:'#9d9a95' });
solid('cream', '크림', { paper:'#f2e8d5', ink:'#4a3b2c', soft:'#857059', cf:'batang' });
solid('pink', '연분홍', { paper:'#f5d7de', ink:'#83394f', soft:'#a5667a', top:true });
solid('sky', '하늘', { paper:'#c9dcf0', ink:'#213c60', soft:'#506b8f', top:true });
solid('lavender', '라벤더', { paper:'#d7d0ec', ink:'#3d3367', soft:'#6c6394' });
addDesign('basic', 'gallery', '갤러리 가는 선', { paper:'#fdfcf9', ink:'#2e2c29', soft:'#8d877d', f:['batang','ital'] }, c => {
  paperFill(c);
  const line2 = isLight(c.paper) ? '#a9a298' : '#8a867e', t = c.P.layout === 'v4' || c.P.layout === 'v3' ? 13 : 24;
  hair(c, line2, t, 3); hair(c, line2, 2, 1.5);
}, c => {
  stack(c.g, c.R, [
    { t:c.cap || '우리의 하루', f:'batang', s:c.R.side ? c.R.w * .18 : Math.min(c.R.h * .3, 96), c:c.ink, sp:.06, n:c.R.side ? 9 : 2 },
    { t:c.date ? `— ${c.day.full} —` : '—', f:'ital', s:c.R.side ? c.R.w * .11 : 46, c:c.soft, sp:.08, n:2, gap:18 },
    { t:'찰칵부스', f:'sans', s:c.R.side ? c.R.w * .09 : 32, c:c.soft, sp:.5, n:1, gap:22 },
  ]);
});
addDesign('basic', 'rounded', '둥근 여백', { paper:'#eeeae3', ink:'#33302c', soft:'#878078', inset:[.028,.028,.028,.028], radius:64, m:66, f:['hand'] }, c => {
  paperFill(c);
  const g = c.g; g.save(); shadow(g, 30, 12, 'rgba(40,30,20,.20)');
  for (const [x, y, w, h] of c.cells) rbox(g, x - 18, y - 18, w + 36, h + 36, 80, isLight(c.paper) ? '#fffefb' : shade(c.paper, .16));
  g.restore();
}, c => lockup(c, c.R, { titleFont:'bold', capFont:'hand', sp:.06 }));
addDesign('basic', 'red', '큰 글자', { paper:'#a5161d', ink:'#fbf6f0', soft:'#f0c6c1', top:true, f:['poster','tall'] }, c => {
  paperFill(c); fbox(c.g, 0, 0, c.W, c.H, lin(c.g, 0, 0, c.W, c.H, ['rgba(255,255,255,.07)', 'rgba(0,0,0,.14)']));
}, c => {
  const { g, R, cap, day, date } = c;
  if (R.side) { stack(g, R, [{ t:cap || '찰칵 부스', f:'poster', s:R.w * .46, c:c.ink, n:8, lh:1.12 }, date && { t:day.full, f:'tall', s:R.w * .2, c:c.soft, sp:.08, gap:60 }], 'left', 'middle'); return; }
  stack(g, { ...R, h:R.h - 70 }, [{ t:cap || '찰칵부스', f:'poster', s:R.h * .72, c:c.ink, n:2, lh:1.1 }], 'left', 'bottom');
  fbox(g, R.x, R.y + R.h - 52, R.w, 4, c.ink);
  frameText(g, date ? day.full : 'PHOTO BOOTH', R.x, R.y + R.h - 20, 44, 'tall', c.ink, R.w * .5, .14, 'left');
  frameText(g, cap ? '찰칵부스' : 'PHOTO BOOTH', R.x + R.w, R.y + R.h - 20, 36, cap ? 'bold' : 'tall', c.ink, R.w * .4, .14, 'right');
});

/* ===== 2. 필름·카메라 ===== */
addDesign('film', 'film', '35mm 필름', { paper:'#141312', ink:'#ece7dc', soft:'#d29a45', m:104, f:['mono'] }, c => {
  const { g, P } = c, m = P.m, hw = m * .34, hh = hw * 1.32, step = hh * 2.15, land = c.W > c.H;
  paperFill(c, c.paper, .7);
  fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, c.W, 0, ['rgba(120,70,30,.14)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(150,80,30,.12)']));
  const len = land ? c.W : c.H, n = Math.floor((len - hh) / step), a0 = (len - (n * step - (step - hh))) / 2;
  for (let i = 0; i < n; i++) for (const e of [m * .17, (land ? c.H : c.W) - m * .17 - hw]) {
    const a = a0 + i * step; rbox(g, land ? a : e, land ? e : a, land ? hh : hw, land ? hw : hh, hw * .24, isLight(c.paper) ? '#2b2724' : '#e6e1d6');
  }
  const names = ['1A', '2A', '3A', '4A', '5A', '6A'];
  c.cells.forEach(([x, y, w, h], i) => {
    sbox(g, x - 3, y - 3, w + 6, h + 6, 'rgba(200,140,70,.35)', 4);
    g.save();
    if (land) g.translate(x + w / 2, y + h / 2 < c.H / 2 ? m * .76 : c.H - m * .76);
    else { g.translate(x + w / 2 < c.W / 2 ? m * .76 : c.W - m * .76, y + h / 2); g.rotate(-Math.PI / 2); }
    frameText(g, `▶ ${names[i]}        CHALKAK 400`, 0, 0, m * .21, 'mono', c.soft, (land ? w : h) * .9, .1);
    g.restore();
  });
}, c => lockup(c, inner(c.R, 10, 6), { titleFont:'mono', title:'CHALKAK BOOTH', capFont:'bold', subFont:'mono', ink:c.ink, soft:c.soft, sp:.14 }));

addDesign('film', 'contact', '밀착 인화지', { paper:'#dcd9d2', ink:'#1d1c1a', soft:'#5d5952', inset:[.018,.085,.018,.085], f:['mono','pen'] }, c => {
  const g = c.g; paperFill(c);
  c.frames.forEach(([x, y, w, h], i) => {
    const [px, py, pw, ph] = c.cells[i], iy = py - y;
    g.save(); shadow(g, 14, 5); fbox(g, x - 22, y, w + 44, h, '#0e0c0b'); g.restore();
    for (let X = x - 8; X + 34 < x + w + 22; X += 72) for (const Y of [y + iy * .12, y + h - iy * .12 - iy * .36]) rbox(g, X, Y, 34, iy * .36, 7, '#dcd9d2');
    frameText(g, `${11 + i} ▸`, x + 20, y + iy * .74, iy * .3, 'mono', '#d69b47', w * .3, .1, 'left');
    frameText(g, 'CHALKAK 400TX', x + w - 20, y + h - iy * .74, iy * .28, 'mono', '#d69b47', w * .6, .12, 'right');
  });
}, c => {
  const r = lockup(c, c.R, { titleFont:'pen', title:'오늘의 베스트 컷', capFont:'pen', subFont:'mono', sp:0 });
  if (!r) return;
  const { g, R } = c, q = rng(3), y = r.top + r.set[0].lines.length * r.set[0].lh - 6, w = Math.min(R.w, r.w);
  g.strokeStyle = 'rgba(196,48,36,.82)'; g.lineCap = 'round';
  for (let k = 0; k < 2; k++) { g.lineWidth = 7 - k * 3; g.beginPath(); g.moveTo(R.x + R.w / 2 - w / 2, y + 6 + k * 8); g.quadraticCurveTo(R.x + R.w / 2 + q() * 60, y - 8 + k * 12, R.x + R.w / 2 + w / 2, y + k * 5); g.stroke(); }
});

addDesign('film', 'instax', '즉석사진 카드', { paper:'#b9a58c', ink:'#2b241d', soft:'#54473a', inset:[.048,.045,.048,.15], m:70, f:['pen'] }, c => {
  const g = c.g; paperFill(c, c.paper, 1);
  tiled(g, tile('linen', 64, 64, q => { const r = rng(4); for (let i = 0; i < 64; i += 3) { q.fillStyle = `rgba(255,255,255,${r() * .12})`; q.fillRect(i, 0, 1.5, 64); q.fillStyle = `rgba(60,40,20,${r() * .1})`; q.fillRect(0, i, 64, 1.5); } }), 0, 0, c.W, c.H, 2);
  vignette(c, .16);
  for (const [x, y, w, h] of c.frames) {
    g.save(); shadow(g, 26, 14, 'rgba(50,30,10,.38)'); rbox(g, x, y, w, h, 16, '#fbf9f4'); g.restore();
    fbox(g, x, y, w, h, lin(g, x, y, x + w, y + h, ['rgba(255,255,255,.6)', 'rgba(255,255,255,0)', 'rgba(190,170,140,.14)']));
    grain(c, .6, x, y, w, h);
  }
  c.cells.forEach(([x, y, w, h]) => sbox(g, x - 2, y - 2, w + 4, h + 4, 'rgba(0,0,0,.18)', 3));
}, c => {
  const { g } = c;
  c.frames.forEach(([x, y, w, h], i) => { const [, py, , ph] = c.cells[i], bh = y + h - py - ph; if (c.date) frameText(g, `${c.day.m}. ${c.day.day}`, x + w - w * .06, py + ph + bh * .5, Math.min(bh * .48, 70), 'pen', '#3b3733', w * .3, 0, 'right'); });
  lockup(c, c.R, { titleFont:'pen', title:'우리의 순간', capFont:'pen', sp:0, sub:c.date ? `찰칵부스  ·  ${c.day.full}` : '찰칵부스' });
});

addDesign('film', 'slide', '슬라이드 마운트', { paper:'#2b2d30', ink:'#ecebe6', soft:'#aaa9a3', inset:[.085,.085,.085,.085], m:60, f:['mono','hand'] }, c => {
  const g = c.g; paperFill(c);
  c.frames.forEach(([x, y, w, h], i) => {
    const [px, py, pw, ph] = c.cells[i], t = px - x, tt = py - y;
    g.save(); shadow(g, 24, 10, 'rgba(0,0,0,.5)'); rbox(g, x, y, w, h, 34, '#e7e1d3'); g.restore();
    grain(c, 1, x + 10, y + 10, w - 20, h - 20);
    rbox(g, px - 18, py - 18, pw + 36, ph + 36, 26, lin(g, px, py - 18, px, py + ph + 18, ['#b9b09c', '#f8f4ea']));
    fbox(g, px - 4, py - 4, pw + 8, ph + 8, '#1c1a17');
    fbox(g, x + 30, y + 16, w - 60, 6, '#a8402f');
    frameText(g, `No. ${String(i + 1).padStart(2, '0')}`, x + 36, y + h - tt * .42, tt * .34, 'mono', '#564f43', w * .3, .06, 'left');
    frameText(g, 'CHALKAK CHROME', x + w - 36, y + h - tt * .42, tt * .3, 'mono', '#564f43', w * .55, .14, 'right');
  });
}, c => lockup(c, c.R, { titleFont:'hand', title:'여행 슬라이드', capFont:'hand', subFont:'mono', sp:0 }));

/* 캠코더: 사진 위 화면 표시 */
addDesign('film', 'camcorder', '캠코더 화면', { paper:'#18191c', ink:'#eceef0', soft:'#8f949b', f:['mono'] }, c => {
  paperFill(c, c.paper, .6); hair(c, 'rgba(255,255,255,.18)', 6, 3);
}, c => {
  const { g, R } = c;
  if (R.side) { lockup(c, R, { titleFont:'mono', title:'PLAY ▶', capFont:'bold', subFont:'mono', sp:.1 }); return; }
  const T = Math.min(R.h * .34, 96);
  stack(g, { ...R, h:R.h - 74 }, [{ t:c.cap || '우리의 브이로그', f:'bold', s:T, c:c.ink, n:2 }, { t:c.date ? `${c.day.full}  ·  찰칵부스` : '찰칵부스', f:'mono', s:40, c:c.soft, sp:.08, n:1 }]);
  const y = R.y + R.h - 36;
  fbox(g, R.x, y, R.w, 6, 'rgba(255,255,255,.22)'); fbox(g, R.x, y, R.w * .62, 6, c.ink); dot(g, R.x + R.w * .62, y + 3, 16, c.ink);
}, c => {
  const { g } = c;
  c.cells.forEach(([x, y, w, h], i) => {
    const u = Math.min(w, h), p = u * .045, L = u * .09;
    g.save(); shadow(g, 6, 2, 'rgba(0,0,0,.7)'); g.strokeStyle = '#fff'; g.lineWidth = u * .006;
    for (const [cx, cy, kx, ky] of [[x + p, y + p, 1, 1], [x + w - p, y + p, -1, 1], [x + p, y + h - p, 1, -1], [x + w - p, y + h - p, -1, -1]]) { g.beginPath(); g.moveTo(cx + kx * L, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + ky * L); g.stroke(); }
    const fs = u * .042, tx = x + p * 1.9, ty = y + p * 2.1;
    dot(g, tx + fs * .35, ty, fs * .34, '#e8453c'); frameText(g, 'REC', tx + fs, ty, fs, 'mono', '#fff', w * .25, .06, 'left');
    const bx = x + w - p * 1.9 - fs * 2; sbox(g, bx, ty - fs * .42, fs * 1.8, fs * .84, '#fff', u * .005, 3); fbox(g, bx + fs * 1.8, ty - fs * .18, fs * .16, fs * .36, '#fff'); fbox(g, bx + fs * .16, ty - fs * .28, fs * 1.05, fs * .56, '#fff');
    frameText(g, `00:${String(12 + i * 7).padStart(2, '0')}:${String(8 + i * 11).padStart(2, '0')}`, x + p * 1.9, y + h - p * 2.1, fs, 'mono', '#fff', w * .4, .04, 'left');
    frameText(g, 'SP  ▶', x + w - p * 1.9, y + h - p * 2.1, fs, 'mono', '#fff', w * .3, .04, 'right');
    g.restore();
  });
});

/* 7선 숫자: 디카 날짜 */
const SEG = ['abcdef','bc','abged','abgcd','fgbc','afgcd','afgedc','abc','abcdefg','abcdfg'];
function segText(g, str, x, y, h, color) { /* x 오른쪽 끝, y 아래 */
  const w = h * .52, t = h * .12, gap = h * .2;
  const width = [...str].reduce((a, ch) => a + (/\d/.test(ch) ? w + gap : ch === ' ' ? w * .8 : gap * 1.6), 0);
  let X = x - width;
  g.save(); shadow(g, h * .22, 0, 'rgba(255,90,0,.85)'); g.fillStyle = color;
  for (const ch of str) {
    if (ch === ' ') { X += w * .8; continue; }
    if (!/\d/.test(ch)) { g.beginPath(); g.moveTo(X + gap * .5, y - h); g.lineTo(X + gap * .5 + t * 1.2, y - h); g.lineTo(X + gap * .2 + t * .4, y - h * .72); g.lineTo(X + gap * .1, y - h * .72); g.fill(); X += gap * 1.6; continue; }
    const k = h * .09, sx = yy => X + k * (1 - (yy - (y - h)) / h);
    const H = yy => { g.beginPath(); g.moveTo(sx(yy) + t * .5, yy); g.lineTo(sx(yy) + t, yy - t / 2); g.lineTo(sx(yy) + w - t, yy - t / 2); g.lineTo(sx(yy) + w - t * .5, yy); g.lineTo(sx(yy) + w - t, yy + t / 2); g.lineTo(sx(yy) + t, yy + t / 2); g.fill(); };
    const V = (dx, y0, y1) => { g.beginPath(); g.moveTo(sx(y0) + dx, y0 + t * .1); g.lineTo(sx(y0) + dx + t / 2, y0 + t * .6); g.lineTo(sx(y1) + dx + t / 2, y1 - t * .6); g.lineTo(sx(y1) + dx, y1 - t * .1); g.lineTo(sx(y1) + dx - t / 2, y1 - t * .6); g.lineTo(sx(y0) + dx - t / 2, y0 + t * .6); g.fill(); };
    const s = SEG[+ch], top = y - h + t / 2, mid = y - h / 2, bot = y - t / 2;
    if (s.includes('a')) H(top); if (s.includes('g')) H(mid); if (s.includes('d')) H(bot);
    if (s.includes('f')) V(t / 2, top, mid); if (s.includes('b')) V(w - t / 2, top, mid); if (s.includes('e')) V(t / 2, mid, bot); if (s.includes('c')) V(w - t / 2, mid, bot);
    X += w + gap;
  }
  g.restore();
}
addDesign('film', 'datecam', '디카 날짜', { paper:'#f7f6f3', ink:'#26262a', soft:'#85838a', m:64, f:['mono'] }, c => {
  paperFill(c, c.paper, .5);
  fbox(c.g, 0, 0, c.W, c.H, lin(c.g, 0, 0, c.W, c.H * .7, [[0, 'rgba(255,255,255,0)'], [.45, 'rgba(255,255,255,.5)'], [.52, 'rgba(255,255,255,0)'], [1, 'rgba(120,120,140,.08)']]));
}, c => lockup(c, c.R, { titleFont:'mono', title:'DIGITAL MEMORY', capFont:'bold', subFont:'mono', sp:.16, sub:'찰칵부스' }), c => {
  const d = c.day, p = n => String(n).padStart(2, '0');
  for (const [x, y, w, h] of c.cells) { const u = Math.min(w, h); segText(c.g, `'${String(d.yy).slice(2)} ${p(d.m)} ${p(d.day)}`, x + w - u * .065, y + h - u * .06, u * .062, '#ffa02e'); }
});

addDesign('film', 'teststrip', '암실 테스트', { paper:'#ebe7de', ink:'#201e1b', soft:'#6a645a', m:84, inset:[.02,.02,.02,.02], f:['mono','pen'] }, c => {
  const g = c.g; paperFill(c);
  sbox(g, 20, 20, c.W - 40, c.H - 40, '#171614', 40);
  c.cells.forEach(([x, y, w, h], i) => {
    fbox(g, x - 12, y - 12, w + 24, h + 24, '#171614');
    g.save(); g.translate(x > c.W / 2 ? c.W - 62 : 62, y + h / 2); g.rotate(-Math.PI / 2);
    frameText(g, `f/8  ·  ${2 << i}s`, 0, 0, 30, 'mono', c.soft, h * .8, .1); g.restore();
  });
}, c => {
  const { g, R } = c, n = 9, sh = R.side ? R.w * .2 : 62;
  stack(g, { ...R, h:R.h - sh - 20 }, [{ t:c.cap || '암실에서', f:'pen', s:R.side ? R.w * .26 : Math.min(R.h * .34, 110), c:c.ink, n:R.side ? 9 : 2 }, { t:c.date ? `찰칵부스  ·  ${c.day.full}` : '찰칵부스', f:'mono', s:R.side ? R.w * .1 : 38, c:c.soft, sp:.1, n:R.side ? 4 : 1 }]);
  for (let i = 0; i < n; i++) { const v = Math.round(232 - i * 26); fbox(g, R.x + i * R.w / n, R.y + R.h - sh, R.w / n + 1, sh, `rgb(${v},${v - 2},${v - 6})`); }
});

/* ===== 3. 종이·인쇄물 ===== */
function greek(g, x, y, w, rows, gap, color, seed = 9) { const q = rng(seed); g.fillStyle = color; for (let r = 0; r < rows; r++) { let X = x; const end = x + w * (r === rows - 1 ? .6 : 1); while (X < end - 14) { const l = Math.min(end - X, 16 + q() * 52); g.fillRect(X, y + r * gap, l, gap * .34); X += l + 9; } } }
addDesign('paper', 'news', '신문 1면', { paper:'#e6e1d3', ink:'#181715', soft:'#4d4a43', top:true, m:64, f:['batang','disp'] }, c => {
  const g = c.g; paperFill(c);
  fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, c.W, 0, [[0, 'rgba(90,70,30,.12)'], [.08, 'rgba(0,0,0,0)'], [.5, 'rgba(255,255,255,.12)'], [.92, 'rgba(0,0,0,0)'], [1, 'rgba(90,70,30,.12)']]));
  hair(c, c.ink, 8, 2.5);
}, c => {
  const { g, R, cap, day, date } = c, ink = c.ink;
  if (R.side) {
    fbox(g, R.x, R.y, R.w, 10, ink); const r = stack(g, { ...R, y:R.y + 40, h:R.h * .6 }, [{ t:'찰칵일보', f:'batang', s:R.w * .25, c:ink, n:1 }, { t:date ? day.full : '제1호', f:'batang', s:R.w * .1, c:c.soft, gap:20 }, { t:cap || '오늘 가장 빛난 우리', f:'batang', s:R.w * .19, c:ink, n:9, gap:80 }], 'center', 'top');
    greek(g, R.x, r.bottom + 70, R.w, Math.max(0, Math.floor((R.y + R.h - r.bottom - 90) / 34)), 34, 'rgba(30,28,24,.22)'); return;
  }
  const h = R.h, y = R.y;
  fbox(g, R.x, y, R.w, 9, ink); fbox(g, R.x, y + 16, R.w, 3, ink);
  frameText(g, '찰칵일보', R.x + R.w / 2, y + h * .26, h * .25, 'batang', ink, R.w * .6, .24);
  frameText(g, date ? day.full : '창간호', R.x, y + h * .25, Math.min(32, h * .1), 'batang', c.soft, R.w * .18, 0, 'left');
  frameText(g, '제1호', R.x + R.w, y + h * .25, Math.min(32, h * .1), 'batang', c.soft, R.w * .18, 0, 'right');
  fbox(g, R.x, y + h * .45, R.w, 3, ink);
  stack(g, { x:R.x, y:y + h * .49, w:R.w, h:h * .49 }, [{ t:cap || '오늘 가장 빛난 우리', f:'batang', s:h * .25, c:ink, n:2, lh:1.18 }]);
  fbox(g, R.x, y + h - 4, R.w, 4, ink);
});
addDesign('paper', 'magazine', '잡지 표지', { paper:'#d9cfc1', ink:'#1e1b18', soft:'#554d45', top:true, m:60, f:['disp','ital','batang'] }, c => {
  paperFill(c, c.paper, .7); fbox(c.g, 0, 0, c.W, c.H, lin(c.g, 0, 0, 0, c.H, ['rgba(255,255,255,.22)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.08)']));
}, c => {
  const { g, R, cap, day, date } = c;
  if (R.side) { stack(g, R, [{ t:'MOMENT', f:'disp', s:R.w * .3, c:c.ink, n:1 }, { t:date ? `${day.full}  No.${day.m}` : `No.${day.m}`, f:'sans', s:R.w * .09, c:c.soft, gap:24 }, { t:cap || '우리가 가장 예쁜 날', f:'batang', s:R.w * .17, c:c.ink, n:9, gap:120 }, { t:'찰칵부스', f:'sans', s:R.w * .09, c:c.soft, sp:.4, gap:120 }]); return; }
  const y = R.y, h = R.h;
  frameText(g, 'MOMENT', R.x + R.w / 2, y + h * .3, h * .56, 'disp', c.ink, R.w, .04);
  fbox(g, R.x, y + h * .6, R.w, 3, c.ink);
  stack(g, { x:R.x, y:y + h * .63, w:R.w * .66, h:h * .37 }, [{ t:cap || '우리가 가장 예쁜 날', f:'batang', s:h * .2, c:c.ink, n:2, lh:1.18 }], 'left');
  stack(g, { x:R.x + R.w * .7, y:y + h * .64, w:R.w * .3, h:h * .35 }, [{ t:date ? day.full : `VOL. ${day.m}`, f:'sans', s:34, c:c.ink, n:1 }, { t:'찰칵부스 특별호', f:'sans', s:30, c:c.soft, n:1 }], 'right');
}, c => { const [x, y, w, h] = c.cells.at(-1), u = Math.min(w, h), bw = u * .22, bh = u * .11; fbox(c.g, x + w - bw - u * .04, y + h - bh - u * .04, bw, bh, '#fbfaf7'); bars(c.g, x + w - bw - u * .026, y + h - bh - u * .026, bw - u * .028, bh - u * .028, '#141414'); });

addDesign('paper', 'receipt', '영수증', { paper:'#f4f3ef', ink:'#222225', soft:'#5e5e64', m:64, f:['mono'] }, c => {
  const g = c.g; paperFill(c, c.paper, .6);
  fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, c.W, 0, [[0, 'rgba(0,0,0,.09)'], [.1, 'rgba(0,0,0,0)'], [.62, 'rgba(255,255,255,.3)'], [.9, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.08)']]));
  g.fillStyle = '#2a2a2e';
  for (const [y0, k] of [[0, 1], [c.H, -1]]) { g.beginPath(); g.moveTo(0, y0); for (let x = 0; x <= c.W; x += 40) g.lineTo(x, y0 + k * (x / 40 % 2 ? 4 : 22)); g.lineTo(c.W, y0); g.fill(); }
}, c => {
  const { g, R, cap, day, date } = c, n = c.cells.length;
  const rows = [['사진', `${n}컷`], ['웃음', '무제한'], ['추억', '1']];
  const dashed = y => { g.save(); g.setLineDash([14, 10]); line(g, R.x, y, R.x + R.w, y, c.soft, 3); g.restore(); };
  const row = (y, a, b, fs, x = R.x, w = R.w) => { frameText(g, a, x, y, fs, 'sans', c.ink, w * .5, 0, 'left'); frameText(g, b, x + w, y, fs, 'sans', c.ink, w * .46, 0, 'right'); };
  if (R.side) {
    let y = R.y + 40; frameText(g, '찰칵부스', R.x + R.w / 2, y, R.w * .17, 'heavy', c.ink, R.w, .1); y += R.w * .24;
    if (date) frameText(g, day.full, R.x + R.w / 2, y, R.w * .1, 'mono', c.soft, R.w, 0); y += R.w * .2; dashed(y); y += R.w * .18;
    for (const [a, b] of rows) { row(y, a, b, R.w * .11); y += R.w * .19; } dashed(y);
    stack(g, { x:R.x, y:y + 60, w:R.w, h:R.y + R.h - y - 60 - R.w * .5 }, [{ t:cap || '또 찍으러 오세요', f:'bold', s:R.w * .14, c:c.ink, n:9 }]);
    bars(g, R.x, R.y + R.h - R.w * .34, R.w, R.w * .34, c.ink); return;
  }
  dashed(R.y + 4);
  const lw = R.w * .52, x2 = R.x + R.w * .6, w2 = R.w * .4, step = (R.h - 40) / 4, fs = Math.min(40, step * .62);
  let y = R.y + 24 + step / 2;
  for (const [a, b] of rows) { row(y, a, b, fs, R.x, lw); y += step; }
  row(y, '합계', '행복', fs * 1.15, R.x, lw);
  stack(g, { x:x2, y:R.y + 26, w:w2, h:R.h * .6 - 26 }, [{ t:cap || '찰칵부스', f:'bold', s:Math.min(64, R.h * .2), c:c.ink, n:3 }, date && { t:day.full, f:'mono', s:32, c:c.soft, n:1 }]);
  bars(g, x2, R.y + R.h * .66, w2, R.h * .2, c.ink);
  frameText(g, cap ? '찰칵부스' : 'THANK YOU', x2 + w2 / 2, R.y + R.h * .93, 28, 'mono', c.soft, w2, .2);
  line(g, R.x + R.w * .56, R.y + 24, R.x + R.w * .56, R.y + R.h - 6, shade(c.ink, 0, .18), 3);
});

addDesign('paper', 'cinema', '영화표', { paper:'#eee0c1', ink:'#7c2420', soft:'#9a5a46', fixed:false, f:['tall','batang','mono'] }, c => {
  const g = c.g, P = c.P; paperFill(c);
  const e = Math.min(30, c.m * .42); sbox(g, e, e, c.W - e * 2, c.H - e * 2, c.ink, 5); sbox(g, e + 11, e + 11, c.W - e * 2 - 22, c.H - e * 2 - 22, c.ink, 2);
  hair(c, c.ink, 6, 3);
  const [bx, by, bw, bh] = P.band, side = bh > bw, at = side ? (bx < c.W / 2 ? bw - 6 : bx + 6) : (by < c.H / 2 ? bh - 6 : by + 6);
  for (const k of [0, side ? c.H : c.W]) dot(g, side ? at : k, side ? k : at, 34, '#3a2a26');
}, c => {
  const { g, R, cap, day, date } = c;
  if (R.side) { stack(g, R, [{ t:'ADMIT ONE', f:'tall', s:R.w * .22, c:c.ink, sp:.06 }, { t:'상영작', f:'batang', s:R.w * .09, c:c.soft, gap:110, sp:.3 }, { t:cap || '우리의 청춘', f:'batang', s:R.w * .2, c:c.ink, n:9 }, date && { t:day.full, f:'mono', s:R.w * .1, c:c.ink, gap:110 }, { t:'C열 7번', f:'batang', s:R.w * .12, c:c.ink }, { t:'찰칵부스 극장', f:'batang', s:R.w * .09, c:c.soft, gap:110 }]); return; }
  const lw = R.w * .72, x2 = R.x + lw + 24, w2 = R.w - lw - 24;
  g.save(); g.setLineDash([12, 12]); line(g, x2 - 16, R.y + 16, x2 - 16, R.y + R.h - 8, c.ink, 3); g.restore();
  stack(g, { x:R.x + 10, y:R.y + 8, w:lw - 50, h:R.h - 8 }, [
    { t:'찰칵부스 극장  ·  상영작', f:'batang', s:34, c:c.soft, sp:.14, n:1 },
    { t:cap || '우리의 청춘', f:'batang', s:Math.min(R.h * .32, 120), c:c.ink, n:2, lh:1.18 },
    { t:`${date ? day.full + '   ' : ''}C열 7번   2관`, f:'batang', s:34, c:c.ink, n:1, gap:14 }], 'left');
  stack(g, { x:x2, y:R.y + 8, w:w2, h:R.h - 8 }, [{ t:'ADMIT', f:'tall', s:R.h * .2, c:c.ink }, { t:String(c.cells.length), f:'tall', s:R.h * .42, c:c.ink, lh:1, gap:8 }, { t:`No.${String(day.m * 100 + day.day).padStart(4, '0')}`, f:'mono', s:28, c:c.soft }]);
});

addDesign('paper', 'ticket', '비행기표', { paper:'#f3f0e8', ink:'#1d2c4c', soft:'#66718a', f:['mono','tall'] }, c => {
  const g = c.g, [bx, by, bw, bh] = c.P.band, side = bh > bw, top = side ? bx < c.W / 2 : by < c.H / 2; paperFill(c);
  hair(c, shade(c.ink, 0, .25), 3, 2);
  g.save(); g.globalAlpha = .5; g.setLineDash([16, 14]);
  if (side) { const x = top ? bw - 14 : bx + 14; line(g, x, 0, x, c.H, c.ink, 4); } else { const y = top ? bh - 10 : by + 12; line(g, 0, y, c.W, y, c.ink, 4); }
  g.restore();
}, c => {
  const { g, R, cap, day, date } = c, navy = c.ink, soft = c.soft, paper = isLight(c.paper) ? c.paper : '#171a22';
  const pair = (label, value, x, y, fs, maxW, align = 'left') => { frameText(g, label, x, y, fs * .62, 'mono', soft, maxW, .12, align); frameText(g, value, x, y + fs * 1.1, fs, 'bold', navy, maxW, .02, align); };
  if (R.side) {
    fbox(g, R.x, R.y, R.w, 240, navy);
    frameText(g, '찰칵부스', R.x + R.w / 2, R.y + 86, R.w * .18, 'bold', paper, R.w * .86, .08);
    frameText(g, 'BOARDING PASS', R.x + R.w / 2, R.y + 176, R.w * .1, 'tall', paper, R.w * .86, .14);
    if (cap) stack(g, { x:R.x, y:R.y + 330, w:R.w, h:700 }, [{ t:cap, f:'bold', s:R.w * .15, c:navy, n:8 }], 'left');
    else { pair('편명 FLIGHT', 'CK 1226', R.x, R.y + 440, R.w * .18, R.w); pair('좌석 SEAT', '4A', R.x, R.y + 720, R.w * .18, R.w); }
    if (date) pair('날짜 DATE', day.full, R.x, R.y + 1180, R.w * .14, R.w);
    bars(g, R.x, R.y + 1460, R.w, R.h - 1460, navy, true); return;
  }
  const narrow = R.w < 1500, H = R.h, W = R.w;
  if (narrow) {
    fbox(g, R.x, R.y + 14, W, H * .26, navy);
    frameText(g, '찰칵부스', R.x + 30, R.y + 14 + H * .13, H * .14, 'bold', paper, W * .45, .08, 'left');
    frameText(g, 'BOARDING PASS', R.x + W - 30, R.y + 14 + H * .13, H * .11, 'tall', paper, W * .45, .14, 'right');
    if (cap) { stack(g, { x:R.x, y:R.y + H * .36, w:W, h:H * .36 }, [{ t:cap, f:'bold', s:H * .17, c:navy, n:2 }], 'left'); }
    else { const y = R.y + H * .46; pair('FLIGHT', 'CK 1226', R.x, y, H * .12, W * .3); pair('SEAT', '4A', R.x + W * .38, y, H * .12, W * .2); if (date) pair('DATE', day.full, R.x + W, y, H * .12, W * .36, 'right'); }
    bars(g, R.x, R.y + H * .77, W * (cap && date ? .6 : 1), H * .22, navy);
    if (cap && date) frameText(g, day.full, R.x + W, R.y + H * .88, 40, 'mono', soft, W * .36, .04, 'right');
    return;
  }
  const mid = R.y + H / 2;
  fbox(g, R.x, R.y + H * .08, W * .28, H * .84, navy);
  frameText(g, '찰칵부스', R.x + W * .14, mid - H * .1, H * .24, 'bold', paper, W * .25, .1);
  frameText(g, 'BOARDING PASS', R.x + W * .14, mid + H * .22, H * .15, 'tall', paper, W * .25, .14);
  if (cap) stack(g, { x:R.x + W * .32, y:R.y, w:W * .42, h:H }, [{ t:cap, f:'bold', s:H * .24, c:navy, n:2 }, date && { t:day.full, f:'mono', s:H * .13, c:soft, n:1 }], 'left');
  else { const y = mid - H * .16; pair('FLIGHT', 'CK 1226', R.x + W * .32, y, H * .2, W * .14); pair('SEAT', '4A', R.x + W * .48, y, H * .2, W * .07); if (date) pair('DATE', day.full, R.x + W * .58, y, H * .2, W * .17); }
  bars(g, R.x + W * .77, mid - H * .34, W * .23, H * .68, navy);
});

/* 우표: 구멍 뚫린 가장자리 */
addDesign('paper', 'stamp', '우표', { paper:'#2f4a46', ink:'#eee8d8', soft:'#b9c4b5', inset:[.055,.055,.055,.11], m:60, f:['batang','mono'] }, c => {
  const g = c.g; paperFill(c, c.paper, 1); vignette(c, .22);
  const hole = 'rgba(0,0,0,0)';
  c.frames.forEach(([x, y, w, h], i) => {
    g.save(); shadow(g, 18, 8, 'rgba(0,0,0,.4)'); fbox(g, x, y, w, h, '#f6f1e3'); g.restore(); grain(c, .8, x, y, w, h);
    const r = 13, nx = Math.round(w / 40), ny = Math.round(h / 40);
    for (let k = 0; k <= nx; k++) for (const Y of [y, y + h]) dot(g, x + w * k / nx, Y, r, c.paper);
    for (let k = 1; k < ny; k++) for (const X of [x, x + w]) dot(g, X, y + h * k / ny, r, c.paper);
    const [px, py, pw, ph] = c.cells[i], b = y + h - py - ph;
    sbox(g, px - 7, py - 7, pw + 14, ph + 14, '#3c5a54', 3);
    frameText(g, '찰칵 우편', px, py + ph + b * .46, b * .34, 'batang', '#2f4a46', pw * .5, .14, 'left');
    frameText(g, String(430 + i * 100), px + pw, py + ph + b * .46, b * .46, 'batang', '#8c342c', pw * .3, 0, 'right');
  });
}, c => {
  const { g, R } = c;
  const size = (R.side ? R.w * .36 : Math.min(R.h * .42, 150)) * (c.cap.length > 14 && !R.side ? .66 : 1), mx = R.side ? R.x + R.w / 2 : R.x + R.w - size * 1.9, my = R.side ? R.y + R.h - size * 1.2 : R.y + R.h / 2;
  g.save(); g.globalAlpha = .62; g.strokeStyle = c.ink; g.lineWidth = 4;
  g.beginPath(); g.arc(mx, my, size, 0, TAU); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(mx, my, size * .78, 0, TAU); g.stroke();
  frameText(g, '찰칵부스', mx, my - size * .34, size * .22, 'bold', c.ink, size * 1.2, .06); frameText(g, c.date ? c.day.full : '우편', mx, my + size * .04, size * .2, 'mono', c.ink, size * 1.35); frameText(g, 'CHALKAK', mx, my + size * .42, size * .17, 'mono', c.ink, size * 1.1, .16);
  if (!R.side && c.cap.length <= 14) for (let k = -2; k <= 2; k++) { g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 30; i++) { const X = mx + size + 10 + i / 30 * size * .9, Y = my + k * size * .26 + Math.sin(i / 30 * 9) * size * .07; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); }
  g.restore();
  lockup(c, R.side ? { ...R, h:R.h - size * 2.6 } : { ...R, w:R.w - size * (c.cap.length > 14 ? 2.4 : 3.2) }, { titleFont:'batang', capFont:'batang', title:'멀리서 온 안부', align:R.side ? 'center' : 'left', sp:.06, sub:'PAR AVION', subFont:'mono' });
});

addDesign('paper', 'postcard', '항공 엽서', { paper:'#f0e7d3', ink:'#2c2a33', soft:'#77706a', m:76, f:['pen','mono'] }, c => {
  const g = c.g; paperFill(c);
  const t = 30;
  g.save(); g.beginPath(); g.rect(0, 0, c.W, c.H); g.rect(t, t, c.W - t * 2, c.H - t * 2); g.clip('evenodd');
  for (let k = -c.H, i = 0; k < c.W; k += 66, i++) { g.fillStyle = ['#b5463c', '#f0e7d3', '#35588f', '#f0e7d3'][i % 4]; g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 66, 0); g.lineTo(k + 66 + c.H, c.H); g.lineTo(k + c.H, c.H); g.fill(); }
  g.restore();
  mats(c, '#fffdf8', 10, 14);
}, c => {
  const { g, R, cap, day, date } = c;
  const stampAt = (x, y, w, h) => { fbox(g, x, y, w, h, '#fffaf0'); sbox(g, x + 8, y + 8, w - 16, h - 16, '#35588f', 3); g.fillStyle = '#c9d8ea'; g.fillRect(x + 16, y + 16, w - 32, h - 56); g.fillStyle = '#7f9a86'; g.beginPath(); g.moveTo(x + 16, y + h - 40); g.lineTo(x + w * .42, y + h * .38); g.lineTo(x + w * .62, y + h - 56); g.lineTo(x + w * .74, y + h * .5); g.lineTo(x + w - 16, y + h - 40); g.fill(); dot(g, x + w * .7, y + h * .27, w * .09, '#e3a45c'); frameText(g, '찰칵 430', x + w / 2, y + h - 25, 22, 'mono', '#35588f', w - 24); };
  const mark = (x, y, r) => { g.save(); g.globalAlpha = .6; g.strokeStyle = '#3b3a4a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); frameText(g, date ? day.md : '찰칵', x, y, r * .42, 'mono', '#3b3a4a', r * 1.7); for (let k = -1; k <= 1; k++) { g.beginPath(); for (let i = 0; i <= 20; i++) { const X = x + r * .7 + i * r * .08, Y = y + k * r * .35 + Math.sin(i * .9) * r * .1; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); } g.restore(); };
  if (R.side) { stampAt(R.x + R.w / 2 - 100, R.y + 20, 200, 240); mark(R.x + R.w * .34, R.y + 280, 76); const r = stack(g, { ...R, y:R.y + 420, h:1100 }, [{ t:'POSTCARD', f:'mono', s:R.w * .1, c:c.soft, sp:.3 }, { t:cap || '잘 지내? 오늘 우리 정말 즐거웠어', f:'pen', s:R.w * .22, c:c.ink, n:9, gap:60 }]); for (let i = 0; i < 4; i++) fbox(g, R.x, R.y + R.h - 320 + i * 90, R.w, 3, 'rgba(60,50,40,.35)'); frameText(g, '찰칵부스 보냄', R.x + R.w, R.y + R.h - 355, R.w * .15, 'pen', c.ink, R.w, 0, 'right'); return; }
  const lw = R.w * .6;
  stack(g, { x:R.x, y:R.y + 6, w:lw - 30, h:R.h - 6 }, [{ t:cap || '오늘 우리 정말 즐거웠어', f:'pen', s:Math.min(R.h * .34, 116), c:c.ink, n:3, lh:1.1 }, { t:date ? `${day.full}  찰칵부스` : '찰칵부스', f:'pen', s:52, c:c.soft, n:1 }], 'left');
  line(g, R.x + lw, R.y + 24, R.x + lw, R.y + R.h - 10, 'rgba(60,50,40,.35)', 3);
  const sw = Math.min(150, R.h * .5), sx = R.x + R.w - sw, sy = R.y + 22;
  stampAt(sx, sy, sw, sw * 1.18); mark(sx - 24, sy + sw * .72, sw * .38);
  for (let i = 0; i < 2; i++) fbox(g, R.x + lw + 40, R.y + R.h - 90 + i * 66, R.w - lw - 40, 3, 'rgba(60,50,40,.35)');
  frameText(g, 'POSTCARD', R.x + lw + 40, R.y + 40, 30, 'mono', c.soft, sx - R.x - lw - 130, .3, 'left');
});

addDesign('paper', 'library', '도서 대출 카드', { paper:'#e4d2a9', ink:'#3a2f22', soft:'#74603f', m:66, f:['batang','pen','mono'] }, c => {
  const g = c.g; paperFill(c, c.paper, 1.4);
  const e = 26; sbox(g, e, e, c.W - e * 2, c.H - e * 2, 'rgba(120,85,45,.45)', 3);
  mats(c, '#f3e8c9', 14, 10);
}, c => {
  const { g, R, cap, day, date } = c, ruleC = 'rgba(70,90,130,.45)';
  const stampDate = (x, y, fs) => { g.save(); g.translate(x, y); g.rotate(-.09); g.globalAlpha = .82; frameText(g, date ? `${String(day.yy).slice(2)}.${day.md.replace('. ', '.')}` : '찰칵', 0, 0, fs, 'mono', '#a4352c', fs * 6); sbox(g, -fs * 2.6, -fs * .75, fs * 5.2, fs * 1.5, '#a4352c', 4); g.restore(); };
  if (R.side) { stack(g, { ...R, h:420 }, [{ t:'도서 대출 카드', f:'batang', s:R.w * .15, c:c.ink, n:2 }, { t:'찰칵부스 도서관', f:'batang', s:R.w * .1, c:c.soft }]); stack(g, { ...R, y:R.y + 480, h:820 }, [{ t:cap || '우리가 쓴 이야기', f:'pen', s:R.w * .26, c:'#2b3550', n:9 }]); for (let y = R.y + 1360; y < R.y + R.h - 20; y += 130) fbox(g, R.x, y, R.w, 3, ruleC); stampDate(R.x + R.w / 2, R.y + 1430, R.w * .11); return; }
  const H = R.h, W = R.w, y = R.y;
  frameText(g, '도서 대출 카드', R.x, y + H * .14, H * .15, 'batang', c.ink, W * .55, .1, 'left');
  frameText(g, '찰칵부스 도서관', R.x + W, y + H * .14, H * .11, 'batang', c.soft, W * .4, .04, 'right');
  for (const k of [.3, .66, .98]) fbox(g, R.x, y + H * k, W, 3, ruleC);
  line(g, R.x + W * .2, y + H * .3, R.x + W * .2, y + H * .98, 'rgba(170,70,60,.45)', 3);
  frameText(g, '제목', R.x + W * .09, y + H * .49, H * .12, 'batang', c.soft, W * .16);
  stack(g, { x:R.x + W * .23, y:y + H * .31, w:W * .75, h:H * .35 }, [{ t:cap || '우리가 쓴 이야기', f:'pen', s:H * .24, c:'#2b3550', n:2, lh:1.05 }], 'left');
  frameText(g, '대출일', R.x + W * .09, y + H * .82, H * .12, 'batang', c.soft, W * .16);
  stampDate(R.x + W * .42, y + H * .82, Math.min(H * .12, 46));
  frameText(g, `${c.cells.length}권`, R.x + W * .96, y + H * .82, H * .22, 'pen', '#2b3550', W * .2, 0, 'right');
});

function note(g, x, y, r, beam, color) { g.save(); g.fillStyle = color; g.beginPath(); g.ellipse(x, y, r * 1.2, r * .86, -.38, 0, TAU); g.fill(); fbox(g, x + r * .93, y - r * 4.4, r * .24, r * 4.3, color); if (beam) { g.beginPath(); g.ellipse(x + r * 3.4, y - r * .5, r * 1.2, r * .86, -.38, 0, TAU); g.fill(); fbox(g, x + r * 4.33, y - r * 4.9, r * .24, r * 4.3, color); g.beginPath(); g.moveTo(x + r * .93, y - r * 4.4); g.lineTo(x + r * 4.57, y - r * 4.9); g.lineTo(x + r * 4.57, y - r * 4.1); g.lineTo(x + r * .93, y - r * 3.6); g.fill(); } else { g.beginPath(); g.moveTo(x + r * 1.1, y - r * 4.4); g.bezierCurveTo(x + r * 1.4, y - r * 3, x + r * 2.9, y - r * 3.1, x + r * 2.3, y - r * 1.5); g.bezierCurveTo(x + r * 2.4, y - r * 2.7, x + r * 1.7, y - r * 2.9, x + r * 1.1, y - r * 3.1); g.fill(); } g.restore(); }
addDesign('paper', 'score', '악보', { paper:'#f6f0e0', ink:'#272119', soft:'#75695a', m:72, f:['batang','ital'] }, c => {
  const g = c.g, ink = isLight(c.paper) ? 'rgba(45,35,20,.55)' : 'rgba(255,250,235,.45)'; paperFill(c);
  const staff = (x, y, w, sp) => { for (let i = 0; i < 5; i++) fbox(g, x, y + i * sp, w, 2, ink); };
  g.save(); g.translate(c.W, 0); g.rotate(Math.PI / 2); staff(70, 16, c.H - 140, 11); g.restore();
  g.save(); g.translate(0, c.H); g.rotate(-Math.PI / 2); staff(70, 16, c.H - 140, 11); g.restore();
  const q = rng(14); for (let y = 190; y < c.H - 160; y += 150 + q() * 130) for (const left of [true, false]) { g.save(); if (left) { g.translate(0, c.H - y); g.rotate(-Math.PI / 2); } else { g.translate(c.W, y); g.rotate(Math.PI / 2); } note(g, 0, 16 + 11 * (1 + Math.floor(q() * 4)) , 7, q() < .4, ink); g.restore(); }
  hair(c, ink, 5, 2);
}, c => {
  const { g, R } = c, ink = 'rgba(' + (isLight(c.paper) ? '45,35,20' : '255,250,235') + ',.34)';
  if (R.side) { for (const y0 of [R.y + 40, R.y + R.h - 140]) { for (let i = 0; i < 5; i++) fbox(g, R.x, y0 + i * 22, R.w, 3, ink); note(g, R.x + 60, y0 + 66, 13, true, c.ink); note(g, R.x + R.w - 120, y0 + 44, 13, false, c.ink); } lockup(c, inner(R, 0, 320), { titleFont:'batang', capFont:'batang', title:'우리의 노래', subFont:'ital' }); return; }
  stack(g, { ...R, h:R.h * .7 }, [{ t:c.cap || '우리의 노래', f:'batang', s:Math.min(R.h * .3, 110), c:c.ink, sp:.08, n:2 }, { t:c.date ? `words & music by 찰칵부스  ·  ${c.day.full}` : 'words & music by 찰칵부스', f:'ital', s:36, c:c.soft, n:1 }]);
  const y0 = R.y + R.h - 80; for (let i = 0; i < 5; i++) fbox(g, R.x, y0 + i * 17, R.w, 2.5, ink);
  const q = rng(8), n = Math.floor(R.w / 130); for (let i = 0; i < n; i++) { if (i % 4 === 3) fbox(g, R.x + (i + .6) * R.w / n, y0, 3, 70, ink); else note(g, R.x + 20 + i * R.w / n, y0 + 8.5 * (2 + Math.floor(q() * 6)), 10, false, c.ink); }
});

addDesign('paper', 'idphoto', '증명사진 시트', { paper:'#fdfdfc', ink:'#1d2228', soft:'#7a828c', m:96, inset:[.03,.03,.03,.03], f:['mono'] }, c => {
  const g = c.g; paperFill(c, c.paper, .35);
  const mark = shade(c.ink, 0, .55);
  for (const [x, y, w, h] of c.cells) for (const [px, py, kx, ky] of [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]]) { line(g, px + kx * 6, py, px + kx * 30, py, mark, 2); line(g, px, py + ky * 6, px, py + ky * 30, mark, 2); }
  c.cells.forEach(([x, y, w, h], i) => { g.save(); g.translate(x < c.W / 2 ? 38 : c.W - 38, y + h / 2); g.rotate(-Math.PI / 2); frameText(g, `No.${i + 1}   3 × 4`, 0, 0, 24, 'mono', c.soft, h * .7, .2); g.restore(); });
}, c => {
  const { g, R } = c;
  const r = R.side ? R : { ...R, h:R.h - 44 };
  lockup(c, r, { titleFont:'bold', title:'증명사진', capFont:'bold', sp:.5, sub:c.date ? `찰칵부스 사진관  ·  ${c.day.full}` : '찰칵부스 사진관' });
  const cols = ['#111', '#666', '#aaa', '#ddd', '#3f7fae', '#b5527e', '#d8b23c'], w = 46;
  cols.forEach((col, i) => fbox(g, R.x + (R.side ? (R.w - w * cols.length) / 2 : 0) + i * w, R.y + R.h - 30, w, 26, col));
});

addDesign('paper', 'calendar', '달력', { paper:'#f8f6f1', ink:'#232227', soft:'#8b867f', m:64, f:['disp','mono','pen'] }, c => {
  const g = c.g; paperFill(c);
  const [bx, by, bw, bh] = c.P.band;
  if (bh < bw) for (let x = 90; x < c.W - 60; x += 76) { const y = 32; dot(g, x, y, 9, 'rgba(0,0,0,.35)'); g.strokeStyle = '#98948d'; g.lineWidth = 5; g.beginPath(); g.ellipse(x, y - 4, 7, 17, .25, 0, TAU); g.stroke(); }
  hair(c, 'rgba(0,0,0,.12)', 2, 2);
}, c => {
  const { g, R, cap, day } = c;
  const first = new Date(day.yy, day.m - 1, 1).getDay(), days = new Date(day.yy, day.m, 0).getDate(), weeks = Math.ceil((first + days) / 7);
  const cal = (x, y, w, h) => {
    const cw = w / 7, ch = h / (weeks + 1), fs = Math.min(ch * .62, cw * .48);
    [...'일월화수목금토'].forEach((t, i) => frameText(g, t, x + cw * (i + .5), y + ch / 2, fs * .9, 'sans', i ? c.soft : '#b4473e', cw * .9));
    for (let n = 1; n <= days; n++) {
      const k = first + n - 1, X = x + cw * (k % 7 + .5), Y = y + ch * (Math.floor(k / 7) + 1.5);
      if (n === day.day && c.date) { g.strokeStyle = '#c2453a'; g.lineWidth = 5; g.beginPath(); g.ellipse(X, Y, fs * 1.05, fs * .8, -.2, .3, TAU + .1); g.stroke(); }
      frameText(g, String(n), X, Y, fs, 'mono', k % 7 ? c.ink : '#b4473e', cw * .9);
    }
  };
  const head = (r, align) => stack(g, r, [{ t:String(day.m), f:'disp', s:R.side ? R.w * .46 : r.h * .46, c:c.ink, lh:1.05 }, { t:cap || '우리의 ' + day.m + '월', f:'pen', s:R.side ? R.w * .2 : Math.min(r.h * .2, 74), c:c.ink, n:R.side ? 7 : 3 }, { t:`${day.y}  찰칵부스`, f:'mono', s:R.side ? R.w * .09 : 30, c:c.soft, n:1 }], align);
  if (R.side) { head({ ...R, h:1100 }, 'center'); cal(R.x - 12, R.y + 1220, R.w + 24, Math.min(620, R.h - 1220)); return; }
  const k = cap && R.w < 1500 ? .45 : .34;
  head({ x:R.x, y:R.y, w:R.w * k, h:R.h }, 'center');
  const cw = Math.min(R.w * (.96 - k), R.h * 3.2); cal(R.x + R.w - cw, R.y + 6, cw, R.h - 12);
});

/* ===== 4. 패턴: 무늬 바탕 + 사진 흰 테 + 글 라벨 ===== */
function pattern(id, name, o, paint, look = {}) {
  addDesign('pattern', id, name, { m:76, fixed:true, f:[look.tf, look.cf].filter(Boolean), ...o }, c => {
    paint(c); grain(c, .7);
    if (look.mat !== false) mats(c, look.matColor || '#fdfbf6', look.t || 16, 18);
  }, c => {
    const R = plate(c, c.R, look.plate || '#fdfbf6', { line:look.line, w:c.R.w > 1500 ? c.R.w * .62 : c.R.w * .9, r:look.r });
    lockup(c, R, { titleFont:look.tf || 'serif', capFont:look.cf || 'bold', title:look.title, sp:look.sp });
  });
}
const patFill = (c, key, size, fn, k = 1) => tiled(c.g, tile(key, size, size, fn), 0, 0, c.W, c.H, k);
pattern('check', '깅엄 체크', { paper:'#7f9cc4', ink:'#2e4668', soft:'#66799a' }, c => patFill(c, 'gingham' + c.paper, 100, q => {
  fbox(q, 0, 0, 100, 100, '#f8f5ee'); q.fillStyle = shade(c.paper, 0, .55); q.fillRect(0, 0, 50, 100); q.fillRect(0, 0, 100, 50);
  for (let i = -100; i < 100; i += 5) { line(q, i, 0, i + 100, 100, 'rgba(255,255,255,.14)', 1.2); }
}), { line:'rgba(60,90,130,.35)' });
pattern('tartan', '타탄', { paper:'#8e2a2b', ink:'#3a1d1c', soft:'#80564f' }, c => patFill(c, 'tartan' + c.paper, 240, q => {
  fbox(q, 0, 0, 240, 240, c.paper);
  const band = (at, w, col) => { q.fillStyle = col; q.fillRect(at, 0, w, 240); q.fillRect(0, at, 240, w); };
  band(20, 76, 'rgba(14,36,34,.55)'); band(130, 26, 'rgba(14,36,34,.55)'); band(46, 5, 'rgba(236,214,160,.75)'); band(64, 5, 'rgba(236,214,160,.75)'); band(196, 7, 'rgba(245,240,225,.6)'); band(176, 3, 'rgba(10,20,30,.7)');
  for (let i = -240; i < 240; i += 6) line(q, i, 0, i + 240, 240, 'rgba(0,0,0,.13)', 2);
}, 1), { plate:'#f4ead3', line:'#8e2a2b', cf:'batang' });
pattern('dots', '물방울', { paper:'#3f4f43', ink:'#2c3a30', soft:'#66765f' }, c => patFill(c, 'dots' + c.paper, 92, q => {
  fbox(q, 0, 0, 92, 92, c.paper); const col = isLight(c.paper) ? '#fffdf6' : '#efe6d0';
  for (const [x, y] of [[23, 23], [69, 69]]) { dot(q, x + 1, y + 2, 11, 'rgba(0,0,0,.2)'); dot(q, x, y, 11, col); }
}), { r:200, cf:'hand', tf:'serif' });
pattern('stripe', '스트라이프', { paper:'#d98f86', ink:'#7a3f3c', soft:'#a06b64' }, c => patFill(c, 'stripe' + c.paper, 96, q => {
  fbox(q, 0, 0, 96, 96, '#f7f1e6'); fbox(q, 0, 0, 34, 96, c.paper); fbox(q, 42, 0, 4, 96, c.paper); fbox(q, 56, 0, 2, 96, shade(c.paper, -.2, .6));
  for (let i = 0; i < 96; i += 4) fbox(q, i, 0, 1, 96, 'rgba(120,90,60,.07)');
}), { matColor:'#fdfbf6', title:'찰칵부스', cf:'batang' });
pattern('chess', '바둑판', { paper:'#26242a', ink:'#1e1d21', soft:'#6a6870' }, c => patFill(c, 'chess' + c.paper, 128, q => {
  fbox(q, 0, 0, 128, 128, '#efeae0'); fbox(q, 0, 0, 64, 64, c.paper); fbox(q, 64, 64, 64, 64, c.paper);
}), { matColor:'#efeae0', t:22, r:4, cf:'poster', tf:'poster', sp:.06 });
pattern('flower', '레트로 꽃', { paper:'#b9652f', ink:'#5b3218', soft:'#8f6540' }, c => patFill(c, 'flower' + c.paper, 260, q => {
  fbox(q, 0, 0, 260, 260, c.paper);
  const fl = (x, y, r, col, core) => { for (const dx of [-260, 0, 260]) for (const dy of [-260, 0, 260]) { const X = x + dx, Y = y + dy; for (let i = 0; i < 6; i++) { const a = i * TAU / 6; q.save(); q.translate(X + Math.cos(a) * r * .56, Y + Math.sin(a) * r * .56); q.rotate(a); q.fillStyle = col; q.beginPath(); q.ellipse(0, 0, r * .5, r * .34, 0, 0, TAU); q.fill(); q.restore(); } dot(q, X, Y, r * .36, core); dot(q, X, Y, r * .15, col); } };
  fl(62, 70, 52, '#f1e3c3', '#d69a2d'); fl(196, 190, 60, '#e3ad4b', '#6f3d22'); fl(204, 48, 30, '#8c8f5a', '#f1e3c3'); fl(52, 204, 34, '#e9c3a4', '#a4492c');
  for (const [x, y, a] of [[132, 120, .7], [132, 232, -.8], [14, 134, 2.2], [246, 120, 1.2]]) { q.save(); q.translate(x, y); q.rotate(a); q.fillStyle = '#6f7445'; q.beginPath(); q.ellipse(0, 0, 24, 9, 0, 0, TAU); q.fill(); q.restore(); }
}), { plate:'#f4e7c9', r:200, cf:'batang' });
pattern('wave', '물결', { paper:'#2d4a73', ink:'#1f3354', soft:'#607391' }, c => patFill(c, 'wave' + c.paper, 128, q => {
  fbox(q, 0, 0, 128, 128, c.paper); const col = isLight(c.paper) ? 'rgba(255,255,255,.9)' : 'rgba(226,236,248,.62)';
  for (let row = 0; row <= 4; row++) for (let i = -1; i <= 2; i++) { const x = i * 128 + (row % 2 ? 64 : 0), y = row * 32 + 32; dot(q, x, y, 62, c.paper); q.strokeStyle = col; q.lineWidth = 3.5; for (const r of [58, 43, 28, 13]) { q.beginPath(); q.arc(x, y, r, Math.PI, TAU); q.stroke(); } }
}, 1), { line:'rgba(45,74,115,.45)', cf:'batang' });
addDesign('pattern', 'marble', '대리석', { paper:'#e9e6e2', ink:'#27242a', soft:'#6f6a70', m:76, f:['batang','ital'] }, c => {
  const g = c.g, dark = !isLight(c.paper);
  const t = tile('marble' + c.paper, 600, 900, (q, w, h) => {
    fbox(q, 0, 0, w, h, c.paper); const r = rng(21);
    for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h, rr = 40 + r() * 190; dot(q, x, y, rr, rad(q, x, y, 0, rr, [r() < .55 ? (dark ? 'rgba(255,255,255,.07)' : 'rgba(120,112,118,.14)') : (dark ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.6)'), 'rgba(128,128,128,0)'])); }
    const vein = (x, y, a, len, lw, al, depth) => { q.lineCap = 'round'; for (let i = 0; i < len; i++) { a += (r() - .5) * .75; const X = x + Math.cos(a) * 11, Y = y + Math.sin(a) * 11; line(q, x, y, X, Y, dark ? `rgba(232,226,215,${al})` : `rgba(82,76,86,${al})`, lw * (1 - i / len * .7)); x = X; y = Y; if (depth && r() < .045) vein(x, y, a + (r() < .5 ? -.9 : .9), len * .34, lw * .5, al * .8, depth - 1); } };
    for (let i = 0; i < 7; i++) vein(r() * w, -20 + (i % 3) * h * .3, .7 + r() * .9, 70 + r() * 60, 1.2 + r() * 3.4, .28 + r() * .3, 2);
    for (let i = 0; i < 5; i++) { let x = r() * w, y = r() * h; q.strokeStyle = 'rgba(190,150,80,.55)'; q.lineWidth = 1.2; q.beginPath(); q.moveTo(x, y); for (let k = 0; k < 24; k++) { x += 6 + r() * 6; y += (r() - .3) * 14; q.lineTo(x, y); } q.stroke(); }
  });
  g.drawImage(t, 0, 0, c.W, c.H);
  const gold = lin(g, 0, 0, c.W, c.H, ['#a9853f', '#ecd79a', '#b08c45', '#f1dea6', '#9c7a37']);
  for (const [x, y, w, h] of c.cells) sbox(g, x - 6, y - 6, w + 12, h + 12, gold, 9);
}, c => lockup(c, c.R, { titleFont:'serif', capFont:'batang', subFont:'ital' }));
addDesign('pattern', 'denim', '데님 스티치', { paper:'#3f5a80', ink:'#3b2413', soft:'#6b4a2c', m:80, fixed:true, f:['tall','poster'] }, c => {
  const g = c.g; fbox(g, 0, 0, c.W, c.H, c.paper);
  patFill(c, 'denim', 96, q => { const r = rng(6); for (let i = -96; i < 96; i += 6) { line(q, i, 0, i + 96, 96, 'rgba(255,255,255,.13)', 2); line(q, i + 3, 0, i + 99, 96, 'rgba(8,16,40,.2)', 2); } for (let i = 0; i < 520; i++) fbox(q, r() * 96, r() * 96, 1 + r() * 2.5, 1.5, `rgba(${r() < .7 ? '210,225,245' : '5,10,30'},${r() * .45})`); }, 2);
  fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, c.W, 0, [[0, 'rgba(255,255,255,0)'], [.3, 'rgba(255,255,255,.09)'], [.55, 'rgba(0,0,0,.05)'], [.8, 'rgba(255,255,255,.07)'], [1, 'rgba(0,0,0,.1)']]));
  const th = '#d99a45';
  for (const o of [20, 38]) stitches(g, o, o, c.W - o * 2, c.H - o * 2, th, 6, 22);
  for (const [x, y, w, h] of c.cells) { g.save(); shadow(g, 12, 5, 'rgba(0,0,0,.45)'); fbox(g, x - 7, y - 7, w + 14, h + 14, '#e9e2d3'); g.restore(); stitches(g, x - 17, y - 17, w + 34, h + 34, th, 5, 20); }
}, c => {
  const g = c.g, R = plate(c, c.R, '#b98652', { w:c.R.w > 1500 ? 1100 : c.R.w * .8, r:14 });
  stitches(g, R.bx + 16, R.by + 16, R.bw - 32, R.bh - 32, '#6d431f', 4, 16);
  for (const x of [R.bx + 38, R.bx + R.bw - 38]) { dot(g, x, R.by + R.bh / 2, 13, rad(g, x - 4, R.by + R.bh / 2 - 4, 1, 16, ['#ffe0ad', '#8a5a2b'])); }
  lockup(c, inner(R, 24, 6), { titleFont:'tall', capFont:'poster', title:'CHALKAK DENIM', sp:.08, subFont:'bold' });
});

/* ===== 5. 리본·레이스 ===== */
addDesign('ribbon', 'satin', '새틴 리본', { paper:'#f7e9e6', ink:'#7c3a49', soft:'#a4707a', m:80, f:['batang','ital'] }, c => {
  const g = c.g; paperFill(c); const col = isLight(c.paper) ? '#c9768a' : '#d8b98a';
  satinBand(g, 26, -40, 28, c.H + 80, col, true); satinBand(g, c.W - 54, -40, 28, c.H + 80, col, true);
  mats(c, '#fffdfa', 12, 16);
}, c => {
  const { g, R } = c, [bx, by, bw, bh] = c.P.band, col = isLight(c.paper) ? '#c9768a' : '#d8b98a';
  if (R.side) { bow(g, R.x + R.w / 2, R.y + 170, R.w * .42, col); lockup(c, inner(R, 0, 440), { titleFont:'serif', capFont:'batang', subFont:'sans' }); return; }
  const low = by > c.H / 2, y = low ? by + 62 : by + bh - 62, r = Math.min(105, bw * .09, bh * .22);
  satinBand(g, -40, y - 15, c.W + 80, 30, col, false); bow(g, c.W / 2, y - 8, r, col);
  lockup(c, { ...R, y:low ? y + r * 1.02 : R.y, h:low ? R.y + R.h - y - r * 1.02 : y - R.y - r * .75 }, { titleFont:'serif', capFont:'batang', subFont:'sans' });
});
/* 레이스 한 조각: 물결 가장자리 + 구멍 */
function laceTile(back) {
  return tile('lace' + back, 80, 76, q => {
    const white = '#fbf8f1';
    fbox(q, 0, 0, 80, 40, white); dot(q, 40, 38, 36, white);
    for (let i = 0; i < 9; i++) { const a = Math.PI * i / 8; dot(q, 40 + Math.cos(a) * 36, 40 + Math.sin(a) * 30, 6, white); dot(q, 40 + Math.cos(a) * 27, 40 + Math.sin(a) * 23, 3.4, back); }
    dot(q, 40, 40, 10, back); for (let i = 0; i < 6; i++) dot(q, 40 + Math.cos(i * TAU / 6) * 17, 39 + Math.sin(i * TAU / 6) * 16, 3.6, back);
    for (const x of [0, 80]) { dot(q, x, 28, 7, back); dot(q, x, 52, 0, white); }
    for (let x = 8; x < 80; x += 16) dot(q, x, 9, 4, back);
    for (let x = 0; x < 80; x += 10) dot(q, x, 18, 1.8, back);
    q.strokeStyle = 'rgba(160,140,120,.35)'; q.lineWidth = 1.5; q.beginPath(); q.arc(40, 38, 31, 0, Math.PI); q.stroke();
  });
}
function laceStrip(g, len, back, th = 62) { const t = laceTile(back), k = th / 76, w = 80 * k, n = Math.max(1, Math.round(len / w)); for (let i = 0; i < n; i++) g.drawImage(t, i * len / n, 0, len / n + .5, th); }
addDesign('ribbon', 'lace', '레이스', { paper:'#c8a4a4', ink:'#5d3238', soft:'#8c6064', m:84, fixed:true, f:['batang','ital'] }, c => {
  const g = c.g; paperFill(c);
  g.save(); shadow(g, 10, 4, 'rgba(60,30,30,.3)');
  g.save(); g.translate(0, 0); laceStrip(g, c.W, c.paper); g.restore();
  g.save(); g.translate(c.W, c.H); g.rotate(Math.PI); laceStrip(g, c.W, c.paper); g.restore();
  g.save(); g.translate(0, c.H); g.rotate(-Math.PI / 2); laceStrip(g, c.H, c.paper); g.restore();
  g.save(); g.translate(c.W, 0); g.rotate(Math.PI / 2); laceStrip(g, c.H, c.paper); g.restore();
  g.restore();
  mats(c, '#fbf8f1', 10, 10);
}, c => { const R = plate(c, c.R, '#fbf8f1', { w:c.R.w > 1500 ? 1200 : c.R.w * .84, r:200, line:'rgba(150,100,100,.4)' }); lockup(c, inner(R, 0, -12), { titleFont:'serif', capFont:'batang', subFont:'sans', size:c.R.side ? 0 : Math.min(c.R.h * .34, 110) }); });
function pearlLine(g, x0, y0, x1, y1, r) { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(l / (r * 2.02))); for (let i = 0; i < n; i++) pearl(g, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, r); }
addDesign('ribbon', 'pearl', '진주 줄', { paper:'#2a2630', ink:'#f3ece2', soft:'#bfb3b8', m:80, f:['ital','batang'] }, c => {
  const g = c.g; paperFill(c); vignette(c, .3);
  for (const [x, y, w, h] of c.cells) { /* 칸 사이 가운데에 놓아 두 줄이 겹치게 */
  const o = { g22:44, g23:24, h4:20, b13:20, z4:34, one:44 }[c.P.layout] || 16, r = o < 18 ? 15 : 19; sbox(g, x - 2, y - 2, w + 4, h + 4, '#e8dfd2', 4); pearlLine(g, x - o, y - o, x + w + o, y - o, r); pearlLine(g, x + w + o, y - o, x + w + o, y + h + o, r); pearlLine(g, x + w + o, y + h + o, x - o, y + h + o, r); pearlLine(g, x - o, y + h + o, x - o, y - o, r); }
}, c => {
  const { g, R } = c, r = lockup(c, inner(R, 0, R.side ? 0 : 20), { titleFont:'ital', title:'Chalkak', capFont:'batang', sp:.04, sub:c.date ? `찰칵부스  ·  ${c.day.full}` : '찰칵부스' });
  if (!R.side && r) { const hw = r.w / 2 + 90; for (const k of [-1, 1]) for (let i = 0; i < 5; i++) { const x = R.x + R.w / 2 + k * (hw + i * 34); if (x > R.x + 10 && x < R.x + R.w - 10) pearl(g, x, R.y + R.h / 2, 13 - i * 2); } }
});
addDesign('ribbon', 'velvet', '벨벳과 금박', { paper:'#511823', ink:'#e9cf92', soft:'#c9a96c', m:80, f:['batang','disp','ital'] }, c => {
  const g = c.g; fbox(g, 0, 0, c.W, c.H, c.paper);
  const nap = tile('velvet', 200, 200, q => { const r = rng(17); for (let i = 0; i < 2600; i++) { const x = r() * 200, y = r() * 200; line(q, x, y, x + 1, y + 2 + r() * 5, r() < .5 ? 'rgba(255,200,210,.07)' : 'rgba(0,0,0,.14)', 1.4); } });
  tiled(g, nap, 0, 0, c.W, c.H, 2);
  fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, c.W, c.H * .55, [[0, 'rgba(0,0,0,.35)'], [.28, 'rgba(255,190,200,.12)'], [.45, 'rgba(0,0,0,.18)'], [.72, 'rgba(255,190,200,.09)'], [1, 'rgba(0,0,0,.38)']]));
  const gold = goldFill(c);
  sbox(g, 24, 24, c.W - 48, c.H - 48, gold, 5); sbox(g, 36, 36, c.W - 72, c.H - 72, gold, 2);
  for (const [x, y, w, h] of c.cells) { sbox(g, x - 7, y - 7, w + 14, h + 14, gold, 10); sbox(g, x - 19, y - 19, w + 38, h + 38, gold, 2); }
}, c => lockup(c, inner(c.R, 10, 10), { titleFont:'disp', title:'CHALKAK', capFont:'batang', subFont:'ital', ink:goldFill(c), sp:.3 }));
function goldFill(c) { return lin(c.g, 0, 0, c.W, c.H, ['#b8924b', '#f3e0a6', '#b08a43', '#f7e8b4', '#a37f3a', '#ecd493', '#b8924b']); }
/* 새틴 자수: 실 한 올씩 */
function stitchFill(g, path, x, y, r, color, ang = .7) {
  g.save(); g.save(); shadow(g, r * .2, r * .12, 'rgba(60,30,20,.35)'); path(); g.fillStyle = color; g.fill(); g.restore();
  path(); g.clip(); g.translate(x, y); g.rotate(ang); g.lineCap = 'round';
  const step = Math.max(5, r * .13);
  for (let i = -r * 1.8, k = 0; i < r * 1.8; i += step, k++) { line(g, -r * 1.8, i, r * 1.8, i, shade(color, k % 2 ? .22 : -.14), step * .72); line(g, -r * 1.8, i - step * .2, r * 1.8, i - step * .2, 'rgba(255,255,255,.18)', step * .16); }
  g.restore();
}
addDesign('ribbon', 'embroidery', '자수 하트', { paper:'#ebe3d2', ink:'#8d2f35', soft:'#8b6a55', m:88, f:['hand'] }, c => {
  const g = c.g; paperFill(c);
  patFill(c, 'aida' + (isLight(c.paper) ? 'l' : 'd'), 24, q => { for (let i = 0; i < 24; i += 6) { fbox(q, i, 0, 2.4, 24, 'rgba(255,255,255,.2)'); fbox(q, 0, i, 24, 2.4, 'rgba(100,75,45,.12)'); } }, 1);
  const red = isLight(c.paper) ? '#a8343c' : '#e7c58a';
  stitches(g, 30, 30, c.W - 60, c.H - 60, red, 7, 24);
  mats(c, '#f8f3e8', 10, 8);
  for (const [x, y, w, h] of c.cells) stitches(g, x - 22, y - 22, w + 44, h + 44, shade(isLight(c.paper) ? '#6d7f56' : '#cbd4ae', 0), 4, 14);
  const [bx, by, bw, bh] = c.P.band, side = bh > bw;
  for (const [fx, fy, r] of side ? [[.5, .1, 66], [.3, .9, 40], [.66, .93, 28]] : [[.11, .45, 58], [.17, .7, 32], [.89, .5, 58], [.83, .27, 32]]) stitchFill(g, () => heartPath(g, bx + bw * fx, by + bh * fy, r), bx + bw * fx, by + bh * fy, r, fx < .5 ? '#a8343c' : '#c9737a', fx < .5 ? .7 : -.7);
}, c => lockup(c, inner(c.R, c.R.side ? 0 : c.R.w * (c.cap.length > 14 ? .09 : .2), 0), { titleFont:'hand', title:'소중한 마음', capFont:'hand', sp:.04 }));

/* ===== 6. 화면 (어느 서비스도 아닌 일반 모양) ===== */
addDesign('screen', 'chat', '메신저 대화', { paper:'#aebfce', ink:'#1f2933', soft:'#43546a', m:72, radius:48, fixed:true }, c => {
  fbox(c.g, 0, 0, c.W, c.H, c.paper); fbox(c.g, 0, 0, c.W, c.H, lin(c.g, 0, 0, 0, c.H, ['rgba(255,255,255,.2)', 'rgba(255,255,255,0)', 'rgba(40,60,90,.1)']));
  c.g.save(); shadow(c.g, 14, 5, 'rgba(30,45,70,.25)'); for (const [x, y, w, h] of c.cells) rbox(c.g, x - 9, y - 9, w + 18, h + 18, 56, '#fff'); c.g.restore();
}, c => {
  const { g, R, cap, day, date } = c, dark = isLight(c.paper) ? '#2b3a4d' : '#e8edf4';
  const bubble = (r, text, mine, fsz, lines) => {
    let fs = fsz, ls; for (;;) { ls = frameWrap(g, text, fs, 'sans', r.w - fs * 1.4); if ((ls.length <= lines && ls.length * fs * 1.35 + fs * .8 <= r.h) || fs < 14) break; fs *= .93; }
    setFont(g, 'sans', fs); const w = Math.min(r.w, Math.max(...ls.map(t => g.measureText(t).width)) + fs * 1.4), h = ls.length * fs * 1.35 + fs * .8, x = mine ? r.x + r.w - w : r.x, y = r.y;
    g.save(); shadow(g, 8, 3, 'rgba(30,45,70,.2)'); rbox(g, x, y, w, h, Math.min(fs * .95, h / 2), mine ? '#3d5a86' : '#fff');
    g.fillStyle = mine ? '#3d5a86' : '#fff'; g.beginPath(); const tx = mine ? x + w - fs * .5 : x + fs * .5; g.moveTo(tx, y + fs * .15); g.lineTo(tx + (mine ? fs * .9 : -fs * .9), y - fs * .05); g.lineTo(tx + (mine ? fs * .2 : -fs * .2), y + fs * .8); g.fill(); g.restore();
    ls.forEach((t, i) => frameText(g, t, x + fs * .7, y + fs * .4 + fs * 1.35 * (i + .5), fs, 'sans', mine ? '#fff' : '#1f2933', w - fs * 1.2, 0, 'left'));
    return { x, y, w, h };
  };
  const meta = (x, y, align, t = '오후 3:07') => frameText(g, t, x, y, 28, 'sans', dark, 200, 0, align);
  if (R.side) { frameText(g, '우리 셋', R.x, R.y + 30, R.w * .14, 'bold', dark, R.w, 0, 'left'); const a = bubble({ x:R.x, y:R.y + 130, w:R.w, h:500 }, '오늘 사진 어때?', false, R.w * .12, 4); meta(a.x + 8, a.y + a.h + 34, 'left'); const b = bubble({ x:R.x, y:a.y + a.h + 110, w:R.w, h:1100 }, cap || '완전 마음에 들어', true, R.w * .12, 10); meta(b.x + b.w - 8, b.y + b.h + 34, 'right', date ? day.md : '읽음'); frameText(g, '찰칵부스', R.x + R.w / 2, R.y + R.h - 30, R.w * .09, 'bold', dark, R.w, .2); return; }
  const H = R.h, w = R.w, fs = Math.min(H * .17, 66);
  const a = bubble({ x:R.x, y:R.y + 12, w:w * .6, h:H * .34 }, '오늘 사진 어때?', false, fs, 1); meta(a.x + a.w + 16, a.y + a.h - 18, 'left');
  const b = bubble({ x:R.x + w * .22, y:a.y + a.h + H * .06, w:w * .78, h:H - a.h - H * .06 - 70 }, cap || '완전 마음에 들어', true, fs, 2); meta(b.x - 16, b.y + b.h - 18, 'right', date ? day.md : '읽음');
  frameText(g, '찰칵부스', R.x, R.y + H - 26, 30, 'bold', dark, w * .4, .2, 'left');
});
addDesign('screen', 'player', '음악 재생기', { paper:'#3a3552', ink:'#f6f3fb', soft:'#bcb4d2', m:76, radius:30, f:[] }, c => {
  const g = c.g; fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, 0, c.H, [shade(c.paper, .14), c.paper, shade(c.paper, -.55)])); grain(c, .5);
  g.save(); shadow(g, 40, 18, 'rgba(0,0,0,.45)'); for (const [x, y, w, h] of c.cells) rbox(g, x, y, w, h, 30, '#000'); g.restore();
}, c => {
  const { g, R, cap, day, date } = c;
  const icons = (cx, cy, u) => {
    dot(g, cx, cy, u, c.ink); const d = isLight(c.ink) ? '#2b2740' : '#fff';
    g.fillStyle = d; g.beginPath(); g.moveTo(cx - u * .26, cy - u * .4); g.lineTo(cx + u * .44, cy); g.lineTo(cx - u * .26, cy + u * .4); g.fill();
    for (const k of [-1, 1]) { const x = cx + k * u * 3; g.fillStyle = c.ink; g.beginPath(); g.moveTo(x - k * u * .45, cy - u * .45); g.lineTo(x + k * u * .3, cy); g.lineTo(x - k * u * .45, cy + u * .45); g.fill(); fbox(g, x + k * u * .3 - (k < 0 ? u * .14 : 0), cy - u * .45, u * .14, u * .9, c.ink); }
  };
  const barAt = (y, fs) => { rbox(g, R.x, y - 4, R.w, 8, 4, shade(c.soft, 0, .35)); rbox(g, R.x, y - 4, R.w * .58, 8, 4, c.ink); dot(g, R.x + R.w * .58, y, 14, c.ink); frameText(g, '2:08', R.x, y + fs * 1.3, fs, 'sans', c.soft, R.w * .3, 0, 'left'); frameText(g, '3:41', R.x + R.w, y + fs * 1.3, fs, 'sans', c.soft, R.w * .3, 0, 'right'); };
  const title = cap || '우리가 제일 좋아한 노래', sub = date ? `찰칵부스  ·  ${day.full}` : '찰칵부스';
  if (R.side) { stack(g, { ...R, h:R.h - 700 }, [{ t:title, f:'bold', s:R.w * .15, c:c.ink, n:9 }, { t:sub, f:'sans', s:R.w * .09, c:c.soft, n:3 }], 'left', 'bottom'); barAt(R.y + R.h - 520, R.w * .08); icons(R.x + R.w / 2, R.y + R.h - 200, R.w * .11); return; }
  const H = R.h, u = Math.min(H * .1, 38);
  stack(g, { x:R.x, y:R.y + 6, w:R.w - 110, h:H * .48 }, [{ t:title, f:'bold', s:H * .2, c:c.ink, n:2, lh:1.2 }, { t:sub, f:'sans', s:H * .1, c:c.soft, n:1, gap:6 }], 'left');
  heartPath(g, R.x + R.w - 44, R.y + H * .2, 36); g.fillStyle = '#e8798c'; g.fill();
  barAt(R.y + H * .6, Math.min(30, H * .085)); icons(R.x + R.w / 2, R.y + H - u - 6, u);
});
function bevel(g, x, y, w, h, down = false, fill = '#d4d0c8') { fbox(g, x, y, w, h, fill); const a = down ? '#6e6b65' : '#fffefa', b = down ? '#fffefa' : '#55524d'; fbox(g, x, y, w, 5, a); fbox(g, x, y, 5, h, a); fbox(g, x, y + h - 5, w, 5, b); fbox(g, x + w - 5, y, 5, h, b); }
addDesign('screen', 'oldwin', '옛날 컴퓨터 창', { paper:'#5f8a8b', ink:'#161616', soft:'#44423e', m:66, inset:[.016,.075,.016,.016], fixed:true, f:['mono'] }, c => {
  const g = c.g; fbox(g, 0, 0, c.W, c.H, c.paper); grain(c, .4);
  c.frames.forEach(([x, y, w, h], i) => {
    const [px, py, pw, ph] = c.cells[i], th = py - y - 14;
    g.save(); shadow(g, 2, 10, 'rgba(0,0,0,.35)'); bevel(g, x, y, w, h); g.restore();
    fbox(g, x + 9, y + 9, w - 18, th, lin(g, x, 0, x + w, 0, ['#2b3f70', '#7f9cc9']));
    frameText(g, `사진 ${i + 1}.jpg`, x + 26, y + 9 + th / 2, th * .5, 'bold', '#fff', w * .5, 0, 'left');
    const b = th * .7; for (let k = 0; k < 3; k++) { const X = x + w - 14 - (3 - k) * (b + 7), Y = y + 9 + (th - b) / 2; bevel(g, X, Y, b, b); if (k === 0) fbox(g, X + b * .24, Y + b * .66, b * .4, b * .1, '#111'); if (k === 1) sbox(g, X + b * .24, Y + b * .24, b * .5, b * .48, '#111', 4); if (k === 2) { line(g, X + b * .28, Y + b * .28, X + b * .72, Y + b * .72, '#111', 5); line(g, X + b * .72, Y + b * .28, X + b * .28, Y + b * .72, '#111', 5); } }
    bevel(g, px - 6, py - 6, pw + 12, ph + 12, true, '#222');
  });
}, c => {
  const { g, R, cap, day, date } = c, w = Math.min(R.w, R.side ? R.w : 1500), x = R.x + (R.w - w) / 2, h = R.side ? Math.min(R.h, 1100) : R.h, y = R.y + (R.h - h) / 2;
  g.save(); shadow(g, 2, 10, 'rgba(0,0,0,.35)'); bevel(g, x, y, w, h); g.restore();
  const th = R.side ? 80 : Math.min(60, h * .2);
  fbox(g, x + 9, y + 9, w - 18, th, lin(g, x, 0, x + w, 0, ['#2b3f70', '#7f9cc9'])); frameText(g, '알림', x + 26, y + 9 + th / 2, th * .5, 'bold', '#fff', w * .4, 0, 'left');
  const bh = R.side ? 90 : Math.min(72, h * .22), bw = R.side ? w * .6 : 220;
  stack(g, { x:x + 30, y:y + th + 14, w:w - 60, h:h - th - bh - 46 }, [{ t:cap || '행복한 순간이 저장되었습니다', f:'bold', s:R.side ? w * .12 : h * .2, c:c.ink, n:R.side ? 9 : 2 }, { t:date ? `찰칵부스  ${day.full}` : '찰칵부스', f:'sans', s:R.side ? w * .075 : h * .09, c:c.soft, n:R.side ? 3 : 1 }]);
  const bx = x + (w - bw) / 2, by = y + h - bh - 18; bevel(g, bx, by, bw, bh); frameText(g, '확인', bx + bw / 2, by + bh / 2, bh * .46, 'bold', '#111', bw * .7);
  g.save(); g.setLineDash([5, 5]); sbox(g, bx + 12, by + 12, bw - 24, bh - 24, '#444', 2); g.restore();
});
/* 점 글자: 작게 그려 크게 늘린다 */
function pixelText(c, text, R, color, maxLines) {
  const k = 7, w = Math.max(20, Math.round(R.w / k)), h = Math.max(20, Math.round(R.h / k));
  const t = mk(w, h), q = t.getContext('2d');
  stack(q, { x:1, y:0, w:w - 2, h }, [{ t:text, f:'bold', s:Math.min(h * .48, R.side ? w * .2 : 22), c:color, n:maxLines, lh:1.3 }]);
  const im = q.getImageData(0, 0, w, h), p = im.data; for (let i = 3; i < p.length; i += 4) p[i] = p[i] > 96 ? 255 : 0; q.putImageData(im, 0, 0);
  c.g.save(); c.g.imageSmoothingEnabled = false; c.g.drawImage(t, R.x, R.y, w * k, h * k); c.g.restore();
}
addDesign('screen', 'console', '휴대 게임기', { paper:'#c9c5bc', ink:'#35322e', soft:'#6c6860', m:80, f:['mono'] }, c => {
  const g = c.g; paperFill(c, c.paper, .5);
  fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, c.W, 0, [[0, 'rgba(0,0,0,.18)'], [.06, 'rgba(255,255,255,.25)'], [.18, 'rgba(255,255,255,0)'], [.92, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.22)']]));
  g.save(); shadow(g, 12, 6, 'rgba(0,0,0,.35)'); for (const [x, y, w, h] of c.cells) rbox(g, x - 26, y - 14, w + 52, h + 28, [18, 18, 18, 18], '#4a4b51'); g.restore();
  for (const [x, y, w, h] of c.cells) { sbox(g, x - 5, y - 5, w + 10, h + 10, '#1d1e22', 8); dot(g, x - 16, y + h * .5, 6, '#c2414a'); }
}, c => {
  const { g, R } = c;
  const pad = (x, y, u) => { g.save(); shadow(g, 10, 6, 'rgba(0,0,0,.4)'); rbox(g, x - u, y - u / 3, u * 2, u * 2 / 3, u * .12, '#34353a'); rbox(g, x - u / 3, y - u, u * 2 / 3, u * 2, u * .12, '#34353a'); g.restore(); dot(g, x, y, u * .2, '#4b4c52'); };
  const ab = (x, y, u) => { for (const [dx, dy, t] of [[-u * .72, u * .36, 'B'], [u * .72, -u * .36, 'A']]) { g.save(); shadow(g, 10, 6, 'rgba(0,0,0,.4)'); dot(g, x + dx, y + dy, u * .52, rad(g, x + dx - u * .18, y + dy - u * .2, 1, u * .7, ['#b5506a', '#7a2a42'])); g.restore(); frameText(g, t, x + dx, y + dy, u * .4, 'mono', '#f3d9df', u); } };
  if (R.side) { const S2 = { x:R.x, y:R.y + 40, w:R.w, h:900, side:true }; rbox(g, S2.x, S2.y, S2.w, S2.h, 18, '#9fae88'); pixelText(c, c.cap || '우리 팀 클리어', inner(S2, 20, 20), '#26301f', 9); pad(R.x + R.w / 2, R.y + 1350, R.w * .3); ab(R.x + R.w / 2, R.y + 1800, R.w * .24); frameText(g, '찰칵부스', R.x + R.w / 2, R.y + R.h - 40, R.w * .1, 'bold', c.soft, R.w, .2); return; }
  const H = R.h, narrow = R.w < 1500, u = narrow ? Math.min(78, H * .22) : H * .34, sw = R.w - u * 7.4;
  const S2 = { x:R.x + u * 2.5, y:R.y + 20, w:sw, h:H - 66 };
  rbox(g, S2.x - 12, S2.y - 12, S2.w + 24, S2.h + 24, 18, '#4a4b51'); rbox(g, S2.x, S2.y, S2.w, S2.h, 8, '#a8b68f');
  pixelText(c, c.cap || '우리 팀 클리어', inner(S2, 10, 8), '#232d1c', 3);
  pad(R.x + u * 1.02, R.y + H * .46, u); ab(R.x + R.w - u * 1.35, R.y + H * .46, u);
  frameText(g, c.date ? `찰칵부스  ·  ${c.day.full}` : '찰칵부스', S2.x + S2.w / 2, R.y + H - 14, 30, 'bold', c.soft, sw, .1);
});
addDesign('screen', 'vhs', '비디오테이프', { paper:'#1b1b1d', ink:'#26232b', soft:'#6b655f', m:72, fixed:true, f:['pen','mono','tall'] }, c => {
  const g = c.g; fbox(g, 0, 0, c.W, c.H, c.paper); grain(c, .9);
  for (let y = 16; y < c.H; y += 14) fbox(g, 0, y, c.W, 2, 'rgba(255,255,255,.028)');
  hair(c, '#45454b', 8, 6); hair(c, '#08080a', 2, 4);
}, c => {
  const { g, R, cap, day, date } = c;
  const L = plate(c, R, '#f1ead9', { w:R.w > 1500 ? 1500 : R.w, r:12, sh:1300 });
  const cols = ['#c0533f', '#d9893b', '#e3b64d', '#5f8d86'];
  cols.forEach((col, i) => fbox(g, L.bx, L.by + L.bh * (.66 + i * .065), L.bw, L.bh * .065 + 1, col));
  stack(g, { x:L.x, y:L.by + 8, w:L.w, h:L.bh * .66 - 14 }, [{ t:cap || '우리의 여름방학', f:'pen', s:R.side ? R.w * .24 : L.bh * .3, c:c.ink, n:R.side ? 9 : 2, lh:1.05 }]);
  const y = L.by + L.bh * .96;
  frameText(g, 'T-120  SP', L.x, y - L.bh * .02, Math.min(30, L.bh * .07), 'mono', c.ink, L.w * .34, .1, 'left');
  frameText(g, date ? `찰칵부스 ${day.full}` : '찰칵부스', L.x + L.w, y - L.bh * .02, Math.min(30, L.bh * .07), 'mono', c.ink, L.w * .6, 0, 'right');
});

/* ===== 7. 계절·기념일 ===== */
/* 칸 밖 여백에만 흩뿌리기 */
function scatter(c, n, seed, fn, avoidBandText = true) {
  const q = rng(seed), [bx, by, bw, bh] = c.P.band, T = c.R;
  for (let i = 0, made = 0; i < n * 12 && made < n; i++) {
    const x = q() * c.W, y = q() * c.H;
    if (c.cells.some(([X, Y, w, h]) => x > X - 8 && x < X + w + 8 && y > Y - 8 && y < Y + h + 8)) continue;
    if (avoidBandText && x > T.x + T.w * .14 && x < T.x + T.w * .86 && y > T.y + 20 && y < T.y + T.h - 20) continue;
    fn(x, y, q, made++);
  }
}
addDesign('season', 'birthday', '생일', { paper:'#f7eddc', ink:'#5a3a35', soft:'#96705f', m:76, f:['ital','hand','batang'] }, c => {
  const g = c.g; paperFill(c);
  const cols = ['#c9685e', '#d9a441', '#86a08a', '#8fa6c4', '#d899a5'];
  scatter(c, Math.round(c.H / 22), 31, (x, y, q) => { g.save(); g.translate(x, y); g.rotate(q() * TAU); const col = cols[q() * 5 | 0]; if (q() < .65) fbox(g, -9, -4.5, 18, 9, col); else dot(g, 0, 0, 6, col); g.restore(); });
  mats(c, '#fffdf7', 12, 14);
}, c => {
  const { g, R } = c;
  /* 삼각 가랜드: 종이 깃발 */
  const bunting = (x0, x1, y, sag, n, sz) => {
    const at = t => [x0 + (x1 - x0) * t, y + Math.sin(Math.PI * t) * sag];
    g.strokeStyle = '#8a6a55'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 40; i++) { const [X, Y] = at(i / 40); i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke();
    for (let i = 0; i < n; i++) { const [ax, ay] = at((i + .14) / n), [bx, by] = at((i + .86) / n), col = ['#c9766c', '#d9ab57', '#93a991', '#e4bcc0'][i % 4];
      g.save(); shadow(g, 6, 4, 'rgba(90,60,40,.25)'); g.fillStyle = col; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo((ax + bx) / 2, (ay + by) / 2 + sz); g.fill(); g.restore();
      line(g, ax, ay + 7, bx, by + 7, 'rgba(255,255,255,.6)', 2.5); }
  };
  if (R.side) bunting(R.x - 20, R.x + R.w + 20, R.y + 60, 90, 6, 80);
  else bunting(R.x - 10, R.x + R.w + 10, R.y + 8, 40, Math.round(R.w / 100), Math.min(58, R.h * .16));
  lockup(c, R.side ? { ...R, y:R.y + 320, h:R.h - 320 } : { ...R, y:R.y + R.h * .26, h:R.h * .74 }, { kicker:c.cap ? 'HAPPY BIRTHDAY' : '', titleFont:'ital', title:'Happy Birthday', capFont:'hand', sp:.02 });
});
addDesign('season', 'winter', '크리스마스 리본', { paper:'#223d31', ink:'#f6ecd9', soft:'#dccba6', m:76, fixed:true, f:['batang','ital'] }, c => {
  const g = c.g; fbox(g, 0, 0, c.W, c.H, c.paper);
  patFill(c, 'xplaid', 190, q => { const band = (at, w, col) => { q.fillStyle = col; q.fillRect(at, 0, w, 190); q.fillRect(0, at, 190, w); }; band(30, 62, 'rgba(6,18,12,.34)'); band(116, 9, 'rgba(178,52,52,.75)'); band(136, 4, 'rgba(232,214,170,.45)'); for (let i = -190; i < 190; i += 8) line(q, i, 0, i + 190, 190, 'rgba(255,255,255,.04)', 3); });
  grain(c, .8);
  mats(c, '#f4ecdc', 14, 16);
}, c => {
  const g = c.g, R = c.R;
  const L = plate(c, R, '#f4ecdc', { w:R.w > 1500 ? 1200 : R.w * .88, r:14, line:'#b99a55' });
  /* 리본은 받침 윗변에 걸치고, 글자는 리본 꼬리 아래에서 시작한다 */
  const r = Math.min(64, L.bh * .2), by = L.by - r * .12, top = by + r * 1.16;
  lockup(c, R.side ? { ...L, y:L.by + 130, h:L.bh - 150 } : { ...L, y:top, h:L.by + L.bh - 16 - top }, { titleFont:'ital', title:'Merry Christmas', capFont:'batang', ink:'#27402f', soft:'#8c3b35', sp:.02 });
  bow(g, L.bx + L.bw / 2, by, r, '#9c2630');
});
addDesign('season', 'newyear', '새해 2027', { paper:'#141c33', ink:'#eed7a0', soft:'#c7ae7a', m:76, f:['disp','batang','tall'] }, c => {
  const g = c.g; paperFill(c); fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, 0, c.H, ['rgba(70,90,160,.28)', 'rgba(0,0,0,0)', 'rgba(0,0,0,.3)']));
  const gold = goldFill(c), [bx, by, bw, bh] = c.P.band;
  const burst = (x, y, r, n) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, r0 = r * (i % 2 ? .45 : .26), r1 = r * (i % 2 ? .8 : 1); line(g, x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1, gold, 4); dot(g, x + Math.cos(a) * r * (i % 2 ? .9 : 1.12), y + Math.sin(a) * r * (i % 2 ? .9 : 1.12), 4.5, gold); } };
  const side = bh > bw;
  burst(bx + (side ? bw * .5 : bw * .11), by + (side ? bh * .1 : bh * .42), side ? 150 : Math.min(bh * .34, 130), 20); burst(bx + (side ? bw * .45 : bw * .89), by + (side ? bh * .9 : bh * .5), side ? 130 : Math.min(bh * .3, 115), 18);
  scatter(c, Math.round(c.H / 45), 27, (x, y, q) => dot(g, x, y, 2 + q() * 3, `rgba(240,216,160,${.25 + q() * .5})`));
  for (const [x, y, w, h] of c.cells) sbox(g, x - 8, y - 8, w + 16, h + 16, gold, 4);
}, c => {
  const gold = goldFill(c), R = c.R.side ? c.R : inner(c.R, c.R.w * (c.cap.length > 14 ? .08 : .17), 0);
  stack(c.g, R, [{ t:'2027', f:'disp', s:c.R.side ? R.w * .34 : R.h * .5, c:gold, sp:.08, n:1, lh:1.1 }, { t:c.cap || '새해 복 많이 받으세요', f:'batang', s:c.R.side ? R.w * .16 : R.h * .17, c:gold, n:c.R.side ? 9 : 2, gap:20 }, { t:c.date ? `찰칵부스  ·  ${c.day.full}` : '찰칵부스', f:'sans', s:c.R.side ? R.w * .08 : 32, c:c.soft, sp:.12, n:c.R.side ? 4 : 1, gap:20 }]);
});
addDesign('season', 'sakura', '벚꽃', { paper:'#f8e3e7', ink:'#7a3c50', soft:'#a56c7c', m:80, f:['batang','ital'] }, c => {
  const g = c.g; paperFill(c); fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, c.W, c.H, ['rgba(255,255,255,.55)', 'rgba(255,255,255,0)', 'rgba(255,255,255,.3)']));
  mats(c, '#fffcfb', 12, 14);
  scatter(c, Math.round(c.H / 90), 41, (x, y, q) => petal(g, x, y, 22 + q() * 18, q() * TAU, '#eba4b8', '#fbdfe6', .5 + q() * .5), true);
  const [bx, by, bw, bh] = c.P.band, side = bh > bw;
  const branch = (x, y, k, s) => {
    g.save(); g.translate(x, y); g.scale(k * s, s); g.strokeStyle = '#6e4a40'; g.lineCap = 'round';
    g.lineWidth = 13; g.beginPath(); g.moveTo(-30, 30); g.bezierCurveTo(70, 10, 120, -40, 230, -38); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(100, -10); g.bezierCurveTo(130, 30, 170, 36, 196, 62); g.stroke();
    for (const [X, Y, r, a] of [[60, 4, 52, .2], [132, -44, 44, 1.1], [222, -36, 36, 2], [196, 60, 40, .7], [118, 28, 26, 1.6], [176, -14, 24, .5]]) blossom(g, X, Y, r, a);
    for (const [X, Y] of [[252, -44], [210, 82], [96, -38]]) dot(g, X, Y, 9, '#d9778f');
    g.restore();
  };
  const s = side ? 1.2 : Math.min(1.2, bh / 300) * (bw < 1500 ? .9 : 1.15);
  if (side) { branch(bx, by + 160, 1, s); branch(bx + bw, by + bh - 130, -1, s); }
  else if (c.cap.length > 14) { branch(0, by + bh - 50, 1, s * .55); branch(c.W, by + 40, -1, s * .55); }
  else { branch(0, by + bh * .66, 1, s); branch(c.W, by + bh * .3, -1, s); }
}, c => lockup(c, c.R.side ? inner(c.R, 0, 300) : inner(c.R, c.R.w * (c.cap.length > 14 ? .07 : .13), 0), { titleFont:'batang', title:'봄날의 우리', capFont:'batang', subFont:'sans', sp:.08, size:c.R.side ? 0 : Math.min(c.R.h * .4, 126), subSize:c.R.side ? 0 : 46 }));
addDesign('season', 'summer', '여름 바다', { paper:'#8cc0cf', ink:'#14404e', soft:'#2f6171', m:76, fixed:true, f:['ital','hand'] }, c => {
  const g = c.g, [bx, by, bw, bh] = c.P.band;
  fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, 0, c.H, [[0, shade(c.paper, .45)], [.45, c.paper], [.8, shade(c.paper, -.3)], [1, shade(c.paper, -.18)]]));
  const q = rng(23); g.lineCap = 'round';
  for (let i = 0; i < c.H / 9; i++) { const x = q() * c.W, y = q() * c.H, l = 20 + q() * 60; g.strokeStyle = `rgba(255,255,255,${.12 + q() * .3})`; g.lineWidth = 3 + q() * 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 10, x + l, y); g.stroke(); }
  /* 모래와 파도 거품 */
  const wave = (y0, amp, ph) => { g.beginPath(); g.moveTo(0, c.H); for (let x = 0; x <= c.W; x += 30) g.lineTo(x, y0 + Math.sin(x / 170 + ph) * amp + Math.sin(x / 71 + ph * 2) * amp * .4); g.lineTo(c.W, c.H); g.closePath(); };
  const sy = by > c.H / 2 && bh < bw ? by + bh * .08 : c.H - 190;
  wave(sy - 26, 22, 1); g.fillStyle = 'rgba(255,255,255,.6)'; g.fill(); wave(sy, 18, 2.4); g.fillStyle = '#ecdcbc'; g.fill(); g.save(); g.clip(); grain(c, 1.4); const r = rng(5); for (let i = 0; i < 500; i++) dot(g, r() * c.W, sy + r() * (c.H - sy), 1.5 + r() * 2.5, 'rgba(150,115,70,.35)'); g.restore();
  mats(c, '#fdfbf5', 12, 18);
}, c => {
  const g = c.g, L = plate(c, c.R, '#fdfbf5', { w:c.R.w > 1500 ? 1100 : c.R.w * .8, r:10 });
  tape(g, L.bx + 20, L.by + 16, 130, 46, -.7, '#e0b878', 2); tape(g, L.bx + L.bw - 20, L.by + 16, 130, 46, .7, '#e0b878', 2);
  lockup(c, inner(L, 20, 6), { titleFont:'ital', title:'Summer Sea', capFont:'hand', sp:.04 });
});
addDesign('season', 'autumn', '가을 낙엽', { paper:'#c9ad86', ink:'#4a2c17', soft:'#6f4c2c', m:80, f:['batang','pen'] }, c => {
  const g = c.g; paperFill(c, c.paper, 1.6); vignette(c, .14);
  mats(c, '#f8f1e2', 12, 16);
  const cols = ['#a5462a', '#c9822f', '#8c6a2e', '#b4552d', '#d29b3c'];
  const q = rng(51), [bx, by, bw, bh] = c.P.band, side = bh > bw;
  const n = Math.round(c.H / 300); for (let i = 0; i < n; i++) for (const x of [28, c.W - 28]) leaf(g, x + (q() - .5) * 20, (i + q() * .8) * c.H / n + 60, 58 + q() * 30, (q() - .5) * 1.4 + (x < c.W / 2 ? .5 : -.5), cols[q() * 5 | 0]);
  const spots = side ? [[.3, .1], [.66, .14], [.35, .9], [.7, .86]] : [[.07, .75], [.13, .55], [.93, .7], [.87, .9]];
  spots.forEach(([fx, fy], i) => leaf(g, bx + bw * fx, by + bh * fy, side ? 190 : Math.min(bh * .48, 190), [-.7, .35, .75, -.3][i], cols[(i * 2) % 5]));
}, c => lockup(c, c.R.side ? inner(c.R, 0, 340) : inner(c.R, c.R.w * (c.cap.length > 14 ? .09 : .17), 0), { titleFont:'batang', title:'가을이 온 날', capFont:'batang', sp:.06, size:c.R.side ? 0 : Math.min(c.R.h * .38, 120), subSize:c.R.side ? 0 : 46 }));
function laurel(g, x, y, r, k, color) { for (let i = 0; i < 9; i++) { const a = Math.PI * .5 + k * (.25 + i * .24), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r, t = a + k * Math.PI / 2; for (const o of [-.62, .62]) { g.save(); g.translate(X, Y); g.rotate(t + o); g.beginPath(); g.ellipse(r * .14, 0, r * .15 * (1 - i * .045), r * .055, 0, 0, TAU); g.fillStyle = color; g.fill(); g.restore(); } } g.strokeStyle = color; g.lineWidth = r * .025; g.beginPath(); g.arc(x, y, r, Math.PI * .5, Math.PI * .5 + k * 2.3, k < 0); g.stroke(); }
addDesign('season', 'grad', '졸업', { paper:'#1d2a47', ink:'#efdcae', soft:'#c3b189', m:76, f:['disp','batang','ital'] }, c => {
  const g = c.g; paperFill(c); const gold = goldFill(c);
  sbox(g, 26, 26, c.W - 52, c.H - 52, gold, 5); sbox(g, 40, 40, c.W - 80, c.H - 80, gold, 2);
  mats(c, '#f7f1e1', 10, 16);
}, c => {
  const { g, R } = c, gold = goldFill(c);
  if (R.side) { laurel(g, R.x + R.w / 2, R.y + 280, R.w * .4, 1, gold); laurel(g, R.x + R.w / 2, R.y + 280, R.w * .4, -1, gold); frameText(g, '졸업', R.x + R.w / 2, R.y + 270, R.w * .16, 'batang', gold, R.w * .5); lockup(c, inner(R, 0, 500), { titleFont:'disp', title:'CLASS OF 2027', capFont:'batang', ink:gold, sp:.06 }); return; }
  const r = Math.min(R.h * .36, R.w * .085) * (c.cap.length > 14 ? .62 : 1), cy = R.y + R.h * .46;
  for (const x of [R.x + r * 1.2, R.x + R.w - r * 1.2]) { laurel(g, x, cy, r, 1, gold); laurel(g, x, cy, r, -1, gold); }
  for (const x of [R.x + r * 1.2, R.x + R.w - r * 1.2]) frameText(g, x < R.x + R.w / 2 ? '졸' : '업', x, cy, r * .66, 'batang', gold, r * 1.2);
  lockup(c, inner(R, r * 2.6, 0), { titleFont:'disp', title:'CLASS OF 2027', capFont:'batang', ink:gold, sp:.06 });
});
addDesign('season', 'ourclass', '우리 반 칠판', { paper:'#2f4a3c', ink:'#f3f1e6', soft:'#d4d8c8', m:86, f:['hand','pen'] }, c => {
  const g = c.g; fbox(g, 0, 0, c.W, c.H, c.paper);
  const q = rng(61); for (let i = 0; i < c.H / 90; i++) { const x = q() * c.W, y = q() * c.H, r = 80 + q() * 260; dot(g, x, y, r, rad(g, x, y, 0, r, ['rgba(235,240,230,.07)', 'rgba(235,240,230,0)'])); }
  grain(c, 1.6);
  /* 나무 틀 */
  const t = 34, wood = ['#b98a55', '#d2a66e', '#a97a47'];
  for (const [x, y, w, h, v] of [[0, 0, c.W, t], [0, c.H - t, c.W, t], [0, 0, t, c.H, 1], [c.W - t, 0, t, c.H, 1]]) { fbox(g, x, y, w, h, v ? lin(g, x, 0, x + w, 0, wood) : lin(g, 0, y, 0, y + h, wood)); for (let k = 0; k < 26; k++) { const a = q(), b = q(); v ? fbox(g, x + a * w, y + b * h, 2, 60 + q() * 200, 'rgba(90,55,25,.3)') : fbox(g, x + b * w, y + a * h, 60 + q() * 200, 2, 'rgba(90,55,25,.3)'); } }
  sbox(g, t, t, c.W - t * 2, c.H - t * 2, 'rgba(0,0,0,.4)', 8);
  mats(c, '#f8f6ef', 10, 12);
  c.cells.forEach(([x, y, w], i) => tape(g, x + w / 2, y - 8, 190, 46, (i % 2 ? .05 : -.04), ['#e8cf82', '#a9c4d8', '#e3a9a4', '#b9cf9f'][i % 4], 0, .9));
}, c => {
  const { g, R } = c, r = lockup(c, inner(R, 10, 10), { titleFont:'hand', title:'우리 반 최고', capFont:'hand', subFont:'hand', sp:.04, sub:c.date ? `${c.day.full}  ·  찰칵부스` : '찰칵부스' });
  if (r && !R.side) { const y = r.top + r.set[0].lh + 2, w = Math.min(r.w, R.w * .8); g.lineCap = 'round'; for (const [dy, a] of [[0, .75], [7, .3]]) { g.strokeStyle = `rgba(243,215,120,${a})`; g.lineWidth = 7; g.beginPath(); g.moveTo(R.x + R.w / 2 - w / 2, y + dy + 4); g.quadraticCurveTo(R.x + R.w / 2, y + dy - 6, R.x + R.w / 2 + w / 2, y + dy); g.stroke(); } }
});
addDesign('season', 'anniversary', '기념일', { paper:'#f4efe4', ink:'#5b3a33', soft:'#94776a', m:88, f:['ital','batang','disp'] }, c => {
  const g = c.g; paperFill(c, c.paper, 1.2); const gold = goldFill(c);
  sbox(g, 30, 30, c.W - 60, c.H - 60, gold, 4);
  for (const [x, y] of [[30, 30], [c.W - 30, 30], [30, c.H - 30], [c.W - 30, c.H - 30]]) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); fbox(g, -16, -16, 32, 32, c.paper); sbox(g, -16, -16, 32, 32, gold, 4); fbox(g, -6, -6, 12, 12, gold); g.restore(); }
  for (const [x, y, w, h] of c.cells) sbox(g, x - 12, y - 12, w + 24, h + 24, gold, 4);
}, c => {
  const { g, R } = c;
  if (R.side) { waxSeal(g, R.x + R.w / 2, R.y + 200, R.w * .28); lockup(c, inner(R, 0, 420), { titleFont:'ital', title:'Our Day', capFont:'batang', subFont:'batang' }); return; }
  const r = Math.min(R.h * .27, 82) * (c.cap.length > 14 ? .7 : 1);
  waxSeal(g, R.x + r * 1.3, R.y + R.h / 2, r);
  lockup(c, { ...R, x:R.x + r * 2.5, w:R.w - r * 2.7 }, { titleFont:'ital', title:'Our Anniversary', capFont:'batang', subFont:'batang', sp:.02, size:Math.min(R.h * .42, 130), subSize:46 });
});

/* ===== 8. 사진 위 꾸밈: 칸 모서리에만 ===== */
/* 모서리 좌표. kx,ky 는 사진 안쪽 방향 */
const corner = ([x, y, w, h], i) => [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]][i % 4];
const cellClip = (g, [x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); fn(Math.min(w, h)); g.restore(); };
function overDesign(id, name, o, bg, look, over) {
  addDesign('over', id, name, o, c => { paperFill(c); bg?.(c); }, c => lockup(c, inner(c.R, c.R.side ? 0 : 20, 0), look), over);
}
overDesign('sparkle', '반짝 별', { paper:'#e7e3f3', ink:'#453c6b', soft:'#7b73a0', m:72, f:['ital','batang'] }, c => {
  const g = c.g; fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, c.W, c.H, ['rgba(255,214,232,.55)', 'rgba(255,255,255,.1)', 'rgba(190,224,255,.55)', 'rgba(255,255,255,.1)', 'rgba(255,232,200,.45)']));
  scatter(c, Math.round(c.H / 110), 71, (x, y, q) => glint(g, x, y, 10 + q() * 22, '#fff'));
}, { titleFont:'ital', title:'Shine on us', capFont:'batang', subFont:'sans' }, c => {
  c.cells.forEach((cell, i) => cellClip(c.g, cell, u => {
    for (const [ci, set] of [[i % 2 ? 1 : 0, [[.09, .1, .062], [.17, .045, .026], [.045, .2, .018]]], [i % 2 ? 2 : 3, [[.1, .09, .044], [.05, .17, .022]]]]) {
      const [x, y, kx, ky] = corner(cell, ci); for (const [dx, dy, r] of set) glint(c.g, x + kx * u * dx, y + ky * u * dy, u * r);
    }
  }));
});
overDesign('doodle', '손그림 낙서', { paper:'#19181a', ink:'#f4f1e9', soft:'#a9a59c', m:72, f:['pen'] }, c => hair(c, 'rgba(255,255,255,.35)', 8, 3),
{ titleFont:'pen', title:'오늘도 반짝', capFont:'pen', sp:0 }, c => {
  const g = c.g;
  c.cells.forEach((cell, i) => cellClip(g, cell, u => {
    const q = rng(80 + i), s = u * .00135;
    const draw = (x, y, pts) => { g.beginPath(); pts.forEach((p, k) => { const j = () => (q() - .5) * 5 * s; if (p.length === 2) k ? g.lineTo(x + p[0] * s + j(), y + p[1] * s + j()) : g.moveTo(x + p[0] * s, y + p[1] * s); else g.bezierCurveTo(x + p[0] * s, y + p[1] * s, x + p[2] * s, y + p[3] * s, x + p[4] * s, y + p[5] * s); }); g.stroke(); };
    g.save(); g.strokeStyle = '#fffdf6'; g.lineWidth = 5.6 * s; g.lineCap = g.lineJoin = 'round'; shadow(g, 7, 2, 'rgba(0,0,0,.45)');
    const [ax, ay, kx] = corner(cell, i % 2), x = ax + kx * 105 * s, y = ay + 105 * s, v = i % 4;
    if (v === 0) draw(x, y, [[0, 30], [-70, -10, -50, -70, -4, -32], [30, -76, 78, -30, 0, 30], [-14, 44]]);
    else if (v === 1) { for (const [a, b] of [[-1.9, 0], [-1.2, 1], [-.5, 0]]) { const an = kx > 0 ? a + Math.PI * .75 : a - Math.PI * .02; draw(x, y, [[Math.cos(an) * 25, Math.sin(an) * 25], [Math.cos(an) * (70 + b * 16), Math.sin(an) * (70 + b * 16)]]); } }
    else if (v === 2) draw(x, y, [[-50, 10], [-20, -50, 30, -40, 6, -4], [-14, 26, -40, -8, -6, -20], [26, -34, 52, -4, 62, 26]]);
    else draw(x, y, [[0, -52], [4, -14, 14, -4, 50, 0], [14, 4, 4, 14, 0, 52], [-4, 14, -14, 4, -50, 0], [-14, -4, -4, -14, 0, -52]]);
    g.restore();
  }));
});
function balloon(g, x, y, r, color, ang) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = r * .035; g.beginPath(); g.moveTo(0, r * .95); g.bezierCurveTo(r * .35, r * 1.4, -r * .3, r * 1.8, r * .1, r * 2.4); g.stroke();
  shadow(g, r * .3, r * .15, 'rgba(0,0,0,.25)'); heartPath(g, 0, 0, r); g.fillStyle = rad(g, -r * .4, -r * .45, r * .05, r * 1.9, [shade(color, .45, .95), shade(color, 0, .93), shade(color, -.3, .95)]); g.fill(); noShadow(g);
  g.fillStyle = shade(color, -.2); g.beginPath(); g.moveTo(0, r * .86); g.lineTo(r * .11, r * 1.03); g.lineTo(-r * .11, r * 1.03); g.fill();
  g.save(); g.translate(-r * .5, -r * .36); g.rotate(-.7); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(0, 0, r * .22, r * .1, 0, 0, TAU); g.fill(); g.restore();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = r * .05; g.beginPath(); g.arc(r * .34, -r * .06, r * .5, -.3, .9); g.stroke();
  g.restore();
}
overDesign('balloon', '하트 풍선', { paper:'#f3dcd5', ink:'#85404a', soft:'#a86d70', m:72, f:['ital','hand'] }, c => hair(c, '#fff', 6, 12),
{ titleFont:'ital', title:'with love', capFont:'hand', sp:.02 }, c => {
  c.cells.forEach((cell, i) => cellClip(c.g, cell, u => {
    const right = i % 2, [x, y, kx] = corner(cell, right ? 1 : 0);
    balloon(c.g, x + kx * u * .09, y + u * .1, u * .082, '#d9546a', -kx * .25);
    balloon(c.g, x + kx * u * .21, y + u * .062, u * .05, '#efa8b2', kx * .2);
  }));
});
overDesign('petal', '흩날리는 꽃잎', { paper:'#f9f4f1', ink:'#6f4750', soft:'#9b7880', m:72, f:['batang','ital'] }, c => hair(c, 'rgba(190,120,135,.4)', 9, 3),
{ titleFont:'batang', title:'흩날리는 날', capFont:'batang', subFont:'ital', sp:.1 }, c => {
  const g = c.g;
  c.cells.forEach((cell, i) => cellClip(g, cell, u => {
    const q = rng(90 + i);
    for (const ci of [i % 2, i % 2 ? 2 : 3]) {
      const [x, y, kx, ky] = corner(cell, ci);
      for (let k = 0; k < 9; k++) { const dx = q() * q() * .3, dy = q() * .2 * (1 - dx * 2.5), len = u * (.03 + q() * .032); g.save(); g.globalAlpha = k % 4 ? .95 : .55; shadow(g, u * .012, u * .006, 'rgba(90,30,50,.22)'); petal(g, x + kx * u * dx, y + ky * u * dy, len, q() * TAU, '#ee9fb6', '#fde6ec', .45 + q() * .55); g.restore(); }
    }
    const [x, y, kx, ky] = corner(cell, i % 2); blossom(g, x + kx * u * .028, y + ky * u * .028, u * .075, i);
  }));
});
overDesign('tape', '마스킹 테이프', { paper:'#b99c78', ink:'#3f2d1c', soft:'#5e4830', m:80, f:['pen'] }, c => { grain(c, 1.6); mats(c, '#fbf8f0', 18, 18); },
{ titleFont:'pen', title:'붙여 둔 추억', capFont:'pen', sp:0 }, c => {
  const g = c.g, cols = [['#d9c68f', 0], ['#9db6bc', 3], ['#d99a92', 1], ['#a9b58a', 2]];
  c.cells.forEach(([x, y, w, h], i) => {
    const u = Math.min(w, h), [c1, k1] = cols[i % 4], [c2, k2] = cols[(i + 2) % 4];
    tape(g, x + u * .045, y + u * .045, u * .24, u * .07, -.78, c1, k1);
    tape(g, x + w - u * .045, y + h - u * .045, u * .24, u * .07, -.78, c2, k2);
  });
});
overDesign('vinyl', '비닐 광택', { paper:'#cfd8e3', ink:'#263349', soft:'#55637c', m:76, f:['tall','poster'] }, c => {
  const g = c.g; fbox(g, 0, 0, c.W, c.H, lin(g, 0, 0, c.W, c.H * .8, [[0, 'rgba(255,255,255,.6)'], [.2, 'rgba(255,190,220,.3)'], [.4, 'rgba(255,255,255,.55)'], [.6, 'rgba(170,230,230,.4)'], [.8, 'rgba(255,255,255,.5)'], [1, 'rgba(200,190,250,.4)']]));
}, { titleFont:'tall', title:'FRESH PACKED', capFont:'poster', sp:.14 }, c => {
  const g = c.g;
  c.cells.forEach((cell, i) => cellClip(g, cell, u => {
    const [x, y, w, h] = cell, q = rng(100 + i);
    /* 가장자리 봉합 주름 */
    for (const Y of [y, y + h - u * .028]) { fbox(g, x, Y, w, u * .028, 'rgba(255,255,255,.14)'); for (let X = x; X < x + w; X += u * .03) fbox(g, X, Y, u * .01, u * .028, 'rgba(255,255,255,.16)'); }
    /* 비스듬한 빛줄기 */
    g.save(); g.globalCompositeOperation = 'screen';
    for (const [o, wd, a] of [[.1, .09, .2], [.22, .02, .3]]) { g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.moveTo(x + u * (o + .12), y); g.lineTo(x + u * (o + .12 + wd), y); g.lineTo(x, y + u * (o + .12 + wd)); g.lineTo(x, y + u * (o + .12)); g.fill(); }
    for (let k = 0; k < 6; k++) { const [cx, cy, kx, ky] = corner(cell, k % 4), X = cx + kx * q() * u * .05, Y = cy + ky * (.03 + q() * .12) * u, l = u * (.04 + q() * .09); g.strokeStyle = `rgba(255,255,255,${.16 + q() * .28})`; g.lineWidth = u * (.003 + q() * .006); g.lineCap = 'round'; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + kx * l * .5, Y + ky * l * .1, X + kx * l, Y + ky * l * (.3 + q() * .5)); g.stroke(); }
    g.restore();
  }));
});

/* ===== 공개 API ===== */
/* 화면에는 분류 순서대로 */
DESIGNS.sort((a, b) => DESIGN_CATS.findIndex(c => c[0] === a.cat) - DESIGN_CATS.findIndex(c => c[0] === b.cat));
const DESIGN_BY = Object.fromEntries(DESIGNS.map(d => [d.id, d]));
const FRAMES = DESIGNS;
const PATTERNS = DESIGNS.map(d => [d.id, d.name]);
/* 색 고르기: 첫 칸(흰색)은 '디자인 원래 색'과 같다 */
const FRAME_COLORS = [['#f6f5f1','원래 색'],['#cfe2f7','하늘'],['#f7d3e4','분홍'],['#d9d2f0','라벤더'],['#f3eadb','크림'],['#f4df95','버터'],['#bfe0d0','민트'],['#c9cbce','회색'],['#6e7276','진회색'],['#141416','검정'],['#7a5a48','모카'],['#4f7560','초록'],['#a3262d','빨강'],['#1f2f52','남색']];
const DEFAULT_COLORS = ['#f6f5f1','#f7f5f2','#131314'];
const FRAME_SHAPES = [['square','각진 칸'],['round','둥근 칸'],['oval','타원 칸']];
const FRAME_OPT = { shape:'square' };

function frameStyle(pattern, color) {
  const c = (color || '').toLowerCase(), custom = /^#[0-9a-f]{6}$/.test(c) && !DEFAULT_COLORS.includes(c) ? c : null;
  let d = DESIGN_BY[pattern] || DESIGN_BY.none;
  if (d.id === 'none' && frameInk(custom || (c.length === 7 ? c : '#f6f5f1')) !== '#232325') d = DESIGN_BY.black;
  if (!custom) return d;
  if (d.fixed) return { ...d, paper:custom };
  /* 색을 바꾸면 글자색은 밝기에 맞춰 다시 고른다 */
  const light = isLight(custom);
  if (light === isLight(d.paper)) return { ...d, paper:custom };
  return { ...d, paper:custom, ink:light ? '#232125' : '#f4f2ed', soft:light ? '#56525a' : '#d0ccc6' };
}

/* ----- 배치 ----- */
function plan(booth, layout, design, color) {
  const st = typeof S !== 'undefined' ? S : null;
  const d = frameStyle(design ?? st?.pattern ?? booth?.pattern, color ?? st?.color ?? booth?.frame), top = d.top, cells = [];
  layout = layout || 'v4';
  const P = { W:2400, H:3600, m:112, design:d.id, top, layout };
  const grid = (cols, rows, x0, y0, w, h, gx, gy) => { for (let i = 0; i < cols * rows; i++) cells.push([x0 + (i % cols) * (w + gx), y0 + Math.floor(i / cols) * (h + gy), w, h]); };
  if (layout === 'v4' || layout === 'v4x2' || layout === 'v3') {
    const m = d.m || 60, n = layout === 'v3' ? 3 : 4, y0 = top ? 468 : m;
    P.W = 1200; P.m = m; P.band = [0, top ? 0 : 3132, 1200, 468];
    grid(1, n, m, y0, 1200 - m * 2, (3132 - m - (n - 1) * 32) / n, 0, 32);
  } else if (layout === 'g22') {
    grid(2, 2, 112, top ? 424 : 88, 1044, 1500, 88, 88); P.band = [0, top ? 0 : 3176, 2400, 424];
  } else if (layout === 'z4') {
    P.m = 100; const y0 = top ? 380 : 90, w = 1056, h = 1436;
    for (let i = 0; i < 4; i++) cells.push([100 + (i % 2) * (w + 88), y0 + Math.floor(i / 2) * (h + 70) + (i % 2) * 190, w, h]);
    P.band = [0, top ? 0 : 3222, 2400, 378];
  } else if (layout === 'g23') {
    P.m = 100; grid(2, 3, 100, top ? 384 : 90, 1076, 1009, 48, 48); P.band = [0, top ? 0 : 3213, 2400, 387];
  } else if (layout === 'b13') {
    P.m = 132; const o = top ? 374 : 0;
    cells.push([132, 132 + o, 2136, 1985]); grid(3, 1, 132, 2193 + o, 686, 901, 39, 0); P.band = [0, top ? 0 : 3118, 2400, 482];
  } else if (layout === 'one') {
    P.m = 150; cells.push([150, top ? 630 : 150, 2100, 2820]); P.band = [0, top ? 0 : 2994, 2400, 606];
  } else if (layout === 'b13w') {
    P.W = 3600; P.H = 2400; P.m = 90; const o = top ? 390 : 0;
    cells.push([90 + o, 90, 3030, 1504]); grid(3, 1, 90 + o, 1626, 988, 684, 33, 0); P.band = [top ? 0 : 3120, 0, 480, 2400];
  } else { /* h4 */
    P.W = 3600; P.H = 2400; P.m = 96;
    grid(2, 2, top ? 460 : 96, 96, 1502, 1084, 40, 40); P.band = [top ? 0 : 3140, 0, 460, 2400];
  }
  P.frames = cells;
  const [il, it, ir, ib] = d.inset || [0, 0, 0, 0];
  P.cells = cells.map(([x, y, w, h]) => { const u = Math.min(w, h); return [x + il * u, y + it * u, w - (il + ir) * u, h - (it + ib) * u].map(Math.round); });
  if (layout === 'v4x2') {
    /* 같은 띠 두 장. cells 는 왼쪽 4칸 다음 오른쪽 4칸 (picked(i)=i%4 로 그대로 맞는다) */
    const one = { ...P, layout:'v4', cells:P.cells.slice(), frames:P.frames.slice() };
    const move = list => [...list, ...list.map(([x, y, w, h]) => [x + 1200, y, w, h])];
    P.cells = move(one.cells); P.frames = move(one.frames); P.W = 2400; P.half = one;
  }
  return P;
}
const cellAspect = (booth, layout) => { const c = plan(booth, layout).cells[0]; return c[2] / c[3]; };
const frameNeed = layout => layout === 'g23' ? 6 : layout === 'v3' ? 3 : layout === 'one' ? 1 : 4;

function context(g, P, s, d, caption = '', date = false) {
  return { g, P, d, W:P.W, H:P.H, m:P.m, cells:P.cells, frames:P.frames || P.cells, R:textRect(P), paper:d.paper, ink:d.ink, soft:d.soft, cap:String(caption || '').trim(), date:!!date, day:frameDay() };
}
function run(g, s, fn) { g.save(); FZ = s; g.scale(s, s); g.imageSmoothingEnabled = true; g.textBaseline = 'alphabetic'; fn(); g.restore(); }
/* 두 줄 인화: 한 장씩 두 번 */
function halves(g, P, s, fn) { for (const i of [0, 1]) { g.save(); g.translate(i * P.half.W * s, 0); g.beginPath(); g.rect(0, 0, P.half.W * s, P.H * s); g.clip(); fn(P.half); g.restore(); } }

function drawFrame(g, P, s, color, pattern) {
  P.pattern = pattern ?? P.design; P.ovDone = false;
  if (P.half) { halves(g, P, s, H => drawFrame(g, H, s, color, P.pattern)); return; }
  const d = frameStyle(P.pattern, color);
  run(g, s, () => PAINT[d.id].bg(context(g, P, s, d)));
}
/* 둥근·타원 칸: 사진을 그린 뒤 모서리를 같은 종이로 덮는다 */
function maskCells(g, P, s, d, shape = FRAME_OPT.shape) {
  const r = shape === 'round' ? Math.max(d.radius || 0, 44) : d.radius || 0;
  if (shape !== 'oval' && !r) return;
  for (const [x, y, w, h] of P.cells) {
    /* 1px 넓게 잘라 가장자리에 사진이 비치지 않게 */
    const px = 1 / s, X = x - px, Y = y - px, W = w + px * 2, H = h + px * 2;
    run(g, s, () => {
      g.beginPath(); g.rect(X, Y, W, H);
      shape === 'oval' ? g.ellipse(x + w / 2, y + h / 2, w / 2 - px, h / 2 - px, 0, 0, TAU) : g.roundRect(x, y, w, h, r);
      g.clip('evenodd'); PAINT[d.id].bg(context(g, P, s, d));
    });
  }
}
/* 사진을 그린 뒤: 모서리 모양 + 사진 위 꾸밈 */
function drawOverlay(g, P, s, color, pattern) {
  if (P.half) { halves(g, P, s, H => drawOverlay(g, H, s, color, pattern ?? P.pattern ?? P.design)); P.ovDone = true; return; }
  const d = frameStyle(pattern ?? P.pattern ?? P.design, color);
  maskCells(g, P, s, d);
  if (PAINT[d.id].over) run(g, s, () => PAINT[d.id].over(context(g, P, s, d, '', true)));
  P.ovDone = true;
}
function drawFooter(g, P, s, color, caption, date) {
  if (!P.ovDone) drawOverlay(g, P, s, color);
  P.ovDone = false;
  if (P.half) {
    halves(g, P, s, H => { const d = frameStyle(P.pattern ?? P.design, color); run(g, s, () => PAINT[d.id].foot(context(g, H, s, d, caption, date))); });
    cutLine(g, P.half.W * s, P.H * s, s, frameStyle(P.pattern ?? P.design, color));
    return;
  }
  const d = frameStyle(P.pattern ?? P.design, color);
  run(g, s, () => PAINT[d.id].foot(context(g, P, s, d, caption, date)));
}
function cutLine(g, x, H, s, d) {
  g.save(); g.strokeStyle = isLight(d.paper) ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.34)';
  g.lineWidth = Math.max(1, 2 * s); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.restore();
}
/* 다 만든 띠 한 장 → 4x6 인화지에 두 장 */
function stripSheet(strip) {
  const c = mk(strip.width * 2, strip.height), g = c.getContext('2d');
  g.drawImage(strip, 0, 0); g.drawImage(strip, strip.width, 0);
  cutLine(g, strip.width, strip.height, strip.height / 3600, { paper:'#ffffff' });
  return c;
}

/* ----- 글꼴: 쓰는 디자인의 것만 내려받는다 ----- */
const FONT_DONE = new Set();
function frameFonts(design) {
  const st = typeof S !== 'undefined' ? S : null;
  const d = DESIGN_BY[design] || DESIGN_BY[st?.pattern] || DESIGN_BY.none;
  const extra = DESIGN_BY[design] ? '' : String(design || '');
  const text = '찰칵부스 0123456789.ABCabc 우리' + extra + String(st?.caption || '');
  const keys = new Set(['sans', 'bold', 'serif', ...(d.f || [])]);
  return Promise.all([...keys].map(k => document.fonts.load(fontStr(k, 40), text)))
    .then(() => { FONT_DONE.add(d.id); return true; }, () => false);
}
frameFonts('none').then(ok => { if (ok) dispatchEvent(new Event('framefonts')); });

/* ----- 고르기 화면용 작은 그림. cuts 를 주면 칸에 그 그림을 잘라 넣는다 ----- */
let SIL = null;
function silhouette() {
  return SIL || (SIL = tile('sil', 300, 300, (q, w, h) => {
    fbox(q, 0, 0, w, h, lin(q, 0, 0, 0, h, ['#dedcd9', '#c6c3bf']));
    q.fillStyle = '#a8a5a1';
    q.beginPath(); q.moveTo(48, 300); q.bezierCurveTo(56, 236, 100, 214, 128, 208); q.lineTo(130, 180); q.lineTo(170, 180); q.lineTo(172, 208); q.bezierCurveTo(200, 214, 244, 236, 252, 300); q.fill();
    q.beginPath(); q.ellipse(150, 134, 50, 62, 0, 0, TAU); q.fill();
  }));
}
function paintThumb(c, design, layout, height, { color = '', caption = '', date = true, shape, cuts }) {
  const P = plan(null, layout, design, color), s = height / P.H, g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
  drawFrame(g, P, s, color, design);
  P.cells.forEach(([x, y, w, h], i) => {
    const img = cuts?.[i % cuts.length] || silhouette(), X = x * s, Y = y * s, W = w * s, H = h * s;
    const iw = img.width, ih = img.height, k = Math.max(W / iw, H / ih);
    g.drawImage(img, (iw - W / k) / 2, (ih - H / k) / 2, W / k, H / k, X, Y, W, H);
  });
  const keep = FRAME_OPT.shape; if (shape) FRAME_OPT.shape = shape;
  drawFooter(g, P, s, color, caption, date); FRAME_OPT.shape = keep;
}
function frameThumb(design, layout = 'v4', height = 320, opt = {}) {
  const P = plan(null, layout, design, opt.color || ''), s = height / P.H, c = mk(P.W * s, P.H * s);
  paintThumb(c, design, layout, height, opt);
  /* 글꼴이 늦게 오면 같은 그림판에 다시 그린다 */
  if (DESIGN_BY[design]?.f.length && !FONT_DONE.has(design)) frameFonts(design).then(ok => { if (ok) paintThumb(c, design, layout, height, opt); });
  return c;
}
return { LAYOUTS, DESIGN_CATS, DESIGNS, DESIGN_BY, FRAMES, PATTERNS, FRAME_COLORS, DEFAULT_COLORS, FRAME_SHAPES, FRAME_OPT, FRAME_FONT, frameInk, frameStyle, plan, cellAspect, frameNeed, drawFrame, drawOverlay, drawFooter, frameThumb, frameFonts, frameText, frameWrap, frameDay, stripSheet };
})();
