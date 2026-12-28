/* ---------- 찰칵부스 v6 화면: 매장 → 부스(거울 화면) → 컷 고르기 → 꾸미기 → 완성 ---------- */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
function el(tag, props = {}, parent) { const e = document.createElement(tag); Object.assign(e, props); parent?.appendChild(e); return e; }
const POSES = ['볼하트','깜짝 놀라기','꽃받침','브이','윙크','손하트','턱 괴기','입 가리고 웃기','먼 산 보기','시크한 표정','엄지 척','얼굴 반만 나오기','두 팔 만세','카메라 가까이'];
const N_CUT = 8;
const MY_BOOTHS = [
  { id:'studio', name:'정면 스튜디오', desc:'밝은 조명, 얼굴이 가장 예쁘게', img:'front_basic', alias:['studio','basic'], sign:[87,296,626,175], film:'clean' },
  { id:'cinema', name:'시네마', desc:'붉은 커튼, 영화 속 흑백 한 장면', img:'front_movie', alias:['cinema','movie'], sign:[106,311,588,145], film:'mono' },
  { id:'aerial', name:'항공샷', desc:'위에서 내려다보는 단색 방', img:'front_aerial', alias:['aerial'], sign:[87,296,626,175], film:'clean' },
];
const FRONT = { w:800, h:2216, door:[105,615,590,1293] };
const boothInfo = id => MY_BOOTHS.find(b => b.id === id) || MY_BOOTHS[0];
const engineBooth = id => { const a = boothInfo(id).alias; return a.map(x => BOOTHS.find(b => b.id === x)).find(Boolean) || BOOTHS[0]; };

/* 다른 담당 파일은 있으면 쓰고 없으면 기본 동작 */
const hasBeauty = () => typeof Beauty !== 'undefined';
const filmList = () => typeof FILMS !== 'undefined' && FILMS.length ? FILMS : [{ id:'clean', name:'맑게', swatch:['#f4ede6','#c9b8aa'] }];
const presetList = () => typeof BEAUTY_PRESETS !== 'undefined' ? BEAUTY_PRESETS : [['natural','자연스럽게'],['glow','뽀샤시'],['doll','또렷 인형'],['baby','맑은 피부'],['off','원본']];
const catList = () => typeof DESIGN_CATS !== 'undefined' ? DESIGN_CATS : [];
if (!opts.beauty) opts.beauty = { preset:'glow', level:70 };
if (!opts.film) opts.film = 'clean';

const S = { step:'shop', key:'studio', booth:engineBooth('studio'), shots:[], picks:[], cur:0, face:0, part:'eyes', side:'both', undo:[], layout:'g22', color:'', pattern:'none', caption:'', date:true, sec:5, pose:true, follow:true, zoom:1, hwZoom:1, muted:false, stream:null, run:0, renderMs:0, worn:[], marks:[], running:false, pressed:0, save:null, tab:null, detail:false, cat:'all' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = () => matchMedia('(pointer: coarse)').matches;
const landscape = () => innerWidth > innerHeight && innerHeight <= 560;
const snd = (fn, ...a) => { try { return window.Snd?.[fn]?.(...a); } catch {} };
let toastT;
function toast(msg, ms = 3200) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms); }
function chipRow(box, items, cur, on) {
  box.innerHTML = '';
  items.forEach(([v, label]) => { const b = el('button', { className:'chip', textContent:label, type:'button' }, box); b.dataset.v = v; b.setAttribute('aria-pressed', v === cur); b.onclick = () => { [...box.children].forEach(c => c.setAttribute('aria-pressed', c === b)); on(v); }; });
}
const drop = c => { if (c && c.getContext) c.width = c.height = 0; };
function freeShots(list) {
  for (const s of list) { s.dead = true; drop(s.cache?.img !== s.img && s.cache?.img); drop(s.mask?.fgr); drop(s.mask?._cut); drop(s.mask); drop(s.img); (s.motion || []).forEach(f => drop(f.img)); s.cache = {}; }
}
const boards = () => typeof loadBoards === 'function' ? Promise.resolve(loadBoards()).catch(() => {}) : Promise.resolve();

/* ----- 선 아이콘 ----- */
const ICON = {
  back:'<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  sound:'<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11"/>',
  mute:'<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5m0-5-5 5"/>',
  follow:'<path d="M4 8V5.5A1.5 1.5 0 0 1 5.500 4H8m8 0h2.500A1.500 1.500 0 0 1 20 5.500V8m0 8v2.500a1.500 1.500 0 0 1-1.500 1.500H16M8 20H5.500A1.500 1.500 0 0 1 4 18.500V16"/><circle cx="12" cy="12" r="3.200"/>',
  pose:'<circle cx="12" cy="6" r="2.500"/><path d="M12 9v6m0 0-3.500 5m3.500-5 3.500 5M5 7.500l7 4 7-4"/>',
  gear:'<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/>',
  timer:'<circle cx="12" cy="13.500" r="7"/><path d="M12 10v3.500l2.500 1.500M9.500 3h5"/>',
  bg:'<rect x="4" y="4" width="16" height="16" rx="2.500"/><circle cx="12" cy="10.500" r="2.600"/><path d="M7 20c.600-3.200 2.500-4.600 5-4.600s4.400 1.400 5 4.600"/>',
  film:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 4v16m8-16v16M4 8h4m-4 4h4m-4 4h4m8-8h4m-4 4h4m-4 4h4"/>',
  frame:'<rect x="6" y="3" width="12" height="18" rx="1.500"/><path d="M9 6h6v4H9zM9 12h6v4H9z"/>',
  goods:'<path d="M12 9.500C9 6 4 5.500 4 8.500v5c0 3 5 2.500 8-1 3 3.500 8 4 8 1v-5c0-3-5-2.500-8 1z"/><circle cx="12" cy="11" r="1.600"/>',
  beauty:'<circle cx="11" cy="13" r="7.500"/><path d="M8.500 15.200c1.500 1.200 3.500 1.200 5 0M8.800 11h.100m4.200 0h.100M19 3v5m-2.500-2.500h5"/>',
  pen:'<path d="m5 19 1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L9 18zM14.500 6.500l3 3"/>',
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
function setIcon(btn, n) { btn.querySelector('svg')?.remove(); btn.insertAdjacentHTML('afterbegin', icon(n)); }
$$('[data-i]').forEach(b => setIcon(b, b.dataset.i));

const SECTIONS = { shop:'shop', shoot:'booth', pick:'picker', deco:'deco', done:'done' };
function show(step) {
  S.step = step;
  for (const id of Object.values(SECTIONS)) $('#' + id).hidden = id !== SECTIONS[step];
  $('#hand').hidden = true;
  if (step !== 'shoot') { S.run++; S.running = false; S.freeze = null; stopCamera(); $$('.fly').forEach(e => e.remove()); }
  if (step !== 'done') { stopMotion(); doneJob++; }
  if (step === 'shoot') $('#dock').prepend($('#five'));
  if (step === 'deco') $('#ddock').append($('#five'));
  inappShow();
}

/* ================= 1 매장 ================= */
let shopCard = 0, shopStep = 1;
const phoneShop = () => innerWidth / innerHeight < 1;
function buildShop() {
  const rail = $('#rail'), phone = phoneShop(); rail.innerHTML = ''; rail.className = phone ? '' : 'wide';
  $('#dots').hidden = !phone; $('#enter').hidden = !phone; $('#shopFoot').hidden = !phone && innerHeight <= 560; $('#shopDesc').textContent = phone ? '' : '부스를 누르면 바로 들어가요';
  const view = $('#shopView'), vw = view.clientWidth, vh = view.clientHeight - (phone ? 0 : 8);
  const sign = MY_BOOTHS[0].sign, door = FRONT.door, top = phone ? 250 : 200, bottom = door[1] + door[3] + (phone ? 70 : 40), span = bottom - top;
  /* 폰: 한 칸이 화면 폭의 84% (옆 칸이 살짝 보임). 넓은 화면: 세 칸 나란히 */
  const w = shopStep = Math.round(phone ? Math.min(vw * .84, vh / span * FRONT.w) : Math.min(vw / 3, vh / span * FRONT.w)), k = w / FRONT.w;
  const y = (vh - span * k) / 2 - top * k;
  /* 그림 왼쪽 끝 줄(벽)을 옆으로 늘려 빈 곳을 잇는다 */
  Object.assign(rail.style, phone ? { backgroundImage:'' } : { backgroundImage:`url(assets/${MY_BOOTHS[0].img}.jpg)`, backgroundSize:`${FRONT.w * k * 300}px ${FRONT.h * k}px`, backgroundPosition:`0px ${y}px`, backgroundRepeat:'no-repeat' });
  const edge = (vw - w) / 2;
  const pad = i => {
    if (!phone) return; const card = el('div', { className:'card pad' }, rail); card.style.width = edge + 'px'; card.setAttribute('aria-hidden', 'true');
    const f = el('div', { className:'face' }, card); Object.assign(f.style, { width:w + 'px', height:FRONT.h * k + 'px', top:y + 'px', left:(i ? edge - w : 0) + 'px', backgroundImage:`url(assets/${MY_BOOTHS[i].img}.jpg)` });
  };
  pad(2);
  MY_BOOTHS.forEach((b, i) => {
    const card = el('div', { className:'card' }, rail); card.style.width = w + 'px';
    const face = el('div', { className:'face' }, card); Object.assign(face.style, { width:w + 'px', height:FRONT.h * k + 'px', top:y + 'px', backgroundImage:`url(assets/${b.img}.jpg)` });
    const hot = el('button', { className:'hot' }, face); hot.dataset.booth = b.id; hot.setAttribute('aria-label', `${b.name} 부스로 들어가기. ${b.desc}`);
    const place = (e, r) => Object.assign(e.style, { left:r[0] * k + 'px', top:r[1] * k + 'px', width:r[2] * k + 'px', height:r[3] * k + 'px' });
    place(hot, [door[0], b.sign[1], door[2], door[1] + door[3] - b.sign[1]]);
    const t = el('div', { className:'signtext', textContent:b.name }, face); place(t, b.sign);
    t.style.fontSize = Math.min(sign[3] * .42, b.sign[2] * .86 / 6.4) * k + 'px';
    hot.onclick = () => !phone || Math.round(rail.scrollLeft / shopStep) === i ? approach(b.id, hot) : showCard(i, true);
  });
  pad(0);
  if (phone) showCard(shopCard, false);
}
function markCard(i) { shopCard = i; $('#shopDesc').textContent = MY_BOOTHS[i].desc; [...$('#dots').children].forEach((d, j) => d.setAttribute('aria-current', i === j)); }
function showCard(i, smooth) { markCard(i); $('#rail').scrollTo({ left:i * shopStep, behavior:smooth && !reduced() ? 'smooth' : 'instant' }); }
MY_BOOTHS.forEach((b, i) => { const d = el('button', {}, $('#dots')); d.setAttribute('aria-label', b.name + ' 부스 보기'); d.onclick = () => showCard(i, true); });
$('#rail').addEventListener('scroll', () => { if (S.step !== 'shop' || !phoneShop()) return; const i = Math.max(0, Math.min(2, Math.round($('#rail').scrollLeft / shopStep))); if (i !== shopCard) markCard(i); }, { passive:true });
$('#enter').onclick = () => { const b = MY_BOOTHS[shopCard]; approach(b.id, $(`#rail .hot[data-booth="${b.id}"]`)); };

function pickBooth(id) {
  freeShots(S.shots); freeShots(uploads); uploads = [];
  S.key = id; S.booth = engineBooth(id); S.layout = S.userLayout || (id === 'aerial' || innerHeight >= innerWidth ? 'g22' : 'v4'); S.color = ''; S.cat = 'all';
  S.pattern = id === 'cinema' && DESIGNS.some(d => d.id === 'film') ? 'film' : (DESIGNS[0]?.id || 'none');
  S.shots = []; S.picks = []; S.marks = []; S.undo = []; S.caption = ''; S.layoutPicked = !!S.userLayout; S.cur = 0; S.face = 0; S.zoom = 1; S.sec = id === 'aerial' ? 10 : 5; S.tab = null; S.detail = false;
  opts.subtitle = null; opts.strength = 1; opts.room = 0; opts.bg = null; opts.film = boothInfo(id).film; if (!filmList().some(f => f.id === opts.film)) opts.film = filmList()[0].id;
  $('#secText').textContent = S.sec + '초'; markZoom();
}
let entering = false;
async function approach(id, door) {
  if (entering) return; entering = true;
  snd('unlock'); snd('play', 'touch'); pickBooth(id);
  /* 누른 그 순간에 카메라 허용을 묻는다 */
  const cam = startCamera(true);
  const st = $('#shopView');
  if (!reduced() && door) {
    const a = door.getBoundingClientRect(), b = st.getBoundingClientRect();
    st.style.transformOrigin = `${a.left + a.width / 2 - b.left}px ${a.top + a.height * .45 - b.top}px`; st.style.transform = `scale(${Math.min(5, b.width / a.width * 1.3)})`; st.style.opacity = .1; snd('play', 'curtain'); await sleep(780);
  }
  openBooth(cam);
  st.style.transform = ''; st.style.opacity = ''; entering = false;
}
function toShop() { entering = false; freeShots(S.shots); freeShots(uploads); uploads = []; S.shots = []; S.picks = []; show('shop'); buildShop(); }

/* ================= 카메라와 사진 ================= */
const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.autoplay = true; video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
let camPending = null;
function startCamera(early) {
  if (S.stream) return Promise.resolve(null);
  if (camPending) return camPending;
  return camPending = (async () => {
    if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
    try {
      const ask = (width, height) => navigator.mediaDevices.getUserMedia({ video:{ facingMode:'user', width:{ ideal:width }, height:{ ideal:height } }, audio:false });
      let stream;
      try { stream = await ask(1920, 1440); } catch (e) { if (['NotAllowedError','NotFoundError','NotReadableError','SecurityError'].includes(e.name)) throw e; stream = await ask(1280, 960); }
      if (!(S.step === 'shoot' || early && entering)) { stream.getTracks().forEach(t => t.stop()); return 'left'; }
      S.stream = stream; video.srcObject = stream; await video.play(); return null;
    } catch (e) { stopCamera(); return e.name || 'error'; }
  })().finally(() => camPending = null);
}
function stopCamera() { if (S.stream) { S.stream.getTracks().forEach(t => t.stop()); S.stream = null; video.srcObject = null; } S.hwZoom = 1; }
const LONG = () => 1920;
function mirrored(source, sw, sh, long, aspect, keep) {
  const a = aspect || Math.max(3 / 4, Math.min(4 / 3, sw / sh));
  const r = cropRect(sw, sh, a); r.y = (sh - r.h) / 2;
  const cw = Math.round(a >= 1 ? long : long * a), ch = Math.round(a >= 1 ? long / a : long), c = keep?.c || mk(cw, ch), g = c.getContext('2d'); if (keep) keep.c = c;
  if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high';
  g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  return c;
}
const cameraFrame = (long, keep) => mirrored(video, video.videoWidth, video.videoHeight, long, 0, keep);
async function stillPhoto(frame) {
  const track = S.stream?.getVideoTracks()[0];
  if (!window.ImageCapture || !track) return null;
  try {
    const blob = await Promise.race([new ImageCapture(track).takePhoto(), sleep(4000).then(() => null)]);
    if (!blob) return null;
    const bm = await createImageBitmap(blob, { imageOrientation:'from-image' }), long = Math.min(LONG(), Math.max(bm.width, bm.height));
    const out = long > Math.max(frame.width, frame.height) * 1.1 ? mirrored(bm, bm.width, bm.height, long, frame.width / frame.height) : null;
    bm.close?.(); return out;
  } catch { return null; }
}
const newShot = (img, extra = {}) => ({ img, mask:null, faces:[], rt:[], motion:[], cache:{}, seed:1 + Math.random() * 90 | 0, isSample:false, analyzed:false, ...extra });
let uploads = [], prep = Promise.resolve();
function prepare(shot) { prep = prep.then(boards).then(() => sleep(60)).then(() => shot.dead || analyze(shot)).catch(() => {}); }
async function decodeImage(f) {
  let bm, url = null;
  try { if (typeof f === 'string') throw 0; bm = await createImageBitmap(f, { imageOrientation:'from-image' }); }
  catch { url = typeof f === 'string' ? null : URL.createObjectURL(f); bm = new Image(); bm.src = url || f; try { await bm.decode(); } finally { if (url) URL.revokeObjectURL(url); } }
  const w = bm.naturalWidth || bm.width, h = bm.naturalHeight || bm.height, k = Math.min(1, LONG() / Math.max(w, h)), c = mk(w * k, h * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bm, 0, 0, c.width, c.height); bm.close?.();
  return c;
}
async function addFiles(files) {
  let added = 0;
  for (const f of files) {
    if (uploads.length >= N_CUT) break;
    try { const s = newShot(await decodeImage(f)); s.props = S.worn.slice(); uploads.push(s); prepare(s); added++; }
    catch { toast('사진을 열 수 없어요. JPG나 PNG 사진으로 다시 골라 주세요.'); }
  }
  return added;
}

/* ================= 구도 ================= */
/* 머리(머리카락 포함) 높이가 칸의 약 52% 가 되게. zoom: 1, 1.5, 2, 'group'(가장 넓게) */
function frameRect(W, H, a, faces, zoom = 1) {
  const mh = Math.min(H, W / a), z = zoom === 'group' ? 1 : zoom;
  let h, cx, cy;
  if (faces?.length) {
    const xs = faces.flatMap(f => [f[234][0], f[454][0]]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const top = Math.min(...faces.map(f => f[10][1] - Math.abs(f[152][1] - f[10][1]) * .35)), chin = Math.max(...faces.map(f => f[152][1]));
    const many = faces.length > 1;
    h = many ? Math.max((chin - top) / (a > 1.1 ? .66 : .5), (x1 - x0) * 1.3 / a) : (chin - top) / (a > 1.1 ? .74 : .52);
    h = zoom === 'group' ? mh : Math.min(mh, h) / z;
    cx = (x0 + x1) / 2; cy = top + h / 2 - h * (a > 1.1 ? .06 : .13);
    if (zoom === 'group') cy = H / 2;
  } else { h = zoom === 'group' ? mh : mh * .92 / z; cx = W / 2; cy = H * .47; }
  h = Math.max(mh * .2, Math.min(mh, h)); const w = h * a;
  return { x:Math.max(0, Math.min(W - w, cx - w / 2)), y:Math.max(0, Math.min(H - h, cy - h / 2)), w, h };
}
function cutRect(shot, a) {
  const W = shot.img.width, H = shot.img.height, v = shot.view;
  if (!v) return frameRect(W, H, a, shot.faces, 1);
  let h = v.h * H, w = h * a; if (w > W) { w = W; h = w / a; } if (h > H) { h = H; w = h * a; }
  return { x:Math.max(0, Math.min(W - w, v.cx * W - w / 2)), y:Math.max(0, Math.min(H - h, v.cy * H - h / 2)), w, h };
}
const USED = [33,133,159,145,362,263,386,374,234,454,10,152];
function mapper(src, rect, w, h) {
  if (S.booth.id === 'aerial') { const A = aerialMap(src, w, h); return A ? p => { const q = A.map(p); return [q[0] * w, q[1] * h]; } : null; }
  return p => [(p[0] - rect.x) / rect.w * w, (p[1] - rect.y) / rect.h * h];
}
/* 윤곽 보정 뒤의 얼굴 점 (Retouch 가 적어 둔다) */
const movedFaces = src => src.img.beauty?.faces || src.faces || [];
/* src 를 필터에 통과시키고 소품을 얹는다 */
function compose(src, rect, w, h, o = {}) {
  const aerial = S.booth.id === 'aerial' && !o.flat;
  w = Math.round(w); h = Math.round(h);
  const out = renderCut(S.booth.id, src, w, h, { ...o, rect:aerial ? undefined : rect, noDeco:true });
  if (o.flat) return out;
  const g = out.getContext('2d'), ids = o.props || S.worn;
  if (ids.length) {
    const map = mapper(src, rect, out.width, out.height);
    drawProps(g, ids, map ? movedFaces(src) : [], map || (p => p), out.width, out.height, src.isSample, o.owner);
  }
  if (!o.noFrame) decorate(g, o.film || opts.film, out.width, out.height, o);
  return out;
}
const beautyKey = () => `${opts.beauty.preset}:${opts.beauty.level}`;
function corrected(shot) {
  const key = JSON.stringify(shot.rt) + beautyKey() + shot.faces.length;
  if (shot.cache.key !== key) {
    const old = shot.cache.img;
    shot.cache.key = key; shot.cache.img = Retouch.apply(shot.img, shot.faces, shot.rt);
    if (old && old !== shot.img && old !== shot.cache.img) drop(old);
  }
  return shot.cache.img;
}
function cutOf(shot, w, h, o = {}) {
  const src = { img:o.original ? shot.img : corrected(shot), mask:shot.mask, faces:shot.faces, isSample:shot.isSample, rendered:shot.rendered };
  const orig = o.original ? { beauty:{ preset:'off', level:0 }, film:'clean' } : {};
  return compose(src, o.rect || cutRect(shot, w / h), w, h, { seed:shot.seed, props:shot.props, owner:ownersOf(shot), ...orig, ...o });
}
/* 세그 모델은 256px 라서, 머리와 어깨를 따로 잘라 한 번 더 (좌우 뒤집어서도) 돌려 합친다 */
async function segmentFine(img, faces) {
  const W = img.width, H = img.height, z = Math.min(1, 960 / Math.max(W, H)), sm = mk(W * z, H * z), sg = sm.getContext('2d');
  sg.drawImage(img, 0, 0, sm.width, sm.height);
  const out = mk(sm.width, sm.height), g = out.getContext('2d'); g.drawImage(await ML.segment(sm), 0, 0, out.width, out.height);
  const pass = async (x, y, Sz, feather) => {
    const c = mk(512, 512), cg = c.getContext('2d'), N = 512, k = N / Sz;
    cg.fillStyle = '#777'; cg.fillRect(0, 0, N, N); cg.drawImage(img, -x * k, -y * k, W * k, H * k);
    const f = mk(N, N), fg = f.getContext('2d'); fg.translate(N, 0); fg.scale(-1, 1); fg.drawImage(c, 0, 0);
    const a = await ML.segment(c), b = await ML.segment(f);
    const avg = mk(N, N), ag = avg.getContext('2d'); ag.drawImage(a, 0, 0);
    const bb = mk(N, N), bg = bb.getContext('2d'); bg.translate(N, 0); bg.scale(-1, 1); bg.drawImage(b, 0, 0);
    ag.globalCompositeOperation = 'source-atop'; ag.globalAlpha = .5; ag.drawImage(bb, 0, 0); ag.globalAlpha = 1;
    const R = Sz * z, X = x * z, Y = y * z, m = feather * R, t = mk(out.width, out.height), tg = t.getContext('2d');
    const x0 = X <= 0 ? -m : X + m, y0 = Y <= 0 ? -m : Y + m, x1 = X + R >= out.width ? out.width + m : X + R - m, y1 = Y + R >= out.height ? out.height + m : Y + R - m;
    const keep = mk(out.width / 8, out.height / 8), kg = keep.getContext('2d'); kg.fillStyle = '#fff'; kg.fillRect(x0 / 8, y0 / 8, (x1 - x0) / 8, (y1 - y0) / 8);
    const hole = soft(keep, Math.max(1.5, m / 24));
    g.globalCompositeOperation = 'destination-out'; g.drawImage(hole, 0, 0, out.width, out.height);
    tg.drawImage(avg, X, Y, R, R); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(hole, 0, 0, out.width, out.height);
    g.globalCompositeOperation = 'lighter'; g.drawImage(t, 0, 0); g.globalCompositeOperation = 'source-over';
    drop(c); drop(f); drop(avg); drop(bb); drop(t); drop(keep); drop(hole);
  };
  for (const f of faces.slice(0, 2)) {
    const fw = Math.abs(f[454][0] - f[234][0]), cx = (f[234][0] + f[454][0]) / 2, cy = (f[10][1] + f[152][1]) / 2;
    if (faces.length === 1) { const Sz = Math.max(fw * 4.6, H - (cy - fw * 1.5)); await pass(cx - Sz / 2, H - Sz, Sz, .05); }
    await pass(cx - fw * 1.3, cy - fw * 1.3, fw * 2.6, .09);
  }
  return out;
}
async function analyze(shot) {
  if (shot.analyzed) return;
  return shot.pending || (shot.pending = (async () => {
    try {
      const found = await ML.faces(shot.img);
      shot.faces = found.map(f => f.map(p => [p[0] * shot.img.width, p[1] * shot.img.height])).sort((a, b) => a[1][0] - b[1][0]);
      shot.rt = shot.faces.map((_, i) => shot.rt[i] || {});
    } catch { shot.faceError = true; }
    try { const m = await segmentFine(shot.img, shot.faces), t = mk(48, 48), tg = t.getContext('2d', { willReadFrequently:true }); tg.drawImage(m, 0, 0, 48, 48); const d = tg.getImageData(0, 0, 48, 48).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++; shot.mask = n > 48 * 48 * .03 ? refineMask(shot.img, m) : null; } catch { shot.mask = null; if (needMatte()) toast('배경을 바꾸지 못했어요. 원래 배경 그대로 만들게요.'); }
    shot.analyzed = true; shot.cache = {};
  })());
}
const needMatte = () => wantsMatte(S.booth.id);
function matteUp(shot) {
  if (!shot || !needMatte()) return Promise.resolve(false);
  return shot.matting || (shot.matting = analyze(shot).then(async () => {
    const m = shot.mask && await Matte.make(shot.img, shot.mask, shot.faces);
    if (m) shot.mask = m;
    return !!m;
  }).catch(() => false));
}

/* ================= 다섯 탭 + 고르기 띠 (부스 안과 꾸미기에서 같이 쓴다) ================= */
const TABS = [['bg','배경'], ['film','필름'], ['frame','액자'], ['goods','굿즈'], ['beauty','보정']];
const PEN = ['#ffffff','#171411','#e0463c','#f2a93b','#3d8a5f','#3b6fc4','#e98ab0'];
const TOOLS = [['pen','가는 펜'], ['bold','굵은 펜'], ['heart','하트'], ['star','별'], ['flower','꽃'], ['crown','왕관'], ['date','날짜']];
let penColor = PEN[0], tool = 'pen', trayJob = 0;
function buildTabs() {
  const t = $('#tabs'); t.innerHTML = '';
  const list = S.step === 'deco' ? [...TABS, ['pen','글·낙서']] : TABS;
  list.forEach(([id, name]) => { const b = el('button', { id:'tab-' + id, type:'button' }, t); b.innerHTML = icon(id) + `<span>${name}</span>`; b.setAttribute('aria-selected', S.tab === id); b.onclick = () => setTab(S.tab === id ? null : id); });
}
function setTab(id) {
  S.tab = id; if (S.detail) closeDetail(true);
  $$('#tabs button').forEach(b => b.setAttribute('aria-selected', b.id === 'tab-' + id));
  buildTray(); relayout();
}
/* 무엇이든 고르면 바로 반영 */
function changed(kind) {
  if (S.step === 'shoot') { if (kind === 'frame') paintMini(); }
  else if (S.step === 'deco') {
    if (kind === 'bg') for (const i of S.picks) matteUp(S.shots[i]).then(ok => ok && S.step === 'deco' && repaint());
    repaint();
  }
}
const bgList = () => {
  if (S.booth.id === 'aerial') return ROOMS.map(([hex, name], i) => ({ id:i, name, hex }));
  const own = [{ id:'own', name:'내 배경', hex:null }];
  if (BACKDROPS.some(b => b.id === 'blur')) own.push({ id:'blur', name:'흐리게', hex:null });
  /* 부스 기본 배경을 맨 앞으로 */
  const list = BACKDROPS.filter(b => b.hex), d = list.findIndex(b => b.id === S.booth.bg);
  if (d > 0) list.unshift(...list.splice(d, 1));
  return [...own, ...list];
};
const bgNow = () => S.booth.id === 'aerial' ? opts.room : backdropOf(S.booth.id);
function setBg(id) { if (S.booth.id === 'aerial') opts.room = +id; else opts.bg = id; if (needMatte()) ML.loadSeg().catch(() => {}); changed('bg'); }
function pickTile(box, label, pressed, pic, on) {
  const b = el('button', { className:'tile', type:'button' }, box); b.setAttribute('aria-pressed', pressed);
  if (pic) b.appendChild(pic); el('span', { textContent:label }, b);
  b.onclick = () => { snd('play', 'touch'); on(b); };
  return b;
}
const onlyPressed = (box, b) => [...box.children].forEach(c => c.setAttribute?.('aria-pressed', c === b));
/* 보이는 칸부터 조금씩 그린다 */
async function lazy(list, job) { for (let i = 0; i < list.length; i++) { if (job !== trayJob) return; try { list[i](); } catch (e) { console.warn(e); } if (i % 3 === 2) await sleep(16); } }
/* 필름·액자 미리보기에 쓸 내 얼굴 한 장 */
function faceSample() {
  if (S.step === 'shoot') {
    const f = live.frame; if (!f || !f.width) return null;
    const r = frameRect(f.width, f.height, .82, live.pix, 1.25), c = mk(132, 160); c.getContext('2d').drawImage(f, r.x, r.y, r.w, r.h, 0, 0, 132, 160);
    const faces = (live.pix || []).map(p => p.map(q => [(q[0] - r.x) / r.w * 132, (q[1] - r.y) / r.h * 160]));
    return { img:c, faces };
  }
  const shot = curShot(); if (!shot) return null;
  const r = frameRect(shot.img.width, shot.img.height, .82, shot.faces, 1.25), c = mk(132, 160); c.getContext('2d').drawImage(shot.img, r.x, r.y, r.w, r.h, 0, 0, 132, 160);
  return { img:c, faces:shot.faces.map(p => p.map(q => [(q[0] - r.x) / r.w * 132, (q[1] - r.y) / r.h * 160])) };
}
function buildTray() {
  const box = $('#tray'), job = ++trayJob; box.innerHTML = '';
  $('#dock').classList.toggle('open', !!S.tab && S.step === 'shoot'); if (S.tab) $('#opts').hidden = true;
  box.hidden = !S.tab; if (!S.tab) return;
  ({ bg:trayBg, film:trayFilm, frame:trayFrame, goods:trayGoods, beauty:trayBeauty, pen:trayPen })[S.tab](box, job);
}
function reveal(line) { requestAnimationFrame(() => { const p = line.querySelector('[aria-pressed="true"]'); if (p) line.scrollLeft = p.offsetLeft - line.offsetLeft - line.clientWidth / 2 + p.offsetWidth / 2; }); }
function trayBg(box) {
  const line = el('div', { className:'line' }, box);
  bgList().forEach(({ id, name, hex, tex }) => {
    const d = el('i', { className:'dotc' + (id === 'own' ? ' own' : id === 'blur' ? ' blur' : '') + (tex ? ' ' + tex : '') }); if (hex) d.style.backgroundColor = hex;
    pickTile(line, name, bgNow() === id, d, b => { setBg(id); onlyPressed(line, b); }).dataset.bg = id;
  });
  reveal(line);
}
function trayFilm(box, job) {
  const line = el('div', { className:'line' }, box), sample = faceSample(), draws = [];
  filmList().forEach(f => {
    const pic = el('i', { className:'pic film' }); const sw = f.swatch || ['#ddd','#999']; pic.style.background = `linear-gradient(135deg,${sw[0]},${sw[1]})`;
    pickTile(line, f.name, opts.film === f.id, pic, b => { opts.film = f.id; onlyPressed(line, b); changed('film'); }).dataset.film = f.id;
    if (sample) draws.push(() => { const c = renderCut(S.booth.id === 'aerial' ? engineBooth('studio').id : S.booth.id, { img:sample.img, faces:sample.faces, mask:null }, 116, 140, { film:f.id, rect:{ x:0, y:0, w:sample.img.width, h:sample.img.height }, noDeco:true }); pic.appendChild(c); });
  });
  reveal(line); lazy(draws, job);
}
let moreLayouts = false;
/* 배치 단추: 칸 자리를 그대로 줄여 그린 작은 그림 */
function layoutIcon(id) {
  const P = plan(S.booth, id), k = 30 / Math.max(P.W, P.H), W = P.W * k, H = P.H * k;
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><rect width="${W}" height="${H}" rx="1.5" fill="#fff" opacity=".92"/>${P.cells.map(([x, y, w, h]) => `<rect x="${x * k}" y="${y * k}" width="${w * k}" height="${h * k}" fill="#6d6660"/>`).join('')}</svg>`;
}
function trayFrame(box, job) {
  const chips = el('div', { className:'chips' }, box), line = el('div', { className:'line' }, box);
  const all = S.step === 'deco' && usedShots().some(s => s.faces.length > 1) ? [...LAYOUTS, ['b13w','큰 1 + 작은 3 가로']] : LAYOUTS;
  const main = ['g22','v4','g23','one'], first = main.map(id => all.find(l => l[0] === id)).filter(Boolean);
  if (!main.includes(S.layout)) { const c = all.find(l => l[0] === S.layout); if (c) first.push(c); }
  (moreLayouts ? [...first, ...all.filter(l => !first.includes(l))] : first).forEach(([id, name]) => {
    const b = el('button', { className:'chip lay', type:'button', innerHTML:layoutIcon(id), title:name }, chips);
    b.dataset.layout = id; b.setAttribute('aria-label', '배치 ' + name); b.setAttribute('aria-pressed', S.layout === id);
    b.onclick = () => { snd('play', 'touch'); setLayout(id); const x = chips.scrollLeft; buildTray(); const n = $('#tray .chips'); if (n) n.scrollLeft = x; relayout(); };
  });
  const more = el('button', { className:'chip', type:'button', id:'layoutBtn', textContent:moreLayouts ? '접기' : '더' }, chips);
  more.onclick = () => { moreLayouts = !moreLayouts; buildTray(); };
  el('i', { className:'sep' }, chips);
  const cats = catList().length ? [['all','전체'], ...catList().filter(c => c[0] !== 'all')] : [];
  let io = null;
  const fill = () => {
    line.innerHTML = ''; io?.disconnect(); const draws = new Map(), j = trayJob;
    io = new IntersectionObserver(list => list.forEach(e => { const d = draws.get(e.target); if (e.isIntersecting && d) { draws.delete(e.target); io.unobserve(e.target); if (j === trayJob) try { d(); } catch (err) { console.warn(err); } } }), { rootMargin:'40px 140px' });
    const add = (name, on, design, layout, tap) => {
      const pic = el('i', { className:'pic frame' }), b = pickTile(line, name, on, pic, tap);
      draws.set(b, () => pic.appendChild(frameThumb(design, layout, 172, {}))); io.observe(b); return b;
    };
    DESIGNS.filter(d => S.cat === 'all' || d.cat === S.cat).forEach(d => add(d.name, S.pattern === d.id, d.id, S.layout, b => { S.pattern = d.id; S.color = ''; onlyPressed(line, b); changed('frame'); }).dataset.design = d.id);
    reveal(line);
  };
  cats.forEach(([id, name]) => { const b = el('button', { className:'chip cat', textContent:name, type:'button' }, chips); b.setAttribute('aria-pressed', S.cat === id); b.onclick = () => { S.cat = id; $$('#tray .cat').forEach(c => c.setAttribute('aria-pressed', c === b)); fill(); }; });
  if (S.step === 'deco') { const b = el('button', { className:'chip', id:'dateToggle', textContent:'날짜 넣기', type:'button' }, chips); b.setAttribute('aria-pressed', S.date); b.onclick = () => { S.date = !S.date; b.setAttribute('aria-pressed', S.date); changed('frame'); }; }
  fill();
}
function setLayout(id) {
  S.layout = S.userLayout = id; S.layoutPicked = true;
  if (S.step === 'shoot') paintMini();
  if (S.step === 'deco') { autoPick(); repaint(); for (const i of S.picks) analyze(S.shots[i]).then(() => S.step === 'deco' && repaint()); }
}
let goodsCat = 'all';
function trayGoods(box) {
  const cats = typeof __PROP_CATS !== 'undefined' ? __PROP_CATS : window.__PROP_CATS || [];
  if (cats.length) { const chips = el('div', { className:'chips' }, box); chipRow(chips, [['all','전체'], ...cats], goodsCat, v => { goodsCat = v; buildTray(); }); }
  const line = el('div', { className:'line' }, box);
  const apply = () => { if (S.step === 'deco') { S.picks.forEach(i => { S.shots[i].props = S.worn.slice(); S.shots[i].ownerPos = null; }); buildOwners(); } boardRow.hidden = !S.worn.some(isBoard); changed('goods'); relayout(); };
  const none = pickTile(line, '없음', !S.worn.length, el('i', { className:'pic', textContent:'—' }), () => { S.worn = []; [...line.children].forEach(c => c.setAttribute('aria-pressed', c === none)); apply(); });
  Object.keys(PROPS).filter(id => goodsCat === 'all' || PROPS[id].cat === goodsCat).forEach(id => {
    loadImg(propSrc(id)); const pic = el('i', { className:'pic' }); el('img', { src:propSrc(id), alt:'' }, pic);
    pickTile(line, PROPS[id].name, S.worn.includes(id), pic, b => { toggleProp(id); b.setAttribute('aria-pressed', S.worn.includes(id)); none.setAttribute('aria-pressed', !S.worn.length); apply(); }).dataset.id = id;
  });
  const boardRow = el('div', { className:'beautyRow' }, box), boardInput = el('input', { type:'text', maxLength:14, value:boardText }, boardRow); boardInput.setAttribute('aria-label', '메시지판 글');
  boardRow.hidden = !S.worn.some(isBoard); boardInput.oninput = () => { boardText = boardInput.value; if (S.step === 'deco') repaint(); };
}
function toggleProp(id) { const i = S.worn.indexOf(id); if (i >= 0) S.worn.splice(i, 1); else if (S.worn.length < 3) S.worn.push(id); else toast('굿즈는 3개까지예요. 하나를 빼고 골라 주세요.'); }
function trayBeauty(box) {
  const chips = el('div', { className:'chips', id:'presets' }, box);
  chipRow(chips, presetList().map(p => [p[0], p[1]]), opts.beauty.preset, v => { opts.beauty.preset = v; range.disabled = v === 'off'; changed('beauty'); });
  const row = el('div', { className:'beautyRow' }, box);
  const range = el('input', { type:'range', min:0, max:100, value:opts.beauty.level, id:'level' }, row); range.setAttribute('aria-label', '보정 세기');
  const out = el('output', { textContent:opts.beauty.level }, row);
  range.disabled = opts.beauty.preset === 'off';
  let t; range.oninput = () => { opts.beauty.level = +range.value; out.textContent = range.value; if (S.step === 'deco') { clearTimeout(t); t = setTimeout(() => changed('beauty'), 80); } };
  const hold = el('button', { className:'chip', textContent:'꾹 눌러 원본', type:'button', id:'holdLive' }, row); hold.style.webkitTouchCallout = 'none';
  const set = on => { E.hold = on; hold.setAttribute('aria-pressed', on); if (S.step === 'deco') repaint(); };
  hold.onpointerdown = e => { hold.setPointerCapture(e.pointerId); set(true); };
  for (const ev of ['pointerup','pointercancel','lostpointercapture','blur']) hold.addEventListener(ev, () => E.hold && set(false));
  hold.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') set(true); }; hold.onkeyup = () => set(false);
  if (S.step === 'deco') { const more = el('button', { className:'chip', textContent:'자세히', type:'button', id:'moreBtn' }, row); more.onclick = openDetail; }
}
function trayPen(box) {
  const cap = el('input', { type:'text', id:'caption', maxLength:30, placeholder:'사진에 남길 말', value:S.caption }, el('div', { className:'beautyRow' }, box)); cap.setAttribute('aria-label', '사진에 남길 말');
  let t; cap.oninput = () => { S.caption = cap.value; clearTimeout(t); t = setTimeout(repaint, 250); };
  const tools = el('div', { className:'chips' }, box); chipRow(tools, TOOLS, tool, v => tool = v);
  const pc = el('div', { className:'chips' }, box);
  PEN.forEach(c => { const b = el('button', { className:'swatch', type:'button' }, pc); b.style.background = c; b.setAttribute('aria-label', '펜 색 ' + c); b.setAttribute('aria-pressed', c === penColor); b.onclick = () => { penColor = c; [...pc.querySelectorAll('.swatch')].forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
  el('i', { className:'sep' }, pc);
  el('button', { className:'chip', textContent:'한 번 지우기', type:'button' }, pc).onclick = () => { S.marks.pop(); viewMarks(); };
  el('button', { className:'chip', textContent:'모두 지우기', type:'button' }, pc).onclick = () => { S.marks = []; viewMarks(); };
  if (opts.film === 'movie' && typeof subtitleControls === 'function') subtitleControls(box);
}

/* ================= 2 부스 안: 거울 화면 ================= */
const live = { faces:[], goal:[], mask:null, frame:null, pix:[], tracks:[], cut:null, q:1, ema:33, qAt:0, box:null };
let geo = null;
/* 컷이 놓일 자리(화면 px): 위 버튼과 아래 시트 사이 */
function measure() {
  if (S.step !== 'shoot') return;
  const sec = $('#booth'), W = sec.clientWidth, H = sec.clientHeight, a = S.booth.id === 'aerial' ? cellAspect(S.booth, S.layout) : cellAspect(S.booth, S.layout);
  const dock = $('#dock'), shooting = sec.classList.contains('shooting');
  let left = 0, right = W, top = 62, bottom = H - 8;
  if (landscape()) { right = shooting ? W - ($('#sheets').offsetWidth || 120) - 16 : W - dock.offsetWidth; top = 8; }
  else {
    const sh = shooting ? $('#sheets').offsetHeight + 16 : dock.offsetHeight;
    bottom = H - sh - 6; top = 76;
    sec.style.setProperty('--sheetsH', sh + 'px');
  }
  const aw = Math.max(80, right - left - 8), ah = Math.max(80, bottom - top);
  const w = Math.min(aw, ah * a), h = w / a;
  geo = { W, H, box:{ x:left + (right - left - w) / 2, y:top + (ah - h) / 2, w, h } };
  sec.style.setProperty('--camW', right + 'px');
  sec.style.setProperty('--stripR', (W - right) + 'px');
  sec.style.setProperty('--stripB', (landscape() || shooting ? 0 : Math.max(0, $('#shutterRow').offsetHeight + $('#tabs').offsetHeight + $('#tray').offsetHeight - 6)) + 'px');
}
function relayout() {
  if (S.step === 'shoot') requestAnimationFrame(measure);
  if (S.step === 'deco') requestAnimationFrame(repaint);
}
new ResizeObserver(() => relayout()).observe($('#dock'));
new ResizeObserver(() => S.step === 'deco' && repaint()).observe($('#stage'));
/* 미리보기 마스크: 배경색에 가까운 가장자리 조각과 떨어진 섬을 걷어내고, 안으로 줄여 부드럽게 */
function tighten(m, frame) {
  const w = m.width, h = m.height, g = m.getContext('2d', { willReadFrequently:true }), im = g.getImageData(0, 0, w, h), d = im.data, n = w * h;
  const a = new Float32Array(n), e = new Float32Array(n), px = pixels(frame, w, h);
  for (let i = 0; i < n; i++) a[i] = d[i * 4 + 3] / 255;
  colorCull(a, [0, 1, 2].map(c => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = px[i * 4 + c] / 255; return t; }), a.slice(), w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; e[i] = Math.min(a[i], a[x ? i - 1 : i], a[x < w - 1 ? i + 1 : i], a[y ? i - w : i], a[y < h - 1 ? i + w : i]); }
  dropIslands(e, w, h);
  const s = boxBlur(e, w, h, 1);
  for (let i = 0; i < n; i++) d[i * 4 + 3] = Math.max(0, Math.min(255, (s[i] * 255 - 56) * 1.4));
  g.putImageData(im, 0, 0); return m;
}
const fit2d = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; };
function liveLoop(alive) {
  let busy = false, segBusy = false, lastTrack = 0, gap = 120, lastT = performance.now(), pair = null, flip = 0;
  Object.assign(live, { faces:[], goal:[], mask:null, frame:null, pix:[], tracks:[], cut:null, final:null, ema:33, q:1, qAt:0, box:null });
  const view = $('#view'), g = view.getContext('2d'), frameCv = {}, small = mk(2, 2), tiny = mk(2, 2), pad = mk(2, 2), padMask = mk(2, 2), segSmall = mk(2, 2), pool = [[mk(2, 2), mk(2, 2)], [mk(2, 2), mk(2, 2)]];
  (async () => {
    while (alive()) {
      const t0 = performance.now(), dt = t0 - lastT; lastT = t0;
      try {
        if (!geo) measure();
        const G = geo, res = Math.min(devicePixelRatio || 1, 1.25) * live.q;
        fit2d(view, Math.round(G.W * res), Math.round(G.H * res));
        /* 시트가 열리고 닫힐 때 컷 자리는 부드럽게 */
        const k0 = 1 - Math.exp(-dt / 90), b = live.box || (live.box = { ...G.box });
        for (const p in b) b[p] += (G.box[p] - b[p]) * k0;
        const box = { x:b.x * res, y:b.y * res, w:b.w * res, h:b.h * res };
        if (S.freeze) { g.drawImage(S.freeze, box.x, box.y, box.w, box.h); }
        else if (S.stream && video.readyState >= 2) {
          let f = cameraFrame(Math.round(960 * live.q), frameCv), mask = null;
          live.frame = f;
          const aer = S.booth.id === 'aerial', comp = needMatte() && ML.status.seg !== 'fail';
          if (comp && !segBusy) {
            segBusy = true; flip ^= 1;
            const [fr, big] = pool[flip];
            fit2d(fr, f.width, f.height).getContext('2d').drawImage(f, 0, 0);
            fit2d(segSmall, 256, Math.round(256 * f.height / f.width)).getContext('2d').drawImage(f, 0, 0, segSmall.width, segSmall.height);
            ML.segment(segSmall).then(m => { const bg = fit2d(big, fr.width, fr.height).getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.clearRect(0, 0, big.width, big.height); bg.drawImage(hasBeauty() && Beauty.softMask ? Beauty.softMask(m, segSmall) : tighten(m, segSmall), 0, 0, big.width, big.height); pair = { frame:fr, mask:big }; live.mask = big; }).catch(() => {}).finally(() => segBusy = false);
          }
          if (comp && pair) { f = pair.frame; mask = pair.mask; }
          if (!busy && t0 - lastTrack >= gap && ML.status.face !== 'fail') {
            busy = true; lastTrack = t0; fit2d(small, 320, Math.round(320 * f.height / f.width)).getContext('2d').drawImage(f, 0, 0, small.width, small.height);
            ML.faces(small).then(r => { live.tracks = trackFaces(live.tracks, r, performance.now()); live.goal = live.tracks.map(t => t.face); gap = Math.max(100, Math.min(450, (performance.now() - t0) * 1.4 + live.ema * 3)); }).catch(() => {}).finally(() => busy = false);
          }
          const k = 1 - Math.exp(-dt / 90);
          live.faces = live.goal.map((face, i) => { const old = live.faces[i]; return old ? face.map((p, j) => [old[j][0] + (p[0] - old[j][0]) * k, old[j][1] + (p[1] - old[j][1]) * k]) : face; });
          const faces = live.pix = live.faces.map(face => face.map(p => [p[0] * f.width, p[1] * f.height]));
          /* 구도: 얼굴을 부드럽게 따라간다 */
          const a = G.box.w / G.box.h, zoom = S.zoom === 'group' ? 'group' : S.zoom / S.hwZoom;
          let goal = frameRect(f.width, f.height, a, S.follow ? faces : null, zoom);
          if (!S.follow && live.cut && live.zoomWas === S.zoom) goal = frameRectAt(f, a, live.cut);
          live.zoomWas = S.zoom;
          const n = { cx:(goal.x + goal.w / 2) / f.width, cy:(goal.y + goal.h / 2) / f.height, h:goal.h / f.height }, c = live.cut || (live.cut = { ...n }), kc = 1 - Math.exp(-dt / 260);
          if (Math.abs(n.cx - c.cx) + Math.abs(n.cy - c.cy) + Math.abs(n.h - c.h) > .012 || !faces.length) for (const p in c) c[p] += (n[p] - c[p]) * kc;
          const cut = frameRectAt(f, a, c);
          live.final = { cx:(cut.x + cut.w / 2) / f.width, cy:(cut.y + cut.h / 2) / f.height, h:cut.h / f.height };
          const src = { img:f, mask, faces, live:true };
          const o = E.hold ? { beauty:{ preset:'off', level:0 }, film:'clean' } : {};
          if (aer) {
            g.fillStyle = ROOMS[opts.room][0]; g.fillRect(0, 0, view.width, view.height);
            const out = compose(src, cut, box.w, box.h, { ...o, noFrame:true, props:S.worn }); g.drawImage(out, box.x, box.y, box.w, box.h); drop(out);
          } else {
            const z = cut.w / box.w, vx = cut.x - box.x * z, vy = cut.y - box.y * z, vw = view.width, vh = view.height;
            const at = [-vx / z, -vy / z, f.width / z, f.height / z], full = { x:0, y:0, w:vw, h:vh };
            const pg = fit2d(pad, vw, vh).getContext('2d'); pg.clearRect(0, 0, vw, vh);
            /* 배경지를 골랐으면 카메라 밖은 배경지가, 아니면 같은 장면을 흐리게 */
            if (!mask) { fit2d(tiny, 24, 32).getContext('2d').drawImage(f, 0, 0, 24, 32); const c2 = cropRect(24, 32, vw / vh); pg.imageSmoothingQuality = 'high'; pg.drawImage(tiny, c2.x, c2.y, c2.w, c2.h, 0, 0, vw, vh); }
            pg.drawImage(f, ...at);
            let pm = null; if (mask) { pm = fit2d(padMask, vw, vh); const mg = pm.getContext('2d'); mg.clearRect(0, 0, vw, vh); mg.drawImage(mask, ...at); }
            const moved = faces.map(p => p.map(q => [(q[0] - vx) / z, (q[1] - vy) / z]));
            const out = compose({ img:pad, mask:pm, faces:moved, live:true }, full, vw, vh, { ...o, noFrame:true, props:[] }); g.drawImage(out, 0, 0); drop(out);
            g.save(); g.translate(box.x, box.y); g.beginPath(); g.rect(0, 0, box.w, box.h); g.clip();
            if (S.worn.length) drawProps(g, S.worn, hasBeauty() && Beauty.live.faces?.length === moved.length ? Beauty.live.faces : moved, p => [p[0] - box.x, p[1] - box.y], box.w, box.h, false);
            decorate(g, E.hold ? 'clean' : opts.film, box.w, box.h, { cut:S.shots.length });
            g.restore();
          }
        } else { g.clearRect(0, 0, view.width, view.height); }
        /* 저장되는 칸 바깥은 살짝 어둡게 */
        if (S.stream) {
          g.fillStyle = 'rgba(12,9,8,.22)'; g.beginPath(); g.rect(0, 0, view.width, view.height); g.rect(box.x, box.y, box.w, box.h); g.fill('evenodd');
          const L = 20 * res; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 2 * res; g.lineCap = 'round'; g.beginPath();
          for (const [x, y, sx, sy] of [[box.x, box.y, 1, 1], [box.x + box.w, box.y, -1, 1], [box.x, box.y + box.h, 1, -1], [box.x + box.w, box.y + box.h, -1, -1]]) { g.moveTo(x + sx * res, y + sy * L); g.lineTo(x + sx * res, y + sy * res); g.lineTo(x + sx * L, y + sy * res); }
          g.stroke();
        }
      } catch (e) { console.error(e); }
      S.renderMs = performance.now() - t0;
      live.ema += (S.renderMs - live.ema) * .12;
      if (t0 - live.qAt > 1200) {
        const q = live.ema > 40 ? Math.max(.55, live.q - .15) : live.ema < 20 ? Math.min(1, live.q + .15) : live.q;
        if (q !== live.q) { live.q = q; live.qAt = t0; }
      }
      await sleep(Math.max(12, 33 - S.renderMs));
    }
  })();
}
function frameRectAt(f, a, c) {
  let h = c.h * f.height, w = h * a; if (w > f.width) { w = f.width; h = w / a; } if (h > f.height) { h = f.height; w = h * a; }
  return { x:Math.max(0, Math.min(f.width - w, c.cx * f.width - w / 2)), y:Math.max(0, Math.min(f.height - h, c.cy * f.height - h / 2)), w, h };
}
function markZoom() { $$('#zoom button').forEach(b => b.setAttribute('aria-pressed', b.dataset.z === String(S.zoom))); }
function setZoom(z) {
  S.zoom = z === 'group' ? 'group' : +z; markZoom(); live.zoomWas = null;
  /* 기기 자체 확대가 있으면 그것부터 */
  const track = S.stream?.getVideoTracks()[0], cap = track?.getCapabilities?.().zoom;
  if (cap && cap.max >= 1.5) {
    const want = Math.max(cap.min, Math.min(cap.max, S.zoom === 'group' ? cap.min : S.zoom));
    track.applyConstraints({ advanced:[{ zoom:want }] }).then(() => S.hwZoom = Math.max(1, want), () => S.hwZoom = 1);
  } else S.hwZoom = 1;
}
$$('#zoom button').forEach(b => b.onclick = () => { snd('play', 'touch'); setZoom(b.dataset.z); });
/* 두 손가락 벌리기 */
{
  const v = $('#view'), pts = new Map(); let start = null;
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  v.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); v.setPointerCapture?.(e.pointerId); if (pts.size === 2) start = { d:dist(), z:S.zoom === 'group' ? .8 : S.zoom }; if (S.running) press(); });
  v.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && start) { const z = start.z * dist() / Math.max(20, start.d); S.zoom = z < .9 ? 'group' : Math.round(Math.max(1, Math.min(2.5, z)) * 20) / 20; markZoom(); live.zoomWas = null; } });
  for (const ev of ['pointerup','pointercancel']) v.addEventListener(ev, e => { pts.delete(e.pointerId); if (pts.size < 2) start = null; });
  v.addEventListener('wheel', e => { if (S.running) return; e.preventDefault(); const z = (S.zoom === 'group' ? .8 : S.zoom) * (e.deltaY < 0 ? 1.08 : .92); S.zoom = z < .9 ? 'group' : Math.round(Math.max(1, Math.min(2.5, z)) * 20) / 20; markZoom(); live.zoomWas = null; }, { passive:false });
}
function paintMini() {
  const m = $('#mini'); m.innerHTML = '';
  try { m.appendChild(frameThumb(S.pattern, S.layout, 108, {})); } catch (e) { console.warn(e); }
}
$('#mini').onclick = () => setTab('frame');

function boothPanel(name) {
  $('#wait').hidden = name !== 'wait'; $('#fall').hidden = name !== 'fall';
  $('#booth').classList.toggle('paneled', !!name);
}
const WHY = { NotAllowedError:'카메라 허용이 꺼져 있어요. 주소창의 카메라 표시를 눌러 허용으로 바꿔 주세요.', NotFoundError:'카메라를 찾지 못했어요.', NotReadableError:'다른 앱이 카메라를 쓰고 있어요.', unsupported:'이 화면에서는 카메라를 바로 켤 수 없어요.', slow:'카메라 응답이 늦어요.' };
function showFall(why) {
  boothPanel('fall'); S.tab = null; buildTray();
  const n = uploads.length;
  $('#fallTitle').textContent = n ? `${n}장 담았어요` : '사진으로 찍을게요';
  $('#fallText').textContent = n ? (n < 4 ? `네 컷까지 ${4 - n}장 남았어요` : '네 컷이 다 모였어요') : (why ? (WHY[why] || '카메라가 켜지지 않았어요.') + ' 아래 방법은 바로 돼요.' : '폰 카메라로 이어서 찍거나, 있는 사진을 골라요.');
  if (S.booth.id === 'aerial' && !n) $('#fallText').textContent += ' 항공샷은 렌즈를 올려다보고 찍어 주세요.';
  $('#phoneText').textContent = n && n < 4 ? `${n + 1}번째 장 찍기` : n ? '한 장 더 찍기' : '폰 카메라로 찍기';
  $('#filesDone').hidden = !n;
}
async function openBooth(cam) {
  if (cam === undefined) cam = startCamera(true);
  show('shoot'); const run = S.run;
  S.shots = []; S.picks = []; S.freeze = null; S.running = false; geo = null;
  const sec = $('#booth'); sec.classList.remove('shooting', 'counting');
  $('#shootInfo').hidden = true; $('#sheets').hidden = true; $('#sheets').innerHTML = ''; $('#num').textContent = '';
  $('#lensText').textContent = S.booth.id === 'aerial' ? '머리 위로 들고 여기' : '여기 렌즈';
  const v = $('#view'); v.getContext('2d').clearRect(0, 0, v.width, v.height);
  S.tab = null; buildTabs(); buildTray(); paintMini();
  ML.loadFace().catch(() => {}); if (needMatte()) ML.loadSeg().catch(() => {}); boards();
  if (uploads.length) { stopCamera(); return showFall(); }
  boothPanel(S.stream ? null : 'wait');
  let why = await Promise.race([cam, sleep(8000).then(() => 'slow')]);
  if (run !== S.run) return;
  if (why === 'left') why = await startCamera();
  if (why === 'slow') { showFall('slow'); why = await cam; if (run !== S.run || $('#fall').hidden || uploads.length) { if (!why && run === S.run) stopCamera(); return; } }
  if (why) return showFall(why);
  boothPanel(null); setZoom(S.zoom); measure();
  liveLoop(() => S.run === run && S.step === 'shoot' && !!S.stream);
}
$('#noCam').onclick = () => { snd('unlock'); S.run++; stopCamera(); showFall(); };
$('#camAgain').onclick = () => { snd('unlock'); freeShots(uploads); uploads = []; openBooth(startCamera(true)); };
$('#phonecam').onchange = async e => {
  snd('unlock'); const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
  const run = S.run; await addFiles(files); if (run !== S.run) return;
  if (uploads.length === 4) return useUploads();
  showFall();
};
$('#upload').onchange = async e => {
  snd('unlock'); const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
  const run = S.run; freeShots(uploads); uploads = []; $('#fallText').textContent = '사진을 여는 중';
  if (await addFiles(files) && run === S.run) useUploads(); else if (run === S.run) showFall();
};
$('#filesDone').onclick = () => useUploads();
function useUploads() {
  S.shots = uploads.slice(); S.shots.forEach(s => s.props = S.worn.slice()); S.picks = [];
  S.shots.length <= need() ? (autoPick(), openDeco()) : openPick();
}
$('#secBtn').onclick = () => { S.sec = S.sec === 3 ? 5 : S.sec === 5 ? 10 : 3; $('#secText').textContent = S.sec + '초'; snd('play', 'touch'); };
$('#setBtn').onclick = () => { const m = $('#opts'); m.hidden = !m.hidden; $('#setBtn').setAttribute('aria-expanded', !m.hidden); if (!m.hidden && S.tab) setTab(null); };
$('#view').addEventListener('pointerdown', () => { $('#opts').hidden = true; });
$('#followBtn').onclick = () => { S.follow = !S.follow; $('#followBtn').setAttribute('aria-pressed', S.follow); toast(S.follow ? '얼굴을 따라가요' : '화면을 고정했어요', 1600); };
$('#poseBtn').onclick = () => { S.pose = !S.pose; $('#poseBtn').setAttribute('aria-pressed', S.pose); toast(S.pose ? '촬영할 때 포즈를 알려 줘요' : '포즈 추천을 껐어요', 1600); };
$('#exit').onclick = toShop;
$('#mute').onclick = () => { S.muted = !S.muted; snd('mute', S.muted); const b = $('#mute'); setIcon(b, S.muted ? 'mute' : 'sound'); b.setAttribute('aria-pressed', S.muted); b.querySelector('span').textContent = S.muted ? '소리 꺼짐' : '소리'; };
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.stream && S.step === 'shoot') { if (S.stream.getVideoTracks()[0]?.readyState === 'ended') { stopCamera(); openBooth(); } else video.play().catch(() => {}); } });

/* ================= 3 촬영 ================= */
function press() { if (S.step === 'shoot' && S.running && !S.pressed && !S.freeze) { S.pressed = performance.now(); snd('play', 'remote'); } }
addEventListener('keydown', e => { if (e.code === 'Space' && S.step === 'shoot' && !e.target.closest?.('input,button')) { e.preventDefault(); if (!e.repeat) S.running ? press() : start(); } });
function flash() {
  if (reduced()) return;
  $('#strips').animate([{ boxShadow:'inset 0 0 0 7px #fffaf2, inset 0 0 70px 30px rgba(255,250,240,.95)' }, { boxShadow:'inset 0 0 0 3px #fff3e2, inset 0 0 18px 3px rgba(255,236,208,.6)' }], { duration:700 });
  $('#flash').animate([{ opacity:0 }, { opacity:.94, offset:.15 }, { opacity:.5, offset:.4 }, { opacity:0 }], { duration:480, easing:'ease-out' });
}
/* 아래의 작은 액자들: 8컷이면 네 칸짜리 두 장 */
let sheetsInfo = null;
function buildSheets() {
  const box = $('#sheets'); box.innerHTML = ''; box.hidden = false;
  const per = frameNeed(S.layout), count = Math.ceil(N_CUT / per), P = plan(S.booth, S.layout);
  const maxH = landscape() ? (innerHeight - 30) / count : Math.min(150, innerHeight * .19);
  const h = Math.round(Math.min(maxH, (landscape() ? 140 : (innerWidth - 40) / count) * P.H / P.W)), res = 2;
  sheetsInfo = { per, list:[] };
  for (let i = 0; i < count; i++) {
    const c = frameThumb(S.pattern, S.layout, h * res, {}); c.style.height = h + 'px'; c.style.width = h * P.W / P.H + 'px'; box.appendChild(c);
    sheetsInfo.list.push({ c, P, s:h * res / P.H, cuts:[] });
  }
}
async function flyIn(shot, i, still) {
  if (!sheetsInfo || !geo) return;
  const sheet = sheetsInfo.list[Math.floor(i / sheetsInfo.per)], n = i % sheetsInfo.per, cell = sheet.P.cells[n]; if (!cell) return;
  const [x, y, w, h] = cell, c = mk(w * sheet.s, h * sheet.s), a = c.width / c.height;
  const src = cutRect(shot, a), from = cutRect(shot, still.width / still.height);
  /* 멈춰 보이던 그림에서 칸 비율만큼 잘라 쓴다 */
  const k = still.width / from.w, cg = c.getContext('2d');
  cg.fillStyle = '#888'; cg.fillRect(0, 0, c.width, c.height);
  const r = cropRect(still.width, still.height, a); cg.drawImage(still, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  const to = sheet.c.getBoundingClientRect(), z = to.height / sheet.c.height, B = live.box || geo.box, view = $('#view').getBoundingClientRect();
  const fly = el('canvas', { className:'fly', width:still.width, height:still.height }, document.body); fly.getContext('2d').drawImage(still, 0, 0);
  Object.assign(fly.style, { left:view.left + B.x + 'px', top:view.top + B.y + 'px', width:B.w + 'px', height:B.h + 'px' });
  S.freeze = null;
  const tx = to.left + x * sheet.s * z - (view.left + B.x), ty = to.top + y * sheet.s * z - (view.top + B.y);
  if (!reduced()) await fly.animate([{ transform:'none' }, { transform:`translate(${tx}px,${ty}px) scale(${w * sheet.s * z / B.w},${h * sheet.s * z / B.h})` }], { duration:480, easing:'cubic-bezier(.45,0,.2,1)', fill:'forwards' }).finished.catch(() => {});
  sheet.c.getContext('2d').drawImage(c, x * sheet.s, y * sheet.s, w * sheet.s, h * sheet.s);
  fly.remove(); drop(c);
}
async function takeCut(run, i) {
  const ok = () => run === S.run && S.step === 'shoot';
  S.freeze = null; S.pressed = 0;
  $('#left').textContent = `${i + 1} / ${N_CUT}컷`;
  $('#tip').hidden = !S.pose; $('#tip').textContent = POSES[(Math.random() * POSES.length) | 0];
  const start = performance.now(), num = $('#num'), motion = [];
  let end = start + S.sec * 1000, said = 0, lastMotion = 0;
  while (performance.now() < end) {
    if (!ok()) return null;
    const now = performance.now();
    if (S.pressed) end = Math.min(end, S.pressed + 400);
    const left = end - now, n = Math.ceil(left / 1000);
    if (!S.pressed) {
      if (num.textContent !== String(n)) num.textContent = n;
      if (n <= 3 && n > 0 && n !== said) { said = n; snd('count', n); }
      $('#booth').classList.toggle('counting', n <= 1);
      if (n <= 1) $('#lensText').textContent = '렌즈 보기';
    } else num.textContent = '';
    if (left < 1100 && now - lastMotion > 100 && motion.length < 10 && S.stream) { lastMotion = now; motion.push({ img:cameraFrame(320) }); }
    await sleep(40);
  }
  if (!ok() || !S.stream) return null;
  num.textContent = ''; snd('shoot'); flash(); $('#booth').classList.remove('counting'); $('#lensText').textContent = S.booth.id === 'aerial' ? '머리 위로 들고 여기' : '여기 렌즈';
  const c = live.final ? { ...live.final } : null;
  const shot = newShot(cameraFrame(Math.min(LONG(), Math.max(video.videoWidth, video.videoHeight))), { cam:true, motion, view:c }), hires = stillPhoto(shot.img);
  shot.props = S.worn.slice(); shot.ownerPos = ownerSpots(live.faces, shot.props);
  const faces = live.faces.map(f => f.map(p => [p[0] * shot.img.width, p[1] * shot.img.height]));
  const still = { ...shot, faces, rt:faces.map(() => ({})), mask:needMatte() && live.mask ? (() => { const m = mk(shot.img.width, shot.img.height); m.getContext('2d').drawImage(live.mask, 0, 0, m.width, m.height); return m; })() : null, cache:{} };
  const B = geo.box, res = Math.min(devicePixelRatio || 1, 2);
  const frozen = cutOf(still, B.w * res, B.h * res); S.freeze = frozen;
  const hold = sleep(800), hi = await hires;
  if (hi) shot.img = hi;
  drop(still.mask); if (still.cache.img && still.cache.img !== still.img) drop(still.cache.img);
  await hold;
  if (!ok()) return null;
  await flyIn(shot, i, frozen);
  analyze(shot);
  return shot;
}
async function start() {
  if (S.running || !S.stream || S.step !== 'shoot') return; snd('unlock');
  const run = S.run; S.running = true; S.shots = [];
  S.tab = null; buildTabs(); buildTray();
  $('#booth').classList.add('shooting'); buildSheets(); $('#shootInfo').hidden = false; $('#left').textContent = `${N_CUT}컷을 찍어요`; $('#tip').hidden = true;
  measure();
  $('#num').innerHTML = '<small>촬영을 시작합니다</small>'; snd('say', '촬영을 시작합니다'); await sleep(1600);
  if (run !== S.run) return;
  measure();
  for (let i = 0; i < N_CUT; i++) {
    const s = await takeCut(run, i);
    if (!s) { if (run === S.run && S.step === 'shoot') { S.running = false; showFall('error'); } return; }
    S.shots.push(s);
  }
  openPick();
}
$('#go').onclick = start;

/* ================= 4 컷 고르기 ================= */
const need = () => Math.min(frameNeed(S.layout), S.shots.length);
/* 눈 뜨고 얼굴이 크고 선명한 컷 */
function score(shot) {
  if (shot.score != null) return shot.score;
  const f = shot.faces[0]; let open = 0, size = 0;
  if (f) {
    const ear = (t, b, l, r) => Math.hypot(f[t][0] - f[b][0], f[t][1] - f[b][1]) / Math.max(1, Math.hypot(f[l][0] - f[r][0], f[l][1] - f[r][1]));
    open = Math.min(.3, Math.min(...shot.faces.map(g => (Math.hypot(g[159][0] - g[145][0], g[159][1] - g[145][1]) / Math.max(1, Math.hypot(g[33][0] - g[133][0], g[33][1] - g[133][1])) + Math.hypot(g[386][0] - g[374][0], g[386][1] - g[374][1]) / Math.max(1, Math.hypot(g[362][0] - g[263][0], g[362][1] - g[263][1]))) / 2))) / .3;
    size = Math.min(1, Math.abs(f[152][1] - f[10][1]) / shot.img.height / .35);
  }
  const r = f ? { x:f[234][0], y:f[10][1], w:Math.max(8, f[454][0] - f[234][0]), h:Math.max(8, f[152][1] - f[10][1]) } : { x:0, y:0, w:shot.img.width, h:shot.img.height };
  const c = mk(96, 96), g = c.getContext('2d', { willReadFrequently:true }); g.drawImage(shot.img, r.x, r.y, r.w, r.h, 0, 0, 96, 96);
  const d = g.getImageData(0, 0, 96, 96).data, L = i => d[i * 4] * .3 + d[i * 4 + 1] * .6 + d[i * 4 + 2] * .1;
  let sum = 0; for (let y = 1; y < 95; y++) for (let x = 1; x < 95; x++) { const i = y * 96 + x; sum += Math.abs(4 * L(i) - L(i - 1) - L(i + 1) - L(i - 96) - L(i + 96)); }
  drop(c);
  return shot.score = (shot.faces.length ? 1 : 0) + open * 2 + size + Math.min(1, sum / (94 * 94) / 16);
}
function autoPick(fresh) {
  if (fresh) S.picks = [];
  if (S.picks.length > need()) S.picks.length = need();
  const order = S.shots.map((s, i) => i).filter(i => !S.picks.includes(i)).sort((a, b) => (S.shots[b].analyzed ? score(S.shots[b]) : 0) - (S.shots[a].analyzed ? score(S.shots[a]) : 0) || a - b);
  const add = order.slice(0, need() - S.picks.length); S.picks.push(...add);
  if (fresh) S.picks.sort((a, b) => a - b);
}
let touched = false, prevT = 0;
function paintPreview() {
  clearTimeout(prevT); prevT = setTimeout(() => {
    if (S.step !== 'pick') return;
    const P = plan(S.booth, S.layout), s = 900 / Math.max(P.W, P.H), v = $('#preview');
    fit2d(v, Math.round(P.W * s), Math.round(P.H * s)); const g = v.getContext('2d');
    drawFrame(g, P, s, S.color, S.pattern);
    P.cells.forEach(([x, y, w, h], i) => { const shot = S.shots[S.picks[i]]; if (!shot) { g.fillStyle = '#bdbab5'; g.fillRect(x * s, y * s, w * s, h * s); return; } const c = cutOf(shot, w * s, h * s, { cut:i }); g.drawImage(c, x * s, y * s); drop(c); });
    drawFooter(g, P, s, S.color, S.caption, S.date);
    sizeTo(v, $('#pickPrev'), 8);
  }, 30);
}
function sizeTo(cv, stage, pad) { const k = Math.min((stage.clientWidth - pad * 2) / cv.width, (stage.clientHeight - pad) / cv.height); if (k > 0) { cv.style.width = cv.width * k + 'px'; cv.style.height = cv.height * k + 'px'; } }
/* 고르는 컷도 액자 칸과 같은 비율로. 세로 띠는 액자를 왼쪽에, 컷은 오른쪽 두 줄 */
function pickShape() {
  const P = plan(S.booth, S.layout), a = P.cells[0][2] / P.cells[0][3];
  $('#pickBody').classList.toggle('strip', P.W / P.H < .6);
  $('#picker').style.setProperty('--cell', a);
  return a;
}
function paintPick(i) {
  const c = $('#grid').children[i]?.querySelector('canvas'), shot = S.shots[i]; if (!c || !shot) return;
  const a = pickShape(), W = 240, H = Math.round(W / a);
  if (!shot.analyzed) { const r = cutRect(shot, a); fit2d(c, W, H).getContext('2d').drawImage(shot.img, r.x, r.y, r.w, r.h, 0, 0, W, H); return; }
  const cut = cutOf(shot, W, H); fit2d(c, cut.width, cut.height).getContext('2d').drawImage(cut, 0, 0); drop(cut);
}
function markPick() {
  [...$('#grid').children].forEach((b, i) => { const k = S.picks.indexOf(i); b.setAttribute('aria-pressed', k >= 0); b.querySelector('b')?.remove(); if (k >= 0) el('b', { textContent:k + 1 }, b); });
  S.picks.forEach(i => matteUp(S.shots[i]).then(ok => ok && S.step === 'pick' && paintPreview()));
  $('#pickCount').textContent = `${S.picks.length}/${need()}`; $('#toEdit').disabled = S.picks.length < need();
  paintPreview();
}
async function openPick() {
  show('pick'); touched = false; const grid = $('#grid'); grid.innerHTML = '';
  S.shots.forEach((_, i) => { const b = el('button', { className:'pickc', type:'button' }, grid); b.setAttribute('aria-label', `${i + 1}번째 컷`); el('canvas', {}, b); b.onclick = () => { touched = true; const k = S.picks.indexOf(i); if (k >= 0) S.picks.splice(k, 1); else if (S.picks.length < need()) S.picks.push(i); else return toast(`${need()}컷까지예요. 빼고 싶은 컷을 먼저 눌러 주세요`, 2200); snd('play', 'touch'); markPick(); }; });
  if (S.picks.length !== need()) autoPick(true);
  const shots = S.shots, ok = () => S.shots === shots && S.step === 'pick';
  shots.forEach((_, i) => paintPick(i)); markPick();
  await boards();
  let fresh = false;
  for (let i = 0; i < shots.length; i++) {
    if (!ok()) return;
    if (!shots[i].analyzed) { fresh = true; await analyze(shots[i]); if (!ok()) return; }
    if (regroup()) shots.forEach((_, j) => paintPick(j)); else paintPick(i); await sleep(0);
  }
  if (fresh && !touched) autoPick(true);
  markPick();
}
$('#toEdit').onclick = () => openDeco();
$('#reshoot').onclick = () => { freeShots(S.shots); freeShots(uploads); uploads = []; openBooth(); };

/* ================= 5 꾸미기 ================= */
const curShot = () => S.shots[S.picks[S.cur]] || S.shots[S.picks[0]];
const picked = i => S.shots[S.picks[i % S.picks.length]];
const E = { view:null, outline:0, raf:0, hold:false };
let sheetS = .5, sheetBase = null, sheetRaf = 0;
function drawMarks(g, W, H) {
  for (const m of S.marks) {
    g.save(); g.strokeStyle = g.fillStyle = m.color; g.lineCap = g.lineJoin = 'round';
    if (m.pts) { g.lineWidth = m.width * W; g.beginPath(); m.pts.forEach(([x, y], i) => i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H)); if (m.pts.length === 1) g.lineTo(m.pts[0][0] * W + .1, m.pts[0][1] * H); g.stroke(); }
    else {
      const r = W * .055; g.translate(m.x * W, m.y * H); g.beginPath();
      if (m.kind === 'heart') { g.moveTo(0, r * .8); g.bezierCurveTo(-r * 1.6, -r * .2, -r * .7, -r * 1.3, 0, -r * .45); g.bezierCurveTo(r * .7, -r * 1.3, r * 1.6, -r * .2, 0, r * .8); g.fill(); }
      else if (m.kind === 'star') { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .45 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }
      else if (m.kind === 'flower') { for (let i = 0; i < 5; i++) { const a = i * Math.PI * .4; g.beginPath(); g.arc(Math.cos(a) * r * .55, Math.sin(a) * r * .55, r * .45, 0, 7); g.fill(); } g.fillStyle = '#f6d36b'; g.beginPath(); g.arc(0, 0, r * .36, 0, 7); g.fill(); }
      else if (m.kind === 'crown') { [[-1,.6],[-1,-.6],[-.45,0],[0,-.8],[.45,0],[1,-.6],[1,.6]].forEach(([x, y]) => g.lineTo(x * r, y * r)); g.fill(); }
      else { const d = new Date(), t = `${d.getMonth() + 1}월 ${d.getDate()}일`; g.font = `700 ${r}px CKSans,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = r * .16; g.strokeStyle = m.color === '#171411' ? '#fff' : '#171411'; g.strokeText(t, 0, 0); g.fillText(t, 0, 0); }
    }
    g.restore();
  }
}
function composeSheet(marks = true, size = 1500) {
  const P = plan(S.booth, S.layout); sheetS = Math.min(1, size / Math.max(P.W, P.H));
  const s = sheetS, c = mk(P.W * s, P.H * s), g = c.getContext('2d');
  drawFrame(g, P, s, S.color, S.pattern);
  P.cells.forEach(([x, y, w, h], i) => { const cut = cutOf(picked(i), w * s, h * s, { cut:i, ...(E.hold && S.step === 'deco' ? { original:true } : {}) }); g.drawImage(cut, x * s, y * s); drop(cut); });
  drawFooter(g, P, s, S.color, S.caption, S.date);
  if (marks) drawMarks(g, c.width, c.height);
  return c;
}
function viewMarks() { if (!sheetBase) return; const v = $('#sheet'), g = v.getContext('2d'); g.drawImage(sheetBase, 0, 0); drawMarks(g, v.width, v.height); }
function paintSheet() {
  cancelAnimationFrame(sheetRaf); sheetRaf = requestAnimationFrame(() => {
    if (S.step !== 'deco' || S.detail || !S.picks.length) return;
    drop(sheetBase); sheetBase = composeSheet(false, 1400); const v = $('#sheet'); fit2d(v, sheetBase.width, sheetBase.height); viewMarks();
    sizeTo(v, $('#stage'), 10);
  });
}
function repaint() { if (S.step !== 'deco') return; S.detail ? drawEdit() : paintSheet(); }
async function openDeco() {
  if (!S.shots.length) return;
  if (S.picks.length !== need()) autoPick();
  show('deco'); S.cur = 0; S.face = 0; S.detail = false; S.tab = null; E.hold = false; drop(sheetBase); sheetBase = null;
  $('#detail').hidden = true; $('#five').hidden = false; $('#sheet').hidden = false; $('#edit').hidden = true; $('#hold').hidden = true; resetZoomView();
  $('#sheet').getContext('2d').clearRect(0, 0, $('#sheet').width, $('#sheet').height);
  buildTabs(); buildTray(); msg('');
  const shots = S.shots, ok = () => S.shots === shots && S.step === 'deco';
  if (S.picks.some(i => !shots[i].analyzed)) msg('사진을 예쁘게 다듬는 중');
  await boards();
  for (const i of S.picks) { if (!ok()) return; await analyze(shots[i]); }
  if (!ok()) return;
  regroup(); msg(''); paintSheet();
  if (innerWidth > innerHeight && !S.tab) setTab('frame');   // 가로 화면은 옆 칸이 비지 않게
  for (const i of S.picks) if (ok() && await matteUp(shots[i]) && ok()) repaint();
}
$('#toPick').onclick = () => openPick();
$('#toDone').onclick = () => openDone();

/* ----- 사진 확대해 보기와 낙서 ----- */
const Z = { s:1, x:0, y:0 };
const stageCanvas = () => S.detail ? $('#edit') : $('#sheet');
function applyZoomView() {
  const c = stageCanvas(), mx = c.offsetWidth * (Z.s - 1) / 2, my = c.offsetHeight * (Z.s - 1) / 2;
  Z.x = Math.max(-mx, Math.min(mx, Z.x)); Z.y = Math.max(-my, Math.min(my, Z.y));
  c.style.transform = Z.s > 1 ? `translate(${Z.x}px,${Z.y}px) scale(${Z.s})` : '';
  $('#zoomOut').hidden = Z.s <= 1;
}
function resetZoomView() { Object.assign(Z, { s:1, x:0, y:0 }); $('#sheet').style.transform = $('#edit').style.transform = ''; $('#zoomOut').hidden = true; }
$('#zoomOut').onclick = resetZoomView;
{
  const st = $('#stage'), v = $('#sheet'), pts = new Map(); let cur = null, pinch = null, moved = 0, tapAt = 0;
  const pos = e => { const r = v.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const two = () => { const [a, b] = [...pts.values()]; return { d:Math.hypot(a[0] - b[0], a[1] - b[1]), x:(a[0] + b[0]) / 2, y:(a[1] + b[1]) / 2 }; };
  const centerOf = () => { const r = st.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  function zoomAt(s, x, y, from = Z) { const [cx, cy] = centerOf(), k = s / from.s; return { s, x:x - cx - (x - cx - from.x) * k, y:y - cy - (y - cy - from.y) * k }; }
  st.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]); st.setPointerCapture(e.pointerId); moved = 0;
    if (pts.size === 2) { if (cur) { S.marks.pop(); cur = null; viewMarks(); } pinch = { ...two(), z:{ ...Z } }; return; }
    if (S.tab === 'pen' && !S.detail && sheetBase && e.target === v) {
      const [x, y] = pos(e);
      if (tool === 'pen' || tool === 'bold') { cur = { color:penColor, width:tool === 'pen' ? .008 : .022, pts:[[x, y]] }; S.marks.push(cur); }
      else { S.marks.push({ kind:tool, color:penColor, x, y }); snd('play', 'touch'); }
      viewMarks();
    }
  });
  st.addEventListener('pointermove', e => {
    const old = pts.get(e.pointerId); if (!old) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(e.clientX - old[0]) + Math.abs(e.clientY - old[1]);
    if (pinch && pts.size === 2) { const t = two(), s = Math.max(1, Math.min(4, pinch.z.s * t.d / Math.max(20, pinch.d))), n = zoomAt(s, pinch.x, pinch.y, pinch.z); n.x += t.x - pinch.x; n.y += t.y - pinch.y; Object.assign(Z, n); applyZoomView(); }
    else if (cur) { cur.pts.push(pos(e)); viewMarks(); }
    else if (Z.s > 1 && pts.size === 1) { Z.x += e.clientX - old[0]; Z.y += e.clientY - old[1]; applyZoomView(); }
  });
  for (const ev of ['pointerup','pointercancel']) st.addEventListener(ev, e => {
    if (!pts.delete(e.pointerId)) return;
    const wasPinch = !!pinch; if (pts.size < 2) pinch = null;
    if (ev === 'pointerup' && !wasPinch && !cur && moved < 8 && S.tab !== 'pen') {
      const now = performance.now();
      if (now - tapAt < 320) { Z.s > 1 ? resetZoomView() : (Object.assign(Z, zoomAt(2.2, e.clientX, e.clientY)), applyZoomView()); tapAt = 0; }
      else { tapAt = now; if (S.detail) tapFace(e); }
    }
    cur = null;
  });
  st.addEventListener('wheel', e => { e.preventDefault(); const s = Math.max(1, Math.min(4, Z.s * (e.deltaY < 0 ? 1.15 : .87))); Object.assign(Z, zoomAt(s, e.clientX, e.clientY)); applyZoomView(); }, { passive:false });
}

/* ----- 자세히 보정: 부위별 · 얼굴별 · 컷별 ----- */
function msg(t) { const m = $('#mlmsg'); m.textContent = t; m.hidden = !t; }
ML.onStatus((what, state, pct) => { if (what === 'face' && state === 'loading' && S.step === 'deco' && !$('#mlmsg').hidden) msg(`얼굴 인식 준비 중 ${pct}%`); if (state === 'fail' && what === 'face') toast('얼굴 인식을 켜지 못했어요. 필터는 그대로 쓸 수 있어요.'); });
async function openDetail() {
  S.detail = true; S.tab = null; buildTabs(); buildTray();
  $('#detail').hidden = false; $('#five').hidden = true; $('#sheet').hidden = true; $('#edit').hidden = false; $('#hold').hidden = false; resetZoomView();
  S.cur = Math.min(S.cur, S.picks.length - 1);
  chipRow($('#parts'), PARTS.map(p => [p.id, p.name]), S.part, v => { S.part = v; buildSliders(); E.outline = performance.now() + 1100; drawEdit(); });
  buildShotSel(); loadCur();
}
function closeDetail(quiet) {
  S.detail = false; $('#detail').hidden = true; $('#five').hidden = false; $('#sheet').hidden = false; $('#edit').hidden = true; $('#hold').hidden = true; msg(''); resetZoomView();
  if (!quiet) { S.tab = 'beauty'; buildTabs(); buildTray(); paintSheet(); } else paintSheet();
}
$('#detailClose').onclick = () => closeDetail();
async function loadCur() {
  const shot = curShot();
  msg(shot.analyzed ? '' : '얼굴 찾는 중'); E.view = null; drawEdit(); buildSliders();
  if (!shot.analyzed) await analyze(shot);
  if (S.step !== 'deco' || !S.detail || shot !== curShot()) return;
  S.face = Math.min(S.face, Math.max(0, shot.faces.length - 1));
  msg(shot.faces.length ? (shot.faces.length > 1 ? '고칠 사람의 얼굴을 눌러 주세요' : '') : shot.faceError ? '얼굴 인식을 켜지 못했어요' : '이 컷에서는 얼굴을 못 찾았어요');
  buildSliders(); drawEdit(); buildShotSel();
}
function buildShotSel() {
  const box = $('#shotsel'); box.innerHTML = '';
  S.picks.forEach((si, i) => {
    const b = el('button', { type:'button' }, box); b.setAttribute('aria-label', `${i + 1}번 컷 보정`); b.setAttribute('aria-pressed', i === S.cur);
    b.appendChild(cutOf(S.shots[si], 96, 112, { flat:true }));
    b.onclick = () => { S.cur = i; S.face = 0; buildShotSel(); loadCur(); };
  });
}
const paramKeys = (part, key, side = S.side) => part === 'eyes' ? (side === 'both' ? ['R','L'] : [side]).map(s => `eyes.${key}.${s}`) : [`${part}.${key}`];
function buildSliders() {
  const part = PARTS.find(p => p.id === S.part), box = $('#sliders'), shot = curShot();
  const sides = $('#sideSel'); sides.hidden = S.part !== 'eyes';
  if (S.part === 'eyes') chipRow(sides, [['both','양쪽'],['R','왼쪽'],['L','오른쪽']], S.side, v => { S.side = v; buildSliders(); });
  box.innerHTML = '';
  const off = !shot || !shot.faces.length;
  for (const [key, label, lo, hi, min = -100] of part.sliders) {
    const d = el('div', { className:'sl' }, box), id = 'sl-' + key, val = off ? 0 : (shot.rt[S.face]?.[paramKeys(S.part, key)[0]] || 0);
    d.innerHTML = `<label for="${id}">${label}</label><input type="range" id="${id}" min="${min}" max="100" step="1" value="${val}" ${off ? 'disabled' : ''}><output>${val}</output>${lo ? `<div class="ends"><span>${lo}</span><span>${hi}</span></div>` : ''}`;
    const r = d.querySelector('input'); let fresh = true;
    r.oninput = () => { if (fresh) { snapshot(); fresh = false; } setValue(S.part, key, +r.value); d.querySelector('output').textContent = r.value; };
    r.onchange = () => { fresh = true; buildShotSel(); };
  }
  buildOwners();
}
function setValue(part, key, val) {
  const shot = curShot(); if (!shot || !shot.rt[S.face]) return false;
  for (const k of paramKeys(part, key)) shot.rt[S.face][k] = val;
  E.outline = performance.now() + 700; repaint(); return true;
}
function snapshot() { S.undo.push(JSON.stringify(S.shots.map(s => s.rt))); if (S.undo.length > 60) S.undo.shift(); }
/* 액자에 들어갈 컷(같은 자르기, 같은 배경·필름·보정) */
const cellOf = shot => cutRect(shot, cellAspect(S.booth, S.layout));
function fullCut(shot) {
  const key = [JSON.stringify(shot.rt), beautyKey(), opts.film, bgNow(), S.layout, E.hold, shot.faces.length, !!shot.mask?.matte, (shot.props || S.worn).join()].join('|');
  if (E.full?.shot !== shot || E.full.key !== key) {
    const r = cellOf(shot), k = Math.min(2, 1400 / Math.max(r.w, r.h)); drop(E.full?.img);
    E.full = { shot, key, r, img:cutOf(shot, r.w * k, r.h * k, { rect:r, original:E.hold, cut:S.cur }) };
  }
  return E.full;
}
function zoomRect(shot) {
  const a = $('#edit').width / $('#edit').height, f = shot.faces[S.face], R = S.booth.id === 'aerial' ? { x:0, y:0, w:shot.img.width, h:shot.img.height } : cellOf(shot);
  let w = R.w, h = w / a; if (h > R.h) { h = R.h; w = h * a; }
  let c = [R.x + R.w / 2, R.y + R.h / 2];
  if (f) {
    const fr = Retouch.frame(f), tall = { eyes:3.7, nose:3.7, mouth:3.7, mid:3.8, contour:4.4, skin:4.2 }[S.part] || 4;
    c = fr.from([0, .5]);
    const k = Math.min(1, fr.D * tall / h); w *= k; h *= k;
  }
  return { x:Math.max(R.x, Math.min(R.x + R.w - w, c[0] - w / 2)), y:Math.max(R.y, Math.min(R.y + R.h - h, c[1] - h / 2)), w, h };
}
function drawEdit() { if (E.raf) return; E.raf = requestAnimationFrame(() => { E.raf = 0; paintEdit(); }); }
function paintEdit() {
  const shot = curShot(); if (!shot || S.step !== 'deco' || !S.detail) return;
  const t0 = performance.now(), cv = $('#edit'), stage = $('#stage');
  const sw = stage.clientWidth - 12, sh = stage.clientHeight - 12;
  if (sw > 0 && sh > 0) {
    const a = Math.max(.66, Math.min(1.25, sw / sh)), w = a >= 1 ? 640 : Math.round(640 * a), h = Math.round(w / a);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; E.view = null; }
    const k = Math.min(sw / w, sh / h); cv.style.width = w * k + 'px'; cv.style.height = h * k + 'px';
  }
  const goal = zoomRect(shot), now = performance.now();
  let moving = false;
  if (!E.view || reduced()) E.view = goal;
  else { const v = E.view, n = {}; for (const p of ['x','y','w','h']) { n[p] = v[p] + (goal[p] - v[p]) * .55; if (Math.abs(goal[p] - n[p]) > 1) moving = true; else n[p] = goal[p]; } E.view = n; }
  const g = cv.getContext('2d');
  if (S.booth.id === 'aerial') { const out = cutOf(shot, cv.width, cv.height, { rect:E.view, flat:true, original:E.hold }); g.drawImage(out, 0, 0); drop(out); }
  else { const F = fullCut(shot), k = F.img.width / F.r.w; g.drawImage(F.img, (E.view.x - F.r.x) * k, (E.view.y - F.r.y) * k, E.view.w * k, E.view.h * k, 0, 0, cv.width, cv.height); }
  const s = cv.width / E.view.w, to = p => [(p[0] - E.view.x) * s, (p[1] - E.view.y) * s];
  if (shot.faces.length > 1) shot.faces.forEach((f, i) => {
    const [x, y] = to(f[10]); g.fillStyle = i === S.face ? '#fff' : 'rgba(0,0,0,.65)'; g.beginPath(); g.arc(x, y - 20, 17, 0, 7); g.fill();
    g.fillStyle = i === S.face ? '#111' : '#fff'; g.font = '700 17px CKSans,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x, y - 19);
  });
  const left = E.outline - now, f = shot.faces[S.face];
  if (left > 0 && f && !E.hold) {
    const lines = { eyes:[EYE_R, EYE_L].filter((_, i) => S.side === 'both' || (S.side === 'R') === (i === 0)), nose:[[168,6,197,195,5,4],[129,98,97,2,326,327,358]], mouth:[LIPS], mid:[[50,101,36,203,98,2,327,423,266,330,280],[37,0,267]], contour:[[234,93,132,58,172,136,150,149,176,148,152,377,400,378,379,365,397,288,361,323,454]], skin:[] }[S.part] || [];
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.shadowColor = '#000'; g.shadowBlur = 4; g.globalAlpha = Math.min(1, left / 400);
    for (const ids of lines) {
      g.beginPath(); ids.forEach((i, n) => { const p = to(Retouch.moved(f, shot.rt[S.face], f[i])); n ? g.lineTo(...p) : g.moveTo(...p); });
      if (ids === EYE_R || ids === EYE_L || ids === LIPS) g.closePath(); g.stroke();
    }
    g.globalAlpha = 1; g.shadowBlur = 0;
  }
  S.renderMs = performance.now() - t0;
  if (moving || left > 0) drawEdit();
}
function tapFace(e) {
  const shot = curShot(), r = $('#edit').getBoundingClientRect(); if (!shot || shot.faces.length < 2 || !E.view) return;
  const x = E.view.x + (e.clientX - r.left) / r.width * E.view.w, y = E.view.y + (e.clientY - r.top) / r.height * E.view.h;
  const d = shot.faces.map(f => Math.hypot(f[4][0] - x, f[4][1] - y));
  S.face = d.indexOf(Math.min(...d)); E.outline = performance.now() + 900; msg(`${S.face + 1}번 얼굴을 고치는 중`); buildSliders(); drawEdit();
}
{
  const h = $('#hold'), set = on => { E.hold = on; drawEdit(); };
  h.addEventListener('pointerdown', e => { h.setPointerCapture(e.pointerId); set(true); });
  for (const ev of ['pointerup','pointercancel','lostpointercapture','blur','keyup']) h.addEventListener(ev, () => set(false));
  h.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') set(true); });
}
$('#undo').onclick = () => { const s = S.undo.pop(); if (!s) return toast('되돌릴 것이 없어요'); JSON.parse(s).forEach((rt, i) => S.shots[i].rt = rt); buildSliders(); buildShotSel(); drawEdit(); };
$('#resetPart').onclick = () => { const p = curShot().rt[S.face]; if (!p) return; snapshot(); Object.keys(p).filter(k => k.startsWith(S.part + '.')).forEach(k => delete p[k]); buildSliders(); buildShotSel(); drawEdit(); };
$('#resetAll').onclick = () => { snapshot(); S.shots.forEach(s => s.rt = s.faces.map(() => ({}))); buildSliders(); buildShotSel(); drawEdit(); };
$('#applyAll').onclick = async () => {
  const cur = curShot(), p = cur.rt[S.face]; if (!p) return;
  $('#applyAll').disabled = true;
  for (const i of S.picks) await analyze(S.shots[i]);
  snapshot();
  let miss = 0;
  for (const i of S.picks) { const s = S.shots[i], j = s === cur ? S.face : matchFaces(cur, s)[S.face]; if (j >= 0 && s.rt[j]) s.rt[j] = { ...p }; else miss++; }
  $('#applyAll').disabled = false; buildShotSel(); drawEdit();
  toast(miss ? `${miss}컷에서는 같은 사람을 찾지 못해 건너뛰었어요` : '고른 컷 모두에 적용했어요');
};
/* 여럿일 때: 굿즈를 누가 쓸지 */
function buildOwners() {
  const box = $('#owners'); box.innerHTML = '';
  const shot = S.shots.length && curShot();
  if (!shot || shot.faces.length < 2) { box.hidden = true; return; }
  const own = ownersOf(shot), ids = Object.keys(own); box.hidden = !ids.length;
  ids.forEach(id => {
    const b = el('button', { className:'chip', textContent:`${PROPS[id].name}: ${own[id] + 1}번`, type:'button' }, box);
    b.onclick = () => {
      const cur = curShot(), to = (ownersOf(cur)[id] + 1) % cur.faces.length;
      for (const i of S.picks) { const s = S.shots[i]; if (!s.analyzed || !s.faces.length) continue; const j = s === cur ? to : matchFaces(cur, s)[to]; if (j >= 0) s.owner = { ...ownersOf(s), ...s.owner, [id]:j }; }
      buildOwners(); drawEdit();
    };
  });
}

/* ================= 6 완성 ================= */
let doneJob = 0, motionTimer = 0, final = null, stopPrint = null;
function stopMotion() { clearInterval(motionTimer); motionTimer = 0; const r = $('#reel'); if (!r.hidden) { r.hidden = true; drop(r); if (final) $('#result').hidden = false; } $('#motion').textContent = '움직이는 네컷'; }
function jpegURL(canvas) {
  const u = canvas.toDataURL('image/jpeg', .95), head = atob(u.slice(23, 23 + 32));
  if (head.charCodeAt(2) !== 0xFF || head.charCodeAt(3) !== 0xE0) return u;
  const a = head.split(''); a[13] = '\x01'; a[14] = a[16] = String.fromCharCode(600 >> 8); a[15] = a[17] = String.fromCharCode(600 & 255);
  return u.slice(0, 23) + btoa(a.join('')) + u.slice(23 + 32);
}
function toFile(url, name) { const s = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new File([a], name, { type:'image/jpeg' }); }
const fileName = tail => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `찰칵부스_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}_${tail}.jpg`; };
const doneButtons = off => $('#save').disabled = $('#save46').disabled = $('#saveCuts').disabled = $('#motion').disabled = off;
async function openDone() {
  if (!S.shots.length) return;
  if (S.picks.length !== need()) autoPick();
  downloads(); E.hold = false;
  show('done'); const job = ++doneJob, shots = S.shots, ok = () => job === doneJob && S.step === 'done';
  const img = $('#result'); img.hidden = true; img.removeAttribute('src'); final = null;
  $('#saveMsg').textContent = '사진을 인화하는 중'; doneButtons(true);
  $('#save46').textContent = S.layout === 'v4' ? '두 장 인화본(4×6)' : '4×6 인화용';
  $('#motion').hidden = !S.picks.some(i => shots[i].motion.length);
  for (const i of S.picks) { await analyze(shots[i]); await matteUp(shots[i]); if (!ok()) return; }
  await boards();
  await Promise.race([typeof frameFonts === 'function' ? Promise.resolve(frameFonts(S.caption)).catch(() => {}) : document.fonts.ready, sleep(3000)]);
  if (!ok()) return;
  drop(sheetBase); sheetBase = composeSheet(true, 3600);
  const url = jpegURL(sheetBase), name = fileName('네컷');
  final = { url, name, file:toFile(url, name) };
  img.src = url; try { await img.decode(); } catch {}
  if (!ok()) return;
  img.hidden = false; img.classList.remove('out'); void img.offsetWidth; img.classList.add('out');
  stopPrint = snd('play', 'printer');
  await sleep(reduced() ? 0 : 2800); stopPrint?.();
  if (!ok()) return;
  snd('play', 'drop'); $('#saveMsg').textContent = '다 나왔어요'; doneButtons(false);
}
$('#backDeco').onclick = () => openDeco();
$('#again').onclick = () => { freeShots(S.shots); freeShots(uploads); uploads = []; S.marks = []; S.caption = ''; openBooth(); };
$('#home').onclick = toShop;
async function playMotion() {
  if (motionTimer) return stopMotion();
  const job = doneJob, P = plan(S.booth, S.layout), s = sheetS, view = $('#reel'), small = Math.min(1, 900 / Math.max(sheetBase.width, sheetBase.height)), reels = [];
  const btn = $('#motion'); btn.disabled = true; btn.textContent = '만드는 중';
  for (let i = 0; i < P.cells.length; i++) {
    const shot = picked(i), [, , w, h] = P.cells[i], reel = [], W = w * s * small, H = h * s * small;
    for (const fr of shot.motion) {
      const k = fr.img.width / shot.img.width, faces = shot.faces.map(f => f.map(p => [p[0] * k, p[1] * k]));
      let mask = null; if (needMatte() && shot.mask) { try { mask = await ML.segment(fr.img); } catch {} }
      const pic = Retouch.apply(fr.img, faces, shot.rt);
      reel.push(compose({ img:pic, mask, faces }, cutRect({ img:fr.img, faces, view:shot.view }, W / H), W, H, { seed:shot.seed, props:shot.props, owner:ownersOf(shot), cut:i }));
      if (pic !== fr.img) drop(pic);
      await sleep(0); if (job !== doneJob) { btn.disabled = false; return; }
    }
    reels.push(reel);
  }
  view.width = sheetBase.width * small; view.height = sheetBase.height * small;
  const g = view.getContext('2d'); g.drawImage(sheetBase, 0, 0, view.width, view.height);
  const img = $('#result'); view.style.width = img.offsetWidth + 'px'; view.style.height = img.offsetHeight + 'px';
  img.classList.remove('out'); img.hidden = true; view.hidden = false; btn.disabled = false; btn.textContent = '멈추기'; let t = 0;
  motionTimer = setInterval(() => { drawFrame(g, P, s * small, S.color, S.pattern); P.cells.forEach(([x, y, w, h], i) => { const r = reels[i], X = x * s * small, Y = y * s * small, W = w * s * small, H = h * s * small; if (r.length) g.drawImage(r[t % r.length], X, Y, W, H); else g.drawImage(sheetBase, x * s, y * s, w * s, h * s, X, Y, W, H); }); drawFooter(g, P, s * small, S.color, S.caption, S.date); drawMarks(g, view.width, view.height); t++; }, 110);
}
$('#motion').onclick = playMotion;

/* ----- 저장: ① claude downloads ② Web Share ③ <a download> ④ 화면에 띄워 꾹 누르기 ----- */
let dlState = 'idle', dlApi = null, dlPromise = null;
function downloads() {
  if (dlPromise) return dlPromise;
  if (!window.claude?.use) { dlState = 'none'; return dlPromise = Promise.resolve(null); }
  dlState = 'wait';
  return dlPromise = new Promise(r => r(window.claude.use('downloads'))).then(v => v || null, () => null).then(v => { dlApi = v; dlState = v ? 'ready' : 'none'; return v; });
}
let waited = false;
const holdText = () => coarse() ? "사진을 꾹 눌러 '사진 앱에 저장'을 누르세요" : "사진을 오른쪽 클릭해 '이미지를 다른 이름으로 저장'을 누르세요";
function say(text, how) { $('#saveMsg').textContent = text; S.save = { msg:text, how }; }
function hand(items, text) {
  const box = $('#handImgs'); box.innerHTML = ''; box.classList.toggle('many', items.length > 1);
  items.forEach(f => el('img', { src:f.url, alt:f.name }, box));
  $('#handMsg').textContent = text; $('#hand').hidden = false;
  say(holdText(), 'hold');
}
$('#handClose').onclick = () => { $('#hand').hidden = true; };
const canShare = files => { try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files })); } catch { return false; } };
async function saveItems(items) {
  stopMotion(); downloads();
  if (dlState === 'wait' && !waited) { say('저장 방법을 확인하고 있어요', 'wait'); await Promise.race([dlPromise, sleep(1500)]); if (dlState === 'wait') waited = true; }
  if (dlApi) {
    say('저장 창이 뜨면 확인해 주세요', 'downloads');
    const slow = setTimeout(() => hand(items, '저장 창의 답이 없어요. ' + holdText()), 20000);
    try {
      for (const f of items) await dlApi.save({ filename:f.name, data:f.file });
      clearTimeout(slow); $('#hand').hidden = true; return say(items.length > 1 ? `${items.length}장을 저장했어요` : '저장했어요', 'saved');
    } catch { clearTimeout(slow); return hand(items, '저장되지 않았어요. ' + holdText()); }
  }
  const files = items.map(f => f.file);
  if (canShare(files)) {
    say("공유 창에서 '이미지 저장'을 눌러 주세요", 'share');
    try { await navigator.share({ files }); return say("'이미지 저장'을 골랐다면 사진 앱에 있어요", 'shared'); }
    catch (e) { if (e?.name === 'AbortError') return say('저장을 취소했어요. ' + (coarse() ? '사진을 꾹 눌러 저장해도 돼요' : '사진을 오른쪽 클릭해 저장해도 돼요'), 'cancel'); return hand(items, '여기서는 공유 창이 안 열려요. ' + holdText()); }
  }
  let top = false; try { top = window.self === window.top; } catch {}
  if (top && !window.claude?.use && 'download' in HTMLAnchorElement.prototype) {
    for (const f of items) { const u = URL.createObjectURL(f.file), a = el('a', { href:u, download:f.name }, document.body); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); await sleep(350); }
    return say('내려받았어요. 다운로드 폴더를 확인하세요', 'anchor');
  }
  hand(items, holdText());
}
let savingNow = false;
async function saving(job) { if (!final || savingNow) return; savingNow = true; try { await job(); } catch (e) { console.warn(e); hand([final], holdText()); } finally { savingNow = false; } }
$('#save').onclick = () => saving(() => saveItems([final]));
function item(canvas, tail) { const url = jpegURL(canvas), name = fileName(tail); return { url, name, file:toFile(url, name) }; }
$('#save46').onclick = () => saving(async () => {
  let c = sheetBase;
  if (S.layout === 'v4' && typeof stripSheet === 'function') c = stripSheet(sheetBase);
  const it = item(c, '4x6'); if (c !== sheetBase) drop(c); await saveItems([it]);
});
$('#saveCuts').onclick = () => saving(async () => {
  const P = plan(S.booth, S.layout), s = sheetS;
  await saveItems(P.cells.slice(0, S.layout === 'v4x2' ? 4 : P.cells.length).map((r, i) => { const [x, y, w, h] = r.map(v => Math.round(v * s)), c = mk(w, h); c.getContext('2d').drawImage(sheetBase, x, y, w, h, 0, 0, w, h); const it = item(c, `컷${i + 1}`); drop(c); return it; }));
});

/* ----- 앱 안 브라우저 안내, 아이폰 확대 막기 ----- */
const UA = navigator.userAgent, INAPP = /KAKAOTALK|Instagram|FBAN|FBAV|FB_IAB|Line\/|NAVER\(inapp|DaumApps|everytimeApp/i.test(UA);
let inappClosed = false;
function inappShow() { $('#inapp').hidden = !(INAPP && !inappClosed && S.step === 'shop'); $('#inappText').textContent = /iPhone|iPad|iPod/.test(UA) ? '사파리로 열면 카메라와 저장이 더 잘 돼요' : '크롬으로 열면 카메라와 저장이 더 잘 돼요'; }
$('#inappClose').onclick = () => { inappClosed = true; inappShow(); };
for (const ev of ['gesturestart','dblclick']) document.addEventListener(ev, e => e.preventDefault(), { passive:false });

let rz = 0;
addEventListener('resize', () => {
  cancelAnimationFrame(rz); rz = requestAnimationFrame(() => {
    if (S.step === 'shop') buildShop();
    if (S.step === 'shoot') { geo = null; live.box = null; measure(); }
    if (S.step === 'pick') paintPreview();
    if (S.step === 'deco') { resetZoomView(); E.view = null; repaint(); }
  });
});
addEventListener('pagehide', stopCamera);
addEventListener('framefonts', () => { if (S.step === 'deco') repaint(); if (S.step === 'shoot' && !S.running) paintMini(); });

/* ----- 시험용 ----- */
window.__booth = {
  async loadShots(urls, boothId, bg) {
    if (boothId) pickBooth(boothId); else { freeShots(S.shots); freeShots(uploads); uploads = []; }
    if (bg !== undefined) setBg(bg);
    show('shoot'); S.shots = []; await addFiles(urls); useUploads();
  },
  async goto(step) {
    if (step === 'shop' || step === 'home') return toShop();
    if (step === 'shoot') return openBooth();
    if (step === 'pick') return openPick();
    return step === 'done' ? openDone() : openDeco();
  },
  enter(id) { pickBooth(id); return openBooth(); },
  set(o = {}) {
    if (o.bg !== undefined) setBg(o.bg);
    if (o.film) opts.film = o.film;
    if (o.design) S.pattern = o.design;
    if (o.layout) setLayout(o.layout);
    if (o.props) { S.worn = o.props.slice(0, 3); S.shots.forEach(s => s.props = S.worn.slice()); }
    if (o.beauty) Object.assign(opts.beauty, o.beauty);
    if (S.tab) buildTray();
    changed('frame'); return this.state();
  },
  setRetouch(part, key, val) { snapshot(); return setValue(part, key, val); },
  press, start, tab:id => setTab(id), detail:openDetail,
  state:() => ({ step:S.step, booth:S.key, running:S.running, shots:S.shots.length, picks:[...S.picks], faces:S.shots.map(s => s.analyzed ? s.faces.length : null), liveFaces:live.faces.length, cut:live.cut, ml:{ ...ML.status }, renderMs:S.renderMs, webgl:GLX.ok, camera:!!S.stream, worn:[...S.worn], bg:bgNow(), film:opts.film, design:S.pattern, layout:S.layout, zoom:S.zoom, beauty:{ ...opts.beauty }, save:S.save, sheet:sheetBase && [sheetBase.width, sheetBase.height] })
};

/* ----- 시작 ----- */
show('shop'); buildShop(); boards();
document.fonts?.ready.then(() => S.step === 'shop' && buildShop());
if (!GLX.ok) toast('이 기기에서는 필터와 보정을 쓸 수 없어요(WebGL이 꺼져 있어요).', 8000);
setTimeout(downloads, 0);
