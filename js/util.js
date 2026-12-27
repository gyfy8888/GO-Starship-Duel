/* 星舰对决 - 工具与全局状态 */
window.SSB = window.SSB || {};
(function () {
  const TAU = Math.PI * 2;
  const U = {
    TAU,
    rand(a, b) { return a + Math.random() * (b - a); },
    randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
    pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    chance(p) { return Math.random() < p; },
    clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp(a, b, t) { return a + (b - a) * t; },
    dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; },
    ang(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); },
    fmt(n) { return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); },
    // 预渲染辉光贴图（additive 绘制用，避免每帧 shadowBlur）
    _glowCache: {},
    glow(color) {
      let c = U._glowCache[color];
      if (c) return c;
      c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d");
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.25, color);
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      U._glowCache[color] = c;
      return c;
    },
    store: {
      get(k, d) { try { const v = localStorage.getItem("ssb_" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
      set(k, v) { try { localStorage.setItem("ssb_" + k, JSON.stringify(v)); } catch (e) {} }
    }
  };
  SSB.U = U;

  // 全局游戏状态
  SSB.G = {
    state: "menu",           // menu | playing | paused | upgrade | gameover
    time: 0, runTime: 0,
    wave: 0, score: 0, hi: 0,
    combo: 0, maxCombo: 0, comboT: 0, mult: 1,
    kills: 0, graze: 0, shots: 0, hits: 0,
    enemies: [], pbul: [], ebul: [], pows: [], parts: [], texts: [],
    boss: null,
    shake: 0, flash: 0, flashColor: "#ffffff", hitstop: 0,
    timeScale: 1, tsTarget: 1, tsHold: 0,
    od: 0, odActive: 0,
    perks: {}, player: null, shipId: "gale",
    bossWarnT: 0, interT: 0,
    quality: "high", shakeOn: true,
    VW: 560, VH: 800
  };
})();