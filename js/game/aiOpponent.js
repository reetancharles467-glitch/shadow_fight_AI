/**
 * @fileoverview Multi-difficulty AI Opponent brain supporting Easy, Medium, Hard, and Nightmare.
 * Handles attacks, multi-hit combos, blocking, dodging, counterattacks, and player pattern adaptation.
 */

import { DIFFICULTY_PROFILES } from '../core/config.js';
import { FIGHTER_STATES } from './fighter.js';

export class AIOpponent {
  /**
   * @param {'easy'|'medium'|'hard'|'nightmare'} difficulty
   */
  constructor(difficulty = 'medium') {
    this.setDifficulty(difficulty);
    this.reset();
  }

  setDifficulty(difficulty) {
    this.profile = DIFFICULTY_PROFILES[difficulty] || DIFFICULTY_PROFILES.medium;
  }

  reset() {
    this.decisionTimer = 0.6;
    this.comboRemaining = 0;
    this.blockTimer = 0;
    this.lastPlayerAttackSeen = false;
    this.pendingReaction = null; // { timer, action }
    this.playerAttackCounter = 0;
    this.playerChargeCounter = 0;
  }

  /**
   * Notifies AI when the player performs an action so it can react/adapt.
   */
  observePlayerAction(action) {
    if (action === 'RIGHT_PUNCH' || action === 'LEFT_PUNCH' || action === 'SPECIAL') {
      this.playerAttackCounter++;
    } else if (action === 'SQUAT') {
      this.playerChargeCounter++;
    }
  }

  /**
   * Runs AI decision tick and returns any triggered cue for reaction-time tracking.
   * @param {number} dt
   * @param {import('./fighter.js').Fighter} aiFighter
   * @param {import('./fighter.js').Fighter} playerFighter
   * @returns {{ startedAttack: boolean }}
   */
  update(dt, aiFighter, playerFighter) {
    let startedAttack = false;

    if (aiFighter.state === FIGHTER_STATES.KO || playerFighter.state === FIGHTER_STATES.KO) {
      return { startedAttack: false };
    }

    // Release active block timer
    if (this.blockTimer > 0) {
      this.blockTimer -= dt;
      if (this.blockTimer <= 0) {
        aiFighter.setBlock(false);
      }
    }

    // Handle queued reactive defense/counter
    if (this.pendingReaction) {
      this.pendingReaction.timer -= dt;
      if (this.pendingReaction.timer <= 0) {
        const act = this.pendingReaction.action;
        this.pendingReaction = null;

        if (act === 'block') {
          aiFighter.setBlock(true);
          this.blockTimer = 0.45;
        } else if (act === 'dodge') {
          aiFighter.startDodge(Math.random() < 0.5 ? 'jump' : 'right');
        } else if (act === 'counter' && aiFighter.canAct()) {
          startedAttack = aiFighter.startAttack('right', 12 * this.profile.damageScale, 0.08, 0.20);
        }
      }
    }

    // Detect incoming player attack to trigger difficulty-scaled defense
    const playerAttacking =
      playerFighter.state === FIGHTER_STATES.WINDUP ||
      playerFighter.state === FIGHTER_STATES.ATTACK ||
      playerFighter.state === FIGHTER_STATES.SPECIAL;

    if (playerAttacking && !this.lastPlayerAttackSeen && !this.pendingReaction && aiFighter.canAct()) {
      this.lastPlayerAttackSeen = true;
      const reactionSec = this._randomReactionSec();
      const roll = Math.random();

      if (roll < this.profile.dodgeChance) {
        this.pendingReaction = { timer: reactionSec * 0.75, action: 'dodge' };
      } else if (roll < this.profile.dodgeChance + this.profile.blockChance) {
        this.pendingReaction = { timer: reactionSec * 0.6, action: 'block' };
      }
    } else if (!playerAttacking) {
      // Counterattack window if player missed/recovered or AI just blocked
      if (this.lastPlayerAttackSeen && aiFighter.canAct() && Math.random() < this.profile.counterChance) {
        this.pendingReaction = { timer: 0.14, action: 'counter' };
      }
      this.lastPlayerAttackSeen = false;
    }

    // Continue combo chain if active
    if (this.comboRemaining > 0 && aiFighter.state === FIGHTER_STATES.IDLE) {
      this.comboRemaining--;
      const hand = this.comboRemaining % 2 === 0 ? 'left' : 'right';
      startedAttack = aiFighter.startAttack(hand, 9 * this.profile.damageScale, 0.07, 0.19);
      return { startedAttack };
    }

    // Main offensive / tactical decision timer
    this.decisionTimer -= dt;
    if (this.decisionTimer <= 0 && aiFighter.canAct()) {
      const baseCd = this.profile.attackCooldownMs / 1000;
      this.decisionTimer = baseCd * (0.75 + Math.random() * 0.5);

      // Nightmare / Hard punish player Squat-charging aggressively
      const playerCharging = playerFighter.state === FIGHTER_STATES.CHARGE;
      const punishBoost = playerCharging ? this.profile.adaptivity * 0.35 : 0;

      // Special attack if AI energy >= 50
      if (aiFighter.energy >= 50 && Math.random() < this.profile.specialChance + punishBoost) {
        if (aiFighter.startSpecial(24 * this.profile.damageScale)) {
          return { startedAttack: true };
        }
      }

      // Offensive attack or combo
      if (Math.random() < this.profile.aggression + punishBoost) {
        const windup = this.profile.id === 'easy' ? 0.24 : this.profile.id === 'medium' ? 0.16 : 0.11;
        startedAttack = aiFighter.startAttack('left', 10 * this.profile.damageScale, windup, 0.21);
        if (startedAttack && Math.random() < this.profile.comboChance) {
          this.comboRemaining = Math.floor(Math.random() * this.profile.maxComboHits);
        }
      } else if (aiFighter.energy < 80 && Math.random() < 0.35) {
        // AI tactical energy charge burst
        aiFighter.setCharge(true);
        window.setTimeout(() => {
          if (aiFighter.state === FIGHTER_STATES.CHARGE) aiFighter.setCharge(false);
        }, 420);
      }
    }

    return { startedAttack };
  }

  _randomReactionSec() {
    const min = this.profile.reactionMsMin;
    const max = this.profile.reactionMsMax;
    return (min + Math.random() * (max - min)) / 1000;
  }
}
