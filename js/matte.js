/* ---------- 정밀 인물 분리: Robust Video Matting(MobileNetV3) + 원본 해상도 가이디드 업샘플 ----------
   만든 마스크 캔버스: 알파 = 사람, .matte = true, .fgr = (전경색 - 원본색) 지도(128 = 0). 실패하면 null → 기존 방식 */
const Matte = (() => {
  const coarse = matchMedia('(pointer: coarse)').matches;
  let long = coarse ? 960 : 1280, slow = false, model = null, dead = false, chain = Promise.resolve();
  const stat = { runs:0, ms:0, inner:512, iters:3, long, tensors:0, clipped:false, error:'' };

  async function load() {
    if (model) return model;
    await ML.script('tf.min.js'); await ML.script('rvm_model.js');
    if (!await tf.setBackend('webgl')) throw new Error('webgl unavailable');
    await tf.ready();
    tf.env().set('WEBGL_DELETE_TEXTURE_THRESHOLD', 0);   /* 큰 텍스처를 쌓아 두지 않는다 */
    const j = JSON.parse(new TextDecoder().decode(await ML.bytes('rvm.json'))), data = await ML.bytes('rvm.bin');
    model = await tf.loadGraphModel(tf.io.fromMemory({ modelTopology:j.modelTopology, weightSpecs:j.weightsManifest.flatMap(m => m.weights), weightData:data, format:j.format, generatedBy:j.generatedBy, convertedBy:j.convertedBy, signature:j.signature }));
    return model;
  }

  /* 모델 실행. 같은 사진을 순환 상태에 3번 넣어 안정시킨다 */
  async function infer(cv) {
    const m = await load(), w = cv.width, h = cv.height;
    const src = tf.tidy(() => tf.browser.fromPixels(cv).toFloat().div(255).expandDims(0));
    const ratio = tf.scalar(Math.min(1, stat.inner / Math.max(w, h)));
    let rec = [0, 1, 2, 3].map(() => tf.zeros([1, 1, 1, 1])), out = null;
    try {
      for (let it = 0; it < stat.iters; it++) {
        if (out) { out[0].dispose(); out[1].dispose(); out = null; }
        out = await m.executeAsync({ src, downsample_ratio:ratio, r1i:rec[0], r2i:rec[1], r3i:rec[2], r4i:rec[3] }, ['Identity', 'Identity_1', 'Identity_2', 'Identity_3', 'Identity_4', 'Identity_5']);
        rec.forEach(t => t.dispose()); rec = out.slice(2);
      }
      const fgr = await out[0].data(), pha = await out[1].data();
      if (out[1].shape[1] !== h || out[1].shape[2] !== w) throw new Error('matte shape ' + out[1].shape);
      return { fgr, pha };
    } finally {
      rec.forEach(t => t.isDisposed || t.dispose()); if (out) { out[0].dispose(); out[1].dispose(); }
      src.dispose(); ratio.dispose();
    }
  }

  const lum = d => { const n = d.length / 4, y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114) / 255; return y; };
  const data = (img, w, h) => pixels(img, w, h);
  /* 빠른 가이디드 업샘플: 낮은 해상도에서 q = a*I + b 를 구하고, 원본 휘도에 적용한다. 경계 띠에서만 */
  function upsample(p, I, w, h, img, W, H) {
    const n = w * h, r = 2, box = a => boxBlur(a, w, h, r);
    const mI = box(I), mP = box(p), mII = box(I.map((v, i) => v * v)), mIP = box(I.map((v, i) => v * p[i]));
    const A = new Float32Array(n), B = new Float32Array(n);
    for (let i = 0; i < n; i++) { const vr = mII[i] - mI[i] * mI[i], cv = mIP[i] - mI[i] * mP[i]; A[i] = cv / (vr + 4e-4); B[i] = mP[i] - A[i] * mI[i]; }
    const a = box(A), b = box(B), near = box(p);
    const full = lum(data(img, W, H)), out = new Float32Array(W * H);
    const x0 = new Int32Array(W), x1 = new Int32Array(W), fx = new Float32Array(W);
    for (let x = 0; x < W; x++) { const f = Math.max(0, Math.min(w - 1, (x + .5) * w / W - .5)); x0[x] = f | 0; x1[x] = Math.min(w - 1, x0[x] + 1); fx[x] = f - x0[x]; }
    for (let y = 0; y < H; y++) {
      const f = Math.max(0, Math.min(h - 1, (y + .5) * h / H - .5)), j0 = (f | 0) * w, j1 = Math.min(h - 1, (f | 0) + 1) * w, t = f - (f | 0);
      for (let x = 0; x < W; x++) {
        const i = y * W + x, l = x0[x], rr = x1[x], s = fx[x];
        const at = q => { const u = q[j0 + l] + (q[j0 + rr] - q[j0 + l]) * s, v = q[j1 + l] + (q[j1 + rr] - q[j1 + l]) * s; return u + (v - u) * t; };
        const base = at(p), k = at(near);
        if (k < .004 || k > .996) { out[i] = base; continue; }
        const g = at(a) * full[i] + at(b);
        /* 휘도 안내가 낮은 해상도 알파에서 크게 벗어나지 않게 */
        out[i] = Math.max(0, Math.min(1, Math.max(base - .35, Math.min(base + .35, g))));
      }
    }
    return out;
  }

  /* 기존(MediaPipe) 마스크를 넓힌 영역. 크게 다를 때만 그 밖을 지운다. 얼굴 아래 몸 자리는 늘 남긴다 */
  function guard(al, w, h, mp, faces, iw) {
    const gw = 160, gh = Math.max(8, Math.round(160 * h / w)), n = gw * gh, d = data(mp, gw, gh);
    const on = new Float32Array(n); let mpArea = 0; for (let i = 0; i < n; i++) if (d[i * 4 + 3] > 128) { on[i] = 1; mpArea++; }
    const k = gw / iw;
    for (const f of faces) {
      const cx = (f[234][0] + f[454][0]) / 2 * k, cy = (f[10][1] + f[152][1]) / 2 * k, fw = Math.abs(f[454][0] - f[234][0]) * k;
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (((x - cx) / (fw * .9)) ** 2 + ((y - cy) / (fw * 1.1)) ** 2 < 1) on[y * gw + x] = 1;
    }
    const R = Math.round(Math.max(gw, gh) * .065), wide = boxBlur(on, gw, gh, R);
    for (let i = 0; i < n; i++) wide[i] = wide[i] > .012 ? 1 : 0;
    const keep = boxBlur(wide, gw, gh, 3);
    let area = 0, stray = 0;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const v = al[(y * h / gh | 0) * w + (x * w / gw | 0)];
      if (v > .5) { area++; if (!wide[y * gw + x]) stray++; }
    }
    if (area < mpArea * .5) return false;           /* 사람을 놓쳤다: 기존 방식으로 */
    stat.clipped = stray > mpArea * .015;
    if (stat.clipped) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) al[y * w + x] *= keep[(y * gh / h | 0) * gw + (x * gw / w | 0)];
    return true;
  }

  /* 모델이 몸통을 놓친 넓은 곳(화면 끝의 어깨 등)은 기존 마스크로 메운다.
     잔머리(기존 < 새 값)와 가는 윤곽 차이는 걸리지 않는다. 반환: 픽셀별 메운 정도 */
  /* 어깨선(원본 px → 매트 px): 가장 아래 턱에서 얼굴 높이의 35% 더 내려간 곳 */
  const shoulderLine = (faces, k, h) => faces.length ? Math.max(...faces.map(f => f[152][1] + Math.abs(f[152][1] - f[10][1]) * .35)) * k : h * .6;
  /* 모델이 몸통에 낸 큰 구멍만 기존 마스크로 메운다. 어깨선 아래 + 기존 마스크의 안쪽에서만.
     머리·목 둘레는 모델의 알파를 믿는다 (목 옆 빈틈을 메우면 옛 배경이 딸려 온다). 반환: 픽셀별 메운 정도 */
  function fill(al, w, h, mp, sy) {
    const d = data(mp, w, h), n = w * h, old = new Float32Array(n), miss = new Float32Array(n);
    for (let i = 0; i < n; i++) { old[i] = d[i * 4 + 3] / 255; miss[i] = Math.max(0, old[i] - al[i]); }
    const r = Math.max(2, Math.round(Math.max(w, h) * .012)), b = boxBlur(boxBlur(miss, w, h, r), w, h, r);
    const hit = new Float32Array(n), solid = new Float32Array(n); for (let i = 0; i < n; i++) { hit[i] = b[i] > .22 ? 1 : 0; solid[i] = old[i] > .9 ? 1 : 0; }
    const t = boxBlur(boxBlur(hit, w, h, r * 2), w, h, r), core = boxBlur(erodeBin(solid, w, h, Math.round(w * .03)), w, h, 3);
    for (let y = 0; y < h; y++) { const low = Math.max(0, Math.min(1, (y - sy) / (h * .04)));
      for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = Math.min(1, t[i] * 2.5) * low * core[i]; if (old[i] > al[i]) al[i] += (old[i] - al[i]) * t[i]; } }
    return { t, core };
  }

  /* 뒷정리: 배경색에 가까운 경계 조각을 걷고, 떨어진 조각·가는 돌기를 없애고, 몸통 안쪽은 꽉 채운다 */
  function clean(al, d, w, h, sy, faces, iw, sure) {
    const n = w * h, rgb = [0, 1, 2].map(c => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = d[i * 4 + c] / 255; return t; });
    /* 배경 표본은 사람 바깥 고리에서만 */
    const on = new Float32Array(n); for (let i = 0; i < n; i++) on[i] = al[i] > .5 ? 1 : 0;
    const R = Math.round(w * .09), near = boxBlur(on, w, h, R), P = new Float32Array(n);
    for (let i = 0; i < n; i++) P[i] = al[i] < .08 && near[i] > .002 ? 0 : al[i] < .08 ? .5 : al[i];
    const cull = P.slice(); colorCull(cull, rgb, P, w, h);
    /* 색으로 지우는 것은 목 둘레(턱~어깨선)에서, 모델도 확신하지 못한 화소만. 머리카락 윤곽은 모델 알파 그대로 */
    const k = w / iw;
    for (const f of faces) {
      const chin = f[152][1] * k, fh = Math.abs(f[152][1] - f[10][1]) * k, cx = (f[234][0] + f[454][0]) / 2 * k, fw = Math.abs(f[454][0] - f[234][0]) * k;
      for (let y = Math.max(0, chin - fh * .12 | 0); y < Math.min(h, chin + fh * .45); y++)
        for (let x = Math.max(0, cx - fw | 0); x < Math.min(w, cx + fw); x++) { const i = y * w + x; if (al[i] > .08 && al[i] < .9 && cull[i] < P[i]) al[i] *= cull[i] / P[i]; }
    }
    /* 가는 돌기: 열기(침식 뒤 팽창)보다 튀어나온 만큼 깎는다 */
    const morph = (a, r, pick) => { const t = new Float32Array(n), u = new Float32Array(n);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = a[y * w + x]; for (let k = -r; k <= r; k++) v = pick(v, a[y * w + Math.max(0, Math.min(w - 1, x + k))]); t[y * w + x] = v; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = t[y * w + x]; for (let k = -r; k <= r; k++) v = pick(v, t[Math.max(0, Math.min(h - 1, y + k)) * w + x]); u[y * w + x] = v; }
      return u; };
    const r = Math.max(2, Math.round(w * .005)), open = morph(morph(al, r, Math.min), r + 2, Math.max);
    for (let i = 0; i < n; i++) if (open[i] < al[i]) al[i] = open[i] + (al[i] - open[i]) * .25;
    dropIslands(al, w, h);
    /* 어깨선 아래: 옷은 반투명할 일이 없다 */
    const solid = new Float32Array(n); for (let i = 0; i < n; i++) solid[i] = al[i] > .25 ? 1 : 0;
    const core = erodeBin(solid, w, h, Math.max(3, Math.round(w * .012)));
    for (let y = 0; y < h; y++) { const low = Math.max(0, Math.min(1, (y - sy) / (h * .04)));
      if (low <= 0) continue;
      for (let x = 0; x < w; x++) { const i = y * w + x, v = al[i], t = Math.max(0, Math.min(1, (v - .12) / .6)), hard = core[i] || (sure[i] > .99 && v > .08) ? 1 : t * t * (3 - 2 * t); al[i] = v + (hard - v) * low; } }
  }

  /* 옅은 테 제거: 알파가 낮은 곳에서 화소 색을 국소 배경색 B -> 안쪽 전경색 F 직선에 비춰, 배경색에 가까우면 알파를 더 내린다.
     B 에서 벗어난 잔머리(어두운 선 등)는 남는다. 가장자리 전경색은 안쪽 머리카락 색(국소 평균)으로 끌어당긴다 */
  function defringe(al, fgr, d, w, h, filled) {
    const n = w * h, r = Math.max(3, Math.round(Math.max(w, h) * .012));
    const mean = (pick, rad) => {
      const sure = new Float32Array(n); for (let i = 0; i < n; i++) sure[i] = pick(al[i]) ? 1 : 0;
      const blur = a => boxBlur(boxBlur(a, w, h, rad), w, h, rad);
      return { w:blur(sure), c:[0, 1, 2].map(c => blur(sure.map((v, i) => v * d[i * 4 + c] / 255))) };
    };
    const F = mean(v => v > .95, r), B = mean(v => v < .012, r);
    for (let i = 0; i < n; i++) {
      const v = al[i];
      if (v <= .004 || v >= .9 || filled[i] > .05 || F.w[i] <= .01) continue;
      const f = [0, 1, 2].map(c => F.c[c][i] / F.w[i]);
      if (v < .55 && B.w[i] > .01) {
        let dot = 0, len = 0, far = 0;
        for (let c = 0; c < 3; c++) { const b = B.c[c][i] / B.w[i], x = d[i * 4 + c] / 255 - b, y = f[c] - b; dot += x * y; len += y * y; far += x * x; }
        /* 전경과 배경 색이 충분히 다를 때만 믿는다 */
        const trust = Math.max(0, Math.min(1, (Math.sqrt(len) - .08) / .2)) * Math.min(1, (.55 - v) / .2);
        const est = Math.max(0, Math.min(1, dot / (len + 1e-5) * 1.15 + (Math.sqrt(far) > .2 ? .1 : 0)));
        if (est < v) al[i] = v + (est - v) * trust;
      }
      const over = (fgr[i * 3] - f[0]) * .299 + (fgr[i * 3 + 1] - f[1]) * .587 + (fgr[i * 3 + 2] - f[2]) * .114;
      const t = Math.max(Math.min(1, Math.max(0, over) * 8) * (1 - v), .85 * Math.max(0, Math.min(1, (.6 - v) / .25)));
      for (let c = 0; c < 3; c++) fgr[i * 3 + c] += (f[c] - fgr[i * 3 + c]) * t;
    }
  }

  async function run(img, mp, faces) {
    await load();
    const t0 = performance.now(), IW = img.width, IH = img.height;
    const z = Math.min(1, long / Math.max(IW, IH)), w = Math.max(16, Math.round(IW * z / 4) * 4), h = Math.max(16, Math.round(IH * z / 4) * 4);
    const cv = mk(w, h), cg = cv.getContext('2d', { willReadFrequently:true }); cg.imageSmoothingQuality = 'high'; cg.drawImage(img, 0, 0, w, h);
    const { fgr, pha } = await infer(cv);
    const n = w * h, al = new Float32Array(pha);
    const sy = shoulderLine(faces, w / IW, h);
    const { t:filled, core } = fill(al, w, h, mp, sy);
    if (!guard(al, w, h, mp, faces, IW)) return null;
    /* 전경색 보정 지도 */
    const d = cg.getImageData(0, 0, w, h).data, fc = mk(w, h), fg = fc.getContext('2d'), fi = fg.createImageData(w, h), fd = fi.data;
    defringe(al, fgr, d, w, h, filled);
    clean(al, d, w, h, sy, faces, IW, core);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) fd[i * 4 + c] = al[i] > .004 && al[i] < .996 && filled[i] < .05 ? 128 + (fgr[i * 3 + c] * 255 - d[i * 4 + c]) / 2 : 128;
      fd[i * 4 + 3] = 255;
    }
    fg.putImageData(fi, 0, 0);
    cv.width = cv.height = 0;
    const k = Math.min(1, 2400 / Math.max(IW, IH)), W = Math.round(IW * k), H = Math.round(IH * k);
    const full = W > w * 1.08 ? upsample(al, lum(d), w, h, img, W, H) : null;
    const ow = full ? W : w, oh = full ? H : h, a = full || al;
    const out = mk(ow, oh), g = out.getContext('2d'), oi = g.createImageData(ow, oh), od = oi.data;
    for (let i = 0; i < ow * oh; i++) { const v = a[i]; od[i * 4] = od[i * 4 + 1] = od[i * 4 + 2] = 255; od[i * 4 + 3] = v < .006 ? 0 : v > .994 ? 255 : v * 255 + .5; }
    g.putImageData(oi, 0, 0);
    out.matte = true; out.fgr = fc;
    stat.runs++; stat.ms = Math.round(performance.now() - t0); stat.long = long; stat.tensors = tf.memory().numTensors;
    /* 한 장에 5초를 넘으면 다음 장부터 한 단계 작게, 640 에서도 8초를 넘으면 기존 방식으로 */
    if (!stat.noAdapt) {
      if (stat.ms > 8000 && long <= 640) slow = true;
      else if (stat.ms > 5000) long = long > 960 ? 960 : 640;
    }
    return out;
  }

  /* 한 장씩 차례로. 두 번 실패하면 더 시도하지 않는다 */
  let fails = 0;
  function make(img, mp, faces) {
    const p = chain.then(async () => {
      if (dead || slow || !GLX.ok) return null;
      try { return await run(img, mp, faces || []); }
      catch (e) {
        stat.error = String(e && e.message || e); console.warn('matte', stat.error);
        if (++fails >= 2 || !model) dead = true; else long = 640;
        return null;
      }
    });
    chain = p.catch(() => {});
    return p;
  }

  /* 배경을 따낸 인물 그림(전경색 보정 포함). 항공샷처럼 잘라 쓰는 곳에서 */
  const kept = [];
  function cutout(img, mask) {
    if (mask._cut && mask._cut.width && mask._cutOf === img) return mask._cut;
    const W = img.width, H = img.height, c = mk(W, H), g = c.getContext('2d', { willReadFrequently:true });
    g.drawImage(img, 0, 0, W, H);
    if (mask.fgr) {
      const m = mk(W, H), mg = m.getContext('2d', { willReadFrequently:true }); mg.drawImage(mask, 0, 0, W, H);
      const a = mg.getImageData(0, 0, W, H).data;
      mg.clearRect(0, 0, W, H); mg.drawImage(mask.fgr, 0, 0, W, H);
      const f = mg.getImageData(0, 0, W, H).data, im = g.getImageData(0, 0, W, H), d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        const al = a[i + 3];
        if (al && al < 255) { const k = Math.min(1, (255 - al) / 85) * 2; d[i] += (f[i] - 128) * k; d[i + 1] += (f[i + 1] - 128) * k; d[i + 2] += (f[i + 2] - 128) * k; }
        d[i + 3] = al;
      }
      g.putImageData(im, 0, 0); free(m);
    } else { g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
    if (mask.matte) { mask._cut = c; mask._cutOf = img; kept.push(mask); if (kept.length > 4) { const old = kept.shift(); if (old !== mask && old._cut) { free(old._cut); old._cut = old._cutOf = null; } } }
    return c;
  }
  return { make, cutout, stat };
})();
