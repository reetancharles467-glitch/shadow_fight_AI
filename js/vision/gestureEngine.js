/**
 * @fileoverview Biomechanical + TensorFlow.js gesture classifier translating webcam
 * body landmarks into responsive fighting game commands.
 *
 * Actions supported:
 *  - RIGHT_PUNCH / LEFT_PUNCH -> Standard Attacks
 *  - UPPERCUT                 -> Fast upward punch
 *  - FLYING_KICK              -> Jump + kick motion
 *  - COUNTER_ATTACK           -> Block followed by punch within 1 second
 *  - SPECIAL_COMBO            -> Left Punch -> Right Punch -> Jump
 *  - BLOCK                    -> Both hands up
 *  - JUMP / LEAN_LEFT / LEAN_RIGHT -> Dodges
 *  - SQUAT                    -> Power Charge
 *  - SPECIAL                  -> Jump + Punch (Overdrive)
 *  - SHADOW_CANNON            -> Two-hand chest charge (2s) -> push both hands forward
 */

import { GESTURES, POSE_LANDMARKS } from '../core/config.js';

const CANNON_CHARGE_DURATION_MS = 2000;
const CANNON_COOLDOWN_MS = 12000;
const COUNTER_WINDOW_MS = 1000;
const COMBO_STEP_WINDOW_MS = 1500;

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function jointAngleDeg(a, b, c) {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
  if (mag < 1e-5) return 180;
  const cos = Math.max(-1, Math.min(1, dot / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

export class GestureEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.prevFrame = null;
    this.lastTimestamp = 0;

    this.lastPunchTime = 0;
    this.lastJumpTime = 0;
    this.lastDodgeTime = 0;
    this.lastSpecialTime = 0;
    this.lastKickTime = 0;
    this.lastBlockTime = 0;

    // Special Combo sequence: 0 = idle, 1 = Left Punch done, 2 = Right Punch done
    this.comboSeqStep = 0;
    this.comboSeqTime = 0;

    // Ultimate Shadow Cannon state
    this.cannonChargeMs = 0;
    this.cannonReadyGraceMs = 0;
    this.cannonCooldownUntil = 0;
    this.cannonReady = false;

    this.currentContinuousState = GESTURES.NEUTRAL;
    this.lastGestureLabel = GESTURES.NEUTRAL;
    this.tfMotionEnergy = 0;
  }

  /**
   * Evaluates smoothed landmarks and returns discrete events, posture state, and cannon/combo telemetry.
   */
  evaluate(lms, baseline, timestamp, tf = null) {
    if (!lms || lms.length < 29) {
      return {
        event: null,
        state: GESTURES.NEUTRAL,
        motionEnergy: 0,
        cannonCharge: 0,
        cannonReady: false,
        cannonCooldownMs: 0,
        counterReady: false,
        comboSeqStep: 0
      };
    }

    const nose = lms[POSE_LANDMARKS.NOSE];
    const lShoulder = lms[POSE_LANDMARKS.LEFT_SHOULDER];
    const rShoulder = lms[POSE_LANDMARKS.RIGHT_SHOULDER];
    const lElbow = lms[POSE_LANDMARKS.LEFT_ELBOW];
    const rElbow = lms[POSE_LANDMARKS.RIGHT_ELBOW];
    const lWrist = lms[POSE_LANDMARKS.LEFT_WRIST];
    const rWrist = lms[POSE_LANDMARKS.RIGHT_WRIST];
    const lHip = lms[POSE_LANDMARKS.LEFT_HIP];
    const rHip = lms[POSE_LANDMARKS.RIGHT_HIP];
    const lKnee = lms[POSE_LANDMARKS.LEFT_KNEE];
    const rKnee = lms[POSE_LANDMARKS.RIGHT_KNEE];
    const lAnkle = lms[POSE_LANDMARKS.LEFT_ANKLE];
    const rAnkle = lms[POSE_LANDMARKS.RIGHT_ANKLE];

    const shoulderY = (lShoulder.y + rShoulder.y) * 0.5;
    const shoulderX = (lShoulder.x + rShoulder.x) * 0.5;
    const hipY = (lHip.y + rHip.y) * 0.5;
    const hipX = (lHip.x + rHip.x) * 0.5;
    const torso = Math.max(0.08, baseline ? baseline.torsoHeight : Math.abs(hipY - shoulderY));

    const refHipY = baseline ? baseline.hipY : hipY;
    const refCenterX = baseline ? baseline.centerX : hipX;

    const dt = this.lastTimestamp > 0 ? Math.max(0.016, (timestamp - this.lastTimestamp) / 1000) : 0.033;
    const dtMs = dt * 1000;

    let rWristSpeed = 0;
    let lWristSpeed = 0;
    let rWristVy = 0;
    let lWristVy = 0;
    let hipVelY = 0;
    let rAnkleSpeed = 0;
    let lAnkleSpeed = 0;

    if (this.prevFrame) {
      rWristSpeed = dist2D(rWrist, this.prevFrame.rWrist) / (torso * dt);
      lWristSpeed = dist2D(lWrist, this.prevFrame.lWrist) / (torso * dt);
      rWristVy = (rWrist.y - this.prevFrame.rWrist.y) / (torso * dt);
      lWristVy = (lWrist.y - this.prevFrame.lWrist.y) / (torso * dt);
      hipVelY = (hipY - this.prevFrame.hipY) / (torso * dt);
      rAnkleSpeed = dist2D(rAnkle, this.prevFrame.rAnkle) / (torso * dt);
      lAnkleSpeed = dist2D(lAnkle, this.prevFrame.lAnkle) / (torso * dt);
    }

    this.prevFrame = {
      rWrist: { x: rWrist.x, y: rWrist.y },
      lWrist: { x: lWrist.x, y: lWrist.y },
      rAnkle: { x: rAnkle.x, y: rAnkle.y },
      lAnkle: { x: lAnkle.x, y: lAnkle.y },
      hipY
    };
    this.lastTimestamp = timestamp;

    const rElbowAngle = jointAngleDeg(rShoulder, rElbow, rWrist);
    const lElbowAngle = jointAngleDeg(lShoulder, lElbow, lWrist);
    const lKneeAngle = jointAngleDeg(lHip, lKnee, lAnkle);
    const rKneeAngle = jointAngleDeg(rHip, rKnee, rAnkle);
    const avgKneeAngle = (lKneeAngle + rKneeAngle) * 0.5;

    // TensorFlow.js normalized motion energy inside tf.tidy (zero tensor leaks)
    if (tf && typeof tf.tidy === 'function') {
      this.tfMotionEnergy = tf.tidy(() => {
        const features = tf.tensor1d([
          Math.min(1, rWristSpeed / 6),
          Math.min(1, lWristSpeed / 6),
          Math.max(0, (refHipY - hipY) / (torso * 0.35)),
          Math.max(0, (hipY - refHipY) / (torso * 0.35)),
          Math.min(1, Math.max(rAnkleSpeed, lAnkleSpeed) / 5)
        ]);
        const weights = tf.tensor1d([0.28, 0.28, 0.16, 0.12, 0.16]);
        return Number(features.mul(weights).sum().dataSync()[0].toFixed(3));
      });
    }

    // Expire Special Combo sequence if idle too long
    if (this.comboSeqStep > 0 && timestamp - this.comboSeqTime > COMBO_STEP_WINDOW_MS) {
      this.comboSeqStep = 0;
    }

    // =========================================================================
    // SHADOW CANNON (Two-hand chest hold 2s -> push both hands forward)
    // =========================================================================
    const cannonCooldownMs = Math.max(0, this.cannonCooldownUntil - timestamp);
    const wristDist = dist2D(lWrist, rWrist);
    const midWristX = (lWrist.x + rWrist.x) * 0.5;
    const midWristY = (lWrist.y + rWrist.y) * 0.5;
    const handsNearChest =
      wristDist < 0.48 * torso &&
      midWristY >= shoulderY - 0.08 * torso &&
      midWristY <= hipY + 0.14 * torso &&
      Math.abs(midWristX - shoulderX) < 0.65 * torso;

    const bothThrustForward =
      rWristSpeed > 1.65 &&
      lWristSpeed > 1.65 &&
      (rElbowAngle > 120 ||
        lElbowAngle > 120 ||
        ((rWrist.z - rShoulder.z) < -0.13 && (lWrist.z - lShoulder.z) < -0.13));

    let emittedEvent = null;

    if (cannonCooldownMs <= 0) {
      if (handsNearChest) {
        this.cannonChargeMs = Math.min(CANNON_CHARGE_DURATION_MS, this.cannonChargeMs + dtMs);
        this.cannonReadyGraceMs = 1400;
        if (this.cannonChargeMs >= CANNON_CHARGE_DURATION_MS) {
          this.cannonReady = true;
        }
      } else if (this.cannonReady && this.cannonReadyGraceMs > 0) {
        this.cannonReadyGraceMs -= dtMs;
        if (bothThrustForward) {
          emittedEvent = GESTURES.SHADOW_CANNON;
          this.cannonChargeMs = 0;
          this.cannonReadyGraceMs = 0;
          this.cannonReady = false;
          this.cannonCooldownUntil = timestamp + CANNON_COOLDOWN_MS;
          this.lastPunchTime = timestamp;
        }
      } else {
        this.cannonChargeMs = Math.max(0, this.cannonChargeMs - dtMs * 1.4);
        if (this.cannonChargeMs < CANNON_CHARGE_DURATION_MS * 0.6) {
          this.cannonReady = false;
        }
      }
    } else {
      this.cannonChargeMs = 0;
      this.cannonReady = false;
    }

    const isChargingCannon = handsNearChest && cannonCooldownMs <= 0 && !emittedEvent;

    // =========================================================================
    // STANDARD & EXPANDED COMBAT MOVES
    // =========================================================================
    // 1. BOTH HANDS UP -> BLOCK (spaced hands guarding head/chin)
    const rHandGuard = rWrist.y < shoulderY + 0.18 * torso && dist2D(rWrist, nose) < 1.15 * torso && rElbowAngle < 138;
    const lHandGuard = lWrist.y < shoulderY + 0.18 * torso && dist2D(lWrist, nose) < 1.15 * torso && lElbowAngle < 138;
    const isBlocking = !isChargingCannon && wristDist >= 0.30 * torso && rHandGuard && lHandGuard && rWristSpeed < 3.4 && lWristSpeed < 3.4;

    if (isBlocking) {
      this.lastBlockTime = timestamp;
    }
    const counterWindowActive = !isBlocking && this.lastBlockTime > 0 && timestamp - this.lastBlockTime <= COUNTER_WINDOW_MS;

    // 2. JUMP
    const hipRise = (refHipY - hipY) / torso;
    const isJumping = hipRise > 0.14 || (hipRise > 0.08 && hipVelY < -1.15);
    if (isJumping) {
      this.lastJumpTime = timestamp;
    }
    const inJumpWindow = timestamp - this.lastJumpTime < 440;

    // 3. FLYING KICK (Jump + Kick motion)
    const kneeRaised = (hipY - lKnee.y) > -0.18 * torso || (hipY - rKnee.y) > -0.18 * torso;
    const kickVelocity = Math.max(lAnkleSpeed, rAnkleSpeed) > 1.9;
    const isFlyingKick = inJumpWindow && (kneeRaised || kickVelocity);

    // 4. SQUAT -> POWER CHARGE
    const hipDrop = (hipY - refHipY) / torso;
    const isSquatting = !isJumping && (hipDrop > 0.17 || (hipDrop > 0.11 && avgKneeAngle < 142));

    // 5. LEAN LEFT / RIGHT -> DODGE
    const torsoTilt = (shoulderX - hipX) / torso;
    const lateralShift = (hipX - refCenterX) / torso;
    const leanScore = torsoTilt * 0.7 + lateralShift * 0.55;
    const isLeanLeft = !isChargingCannon && leanScore < -0.22;
    const isLeanRight = !isChargingCannon && leanScore > 0.22;

    // 6. PUNCHES & UPPERCUT
    const rArmExtended = rElbowAngle > 126 || dist2D(rWrist, rShoulder) > 0.76 * torso || (rWrist.z - rShoulder.z) < -0.17;
    const lArmExtended = lElbowAngle > 126 || dist2D(lWrist, lShoulder) > 0.76 * torso || (lWrist.z - lShoulder.z) < -0.17;
    const rAtCombatHeight = rWrist.y < hipY + 0.1 * torso;
    const lAtCombatHeight = lWrist.y < hipY + 0.1 * torso;

    const rUppercutRaw = !isBlocking && !isChargingCannon && rWristVy < -2.6 && rWrist.y < shoulderY + 0.14 * torso;
    const lUppercutRaw = !isBlocking && !isChargingCannon && lWristVy < -2.6 && lWrist.y < shoulderY + 0.14 * torso;

    const rPunchRaw = !isBlocking && !isChargingCannon && rWristSpeed > 2.35 && rArmExtended && rAtCombatHeight;
    const lPunchRaw = !isBlocking && !isChargingCannon && lWristSpeed > 2.35 && lArmExtended && lAtCombatHeight;

    if (!emittedEvent) {
      // Priority 1: Flying Kick (Jump + Kick)
      if (isFlyingKick && timestamp - this.lastKickTime > 700) {
        this.lastKickTime = timestamp;
        this.lastDodgeTime = timestamp;
        emittedEvent = GESTURES.FLYING_KICK;
      }
      // Priority 2: Jump + Punch -> Special Overdrive
      else if ((rPunchRaw || lPunchRaw) && inJumpWindow && timestamp - this.lastSpecialTime > 900) {
        this.lastSpecialTime = timestamp;
        this.lastPunchTime = timestamp;
        emittedEvent = GESTURES.SPECIAL;
      }
      // Priority 3: Special Combo Finisher (Left Punch -> Right Punch -> Jump)
      else if (isJumping && this.comboSeqStep === 2 && timestamp - this.comboSeqTime <= COMBO_STEP_WINDOW_MS) {
        this.comboSeqStep = 0;
        this.lastDodgeTime = timestamp;
        emittedEvent = GESTURES.SPECIAL_COMBO;
      }
      // Priority 4: Counter Attack (Block followed by punch within 1s)
      else if ((rPunchRaw || lPunchRaw || rUppercutRaw || lUppercutRaw) && counterWindowActive && timestamp - this.lastPunchTime > 240) {
        this.lastPunchTime = timestamp;
        this.lastBlockTime = 0;
        emittedEvent = GESTURES.COUNTER_ATTACK;
      }
      // Priority 5: Uppercut (fast upward punch)
      else if ((rUppercutRaw || lUppercutRaw) && timestamp - this.lastPunchTime > 320) {
        this.lastPunchTime = timestamp;
        emittedEvent = GESTURES.UPPERCUT;
      }
      // Priority 6: Left / Right Punch (also advances Special Combo sequence)
      else if ((rPunchRaw || lPunchRaw) && timestamp - this.lastPunchTime > 250) {
        this.lastPunchTime = timestamp;
        const isRight = rWristSpeed >= lWristSpeed;
        emittedEvent = isRight ? GESTURES.RIGHT_PUNCH : GESTURES.LEFT_PUNCH;

        if (emittedEvent === GESTURES.LEFT_PUNCH) {
          this.comboSeqStep = 1;
          this.comboSeqTime = timestamp;
        } else if (emittedEvent === GESTURES.RIGHT_PUNCH && this.comboSeqStep === 1) {
          this.comboSeqStep = 2;
          this.comboSeqTime = timestamp;
        } else {
          this.comboSeqStep = 0;
        }
      }
      // Priority 7: Dodges
      else if (isJumping && timestamp - this.lastDodgeTime > 480) {
        this.lastDodgeTime = timestamp;
        emittedEvent = GESTURES.JUMP;
      } else if (isLeanLeft && timestamp - this.lastDodgeTime > 480) {
        this.lastDodgeTime = timestamp;
        emittedEvent = GESTURES.LEAN_LEFT;
      } else if (isLeanRight && timestamp - this.lastDodgeTime > 480) {
        this.lastDodgeTime = timestamp;
        emittedEvent = GESTURES.LEAN_RIGHT;
      }
    }

    // Continuous posture state
    let state = GESTURES.NEUTRAL;
    if (isChargingCannon) state = GESTURES.CANNON_CHARGE;
    else if (isBlocking) state = GESTURES.BLOCK;
    else if (isJumping) state = GESTURES.JUMP;
    else if (isSquatting) state = GESTURES.SQUAT;
    else if (isLeanLeft) state = GESTURES.LEAN_LEFT;
    else if (isLeanRight) state = GESTURES.LEAN_RIGHT;

    // Gentle drift adaptation only while standing neutral
    if (baseline && state === GESTURES.NEUTRAL && !rPunchRaw && !lPunchRaw && Math.abs(hipVelY) < 0.4) {
      baseline.hipY = baseline.hipY * 0.995 + hipY * 0.005;
      baseline.centerX = baseline.centerX * 0.995 + hipX * 0.005;
    }

    this.currentContinuousState = state;
    this.lastGestureLabel = emittedEvent || state;

    return {
      event: emittedEvent,
      state,
      motionEnergy: this.tfMotionEnergy,
      cannonCharge: this.cannonChargeMs / CANNON_CHARGE_DURATION_MS,
      cannonReady: this.cannonReady,
      cannonCooldownMs,
      counterReady: counterWindowActive,
      comboSeqStep: this.comboSeqStep
    };
  }
}
