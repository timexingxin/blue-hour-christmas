/**
 * Blue Hour — Couture Detail Layer (Canvas2D, projected from the same 3D camera as WebGL).
 *
 *  · True 3D perspective silk ribbon strip with midnight-velvet fill & twin champagne-gold borders
 *  · 240 twinkling micro fairy-lights (warm champagne, ice-blue, arctic teal, pearl rose)
 *  · 68 blown-glass jewel baubles with multi-point specular reflections & roaming glints
 *  · Luminous concentric starlight base sanctuary + 12 hovering faceted ice prisms (zero flat boxes)
 *  · Delicate tight celestial ring cradling the faceted 5-point crystal star
 *  · Dual-flank cinematic fireworks (Cascading Gold-Ice Willow, Double-Core Chrysanthemum, Starburst)
 *  · Six-armed ice-crystal snowflakes with depth of field
 */
(function (global) {
  "use strict";

  const TAU = Math.PI * 2;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function easeOutBack(t) {
    t = clamp(t, 0, 1);
    const c1 = 1.45;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  function hash1(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function randRange(a, b) {
    return a + Math.random() * (b - a);
  }
  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  function rgba(c, a) {
    return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${clamp(a, 0, 1).toFixed(3)})`;
  }

  /* =========================================================
     Pre-rendered High-Craft Sprites
     ========================================================= */
  function glowSprite(c) {
    const S = 64;
    const cv = makeCanvas(S, S);
    const x = cv.getContext("2d");
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.14, `rgba(${c[0]},${c[1]},${c[2]},0.92)`);
    g.addColorStop(0.40, `rgba(${c[0]},${c[1]},${c[2]},0.26)`);
    g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return cv;
  }

  // Couture blown-glass jewel bauble: deep metallic core, dual warm/cool env reflection, fine gold/silver crown cap
  function baubleSprite(hi, base, dark, rimCol, warmCap) {
    const S = 96;
    const cv = makeCanvas(S, S);
    const x = cv.getContext("2d");
    const R = S * 0.39;
    const cx = S / 2;
    const cy = S / 2 + 3;

    // Deep glossy spherical body
    const body = x.createRadialGradient(cx - R * 0.34, cy - R * 0.38, R * 0.04, cx, cy, R);
    body.addColorStop(0, hi);
    body.addColorStop(0.38, base);
    body.addColorStop(0.84, dark);
    body.addColorStop(1, "#030a18");
    x.fillStyle = body;
    x.beginPath();
    x.arc(cx, cy, R, 0, TAU);
    x.fill();

    // Environment bounce rim on lower-right
    x.globalCompositeOperation = "lighter";
    const rim = x.createRadialGradient(cx + R * 0.44, cy + R * 0.48, 0, cx + R * 0.44, cy + R * 0.48, R * 0.78);
    rim.addColorStop(0, rimCol);
    rim.addColorStop(1, "rgba(120, 200, 255, 0)");
    x.fillStyle = rim;
    x.beginPath();
    x.arc(cx, cy, R, 0, TAU);
    x.fill();

    // Curved window reflection + pinpoint diamond specular
    x.save();
    x.translate(cx - R * 0.34, cy - R * 0.38);
    x.rotate(-0.58);
    const win = x.createRadialGradient(0, 0, 0, 0, 0, R * 0.36);
    win.addColorStop(0, "rgba(255,255,255,0.92)");
    win.addColorStop(0.45, "rgba(240,248,255,0.28)");
    win.addColorStop(1, "rgba(240,248,255,0)");
    x.scale(1, 0.56);
    x.fillStyle = win;
    x.beginPath();
    x.arc(0, 0, R * 0.36, 0, TAU);
    x.fill();
    x.restore();

    // Crisp specular pinpoint + subtle secondary reflection
    x.fillStyle = "rgba(255,255,255,0.98)";
    x.beginPath();
    x.arc(cx - R * 0.40, cy - R * 0.42, R * 0.075, 0, TAU);
    x.fill();
    x.fillStyle = "rgba(255,236,204,0.55)";
    x.beginPath();
    x.arc(cx + R * 0.34, cy + R * 0.24, R * 0.055, 0, TAU);
    x.fill();

    // Fine frosted equatorial shimmer ring
    x.globalCompositeOperation = "source-atop";
    x.strokeStyle = "rgba(245, 250, 255, 0.24)";
    x.lineWidth = 1.1;
    x.beginPath();
    x.ellipse(cx, cy + R * 0.06, R * 0.98, R * 0.22, 0, 0, Math.PI);
    x.stroke();
    x.globalCompositeOperation = "source-over";

    // Delicate metallic crown cap
    const capW = R * 0.32;
    const capG = x.createLinearGradient(cx - capW / 2, 0, cx + capW / 2, 0);
    if (warmCap) {
      capG.addColorStop(0, "#7c6034");
      capG.addColorStop(0.45, "#fff2d0");
      capG.addColorStop(1, "#5c4522");
    } else {
      capG.addColorStop(0, "#5a6e88");
      capG.addColorStop(0.45, "#f0f7ff");
      capG.addColorStop(1, "#465872");
    }
    x.fillStyle = capG;
    x.fillRect(cx - capW / 2, cy - R - 4, capW, 6);
    return cv;
  }

  // Six-armed ice crystal; subtle refined silhouette
  function snowflakeSprite(variant, blurPx) {
    const S = 128;
    const cv = makeCanvas(S, S);
    const x = cv.getContext("2d");
    const draw = (ctx) => {
      ctx.translate(S / 2, S / 2);
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(232, 245, 255, 0.94)";
      const L = S * 0.39;
      const branches = [
        [[0.34, 0.26], [0.56, 0.2], [0.76, 0.12]],
        [[0.42, 0.34], [0.7, 0.16]],
        [[0.28, 0.14], [0.48, 0.28], [0.66, 0.18], [0.84, 0.08]]
      ][variant % 3];
      for (let a = 0; a < 6; a++) {
        ctx.save();
        ctx.rotate((a / 6) * TAU);
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -L);
        ctx.stroke();
        ctx.lineWidth = 1.9;
        branches.forEach(([at, len]) => {
          const y = -L * at;
          const b = L * len;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(-b * 0.82, y - b * 0.62);
          ctx.moveTo(0, y);
          ctx.lineTo(b * 0.82, y - b * 0.62);
          ctx.stroke();
        });
        ctx.restore();
      }
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * TAU;
        const r = L * (variant === 1 ? 0.18 : 0.13);
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
    };
    x.save();
    x.shadowColor = "rgba(130, 200, 255, 0.9)";
    x.shadowBlur = 9;
    if (blurPx) x.filter = `blur(${blurPx}px)`;
    draw(x);
    x.restore();
    return cv;
  }

  /* =========================================================
     Couture Palette & Crystal Sanctuary Geometry
     ========================================================= */
  const BAUBLE_STYLES = [
    ["#fffbf0", "#e6c382", "#4e3412", "rgba(255, 224, 156, 0.45)", true],  // 0: Champagne Gold
    ["#ffffff", "#cde2f7", "#233f64", "rgba(140, 212, 255, 0.46)", false], // 1: Frosted Ice Silver
    ["#d8ecff", "#2566c4", "#06163a", "rgba(100, 194, 255, 0.50)", false], // 2: Midnight Sapphire
    ["#fff2f4", "#e3b2be", "#4e2436", "rgba(255, 204, 216, 0.42)", true],  // 3: Pearl Rose-Frost
    ["#e6fffa", "#58c4cb", "#0c3a4c", "rgba(120, 240, 228, 0.44)", false]  // 4: Arctic Crystal
  ];

  // 12 hovering faceted ice-crystal prisms around the base (replaces flat gift boxes)
  function buildCrystals() {
    const crystals = [];
    const N = 12;
    for (let i = 0; i < N; i++) {
      const ang = (i / N) * TAU + (hash1(i * 5.1) - 0.5) * 0.24;
      const r = 2.68 + hash1(i * 9.3) * 0.62;
      crystals.push({
        ang,
        r,
        h: 0.20 + hash1(i * 3.7) * 0.24,
        w: 0.08 + hash1(i * 7.1) * 0.06,
        yBase: 0.14 + hash1(i * 11.3) * 0.18,
        warm: i % 3 === 0,
        phase: hash1(i * 13.7) * TAU,
        delay: hash1(i * 2.3) * 0.55
      });
    }
    return crystals;
  }

  /* =========================================================
     Detail Layer Controller
     ========================================================= */
  class BlueHourDetails {
    constructor(scene, api) {
      this.s = scene;
      this.api = api;
      this.glow = {
        warm: glowSprite([255, 216, 152]),
        ice: glowSprite([146, 214, 255]),
        gold: glowSprite([250, 212, 134]),
        rose: glowSprite([248, 184, 206]),
        teal: glowSprite([104, 238, 222]),
        violet: glowSprite([178, 154, 255]),
        white: glowSprite([244, 248, 255])
      };
      this.baubleSprites = BAUBLE_STYLES.map((s) => baubleSprite(s[0], s[1], s[2], s[3], s[4]));
      this.flakeSprites = [0, 1, 2].map((v) => snowflakeSprite(v, 0));
      this.flakeSpritesBlur = [0, 1, 2].map((v) => snowflakeSprite(v, 4));

      this.buildBaubles();
      this.buildLights();
      this.crystals = buildCrystals();
      this.buildFlakes();

      this.fireworks = [];
      this.simT = 0;
      this.nextFirework = Infinity;
      this.volleyQueue = [];
      this.lastFwSide = 1;
    }

    buildBaubles() {
      const { coneRadius, TREE_HEIGHT } = this.api;
      const N = 68;
      this.baubles = [];
      for (let i = 0; i < N; i++) {
        const h = 0.05 + 0.84 * Math.pow((i + 0.5) / N, 0.84);
        const y = 0.30 + h * (TREE_HEIGHT - 0.42);
        const ang = i * 2.3999632 + 0.4;
        // Nestle naturally within boughs at varied radial depths
        const r = coneRadius(y) * (0.80 + hash1(i * 6.3) * 0.16) + 0.02;
        const pick = hash1(i * 4.7);
        const style = pick < 0.34 ? 0 : pick < 0.58 ? 1 : pick < 0.78 ? 2 : pick < 0.90 ? 3 : 4;
        this.baubles.push({
          h, y, ang, r,
          size: lerp(0.112, 0.056, h) * (0.78 + hash1(i * 2.1) * 0.38),
          style,
          phase: hash1(i * 7.3) * TAU
        });
      }
    }

    buildLights() {
      const { coneRadius, TREE_HEIGHT } = this.api;
      const N = 240;
      const turns = 6.2;
      this.lights = [];
      const palette = ["gold", "warm", "ice", "warm", "gold", "teal", "rose", "ice"];
      for (let i = 0; i < N; i++) {
        const s = 0.025 + (i / (N - 1)) * 0.92;
        const ang = -s * turns * TAU + 1.3;
        const drape = Math.sin(Math.PI * ((s * turns * 6) % 1));
        const y = 0.38 + s * (TREE_HEIGHT - 0.88) - 0.12 * (1 - s * 0.55) * drape;
        const r = coneRadius(y) * 0.96 + 0.04;
        this.lights.push({ s, x: Math.cos(ang) * r, y, z: Math.sin(ang) * r, kind: palette[i % palette.length], i });
      }
    }

    buildFlakes() {
      this.flakes = [];
      for (let i = 0; i < 20; i++) {
        this.flakes.push(this.newFlake(true));
      }
    }

    newFlake(anywhere) {
      const z = Math.pow(Math.random(), 1.65);
      return {
        x: Math.random(),
        y: anywhere ? Math.random() : -0.08,
        z,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 0.55,
        variant: Math.floor(Math.random() * 3),
        phase: Math.random() * TAU
      };
    }

    /* ---------------- helpers ---------------- */

    focal() {
      return this.s.height / (2 * this.api.TAN_HALF);
    }

    project(x, y, z) {
      return this.api.projectPoint(this.s.viewProj, x, y, z, this.s.width, this.s.height);
    }

    axisDepth(x, z) {
      const m = this.s.viewProj;
      return m[3] * x + m[11] * z;
    }

    grown(h) {
      return smoothstep(0.40 + h * 0.5, 0.56 + h * 0.5, this.s.tl.form);
    }

    /* ---------------- lifecycle ---------------- */

    onReveal() {
      // Immediate balanced twin-flank opening celebration synced to simT
      const base = this.simT;
      this.volleyQueue = [
        { at: base + 0.05, side: 1, forcedType: "chrysanthemum" },
        { at: base + 0.45, side: -1, forcedType: "willow" },
        { at: base + 1.35, side: 1, forcedType: "starburst" }
      ];
      this.nextFirework = base + randRange(3.2, 5.0);
    }

    onReplay() {
      this.volleyQueue = [];
      this.fireworks = [];
      this.nextFirework = Infinity;
    }

    /* ---------------- passes ---------------- */

    drawBackdrop(ctx, t, dt) {
      this.updateFireworks(t, dt);
      if (!this.fireworks.length) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      this.fireworks.forEach((fw) => this.drawFirework(ctx, fw, t));
      ctx.restore();
    }

    drawWorld(ctx, t, star) {
      const s = this.s;
      const tl = s.tl;
      const vis = 1 - s.nebulaBlend;
      if (vis < 0.01) return;

      const f = this.focal();
      ctx.save();

      if (tl.skirt > 0.01) this.drawGroundHalo(ctx, t, tl.skirt * vis);

      const crystals = this.prepareCrystals(vis);
      const ribbonOn = tl.comet > 0.002;
      const lightsOn = tl.form > 0.34;

      // Back half (recessed behind luminous canopy)
      crystals.back.forEach((c) => this.drawCrystal(ctx, c, t));
      if (ribbonOn) this.drawRibbon(ctx, t, f, vis, false);
      if (lightsOn) this.drawLights(ctx, t, f, vis, false);
      if (lightsOn) this.drawBaubles(ctx, t, f, vis, false);

      // Front half
      crystals.front.forEach((c) => this.drawCrystal(ctx, c, t));
      if (ribbonOn) this.drawRibbon(ctx, t, f, vis, true);
      if (lightsOn) this.drawLights(ctx, t, f, vis, true);
      if (lightsOn) this.drawBaubles(ctx, t, f, vis, true);

      if (tl.crownAge > 0.25) this.drawStarRing(ctx, t, star, vis * smoothstep(0.25, 1.4, tl.crownAge));
      ctx.restore();
    }

    drawOverlay(ctx, t, dt) {
      const s = this.s;
      const density = s.tl.snow;
      const W = s.width;
      const H = s.height;
      const unit = clamp(H / 900, 0.58, 1.3);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < this.flakes.length; i++) {
        const fl = this.flakes[i];
        const speed = lerp(0.011, 0.052, fl.z) * (s.reducedMotion ? 0.4 : 1);
        fl.y += speed * dt;
        fl.rot += fl.vr * dt;
        if (fl.y > 1.08) Object.assign(fl, this.newFlake(false));
        const visible = smoothstep(i / this.flakes.length, i / this.flakes.length + 0.08, density);
        if (visible < 0.01) continue;
        const sway = Math.sin(t * 0.5 + fl.phase) * 0.012 * (0.5 + fl.z);
        const px = (fl.x + sway - s.cam.yaw * 0.015 * (0.4 + fl.z)) % 1;
        const x = (px < 0 ? px + 1 : px) * W;
        const y = fl.y * H;
        const size = lerp(8, 38, fl.z * fl.z) * unit;
        const blurred = fl.z > 0.76;
        const img = blurred ? this.flakeSpritesBlur[fl.variant] : this.flakeSprites[fl.variant];
        const a = (blurred ? 0.24 : lerp(0.24, 0.58, fl.z)) * visible;
        ctx.globalAlpha = a;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(fl.rot);
        ctx.drawImage(img, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    /* ---------------- concentric starlight base sanctuary ---------------- */

    drawGroundHalo(ctx, t, a) {
      ctx.globalCompositeOperation = "lighter";
      const ring = (R, y) => {
        const pts = [];
        for (let i = 0; i <= 96; i++) {
          const ang = (i / 96) * TAU;
          const p = this.project(Math.cos(ang) * R, y, Math.sin(ang) * R);
          if (p) pts.push(p);
        }
        return pts;
      };
      const strokePts = (pts) => {
        if (pts.length < 3) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      };

      // Inner champagne-gold stardust halo
      const innerGold = ring(2.85, 0.015);
      ctx.lineWidth = 5;
      ctx.strokeStyle = `rgba(244, 206, 134, ${(0.06 * a).toFixed(3)})`;
      strokePts(innerGold);
      ctx.lineWidth = 0.95;
      ctx.strokeStyle = `rgba(255, 232, 182, ${(0.34 * a).toFixed(3)})`;
      strokePts(innerGold);

      // Middle glacial-blue celestial ring
      const midIce = ring(3.52, 0.01);
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgba(80, 174, 255, ${(0.045 * a).toFixed(3)})`;
      strokePts(midIce);
      ctx.lineWidth = 0.95;
      ctx.strokeStyle = `rgba(176, 228, 255, ${(0.28 * a).toFixed(3)})`;
      strokePts(midIce);

      // Outer whisper ring
      const outer = ring(4.18, 0.01);
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = `rgba(150, 210, 255, ${(0.14 * a).toFixed(3)})`;
      strokePts(outer);

      // Delicate rotating astronomical ticks
      ctx.lineWidth = 0.75;
      const spin = t * 0.055;
      for (let i = 0; i < 72; i++) {
        const ang = (i / 72) * TAU + spin;
        const long = i % 6 === 0;
        const r0 = 3.60;
        const r1 = long ? 3.88 : 3.72;
        const p0 = this.project(Math.cos(ang) * r0, 0.01, Math.sin(ang) * r0);
        const p1 = this.project(Math.cos(ang) * r1, 0.01, Math.sin(ang) * r1);
        if (!p0 || !p1) continue;
        ctx.strokeStyle = long
          ? `rgba(250, 224, 176, ${(0.30 * a).toFixed(3)})`
          : `rgba(158, 218, 255, ${(0.14 * a).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }

      // Orbiting starlight glints
      for (let k = 0; k < 4; k++) {
        const ang = t * (0.20 + k * 0.04) + (k * TAU) / 4;
        const rad = k % 2 === 0 ? 2.85 : 3.52;
        const p = this.project(Math.cos(ang) * rad, 0.015, Math.sin(ang) * rad);
        if (!p) continue;
        const sz = k % 2 === 0 ? 20 : 18;
        ctx.globalAlpha = 0.56 * a;
        ctx.drawImage(k % 2 === 0 ? this.glow.gold : this.glow.ice, p.x - sz / 2, p.y - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- floating faceted ice-crystal prisms ---------------- */

    prepareCrystals(vis) {
      const s = this.s;
      const out = { back: [], front: [] };
      const appearBase = s.tl.skirt * smoothstep(0.50, 1.0, s.tl.form);
      if (appearBase < 0.01) return out;

      for (let i = 0; i < this.crystals.length; i++) {
        const c = this.crystals[i];
        const grow = clamp((appearBase - c.delay * 0.35) / 0.65, 0, 1);
        if (grow < 0.01) continue;
        const ang = c.ang + s.tl.form * 0.08;
        const x = Math.cos(ang) * c.r;
        const z = Math.sin(ang) * c.r;
        const pc = this.project(x, c.yBase + c.h * 0.5, z);
        if (!pc) continue;
        const depth = this.axisDepth(x, z);
        const alpha = vis * smoothstep(0, 0.35, grow) * (depth > 0 ? 0.42 : 0.92);
        const item = { c, x, z, grow: easeOutBack(grow), alpha, w: pc.w };
        (depth > 0 ? out.back : out.front).push(item);
      }
      out.back.sort((a, b) => b.w - a.w);
      out.front.sort((a, b) => b.w - a.w);
      return out;
    }

    drawCrystal(ctx, item, t) {
      const { c, x, z, grow, alpha } = item;
      if (alpha < 0.02) return;
      const bob = Math.sin(t * 1.15 + c.phase) * 0.045;
      const yMid = c.yBase * grow + bob + c.h * 0.5 * grow;
      const hh = c.h * 0.52 * grow;
      const hw = c.w * grow;
      const spin = t * 0.42 + c.phase;

      const top = this.project(x, yMid + hh, z);
      const bot = this.project(x, yMid - hh, z);
      const left = this.project(x + Math.cos(spin) * hw, yMid, z + Math.sin(spin) * hw);
      const right = this.project(x - Math.cos(spin) * hw, yMid, z - Math.sin(spin) * hw);
      const frontPt = this.project(x - Math.sin(spin) * hw, yMid, z + Math.cos(spin) * hw);
      if (!top || !bot || !left || !right || !frontPt) return;

      ctx.save();
      // Subtle glow pool on the ice right beneath the hovering crystal
      const floorP = this.project(x, 0.01, z);
      if (floorP) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.24 * alpha;
        const gs = (0.42 * this.focal()) / floorP.w;
        ctx.drawImage(c.warm ? this.glow.gold : this.glow.ice, floorP.x - gs / 2, floorP.y - gs * 0.22, gs, gs * 0.44);
      }

      // Translucent faceted diamond octahedron
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = alpha;
      const litCol = c.warm ? "rgba(255, 228, 174, 0.42)" : "rgba(170, 224, 255, 0.38)";
      const shadeCol = c.warm ? "rgba(186, 146, 94, 0.22)" : "rgba(56, 128, 224, 0.24)";
      const edgeCol = c.warm ? "rgba(255, 244, 214, 0.72)" : "rgba(216, 242, 255, 0.68)";

      const tri = (a, b, d, fill) => {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      tri(top, left, frontPt, litCol);
      tri(top, frontPt, right, shadeCol);
      tri(bot, left, frontPt, shadeCol);
      tri(bot, frontPt, right, litCol);

      ctx.strokeStyle = edgeCol;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(left.x, left.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.lineTo(right.x, right.y);
      ctx.closePath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(frontPt.x, frontPt.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.stroke();

      // Tiny sparkling tip highlight
      const tw = 0.55 + 0.45 * Math.sin(t * 2.4 + c.phase);
      const ts = 9 * tw;
      ctx.globalAlpha = 0.58 * alpha * tw;
      ctx.drawImage(c.warm ? this.glow.gold : this.glow.white, top.x - ts / 2, top.y - ts / 2, ts, ts);
      ctx.restore();
    }

    /* ---------------- couture 3D perspective silk ribbon ---------------- */

    drawRibbon(ctx, t, f, vis, front) {
      const s = this.s;
      const tl = s.tl;
      const sMax = Math.min(tl.comet - 0.012, 0.985);
      if (sMax <= 0.01) return;

      const N = 240;
      const fade = vis * (0.65 + 0.35 * tl.form);
      const samples = new Array(N + 1);

      for (let i = 0; i <= N; i++) {
        const u = (i / N) * sMax;
        const p3 = this.api.ribbonPoint(u, 1, t);
        // Slightly outside the bough envelope so it wraps gracefully like real silk
        p3[0] *= 1.045;
        p3[2] *= 1.045;
        // Ribbon half-height in world space tapers smoothly toward apex
        const halfH = lerp(0.118, 0.036, Math.pow(u, 0.85));
        const pTop = this.project(p3[0], p3[1] + halfH, p3[2]);
        const pBot = this.project(p3[0], p3[1] - halfH, p3[2]);
        const pMid = this.project(p3[0], p3[1], p3[2]);
        if (!pTop || !pBot || !pMid) {
          samples[i] = null;
          continue;
        }
        const depth = this.axisDepth(p3[0], p3[2]);
        samples[i] = { u, pTop, pBot, pMid, depth };
      }

      ctx.save();
      for (let i = 1; i <= N; i++) {
        const a0 = samples[i - 1];
        const a1 = samples[i];
        if (!a0 || !a1) continue;
        const isFront = (a0.depth + a1.depth) * 0.5 < 0;
        if (isFront !== front) continue;

        const u = a1.u;
        const tipFade = smoothstep(0, 0.035, u) * smoothstep(sMax, sMax - 0.045, u);
        // Foreshortening sheen: ribbon glints brightest as it curves across the front face
        const dx = a1.pMid.x - a0.pMid.x;
        const dy = a1.pMid.y - a0.pMid.y;
        const segLen = Math.hypot(dx, dy) + 0.001;
        const facing = clamp(Math.abs(dx) / segLen, 0.18, 1.0);
        const shimmer = 0.65 + 0.35 * Math.sin(u * 38.0 - t * 1.4);
        const alpha = (front ? 1.0 : 0.28) * fade * tipFade;

        // 1. Translucent midnight-sapphire & champagne silk ribbon body
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath();
        ctx.moveTo(a0.pTop.x, a0.pTop.y);
        ctx.lineTo(a1.pTop.x, a1.pTop.y);
        ctx.lineTo(a1.pBot.x, a1.pBot.y);
        ctx.lineTo(a0.pBot.x, a0.pBot.y);
        ctx.closePath();
        const rCol = Math.round(lerp(18, 92, facing * shimmer));
        const gCol = Math.round(lerp(56, 152, facing * shimmer));
        const bCol = Math.round(lerp(128, 224, facing * shimmer));
        ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${(0.48 * alpha).toFixed(3)})`;
        ctx.fill();

        // 2. Twin luminous Champagne-Gold stitched borders along top & bottom edges
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        const edgeGlowA = (0.34 + 0.52 * facing * shimmer) * alpha;
        const edgeW = clamp((0.022 * f) / a1.pMid.w, 0.9, 2.5);

        ctx.strokeStyle = `rgba(255, 224, 156, ${edgeGlowA.toFixed(3)})`;
        ctx.lineWidth = edgeW;
        ctx.beginPath();
        ctx.moveTo(a0.pTop.x, a0.pTop.y);
        ctx.lineTo(a1.pTop.x, a1.pTop.y);
        ctx.moveTo(a0.pBot.x, a0.pBot.y);
        ctx.lineTo(a1.pBot.x, a1.pBot.y);
        ctx.stroke();

        // Soft warm ribbon aura
        ctx.strokeStyle = `rgba(246, 206, 136, ${(0.12 * facing * alpha).toFixed(3)})`;
        ctx.lineWidth = edgeW * 3.4;
        ctx.beginPath();
        ctx.moveTo(a0.pMid.x, a0.pMid.y);
        ctx.lineTo(a1.pMid.x, a1.pMid.y);
        ctx.stroke();

        // 3. Embedded golden glitter sparks twinkling along the silk surface
        if (front && i % 5 === 0) {
          const sp = hash1(i * 11.7 + Math.floor(t * 4.5));
          if (sp > 0.62) {
            const mixY = hash1(i * 5.3);
            const sx = lerp(a1.pTop.x, a1.pBot.x, mixY);
            const sy = lerp(a1.pTop.y, a1.pBot.y, mixY);
            const sz = lerp(6, 15, (sp - 0.62) / 0.38) * clamp(10 / a1.pMid.w, 0.65, 1.3);
            ctx.globalAlpha = 0.72 * alpha * facing;
            ctx.drawImage(this.glow.gold, sx - sz / 2, sy - sz / 2, sz, sz);
            ctx.globalAlpha = 1;
          }
        }
      }
      ctx.restore();
    }

    /* ---------------- 240 micro fairy-lights ---------------- */

    drawLights(ctx, t, f, vis, front) {
      ctx.globalCompositeOperation = "lighter";
      const chase = t * 1.65;
      for (let k = 0; k < this.lights.length; k++) {
        const L = this.lights[k];
        const depth = this.axisDepth(L.x, L.z);
        if ((depth < 0) !== front) continue;
        const grow = this.grown(L.s);
        if (grow < 0.01) continue;
        const p = this.project(L.x, L.y, L.z);
        if (!p) continue;
        const wave = 0.5 + 0.5 * Math.sin(chase - L.i * 0.34);
        const flicker = hash1(L.i * 3.1 + Math.floor(t * 5.5)) > 0.93 ? 0.55 : 0;
        const b = 0.34 + 0.66 * wave * wave + flicker;
        const a = b * grow * vis * (front ? 1 : 0.28);
        const sz = (0.36 * f) / p.w * (0.72 + 0.36 * b);
        ctx.globalAlpha = clamp(a * 0.72, 0, 1);
        ctx.drawImage(this.glow[L.kind], p.x - sz / 2, p.y - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- 68 couture blown-glass jewel baubles ---------------- */

    drawBaubles(ctx, t, f, vis, front) {
      const list = [];
      for (let i = 0; i < this.baubles.length; i++) {
        const B = this.baubles[i];
        const grow = this.grown(B.h);
        if (grow < 0.01) continue;
        const sway = Math.sin(t * 0.85 + B.phase) * 0.010;
        const x = Math.cos(B.ang + sway) * B.r;
        const z = Math.sin(B.ang + sway) * B.r;
        const depth = this.axisDepth(x, z);
        if ((depth < 0) !== front) continue;
        const p = this.project(x, B.y, z);
        if (!p) continue;
        list.push({ B, p, grow, depth });
      }
      list.sort((a, b) => b.p.w - a.p.w);

      list.forEach(({ B, p, grow, depth }) => {
        const pop = easeOutBack(grow);
        const rad = (B.size * f) / p.w * pop;
        if (rad < 0.55) return;
        const rim = front ? 1 : 0.24;
        const fadeEdge = front ? smoothstep(0, 0.14, -depth) * 0.38 + 0.62 : 1;
        const a = vis * grow * rim * fadeEdge;

        // Warm or glacial bokeh aura cradling each jewel ornament
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.26 * a;
        const gs = rad * 4.8;
        const gKey = B.style === 0 ? "gold" : B.style === 3 ? "rose" : B.style === 4 ? "teal" : "ice";
        ctx.drawImage(this.glow[gKey], p.x - gs / 2, p.y - gs / 2, gs, gs);

        // Blown-glass jewel sphere
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = a * 0.92;
        const D = rad / 0.39;
        ctx.drawImage(this.baubleSprites[B.style], p.x - D / 2, p.y - D / 2 - rad * 0.07, D, D);

        // Roaming 4-point star glint across the curved glass highlight
        const glint = Math.pow(Math.max(0, Math.sin(t * 0.9 + B.phase * 3.1)), 24);
        if (glint > 0.02 && front) {
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = glint * vis * grow;
          const gx = p.x - rad * 0.38;
          const gy = p.y - rad * 0.44;
          const L = rad * 2.7;
          ctx.strokeStyle = B.style === 0 ? "rgba(255, 246, 220, 0.92)" : "rgba(238, 250, 255, 0.92)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(gx - L, gy);
          ctx.lineTo(gx + L, gy);
          ctx.moveTo(gx, gy - L);
          ctx.lineTo(gx, gy + L);
          ctx.stroke();
          const gsz = rad * 1.8;
          ctx.drawImage(this.glow.white, gx - gsz / 2, gy - gsz / 2, gsz, gsz);
        }
      });
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "lighter";
    }

    /* ---------------- single tight celestial ring around crystal crown ---------------- */

    drawStarRing(ctx, t, star, a) {
      if (a < 0.01) return;
      const [sx, sy, sz] = star.pos;
      ctx.globalCompositeOperation = "lighter";
      const R = 0.44;
      const tilt = 0.32;
      const phi = t * 0.24;
      const ux = Math.cos(phi);
      const uz = -Math.sin(phi);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const pts = [];
      for (let i = 0; i <= 72; i++) {
        const ang = (i / 72) * TAU;
        const ca = Math.cos(ang) * R;
        const sa = Math.sin(ang) * R;
        const x = sx + ca * ux + sa * Math.sin(phi) * ct;
        const y = sy + sa * st;
        const z = sz + ca * uz + sa * Math.cos(phi) * ct;
        const p = this.project(x, y, z);
        if (p) pts.push(p);
      }
      if (pts.length < 3) return;
      ctx.lineWidth = 0.85;
      for (let i = 1; i < pts.length; i++) {
        const near = clamp((pts[0].w - pts[i].w) * 1.1 + 0.62, 0.22, 1);
        ctx.strokeStyle = `rgba(246, 224, 184, ${(0.26 * a * near).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      const bi = Math.floor(((t * 0.38) % 1) * (pts.length - 1));
      const bp = pts[bi];
      ctx.globalAlpha = 0.78 * a;
      ctx.drawImage(this.glow.gold, bp.x - 6, bp.y - 6, 12, 12);
      ctx.globalAlpha = 1;
    }

    /* ---------------- dual-flank cinematic fireworks ---------------- */

    updateFireworks(t, dt) {
      const s = this.s;
      this.simT += dt;
      const st = this.simT;
      const allowed = s.stage === "active" && s.nebulaBlend < 0.5;
      if (allowed) {
        while (this.volleyQueue.length && st >= this.volleyQueue[0].at) {
          const next = this.volleyQueue.shift();
          this.spawnFirework(st, next.side, next.forcedType);
        }
        if (st >= this.nextFirework) {
          this.lastFwSide = -this.lastFwSide;
          this.spawnFirework(st, this.lastFwSide, null);
          if (!s.reducedMotion && Math.random() < 0.48) {
            this.volleyQueue.push({
              at: st + randRange(0.4, 0.85),
              side: -this.lastFwSide,
              forcedType: null
            });
          }
          this.nextFirework = st + (s.reducedMotion ? randRange(5.5, 8.5) : randRange(3.4, 5.8));
        }
      }

      const H = s.height;
      const g = 0.068 * H;
      for (let i = this.fireworks.length - 1; i >= 0; i--) {
        const fw = this.fireworks[i];
        fw.age += dt;
        const age = fw.age;
        if (age > fw.launch + fw.life + 0.35) {
          this.fireworks.splice(i, 1);
          continue;
        }
        if (age < fw.launch) continue;
        if (!fw.burst) {
          fw.burst = true;
          s.audio.playSpark();
        }
        const drag = Math.exp(-fw.drag * dt);
        fw.parts.forEach((p) => {
          p.trail.push(p.x, p.y);
          if (p.trail.length > fw.trailLen * 2) p.trail.splice(0, 2);
          p.vx *= drag;
          p.vy = p.vy * drag + g * fw.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        });
      }
    }

    spawnFirework(t, forcedSide, forcedType) {
      const s = this.s;
      const W = s.width;
      const H = s.height;
      const horizonY = (1 - s.horizon) * H;
      if (horizonY < H * 0.25) return;

      const isMobile = W < 640;
      const side = forcedSide || (Math.random() < 0.55 ? 1 : -1);
      const xOff = isMobile ? randRange(0.22, 0.36) : randRange(0.20, 0.39);
      const x = W * (0.5 + side * xOff);
      let y = randRange(isMobile ? 0.28 : 0.14, 0.40) * H;
      // Keep clear of the editorial title block in upper-left
      if (x < W * 0.44 && !isMobile) y = Math.max(y, 0.34 * H);
      y = Math.min(y, horizonY - 0.10 * H);

      const palettes = [
        // Gold-Teal Willow (iconic warm-cool interplay)
        { main: [252, 218, 146], alt: [116, 238, 224], glow: "gold", altGlow: "teal" },
        // Sapphire & Champagne Double-Core
        { main: [148, 214, 255], alt: [252, 222, 162], glow: "ice", altGlow: "gold" },
        // Pearl Rose & Ice Diamond
        { main: [248, 198, 216], alt: [192, 236, 255], glow: "rose", altGlow: "ice" },
        // Amethyst & Glacial Silver
        { main: [184, 168, 255], alt: [246, 224, 178], glow: "violet", altGlow: "gold" }
      ];

      let kind = forcedType;
      if (!kind) {
        const r = Math.random();
        kind = r < 0.38 ? "willow" : r < 0.78 ? "chrysanthemum" : "starburst";
      }
      const pal =
        kind === "willow"
          ? palettes[0]
          : kind === "chrysanthemum"
            ? palettes[Math.random() < 0.6 ? 1 : 2]
            : palettes[Math.floor(Math.random() * palettes.length)];

      const R = randRange(0.11, 0.175) * H * (isMobile ? 0.75 : 1.0) * (kind === "willow" ? 1.18 : 1.0);
      const parts = [];

      if (kind === "willow") {
        // Cascading golden-cyan willow shower with lush drooping arcs
        const n = isMobile ? 72 : 108;
        for (let i = 0; i < n; i++) {
          const z = Math.random() * 2 - 1;
          const a = Math.random() * TAU;
          const k = Math.sqrt(1 - z * z);
          const sp = R * (1.8 + Math.random() * 0.85);
          parts.push({
            x, y,
            vx: Math.cos(a) * k * sp,
            vy: Math.sin(a) * k * sp - R * 0.25,
            trail: [],
            alt: Math.random() < 0.26,
            seed: Math.random() * 100
          });
        }
      } else if (kind === "chrysanthemum") {
        // Double-core chrysanthemum: outer radiant shell + luminous warm inner sphere
        const outerN = isMobile ? 76 : 112;
        const innerN = isMobile ? 34 : 52;
        for (let i = 0; i < outerN; i++) {
          const z = Math.random() * 2 - 1;
          const a = Math.random() * TAU;
          const k = Math.sqrt(1 - z * z);
          const sp = R * (2.35 + Math.random() * 0.32);
          parts.push({
            x, y,
            vx: Math.cos(a) * k * sp,
            vy: Math.sin(a) * k * sp,
            trail: [],
            alt: false,
            seed: Math.random() * 100
          });
        }
        for (let i = 0; i < innerN; i++) {
          const z = Math.random() * 2 - 1;
          const a = Math.random() * TAU;
          const k = Math.sqrt(1 - z * z);
          const sp = R * (1.15 + Math.random() * 0.24);
          parts.push({
            x, y,
            vx: Math.cos(a) * k * sp,
            vy: Math.sin(a) * k * sp,
            trail: [],
            alt: true,
            seed: Math.random() * 100
          });
        }
      } else {
        // Crisp celestial starburst with radial diamond streaks
        const n = isMobile ? 64 : 92;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + (Math.random() - 0.5) * 0.08;
          const ringScale = i % 2 === 0 ? 2.45 : 1.55;
          const sp = R * ringScale * (0.9 + Math.random() * 0.2);
          parts.push({
            x, y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * (0.78 + Math.random() * 0.28),
            trail: [],
            alt: i % 2 === 1,
            seed: Math.random() * 100
          });
        }
      }

      this.fireworks.push({
        x, y, start: t, age: 0,
        launch: 0.52,
        fromY: horizonY + 4,
        life: kind === "willow" ? 3.5 : 2.5,
        drag: kind === "willow" ? 1.08 : 1.68,
        gravity: kind === "willow" ? 1.9 : 0.78,
        trailLen: kind === "willow" ? 18 : 10,
        crackle: kind !== "willow",
        pal, parts, burst: false, R
      });
    }

    drawFirework(ctx, fw, t) {
      const age = fw.age;
      const H = this.s.height;
      const horizonY = (1 - this.s.horizon) * H;
      if (age < fw.launch) {
        const u = 1 - Math.pow(1 - age / fw.launch, 2.2);
        const y = lerp(fw.fromY, fw.y, u);
        const x = fw.x + Math.sin(age * 9) * 1.2;
        const g = ctx.createLinearGradient(x, y, x, y + 52);
        g.addColorStop(0, rgba(fw.pal.alt, 0.85));
        g.addColorStop(1, rgba(fw.pal.main, 0));
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 52);
        ctx.stroke();
        const sz = 14;
        ctx.globalAlpha = 0.88;
        ctx.drawImage(this.glow[fw.pal.glow], x - sz / 2, y - sz / 2, sz, sz);
        ctx.globalAlpha = 1;
        return;
      }

      const u = (age - fw.launch) / fw.life;
      const env = Math.pow(clamp(1 - u, 0, 1), 1.24);
      if (env <= 0) return;

      // Soft bloom flash at burst core
      if (u < 0.18) {
        const k = 1 - u / 0.18;
        const fs = fw.R * 2.4 * (0.55 + 0.45 * (1 - k));
        ctx.globalAlpha = 0.48 * k;
        ctx.drawImage(this.glow[fw.pal.glow], fw.x - fs / 2, fw.y - fs / 2, fs, fs);
        ctx.globalAlpha = 1;
      }

      ctx.lineCap = "round";
      fw.parts.forEach((p) => {
        const col = p.alt ? fw.pal.alt : fw.pal.main;
        const gKey = p.alt ? fw.pal.altGlow : fw.pal.glow;
        let a = env;
        if (fw.crackle && u > 0.50) a *= hash1(p.seed + Math.floor(t * 20)) > 0.46 ? 1.4 : 0.2;
        const tr = p.trail;
        if (tr.length >= 4) {
          ctx.strokeStyle = rgba(col, 0.70 * a);
          ctx.lineWidth = 1.55;
          ctx.beginPath();
          ctx.moveTo(tr[0], tr[1]);
          for (let i = 2; i < tr.length; i += 2) ctx.lineTo(tr[i], tr[i + 1]);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        const sz = 10.5 * (0.55 + 0.45 * env);
        ctx.globalAlpha = clamp(a * 1.1, 0, 1);
        ctx.drawImage(this.glow[gKey], p.x - sz / 2, p.y - sz / 2, sz, sz);
        ctx.globalAlpha = 1;
      });

      // Vertical shimmer reflection on the dark frozen lake
      const my = horizonY + (horizonY - fw.y) * 0.52;
      if (my < H) {
        const rs = fw.R * 2.1;
        ctx.save();
        ctx.globalAlpha = 0.28 * env;
        ctx.translate(fw.x, my);
        ctx.scale(0.6, 1.75);
        ctx.drawImage(this.glow[fw.pal.glow], -rs / 2, -rs / 2, rs, rs);
        ctx.restore();
      }
    }
  }

  global.BlueHourDetails = BlueHourDetails;
})(window);
