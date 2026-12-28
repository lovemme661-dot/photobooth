/* ---------- 여러 명 함께 찍기 ---------- */
const faceMeta = (f, W, H) => ({ x:(f[234][0] + f[454][0]) / 2 / W, y:(f[10][1] + f[152][1]) / 2 / H, s:Math.hypot(f[454][0] - f[234][0], f[454][1] - f[234][1]) / W });
/* 컷이 달라도 같은 사람: 왼쪽부터의 위치와 얼굴 크기가 가까운 것끼리 하나씩 짝짓는다 */
function matchFaces(from, to) {
  const a = from.faces.map(f => faceMeta(f, from.img.width, from.img.height)), b = to.faces.map(f => faceMeta(f, to.img.width, to.img.height));
  const rank = (list, i) => list.filter(q => q.x < list[i].x).length;
  const pairs = [];
  a.forEach((p, i) => b.forEach((q, j) => pairs.push([Math.abs(p.x - q.x) + Math.abs(p.y - q.y) * .5 + Math.abs(Math.log(p.s / q.s)) * .2 + (a.length === b.length ? Math.abs(rank(a, i) - rank(b, j)) * .25 : 0), i, j])));
  const map = a.map(() => -1), used = new Set();
  for (const [cost, i, j] of pairs.sort((x, y) => x[0] - y[0])) if (map[i] < 0 && !used.has(j) && (cost < .45 || a.length === b.length)) { map[i] = j; used.add(j); }
  return map;
}
/* 소품 → 사람 번호. 따로 옮기지 않으면 소품마다 한 사람씩 */
function ownersOf(shot) {
  const n = shot.faces.length, out = {};
  if (!n) return out;
  const ids = (shot.props || S.worn).filter(id => PROPS[id] && PROPS[id].kind !== 'hand');
  ids.forEach((id, i) => {
    let k = shot.owner?.[id];
    const at = shot.ownerPos?.[id];
    if (k == null && at) { const d = shot.faces.map(f => { const m = faceMeta(f, shot.img.width, shot.img.height); return Math.hypot(m.x - at[0], m.y - at[1]); }); k = d.indexOf(Math.min(...d)); }
    out[id] = k != null && k < n ? k : i % n;
  });
  return out;
}
/* 실시간: 얼굴 순서가 바뀌어도 같은 자리를 지킨다 (가까운 얼굴끼리, 0.7초까지는 놓쳐도 유지) */
function trackFaces(tracks, found, now) {
  const nose = f => f[4], pairs = [];
  tracks.forEach((t, i) => found.forEach((f, j) => pairs.push([Math.hypot(nose(t.face)[0] - nose(f)[0], nose(t.face)[1] - nose(f)[1]), i, j])));
  const hit = new Map(), used = new Set();
  for (const [d, i, j] of pairs.sort((a, b) => a[0] - b[0])) if (!hit.has(i) && !used.has(j) && d < .22) { hit.set(i, j); used.add(j); }
  const next = [];
  tracks.forEach((t, i) => { if (hit.has(i)) next.push({ face:found[hit.get(i)], seen:now }); else if (now - t.seen < 700) next.push(t); });
  found.filter((_, j) => !used.has(j)).sort((a, b) => a[4][0] - b[4][0]).forEach(face => next.push({ face, seen:now }));
  return next.slice(0, 4);
}
/* 촬영 순간 소품이 있던 사람의 자리를 적어 둔다 */
function ownerSpots(faces, ids) {
  const out = {}; if (faces.length < 2) return out;
  ids.filter(id => PROPS[id] && PROPS[id].kind !== 'hand').forEach((id, i) => { const f = faces[i % faces.length]; out[id] = [(f[234][0] + f[454][0]) / 2, (f[10][1] + f[152][1]) / 2]; });
  return out;
}
/* ----- 여럿이면 가로 칸 -----
   3명 이상이거나 모두를 담을 폭이 세로 칸보다 넓으면 2x2 → 2x2 가로, 큰1+작은3 → 가로판 */
const WIDE_OF = { g22:'h4', b13:'b13w' };
function crowded(shot) {
  const n = shot.faces.length; if (n < 2) return false; if (n > 2) return true;
  const xs = shot.faces.flatMap(f => [f[234][0], f[454][0]]), fw = Math.max(...shot.faces.map(f => Math.abs(f[454][0] - f[234][0])));
  const narrow = Math.min(...plan(S.booth, S.layout).cells.map(c => c[2] / c[3]));
  return Math.max(...xs) - Math.min(...xs) + fw * .7 > Math.min(shot.img.width, shot.img.height * narrow);
}
const usedShots = () => S.picks.length ? S.picks.map(i => S.shots[i]) : S.shots;
function regroup() {
  if (S.layoutPicked || !WIDE_OF[S.layout] || !LAYOUTS.concat([['b13w']]).some(l => l[0] === WIDE_OF[S.layout]) || !usedShots().some(s => s.analyzed && crowded(s))) return false;
  S.layout = WIDE_OF[S.layout]; toast('여럿이 찍어서 가로 칸 프레임으로 골랐어요', 2500); return true;
}
/* ----- 고전 영화 자막: 컷마다 이어지는 무성영화 문장 ----- */
const SUB_SETS = [
  ['그날, 우리는 몹시 즐거웠다','“잠깐, 아직 찍지 마시오!”','그리하여 모두 웃고 말았다','다음 편에 계속'],
  ['수상한 상자가 도착하였다','“열어 보아도 되겠소?”','안에는 웃음이 가득하였다','상자는 다시 닫히지 않았다'],
  ['약속 시각은 벌써 지났다','“어찌 이리 늦으셨소!”','“거울이 놓아주지 않았소”','하여 사진으로 화해하였다'],
  ['밤 기차가 곧 떠나려 한다','“부디 나를 잊지 마시오”','“표를 두고 내렸소이다”','기차도 우리도 떠나지 못했다'],
  ['우리에게 비밀이 하나 있었다','“절대 말해서는 안 되오”','“벌써 다 말해 버렸소”','비밀은 추억이 되었다'],
];
/* opts.subtitle 이 null 이면 묶음에서, 글자가 있으면 네 컷 모두 직접 쓴 글 */
const subSet = () => SUB_SETS[(opts.subSet || 0) % SUB_SETS.length];
const subtitleFor = i => opts.subtitle ?? subSet()[i % 4];
function subtitleControls(box) {
  const wrap = el('div', { className:'subpick' }, box); wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center;padding:0 10px';
  const show = el('p', {}, wrap); show.style.cssText = 'flex-basis:100%;margin:0;font-size:13px;line-height:1.5;text-align:center;opacity:.85';
  const paint = () => { show.textContent = opts.subtitle != null ? `네 컷 모두: ${opts.subtitle}` : brief ? `${subSet()[0]} …` : subSet().join(' / '); };
  const next = el('button', { className:'chip subnext', textContent:'자막 바꾸기', type:'button' }, wrap);
  const input = el('input', { type:'text', className:'subinput', maxLength:30, placeholder:'직접 입력 (비우면 이어지는 자막)', value:opts.subtitle || '' }, wrap);
  input.setAttribute('aria-label', '자막 직접 입력'); input.style.cssText = 'flex:1;min-width:140px;width:auto;margin:0';
  /* 자리가 좁아 지금 묶음의 첫 문장만 */
  const brief = true;
  const changed = () => { paint(); if (S.step === 'deco') paintSheet(); };
  next.onclick = () => { opts.subSet = ((opts.subSet || 0) + 1) % SUB_SETS.length; opts.subtitle = null; input.value = ''; changed(); };
  input.oninput = () => { opts.subtitle = input.value.trim() || null; changed(); };
  paint();
}

