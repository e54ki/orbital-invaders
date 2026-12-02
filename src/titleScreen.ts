import { ENEMY_META, getSectorFromWave, getSectorTheme } from './config';
import { resolveFlagshipColors } from './flagshipSkins';
import { DRONE_BIT_SPRITE, ENEMY_SPRITES, FLAGSHIP_HULL_SPRITES, type SpriteGrid } from './sprites';
import type { EnemyType, FlagshipHullId, FlagshipPaletteId, GameState } from './types';

interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
}

interface DemoLaser {
  x: number;
  y: number;
  vy: number;
  color: string;
}

interface DemoSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export class TitleBackgroundRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 960;
  private height = 600;
  private rafId = 0;
  private running = false;
  private lastTime = 0;
  private time = 0;

  private stars: Star[] = [];
  private lasers: DemoLaser[] = [];
  private sparks: DemoSpark[] = [];
  private fireTick = 0;
  private turretX = 480;
  private cannonTier = 1;
  private flagshipHull: FlagshipHullId = 'aegis';
  private flagshipPalette: FlagshipPaletteId = 'tier';
  private droneCount = 2;
  private sector = 1;
  private accent = '#38bdf8';
  private bgTop = '#040712';
  private bgBottom = '#091126';

  private warping = false;
  private warpTimer = 0;
  private readonly warpDuration = 0.52;
  private onWarpComplete: (() => void) | null = null;
  private readonly resizeHandler: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Title canvas 2D context unavailable');
    this.ctx = ctx;
    this.resizeHandler = () => this.resize();
  }

  public start(state: GameState): void {
    this.cannonTier = Math.max(1, state.cannonTier);
    this.flagshipHull = state.flagshipHull ?? 'aegis';
    this.flagshipPalette = state.flagshipPalette ?? 'tier';
    const totalDrones = state.droneTiers.reduce((a, b) => a + (b ?? 0), 0);
    this.droneCount = Math.min(6, Math.max(2, totalDrones));
    this.sector = getSectorFromWave(state.wave);
    const theme = getSectorTheme(this.sector);
    this.accent = theme.accent;
    this.bgTop = theme.bgTop;
    this.bgBottom = theme.bgBottom;

    this.warping = false;
    this.warpTimer = 0;
    this.onWarpComplete = null;
    this.lasers = [];
    this.sparks = [];

    this.resize();
    this.initStars();
    window.addEventListener('resize', this.resizeHandler);

    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.draw();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public triggerWarp(onComplete: () => void): void {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !this.running) {
      this.stop();
      onComplete();
      return;
    }
    this.warping = true;
    this.warpTimer = 0;
    this.onWarpComplete = onComplete;
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resizeHandler);
  }

  private resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(400, window.innerHeight);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.turretX = w / 2;
  }

  private initStars(): void {
    const count = Math.min(130, Math.max(70, Math.floor((this.width * this.height) / 9000)));
    this.stars = [];
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        z: 0.35 + Math.random() * 1.4,
        size: 0.8 + Math.random() * 1.8,
        alpha: 0.25 + Math.random() * 0.65
      });
    }
  }

  private update(dt: number): void {
    this.time += dt;

    if (this.warping) {
      this.warpTimer += dt;
      if (this.warpTimer >= this.warpDuration) {
        const cb = this.onWarpComplete;
        this.onWarpComplete = null;
        this.stop();
        cb?.();
        return;
      }
    }

    const warpBoost = this.warping ? 1 + (this.warpTimer / this.warpDuration) * 18 : 1;
    for (const s of this.stars) {
      s.y += 22 * s.z * warpBoost * dt;
      if (s.y > this.height + 8) {
        s.y = -8;
        s.x = Math.random() * this.width;
      }
    }

    this.turretX = this.width / 2 + Math.sin(this.time * 0.72) * Math.min(180, this.width * 0.24);

    if (!this.warping) {
      this.fireTick += dt;
      if (this.fireTick >= 0.48) {
        this.fireTick = 0;
        const skin = resolveFlagshipColors(this.flagshipPalette, this.cannonTier, this.time);
        this.lasers.push({
          x: this.turretX,
          y: this.height - 74,
          vy: -430,
          color: skin.laser
        });
      }
    }

    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.y += l.vy * dt;
      if (l.y < this.height * 0.24) {
        for (let k = 0; k < 6; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 90;
          this.sparks.push({
            x: l.x,
            y: l.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.35,
            maxLife: 0.35,
            color: l.color
          });
        }
        this.lasers.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.sparks.splice(i, 1);
    }
  }

  private drawSprite(
    grid: SpriteGrid,
    cx: number,
    cy: number,
    pixelSize: number,
    mainColor: string,
    coreColor: string
  ): void {
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const ox = cx - (cols * pixelSize) / 2;
    const oy = cy - (rows * pixelSize) / 2;
    for (let r = 0; r < rows; r++) {
      const row = grid[r];
      for (let c = 0; c < cols; c++) {
        const ch = row[c];
        if (ch === '.' || ch === ' ') continue;
        this.ctx.fillStyle = ch === '2' ? coreColor : mainColor;
        this.ctx.fillRect(ox + c * pixelSize, oy + r * pixelSize, pixelSize, pixelSize);
      }
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = w / 2;
    const cy = h / 2;

    // Deep space background gradient (follows current sector theme)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, this.bgTop);
    bgGrad.addColorStop(1, this.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Sector nebula glow
    ctx.save();
    ctx.globalAlpha = 0.22;
    const neb = ctx.createRadialGradient(cx, h * 0.28, 20, cx, h * 0.28, Math.max(w, h) * 0.65);
    neb.addColorStop(0, this.accent);
    neb.addColorStop(1, 'rgba(7, 11, 24, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Stars (radial warp streaks during launch)
    const warpProg = this.warping ? Math.min(1, this.warpTimer / this.warpDuration) : 0;
    for (const s of this.stars) {
      ctx.save();
      ctx.globalAlpha = s.alpha;
      if (warpProg > 0.02) {
        const dx = s.x - cx;
        const dy = s.y - cy;
        const stretch = 0.08 + warpProg * 0.55;
        ctx.strokeStyle = warpProg > 0.5 ? '#e0f2fe' : this.accent;
        ctx.lineWidth = s.size * (1 + warpProg * 0.8);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + dx * stretch, s.y + dy * stretch);
        ctx.stroke();
      } else {
        ctx.fillStyle = s.z > 1.2 ? '#e0f2fe' : '#94a3b8';
        ctx.fillRect(s.x, s.y, s.size, s.size);
      }
      ctx.restore();
    }

    // Demo invader formation marching near top
    const frameIdx: 0 | 1 = Math.floor(this.time * 2.2) % 2 === 0 ? 0 : 1;
    const rows: EnemyType[] = ['commander', 'sniper', 'striker', 'scout'];
    const cols = w < 520 ? 5 : 7;
    const gapX = Math.min(72, (w - 80) / Math.max(1, cols));
    const sway = Math.sin(this.time * 0.85) * Math.min(46, w * 0.07);
    const pxEnemy = w < 520 ? 2.4 : 3.0;

    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.55 * (1 - warpProg * 1.4));
    for (let r = 0; r < rows.length; r++) {
      const type = rows[r];
      const meta = ENEMY_META[type];
      const sprite = ENEMY_SPRITES[type][frameIdx];
      const y = h * 0.1 + r * (w < 520 ? 34 : 42);
      for (let c = 0; c < cols; c++) {
        const x = cx + (c - (cols - 1) / 2) * gapX + sway;
        this.drawSprite(sprite, x, y, pxEnemy, meta.color, meta.coreColor ?? '#f8fafc');
      }
    }
    ctx.restore();

    // Demo lasers & sparks
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.8 * (1 - warpProg));
    for (const l of this.lasers) {
      ctx.fillStyle = l.color;
      ctx.fillRect(l.x - 1.5, l.y - 12, 3, 18);
    }
    for (const p of this.sparks) {
      ctx.globalAlpha = Math.max(0, (p.life / p.maxLife) * (1 - warpProg));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    ctx.restore();

    // Demo flagship & orbiting drones near bottom
    const skin = resolveFlagshipColors(this.flagshipPalette, this.cannonTier, this.time);
    const hullSprite = FLAGSHIP_HULL_SPRITES[this.flagshipHull] ?? FLAGSHIP_HULL_SPRITES.aegis;
    const baseY = h - 54;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.88 * (1 - warpProg));
    this.drawSprite(hullSprite, this.turretX, baseY, w < 520 ? 3.2 : 3.8, skin.frame, skin.core);

    for (let i = 0; i < this.droneCount; i++) {
      const ang = this.time * 1.4 + (Math.PI * 2 * i) / this.droneCount;
      const dx = this.turretX + Math.cos(ang) * (w < 520 ? 58 : 78);
      const dy = baseY - 22 + Math.sin(ang) * 16;
      this.drawSprite(DRONE_BIT_SPRITE, dx, dy, 2.2, '#38bdf8', '#fde047');
    }
    ctx.restore();

    // Subtle vignette for crisp typography contrast
    const vig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.18, cx, cy, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(4, 7, 18, 0.12)');
    vig.addColorStop(1, 'rgba(4, 7, 18, 0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Hyperspace cyan-white flash at the end of warp
    if (warpProg > 0.55) {
      const flashAlpha = Math.min(1, (warpProg - 0.55) / 0.45);
      ctx.fillStyle = `rgba(224, 242, 254, ${flashAlpha * 0.92})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
}
