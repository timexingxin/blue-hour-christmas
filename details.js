/**
 * Blue Hour — detail layer (Canvas2D, projected from the same 3D camera as the WebGL tree).
 *
 *  · Champagne silk ribbon band riding the comet helix
 *  · Fairy-light garland with a slow chase twinkle
 *  · Glass baubles (pre-rendered sprites) with roaming specular glints
 *  · Wrapped gift boxes around the trunk, lit by moonlight and the tree's cold glow
 *  · Ground halo with rotating cyber ticks, orbit rings around the crowned star
 *  · Restrained fireworks behind the range (with faint ice reflections)
 *  · Six-armed ice-crystal snowflakes with depth of field
 *
 * Everything fades with the tree formation and with the nebula mode, so the
 * original choreography stays in charge.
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
    const c1 = 1.5;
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
     Sprites (rendered once)
     ========================================================= */
  function glowSprite(c) {
    const S = 64;
    const cv = makeCanvas(S, S);
    const x = cv.getContext("2d");
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.12, `rgba(${c[0]},${c[1]},${c[2]},0.9)`);
    g.addColorStop(0.38, `rgba(${c[0]},${c[1]},${c[2]},0.28)`);
    g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return cv;
  }

  // Glass bauble: tinted body, cool rim light, window highlight, silver cap
  function baubleSprite(hi, base, dark) {
    const S = 96;
    const cv = makeCanvas(S, S);
    const x = cv.getContext("2d");
    const R = S * 0.4;
    const cx = S / 2;
    const cy = S / 2 + 3;

    const body = x.createRadialGradient(cx - R * 0.34, cy - R * 0.38, R * 0.04, cx, cy, R);
    body.addColorStop(0, hi);
    body.addColorStop(0.42, base);
    body.addColorStop(1, dark);
    x.fillStyle = body;
    x.beginPath();
    x.arc(cx, cy, R, 0, TAU);
    x.fill();

    x.globalCompositeOperation = "lighter";
    const rim = x.createRadialGradient(cx + R * 0.42, cy + R * 0.5, 0, cx + R * 0.42, cy + R * 0.5, R * 0.75);
    rim.addColorStop(0, "rgba(120, 200, 255, 0.42)");
    rim.addColorStop(1, "rgba(120, 200, 255, 0)");
    x.fillStyle = rim;
    x.beginPath();
    x.arc(cx, cy, R, 0, TAU);
    x.fill();

    // Soft window reflection + pin-point specular
    x.save();
    x.translate(cx - R * 0.36, cy - R * 0.4);
    x.rotate(-0.6);
    const win = x.createRadialGradient(0, 0, 0, 0, 0, R * 0.34);
    win.addColorStop(0, "rgba(255,255,255,0.85)");
    win.addColorStop(0.5, "rgba(230,245,255,0.25)");
    win.addColorStop(1, "rgba(230,245,255,0)");
    x.scale(1, 0.62);
    x.fillStyle = win;
    x.beginPath();
    x.arc(0, 0, R * 0.34, 0, TAU);
    x.fill();
    x.restore();
    x.fillStyle = "rgba(255,255,255,0.95)";
    x.beginPath();
    x.arc(cx - R * 0.42, cy - R * 0.44, R * 0.06, 0, TAU);
    x.fill();

    // Fine frost band around the equator
    x.globalCompositeOperation = "source-atop";
    x.strokeStyle = "rgba(235, 248, 255, 0.22)";
    x.lineWidth = 1.2;
    x.beginPath();
    x.ellipse(cx, cy + R * 0.05, R * 1.0, R * 0.24, 0, 0, Math.PI);
    x.stroke();
    x.globalCompositeOperation = "source-over";

    // Silver cap + hook
    const capW = R * 0.36;
    const capG = x.createLinearGradient(cx - capW / 2, 0, cx + capW / 2, 0);
    capG.addColorStop(0, "#5d6f86");
    capG.addColorStop(0.45, "#eef5ff");
    capG.addColorStop(1, "#4b5a70");
    x.fillStyle = capG;
    x.fillRect(cx - capW / 2, cy - R - 5, capW, 7);
    x.strokeStyle = "rgba(220, 236, 255, 0.85)";
    x.lineWidth = 1.4;
    x.beginPath();
    x.arc(cx, cy - R - 8, 3.4, Math.PI * 0.1, Math.PI * 0.9, true);
    x.stroke();
    return cv;
  }

  // Six-armed ice crystal; variant changes branch rhythm
  function snowflakeSprite(variant, blurPx) {
    const S = 128;
    const cv = makeCanvas(S, S);
    const x = cv.getContext("2d");
    const draw = (ctx) => {
      ctx.translate(S / 2, S / 2);
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(230, 244, 255, 0.95)";
      const L = S * 0.4;
      const branches = [
        [[0.34, 0.26], [0.56, 0.2], [0.76, 0.12]],
        [[0.42, 0.34], [0.7, 0.16]],
        [[0.28, 0.14], [0.48, 0.28], [0.66, 0.18], [0.84, 0.08]]
      ][variant % 3];
      for (let a = 0; a < 6; a++) {
        ctx.save();
        ctx.rotate((a / 6) * TAU);
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -L);
        ctx.stroke();
        ctx.lineWidth = 2.2;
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
        ctx.fillStyle = "rgba(240, 250, 255, 0.95)";
        ctx.beginPath();
        ctx.arc(0, -L, 2.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * TAU;
        const r = L * (variant === 1 ? 0.2 : 0.14);
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
    };
    x.save();
    x.shadowColor = "rgba(140, 205, 255, 0.95)";
    x.shadowBlur = 10;
    if (blurPx) x.filter = `blur(${blurPx}px)`;
    draw(x);
    x.restore();
    return cv;
  }

  /* =========================================================
     Static layout
     ========================================================= */
  const BAUBLE_STYLES = [
    ["#ffffff", "#c4dcf2", "#2a4566"], // frosted silver
    ["#eef8ff", "#86bdea", "#10305e"], // pearl ice
    ["#d6eaff", "#2f72cc", "#06183c"], // sapphire
    ["#fff7e6", "#dcbd86", "#4a3418"], // champagne
    ["#ffffff", "#c4dcf2", "#2a4566"]
  ];

  const GIFT_STYLES = [
    { body: [36, 88, 170], ribbon: [226, 236, 250], bow: [240, 246, 255], dots: true }, // sapphire / silver
    { body: [196, 218, 240], ribbon: [52, 108, 196], bow: [80, 140, 220], dots: false }, // ice white / blue
    { body: [24, 50, 108], ribbon: [232, 204, 150], bow: [246, 222, 176], dots: true }, // midnight / champagne
    { body: [120, 168, 222], ribbon: [244, 248, 255], bow: [255, 255, 255], dots: false }, // powder blue / white
    { body: [214, 228, 244], ribbon: [214, 184, 128], bow: [236, 206, 150], dots: true } // pearl / gold
  ];

  function buildGifts() {
    let seed = 1225;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const gifts = [];
    const N = 13;
    for (let i = 0; i < N; i++) {
      const ang = (i / N) * TAU + (rand() - 0.5) * 0.32;
      const r = 2.55 + rand() * 0.55;
      const hw = 0.16 + rand() * 0.15;
      const hd = hw * (0.75 + rand() * 0.45);
      const hh = 0.1 + rand() * 0.14;
      const style = GIFT_STYLES[i % GIFT_STYLES.length];
      gifts.push({
        x: Math.cos(ang) * r,
        z: Math.sin(ang) * r,
        y0: 0,
        hw, hd, hh,
        rot: rand() * TAU,
        style,
        delay: rand() * 0.6
      });
      // A few stacked presents
      if (i % 4 === 1) {
        const s2 = GIFT_STYLES[(i + 2) % GIFT_STYLES.length];
        gifts.push({
          x: Math.cos(ang) * r + (rand() - 0.5) * 0.06,
          z: Math.sin(ang) * r + (rand() - 0.5) * 0.06,
          y0: hh * 2,
          hw: hw * 0.62, hd: hd * 0.62, hh: hh * 0.7,
          rot: rand() * TAU,
          style: s2,
          delay: 0.6 + rand() * 0.3
        });
      }
    }
    return gifts;
  }

  /* =========================================================
     Detail layer
     ========================================================= */
  class BlueHourDetails {
    /**
     * @param scene BlueHourScene instance (camera, timeline, size)
     * @param api   { projectPoint, coneRadius, ribbonPoint, TREE_HEIGHT, STAR_Y, TAN_HALF }
     */
    constructor(scene, api) {
      this.s = scene;
      this.api = api;
      this.glow = {
        warm: glowSprite([255, 214, 156]),
        ice: glowSprite([150, 214, 255]),
        gold: glowSprite([246, 210, 140]),
        teal: glowSprite([120, 238, 220]),
        violet: glowSprite([176, 160, 255]),
        white: glowSprite([235, 245, 255])
      };
      this.baubleSprites = BAUBLE_STYLES.map((s) => baubleSprite(s[0], s[1], s[2]));
      this.flakeSprites = [0, 1, 2].map((v) => snowflakeSprite(v, 0));
      this.flakeSpritesBlur = [0, 1, 2].map((v) => snowflakeSprite(v, 4));

      this.buildBaubles();
      this.buildLights();
      this.gifts = buildGifts();
      this.buildFlakes();

      this.fireworks = [];
      this.nextFirework = Infinity;
      this.volleyQueue = [];
    }

    buildBaubles() {
      const { coneRadius, TREE_HEIGHT } = this.api;
      const N = 46;
      this.baubles = [];
      for (let i = 0; i < N; i++) {
        const h = 0.07 + 0.8 * Math.pow((i + 0.5) / N, 0.85);
        const y = 0.3 + h * (TREE_HEIGHT - 0.4);
        const ang = i * 2.3999632 + 0.4;
        const r = coneRadius(y) * 0.9 + 0.03;
        const pick = hash1(i * 4.7);
        const style = pick < 0.36 ? 0 : pick < 0.62 ? 1 : pick < 0.82 ? 2 : 3;
        this.baubles.push({
          h, y, ang, r,
          size: lerp(0.135, 0.075, h) * (0.85 + hash1(i * 2.1) * 0.3),
          style,
          phase: hash1(i * 7.3) * TAU
        });
      }
    }

    buildLights() {
      const { coneRadius, TREE_HEIGHT } = this.api;
      const N = 168;
      const turns = 5.0;
      this.lights = [];
      const palette = ["warm", "ice", "warm", "teal", "gold", "ice"];
      for (let i = 0; i < N; i++) {
        const s = 0.03 + (i / (N - 1)) * 0.9;
        const ang = -s * turns * TAU + 1.3;
        const drape = Math.sin(Math.PI * ((s * turns * 6) % 1));
        const y = 0.42 + s * (TREE_HEIGHT - 0.95) - 0.11 * (1 - s * 0.6) * drape;
        const r = coneRadius(y) * 0.97 + 0.05;
        this.lights.push({ s, x: Math.cos(ang) * r, y, z: Math.sin(ang) * r, kind: palette[i % palette.length], i });
      }
    }

    buildFlakes() {
      this.flakes = [];
      for (let i = 0; i < 24; i++) {
        this.flakes.push(this.newFlake(true));
      }
    }

    newFlake(anywhere) {
      const z = Math.pow(Math.random(), 1.6);
      return {
        x: Math.random(),
        y: anywhere ? Math.random() : -0.08,
        z,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 0.6,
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

    // Signed depth relative to the tree axis at the same height (>0 = behind the trunk)
    axisDepth(x, z) {
      const m = this.s.viewProj;
      return m[3] * x + m[11] * z;
    }

    // How "formed" the tree is at a given height ratio (matches particle delays)
    grown(h) {
      return smoothstep(0.42 + h * 0.5, 0.58 + h * 0.5, this.s.tl.form);
    }

    /* ---------------- lifecycle ---------------- */

    onReveal(t) {
      // Celebration volley when the star has crowned the tree
      this.volleyQueue = [t + 0.15, t + 0.75, t + 1.35];
      this.nextFirework = t + randRange(5.5, 8);
    }

    onReplay() {
      this.volleyQueue = [];
      this.nextFirework = Infinity;
    }

    /* ---------------- passes ---------------- */

    // Behind everything on the light layer: fireworks over the range
    drawBackdrop(ctx, t, dt) {
      this.updateFireworks(t, dt);
      if (!this.fireworks.length) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      this.fireworks.forEach((fw) => this.drawFirework(ctx, fw, t));
      ctx.restore();
    }

    // World-anchored ornaments, split around the tree axis for a believable occlusion
    drawWorld(ctx, t, star) {
      const s = this.s;
      const tl = s.tl;
      const vis = 1 - s.nebulaBlend;
      if (vis < 0.01) return;

      const f = this.focal();
      ctx.save();

      if (tl.skirt > 0.01) this.drawGroundHalo(ctx, t, tl.skirt * vis);

      const gifts = this.prepareGifts(f, vis);
      const ribbonOn = tl.comet > 0.002;
      const lightsOn = tl.form > 0.35;

      // Back half (dimmed: the luminous canopy sits in front of it)
      gifts.back.forEach((g) => this.drawGift(ctx, g));
      if (ribbonOn) this.drawRibbon(ctx, t, f, vis, false);
      if (lightsOn) this.drawLights(ctx, t, f, vis, false);
      if (lightsOn) this.drawBaubles(ctx, t, f, vis, false);

      // Front half
      gifts.front.forEach((g) => this.drawGift(ctx, g));
      if (ribbonOn) this.drawRibbon(ctx, t, f, vis, true);
      if (lightsOn) this.drawLights(ctx, t, f, vis, true);
      if (lightsOn) this.drawBaubles(ctx, t, f, vis, true);

      if (tl.crownAge > 0.2) this.drawStarRings(ctx, t, star, vis * smoothstep(0.2, 1.4, tl.crownAge));
      ctx.restore();
    }

    // Foreground: crystal snowflakes with depth of field
    drawOverlay(ctx, t, dt) {
      const s = this.s;
      const density = s.tl.snow;
      const W = s.width;
      const H = s.height;
      const unit = clamp(H / 900, 0.6, 1.4);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < this.flakes.length; i++) {
        const fl = this.flakes[i];
        const speed = lerp(0.012, 0.06, fl.z) * (s.reducedMotion ? 0.4 : 1);
        fl.y += speed * dt;
        fl.rot += fl.vr * dt;
        if (fl.y > 1.08) Object.assign(fl, this.newFlake(false));
        const visible = smoothstep(i / this.flakes.length, i / this.flakes.length + 0.08, density);
        if (visible < 0.01) continue;
        const sway = Math.sin(t * 0.5 + fl.phase) * 0.012 * (0.5 + fl.z);
        const px = (fl.x + sway - s.cam.yaw * 0.015 * (0.4 + fl.z)) % 1;
        const x = (px < 0 ? px + 1 : px) * W;
        const y = fl.y * H;
        const size = lerp(9, 52, fl.z * fl.z) * unit;
        const blurred = fl.z > 0.78;
        const img = blurred ? this.flakeSpritesBlur[fl.variant] : this.flakeSprites[fl.variant];
        const a = (blurred ? 0.34 : lerp(0.32, 0.78, fl.z)) * visible;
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

    /* ---------------- ground halo ---------------- */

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
      const inner = ring(3.55, 0.01);
      ctx.lineWidth = 6;
      ctx.strokeStyle = `rgba(80, 170, 255, ${(0.05 * a).toFixed(3)})`;
      strokePts(inner);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = `rgba(176, 228, 255, ${(0.34 * a).toFixed(3)})`;
      strokePts(inner);

      const outer = ring(4.25, 0.01);
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = `rgba(150, 210, 255, ${(0.16 * a).toFixed(3)})`;
      strokePts(outer);

      // Rotating cyber ticks between the two rings
      ctx.lineWidth = 0.8;
      const spin = t * 0.06;
      for (let i = 0; i < 72; i++) {
        const ang = (i / 72) * TAU + spin;
        const long = i % 6 === 0;
        const r0 = 3.68;
        const r1 = long ? 3.98 : 3.8;
        const p0 = this.project(Math.cos(ang) * r0, 0.01, Math.sin(ang) * r0);
        const p1 = this.project(Math.cos(ang) * r1, 0.01, Math.sin(ang) * r1);
        if (!p0 || !p1) continue;
        ctx.strokeStyle = `rgba(160, 220, 255, ${((long ? 0.32 : 0.16) * a).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }

      // Glints travelling around the inner ring
      for (let k = 0; k < 3; k++) {
        const ang = t * (0.22 + k * 0.05) + (k * TAU) / 3;
        const p = this.project(Math.cos(ang) * 3.55, 0.01, Math.sin(ang) * 3.55);
        if (!p) continue;
        const sz = 22;
        ctx.globalAlpha = 0.55 * a;
        ctx.drawImage(this.glow.ice, p.x - sz / 2, p.y - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- champagne silk ribbon ---------------- */

    drawRibbon(ctx, t, f, vis, front) {
      const s = this.s;
      const tl = s.tl;
      const sMax = Math.min(tl.comet - 0.012, 0.985);
      if (sMax <= 0.01) return;
      const N = 260;
      const fade = vis * (0.6 + 0.4 * tl.form);
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      let prev = null;
      let prevDepth = 0;
      for (let i = 0; i <= N; i++) {
        const u = (i / N) * sMax;
        const p3 = this.api.ribbonPoint(u, 1, t);
        p3[0] *= 1.03;
        p3[2] *= 1.03;
        const p = this.project(p3[0], p3[1], p3[2]);
        if (!p) {
          prev = null;
          continue;
        }
        const depth = this.axisDepth(p3[0], p3[2]);
        if (prev && (depth < 0) === front) {
          const twist = Math.abs(Math.cos(u * 46 + t * 0.9));
          const wpx = 0.06 * (0.3 + 0.7 * twist) * (f / p.w);
          const tipFade = smoothstep(0, 0.03, u) * smoothstep(sMax, sMax - 0.04, u);
          const a = (front ? 1 : 0.32) * fade * tipFade;
          ctx.strokeStyle = `rgba(214, 178, 112, ${(0.16 * a).toFixed(3)})`;
          ctx.lineWidth = wpx * 2.6 + 2;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.strokeStyle = `rgba(250, 226, 176, ${((0.32 + 0.4 * twist) * a).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.8, wpx);
          ctx.stroke();
        }
        prev = p;
        prevDepth = depth;
      }
      return prevDepth;
    }

    /* ---------------- fairy lights ---------------- */

    drawLights(ctx, t, f, vis, front) {
      ctx.globalCompositeOperation = "lighter";
      const chase = t * 1.7;
      for (let k = 0; k < this.lights.length; k++) {
        const L = this.lights[k];
        const depth = this.axisDepth(L.x, L.z);
        if ((depth < 0) !== front) continue;
        const grow = this.grown(L.s);
        if (grow < 0.01) continue;
        const p = this.project(L.x, L.y, L.z);
        if (!p) continue;
        const wave = 0.5 + 0.5 * Math.sin(chase - L.i * 0.38);
        const flicker = hash1(L.i * 3.1 + Math.floor(t * 5)) > 0.94 ? 0.5 : 0;
        const b = 0.38 + 0.62 * wave * wave + flicker;
        const a = b * grow * vis * (front ? 1 : 0.3);
        const sz = (0.42 * f) / p.w * (0.75 + 0.35 * b);
        ctx.globalAlpha = clamp(a * 0.75, 0, 1);
        ctx.drawImage(this.glow[L.kind], p.x - sz / 2, p.y - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- baubles ---------------- */

    drawBaubles(ctx, t, f, vis, front) {
      const list = [];
      for (let i = 0; i < this.baubles.length; i++) {
        const B = this.baubles[i];
        const grow = this.grown(B.h);
        if (grow < 0.01) continue;
        const sway = Math.sin(t * 0.9 + B.phase) * 0.012;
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
        if (rad < 0.6) return;
        const rim = front ? 1 : 0.26;
        const fadeEdge = front ? smoothstep(0, 0.12, -depth) * 0.4 + 0.6 : 1;
        const a = vis * grow * rim * fadeEdge;

        // Cold glow behind the glass
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.28 * a;
        const gs = rad * 5;
        ctx.drawImage(B.style === 3 ? this.glow.gold : this.glow.ice, p.x - gs / 2, p.y - gs / 2, gs, gs);

        // Glass body
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = a * 0.96;
        const D = rad / 0.4;
        ctx.drawImage(this.baubleSprites[B.style], p.x - D / 2, p.y - D / 2 - rad * 0.08, D, D);

        // Roaming four-point glint
        const glint = Math.pow(Math.max(0, Math.sin(t * 0.8 + B.phase * 3.1)), 28);
        if (glint > 0.02 && front) {
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = glint * vis * grow;
          const gx = p.x - rad * 0.42;
          const gy = p.y - rad * 0.5;
          const L = rad * 2.6;
          ctx.strokeStyle = "rgba(240, 250, 255, 0.9)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(gx - L, gy);
          ctx.lineTo(gx + L, gy);
          ctx.moveTo(gx, gy - L);
          ctx.lineTo(gx, gy + L);
          ctx.stroke();
          const gsz = rad * 1.6;
          ctx.drawImage(this.glow.white, gx - gsz / 2, gy - gsz / 2, gsz, gsz);
        }
      });
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "lighter";
    }

    /* ---------------- gifts ---------------- */

    prepareGifts(f, vis) {
      const s = this.s;
      const out = { back: [], front: [] };
      const appearBase = s.tl.skirt * smoothstep(0.55, 1.0, s.tl.form);
      if (appearBase < 0.01) return out;

      const base = this.project(0, 0.3, 0);
      const halfW = base ? (this.api.coneRadius(0.3) * f) / base.w : 0;
      const eye = s.eye;

      for (let i = 0; i < this.gifts.length; i++) {
        const g = this.gifts[i];
        const grow = clamp((appearBase - g.delay * 0.35) / 0.65, 0, 1);
        if (grow < 0.01) continue;
        const pc = this.project(g.x, g.y0 + g.hh, g.z);
        if (!pc) continue;
        const depth = this.axisDepth(g.x, g.z);
        let alpha = vis * smoothstep(0, 0.3, grow);
        let behind = false;
        if (depth > 0 && base) {
          // Hidden by the glowing canopy where it overlaps the trunk silhouette
          const overlap = 1 - smoothstep(halfW * 0.7, halfW * 1.15, Math.abs(pc.x - base.x));
          alpha *= 1 - overlap * 0.8;
          behind = true;
        }
        const item = { g, grow: easeOutBack(grow), alpha, w: pc.w, eye };
        (behind ? out.back : out.front).push(item);
      }
      out.back.sort((a, b) => b.w - a.w);
      out.front.sort((a, b) => b.w - a.w);
      return out;
    }

    drawGift(ctx, item) {
      const { g, grow, alpha, eye } = item;
      if (alpha < 0.01) return;
      const st = g.style;
      const c = Math.cos(g.rot);
      const sn = Math.sin(g.rot);
      const hw = g.hw * grow;
      const hd = g.hd * grow;
      const hh = g.hh * grow;
      const y0 = g.y0 * grow;

      // Local -> world
      const W = (lx, ly, lz) => [g.x + lx * c - lz * sn, y0 + ly, g.z + lx * sn + lz * c];
      const P = (v) => this.project(v[0], v[1], v[2]);

      const light = [-0.45, 0.78, 0.42];
      const shade = (n, center) => {
        const lam = Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
        // Cold bounce from the luminous tree
        const len = Math.hypot(center[0], center[2]) || 1;
        const toTree = Math.max(0, -(n[0] * center[0] + n[2] * center[2]) / len);
        const k = 0.34 + 0.5 * lam;
        return [
          Math.round(st.body[0] * k + 40 * toTree),
          Math.round(st.body[1] * k + 90 * toTree),
          Math.round(st.body[2] * k + 150 * toTree)
        ];
      };

      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = alpha;
      ctx.lineJoin = "round";

      const H2 = hh * 2;
      // Side faces: [normal(local), u axis, offset]
      const sides = [
        { n: [0, 0, 1], cx: 0, cz: hd, ux: [1, 0], half: hw },
        { n: [0, 0, -1], cx: 0, cz: -hd, ux: [-1, 0], half: hw },
        { n: [1, 0, 0], cx: hw, cz: 0, ux: [0, -1], half: hd },
        { n: [-1, 0, 0], cx: -hw, cz: 0, ux: [0, 1], half: hd }
      ];

      const poly = (pts, fill, stroke) => {
        if (pts.some((p) => !p)) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }
      };

      const ribbonW = Math.min(hw, hd) * 0.22;
      sides.forEach((sd) => {
        const nW = [sd.n[0] * c - sd.n[2] * sn, 0, sd.n[0] * sn + sd.n[2] * c];
        const center = W(sd.cx, hh, sd.cz);
        const toEye = [eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]];
        if (nW[0] * toEye[0] + nW[2] * toEye[2] <= 0) return;
        const col = shade(nW, center);
        const corner = (u, v) => W(sd.cx + sd.ux[0] * u, v, sd.cz + sd.ux[1] * u);
        const face = [corner(-sd.half, 0), corner(sd.half, 0), corner(sd.half, H2), corner(-sd.half, H2)].map(P);
        poly(face, `rgb(${col[0]}, ${col[1]}, ${col[2]})`, "rgba(190, 226, 255, 0.22)");

        // Snow-dot print
        if (st.dots && face.every(Boolean)) {
          ctx.fillStyle = "rgba(225, 240, 255, 0.35)";
          for (let k = 0; k < 7; k++) {
            const u = (hash1(k * 3.3 + g.rot) - 0.5) * 1.7 * sd.half;
            const v = 0.15 * H2 + hash1(k * 5.9 + g.x) * 0.62 * H2;
            if (Math.abs(u) < ribbonW * 1.6) continue;
            const p = P(corner(u, v));
            if (!p) continue;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(0.6, 0.018 * this.focal() / p.w), 0, TAU);
            ctx.fill();
          }
        }

        // Lid seam
        const lid = H2 * 0.8;
        const l0 = P(corner(-sd.half, lid));
        const l1 = P(corner(sd.half, lid));
        if (l0 && l1) {
          ctx.strokeStyle = "rgba(0, 8, 24, 0.35)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(l0.x, l0.y);
          ctx.lineTo(l1.x, l1.y);
          ctx.stroke();
        }

        // Vertical ribbon strip
        const rk = 0.55 + 0.45 * Math.max(0, nW[0] * light[0] + nW[2] * light[2] + 0.4);
        const rc = st.ribbon.map((v) => Math.round(v * rk));
        poly(
          [corner(-ribbonW, 0), corner(ribbonW, 0), corner(ribbonW, H2), corner(-ribbonW, H2)].map(P),
          `rgb(${rc[0]}, ${rc[1]}, ${rc[2]})`
        );
      });

      // Top face with ribbon cross
      const topY = H2;
      const top = [W(-hw, topY, -hd), W(hw, topY, -hd), W(hw, topY, hd), W(-hw, topY, hd)].map(P);
      const tc = st.body.map((v) => Math.round(Math.min(255, v * 0.95 + 18)));
      poly(top, `rgb(${tc[0]}, ${tc[1]}, ${tc[2]})`, "rgba(210, 236, 255, 0.3)");
      const rt = st.ribbon;
      poly([W(-ribbonW, topY, -hd), W(ribbonW, topY, -hd), W(ribbonW, topY, hd), W(-ribbonW, topY, hd)].map(P), rgba(rt, 1));
      poly([W(-hw, topY, -ribbonW), W(hw, topY, -ribbonW), W(hw, topY, ribbonW), W(-hw, topY, ribbonW)].map(P), rgba(rt, 1));

      // Bow
      const pb = P(W(0, topY, 0));
      if (pb) {
        const bs = (Math.min(hw, hd) * 0.55 * this.focal()) / pb.w;
        const bc = st.bow;
        ctx.fillStyle = rgba(bc, 0.95);
        ctx.strokeStyle = rgba([Math.round(bc[0] * 0.6), Math.round(bc[1] * 0.6), Math.round(bc[2] * 0.7)], 0.9);
        ctx.lineWidth = Math.max(0.6, bs * 0.08);
        [-1, 1].forEach((side) => {
          ctx.save();
          ctx.translate(pb.x, pb.y - bs * 0.15);
          ctx.rotate(side * 0.55);
          ctx.beginPath();
          ctx.ellipse(side * bs * 0.48, -bs * 0.12, bs * 0.5, bs * 0.3, 0, 0, TAU);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          // Tails
          ctx.beginPath();
          ctx.moveTo(pb.x, pb.y - bs * 0.1);
          ctx.quadraticCurveTo(pb.x + side * bs * 0.3, pb.y + bs * 0.3, pb.x + side * bs * 0.55, pb.y + bs * 0.5);
          ctx.lineTo(pb.x + side * bs * 0.38, pb.y + bs * 0.56);
          ctx.closePath();
          ctx.fill();
        });
        ctx.beginPath();
        ctx.arc(pb.x, pb.y - bs * 0.12, bs * 0.16, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
        ctx.beginPath();
        ctx.arc(pb.x - bs * 0.05, pb.y - bs * 0.18, bs * 0.07, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    /* ---------------- star orbit rings ---------------- */

    drawStarRings(ctx, t, star, a) {
      if (a < 0.01) return;
      const [sx, sy, sz] = star.pos;
      ctx.globalCompositeOperation = "lighter";
      const rings = [
        { R: 0.5, tilt: 0.38, speed: 0.22, col: [190, 228, 255] },
        { R: 0.66, tilt: -0.24, speed: -0.15, col: [246, 224, 186] }
      ];
      rings.forEach((rg, ri) => {
        const phi = t * rg.speed + ri * 1.7;
        const ux = Math.cos(phi);
        const uz = -Math.sin(phi);
        const ct = Math.cos(rg.tilt);
        const st = Math.sin(rg.tilt);
        const pts = [];
        for (let i = 0; i <= 80; i++) {
          const ang = (i / 80) * TAU;
          const ca = Math.cos(ang) * rg.R;
          const sa = Math.sin(ang) * rg.R;
          // u = (ux,0,uz), v = (sinφ·cosτ, sinτ, cosφ·cosτ)
          const x = sx + ca * ux + sa * Math.sin(phi) * ct;
          const y = sy + sa * st;
          const z = sz + ca * uz + sa * Math.cos(phi) * ct;
          const p = this.project(x, y, z);
          if (p) pts.push(p);
        }
        if (pts.length < 3) return;
        ctx.lineWidth = 0.9;
        for (let i = 1; i < pts.length; i++) {
          const near = clamp((pts[0].w + 0.0 - pts[i].w) * 1.2 + 0.6, 0.25, 1);
          ctx.strokeStyle = rgba(rg.col, 0.3 * a * near);
          ctx.beginPath();
          ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
        // A bead of light travelling on each ring
        const bi = Math.floor(((t * 0.35 + ri * 0.5) % 1) * (pts.length - 1));
        const bp = pts[bi];
        const bsz = 14;
        ctx.globalAlpha = 0.8 * a;
        ctx.drawImage(ri ? this.glow.gold : this.glow.ice, bp.x - bsz / 2, bp.y - bsz / 2, bsz, bsz);
        ctx.globalAlpha = 1;
      });
    }

    /* ---------------- fireworks ---------------- */

    updateFireworks(t, dt) {
      const s = this.s;
      const allowed = s.stage === "active" && s.nebulaBlend < 0.5 && !s.reducedMotion;
      if (allowed) {
        while (this.volleyQueue.length && t >= this.volleyQueue[0]) {
          this.volleyQueue.shift();
          this.spawnFirework(t);
        }
        if (t >= this.nextFirework) {
          this.spawnFirework(t);
          if (Math.random() < 0.3) this.volleyQueue.push(t + randRange(0.35, 0.8));
          this.nextFirework = t + randRange(3.8, 7.5);
        }
      }

      const H = s.height;
      const g = 0.06 * H;
      for (let i = this.fireworks.length - 1; i >= 0; i--) {
        const fw = this.fireworks[i];
        const age = t - fw.start;
        if (age > fw.launch + fw.life + 0.3) {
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

    spawnFirework(t) {
      const s = this.s;
      const W = s.width;
      const H = s.height;
      const horizonY = (1 - s.horizon) * H;
      if (horizonY < H * 0.25) return;
      const side = Math.random() < 0.6 ? 1 : -1;
      const x = W * (0.5 + side * randRange(0.17, 0.42));
      let y = randRange(0.1, 0.42) * H;
      // Keep clear of the title block in the upper-left
      if (x < W * 0.42) y = Math.max(y, 0.34 * H);
      y = Math.min(y, horizonY - 0.1 * H);
      const palettes = [
        { main: [150, 214, 255], alt: [235, 246, 255], glow: "ice" },
        { main: [246, 214, 150], alt: [255, 240, 210], glow: "gold" },
        { main: [120, 238, 220], alt: [190, 250, 240], glow: "teal" },
        { main: [176, 160, 255], alt: [214, 228, 255], glow: "violet" }
      ];
      const pal = palettes[Math.floor(Math.random() * palettes.length)];
      const type = Math.random();
      const willow = type < 0.25;
      const ring = type > 0.82;
      const R = randRange(0.1, 0.16) * H * (willow ? 1.15 : 1);
      const n = willow ? 84 : ring ? 64 : 120;
      const parts = [];
      const tilt = randRange(-0.6, 0.6);
      for (let i = 0; i < n; i++) {
        let vx;
        let vy;
        if (ring) {
          const a = (i / n) * TAU;
          vx = Math.cos(a);
          vy = Math.sin(a) * 0.45;
          const rx = vx * Math.cos(tilt) - vy * Math.sin(tilt);
          vy = vx * Math.sin(tilt) + vy * Math.cos(tilt);
          vx = rx;
        } else {
          const z = Math.random() * 2 - 1;
          const a = Math.random() * TAU;
          const k = Math.sqrt(1 - z * z);
          vx = Math.cos(a) * k;
          vy = Math.sin(a) * k;
        }
        const sp = R * 2.4 * (ring ? 1 : 0.85 + Math.random() * 0.3);
        parts.push({ x, y, vx: vx * sp, vy: vy * sp, trail: [], alt: Math.random() < 0.25, seed: Math.random() * 100 });
      }
      this.fireworks.push({
        x, y, start: t,
        launch: 0.9,
        fromY: horizonY + 4,
        life: willow ? 2.8 : 1.9,
        drag: willow ? 1.3 : 1.9,
        gravity: willow ? 1.6 : 0.8,
        trailLen: willow ? 9 : 5,
        crackle: !willow && Math.random() < 0.5,
        pal, parts, burst: false, R
      });
    }

    drawFirework(ctx, fw, t) {
      const age = t - fw.start;
      const H = this.s.height;
      const horizonY = (1 - this.s.horizon) * H;
      if (age < fw.launch) {
        // Rising shell: a faint wavering streak from behind the range
        const u = 1 - Math.pow(1 - age / fw.launch, 2.2);
        const y = lerp(fw.fromY, fw.y, u);
        const x = fw.x + Math.sin(age * 9) * 1.2;
        const g = ctx.createLinearGradient(x, y, x, y + 40);
        g.addColorStop(0, rgba(fw.pal.alt, 0.7));
        g.addColorStop(1, rgba(fw.pal.main, 0));
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 40);
        ctx.stroke();
        const sz = 10;
        ctx.globalAlpha = 0.8;
        ctx.drawImage(this.glow[fw.pal.glow], x - sz / 2, y - sz / 2, sz, sz);
        ctx.globalAlpha = 1;
        return;
      }
      const u = (age - fw.launch) / fw.life;
      const env = Math.pow(clamp(1 - u, 0, 1), 1.4);
      if (env <= 0) return;

      // Flash
      if (u < 0.12) {
        const fs = fw.R * 1.6 * (1 - u / 0.12 * 0.5);
        ctx.globalAlpha = 0.35 * (1 - u / 0.12);
        ctx.drawImage(this.glow.white, fw.x - fs / 2, fw.y - fs / 2, fs, fs);
        ctx.globalAlpha = 1;
      }

      ctx.lineCap = "round";
      fw.parts.forEach((p) => {
        const col = p.alt ? fw.pal.alt : fw.pal.main;
        let a = env;
        if (fw.crackle && u > 0.55) a *= hash1(p.seed + Math.floor(t * 18)) > 0.5 ? 1.3 : 0.15;
        const tr = p.trail;
        if (tr.length >= 4) {
          ctx.strokeStyle = rgba(col, 0.45 * a);
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(tr[0], tr[1]);
          for (let i = 2; i < tr.length; i += 2) ctx.lineTo(tr[i], tr[i + 1]);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        const sz = 7 * (0.6 + 0.4 * env);
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.drawImage(this.glow[fw.pal.glow], p.x - sz / 2, p.y - sz / 2, sz, sz);
        ctx.globalAlpha = 1;
      });

      // Faint reflection on the frozen lake
      const my = horizonY + (horizonY - fw.y) * 0.55;
      if (my < H) {
        const rs = fw.R * 1.6;
        ctx.save();
        ctx.globalAlpha = 0.16 * env;
        ctx.translate(fw.x, my);
        ctx.scale(0.55, 1.5);
        ctx.drawImage(this.glow[fw.pal.glow], -rs / 2, -rs / 2, rs, rs);
        ctx.restore();
      }
    }
  }

  global.BlueHourDetails = BlueHourDetails;
})(window);
