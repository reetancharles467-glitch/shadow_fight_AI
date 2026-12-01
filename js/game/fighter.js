/**
 * @fileoverview Fighter entity: state machine, attack frame timing, energy,
 * invulnerability windows, and procedural cyberpunk silhouette rendering.
 */

export const FIGHTER_STATES = Object.freeze({
  IDLE: 'IDLE',
  WINDUP: 'WINDUP',
  ATTACK: 'ATTACK',
  SPECIAL: 'SPECIAL',
  CANNON_CHARGE: 'CANNON_CHARGE',
  CANNON_FIRE: 'CANNON_FIRE',
  BLOCK: 'BLOCK',
  DODGE: 'DODGE',
  CHARGE: 'CHARGE',
  HITSTUN: 'HITSTUN',
  KO: 'KO'
});

export class Fighter {
  /**
   * @param {{ isPlayer: boolean, name: string, maxHp: number, accentColor: string }} options
   */
  constructor({ isPlayer, name, maxHp = 100, accentColor = '#00f0ff' }) {
    this.isPlayer = isPlayer;
    this.name = name;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.energy = 0; // 0..100
    this.accentColor = accentColor;

    this.facing = isPlayer ? 1 : -1;
    this.state = FIGHTER_STATES.IDLE;
    this.stateTimer = 0;
    this.stateDuration = 0;

    this.offsetX = 0;
    this.offsetY = 0;
    this.leanAngle = 0;

    this.attackHand = 'right';
    this.attackStyle = 'punch'; // 'punch' | 'uppercut' | 'kick' | 'counter' | 'combo' | 'special' | 'cannon'
    this.attackDamage = 0;
    this.attackHasHit = false;
    this.attackIsSpecial = false;
    this.cannonChargeRatio = 0;

    this.hitFlashTimer = 0;
    this.animClock = Math.random() * 10;
  }

  reset(maxHp = this.maxHp) {
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.energy = 0;
    this.state = FIGHTER_STATES.IDLE;
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.offsetX = 0;
    this.offsetY = 0;
    this.leanAngle = 0;
    this.attackStyle = 'punch';
    this.attackHasHit = false;
    this.attackIsSpecial = false;
    this.cannonChargeRatio = 0;
    this.hitFlashTimer = 0;
  }

  canAct() {
    return (
      this.state === FIGHTER_STATES.IDLE ||
      this.state === FIGHTER_STATES.BLOCK ||
      this.state === FIGHTER_STATES.CHARGE ||
      this.state === FIGHTER_STATES.CANNON_CHARGE
    );
  }

  isInvulnerable() {
    return (
      this.state === FIGHTER_STATES.DODGE ||
      this.state === FIGHTER_STATES.KO ||
      this.state === FIGHTER_STATES.CANNON_FIRE
    );
  }

  isBlocking() {
    return this.state === FIGHTER_STATES.BLOCK;
  }

  startAttack(hand = 'right', damage = 11, windupSec = 0.08, activeSec = 0.22, style = 'punch') {
    if (!this.canAct() && this.state !== FIGHTER_STATES.DODGE) return false;
    this.state = FIGHTER_STATES.WINDUP;
    this.stateTimer = 0;
    this.stateDuration = windupSec;
    this.pendingActiveDuration = activeSec;
    this.attackHand = hand;
    this.attackStyle = style;
    this.attackDamage = damage;
    this.attackHasHit = false;
    this.attackIsSpecial = style === 'combo' || style === 'special';
    this.cannonChargeRatio = 0;
    return true;
  }

  startSpecial(damage = 28) {
    if (this.state === FIGHTER_STATES.HITSTUN || this.state === FIGHTER_STATES.KO) return false;
    this.energy = Math.max(0, this.energy - 50);
    this.state = FIGHTER_STATES.SPECIAL;
    this.stateTimer = 0;
    this.stateDuration = 0.44;
    this.attackStyle = 'special';
    this.attackDamage = damage;
    this.attackHasHit = false;
    this.attackIsSpecial = true;
    this.cannonChargeRatio = 0;
    this.offsetY = -48;
    return true;
  }

  setCannonCharge(active, ratio = 0) {
    if (this.state === FIGHTER_STATES.KO || this.state === FIGHTER_STATES.HITSTUN || this.state === FIGHTER_STATES.CANNON_FIRE) {
      return;
    }
    if (active && this.canAct()) {
      this.state = FIGHTER_STATES.CANNON_CHARGE;
      this.cannonChargeRatio = Math.max(0, Math.min(1, ratio));
    } else if (!active && this.state === FIGHTER_STATES.CANNON_CHARGE) {
      this.state = FIGHTER_STATES.IDLE;
      this.cannonChargeRatio = 0;
    }
  }

  startShadowCannon(damage = 42) {
    if (this.state === FIGHTER_STATES.KO) return false;
    this.state = FIGHTER_STATES.CANNON_FIRE;
    this.stateTimer = 0;
    this.stateDuration = 0.92;
    this.attackStyle = 'cannon';
    this.attackDamage = damage;
    this.attackHasHit = false;
    this.attackIsSpecial = true;
    this.cannonChargeRatio = 1;
    return true;
  }

  startDodge(direction = 'jump') {
    if (
      this.state === FIGHTER_STATES.HITSTUN ||
      this.state === FIGHTER_STATES.KO ||
      this.state === FIGHTER_STATES.SPECIAL ||
      this.state === FIGHTER_STATES.CANNON_FIRE
    ) {
      return false;
    }
    this.state = FIGHTER_STATES.DODGE;
    this.stateTimer = 0;
    this.stateDuration = 0.38;
    this.dodgeDir = direction;
    this.cannonChargeRatio = 0;
    return true;
  }

  setBlock(active) {
    if (this.state === FIGHTER_STATES.KO || this.state === FIGHTER_STATES.HITSTUN || this.state === FIGHTER_STATES.CANNON_FIRE) return;
    if (active && this.canAct()) {
      this.state = FIGHTER_STATES.BLOCK;
      this.cannonChargeRatio = 0;
    } else if (!active && this.state === FIGHTER_STATES.BLOCK) {
      this.state = FIGHTER_STATES.IDLE;
    }
  }

  setCharge(active) {
    if (this.state === FIGHTER_STATES.KO || this.state === FIGHTER_STATES.HITSTUN || this.state === FIGHTER_STATES.CANNON_FIRE) return;
    if (active && this.canAct()) {
      this.state = FIGHTER_STATES.CHARGE;
    } else if (!active && this.state === FIGHTER_STATES.CHARGE) {
      this.state = FIGHTER_STATES.IDLE;
    }
  }

  applyDamage(rawDamage, stunSec = 0.24) {
    if (this.state === FIGHTER_STATES.KO) return 0;
    this.hp = Math.max(0, this.hp - rawDamage);
    this.hitFlashTimer = 0.16;
    this.cannonChargeRatio = 0;

    if (this.hp <= 0) {
      this.state = FIGHTER_STATES.KO;
      this.stateTimer = 0;
      this.stateDuration = 1.5;
      return rawDamage;
    }

    if (this.state !== FIGHTER_STATES.BLOCK) {
      this.state = FIGHTER_STATES.HITSTUN;
      this.stateTimer = 0;
      this.stateDuration = stunSec;
    }
    return rawDamage;
  }

  update(dt) {
    this.animClock += dt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

    if (this.state === FIGHTER_STATES.CHARGE) {
      this.energy = Math.min(100, this.energy + 34 * dt);
      this.leanAngle = 0.15 * this.facing;
      this.offsetY = 18;
      return;
    }

    if (this.state === FIGHTER_STATES.CANNON_CHARGE) {
      this.offsetX *= Math.pow(0.05, dt);
      this.offsetY = 6;
      this.leanAngle = -0.08 * this.facing;
      return;
    }

    if (this.state === FIGHTER_STATES.IDLE || this.state === FIGHTER_STATES.BLOCK) {
      this.offsetX *= Math.pow(0.05, dt);
      this.offsetY *= Math.pow(0.05, dt);
      this.leanAngle *= Math.pow(0.05, dt);
      this.energy = Math.min(100, this.energy + 3.5 * dt);
      return;
    }

    this.stateTimer += dt;
    const progress = this.stateDuration > 0 ? Math.min(1, this.stateTimer / this.stateDuration) : 1;

    if (this.state === FIGHTER_STATES.WINDUP) {
      this.offsetX = -18 * this.facing * progress;
      if (this.stateTimer >= this.stateDuration) {
        this.state = FIGHTER_STATES.ATTACK;
        this.stateTimer = 0;
        this.stateDuration = this.pendingActiveDuration || 0.22;
      }
      return;
    }

    if (this.state === FIGHTER_STATES.ATTACK) {
      const curve = Math.sin(progress * Math.PI);
      if (this.attackStyle === 'uppercut') {
        this.offsetX = 36 * this.facing * curve;
        this.offsetY = -36 * curve;
      } else if (this.attackStyle === 'kick') {
        this.offsetX = 82 * this.facing * curve;
        this.offsetY = -74 * curve;
      } else if (this.attackStyle === 'combo') {
        this.offsetX = 88 * this.facing * curve;
        this.offsetY = -42 * curve;
      } else {
        this.offsetX = (this.attackStyle === 'counter' ? 68 : 48) * this.facing * curve;
      }
      if (this.stateTimer >= this.stateDuration) {
        this.state = FIGHTER_STATES.IDLE;
        this.stateTimer = 0;
        this.offsetY = 0;
      }
      return;
    }

    if (this.state === FIGHTER_STATES.SPECIAL) {
      const arc = Math.sin(progress * Math.PI);
      this.offsetX = 92 * this.facing * arc;
      this.offsetY = -65 * arc;
      if (this.stateTimer >= this.stateDuration) {
        this.state = FIGHTER_STATES.IDLE;
        this.stateTimer = 0;
        this.offsetY = 0;
      }
      return;
    }

    if (this.state === FIGHTER_STATES.CANNON_FIRE) {
      this.offsetX = -14 * this.facing * Math.sin(progress * Math.PI);
      this.offsetY = 0;
      this.leanAngle = 0.12 * this.facing;
      if (this.stateTimer >= this.stateDuration) {
        this.state = FIGHTER_STATES.IDLE;
        this.stateTimer = 0;
        this.leanAngle = 0;
        this.cannonChargeRatio = 0;
      }
      return;
    }

    if (this.state === FIGHTER_STATES.DODGE) {
      const curve = Math.sin(progress * Math.PI);
      if (this.dodgeDir === 'jump') {
        this.offsetY = -90 * curve;
        this.offsetX = -18 * this.facing * curve;
      } else if (this.dodgeDir === 'left') {
        this.offsetX = -56 * curve;
        this.leanAngle = -0.26 * curve;
      } else {
        this.offsetX = 56 * curve;
        this.leanAngle = 0.26 * curve;
      }
      if (this.stateTimer >= this.stateDuration) {
        this.state = FIGHTER_STATES.IDLE;
        this.stateTimer = 0;
        this.offsetY = 0;
        this.leanAngle = 0;
      }
      return;
    }

    if (this.state === FIGHTER_STATES.HITSTUN) {
      this.offsetX = -28 * this.facing * (1 - progress);
      this.leanAngle = -0.22 * this.facing * (1 - progress);
      if (this.stateTimer >= this.stateDuration) {
        this.state = FIGHTER_STATES.IDLE;
        this.stateTimer = 0;
        this.leanAngle = 0;
      }
    }
  }

  /**
   * Computes world coordinates of the fighter's Shadow Cannon focus point (hands).
   */
  getCannonOrigin(anchorX, floorY, scale) {
    const cx = anchorX + this.offsetX * scale;
    const baseFootY = floorY + this.offsetY * scale;
    const f = this.facing;
    return {
      x: cx + 38 * f * scale,
      y: baseFootY - 142 * scale
    };
  }

  /**
   * Resolves semi-realistic visual archetype styling without altering combat logic.
   */
  _getVisualArchetype() {
    if (this.isPlayer || this.name === 'NEON INITIATE') {
      return {
        id: 'ronin',
        armorPrimary: '#1e293b',
        armorSecondary: '#0f172a',
        undersuit: '#0b0e14',
        trim: '#38bdf8',
        visor: '#7dd3fc',
        bulk: 1.0
      };
    }
    if (this.name === 'CYBER RONIN') {
      return {
        id: 'mercenary',
        armorPrimary: '#36393f',
        armorSecondary: '#1c1e24',
        undersuit: '#111216',
        trim: '#f59e0b',
        visor: '#fbbf24',
        bulk: 1.05
      };
    }
    if (this.name === 'PHANTOM ENFORCER') {
      return {
        id: 'shadow',
        armorPrimary: '#1b1d28',
        armorSecondary: '#0d0e15',
        undersuit: '#07080c',
        trim: '#94a3b8',
        visor: '#e2e8f0',
        bulk: 0.96
      };
    }
    // OMEGA SHADOW -> Omega Titan
    return {
      id: 'titan',
      armorPrimary: '#2b2d36',
      armorSecondary: '#14151a',
      undersuit: '#090a0d',
      trim: '#ff3b4e',
      visor: '#ff3b4e',
      bulk: 1.18
    };
  }

  /**
   * Renders semi-realistic, proportioned tactical fighter onto arena canvas.
   */
  render(ctx, anchorX, floorY, scale, blurEnabled) {
    const cx = anchorX + this.offsetX * scale;
    const baseFootY = floorY + this.offsetY * scale;
    const breathe = Math.sin(this.animClock * 4.0) * 2.5 * scale;
    const isHit = this.hitFlashTimer > 0;
    const isKO = this.state === FIGHTER_STATES.KO;
    const arch = this._getVisualArchetype();
    const b = arch.bulk;

    const primary = isHit ? '#e2e8f0' : arch.armorPrimary;
    const secondary = isHit ? '#cbd5e1' : arch.armorSecondary;
    const suit = isHit ? '#f8fafc' : arch.undersuit;
    const trim = isHit ? '#ffffff' : arch.trim;
    const visor = isHit ? '#ffffff' : arch.visor;

    ctx.save();
    ctx.translate(cx, baseFootY);

    if (isKO) {
      const fall = Math.min(1, this.stateTimer / 0.55);
      ctx.rotate(-this.facing * fall * 1.45);
    } else {
      ctx.rotate(this.leanAngle);
    }

    // Grounded ambient occlusion contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.beginPath();
    ctx.ellipse(0, -this.offsetY * scale, 52 * b * scale, 12 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const crouch = this.state === FIGHTER_STATES.CHARGE ? 24 * scale : 0;
    const hipY = -92 * scale + crouch + breathe * 0.4;
    const shoulderY = -170 * scale + crouch + breathe;
    const headY = -205 * scale + crouch + breathe;
    const f = this.facing;

    // Subtle atmospheric energy aura for Charge / Cannon Charge
    if (this.state === FIGHTER_STATES.CHARGE || this.state === FIGHTER_STATES.CANNON_CHARGE) {
      ctx.save();
      ctx.strokeStyle = this.state === FIGHTER_STATES.CANNON_CHARGE ? '#38bdf8' : '#f59e0b';
      ctx.lineWidth = 2.5 * scale;
      ctx.globalAlpha = 0.5 + Math.sin(this.animClock * 15) * 0.22;
      ctx.beginPath();
      ctx.ellipse(0, -96 * scale, 58 * b * scale, 108 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. REAR & FRONT LEGS (sculpted tactical trousers, knee armor & combat boots)
    if (this.state === FIGHTER_STATES.ATTACK && this.attackStyle === 'kick') {
      this._drawTacticalLeg(ctx, -10 * f * scale, hipY, -24 * f * scale, -44 * scale, -28 * f * scale, -4 * scale, 15 * b * scale, suit, primary, trim, f);
      this._drawTacticalLeg(ctx, 10 * f * scale, hipY, 50 * f * scale, hipY - 12 * scale, 102 * f * scale, hipY - 22 * scale, 15 * b * scale, suit, primary, trim, f);
      // Kinetic boot impact arc
      ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.beginPath();
      ctx.arc(104 * f * scale, hipY - 22 * scale, 14 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Fighting stance legs
      this._drawTacticalLeg(ctx, -12 * f * scale, hipY, -30 * f * scale, -46 * scale, -36 * f * scale, 0, 15 * b * scale, suit, primary, trim, f);
      this._drawTacticalLeg(ctx, 12 * f * scale, hipY, 28 * f * scale, -46 * scale, 34 * f * scale, 0, 15 * b * scale, suit, primary, trim, f);
    }

    // 2. REAR ARM (drawn behind torso for realistic depth)
    if (this.state !== FIGHTER_STATES.CANNON_CHARGE && this.state !== FIGHTER_STATES.CANNON_FIRE && this.state !== FIGHTER_STATES.BLOCK) {
      const bob = Math.sin(this.animClock * 5) * 3 * scale;
      this._drawTacticalArm(ctx, -14 * f * scale, shoulderY + 8 * scale, -24 * f * scale, shoulderY + 32 * scale - bob, 14 * f * scale, shoulderY + 14 * scale - bob, 11 * b * scale, suit, primary, trim);
    }

    // 3. TORSO (layered Kevlar chestplate, abdominal rig, belt, and shoulder pauldrons)
    ctx.fillStyle = suit;
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(-29 * b * scale, shoulderY);
    ctx.lineTo(29 * b * scale, shoulderY);
    ctx.lineTo(20 * b * scale, hipY + 4 * scale);
    ctx.lineTo(-20 * b * scale, hipY + 4 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted Chest Armor Plate
    ctx.fillStyle = primary;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.6 * scale;
    ctx.beginPath();
    ctx.moveTo(-25 * b * scale, shoulderY + 2 * scale);
    ctx.lineTo(25 * b * scale, shoulderY + 2 * scale);
    ctx.lineTo(21 * b * scale, shoulderY + 42 * scale);
    ctx.lineTo(0, shoulderY + 48 * scale);
    ctx.lineTo(-21 * b * scale, shoulderY + 42 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tactical Waist Belt & Buckle
    ctx.fillStyle = secondary;
    ctx.fillRect(-20 * b * scale, hipY - 8 * scale, 40 * b * scale, 10 * scale);
    ctx.fillStyle = trim;
    ctx.fillRect(2 * f * scale - 5 * scale, hipY - 6 * scale, 10 * scale, 6 * scale);

    // Shoulder Pauldrons (heavier for Omega Titan)
    const pauldronR = (arch.id === 'titan' ? 16 : 11) * scale;
    ctx.fillStyle = primary;
    ctx.strokeStyle = trim;
    ctx.beginPath();
    ctx.ellipse(-25 * b * scale, shoulderY + 6 * scale, pauldronR, pauldronR * 0.72, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(25 * b * scale, shoulderY + 6 * scale, pauldronR, pauldronR * 0.72, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. NECK, HEAD & SEMI-REALISTIC TACTICAL HELMET / MASK
    ctx.fillStyle = suit;
    ctx.fillRect(-7 * scale, headY + 14 * scale, 14 * scale, 16 * scale);

    ctx.fillStyle = primary;
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.moveTo(-16 * scale, headY - 10 * scale);
    ctx.quadraticCurveTo(0, headY - 26 * scale, 16 * scale, headY - 10 * scale);
    ctx.lineTo(17 * scale, headY + 8 * scale);
    ctx.lineTo(6 * f * scale + 6 * scale, headY + 19 * scale);
    ctx.lineTo(-14 * scale, headY + 15 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tactical Face Mask / Respirator Jaw Guard
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(-14 * scale, headY + 1 * scale);
    ctx.lineTo(16 * scale, headY + 1 * scale);
    ctx.lineTo(13 * scale, headY + 17 * scale);
    ctx.lineTo(-12 * scale, headY + 17 * scale);
    ctx.closePath();
    ctx.fill();

    // Sharp Optic Visor Slit
    ctx.fillStyle = this.state === FIGHTER_STATES.WINDUP ? '#f59e0b' : visor;
    if (blurEnabled) {
      ctx.shadowBlur = 8;
      ctx.shadowColor = visor;
    }
    ctx.fillRect(f > 0 ? 1 * scale : -16 * scale, headY - 6 * scale, 15 * scale, 4 * scale);
    ctx.shadowBlur = 0;

    // 5. LEAD & ACTION ARMS
    if (this.state === FIGHTER_STATES.CANNON_CHARGE) {
      const handX = 26 * f * scale;
      const handY = shoulderY + 26 * scale;
      this._drawTacticalArm(ctx, -14 * f * scale, shoulderY + 8 * scale, 2 * f * scale, shoulderY + 34 * scale, handX, handY - 7 * scale, 11 * b * scale, suit, primary, trim);
      this._drawTacticalArm(ctx, 16 * f * scale, shoulderY + 8 * scale, 20 * f * scale, shoulderY + 34 * scale, handX, handY + 7 * scale, 11 * b * scale, suit, primary, trim);

      const r = (10 + this.cannonChargeRatio * 26) * scale;
      const orbGrad = ctx.createRadialGradient(handX + 8 * f * scale, handY, 2, handX + 8 * f * scale, handY, r * 1.6);
      orbGrad.addColorStop(0, '#ffffff');
      orbGrad.addColorStop(0.35, '#38bdf8');
      orbGrad.addColorStop(0.7, '#7c3aed');
      orbGrad.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(handX + 8 * f * scale, handY, r * 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.state === FIGHTER_STATES.CANNON_FIRE) {
      const palmX = 48 * f * scale;
      const palmY = shoulderY + 20 * scale;
      this._drawTacticalArm(ctx, -12 * f * scale, shoulderY + 8 * scale, 18 * f * scale, palmY - 6 * scale, palmX, palmY - 5 * scale, 11 * b * scale, suit, primary, trim);
      this._drawTacticalArm(ctx, 16 * f * scale, shoulderY + 8 * scale, 26 * f * scale, palmY + 6 * scale, palmX, palmY + 5 * scale, 11 * b * scale, suit, primary, trim);
    } else if (this.state === FIGHTER_STATES.ATTACK && this.attackStyle === 'uppercut') {
      this._drawTacticalArm(ctx, 16 * f * scale, shoulderY + 6 * scale, 42 * f * scale, shoulderY - 16 * scale, 54 * f * scale, headY - 38 * scale, 12 * b * scale, suit, primary, '#38bdf8');
      // Kinetic motion arc
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
      ctx.lineWidth = 4 * scale;
      ctx.beginPath();
      ctx.arc(28 * f * scale, shoulderY - 12 * scale, 48 * scale, f > 0 ? -1.2 : Math.PI - 0.5, f > 0 ? 0.5 : Math.PI + 1.2);
      ctx.stroke();
    } else if (this.state === FIGHTER_STATES.ATTACK || this.state === FIGHTER_STATES.SPECIAL) {
      const reach = (this.state === FIGHTER_STATES.SPECIAL || this.attackStyle === 'combo' ? 114 : 92) * scale;
      const strikeTrim = this.attackStyle === 'counter' ? '#10b981' : this.state === FIGHTER_STATES.SPECIAL || this.attackStyle === 'combo' ? '#f59e0b' : trim;
      this._drawTacticalArm(
        ctx,
        16 * f * scale,
        shoulderY + 6 * scale,
        (16 + reach * 0.52) * f,
        shoulderY + 2 * scale,
        reach * f,
        shoulderY - 4 * scale,
        12 * b * scale,
        suit,
        primary,
        strikeTrim
      );
      // Punch shockcone
      ctx.fillStyle = strikeTrim;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(reach * f, shoulderY - 4 * scale, (this.state === FIGHTER_STATES.SPECIAL ? 18 : 11) * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (this.state === FIGHTER_STATES.BLOCK) {
      this._drawTacticalArm(ctx, 16 * f * scale, shoulderY + 8 * scale, 30 * f * scale, shoulderY + 20 * scale, 24 * f * scale, headY + 8 * scale, 12 * b * scale, suit, primary, '#38bdf8');
      this._drawTacticalArm(ctx, -10 * f * scale, shoulderY + 8 * scale, 14 * f * scale, shoulderY + 20 * scale, 18 * f * scale, headY + 14 * scale, 12 * b * scale, suit, primary, '#38bdf8');

      // Tactical Hex Guard Shield
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(28 * f * scale, shoulderY + 4 * scale, 50 * scale, -Math.PI * 0.44, Math.PI * 0.44, f < 0);
      ctx.stroke();
    } else {
      // Combat guard lead arm
      const bob = Math.sin(this.animClock * 5) * 3 * scale;
      this._drawTacticalArm(ctx, 18 * f * scale, shoulderY + 8 * scale, 30 * f * scale, shoulderY + 32 * scale + bob, 44 * f * scale, shoulderY + 8 * scale + bob, 11 * b * scale, suit, primary, trim);
    }

    ctx.restore();
  }

  _drawTacticalLeg(ctx, x0, y0, x1, y1, x2, y2, thickness, suit, armor, trim, facing) {
    // Upper & lower leg silhouette
    ctx.strokeStyle = suit;
    ctx.lineWidth = thickness + 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Shin greave armor
    ctx.strokeStyle = armor;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Knee pad
    ctx.fillStyle = armor;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x1, y1, thickness * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Combat boot
    ctx.fillStyle = '#090b10';
    ctx.fillRect(x2 - 8, y2 - 6, 18 * (facing >= 0 ? 1 : -1), 9);
  }

  _drawTacticalArm(ctx, x0, y0, x1, y1, x2, y2, thickness, suit, armor, trim) {
    ctx.strokeStyle = suit;
    ctx.lineWidth = thickness + 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Armored forearm gauntlet
    ctx.strokeStyle = armor;
    ctx.lineWidth = thickness + 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Gauntlet edge trim
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Armored fist
    ctx.fillStyle = armor;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x2, y2, thickness * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
