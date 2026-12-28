/* ---------- 소품 ---------- */
const PROPS = window.__PROPS || {};
const propSrc = id => `assets/props/${id}.webp`;
let boardText = '오늘의 우리';
/* 아직 안 읽힌 그림은 빈 판(그리지 않은 것처럼 보임). 읽기는 imgNow 가 건다 */
function propImg(id) {
  const im = imgNow(propSrc(id)); if (im) return im;
  return imgCache.phProp || (imgCache.phProp = mk(2, 2));
}
/* 소품도 사진과 같은 필름색으로. FILMS 의 p(engine.js FILM_GLSL 과 같은 값)를 그대로 계산한다.
   비네팅·플래시·입자처럼 화면 위치에 달린 것은 뺀다. p 가 없는 필름은 견본 평균색으로 살짝만 입힌다 */
function filmTone(f) {
  if (!f) return null;
  let p = f.p;
  if (!p) {
    const cs = (f.swatch || []).map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    const avg = [0, 1, 2].map(k => cs.reduce((a, c) => a + c[k], 0) / (cs.length || 1)), m = (avg[0] + avg[1] + avg[2]) / 3 || 1;
    p = f.mono ? { mono:1 } : { hi:cs.length ? avg.map(v => 1 + (v / m - 1) * .2) : [1, 1, 1] };
  }
  const { sat = 1, con = 0, bri = 0, mono = f.mono ? 1 : 0, key = 0, sh = [0, 0, 0], mid = [0, 0, 0], hi = [1, 1, 1] } = p;
  if (sat === 1 && !con && !bri && !mono && !key && !p.sh && !p.mid && !p.hi) return null;
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
  return d => {
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      let c = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
      const l = mono ? c[0] * .36 + c[1] * .52 + c[2] * .12 : c[0] * .299 + c[1] * .587 + c[2] * .114;
      c = c.map(v => { v = mono ? l : l + (v - l) * sat; v = con > 0 ? v + (v * v * (3 - 2 * v) - v) * con : v + (.5 - v) * -con * .45; v = clamp(v); return v + bri * v * (1 - v); });
      if (key > 0) { const y = Math.max(.001, c[0] * .299 + c[1] * .587 + c[2] * .114), t = clamp((y - .14) / .46), ny = Math.min(y + (1 - Math.pow(Math.max(0, 1 - y), 1 + key) - y) * t * t * (3 - 2 * t), .93 + .06 * y); c = c.map(v => clamp(v * ny / y)); }
      const L = c[0] * .299 + c[1] * .587 + c[2] * .114;
      for (let k = 0; k < 3; k++) { let v = (c[k] + mid[k] * 4 * L * (1 - L)) * hi[k]; v += sh[k] * (1 - v) * (1 - v); d[i + k] = clamp(v) * 255; }
    }
  };
}
function tonedProp(id, film) {
  const im = propImg(id); if (im.width < 3) return im;
  const fid = film ?? (typeof opts !== 'undefined' ? opts.film : null); if (!fid) return im;
  const cache = im.toned || (im.toned = new Map());
  if (cache.has(fid)) return cache.get(fid);
  const tone = filmTone(typeof FILMS !== 'undefined' ? FILMS.find(f => f.id === fid) : null);
  let out = im;
  if (tone) {
    out = mk(im.width, im.height); const g = out.getContext('2d', { willReadFrequently:true }); g.drawImage(im, 0, 0);
    const data = g.getImageData(0, 0, out.width, out.height); tone(data.data); g.putImageData(data, 0, 0);
  }
  if (cache.size >= 3) cache.delete(cache.keys().next().value);
  cache.set(fid, out); return out;
}
const isBoard = id => /board|message|sign|메시지/i.test(id + (PROPS[id]?.name || ''));
/* 그림자만 그린다: 그림은 화면 밖에 두고 그림자만 제자리로 당겨 온다 */
function castShadow(g, draw, blur, dy, alpha) {
  const far = 20000, m = g.getTransform();
  g.save(); g.setTransform(m.a, m.b, m.c, m.d, m.e - far, m.f);
  g.shadowColor = `rgba(34,18,12,${alpha})`; g.shadowBlur = blur; g.shadowOffsetX = far; g.shadowOffsetY = dy;
  draw(); g.restore();
}
/* 얼굴 점들(원본 px) -> map 으로 컷 좌표(px) 로 옮긴 뒤 소품을 그린다. film 은 없으면 opts.film */
function drawProps(g, ids, faces, map, w, h, unused, owner, film) {
  ids = ids.filter(id => PROPS[id]);
  if (!ids.length) return;
  const worn = ids.filter(id => PROPS[id].kind !== 'hand');
  const geo = faces.map(f => {
    const mean = a => { let x = 0, y = 0; a.forEach(i => { x += f[i][0]; y += f[i][1]; }); return map([x / a.length, y / a.length]); };
    const L = mean([33,133,159,145]), R = mean([362,263,386,374]), a = mean([234]), b = mean([454]), top = mean([10]), chin = mean([152]), nose = mean([1]);
    const ang = Math.atan2(R[1] - L[1], R[0] - L[0]), ux = Math.cos(ang), uy = Math.sin(ang);
    const fw = Math.hypot(b[0] - a[0], b[1] - a[1]), fh = Math.hypot(chin[0] - top[0], chin[1] - top[1]);
    /* 돌린 얼굴은 볼 사이가 좁게 잡히므로 얼굴 길이로 받쳐 크기를 고정하고, 폭만 좌우 볼 거리 비율로 살짝 줄인다 */
    const size = Math.max(fw, fh / 1.24);
    const dl = Math.hypot(nose[0] - a[0], nose[1] - a[1]), dr = Math.hypot(nose[0] - b[0], nose[1] - b[1]), turn = Math.min(dl, dr) / (Math.max(dl, dr) || 1);
    /* 코가 쏠린 반대쪽에 뒤통수가 있다 */
    const off = Math.max(-.4, Math.min(.4, ((nose[0] - (a[0] + b[0]) / 2) * ux + (nose[1] - (a[1] + b[1]) / 2) * uy) / size));
    const shift = -off * size * .14;
    return { eyes:[(L[0] + R[0]) / 2, (L[1] + R[1]) / 2], ang, ux, uy, size, fw, fh, wide:.87 + .13 * turn, top, chin,
      head:[top[0] + (top[0] - chin[0]) * .16 + ux * shift, top[1] + (top[1] - chin[1]) * .16 + uy * shift] };
  });
  if (geo.length) worn.forEach((id, i) => {
    const p = PROPS[id];
    /* 사람이 한 명이면 전부, 여럿이면 첫 소품부터 나눠 쓴다 */
    const f = geo[(owner?.[id] ?? i) % geo.length], im = tonedProp(id, film), pw = f.size * p.scale, ph = pw * im.height / im.width, at = p.kind === 'eyes' ? f.eyes : f.head;
    const draw = () => { g.translate(at[0], at[1]); g.rotate(f.ang); g.scale(f.wide, 1); g.drawImage(im, -pw * p.ax, -ph * p.ay, pw, ph); };
    /* 머리 쪽 그림자: 얼굴·앞머리 타원 안에만 떨어뜨려 배경에는 안 생긴다 */
    g.save(); g.beginPath();
    g.ellipse((f.top[0] + f.chin[0]) / 2 + (f.top[0] - f.chin[0]) * .06, (f.top[1] + f.chin[1]) / 2 + (f.top[1] - f.chin[1]) * .06, f.size * .56, f.fh * .66, f.ang, 0, Math.PI * 2);
    g.clip();
    castShadow(g, draw, f.size * .07, f.size * (p.kind === 'eyes' ? .028 : .045), p.kind === 'eyes' ? .3 : .42);
    g.restore();
    g.save(); draw(); g.restore();
  });
  ids.filter(id => PROPS[id].kind === 'hand').forEach((id, i) => {
    const p = PROPS[id], im = tonedProp(id, film); if (im.width < 3) return;
    let pw = Math.min(w * .42, Math.max(w * .24, (geo[0]?.size || w * .3) * p.scale)), ph = pw * im.height / im.width;
    if (ph > h * .42) { pw *= h * .42 / ph; ph = h * .42; }
    const x = i % 2 ? w - pw - w * .03 : w * .03, y = h - ph * .93 - (i >> 1) * h * .2;
    g.save(); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = pw * .06; g.shadowOffsetY = pw * .03; g.drawImage(im, x, y, pw, ph); g.restore();
    if (isBoard(id) && boardText) {
      const t = p.textRect || p.text || [.12, .18, .76, .5]; let fs = ph * t[3] * .42;
      for (;;) { g.font = `700 ${fs}px CKSans,sans-serif`; if (g.measureText(boardText).width < pw * t[2] * .92 || fs < 6) break; fs *= .92; }
      g.fillStyle = p.ink || '#2a2522'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(boardText, x + pw * (t[0] + t[2] / 2), y + ph * (t[1] + t[3] / 2));
    }
  });
}
