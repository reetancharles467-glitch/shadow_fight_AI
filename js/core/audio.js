/**
 * @fileoverview Original cinematic Web Audio API sound designer for SHADOW FIGHTER AI.
 * Synthesizes layered punch impacts, heavy hits, armor blocks, wind dodges,
 * turbine energy charges, Shadow Cannon beam/explosion, and dark industrial combat music.
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.sfxVolume = 0.8;
    this.musicVolume = 0.5;
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicPlaying = false;
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.applyVolumes();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolumes(sfxPercent, musicPercent) {
    this.sfxVolume = Math.max(0, Math.min(1, sfxPercent / 100));
    this.musicVolume = Math.max(0, Math.min(1, musicPercent / 100));
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.72, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.24, now, 0.05);
  }

  /**
   * Plays layered cinematic combat sound effects.
   */
  playSfx(type) {
    if (this.sfxVolume <= 0.01) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    switch (type) {
      case 'ui':
        this.tone(540, 760, 0.055, 'triangle', 0.16, now);
        break;

      case 'countdown':
        this.tone(180, 90, 0.16, 'triangle', 0.3, now);
        this.tone(440, 660, 0.14, 'sine', 0.22, now);
        break;

      case 'punch':
        // Fast air whip + tight leather snap
        this.noiseSweep(0.09, 1800, 520, 0.24, now);
        this.tone(210, 75, 0.08, 'triangle', 0.24, now);
        break;

      case 'hit':
        // Deep chest-thud sub + sharp impact crack
        this.tone(135, 38, 0.18, 'sine', 0.56, now);
        this.tone(240, 62, 0.12, 'triangle', 0.36, now);
        this.noiseBurst(0.11, 1450, 0.42, now);
        break;

      case 'block':
        // Dense Kevlar / steel plate deflection clang
        this.tone(680, 290, 0.11, 'triangle', 0.36, now);
        this.tone(1240, 820, 0.08, 'sine', 0.22, now);
        this.noiseBurst(0.06, 2400, 0.28, now);
        break;

      case 'dodge':
        // Crisp directional air dash whoosh
        this.noiseSweep(0.16, 420, 1450, 0.26, now);
        this.tone(280, 520, 0.12, 'sine', 0.14, now);
        break;

      case 'charge':
        // Low industrial turbine power swell
        this.tone(95, 190, 0.22, 'sawtooth', 0.15, now);
        this.tone(190, 380, 0.22, 'sine', 0.14, now);
        break;

      case 'uppercut':
        // Heavy rising kinetic snap + sub punch
        this.noiseSweep(0.14, 600, 2600, 0.3, now);
        this.tone(150, 520, 0.17, 'sawtooth', 0.32, now);
        break;

      case 'kick':
        // Heavy airborne whip + deep impact thump
        this.noiseSweep(0.13, 1400, 380, 0.32, now);
        this.tone(180, 54, 0.16, 'triangle', 0.44, now);
        break;

      case 'counter':
        // Sharp metallic parry + lethal strike chime
        this.tone(860, 1320, 0.12, 'triangle', 0.34, now);
        this.tone(160, 48, 0.18, 'sine', 0.48, now + 0.02);
        this.noiseBurst(0.09, 2100, 0.34, now);
        break;

      case 'special':
      case 'specialCombo':
        // Heavy cinematic finisher impact
        this.tone(150, 42, 0.28, 'sine', 0.58, now);
        this.tone(320, 740, 0.22, 'sawtooth', 0.3, now);
        this.noiseBurst(0.22, 1800, 0.44, now + 0.03);
        break;

      case 'cannonCharge':
        // Rising dark harmonic reactor buildup
        this.tone(88, 260, 0.26, 'sine', 0.22, now);
        this.tone(176, 520, 0.26, 'triangle', 0.12, now);
        break;

      case 'cannonRelease':
        // Massive kinetic discharge + deep sub drop
        this.tone(540, 82, 0.38, 'sawtooth', 0.42, now);
        this.tone(110, 38, 0.46, 'sine', 0.58, now);
        this.noiseSweep(0.32, 3200, 480, 0.46, now);
        break;

      case 'cannonBeam':
        // Sustained dual-detuned energy roar
        this.tone(128, 162, 0.58, 'sawtooth', 0.28, now);
        this.tone(131, 166, 0.58, 'triangle', 0.24, now);
        this.noiseBurst(0.48, 1100, 0.22, now);
        break;

      case 'cannonExplosion':
        // Cinematic shockwave detonation
        this.tone(115, 26, 0.82, 'sine', 0.68, now);
        this.tone(180, 34, 0.65, 'triangle', 0.44, now);
        this.noiseBurst(0.62, 1500, 0.55, now);
        break;

      case 'ko':
        this.tone(140, 30, 0.78, 'sine', 0.64, now);
        this.tone(240, 46, 0.65, 'sawtooth', 0.38, now);
        this.noiseBurst(0.5, 950, 0.48, now);
        break;

      default:
        break;
    }
  }

  tone(startFreq, endFreq, duration, wave, peakGain, startTime) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  noiseBurst(duration, cutoffHz, peakGain, startTime) {
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 1.4);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(startTime);
  }

  noiseSweep(duration, startHz, endHz, peakGain, startTime) {
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, startTime);
    filter.frequency.setValueAtTime(startHz, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), startTime + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(startTime);
  }

  /**
   * Tactical dark industrial pulse during arena combat.
   */
  startCombatMusic() {
    if (this.musicPlaying) return;
    this.unlock();
    if (!this.ctx) return;

    this.musicPlaying = true;
    const bassPattern = [55, 55, 65.41, 55, 73.42, 65.41, 61.74, 55];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicPlaying || !this.ctx || this.musicVolume <= 0.01) return;
      if (this.ctx.state === 'suspended') return;

      const now = this.ctx.currentTime;
      const step = this.musicStep % bassPattern.length;
      const freq = bassPattern[step];

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(step % 4 === 0 ? 420 : 240, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc.start(now);
      osc.stop(now + 0.21);

      // Subtle industrial kick accent on downbeats
      if (step % 4 === 0) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(110, now);
        kick.frequency.exponentialRampToValueAtTime(36, now + 0.12);
        kGain.gain.setValueAtTime(0.28, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        kick.connect(kGain);
        kGain.connect(this.musicGain);
        kick.start(now);
        kick.stop(now + 0.15);
      }

      this.musicStep++;
    }, 235);
  }

  stopCombatMusic() {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
