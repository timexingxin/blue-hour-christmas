/**
 * Procedural Blue Hour Winter Ambient Audio Engine
 * Zero external audio assets — Web Audio API synthesis with algorithmic reverb,
 * warm Rhodes-like blue-hour chords, crystalline music-box celesta, and
 * whisper-quiet ambient cues for meteors, distant sparks and the cyber echo.
 */
(function (global) {
  "use strict";

  class BlueHourAudio {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.reverbNode = null;
      this.noiseBuffer = null;
      this.enabled = false;
      this.loopTimer = null;
      this.chordIndex = 0;

      // Dreamy "Blue Hour" progression: Dm9 -> BbMaj7 -> Gm9 -> A7sus4
      this.chords = [
        [293.66, 349.23, 440.0, 523.25, 659.25], // Dm9
        [233.08, 293.66, 349.23, 440.0, 587.33], // BbMaj7
        [196.0, 293.66, 349.23, 440.0, 523.25],  // Gm9
        [220.0, 293.66, 329.63, 440.0, 659.25]   // A7sus4
      ];

      this.celestaScale = [587.33, 659.25, 698.46, 880.0, 1046.5, 1174.66, 1318.51];
    }

    init() {
      if (this.ctx) return true;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 24;
      compressor.ratio.value = 4;

      this.reverbNode = this.createImpulseReverb(3.4, 2.6);
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.46;

      const dryGain = this.ctx.createGain();
      dryGain.gain.value = 0.66;

      this.bus = this.ctx.createGain();
      this.bus.connect(dryGain);
      this.bus.connect(this.reverbNode);
      this.reverbNode.connect(wetGain);

      dryGain.connect(compressor);
      wetGain.connect(compressor);
      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // One shared second of white noise for risers, whispers and airy shimmer
      const len = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return true;
    }

    createImpulseReverb(duration, decay) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * duration);
      const impulse = this.ctx.createBuffer(2, length, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        let prev = 0;
        for (let i = 0; i < length; i++) {
          const env = Math.pow(1 - i / length, decay);
          const white = (Math.random() * 2 - 1) * env;
          // Gentle low-pass smoothing for a velvet dark-blue tail
          prev = prev * 0.78 + white * 0.22;
          data[i] = prev;
        }
      }
      const convolver = this.ctx.createConvolver();
      convolver.buffer = impulse;
      return convolver;
    }

    // deferFirstBar: the ignition score plays first, so the ambient loop waits one bar
    setEnabled(on, deferFirstBar) {
      if (on) {
        if (!this.init()) return false;
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch((err) => console.warn("[BlueHourAudio] resume failed:", err));
        }
        this.enabled = true;
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.45, now, 0.35);
        this.startLoop(!!deferFirstBar);
      } else {
        this.enabled = false;
        this.stopLoop();
        if (this.ctx && this.masterGain) {
          const now = this.ctx.currentTime;
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setTargetAtTime(0.0001, now, 0.22);
        }
      }
      return this.enabled;
    }

    toggle() {
      return this.setEnabled(!this.enabled);
    }

    isLive() {
      return this.enabled && !!this.ctx;
    }

    startLoop(deferFirstBar) {
      if (this.loopTimer) return;
      if (!deferFirstBar) this.playBar();
      this.loopTimer = setInterval(() => {
        if (this.enabled) this.playBar();
      }, 4600);
    }

    stopLoop() {
      if (this.loopTimer) {
        clearInterval(this.loopTimer);
        this.loopTimer = null;
      }
    }

    playBar() {
      if (!this.isLive()) return;
      const now = this.ctx.currentTime;
      const chord = this.chords[this.chordIndex % this.chords.length];
      this.chordIndex++;

      chord.forEach((freq, idx) => {
        this.playPadVoice(freq * 0.5, now + idx * 0.06, 4.4, 0.046);
      });

      const arpOffsets = [0.25, 1.05, 1.85, 2.65, 3.45];
      arpOffsets.forEach((offset, i) => {
        const note =
          i % 2 === 0
            ? chord[(i + 1) % chord.length] * 2
            : this.celestaScale[Math.floor(Math.random() * this.celestaScale.length)];
        this.playCelestaNote(note, now + offset, 2.1, 0.034 + Math.random() * 0.012);
      });
    }

    /* ---------- Voices ---------- */

    playPadVoice(freq, startTime, duration, peakGain, attack) {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      osc2.type = "triangle";
      osc.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 1.0025, startTime);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(680, startTime);
      filter.frequency.exponentialRampToValueAtTime(320, startTime + duration);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peakGain, startTime + (attack || 0.9));
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.bus);

      osc.start(startTime);
      osc2.start(startTime);
      osc.stop(startTime + duration + 0.1);
      osc2.stop(startTime + duration + 0.1);
    }

    playCelestaNote(freq, startTime, duration, peakGain) {
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const overGain = this.ctx.createGain();

      osc.type = "sine";
      overtone.type = "sine";
      osc.frequency.setValueAtTime(freq, startTime);
      overtone.frequency.setValueAtTime(freq * 2.0, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      overGain.gain.setValueAtTime(0.0001, startTime);
      overGain.gain.linearRampToValueAtTime(peakGain * 0.22, startTime + 0.012);
      overGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.45);

      osc.connect(gain);
      overtone.connect(overGain);
      gain.connect(this.bus);
      overGain.connect(this.bus);

      osc.start(startTime);
      overtone.start(startTime);
      osc.stop(startTime + duration + 0.05);
      overtone.stop(startTime + duration + 0.05);
    }

    // Glassy bell: inharmonic partials give a clear "ice" strike
    playBell(freq, startTime, duration, peakGain) {
      const partials = [1, 2.76, 5.4];
      const weights = [1, 0.32, 0.12];
      partials.forEach((ratio, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq * ratio, startTime);
        const g = peakGain * weights[i];
        const d = duration / (1 + i * 0.9);
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(g, startTime + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + d);
        osc.connect(gain);
        gain.connect(this.bus);
        osc.start(startTime);
        osc.stop(startTime + d + 0.05);
      });
    }

    // Band-passed noise with a moving center frequency (risers, whispers, air)
    playNoiseSweep(startTime, duration, fromHz, toHz, peakGain, q, attackFrac) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = q || 1.2;
      filter.frequency.setValueAtTime(fromHz, startTime);
      filter.frequency.exponentialRampToValueAtTime(toHz, startTime + duration);
      const gain = this.ctx.createGain();
      const peakAt = startTime + duration * (attackFrac === undefined ? 0.85 : attackFrac);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(peakGain, peakAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.25);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.bus);
      src.start(startTime, Math.random() * 0.5);
      src.stop(startTime + duration + 0.3);
    }

    playGlide(fromHz, toHz, startTime, duration, peakGain) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(fromHz, startTime);
      osc.frequency.exponentialRampToValueAtTime(toHz, startTime + duration);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peakGain, startTime + duration * 0.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      osc.connect(gain);
      gain.connect(this.bus);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.05);
    }

    /* ---------- Ignition score (synced with the 4-act choreography) ---------- */

    /**
     * @param {{bloom:number, crown:number}} cues seconds after ignition
     * @param {(s:number)=>number} heightToTime maps comet height ratio (0..1) to seconds after ignition
     */
    playIgniteSequence(cues, heightToTime) {
      if (!this.isLive()) return;
      const t0 = this.ctx.currentTime + 0.02;

      // Act 1 · Gathering: warm low Dm9 bed swelling in + a soft rising charge
      [73.42, 110.0, 174.61, 261.63, 329.63].forEach((f, i) => {
        this.playPadVoice(f, t0 + i * 0.03, 5.2, 0.05, cues.bloom * 0.95);
      });
      this.playNoiseSweep(t0, cues.bloom, 260, 2600, 0.018, 2.2);
      this.playGlide(196.0, 392.0, t0, cues.bloom + 0.05, 0.012);

      // Act 2 · Bloom: clear impact harmony with a velvet sub and airy shimmer
      const tb = t0 + cues.bloom;
      [587.33, 880.0, 1174.66, 1318.51].forEach((f, i) => {
        this.playBell(f, tb + i * 0.012, 3.2, 0.034);
      });
      this.playGlide(110.0, 55.0, tb, 0.9, 0.06);
      this.playNoiseSweep(tb, 1.1, 6000, 3200, 0.010, 0.8, 0.05);

      // Act 3 · Weave: a crystalline music-box line climbing with the comet
      const climb = [587.33, 659.25, 698.46, 880.0, 1046.5, 1174.66, 1318.51, 1396.91, 1760.0, 2093.0, 2349.32];
      climb.forEach((f, i) => {
        const s = i / (climb.length - 1);
        const at = t0 + heightToTime(s);
        this.playCelestaNote(f, at, 2.2, 0.036 - i * 0.0012);
      });

      // Act 4 · Crown: resolving F(add9) bloom with a high star glint
      const tc = t0 + cues.crown;
      [87.31, 174.61, 261.63, 349.23, 392.0].forEach((f, i) => {
        this.playPadVoice(f, tc + i * 0.05, 5.6, 0.04, 0.7);
      });
      [1760.0, 2349.32, 2637.02].forEach((f, i) => {
        this.playBell(f, tc + 0.05 + i * 0.09, 2.6, 0.016);
      });
    }

    /* ---------- Ambient easter-egg cues (only when sound is on) ---------- */

    playMeteor() {
      if (!this.isLive()) return;
      const now = this.ctx.currentTime;
      this.playGlide(2600, 1500, now, 1.0, 0.006);
      this.playNoiseSweep(now, 0.9, 7000, 2500, 0.004, 1.4, 0.25);
    }

    playSpark() {
      if (!this.isLive()) return;
      const now = this.ctx.currentTime;
      const notes = [1760.0, 2093.0, 2349.32, 2637.02];
      for (let i = 0; i < 3; i++) {
        const f = notes[Math.floor(Math.random() * notes.length)];
        this.playBell(f, now + i * 0.11 + Math.random() * 0.04, 1.6, 0.008);
      }
    }

    playEcho() {
      if (!this.isLive()) return;
      const now = this.ctx.currentTime;
      const blips = [1975.5, 2637.0, 2349.3, 3135.9, 2793.8];
      blips.forEach((f, i) => {
        this.playCelestaNote(f, now + 0.15 + i * 0.16, 0.5, 0.006);
      });
      this.playNoiseSweep(now, 2.2, 1800, 5200, 0.003, 6.0, 0.5);
    }

    playTap() {
      if (!this.isLive()) return;
      const now = this.ctx.currentTime;
      [880.0, 1174.66, 1318.51].forEach((f, idx) => {
        this.playCelestaNote(f, now + idx * 0.07, 1.7, 0.03);
      });
    }

    playModeShift() {
      if (!this.isLive()) return;
      const now = this.ctx.currentTime;
      this.playCelestaNote(1046.5, now, 0.75, 0.026);
      this.playCelestaNote(1318.51, now + 0.06, 0.9, 0.02);
    }
  }

  global.BlueHourAudio = BlueHourAudio;
})(window);
