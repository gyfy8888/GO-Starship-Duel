/* 星舰对决 - 主循环 / 输入 / 碰撞 / HUD / 菜单流程 */
(function () {
  const U = SSB.U, G = SSB.G, E = SSB.E, A = SSB.Audio, W = SSB.W, BG = SSB.BG;
  const VW = G.VW, VH = G.VH;
  const Game = {};
  SSB.Game = Game;

  /* ---------- 画布与舞台 ---------- */
  const cv = document.getElementById("cv");
  const ctx = cv.getContext("2d");
  const stage = document.getElementById("stage");
  let dpr = 1, winW = 0, winH = 0, scale = 1, stX = 0, stY = 0;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    winW = window.innerWidth; winH = window.innerHeight;
    cv.width = Math.round(winW * dpr); cv.height = Math.round(winH * dpr);
    scale = Math.min(winW / VW, winH / VH);
    const sw = VW * scale, sh = VH * scale;
    stX = (winW - sw) / 2; stY = (winH - sh) / 2;
    stage.style.left = stX + "px"; stage.style.top = stY + "px";
    stage.style.width = sw + "px"; stage.style.height = sh + "px";
    stage.style.fontSize = (16 * scale) + "px";
    BG.init(winW, winH);
  }
  window.addEventListener("resize", resize);

  /* ---------- DOM 引用 ---------- */
  const $ = id => document.getElementById(id);
  const dom = {
    hud: $("hud"), score: $("hudScore"), hi: $("hudHi"), wave: $("hudWave"), mult: $("hudMult"),
    hull: $("hullfill"), shield: $("shieldfill"), od: $("odfill"), odBar: null,
    bombs: $("hudBombs"), weapon: $("hudWeapon"), combo: $("combo"), comboNum: $("comboNum"),
    bossbar: $("bossbar"), bossname: $("bossname"), bossfill: $("bossfill"),
    banner: $("banner"), bosswarn: $("bosswarn"), odflash: $("odflash"),
    bombBtn: $("bombBtn"), bombBtnN: $("bombBtnN"), pauseBtn: $("pauseBtn"),
    menu: $("menu"), pause: $("pause"), upgrade: $("upgrade"), gameover: $("gameover"),
    settings: $("settings"), help: $("help"),
    menuBest: $("menuBest"), menuKills: $("menuKills"), ships: $("ships"),
    upCards: $("upCards"), goScore: $("goScore"), goStats: $("goStats"), newRecord: $("newRecord"),
    pauseStats: $("pauseStats")
  };
  dom.odBar = dom.od.parentElement;

  /* ---------- 输入 ---------- */
  const input = Game.input = { mode: "keys", left: false, right: false, up: false, down: false, focus: false, px: VW / 2, py: VH - 110 };
  const KEYMAP = {
    ArrowLeft: "left", a: "left", A: "left",
    ArrowRight: "right", d: "right", D: "right",
    ArrowUp: "up", w: "up", W: "up",
    ArrowDown: "down", s: "down", S: "down"
  };
  let audioStarted = false;
  function ensureAudio() {
    if (!audioStarted) {
      audioStarted = true;
      A.init();
      A.music(G.state === "menu" ? "menu" : "combat");
    } else A.init();
  }

  window.addEventListener("keydown", e => {
    ensureAudio();
    if (KEYMAP[e.key] !== undefined) {
      input[KEYMAP[e.key]] = true;
      input.mode = "keys";
      e.preventDefault();
    }
    if (e.key === "Shift") input.focus = true;
    if (e.key === " ") {
      e.preventDefault();
      if (G.state === "playing") E.bomb();
      else if (G.state === "menu") startGame();
    }
    if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (G.state === "playing") pauseGame();
      else if (G.state === "paused") resumeGame();
    }
    if (e.key === "m" || e.key === "M") A.toggleMute();
    if (e.key === "Enter" && G.state === "menu") startGame();
  });
  window.addEventListener("keyup", e => {
    if (KEYMAP[e.key] !== undefined) input[KEYMAP[e.key]] = false;
    if (e.key === "Shift") input.focus = false;
  });

  function toVirtual(cx, cy) {
    return { x: (cx - stX) / scale, y: (cy - stY) / scale };
  }
  window.addEventListener("pointermove", e => {
    if (G.state !== "playing") return;
    if (e.pointerType === "mouse") {
      if (e.clientX >= stX && e.clientX <= stX + VW * scale && e.clientY >= stY && e.clientY <= stY + VH * scale) {
        input.mode = "mouse";
        const v = toVirtual(e.clientX, e.clientY);
        input.px = v.x; input.py = v.y;
      }
    } else if (e.pointerType === "touch" && input.mode === "touch") {
      const v = toVirtual(e.clientX, e.clientY);
      input.px = v.x; input.py = v.y;
    }
  });
  stage.addEventListener("pointerdown", e => {
    ensureAudio();
    if (G.state !== "playing") return;
    if (e.pointerType === "touch") {
      input.mode = "touch";
      const v = toVirtual(e.clientX, e.clientY);
      input.px = v.x; input.py = v.y;
      e.preventDefault();
    } else if (e.button === 2) {
      E.bomb();
    } else {
      input.mode = "mouse";
      const v = toVirtual(e.clientX, e.clientY);
      input.px = v.x; input.py = v.y;
    }
  });
  stage.addEventListener("contextmenu", e => e.preventDefault());
  if ("ontouchstart" in window || navigator.maxTouchPoints > 0) document.body.classList.add("touch");

  dom.bombBtn.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); ensureAudio(); E.bomb(); });
  dom.pauseBtn.addEventListener("click", () => { ensureAudio(); if (G.state === "playing") pauseGame(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && G.state === "playing") pauseGame();
  });

  /* ---------- 持久化 ---------- */
  let best = U.store.get("best", 0);
  let totalKills = U.store.get("totalKills", 0);
  const savedSettings = U.store.get("settings", { music: 0.6, sfx: 0.8, shake: true, quality: true });
  A.vols.music = savedSettings.music; A.vols.sfx = savedSettings.sfx;
  G.shakeOn = savedSettings.shake;
  G.quality = savedSettings.quality ? "high" : "low";
  function saveSettings() {
    U.store.set("settings", { music: A.vols.music, sfx: A.vols.sfx, shake: G.shakeOn, quality: G.quality === "high" });
  }

  /* ----------  HUD ---------- */
  const hudCache = {};
  function setText(el, key, val) {
    if (hudCache[key] !== val) { hudCache[key] = val; el.textContent = val; }
  }
  function updateHUD() {
    const p = G.player;
    setText(dom.score, "score", U.fmt(G.score));
    setText(dom.hi, "hi", "HI " + U.fmt(Math.max(best, G.score)));
    setText(dom.wave, "wave", "WAVE " + G.wave);
    setText(dom.mult, "mult", "×" + G.mult.toFixed(1));
    dom.mult.classList.toggle("hot", G.mult >= 2.5);
    if (p) {
      dom.hull.style.width = Math.max(0, p.hp / p.maxHp * 100) + "%";
      dom.hull.classList.toggle("low", p.hp / p.maxHp < 0.3);
      dom.shield.style.width = Math.max(0, p.shield / p.maxShield * 100) + "%";
      dom.od.style.width = (G.odActive > 0 ? 100 : G.od * 100) + "%";
      dom.odBar.classList.toggle("full", G.od > 0.85 || G.odActive > 0);
      setText(dom.bombs, "bombs", "💣".repeat(p.bombs) || "—");
      setText(dom.bombBtnN, "bombN", p.bombs);
      let wt = "火力 LV" + p.weapon;
      if (G.drv.missile > 0) wt += " · 导弹 LV" + G.drv.missile;
      setText(dom.weapon, "weapon", wt);
    }
    if (G.combo >= 5) {
      dom.combo.classList.remove("hidden");
      setText(dom.comboNum, "combo", G.combo);
    } else dom.combo.classList.add("hidden");
    if (G.boss) dom.bossfill.style.width = Math.max(0, G.boss.hp / G.boss.maxHp * 100) + "%";
  }

  let bannerTimer = null;
  Game.showBanner = function (main, sub) {
    dom.banner.innerHTML = main + (sub ? '<span class="sub">' + sub + "</span>" : "");
    dom.banner.classList.remove("hidden");
    dom.banner.style.animation = "none";
    void dom.banner.offsetWidth;
    dom.banner.style.animation = "";
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => dom.banner.classList.add("hidden"), 2200);
  };
  Game.showBossWarn = function (on) { dom.bosswarn.classList.toggle("hidden", !on); };
  Game.showBossBar = function (name) {
    dom.bossname.textContent = name;
    dom.bossbar.classList.remove("hidden");
    dom.bossfill.style.width = "100%";
  };
  Game.hideBossBar = function () { dom.bossbar.classList.add("hidden"); };
  Game.setOdFlash = function (on) { dom.odflash.classList.toggle("on", on); };

  /* ---------- 流程 ---------- */
  function resetRun() {
    G.enemies.length = 0; G.pbul.length = 0; G.ebul.length = 0;
    G.pows.length = 0; G.parts.length = 0; G.texts.length = 0;
    G.boss = null;
    G.score = 0; G.combo = 0; G.maxCombo = 0; G.comboT = 0; G.mult = 1;
    G.kills = 0; G.graze = 0; G.shots = 0; G.hits = 0; G.runTime = 0;
    G.od = 0; G.odActive = 0; G.shake = 0; G.flash = 0; G.hitstop = 0;
    G.timeScale = 1; G.tsTarget = 1; G.tsHold = 0; G.deathT = 0;
    G.interT = 0; G.bossWarnT = 0;
    G.hi = best;
    for (const k in hudCache) delete hudCache[k];
    Game.hideBossBar(); Game.showBossWarn(false); Game.setOdFlash(false);
    dom.combo.classList.add("hidden");
  }

  let selectedShip = U.store.get("ship", "gale");
  if (!E.SHIPS[selectedShip]) selectedShip = "gale";
  let runStartBest = 0;

  function startGame() {
    ensureAudio();
    resetRun();
    E.makePlayer(selectedShip);
    G.state = "playing";
    runStartBest = best;
    hideAllOverlays();
    A.music("combat");
    W.startWave(1);
    A.sfx("select");
  }
  Game.start = startGame;

  function pauseGame() {
    if (G.state !== "playing") return;
    G.state = "paused";
    dom.pauseStats.innerHTML =
      "得分 " + U.fmt(G.score) + "　·　第 " + G.wave + " 波<br>击坠 " + G.kills + "　·　擦弹 " + G.graze;
    dom.pause.classList.remove("hidden");
    A.sfx("ui");
  }
  function resumeGame() {
    if (G.state !== "paused") return;
    G.state = "playing";
    dom.pause.classList.add("hidden");
    A.sfx("ui");
  }
  Game.pause = pauseGame; Game.resume = resumeGame;

  function toMenu() {
    G.state = "menu";
    hideAllOverlays();
    dom.menu.classList.remove("hidden");
    dom.menuBest.textContent = U.fmt(best);
    dom.menuKills.textContent = U.fmt(totalKills);
    A.music("menu");
    Game.hideBossBar(); Game.showBossWarn(false); Game.setOdFlash(false);
  }
  Game.toMenu = toMenu;

  function hideAllOverlays() {
    for (const k of ["menu", "pause", "upgrade", "gameover", "settings", "help"]) dom[k].classList.add("hidden");
  }

  function gameOver() {
    G.state = "gameover";
    const isRecord = G.score > runStartBest && G.score > 0;
    if (G.score > best) { best = G.score; U.store.set("best", best); }
    totalKills += G.kills;
    U.store.set("totalKills", totalKills);
    dom.newRecord.classList.toggle("hidden", !isRecord);
    dom.goScore.textContent = U.fmt(G.score);
    const acc = G.shots > 0 ? Math.min(100, Math.round(G.hits / G.shots * 100)) : 0;
    const mm = Math.floor(G.runTime / 60), ss = Math.floor(G.runTime % 60);
    dom.goStats.innerHTML = [
      ["抵达波次", G.wave], ["击坠数", G.kills],
      ["擦弹数", G.graze], ["最大连击", G.maxCombo],
      ["命中率", acc + "%"], ["存活时间", mm + ":" + String(ss).padStart(2, "0")]
    ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("");
    dom.gameover.classList.remove("hidden");
    A.music("menu");
    if (isRecord) A.sfx("extend");
  }

  /* ---------- 强化选择 ---------- */
  function showUpgrade() {
    G.state = "upgrade";
    const choices = W.rollUpgrades();
    dom.upCards.innerHTML = "";
    choices.forEach(ch => {
      const d = ch.def;
      const card = document.createElement("div");
      card.className = "up-card";
      card.innerHTML =
        `<div class="ic">${d.ic}</div><div class="nm">${d.nm}</div>` +
        `<div class="rr ${d.rr}">${W.RN[d.rr]}</div><div class="ds">${d.ds}</div>` +
        (d.id !== "supply" ? `<div class="lv">当前 ${ch.cur} / ${d.max} 级</div>` : "");
      card.addEventListener("click", () => {
        W.applyChoice(d);
        dom.upgrade.classList.add("hidden");
        G.state = "playing";
        W.startWave(G.wave + 1);
      });
      dom.upCards.appendChild(card);
    });
    dom.upgrade.classList.remove("hidden");
    A.sfx("power");
  }

  /* ---------- 碰撞 ---------- */
  function collisions() {
    const p = G.player;
    // 玩家子弹 → 敌机 / 旗舰
    for (let i = G.pbul.length - 1; i >= 0; i--) {
      const b = G.pbul[i];
      if (b.dead) continue;
      let consumed = false;
      for (const e of G.enemies) {
        if (e.dead) continue;
        if (b.hitList && b.hitList.includes(e)) continue;
        const rr = b.r + e.r;
        if (U.dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          const crit = G.drv.crit > 0 && U.chance(G.drv.crit);
          E.damageEnemy(e, b.dmg * (crit ? 2 : 1));
          E.addSpark(b.x, b.y, crit ? "#ffd76a" : b.color, crit ? 8 : 3);
          if (crit) E.addText(e.x, e.y - e.r - 12, "暴击", "#ffd76a", 11);
          if (b.pierce > 0) {
            b.pierce--;
            (b.hitList || (b.hitList = [])).push(e);
          } else { b.dead = true; consumed = true; break; }
        }
      }
      if (consumed) continue;
      const bo = G.boss;
      if (bo && !bo.dying && !bo.entering) {
        const rr = b.r + bo.r;
        if (U.dist2(b.x, b.y, bo.x, bo.y) < rr * rr) {
          const crit = G.drv.crit > 0 && U.chance(G.drv.crit);
          E.damageBoss(b.dmg * (crit ? 2 : 1));
          E.addSpark(b.x, b.y, crit ? "#ffd76a" : b.color, 3);
          A.sfx("hit");
          b.dead = true;
        }
      }
    }
    if (!p || p.dead) return;
    // 敌弹 → 玩家（命中 / 擦弹）
    const gr2 = p.grazeR * p.grazeR;
    for (const b of G.ebul) {
      if (b.dead) continue;
      const d2 = U.dist2(b.x, b.y, p.x, p.y);
      const hr = b.r + p.r;
      if (d2 < hr * hr) {
        if (p.inv <= 0) {
          b.dead = true;
          E.damagePlayer(b.dmg);
          E.addSpark(b.x, b.y, b.color, 6);
        }
      } else if (!b.grazed && d2 < gr2 && p.inv <= 0) {
        b.grazed = true;
        G.graze++;
        G.od = Math.min(1, G.od + G.drv.odGain);
        E.addScore(10, 0, 0, false);
        E.addSpark(b.x, b.y, "#ffffff", 2);
        A.sfx("graze");
      }
    }
    // 敌机机体 → 玩家
    for (const e of G.enemies) {
      if (e.dead) continue;
      const rr = e.r + 12;
      if (U.dist2(e.x, e.y, p.x, p.y) < rr * rr) {
        if (e.type === "tank") { E.damagePlayer(40); E.damageEnemy(e, 40); }
        else { E.damagePlayer(e.type === "kamikaze" ? 26 : 30); E.killEnemy(e); }
      }
    }
    const bo = G.boss;
    if (bo && !bo.dying && !bo.entering) {
      const rr = bo.r + 8;
      if (U.dist2(bo.x, bo.y, p.x, p.y) < rr * rr) E.damagePlayer(45);
    }
    // 补给拾取
    for (const o of G.pows) {
      if (o.dead) continue;
      if (U.dist2(o.x, o.y, p.x, p.y) < 26 * 26) E.collectPow(o);
    }
  }

  /* ---------- 主循环 ---------- */
  let lastT = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    let dtReal = (now - lastT) / 1000;
    lastT = now;
    if (dtReal < 0) dtReal = 0;
    if (dtReal > 0.05) dtReal = 0.05;
    G.time += dtReal;

    // 时间缩放（慢镜头）
    if (G.tsHold > 0) { G.tsHold -= dtReal; if (G.tsHold <= 0) G.tsTarget = 1; }
    G.timeScale = U.lerp(G.timeScale, G.tsTarget, 1 - Math.exp(-dtReal * 8));
    let dt = dtReal * G.timeScale;
    const frozen = G.hitstop > 0;
    if (frozen) { G.hitstop -= dtReal; dt = 0; }

    const inWorld = G.state === "playing" || G.state === "paused" || G.state === "upgrade" || G.state === "gameover";
    // 背景
    let bgSpeed = 40, warp = 0;
    if (G.state === "playing") {
      bgSpeed = 95;
      if (G.interT > 0) warp = 0.7;
      else if (G.odActive > 0) warp = 0.22;
      else if (G.bossWarnT > 0) warp = 0.35;
    }
    BG.update(dtReal, bgSpeed, warp);

    if (G.state === "playing" && !frozen) {
      G.runTime += dt;
      // 连击衰减
      if (G.combo > 0) {
        G.comboT -= dt;
        if (G.comboT <= 0) { G.combo = 0; G.mult = 1; }
      }
      W.update(dt);
      E.updatePlayer(dt);
      E.updateEnemies(dt);
      E.updateBoss(dt);
      E.updateBullets(dt);
      E.updatePows(dt);
      collisions();
      // 波次推进
      if (!G.player.dead) {
        if (W.cleared() && G.interT <= 0) { W.started = false; G.interT = 2.0; }
        if (G.interT > 0) {
          G.interT -= dt;
          if (G.interT <= 0) {
            if (G.wave % 3 === 0) showUpgrade();
            else W.startWave(G.wave + 1);
          }
        }
      }
      // 死亡结算
      if (G.player.dead && G.deathT > 0) {
        G.deathT -= dtReal;
        if (G.deathT <= 0) gameOver();
      }
    }
    if (inWorld && !frozen && G.state !== "paused" && G.state !== "upgrade") {
      E.updateParts(dt);
    } else if (G.state === "paused" || G.state === "upgrade") {
      // 冻结
    } else if (G.state === "menu") {
      E.updateParts(dtReal);
    }
    G.flash = Math.max(0, G.flash - dtReal * 2.4);
    G.shake = Math.max(0, G.shake - dtReal * 2.6);

    /* ---- 绘制 ---- */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    BG.draw(ctx, winW, winH, warp);
    if (inWorld) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(stX, stY, VW * scale, VH * scale);
      ctx.clip();
      let sx = 0, sy = 0;
      if (G.shakeOn && G.shake > 0) {
        const m = G.shake * G.shake * 11;
        sx = U.rand(-m, m); sy = U.rand(-m, m);
      }
      ctx.translate(stX + sx * scale, stY + sy * scale);
      ctx.scale(scale, scale);
      E.drawWorld(ctx);
      if (G.flash > 0) {
        ctx.globalAlpha = Math.min(0.85, G.flash);
        ctx.fillStyle = G.flashColor;
        ctx.fillRect(-20, -20, VW + 40, VH + 40);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      // 战场边框
      ctx.strokeStyle = "rgba(90,170,255,0.35)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(stX + 0.5, stY + 0.5, VW * scale - 1, VH * scale - 1);
      ctx.strokeStyle = "rgba(130,220,255,0.9)";
      ctx.lineWidth = 2;
      const L = 18 * scale;
      ctx.beginPath();
      ctx.moveTo(stX, stY + L); ctx.lineTo(stX, stY); ctx.lineTo(stX + L, stY);
      ctx.moveTo(stX + VW * scale - L, stY); ctx.lineTo(stX + VW * scale, stY); ctx.lineTo(stX + VW * scale, stY + L);
      ctx.moveTo(stX, stY + VH * scale - L); ctx.lineTo(stX, stY + VH * scale); ctx.lineTo(stX + L, stY + VH * scale);
      ctx.moveTo(stX + VW * scale - L, stY + VH * scale); ctx.lineTo(stX + VW * scale, stY + VH * scale); ctx.lineTo(stX + VW * scale, stY + VH * scale - L);
      ctx.stroke();
      updateHUD();
    }
    dom.hud.style.display = G.state === "menu" ? "none" : "";
    dom.pauseBtn.style.display = G.state === "playing" ? "" : "none";
    dom.bombBtn.style.display = G.state === "playing" && document.body.classList.contains("touch") ? "block" : "none";
  }

  /* ---------- 菜单构建 ---------- */
  function buildShips() {
    dom.ships.innerHTML = "";
    for (const id in E.SHIPS) {
      const s = E.SHIPS[id];
      const card = document.createElement("div");
      card.className = "ship-card" + (id === selectedShip ? " sel" : "");
      const cvs = document.createElement("canvas");
      cvs.width = 176; cvs.height = 176;
      const c2 = cvs.getContext("2d");
      c2.scale(2, 2);
      E.drawShipIcon(c2, id, 88);
      card.appendChild(cvs);
      const info = document.createElement("div");
      info.innerHTML =
        `<div class="ship-name">${s.name}</div><div class="ship-role">${s.role}</div>` +
        Object.entries(s.stats).map(([k, v]) => `<div class="ship-stat"><span>${k}</span><i style="--v:${Math.round(v * 100)}%"></i></div>`).join("") +
        `<div class="ship-desc">${s.desc}</div>`;
      card.appendChild(info);
      card.addEventListener("click", () => {
        ensureAudio();
        selectedShip = id;
        U.store.set("ship", id);
        document.querySelectorAll(".ship-card").forEach(c => c.classList.remove("sel"));
        card.classList.add("sel");
        A.sfx("ui");
      });
      dom.ships.appendChild(card);
    }
  }

  /* ---------- 设置 / 说明 ---------- */
  let settingsReturn = "menu";
  function openSettings(from) {
    settingsReturn = from;
    dom.settings.classList.remove("hidden");
    $("setMusic").value = Math.round(A.vols.music * 100);
    $("setMusicV").textContent = Math.round(A.vols.music * 100);
    $("setSfx").value = Math.round(A.vols.sfx * 100);
    $("setSfxV").textContent = Math.round(A.vols.sfx * 100);
    $("setShake").classList.toggle("on", G.shakeOn);
    $("setShake").textContent = G.shakeOn ? "开" : "关";
    $("setQuality").classList.toggle("on", G.quality === "high");
    $("setQuality").textContent = G.quality === "high" ? "开" : "关";
    A.sfx("ui");
  }
  $("setMusic").addEventListener("input", e => {
    A.setVol("music", e.target.value / 100);
    $("setMusicV").textContent = e.target.value;
    saveSettings();
  });
  $("setSfx").addEventListener("input", e => {
    A.setVol("sfx", e.target.value / 100);
    $("setSfxV").textContent = e.target.value;
    saveSettings();
  });
  $("setShake").addEventListener("click", () => {
    G.shakeOn = !G.shakeOn;
    $("setShake").classList.toggle("on", G.shakeOn);
    $("setShake").textContent = G.shakeOn ? "开" : "关";
    saveSettings(); A.sfx("ui");
  });
  $("setQuality").addEventListener("click", () => {
    G.quality = G.quality === "high" ? "low" : "high";
    $("setQuality").classList.toggle("on", G.quality === "high");
    $("setQuality").textContent = G.quality === "high" ? "开" : "关";
    saveSettings(); A.sfx("ui");
  });
  $("btnSettingsBack").addEventListener("click", () => {
    dom.settings.classList.add("hidden");
    A.sfx("ui");
  });

  /* ---------- 按钮 ---------- */
  $("btnStart").addEventListener("click", startGame);
  $("btnHelp").addEventListener("click", () => { ensureAudio(); dom.help.classList.remove("hidden"); A.sfx("ui"); });
  $("btnHelpBack").addEventListener("click", () => { dom.help.classList.add("hidden"); A.sfx("ui"); });
  $("btnSettings").addEventListener("click", () => { ensureAudio(); openSettings("menu"); });
  $("btnResume").addEventListener("click", resumeGame);
  $("btnPauseSettings").addEventListener("click", () => openSettings("pause"));
  $("btnQuit").addEventListener("click", () => { dom.pause.classList.add("hidden"); toMenu(); });
  $("btnRetry").addEventListener("click", startGame);
  $("btnMenu").addEventListener("click", toMenu);

  /* ---------- 启动 ---------- */
  resize();
  buildShips();
  dom.menuBest.textContent = U.fmt(best);
  dom.menuKills.textContent = U.fmt(totalKills);
  Game._frame = loop; // 帧驱动钩子（自动化测试用）
  requestAnimationFrame(loop);
})();