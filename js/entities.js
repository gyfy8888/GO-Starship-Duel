/* 星舰对决 - 实体系统：玩家 / 子弹 / 敌机 / 旗舰 / 补给 / 粒子 */
(function () {
  const U = SSB.U, G = SSB.G, A = SSB.Audio;
  const E = {};
  SSB.E = E;
  const VW = G.VW, VH = G.VH;

  /* ================= 舰船定义 ================= */
  E.SHIPS = {
    gale: {
      name: "疾风", role: "GHOST-01 · 均衡型", color: "#7ee8ff",
      desc: "标准火神炮阵列，攻守兼备的万能舰。",
      speed: 340, hp: 100, shield: 50, bombs: 2, fireInt: 0.13,
      stats: { 火力: 0.6, 机动: 0.7, 装甲: 0.6 }
    },
    thunder: {
      name: "雷霆", role: "TITAN-07 · 重炮型", color: "#ffb03a",
      desc: "穿甲等离子重炮，装甲厚重但机动迟缓。",
      speed: 265, hp: 140, shield: 60, bombs: 3, fireInt: 0.26,
      stats: { 火力: 0.95, 机动: 0.4, 装甲: 0.95 }
    },
    phantom: {
      name: "幻影", role: "SPECTER-9 · 高速型", color: "#c98fff",
      desc: "高频激光连射，擦弹充能翻倍，脆皮快刀。",
      speed: 430, hp: 75, shield: 40, bombs: 2, fireInt: 0.085,
      stats: { 火力: 0.55, 机动: 1, 装甲: 0.35 }
    }
  };

  /* ================= 玩家 ================= */
  E.makePlayer = function (shipId) {
    const s = E.SHIPS[shipId];
    G.shipId = shipId;
    G.perks = {};
    G.reviveUsed = false;
    G.drv = {};
    const p = G.player = {
      shipId, x: VW / 2, y: VH - 110, vx: 0, vy: 0, tilt: 0, r: 3.5,
      hp: s.hp, maxHp: s.hp, shield: s.shield, maxShield: s.shield, shieldT: 99,
      weapon: 1, missileLvl: 0, bombs: s.bombs, bombCap: 4,
      speed: s.speed, fireCd: 0, missileT: 0, droneT: 0, inv: 2, dead: false,
      grazeR: 26, trailT: 0, flameT: 0
    };
    E.recalcStats();
    p.hp = p.maxHp; p.shield = p.maxShield;
    return p;
  };

  E.recalcStats = function () {
    const s = E.SHIPS[G.shipId], k = G.perks, p = G.player;
    const d = G.drv;
    d.dmgMul = (1 + 0.18 * (k.dmg || 0)) * (1 + 0.08 * (k.bspeed || 0));
    d.rateMul = 1 + 0.15 * (k.rate || 0);
    d.spread = k.spread || 0;
    d.pierce = k.pierce || 0;
    d.missile = Math.min(4, (p ? p.missileLvl : 0) + (k.missile || 0));
    d.droneN = k.drone || 0;
    d.rear = (k.rear || 0) > 0;
    d.maxHp = s.hp + 25 * (k.hull || 0);
    d.maxShield = s.shield + 25 * (k.shield || 0);
    d.shieldRegen = 8 + 4 * (k.shield || 0);
    d.bombCap = 4 + (k.bomb || 0);
    d.grazeR = 26 + 14 * (k.grazer || 0);
    d.odGain = 0.022 * (1 + 0.5 * (k.grazer || 0)) * (G.shipId === "phantom" ? 2 : 1);
    d.odDur = 7 + 3 * (k.od || 0);
    d.scoreMul = 1 + 0.25 * (k.score || 0);
    d.crit = 0.15 * (k.crit || 0);
    d.magnet = (k.magnet || 0) > 0;
    d.lifesteal = k.lifesteal || 0;
    d.bspeedMul = 1 + 0.25 * (k.bspeed || 0);
    if (p) {
      p.maxHp = d.maxHp; p.maxShield = d.maxShield;
      p.bombCap = d.bombCap; p.grazeR = d.grazeR;
      p.hp = Math.min(p.hp, p.maxHp); p.shield = Math.min(p.shield, p.maxShield);
    }
  };

  E.applyPerk = function (id) {
    G.perks[id] = (G.perks[id] || 0) + 1;
    const p = G.player;
    if (id === "hull") { E.recalcStats(); p.hp = Math.min(p.maxHp, p.hp + 25); }
    else if (id === "shield") { E.recalcStats(); p.shield = p.maxShield; }
    else if (id === "bomb") { E.recalcStats(); p.bombs = Math.min(p.bombCap, p.bombs + 1); }
    else E.recalcStats();
    A.sfx("upgrade");
  };

  function pbul(x, y, vx, vy, o) {
    if (G.pbul.length > 320) return;
    G.pbul.push(Object.assign({
      x, y, vx, vy, r: 3, dmg: 8, color: "#7ee8ff", pierce: 0, hitList: null,
      homing: false, life: 2.2, dead: false, kind: "bolt", t: 0
    }, o));
    G.shots++;
  }

  E.updatePlayer = function (dt) {
    const p = G.player, d = G.drv, inp = SSB.Game.input;
    if (!p || p.dead) return;
    p.flameT += dt;
    // ---- 移动 ----
    let tx = null, ty = null;
    if (inp.mode === "keys") {
      const ax = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const ay = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
      const focus = inp.focus ? 0.45 : 1;
      const sp = p.speed * focus;
      p.vx = U.lerp(p.vx, ax * sp, 1 - Math.exp(-dt * 14));
      p.vy = U.lerp(p.vy, ay * sp, 1 - Math.exp(-dt * 14));
      p.x += p.vx * dt; p.y += p.vy * dt;
    } else {
      tx = inp.px; ty = inp.py - (inp.mode === "touch" ? 72 : 0);
      const k = 1 - Math.exp(-dt * (inp.mode === "touch" ? 22 : 16));
      const nx = U.lerp(p.x, tx, k), ny = U.lerp(p.y, ty, k);
      p.vx = (nx - p.x) / Math.max(dt, 0.001); p.vy = (ny - p.y) / Math.max(dt, 0.001);
      p.x = nx; p.y = ny;
    }
    p.x = U.clamp(p.x, 22, VW - 22);
    p.y = U.clamp(p.y, 60, VH - 26);
    p.tilt = U.lerp(p.tilt, U.clamp(p.vx / 420, -1, 1), 1 - Math.exp(-dt * 10));

    // ---- 计时器 ----
    p.inv = Math.max(0, p.inv - dt);
    p.shieldT += dt;
    if (p.shieldT > 4 && p.shield < p.maxShield) p.shield = Math.min(p.maxShield, p.shield + d.shieldRegen * dt);
    // 引擎尾焰
    p.trailT -= dt;
    if (p.trailT <= 0) {
      p.trailT = 0.02;
      addPart({ type: "flame", x: p.x + U.rand(-4, 4), y: p.y + 20, vx: U.rand(-14, 14), vy: U.rand(90, 150), life: 0.22, max: 0.22, size: U.rand(5, 9), color: G.shipId === "thunder" ? "#ffb03a" : G.shipId === "phantom" ? "#c98fff" : "#5fd8ff" });
    }
    // ---- 开火 ----
    const od = G.odActive > 0;
    p.fireCd -= dt;
    if (p.fireCd <= 0) {
      const s = E.SHIPS[p.shipId];
      p.fireCd = s.fireInt / d.rateMul / (od ? 1.8 : 1);
      firePrimary(od);
    }
    // 导弹
    if (d.missile > 0) {
      p.missileT -= dt;
      if (p.missileT <= 0) {
        p.missileT = 1.5;
        for (let i = 0; i < d.missile; i++) {
          const side = i % 2 ? 1 : -1;
          pbul(p.x + side * 14, p.y + 4, side * 90, 120, {
            kind: "missile", homing: true, r: 4, dmg: 22 * d.dmgMul * (od ? 1.5 : 1),
            color: "#ffb03a", life: 3.2, trailT: 0
          });
        }
        A.sfx("missile");
      }
    }
    // 护航炮艇
    if (d.droneN > 0) {
      p.droneT -= dt;
      if (p.droneT <= 0) {
        p.droneT = 0.42;
        for (let i = 0; i < d.droneN; i++) {
          const a = G.time * 2.2 + i * Math.PI;
          const dx = p.x + Math.cos(a) * 36, dy = p.y + Math.sin(a) * 22;
          const tgt = nearestEnemy(dx, dy);
          const ang = tgt ? U.ang(dx, dy, tgt.x, tgt.y) : -Math.PI / 2;
          pbul(dx, dy, Math.cos(ang) * 560, Math.sin(ang) * 560, { r: 2.5, dmg: 5 * d.dmgMul, color: "#9fffce", kind: "drone" });
        }
      }
    }
    // 超频
    if (G.odActive > 0) {
      G.odActive -= dt;
      if (G.odActive <= 0) SSB.Game.setOdFlash(false);
    } else if (G.od >= 1) {
      G.od = 0; G.odActive = d.odDur;
      A.sfx("overdrive");
      addText(p.x, p.y - 44, "超频启动!", "#ff6df0", 18);
      addRing(p.x, p.y, "#e05dff", 420);
      SSB.Game.setOdFlash(true);
    }
  };

  function firePrimary(od) {
    const p = G.player, d = G.drv, w = p.weapon;
    const dm = d.dmgMul * (od ? 1.5 : 1);
    const bs = d.bspeedMul;
    const ship = p.shipId;
    const up = (x, y, vx, vy, o) => pbul(p.x + x, p.y + y, vx * bs, vy * bs, o);
    if (ship === "gale") {
      const c = od ? "#ff9df5" : "#7ee8ff";
      const o = { dmg: 8 * dm, color: c, pierce: d.pierce, r: 3 };
      if (w === 1) up(0, -18, 0, -660, o);
      else {
        up(-6, -14, 0, -660, o); up(6, -14, 0, -660, o);
        if (w >= 3) { up(-12, -6, -110, -620, o); up(12, -6, 110, -620, o); }
        if (w >= 4) up(0, -20, 0, -700, Object.assign({}, o, { dmg: 10 * dm }));
        if (w >= 5) { up(-17, 0, -240, -560, o); up(17, 0, 240, -560, o); }
      }
      A.sfx("shoot");
    } else if (ship === "thunder") {
      const c = od ? "#ff8ae0" : "#ffb03a";
      const o = { dmg: 20 * dm, color: c, pierce: 1 + d.pierce, r: 6, kind: "plasma" };
      if (w === 1) up(0, -18, 0, -520, o);
      else {
        up(-10, -12, 0, -520, o); up(10, -12, 0, -520, o);
        if (w >= 3) up(0, -22, 0, -560, Object.assign({}, o, { dmg: 30 * dm, r: 8 }));
        if (w >= 4) { up(-18, -4, -90, -500, o); up(18, -4, 90, -500, o); }
        if (w >= 5) { up(-24, 2, -190, -460, o); up(24, 2, 190, -460, o); }
      }
      A.sfx("shoot2");
    } else {
      const c = od ? "#ff9df5" : "#c98fff";
      const o = { dmg: 6 * dm, color: c, pierce: d.pierce, r: 2.5, kind: "laser" };
      up(-5, -16, 0, -840, o); up(5, -16, 0, -840, o);
      if (w >= 2) { up(-11, -8, -60, -820, o); up(11, -8, 60, -820, o); }
      if (w >= 3) { up(-15, 0, -140, -780, o); up(15, 0, 140, -780, o); }
      if (w >= 4) up(0, -22, 0, -880, Object.assign({}, o, { dmg: 9 * dm }));
      if (w >= 5) {
        pbul(p.x - 18, p.y, -140, -500, { kind: "missile", homing: true, r: 3, dmg: 10 * dm, color: "#e0b0ff", life: 2.6, trailT: 0 });
        pbul(p.x + 18, p.y, 140, -500, { kind: "missile", homing: true, r: 3, dmg: 10 * dm, color: "#e0b0ff", life: 2.6, trailT: 0 });
      }
      A.sfx("shoot");
    }
    // 附加炮管（强化）
    for (let i = 0; i < d.spread; i++) {
      const a = 0.32 + i * 0.14;
      up(-14, 0, -Math.sin(a) * 600, -Math.cos(a) * 600, { dmg: 7 * dm, color: "#9fffce", r: 2.5 });
      up(14, 0, Math.sin(a) * 600, -Math.cos(a) * 600, { dmg: 7 * dm, color: "#9fffce", r: 2.5 });
    }
    // 尾部炮
    if (d.rear) up(0, 16, 0, 460, { dmg: 7 * dm, color: "#9fffce", r: 2.5 });
  }

  E.bomb = function () {
    const p = G.player;
    if (!p || p.dead || p.bombs <= 0 || G.state !== "playing") return;
    p.bombs--;
    p.inv = Math.max(p.inv, 2.6);
    A.sfx("bomb");
    G.flash = 0.85; G.flashColor = "#d8b0ff";
    G.shake = Math.min(1.6, G.shake + 1.1);
    G.hitstop = Math.max(G.hitstop, 0.07);
    addRing(p.x, p.y, "#e0c0ff", 900, 0.7);
    addRing(p.x, p.y, "#8fd8ff", 620, 0.55);
    // 敌弹转化为分数结晶
    let n = 0;
    for (const b of G.ebul) {
      if (b.dead) continue;
      b.dead = true;
      E.addScore(15, 0, 0, false);
      if (n < 70 && U.chance(0.6)) { E.addPowerup(b.x, b.y, "gem"); n++; }
    }
    for (const e of G.enemies) damageEnemy(e, 150, true);
    if (G.boss && !G.boss.dying) damageBoss(260);
    addText(p.x, p.y - 60, "量子风暴!", "#e0c0ff", 20);
  };

  E.damagePlayer = function (dmg) {
    const p = G.player;
    if (!p || p.dead || p.inv > 0 || G.state !== "playing") return;
    p.shieldT = 0;
    p.inv = 1.15;
    G.combo = 0; G.mult = 1;
    G.shake = Math.min(1.4, G.shake + 0.55);
    G.flash = 0.3; G.flashColor = "#ff3030";
    A.sfx("playerhit");
    addSpark(p.x, p.y, "#8fd8ff", 10);
    if (p.shield > 0) {
      const ab = Math.min(p.shield, dmg);
      p.shield -= ab; dmg -= ab;
      addRing(p.x, p.y, "#4fc3ff", 260, 0.3);
      if (p.shield <= 0) addText(p.x, p.y - 36, "护盾击穿", "#4fc3ff", 13);
    }
    if (dmg > 0) {
      p.hp -= dmg;
      addText(p.x, p.y - 30, "-" + Math.round(dmg), "#ff6b6b", 14);
    }
    if (p.hp <= 0) {
      if ((G.perks.revive || 0) > 0 && !G.reviveUsed) {
        G.reviveUsed = true;
        p.hp = p.maxHp * 0.6; p.inv = 3;
        p.shield = p.maxShield;
        for (const b of G.ebul) b.dead = true;
        addRing(p.x, p.y, "#54e08b", 700, 0.6);
        addText(p.x, p.y - 50, "应急克隆启动!", "#54e08b", 18);
        A.sfx("extend");
        G.flash = 0.6; G.flashColor = "#a0ffc0";
      } else {
        p.hp = 0; p.dead = true;
        E.addExplosion(p.x, p.y, 2.6, "#8fd8ff");
        E.addExplosion(p.x, p.y, 1.6, "#ffffff");
        A.sfx("bigexplode");
        G.shake = 1.6; G.flash = 0.9; G.flashColor = "#ffffff";
        G.tsTarget = 0.22; G.tsHold = 1.6;
        G.deathT = 1.7;
        SSB.Game.setOdFlash(false);
      }
    }
  };

  /* ================= 分数 / 连击 ================= */
  E.addScore = function (base, x, y, show) {
    const v = Math.round(base * G.mult * G.drv.scoreMul);
    G.score += v;
    if (G.score > G.hi) G.hi = G.score;
    if (show && x) addText(x, y, "+" + v, "#ffd76a", 12);
    return v;
  };

  /* ================= 敌机 ================= */
  const ETYPES = {
    drone:    { hp: 14, r: 14, score: 100, color: "#ff5d6c" },
    dart:     { hp: 10, r: 12, score: 150, color: "#ffcf5d" },
    weaver:   { hp: 22, r: 15, score: 200, color: "#ff8ae0" },
    tank:     { hp: 95, r: 24, score: 500, color: "#ff7043" },
    spinner:  { hp: 42, r: 18, score: 350, color: "#c98fff" },
    sniper:   { hp: 26, r: 14, score: 300, color: "#ff9d4d" },
    kamikaze: { hp: 8,  r: 12, score: 120, color: "#ff3b3b" },
    minelayer:{ hp: 58, r: 20, score: 450, color: "#b08cff" }
  };
  E.ETYPES = ETYPES;

  E.spawnEnemy = function (type, x, y, opts) {
    const t = ETYPES[type];
    const hpMul = (1 + (G.wave - 1) * 0.13) * (opts && opts.elite ? 2.3 : 1);
    const e = {
      type, x, y, t: 0, hp: t.hp * hpMul, maxHp: t.hp * hpMul,
      r: t.r * (opts && opts.elite ? 1.22 : 1), score: t.score * (opts && opts.elite ? 2 : 1),
      color: t.color, elite: !!(opts && opts.elite), flash: 0, dead: false,
      fireT: U.rand(0.6, 1.8), phase: U.rand(0, U.TAU), dir: opts && opts.dir || 1,
      sx: x, state: 0, aimA: Math.PI / 2
    };
    G.enemies.push(e);
    return e;
  };

  function ebul(x, y, ang, speed, color, r, dmg, extra) {
    if (G.ebul.length > 700) return;
    const b = {
      x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      r: r || 5, color: color || "#ff5d6c", dmg: dmg || 18,
      grazed: false, dead: false, t: 0, ay: 0
    };
    if (extra) Object.assign(b, extra);
    G.ebul.push(b);
    return b;
  }
  E.ebul = ebul;

  function aimAtPlayer(e) {
    const p = G.player;
    return p && !p.dead ? U.ang(e.x, e.y, p.x, p.y) : Math.PI / 2;
  }
  function espeed(base) { return base * Math.min(1.5, 1 + G.wave * 0.016); }

  E.updateEnemies = function (dt) {
    const p = G.player;
    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i];
      e.t += dt; e.flash = Math.max(0, e.flash - dt * 5);
      switch (e.type) {
        case "drone":
          e.y += 72 * dt;
          e.x = e.sx + Math.sin(e.t * 2 + e.phase) * 46;
          e.fireT -= dt;
          if (e.fireT <= 0 && G.wave >= 2 && e.y > 30 && e.y < VH - 160) {
            e.fireT = U.rand(2.0, 2.8);
            ebul(e.x, e.y + 10, aimAtPlayer(e), espeed(150), "#ff5d6c", 5);
          }
          break;
        case "dart":
          if (e.state === 0) {
            e.y += 150 * dt;
            if (e.y > 120) { e.state = 1; e.aimA = aimAtPlayer(e); }
          } else {
            e.x += Math.cos(e.aimA) * 330 * dt;
            e.y += Math.sin(e.aimA) * 330 * dt;
          }
          break;
        case "weaver":
          e.y += 46 * dt;
          e.x = e.sx + Math.sin(e.t * 1.4 + e.phase) * 110;
          e.fireT -= dt;
          if (e.fireT <= 0 && e.y > 20) {
            e.fireT = 1.9;
            const a = aimAtPlayer(e);
            ebul(e.x, e.y + 8, a - 0.14, espeed(165), "#ff8ae0", 5);
            ebul(e.x, e.y + 8, a + 0.14, espeed(165), "#ff8ae0", 5);
          }
          break;
        case "tank":
          e.y += (e.y < 170 ? 55 : 22) * dt;
          e.fireT -= dt;
          if (e.fireT <= 0 && e.y > 40) {
            e.fireT = 2.1;
            const a = aimAtPlayer(e);
            for (let k = -1; k <= 1; k++) ebul(e.x, e.y + 14, a + k * 0.26, espeed(140), "#ff7043", 7, 24);
          }
          break;
        case "spinner":
          if (e.y < 150) e.y += 80 * dt;
          else e.x = e.sx + Math.sin(e.t * 0.8 + e.phase) * 60;
          e.fireT -= dt;
          if (e.fireT <= 0 && e.y >= 140) {
            e.fireT = 2.5;
            const n = 10 + Math.min(6, Math.floor(G.wave / 3));
            for (let k = 0; k < n; k++) ebul(e.x, e.y, e.phase + e.t * 0.5 + k * U.TAU / n, espeed(115), "#c98fff", 5);
            A.sfx("spark");
          }
          break;
        case "sniper":
          if (e.state === 0) {
            e.y += 120 * dt;
            if (e.y >= e.sx * 0 + 130 + (e.phase % 1) * 90) { e.state = 1; }
          } else {
            e.x += Math.sin(e.t * 0.7 + e.phase) * 30 * dt;
          }
          e.fireT -= dt;
          if (e.fireT <= 0 && e.state === 1) {
            e.fireT = 1.7;
            e.aimA = aimAtPlayer(e);
            ebul(e.x, e.y, e.aimA, espeed(300), "#ffcf5d", 4, 22);
            A.sfx("spark");
          }
          if (e.fireT < 0.35 && e.state === 1) e.aimA = aimAtPlayer(e);
          break;
        case "kamikaze": {
          const a = p && !p.dead ? U.ang(e.x, e.y, p.x, p.y) : Math.PI / 2;
          const cur = Math.atan2(e.vy || 120, e.vx || 0);
          let da = a - cur;
          while (da > Math.PI) da -= U.TAU;
          while (da < -Math.PI) da += U.TAU;
          const na = cur + U.clamp(da, -2.4 * dt, 2.4 * dt);
          const sp = 200 + Math.min(140, e.t * 60);
          e.vx = Math.cos(na) * sp; e.vy = Math.sin(na) * sp;
          e.x += e.vx * dt; e.y += e.vy * dt;
          break;
        }
        case "minelayer":
          e.x += e.dir * 70 * dt;
          e.y = 110 + Math.sin(e.t * 1.1 + e.phase) * 26;
          e.fireT -= dt;
          if (e.fireT <= 0) {
            e.fireT = 1.1;
            ebul(e.x, e.y + 14, Math.PI / 2, 30, "#b08cff", 7, 26, { mine: true, life: 9 });
          }
          break;
      }
      if (e.y > VH + 70 || e.x < -90 || e.x > VW + 90) { G.enemies.splice(i, 1); continue; }
      if (e.dead) G.enemies.splice(i, 1);
    }
  };

  function damageEnemy(e, dmg, silent) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 1;
    if (!silent) { G.hits++; A.sfx("hit"); }
    if (e.hp <= 0) E.killEnemy(e);
  }
  E.damageEnemy = damageEnemy;

  E.killEnemy = function (e) {
    if (e.dead) return;
    e.dead = true;
    G.kills++;
    G.combo++; G.comboT = 3;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    G.mult = Math.min(5, 1 + G.combo * 0.05);
    E.addScore(e.score, e.x, e.y - 10, true);
    E.addExplosion(e.x, e.y, e.r / 16, e.color);
    E.dropLoot(e);
    if (G.drv.lifesteal && G.player && !G.player.dead) {
      G.player.hp = Math.min(G.player.maxHp, G.player.hp + G.drv.lifesteal);
    }
    if (e.elite || e.type === "tank") { G.hitstop = Math.max(G.hitstop, 0.045); G.shake = Math.min(1.2, G.shake + 0.2); }
    if (e.type === "kamikaze") {
      // 自爆波及
      const p = G.player;
      if (p && !p.dead && U.dist2(e.x, e.y, p.x, p.y) < 60 * 60) E.damagePlayer(22);
    }
  };

  E.dropLoot = function (e) {
    const gems = e.elite ? 4 : e.type === "tank" ? 3 : U.randi(1, 2);
    for (let i = 0; i < gems; i++) E.addPowerup(e.x + U.rand(-16, 16), e.y + U.rand(-12, 12), "gem");
    const r = Math.random();
    const bonus = e.elite ? 0.2 : 0;
    if (r < 0.11 + bonus) E.addPowerup(e.x, e.y, "P");
    else if (r < 0.17 + bonus) E.addPowerup(e.x, e.y, "M");
    else if (r < 0.23 + bonus) E.addPowerup(e.x, e.y, "S");
    else if (r < 0.28 + bonus) E.addPowerup(e.x, e.y, "H");
    else if (r < 0.295 + bonus * 0.3) E.addPowerup(e.x, e.y, "B");
  };

  function nearestEnemy(x, y) {
    let best = null, bd = 1e12;
    for (const e of G.enemies) {
      if (e.dead || e.y < -30) continue;
      const d = U.dist2(x, y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    if (G.boss && !G.boss.dying && G.boss.y > -60) {
      const d = U.dist2(x, y, G.boss.x, G.boss.y);
      if (d < bd) best = G.boss;
    }
    return best;
  }
  E.nearestEnemy = nearestEnemy;

  /* ================= 旗舰 BOSS ================= */
  const BOSS_NAMES = ["裁决者 MK-Ⅰ", "湮灭者 MK-Ⅱ", "星髓吞噬者", "虚空执政官", "终焉之影"];
  E.spawnBoss = function () {
    const idx = Math.max(0, Math.floor(G.wave / 5) - 1);
    const hp = Math.round(2400 * (1 + 0.5 * idx) * (1 + G.wave * 0.02));
    G.boss = {
      idx, name: BOSS_NAMES[idx % BOSS_NAMES.length] + (idx >= 5 ? " · 改" : ""),
      x: VW / 2, y: -140, ty: 150, r: 58,
      hp, maxHp: hp, t: 0, phase: 1, entering: true,
      patIdx: 0, patT: 0, fireT: 0, spiralA: 0, ringA: 0,
      flash: 0, dying: 0, inv: 0, aimT: 2
    };
    A.music("boss");
    SSB.Game.showBossBar(G.boss.name);
  };

  function damageBoss(dmg) {
    const b = G.boss;
    if (!b || b.dying || b.inv > 0 || b.entering) return;
    b.hp -= dmg;
    b.flash = 1;
    G.hits++;
    if (b.hp <= 0) {
      b.hp = 0; b.dying = 1.5;
      A.sfx("bigexplode");
      G.tsTarget = 0.3; G.tsHold = 1.2;
      for (const x of G.ebul) x.dead = true;
    } else {
      const ratio = b.hp / b.maxHp;
      const np = ratio < 0.33 ? 3 : ratio < 0.66 ? 2 : 1;
      if (np > b.phase) {
        b.phase = np; b.inv = 1.2; b.patT = 0; b.fireT = 0;
        for (const x of G.ebul) { x.dead = true; if (U.chance(0.3)) E.addPowerup(x.x, x.y, "gem"); }
        addRing(b.x, b.y, "#ff5d6c", 700, 0.6);
        addText(b.x, b.y + 70, "装甲剥离 · 阶段 " + np, "#ff8a7a", 17);
        A.sfx("alarm");
        G.shake = Math.min(1.4, G.shake + 0.6);
      }
    }
  }
  E.damageBoss = damageBoss;

  E.updateBoss = function (dt) {
    const b = G.boss;
    if (!b) return;
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt * 5);
    b.inv = Math.max(0, b.inv - dt);
    if (b.dying > 0) {
      b.dying -= dt;
      if (U.chance(0.35)) {
        E.addExplosion(b.x + U.rand(-60, 60), b.y + U.rand(-40, 40), U.rand(0.7, 1.5), U.pick(["#ff9a3d", "#ff5d6c", "#ffd76a"]));
        G.shake = Math.min(1.5, G.shake + 0.12);
      }
      if (b.dying <= 0) {
        E.addExplosion(b.x, b.y, 3.4, "#ffffff");
        E.addExplosion(b.x, b.y, 2.4, "#ff9a3d");
        G.flash = 0.9; G.flashColor = "#ffe0c0";
        G.shake = 1.6;
        A.sfx("bigexplode");
        E.addScore(5000 + b.idx * 2500, b.x, b.y, true);
        G.kills++;
        for (let i = 0; i < 6; i++) E.addPowerup(b.x + U.rand(-70, 70), b.y + U.rand(-40, 40), U.pick(["P", "M", "S", "H", "B", "gem"]));
        for (let i = 0; i < 10; i++) E.addPowerup(b.x + U.rand(-90, 90), b.y + U.rand(-50, 50), "gem");
        addText(b.x, b.y - 40, "旗舰击沉!", "#ffd76a", 22);
        G.boss = null;
        SSB.Game.hideBossBar();
        A.music("combat");
      }
      return;
    }
    if (b.entering) {
      b.y = U.lerp(b.y, b.ty, 1 - Math.exp(-dt * 1.6));
      if (b.y > b.ty - 4) { b.entering = false; }
      return;
    }
    b.x = VW / 2 + Math.sin(b.t * 0.55) * (VW / 2 - 115);
    b.y = b.ty + Math.sin(b.t * 0.9) * 22;
    if (b.inv > 0) return;
    // 弹幕模式轮换
    b.patT += dt;
    if (b.patT > 7) { b.patT = 0; b.patIdx = (b.patIdx + 1) % 5; b.fireT = 0.4; }
    b.fireT -= dt;
    const ph = b.phase;
    const p = G.player;
    switch (b.patIdx) {
      case 0: // 环形
        if (b.fireT <= 0) {
          b.fireT = 1.15 - ph * 0.14;
          const n = 18 + ph * 6;
          b.ringA += 0.42;
          for (let k = 0; k < n; k++) ebul(b.x, b.y + 20, b.ringA + k * U.TAU / n, espeed(118 + ph * 12), "#ff5d6c", 5);
          A.sfx("spark");
        }
        break;
      case 1: // 螺旋
        if (b.fireT <= 0) {
          b.fireT = 0.085;
          b.spiralA += 0.27;
          const arms = ph >= 3 ? 3 : 2;
          for (let k = 0; k < arms; k++) ebul(b.x, b.y + 16, b.spiralA + k * U.TAU / arms, espeed(150), "#c98fff", 5);
        }
        break;
      case 2: // 瞄准扇
        if (b.fireT <= 0) {
          b.fireT = 0.85 - ph * 0.08;
          const a = p && !p.dead ? U.ang(b.x, b.y, p.x, p.y) : Math.PI / 2;
          const n = 5 + ph * 2;
          for (let k = 0; k < n; k++) ebul(b.x, b.y + 24, a + (k - (n - 1) / 2) * 0.16, espeed(205), "#ffcf5d", 5, 20);
          A.sfx("spark");
        }
        break;
      case 3: // 弹墙
        if (b.fireT <= 0) {
          b.fireT = 1.5 - ph * 0.12;
          const gap = U.randi(1, Math.floor(VW / 34) - 3);
          let i = 0;
          for (let x = 17; x < VW; x += 34, i++) {
            if (i === gap || i === gap + 1) continue;
            ebul(x, b.y + 50, Math.PI / 2, espeed(128), "#ff8ae0", 6);
          }
        }
        break;
      case 4: // 弹雨
        if (b.fireT <= 0) {
          b.fireT = 0.13 - ph * 0.015;
          ebul(b.x + U.rand(-150, 150), b.y + 40, Math.PI / 2 + U.rand(-0.2, 0.2), espeed(150), "#ff9d4d", 4, 16, { ay: 70 });
        }
        break;
    }
    // 阶段 2+ 追加狙击
    if (ph >= 2) {
      b.aimT -= dt;
      if (b.aimT <= 0 && p && !p.dead) {
        b.aimT = 2.2 - ph * 0.3;
        const a = U.ang(b.x, b.y, p.x, p.y);
        ebul(b.x - 50, b.y + 10, a, espeed(260), "#ffffff", 6, 24);
        ebul(b.x + 50, b.y + 10, a, espeed(260), "#ffffff", 6, 24);
      }
    }
  };

  /* ================= 子弹更新 ================= */
  E.updateBullets = function (dt) {
    // 玩家子弹
    for (let i = G.pbul.length - 1; i >= 0; i--) {
      const b = G.pbul[i];
      b.t += dt; b.life -= dt;
      if (b.homing) {
        const tgt = nearestEnemy(b.x, b.y);
        if (tgt) {
          const want = U.ang(b.x, b.y, tgt.x, tgt.y);
          const cur = Math.atan2(b.vy, b.vx);
          let da = want - cur;
          while (da > Math.PI) da -= U.TAU;
          while (da < -Math.PI) da += U.TAU;
          const na = cur + U.clamp(da, -7.5 * dt, 7.5 * dt);
          const sp = Math.min(560, Math.hypot(b.vx, b.vy) + 600 * dt);
          b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
        }
        b.trailT = (b.trailT || 0) - dt;
        if (b.trailT <= 0) {
          b.trailT = 0.03;
          addPart({ type: "smoke", x: b.x, y: b.y, vx: U.rand(-8, 8), vy: U.rand(10, 30), life: 0.35, max: 0.35, size: U.rand(3, 5), color: "#9aa8c0" });
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.dead || b.life <= 0 || b.y < -30 || b.y > VH + 30 || b.x < -30 || b.x > VW + 30) G.pbul.splice(i, 1);
    }
    // 敌方子弹
    for (let i = G.ebul.length - 1; i >= 0; i--) {
      const b = G.ebul[i];
      b.t += dt;
      if (b.ay) b.vy += b.ay * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.mine) {
        b.life -= dt;
        if (b.life <= 0) {
          b.dead = true;
          for (let k = 0; k < 6; k++) ebul(b.x, b.y, k * U.TAU / 6 + b.t, 110, "#b08cff", 4, 16);
        }
      }
      if (b.dead || b.y > VH + 26 || b.y < -40 || b.x < -26 || b.x > VW + 26) G.ebul.splice(i, 1);
    }
  };

  /* ================= 补给 ================= */
  const POW_COLOR = { P: "#ff5d5d", M: "#ffb03a", S: "#4fc3ff", H: "#54e08b", B: "#c98fff", gem: "#ffd76a" };
  E.addPowerup = function (x, y, kind) {
    if (G.pows.length > 160) return;
    G.pows.push({ x, y, kind, vy: kind === "gem" ? U.rand(40, 70) : 55, t: U.rand(0, U.TAU), dead: false });
  };

  E.updatePows = function (dt) {
    const p = G.player;
    for (let i = G.pows.length - 1; i >= 0; i--) {
      const o = G.pows[i];
      o.t += dt;
      const magnetR = G.drv.magnet ? 210 : (o.kind === "gem" ? 70 : 0);
      if (p && !p.dead && magnetR > 0) {
        const d2 = U.dist2(o.x, o.y, p.x, p.y);
        if (d2 < magnetR * magnetR) {
          const a = U.ang(o.x, o.y, p.x, p.y);
          const pull = 420 * (1 - Math.sqrt(d2) / magnetR) + 120;
          o.x += Math.cos(a) * pull * dt;
          o.y += Math.sin(a) * pull * dt;
        }
      }
      o.x += Math.sin(o.t * 2) * 18 * dt;
      o.y += o.vy * dt;
      if (o.dead || o.y > VH + 30) G.pows.splice(i, 1);
    }
  };

  E.collectPow = function (o) {
    const p = G.player;
    o.dead = true;
    switch (o.kind) {
      case "P":
        if (p.weapon < 5) { p.weapon++; addText(p.x, p.y - 34, "火力 LV" + p.weapon, "#ff8a8a", 14); }
        else E.addScore(500, p.x, p.y - 34, true);
        A.sfx("power"); break;
      case "M":
        if (p.missileLvl < 3) { p.missileLvl++; E.recalcStats(); addText(p.x, p.y - 34, "导弹 LV" + G.drv.missile, "#ffb03a", 14); }
        else E.addScore(500, p.x, p.y - 34, true);
        A.sfx("power"); break;
      case "S":
        p.shield = p.maxShield; addText(p.x, p.y - 34, "护盾充能", "#4fc3ff", 14); A.sfx("power"); break;
      case "H":
        p.hp = Math.min(p.maxHp, p.hp + 30); addText(p.x, p.y - 34, "舰体修复 +30", "#54e08b", 14); A.sfx("heal"); break;
      case "B":
        if (p.bombs < p.bombCap) { p.bombs++; addText(p.x, p.y - 34, "炸弹 +1", "#c98fff", 14); }
        else E.addScore(800, p.x, p.y - 34, true);
        A.sfx("power"); break;
      case "gem":
        E.addScore(80, 0, 0, false); A.sfx("gem"); break;
    }
    addSpark(o.x, o.y, POW_COLOR[o.kind], 5);
  };

  /* ================= 粒子 / 文字 ================= */
  function partCap() { return G.quality === "high" ? 900 : 380; }
  function addPart(o) {
    if (G.parts.length >= partCap()) return;
    G.parts.push(o);
  }
  E.addPart = addPart;

  function addRing(x, y, color, vr, life) {
    addPart({ type: "ring", x, y, r: 6, vr: vr || 380, life: life || 0.35, max: life || 0.35, color, width: 3 });
  }
  E.addRing = addRing;

  function addSpark(x, y, color, n) {
    for (let i = 0; i < (n || 4); i++) {
      const a = U.rand(0, U.TAU), sp = U.rand(60, 260);
      addPart({ type: "spark", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: U.rand(0.15, 0.35), max: 0.35, size: U.rand(1, 2.4), color });
    }
  }
  E.addSpark = addSpark;

  E.addExplosion = function (x, y, scale, color) {
    scale = scale || 1; color = color || "#ff9a3d";
    addPart({ type: "flash", x, y, life: 0.16, max: 0.16, size: 80 * scale, color: "#ffffff" });
    addPart({ type: "flash", x, y, life: 0.3, max: 0.3, size: 120 * scale, color });
    addRing(x, y, color, 380 * scale, 0.35);
    const n = Math.round(14 * scale);
    for (let i = 0; i < n; i++) {
      const a = U.rand(0, U.TAU), sp = U.rand(90, 420) * Math.sqrt(scale);
      addPart({ type: "spark", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: U.rand(0.25, 0.6), max: 0.6, size: U.rand(1.4, 3), color: U.pick([color, "#ffd76a", "#ffffff"]) });
    }
    for (let i = 0; i < Math.round(5 * scale); i++) {
      const a = U.rand(0, U.TAU), sp = U.rand(40, 160);
      addPart({ type: "debris", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: U.rand(0.4, 0.8), max: 0.8, size: U.rand(2, 5) * scale, rot: U.rand(0, U.TAU), vr: U.rand(-8, 8), color: "#5a6a85" });
    }
    for (let i = 0; i < Math.round(4 * scale); i++) {
      addPart({ type: "smoke", x: x + U.rand(-10, 10) * scale, y: y + U.rand(-10, 10) * scale, vx: U.rand(-30, 30), vy: U.rand(-40, 10), life: U.rand(0.5, 0.9), max: 0.9, size: U.rand(10, 22) * scale, color: "#6a7a95" });
    }
    G.shake = Math.min(1.5, G.shake + 0.14 * scale);
    A.sfx(scale >= 1.8 ? "bigexplode" : "explode");
  };

  function addText(x, y, txt, color, size) {
    if (G.texts.length > 40) G.texts.shift();
    G.texts.push({ x, y, txt, color: color || "#fff", size: size || 13, life: 0.95, max: 0.95 });
  }
  E.addText = addText;

  E.updateParts = function (dt) {
    for (let i = G.parts.length - 1; i >= 0; i--) {
      const p = G.parts[i];
      p.life -= dt;
      if (p.life <= 0) { G.parts.splice(i, 1); continue; }
      if (p.type === "ring") { p.r += p.vr * dt; p.vr *= Math.exp(-dt * 2.2); continue; }
      if (p.vx !== undefined) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.type === "spark") { p.vx *= Math.exp(-dt * 3); p.vy *= Math.exp(-dt * 3); }
        if (p.type === "debris") { p.rot += p.vr * dt; p.vy += 60 * dt; }
        if (p.type === "smoke") { p.size += dt * 14; }
      }
    }
    for (let i = G.texts.length - 1; i >= 0; i--) {
      const t = G.texts[i];
      t.life -= dt; t.y -= 46 * dt;
      if (t.life <= 0) G.texts.splice(i, 1);
    }
  };

  /* ================= 绘制 ================= */
  function drawGlow(ctx, x, y, size, color, alpha) {
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.drawImage(U.glow(color), x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = 1;
  }

  // 舰体（原点居中，机头朝上）
  function drawShipBody(ctx, shipId, t) {
    const flame = 0.7 + 0.3 * Math.sin(t * 40);
    ctx.save();
    // 引擎焰
    ctx.globalCompositeOperation = "lighter";
    const fc = shipId === "thunder" ? "#ffb03a" : shipId === "phantom" ? "#c98fff" : "#5fd8ff";
    const fx = shipId === "thunder" ? [-9, 9] : shipId === "phantom" ? [-4, 4] : [-6, 6];
    for (const x of fx) {
      drawGlow(ctx, x, 24, 26 * flame, fc, 0.9);
      ctx.fillStyle = fc;
      ctx.beginPath();
      ctx.moveTo(x - 3, 18); ctx.lineTo(x + 3, 18); ctx.lineTo(x, 18 + 16 * flame);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    const grad = ctx.createLinearGradient(0, -26, 0, 24);
    if (shipId === "gale") {
      grad.addColorStop(0, "#e8fbff"); grad.addColorStop(0.4, "#5fb8e8"); grad.addColorStop(1, "#1a3a66");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -25); ctx.lineTo(6, -8); ctx.lineTo(19, 10); ctx.lineTo(11, 16);
      ctx.lineTo(6, 20); ctx.lineTo(-6, 20); ctx.lineTo(-11, 16); ctx.lineTo(-19, 10); ctx.lineTo(-6, -8);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#9fe8ff"; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = "#0a1830";
      ctx.beginPath(); ctx.ellipse(0, -7, 3, 7, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = "#aef4ff";
      ctx.beginPath(); ctx.ellipse(0, -9, 1.6, 4, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = "#ff5d6c"; ctx.fillRect(-19, 9, 4, 3); ctx.fillRect(15, 9, 4, 3);
    } else if (shipId === "thunder") {
      grad.addColorStop(0, "#ffe8c8"); grad.addColorStop(0.4, "#e89040"); grad.addColorStop(1, "#5a2a10");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -21); ctx.lineTo(9, -10); ctx.lineTo(23, 2); ctx.lineTo(23, 14);
      ctx.lineTo(12, 19); ctx.lineTo(8, 22); ctx.lineTo(-8, 22); ctx.lineTo(-12, 19);
      ctx.lineTo(-23, 14); ctx.lineTo(-23, 2); ctx.lineTo(-9, -10);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#ffc880"; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = "#2a1608";
      ctx.fillRect(-13, -16, 4, 14); ctx.fillRect(9, -16, 4, 14);
      ctx.fillStyle = "#ffd9a0";
      ctx.beginPath(); ctx.ellipse(0, -4, 3.4, 6, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = "#ffcf5d"; ctx.fillRect(-23, 4, 5, 4); ctx.fillRect(18, 4, 5, 4);
    } else {
      grad.addColorStop(0, "#f4e8ff"); grad.addColorStop(0.4, "#a060e0"); grad.addColorStop(1, "#2a1050");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -27); ctx.lineTo(4, -8); ctx.lineTo(17, 14); ctx.lineTo(6, 9);
      ctx.lineTo(4, 19); ctx.lineTo(-4, 19); ctx.lineTo(-6, 9); ctx.lineTo(-17, 14); ctx.lineTo(-4, -8);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#d8b0ff"; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = "#f0d8ff";
      ctx.beginPath(); ctx.ellipse(0, -10, 1.8, 5, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = "#ff6df0"; ctx.fillRect(-17, 12, 3, 3); ctx.fillRect(14, 12, 3, 3);
    }
    ctx.restore();
  }
  E.drawShipBody = drawShipBody;

  E.drawShipIcon = function (ctx, shipId, size) {
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2, size / 2 + 4);
    ctx.scale(size / 62, size / 62);
    drawShipBody(ctx, shipId, 0.3);
    ctx.restore();
  };

  function drawPlayer(ctx) {
    const p = G.player;
    if (!p || p.dead) return;
    const blink = p.inv > 0 && Math.floor(p.inv * 14) % 2 === 0;
    ctx.save();
    ctx.translate(p.x, p.y);
    // 超频光环
    if (G.odActive > 0) {
      ctx.globalCompositeOperation = "lighter";
      drawGlow(ctx, 0, 0, 90 + Math.sin(G.time * 12) * 12, "#e05dff", 0.5);
      ctx.globalCompositeOperation = "source-over";
    }
    // 护盾
    if (p.shield > 0) {
      const sa = 0.16 + 0.3 * (p.shield / p.maxShield);
      ctx.strokeStyle = `rgba(90,200,255,${sa})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, U.TAU); ctx.stroke();
      ctx.strokeStyle = `rgba(160,230,255,${sa * 0.7})`;
      ctx.beginPath(); ctx.arc(0, 0, 29, G.time * 2, G.time * 2 + 1.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 29, G.time * 2 + Math.PI, G.time * 2 + Math.PI + 1.6); ctx.stroke();
    }
    ctx.globalAlpha = blink ? 0.35 : 1;
    ctx.transform(1, 0, -p.tilt * 0.28, 1, 0, 0);
    ctx.rotate(p.tilt * 0.18);
    drawShipBody(ctx, p.shipId, p.flameT);
    ctx.globalAlpha = 1;
    // 护航炮艇
    if (G.drv.droneN > 0) {
      for (let i = 0; i < G.drv.droneN; i++) {
        const a = G.time * 2.2 + i * Math.PI;
        const dx = Math.cos(a) * 36, dy = Math.sin(a) * 22;
        ctx.save(); ctx.translate(dx, dy);
        ctx.fillStyle = "#9fffce";
        ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(5, 5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
        ctx.globalCompositeOperation = "lighter";
        drawGlow(ctx, 0, 0, 16, "#9fffce", 0.6);
        ctx.restore();
      }
    }
    // 判定点（低速聚焦时显示）
    if (SSB.Game.input.focus || G.odActive > 0) {
      ctx.globalCompositeOperation = "lighter";
      drawGlow(ctx, 0, 0, 14, "#ffffff", 0.9);
      ctx.fillStyle = "#ff4d6d";
      ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, U.TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawEnemy(ctx, e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    const c = e.color;
    if (e.elite) {
      ctx.globalCompositeOperation = "lighter";
      drawGlow(ctx, 0, 0, e.r * 3.2, "#ffd76a", 0.35);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.lineWidth = 1.2;
    switch (e.type) {
      case "drone":
        ctx.rotate(Math.sin(e.t * 2 + e.phase) * 0.15);
        ctx.fillStyle = "#3a1220";
        ctx.strokeStyle = c;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = k * U.TAU / 6 + Math.PI / 6;
          const x = Math.cos(a) * e.r, y = Math.sin(a) * e.r;
          k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(0, 2, 4, 0, U.TAU); ctx.fill();
        break;
      case "dart":
        ctx.rotate(e.state === 1 ? e.aimA - Math.PI / 2 : 0);
        ctx.fillStyle = "#3a2a10"; ctx.strokeStyle = c;
        ctx.beginPath(); ctx.moveTo(0, e.r + 4); ctx.lineTo(e.r, -e.r); ctx.lineTo(0, -e.r * 0.4); ctx.lineTo(-e.r, -e.r);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case "weaver":
        ctx.fillStyle = "#3a1030"; ctx.strokeStyle = c;
        ctx.beginPath(); ctx.moveTo(0, e.r); ctx.lineTo(e.r, 0); ctx.lineTo(e.r * 1.5, -e.r * 0.6); ctx.lineTo(0, -e.r);
        ctx.lineTo(-e.r * 1.5, -e.r * 0.6); ctx.lineTo(-e.r, 0);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, U.TAU); ctx.fill();
        break;
      case "tank":
        ctx.fillStyle = "#3a1a0e"; ctx.strokeStyle = c; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-e.r, -e.r * 0.5); ctx.lineTo(-e.r * 0.6, -e.r); ctx.lineTo(e.r * 0.6, -e.r);
        ctx.lineTo(e.r, -e.r * 0.5); ctx.lineTo(e.r, e.r * 0.6); ctx.lineTo(e.r * 0.5, e.r);
        ctx.lineTo(-e.r * 0.5, e.r); ctx.lineTo(-e.r, e.r * 0.6);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#1a0a05";
        ctx.fillRect(-e.r * 0.7, -e.r * 0.3, e.r * 1.4, e.r * 0.5);
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(0, e.r * 0.35, 5 + Math.sin(e.t * 5) * 1.2, 0, U.TAU); ctx.fill();
        ctx.fillRect(-e.r * 0.85, e.r * 0.55, 6, 8); ctx.fillRect(e.r * 0.85 - 6, e.r * 0.55, 6, 8);
        break;
      case "spinner":
        ctx.rotate(e.t * 1.8);
        ctx.fillStyle = "#251040"; ctx.strokeStyle = c;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = k * U.TAU / 8;
          const rr = k % 2 ? e.r * 0.55 : e.r;
          const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
          k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, U.TAU); ctx.fill();
        break;
      case "sniper":
        ctx.fillStyle = "#3a2008"; ctx.strokeStyle = c;
        ctx.beginPath(); ctx.arc(0, 0, e.r * 0.8, 0, U.TAU); ctx.fill(); ctx.stroke();
        ctx.save();
        ctx.rotate((e.state === 1 ? e.aimA : Math.PI / 2) - Math.PI / 2);
        ctx.fillStyle = c; ctx.fillRect(-2.4, 0, 4.8, e.r + 7);
        ctx.restore();
        if (e.fireT < 0.35 && e.state === 1) {
          ctx.globalCompositeOperation = "lighter";
          drawGlow(ctx, 0, 0, e.r * 3, "#ffcf5d", 0.5);
        }
        break;
      case "kamikaze": {
        const pu = 1 + Math.sin(e.t * 14) * 0.12;
        ctx.scale(pu, pu);
        ctx.fillStyle = "#400808"; ctx.strokeStyle = c;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = k * U.TAU / 10;
          const rr = k % 2 ? e.r * 0.6 : e.r;
          k ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.globalCompositeOperation = "lighter";
        drawGlow(ctx, 0, 0, e.r * 2.4, "#ff3b3b", 0.6);
        break;
      }
      case "minelayer":
        ctx.fillStyle = "#201040"; ctx.strokeStyle = c;
        ctx.beginPath();
        ctx.moveTo(-e.r * 1.3, -e.r * 0.4); ctx.lineTo(e.r * 1.3, -e.r * 0.4);
        ctx.lineTo(e.r * 0.8, e.r * 0.6); ctx.lineTo(-e.r * 0.8, e.r * 0.6);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c;
        for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.arc(k * e.r * 0.6, e.r * 0.15, 3, 0, U.TAU); ctx.fill(); }
        break;
    }
    // 受击闪白
    if (e.flash > 0) {
      ctx.globalCompositeOperation = "lighter";
      drawGlow(ctx, 0, 0, e.r * 3, "#ffffff", e.flash * 0.7);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
    // 血条
    if (e.hp < e.maxHp) {
      const w = e.r * 2;
      ctx.fillStyle = "rgba(10,16,30,0.7)";
      ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w, 3);
      ctx.fillStyle = e.elite ? "#ffd76a" : "#ff5d6c";
      ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w * Math.max(0, e.hp / e.maxHp), 3);
    }
  }

  function drawBoss(ctx) {
    const b = G.boss;
    if (!b) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    const ph = b.phase;
    const core = ph === 3 ? "#ff3b3b" : ph === 2 ? "#ff8a5c" : "#c98fff";
    // 旋转护盾环
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = core; ctx.globalAlpha = 0.35; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 74, b.t * 1.2, b.t * 1.2 + 2.2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 74, b.t * 1.2 + Math.PI, b.t * 1.2 + Math.PI + 2.2); ctx.stroke();
    ctx.globalAlpha = 1;
    drawGlow(ctx, 0, 10, 150, core, 0.28 + 0.1 * Math.sin(b.t * 4));
    ctx.globalCompositeOperation = "source-over";
    // 主舰体
    const grad = ctx.createLinearGradient(0, -50, 0, 55);
    grad.addColorStop(0, "#4a2050"); grad.addColorStop(0.5, "#2a1038"); grad.addColorStop(1, "#12081e");
    ctx.fillStyle = grad;
    ctx.strokeStyle = "#ff5d6c"; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -52); ctx.lineTo(26, -30); ctx.lineTo(78, -6); ctx.lineTo(92, 18);
    ctx.lineTo(56, 30); ctx.lineTo(30, 48); ctx.lineTo(-30, 48); ctx.lineTo(-56, 30);
    ctx.lineTo(-92, 18); ctx.lineTo(-78, -6); ctx.lineTo(-26, -30);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // 侧翼炮舱
    ctx.fillStyle = "#1a0c26";
    ctx.fillRect(-88, 2, 26, 22); ctx.fillRect(62, 2, 26, 22);
    ctx.strokeStyle = core; ctx.lineWidth = 1;
    ctx.strokeRect(-88, 2, 26, 22); ctx.strokeRect(62, 2, 26, 22);
    // 装甲纹路
    ctx.strokeStyle = "rgba(255,110,130,0.35)";
    ctx.beginPath();
    ctx.moveTo(-50, -14); ctx.lineTo(50, -14);
    ctx.moveTo(-40, 4); ctx.lineTo(40, 4);
    ctx.moveTo(-24, 24); ctx.lineTo(24, 24);
    ctx.stroke();
    // 核心
    const cr = 13 + Math.sin(b.t * 6) * 2.4;
    ctx.globalCompositeOperation = "lighter";
    drawGlow(ctx, 0, 6, cr * 4.4, core, 0.9);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(0, 6, cr * 0.42, 0, U.TAU); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    // 引擎
    ctx.globalCompositeOperation = "lighter";
    for (const x of [-34, 0, 34]) drawGlow(ctx, x, -46, 24 + Math.sin(b.t * 30 + x) * 5, "#ff8a5c", 0.7);
    ctx.globalCompositeOperation = "source-over";
    if (b.flash > 0) {
      ctx.globalCompositeOperation = "lighter";
      drawGlow(ctx, 0, 0, 220, "#ffffff", b.flash * 0.55);
      ctx.globalCompositeOperation = "source-over";
    }
    if (b.inv > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${0.3 + 0.3 * Math.sin(b.t * 20)})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 86, 0, U.TAU); ctx.stroke();
    }
    ctx.restore();
  }

  E.drawWorld = function (ctx) {
    // 补给
    for (const o of G.pows) {
      const c = POW_COLOR[o.kind];
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.globalCompositeOperation = "lighter";
      drawGlow(ctx, 0, 0, 30, c, 0.5 + 0.2 * Math.sin(o.t * 5));
      ctx.globalCompositeOperation = "source-over";
      if (o.kind === "gem") {
        ctx.rotate(o.t * 2.4);
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 0); ctx.lineTo(0, 7); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#fff8e0";
        ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.lineTo(2.4, 0); ctx.lineTo(0, 3.4); ctx.lineTo(-2.4, 0); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = "rgba(8,14,28,0.9)";
        ctx.strokeStyle = c; ctx.lineWidth = 1.6;
        const s = 10;
        ctx.beginPath();
        ctx.moveTo(-s + 3, -s); ctx.lineTo(s, -s); ctx.lineTo(s, s - 3); ctx.lineTo(s - 3, s); ctx.lineTo(-s, s); ctx.lineTo(-s, -s + 3);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c;
        ctx.font = "bold 12px 'Segoe UI',sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(o.kind, 0, 1);
      }
      ctx.restore();
    }
    // 敌机
    for (const e of G.enemies) drawEnemy(ctx, e);
    drawBoss(ctx);
    drawPlayer(ctx);
    // 玩家子弹
    ctx.globalCompositeOperation = "lighter";
    for (const b of G.pbul) {
      if (b.kind === "plasma") {
        drawGlow(ctx, b.x, b.y, b.r * 6, b.color, 0.85);
        ctx.fillStyle = "#fff4e0";
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.55, 0, U.TAU); ctx.fill();
      } else if (b.kind === "missile") {
        drawGlow(ctx, b.x, b.y, 22, b.color, 0.8);
        ctx.save();
        ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2);
        ctx.fillStyle = "#ffe8c8";
        ctx.fillRect(-2, -6, 4, 10);
        ctx.restore();
      } else if (b.kind === "laser") {
        ctx.strokeStyle = b.color; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.018, b.y - b.vy * 0.018); ctx.stroke();
        drawGlow(ctx, b.x, b.y, 14, b.color, 0.7);
      } else {
        drawGlow(ctx, b.x, b.y, b.r * 5, b.color, 0.8);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r * 0.5, b.r * 1.3, Math.atan2(b.vy, b.vx) + Math.PI / 2, 0, U.TAU); ctx.fill();
      }
    }
    // 敌方子弹
    for (const b of G.ebul) {
      const pu = b.mine ? 1 + Math.sin(b.t * 6) * 0.2 : 1;
      drawGlow(ctx, b.x, b.y, b.r * 4.6 * pu, b.color, 0.9);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.5, 0, U.TAU); ctx.fill();
      if (b.mine) {
        ctx.strokeStyle = b.color; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.5 * pu, 0, U.TAU); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = "source-over";
    // 粒子：烟雾
    for (const p of G.parts) {
      if (p.type !== "smoke") continue;
      const a = (p.life / p.max) * 0.3;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, U.TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 粒子：发光类
    ctx.globalCompositeOperation = "lighter";
    for (const p of G.parts) {
      const k = p.life / p.max;
      if (p.type === "spark") {
        ctx.globalAlpha = k;
        ctx.strokeStyle = p.color; ctx.lineWidth = p.size;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
      } else if (p.type === "flash") {
        drawGlow(ctx, p.x, p.y, p.size * (1.6 - k * 0.6), p.color, k);
      } else if (p.type === "ring") {
        ctx.globalAlpha = k * 0.8;
        ctx.strokeStyle = p.color; ctx.lineWidth = p.width * k + 0.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, U.TAU); ctx.stroke();
      } else if (p.type === "flame") {
        drawGlow(ctx, p.x, p.y, p.size * 2.4 * k, p.color, k * 0.7);
      } else if (p.type === "debris") {
        ctx.globalAlpha = k;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    // 浮动文字
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const t of G.texts) {
      const k = t.life / t.max;
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.font = `bold ${t.size}px 'Segoe UI','Microsoft YaHei',sans-serif`;
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillText(t.txt, t.x + 1, t.y + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.txt, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  };
})();