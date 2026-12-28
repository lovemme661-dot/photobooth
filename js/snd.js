const Snd = (()=>{
  const NAMES = ['shutter','strobe','tick','tick_last','curtain','card','touch','remote','printer','drop','room'];
  const BASE = 'snd/';
  const buf = {}, fallback = new Set(), live = new Set();
  let ctx = null, master = null, muted = false, loading = null, voice = null;

  /* ---- 파일을 못 읽을 때 쓰는 간단 합성 ---- */
  // 층: [종류, 시작s, 길이s, 주파수Hz, 감쇠s, 크기]  종류 n=대역잡음, s=사인
  const R = {
    shutter:  [['n',0,.012,1200,.003,.8],['s',0,.06,260,.014,.5],['n',.075,.016,3800,.003,.9],['s',.15,.08,160,.018,.35]],
    strobe:   [['n',0,.15,500,.03,.35]],
    tick:     [['s',0,.16,880,.06,.25]],
    tick_last:[['s',0,.32,1760,.13,.3]],
    curtain:  [['n',0,.7,2000,.4,.3]],
    card:     [['s',0,.11,1318,.09,.3],['s',.13,.24,1760,.12,.33]],
    touch:    [['s',0,.05,520,.009,.22]],
    remote:   [['n',0,.008,3500,.0012,.3],['n',.062,.008,3500,.0012,.2]],
    printer:  [['s',0,6,118,60,.15]].concat(Array.from({length:60},(_,i)=>['n',.2+i/11,.02,2000,.005,.2])),
    drop:     [['n',.16,.06,1800,.01,.35],['n',.235,.05,1800,.008,.15]],
    room:     [['n',0,8.2,250,1e9,.02]]
  };
  function synth(name){
    const sr = ctx.sampleRate, layers = R[name];
    const len = Math.max(...layers.map(l=>l[1]+l[2]));
    const b = ctx.createBuffer(1, Math.ceil(len*sr), sr), d = b.getChannelData(0);
    for(const [kind,at,dur,f,tau,g] of layers){
      const i0 = Math.floor(at*sr), m = Math.floor(dur*sr);
      // 잡음은 2차 대역통과(Q=1)
      const w = 2*Math.PI*f/sr, al = Math.sin(w)/2, a0 = 1+al, a1 = -2*Math.cos(w)/a0, a2 = (1-al)/a0, b0 = al/a0;
      let x1=0, x2=0, y1=0, y2=0;
      for(let i=0;i<m && i0+i<d.length;i++){
        const t = i/sr, e = Math.min(1,t/.001) * Math.exp(-t/tau) * Math.min(1,(m-i)/(sr*.005));
        let v;
        if(kind==='s') v = Math.sin(2*Math.PI*f*t);
        else{
          const x = Math.random()*2-1, y = b0*(x-x2) - a1*y1 - a2*y2;
          x2=x1; x1=x; y2=y1; y1=y; v = y*2;
        }
        d[i0+i] += v*e*g;
      }
    }
    return b;
  }
  function get(name){
    if(!buf[name] && R[name] && ctx){ buf[name] = synth(name); fallback.add(name); }
    return buf[name];
  }

  const decode = ab => new Promise((ok,no)=>{ const p = ctx.decodeAudioData(ab, ok, no); if(p) p.catch(no); });
  function load(){
    return loading || (loading = Promise.all(NAMES.map(async name=>{
      try{
        const r = await fetch(BASE+name+'.mp3');
        if(!r.ok) throw new Error(r.status);
        buf[name] = await decode(await r.arrayBuffer());
        fallback.delete(name);
      }catch(e){ get(name); }
    })));
  }

  function pickVoice(){
    try{
      const ko = speechSynthesis.getVoices().filter(v=>/^ko([-_]|$)/i.test(v.lang));
      voice = ko.find(v=>v.localService) || ko[0] || null;
    }catch(e){ voice = null; }
    return voice;
  }
  if(window.speechSynthesis){
    pickVoice();
    try{ speechSynthesis.addEventListener('voiceschanged', pickVoice); }catch(e){}
  }

  function resume(){
    // suspended, 그리고 iOS 의 interrupted 상태까지
    if(ctx && ctx.state!=='running' && ctx.state!=='closed') ctx.resume().catch(()=>{});
  }

  /* 첫 탭(사용자 동작) 안에서 호출. 반환 Promise 는 로드가 끝나면 풀린다 */
  function unlock(){
    if(!ctx){
      const AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return Promise.resolve(false);
      try{ if(navigator.audioSession) navigator.audioSession.type = 'playback'; }catch(e){}
      ctx = new AC({latencyHint:'interactive'});
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
      if(window.speechSynthesis){
        try{ const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }catch(e){}
      }
    }
    resume();
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1,1,ctx.sampleRate);
    s.connect(ctx.destination); s.start(0);
    return load().then(()=>true);
  }

  function start(name, {gain=1, delay=0, loop=false}={}, when){
    const b = get(name);
    if(!b) return ()=>{};
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b;
    if(loop){
      src.loop = true;
      // room.mp3 는 앞뒤 0.1초를 감싸 두었다
      if(name==='room' && !fallback.has(name)){ src.loopStart = .1; src.loopEnd = 8.1; }
    }
    g.gain.value = gain;
    src.connect(g); g.connect(master);
    const at = (when ?? ctx.currentTime) + Math.max(0,delay);
    src.start(at);
    live.add(src);
    src.onended = ()=>{ live.delete(src); g.disconnect(); };
    return ()=>{
      const now = ctx.currentTime;
      try{
        if(now >= at){ g.gain.setTargetAtTime(0, now, .015); src.stop(now+.08); }
        else src.stop();
      }catch(e){}
    };
  }
  function play(name, opt){
    if(!ctx) return ()=>{};
    resume();
    return start(name, opt);
  }

  /* 셔터와 스트로브를 같은 시각에 */
  function shoot(){
    if(!muted){ try{ if(/Android/i.test(navigator.userAgent)) navigator.vibrate(30); }catch(e){} }
    if(!ctx) return ()=>{};
    resume();
    const when = ctx.currentTime;
    const a = start('shutter', {gain:1}, when), b = start('strobe', {gain:.4}, when);
    return ()=>{ a(); b(); };
  }

  function say(text){
    if(muted || !window.speechSynthesis || !(voice || pickVoice())) return false;
    try{
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.voice = voice; u.lang = 'ko-KR'; u.rate = 1.05;
      speechSynthesis.speak(u);
      return true;
    }catch(e){ return false; }
  }

  function count(n){
    const word = {3:'셋', 2:'둘', 1:'하나'}[n];
    play(n===1 ? 'tick_last' : 'tick', {gain: 1});
    return word ? say(word) : false;
  }

  function mute(b=true){
    muted = !!b;
    if(master) master.gain.setValueAtTime(muted?0:1, ctx.currentTime);
    if(muted && window.speechSynthesis) speechSynthesis.cancel();
    return muted;
  }

  function state(){
    return { unlocked: !!ctx, context: ctx ? ctx.state : 'none', muted,
             loaded: Object.keys(buf).filter(k=>!fallback.has(k)), fallback: [...fallback],
             voice: voice ? voice.name : null, playing: live.size };
  }

  document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) resume(); });

  return { unlock, play, shoot, say, count, mute, state,
           get context(){ return ctx; }, get output(){ return master; }, buffer: name=>buf[name] };
})();
