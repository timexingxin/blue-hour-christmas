/**
 * Blue Hour — GLSL shader sources (WebGL1 / GLSL ES 1.00, zero dependencies).
 *  BG   : polar sky, curtain aurora, 3-layer glacier peaks, valley fog, frozen-lake reflection,
 *         meteors, distant micro-sparks and the ignition shockwave on the ice.
 *  BLIT : upsamples the reduced-resolution background with dithering.
 *  PARTICLE / SNOW : the 41,400-point tree/vortex and depth-of-field snowfall.
 */
(function (global) {
  "use strict";

  const FULLSCREEN_VS = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const BG_FS = `
    precision highp float;
    varying vec2 vUv;

    uniform vec2 uRes;
    uniform float uTime;
    uniform float uHorizon;     // screen-space horizon (uv.y)
    uniform float uYaw;         // camera azimuth, drives layered parallax
    uniform float uAurora;      // extra aurora energy (ignition bloom)
    uniform float uGlow;        // tree luminance reflected on the ice
    uniform vec2 uTreeUv;       // tree base in uv
    uniform float uTreeTopV;    // tree crown in uv.y
    uniform vec3 uStarRefl;     // mirrored north star: uv.xy + intensity
    uniform vec3 uEye;
    uniform vec3 uFwd;
    uniform vec3 uRight;
    uniform vec3 uUp;
    uniform vec2 uTanHalf;
    uniform vec4 uMeteor0;      // x, h, angle, life (<0 = off)
    uniform vec4 uMeteor1;
    uniform vec4 uSpark;        // x, h, age (<0 = off), seed
    uniform vec2 uShock;        // ring radius on ice (world), amount

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm3(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 3; i++) {
        v += a * noise(p);
        p = p * 2.03 + vec2(17.1, 31.7);
        a *= 0.5;
      }
      return v / 0.875;
    }

    /* ---------------- Sky ---------------- */
    vec3 skyBase(float h) {
      vec3 horizonCol = vec3(0.036, 0.104, 0.235);
      vec3 midCol = vec3(0.011, 0.032, 0.094);
      vec3 zenithCol = vec3(0.004, 0.009, 0.032);
      vec3 c = mix(horizonCol, midCol, smoothstep(0.0, 0.26, h));
      return mix(c, zenithCol, smoothstep(0.22, 0.82, h));
    }

    vec3 stars(vec2 p) {
      vec3 c = vec3(0.0);
      for (int L = 0; L < 2; L++) {
        float fl = float(L);
        float scale = mix(64.0, 132.0, fl);
        vec2 g = (p + vec2(uYaw * 0.26, 0.0)) * scale;
        vec2 id = floor(g);
        vec2 f = fract(g) - 0.5;
        float r = hash21(id + fl * 17.0);
        if (r > mix(0.935, 0.958, fl)) {
          vec2 off = (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.56;
          float d = length(f - off);
          float tw = 0.55 + 0.45 * sin(uTime * (0.7 + r * 2.6) + r * 61.0);
          float s = smoothstep(mix(0.12, 0.09, fl), 0.0, d) * tw;
          vec3 tint = mix(vec3(0.68, 0.83, 1.0), vec3(1.0, 0.93, 0.82), step(0.988, r));
          c += tint * s * mix(0.95, 0.5, fl);
        }
      }
      return c;
    }

    // Curtain aurora: folded silk ribbons with vertical ray striations in arctic teal, sapphire & soft amethyst.
    vec3 aurora(vec2 p) {
      vec3 acc = vec3(0.0);
      if (p.y < -0.02) return acc;
      float t = uTime;
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float depth = 1.0 + fi * 0.52;
        float x = p.x * (0.82 + fi * 0.26) + fi * 3.7 + uYaw * (0.32 - fi * 0.06);
        vec2 wp = vec2(x * 0.58 + t * 0.018 * (1.0 + fi * 0.35), fi * 7.1 + t * 0.010);
        float w = fbm3(wp);
        float w2 = fbm3(wp + vec2(0.016, 0.0));
        // Brighter where the curtain folds edge-on toward the viewer
        float fold = clamp(0.013 / (abs(w2 - w) + 0.0045), 0.0, 2.3);
        // Large sweeping swirls bend the curtain like hanging silk
        float swirl = sin(x * 1.18 + t * 0.048 + fi * 2.3 + w * 2.3) * 0.075 + sin(x * 2.6 - t * 0.032 + fi) * 0.026;
        float base = (0.14 + fi * 0.055) + (w - 0.5) * 0.22 / depth + swirl / depth;
        float height = 0.40 - fi * 0.07;
        float k = (p.y - base) / height;
        if (k < -0.2 || k > 1.45) continue;
        float lower = smoothstep(-0.10, 0.02, k);
        float profile = lower * exp(-max(k, 0.0) * 2.05);
        float sx = x + w * 2.6;
        float s1 = noise(vec2(sx * 34.0, t * 0.22 + fi * 4.0));
        float s2 = noise(vec2(sx * 82.0, t * 0.36 - fi * 2.0));
        float sm = s1 * 0.60 + s2 * 0.40;
        float stria = 0.48 + 0.88 * sm * sm;
        float breathe = 0.5 + 0.5 * sin(t * 0.20 + x * 1.25 + fi * 2.1 + w * 4.0);
        // Arctic emerald-teal skirt -> luminous cerulean -> ethereal amethyst-violet upper fringe
        vec3 col = mix(vec3(0.06, 0.62, 0.62), vec3(0.16, 0.52, 1.0), smoothstep(0.0, 0.36, k));
        col = mix(col, vec3(0.38, 0.20, 0.66), smoothstep(0.42, 1.05, k));
        acc += col * profile * stria * (0.40 + 0.60 * breathe) * (0.46 + 0.46 * fold) * (0.50 / depth);
      }
      return acc * (1.16 + 0.62 * uAurora);
    }

    vec3 meteor(vec2 p, vec4 m) {
      if (m.w < 0.0) return vec3(0.0);
      vec2 dir = vec2(cos(m.z), sin(m.z));
      float life = clamp(m.w, 0.0, 1.0);
      vec2 head = m.xy + dir * (0.6 * life);
      float tail = 0.18 * smoothstep(0.0, 0.3, life);
      vec2 rel = p - head;
      float along = dot(rel, -dir);
      if (along < -0.02 || along > tail + 0.02) return vec3(0.0);
      float across = dot(rel, vec2(-dir.y, dir.x));
      float tt = clamp(along / max(tail, 0.001), 0.0, 1.0);
      float width = mix(0.0017, 0.0005, tt);
      float core = exp(-(across * across) / (width * width)) * step(0.0, along);
      float fade = (1.0 - tt) * (1.0 - tt);
      float env = sin(life * 3.14159);
      float headGlow = exp(-dot(rel, rel) / 0.00003);
      vec3 col = mix(vec3(0.86, 0.93, 1.0), vec3(0.24, 0.52, 1.0), tt);
      return (col * core * fade * 0.85 + vec3(0.72, 0.86, 1.0) * headGlow * 0.55) * env;
    }

    // Distant restrained micro-spark: blooms, then droops slowly as it fades.
    vec3 spark(vec2 p) {
      if (uSpark.z < 0.0) return vec3(0.0);
      float age = uSpark.z;
      vec2 c = uSpark.xy - vec2(0.0, 0.010 * age * age);
      vec2 rel = p - c;
      if (dot(rel, rel) > 0.012) return vec3(0.0);
      float ang = atan(rel.y, rel.x);
      float N = 22.0;
      float sector = floor(ang / 6.28318 * N + 0.5);
      float h = hash21(vec2(sector, uSpark.w));
      float a = sector / N * 6.28318 + (h - 0.5) * 0.12;
      vec2 dir = vec2(cos(a), sin(a));
      float R = 0.06 * (0.7 + 0.55 * h) * (1.0 - exp(-age * 2.4));
      vec2 sp = dir * R;
      vec2 pa = rel - sp * 0.5;
      vec2 ba = sp * 0.5;
      float tt = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
      float dd = length(pa - ba * tt);
      float line = exp(-dd * dd / 0.000004) * tt * tt;
      vec2 hd = rel - sp;
      float head = exp(-dot(hd, hd) / 0.000011);
      float fade = exp(-age * 1.05) * smoothstep(0.0, 0.1, age);
      float tw = 0.65 + 0.35 * sin(age * 17.0 + h * 40.0);
      vec3 col = mix(vec3(0.58, 0.78, 1.0), vec3(0.9, 0.94, 1.0), h);
      return col * (line * 0.5 + head * 0.9 * tw) * fade * 0.95;
    }

    /* ---------------- Glacier peaks ---------------- */
    // Broad massif + ridged octaves: glacial arêtes on top of a believable mass
    float ridge(float x, float seed, int oct) {
      float h = noise(vec2(x * 0.45 + seed * 7.0, seed)) * 0.45;
      float a = 0.42;
      float f = 1.0;
      for (int i = 0; i < 4; i++) {
        if (i >= oct) break;
        float n = noise(vec2(x * f + seed * 13.1, seed * 3.7 + float(i) * 5.3));
        n = 1.0 - abs(n * 2.0 - 1.0);
        h += a * pow(n, 1.6);
        f *= 2.17;
        a *= 0.45;
      }
      return h;
    }

    float ridged2(vec2 q) {
      float n1 = 1.0 - abs(noise(q) * 2.0 - 1.0);
      float n2 = 1.0 - abs(noise(q * 2.1 + 7.3) * 2.0 - 1.0);
      return n1 * n1 * 0.65 + n2 * n2 * 0.35;
    }

    // Returns sculpted mountain color + coverage. Moonlight from the upper left.
    vec4 mountainLayer(vec2 p, float seed, float scale, float amp, float baseH,
                       float par, float haze, float light, float refl) {
      if (p.y > baseH + amp * 1.2) return vec4(0.0);
      float x = (p.x + uYaw * par) * scale;
      float top = baseH + amp * ridge(x, seed, 4);
      float dy = top - p.y;
      float aa = 1.6 / uRes.y;
      float cov = smoothstep(-aa, aa, dy);
      if (cov <= 0.0) return vec4(0.0);

      // Macro planes: low-octave slope read along a slanted spur, so light/shadow
      // splits run diagonally down from each summit instead of straight down
      float slant = (noise(vec2(x * 0.9, seed * 5.1)) - 0.5) * 2.6;
      float xs = x + dy * scale * slant;
      float e = 0.01;
      float macro = (ridge(xs + e, seed, 2) - ridge(xs, seed, 2)) / e * amp * scale;
      // Micro facets: a 2D ridged field carves arêtes and couloirs
      vec2 fq = vec2(x * 1.5, dy * scale * 2.2 + seed * 3.0);
      float f0 = ridged2(fq);
      float fx = ridged2(fq + vec2(0.05, 0.0));
      float fy = ridged2(fq + vec2(0.0, 0.05));
      vec3 nrm = normalize(vec3(-(fx - f0) * 9.0, (fy - f0) * 9.0, 1.0));
      float micro = dot(nrm, normalize(vec3(-0.75, 0.35, 0.55)));
      float facing = clamp(macro * 1.4 + (micro - 0.45) * 0.75 - dy / amp * 0.35, -1.0, 1.0);
      // Narrow terminator: crisp rock planes instead of soft cloth-like gradients
      float lit = smoothstep(0.02, 0.26, facing);

      // Wind-scoured rock on the arêtes, snow resting in the hollows, thinning lower down
      float snow = 1.0 - 0.7 * smoothstep(0.6, 0.9, f0) * smoothstep(0.004, 0.03, dy);
      snow *= 1.0 - 0.55 * smoothstep(0.03, amp * 0.9, dy);

      vec3 litSnow = vec3(0.30, 0.45, 0.70) * light;
      vec3 shadeSnow = vec3(0.026, 0.062, 0.150) * (0.75 + 0.25 * light);
      vec3 rock = vec3(0.008, 0.017, 0.042);
      vec3 col = mix(rock, mix(shadeSnow, litSnow, lit), snow);
      // Fine fall-line striations: wind-packed snow and rock seams
      float stri = noise(vec2((x + dy * scale * slant * 0.5) * 34.0, dy * scale * 3.2 + seed));
      col *= 0.82 + 0.34 * stri;

      // Crisp moonlit cornice on the crest, aurora skylight on upper slopes
      float rim = exp(-dy * uRes.y * 0.55) * (0.25 + 0.75 * lit);
      col += vec3(0.56, 0.80, 1.0) * rim * 0.5 * light;
      col += vec3(0.03, 0.17, 0.22) * (0.5 + 0.7 * uAurora) * exp(-dy * 30.0) * 0.6;
      // Sink the feet into gloom, then aerial perspective toward the horizon haze
      col *= mix(1.0, 0.42, smoothstep(0.0, amp * 0.8, dy));
      vec3 hazeCol = vec3(0.060, 0.150, 0.300);
      col = mix(col, hazeCol, haze);
      col *= 1.0 - refl * 0.4;
      return vec4(col, cov);
    }

    vec3 valleyMist(vec3 col, vec2 p, float lift, float amount) {
      float band = exp(-abs(p.y - lift) * 42.0);
      float n = fbm3(vec2(p.x * 2.2 + uTime * 0.014 + uYaw * 0.55, p.y * 9.0 - uTime * 0.01));
      return mix(col, vec3(0.072, 0.162, 0.310), band * amount * (0.35 + 0.65 * n));
    }

    vec3 scene(vec2 p, float refl) {
      vec3 col = skyBase(p.y);
      col += stars(p) * smoothstep(0.015, 0.16, p.y) * (1.0 - refl * 0.65);
      col += aurora(p);
      col += meteor(p, uMeteor0) + meteor(p, uMeteor1);
      col += spark(p);

      vec4 m = mountainLayer(p, 1.3, 4.2, 0.13, -0.006, 0.42, 0.48, 0.95, refl);
      col = mix(col, m.rgb, m.a);
      col = valleyMist(col, p, 0.016, 0.38);
      m = mountainLayer(p, 4.7, 5.6, 0.088, -0.008, 0.52, 0.24, 0.78, refl);
      col = mix(col, m.rgb, m.a);
      col = valleyMist(col, p, 0.006, 0.34);
      m = mountainLayer(p, 9.2, 7.4, 0.056, -0.010, 0.64, 0.08, 0.58, refl);
      col = mix(col, m.rgb, m.a);
      // Low polar fog melting the range into the far shore
      col = valleyMist(col, p, 0.0, 0.42);
      return col;
    }

    void main() {
      vec2 uv = vUv;
      float aspect = uRes.x / max(uRes.y, 1.0);
      vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - uHorizon);
      vec3 col;

      if (p.y >= 0.0) {
        col = scene(p, 0.0);
      } else {
        // ---- Frozen lake: true ray / ice-plane intersection for world-anchored detail ----
        vec2 ndc = uv * 2.0 - 1.0;
        vec3 dir = normalize(uFwd + ndc.x * uTanHalf.x * uRight + ndc.y * uTanHalf.y * uUp);
        float d = -p.y;
        vec2 wxz = vec2(0.0, 900.0);
        float dist = 900.0;
        if (dir.y < -0.0005) {
          dist = -uEye.y / dir.y;
          wxz = uEye.xz + dir.xz * dist;
        }
        float far = clamp(dist / 60.0, 0.0, 1.0);

        vec2 q = wxz * 0.8;
        float n1 = noise(q * 1.25 + vec2(uTime * 0.05, 0.0));
        float n2 = noise(q * 1.25 + vec2(3.7, -uTime * 0.04));
        vec2 rip = vec2(n1, n2) - 0.5;
        float ripAmt = mix(0.004, 0.034, smoothstep(0.0, 0.5, d));
        vec2 rp = vec2(p.x + rip.x * ripAmt * 0.5, d * 0.94 + rip.y * ripAmt);
        vec3 refl = scene(rp, 1.0);

        float cosV = clamp(-dir.y, 0.0, 1.0);
        // Art-directed Fresnel: keep the mirror strong near the shore, fading toward the viewer
        float fres = max(0.10 + 0.90 * pow(1.0 - cosV, 4.0), 0.22 + 0.7 * exp(-d * 3.4));
        vec3 ice = vec3(0.005, 0.016, 0.040) + vec3(0.010, 0.030, 0.062) * exp(-d * 2.6);
        col = ice + refl * fres * 0.8;

        // Ice micro-texture: hairline fractures and faint frost glints
        float c = noise(wxz * 1.4 + 11.0);
        float crack = smoothstep(0.03, 0.0, abs(c - 0.5)) * (1.0 - far);
        col += vec3(0.10, 0.20, 0.34) * crack * 0.10;
        vec2 cell = floor(wxz * 11.0);
        float gh = hash21(cell);
        if (gh > 0.986) {
          float tw = 0.5 + 0.5 * sin(uTime * 2.2 + gh * 90.0 + uYaw * 14.0);
          vec2 cf = fract(wxz * 11.0) - 0.5;
          col += vec3(0.62, 0.82, 1.0) * smoothstep(0.22, 0.0, length(cf)) * tw * tw * 0.35 * (1.0 - far) * exp(-dist * 0.05);
        }

        // Stardust light pooling on the ice around the vortex / tree base
        float rr = length(wxz);
        col += vec3(0.030, 0.095, 0.21) * exp(-rr * rr * 0.03) * (0.55 + 0.6 * uGlow);

        // Ignition shockwave racing across the ice, trailed by glittering dust
        if (uShock.y > 0.001) {
          float rk = (rr - uShock.x) / 0.32;
          float ring = exp(-rk * rk);
          float wk = (rr - uShock.x * 0.86) / 0.9;
          float wake = exp(-wk * wk);
          float dust = step(0.93, hash21(floor(wxz * 7.0) + 0.5)) * wake;
          col += (vec3(0.28, 0.66, 1.0) * ring * 0.5 + vec3(0.62, 0.84, 1.0) * dust * 0.32) * uShock.y;
        }

        // Rippled vertical reflection of the luminous tree
        float dxT = (p.x - (uTreeUv.x - 0.5) * aspect) + rip.x * 0.03;
        float treeH = max(uTreeTopV - uTreeUv.y, 0.05);
        float mh = (uTreeUv.y - uv.y) / treeH;
        if (uGlow > 0.001 && mh > -0.05) {
          float w = 0.16 * treeH * (1.0 - clamp(mh, 0.0, 1.0) * 0.8) + 0.004;
          float column = exp(-dxT * dxT / (w * w)) * smoothstep(-0.05, 0.08, mh) * exp(-max(mh, 0.0) * 1.4);
          float streak = 0.62 + 0.38 * sin(dist * 9.0 + rip.y * 12.0 - uTime * 0.6);
          col += vec3(0.07, 0.24, 0.52) * column * streak * uGlow * 0.55;
        }

        // Mirrored north star glint
        if (uStarRefl.z > 0.001) {
          vec2 sd = vec2((uv.x - uStarRefl.x) * aspect + rip.x * 0.012, uv.y - uStarRefl.y);
          float g = exp(-(sd.x * sd.x * 1800.0 + sd.y * sd.y * 420.0));
          col += vec3(0.55, 0.78, 1.0) * g * uStarRefl.z * 0.22;
        }
      }

      // Soft shoreline mist: no hard horizontal seam between ice and range
      float sy = p.y / 0.016;
      float shore = exp(-sy * sy);
      col = mix(col, vec3(0.064, 0.150, 0.290), shore * 0.32);

      // Gentle cold backlight behind the tree
      vec2 gd = vec2((uv.x - uTreeUv.x) * aspect, uv.y - mix(uTreeUv.y, uTreeTopV, 0.45));
      col += vec3(0.024, 0.085, 0.20) * exp(-dot(gd, gd) * 3.2) * (0.35 + 0.5 * uGlow);

      // Dither before 8-bit quantization to keep the deep blues band-free
      float dn = hash21(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5;
      col += dn / 255.0;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const BLIT_FS = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform float uTime;
    void main() {
      vec3 c = texture2D(uTex, vUv).rgb;
      float n = fract(sin(dot(gl_FragCoord.xy + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }
  `;

  // 41,400 GPU-morphing points: layered stardust vortex -> woven 9-tier pine -> nebula
  const PARTICLE_VS = `
    precision highp float;
    attribute vec3 aVortexPos;
    attribute vec3 aTreePos;
    attribute vec3 aNebulaPos;
    attribute vec3 aColor;
    attribute vec4 aMeta; // x size, y phase, z layer (0 bough,1 ribbon,2 jewel,3 core,4 skirt), w height ratio

    uniform mat4 uViewProj;
    uniform vec3 uCamPos;
    uniform float uFocus;
    uniform float uTime;
    uniform float uSpin;     // accumulated extra vortex spin while gathering
    uniform float uGather;   // 0..1 vortex contraction
    uniform float uForm;     // 0..1 canopy formation
    uniform float uComet;    // 0..1 comet height (ribbons are drawn behind it)
    uniform float uSkirt;    // 0..1 skirt pushed back out by the shockwave
    uniform float uNebula;
    uniform float uPulse;
    uniform vec2 uShock;     // world radius, amount
    uniform vec2 uScan;      // cyber echo world y, amount
    uniform float uDpr;
    uniform float uViewportH;

    varying vec3 vColor;
    varying float vAlpha;
    varying float vKind;
    varying float vBokeh;

    vec3 rotY(vec3 p, float a) {
      float c = cos(a);
      float s = sin(a);
      return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
    }

    void main() {
      float pSize = aMeta.x;
      float phase = aMeta.y;
      float layer = aMeta.z;
      float h = aMeta.w;

      // ---- Layered stardust vortex with differential speed and breathing ripples ----
      float vr = length(aVortexPos.xz);
      float speed = 0.30 / (0.6 + vr * 0.34) + 0.035;
      vec3 v = rotY(aVortexPos, uTime * speed + uSpin * (1.35 - vr * 0.06));
      float breath = sin(uTime * 0.9 - vr * 1.25 + phase * 0.6);
      v.xz *= 1.0 + breath * 0.012;
      v.y += breath * 0.028 + sin(uTime * 1.3 + phase * 6.2832) * 0.014;
      float g = uGather * uGather * (3.0 - 2.0 * uGather);
      v.xz *= mix(1.0, 0.32 + vr * 0.035, g);
      v.y += g * 0.22 * (1.0 - vr / 9.5);

      vec3 pos = v;
      float morph;
      float flight = 0.0;

      if (layer > 3.5) {
        vec3 sk = rotY(aTreePos, uTime * (0.12 / (0.6 + length(aTreePos.xz) * 0.22)));
        sk.y += sin(uTime * 1.1 + phase * 6.2832) * 0.02;
        morph = uSkirt;
        pos = mix(v, sk, morph);
      } else {
        float localT;
        if (layer > 0.5 && layer < 1.5) {
          localT = clamp((uComet * 1.06 - h + 0.03) / 0.09, 0.0, 1.0);
        } else {
          float delay = 0.10 + h * 0.50 + fract(phase * 13.7) * 0.12;
          localT = clamp((uForm - delay) / 0.28, 0.0, 1.0);
        }
        morph = localT * localT * (3.0 - 2.0 * localT);

        vec3 target = aTreePos;
        float wind = sin(uTime * 0.85 + h * 3.4 + phase * 6.28) * 0.03 * h;
        target.x += wind;
        target.z += cos(uTime * 0.72 + h * 2.8 + phase * 4.2) * 0.022 * h;
        if (layer > 0.5 && layer < 1.5) target = rotY(target, uTime * 0.26);

        // Curling ascent: unwinds as it arrives, lifting out of the vortex
        flight = sin(morph * 3.14159265);
        pos = mix(v, target, morph);
        pos = rotY(pos, flight * (2.0 + (1.0 - h) * 1.5));
        float ca = phase * 6.2832 + morph * 9.0;
        pos += vec3(sin(ca), 0.0, cos(ca)) * flight * 0.28;
        pos.xz *= 1.0 + flight * 0.14;
        pos.y += flight * 0.32 * (1.0 - h);
      }

      if (uNebula > 0.001) {
        vec3 nebP = rotY(aNebulaPos, uTime * 0.075 + phase * 0.2);
        nebP.y += sin(uTime * 0.6 + phase * 6.28) * 0.18;
        pos = mix(pos, nebP, uNebula);
      }

      // Tap pulse travelling up the tree (brightness kept well below white)
      float pulseHit = 0.0;
      if (uPulse > -0.4 && uPulse < 1.45 && layer < 3.5) {
        float dp = clamp(pos.y / 5.7, 0.0, 1.0) - uPulse;
        pulseHit = exp(-dp * dp * 110.0) * morph;
        pos.xz += normalize(pos.xz + vec2(0.0001)) * pulseHit * 0.12;
      }

      // Cyber echo: a hairline holographic band skimming the canopy
      float scanHit = 0.0;
      if (uScan.y > 0.001 && layer < 3.5) {
        float ds = pos.y - uScan.x;
        scanHit = exp(-ds * ds * 26.0) * uScan.y * morph;
      }

      // Shockwave lifting the skirt / vortex dust as it passes
      float shockHit = 0.0;
      if (uShock.y > 0.001 && (layer > 3.5 || morph < 0.05)) {
        float dr = length(pos.xz) - uShock.x;
        shockHit = exp(-dr * dr * 3.0) * uShock.y;
        pos.y += shockHit * 0.14;
      }

      vec4 clipPos = uViewProj * vec4(pos, 1.0);
      gl_Position = clipPos;

      float twinkle = 0.7 + 0.3 * sin(uTime * (1.6 + fract(phase * 17.3) * 2.8) + phase * 62.83);

      // Vortex stardust: ice-silver with sparse champagne motes
      vec3 vortexTint = mix(vec3(0.46, 0.70, 1.0), vec3(0.93, 0.85, 0.70), step(0.8, fract(phase * 7.3)));
      vortexTint *= 0.85 + 0.3 * smoothstep(7.5, 2.0, vr);
      vec3 col = mix(vortexTint, aColor, morph);
      col += vec3(0.20, 0.46, 0.80) * flight * 0.35;
      col += vec3(0.30, 0.62, 0.95) * pulseHit * 0.26;
      col += vec3(0.42, 0.82, 1.0) * scanHit * 0.32;
      col += vec3(0.40, 0.76, 1.0) * shockHit * 0.40;

      // Depth cue: the far side of the tree recedes into midnight velvet, the near side glints crisply
      float dCam = length(pos - uCamPos) - uFocus;
      float cue = clamp(1.0 - dCam * 0.13, 0.38, 1.24);

      float density;
      if (layer < 0.5) density = mix(0.84, 0.48, h * h);
      else if (layer < 1.5) density = 0.76;
      else if (layer < 2.5) density = 0.92;
      else if (layer < 3.5) density = 0.26;
      else density = 0.58;
      float vortexAlpha = 0.52 * (0.45 + 0.55 * smoothstep(9.0, 3.5, vr));
      float alpha = mix(vortexAlpha, density, morph) * (0.44 + 0.56 * twinkle) * cue;
      alpha += pulseHit * 0.10 + scanHit * 0.12;

      // Jewels become large photographic bokeh while they rest in the vortex
      float isJewel = step(1.5, layer) * step(layer, 2.5);
      vBokeh = isJewel * (1.0 - morph);

      float dist = max(clipPos.w, 0.65);
      float baseScale = uViewportH * 0.00126 * uDpr;
      float sizeBoost = (1.0 + isJewel * (1.0 - morph) * 0.7) * (1.0 + pulseHit * 0.2 + scanHit * 0.18 + shockHit * 0.3);
      gl_PointSize = clamp(pSize * sizeBoost * 14.2 * baseScale / dist, 1.0, 30.0);

      vColor = col;
      vAlpha = alpha;
      vKind = layer;
    }
  `;

  const PARTICLE_FS = `
    precision highp float;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vKind;
    varying float vBokeh;

    void main() {
      vec2 p = gl_PointCoord - 0.5;
      float r2 = dot(p, p);
      if (r2 > 0.25) discard;
      float r = sqrt(r2) * 2.0;

      float halo = exp(-r2 * 14.0);
      float core = exp(-r2 * 72.0);
      bool bright = vKind > 0.5 && vKind < 2.5;
      float I = halo * 0.68 + core * (bright ? 1.0 : 0.72);

      // Photographic bokeh disc with a faint bright rim
      if (vBokeh > 0.01) {
        float disc = smoothstep(1.0, 0.84, r) * (0.5 + 0.5 * smoothstep(0.5, 0.9, r));
        I = mix(I, disc * 0.6, vBokeh);
      }
      // Fine diamond glint on jewels
      if (vKind > 1.5 && vKind < 2.5) {
        float cr = exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 8.0) + exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 8.0);
        I += cr * 0.3 * (1.0 - vBokeh);
      }

      // Only the brightest kinds get a whitened specular heart; boughs stay saturated cobalt/ice
      float whiten = vKind < 0.5 ? 0.22 : (bright ? 0.55 : 0.3);
      vec3 c = mix(vColor, vec3(0.92, 0.97, 1.0), clamp(core * whiten, 0.0, 1.0));
      float a = clamp(I * vAlpha * smoothstep(1.0, 0.7, r), 0.0, 1.0);
      gl_FragColor = vec4(c * a, a);
    }
  `;

  // Depth-of-field snowfall: in-focus flakes are crisp, near/far flakes bloom into soft bokeh
  const SNOW_VS = `
    precision highp float;
    attribute vec4 aSeed; // xyz start, w rand
    uniform mat4 uViewProj;
    uniform float uFocus;
    uniform float uTime;
    uniform float uDpr;
    uniform float uViewportH;
    uniform float uDensity;
    varying float vAlpha;
    varying float vBlur;

    void main() {
      vec3 p = aSeed.xyz;
      float r = aSeed.w;
      float fall = 0.2 + fract(r * 7.3) * 0.3;
      p.y = mod(p.y - uTime * fall + 1.0, 12.5) - 1.0;
      p.x += sin(uTime * 0.45 + aSeed.z * 1.7 + r * 6.0) * 0.42;
      p.z += cos(uTime * 0.38 + aSeed.x * 1.3) * 0.42;

      vec4 clip = uViewProj * vec4(p, 1.0);
      gl_Position = clip;
      float dist = max(clip.w, 0.4);
      float blur = clamp(abs(dist - uFocus) / (uFocus * 0.85), 0.0, 1.0);
      vBlur = blur;
      float scale = uViewportH * 0.0014 * uDpr;
      gl_PointSize = clamp((0.7 + r * 1.1) * 17.0 * scale / dist * (1.0 + blur * 2.4), 1.0, 44.0);

      float visible = smoothstep(r, r + 0.06, uDensity);
      float fade = smoothstep(-0.9, 0.4, p.y) * smoothstep(11.4, 8.8, p.y);
      vAlpha = visible * fade * mix(0.62, 0.10, blur);
    }
  `;

  const SNOW_FS = `
    precision highp float;
    varying float vAlpha;
    varying float vBlur;
    void main() {
      vec2 p = gl_PointCoord - 0.5;
      float r2 = dot(p, p);
      if (r2 > 0.25) discard;
      float r = sqrt(r2) * 2.0;
      float soft = exp(-r2 * 13.0);
      float disc = smoothstep(1.0, 0.72, r) * 0.7;
      float a = mix(soft, disc, vBlur) * vAlpha;
      gl_FragColor = vec4(vec3(0.78, 0.90, 1.0) * a, a);
    }
  `;

  global.BlueHourShaders = { FULLSCREEN_VS, BG_FS, BLIT_FS, PARTICLE_VS, PARTICLE_FS, SNOW_VS, SNOW_FS };
})(window);
