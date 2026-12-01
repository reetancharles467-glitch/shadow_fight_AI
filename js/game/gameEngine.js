/**
 * @fileoverview Core Gameplay Loop, Collision Resolution, Reaction Time Measurement,
 * FPS Cap Management, Shadow Cannon Beam VFX, Screen Distortion, Dynamic Lighting, and Match Telemetry.
 */

import {
  DIFFICULTY_PROFILES,
  GESTURES,
  GRAPHICS_PRESETS,
  PARTICLE_COUNTS
} from '../core/config.js';
import { Fighter, FIGHTER_STATES } from './fighter.js';
import { AIOpponent } from './aiOpponent.js';
import { ParticlePool } from './particlePool.js';

export class GameEngine {
  constructor({ arenaCanvas, pipCanvas, videoEl, poseTracker, gestureEngine, webcamManager, audio, onHudUpdate, onMatchEnd, onTrackingWarning }) {
    this.canvas = arenaCanvas;
    this.ctx = arenaCanvas.getContext('2d');
    this.pipCanvas = pipCanvas;
    this.pipCtx = pipCanvas.getContext('2d');
    this.video = videoEl;

    this.poseTracker = poseTracker;
    this.gestureEngine = gestureEngine;
    this.webcamManager = webcamManager;
    this.audio = audio;

    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;
    this.onTrackingWarning = onTrackingWarning;

    this.particles = new ParticlePool();
    this.player = new Fighter({ isPlayer: true, name: 'SHADOW PLAYER', maxHp: 100, accentColor: '#00f0ff' });
    this.ai = new Fighter({ isPlayer: false, name: 'CYBER RONIN', maxHp: 115, accentColor: '#ff2a55' });
    this.aiBrain = new AIOpponent('medium');

    this.settings = null;
    this.running = false;
    this.paused = false;
    this.rafId = null;

    this.lastLoopTime = 0;
    this.lastRenderTime = 0;
    this.fpsCounter = 60;
    this.fpsAccum = 0;
    this.fpsFrames = 0;

    // Match telemetry
    this.matchTimeLeft = 99;
    this.countdownTimer = 0;
    this.matchPhase = 'countdown';
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;

    // Shadow Cannon beam & screen distortion state
    this.activeBeam = null; // { timer, duration, originX, originY, targetX, targetY, impacted }
    this.distortionTimer = 0;
    this.cannonAudioTick = 0;
    this.latestGestureTelemetry = {
      cannonCharge: 0,
      cannonReady: false,
      cannonCooldownMs: 0,
      counterReady: false,
      comboSeqStep: 0
    };

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboResetTimer = 0;
    this.punchesThrown = 0;
    this.punchesLanded = 0;
    this.damageDealt = 0;
    this.reactionSamples = [];
    this.lastAiAttackCueTime = 0;
    this.actionCounts = { attacks: 0, blocks: 0, dodges: 0, charges: 0, specials: 0, ultimates: 0 };

    this._onResize = () => this.resizeCanvas();
    window.addEventListener('resize', this._onResize);
  }

  applySettings(settings) {
    this.settings = settings;
    this.poseTracker.applySettings(settings);
    this.resizeCanvas();
  }

  resizeCanvas() {
    if (!this.canvas || !this.settings) return;
    const gfx = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    const dpr = Math.min(window.devicePixelRatio || 1, gfx.dprCap);
    const width = Math.max(320, Math.floor(window.innerWidth * dpr));
    const height = Math.max(240, Math.floor(window.innerHeight * dpr));

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  startMatch(difficulty, settings) {
    this.settings = settings;
    const profile = DIFFICULTY_PROFILES[difficulty] || DIFFICULTY_PROFILES.medium;

    this.player.reset(100);
    this.ai.name = profile.name;
    this.ai.accentColor = profile.accentColor;
    this.ai.reset(profile.maxHp);
    this.aiBrain.setDifficulty(difficulty);
    this.aiBrain.reset();

    this.particles.clear();
    this.gestureEngine.reset();

    this.matchTimeLeft = 99;
    this.matchPhase = 'countdown';
    this.countdownTimer = 2.6;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.activeBeam = null;
    this.distortionTimer = 0;
    this.cannonAudioTick = 0;

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboResetTimer = 0;
    this.punchesThrown = 0;
    this.punchesLanded = 0;
    this.damageDealt = 0;
    this.reactionSamples = [];
    this.lastAiAttackCueTime = 0;
    this.actionCounts = { attacks: 0, blocks: 0, dodges: 0, charges: 0, specials: 0, ultimates: 0 };

    this.resizeCanvas();
    this.running = true;
    this.paused = false;
    this.lastLoopTime = performance.now();
    this.lastRenderTime = this.lastLoopTime;

    this.audio.startCombatMusic();
    this.audio.playSfx('countdown');

    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  pause() {
    this.paused = true;
    this.audio.stopCombatMusic();
  }

  resume() {
    if (!this.running) return;
    this.paused = false;
    this.lastLoopTime = performance.now();
    this.lastRenderTime = this.lastLoopTime;
    this.audio.startCombatMusic();
  }

  stop() {
    this.running = false;
    this.paused = false;
    this.audio.stopCombatMusic();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _loop(now) {
    if (!this.running) return;
    this.rafId = requestAnimationFrame((ts) => this._loop(ts));

    if (this.paused) return;

    const fpsLimit = Number(this.settings?.fpsLimit || 0);
    if (fpsLimit > 0) {
      const minFrameMs = 1000 / fpsLimit;
      if (now - this.lastRenderTime < minFrameMs * 0.94) {
        return;
      }
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastLoopTime) / 1000));
    this.lastLoopTime = now;
    this.lastRenderTime = now;

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fpsCounter = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.poseTracker.processFrame(this.video);
    this._processPlayerPose(now, dt);
    this._updateSimulation(now, dt);
    this._renderArena(now);

    if (this.settings?.showPip !== 'off') {
      this.poseTracker.renderPreview(this.pipCtx, this.video, this.pipCanvas.width, this.pipCanvas.height, true);
    }

    this._emitHudState();
  }

  _processPlayerPose(now, dt) {
    const luma = this.webcamManager.sampleLuminance();

    if (this.poseTracker.trackingLost) {
      this.onTrackingWarning('Tracking lost — step back into full view');
      return;
    }
    if (this.poseTracker.confidence < 0.45) {
      this.onTrackingWarning('Low tracking confidence — face the camera evenly');
      return;
    }
    if (luma.status === 'dark') {
      this.onTrackingWarning('Poor lighting detected — brighten your room');
    } else if (this.poseTracker.slowDeviceDetected) {
      this.onTrackingWarning('Low-power mode active — optimizing FPS');
    } else {
      this.onTrackingWarning(null);
    }

    if (this.matchPhase !== 'fighting') return;

    const result = this.gestureEngine.evaluate(
      this.poseTracker.smoothedLandmarks,
      this.poseTracker.baseline,
      now,
      this.poseTracker.tf
    );

    this.latestGestureTelemetry = result;
    const { event, state, cannonCharge } = result;

    // Continuous posture states
    const isCannonCharging = state === GESTURES.CANNON_CHARGE;
    this.player.setCannonCharge(isCannonCharging, cannonCharge);
    this.player.setBlock(!isCannonCharging && state === GESTURES.BLOCK);
    this.player.setCharge(!isCannonCharging && state === GESTURES.SQUAT);

    // Shadow Cannon inward charging particles + pulsing charge audio
    if (isCannonCharging) {
      const scale = Math.min(this.canvas.width / 1100, this.canvas.height / 650);
      const origin = this.player.getCannonOrigin(this.canvas.width * 0.34, this.canvas.height * 0.80, scale);
      if (this.settings?.effects !== 'off') {
        this.particles.spawnInwardCharge(origin.x, origin.y, 90 * scale, 2, Math.random() < 0.5 ? '#2979ff' : '#b429ff');
      }
      this.cannonAudioTick -= dt;
      if (this.cannonAudioTick <= 0) {
        this.cannonAudioTick = 0.28;
        this.audio.playSfx('cannonCharge');
      }
    }

    if (state === GESTURES.SQUAT && Math.random() < dt * 8) {
      this.actionCounts.charges++;
      if (Math.random() < 0.25) this.audio.playSfx('charge');
    }
    if (state === GESTURES.BLOCK && this.lastAiAttackCueTime > 0) {
      this._recordReaction(now);
    }

    if (!event) return;
    this.aiBrain.observePlayerAction(event);

    switch (event) {
      case GESTURES.SHADOW_CANNON:
        if (this.player.startShadowCannon(42)) {
          this.actionCounts.ultimates++;
          this.punchesThrown++;
          this._launchShadowCannon();
        }
        break;

      case GESTURES.SPECIAL_COMBO:
        if (this.player.startAttack('right', 26, 0.04, 0.30, 'combo')) {
          this.actionCounts.specials++;
          this.punchesThrown++;
          this.audio.playSfx('specialCombo');
          this.particles.spawnText(this.canvas.width * 0.34, this.canvas.height * 0.42, 'SPECIAL COMBO!', '#b429ff', 1.2);
        }
        break;

      case GESTURES.COUNTER_ATTACK:
        if (this.player.startAttack('right', 20, 0.03, 0.22, 'counter')) {
          this.actionCounts.attacks++;
          this.punchesThrown++;
          this.audio.playSfx('counter');
          this.particles.spawnText(this.canvas.width * 0.34, this.canvas.height * 0.42, 'COUNTER!', '#00ff9d', 1.15);
          if (this.lastAiAttackCueTime > 0) this._recordReaction(now);
        }
        break;

      case GESTURES.UPPERCUT:
        if (this.player.startAttack('right', 16, 0.05, 0.24, 'uppercut')) {
          this.actionCounts.attacks++;
          this.punchesThrown++;
          this.audio.playSfx('uppercut');
          if (this.lastAiAttackCueTime > 0) this._recordReaction(now);
        }
        break;

      case GESTURES.FLYING_KICK:
        if (this.player.startAttack('right', 18, 0.05, 0.26, 'kick')) {
          this.actionCounts.attacks++;
          this.punchesThrown++;
          this.audio.playSfx('kick');
          if (this.lastAiAttackCueTime > 0) this._recordReaction(now);
        }
        break;

      case GESTURES.SPECIAL:
        if (this.player.energy >= 50 && this.player.startSpecial(28)) {
          this.actionCounts.specials++;
          this.punchesThrown++;
          this.audio.playSfx('special');
          this._spawnParticleBurst(this.canvas.width * 0.38, this.canvas.height * 0.6, '#b429ff', 1.4);
        } else if (this.player.startAttack('right', 13, 0.06, 0.22, 'punch')) {
          this.actionCounts.attacks++;
          this.punchesThrown++;
          this.audio.playSfx('punch');
        }
        break;

      case GESTURES.RIGHT_PUNCH:
      case GESTURES.LEFT_PUNCH: {
        const hand = event === GESTURES.RIGHT_PUNCH ? 'right' : 'left';
        const dmg = hand === 'right' ? 12 : 10;
        if (this.player.startAttack(hand, dmg, 0.06, 0.22, 'punch')) {
          this.actionCounts.attacks++;
          this.punchesThrown++;
          this.audio.playSfx('punch');
          if (this.lastAiAttackCueTime > 0) this._recordReaction(now);
        }
        break;
      }

      case GESTURES.BLOCK:
        this.actionCounts.blocks++;
        break;

      case GESTURES.JUMP:
      case GESTURES.LEAN_LEFT:
      case GESTURES.LEAN_RIGHT: {
        const dir = event === GESTURES.JUMP ? 'jump' : event === GESTURES.LEAN_LEFT ? 'left' : 'right';
        if (this.player.startDodge(dir)) {
          this.actionCounts.dodges++;
          this.audio.playSfx('dodge');
          if (this.lastAiAttackCueTime > 0) this._recordReaction(now);
        }
        break;
      }

      default:
        break;
    }
  }

  _launchShadowCannon() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const scale = Math.min(w / 1100, h / 650);
    const origin = this.player.getCannonOrigin(w * 0.34, h * 0.80, scale);

    this.activeBeam = {
      timer: 0,
      duration: 0.9,
      originX: origin.x,
      originY: origin.y,
      targetX: w * 0.66,
      targetY: h * 0.59,
      impacted: false
    };

    this.distortionTimer = 0.72;
    this._triggerShake(0.65, 16);
    this.audio.playSfx('cannonRelease');
    window.setTimeout(() => this.audio.playSfx('cannonBeam'), 110);
    this.particles.spawnText(w * 0.45, h * 0.34, 'SHADOW CANNON!!', '#00f0ff', 1.45);
  }

  _recordReaction(now) {
    const delta = Math.round(now - this.lastAiAttackCueTime);
    this.lastAiAttackCueTime = 0;
    if (delta >= 70 && delta <= 1600) {
      this.reactionSamples.push(delta);
    }
  }

  _updateSimulation(now, dt) {
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.distortionTimer > 0) this.distortionTimer = Math.max(0, this.distortionTimer - dt);

    if (this.activeBeam) {
      this.activeBeam.timer += dt;
      const beamProgress = Math.min(1, this.activeBeam.timer / 0.24);
      if (beamProgress >= 1 && !this.activeBeam.impacted) {
        this.activeBeam.impacted = true;
        this._resolveShadowCannonImpact();
      }
      if (this.activeBeam.timer >= this.activeBeam.duration) {
        this.activeBeam = null;
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.particles.update(dt * 0.35);
      return;
    }

    this.particles.update(dt);

    if (this.matchPhase === 'countdown') {
      this.countdownTimer -= dt;
      if (this.countdownTimer <= 0) {
        this.matchPhase = 'fighting';
        this.audio.playSfx('countdown');
      }
      return;
    }

    if (this.matchPhase === 'ko') {
      this.player.update(dt);
      this.ai.update(dt);
      this.countdownTimer -= dt;
      if (this.countdownTimer <= 0) {
        this._finishMatch();
      }
      return;
    }

    this.matchTimeLeft = Math.max(0, this.matchTimeLeft - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.combo = 0;
    }

    this.player.update(dt);
    this.ai.update(dt);

    const aiTick = this.aiBrain.update(dt, this.ai, this.player);
    if (aiTick.startedAttack) {
      this.lastAiAttackCueTime = now;
    }

    this._resolveHit(this.player, this.ai, true);
    this._resolveHit(this.ai, this.player, false);

    if (this.player.hp <= 0 || this.ai.hp <= 0 || this.matchTimeLeft <= 0) {
      this.matchPhase = 'ko';
      this.countdownTimer = 1.65;
      this.audio.playSfx('ko');
      this._triggerShake(0.35, 14);
    }
  }

  _resolveShadowCannonImpact() {
    if (!this.activeBeam) return;
    const x = this.activeBeam.targetX;
    const y = this.activeBeam.targetY;
    const dealt = this.ai.applyDamage(this.player.attackDamage, 0.55);

    this.punchesLanded++;
    this.damageDealt += Math.round(dealt);
    this.combo += 3;
    this.comboResetTimer = 3.2;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.score += Math.round(dealt * 40);

    this.audio.playSfx('cannonExplosion');
    this.hitstopTimer = 0.09;
    this._triggerShake(0.45, 18);
    this._spawnParticleBurst(x, y, '#b429ff', 2.2);
    this._spawnParticleBurst(x, y, '#00f0ff', 1.8);
    if (this.settings?.effects !== 'off') {
      this.particles.spawnRing(x, y, '#2979ff', 210, 8);
      this.particles.spawnRing(x, y, '#b429ff', 150, 5);
    }
    this.particles.spawnText(x, y - 55, `CANNON IMPACT -${Math.round(dealt)}!`, '#00f0ff', 1.4);
  }

  _resolveHit(attacker, defender, attackerIsPlayer) {
    const activeStrike =
      attacker.state === FIGHTER_STATES.ATTACK || attacker.state === FIGHTER_STATES.SPECIAL;
    if (!activeStrike || attacker.attackHasHit) return;

    attacker.attackHasHit = true;

    const impactX = this.canvas.width * (attackerIsPlayer ? 0.57 : 0.43);
    const impactY = this.canvas.height * 0.58;

    if (defender.isInvulnerable() && !attacker.attackIsSpecial) {
      this.particles.spawnText(impactX, impactY - 50, 'DODGED!', '#00f0ff', 0.9);
      return;
    }

    if (defender.isBlocking() && !attacker.attackIsSpecial && attacker.attackStyle !== 'counter') {
      const chip = Math.max(1, Math.round(attacker.attackDamage * 0.22));
      defender.applyDamage(chip, 0);
      attacker.energy = Math.min(100, attacker.energy + 4);
      defender.energy = Math.min(100, defender.energy + 10);
      this.audio.playSfx('block');
      this._spawnParticleBurst(impactX, impactY, '#2979ff', 0.7);
      this.particles.spawnText(impactX, impactY - 40, 'BLOCKED', '#2979ff', 0.95);
      return;
    }

    const dealt = defender.applyDamage(attacker.attackDamage, attacker.attackIsSpecial ? 0.42 : 0.24);
    attacker.energy = Math.min(100, attacker.energy + (attacker.attackIsSpecial ? 0 : 14));
    defender.energy = Math.min(100, defender.energy + 8);

    this.audio.playSfx(attacker.attackIsSpecial ? 'special' : 'hit');
    this.hitstopTimer = attacker.attackIsSpecial ? 0.085 : 0.04;
    this._triggerShake(attacker.attackIsSpecial ? 0.28 : 0.14, attacker.attackIsSpecial ? 14 : 7);

    const styleColors = {
      uppercut: '#00f0ff',
      kick: '#2979ff',
      counter: '#00ff9d',
      combo: '#b429ff',
      special: '#b429ff'
    };
    const hitColor = attackerIsPlayer ? (styleColors[attacker.attackStyle] || '#00f0ff') : '#ff2a55';
    this._spawnParticleBurst(impactX, impactY, hitColor, attacker.attackIsSpecial ? 1.5 : 1.0);
    if (this.settings?.effects !== 'off') {
      this.particles.spawnRing(impactX, impactY, hitColor, attacker.attackIsSpecial ? 155 : 95, attacker.attackIsSpecial ? 6 : 3.5);
    }

    const label =
      attacker.attackStyle === 'uppercut'
        ? `UPPERCUT -${Math.round(dealt)}!`
        : attacker.attackStyle === 'kick'
        ? `FLYING KICK -${Math.round(dealt)}!`
        : attacker.attackStyle === 'counter'
        ? `COUNTER -${Math.round(dealt)}!`
        : attacker.attackStyle === 'combo'
        ? `COMBO FINISHER -${Math.round(dealt)}!`
        : attacker.attackIsSpecial
        ? `OVERDRIVE -${Math.round(dealt)}!`
        : `-${Math.round(dealt)}`;

    this.particles.spawnText(impactX, impactY - 45, label, hitColor, attacker.attackIsSpecial ? 1.25 : 1.0);

    if (attackerIsPlayer) {
      this.punchesLanded++;
      this.damageDealt += Math.round(dealt);
      this.combo++;
      this.comboResetTimer = 2.6;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.score += Math.round(dealt * 25 * (1 + this.combo * 0.15));
    } else {
      this.combo = 0;
    }
  }

  _spawnParticleBurst(x, y, color, mult = 1) {
    if (this.settings?.effects === 'off') return;
    const gfx = GRAPHICS_PRESETS[this.settings?.graphics] || GRAPHICS_PRESETS.medium;
    const baseCount = PARTICLE_COUNTS[this.settings?.particles] || PARTICLE_COUNTS.medium;
    const count = Math.round(baseCount * gfx.particleMultiplier * mult);
    this.particles.spawnBurst(x, y, count, color);
  }

  _triggerShake(duration, intensity) {
    if (this.settings?.effects === 'off') return;
    this.shakeTimer = duration;
    this.shakeIntensity = intensity;
  }

  _renderArena(now = performance.now()) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const gfx = GRAPHICS_PRESETS[this.settings?.graphics] || GRAPHICS_PRESETS.medium;
    const blur = gfx.blurEnabled && this.settings?.effects !== 'off';

    ctx.save();
    if (this.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * this.shakeIntensity * 2;
      const sy = (Math.random() - 0.5) * this.shakeIntensity * 2;
      ctx.translate(sx, sy);
    }

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#07090e');
    sky.addColorStop(0.55, '#0e131d');
    sky.addColorStop(1, '#080a0f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const floorY = h * 0.80;
    this._renderIndustrialArena(ctx, w, h, floorY, gfx.gridDetail, now || performance.now());

    // Dynamic lighting aura during Shadow Cannon charge or beam release
    if (this.settings?.effects !== 'off' && (this.player.state === FIGHTER_STATES.CANNON_CHARGE || this.activeBeam)) {
      this._renderDynamicLighting(ctx, w, h, floorY);
    }

    const scale = Math.min(w / 1100, h / 650);
    this.player.render(ctx, w * 0.34, floorY, scale, blur);
    this.ai.render(ctx, w * 0.66, floorY, scale, blur);

    if (this.activeBeam) {
      this._renderShadowCannonBeam(ctx, blur);
    }

    this.particles.render(ctx, blur);

    if (this.distortionTimer > 0 && this.settings?.effects !== 'off') {
      this._renderScreenDistortion(ctx, w, h);
    }
    ctx.restore();
  }

  _renderDynamicLighting(ctx, w, h, floorY) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const intensity = this.activeBeam ? 0.34 : 0.12 + this.player.cannonChargeRatio * 0.22;
    const lightX = this.activeBeam ? w * 0.5 : w * 0.36;
    const lightY = floorY - h * 0.2;
    const grad = ctx.createRadialGradient(lightX, lightY, 20, lightX, lightY, w * 0.58);
    grad.addColorStop(0, `rgba(0, 240, 255, ${intensity})`);
    grad.addColorStop(0.45, `rgba(180, 41, 255, ${intensity * 0.7})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  _renderShadowCannonBeam(ctx, blur) {
    const b = this.activeBeam;
    const travel = Math.min(1, b.timer / 0.24);
    const fade = b.timer > b.duration * 0.68 ? Math.max(0, 1 - (b.timer - b.duration * 0.68) / (b.duration * 0.32)) : 1;
    const endX = b.originX + (b.targetX - b.originX) * travel;
    const endY = b.originY + (b.targetY - b.originY) * travel;
    const pulse = 1 + Math.sin(b.timer * 48) * 0.14;

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.lineCap = 'round';
    if (blur) {
      ctx.shadowBlur = 32;
      ctx.shadowColor = '#b429ff';
    }

    // Outer purple plasma sheath
    ctx.strokeStyle = 'rgba(180, 41, 255, 0.72)';
    ctx.lineWidth = 48 * pulse;
    ctx.beginPath();
    ctx.moveTo(b.originX, b.originY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Mid electric blue stream
    ctx.strokeStyle = 'rgba(41, 121, 255, 0.9)';
    ctx.lineWidth = 28 * pulse;
    ctx.beginPath();
    ctx.moveTo(b.originX, b.originY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Inner white-cyan core
    ctx.strokeStyle = '#eefaff';
    ctx.lineWidth = 11 * pulse;
    ctx.beginPath();
    ctx.moveTo(b.originX, b.originY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Beam tip energy head
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(endX, endY, 26 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderScreenDistortion(ctx, w, h) {
    const strength = this.distortionTimer / 0.72;
    ctx.save();
    // Chromatic edge flash
    const edgeGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.72);
    edgeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    edgeGrad.addColorStop(1, `rgba(180, 41, 255, ${0.26 * strength})`);
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle energy scan-warp bands
    ctx.strokeStyle = `rgba(0, 240, 255, ${0.22 * strength})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = ((i / 6 + (1 - strength) * 0.5) % 1) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + (Math.random() - 0.5) * 14 * strength);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Renders a realistic underground industrial fight club arena with moving overhead
   * spotlights, structural steel pillars, atmospheric fog, and reflective floor lighting.
   */
  _renderIndustrialArena(ctx, w, h, floorY, detailLevel, nowMs) {
    const t = nowMs * 0.001;
    ctx.save();

    // 1. Industrial steel structural pillars & overhead girder
    ctx.fillStyle = '#090b10';
    const pillarPositions = [0.09, 0.27, 0.73, 0.91];
    for (const px of pillarPositions) {
      const x = w * px;
      const pw = w * 0.032;
      ctx.fillRect(x - pw * 0.5, 0, pw, floorY);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.fillRect(x - pw * 0.5, 0, 2, floorY);
      ctx.fillStyle = '#090b10';
    }

    // Overhead catwalk truss bar
    ctx.fillStyle = '#07080c';
    ctx.fillRect(0, h * 0.09, w, h * 0.035);

    // 2. Distant underground cage fencing silhouette (lightweight lines)
    if (detailLevel >= 12) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      const fenceTop = floorY - h * 0.24;
      ctx.beginPath();
      ctx.moveTo(0, fenceTop);
      ctx.lineTo(w, fenceTop);
      for (let i = 0; i <= 18; i++) {
        const fx = (i / 18) * w;
        ctx.moveTo(fx, fenceTop);
        ctx.lineTo(fx, floorY);
      }
      ctx.stroke();
    }

    // 3. Moving overhead volumetric spotlights
    if (this.settings?.effects !== 'off') {
      const beam1X = w * (0.34 + Math.sin(t * 0.55) * 0.14);
      const beam2X = w * (0.66 + Math.cos(t * 0.48) * 0.14);

      this._drawSpotlightBeam(ctx, w * 0.25, h * 0.09, beam1X, floorY, w * 0.14, 'rgba(56, 189, 248, 0.09)');
      this._drawSpotlightBeam(ctx, w * 0.75, h * 0.09, beam2X, floorY, w * 0.14, 'rgba(255, 59, 78, 0.09)');
    }

    // 4. Atmospheric horizon fog layer
    const fog = ctx.createLinearGradient(0, floorY - h * 0.22, 0, floorY + 12);
    fog.addColorStop(0, 'rgba(15, 23, 42, 0)');
    fog.addColorStop(0.75, 'rgba(30, 41, 59, 0.26)');
    fog.addColorStop(1, 'rgba(15, 19, 27, 0.65)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, floorY - h * 0.22, w, h * 0.24);

    // 5. Industrial concrete / brushed steel arena floor
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
    floorGrad.addColorStop(0, '#12161f');
    floorGrad.addColorStop(0.35, '#0b0e14');
    floorGrad.addColorStop(1, '#050608');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, w, h - floorY);

    // Subtle floor perspective steel plate seams
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const cols = Math.min(12, detailLevel);
    for (let i = -cols; i <= cols; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + i * (w / (cols * 2.2)), floorY);
      ctx.lineTo(w * 0.5 + i * (w / cols), h);
      ctx.stroke();
    }

    // Arena boundary hazard line
    ctx.strokeStyle = 'rgba(255, 59, 78, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(w, floorY);
    ctx.stroke();

    // Specular floor light pools beneath fighters
    this._drawFloorPool(ctx, w * 0.34, floorY + 10, w * 0.15, 'rgba(56, 189, 248, 0.14)');
    this._drawFloorPool(ctx, w * 0.66, floorY + 10, w * 0.15, 'rgba(255, 59, 78, 0.14)');

    // Drifting low-lying fog wisps near floor
    if (this.settings?.effects !== 'off') {
      const mistShift = Math.sin(t * 0.35) * w * 0.06;
      const mist = ctx.createRadialGradient(w * 0.5 + mistShift, floorY, 10, w * 0.5 + mistShift, floorY, w * 0.45);
      mist.addColorStop(0, 'rgba(148, 163, 184, 0.12)');
      mist.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, floorY - h * 0.08, w, h * 0.16);
    }

    ctx.restore();
  }

  _drawSpotlightBeam(ctx, sx, sy, tx, ty, spread, color) {
    const grad = ctx.createLinearGradient(sx, sy, tx, ty);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(sx - 10, sy);
    ctx.lineTo(sx + 10, sy);
    ctx.lineTo(tx + spread, ty);
    ctx.lineTo(tx - spread, ty);
    ctx.closePath();
    ctx.fill();
  }

  _drawFloorPool(ctx, x, y, radius, color) {
    const grad = ctx.createRadialGradient(x, y, 4, x, y, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - radius, y - radius * 0.3, radius * 2, radius * 0.6);
  }

  _emitHudState() {
    const accuracy = this.punchesThrown > 0 ? Math.round((this.punchesLanded / this.punchesThrown) * 100) : 0;
    const banner =
      this.matchPhase === 'countdown'
        ? { visible: true, sub: 'NEURAL LINK SYNCED', main: this.countdownTimer > 0.7 ? String(Math.ceil(this.countdownTimer - 0.6)) : 'FIGHT!' }
        : this.matchPhase === 'ko'
        ? { visible: true, sub: 'MATCH TERMINATED', main: this.ai.hp <= 0 ? 'K.O. — VICTORY!' : this.player.hp <= 0 ? 'SYSTEM FAILURE' : 'TIME UP' }
        : { visible: false };

    this.onHudUpdate({
      playerHp: this.player.hp,
      playerMaxHp: this.player.maxHp,
      playerEnergy: this.player.energy,
      playerState: this.player.state,
      aiName: this.ai.name,
      aiHp: this.ai.hp,
      aiMaxHp: this.ai.maxHp,
      aiEnergy: this.ai.energy,
      aiState: this.ai.state,
      timer: Math.ceil(this.matchTimeLeft),
      score: this.score,
      combo: this.combo,
      specialReady: this.player.energy >= 50,
      cannonCharge: this.latestGestureTelemetry.cannonCharge,
      cannonReady: this.latestGestureTelemetry.cannonReady,
      cannonCooldownMs: this.latestGestureTelemetry.cannonCooldownMs,
      counterReady: this.latestGestureTelemetry.counterReady,
      comboSeqStep: this.latestGestureTelemetry.comboSeqStep,
      gestureLabel: this.gestureEngine.lastGestureLabel,
      fps: this.fpsCounter,
      accuracy,
      banner
    });
  }

  _finishMatch() {
    this.stop();
    const playerWon = this.ai.hp <= 0 || (this.matchTimeLeft <= 0 && this.player.hp >= this.ai.hp);
    const timeBonus = playerWon ? Math.round(this.matchTimeLeft * 40) : 0;
    const finalScore = this.score + timeBonus;
    const accuracy = this.punchesThrown > 0 ? Math.round((this.punchesLanded / this.punchesThrown) * 100) : 0;
    const avgReactionMs =
      this.reactionSamples.length > 0
        ? Math.round(this.reactionSamples.reduce((a, b) => a + b, 0) / this.reactionSamples.length)
        : null;

    this.onMatchEnd({
      win: playerWon,
      difficulty: this.aiBrain.profile.id,
      aiName: this.ai.name,
      score: finalScore,
      maxCombo: this.maxCombo,
      accuracy,
      punchesThrown: this.punchesThrown,
      punchesLanded: this.punchesLanded,
      damageDealt: this.damageDealt,
      timeRemaining: Math.ceil(this.matchTimeLeft),
      avgReactionMs,
      reactionSamples: this.reactionSamples,
      actionCounts: { ...this.actionCounts }
    });
  }
}
