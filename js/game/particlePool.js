/**
 * @fileoverview Pre-allocated object pool for particles, shockwaves, and floating combat text.
 * Eliminates runtime allocations & GC spikes on low-RAM laptops.
 */

export class ParticlePool {
  constructor(maxParticles = 260, maxRings = 24, maxTexts = 18) {
    this.particles = Array.from({ length: maxParticles }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 3,
      color: '#00f0ff'
    }));

    this.rings = Array.from({ length: maxRings }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 10,
      maxRadius: 120,
      life: 0,
      maxLife: 0.4,
      color: '#00f0ff',
      lineWidth: 4
    }));

    this.texts = Array.from({ length: maxTexts }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -50,
      life: 0,
      maxLife: 0.85,
      text: '',
      color: '#ffffff',
      scale: 1
    }));
  }

  clear() {
    for (const p of this.particles) p.active = false;
    for (const r of this.rings) r.active = false;
    for (const t of this.texts) t.active = false;
  }

  spawnBurst(x, y, count, color, speed = 320, size = 3.5) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.25 + Math.random() * 0.85) * speed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * mag;
      p.vy = Math.sin(angle) * mag - 40;
      p.gravity = 420;
      p.life = 0.25 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.size = size * (0.7 + Math.random() * 0.7);
      p.color = color;
      spawned++;
    }
  }

  /**
   * Spawns inward-pulling energy particles toward a charge core (used by Shadow Cannon).
   */
  spawnInwardCharge(targetX, targetY, radius, count, color) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const startR = radius * (0.65 + Math.random() * 0.55);
      const life = 0.28 + Math.random() * 0.16;
      p.active = true;
      p.x = targetX + Math.cos(angle) * startR;
      p.y = targetY + Math.sin(angle) * startR;
      p.vx = ((targetX - p.x) / life) * 0.95;
      p.vy = ((targetY - p.y) / life) * 0.95;
      p.gravity = 0;
      p.life = life;
      p.maxLife = life;
      p.size = 2.5 + Math.random() * 2.5;
      p.color = color;
      spawned++;
    }
  }

  spawnRing(x, y, color, maxRadius = 110, lineWidth = 4) {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.active) continue;
      r.active = true;
      r.x = x;
      r.y = y;
      r.radius = 12;
      r.maxRadius = maxRadius;
      r.life = 0.36;
      r.maxLife = 0.36;
      r.color = color;
      r.lineWidth = lineWidth;
      return;
    }
  }

  spawnText(x, y, text, color = '#00f0ff', scale = 1) {
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (t.active) continue;
      t.active = true;
      t.x = x;
      t.y = y;
      t.vy = -65;
      t.life = 0.8;
      t.maxLife = 0.8;
      t.text = text;
      t.color = color;
      t.scale = scale;
      return;
    }
  }

  update(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += (p.gravity ?? 420) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.radius = 12 + (r.maxRadius - 12) * progress;
    }

    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      t.y += t.vy * dt;
    }
  }

  render(ctx, blurEnabled) {
    ctx.save();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (blurEnabled) {
        ctx.shadowBlur = 8;
        ctx.shadowColor = p.color;
      }
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    }

    ctx.shadowBlur = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (!t.active) continue;
      const alpha = Math.max(0, t.life / t.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(20 * t.scale)}px "Segoe UI", sans-serif`;
      ctx.fillStyle = '#05070d';
      ctx.fillText(t.text, t.x + 2, t.y + 2);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }
}
