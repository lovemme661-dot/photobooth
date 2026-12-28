/* ---------- 얼굴 보정 ---------- */
const PARTS = [
  { id:'eyes', name:'눈', sliders:[['size','크기','작게','크게'],['width','가로 길이','짧게','길게'],['tail','눈꼬리','내리기','올리기'],['gap','눈 사이','모으기','벌리기']] },
  { id:'nose', name:'코', sliders:[['alae','콧볼','좁게','넓게'],['bridge','콧대 폭','좁게','넓게'],['length','코 길이','짧게','길게']] },
  { id:'mouth', name:'입', sliders:[['size','크기','작게','크게'],['corner','입꼬리','내리기','올리기'],['lips','입술 두께','얇게','도톰하게']] },
  { id:'mid', name:'중안부', sliders:[['len','중안부 길이','짧게','길게'],['philtrum','인중 길이','짧게','길게']] },
  { id:'contour', name:'윤곽', sliders:[['vline','턱선 V라인','둥글게','갸름하게'],['jaw','사각턱','넓게','줄이기'],['cheek','광대','넓게','줄이기'],['chin','턱 길이','짧게','길게'],['face','얼굴 크기','작게','크게'],['forehead','이마','좁게','넓게']] },
  /* 피부 항목: 프리셋 값에 더하고 뺀다 */
  { id:'skin', name:'피부·색', sliders:[['smooth','피부결','덜','더 곱게'],['spot','잡티','덜','더 지우기'],['undereye','눈 밑','덜','더 밝게'],['bright','밝기','어둡게','밝게'],['blush','볼 생기','덜','더'],['lip','입술색','덜','더'],['teeth','치아','덜','더 하얗게'],['eye','눈빛','덜','더 또렷']] },
];
/* 예전 화면 코드용. 새 화면은 BEAUTY_PRESETS 를 쓴다 (막대 값은 프리셋에 더해진다) */
const PRESETS = [
  ['natural','자연스럽게',{}],
  ['crisp','또렷하게',{'eyes.size.R':16,'eyes.size.L':16,'skin.eye':30,'skin.lip':25}],
  ['short','중안부 짧게',{'mid.len':-55,'mid.philtrum':-25,'nose.length':-18,'contour.chin':-15}],
  ['orig','더한 것 없음',{}],
];

const Retouch = (() => {
  const mean = (f, ids) => { let x = 0, y = 0; ids.forEach(i => { x += f[i][0]; y += f[i][1]; }); return [x / ids.length, y / ids.length]; };
  function frame(f) {
    const a = mean(f, [33,133,159,145]), b = mean(f, [362,263,386,374]);
    const D = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = [(b[0] - a[0]) / D, (b[1] - a[1]) / D], uy = [-ux[1], ux[0]], o = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const to = p => { const x = p[0] - o[0], y = p[1] - o[1]; return [(x * ux[0] + y * ux[1]) / D, (x * uy[0] + y * uy[1]) / D]; };
    const from = q => [o[0] + D * (q[0] * ux[0] + q[1] * uy[0]), o[1] + D * (q[0] * ux[1] + q[1] * uy[1])];
    return { D, ux, uy, to, from };
  }
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /* 값 → 변위 함수 (얼굴 좌표, 눈 사이 거리 = 1) */
  function field(face, p, others = []) {
    const F = frame(face), Q = i => F.to(face[i]), M = ids => F.to(mean(face, ids));
    const v = k => (p[k] || 0) / 100;
    const scales = [], moves = [];
    const scale = (c, rx, ry, kx, ky, flat) => { if (kx || ky) scales.push({ c, rx, ry, kx, ky, flat }); };
    const move = (list, r) => { const pts = list.filter(x => x[1][0] || x[1][1]); if (pts.length) moves.push({ pts, r }); };
    for (const [s, ids, outer, dir] of [['R', [33,133,159,145], 33, -1], ['L', [362,263,386,374], 263, 1]]) {
      const c = M(ids), size = v('eyes.size.' + s), wd = v('eyes.width.' + s);
      scale(c, .5, .42, size * .22 + wd * .2, size * .22);
      move([[Q(outer), [0, -v('eyes.tail.' + s) * .1]]], .2);
      move([[c, [dir * v('eyes.gap.' + s) * .09, 0]]], .42);
    }
    const nb = M([129,358,2,4]);
    scale(nb, .42, .3, v('nose.alae') * .34, 0);
    scale(Q(195), .26, .55, v('nose.bridge') * .4, 0);
    move([[nb, [0, v('nose.length') * .11]]], .32);
    const mc = M([13,14,61,291]);
    scale(mc, .66, .5, v('mouth.size') * .22, v('mouth.size') * .22);
    for (const i of [61,291]) move([[Q(i), [0, -v('mouth.corner') * .09]]], .22);
    scale(mc, .55, .25, 0, v('mouth.lips') * .42);
    const len = v('mid.len');
    if (len) { move([[nb, [0, len * .09]]], .46); move([[mc, [0, len * .15]], [Q(17), [0, len * .13]], [Q(152), [0, len * .09]]], .55); }
    move([[mc, [0, v('mid.philtrum') * .1]], [Q(0), [0, v('mid.philtrum') * .1]]], .3);
    const both = (idsR, idsL, k, r, ky = 0) => { for (const [ids, sign] of [[idsR, 1], [idsL, -1]]) move(ids.map(i => [Q(i), [sign * k, -Math.abs(k) * ky * Math.sign(k)]]), r); };
    both([150,149,176,136], [379,378,400,365], v('contour.vline') * .15, .42, .25);
    both([172,58,136], [397,288,365], v('contour.jaw') * .14, .45);
    both([234,93,127,116], [454,323,356,345], v('contour.cheek') * .11, .45);
    move([152,148,377,175].map(i => [Q(i), [0, v('contour.chin') * .15]]), .42);
    move([10,109,338,67,297].map(i => [Q(i), [0, -v('contour.forehead') * .17]]), .45);
    scale([0, .6], 1.35, 1.7, v('contour.face') * .09, v('contour.face') * .09, true);

    /* 옆 사람 얼굴 자리(이 얼굴 좌표계). 앞사람(더 큰 얼굴) 영역은 건드리지 않고, 뒷사람과 겹친 곳은 내 얼굴 안만 */
    const near = others.map(o => { const G = frame(o), c = F.to(mean(o, [10, 152, 234, 454])); return { c, k:G.D / F.D, behind:G.D < F.D * .93 }; });
    const keepOut = (x, y, es) => near.reduce((w, n) => { const e = Math.hypot((x - n.c[0]) / (1.05 * n.k), (y - n.c[1]) / (1.4 * n.k)); let v = smooth(.85, 1.2, e); if (n.behind) v = Math.max(v, 1 - smooth(.8, 1.0, es)); return w * v; }, 1);
    const empty = !scales.length && !moves.length;
    function at(x, y) {
      /* 얼굴 밖에서는 빠르게 0: 배경 직선이 휘지 않게 */
      const es = Math.hypot(x / 1.3, (y - .55) / 1.65), fall = (1 - smooth(1.0, 1.38, es)) * (near.length ? keepOut(x, y, es) : 1);
      if (fall <= 0) return [0, 0];
      let dx = 0, dy = 0;
      for (const s of scales) {
        const ax = x - s.c[0], ay = y - s.c[1]; let r2 = (ax / s.rx) ** 2 + (ay / s.ry) ** 2;
        if (s.flat) r2 = r2 * r2 * r2;
        if (r2 > 9) continue;
        const g = Math.exp(-r2); dx += ax * s.kx * g; dy += ay * s.ky * g;
      }
      for (const m of moves) {
        let sw = 0, sx = 0, sy = 0, peak = 0;
        for (const [c, d] of m.pts) { const g = Math.exp(-((x - c[0]) ** 2 + (y - c[1]) ** 2) / (m.r * m.r)); sw += g; sx += g * d[0]; sy += g * d[1]; if (g > peak) peak = g; }
        if (sw > 1e-6) { dx += sx / sw * peak; dy += sy / sw * peak; }
      }
      return [dx * fall, dy * fall];
    }
    return { F, at, empty };
  }

  const N = 100, X0 = -1.9, X1 = 1.9, Y0 = -1.8, Y1 = 2.9;
  const IDX = (() => { const a = new Uint16Array(N * N * 6); let k = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i; a.set([p, p + 1, p + N + 1, p + 1, p + N + 2, p + N + 1], k); k += 6; } return a; })();
  /* 격자 변위. 삼각형이 뒤집히지 않도록 필요하면 줄인다. */
  function grid(f) {
    const n = N + 1, q = new Float32Array(n * n * 2), d = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 2, x = X0 + (X1 - X0) * i / N, y = Y0 + (Y1 - Y0) * j / N, m = f.at(x, y);
      q[k] = x; q[k + 1] = y; d[k] = m[0]; d[k + 1] = m[1];
    }
    const cx = (X1 - X0) / N, cy = (Y1 - Y0) / N;
    let worst = 1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = (j * n + i) * 2, b = a + 2, c = a + n * 2, e = c + 2;
      for (const [p0, p1, p2] of [[a, b, c], [e, c, b]]) {
        const sgn = p0 === a ? 1 : -1;
        const ux = sgn * cx + d[p1] - d[p0], uy = d[p1 + 1] - d[p0 + 1], vx = d[p2] - d[p0], vy = sgn * cy + d[p2 + 1] - d[p0 + 1];
        worst = Math.min(worst, (ux * vy - uy * vx) / (cx * cy));
      }
    }
    if (worst < .25) { const s = .75 / (1 - worst); for (let k = 0; k < d.length; k++) d[k] *= s; }
    return { q, d, worst };
  }

  const FS_WARP = 'precision highp float;varying vec2 v;uniform sampler2D uTex;void main(){gl_FragColor=texture2D(uTex,v);}';
  /* 합쳐진 값(all)으로 그림을 휜다. faces 는 refW×refH 좌표, img 는 같은 비율이면 크기가 달라도 된다 */
  function warp(img, faces, all, refW, refH) {
    const W = img.width, H = img.height, gl = GLX.gl, kx = W / refW, ky = H / refH;
    const fs = faces.map(f => kx === 1 && ky === 1 ? f : f.map(p => [p[0] * kx, p[1] * ky]));
    let cur = img;
    fs.forEach((face, i) => {
      const f = field(face, all[i], fs.filter(o => o !== face));
      if (f.empty) return;
      const g = grid(f), n = g.q.length / 2, pos = new Float32Array(n * 2), uv = new Float32Array(n * 2);
      for (let k = 0; k < n * 2; k += 2) {
        const a = f.F.from([g.q[k], g.q[k + 1]]), b = f.F.from([g.q[k] + g.d[k], g.q[k + 1] + g.d[k + 1]]);
        uv[k] = a[0] / W; uv[k + 1] = a[1] / H; pos[k] = b[0] / W * 2 - 1; pos[k + 1] = 1 - b[1] / H * 2;
      }
      const pr = GLX.program('copy', FS_WARP);
      GLX.begin(W, H); gl.useProgram(pr.p); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      GLX.texture(0, cur); gl.uniform1i(pr.u('uTex'), 0);
      GLX.quad(); GLX.mesh(pos, uv, IDX);
      const c = mk(W, H); c.getContext('2d').drawImage(GLX.cv, 0, 0); if (cur !== img) free(cur); cur = c;
    });
    return cur;
  }
  const has = p => p && Object.values(p).some(x => x);
  /* 원본 한 장에 윤곽(프리셋 + 사람별 값)을 적용한다. 피부·색은 renderCut 이 하도록 결과 캔버스에 .beauty 를 달아 준다. img 와 faces 는 같은 좌표계 */
  function apply(img, faces, params = []) {
    const user = faces.map((_, i) => params[i] || {}), all = Beauty.merge(user);
    if (!GLX.ok || !faces.some((_, i) => has(all[i]))) return img;
    const W = img.width, H = img.height;
    let cur = warp(img, faces, all, W, H);
    if (cur === img) { cur = mk(W, H); cur.getContext('2d').drawImage(img, 0, 0); }
    const movedFaces = faces.map((face, i) => { const f = field(face, all[i], faces.filter(o => o !== face)); return face.map(p => { const q = f.F.to(p), d = f.at(q[0], q[1]); return f.F.from([q[0] + d[0], q[1] + d[1]]); }); });
    let cached = null;
    cur.beauty = { faces:movedFaces, user, warp:mask => {
      if (cached && cached.of === mask) return cached.im;
      const im = warp(mask, faces, all, W, H); if (im !== mask) { im.matte = mask.matte; im.fgr = mask.fgr; } cached = { of:mask, im }; return im; } };
    return cur;
  }
  /* 원본 좌표의 점이 보정 뒤에 어디로 가는지 (params = 막대 값, 프리셋을 합쳐 계산) */
  function moved(face, params, pt) {
    const f = field(face, Beauty.merge(params || {})), q = f.F.to(pt), d = f.at(q[0], q[1]);
    return f.F.from([q[0] + d[0], q[1] + d[1]]);
  }
  return { apply, moved, frame, field, grid };
})();
