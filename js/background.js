/* 星舰对决 - 深空背景：视差星野 / 星云 / 行星 / 曲率航行 */
(function () {
  const U = SSB.U;
  const BG = { stars: [], nebulas: [], planet: null, planetT: 8, w: 0, h: 0, scroll: 0 };
  SSB.BG = BG;

  BG.init = function (w, h) {
    BG.w = w; BG.h = h;
    BG.stars = [];
    const n = Math.floor(w * h / 3800);
    for (let i = 0; i < n; i++) {
      const layer = Math.random();
      BG.stars.push({
        x: Math.random() * w, y: Math.random() * h,
        z: layer < 0.5 ? 0.25 : layer < 0.85 ? 0.55 : 1,
        r: layer < 0.5 ? U.rand(0.4, 0.9) : layer < 0.85 ? U.rand(0.7, 1.4) : U.rand(1.1, 2.1),
        tw: Math.random() * U.TAU,
        hue: U.pick(["#cfe6ff", "#ffffff", "#ffd9b0", "#b0d4ff", "#ffc4e8"])
      });
    }
    BG.nebulas = [makeNebula(w, h, ["#1b2a6b", "#3b1b6b", "#0e3a5c"]), makeNebula(w, h, ["#4a1450", "#123a63", "#251a5e"])];
    BG.nebulaY = [U.rand(-h * 0.3, 0), U.rand(-h * 0.3, 0)];
  };

  function makeNebula(w, h, colors) {
    const c = document.createElement("canvas");
    const s = 0.5; // 半分辨率生成，绘制时放大
    c.width = Math.max(2, w * s); c.height = Math.max(2, h * 1.4 * s);
    const g = c.getContext("2d");
    for (let i = 0; i < 16; i++) {
      const x = Math.random() * c.width, y = Math.random() * c.height;
      const r = U.rand(c.width * 0.12, c.width * 0.42);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const col = U.pick(colors);
      gr.addColorStop(0, col + "55");
      gr.addColorStop(0.6, col + "22");
      gr.addColorStop(1, col + "00");
      g.fillStyle = gr;
      g.fillRect(0, 0, c.width, c.height);
    }
    return c;
  }

  function makePlanet(w, h) {
    const r = U.rand(50, 130);
    const c = document.createElement("canvas");
    c.width = c.height = r * 2 + 60;
    const g = c.getContext("2d");
    const cx = c.width / 2, cy = c.height / 2;
    const hue = U.pick([[210, 260], [160, 200], [20, 45], [280, 330]]);
    const base = `hsl(${U.rand(hue[0], hue[1])},55%,38%)`;
    const dark = `hsl(${U.rand(hue[0], hue[1])},60%,10%)`;
    // 光晕
    let gr = g.createRadialGradient(cx, cy, r * 0.8, cx, cy, r + 28);
    gr.addColorStop(0, base.replace("38%", "50%").replace(")", ",0.25)").replace("hsl", "hsla"));
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    // 球体
    gr = g.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.1, cx, cy, r);
    gr.addColorStop(0, base);
    gr.addColorStop(0.75, dark);
    gr.addColorStop(1, "#02030a");
    g.fillStyle = gr;
    g.beginPath(); g.arc(cx, cy, r, 0, U.TAU); g.fill();
    // 表面条带
    g.save();
    g.beginPath(); g.arc(cx, cy, r, 0, U.TAU); g.clip();
    g.globalAlpha = 0.16;
    for (let i = 0; i < 6; i++) {
      g.fillStyle = i % 2 ? "#ffffff" : "#000000";
      const y = cy - r + (i + U.rand(0.1, 0.8)) * (r * 2 / 6);
      g.fillRect(cx - r, y, r * 2, U.rand(3, r * 0.16));
    }
    g.restore();
    // 光环
    if (U.chance(0.5)) {
      g.save();
      g.translate(cx, cy); g.rotate(U.rand(-0.5, 0.5)); g.scale(1, 0.28);
      g.strokeStyle = "rgba(180,200,255,0.35)"; g.lineWidth = r * 0.14;
      g.beginPath(); g.arc(0, 0, r * 1.55, 0, U.TAU); g.stroke();
      g.strokeStyle = "rgba(140,170,230,0.18)"; g.lineWidth = r * 0.3;
      g.beginPath(); g.arc(0, 0, r * 1.85, 0, U.TAU); g.stroke();
      g.restore();
    }
    return { img: c, x: U.rand(w * 0.1, w * 0.9), y: -c.height, vy: U.rand(7, 14), r };
  }

  BG.update = function (dt, speed, warp) {
    const h = BG.h;
    BG.scroll += dt * speed;
    for (const s of BG.stars) {
      s.y += dt * speed * s.z * (1 + warp * 7);
      s.tw += dt * 3;
      if (s.y > h + 4) { s.y = -4; s.x = Math.random() * BG.w; }
    }
    for (let i = 0; i < 2; i++) {
      BG.nebulaY[i] += dt * speed * (0.1 + i * 0.06);
      const nh = BG.nebulas[i].height * 2;
      if (BG.nebulaY[i] > h) BG.nebulaY[i] = -nh + h * 0.2;
    }
    BG.planetT -= dt;
    if (!BG.planet && BG.planetT <= 0) {
      BG.planet = makePlanet(BG.w, h);
      BG.planetT = U.rand(30, 55);
    }
    if (BG.planet) {
      BG.planet.y += dt * (BG.planet.vy + speed * 0.12);
      if (BG.planet.y > h + BG.planet.img.height) BG.planet = null;
    }
  };

  BG.draw = function (ctx, w, h, warp) {
    ctx.fillStyle = "#03040a";
    ctx.fillRect(0, 0, w, h);
    // 星云
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 2; i++) {
      const img = BG.nebulas[i];
      const y = BG.nebulaY[i];
      ctx.globalAlpha = 0.85;
      ctx.drawImage(img, 0, y, w, img.height * 2);
      ctx.drawImage(img, 0, y - img.height * 2, w, img.height * 2);
    }
    ctx.restore();
    // 行星
    if (BG.planet) {
      const p = BG.planet;
      ctx.drawImage(p.img, p.x - p.img.width / 2, p.y);
    }
    // 星星
    for (const s of BG.stars) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(s.tw)) * s.z;
      ctx.globalAlpha = a;
      ctx.fillStyle = s.hue;
      if (warp > 0.05 && s.z > 0.5) {
        const len = s.z * warp * 46;
        ctx.fillRect(s.x, s.y - len, s.r * 0.9, len + s.r);
      } else {
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
    }
    ctx.globalAlpha = 1;
  };
})();