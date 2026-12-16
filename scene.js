/**
 * Blue Hour Cyber Christmas Tree — cinematic WebGL scene controller.
 * Zero dependencies: WebGL1 + GLSL (shaders.js), Canvas2D light layer, Web Audio (audio.js).
 *
 * Ignition choreography (seconds after the click):
 *   0.00–0.65  Gather  · vortex spirals inward, star shrinks and brightens, camera leans in
 *   0.65–1.15  Bloom   · star flares, an ice shockwave races across the lake, aurora swells
 *   1.15–3.60  Weave   · star becomes a comet on a golden helix, twin ribbons sketch the
 *                        silhouette, 41k particles rise in curling tiers; orbital crane reveal
 *   3.60–4.80  Crown   · star lands with a layered cross flare, snow wakes, UI breathes in
 */
(function (global) {
  "use strict";

  const SH = global.BlueHourShaders;

  const IS_COMPACT_VIEW = Math.min(window.innerWidth, window.innerHeight) < 600;
  const TOTAL_PARTICLES = IS_COMPACT_VIEW ? 56000 : 96000;
  const SNOW_COUNT = IS_COMPACT_VIEW ? 1400 : 2000;
  const TREE_HEIGHT = 5.65;
  const TREE_BASE_RADIUS = 2.46;
  const STAR_Y = 5.88;
  const STAR_REST_Y = 0.92;
  const RIBBON_TURNS = 3.25;
  const FOV_Y = (44 * Math.PI) / 180;
  const TAN_HALF = Math.tan(FOV_Y * 0.5);
  const TAU = Math.PI * 2;

  // Choreography cues (seconds after ignition)
  const T_BLOOM = 0.65;
  const T_WEAVE = 1.15;
  const COMET_DUR = 2.4;
  const FORM_DUR = 2.45;
  const T_CROWN = T_WEAVE + COMET_DUR; // 3.55: star lands
  const T_UI = 3.95;
  const T_END = 4.8;

  const ECHO_TOKENS = ["0x12", "λ", "cos(θ)", "01", "✦", "10", "0xFF", "∑", "π", "sin(φ)", "dec25", "::", "∞", "Δt", "⟨ψ⟩", "{ }"];

  /* =========================================================
     Math helpers (column-major 4x4 for WebGL)
     ========================================================= */
  function mat4Perspective(out, fovy, aspect, near, far) {
    const f = 1.0 / Math.tan(fovy * 0.5);
    const nf = 1.0 / (near - far);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  }

  function mat4LookAt(out, eye, center, up) {
    let zx = eye[0] - center[0];
    let zy = eye[1] - center[1];
    let zz = eye[2] - center[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len;
    zy /= len;
    zz /= len;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len;
    xy /= len;
    xz /= len;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  }

  function mat4Multiply(out, a, b) {
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4];
      const b1 = b[c * 4 + 1];
      const b2 = b[c * 4 + 2];
      const b3 = b[c * 4 + 3];
      out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function projectPoint(m, x, y, z, width, height) {
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cz = m[2] * x + m[6] * y + m[10] * z + m[14];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.15) return null;
    const invW = 1.0 / cw;
    const ndcZ = cz * invW;
    if (ndcZ < -1.2 || ndcZ > 1.2) return null;
    return {
      x: (cx * invW * 0.5 + 0.5) * width,
      y: (0.5 - cy * invW * 0.5) * height,
      w: cw
    };
  }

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

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  }

  function easeInOutCubic(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeInOutSine(t) {
    return 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
  }

  function easeOutBack(t) {
    t = clamp(t, 0, 1);
    const c1 = 1.4;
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

  /* =========================================================
     Choreography geometry
     ========================================================= */
  function coneRadius(y) {
    const hr = clamp((y - 0.28) / (TREE_HEIGHT - 0.32), 0, 1);
    return TREE_BASE_RADIUS * Math.pow(1 - hr, 0.92);
  }

  // Exact helix the ribbon particles settle on (matches PARTICLE_VS incl. its uTime * 0.26 drift)
  function ribbonPoint(s, ribbonId, t) {
    const ang = s * RIBBON_TURNS * TAU + (ribbonId ? Math.PI : 0) + t * 0.26;
    const r = TREE_BASE_RADIUS * 1.05 * Math.pow(1 - s, 0.94) + 0.07;
    return [Math.cos(ang) * r, 0.22 + s * (TREE_HEIGHT - 0.26), Math.sin(ang) * r];
  }

  // Comet path: launch from the vortex heart, ride the helix, settle onto the crown
  function cometPoint(s, ribbonId, t) {
    const p = ribbonPoint(s, ribbonId, t);
    const w0 = smoothstep(0.0, 0.09, s);
    const w1 = smoothstep(0.9, 1.0, s);
    return [
      lerp(lerp(0, p[0], w0), 0, w1),
      lerp(lerp(STAR_REST_Y, p[1], w0), STAR_Y, w1),
      lerp(lerp(0, p[2], w0), 0, w1)
    ];
  }

  // Seconds after ignition at which the comet passes height ratio s (inverse of easeInOutSine)
  function cometHeightToTime(s) {
    const u = Math.acos(clamp(1 - 2 * s, -1, 1)) / Math.PI;
    return T_WEAVE + COMET_DUR * u;
  }

  /* =========================================================
     Particle data — 41,400 points
     ========================================================= */
  function buildParticleData() {
    const vortexPos = new Float32Array(TOTAL_PARTICLES * 3);
    const treePos = new Float32Array(TOTAL_PARTICLES * 3);
    const nebulaPos = new Float32Array(TOTAL_PARTICLES * 3);
    const colors = new Float32Array(TOTAL_PARTICLES * 3);
    const meta = new Float32Array(TOTAL_PARTICLES * 4);

    let seed = 20261225;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    // Multi-sheet galaxy-like rings around a calm dark eye
    function setVortex(i, minR, maxR, ringBias) {
      const ringIndex = Math.floor(rand() * 14);
      const baseR = ringBias
        ? lerp(minR, maxR, Math.pow((ringIndex + 0.15 + (rand() - 0.5) * 0.42) / 14, 1.12))
        : lerp(minR, maxR, Math.pow(rand(), 0.72));
      const angle = rand() * TAU;
      const spiralOffset = Math.sin(baseR * 2.4 + angle * 2.0) * 0.08;
      const r = Math.max(1.25, baseR + spiralOffset);
      const sheet = Math.floor(rand() * 3);
      vortexPos[i * 3] = Math.cos(angle) * r;
      vortexPos[i * 3 + 1] = sheet * 0.11 + (rand() - 0.5) * 0.06 + Math.max(0, (2.2 - r) * 0.03);
      vortexPos[i * 3 + 2] = Math.sin(angle) * r;
    }

    function setNebula(i) {
      const arm = i % 3;
      const u = Math.pow(rand(), 0.65);
      const radius = 0.8 + u * 8.6;
      const angle = (arm * TAU) / 3 + radius * 0.68 + (rand() - 0.5) * 1.15;
      const ySpread = (rand() - 0.5) * (2.6 + (1.0 - u) * 2.4);
      nebulaPos[i * 3] = Math.cos(angle) * radius;
      nebulaPos[i * 3 + 1] = 2.8 + ySpread + Math.sin(radius * 0.7) * 0.45;
      nebulaPos[i * 3 + 2] = Math.sin(angle) * radius;
    }

    function setColor(i, r, g, b) {
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    function setMeta(i, size, layer, h) {
      meta[i * 4] = size;
      meta[i * 4 + 1] = rand();
      meta[i * 4 + 2] = layer;
      meta[i * 4 + 3] = h;
    }

    let idx = 0;

    // Layer 0: 12-tier sculpted pine boughs with deep velvet interior & warm champagne micro-lights (66%)
    const BOUGH_COUNT = Math.floor(TOTAL_PARTICLES * 0.66);
    for (let k = 0; k < BOUGH_COUNT; k++, idx++) {
      const hRatio = 1.0 - Math.pow(rand(), 0.74);
      const tierCount = 12.0;
      const tierF = hRatio * tierCount;
      const tierId = Math.floor(tierF);
      const tierPos = tierF - tierId;
      // Distinct overlapping conifer tiers: flared lush lower skirt of each tier, tucked crevice above
      const tierEnvelope = 1.0 - 0.34 * Math.pow(tierPos, 0.78);
      const maxR = TREE_BASE_RADIUS * Math.pow(1.0 - hRatio, 0.90) * tierEnvelope;
      const angle = rand() * TAU;
      const lobes = 8 + Math.floor((1.0 - hRatio) * 4);
      const branchWave = 0.76 + 0.24 * Math.cos(angle * lobes + tierId * 1.37);
      const twigRipple = 0.92 + 0.08 * Math.sin(angle * lobes * 3.0 + tierId * 2.1);

      // Rich volumetric layering: 22% deep interior pine core, 52% mid-boughs, 26% feathered glowing outer tips
      const zone = rand();
      const shellMix =
        zone < 0.22
          ? 0.22 + rand() * 0.44
          : zone < 0.74
            ? 0.62 + Math.pow(rand(), 0.52) * 0.34
            : 0.90 + rand() * 0.14;
      const r = maxR * branchWave * twigRipple * shellMix;

      // Graceful conifer bough droop + subtle icicle fringe dip at outer tips
      const droop = (r / (TREE_BASE_RADIUS + 0.01)) * 0.38 * (1.0 - hRatio * 0.42);
      const fringeDip = shellMix > 0.92 && rand() < 0.35 ? rand() * 0.12 : 0.0;
      const y = 0.26 + hRatio * (TREE_HEIGHT - 0.28) - droop - fringeDip + (rand() - 0.5) * 0.055;

      treePos[idx * 3] = Math.cos(angle) * r;
      treePos[idx * 3 + 1] = Math.max(0.10, y);
      treePos[idx * 3 + 2] = Math.sin(angle) * r;

      // Couture Midnight Sapphire x Champagne Gold x Pearl Frost palette
      const tipWarm = shellMix > 0.72 && rand() < 0.26;
      const roseFrost = !tipWarm && shellMix > 0.78 && rand() < 0.09;
      if (tipWarm) {
        // Warm champagne gold & soft amber micro-lights nestled inside midnight pine
        const w = rand();
        setColor(idx, lerp(0.88, 1.0, w), lerp(0.74, 0.89, w), lerp(0.48, 0.72, w));
      } else if (roseFrost) {
        // Whisper of frosted pearl-rose shimmer for luxury warmth
        setColor(idx, 0.92, 0.80, 0.88);
      } else {
        // Deep velvet midnight-indigo interior -> royal sapphire -> glacial ice-silver tips
        const edge = clamp(shellMix * 0.82 + hRatio * 0.20, 0, 1);
        if (edge < 0.48) {
          const t = edge / 0.48;
          setColor(idx, lerp(0.03, 0.10, t), lerp(0.10, 0.30, t), lerp(0.32, 0.74, t));
        } else {
          const t = (edge - 0.48) / 0.52;
          setColor(idx, lerp(0.10, 0.56, t), lerp(0.30, 0.84, t), lerp(0.74, 1.0, t));
        }
        if (shellMix > 0.94 && rand() < 0.14) setColor(idx, 0.86, 0.95, 1.0);
      }

      // Mix of ultra-fine stardust specks + lush mid-needle clusters
      const isFineDust = rand() < 0.52;
      const ptSize = isFineDust
        ? 0.42 + rand() * 0.55
        : 0.85 + rand() * 1.05 + (tipWarm ? 0.28 : 0.0);
      setMeta(idx, ptSize, 0.0, hRatio);
      setVortex(idx, 1.45, 7.9, true);
      setNebula(idx);
    }

    // Layer 1: twin stardust streams trailing the couture silk ribbon (13%)
    const RIBBON_COUNT = Math.floor(TOTAL_PARTICLES * 0.13);
    for (let k = 0; k < RIBBON_COUNT; k++, idx++) {
      const ribbonId = k % 2;
      const t = rand();
      const angle = t * RIBBON_TURNS * TAU + (ribbonId ? Math.PI : 0);
      const baseR = TREE_BASE_RADIUS * 1.05 * Math.pow(1.0 - t, 0.93) + 0.08;
      const r = baseR + (rand() - 0.5) * 0.16 * (1.0 - t * 0.45);
      const y = 0.22 + t * (TREE_HEIGHT - 0.26) + (rand() - 0.5) * 0.09;

      treePos[idx * 3] = Math.cos(angle) * r;
      treePos[idx * 3 + 1] = y;
      treePos[idx * 3 + 2] = Math.sin(angle) * r;

      if (ribbonId === 0) {
        // Ice-diamond & pale cyan-violet stardust counter-helix
        setColor(idx, lerp(0.46, 0.82, t), lerp(0.78, 0.95, t), 1.0);
      } else {
        // Warm champagne-gold & ivory stardust hugging the silk ribbon
        setColor(idx, lerp(0.92, 1.0, rand()), lerp(0.80, 0.92, rand()), lerp(0.56, 0.78, rand()));
      }

      setMeta(idx, 0.55 + rand() * 1.15, 1.0, t);
      setVortex(idx, 1.55, 6.4, true);
      setNebula(idx);
    }

    // Layer 2: sparkling diamond & warm amber jewel nodes (5%)
    const JEWEL_COUNT = Math.floor(TOTAL_PARTICLES * 0.05);
    for (let k = 0; k < JEWEL_COUNT; k++, idx++) {
      const hRatio = 0.03 + Math.pow(rand(), 0.80) * 0.92;
      const r = TREE_BASE_RADIUS * Math.pow(1.0 - hRatio, 0.90) * (0.82 + rand() * 0.22);
      const angle = rand() * TAU;
      treePos[idx * 3] = Math.cos(angle) * r;
      treePos[idx * 3 + 1] = 0.28 + hRatio * (TREE_HEIGHT - 0.36);
      treePos[idx * 3 + 2] = Math.sin(angle) * r;
      const pick = rand();
      if (pick < 0.48) setColor(idx, 0.64, 0.90, 1.0); // glacial diamond
      else if (pick < 0.86) setColor(idx, 1.0, 0.86, 0.62); // warm champagne gold
      else setColor(idx, 0.96, 0.82, 0.88); // frosted pearl-rose
      setMeta(idx, 1.45 + rand() * 1.65, 2.0, hRatio);
      setVortex(idx, 1.7, 7.2, true);
      setNebula(idx);
    }

    // Layer 3: deep midnight energy spine & inner depth anchor (4%)
    const CORE_COUNT = Math.floor(TOTAL_PARTICLES * 0.04);
    for (let k = 0; k < CORE_COUNT; k++, idx++) {
      const hRatio = rand();
      const angle = rand() * TAU;
      const r = 0.28 * (1.0 - hRatio * 0.74) * Math.sqrt(rand());
      treePos[idx * 3] = Math.cos(angle) * r;
      treePos[idx * 3 + 1] = hRatio * (TREE_HEIGHT - 0.15);
      treePos[idx * 3 + 2] = Math.sin(angle) * r;
      setColor(idx, lerp(0.06, 0.26, hRatio), lerp(0.18, 0.56, hRatio), lerp(0.55, 0.95, hRatio));
      setMeta(idx, 0.7 + rand() * 0.95, 3.0, hRatio);
      setVortex(idx, 1.35, 3.6, false);
      setNebula(idx);
    }

    // Layer 4: persistent concentric ground stardust skirt (remaining ~12%)
    while (idx < TOTAL_PARTICLES) {
      setVortex(idx, 1.35, 8.6, true);
      const vx = vortexPos[idx * 3];
      const vy = vortexPos[idx * 3 + 1];
      const vz = vortexPos[idx * 3 + 2];
      treePos[idx * 3] = vx * 1.04;
      treePos[idx * 3 + 1] = vy * 0.55;
      treePos[idx * 3 + 2] = vz * 1.04;

      const distNorm = clamp((Math.hypot(vx, vz) - 1.35) / 7.25, 0, 1);
      if (rand() < 0.36) {
        setColor(idx, lerp(0.98, 0.74, distNorm), lerp(0.84, 0.68, distNorm), lerp(0.58, 0.68, distNorm));
      } else {
        setColor(idx, lerp(0.36, 0.14, distNorm), lerp(0.72, 0.40, distNorm), lerp(1.0, 0.78, distNorm));
      }
      setMeta(idx, 0.52 + rand() * 1.05, 4.0, 0.0);
      setNebula(idx);
      idx++;
    }

    return { vortexPos, treePos, nebulaPos, colors, meta };
  }

  function buildSnowData() {
    const seeds = new Float32Array(SNOW_COUNT * 4);
    for (let i = 0; i < SNOW_COUNT; i++) {
      seeds[i * 4] = (Math.random() - 0.5) * 24.0;
      seeds[i * 4 + 1] = Math.random() * 12.5 - 1.0;
      seeds[i * 4 + 2] = (Math.random() - 0.5) * 24.0;
      seeds[i * 4 + 3] = Math.random();
    }
    return seeds;
  }

  // Glyph anchors for the occasional cyber echo, spread on the canopy by golden angle
  function buildEchoGlyphs() {
    const glyphs = [];
    const count = 64;
    for (let i = 0; i < count; i++) {
      const hr = 0.04 + (i / count) * 0.9;
      glyphs.push({
        y: 0.3 + hr * (TREE_HEIGHT - 0.42),
        r: TREE_BASE_RADIUS * 1.1 * Math.pow(1 - hr, 0.92) + 0.14,
        angle: i * 2.3999632,
        token: ECHO_TOKENS[(i * 7) % ECHO_TOKENS.length],
        seed: hash1(i * 3.17),
        scale: 0.85 + hash1(i * 9.31) * 0.35
      });
    }
    return glyphs;
  }

  /* =========================================================
     Scene controller
     ========================================================= */
  class BlueHourScene {
    constructor() {
      this.glCanvas = document.getElementById("gl-canvas");
      this.fxCanvas = document.getElementById("fx-canvas");
      this.fx = this.fxCanvas.getContext("2d");
      this.audio = new global.BlueHourAudio();

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = this.maxDpr();
      this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      // Stage: intro | igniting | active
      this.stage = "intro";
      this.mode = "bluehour"; // bluehour (tree) | nebula
      this.igniteStart = 0;
      this.nebulaBlend = 0;

      // Choreography state (all derived from the ignition clock, eased back on replay)
      this.tl = {
        gather: 0, spin: 0, form: 0, comet: 0, skirt: 0, flash: 0, aurora: 0,
        shockR: -1, shockAmt: 0, crown: 0, crownAge: -1, snow: 0.12, introVis: 1, cometTrail: 0
      };

      // Camera (orbit around the tree axis)
      this.cam = { yaw: 0, pitch: 0.44, dist: 9.0, lookY: 0.55 };
      this.camTarget = { yaw: 0, pitch: 0.44, dist: 9.0, lookY: 0.55 };
      this.cam0 = null;
      this.uiShown = false;
      this.tau = 0;
      this.baseActiveDist = 10.2;
      this.activeLookY = 2.75;
      this.isDragging = false;
      this.dragMoved = false;
      this.lastPointer = { x: 0, y: 0 };
      this.hasInteracted = false;

      this.projMat = new Float32Array(16);
      this.viewMat = new Float32Array(16);
      this.viewProj = new Float32Array(16);
      this.eye = [0, 0, 0];
      this.basis = { fwd: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0] };

      // Interaction + ambient easter eggs
      this.pulseProgress = -1;
      this.ripples = [];
      this.meteors = [null, null];
      this.spark = null;
      this.echo = null;
      this.nextMeteor = 3.5;
      this.nextSpark = Infinity;
      this.nextEcho = Infinity;
      this.echoGlyphs = buildEchoGlyphs();

      // Canvas2D detail layer: ribbon, fairy lights, baubles, gifts, fireworks, crystal snow
      this.details = global.BlueHourDetails
        ? new global.BlueHourDetails(this, { projectPoint, coneRadius, ribbonPoint, TREE_HEIGHT, STAR_Y, TAN_HALF })
        : null;

      // Adaptive background resolution (pixel budget for the heavy sky/lake shader)
      this.bgBudget = 1.0e6;
      this.perfAcc = 0;
      this.perfFrames = 0;

      this.startTime = performance.now();
      this.lastFrame = this.startTime;

      this.initUI();
      this.initGL();
      this.resize();
      this.bindEvents();
      requestAnimationFrame((now) => this.loop(now));
    }

    // Phones (incl. WeChat's in-app browser) get a slightly lower density cap for a steady frame rate
    maxDpr() {
      const small = Math.min(window.innerWidth, window.innerHeight) < 600;
      return Math.min(window.devicePixelRatio || 1, small ? 1.6 : 2);
    }

    initUI() {
      // Read-only personalisation from existing links (?to=&msg=) keeps previously shared copy intact
      const params = new URLSearchParams(window.location.search);
      const toParam = (params.get("to") || "").trim().slice(0, 24);
      const msgParam = (params.get("msg") || "").trim().slice(0, 90);
      if (toParam) {
        document.getElementById("intro-recipient").textContent = toParam;
        document.getElementById("header-recipient").textContent = toParam;
        // The chat card in WeChat shows the page title
        document.title = toParam + "，我有一颗圣诞树给你哦 · Merry Christmas";
      }
      if (msgParam) {
        document.getElementById("blessing-copy").textContent = msgParam;
      }

      this.elIgniteBtn = document.getElementById("ignite-btn");
      this.elSoundBtn = document.getElementById("sound-btn");
      this.elReplayBtn = document.getElementById("replay-btn");
      this.elCleanBtn = document.getElementById("clean-btn");
      this.elRestoreBtn = document.getElementById("restore-ui-btn");
      this.elGestureTip = document.getElementById("gesture-tip");
      if (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768) {
        this.elGestureTip.textContent = "单指拖动旋转视角 · 轻点树身点亮许愿脉冲";
      }
      this.elHeader = document.getElementById("scene-header");
      this.elDock = document.getElementById("control-dock");
      this.modeBtns = Array.from(document.querySelectorAll("[data-mode-btn]"));

      if (params.get("auto") === "1") {
        setTimeout(() => this.ignite(false), 120);
      }
    }

    initGL() {
      const gl =
        this.glCanvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" }) ||
        this.glCanvas.getContext("experimental-webgl");
      if (!gl) {
        this.enterFallback("WebGL context unavailable");
        return;
      }
      this.gl = gl;

      try {
        this.bgProg = this.createProgram(SH.FULLSCREEN_VS, SH.BG_FS);
        this.blitProg = this.createProgram(SH.FULLSCREEN_VS, SH.BLIT_FS);
        this.particleProg = this.createProgram(SH.PARTICLE_VS, SH.PARTICLE_FS);
        this.snowProg = this.createProgram(SH.SNOW_VS, SH.SNOW_FS);
      } catch (err) {
        console.error("[BlueHour] shader setup failed, switching to 2D fallback:", err);
        this.gl = null;
        this.enterFallback(err.message);
        return;
      }

      gl.disable(gl.DEPTH_TEST);

      this.quadBuf = this.createBuf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
      const pData = buildParticleData();
      this.pBuffers = {
        vortex: this.createBuf(pData.vortexPos),
        tree: this.createBuf(pData.treePos),
        nebula: this.createBuf(pData.nebulaPos),
        color: this.createBuf(pData.colors),
        meta: this.createBuf(pData.meta)
      };
      this.snowBuf = this.createBuf(buildSnowData());

      this.bgLoc = this.locate(this.bgProg, ["aPos"], [
        "uRes", "uTime", "uHorizon", "uYaw", "uAurora", "uGlow", "uTreeUv", "uTreeTopV", "uStarRefl",
        "uEye", "uFwd", "uRight", "uUp", "uTanHalf", "uMeteor0", "uMeteor1", "uSpark", "uShock"
      ]);
      this.blitLoc = this.locate(this.blitProg, ["aPos"], ["uTex", "uTime"]);
      this.pLoc = this.locate(this.particleProg, ["aVortexPos", "aTreePos", "aNebulaPos", "aColor", "aMeta"], [
        "uViewProj", "uCamPos", "uFocus", "uTime", "uSpin", "uGather", "uForm", "uComet", "uSkirt",
        "uNebula", "uPulse", "uShock", "uScan", "uDpr", "uViewportH"
      ]);
      this.sLoc = this.locate(this.snowProg, ["aSeed"], ["uViewProj", "uFocus", "uTime", "uDpr", "uViewportH", "uDensity"]);

      this.bgTex = gl.createTexture();
      this.bgFbo = gl.createFramebuffer();
      this.bgW = 0;
      this.bgH = 0;
    }

    enterFallback(reason) {
      this.gl = null;
      document.getElementById("fallback-notice").hidden = false;
      console.warn("[BlueHour] running 2D fallback:", reason);
    }

    locate(prog, attribs, uniforms) {
      const gl = this.gl;
      const loc = {};
      attribs.forEach((n) => (loc[n] = gl.getAttribLocation(prog, n)));
      uniforms.forEach((n) => (loc[n] = gl.getUniformLocation(prog, n)));
      return loc;
    }

    createBuf(typedArray) {
      const gl = this.gl;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, typedArray, gl.STATIC_DRAW);
      return buf;
    }

    createProgram(vsSrc, fsSrc) {
      const gl = this.gl;
      const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
      const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error("WebGL link error: " + gl.getProgramInfoLog(prog));
      }
      return prog;
    }

    compileShader(type, src) {
      const gl = this.gl;
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error("WebGL shader error: " + gl.getShaderInfoLog(sh));
      }
      return sh;
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = this.maxDpr();

      this.glCanvas.width = Math.floor(this.width * this.dpr);
      this.glCanvas.height = Math.floor(this.height * this.dpr);
      this.fxCanvas.width = Math.floor(this.width * this.dpr);
      this.fxCanvas.height = Math.floor(this.height * this.dpr);
      this.fx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      if (this.gl) this.resizeBackgroundTarget();

      const aspect = this.width / Math.max(this.height, 1);
      this.baseActiveDist = aspect < 0.78 ? 14.8 : aspect < 1.1 ? 11.4 : 10.2;
      // Portrait phones: aim slightly higher so the faceted crystal crown clears the header with breathing room
      this.activeLookY = aspect < 0.78 ? 3.82 : 2.82;
      if (this.stage === "active" && !this.hasInteracted) {
        this.camTarget.dist = this.baseActiveDist;
        this.camTarget.lookY = this.activeLookY;
      }
    }

    // The sky/lake shader is soft by nature: render it to a reduced target and upsample
    resizeBackgroundTarget() {
      const gl = this.gl;
      const cssPx = this.width * this.height;
      const s = Math.min(this.dpr * 0.85, Math.sqrt(this.bgBudget / Math.max(cssPx, 1)));
      const w = Math.max(64, Math.round(this.width * s));
      const h = Math.max(64, Math.round(this.height * s));
      if (w === this.bgW && h === this.bgH) return;
      this.bgW = w;
      this.bgH = h;
      gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bgFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bgTex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("Background framebuffer incomplete: 0x" + status.toString(16));
      }
    }

    bindEvents() {
      window.addEventListener("resize", () => this.resize());

      this.elIgniteBtn.addEventListener("click", () => this.ignite(true));

      this.modeBtns.forEach((btn) => {
        btn.addEventListener("click", () => this.setMode(btn.getAttribute("data-mode-btn"), false));
      });

      this.elSoundBtn.addEventListener("click", () => {
        this.updateSoundButton(this.audio.toggle());
      });
      this.elReplayBtn.addEventListener("click", () => this.replay());
      this.elCleanBtn.addEventListener("click", () => this.setCleanMode(true));
      this.elRestoreBtn.addEventListener("click", () => this.setCleanMode(false));

      window.addEventListener("keydown", (e) => {
        this.wakeUI();
        if ((e.key === "h" || e.key === "H") && this.stage === "active") {
          this.setCleanMode(!document.body.classList.contains("is-clean"));
        }
      });

      // Dock recedes when the pointer rests; any movement brings it back
      window.addEventListener("pointermove", () => this.wakeUI(), { passive: true });

      this.glCanvas.addEventListener("pointerdown", (e) => {
        if (this.stage !== "active") return;
        this.isDragging = true;
        this.dragMoved = false;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        this.glCanvas.setPointerCapture(e.pointerId);
      });

      this.glCanvas.addEventListener("pointermove", (e) => {
        if (!this.isDragging) return;
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          this.dragMoved = true;
          this.markInteracted();
        }
        this.camTarget.yaw -= dx * 0.0058;
        this.camTarget.pitch = clamp(this.camTarget.pitch + dy * 0.0038, -0.08, 0.72);
        this.lastPointer = { x: e.clientX, y: e.clientY };
      });

      const endDrag = (e) => {
        if (!this.isDragging) return;
        this.isDragging = false;
        if (this.glCanvas.hasPointerCapture(e.pointerId)) {
          this.glCanvas.releasePointerCapture(e.pointerId);
        }
        if (!this.dragMoved && this.stage === "active" && e.type === "pointerup") {
          this.tapPulse(e.clientX, e.clientY);
        }
      };
      this.glCanvas.addEventListener("pointerup", endDrag);
      this.glCanvas.addEventListener("pointercancel", endDrag);

      this.glCanvas.addEventListener(
        "wheel",
        (e) => {
          if (this.stage !== "active") return;
          e.preventDefault();
          this.markInteracted();
          this.camTarget.dist = clamp(this.camTarget.dist + e.deltaY * 0.006, 6.2, 16.5);
        },
        { passive: false }
      );
    }

    wakeUI() {
      document.body.classList.remove("is-idle");
      clearTimeout(this.idleTimer);
      this.idleTimer = setTimeout(() => {
        if (this.stage === "active") document.body.classList.add("is-idle");
      }, 4200);
    }

    markInteracted() {
      if (!this.hasInteracted) {
        this.hasInteracted = true;
        this.elGestureTip.classList.remove("is-visible");
      }
    }

    /* ---------------- Stage control ---------------- */

    ignite(enableAudio) {
      if (this.stage !== "intro") return;
      this.stage = "igniting";
      this.igniteStart = performance.now();
      this.cam0 = Object.assign({}, this.cam);
      this.tl.spin = 0;
      this.uiShown = false;
      document.body.setAttribute("data-stage", "igniting");

      if (enableAudio) {
        this.updateSoundButton(this.audio.setEnabled(true, true));
      }
      this.audio.playIgniteSequence(
        { bloom: T_BLOOM, crown: T_CROWN },
        cometHeightToTime
      );
    }

    revealUI(t) {
      this.uiShown = true;
      this.stage = "active";
      document.body.setAttribute("data-stage", "active");
      this.elHeader.setAttribute("aria-hidden", "false");
      this.elDock.setAttribute("aria-hidden", "false");
      Object.assign(this.camTarget, this.cam);
      this.nextSpark = t + randRange(6, 10);
      this.nextEcho = t + randRange(6, 9);
      if (this.details) this.details.onReveal(t);
      this.wakeUI();
      if (!this.hasInteracted) {
        this.elGestureTip.classList.add("is-visible");
        clearTimeout(this.tipTimer);
        this.tipTimer = setTimeout(() => this.elGestureTip.classList.remove("is-visible"), 7200);
      }
    }

    replay() {
      this.setCleanMode(false);
      this.setMode("bluehour", true);
      this.stage = "intro";
      this.hasInteracted = false;
      this.echo = null;
      this.spark = null;
      this.nextSpark = Infinity;
      this.nextEcho = Infinity;
      if (this.details) this.details.onReplay();
      Object.assign(this.camTarget, { pitch: 0.44, dist: 9.0, lookY: 0.55 });
      document.body.classList.remove("is-idle");
      document.body.setAttribute("data-stage", "intro");
      this.elHeader.setAttribute("aria-hidden", "true");
      this.elDock.setAttribute("aria-hidden", "true");
      this.elGestureTip.classList.remove("is-visible");
    }

    setMode(nextMode, silent) {
      if (nextMode !== "bluehour" && nextMode !== "nebula") return;
      this.mode = nextMode;
      document.body.setAttribute("data-mode", nextMode);
      this.modeBtns.forEach((btn) => {
        const active = btn.getAttribute("data-mode-btn") === nextMode;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", active ? "true" : "false");
      });
      if (!silent) this.audio.playModeShift();
    }

    tapPulse(x, y) {
      this.pulseProgress = -0.15;
      this.ripples.push({ x, y, age: 0 });
      if (this.ripples.length > 6) this.ripples.shift();
      this.audio.playTap();
    }

    updateSoundButton(on) {
      this.elSoundBtn.textContent = on ? "声音：开" : "声音：关";
      this.elSoundBtn.setAttribute("aria-pressed", on ? "true" : "false");
      this.elSoundBtn.classList.toggle("is-toggle-on", on);
    }

    setCleanMode(on) {
      document.body.classList.toggle("is-clean", on);
    }

    /* ---------------- Choreography ---------------- */

    updateTimeline(now, t, dt) {
      const tl = this.tl;
      if (this.stage === "intro") {
        // Rewind gracefully toward the waiting vortex (replay, or idle)
        const k = Math.min(1, dt * 2.2);
        tl.gather = lerp(tl.gather, 0, k);
        tl.form = lerp(tl.form, 0, k);
        tl.comet = lerp(tl.comet, 0, k);
        tl.skirt = lerp(tl.skirt, 0, k);
        tl.crown = lerp(tl.crown, 0, k);
        tl.aurora = lerp(tl.aurora, 0, k);
        tl.snow = lerp(tl.snow, 0.12, k);
        tl.introVis = lerp(tl.introVis, 1, Math.min(1, dt * 1.2));
        tl.flash = 0;
        tl.shockAmt = 0;
        tl.shockR = -1;
        tl.crownAge = -1;
        tl.cometTrail = 0;
        return;
      }

      const tau = (now - this.igniteStart) * 0.001;
      this.tau = tau;
      const bloomAge = tau - T_BLOOM;

      tl.gather = easeInOutCubic(tau / T_BLOOM);
      // Spin accelerates while gathering, then coasts
      tl.spin += dt * (tau < T_WEAVE ? 2.6 * tl.gather : 2.6 * Math.exp(-(tau - T_WEAVE) * 2.5));
      tl.introVis = 1 - smoothstep(0.0, 0.6, tau);
      tl.flash = bloomAge >= 0 ? Math.exp(-bloomAge * 4.2) : 0;
      const shockU = clamp(bloomAge / 1.6, 0, 1);
      tl.shockR = bloomAge >= 0 ? 0.3 + 11.0 * easeOutCubic(shockU) : -1;
      tl.shockAmt = bloomAge >= 0 ? Math.pow(1 - shockU, 1.4) * smoothstep(0, 0.05, bloomAge) : 0;
      tl.skirt = easeOutCubic(clamp(bloomAge / 1.3, 0, 1));
      const swell = bloomAge >= 0 ? Math.exp(-Math.pow((tau - 1.0) / 0.55, 2)) : 0;
      tl.aurora = Math.max(swell, 0.3 * smoothstep(T_BLOOM, 1.6, tau));
      tl.comet = easeInOutSine((tau - T_WEAVE) / COMET_DUR);
      tl.form = clamp((tau - T_WEAVE) / FORM_DUR, 0, 1);
      tl.cometTrail = tau < T_WEAVE ? 0 : 1 - smoothstep(T_CROWN, T_CROWN + 0.9, tau);
      tl.crownAge = tau >= T_CROWN ? tau - T_CROWN : -1;
      tl.crown = tau >= T_CROWN ? 1 : 0;
      tl.snow = 0.12 + 0.88 * smoothstep(T_CROWN + 0.05, T_END, tau);

      if (this.stage === "igniting" && tau >= T_UI && !this.uiShown) {
        this.revealUI(t);
      }
    }

    updateCamera(dt) {
      const cam = this.cam;
      const tg = this.camTarget;
      const spin = this.reducedMotion ? 0 : this.stage === "intro" ? 0.05 : 0.09;

      if (this.stage === "igniting" && this.cam0) {
        // Push-in while gathering, then an orbital crane reveal synced with the weave
        const tau = this.tau || 0;
        const c0 = this.cam0;
        const g = easeInOutCubic(tau / T_BLOOM);
        const crane = easeInOutCubic((tau - T_WEAVE) / 2.75);
        cam.dist = lerp(lerp(c0.dist, c0.dist * 0.86, g), this.baseActiveDist, crane);
        cam.pitch = lerp(c0.pitch + 0.05 * g, -0.03, easeInOutCubic((tau - 1.1) / 2.8));
        cam.lookY = lerp(c0.lookY + 0.1 * g, this.activeLookY, easeInOutCubic((tau - T_WEAVE) / 2.7));
        cam.yaw = c0.yaw + spin * tau + (this.reducedMotion ? 0 : 1.05) * easeInOutCubic((tau - 1.0) / 2.9);
        tg.yaw = cam.yaw;
        return;
      }

      if (!this.isDragging) tg.yaw += dt * spin;
      const follow = this.hasInteracted ? 7.0 : 1.8;
      cam.yaw = lerp(cam.yaw, tg.yaw, Math.min(1, dt * 6.0));
      cam.pitch = lerp(cam.pitch, tg.pitch, Math.min(1, dt * follow));
      cam.dist = lerp(cam.dist, tg.dist, Math.min(1, dt * follow));
      cam.lookY = lerp(cam.lookY, tg.lookY, Math.min(1, dt * 1.8));
    }

    computeMatrices() {
      const cam = this.cam;
      const cp = Math.cos(cam.pitch);
      const eye = this.eye;
      eye[0] = Math.sin(cam.yaw) * cp * cam.dist;
      eye[1] = cam.lookY + Math.sin(cam.pitch) * cam.dist;
      eye[2] = Math.cos(cam.yaw) * cp * cam.dist;
      const center = [0, cam.lookY, 0];

      const aspect = this.width / Math.max(this.height, 1);
      mat4Perspective(this.projMat, FOV_Y, aspect, 0.1, 100.0);
      mat4LookAt(this.viewMat, eye, center, [0, 1, 0]);
      mat4Multiply(this.viewProj, this.projMat, this.viewMat);

      // Camera basis for the background's ray / ice-plane intersection
      const v = this.viewMat;
      this.basis.right = [v[0], v[4], v[8]];
      this.basis.up = [v[1], v[5], v[9]];
      this.basis.fwd = [-v[2], -v[6], -v[10]];
      this.aspect = aspect;
      // Screen horizon: follows camera pitch, compressed for a composed frame
      const r = clamp(Math.tan(cam.pitch) / TAN_HALF, -1.0, 1.4);
      this.horizon = 0.38 + 0.31 * r;
    }

    // North star placement & character for the current moment
    computeStar(t) {
      const tl = this.tl;
      const bob = Math.sin(t * 1.6) * 0.04;
      let pos;
      if (tl.comet > 0.0005) {
        pos = cometPoint(tl.comet, 0, t);
        pos[1] += bob * smoothstep(0.9, 1.0, tl.comet);
      } else {
        pos = [0, STAR_REST_Y + bob, 0];
      }

      const breathe = 0.94 + 0.06 * Math.sin(t * 1.9);
      let scale = 0.62 * breathe;
      let intensity = 0.85;
      scale = lerp(scale, 0.42, tl.gather);
      intensity = lerp(intensity, 1.25, tl.gather);
      scale += 0.95 * tl.flash;
      intensity += 0.5 * tl.flash;
      if (tl.comet > 0.0005) {
        scale = lerp(scale, 0.5, smoothstep(0.0, 0.08, tl.comet));
      }
      if (tl.crownAge >= 0) {
        scale = lerp(0.5, 1.05, easeOutBack(tl.crownAge / 0.75)) * (0.97 + 0.03 * Math.sin(t * 2.2));
        intensity = 1.1;
      } else if (this.stage === "intro" && tl.crown > 0.01) {
        scale = lerp(scale, 1.05, tl.crown);
      }
      scale *= 1 - this.nebulaBlend * 0.5;
      return { pos, scale, intensity };
    }

    /* ---------------- Ambient easter eggs ---------------- */

    updateAmbient(t, dt) {
      const sky = 1 - this.horizon;
      const aspect = this.aspect;

      // Fine polar meteors over the range (also in the opening shot)
      if (t >= this.nextMeteor && this.stage !== "igniting") {
        const slot = this.meteors[0] ? (this.meteors[1] ? -1 : 1) : 0;
        if (slot >= 0 && sky > 0.12) {
          const side = Math.random() < 0.5 ? -1 : 1;
          this.meteors[slot] = {
            x: randRange(-0.36, 0.36) * aspect,
            h: randRange(0.6, 0.94) * sky,
            ang: (side > 0 ? -0.42 : Math.PI + 0.42) + randRange(-0.16, 0.16),
            start: t,
            dur: randRange(0.9, 1.4)
          };
          this.audio.playMeteor();
        }
        this.nextMeteor = t + randRange(5, 11);
      }
      for (let i = 0; i < 2; i++) {
        const m = this.meteors[i];
        if (m && t - m.start > m.dur) this.meteors[i] = null;
      }

      if (this.stage !== "active") return;

      // Distant restrained micro-sparks behind the tree
      if (t >= this.nextSpark) {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.spark = {
          x: side * randRange(0.16, 0.42) * aspect,
          h: randRange(0.3, 0.75) * sky,
          start: t,
          seed: Math.random() * 100
        };
        this.audio.playSpark();
        this.nextSpark = t + randRange(8, 15);
      }
      if (this.spark && t - this.spark.start > 3.6) this.spark = null;

      // Cyber echo: a fleeting holographic scan with half-decoded glyphs
      if (t >= this.nextEcho && this.nebulaBlend < 0.3) {
        this.echo = { start: t, dur: 2.6, dir: Math.random() < 0.65 ? 1 : -1 };
        this.audio.playEcho();
        this.nextEcho = t + randRange(10, 18);
      }
      if (this.echo && t - this.echo.start > this.echo.dur) this.echo = null;
    }

    echoState(t) {
      if (!this.echo) return null;
      const u = (t - this.echo.start) / this.echo.dur;
      const env = smoothstep(0, 0.18, u) * (1 - smoothstep(0.7, 1, u));
      const p = easeInOutSine(u);
      const y = this.echo.dir > 0 ? lerp(0.15, 5.7, p) : lerp(5.7, 0.15, p);
      return { u, env, y, dir: this.echo.dir };
    }

    adaptQuality(dt) {
      if (!this.gl || document.hidden) return;
      this.perfAcc += dt;
      this.perfFrames++;
      if (this.perfFrames < 120) return;
      const avgMs = (this.perfAcc / this.perfFrames) * 1000;
      this.perfAcc = 0;
      this.perfFrames = 0;
      if (avgMs > 21 && this.bgBudget > 0.36e6) {
        this.bgBudget *= 0.7;
        this.resizeBackgroundTarget();
      }
    }

    /* ---------------- Frame loop ---------------- */

    loop(now) {
      requestAnimationFrame((n) => this.loop(n));
      const dt = Math.min((now - this.lastFrame) * 0.001, 0.05);
      this.lastFrame = now;
      const t = (now - this.startTime) * 0.001;

      this.updateTimeline(now, t, dt);
      this.nebulaBlend = lerp(this.nebulaBlend, this.mode === "nebula" ? 1 : 0, Math.min(1, dt * 2.6));
      if (this.pulseProgress > -0.5) {
        this.pulseProgress += dt * 0.85;
        if (this.pulseProgress > 1.55) this.pulseProgress = -1.0;
      }

      this.updateCamera(dt);
      this.computeMatrices();
      this.updateAmbient(t, dt);
      const star = this.computeStar(t);
      const echo = this.echoState(t);

      if (this.gl) {
        this.renderWebGL(t, star, echo);
        if (t > 2) this.adaptQuality(dt);
      } else {
        this.renderFallback2D(t);
      }
      this.renderFX(t, dt, star, echo);
    }

    /* ---------------- WebGL passes ---------------- */

    renderWebGL(t, star, echo) {
      const gl = this.gl;
      const tl = this.tl;
      const W = this.width;
      const H = this.height;

      // Screen anchors the sky shader needs (tree reflection, mirrored star)
      const base = projectPoint(this.viewProj, 0, 0, 0, W, H);
      const top = projectPoint(this.viewProj, 0, STAR_Y, 0, W, H);
      const treeU = base ? base.x / W : 0.5;
      const treeV = base ? 1 - base.y / H : 0.2;
      const topV = top ? 1 - top.y / H : 0.9;
      const mirror = projectPoint(this.viewProj, star.pos[0], -star.pos[1], star.pos[2], W, H);
      const glow = tl.form * (1 - this.nebulaBlend * 0.7);

      // Pass 1: sky, aurora, glacier range and frozen lake -> reduced-resolution target
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bgFbo);
      gl.viewport(0, 0, this.bgW, this.bgH);
      gl.disable(gl.BLEND);
      gl.useProgram(this.bgProg);
      const L = this.bgLoc;
      this.bindAttr(this.quadBuf, L.aPos, 2);
      gl.uniform2f(L.uRes, this.bgW, this.bgH);
      gl.uniform1f(L.uTime, t);
      gl.uniform1f(L.uHorizon, this.horizon);
      gl.uniform1f(L.uYaw, this.cam.yaw);
      gl.uniform1f(L.uAurora, tl.aurora);
      gl.uniform1f(L.uGlow, glow);
      gl.uniform2f(L.uTreeUv, treeU, treeV);
      gl.uniform1f(L.uTreeTopV, topV);
      gl.uniform3f(
        L.uStarRefl,
        mirror ? mirror.x / W : 0,
        mirror ? 1 - mirror.y / H : 0,
        mirror ? star.intensity * (0.35 + 0.65 * tl.introVis) * (1 - this.nebulaBlend) : 0
      );
      gl.uniform3fv(L.uEye, this.eye);
      gl.uniform3fv(L.uFwd, this.basis.fwd);
      gl.uniform3fv(L.uRight, this.basis.right);
      gl.uniform3fv(L.uUp, this.basis.up);
      gl.uniform2f(L.uTanHalf, TAN_HALF * this.aspect, TAN_HALF);
      for (let i = 0; i < 2; i++) {
        const m = this.meteors[i];
        const loc = i === 0 ? L.uMeteor0 : L.uMeteor1;
        if (m) gl.uniform4f(loc, m.x, m.h, m.ang, (t - m.start) / m.dur);
        else gl.uniform4f(loc, 0, 0, 0, -1);
      }
      if (this.spark) gl.uniform4f(L.uSpark, this.spark.x, this.spark.h, t - this.spark.start, this.spark.seed);
      else gl.uniform4f(L.uSpark, 0, 0, -1, 0);
      gl.uniform2f(L.uShock, tl.shockR, tl.shockAmt);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 2: upsample with dither to the full-resolution canvas
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
      gl.useProgram(this.blitProg);
      this.bindAttr(this.quadBuf, this.blitLoc.aPos, 2);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
      gl.uniform1i(this.blitLoc.uTex, 0);
      gl.uniform1f(this.blitLoc.uTime, t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(this.blitLoc.aPos);

      // Screen blending (src + dst·(1−src)) lets dense canopy saturate toward ice-blue, never clip to white
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);

      // Pass 3: 41,400 morphing particles
      const P = this.pLoc;
      gl.useProgram(this.particleProg);
      this.bindAttr(this.pBuffers.vortex, P.aVortexPos, 3);
      this.bindAttr(this.pBuffers.tree, P.aTreePos, 3);
      this.bindAttr(this.pBuffers.nebula, P.aNebulaPos, 3);
      this.bindAttr(this.pBuffers.color, P.aColor, 3);
      this.bindAttr(this.pBuffers.meta, P.aMeta, 4);
      gl.uniformMatrix4fv(P.uViewProj, false, this.viewProj);
      gl.uniform3fv(P.uCamPos, this.eye);
      gl.uniform1f(P.uFocus, this.cam.dist);
      gl.uniform1f(P.uTime, t);
      gl.uniform1f(P.uSpin, tl.spin);
      gl.uniform1f(P.uGather, tl.gather);
      gl.uniform1f(P.uForm, tl.form);
      gl.uniform1f(P.uComet, tl.comet);
      gl.uniform1f(P.uSkirt, tl.skirt);
      gl.uniform1f(P.uNebula, this.nebulaBlend);
      gl.uniform1f(P.uPulse, this.pulseProgress);
      gl.uniform2f(P.uShock, tl.shockR, tl.shockAmt);
      gl.uniform2f(P.uScan, echo ? echo.y : -10, echo ? echo.env : 0);
      gl.uniform1f(P.uDpr, this.dpr);
      gl.uniform1f(P.uViewportH, H);
      gl.drawArrays(gl.POINTS, 0, TOTAL_PARTICLES);
      [P.aVortexPos, P.aTreePos, P.aNebulaPos, P.aColor, P.aMeta].forEach((l) => gl.disableVertexAttribArray(l));

      // Pass 4: depth-of-field snowfall waking from sparse to dense
      const S = this.sLoc;
      gl.useProgram(this.snowProg);
      this.bindAttr(this.snowBuf, S.aSeed, 4);
      gl.uniformMatrix4fv(S.uViewProj, false, this.viewProj);
      gl.uniform1f(S.uFocus, this.cam.dist);
      gl.uniform1f(S.uTime, t);
      gl.uniform1f(S.uDpr, this.dpr);
      gl.uniform1f(S.uViewportH, H);
      gl.uniform1f(S.uDensity, tl.snow);
      gl.drawArrays(gl.POINTS, 0, SNOW_COUNT);
      gl.disableVertexAttribArray(S.aSeed);
      gl.disable(gl.BLEND);
    }

    bindAttr(buf, loc, size) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    }

    /* ---------------- 2D light layer ---------------- */

    renderFX(t, dt, star, echo) {
      const ctx = this.fx;
      if (this.gl) ctx.clearRect(0, 0, this.width, this.height);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const tl = this.tl;
      const details = this.gl ? this.details : null;
      if (details) details.drawBackdrop(ctx, t, dt);
      if (tl.introVis > 0.01 && this.nebulaBlend < 0.9) this.drawStarOrbit(ctx, t, star);
      if (details) details.drawWorld(ctx, t, star);
      if (tl.cometTrail > 0.01) {
        this.drawCometTrail(ctx, t, 0, tl.comet, tl.cometTrail);
        this.drawCometTrail(ctx, t, 1, tl.comet, tl.cometTrail * 0.7);
      }
      if (echo && echo.env > 0.01 && tl.form > 0.95) this.drawEcho(ctx, t, echo);
      this.drawRipples(ctx, dt);

      const sp = projectPoint(this.viewProj, star.pos[0], star.pos[1], star.pos[2], this.width, this.height);
      if (sp) {
        const unit = clamp(this.height / 900, 0.62, 1.25) * clamp(10 / sp.w, 0.75, 1.5);
        this.drawStar(ctx, sp.x, sp.y, star.scale * unit, star.intensity, t);
        if (tl.crownAge >= 0 && tl.crownAge < 1.6) this.drawCrownBloom(ctx, sp.x, sp.y, unit, tl.crownAge);
      }
      if (details) details.drawOverlay(ctx, t, dt);
      ctx.restore();
    }

    // Sculpted faceted 5-point crystalline star + champagne-ice corona & whisper-fine anamorphic glint
    drawStar(ctx, x, y, s, I, t) {
      const pulse = 0.94 + 0.06 * Math.sin(t * 2.5);
      const k = s * pulse;
      const crownMix = smoothstep(0.45, 0.98, this.tl.form);
      ctx.save();
      ctx.translate(x, y);

      // 1. Warm champagne & glacial blue atmospheric corona
      const rHalo = 68 * k;
      const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, rHalo);
      halo.addColorStop(0, `rgba(255, 246, 224, ${(0.68 * I).toFixed(3)})`);
      halo.addColorStop(0.16, `rgba(246, 212, 148, ${(0.34 * I).toFixed(3)})`);
      halo.addColorStop(0.40, `rgba(92, 176, 255, ${(0.14 * I).toFixed(3)})`);
      halo.addColorStop(1, "rgba(30, 90, 200, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, rHalo, 0, TAU);
      ctx.fill();

      // 2. Whisper-thin anamorphic diffraction spikes
      const spike = (len, width, alpha, rot) => {
        ctx.save();
        ctx.rotate(rot);
        const g = ctx.createLinearGradient(-len, 0, len, 0);
        g.addColorStop(0, "rgba(130, 204, 255, 0)");
        g.addColorStop(0.36, `rgba(218, 232, 255, ${(alpha * 0.42).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(255, 248, 232, ${alpha.toFixed(3)})`);
        g.addColorStop(0.64, `rgba(218, 232, 255, ${(alpha * 0.42).toFixed(3)})`);
        g.addColorStop(1, "rgba(130, 204, 255, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.quadraticCurveTo(0, -width, len, 0);
        ctx.quadraticCurveTo(0, width, -len, 0);
        ctx.fill();
        ctx.restore();
      };
      spike(84 * k, 2.2 * k, 0.72 * I, 0);
      spike(92 * k, 2.2 * k, 0.74 * I, Math.PI / 2);

      // 3. Sculpted 3D faceted 5-point champagne-crystal star (emerges cleanly as tree crowns)
      if (crownMix > 0.02) {
        const R = 25 * k * (0.65 + 0.35 * crownMix);
        const rIn = R * 0.40;
        const sway = Math.sin(t * 0.9) * 0.08;
        ctx.save();
        ctx.rotate(sway);
        ctx.globalCompositeOperation = "source-over";
        const verts = [];
        for (let i = 0; i < 10; i++) {
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          const rad = i % 2 === 0 ? R : rIn;
          verts.push([Math.cos(ang) * rad, Math.sin(ang) * rad]);
        }
        // Faceted triangles from center to each edge: alternating sunlit champagne gold & glacial pearl facets
        for (let i = 0; i < 10; i++) {
          const v0 = verts[i];
          const v1 = verts[(i + 1) % 10];
          const lit = i % 2 === 0;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(v0[0], v0[1]);
          ctx.lineTo(v1[0], v1[1]);
          ctx.closePath();
          ctx.fillStyle = lit
            ? `rgba(255, 238, 196, ${(0.88 * crownMix).toFixed(3)})`
            : `rgba(176, 208, 246, ${(0.72 * crownMix).toFixed(3)})`;
          ctx.fill();
        }
        // Crisp glowing wireframe edges + inner star ridge lines
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = `rgba(255, 246, 224, ${(0.92 * crownMix).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.9, 1.25 * k);
        ctx.lineJoin = "miter";
        ctx.beginPath();
        ctx.moveTo(verts[0][0], verts[0][1]);
        for (let i = 1; i < 10; i++) ctx.lineTo(verts[i][0], verts[i][1]);
        ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 250, 238, ${(0.52 * crownMix).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.6, 0.75 * k);
        for (let i = 0; i < 10; i++) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(verts[i][0], verts[i][1]);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Warm pearl-gold radiant core
      const rc = 8.5 * k;
      const heart = ctx.createRadialGradient(0, 0, 0, 0, 0, rc);
      heart.addColorStop(0, `rgba(255, 252, 242, ${Math.min(1, 0.96 * I).toFixed(3)})`);
      heart.addColorStop(0.45, `rgba(255, 232, 186, ${(0.50 * I).toFixed(3)})`);
      heart.addColorStop(1, "rgba(240, 210, 160, 0)");
      ctx.fillStyle = heart;
      ctx.beginPath();
      ctx.arc(0, 0, rc, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Crown landing: expanding hairline ring + brief eight-ray glint
    drawCrownBloom(ctx, x, y, unit, age) {
      const fade = 1 - smoothstep(0, 1.5, age);
      ctx.save();
      ctx.translate(x, y);
      const r = (16 + easeOutCubic(age / 1.4) * 120) * unit;
      ctx.strokeStyle = `rgba(170, 226, 255, ${(0.32 * fade).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
      const rays = Math.exp(-age * 2.4);
      ctx.strokeStyle = `rgba(226, 244, 255, ${(0.42 * rays).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + Math.PI / 8;
        const r0 = 10 * unit;
        const r1 = (24 + 36 * easeOutCubic(age / 0.6)) * unit;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Opening: breathing halo and faint orbiting stardust around the hovering star
    drawStarOrbit(ctx, t, star) {
      const vis = this.tl.introVis * (1 - this.nebulaBlend);
      const [sx, sy, sz] = star.pos;
      const rings = [
        { r: 0.46, tilt: 0.22, speed: 0.9, dots: 7 },
        { r: 0.78, tilt: -0.16, speed: -0.55, dots: 9 }
      ];
      ctx.lineWidth = 0.7;
      rings.forEach((ring, ri) => {
        const pts = [];
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * TAU;
          const px = sx + Math.cos(a) * ring.r;
          const pz = sz + Math.sin(a) * ring.r;
          const py = sy + Math.sin(a) * ring.r * ring.tilt;
          const p = projectPoint(this.viewProj, px, py, pz, this.width, this.height);
          if (p) pts.push(p);
        }
        if (pts.length > 2) {
          ctx.strokeStyle = `rgba(150, 210, 255, ${(0.13 * vis).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
        for (let d = 0; d < ring.dots; d++) {
          const a = t * ring.speed * (1 + d * 0.07) + (d / ring.dots) * TAU + ri;
          const p = projectPoint(
            this.viewProj,
            sx + Math.cos(a) * ring.r,
            sy + Math.sin(a) * ring.r * ring.tilt,
            sz + Math.sin(a) * ring.r,
            this.width,
            this.height
          );
          if (!p) continue;
          const tw = 0.5 + 0.5 * Math.sin(t * 3 + d * 1.7);
          ctx.fillStyle = `rgba(200, 232, 255, ${(0.55 * vis * tw).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.1, 0, TAU);
          ctx.fill();
        }
      });
      const sp = projectPoint(this.viewProj, sx, sy, sz, this.width, this.height);
      if (sp) {
        const breathe = 0.5 + 0.5 * Math.sin(t * 1.3);
        ctx.strokeStyle = `rgba(150, 214, 255, ${(0.10 * vis * (0.6 + 0.4 * breathe)).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 26 + breathe * 6, 0, TAU);
        ctx.stroke();
      }
    }

    // Comet trail along the analytic helix, shedding stardust that drifts and dissolves
    drawCometTrail(ctx, t, ribbonId, s, fade) {
      if (s <= 0.0005) return;
      const N = 40;
      const span = 0.17;
      const warm = ribbonId === 1;
      let prev = null;
      for (let i = 0; i <= N; i++) {
        const f = i / N; // 0 = tail end, 1 = head
        const si = s - span * (1 - f);
        if (si < 0) {
          prev = null;
          continue;
        }
        const p3 = cometPoint(si, ribbonId, t);
        const p = projectPoint(this.viewProj, p3[0], p3[1], p3[2], this.width, this.height);
        if (!p) {
          prev = null;
          continue;
        }
        if (prev) {
          const a = f * f * 0.75 * fade;
          ctx.strokeStyle = warm
            ? `rgba(240, 224, 200, ${a.toFixed(3)})`
            : `rgba(${Math.round(lerp(90, 225, f))}, ${Math.round(lerp(180, 244, f))}, 255, ${a.toFixed(3)})`;
          ctx.lineWidth = 0.4 + f * f * 2.4;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        // Dust motes: deterministic per sample, drifting further as they age
        if (i % 2 === 0 && f < 0.95) {
          const seedBase = Math.floor((si * 900) + ribbonId * 77);
          const age = 1 - f;
          const ox = (hash1(seedBase) - 0.5) * 22 * age;
          const oy = (hash1(seedBase + 9) - 0.3) * 18 * age;
          const da = (1 - age) * 0.6 * fade * (0.5 + 0.5 * hash1(seedBase + 3));
          ctx.fillStyle = warm ? `rgba(246, 230, 206, ${da.toFixed(3)})` : `rgba(190, 232, 255, ${da.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x + ox, p.y + oy, 0.6 + hash1(seedBase + 5) * 0.9, 0, TAU);
          ctx.fill();
        }
        prev = p;
      }
      if (warm && prev && s < 0.97) {
        const g = ctx.createRadialGradient(prev.x, prev.y, 0, prev.x, prev.y, 9);
        g.addColorStop(0, `rgba(255, 244, 226, ${(0.8 * fade).toFixed(3)})`);
        g.addColorStop(1, "rgba(240, 220, 190, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(prev.x, prev.y, 9, 0, TAU);
        ctx.fill();
      }
    }

    // Cyber echo: hairline scan ring with scale ticks and glyphs that half-decode then melt away
    drawEcho(ctx, t, echo) {
      const env = echo.env * (1 - this.nebulaBlend);
      const W = this.width;
      const H = this.height;
      const ringR = coneRadius(echo.y) * 1.12 + 0.12;
      const spin = t * 0.12;

      const pts = [];
      let front = null;
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * TAU;
        const p = projectPoint(this.viewProj, Math.cos(a) * ringR, echo.y, Math.sin(a) * ringR, W, H);
        if (!p) continue;
        pts.push(p);
        if (!front || p.w < front.w) front = p;
      }
      if (pts.length > 2) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = `rgba(90, 180, 255, ${(0.05 * env).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = `rgba(176, 232, 255, ${(0.34 * env).toFixed(3)})`;
        ctx.stroke();
      }
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = `rgba(176, 232, 255, ${(0.26 * env).toFixed(3)})`;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU + spin;
        const tick = i % 6 === 0 ? 0.1 : 0.05;
        const p0 = projectPoint(this.viewProj, Math.cos(a) * ringR, echo.y, Math.sin(a) * ringR, W, H);
        const p1 = projectPoint(this.viewProj, Math.cos(a) * ringR, echo.y + tick, Math.sin(a) * ringR, W, H);
        if (!p0 || !p1) continue;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (front) {
        const deg = ((((this.cam.yaw * 180) / Math.PI) % 360) + 360) % 360;
        ctx.font = '300 9px "JetBrains Mono", Consolas, monospace';
        ctx.fillStyle = `rgba(170, 224, 255, ${(0.4 * env).toFixed(3)})`;
        ctx.fillText(`y ${echo.y.toFixed(2)} · θ ${deg.toFixed(0).padStart(3, "0")}°`, front.x, front.y + 14);
      }

      const center = projectPoint(this.viewProj, 0, echo.y, 0, W, H);
      const centerW = center ? center.w : 10;
      for (let i = 0; i < this.echoGlyphs.length; i++) {
        const g = this.echoGlyphs[i];
        const dy = g.y - echo.y;
        const band = Math.exp(-(dy * dy) / (0.38 * 0.38));
        const passed = echo.dir > 0 ? -dy : dy;
        const trail = passed > 0 ? Math.exp(-passed * 1.7) * 0.6 : 0;
        const w = Math.max(band, trail);
        if (w < 0.04) continue;
        const ang = g.angle + spin;
        const lift = passed > 0 ? passed * 0.05 : 0;
        const p = projectPoint(this.viewProj, Math.cos(ang) * g.r, g.y + lift, Math.sin(ang) * g.r, W, H);
        if (!p || p.w > centerW + 0.35) continue; // front hemisphere only
        const depth = clamp((centerW + 0.35 - p.w) / 2.6, 0.25, 1);
        const alpha = clamp(w * env * depth * 0.72, 0, 0.7);
        const decoding = band > 0.55 && hash1(g.seed * 50 + Math.floor(t * 14)) > 0.45;
        const token = decoding ? ECHO_TOKENS[Math.floor(hash1(g.seed + Math.floor(t * 14)) * ECHO_TOKENS.length)] : g.token;
        const size = clamp((112 / p.w) * g.scale, 8.5, 13);
        ctx.font = `300 ${size.toFixed(1)}px "JetBrains Mono", Consolas, monospace`;
        ctx.fillStyle = band > 0.7 ? `rgba(226, 246, 255, ${alpha.toFixed(3)})` : `rgba(140, 214, 255, ${alpha.toFixed(3)})`;
        ctx.fillText(token, p.x, p.y);
      }
    }

    // Tap feedback: a faint ice ripple and a few motes, capped well below white
    drawRipples(ctx, dt) {
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.age += dt;
        const u = r.age / 1.3;
        if (u >= 1) {
          this.ripples.splice(i, 1);
          continue;
        }
        const a = Math.pow(1 - u, 2);
        ctx.strokeStyle = `rgba(150, 214, 255, ${(0.3 * a).toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, 6 + easeOutCubic(u) * 70, (6 + easeOutCubic(u) * 70) * 0.42, 0, 0, TAU);
        ctx.stroke();
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * TAU + hash1(k + r.x) * 0.6;
          const rad = easeOutCubic(u) * (40 + 30 * hash1(k * 3 + r.y));
          ctx.fillStyle = `rgba(200, 236, 255, ${(0.45 * a).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(r.x + Math.cos(ang) * rad, r.y + Math.sin(ang) * rad * 0.5 - u * 10, 1, 0, TAU);
          ctx.fill();
        }
      }
    }

    renderFallback2D(t) {
      const ctx = this.fx;
      const g = ctx.createLinearGradient(0, 0, 0, this.height);
      g.addColorStop(0, "#030916");
      g.addColorStop(1, "#0a2042");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.width, this.height);
      const cx = this.width * 0.5;
      const baseY = this.height * 0.82;
      const h = this.height * 0.56 * Math.max(this.tl.form, 0.15);
      for (let i = 0; i < 420; i++) {
        const u = i / 420;
        const ang = u * 34 + t * 0.8;
        const r = (1 - u) * Math.min(this.width, this.height) * 0.24;
        ctx.fillStyle = `rgba(120, 210, 255, ${(0.3 + 0.6 * u).toFixed(3)})`;
        ctx.fillRect(cx + Math.cos(ang) * r, baseY - u * h, 2.2, 2.2);
      }
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    global.__blueHourScene = new BlueHourScene();
  });
})(window);
