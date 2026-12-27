/* 星舰对决 - 波次导演 / 编队模板 / 强化池 */
(function () {
  const U = SSB.U, G = SSB.G, E = SSB.E, A = SSB.Audio;
  const W = { events: [], idx: 0, t: 0, started: false };
  SSB.W = W;
  const VW = G.VW;

  function eliteRoll() { return U.chance(Math.min(0.3, G.wave * 0.025)); }
  function spawn(type, x, y) { return E.spawnEnemy(type, x, y, { elite: eliteRoll() }); }

  /* ---- 编队模板：返回 {cost, dur}，事件相对 T 排布 ---- */
  const FORMATIONS = [
    { // 无人机横列
      w: 3, cost: 5, dur: 4,
      run(T) {
        const n = 5;
        for (let i = 0; i < n; i++) {
          const x = VW * (0.15 + 0.7 * i / (n - 1));
          ev(T + i * 0.22, () => spawn("drone", x, -30));
        }
      }
    },
    { //  dart V 字俯冲
      w: 3, cost: 5, dur: 3.5,
      run(T) {
        for (let i = 0; i < 5; i++) {
          const off = i - 2;
          ev(T + Math.abs(off) * 0.18, () => spawn("dart", VW / 2 + off * 52, -30 - Math.abs(off) * 26));
        }
      }
    },
    { //  weaving 两翼游走
      w: 2.5, cost: 6, dur: 5,
      run(T) {
        for (let i = 0; i < 4; i++) {
          const left = i % 2 === 0;
          ev(T + i * 0.5, () => spawn("weaver", left ? VW * 0.22 : VW * 0.78, -30));
        }
      }
    },
    { // 重装坦克 + 护航
      w: 2, cost: 8, dur: 6,
      run(T) {
        ev(T, () => E.spawnEnemy("tank", VW / 2, -40, { elite: eliteRoll() }));
        for (let i = 0; i < 4; i++) {
          ev(T + 0.6 + i * 0.3, () => spawn("drone", VW * (0.2 + 0.6 * (i / 3)), -30));
        }
      }
    },
    { // 旋转炮台双子
      w: 2, cost: 7, dur: 6,
      run(T) {
        ev(T, () => spawn("spinner", VW * 0.3, -30));
        ev(T + 0.8, () => spawn("spinner", VW * 0.7, -30));
      }
    },
    { // 狙击手对角
      w: 2, cost: 6, dur: 5,
      run(T) {
        ev(T, () => spawn("sniper", VW * 0.18, -30));
        ev(T + 0.7, () => spawn("sniper", VW * 0.82, -30));
        ev(T + 1.6, () => spawn("drone", VW * 0.5, -30));
      }
    },
    { // 自杀机冲锋
      w: 2.2, cost: 6, dur: 4,
      run(T) {
        for (let i = 0; i < 6; i++) {
          ev(T + i * 0.38, () => spawn("kamikaze", U.chance(0.5) ? U.rand(30, 120) : U.rand(VW - 120, VW - 30), -26));
        }
      }
    },
    { // 布雷舰横穿
      w: 1.6, cost: 7, dur: 6,
      run(T) {
        const dir = U.chance(0.5) ? 1 : -1;
        ev(T, () => E.spawnEnemy("minelayer", dir > 0 ? -50 : VW + 50, 110, { dir }));
        for (let i = 0; i < 3; i++) ev(T + 1 + i * 0.4, () => spawn("drone", VW * U.rand(0.2, 0.8), -30));
      }
    },
    { // 混合蜂群
      w: 1.5, cost: 9, dur: 6,
      run(T) {
        for (let i = 0; i < 8; i++) ev(T + i * 0.28, () => spawn("drone", U.rand(VW * 0.12, VW * 0.88), -30));
        ev(T + 1.2, () => spawn("dart", VW * 0.3, -30));
        ev(T + 1.5, () => spawn("dart", VW * 0.7, -30));
      }
    }
  ];

  function ev(t, fn) { W.events.push({ t, fn }); }

  W.startWave = function (n) {
    G.wave = n;
    W.events = []; W.idx = 0; W.t = 0; W.started = true;
    G.bossWarnT = 0;
    if (n % 5 === 0) {
      G.bossWarnT = 2.4;
      A.sfx("warning");
      SSB.Game.showBossWarn(true);
      SSB.Game.showBanner("旗舰来袭", "FLAGSHIP APPROACHING");
      return;
    }
    SSB.Game.showBanner("第 " + n + " 波", "WAVE " + n);
    A.music("combat");
    let budget = 5 + n * 1.8;
    let T = 0.8;
    let guard = 0;
    while (budget > 2 && guard++ < 20) {
      // 加权抽取编队
      const pool = FORMATIONS.filter(f => f.cost <= budget + 2);
      if (!pool.length) break;
      let total = 0;
      for (const f of pool) total += f.w;
      let r = Math.random() * total, f = pool[0];
      for (const cand of pool) { r -= cand.w; if (r <= 0) { f = cand; break; } }
      f.run(T);
      budget -= f.cost;
      T += f.dur * 0.62 + 1.6;
    }
    // 波中补给
    ev(T * 0.5, () => E.addPowerup(U.rand(VW * 0.2, VW * 0.8), -20, U.pick(["P", "H", "S", "M"])));
    W.events.sort((a, b) => a.t - b.t);
  };

  W.update = function (dt) {
    if (G.bossWarnT > 0) {
      G.bossWarnT -= dt;
      if (G.bossWarnT <= 0) {
        SSB.Game.showBossWarn(false);
        E.spawnBoss();
      }
      return;
    }
    if (!W.started) return;
    W.t += dt;
    while (W.idx < W.events.length && W.events[W.idx].t <= W.t) {
      W.events[W.idx].fn();
      W.idx++;
    }
  };

  W.cleared = function () {
    return W.started && W.idx >= W.events.length && G.enemies.length === 0 && !G.boss && G.bossWarnT <= 0;
  };

  /* ================= 强化池 ================= */
  // rarity: c 常规 / r 稀有 / e 史诗
  W.UPGRADES = [
    { id: "dmg", ic: "🔥", nm: "火力强化", rr: "c", max: 5, ds: "全武器伤害 +18%" },
    { id: "rate", ic: "⚡", nm: "射速提升", rr: "c", max: 5, ds: "主炮射速 +15%" },
    { id: "spread", ic: "🔱", nm: "附加炮管", rr: "r", max: 3, ds: "两侧追加一对斜射副炮" },
    { id: "pierce", ic: "🗡️", nm: "穿甲弹", rr: "r", max: 2, ds: "主炮弹道可多穿透 1 个目标" },
    { id: "missile", ic: "🚀", nm: "追踪导弹", rr: "r", max: 3, ds: "追加 1 发周期性追踪导弹" },
    { id: "drone", ic: "🛸", nm: "护航炮艇", rr: "e", max: 2, ds: "环绕舰体的自律炮艇，自动索敌射击" },
    { id: "rear", ic: "🔙", nm: "尾部炮", rr: "c", max: 1, ds: "主炮齐射时向后方追加一发炮弹" },
    { id: "hull", ic: "🛡️", nm: "装甲强化", rr: "c", max: 4, ds: "舰体上限 +25 并立即修复 25" },
    { id: "shield", ic: "🔷", nm: "护盾电容", rr: "c", max: 3, ds: "护盾上限 +25，回充速度提升" },
    { id: "bomb", ic: "💣", nm: "炸弹扩容", rr: "r", max: 3, ds: "炸弹 +1，携带上限 +1" },
    { id: "magnet", ic: "🧲", nm: "磁力牵引", rr: "r", max: 1, ds: "大范围自动吸附附近补给与结晶" },
    { id: "grazer", ic: "✨", nm: "擦弹专家", rr: "r", max: 2, ds: "擦弹判定范围 +14，超频充能 +50%" },
    { id: "od", ic: "🌀", nm: "超频延长", rr: "r", max: 2, ds: "超频持续时间 +3 秒" },
    { id: "score", ic: "💰", nm: "赏金猎人", rr: "c", max: 3, ds: "所有得分 +25%" },
    { id: "crit", ic: "🎯", nm: "弱点打击", rr: "r", max: 3, ds: "每级 15% 概率造成 2 倍暴击伤害" },
    { id: "revive", ic: "🧬", nm: "应急克隆", rr: "e", max: 1, ds: "舰体损毁时自动复活一次（60% 舰体）" },
    { id: "lifesteal", ic: "🩹", nm: "纳米修复", rr: "r", max: 2, ds: "每次击坠修复 1 点舰体" },
    { id: "bspeed", ic: "💨", nm: "弹道加速", rr: "c", max: 2, ds: "弹速 +25%，伤害 +8%" }
  ];
  const SUPPLY = { id: "supply", ic: "📦", nm: "紧急补给", rr: "c", max: 99, ds: "修复 40 舰体，炸弹 +1，得分 +1000" };
  const RW = { c: 3, r: 2, e: 1 };
  const RN = { c: "常规", r: "稀有", e: "史诗" };

  W.rollUpgrades = function () {
    const avail = W.UPGRADES.filter(u => (G.perks[u.id] || 0) < u.max);
    const out = [];
    while (out.length < 3) {
      if (!avail.length) { out.push({ def: SUPPLY, cur: 0 }); continue; }
      let total = 0;
      for (const u of avail) total += RW[u.rr];
      let r = Math.random() * total, chosen = avail[0];
      for (const u of avail) { r -= RW[u.rr]; if (r <= 0) { chosen = u; break; } }
      avail.splice(avail.indexOf(chosen), 1);
      out.push({ def: chosen, cur: G.perks[chosen.id] || 0 });
    }
    return out;
  };

  W.applyChoice = function (def) {
    if (def.id === "supply") {
      const p = G.player;
      p.hp = Math.min(p.maxHp, p.hp + 40);
      p.bombs = Math.min(p.bombCap, p.bombs + 1);
      E.addScore(1000, p.x, p.y - 40, true);
      A.sfx("upgrade");
    } else {
      E.applyPerk(def.id);
    }
  };
  W.RN = RN;
})();