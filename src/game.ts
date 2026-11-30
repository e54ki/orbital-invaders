import { SoundEngine } from './audio';
import {
  BEAM_COOLDOWN_SECONDS,
  DRONE_RESPAWN_SECONDS,
  DRONE_TIER_CAP,
  MATERIAL_META,
  OFFLINE_MAX_SECONDS,
  OFFLINE_MIN_SECONDS,
  SHIELD_TIER_CAP,
  UPGRADE_DEFS,
  calculateBulkUpgrade,
  calculateDps,
  formatNumber,
  getBulletDamage,
  getCreditMultiplier,
  getDmMultiplier,
  getDroneInterceptDamage,
  getDroneMaxHp,
  getDroneMergeCreditCost,
  getDroneMergeMaterialCost,
  getDroneTierMultiplier,
  getEnemyBulletDamage,
  getEnemyBulletHp,
  getEnemyHp,
  getEnemyReward,
  getFireRate,
  getPendingDarkMatter,
  getShieldMaxHp,
  getShieldMergeCreditCost,
  getShieldMergeMaterialCost,
  getShieldRegenPerSec,
  getTierStyle,
  hasEnoughMaterials
} from './config';
import { DRONE_BIT_SPRITE, ENEMY_SPRITES, TURRET_SPRITE, type SpriteGrid } from './sprites';
import { createDefaultState, loadGameState, saveGameState } from './storage';
import type {
  Bullet,
  BuyMode,
  ClickRing,
  DefenseLayer,
  DroneUnit,
  DropItem,
  Enemy,
  EnemyBullet,
  FloatText,
  GameState,
  HudSnapshot,
  InterceptBeam,
  MaterialId,
  MergeOption,
  OfflineRewardReport,
  Particle,
  Point,
  Star,
  UpgradeId
} from './types';

export class OrbitalInvadersGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sound = new SoundEngine();
  private readonly onHudUpdate: (snapshot: HudSnapshot, state: GameState) => void;
  private readonly onOfflineReward?: (report: OfflineRewardReport) => void;

  public state: GameState;

  private width = 900;
  private height = 600;
  private dpr = Math.min(window.devicePixelRatio || 1, 2);

  private stars: Star[] = [];
  private enemies: Enemy[] = [];
  private totalWaveEnemies = 0;
  private drones: DroneUnit[] = [];
  // Ordered from innermost (highest tier at index 0) to outermost front line (lowest tier at last index)
  private layers: DefenseLayer[] = [];
  private bullets: Bullet[] = [];
  private enemyBullets: EnemyBullet[] = [];
  private drops: DropItem[] = [];
  private interceptBeams: InterceptBeam[] = [];
  private particles: Particle[] = [];
  private clickRings: ClickRing[] = [];
  private floatTexts: FloatText[] = [];

  private turretX = 450;
  private fireCooldown = 0;
  private fleetDir = 1;
  private animTimer = 0;
  private animFrame: 0 | 1 = 0;

  private shakeTime = 0;
  private shakeIntensity = 0;

  private beamCooldown = 0;
  private beamActive = 0;
  private beamX = 450;
  private waveBanner = 'WAVE 1';

  private overlayKind: 'clear' | 'breach' | 'boss' | null = null;
  private overlayTitle = '';
  private overlaySubtitle = '';
  private overlayTimer = 0;
  private overlayDuration = 1;
  private screenFlashColor = '';
  private screenFlashTimer = 0;
  private pendingBossWave: number | null = null;

  private lastTime = 0;
  private uiTick = 0;
  private saveTick = 0;
  private rafId = 0;

  constructor(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot, state: GameState) => void,
    onOfflineReward?: (report: OfflineRewardReport) => void
  ) {
    this.canvas = canvas;
    this.container = container;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas context is not available');
    }
    this.ctx = ctx;
    this.onHudUpdate = onHudUpdate;
    this.onOfflineReward = onOfflineReward;

    this.state = loadGameState();
    this.sound.enabled = this.state.sfx;
    this.processOfflineRewards();
    this.rebuildDefenseLayers(true);
    this.rebuildDroneUnits();

    this.resizeCanvas();
    this.startWave(this.state.wave);
    this.emitHud();

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.resizeCanvas()).observe(this.container);
    }
    window.addEventListener('resize', () => this.resizeCanvas());
    window.addEventListener('beforeunload', () => saveGameState(this.state));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        saveGameState(this.state);
      }
    });
  }

  private processOfflineRewards(): void {
    const now = Date.now();
    const lastSaved = this.state.lastSaved || now;
    const elapsedSec = Math.floor((now - lastSaved) / 1000);
    if (elapsedSec < OFFLINE_MIN_SECONDS) return;

    const cappedSec = Math.min(OFFLINE_MAX_SECONDS, elapsedSec);
    const dps = Math.max(1, calculateDps(this.state));
    const avgEnemyHp = Math.max(1, (getEnemyHp('scout', this.state.wave) + getEnemyHp('striker', this.state.wave)) / 2);
    const avgReward = Math.max(
      1,
      (getEnemyReward('scout', this.state.wave, this.state.upgrades.creditAmp) +
        getEnemyReward('striker', this.state.wave, this.state.upgrades.creditAmp)) /
        2
    );

    // Offline efficiency is 60% of live DPS, capped at reasonable kills/sec
    const killsPerSec = Math.min(10, (dps * 0.6) / avgEnemyHp);
    const estimatedKills = Math.max(1, Math.floor(killsPerSec * cappedSec));
    const creditsEarned = Math.max(1, Math.round(estimatedKills * avgReward));

    const alloy = Math.floor(estimatedKills * 0.085);
    const quantum = Math.floor(estimatedKills * 0.035);
    const plasma = Math.floor(estimatedKills * 0.012);

    this.state.credits += creditsEarned;
    this.state.materials.alloy += alloy;
    this.state.materials.quantum += quantum;
    this.state.materials.plasma += plasma;
    this.state.codex.materialsFound.alloy += alloy;
    this.state.codex.materialsFound.quantum += quantum;
    this.state.codex.materialsFound.plasma += plasma;
    saveGameState(this.state);

    this.onOfflineReward?.({
      elapsedSec,
      cappedSec,
      estimatedKills,
      creditsEarned,
      materialsEarned: { alloy, quantum, plasma }
    });
  }

  public start(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.update(dt);
      this.draw();

      this.uiTick += dt;
      this.saveTick += dt;
      if (this.uiTick >= 0.1) {
        this.emitHud();
        this.uiTick = 0;
      }
      if (this.saveTick >= 5) {
        saveGameState(this.state);
        this.saveTick = 0;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stop(): void {
    cancelAnimationFrame(this.rafId);
  }

  public handleCanvasPointerMove(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * this.width;
    const y = ((clientY - rect.top) / rect.height) * this.height;
    const grabRadius = 56 * this.getUnitScale();

    for (const drop of this.drops) {
      if (!drop.magnetized && Math.hypot(drop.x - x, drop.y - y) < grabRadius) {
        drop.magnetized = true;
      }
    }
  }

  public handleCanvasClick(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * this.width;
    const y = ((clientY - rect.top) / rect.height) * this.height;

    const grabRadius = 72 * this.getUnitScale();
    for (const drop of this.drops) {
      if (Math.hypot(drop.x - x, drop.y - y) < grabRadius) {
        drop.magnetized = true;
      }
    }

    this.clickRings.push({ x, y, life: 0.32, maxLife: 0.32 });
    this.firePlayerVolley({ x, y });
  }

  public triggerOrbitalBeam(): void {
    if (this.beamCooldown > 0 || this.enemies.length === 0) return;
    const target = this.getTargetEnemy(this.turretX);
    this.beamX = target ? target.x : this.width / 2;
    this.beamActive = 0.65;
    this.beamCooldown = BEAM_COOLDOWN_SECONDS;
    this.addShake(8, 0.32);

    const beamDmg = getBulletDamage(this.state.upgrades.damage, this.state.darkMatter) * 9;
    const halfWidth = 42 * this.getUnitScale();

    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      if (Math.abs(this.enemyBullets[i].x - this.beamX) < halfWidth) {
        this.spawnParticles(this.enemyBullets[i].x, this.enemyBullets[i].y, '#7dd3fc', 6);
        this.enemyBullets.splice(i, 1);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (Math.abs(this.enemies[i].x - this.beamX) < this.enemies[i].w * 0.9 + halfWidth) {
        if (this.damageEnemy(this.enemies[i], beamDmg)) {
          this.enemies.splice(i, 1);
        }
      }
    }
    this.sound.playTone(140, 0.35, 'sawtooth', 0.08);
    this.emitHud();
  }

  public purchaseUpgrade(id: UpgradeId, mode: BuyMode = 1): void {
    const def = UPGRADE_DEFS.find((item) => item.id === id);
    if (!def) return;
    if (def.unlockWave && this.state.highestWave < def.unlockWave) return;

    const currentLv =
      id === 'drones'
        ? (this.state.droneTiers[0] ?? 0)
        : id === 'shieldLayers'
          ? (this.state.shieldTiers[0] ?? 0)
          : this.state.upgrades[id];

    if (currentLv >= def.max) return;
    const plan = calculateBulkUpgrade(def, currentLv, this.state.credits, this.state.materials, mode);
    if (!plan.canBuy || plan.count <= 0) return;

    this.state.credits -= plan.creditCost;
    if (plan.materialCost) {
      this.state.materials.alloy -= plan.materialCost.alloy;
      this.state.materials.quantum -= plan.materialCost.quantum;
      this.state.materials.plasma -= plan.materialCost.plasma;
    }

    if (id === 'drones') {
      this.state.droneTiers[0] = (this.state.droneTiers[0] ?? 0) + plan.count;
      this.state.upgrades.drones = this.state.droneTiers[0];
      this.state.codex.maxDroneTier = Math.max(this.state.codex.maxDroneTier, 1);
      this.rebuildDroneUnits();
    } else if (id === 'shieldLayers') {
      this.state.shieldTiers[0] = (this.state.shieldTiers[0] ?? 0) + plan.count;
      this.state.upgrades.shieldLayers = this.state.shieldTiers[0];
      this.rebuildDefenseLayers(false);
      this.floatTexts.push({
        x: this.width / 2,
        y: this.getLayerY(this.layers.length - 1) - 14,
        text: plan.count > 1 ? `T1 防衛ライン +${plan.count}枚増設!` : 'T1 防衛ライン増設!',
        color: '#5eead4',
        life: 1.2
      });
    } else {
      const prevShieldLv = this.state.upgrades.shield;
      const prevArmorLv = this.state.upgrades.droneArmor;
      this.state.upgrades[id] += plan.count;

      if (id === 'shield') {
        for (const layer of this.layers) {
          const oldMax = getShieldMaxHp(prevShieldLv, layer.tier);
          const newMax = getShieldMaxHp(this.state.upgrades.shield, layer.tier);
          layer.maxHp = newMax;
          if (layer.hp > 0) {
            layer.hp = Math.min(newMax, layer.hp + (newMax - oldMax));
          }
        }
      } else if (id === 'droneArmor') {
        for (const drone of this.drones) {
          const oldMax = getDroneMaxHp(prevArmorLv, drone.tier);
          const newMax = getDroneMaxHp(this.state.upgrades.droneArmor, drone.tier);
          drone.maxHp = newMax;
          if (drone.respawnTimer <= 0) {
            drone.hp = Math.min(newMax, drone.hp + (newMax - oldMax));
          }
        }
      }
    }

    this.sound.playTone(880, 0.1, 'sine', 0.06);
    saveGameState(this.state);
    this.emitHud();
  }

  public mergeDrones(fromTier: number): void {
    const idx = fromTier - 1;
    const have = this.state.droneTiers[idx] ?? 0;
    if (have < DRONE_TIER_CAP) return;

    const creditCost = getDroneMergeCreditCost(fromTier);
    const matCost = getDroneMergeMaterialCost(fromTier);
    if (this.state.credits < creditCost || !hasEnoughMaterials(this.state.materials, matCost)) return;

    this.state.credits -= creditCost;
    this.state.materials.alloy -= matCost.alloy;
    this.state.materials.quantum -= matCost.quantum;
    this.state.materials.plasma -= matCost.plasma;

    this.state.droneTiers[idx] -= DRONE_TIER_CAP;
    while (this.state.droneTiers.length <= idx + 1) {
      this.state.droneTiers.push(0);
    }
    this.state.droneTiers[idx + 1] += 1;
    this.state.upgrades.drones = this.state.droneTiers[0] ?? 0;
    this.state.codex.maxDroneTier = Math.max(this.state.codex.maxDroneTier, fromTier + 1);

    this.rebuildDroneUnits();
    this.addShake(6, 0.25);
    this.sound.playMerge();
    this.floatTexts.push({
      x: this.width / 2,
      y: this.height - 130,
      text: `迎撃ドローン Tier ${fromTier + 1} へ統合完了!`,
      color: getTierStyle(fromTier + 1).frame,
      life: 1.5
    });
    saveGameState(this.state);
    this.emitHud();
  }

  public mergeShieldLayers(fromTier: number): void {
    const idx = fromTier - 1;
    const have = this.state.shieldTiers[idx] ?? 0;
    if (have < SHIELD_TIER_CAP) return;

    const creditCost = getShieldMergeCreditCost(fromTier);
    const matCost = getShieldMergeMaterialCost(fromTier);
    if (this.state.credits < creditCost || !hasEnoughMaterials(this.state.materials, matCost)) return;

    this.state.credits -= creditCost;
    this.state.materials.alloy -= matCost.alloy;
    this.state.materials.quantum -= matCost.quantum;
    this.state.materials.plasma -= matCost.plasma;

    this.state.shieldTiers[idx] -= SHIELD_TIER_CAP;
    while (this.state.shieldTiers.length <= idx + 1) {
      this.state.shieldTiers.push(0);
    }
    this.state.shieldTiers[idx + 1] += 1;
    this.state.upgrades.shieldLayers = this.state.shieldTiers[0] ?? 0;
    this.state.codex.maxShieldTier = Math.max(this.state.codex.maxShieldTier, fromTier + 1);

    this.rebuildDefenseLayers(true);
    this.addShake(7, 0.28);
    this.sound.playMerge();
    this.floatTexts.push({
      x: this.width / 2,
      y: this.height - 92,
      text: `防衛ライン Tier ${fromTier + 1} へ統合完了!`,
      color: getTierStyle(fromTier + 1).frame,
      life: 1.5
    });
    saveGameState(this.state);
    this.emitHud();
  }

  public prestige(): void {
    const gain = getPendingDarkMatter(this.state.wave);
    if (gain <= 0) return;

    this.state.darkMatter += gain;
    this.state.credits = 0;
    this.state.wave = 1;
    const defaults = createDefaultState();
    this.state.upgrades = defaults.upgrades;
    this.state.materials = defaults.materials;
    this.state.droneTiers = defaults.droneTiers;
    this.state.shieldTiers = defaults.shieldTiers;
    this.rebuildDefenseLayers(true);
    this.rebuildDroneUnits();
    this.bullets = [];
    this.enemyBullets = [];
    this.drops = [];
    this.interceptBeams = [];
    this.pendingBossWave = null;
    this.overlayKind = null;
    this.overlayTimer = 0;
    this.startWave(1);
    this.sound.playTone(660, 0.25, 'sine', 0.08);
    saveGameState(this.state);
    this.emitHud();
  }

  public toggleSfx(): void {
    this.state.sfx = !this.state.sfx;
    this.sound.enabled = this.state.sfx;
    if (this.state.sfx) {
      this.sound.playTone(520, 0.08, 'sine', 0.08);
    }
    saveGameState(this.state);
    this.emitHud();
  }

  public reset(): void {
    this.state = createDefaultState();
    this.sound.enabled = this.state.sfx;
    this.rebuildDefenseLayers(true);
    this.rebuildDroneUnits();
    this.bullets = [];
    this.enemyBullets = [];
    this.drops = [];
    this.interceptBeams = [];
    this.particles = [];
    this.clickRings = [];
    this.floatTexts = [];
    this.pendingBossWave = null;
    this.overlayKind = null;
    this.overlayTimer = 0;
    this.startWave(1);
    saveGameState(this.state);
    this.emitHud();
  }

  private getDroneMergeOptions(): MergeOption[] {
    const options: MergeOption[] = [];
    for (let i = 0; i < this.state.droneTiers.length; i++) {
      const count = this.state.droneTiers[i] ?? 0;
      if (count >= DRONE_TIER_CAP) {
        const fromTier = i + 1;
        const creditCost = getDroneMergeCreditCost(fromTier);
        const materialCost = getDroneMergeMaterialCost(fromTier);
        options.push({
          kind: 'drone',
          fromTier,
          toTier: fromTier + 1,
          haveCount: count,
          needCount: DRONE_TIER_CAP,
          creditCost,
          materialCost,
          canMerge: this.state.credits >= creditCost && hasEnoughMaterials(this.state.materials, materialCost)
        });
      }
    }
    return options;
  }

  private getShieldMergeOptions(): MergeOption[] {
    const options: MergeOption[] = [];
    for (let i = 0; i < this.state.shieldTiers.length; i++) {
      const count = this.state.shieldTiers[i] ?? 0;
      if (count >= SHIELD_TIER_CAP) {
        const fromTier = i + 1;
        const creditCost = getShieldMergeCreditCost(fromTier);
        const materialCost = getShieldMergeMaterialCost(fromTier);
        options.push({
          kind: 'shield',
          fromTier,
          toTier: fromTier + 1,
          haveCount: count,
          needCount: SHIELD_TIER_CAP,
          creditCost,
          materialCost,
          canMerge: this.state.credits >= creditCost && hasEnoughMaterials(this.state.materials, materialCost)
        });
      }
    }
    return options;
  }

  private rebuildDroneUnits(): void {
    const prevByTier = new Map<number, DroneUnit[]>();
    for (const d of this.drones) {
      const list = prevByTier.get(d.tier) ?? [];
      list.push(d);
      prevByTier.set(d.tier, list);
    }

    const next: DroneUnit[] = [];
    // Place higher tiers first (near center) and lower tiers outward
    for (let i = this.state.droneTiers.length - 1; i >= 0; i--) {
      const tier = i + 1;
      const count = this.state.droneTiers[i] ?? 0;
      const maxHp = getDroneMaxHp(this.state.upgrades.droneArmor, tier);
      const existing = prevByTier.get(tier) ?? [];
      for (let k = 0; k < count; k++) {
        const reused = existing[k];
        if (reused) {
          reused.maxHp = maxHp;
          next.push(reused);
        } else {
          next.push({
            tier,
            x: this.turretX,
            y: this.height - 105,
            hp: maxHp,
            maxHp,
            respawnTimer: 0,
            fireTimer: Math.random() * 0.35,
            hitFlash: 0
          });
        }
      }
    }
    this.drones = next;
  }

  private rebuildDefenseLayers(fullRestore: boolean): void {
    const prevByTier = new Map<number, DefenseLayer[]>();
    if (!fullRestore) {
      for (const l of this.layers) {
        const list = prevByTier.get(l.tier) ?? [];
        list.push(l);
        prevByTier.set(l.tier, list);
      }
    }

    const next: DefenseLayer[] = [];
    // Innermost (index 0) = highest tier; Outermost (last index) = lowest tier (front line)
    for (let i = this.state.shieldTiers.length - 1; i >= 0; i--) {
      const tier = i + 1;
      const count = this.state.shieldTiers[i] ?? 0;
      const maxHp = getShieldMaxHp(this.state.upgrades.shield, tier);
      const existing = prevByTier.get(tier) ?? [];
      for (let k = 0; k < count; k++) {
        const reused = existing[k];
        if (reused && !fullRestore) {
          reused.maxHp = maxHp;
          next.push(reused);
        } else {
          next.push({
            tier,
            hp: maxHp,
            maxHp,
            flash: 0
          });
        }
      }
    }

    if (next.length === 0) {
      const maxHp = getShieldMaxHp(this.state.upgrades.shield, 1);
      next.push({ tier: 1, hp: maxHp, maxHp, flash: 0 });
    }
    this.layers = next;
  }

  private getLayerY(layerIndex: number): number {
    const baseY = this.height - 56;
    const maxStackHeight = Math.min(82, this.height * 0.16);
    const count = Math.max(1, this.layers.length);
    const defaultGap = Math.round(9 * Math.min(1.25, this.getUnitScale()));
    const gap = count > 1 ? Math.min(defaultGap, maxStackHeight / (count - 1)) : defaultGap;
    return baseY - layerIndex * gap;
  }

  private getFrontActiveLayerIndex(): number {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      if (this.layers[i].hp > 0) return i;
    }
    return -1;
  }

  private getDronePosition(index: number, total: number, nowSec: number): Point {
    const s = this.getUnitScale();
    const topLayerY = this.getLayerY(Math.max(0, this.layers.length - 1));
    const perRow = Math.min(6, Math.max(1, total));
    const row = Math.floor(index / perRow);
    const idxInRow = index % perRow;
    const countInRow = Math.min(perRow, total - row * perRow);

    const spread = Math.min(this.width - 90, (countInRow - 1) * 74 * s);
    const center = Math.max(spread / 2 + 36, Math.min(this.width - spread / 2 - 36, this.turretX));
    const baseX = countInRow === 1 ? center : center - spread / 2 + (spread / (countInRow - 1)) * idxInRow;
    const x = Math.max(28, Math.min(this.width - 28, baseX + Math.sin(nowSec * 2.1 + index) * 7));
    const y = topLayerY - (28 + row * 28) * s + Math.cos(nowSec * 2.6 + index) * 3;
    return { x, y };
  }

  private addShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  private getUnitScale(): number {
    return Math.max(1, Math.min(1.65, Math.min(this.width / 640, this.height / 440)));
  }

  private initStars(): void {
    const count = Math.max(70, Math.floor((this.width * this.height) / 7000));
    this.stars = Array.from({ length: count }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      r: Math.random() * 1.8 + 0.5,
      sp: Math.random() * 22 + 10,
      a: Math.random() * 0.65 + 0.25
    }));
  }

  private resizeCanvas(): void {
    const rect = this.container.getBoundingClientRect();
    const newW = Math.max(360, Math.floor(rect.width));
    const newH = Math.max(300, Math.floor(rect.height));
    if (newW === this.width && newH === this.height && this.canvas.width > 0) return;

    const scaleX = this.width > 0 ? newW / this.width : 1;
    const scaleY = this.height > 0 ? newH / this.height : 1;
    this.width = newW;
    this.height = newH;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.turretX = Math.max(30, Math.min(this.width - 30, this.turretX * scaleX));
    for (const enemy of this.enemies) {
      enemy.x = Math.max(enemy.w / 2 + 16, Math.min(this.width - enemy.w / 2 - 16, enemy.x * scaleX));
      enemy.y = Math.max(40, Math.min(this.height - 96, enemy.y * scaleY));
    }
    this.initStars();
  }

  private showOverlay(kind: 'clear' | 'breach' | 'boss', title: string, subtitle: string, duration: number): void {
    this.overlayKind = kind;
    this.overlayTitle = title;
    this.overlaySubtitle = subtitle;
    this.overlayTimer = duration;
    this.overlayDuration = duration;
  }

  private startWave(waveNum: number): void {
    if (waveNum % 5 === 0) {
      this.enemies = [];
      this.enemyBullets = [];
      this.totalWaveEnemies = 5;
      this.pendingBossWave = waveNum;
      this.waveBanner = `BOSS WAVE ${waveNum}`;
      this.showOverlay('boss', 'WARNING: BOSS APPROACHING', `WAVE ${waveNum} 旗艦艦隊 接近中`, 1.6);
      this.screenFlashColor = 'rgba(244, 63, 94, 0.32)';
      this.screenFlashTimer = 0.55;
      this.addShake(6, 0.4);
      this.sound.playBossWarning();
      return;
    }
    this.pendingBossWave = null;
    this.spawnWave(waveNum);
  }

  private spawnWave(waveNum: number): void {
    this.enemies = [];
    this.enemyBullets = [];
    this.fleetDir = 1;
    const isBoss = waveNum % 5 === 0;
    const hpScale = Math.pow(1.4, waveNum - 1);
    const rewardScale = Math.pow(1.28, waveNum - 1);
    const s = this.getUnitScale();

    if (isBoss) {
      const bossHp = Math.round(280 * hpScale);
      this.enemies.push({
        type: 'boss',
        x: this.width / 2,
        y: Math.max(92, this.height * 0.19),
        w: 84 * s,
        h: 48 * s,
        hp: bossHp,
        maxHp: bossHp,
        reward: Math.round(95 * rewardScale),
        color: '#f43f5e',
        hitFlash: 0,
        fireTimer: 1.4
      });

      const escortCount = 4;
      const span = Math.min(this.width - 140, 460 * s);
      const startX = (this.width - span) / 2;
      for (let i = 0; i < escortCount; i++) {
        const hp = Math.round(32 * hpScale);
        this.enemies.push({
          type: 'commander',
          x: startX + (span / (escortCount - 1)) * i,
          y: Math.max(162, this.height * 0.33),
          w: 28 * s,
          h: 26 * s,
          hp,
          maxHp: hp,
          reward: Math.round(14 * rewardScale),
          color: '#a855f7',
          hitFlash: 0,
          fireTimer: 2 + Math.random() * 3.5
        });
      }
    } else {
      const cols = Math.min(8, 5 + Math.floor(waveNum / 3));
      const rows = Math.min(4, 3 + Math.floor(waveNum / 6));
      const spacingX = Math.min(82 * s, (this.width - 140) / Math.max(1, cols - 1));
      const spacingY = Math.min(54 * s, (this.height * 0.36) / Math.max(1, rows));
      const startX = (this.width - spacingX * (cols - 1)) / 2;
      const startY = Math.max(66, this.height * 0.13);

      for (let r = 0; r < rows; r++) {
        const type = r === 0 ? 'commander' : r === 1 ? 'striker' : 'scout';
        const color = r === 0 ? '#a855f7' : r === 1 ? '#38bdf8' : '#34d399';
        const baseHp = r === 0 ? 28 : r === 1 ? 18 : 12;
        const baseReward = r === 0 ? 9 : r === 1 ? 6 : 4;
        for (let c = 0; c < cols; c++) {
          const hp = Math.round(baseHp * hpScale);
          this.enemies.push({
            type,
            x: startX + c * spacingX,
            y: startY + r * spacingY,
            w: 28 * s,
            h: 24 * s,
            hp,
            maxHp: hp,
            reward: Math.round(baseReward * rewardScale),
            color,
            hitFlash: 0,
            fireTimer: 2.2 + Math.random() * 6
          });
        }
      }
    }

    this.totalWaveEnemies = this.enemies.length;
    this.waveBanner = isBoss ? `BOSS WAVE ${waveNum}` : `WAVE ${waveNum}`;
  }

  private spawnDrop(x: number, y: number, material: MaterialId, amount = 1): void {
    this.drops.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 46,
      vy: -(45 + Math.random() * 25),
      material,
      amount,
      bobPhase: Math.random() * Math.PI * 2,
      magnetized: false
    });
  }

  private maybeDropMaterials(enemy: Enemy): void {
    if (enemy.type === 'boss') {
      const tierBonus = Math.max(1, Math.floor(this.state.wave / 5));
      this.spawnDrop(enemy.x - 26, enemy.y, 'alloy', tierBonus + 1);
      this.spawnDrop(enemy.x, enemy.y - 10, 'quantum', tierBonus);
      this.spawnDrop(enemy.x + 26, enemy.y, 'plasma', tierBonus);
      return;
    }

    const roll = Math.random();
    if (enemy.type === 'commander') {
      if (roll < 0.05) {
        this.spawnDrop(enemy.x, enemy.y, 'plasma', 1);
      } else if (roll < 0.16) {
        this.spawnDrop(enemy.x, enemy.y, 'quantum', 1);
      } else if (roll < 0.28) {
        this.spawnDrop(enemy.x, enemy.y, 'alloy', 1);
      }
    } else if (enemy.type === 'striker') {
      if (roll < 0.045) {
        this.spawnDrop(enemy.x, enemy.y, 'quantum', 1);
      } else if (roll < 0.13) {
        this.spawnDrop(enemy.x, enemy.y, 'alloy', 1);
      }
    } else if (roll < 0.065) {
      this.spawnDrop(enemy.x, enemy.y, 'alloy', 1);
    }
  }

  private collectDrop(drop: DropItem): void {
    this.state.materials[drop.material] += drop.amount;
    this.state.codex.materialsFound[drop.material] += drop.amount;
    const meta = MATERIAL_META[drop.material];
    this.spawnParticles(drop.x, drop.y, meta.color, 10);
    this.floatTexts.push({
      x: drop.x,
      y: drop.y - 10,
      text: `+${drop.amount} ${meta.shortName}`,
      color: meta.color,
      life: 1.05
    });
    this.sound.playTone(drop.material === 'plasma' ? 1180 : drop.material === 'quantum' ? 980 : 820, 0.1, 'sine', 0.06);
    saveGameState(this.state);
  }

  private getTargetEnemy(fromX: number): Enemy | null {
    if (this.enemies.length === 0) return null;
    let best = this.enemies[0];
    for (const enemy of this.enemies) {
      if (
        enemy.y > best.y + 12 ||
        (Math.abs(enemy.y - best.y) <= 12 && Math.abs(enemy.x - fromX) < Math.abs(best.x - fromX))
      ) {
        best = enemy;
      }
    }
    return best;
  }

  private getLowestEnemyBulletIndex(): number {
    if (this.enemyBullets.length === 0) return -1;
    let bestIdx = 0;
    for (let i = 1; i < this.enemyBullets.length; i++) {
      if (this.enemyBullets[i].y > this.enemyBullets[bestIdx].y) {
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = Math.random() * 130 + 30;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0.4 + Math.random() * 0.28,
        maxLife: 0.68,
        size: Math.random() * 3.2 + 1.6,
        color
      });
    }
  }

  private firePlayerVolley(manualTarget: Point | null): void {
    const shots = 1 + this.state.upgrades.multishot;
    const baseDmg = getBulletDamage(this.state.upgrades.damage, this.state.darkMatter);
    const dmg = baseDmg * (manualTarget !== null ? 1.5 : 1);
    const spread = shots === 1 ? 0 : 0.12;
    const originY = this.height - 40;
    let baseAngle = -Math.PI / 2;

    if (manualTarget !== null) {
      const ty = Math.min(originY - 12, manualTarget.y);
      baseAngle = Math.atan2(ty - originY, manualTarget.x - this.turretX);
    } else {
      const target = this.getTargetEnemy(this.turretX);
      if (target) baseAngle = Math.atan2(target.y - originY, target.x - this.turretX);
    }

    const s = this.getUnitScale();
    for (let i = 0; i < shots; i++) {
      const ang = baseAngle + (i - (shots - 1) / 2) * spread;
      const speed = (manualTarget !== null ? 580 : 490) * s;
      this.bullets.push({
        x: this.turretX,
        y: originY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        dmg,
        color: manualTarget !== null ? '#facc15' : '#38bdf8',
        r: (manualTarget !== null ? 4.4 : 3.2) * Math.min(1.3, s),
        antiAir: manualTarget !== null
      });
    }
    this.sound.playTone(manualTarget !== null ? 760 : 560, 0.065, 'triangle', manualTarget !== null ? 0.065 : 0.05);
  }

  private fireEnemyShot(enemy: Enemy): void {
    const s = this.getUnitScale();
    const baseSpeed = (165 + Math.min(130, this.state.wave * 8)) * s;

    if (enemy.type === 'boss') {
      const bulletHp = getEnemyBulletHp(this.state.wave, true);
      const bulletDmg = getEnemyBulletDamage(this.state.wave, true);
      const angles = [-0.28, 0, 0.28];
      for (const offset of angles) {
        const ang = Math.PI / 2 + offset;
        this.enemyBullets.push({
          x: enemy.x,
          y: enemy.y + enemy.h * 0.45,
          vx: Math.cos(ang) * baseSpeed * 1.05,
          vy: Math.sin(ang) * baseSpeed * 1.05,
          dmg: bulletDmg,
          hp: bulletHp,
          maxHp: bulletHp,
          hitFlash: 0,
          color: '#fb7185',
          r: 6.2 * Math.min(1.25, s),
          isBoss: true
        });
      }
      this.sound.playTone(210, 0.08, 'sawtooth', 0.04);
      return;
    }

    const bulletHp = getEnemyBulletHp(this.state.wave, false);
    const dmgMult = enemy.type === 'commander' ? 1.25 : enemy.type === 'striker' ? 1.0 : 0.8;
    const bulletDmg = Math.round(getEnemyBulletDamage(this.state.wave, false) * dmgMult);
    this.enemyBullets.push({
      x: enemy.x,
      y: enemy.y + enemy.h * 0.45,
      vx: (Math.random() - 0.5) * 24,
      vy: baseSpeed,
      dmg: bulletDmg,
      hp: bulletHp,
      maxHp: bulletHp,
      hitFlash: 0,
      color: enemy.type === 'commander' ? '#e879f9' : '#f87171',
      r: 4.8 * Math.min(1.25, s),
      isBoss: false
    });
  }

  private damageEnemyBullet(bulletIndex: number, dmg: number, labelColor: string, destroyLabel: string): boolean {
    const eb = this.enemyBullets[bulletIndex];
    eb.hp -= dmg;
    eb.hitFlash = 0.09;
    this.spawnParticles(eb.x, eb.y, labelColor, eb.hp <= 0 ? 9 : 4);

    if (eb.hp <= 0) {
      this.floatTexts.push({
        x: eb.x,
        y: eb.y - 6,
        text: destroyLabel,
        color: labelColor,
        life: 0.55
      });
      this.sound.playTone(980, 0.055, 'sine', 0.045);
      this.enemyBullets.splice(bulletIndex, 1);
      return true;
    }

    this.sound.playTone(720, 0.04, 'triangle', 0.032);
    return false;
  }

  private damageDrone(drone: DroneUnit, dmg: number): void {
    drone.hp = Math.max(0, drone.hp - dmg);
    drone.hitFlash = 0.2;
    this.spawnParticles(drone.x, drone.y, '#fb7185', 8);
    this.sound.playTone(170, 0.1, 'sawtooth', 0.055);

    if (drone.hp <= 0) {
      drone.respawnTimer = DRONE_RESPAWN_SECONDS;
      this.addShake(4.5, 0.18);
      this.spawnParticles(drone.x, drone.y, getTierStyle(drone.tier).frame, 18);
      this.floatTexts.push({
        x: drone.x,
        y: drone.y - 12,
        text: `T${drone.tier}ドローン大破! ${DRONE_RESPAWN_SECONDS}s復旧`,
        color: '#fda4af',
        life: 1.15
      });
      this.sound.playTone(105, 0.22, 'sawtooth', 0.07);
    }
  }

  private triggerWaveRetreat(label: string): void {
    const failedWave = this.state.wave;
    const retreatWave = Math.max(1, this.state.wave - 1);
    this.state.wave = retreatWave;
    this.rebuildDefenseLayers(true);
    this.addShake(12, 0.45);
    this.screenFlashColor = 'rgba(244, 63, 94, 0.45)';
    this.screenFlashTimer = 0.5;
    this.sound.playDefenseBreach();
    this.showOverlay(
      'breach',
      'DEFENSE BREACHED',
      retreatWave === 1
        ? `${label}（WAVE ${failedWave} 敗北 → WAVE 1 再挑戦）`
        : `${label}（WAVE ${failedWave} 敗北 → WAVE ${retreatWave} へ退避）`,
      1.6
    );
    this.pendingBossWave = null;
    this.spawnWave(this.state.wave);
    saveGameState(this.state);
  }

  private damageDefenseLine(dmg: number, impactX: number, reason: string): void {
    const frontIdx = this.getFrontActiveLayerIndex();
    if (frontIdx === -1) {
      this.triggerWaveRetreat('防衛ライン崩壊');
      return;
    }

    const layer = this.layers[frontIdx];
    const impactY = this.getLayerY(frontIdx);
    layer.hp = Math.max(0, layer.hp - dmg);
    layer.flash = 0.32;
    this.addShake(dmg >= 20 ? 6 : 3, 0.14);
    this.spawnParticles(impactX, impactY, '#fb7185', 9);
    this.floatTexts.push({
      x: impactX,
      y: impactY - 12,
      text: `-${Math.round(dmg)} ${reason}`,
      color: '#fb7185',
      life: 0.72
    });
    this.sound.playTone(130, 0.12, 'sawtooth', 0.06);

    if (layer.hp <= 0) {
      for (let x = 24; x < this.width; x += 48) {
        this.spawnParticles(x, impactY, getTierStyle(layer.tier).frame, 3);
      }
      this.addShake(8, 0.28);
      this.sound.playTone(110, 0.24, 'sawtooth', 0.075);

      if (frontIdx > 0) {
        this.floatTexts.push({
          x: this.width / 2,
          y: impactY - 22,
          text: `T${layer.tier}防衛ライン破損！（残り ${frontIdx} 枚）`,
          color: '#fdba74',
          life: 1.25
        });
      } else {
        this.triggerWaveRetreat('防衛ライン全損');
      }
    }
  }

  private damageEnemy(enemy: Enemy, dmg: number): boolean {
    enemy.hp -= dmg;
    enemy.hitFlash = 0.08;
    if (enemy.hp <= 0) {
      const gain = Math.max(1, Math.round(enemy.reward * getCreditMultiplier(this.state.upgrades.creditAmp)));
      this.state.credits += gain;
      this.state.codex.kills[enemy.type] += 1;
      this.maybeDropMaterials(enemy);
      this.spawnParticles(enemy.x, enemy.y, enemy.color, enemy.type === 'boss' ? 36 : 14);
      if (enemy.type === 'boss') {
        this.addShake(11, 0.42);
      } else {
        this.addShake(2.2, 0.08);
      }
      this.floatTexts.push({
        x: enemy.x,
        y: enemy.y - 8,
        text: `+${formatNumber(gain)} CR`,
        color: '#fde047',
        life: 0.8
      });
      this.sound.playTone(
        enemy.type === 'boss' ? 180 : 320,
        enemy.type === 'boss' ? 0.22 : 0.09,
        'sawtooth',
        enemy.type === 'boss' ? 0.08 : 0.055
      );
      return true;
    }
    return false;
  }

  private update(dt: number): void {
    const s = this.getUnitScale();

    const cadence = this.enemies.length <= 4 ? 0.26 : 0.46;
    this.animTimer += dt;
    if (this.animTimer >= cadence) {
      this.animTimer = 0;
      this.animFrame = this.animFrame === 0 ? 1 : 0;
    }

    // Regenerate the outermost active defense layer
    const frontIdx = this.getFrontActiveLayerIndex();
    if (frontIdx >= 0) {
      const frontLayer = this.layers[frontIdx];
      if (frontLayer.hp < frontLayer.maxHp) {
        frontLayer.hp = Math.min(
          frontLayer.maxHp,
          frontLayer.hp + getShieldRegenPerSec(this.state.upgrades.shield, frontLayer.tier) * dt
        );
      }
    }

    for (const layer of this.layers) {
      if (layer.flash > 0) layer.flash = Math.max(0, layer.flash - dt);
    }

    const isBossActive = this.pendingBossWave !== null || this.enemies.some((e) => e.type === 'boss');
    const starSpeedMult = isBossActive ? 2.4 : 1;
    for (const star of this.stars) {
      star.y += star.sp * starSpeedMult * dt;
      if (star.y > this.height) {
        star.y = 0;
        star.x = Math.random() * this.width;
      }
    }

    if (this.screenFlashTimer > 0) {
      this.screenFlashTimer = Math.max(0, this.screenFlashTimer - dt);
    }

    if (this.overlayTimer > 0) {
      this.overlayTimer = Math.max(0, this.overlayTimer - dt);
      if (this.overlayTimer === 0) {
        this.overlayKind = null;
        if (this.pendingBossWave !== null) {
          const waveToSpawn = this.pendingBossWave;
          this.pendingBossWave = null;
          this.spawnWave(waveToSpawn);
        }
      }
    }

    if (this.beamCooldown > 0) this.beamCooldown = Math.max(0, this.beamCooldown - dt);
    if (this.beamActive > 0) this.beamActive = Math.max(0, this.beamActive - dt);
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    const target = this.getTargetEnemy(this.turretX);
    if (target) {
      const clampedX = Math.max(36, Math.min(this.width - 36, target.x));
      this.turretX += (clampedX - this.turretX) * Math.min(1, dt * 4.5);
    }

    this.fireCooldown -= dt;
    if (this.fireCooldown <= 0 && this.enemies.length > 0) {
      this.firePlayerVolley(null);
      this.fireCooldown = 1 / getFireRate(this.state.upgrades.fireRate);
    }

    // Interceptor drones: always prioritize intercepting enemy bullets; assist against enemies only when sky is clear!
    const now = performance.now() / 1000;
    for (let i = 0; i < this.drones.length; i++) {
      const drone = this.drones[i];
      const pos = this.getDronePosition(i, this.drones.length, now);
      drone.x = pos.x;
      drone.y = pos.y;
      drone.maxHp = getDroneMaxHp(this.state.upgrades.droneArmor, drone.tier);

      if (drone.hitFlash > 0) drone.hitFlash = Math.max(0, drone.hitFlash - dt);

      if (drone.respawnTimer > 0) {
        drone.respawnTimer = Math.max(0, drone.respawnTimer - dt);
        if (drone.respawnTimer === 0) {
          drone.hp = drone.maxHp;
          this.spawnParticles(drone.x, drone.y, getTierStyle(drone.tier).frame, 12);
          this.floatTexts.push({
            x: drone.x,
            y: drone.y - 10,
            text: `T${drone.tier}ドローン復帰!`,
            color: '#7dd3fc',
            life: 0.9
          });
          this.sound.playTone(760, 0.09, 'sine', 0.05);
        }
        continue;
      }

      if (drone.hp < drone.maxHp) {
        drone.hp = Math.min(drone.maxHp, drone.hp + drone.maxHp * 0.03 * dt);
      }

      drone.fireTimer -= dt;
      if (drone.fireTimer <= 0 && (this.enemyBullets.length > 0 || this.enemies.length > 0)) {
        const lowestIdx = this.getLowestEnemyBulletIndex();
        if (lowestIdx >= 0) {
          const eb = this.enemyBullets[lowestIdx];
          const interceptDmg = getDroneInterceptDamage(
            this.state.upgrades.droneIntercept,
            this.state.darkMatter,
            drone.tier
          );
          const style = getTierStyle(drone.tier);
          this.interceptBeams.push({
            x1: drone.x,
            y1: drone.y,
            x2: eb.x,
            y2: eb.y,
            color: style.frame,
            life: 0.14,
            maxLife: 0.14
          });
          this.damageEnemyBullet(lowestIdx, interceptDmg, style.frame, '迎撃!');
          drone.fireTimer = 0.36;
        } else if (this.enemies.length > 0) {
          const t = this.enemies[i % this.enemies.length];
          const ang = Math.atan2(t.y - drone.y, t.x - drone.x);
          const dmg =
            getBulletDamage(this.state.upgrades.damage, this.state.darkMatter) *
            0.65 *
            getDroneTierMultiplier(drone.tier);
          this.bullets.push({
            x: drone.x,
            y: drone.y,
            vx: Math.cos(ang) * 470 * s,
            vy: Math.sin(ang) * 470 * s,
            dmg,
            color: getTierStyle(drone.tier).frame,
            r: (2.7 + Math.min(1.5, (drone.tier - 1) * 0.45)) * Math.min(1.3, s)
          });
          drone.fireTimer = 0.56;
        }
      }
    }

    // Enemy march & firing (faster enemy fire cadence & denser barrage on higher waves)
    const marchSpeed = (32 + Math.min(76, this.state.wave * 3.4)) * s * (this.enemies.length <= 3 ? 1.45 : 1);
    let hitEdge = false;
    const maxEnemyBullets = Math.min(36, 5 + Math.floor(this.state.wave * 1.3));

    for (const enemy of this.enemies) {
      enemy.x += this.fleetDir * marchSpeed * dt;
      if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      if (enemy.x < enemy.w / 2 + 18 || enemy.x > this.width - enemy.w / 2 - 18) {
        hitEdge = true;
      }

      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0) {
        if (this.enemyBullets.length < maxEnemyBullets) {
          this.fireEnemyShot(enemy);
        }
        const baseInterval = enemy.type === 'boss' ? 1.65 : enemy.type === 'commander' ? 3.8 : 5.6;
        const waveFactor = Math.max(0.3, Math.pow(0.965, this.state.wave - 1));
        enemy.fireTimer = baseInterval * waveFactor * (0.72 + Math.random() * 0.56);
      }
    }

    if (hitEdge) {
      this.fleetDir *= -1;
      for (const enemy of this.enemies) {
        enemy.x = Math.max(enemy.w / 2 + 18, Math.min(this.width - enemy.w / 2 - 18, enemy.x));
        enemy.y += (enemy.type === 'boss' ? 10 : 15) * s;
      }
    }

    const activeFrontIdx = this.getFrontActiveLayerIndex();
    const activeFrontY = this.getLayerY(Math.max(0, activeFrontIdx));
    if (this.enemies.some((enemy) => enemy.y + enemy.h / 2 >= activeFrontY)) {
      this.triggerWaveRetreat('防衛ライン突破');
      return;
    }

    // Enemy bullets vs outside drones, then active front defense line
    const droneHitRadius = 14 * s;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.hitFlash > 0) eb.hitFlash = Math.max(0, eb.hitFlash - dt);

      let hitDrone = false;
      for (const drone of this.drones) {
        if (drone.respawnTimer > 0) continue;
        if (Math.hypot(eb.x - drone.x, eb.y - drone.y) < droneHitRadius + eb.r) {
          this.damageDrone(drone, eb.dmg);
          this.enemyBullets.splice(i, 1);
          hitDrone = true;
          break;
        }
      }
      if (hitDrone) continue;

      const curFrontIdx = this.getFrontActiveLayerIndex();
      const curFrontY = this.getLayerY(Math.max(0, curFrontIdx));
      if (eb.y >= curFrontY) {
        this.enemyBullets.splice(i, 1);
        this.damageDefenseLine(eb.dmg, eb.x, 'SHIELD');
        continue;
      }

      if (eb.x < -20 || eb.x > this.width + 20 || eb.y > this.height + 20) {
        this.enemyBullets.splice(i, 1);
      }
    }

    // Material drops
    const turretY = this.height - 28;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.bobPhase += dt * 4;

      if (drop.magnetized) {
        const dx = this.turretX - drop.x;
        const dy = turretY - drop.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 22 * s) {
          this.collectDrop(drop);
          this.drops.splice(i, 1);
          continue;
        }
        const pullSpeed = 540 * s;
        drop.x += (dx / dist) * pullSpeed * dt;
        drop.y += (dy / dist) * pullSpeed * dt;
      } else {
        drop.vx *= 0.96;
        drop.vy = Math.min(72 * s, drop.vy + 130 * dt);
        drop.x = Math.max(20, Math.min(this.width - 20, drop.x + drop.vx * dt));
        drop.y += drop.vy * dt;

        if (drop.y >= activeFrontY - 4) {
          this.collectDrop(drop);
          this.drops.splice(i, 1);
        }
      }
    }

    // Player & Drone bullets
    const t1InterceptDmg = getDroneInterceptDamage(this.state.upgrades.droneIntercept, this.state.darkMatter, 1);
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -16 || b.x > this.width + 16 || b.y < -16 || b.y > this.height + 16) {
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.antiAir) {
        let hitBullet = false;
        for (let k = this.enemyBullets.length - 1; k >= 0; k--) {
          const eb = this.enemyBullets[k];
          if (Math.hypot(b.x - eb.x, b.y - eb.y) < b.r + eb.r + 12) {
            this.damageEnemyBullet(k, Math.max(t1InterceptDmg, b.dmg * 0.7), '#fde047', '撃墜!');
            this.bullets.splice(i, 1);
            hitBullet = true;
            break;
          }
        }
        if (hitBullet) continue;
      }

      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const enemy = this.enemies[j];
        if (Math.abs(b.x - enemy.x) < enemy.w * 0.55 + b.r && Math.abs(b.y - enemy.y) < enemy.h * 0.55 + b.r) {
          if (this.damageEnemy(enemy, b.dmg)) {
            this.enemies.splice(j, 1);
          }
          this.bullets.splice(i, 1);
          break;
        }
      }
    }

    // Wave clear
    if (this.enemies.length === 0 && this.pendingBossWave === null) {
      const clearedWave = this.state.wave;
      const wasBoss = clearedWave % 5 === 0;
      this.state.wave += 1;
      this.state.highestWave = Math.max(this.state.highestWave, this.state.wave);

      // Repair 1 broken defense layer or heal the front layer by 35%
      const firstBroken = this.layers.find((l) => l.hp <= 0);
      if (firstBroken) {
        firstBroken.hp = Math.round(firstBroken.maxHp * 0.6);
        firstBroken.flash = 0.25;
      } else if (this.layers.length > 0) {
        const topLayer = this.layers[this.layers.length - 1];
        topLayer.hp = Math.min(topLayer.maxHp, topLayer.hp + topLayer.maxHp * 0.35);
      }

      if (wasBoss) {
        this.sound.playBossDefeat();
      } else {
        this.sound.playWaveClear();
      }
      this.screenFlashColor = wasBoss ? 'rgba(250, 204, 21, 0.24)' : 'rgba(56, 189, 248, 0.2)';
      this.screenFlashTimer = 0.38;

      this.startWave(this.state.wave);
      if (this.pendingBossWave === null) {
        this.showOverlay(
          'clear',
          wasBoss ? `BOSS WAVE ${clearedWave} CLEARED!` : `WAVE ${clearedWave} CLEAR!`,
          `NEXT → WAVE ${this.state.wave}`,
          1.25
        );
      }
      saveGameState(this.state);
    }

    for (let i = this.interceptBeams.length - 1; i >= 0; i--) {
      this.interceptBeams[i].life -= dt;
      if (this.interceptBeams[i].life <= 0) this.interceptBeams.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.clickRings.length - 1; i >= 0; i--) {
      const ring = this.clickRings[i];
      ring.life -= dt;
      if (ring.life <= 0) this.clickRings.splice(i, 1);
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.y -= 34 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  private drawSprite(grid: SpriteGrid, cx: number, cy: number, px: number, color: string, coreColor?: string): void {
    const startX = cx - (grid[0].length * px) / 2;
    const startY = cy - (grid.length * px) / 2;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[0].length; c++) {
        const cell = grid[r][c];
        if (cell === '0') continue;
        this.ctx.fillStyle = cell === '2' && coreColor ? coreColor : color;
        this.ctx.fillRect(Math.round(startX + c * px), Math.round(startY + r * px), Math.ceil(px), Math.ceil(px));
      }
    }
  }

  private drawDropItem(drop: DropItem, s: number): void {
    const ctx = this.ctx;
    const meta = MATERIAL_META[drop.material];
    const pulse = 1 + Math.sin(drop.bobPhase) * 0.14;
    const r = 7.5 * Math.min(1.25, s) * pulse;

    ctx.fillStyle = meta.glow;
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = meta.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (drop.material === 'alloy') {
      ctx.moveTo(drop.x, drop.y - r);
      ctx.lineTo(drop.x + r, drop.y);
      ctx.lineTo(drop.x, drop.y + r);
      ctx.lineTo(drop.x - r, drop.y);
      ctx.closePath();
    } else if (drop.material === 'quantum') {
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k - Math.PI / 6;
        const px = drop.x + Math.cos(ang) * r;
        const py = drop.y + Math.sin(ang) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      for (let k = 0; k < 8; k++) {
        const rad = k % 2 === 0 ? r * 1.15 : r * 0.45;
        const ang = (Math.PI / 4) * k;
        const px = drop.x + Math.cos(ang) * rad;
        const py = drop.y + Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
  }

  private draw(): void {
    const s = this.getUnitScale();
    const ctx = this.ctx;

    ctx.save();
    if (this.shakeTime > 0 && this.shakeIntensity > 0) {
      const ox = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      const oy = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      ctx.translate(ox, oy);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, this.height);
    grad.addColorStop(0, '#050816');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(-12, -12, this.width + 24, this.height + 24);

    for (const star of this.stars) {
      ctx.fillStyle = `rgba(226,232,240,${star.a})`;
      ctx.fillRect(star.x, star.y, star.r, star.r);
    }

    // Multi-layer Tiered Defense Lines
    const frontIdx = this.getFrontActiveLayerIndex();
    for (let i = 0; i < this.layers.length; i++) {
      const layer = this.layers[i];
      const y = this.getLayerY(i);
      const style = getTierStyle(layer.tier);

      ctx.save();
      if (layer.hp <= 0) {
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1.2;
      } else {
        const ratio = layer.hp / Math.max(1, layer.maxHp);
        const isFront = i === frontIdx;
        if (layer.flash > 0) {
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.95)';
          ctx.lineWidth = 3.8;
        } else if (ratio <= 0.4) {
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.88)';
          ctx.lineWidth = isFront ? 2.8 : 2.2;
        } else {
          ctx.strokeStyle = style.line;
          ctx.lineWidth = (isFront ? 2.6 : 1.9) + Math.min(1.6, (layer.tier - 1) * 0.55);
        }
      }
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();

      // Small tier tag on left edge for Tier 2+ layers
      if (layer.tier >= 2 && layer.hp > 0) {
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = style.frame;
        ctx.fillText(style.label, 8, y - 3);
      }
      ctx.restore();
    }

    // Orbital Beam
    if (this.beamActive > 0) {
      const alpha = Math.min(1, this.beamActive / 0.65);
      const outer = 42 * s;
      const inner = 10 * s;
      ctx.fillStyle = `rgba(56,189,248,${alpha * 0.28})`;
      ctx.fillRect(this.beamX - outer, 0, outer * 2, this.height - 36);
      ctx.fillStyle = `rgba(224,242,254,${alpha * 0.92})`;
      ctx.fillRect(this.beamX - inner, 0, inner * 2, this.height - 36);
    }

    // Drone point-defense intercept beams
    for (const beam of this.interceptBeams) {
      const alpha = Math.max(0, beam.life / beam.maxLife);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = beam.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      ctx.lineTo(beam.x2, beam.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Click aim rings
    for (const ring of this.clickRings) {
      const t = 1 - ring.life / ring.maxLife;
      const radius = 8 + t * 18;
      ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - t) * 0.85})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Material drops
    for (const drop of this.drops) {
      this.drawDropItem(drop, s);
    }

    // Enemies with 2-frame pixel-art animation
    for (const enemy of this.enemies) {
      const px = (enemy.type === 'boss' ? 5.8 : 3.2) * s;
      const sprite = ENEMY_SPRITES[enemy.type][this.animFrame];
      this.drawSprite(sprite, enemy.x, enemy.y, px, enemy.hitFlash > 0 ? '#ffffff' : enemy.color);
      if (enemy.hp < enemy.maxHp || enemy.type === 'boss') {
        const bw = (enemy.type === 'boss' ? 104 : 32) * s;
        const bh = (enemy.type === 'boss' ? 5.5 : 3) * Math.min(1.25, s);
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(enemy.x - bw / 2, enemy.y - enemy.h / 2 - 10, bw, bh);
        ctx.fillStyle = enemy.type === 'boss' ? '#fb7185' : '#38bdf8';
        ctx.fillRect(enemy.x - bw / 2, enemy.y - enemy.h / 2 - 10, bw * Math.max(0, enemy.hp / enemy.maxHp), bh);
      }
    }

    // Enemy attack projectiles
    for (const eb of this.enemyBullets) {
      const hpRatio = Math.max(0.25, eb.hp / Math.max(1, eb.maxHp));
      const drawR = eb.r * (0.55 + 0.45 * hpRatio);
      ctx.fillStyle = eb.hitFlash > 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(244, 63, 94, 0.32)';
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, drawR * 1.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = eb.hitFlash > 0 ? '#ffffff' : eb.color;
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, drawR, 0, Math.PI * 2);
      ctx.fill();

      if (eb.hp < eb.maxHp || eb.isBoss) {
        const bw = eb.isBoss ? 22 : 14;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(eb.x - bw / 2, eb.y - drawR - 6, bw, 2.5);
        ctx.fillStyle = '#fda4af';
        ctx.fillRect(eb.x - bw / 2, eb.y - drawR - 6, bw * Math.max(0, eb.hp / eb.maxHp), 2.5);
      }
    }

    // Tiered Floating Bit Drones
    for (const drone of this.drones) {
      const style = getTierStyle(drone.tier);
      const tierScale = 1 + Math.min(0.45, (drone.tier - 1) * 0.14);

      if (drone.respawnTimer > 0) {
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(drone.x, drone.y, 12 * Math.min(1.25, s), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.font = `bold ${Math.round(11 * Math.min(1.2, s))}px Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`${Math.ceil(drone.respawnTimer)}s`, drone.x, drone.y + 4);
        continue;
      }

      ctx.fillStyle = style.aura;
      ctx.beginPath();
      ctx.arc(drone.x, drone.y, 13 * s * tierScale, 0, Math.PI * 2);
      ctx.fill();

      const frameColor = drone.hitFlash > 0 ? '#ffffff' : style.frame;
      this.drawSprite(DRONE_BIT_SPRITE, drone.x, drone.y, 2.5 * s * tierScale, frameColor, style.core);

      if (drone.tier >= 2) {
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = style.frame;
        ctx.fillText(style.label, drone.x, drone.y + 15 * s * tierScale);
      }

      if (drone.hp < drone.maxHp) {
        const bw = 24 * Math.min(1.2, s);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(drone.x - bw / 2, drone.y - 14 * s * tierScale, bw, 3);
        ctx.fillStyle = drone.hp / drone.maxHp > 0.4 ? '#34d399' : '#fb7185';
        ctx.fillRect(drone.x - bw / 2, drone.y - 14 * s * tierScale, bw * Math.max(0, drone.hp / drone.maxHp), 3);
      }
    }

    // Main turret
    this.drawSprite(TURRET_SPRITE, this.turretX, this.height - 28, 3.8 * s, '#38bdf8');

    // Player / Drone bullets
    for (const b of this.bullets) {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Floating combat text
    ctx.font = `bold ${Math.round(13 * Math.min(1.25, s))}px Consolas, monospace`;
    ctx.textAlign = 'center';
    for (const ft of this.floatTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / 0.85);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // Top Boss HP Bar
    const activeBoss = this.enemies.find((e) => e.type === 'boss');
    if (activeBoss) {
      const barW = Math.min(this.width - 120, 420 * s);
      const barH = 14;
      const bx = (this.width - barW) / 2;
      const by = 18;
      const ratio = Math.max(0, activeBoss.hp / Math.max(1, activeBoss.maxHp));

      ctx.fillStyle = 'rgba(7, 11, 24, 0.85)';
      ctx.fillRect(bx - 6, by - 4, barW + 12, barH + 22);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx - 6, by - 4, barW + 12, barH + 22);

      ctx.fillStyle = '#fda4af';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`DREADNOUGHT BOSS — WAVE ${this.state.wave}`, bx, by + 7);
      ctx.textAlign = 'right';
      ctx.fillText(`${formatNumber(Math.ceil(activeBoss.hp))} / ${formatNumber(activeBoss.maxHp)}`, bx + barW, by + 7);

      ctx.fillStyle = '#1e1b2e';
      ctx.fillRect(bx, by + 11, barW, 6);
      const hpGrad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
      hpGrad.addColorStop(0, '#e11d48');
      hpGrad.addColorStop(1, '#fb7185');
      ctx.fillStyle = hpGrad;
      ctx.fillRect(bx, by + 11, barW * ratio, 6);
    }

    // Full-screen flash overlay
    if (this.screenFlashTimer > 0 && this.screenFlashColor) {
      ctx.globalAlpha = Math.min(1, this.screenFlashTimer / 0.45);
      ctx.fillStyle = this.screenFlashColor;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1;
    }

    // Center Banner Overlay (WAVE CLEAR / DEFENSE BREACHED / WARNING: BOSS)
    if (this.overlayKind && this.overlayTimer > 0) {
      const progress = 1 - this.overlayTimer / Math.max(0.01, this.overlayDuration);
      const fade = progress < 0.12 ? progress / 0.12 : progress > 0.82 ? (1 - progress) / 0.18 : 1;
      const bandH = this.overlayKind === 'boss' ? 88 : 74;
      const cy = this.height * 0.46;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));

      if (this.overlayKind === 'boss') {
        const blink = 0.65 + 0.35 * Math.sin(performance.now() / 75);
        ctx.fillStyle = `rgba(127, 29, 29, ${0.84 * blink})`;
        ctx.fillRect(0, cy - bandH / 2, this.width, bandH);
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(0, cy - bandH / 2, this.width, 4);
        ctx.fillRect(0, cy + bandH / 2 - 4, this.width, 4);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fecdd3';
        ctx.font = `900 ${Math.round(22 * Math.min(1.3, s))}px Consolas, monospace`;
        ctx.fillText(this.overlayTitle, this.width / 2, cy - 4);
        ctx.fillStyle = '#fde047';
        ctx.font = `bold ${Math.round(13 * Math.min(1.2, s))}px "Segoe UI", sans-serif`;
        ctx.fillText(this.overlaySubtitle, this.width / 2, cy + 20);
      } else if (this.overlayKind === 'breach') {
        ctx.fillStyle = 'rgba(136, 19, 55, 0.84)';
        ctx.fillRect(0, cy - bandH / 2, this.width, bandH);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(0, cy - bandH / 2, this.width, 3);
        ctx.fillRect(0, cy + bandH / 2 - 3, this.width, 3);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe4e6';
        ctx.font = `900 ${Math.round(22 * Math.min(1.3, s))}px Consolas, monospace`;
        ctx.fillText(this.overlayTitle, this.width / 2, cy - 4);
        ctx.fillStyle = '#fda4af';
        ctx.font = `bold ${Math.round(13 * Math.min(1.2, s))}px "Segoe UI", sans-serif`;
        ctx.fillText(this.overlaySubtitle, this.width / 2, cy + 19);
      } else {
        ctx.fillStyle = 'rgba(8, 47, 73, 0.82)';
        ctx.fillRect(0, cy - bandH / 2, this.width, bandH);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(0, cy - bandH / 2, this.width, 3);
        ctx.fillRect(0, cy + bandH / 2 - 3, this.width, 3);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        ctx.font = `900 ${Math.round(22 * Math.min(1.3, s))}px Consolas, monospace`;
        ctx.fillText(this.overlayTitle, this.width / 2, cy - 4);
        ctx.fillStyle = '#bae6fd';
        ctx.font = `bold ${Math.round(13 * Math.min(1.2, s))}px Consolas, monospace`;
        ctx.fillText(this.overlaySubtitle, this.width / 2, cy + 19);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  private emitHud(): void {
    const defeatedCount = Math.max(0, this.totalWaveEnemies - this.enemies.length);
    const activeLayers = this.layers.filter((l) => l.hp > 0).length;
    const frontIdx = this.getFrontActiveLayerIndex();
    const frontLayer = frontIdx >= 0 ? this.layers[frontIdx] : null;
    const dronesAlive = this.drones.filter((d) => d.respawnTimer <= 0).length;

    this.onHudUpdate(
      {
        wave: this.state.wave,
        highestWave: this.state.highestWave,
        credits: this.state.credits,
        dps: calculateDps(this.state),
        darkMatter: this.state.darkMatter,
        dmMultiplier: getDmMultiplier(this.state.darkMatter),
        sfx: this.state.sfx,
        materials: { ...this.state.materials },
        shieldHp: frontLayer ? frontLayer.hp : 0,
        shieldMaxHp: frontLayer ? frontLayer.maxHp : getShieldMaxHp(this.state.upgrades.shield, 1),
        frontLayerTier: frontLayer ? frontLayer.tier : 1,
        activeLayers,
        totalLayers: this.layers.length,
        defeatedCount,
        totalWaveEnemies: this.totalWaveEnemies,
        beamCooldown: this.beamCooldown,
        pendingDarkMatter: getPendingDarkMatter(this.state.wave),
        waveBanner: this.waveBanner,
        droneMerges: this.getDroneMergeOptions(),
        shieldMerges: this.getShieldMergeOptions(),
        status: {
          baseDamage: Math.round(getBulletDamage(this.state.upgrades.damage, this.state.darkMatter)),
          baseFireRate: getFireRate(this.state.upgrades.fireRate),
          baseShots: 1 + this.state.upgrades.multishot,
          dronesAlive,
          dronesTotal: this.drones.length,
          droneTiers: [...this.state.droneTiers],
          droneInterceptDmgT1: getDroneInterceptDamage(this.state.upgrades.droneIntercept, this.state.darkMatter, 1),
          droneAttackDmgT1: Math.round(getBulletDamage(this.state.upgrades.damage, this.state.darkMatter) * 0.65),
          droneMaxHpT1: getDroneMaxHp(this.state.upgrades.droneArmor, 1),
          droneRespawnSec: DRONE_RESPAWN_SECONDS,
          shieldTiers: [...this.state.shieldTiers],
          shieldRegenPerSec: getShieldRegenPerSec(this.state.upgrades.shield, frontLayer ? frontLayer.tier : 1),
          creditMultiplier: getCreditMultiplier(this.state.upgrades.creditAmp),
          enemyHp: {
            scout: getEnemyHp('scout', this.state.wave),
            striker: getEnemyHp('striker', this.state.wave),
            commander: getEnemyHp('commander', this.state.wave),
            boss: getEnemyHp('boss', this.state.wave)
          },
          enemyReward: {
            scout: getEnemyReward('scout', this.state.wave, this.state.upgrades.creditAmp),
            striker: getEnemyReward('striker', this.state.wave, this.state.upgrades.creditAmp),
            commander: getEnemyReward('commander', this.state.wave, this.state.upgrades.creditAmp),
            boss: getEnemyReward('boss', this.state.wave, this.state.upgrades.creditAmp)
          },
          enemyBulletHpNormal: getEnemyBulletHp(this.state.wave, false),
          enemyBulletHpBoss: getEnemyBulletHp(this.state.wave, true),
          enemyBulletDmgNormal: getEnemyBulletDamage(this.state.wave, false),
          enemyBulletDmgBoss: getEnemyBulletDamage(this.state.wave, true)
        }
      },
      this.state
    );
  }
}
