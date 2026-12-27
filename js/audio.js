/* 星舰对决 - WebAudio 音频引擎：合成音效 + 动态分层音乐 */
(function () {
  const A = {
    ctx: null, master: null, musicBus: null, sfxBus: null, echo: null,
    vols: { music: 0.6, sfx: 0.8 }, muted: false,
    mode: "off", _step: 0, _nextT: 0, _timer: null, _last: {},
    noiseBuf: null
  };
  SSB.Audio = A;

  A.init = function () {
    if (A.ctx) { if (A.ctx.state === "suspended") A.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = A.ctx = new C();
    A.master = ctx.createGain(); A.master.gain.value = A.muted ? 0 : 1; A.master.connect(ctx.destination);
    A.musicBus = ctx.createGain(); A.musicBus.gain.value = A.vols.music * 0.85; A.musicBus.connect(A.master);
    A.sfxBus = ctx.createGain(); A.sfxBus.gain.value = A.vols.sfx; A.sfxBus.connect(A.master);
    // 琶音回声
    A.echo = ctx.createDelay(1); A.echo.delayTime.value = 0.27;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const wet = ctx.createGain(); wet.gain.value = 0.4;
    A.echo.connect(fb); fb.connect(A.echo); A.echo.connect(wet); wet.connect(A.musicBus);
    // 白噪声缓冲
    const len = ctx.sampleRate;
    A.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = A.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    A._nextT = ctx.currentTime + 0.1;
    A._timer = setInterval(schedule, 25);
  };

  A.setVol = function (k, v) {
    A.vols[k] = v;
    if (!A.ctx) return;
    if (k === "music") A.musicBus.gain.value = v * 0.85;
    else A.sfxBus.gain.value = v;
  };
  A.toggleMute = function () {
    A.muted = !A.muted;
    if (A.master) A.master.gain.value = A.muted ? 0 : 1;
    return A.muted;
  };

  /* ---------- 音效 ---------- */
  function tone(o) {
    const ctx = A.ctx, t = o.t || ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t + o.dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol, t + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    osc.connect(g); g.connect(o.bus || A.sfxBus);
    osc.start(t); osc.stop(t + o.dur + 0.05);
  }
  function noise(o) {
    const ctx = A.ctx, t = o.t || ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = A.noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = o.type || "lowpass"; f.Q.value = o.q || 0.8;
    f.frequency.setValueAtTime(o.f0 || 3000, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g); g.connect(o.bus || A.sfxBus);
    src.start(t); src.stop(t + o.dur + 0.05);
  }

  A.sfx = function (name) {
    if (!A.ctx || A.muted) return;
    const now = performance.now();
    const gap = { shoot: 45, hit: 40, graze: 60, spark: 30 }[name] || 0;
    if (gap && now - (A._last[name] || 0) < gap) return;
    A._last[name] = now;
    const t = A.ctx.currentTime;
    switch (name) {
      case "shoot": tone({ f0: 920, f1: 240, dur: 0.07, type: "square", vol: 0.05 }); break;
      case "shoot2": tone({ f0: 620, f1: 160, dur: 0.1, type: "sawtooth", vol: 0.06 }); break;
      case "missile": noise({ dur: 0.25, vol: 0.1, f0: 2400, f1: 400 }); tone({ f0: 320, f1: 90, dur: 0.22, type: "sawtooth", vol: 0.07 }); break;
      case "hit": noise({ dur: 0.05, vol: 0.12, f0: 4000, f1: 900, type: "bandpass", q: 1.2 }); break;
      case "spark": noise({ dur: 0.03, vol: 0.05, f0: 6000, type: "highpass" }); break;
      case "explode":
        noise({ dur: 0.42, vol: 0.32, f0: 3200, f1: 160 });
        tone({ f0: 160, f1: 38, dur: 0.35, type: "sine", vol: 0.3 });
        break;
      case "bigexplode":
        noise({ dur: 0.9, vol: 0.5, f0: 4000, f1: 90 });
        tone({ f0: 130, f1: 26, dur: 0.8, type: "sine", vol: 0.5 });
        tone({ f0: 90, f1: 20, dur: 1.0, type: "triangle", vol: 0.35, t: t + 0.08 });
        break;
      case "power": tone({ f0: 660, dur: 0.09, type: "sine", vol: 0.16 }); tone({ f0: 990, dur: 0.14, type: "sine", vol: 0.16, t: t + 0.08 }); break;
      case "heal": tone({ f0: 520, f1: 1040, dur: 0.25, type: "sine", vol: 0.15 }); break;
      case "graze": tone({ f0: 1900, f1: 2400, dur: 0.035, type: "sine", vol: 0.045 }); break;
      case "gem": tone({ f0: 1320, f1: 1760, dur: 0.06, type: "sine", vol: 0.06 }); break;
      case "bomb":
        noise({ dur: 1.1, vol: 0.5, f0: 5000, f1: 60 });
        tone({ f0: 220, f1: 24, dur: 0.9, type: "sine", vol: 0.55 });
        tone({ f0: 880, f1: 2200, dur: 0.5, type: "sine", vol: 0.12, t: t + 0.1 });
        break;
      case "playerhit":
        tone({ f0: 240, f1: 50, dur: 0.35, type: "sawtooth", vol: 0.35 });
        noise({ dur: 0.3, vol: 0.3, f0: 2600, f1: 200 });
        break;
      case "warning":
        for (let i = 0; i < 3; i++) {
          tone({ f0: 440, dur: 0.16, type: "square", vol: 0.14, t: t + i * 0.36 });
          tone({ f0: 554, dur: 0.16, type: "square", vol: 0.14, t: t + i * 0.36 + 0.18 });
        }
        break;
      case "overdrive": tone({ f0: 200, f1: 1400, dur: 0.55, type: "sawtooth", vol: 0.2 }); tone({ f0: 400, f1: 2800, dur: 0.55, type: "sine", vol: 0.12 }); break;
      case "ui": tone({ f0: 540, dur: 0.06, type: "sine", vol: 0.12 }); break;
      case "select": tone({ f0: 780, dur: 0.07, type: "sine", vol: 0.14 }); tone({ f0: 1170, dur: 0.1, type: "sine", vol: 0.12, t: t + 0.06 }); break;
      case "upgrade":
        [523, 659, 784, 1046].forEach((f, i) => tone({ f0: f, dur: 0.16, type: "triangle", vol: 0.16, t: t + i * 0.09 }));
        break;
      case "alarm": tone({ f0: 880, f1: 440, dur: 0.25, type: "square", vol: 0.12 }); break;
      case "extend": [659, 784, 988, 1318, 1568].forEach((f, i) => tone({ f0: f, dur: 0.14, type: "sine", vol: 0.15, t: t + i * 0.07 })); break;
    }
  };

  /* ---------- 音乐：16 步音序器 ---------- */
  const CHORDS = [
    { root: 45, tones: [57, 60, 64] },  // Am
    { root: 41, tones: [53, 57, 60] },  // F
    { root: 48, tones: [60, 64, 67] },  // C
    { root: 43, tones: [55, 59, 62] }   // G
  ];
  const m2f = m => 440 * Math.pow(2, (m - 69) / 12);
  const BPM = { menu: 84, combat: 124, boss: 142 };

  A.music = function (mode) {
    if (A.mode === mode) return;
    A.mode = mode;
    if (!A.ctx) return;
    A._step = 0;
    A._nextT = A.ctx.currentTime + 0.08;
  };

  function schedule() {
    if (!A.ctx || A.mode === "off" || A.muted) return;
    if (A._nextT < A.ctx.currentTime - 0.2) A._nextT = A.ctx.currentTime + 0.05;
    const bpm = BPM[A.mode] || 120;
    const spb = 60 / bpm / 4; // 16 分音符
    while (A._nextT < A.ctx.currentTime + 0.14) {
      playStep(A._step, A._nextT, spb);
      A._nextT += spb;
      A._step = (A._step + 1) % 64; // 4 小节循环
    }
  }

  function playStep(s, t, spb) {
    const bar = Math.floor(s / 16), st = s % 16;
    const ch = CHORDS[bar];
    const mode = A.mode;
    const bus = A.musicBus;
    // 铺底和声（每小节）
    if (st === 0) {
      ch.tones.forEach((m, i) => {
        const osc = A.ctx.createOscillator(), g = A.ctx.createGain(), f = A.ctx.createBiquadFilter();
        osc.type = "sawtooth"; osc.frequency.value = m2f(m - 12); osc.detune.value = i * 6 - 6;
        f.type = "lowpass"; f.frequency.value = 750;
        const dur = spb * 16;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.035, t + dur * 0.3);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        osc.connect(f); f.connect(g); g.connect(bus);
        osc.start(t); osc.stop(t + dur + 0.05);
      });
    }
    if (mode === "menu") {
      if (st % 4 === 2) arpNote(t, ch.tones[(st / 4 | 0) % 3] + 12, 0.05, spb);
      return;
    }
    // 鼓
    if (st % 4 === 0) kick(t);
    if (st % 2 === 1) hat(t, st % 4 === 3);
    if (st === 4 || st === 12 || (mode === "boss" && st === 14)) snare(t);
    // 贝斯
    const bassPat = mode === "boss" ? [0, 2, 3, 6, 8, 10, 11, 14] : [0, 3, 6, 8, 11, 14];
    if (bassPat.includes(st)) {
      const m = ch.root + (st === 6 || st === 14 ? 12 : 0);
      bassNote(t, m, spb * 1.8);
    }
    // 琶音
    const arpEvery = mode === "boss" ? 1 : 2;
    if (st % arpEvery === 0) {
      const idx = (s / arpEvery | 0) % 4;
      const m = ch.tones[idx % 3] + 12 + (idx === 3 ? 12 : 0);
      arpNote(t, m, mode === "boss" ? 0.07 : 0.055, spb);
    }
  }
  function kick(t) {
    tone({ f0: 150, f1: 40, dur: 0.13, type: "sine", vol: 0.5, t, bus: A.musicBus });
  }
  function hat(t, open) {
    noise({ dur: open ? 0.09 : 0.03, vol: 0.06, f0: 7000, type: "highpass", t, bus: A.musicBus });
  }
  function snare(t) {
    noise({ dur: 0.12, vol: 0.16, f0: 2200, f1: 900, type: "bandpass", q: 0.9, t, bus: A.musicBus });
    tone({ f0: 190, f1: 120, dur: 0.08, type: "triangle", vol: 0.1, t, bus: A.musicBus });
  }
  function bassNote(t, m, dur) {
    const osc = A.ctx.createOscillator(), g = A.ctx.createGain(), f = A.ctx.createBiquadFilter();
    osc.type = "sawtooth"; osc.frequency.value = m2f(m);
    f.type = "lowpass"; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(f); f.connect(g); g.connect(A.musicBus);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function arpNote(t, m, vol, spb) {
    const osc = A.ctx.createOscillator(), g = A.ctx.createGain();
    osc.type = "square"; osc.frequency.value = m2f(m);
    const dur = spb * 1.6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(A.musicBus); g.connect(A.echo);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
})();