/* ---------- 오프라인 모델 로더 ---------- */
const ML = (() => {
  const VDIR = 'vendor/';
  window.__V = window.__V || {};
  const bin = {};
  const baseName = u => String(u && u.url || u).split(/[?#]/)[0].split('/').pop();
  const isMem = u => { const b = baseName(u); return (b in window.__V || b in bin) ? b : null; };
  function bytes(name) {
    if (!bin[name]) {
      const s = atob(window.__V[name]); delete window.__V[name];
      const a = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
      const st = new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'));
      bin[name] = new Response(st).arrayBuffer();
    }
    return bin[name];
  }
  const realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const n = isMem(input);
    if (!n) return realFetch(input, init);
    return bytes(n).then(b => new Response(b.slice(0), { status: 200, headers: { 'Content-Type': n.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } }));
  };
  const XP = XMLHttpRequest.prototype, xOpen = XP.open, xSend = XP.send;
  XP.open = function (m, url, ...r) { this.__mem = isMem(url); if (!this.__mem) return xOpen.call(this, m, url, ...r); };
  XP.send = function (body) {
    if (!this.__mem) return xSend.call(this, body);
    bytes(this.__mem).then(b => {
      const copy = b.slice(0);
      for (const [k, v] of [['status', 200], ['readyState', 4], ['response', copy]]) Object.defineProperty(this, k, { configurable: true, value: v });
      if (this.onprogress) this.onprogress({ loaded: copy.byteLength, total: copy.byteLength });
      if (this.onreadystatechange) this.onreadystatechange();
      if (this.onload) this.onload({});
    }).catch(e => this.onerror && this.onerror(e));
  };
  const scripts = {};
  function script(f) {
    return scripts[f] || (scripts[f] = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = VDIR + f; s.onload = ok;
      s.onerror = () => { delete scripts[f]; s.remove(); no(new Error('불러오기 실패 ' + f)); };
      document.head.appendChild(s);
    }));
  }
  /* 두 wasm 모듈이 전역 이름을 같이 쓰므로, 초기화와 추론을 한 줄로 세운다 */
  let chain = Promise.resolve();
  const queue = fn => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };
  const timeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('시간 초과')), ms))]);

  let fm = null, fmResult = null, ss = null, ssResult = null;
  const status = { face: 'idle', seg: 'idle' };
  const listeners = [];
  const emit = (what, state, pct) => { status[what] = state; listeners.forEach(f => f(what, state, pct)); };

  function loadFace() {
    return queue(async () => {
      if (fm) return fm;
      if (status.face === 'fail') throw new Error('face unavailable');
      try {
        emit('face', 'loading', 5);
        await script('fm_wasm.js'); emit('face', 'loading', 35);
        await script('fm_model.js'); emit('face', 'loading', 55);
        await script('face_mesh.js');
        const m = new window.FaceMesh({ locateFile: f => VDIR + f });
        m.setOptions({ maxNumFaces: 4, refineLandmarks: false, minDetectionConfidence: 0.4, minTrackingConfidence: 0.5, selfieMode: false });
        m.onResults(r => { fmResult = r; });
        emit('face', 'loading', 70);
        await timeout(m.initialize(), 60000);
        fm = m; emit('face', 'ready', 100);
        return fm;
      } catch (e) { emit('face', 'fail'); throw e; }
    });
  }
  async function faces(canvas) {
    await loadFace();
    return queue(async () => {
      fmResult = null;
      fm.reset();
      await timeout(fm.send({ image: canvas }), 30000);
      const list = (fmResult && fmResult.multiFaceLandmarks) || [];
      return list.map(l => l.slice(0, 468).map(p => [p.x, p.y]));
    });
  }
  function loadSeg() {
    return queue(async () => {
      if (ss) return ss;
      if (status.seg === 'fail') throw new Error('seg unavailable');
      try {
        emit('seg', 'loading', 5);
        await script('ss_wasm.js'); emit('seg', 'loading', 45);
        await script('ss_model.js'); emit('seg', 'loading', 60);
        await script('selfie_segmentation.js');
        const m = new window.SelfieSegmentation({ locateFile: f => VDIR + f });
        m.setOptions({ modelSelection: 0, selfieMode: false });
        m.onResults(r => { ssResult = r; });
        await timeout(m.initialize(), 60000);
        ss = m; emit('seg', 'ready', 100);
        return ss;
      } catch (e) { emit('seg', 'fail'); throw e; }
    });
  }
  /* 사람 마스크를 주어진 캔버스에 그려서 돌려준다 (알파 채널 = 사람) */
  async function segment(canvas, out) {
    await loadSeg();
    return queue(async () => {
      ssResult = null;
      await timeout(ss.send({ image: canvas }), 30000);
      if (!ssResult) throw new Error('seg empty');
      out = out || document.createElement('canvas');
      out.width = canvas.width; out.height = canvas.height;
      const g = out.getContext('2d', { willReadFrequently: true });
      g.drawImage(ssResult.segmentationMask, 0, 0, out.width, out.height);
      const im = g.getImageData(0, 0, out.width, out.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; }
      g.putImageData(im, 0, 0);
      return out;
    });
  }
  return { script, bytes, loadFace, loadSeg, faces, segment, status, onStatus: f => listeners.push(f) };
})();
