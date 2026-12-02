import {
  ACHIEVEMENT_DEFS,
  getAchievementMultipliers,
  getCommanderRank
} from './achievements';
import { SoundEngine } from './audio';
import {
  CANNON_MULTISHOT_CAP,
  DRONE_ATTACK_DAMAGE_RATIO,
  DRONE_INTERCEPT_MIN_Y_RATIO,
  DRONE_TIER_CAP,
  ENEMY_META,
  ENEMY_TYPES,
  MATERIAL_IDS,
  MATERIAL_META,
  MID_BOSS_OVERCLOCK_MULT,
  MODULE_DEFS,
  OFFLINE_MAX_SECONDS,
  OFFLINE_MIN_SECONDS,
  RESEARCH_DEFS,
  SECTOR_WARP_SECONDS,
  SHIELD_TIER_CAP,
  UPGRADE_DEFS,
  WAVE_ADVANCE_SECONDS,
  WAVE_RETREAT_SECONDS,
  calculateBulkUpgrade,
  calculateDps,
  formatNumber,
  getBeamCooldownSeconds,
  getBossTierForWave,
  getBulletDamage,
  getCannonMergeCreditCost,
  getCannonMergeMaterialCost,
  getCannonMergeRequiredWave,
  getChainStats,
  getCreditMultiplier,
  getCritChance,
  getDmMultiplier,
  getDroneInterceptCooldown,
  getDroneInterceptDamage,
  getDroneMaxHp,
  getDroneMergeCreditCost,
  getDroneMergeMaterialCost,
  getDroneRespawnSeconds,
  getDroneTierMultiplier,
  getEmpStats,
  getEnemyBulletDamage,
  getEnemyBulletHp,
  getEnemyHp,
  getEnemyHpScale,
  getEnemyReward,
  getEnemyRewardScale,
  getFireRate,
  getGrandBossDirectDarkMatter,
  getHighestOwnedTier,
  getHomingStats,
  getLocalWave,
  getManualLeftStats,
  getManualRightStats,
  getMergeDiscountMultiplier,
  getMidBossOverclockSeconds,
  getMiniBossOverclockSeconds,
  getMiniBossTypeForWave,
  getModuleCreditCost,
  getModuleMaterialCost,
  getNovaStats,
  getPendingDarkMatter,
  getResearchCost,
  getResearchDropBonus,
  getSectorCreditMultiplier,
  getSectorDefenseMultiplier,
  getSectorDropMultiplier,
  getSectorFromWave,
  getSectorPowerMultiplier,
  getSectorTheme,
  getShieldMaxHp,
  getShieldMergeCreditCost,
  getShieldMergeMaterialCost,
  getShieldRegenPerSec,
  getStartCredits,
  getStartTier,
  getTierStyle,
  hasEnoughMaterials
} from './config';
import {
  DRONE_BIT_SPRITE,
  ENEMY_SPRITES,
  FLAGSHIP_HULL_SPRITES,
  GRAND_BOSS_WING_SPRITE,
  type SpriteGrid
} from './sprites';
import {
  FLAGSHIP_HULL_DEFS,
  FLAGSHIP_PALETTE_DEFS,
  resolveFlagshipColors,
  sanitizeCommanderName
} from './flagshipSkins';
import {
  CHIP_DEF_MAP,
  canAffordGachaPull,
  exchangeChipWithCrystals,
  executeGachaPull,
  getChipBonuses
} from './gacha';
import { createDefaultState, loadGameState, saveGameState } from './storage';
import type {
  AchievementDef,
  BossTier,
  Bullet,
  BuyMode,
  ChipId,
  ChipRollResult,
  ChipSlot,
  ClickRing,
  CommandOrderKind,
  DefenseLayer,
  DroneUnit,
  DropItem,
  Enemy,
  EnemyBullet,
  EnemyBulletKind,
  EnemyType,
  FlagshipHullId,
  FlagshipPaletteId,
  FloatText,
  FormationId,
  GachaPayMethod,
  GameState,
  HackMode,
  HomingMissile,
  HudSnapshot,
  InterceptBeam,
  LightningArc,
  MaterialId,
  MaterialInventory,
  MergeOption,
  MeteorEntity,
  ModuleId,
  OfflineRewardReport,
  Particle,
  Point,
  ResearchId,
  ResonanceZone,
  ShockwaveRing,
  Star,
  SupplyEventKind,
  UpgradeId
} from './types';
import {
  buildWaveSpawn,
  createCarrierMinions,
  createGoldenUfoConvoy,
  createSplitChildren,
  createSupplyUfo
} from './waves';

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
  private waveDefeatedCount = 0;
  private drones: DroneUnit[] = [];
  // Ordered from innermost (highest tier at index 0) to outermost front line (lowest tier at last index)
  private layers: DefenseLayer[] = [];
  private bullets: Bullet[] = [];
  private enemyBullets: EnemyBullet[] = [];
  private drops: DropItem[] = [];
  private interceptBeams: InterceptBeam[] = [];
  private homingMissiles: HomingMissile[] = [];
  private lightningArcs: LightningArc[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private particles: Particle[] = [];
  private clickRings: ClickRing[] = [];
  private floatTexts: FloatText[] = [];

  private turretX = 450;
  private fireCooldown = 0;
  private manualFireCooldown = 0;
  private snipeCooldown = 0;

  private get manualFireCooldownMax(): number {
    return getManualLeftStats(this.state.upgrades.manualCannon ?? 0).cooldown;
  }

  private get snipeCooldownMax(): number {
    return getManualRightStats(this.state.upgrades.manualCannon ?? 0).cooldown;
  }
  private pointerX = 450;
  private pointerY = 300;
  private pointerOnCanvas = false;
  private nextVolleyId = 1;
  private moduleCooldown = 1.6;
  private moduleProcFlash = 0;
  private fleetDir = 1;
  private animTimer = 0;
  private animFrame: 0 | 1 = 0;
  private bgTime = 0;

  private shakeTime = 0;
  private shakeIntensity = 0;

  private beamCooldown = 0;
  private beamActive = 0;
  private beamX = 450;
  private shieldRegenJamTimer = 0;
  private commandOrderCooldown = 3.5;
  private waveBanner = 'S1 W1 — 標準陣形';
  private lastFormation: FormationId | null = null;
  private currentFormationName = '標準陣形';

  private ufoPendingTimer = -1;
  private overclockTimer = 0;

  // Orbital Supply Events (Meteor Shower / Triple Golden UFO / Energy Resonance Zone)
  private supplyEventTimer = 48 + Math.random() * 17;
  private lastSupplyEvent: SupplyEventKind | null = null;
  private meteors: MeteorEntity[] = [];
  private meteorSpawnRemaining = 0;
  private meteorSpawnTick = 0;
  private resonanceZone: ResonanceZone | null = null;
  private achCheckTick = 0;
  private onAchievementUnlock?: (def: AchievementDef) => void;

  // Wave 1-10 non-blocking tutorial trackers
  private tutManualShots = 0;
  private tutUsedBeam = false;
  private tutUsedAutoOrBulk = false;

  // Touch long-press snipe state (tap = volley, hold 0.22s = instant snipe, drag = collect drops)
  private touchHoldActive = false;
  private touchHoldX = 0;
  private touchHoldY = 0;
  private touchHoldTimer = 0;
  private touchHoldFiredSnipe = false;
  private touchHoldDragged = false;
  private readonly touchSnipeHoldSec = 0.22;

  private overlayKind: 'clear' | 'breach' | 'boss' | 'warp' | null = null;
  private overlayTitle = '';
  private overlaySubtitle = '';
  private overlayTimer = 0;
  private overlayDuration = 1;
  private screenFlashColor = '';
  private screenFlashTimer = 0;
  private pendingBossWave: number | null = null;

  private transitionKind: 'advance' | 'sectorWarp' | 'retreat' | null = null;
  private transitionTimer = 0;
  private transitionDuration = 1;
  private transitionNextWave = 1;
  private transitionFxTick = 0;

  private lastTime = 0;
  private uiTick = 0;
  private saveTick = 0;
  private saveDirty = false;
  private rafId = 0;
  private running = false;
  private pendingOfflineReport: OfflineRewardReport | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot, state: GameState) => void,
    onOfflineReward?: (report: OfflineRewardReport) => void,
    onAchievementUnlock?: (def: AchievementDef) => void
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
    this.onAchievementUnlock = onAchievementUnlock;

    this.state = loadGameState();
    this.checkAchievements(true);
    this.sound.enabled = this.state.sfx;
    this.sound.setBgmConfig(this.state.bgm, this.state.bgmVolume);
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

  private getOverclockMult(): number {
    return this.overclockTimer > 0 ? MID_BOSS_OVERCLOCK_MULT : 1;
  }

  private getAchMults() {
    return getAchievementMultipliers(this.state.achievements);
  }

  private getChipMults() {
    return getChipBonuses(this.state.gacha);
  }

  private grantCoreTickets(amount: number, x: number, y: number): void {
    const qty = Math.max(0, Math.floor(amount));
    if (qty <= 0) return;
    this.state.gacha.coreTickets += qty;
    this.pushFloatText({
      x,
      y: y - 16,
      text: `🎫 コア補給券 +${qty}`,
      color: '#fde047',
      life: 1.55
    });
    this.saveDirty = true;
  }

  public pullGacha(method: GachaPayMethod, count: 1 | 10): ChipRollResult[] {
    const results = executeGachaPull(this.state, method, count);
    if (results.length === 0) return [];
    const hasSsr = results.some((r) => r.rarity === 'SSR');
    const hasSr = results.some((r) => r.rarity === 'SR');
    if (hasSsr) {
      this.sound.playAchievementFanfare();
    } else if (hasSr) {
      this.sound.playMerge();
    } else {
      this.sound.playSupplyEvent();
    }
    this.rebuildDefenseLayers(false);
    this.rebuildDroneUnits();
    saveGameState(this.state);
    this.emitHud();
    return results;
  }

  public equipChip(chipId: ChipId): void {
    const def = CHIP_DEF_MAP[chipId];
    if (!def) return;
    if ((this.state.gacha.chips[chipId] ?? 0) < 1) return;
    this.state.gacha.equippedChips[def.slot] = chipId;
    this.sound.playTone(760, 0.08, 'sine', 0.05);
    this.rebuildDefenseLayers(false);
    this.rebuildDroneUnits();
    saveGameState(this.state);
    this.emitHud();
  }

  public unequipChip(slot: ChipSlot): void {
    if (!this.state.gacha.equippedChips[slot]) return;
    this.state.gacha.equippedChips[slot] = null;
    this.sound.playTone(460, 0.07, 'triangle', 0.045);
    this.rebuildDefenseLayers(false);
    this.rebuildDroneUnits();
    saveGameState(this.state);
    this.emitHud();
  }

  public exchangeChip(chipId: ChipId): boolean {
    const ok = exchangeChipWithCrystals(this.state, chipId);
    if (!ok) return false;
    this.sound.playMerge();
    this.rebuildDefenseLayers(false);
    this.rebuildDroneUnits();
    saveGameState(this.state);
    this.emitHud();
    return true;
  }

  private checkAchievements(silent = false): void {
    const owned = new Set(this.state.achievements);
    let newlyUnlocked = 0;
    for (const def of ACHIEVEMENT_DEFS) {
      if (owned.has(def.id)) continue;
      if (def.check(this.state)) {
        this.state.achievements.push(def.id);
        owned.add(def.id);
        newlyUnlocked += 1;
        if (!silent) {
          this.sound.playAchievementFanfare();
          this.onAchievementUnlock?.(def);
        }
      }
    }
    if (newlyUnlocked > 0) {
      saveGameState(this.state);
    }
    this.evaluateTutorial();
  }

  public notifyTutorialBulkToggle(): void {
    this.tutUsedAutoOrBulk = true;
    this.evaluateTutorial();
  }

  public skipTutorial(): void {
    this.state.tutorialSkipped = true;
    saveGameState(this.state);
    this.emitHud();
  }

  public restartTutorial(): void {
    this.state.tutorialStep = 0;
    this.state.tutorialSkipped = false;
    this.tutManualShots = 0;
    this.tutUsedBeam = false;
    this.tutUsedAutoOrBulk = false;
    saveGameState(this.state);
    this.emitHud();
  }

  private getTutorialProgressText(): string {
    if (this.state.tutorialSkipped || this.state.tutorialStep >= 6) return '';
    const step = this.state.tutorialStep;
    if (step === 0) {
      const shots = Math.min(3, this.tutManualShots);
      const upg = this.state.upgrades.damage > 1 || this.state.upgrades.fireRate > 1 ? 1 : 0;
      return `砲撃 ${shots}/3 ・ 強化 ${upg}/1`;
    }
    if (step === 1) {
      const drones = Math.min(1, this.state.droneTiers.reduce((a, b) => a + (b ?? 0), 0));
      return `ドローン配備 ${drones}/1機`;
    }
    if (step === 2) {
      return `軌道レーザー ${this.tutUsedBeam ? 1 : 0}/1`;
    }
    if (step === 3) {
      const expanded =
        this.state.upgrades.multishot >= 1 || this.state.shieldTiers.reduce((a, b) => a + (b ?? 0), 0) >= 2;
      return `戦力拡張 ${expanded ? 1 : 0}/1`;
    }
    if (step === 4) {
      const used = this.tutUsedAutoOrBulk || this.state.waveHold;
      return `快適機能 ${used ? 1 : 0}/1`;
    }
    if (this.state.wave === 10) {
      return 'W10 小ボス決戦！';
    }
    return `現在 W${Math.min(10, this.state.wave)}/10`;
  }

  private evaluateTutorial(): void {
    if (this.state.tutorialSkipped || this.state.tutorialStep >= 6) return;

    const alreadyPassedW10 = this.state.highestWave >= 11 || this.state.totalDarkMatter > 0;
    let advanced = false;
    // Allow advancing through already-met steps smoothly
    for (let guard = 0; guard < 6; guard++) {
      const step = this.state.tutorialStep;
      if (step >= 6) break;

      let met = false;
      let rewardCr = 0;
      let rewardAlloy = 0;
      let rewardQuantum = 0;
      let rewardPlasma = 0;
      let clearLabel = '';

      if (step === 0) {
        const upgradedBase = this.state.upgrades.damage > 1 || this.state.upgrades.fireRate > 1;
        met = (this.tutManualShots >= 3 && upgradedBase) || alreadyPassedW10;
        rewardCr = 120;
        clearLabel = 'MISSION 1 CLEAR! +120 CR';
      } else if (step === 1) {
        const hasDrone = this.state.droneTiers.reduce((a, b) => a + (b ?? 0), 0) >= 1;
        met = hasDrone || alreadyPassedW10;
        rewardCr = 200;
        rewardAlloy = 4;
        clearLabel = 'MISSION 2 CLEAR! +200 CR / 装甲片×4';
      } else if (step === 2) {
        met = this.tutUsedBeam || alreadyPassedW10;
        rewardCr = 300;
        rewardAlloy = 4;
        rewardQuantum = 2;
        clearLabel = 'MISSION 3 CLEAR! +300 CR / 装甲片×4 / 量子×2';
      } else if (step === 3) {
        const expanded =
          this.state.upgrades.multishot >= 1 || this.state.shieldTiers.reduce((a, b) => a + (b ?? 0), 0) >= 2;
        met = expanded || alreadyPassedW10;
        rewardCr = 500;
        rewardAlloy = 4;
        rewardQuantum = 2;
        clearLabel = 'MISSION 4 CLEAR! +500 CR / 装甲片×4 / 量子×2';
      } else if (step === 4) {
        met = this.tutUsedAutoOrBulk || this.state.waveHold || alreadyPassedW10;
        rewardCr = 800;
        rewardAlloy = 4;
        rewardQuantum = 1;
        clearLabel = 'MISSION 5 CLEAR! +800 CR / 装甲片×4 / 量子×1';
      } else if (step === 5) {
        met = alreadyPassedW10;
        rewardCr = 1000;
        rewardAlloy = 6;
        rewardQuantum = 3;
        rewardPlasma = 1;
        clearLabel = 'TUTORIAL COMPLETE! +1,000 CR / 豪華素材ボーナス';
      }

      if (!met) break;

      this.state.tutorialStep = step + 1;
      this.state.credits += rewardCr;
      if (rewardAlloy > 0) {
        this.state.materials.alloy += rewardAlloy;
        this.state.codex.materialsFound.alloy += rewardAlloy;
      }
      if (rewardQuantum > 0) {
        this.state.materials.quantum += rewardQuantum;
        this.state.codex.materialsFound.quantum += rewardQuantum;
      }
      if (rewardPlasma > 0) {
        this.state.materials.plasma += rewardPlasma;
        this.state.codex.materialsFound.plasma += rewardPlasma;
      }
      this.pushFloatText({
        x: this.width / 2,
        y: this.height * 0.3,
        text: clearLabel,
        color: '#fde047',
        life: 2.2
      });
      if (step === 5) {
        if (!this.state.gacha.welcomeBonusGranted) {
          this.state.gacha.coreTickets += 10;
          this.state.gacha.welcomeBonusGranted = true;
          this.pushFloatText({
            x: this.width / 2,
            y: this.height * 0.36,
            text: '🎫 初回10連ボーナス：コア補給券 +10枚!',
            color: '#67e8f9',
            life: 2.5
          });
        }
        this.sound.playAchievementFanfare();
      } else {
        this.sound.playSupplyEvent();
      }
      advanced = true;
    }

    if (advanced) {
      saveGameState(this.state);
      this.emitHud();
    }
  }

  private triggerSupplyEvent(): void {
    const kinds: SupplyEventKind[] = ['meteor', 'goldUfo', 'resonance'];
    const pool = this.lastSupplyEvent ? kinds.filter((k) => k !== this.lastSupplyEvent) : kinds;
    const kind = pool[Math.floor(Math.random() * pool.length)];
    this.lastSupplyEvent = kind;
    this.state.achievementStats.totalSupplyEvents += 1;
    this.supplyEventTimer = 95 + Math.random() * 30;
    this.sound.playSupplyEvent();

    const s = this.getUnitScale();
    if (kind === 'meteor') {
      this.meteorSpawnRemaining = 12;
      this.meteorSpawnTick = 0.2;
      this.pushFloatText({
        x: this.width / 2,
        y: this.height * 0.24,
        text: '☄ 希少流星群 接近! (自動迎撃で素材シャワー)',
        color: '#fde047',
        life: 2.2
      });
    } else if (kind === 'goldUfo') {
      const convoy = createGoldenUfoConvoy(this.state.wave, this.width, this.height, s);
      for (const u of convoy) this.enemies.push(u);
      this.pushFloatText({
        x: this.width / 2,
        y: this.height * 0.24,
        text: '🛸 ゴールデン輸送船団 (3連UFO) 出現!',
        color: '#facc15',
        life: 2.2
      });
    } else {
      const zw = Math.max(220, this.width * 0.36);
      const zh = Math.max(160, this.height * 0.34);
      this.resonanceZone = {
        x: (this.width - zw) / 2,
        y: Math.max(70, this.height * 0.16),
        w: zw,
        h: zh,
        vx: (Math.random() < 0.5 ? 1 : -1) * 34 * s,
        timer: 15,
        duration: 15,
        overclockAdded: 0
      };
      this.pushFloatText({
        x: this.width / 2,
        y: this.height * 0.24,
        text: '⚡ エネルギー共振域 発生! (ゾーン内撃破 CR×2.5 & OC延長)',
        color: '#67e8f9',
        life: 2.3
      });
    }
    this.saveDirty = true;
  }

  private spawnMeteor(): void {
    const s = this.getUnitScale();
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? -22 * s : this.width + 22 * s;
    const y = Math.max(48, this.height * (0.1 + Math.random() * 0.24));
    const vx = (fromLeft ? 1 : -1) * (88 + Math.random() * 44) * s;
    const vy = (42 + Math.random() * 24) * s;
    const hp = Math.max(1, Math.round(10 * getEnemyHpScale(this.state.wave)));
    const reward = Math.max(1, Math.round(10 * getEnemyRewardScale(this.state.wave)));
    this.meteors.push({
      x,
      y,
      vx,
      vy,
      r: (12 + Math.random() * 4) * Math.min(1.3, s),
      hp,
      maxHp: hp,
      reward,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 4.5,
      hitFlash: 0
    });
  }

  private damageMeteor(index: number, dmg: number): void {
    const m = this.meteors[index];
    if (!m) return;
    m.hp -= dmg;
    m.hitFlash = 0.08;
    if (m.hp > 0) return;

    this.meteors.splice(index, 1);
    this.state.achievementStats.totalMeteorsDestroyed += 1;
    const ach = this.getAchMults();
    const chip = this.getChipMults();
    const gain = Math.max(
      1,
      Math.round(
        m.reward *
          getCreditMultiplier(this.state.upgrades.creditAmp) *
          getSectorCreditMultiplier(this.state.highestSectorCleared) *
          this.getOverclockMult() *
          ach.creditMult *
          chip.creditMult
      )
    );
    this.state.credits += gain;
    this.spawnParticles(m.x, m.y, '#fde047', 14);
    this.pushFloatText({
      x: m.x,
      y: m.y - 8,
      text: `+${formatNumber(gain)} CR`,
      color: '#fde047',
      life: 0.78
    });
    this.sound.playTone(460, 0.07, 'triangle', 0.045);

    if (Math.random() < 0.04) {
      this.grantCoreTickets(1, m.x, m.y);
    }

    if (Math.random() < 0.55) {
      const dropMult =
        getSectorDropMultiplier(this.state.highestSectorCleared) *
        getResearchDropBonus(this.state.research) *
        ach.dropMult *
        chip.dropMult;
      const qty = Math.max(1, Math.floor(dropMult + (Math.random() < dropMult % 1 ? 1 : 0)));
      const r = Math.random();
      const w = this.state.wave;
      let mat: MaterialId = 'alloy';
      if (r < 0.05) mat = w >= 10 ? 'starcore' : 'plasma';
      else if (r < 0.16) mat = w >= 6 ? 'chrono' : 'quantum';
      else if (r < 0.3) mat = w >= 5 ? 'plasma' : 'alloy';
      else if (r < 0.55) mat = 'quantum';
      this.spawnDrop(m.x, m.y, mat, qty);
    }
    this.saveDirty = true;
  }

  private processOfflineRewards(): void {
    const now = Date.now();
    const lastSaved = this.state.lastSaved || now;
    const elapsedSec = Math.floor((now - lastSaved) / 1000);
    if (elapsedSec < OFFLINE_MIN_SECONDS) return;

    const cappedSec = Math.min(OFFLINE_MAX_SECONDS, elapsedSec);
    const dps = Math.max(1, calculateDps(this.state));
    const avgEnemyHp = Math.max(
      1,
      (getEnemyHp('scout', this.state.wave) + getEnemyHp('striker', this.state.wave)) / 2
    );
    const avgReward = Math.max(
      1,
      (getEnemyReward('scout', this.state.wave, this.state.upgrades.creditAmp, this.state.highestSectorCleared) +
        getEnemyReward('striker', this.state.wave, this.state.upgrades.creditAmp, this.state.highestSectorCleared)) /
        2
    );

    const chip = this.getChipMults();
    const killsPerSec = Math.min(3.5, (dps * 0.5) / avgEnemyHp);
    const estimatedKills = Math.max(1, Math.floor(killsPerSec * cappedSec));
    const creditsEarned = Math.max(1, Math.round(estimatedKills * avgReward * chip.creditMult));

    const dropMult =
      getSectorDropMultiplier(this.state.highestSectorCleared) *
      getResearchDropBonus(this.state.research) *
      this.getAchMults().dropMult *
      chip.dropMult;
    const alloy = Math.floor(estimatedKills * 0.045 * dropMult);
    const quantum = Math.floor(estimatedKills * 0.011 * dropMult);
    const plasma = Math.floor(estimatedKills * 0.004 * dropMult);
    const chrono = this.state.wave >= 6 ? Math.floor(estimatedKills * 0.0022 * dropMult) : 0;
    const starcore = this.state.wave >= 10 ? Math.floor(estimatedKills * 0.0005 * dropMult) : 0;
    const earned: MaterialInventory = { alloy, quantum, plasma, chrono, starcore };
    const ticketsEarned = Math.min(8, Math.floor(cappedSec / 3600));

    this.state.credits += creditsEarned;
    for (const mid of MATERIAL_IDS) {
      this.state.materials[mid] += earned[mid];
      this.state.codex.materialsFound[mid] += earned[mid];
    }
    if (ticketsEarned > 0) {
      this.state.gacha.coreTickets += ticketsEarned;
    }
    saveGameState(this.state);

    this.pendingOfflineReport = {
      elapsedSec,
      cappedSec,
      estimatedKills,
      creditsEarned,
      materialsEarned: earned,
      ticketsEarned
    };
  }

  public hasPendingOfflineReward(): boolean {
    return this.pendingOfflineReport !== null;
  }

  public consumePendingOfflineReward(): void {
    if (!this.pendingOfflineReport) return;
    const report = this.pendingOfflineReport;
    this.pendingOfflineReport = null;
    this.onOfflineReward?.(report);
  }

  public playLaunchWarp(): void {
    this.sound.playLaunchWarp();
  }

  public setTitleBgmPreview(active: boolean): void {
    const sector = getSectorFromWave(this.state.wave);
    this.sound.setBgmState(active ? 'chill' : 'normal', sector);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      try {
        const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
        this.lastTime = now;
        this.update(dt);
        this.draw();

        this.uiTick += dt;
        this.saveTick += dt;
        if (this.uiTick >= 0.1) {
          this.emitHud();
          this.uiTick = 0;
        }
        if (this.saveTick >= 5 || (this.saveDirty && this.saveTick >= 1.2)) {
          saveGameState(this.state);
          this.saveTick = 0;
          this.saveDirty = false;
        }
      } catch (err) {
        console.error('[ORBITAL INVADERS] Frame error recovered:', err);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  public getStateSnapshot(): GameState {
    saveGameState(this.state);
    return this.state;
  }

  public setCommanderName(rawName: string): void {
    this.state.commanderName = sanitizeCommanderName(rawName);
    saveGameState(this.state);
    this.emitHud();
  }

  public setFlagshipHull(hull: FlagshipHullId): void {
    const def = FLAGSHIP_HULL_DEFS.find((h) => h.id === hull);
    if (!def || !def.isUnlocked(this.state)) return;
    this.state.flagshipHull = hull;
    this.sound.playTone(620, 0.08, 'triangle', 0.06);
    saveGameState(this.state);
    this.emitHud();
  }

  public setFlagshipPalette(palette: FlagshipPaletteId): void {
    const def = FLAGSHIP_PALETTE_DEFS.find((p) => p.id === palette);
    if (!def || !def.isUnlocked(this.state)) return;
    this.state.flagshipPalette = palette;
    this.sound.playTone(720, 0.08, 'triangle', 0.06);
    saveGameState(this.state);
    this.emitHud();
  }

  public handleCanvasPointerMove(clientX: number, clientY: number, isTouch = false): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((clientX - rect.left) / rect.width) * this.width;
    const y = ((clientY - rect.top) / rect.height) * this.height;
    this.pointerX = x;
    this.pointerY = y;
    this.pointerOnCanvas = true;
    const s = this.getUnitScale();
    const grabRadius = (isTouch ? 76 : 56) * s * this.getChipMults().grabRadiusMult;

    if (isTouch && this.touchHoldActive) {
      if (Math.hypot(x - this.touchHoldX, y - this.touchHoldY) > 18 * s) {
        this.touchHoldDragged = true;
        this.touchHoldActive = false;
      }
    }

    for (const drop of this.drops) {
      if (!drop.magnetized && Math.hypot(drop.x - x, drop.y - y) < grabRadius) {
        drop.magnetized = true;
      }
    }
  }

  public handleCanvasPointerLeave(): void {
    this.pointerOnCanvas = false;
    this.touchHoldActive = false;
  }

  public handleCanvasTouchStart(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((clientX - rect.left) / rect.width) * this.width;
    const y = ((clientY - rect.top) / rect.height) * this.height;
    this.pointerX = x;
    this.pointerY = y;
    this.pointerOnCanvas = true;
    this.touchHoldActive = true;
    this.touchHoldX = x;
    this.touchHoldY = y;
    this.touchHoldTimer = 0;
    this.touchHoldFiredSnipe = false;
    this.touchHoldDragged = false;

    const grabRadius = 96 * this.getUnitScale() * this.getChipMults().grabRadiusMult;
    for (const drop of this.drops) {
      if (Math.hypot(drop.x - x, drop.y - y) < grabRadius) {
        drop.magnetized = true;
      }
    }
  }

  public handleCanvasTouchEnd(): void {
    const shouldFireTap = !this.touchHoldFiredSnipe && !this.touchHoldDragged;
    const tx = this.touchHoldX;
    const ty = this.touchHoldY;
    this.touchHoldActive = false;
    this.pointerOnCanvas = false;

    if (shouldFireTap && this.transitionKind === null && this.manualFireCooldown <= 0) {
      this.clickRings.push({ x: tx, y: ty, life: 0.38, maxLife: 0.38, color: '#facc15' });
      this.spawnParticles(tx, ty, '#fde047', 8);
      this.firePlayerVolley({ x: tx, y: ty });
      this.manualFireCooldown = this.manualFireCooldownMax;
    }
  }

  public handleCanvasClick(clientX: number, clientY: number, button = 0): void {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * this.width;
    const y = ((clientY - rect.top) / rect.height) * this.height;
    this.pointerX = x;
    this.pointerY = y;
    this.pointerOnCanvas = true;

    const grabRadius = 72 * this.getUnitScale() * this.getChipMults().grabRadiusMult;
    for (const drop of this.drops) {
      if (Math.hypot(drop.x - x, drop.y - y) < grabRadius) {
        drop.magnetized = true;
      }
    }

    if (this.transitionKind === null) {
      if (button === 2) {
        if (this.snipeCooldown <= 0) {
          this.clickRings.push({ x, y, life: 0.42, maxLife: 0.42, color: '#22d3ee' });
          this.spawnParticles(x, y, '#67e8f9', 8);
          this.fireInstantSnipe({ x, y });
          this.snipeCooldown = this.snipeCooldownMax;
        }
      } else if (this.manualFireCooldown <= 0) {
        this.clickRings.push({ x, y, life: 0.38, maxLife: 0.38, color: '#facc15' });
        this.spawnParticles(x, y, '#fde047', 8);
        this.firePlayerVolley({ x, y });
        this.manualFireCooldown = this.manualFireCooldownMax;
      }
    }
  }

  private fireInstantSnipe(targetPt: Point, isTouch = false): void {
    const s = this.getUnitScale();
    const touchPad = isTouch ? 1.35 : 1;
    const originX = this.turretX;
    const originY = this.height - 40;
    const chip = this.getChipMults();
    const baseDmg =
      getBulletDamage(
        this.state.upgrades.damage,
        this.state.totalDarkMatter,
        this.state.highestSectorCleared,
        this.state.cannonTier
      ) *
      this.getOverclockMult() *
      this.getAchMults().powerMult *
      chip.flagshipPowerMult;
    const critChance = Math.min(0.95, getCritChance(this.state.research) + chip.critChanceAdd);
    const isCrit = critChance > 0 && Math.random() < critChance;
    const rightMult = getManualRightStats(this.state.upgrades.manualCannon ?? 0).dmgMult;
    const dmg = baseDmg * rightMult * (isCrit ? 2.5 + chip.critMultAdd : 1);

    let impactX = targetPt.x;
    let impactY = targetPt.y;
    let hit = false;

    // 1) Check enemy bullets near cursor first (precision point-defense snipe!)
    let bestBulletIdx = -1;
    let bestBulletDist = 28 * s * touchPad;
    for (let i = 0; i < this.enemyBullets.length; i++) {
      const eb = this.enemyBullets[i];
      const d = Math.hypot(eb.x - targetPt.x, eb.y - targetPt.y) - eb.r;
      if (d < bestBulletDist) {
        bestBulletDist = d;
        bestBulletIdx = i;
      }
    }
    if (bestBulletIdx !== -1) {
      const eb = this.enemyBullets[bestBulletIdx];
      impactX = eb.x;
      impactY = eb.y;
      hit = true;
      this.damageEnemyBullet(bestBulletIdx, dmg * 1.35, '#fde047', '即撃墜!');
    }

    // 1.5) Check supply meteor near cursor
    if (!hit && this.meteors.length > 0) {
      for (let mi = this.meteors.length - 1; mi >= 0; mi--) {
        const m = this.meteors[mi];
        if (Math.hypot(targetPt.x - m.x, targetPt.y - m.y) <= m.r + 18 * s * touchPad) {
          impactX = m.x;
          impactY = m.y;
          hit = true;
          this.spawnParticles(impactX, impactY, '#fbbf24', isCrit ? 16 : 11);
          this.damageMeteor(mi, dmg);
          break;
        }
      }
    }

    // 2) Otherwise check enemy hit near cursor (generous hit margin for crisp feel)
    if (!hit) {
      let bestEnemyIdx = -1;
      let bestEnemyDist = Infinity;
      const pad = 14 * s * touchPad;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (
          Math.abs(targetPt.x - e.x) <= e.w * 0.55 + pad &&
          Math.abs(targetPt.y - e.y) <= e.h * 0.55 + pad
        ) {
          const d = Math.hypot(targetPt.x - e.x, targetPt.y - e.y);
          if (d < bestEnemyDist) {
            bestEnemyDist = d;
            bestEnemyIdx = i;
          }
        }
      }
      if (bestEnemyIdx !== -1) {
        const enemy = this.enemies[bestEnemyIdx];
        impactX = enemy.x;
        impactY = enemy.y;
        hit = true;
        this.spawnParticles(impactX, impactY, isCrit ? '#fef08a' : '#38bdf8', isCrit ? 16 : 11);
        this.triggerOnHitModule(impactX, impactY, dmg, enemy);
        if (this.damageEnemy(enemy, dmg, isCrit)) {
          this.handleEnemyKilled(bestEnemyIdx);
        }
      }
    }

    if (!hit) {
      this.spawnParticles(impactX, impactY, '#7dd3fc', 6);
    }

    // Draw prominent multi-layered instant railgun snipe beam + impact ring
    this.interceptBeams.push({
      x1: originX,
      y1: originY,
      x2: impactX,
      y2: impactY,
      color: isCrit ? 'rgba(250, 204, 21, 0.55)' : 'rgba(34, 211, 238, 0.52)',
      life: 0.24,
      maxLife: 0.24,
      width: 11 * Math.min(1.25, s)
    });
    this.interceptBeams.push({
      x1: originX,
      y1: originY,
      x2: impactX,
      y2: impactY,
      color: isCrit ? '#fde047' : '#22d3ee',
      life: 0.2,
      maxLife: 0.2,
      width: 4.8 * Math.min(1.25, s)
    });
    this.interceptBeams.push({
      x1: originX,
      y1: originY,
      x2: impactX,
      y2: impactY,
      color: '#ffffff',
      life: 0.13,
      maxLife: 0.13,
      width: 2.2 * Math.min(1.25, s)
    });
    if (this.shockwaves.length < 18) {
      this.shockwaves.push({
        x: impactX,
        y: impactY,
        r: 4 * s,
        maxR: (hit ? 30 : 20) * s,
        color: isCrit ? '#fde047' : '#22d3ee',
        life: 0.22,
        maxLife: 0.22
      });
    }

    this.addShake(isCrit ? 4.5 : 2.5, 0.1);
    this.sound.playSnipeShot(isCrit);
  }

  public triggerOrbitalBeam(): void {
    if (this.beamCooldown > 0 || this.enemies.length === 0 || this.transitionKind !== null) return;
    const chip = this.getChipMults();
    const target = this.getTargetEnemy(this.turretX);
    this.beamX = target ? target.x : this.width / 2;
    this.beamActive = 0.65;
    this.beamCooldown = Math.max(3, getBeamCooldownSeconds(this.state.research) * chip.beamCooldownMult);
    this.addShake(8, 0.32);

    const beamDmg =
      getBulletDamage(
        this.state.upgrades.damage,
        this.state.totalDarkMatter,
        this.state.highestSectorCleared,
        this.state.cannonTier
      ) *
      11 *
      this.getOverclockMult() *
      this.getAchMults().powerMult *
      chip.flagshipPowerMult *
      chip.beamDamageMult;
    const halfWidth = 44 * this.getUnitScale();

    let vaporized = 0;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      if (Math.abs(this.enemyBullets[i].x - this.beamX) < halfWidth * 1.45) {
        this.spawnParticles(this.enemyBullets[i].x, this.enemyBullets[i].y, '#7dd3fc', 6);
        this.enemyBullets.splice(i, 1);
        vaporized += 1;
      }
    }
    if (vaporized > 0) {
      this.state.achievementStats.maxBeamVaporized = Math.max(
        this.state.achievementStats.maxBeamVaporized,
        vaporized
      );
      this.pushFloatText({
        x: this.beamX,
        y: this.height * 0.56,
        text: `敵弾蒸発 ×${vaporized}!`,
        color: '#7dd3fc',
        life: 0.95
      });
    }

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      if (Math.abs(this.meteors[i].x - this.beamX) < this.meteors[i].r + halfWidth) {
        this.damageMeteor(i, beamDmg);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (Math.abs(this.enemies[i].x - this.beamX) < this.enemies[i].w * 0.9 + halfWidth) {
        if (this.damageEnemy(this.enemies[i], beamDmg)) {
          this.handleEnemyKilled(i);
        }
      }
    }
    this.sound.playOrbitalBeam();
    this.tutUsedBeam = true;
    this.evaluateTutorial();
    this.emitHud();
  }

  private spendMaterials(cost: MaterialInventory): void {
    for (const mid of MATERIAL_IDS) {
      this.state.materials[mid] -= cost[mid];
    }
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
    const plan = calculateBulkUpgrade(def, currentLv, this.state, mode);
    if (!plan.canBuy || plan.count <= 0) return;

    this.state.credits -= plan.creditCost;
    if (plan.materialCost) {
      this.spendMaterials(plan.materialCost);
    }

    const cleared = this.state.highestSectorCleared;
    if (id === 'drones') {
      this.state.droneTiers[0] = (this.state.droneTiers[0] ?? 0) + plan.count;
      this.state.upgrades.drones = this.state.droneTiers[0];
      this.state.codex.maxDroneTier = Math.max(this.state.codex.maxDroneTier, 1);
      this.rebuildDroneUnits();
    } else if (id === 'shieldLayers') {
      this.state.shieldTiers[0] = (this.state.shieldTiers[0] ?? 0) + plan.count;
      this.state.upgrades.shieldLayers = this.state.shieldTiers[0];
      this.rebuildDefenseLayers(false);
      this.pushFloatText({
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
        const tdm = this.state.totalDarkMatter;
        const mult = this.getAchMults().defenseMult * this.getChipMults().defenseHpMult;
        for (const layer of this.layers) {
          const oldMax = Math.round(getShieldMaxHp(prevShieldLv, layer.tier, cleared, tdm) * mult);
          const newMax = Math.round(getShieldMaxHp(this.state.upgrades.shield, layer.tier, cleared, tdm) * mult);
          layer.maxHp = newMax;
          if (layer.hp > 0) {
            layer.hp = Math.min(newMax, layer.hp + (newMax - oldMax));
          }
        }
      } else if (id === 'droneArmor') {
        const tdm = this.state.totalDarkMatter;
        const mult = this.getAchMults().defenseMult * this.getChipMults().droneHpMult;
        for (const drone of this.drones) {
          const oldMax = Math.round(getDroneMaxHp(prevArmorLv, drone.tier, cleared, tdm) * mult);
          const newMax = Math.round(getDroneMaxHp(this.state.upgrades.droneArmor, drone.tier, cleared, tdm) * mult);
          drone.maxHp = newMax;
          if (drone.respawnTimer <= 0) {
            drone.hp = Math.min(newMax, drone.hp + (newMax - oldMax));
          }
        }
      }
    }

    this.sound.playUpgrade();
    saveGameState(this.state);
    this.evaluateTutorial();
    this.emitHud();
  }

  public purchaseResearch(id: ResearchId): void {
    const def = RESEARCH_DEFS.find((r) => r.id === id);
    if (!def) return;
    const lv = this.state.research[id] ?? 0;
    if (lv >= def.max) return;
    const cost = getResearchCost(def, lv);
    if (this.state.darkMatter < cost) return;

    this.state.darkMatter -= cost;
    this.state.research[id] = lv + 1;

    if (id === 'autoMagnet') {
      for (const d of this.drops) d.magnetized = true;
    } else if (id === 'startTier') {
      this.applyStartTierFloor(getStartTier(this.state.research));
    }

    this.addShake(5, 0.22);
    this.sound.playMerge();
    this.pushFloatText({
      x: this.width / 2,
      y: this.height * 0.42,
      text: `DM研究完了: ${def.name} Lv.${lv + 1}!`,
      color: '#c084fc',
      life: 1.5
    });
    saveGameState(this.state);
    this.emitHud();
  }

  public toggleAutoBeam(): void {
    this.state.autoBeamEnabled = !this.state.autoBeamEnabled;
    saveGameState(this.state);
    this.emitHud();
  }

  public equipModule(id: ModuleId): void {
    if ((this.state.modules[id] ?? 0) <= 0) return;
    this.state.equippedModule = id;
    this.moduleCooldown = 0.6;
    const def = MODULE_DEFS.find((m) => m.id === id);
    if (def) {
      this.pushFloatText({
        x: this.turretX,
        y: this.height - 54,
        text: `兵装切替: ${def.name}`,
        color: def.color,
        life: 1.2
      });
    }
    this.sound.playTone(720, 0.08, 'sine', 0.05);
    saveGameState(this.state);
    this.emitHud();
  }

  public upgradeModule(id: ModuleId): void {
    const def = MODULE_DEFS.find((m) => m.id === id);
    if (!def) return;
    const lv = this.state.modules[id] ?? 0;
    if (lv >= def.max) return;
    const creditCost = getModuleCreditCost(def, lv);
    const matCost = getModuleMaterialCost(id, lv);
    if (this.state.credits < creditCost || !hasEnoughMaterials(this.state.materials, matCost)) return;

    this.state.credits -= creditCost;
    this.spendMaterials(matCost);
    this.state.modules[id] = lv + 1;
    // Automatically equip when newly unlocked!
    if (lv === 0) {
      this.state.equippedModule = id;
      this.moduleCooldown = 0.5;
    }

    this.addShake(5, 0.2);
    this.sound.playMerge();
    this.pushFloatText({
      x: this.width / 2,
      y: this.height - 84,
      text: lv === 0 ? `兵装解放＆装備: ${def.name}!` : `${def.name} Lv.${lv + 1}!`,
      color: def.color,
      life: 1.4
    });
    saveGameState(this.state);
    this.emitHud();
  }

  private applyStartTierFloor(targetTier: number): void {
    if (targetTier <= 1) return;
    if (this.state.cannonTier < targetTier) {
      this.state.cannonTier = targetTier;
      this.state.codex.maxCannonTier = Math.max(this.state.codex.maxCannonTier, targetTier);
    }
    if (getHighestOwnedTier(this.state.droneTiers) < targetTier) {
      while (this.state.droneTiers.length < targetTier) this.state.droneTiers.push(0);
      this.state.droneTiers[targetTier - 1] = Math.max(1, this.state.droneTiers[targetTier - 1] ?? 0);
      this.state.codex.maxDroneTier = Math.max(this.state.codex.maxDroneTier, targetTier);
      this.rebuildDroneUnits();
    }
    if (getHighestOwnedTier(this.state.shieldTiers) < targetTier) {
      while (this.state.shieldTiers.length < targetTier) this.state.shieldTiers.push(0);
      this.state.shieldTiers[targetTier - 1] = Math.max(1, this.state.shieldTiers[targetTier - 1] ?? 0);
      this.state.codex.maxShieldTier = Math.max(this.state.codex.maxShieldTier, targetTier);
      this.rebuildDefenseLayers(true);
    }
  }

  public mergeCannon(): void {
    if (this.state.upgrades.multishot < CANNON_MULTISHOT_CAP) return;
    const fromTier = this.state.cannonTier;
    const requiredWave = getCannonMergeRequiredWave(fromTier);
    if (this.state.wave < requiredWave) return;
    const discount = getMergeDiscountMultiplier(this.state.research);
    const creditCost = getCannonMergeCreditCost(fromTier, discount);
    const matCost = getCannonMergeMaterialCost(fromTier, discount);
    if (this.state.credits < creditCost || !hasEnoughMaterials(this.state.materials, matCost)) return;

    this.state.credits -= creditCost;
    this.spendMaterials(matCost);

    this.state.cannonTier = fromTier + 1;
    this.state.upgrades.multishot = 0;
    this.state.codex.maxCannonTier = Math.max(this.state.codex.maxCannonTier, this.state.cannonTier);

    this.addShake(7, 0.28);
    this.spawnParticles(this.turretX, this.height - 28, getTierStyle(this.state.cannonTier).frame, 28);
    this.sound.playMerge();
    this.pushFloatText({
      x: this.width / 2,
      y: this.height - 68,
      text: `マルチレーザー Tier ${this.state.cannonTier} へ統合完了!`,
      color: getTierStyle(this.state.cannonTier).frame,
      life: 1.6
    });
    saveGameState(this.state);
    this.emitHud();
  }

  public mergeDrones(fromTier: number): void {
    const idx = fromTier - 1;
    const have = this.state.droneTiers[idx] ?? 0;
    if (have < DRONE_TIER_CAP) return;

    const discount = getMergeDiscountMultiplier(this.state.research);
    const creditCost = getDroneMergeCreditCost(fromTier, discount);
    const matCost = getDroneMergeMaterialCost(fromTier, discount);
    if (this.state.credits < creditCost || !hasEnoughMaterials(this.state.materials, matCost)) return;

    this.state.credits -= creditCost;
    this.spendMaterials(matCost);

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
    this.pushFloatText({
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

    const discount = getMergeDiscountMultiplier(this.state.research);
    const creditCost = getShieldMergeCreditCost(fromTier, discount);
    const matCost = getShieldMergeMaterialCost(fromTier, discount);
    if (this.state.credits < creditCost || !hasEnoughMaterials(this.state.materials, matCost)) return;

    this.state.credits -= creditCost;
    this.spendMaterials(matCost);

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
    this.pushFloatText({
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
    const rawPending = getPendingDarkMatter(Math.max(this.state.wave, this.state.frontierWave), this.state.research);
    const gain =
      rawPending > 0
        ? Math.max(1, Math.round(rawPending * this.getAchMults().dmMult * this.getChipMults().dmMult))
        : 0;
    if (gain <= 0) return;

    this.state.achievementStats.totalPrestiges += 1;
    this.state.darkMatter += gain;
    this.state.totalDarkMatter += gain;
    this.state.credits = getStartCredits(this.state.research);
    this.state.wave = 1;
    this.state.frontierWave = 1;
    this.state.waveHold = false;
    this.state.gacha.runTicketClearedWave = 0;
    const defaults = createDefaultState();
    this.state.upgrades = defaults.upgrades;
    this.state.materials = defaults.materials;

    const startTier = getStartTier(this.state.research);
    this.state.cannonTier = startTier;
    this.state.codex.maxCannonTier = Math.max(this.state.codex.maxCannonTier, startTier);

    if (startTier >= 2) {
      const dTiers = Array.from({ length: startTier }, () => 0);
      dTiers[startTier - 1] = 1;
      this.state.droneTiers = dTiers;
      this.state.upgrades.drones = 0;
      this.state.codex.maxDroneTier = Math.max(this.state.codex.maxDroneTier, startTier);

      const sTiers = Array.from({ length: startTier }, () => 0);
      sTiers[startTier - 1] = 1;
      this.state.shieldTiers = sTiers;
      this.state.upgrades.shieldLayers = 0;
      this.state.codex.maxShieldTier = Math.max(this.state.codex.maxShieldTier, startTier);
    } else {
      this.state.droneTiers = defaults.droneTiers;
      this.state.shieldTiers = defaults.shieldTiers;
    }
    this.rebuildDefenseLayers(true);
    this.rebuildDroneUnits();
    this.bullets = [];
    this.enemyBullets = [];
    this.meteors = [];
    this.meteorSpawnRemaining = 0;
    this.resonanceZone = null;
    this.pendingOfflineReport = null;
    this.shieldRegenJamTimer = 0;
    this.commandOrderCooldown = 3.5;
    this.releaseHackedDrones();
    this.drops = [];
    this.interceptBeams = [];
    this.homingMissiles = [];
    this.lightningArcs = [];
    this.shockwaves = [];
    this.pendingBossWave = null;
    this.transitionKind = null;
    this.transitionTimer = 0;
    this.overclockTimer = 0;
    this.overlayKind = null;
    this.overlayTimer = 0;
    this.beamCooldown = 0;
    this.beamActive = 0;
    this.moduleCooldown = 0;
    this.manualFireCooldown = 0;
    this.snipeCooldown = 0;
    this.lastFormation = null;
    this.startWave(1);
    this.sound.playPrestige();
    saveGameState(this.state);
    this.emitHud();
  }

  public toggleWaveHold(): void {
    if (this.transitionKind !== null) return;
    this.state.waveHold = !this.state.waveHold;
    if (this.state.waveHold) {
      this.state.frontierWave = Math.max(this.state.frontierWave, this.state.wave);
      this.pushFloatText({
        x: this.width / 2,
        y: this.height - 86,
        text: `W${this.state.wave} で防衛周回モードON`,
        color: '#fdba74',
        life: 1.25
      });
    } else {
      this.pushFloatText({
        x: this.width / 2,
        y: this.height - 86,
        text: '自動進撃モードON',
        color: '#38bdf8',
        life: 1.15
      });
    }
    this.sound.playTone(this.state.waveHold ? 420 : 580, 0.1, 'triangle', 0.05);
    this.tutUsedAutoOrBulk = true;
    this.evaluateTutorial();
    saveGameState(this.state);
    this.emitHud();
  }

  public advanceToFrontier(): void {
    if (this.transitionKind !== null) return;
    this.state.waveHold = false;
    const targetWave = Math.max(this.state.wave, this.state.frontierWave);

    if (targetWave > this.state.wave) {
      this.enemies = [];
      this.enemyBullets = [];
      this.ufoPendingTimer = -1;
      this.pendingBossWave = null;
      for (const d of this.drops) d.magnetized = true;

      this.transitionKind = 'advance';
      this.transitionDuration = WAVE_ADVANCE_SECONDS;
      this.transitionTimer = WAVE_ADVANCE_SECONDS;
      this.transitionNextWave = targetWave;
      this.transitionFxTick = 0;

      this.sound.playAdvanceThrust();
      this.screenFlashColor = 'rgba(56, 189, 248, 0.24)';
      this.screenFlashTimer = 0.4;

      const sec = getSectorFromWave(targetWave);
      const lw = getLocalWave(targetWave);
      const nextBossTier = getBossTierForWave(targetWave);
      const tag =
        nextBossTier === 'grand'
          ? '大ボス決戦宙域へ再突入!'
          : nextBossTier === 'mid'
            ? '中ボス宙域へ再突入!'
            : nextBossTier === 'mini'
              ? '小ボス宙域へ再突入!'
              : `最前線 S${sec}-W${lw} へ突入!`;

      this.showOverlay('clear', 'FRONTIER RE-ENGAGE!', `艦隊全速前進 → ${tag}`, WAVE_ADVANCE_SECONDS);
    } else {
      this.sound.playTone(620, 0.14, 'triangle', 0.06);
      this.pushFloatText({
        x: this.width / 2,
        y: this.height - 86,
        text: '最前線への自動進撃を再開!',
        color: '#38bdf8',
        life: 1.3
      });
    }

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

  public cycleBgm(): void {
    if (!this.state.bgm) {
      this.state.bgm = true;
      this.state.bgmVolume = 0.35;
    } else if (this.state.bgmVolume < 0.5) {
      this.state.bgmVolume = 0.65;
    } else if (this.state.bgmVolume < 0.85) {
      this.state.bgmVolume = 1.0;
    } else {
      this.state.bgm = false;
      this.state.bgmVolume = 0.65;
    }
    this.sound.setBgmConfig(this.state.bgm, this.state.bgmVolume);
    saveGameState(this.state);
    this.emitHud();
  }

  public unlockAudio(): void {
    this.sound.unlockAudio();
  }

  public reset(): void {
    const keepSfx = this.state.sfx;
    const keepBgm = this.state.bgm;
    const keepBgmVol = this.state.bgmVolume;
    this.state = createDefaultState();
    this.state.sfx = keepSfx;
    this.state.bgm = keepBgm;
    this.state.bgmVolume = keepBgmVol;
    this.sound.enabled = this.state.sfx;
    this.sound.setBgmConfig(this.state.bgm, this.state.bgmVolume);
    this.rebuildDefenseLayers(true);
    this.rebuildDroneUnits();
    this.bullets = [];
    this.enemyBullets = [];
    this.meteors = [];
    this.meteorSpawnRemaining = 0;
    this.resonanceZone = null;
    this.pendingOfflineReport = null;
    this.shieldRegenJamTimer = 0;
    this.commandOrderCooldown = 3.5;
    this.releaseHackedDrones();
    this.drops = [];
    this.interceptBeams = [];
    this.homingMissiles = [];
    this.lightningArcs = [];
    this.shockwaves = [];
    this.particles = [];
    this.clickRings = [];
    this.floatTexts = [];
    this.pendingBossWave = null;
    this.transitionKind = null;
    this.transitionTimer = 0;
    this.overclockTimer = 0;
    this.overlayKind = null;
    this.overlayTimer = 0;
    this.beamCooldown = 0;
    this.beamActive = 0;
    this.moduleCooldown = 0;
    this.manualFireCooldown = 0;
    this.snipeCooldown = 0;
    this.lastFormation = null;
    this.startWave(1);
    saveGameState(this.state);
    this.emitHud();
  }

  private getCannonMergeOptions(): MergeOption[] {
    if (this.state.upgrades.multishot < CANNON_MULTISHOT_CAP) return [];
    const fromTier = this.state.cannonTier;
    const requiredWave = getCannonMergeRequiredWave(fromTier);
    const discount = getMergeDiscountMultiplier(this.state.research);
    const creditCost = getCannonMergeCreditCost(fromTier, discount);
    const materialCost = getCannonMergeMaterialCost(fromTier, discount);
    const waveOk = this.state.wave >= requiredWave;
    return [
      {
        kind: 'cannon',
        fromTier,
        toTier: fromTier + 1,
        haveCount: 1 + this.state.upgrades.multishot,
        needCount: 1 + CANNON_MULTISHOT_CAP,
        creditCost,
        materialCost,
        requiredWave,
        currentWave: this.state.wave,
        canMerge:
          waveOk && this.state.credits >= creditCost && hasEnoughMaterials(this.state.materials, materialCost)
      }
    ];
  }

  private getDroneMergeOptions(): MergeOption[] {
    const options: MergeOption[] = [];
    const discount = getMergeDiscountMultiplier(this.state.research);
    for (let i = 0; i < this.state.droneTiers.length; i++) {
      const count = this.state.droneTiers[i] ?? 0;
      if (count >= DRONE_TIER_CAP) {
        const fromTier = i + 1;
        const creditCost = getDroneMergeCreditCost(fromTier, discount);
        const materialCost = getDroneMergeMaterialCost(fromTier, discount);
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
    const discount = getMergeDiscountMultiplier(this.state.research);
    for (let i = 0; i < this.state.shieldTiers.length; i++) {
      const count = this.state.shieldTiers[i] ?? 0;
      if (count >= SHIELD_TIER_CAP) {
        const fromTier = i + 1;
        const creditCost = getShieldMergeCreditCost(fromTier, discount);
        const materialCost = getShieldMergeMaterialCost(fromTier, discount);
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

    const cleared = this.state.highestSectorCleared;
    const tdm = this.state.totalDarkMatter;
    const defMult = this.getAchMults().defenseMult * this.getChipMults().droneHpMult;
    const next: DroneUnit[] = [];
    for (let i = this.state.droneTiers.length - 1; i >= 0; i--) {
      const tier = i + 1;
      const count = this.state.droneTiers[i] ?? 0;
      const maxHp = Math.round(getDroneMaxHp(this.state.upgrades.droneArmor, tier, cleared, tdm) * defMult);
      const existing = prevByTier.get(tier) ?? [];
      for (let k = 0; k < count; k++) {
        const reused = existing[k];
        if (reused) {
          reused.maxHp = maxHp;
          reused.hp = Math.min(maxHp, reused.hp);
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

    const cleared = this.state.highestSectorCleared;
    const tdm = this.state.totalDarkMatter;
    const defMult = this.getAchMults().defenseMult * this.getChipMults().defenseHpMult;
    const next: DefenseLayer[] = [];
    for (let i = this.state.shieldTiers.length - 1; i >= 0; i--) {
      const tier = i + 1;
      const count = this.state.shieldTiers[i] ?? 0;
      const maxHp = Math.round(getShieldMaxHp(this.state.upgrades.shield, tier, cleared, tdm) * defMult);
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
      const maxHp = Math.round(getShieldMaxHp(this.state.upgrades.shield, 1, cleared, tdm) * defMult);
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
    return Math.max(0.62, Math.min(1.65, Math.min(this.width / 640, this.height / 440)));
  }

  private initStars(): void {
    const count = Math.max(76, Math.floor((this.width * this.height) / 6400));
    this.stars = Array.from({ length: count }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      r: Math.random() * 1.9 + 0.6,
      sp: Math.random() * 24 + 12,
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

  private showOverlay(
    kind: 'clear' | 'breach' | 'boss' | 'warp',
    title: string,
    subtitle: string,
    duration: number
  ): void {
    this.overlayKind = kind;
    this.overlayTitle = title;
    this.overlaySubtitle = subtitle;
    this.overlayTimer = duration;
    this.overlayDuration = duration;
  }

  private startWave(waveNum: number): void {
    const bossTier = getBossTierForWave(waveNum);
    const sector = getSectorFromWave(waveNum);
    const localWave = getLocalWave(waveNum);

    if (bossTier !== null) {
      this.enemies = [];
      this.enemyBullets = [];
      this.ufoPendingTimer = -1;
      this.waveDefeatedCount = 0;
      this.totalWaveEnemies = bossTier === 'grand' ? 7 : 5;
      this.pendingBossWave = waveNum;

      if (bossTier === 'grand') {
        const mk = sector >= 2 ? ` MK-${sector}` : '';
        this.waveBanner = `SECTOR ${sector} GRAND BOSS — ${ENEMY_META.grandBoss.name}${mk}`;
        this.currentFormationName = 'セクター旗艦決戦';
        this.showOverlay(
          'boss',
          'WARNING: SECTOR RULER DETECTED',
          `SECTOR ${sector} W100 — ${ENEMY_META.grandBoss.name}${mk} 降臨`,
          2.0
        );
        this.screenFlashColor = 'rgba(244, 63, 94, 0.44)';
        this.screenFlashTimer = 0.7;
        this.addShake(9, 0.55);
      } else if (bossTier === 'mid') {
        this.waveBanner = `MID-BOSS W${localWave} — ${ENEMY_META.midBoss.name}`;
        this.currentFormationName = '中ボス要塞艦隊';
        this.showOverlay(
          'boss',
          'WARNING: MID-BOSS APPROACHING',
          `SECTOR ${sector} W50 — ${ENEMY_META.midBoss.name} 出現`,
          1.75
        );
        this.screenFlashColor = 'rgba(245, 158, 11, 0.36)';
        this.screenFlashTimer = 0.6;
        this.addShake(7, 0.45);
      } else {
        const miniType = getMiniBossTypeForWave(waveNum);
        this.waveBanner = `SUB-BOSS W${localWave} — ${ENEMY_META[miniType].name}`;
        this.currentFormationName = '小ボス艦隊';
        this.showOverlay(
          'boss',
          'WARNING: SUB-BOSS DETECTED',
          `S${sector}-W${localWave} — ${ENEMY_META[miniType].name} 接近中`,
          1.5
        );
        this.screenFlashColor = 'rgba(244, 63, 94, 0.30)';
        this.screenFlashTimer = 0.5;
        this.addShake(6, 0.38);
      }
      this.sound.playBossWarning();
      return;
    }

    this.pendingBossWave = null;
    this.spawnWave(waveNum);
  }

  private spawnWave(waveNum: number): void {
    this.enemyBullets = [];
    this.fleetDir = 1;
    const s = this.getUnitScale();
    const res = buildWaveSpawn(waveNum, this.width, this.height, s, this.lastFormation);
    this.enemies = res.enemies;
    this.lastFormation = res.formationId;
    this.currentFormationName = res.formationName;
    this.waveBanner = res.bannerText;
    this.totalWaveEnemies = this.enemies.filter((e) => !e.isBonus).length;
    this.waveDefeatedCount = 0;
    this.ufoPendingTimer = res.shouldSpawnUfo ? 2.4 + Math.random() * 2.8 : -1;
    this.commandOrderCooldown = 3.2 + Math.random() * 1.4;

    if (res.anomalyKind) {
      const label =
        res.anomalyKind === 'giant'
          ? '⚠ 巨大暴走個体 [GIANT ERR] 出現!!'
          : res.anomalyKind === 'warp'
            ? '⚠ ワープ異常個体 [WARP ERR] 出現!!'
            : '⚠ 分裂バグ個体 [CLONE ERR] 出現!!';
      this.sound.playGlitchWarning();
      this.screenFlashColor = 'rgba(232, 121, 249, 0.28)';
      this.screenFlashTimer = 0.42;
      this.addShake(5, 0.22);
      this.pushFloatText({
        x: this.width / 2,
        y: this.height * 0.36,
        text: label,
        color: '#f0abfc',
        life: 1.9
      });
    }
  }

  private spawnDrop(x: number, y: number, material: MaterialId, amount = 1): void {
    const qty = Math.max(1, Math.round(amount));
    this.drops.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 46,
      vy: -(45 + Math.random() * 25),
      material,
      amount: qty,
      bobPhase: Math.random() * Math.PI * 2,
      magnetized: false
    });
  }

  private maybeDropMaterials(enemy: Enemy): void {
    const dropMult =
      getSectorDropMultiplier(this.state.highestSectorCleared) *
      getResearchDropBonus(this.state.research) *
      this.getAchMults().dropMult *
      this.getChipMults().dropMult;
    const tb = Math.max(1, Math.floor(this.state.wave / 10));

    if (enemy.bossTier === 'grand') {
      this.spawnDrop(enemy.x - 56, enemy.y, 'alloy', 6 * (tb + 1) * dropMult);
      this.spawnDrop(enemy.x - 28, enemy.y - 10, 'quantum', 5 * tb * dropMult);
      this.spawnDrop(enemy.x, enemy.y - 16, 'plasma', 5 * tb * dropMult);
      this.spawnDrop(enemy.x + 28, enemy.y - 10, 'chrono', 4 * tb * dropMult);
      this.spawnDrop(enemy.x + 56, enemy.y, 'starcore', Math.max(3, 2 * tb) * dropMult);
      return;
    }
    if (enemy.bossTier === 'mid') {
      this.spawnDrop(enemy.x - 48, enemy.y, 'alloy', 3 * (tb + 1) * dropMult);
      this.spawnDrop(enemy.x - 24, enemy.y - 8, 'quantum', 3 * tb * dropMult);
      this.spawnDrop(enemy.x, enemy.y - 14, 'plasma', 3 * tb * dropMult);
      this.spawnDrop(enemy.x + 24, enemy.y - 8, 'chrono', 2 * tb * dropMult);
      this.spawnDrop(enemy.x + 48, enemy.y, 'starcore', Math.max(2, tb) * dropMult);
      return;
    }
    if (enemy.bossTier === 'mini') {
      this.spawnDrop(enemy.x - 40, enemy.y, 'alloy', (tb * 3 + 4) * dropMult);
      this.spawnDrop(enemy.x - 20, enemy.y - 8, 'quantum', (tb + 1) * dropMult);
      this.spawnDrop(enemy.x, enemy.y - 12, 'plasma', tb * dropMult);
      this.spawnDrop(enemy.x + 20, enemy.y - 8, 'chrono', tb * dropMult);
      this.spawnDrop(enemy.x + 40, enemy.y, 'starcore', Math.max(1, Math.floor((tb + 1) / 2)) * dropMult);
      return;
    }

    if (enemy.anomalyKind) {
      if (enemy.anomalyKind === 'giant') {
        this.spawnDrop(enemy.x - 36, enemy.y, 'alloy', (2 + tb) * dropMult);
        this.spawnDrop(enemy.x - 18, enemy.y - 8, 'quantum', (1 + tb) * dropMult);
        this.spawnDrop(enemy.x, enemy.y - 12, 'plasma', (1 + Math.floor(tb / 2)) * dropMult);
        this.spawnDrop(enemy.x + 18, enemy.y - 8, 'chrono', (1 + Math.floor(tb / 2)) * dropMult);
        this.spawnDrop(enemy.x + 36, enemy.y, 'starcore', Math.max(1, Math.floor((tb + 1) / 2)) * dropMult);
      } else {
        this.spawnDrop(enemy.x - 18, enemy.y, 'chrono', Math.max(1, Math.floor((tb + 1) / 2)) * dropMult);
        this.spawnDrop(enemy.x + 18, enemy.y, 'starcore', 1 * dropMult);
        this.spawnDrop(enemy.x, enemy.y - 10, 'plasma', 1 * dropMult);
      }
      return;
    }

    if (enemy.type === 'ufo') {
      this.spawnDrop(enemy.x - 24, enemy.y, 'quantum', 1 * dropMult);
      if (this.state.wave >= 5) {
        this.spawnDrop(enemy.x - 8, enemy.y - 8, 'plasma', 1 * dropMult);
      } else {
        this.spawnDrop(enemy.x - 8, enemy.y - 8, 'alloy', 2 * dropMult);
      }
      this.spawnDrop(enemy.x + 8, enemy.y - 8, 'chrono', 1 * dropMult);
      if (this.state.wave >= 10 || Math.random() < 0.45) {
        this.spawnDrop(enemy.x + 24, enemy.y, 'starcore', 1 * dropMult);
      }
      return;
    }

    const roll = Math.random();
    const qty = Math.max(1, Math.floor(dropMult + (Math.random() < dropMult % 1 ? 1 : 0)));

    if (enemy.type === 'aegis') {
      if (roll < 0.03) this.spawnDrop(enemy.x, enemy.y, 'quantum', qty);
      else if (roll < 0.11) this.spawnDrop(enemy.x, enemy.y, 'alloy', qty * 2);
      else if (roll < 0.27) this.spawnDrop(enemy.x, enemy.y, 'alloy', qty);
      return;
    }

    if (enemy.type === 'hacker') {
      if (this.state.wave >= 12 && roll < 0.006) this.spawnDrop(enemy.x, enemy.y, 'starcore', qty);
      else if (roll < 0.031) this.spawnDrop(enemy.x, enemy.y, 'plasma', qty);
      else if (roll < 0.081) this.spawnDrop(enemy.x, enemy.y, 'chrono', qty);
      else if (roll < 0.151) this.spawnDrop(enemy.x, enemy.y, 'quantum', qty);
      return;
    }

    if (enemy.type === 'interceptor') {
      if (roll < 0.045) this.spawnDrop(enemy.x, enemy.y, 'chrono', qty);
      else if (roll < 0.12) this.spawnDrop(enemy.x, enemy.y, 'quantum', qty);
      else if (roll < 0.155) this.spawnDrop(enemy.x, enemy.y, 'alloy', qty);
      return;
    }

    if (enemy.type === 'sniper') {
      if (roll < 0.01) this.spawnDrop(enemy.x, enemy.y, 'starcore', qty);
      else if (roll < 0.052) this.spawnDrop(enemy.x, enemy.y, 'chrono', qty);
      else if (roll < 0.094) this.spawnDrop(enemy.x, enemy.y, 'plasma', qty);
      else if (roll < 0.155) this.spawnDrop(enemy.x, enemy.y, 'quantum', qty);
      return;
    }

    if (enemy.type === 'splitter') {
      if (enemy.isSplitChild) {
        if (roll < 0.01) this.spawnDrop(enemy.x, enemy.y, 'alloy', qty);
      } else {
        if (roll < 0.035) this.spawnDrop(enemy.x, enemy.y, 'chrono', qty);
        else if (roll < 0.07) this.spawnDrop(enemy.x, enemy.y, 'quantum', qty);
        else if (roll < 0.1) this.spawnDrop(enemy.x, enemy.y, 'alloy', qty);
      }
      return;
    }

    if (enemy.type === 'commander') {
      if (this.state.wave >= 15 && roll < 0.005) this.spawnDrop(enemy.x, enemy.y, 'starcore', qty);
      else if (roll < 0.025) this.spawnDrop(enemy.x, enemy.y, 'chrono', qty);
      else if (roll < 0.057) this.spawnDrop(enemy.x, enemy.y, 'plasma', qty);
      else if (roll < 0.102) this.spawnDrop(enemy.x, enemy.y, 'quantum', qty);
      else if (roll < 0.132) this.spawnDrop(enemy.x, enemy.y, 'alloy', qty);
    } else if (enemy.type === 'striker') {
      if (roll < 0.02) this.spawnDrop(enemy.x, enemy.y, 'quantum', qty);
      else if (roll < 0.085) this.spawnDrop(enemy.x, enemy.y, 'alloy', qty);
    } else if (roll < 0.055) {
      this.spawnDrop(enemy.x, enemy.y, 'alloy', qty);
    }
  }

  private collectDrop(drop: DropItem): void {
    this.state.materials[drop.material] += drop.amount;
    this.state.codex.materialsFound[drop.material] += drop.amount;
    const meta = MATERIAL_META[drop.material];
    this.spawnParticles(drop.x, drop.y, meta.color, 10);
    this.pushFloatText({
      x: drop.x,
      y: drop.y - 10,
      text: `+${formatNumber(drop.amount)} ${meta.shortName}`,
      color: meta.color,
      life: 1.05
    });
    this.sound.playDropCollect(
      drop.material === 'starcore' || drop.material === 'chrono'
        ? 'epic'
        : drop.material === 'plasma' || drop.material === 'quantum'
          ? 'rare'
          : 'common'
    );
    this.saveDirty = true;
  }

  private releaseHackedDrones(hacker?: Enemy, rescued = false): void {
    for (const drone of this.drones) {
      if (!drone.hackedBy) continue;
      if (hacker && drone.hackedBy !== hacker) continue;
      drone.hackedBy = null;
      drone.hackMode = undefined;
      drone.hackFireTimer = undefined;
      if (rescued) {
        this.state.achievementStats.totalRescues += 1;
        drone.boostTimer = 3.0;
        this.spawnParticles(drone.x, drone.y, '#38bdf8', 14);
        this.pushFloatText({
          x: drone.x,
          y: drone.y - 12,
          text: 'DRONE RESCUED! (+3s BOOST)',
          color: '#7dd3fc',
          life: 1.25
        });
        this.sound.playTone(840, 0.1, 'sine', 0.06);
      }
    }
    if (hacker) {
      hacker.hackHoldTimer = undefined;
      hacker.hackMode = undefined;
      hacker.hackCastTimer = undefined;
      hacker.hackTargetDroneIdx = undefined;
    }
  }

  private clearCommanderOrder(source: Enemy): void {
    let clearedCount = 0;
    for (const e of this.enemies) {
      if (e.commandSource === source && e.commandBuff) {
        e.commandBuff = undefined;
        e.commandBuffTimer = undefined;
        e.commandSource = null;
        // Brief flinch/delay on affected units when command collapses!
        e.fireTimer += 0.7;
        this.spawnParticles(e.x, e.y, '#c084fc', 6);
        clearedCount += 1;
      }
    }
    if (clearedCount > 0) {
      this.pushFloatText({
        x: source.x,
        y: source.y - source.h * 0.55,
        text: `COMMAND LOST! (${clearedCount}体バフ解除)`,
        color: '#e9d5ff',
        life: 1.35
      });
    }
  }

  private getTargetEnemy(fromX: number): Enemy | null {
    if (this.enemies.length === 0) return null;
    const frontIdx = this.getFrontActiveLayerIndex();
    const frontY = this.getLayerY(Math.max(0, frontIdx));
    const dangerY = frontY - 125 * this.getUnitScale();

    // Prioritize Hijacker currently holding a friendly drone so idle flagship rescues it!
    const activeHijacker = this.enemies.find(
      (e) => e.type === 'hacker' && this.drones.some((d) => d.hackedBy === e)
    );
    const hasUrgentThreat = this.enemies.some((e) => !e.isBonus && e.y >= dangerY);
    if (activeHijacker && !hasUrgentThreat) {
      return activeHijacker;
    }

    // Prioritize bonus Supply UFO automatically if front line is safe so idle players enjoy UFO bounties!
    const ufo = this.enemies.find((e) => e.isBonus);
    if (ufo && !hasUrgentThreat) {
      return ufo;
    }

    let best: Enemy | null = null;
    for (const enemy of this.enemies) {
      if (enemy.isBonus) continue;
      if (
        !best ||
        enemy.y > best.y + 12 ||
        (Math.abs(enemy.y - best.y) <= 12 && Math.abs(enemy.x - fromX) < Math.abs(best.x - fromX))
      ) {
        best = enemy;
      }
    }
    return best ?? ufo ?? this.enemies[0];
  }

  private getPriorityEnemyBulletIndex(): number {
    if (this.enemyBullets.length === 0) return -1;
    const minInterceptY = this.height * DRONE_INTERCEPT_MIN_Y_RATIO;
    let bestIdx = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < this.enemyBullets.length; i++) {
      const eb = this.enemyBullets[i];
      if (eb.y < minInterceptY) continue;
      const score = eb.y + (eb.priorityBonus ?? 0);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private pushFloatText(ft: FloatText): void {
    if (this.floatTexts.length >= 42) {
      this.floatTexts.shift();
    }
    this.floatTexts.push(ft);
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    const budget = Math.max(0, 280 - this.particles.length);
    const n = Math.min(count, Math.max(3, budget));
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= 280) {
        this.particles.shift();
      }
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

  private fireHomingMissiles(): void {
    const lv = this.state.modules.homing ?? 1;
    const st = getHomingStats(lv);
    const s = this.getUnitScale();
    const chip = this.getChipMults();
    const baseDmg =
      getBulletDamage(
        this.state.upgrades.damage,
        this.state.totalDarkMatter,
        this.state.highestSectorCleared,
        this.state.cannonTier
      ) *
      st.dmgMult *
      this.getOverclockMult() *
      chip.flagshipPowerMult *
      chip.modulePowerMult;
    const originY = this.height - 36;
    const style = getTierStyle(this.state.cannonTier);

    for (let i = 0; i < st.count; i++) {
      if (this.homingMissiles.length >= 18) break;
      const spread = st.count === 1 ? 0 : (i / (st.count - 1) - 0.5) * 1.35;
      const ang = -Math.PI / 2 + spread;
      const speed = 290 * s;
      this.homingMissiles.push({
        x: this.turretX + spread * 16 * s,
        y: originY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        dmg: baseDmg,
        life: 3.4,
        color: this.state.cannonTier >= 2 ? style.frame : '#38bdf8'
      });
    }
    this.sound.playMissileLaunch();
  }

  private triggerEmpPulse(): void {
    const lv = this.state.modules.emp ?? 0;
    if (lv <= 0) return;
    const st = getEmpStats(lv);
    const s = this.getUnitScale();
    const maxR = Math.hypot(this.width, this.height) * st.maxRadiusRatio;
    const originY = this.height - 34;

    this.shockwaves.push({
      x: this.turretX,
      y: originY,
      r: 18 * s,
      maxR,
      color: '#34d399',
      life: 0.58,
      maxLife: 0.58,
      isEmp: true
    });
    this.sound.playEmpPulse();
    this.addShake(4.5, 0.18);

    const chip = this.getChipMults();
    const empTier = Math.max(1, getHighestOwnedTier(this.state.droneTiers));
    const empBulletDmg =
      getDroneInterceptDamage(
        this.state.upgrades.droneIntercept,
        this.state.totalDarkMatter,
        empTier,
        this.state.highestSectorCleared
      ) *
      st.bulletDmgMult *
      this.getOverclockMult() *
      chip.droneInterceptMult *
      chip.modulePowerMult;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i];
      if (Math.hypot(eb.x - this.turretX, eb.y - originY) <= maxR) {
        this.damageEnemyBullet(i, empBulletDmg, '#34d399', 'EMP!');
      }
    }

    const empEnemyDmg =
      getBulletDamage(
        this.state.upgrades.damage,
        this.state.totalDarkMatter,
        this.state.highestSectorCleared,
        this.state.cannonTier
      ) *
      st.enemyDmgMult *
      this.getOverclockMult() *
      chip.flagshipPowerMult *
      chip.modulePowerMult;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (Math.hypot(enemy.x - this.turretX, enemy.y - originY) <= maxR) {
        if (this.damageEnemy(enemy, empEnemyDmg)) {
          this.handleEnemyKilled(i);
        }
      }
    }
  }

  private triggerOnHitModule(hitX: number, hitY: number, baseBulletDmg: number, hitEnemyRef: Enemy): void {
    const eq = this.state.equippedModule;
    if (!eq) return;
    const lv = this.state.modules[eq] ?? 0;
    if (lv <= 0) return;

    const chip = this.getChipMults();
    if (eq === 'chain') {
      const st = getChainStats(lv);
      if (Math.random() >= Math.min(0.95, st.chance + chip.moduleProcChanceAdd)) return;
      const visited = new Set<Enemy>([hitEnemyRef]);
      const pts: Point[] = [{ x: hitX, y: hitY }];
      let curX = hitX;
      let curY = hitY;
      const chainDmg = baseBulletDmg * st.dmgMult * chip.modulePowerMult;
      const maxJumpDist = 210 * this.getUnitScale();

      for (let step = 0; step < st.jumps; step++) {
        let nearestIdx = -1;
        let nearestDist = maxJumpDist;
        for (let idx = 0; idx < this.enemies.length; idx++) {
          const cand = this.enemies[idx];
          if (visited.has(cand)) continue;
          const d = Math.hypot(cand.x - curX, cand.y - curY);
          if (d < nearestDist) {
            nearestDist = d;
            nearestIdx = idx;
          }
        }
        if (nearestIdx === -1) break;
        const target = this.enemies[nearestIdx];
        visited.add(target);
        pts.push({ x: target.x, y: target.y });
        curX = target.x;
        curY = target.y;
        this.spawnParticles(target.x, target.y, '#c084fc', 5);
        if (this.damageEnemy(target, chainDmg)) {
          this.handleEnemyKilled(nearestIdx);
        }
      }

      if (pts.length >= 2) {
        if (this.lightningArcs.length >= 16) this.lightningArcs.shift();
        this.lightningArcs.push({
          points: pts,
          color: '#c084fc',
          life: 0.22,
          maxLife: 0.22
        });
        this.moduleProcFlash = 0.36;
        this.sound.playTone(1040, 0.06, 'sawtooth', 0.038);
      }
      return;
    }

    if (eq === 'nova') {
      const st = getNovaStats(lv);
      if (Math.random() >= Math.min(0.95, st.chance + chip.moduleProcChanceAdd)) return;
      this.moduleProcFlash = 0.36;
      const rad = st.radius * this.getUnitScale();
      const novaDmg = baseBulletDmg * st.dmgMult * chip.modulePowerMult;
      if (this.shockwaves.length >= 14) this.shockwaves.shift();
      this.shockwaves.push({
        x: hitX,
        y: hitY,
        r: 10,
        maxR: rad,
        color: '#fb923c',
        life: 0.28,
        maxLife: 0.28
      });
      this.spawnParticles(hitX, hitY, '#fb923c', 12);
      for (let idx = this.enemies.length - 1; idx >= 0; idx--) {
        const cand = this.enemies[idx];
        if (cand === hitEnemyRef) continue;
        if (Math.hypot(cand.x - hitX, cand.y - hitY) <= rad + cand.w * 0.35) {
          if (this.damageEnemy(cand, novaDmg)) {
            this.handleEnemyKilled(idx);
          }
        }
      }
      this.sound.playTone(220, 0.09, 'sawtooth', 0.042);
    }
  }

  private firePlayerVolley(manualTarget: Point | null): void {
    const isManual = manualTarget !== null;
    const shots = isManual ? 1 : 1 + this.state.upgrades.multishot;
    const cannonTier = this.state.cannonTier;
    const chip = this.getChipMults();
    const baseDmg =
      getBulletDamage(
        this.state.upgrades.damage,
        this.state.totalDarkMatter,
        this.state.highestSectorCleared,
        cannonTier
      ) *
      this.getOverclockMult() *
      this.getAchMults().powerMult *
      chip.flagshipPowerMult;
    const critChance = Math.min(0.95, getCritChance(this.state.research) + chip.critChanceAdd);
    const isCrit = critChance > 0 && Math.random() < critChance;
    const leftMult = getManualLeftStats(this.state.upgrades.manualCannon ?? 0).dmgMult;
    const dmg = baseDmg * (isManual ? leftMult : 1) * (isCrit ? 2.5 + chip.critMultAdd : 1);
    const spread = shots === 1 ? 0 : 0.145;
    const volleyId = this.nextVolleyId++;
    const originY = this.height - 40;
    let baseAngle = -Math.PI / 2;

    if (manualTarget !== null) {
      const ty = Math.min(originY - 12, manualTarget.y);
      baseAngle = Math.atan2(ty - originY, manualTarget.x - this.turretX);
    } else {
      if (this.meteors.length > 0 && Math.random() < 0.34) {
        const m = this.meteors[Math.floor(Math.random() * this.meteors.length)];
        baseAngle = Math.atan2(m.y - originY, m.x - this.turretX);
      } else {
        const target = this.getTargetEnemy(this.turretX);
        if (target) baseAngle = Math.atan2(target.y - originY, target.x - this.turretX);
      }
    }

    const s = this.getUnitScale();
    const skinColors = resolveFlagshipColors(this.state.flagshipPalette, cannonTier, this.bgTime);
    const tierRadiusBonus = Math.min(2.4, (cannonTier - 1) * 0.65);
    for (let i = 0; i < shots; i++) {
      const ang = baseAngle + (i - (shots - 1) / 2) * spread;
      const speed = (manualTarget !== null ? 580 : 490) * s;
      this.bullets.push({
        x: this.turretX,
        y: originY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        dmg,
        color: isCrit
          ? '#fef08a'
          : manualTarget !== null
            ? '#facc15'
            : this.overclockTimer > 0
              ? `hsl(${Math.floor((this.bgTime * 260 + i * 28) % 360)}, 95%, 66%)`
              : skinColors.laser,
        r: ((manualTarget !== null ? 4.4 : 3.2) + tierRadiusBonus + (isCrit ? 1.4 : 0)) * Math.min(1.3, s),
        antiAir: manualTarget !== null,
        isCrit,
        volleyId
      });
    }
    this.sound.playPlayerShot(manualTarget !== null);
    if (manualTarget !== null) {
      this.tutManualShots += 1;
      this.evaluateTutorial();
    }
  }

  private countBulletsOfKind(kind: EnemyBulletKind): number {
    let n = 0;
    for (const b of this.enemyBullets) {
      if (b.kind === kind) n += 1;
    }
    return n;
  }

  private getAimTarget(): Point {
    const aliveDrones = this.drones.filter((d) => d.respawnTimer <= 0);
    if (aliveDrones.length > 0 && Math.random() < 0.45) {
      const d = aliveDrones[Math.floor(Math.random() * aliveDrones.length)];
      return { x: d.x, y: d.y };
    }
    return { x: this.turretX, y: this.getLayerY(Math.max(0, this.getFrontActiveLayerIndex())) };
  }

  private pushEnemyBullet(opts: {
    kind: EnemyBulletKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    hp: number;
    dmg: number;
    color: string;
    r: number;
    isBoss: boolean;
    splitY?: number;
    priorityBonus?: number;
  }): void {
    const hp = Math.max(1, Math.round(opts.hp));
    const dmg = Math.max(1, Math.round(opts.dmg));
    this.enemyBullets.push({
      kind: opts.kind,
      x: opts.x,
      y: opts.y,
      vx: opts.vx,
      vy: opts.vy,
      dmg,
      hp,
      maxHp: hp,
      hitFlash: 0,
      color: opts.color,
      r: opts.r,
      isBoss: opts.isBoss,
      splitY: opts.splitY,
      priorityBonus: opts.priorityBonus
    });
  }

  private fireEnemyShot(enemy: Enemy): void {
    const s = this.getUnitScale();
    const w = this.state.wave;
    const baseSpeed = (165 + Math.min(130, w * 5.2)) * s;
    const normalHp = getEnemyBulletHp(w, false);
    const normalDmg = getEnemyBulletDamage(w, false);
    const maxHeavy = w >= 15 ? 2 : 1;

    // Boss attack patterns
    if (enemy.bossTier) {
      const bHp = getEnemyBulletHp(w, enemy.bossTier);
      const bDmg = getEnemyBulletDamage(w, enemy.bossTier);
      const step = enemy.attackStep ?? 0;
      enemy.attackStep = step + 1;
      const phase = enemy.phase ?? 1;

      if (enemy.type === 'miniBossAssault') {
        if (phase >= 2 && step % 2 === 1) {
          // Fast aimed 3-round burst
          enemy.burstRemaining = 3;
          enemy.burstCooldown = 0.01;
          enemy.burstKind = 'burst';
        } else {
          const angles = [-0.28, 0, 0.28];
          for (const offset of angles) {
            const ang = Math.PI / 2 + offset;
            this.pushEnemyBullet({
              kind: 'bossSpread',
              x: enemy.x,
              y: enemy.y + enemy.h * 0.42,
              vx: Math.cos(ang) * baseSpeed * 1.08,
              vy: Math.sin(ang) * baseSpeed * 1.08,
              hp: bHp * 0.85,
              dmg: bDmg * 0.9,
              color: '#22d3ee',
              r: 5.6 * Math.min(1.25, s),
              isBoss: true
            });
          }
          this.sound.playTone(260, 0.08, 'sawtooth', 0.045);
        }
        return;
      }

      if (enemy.type === 'miniBossCarrier') {
        const target = this.getAimTarget();
        const aimAng = Math.atan2(target.y - enemy.y, target.x - enemy.x);
        const offsets = phase >= 2 ? [-0.22, 0, 0.22] : [-0.14, 0.14];
        for (const off of offsets) {
          const ang = aimAng + off;
          this.pushEnemyBullet({
            kind: 'bossSpread',
            x: enemy.x,
            y: enemy.y + enemy.h * 0.42,
            vx: Math.cos(ang) * baseSpeed * 1.0,
            vy: Math.sin(ang) * baseSpeed * 1.0,
            hp: bHp * 0.82,
            dmg: bDmg * 0.85,
            color: '#e879f9',
            r: 5.6 * Math.min(1.25, s),
            isBoss: true
          });
        }
        this.sound.playTone(230, 0.08, 'triangle', 0.045);
        return;
      }

      if (enemy.type === 'miniBossBuster') {
        if (step % 2 === 0 && this.countBulletsOfKind('heavyMissile') < maxHeavy) {
          const missileCount = phase >= 2 && maxHeavy >= 2 ? 2 : 1;
          const xs = missileCount === 2 ? [enemy.x - 24 * s, enemy.x + 24 * s] : [enemy.x];
          for (const mx of xs) {
            this.pushEnemyBullet({
              kind: 'heavyMissile',
              x: mx,
              y: enemy.y + enemy.h * 0.45,
              vx: 0,
              vy: baseSpeed * 0.72,
              hp: bHp * 2.1,
              dmg: bDmg * 1.25,
              color: '#fb923c',
              r: 8.2 * Math.min(1.25, s),
              isBoss: true,
              priorityBonus: 70
            });
          }
          if (missileCount === 1) {
            for (const off of [-0.32, 0.32]) {
              const ang = Math.PI / 2 + off;
              this.pushEnemyBullet({
                kind: 'bossSpread',
                x: enemy.x,
                y: enemy.y + enemy.h * 0.42,
                vx: Math.cos(ang) * baseSpeed * 1.0,
                vy: Math.sin(ang) * baseSpeed * 1.0,
                hp: bHp * 0.48,
                dmg: bDmg * 0.7,
                color: '#fb7185',
                r: 4.8 * Math.min(1.25, s),
                isBoss: true
              });
            }
          }
          this.sound.playTone(155, 0.14, 'sawtooth', 0.055);
        } else if (this.countBulletsOfKind('cluster') < 2) {
          for (const off of [-0.18, 0.18]) {
            const ang = Math.PI / 2 + off;
            this.pushEnemyBullet({
              kind: 'cluster',
              x: enemy.x,
              y: enemy.y + enemy.h * 0.42,
              vx: Math.cos(ang) * baseSpeed * 0.82,
              vy: Math.sin(ang) * baseSpeed * 0.82,
              hp: bHp * 1.7,
              dmg: bDmg * 0.9,
              color: '#f472b6',
              r: 6.8 * Math.min(1.25, s),
              isBoss: true,
              splitY: this.height * 0.47,
              priorityBonus: 36
            });
          }
          this.sound.playTone(215, 0.1, 'sawtooth', 0.045);
        } else {
          for (const off of [-0.26, 0, 0.26]) {
            const ang = Math.PI / 2 + off;
            this.pushEnemyBullet({
              kind: 'bossSpread',
              x: enemy.x,
              y: enemy.y + enemy.h * 0.42,
              vx: Math.cos(ang) * baseSpeed,
              vy: Math.sin(ang) * baseSpeed,
              hp: bHp * 0.85,
              dmg: bDmg * 0.9,
              color: '#fb7185',
              r: 5.8 * Math.min(1.25, s),
              isBoss: true
            });
          }
        }
        return;
      }

      if (enemy.type === 'midBoss') {
        // Aegis Juggernaut: Phase 1 = wave 5-way & heavy core; Phase 2 = aimed heavy laser telegraph + spread
        if (phase >= 2 && step % 2 === 1) {
          const target = this.getAimTarget();
          enemy.aimTimer = 0.85;
          enemy.aimDuration = 0.85;
          enemy.aimTargetX = target.x;
          enemy.aimTargetY = target.y;
          this.sound.playSniperLock();
          return;
        }
        if (step % 2 === 0) {
          const angles = [-0.42, -0.21, 0, 0.21, 0.42];
          for (const off of angles) {
            const ang = Math.PI / 2 + off;
            this.pushEnemyBullet({
              kind: 'bossSpread',
              x: enemy.x,
              y: enemy.y + enemy.h * 0.44,
              vx: Math.cos(ang) * baseSpeed * 0.96,
              vy: Math.sin(ang) * baseSpeed * 0.96,
              hp: bHp * 0.62,
              dmg: bDmg * 0.8,
              color: phase >= 2 ? '#fb7185' : '#fbbf24',
              r: 5.4 * Math.min(1.25, s),
              isBoss: true
            });
          }
          this.sound.playTone(190, 0.1, 'sawtooth', 0.05);
        } else if (this.countBulletsOfKind('heavyMissile') < 2) {
          this.pushEnemyBullet({
            kind: 'heavyMissile',
            x: enemy.x,
            y: enemy.y + enemy.h * 0.46,
            vx: 0,
            vy: baseSpeed * 0.74,
            hp: bHp * 2.15,
            dmg: bDmg * 1.25,
            color: '#f59e0b',
            r: 8.6 * Math.min(1.25, s),
            isBoss: true,
            priorityBonus: 72
          });
          this.sound.playTone(145, 0.14, 'sawtooth', 0.055);
        }
        return;
      }

      if (enemy.type === 'grandBoss') {
        // Ark Leviathan: 3-phase climax!
        const wingOffset = enemy.w * 0.62;
        if (phase === 1) {
          // Crossfire from main hull + twin floating wings
          const target = this.getAimTarget();
          for (const sx of [enemy.x - wingOffset, enemy.x + wingOffset]) {
            const ang = Math.atan2(target.y - enemy.y, target.x - sx);
            this.pushEnemyBullet({
              kind: 'bossSpread',
              x: sx,
              y: enemy.y + 12 * s,
              vx: Math.cos(ang) * baseSpeed * 1.04,
              vy: Math.sin(ang) * baseSpeed * 1.04,
              hp: bHp * 0.72,
              dmg: bDmg * 0.85,
              color: '#38bdf8',
              r: 5.6 * Math.min(1.25, s),
              isBoss: true
            });
          }
          for (const off of [-0.24, 0, 0.24]) {
            const ang = Math.PI / 2 + off;
            this.pushEnemyBullet({
              kind: 'bossSpread',
              x: enemy.x,
              y: enemy.y + enemy.h * 0.44,
              vx: Math.cos(ang) * baseSpeed * 0.96,
              vy: Math.sin(ang) * baseSpeed * 0.96,
              hp: bHp * 0.78,
              dmg: bDmg * 0.9,
              color: enemy.color,
              r: 6.0 * Math.min(1.25, s),
              isBoss: true
            });
          }
          this.sound.playTone(175, 0.12, 'sawtooth', 0.055);
        } else if (phase === 2) {
          if (step % 2 === 0 && this.countBulletsOfKind('heavyMissile') < 2) {
            for (const sx of [enemy.x - wingOffset * 0.75, enemy.x + wingOffset * 0.75]) {
              this.pushEnemyBullet({
                kind: 'heavyMissile',
                x: sx,
                y: enemy.y + enemy.h * 0.4,
                vx: 0,
                vy: baseSpeed * 0.72,
                hp: bHp * 2.0,
                dmg: bDmg * 1.2,
                color: '#fb923c',
                r: 8.6 * Math.min(1.25, s),
                isBoss: true,
                priorityBonus: 76
              });
            }
            this.sound.playTone(138, 0.15, 'sawtooth', 0.06);
          } else {
            for (const off of [-0.34, -0.17, 0, 0.17, 0.34]) {
              const ang = Math.PI / 2 + off;
              this.pushEnemyBullet({
                kind: 'bossSpread',
                x: enemy.x,
                y: enemy.y + enemy.h * 0.44,
                vx: Math.cos(ang) * baseSpeed * 1.02,
                vy: Math.sin(ang) * baseSpeed * 1.02,
                hp: bHp * 0.65,
                dmg: bDmg * 0.82,
                color: '#f43f5e',
                r: 5.6 * Math.min(1.25, s),
                isBoss: true
              });
            }
            this.sound.playTone(200, 0.11, 'sawtooth', 0.05);
          }
        } else {
          // Phase 3: FINAL BURST — dramatic low-HP barrage rain + central heavy core
          const rainCount = 6;
          for (let k = 0; k < rainCount; k++) {
            const t = (k / (rainCount - 1)) * 2 - 1;
            const ang = Math.PI / 2 + t * 0.48 + (Math.random() - 0.5) * 0.08;
            this.pushEnemyBullet({
              kind: 'bossRain',
              x: enemy.x + t * wingOffset,
              y: enemy.y + enemy.h * 0.38,
              vx: Math.cos(ang) * baseSpeed * (0.95 + Math.random() * 0.2),
              vy: Math.sin(ang) * baseSpeed * (0.95 + Math.random() * 0.2),
              hp: bHp * 0.55,
              dmg: bDmg * 0.62,
              color: '#fde047',
              r: 4.5 * Math.min(1.2, s),
              isBoss: true
            });
          }
          if (step % 2 === 0 && this.countBulletsOfKind('heavyMissile') < 2) {
            this.pushEnemyBullet({
              kind: 'heavyMissile',
              x: enemy.x,
              y: enemy.y + enemy.h * 0.48,
              vx: 0,
              vy: baseSpeed * 0.72,
              hp: bHp * 2.1,
              dmg: bDmg * 1.25,
              color: '#fb7185',
              r: 9.0 * Math.min(1.25, s),
              isBoss: true,
              priorityBonus: 80
            });
          }
          this.sound.playTone(280, 0.12, 'sawtooth', 0.055);
        }
        return;
      }
    }

    // Sniper: 100% prioritizes locking onto an active friendly drone (or defense line if no drones alive)
    if (enemy.type === 'sniper') {
      const aliveDrones = this.drones.filter((d) => d.respawnTimer <= 0 && !d.hackedBy);
      const target =
        aliveDrones.length > 0
          ? aliveDrones[Math.floor(Math.random() * aliveDrones.length)]
          : { x: this.turretX, y: this.getLayerY(Math.max(0, this.getFrontActiveLayerIndex())) };
      enemy.aimTimer = 1.35;
      enemy.aimDuration = 1.35;
      enemy.aimTargetX = target.x;
      enemy.aimTargetY = target.y;
      this.sound.playSniperLock();
      return;
    }

    // Commander: Wave 8+ fires splitting Cluster orb (with max 2 active cap)
    if (enemy.type === 'commander' && w >= 8 && this.countBulletsOfKind('cluster') < 2 && Math.random() < 0.65) {
      this.pushEnemyBullet({
        kind: 'cluster',
        x: enemy.x,
        y: enemy.y + enemy.h * 0.45,
        vx: (Math.random() - 0.5) * 28,
        vy: baseSpeed * 0.82,
        hp: normalHp * 2.1,
        dmg: normalDmg * 1.0,
        color: '#e879f9',
        r: 6.4 * Math.min(1.25, s),
        isBoss: false,
        splitY: this.height * 0.46,
        priorityBonus: 34
      });
      return;
    }

    // Striker: Wave 4+ aggressive 2-round burst; Wave 2+ aimed shot
    if (enemy.type === 'striker' && w >= 4 && Math.random() < 0.62) {
      enemy.burstRemaining = 2;
      enemy.burstCooldown = 0.01;
      enemy.burstKind = 'burst';
      return;
    }

    const atkBuffMult = enemy.commandBuff === 'atk' ? 1.2 : 1;
    if ((enemy.type === 'striker' && w >= 2) || (enemy.type === 'commander' && Math.random() < 0.45)) {
      const target = this.getAimTarget();
      const ang = Math.atan2(target.y - enemy.y, target.x - enemy.x);
      this.pushEnemyBullet({
        kind: 'aimed',
        x: enemy.x,
        y: enemy.y + enemy.h * 0.45,
        vx: Math.cos(ang) * baseSpeed * 1.18,
        vy: Math.sin(ang) * baseSpeed * 1.18,
        hp: normalHp * 1.25,
        dmg: normalDmg * 1.15 * atkBuffMult,
        color: '#38bdf8',
        r: 4.9 * Math.min(1.25, s),
        isBoss: false
      });
      return;
    }

    // Standard shot
    const dmgMult = enemy.isSplitChild
      ? 0.65
      : enemy.type === 'commander'
        ? 1.2
        : enemy.type === 'aegis'
          ? 1.1
          : enemy.type === 'striker'
            ? 1.1
            : 0.95;
    this.pushEnemyBullet({
      kind: 'standard',
      x: enemy.x,
      y: enemy.y + enemy.h * 0.45,
      vx: (Math.random() - 0.5) * 24,
      vy: baseSpeed,
      hp: normalHp * (enemy.isSplitChild ? 0.75 : 1),
      dmg: normalDmg * dmgMult * atkBuffMult,
      color: enemy.type === 'commander' ? '#e879f9' : enemy.type === 'aegis' ? '#60a5fa' : '#f87171',
      r: (enemy.isSplitChild ? 3.8 : 4.7) * Math.min(1.25, s),
      isBoss: false
    });
  }

  private fireTelegraphedShot(enemy: Enemy): void {
    const s = this.getUnitScale();
    const w = this.state.wave;
    const baseSpeed = (165 + Math.min(130, w * 5.2)) * s;
    const tx = enemy.aimTargetX ?? this.turretX;
    const ty = enemy.aimTargetY ?? this.height - 60;
    const ang = Math.atan2(ty - enemy.y, tx - enemy.x);

    if (enemy.type === 'midBoss') {
      const bHp = getEnemyBulletHp(w, 'mid');
      const bDmg = getEnemyBulletDamage(w, 'mid');
      this.pushEnemyBullet({
        kind: 'bossLaser',
        x: enemy.x,
        y: enemy.y + enemy.h * 0.46,
        vx: Math.cos(ang) * baseSpeed * 1.45,
        vy: Math.sin(ang) * baseSpeed * 1.45,
        hp: bHp * 1.7,
        dmg: bDmg * 1.35,
        color: '#fef08a',
        r: 6.4 * Math.min(1.25, s),
        isBoss: true,
        priorityBonus: 55
      });
      this.sound.playTone(360, 0.14, 'sawtooth', 0.06);
      return;
    }

    // Sniper shot (hyper-velocity anti-drone railgun lance!)
    const normalHp = getEnemyBulletHp(w, false);
    const normalDmg = getEnemyBulletDamage(w, false);
    this.pushEnemyBullet({
      kind: 'sniper',
      x: enemy.x,
      y: enemy.y + enemy.h * 0.46,
      vx: Math.cos(ang) * baseSpeed * 2.65,
      vy: Math.sin(ang) * baseSpeed * 2.65,
      hp: normalHp * 1.45,
      dmg: normalDmg * 2.2 * (enemy.commandBuff === 'atk' ? 1.2 : 1),
      color: '#f43f5e',
      r: 6.2 * Math.min(1.3, s),
      isBoss: false,
      priorityBonus: 62
    });
    this.spawnParticles(enemy.x, enemy.y + enemy.h * 0.46, '#fb7185', 10);
    this.addShake(3.5, 0.14);
    this.sound.playTone(190, 0.14, 'sawtooth', 0.065);
    this.sound.playTone(680, 0.09, 'triangle', 0.055);
  }

  private damageEnemyBullet(bulletIndex: number, dmg: number, labelColor: string, destroyLabel: string): boolean {
    const eb = this.enemyBullets[bulletIndex];
    eb.hp -= dmg;
    eb.hitFlash = 0.09;
    this.spawnParticles(eb.x, eb.y, labelColor, eb.hp <= 0 ? 9 : 4);

    if (eb.hp <= 0) {
      const bonusLabel =
        eb.kind === 'heavyMissile'
          ? 'ミサイル撃墜!'
          : eb.kind === 'cluster'
            ? '分裂阻止!'
            : destroyLabel;
      this.pushFloatText({
        x: eb.x,
        y: eb.y - 6,
        text: bonusLabel,
        color: eb.kind === 'heavyMissile' ? '#fde047' : labelColor,
        life: 0.62
      });
      this.sound.playIntercept();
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
      const respawnSec = Math.max(
        1.5,
        Number((getDroneRespawnSeconds(this.state.research) * this.getChipMults().droneRespawnMult).toFixed(1))
      );
      drone.respawnTimer = respawnSec;
      this.addShake(4.5, 0.18);
      this.spawnParticles(drone.x, drone.y, getTierStyle(drone.tier).frame, 18);
      this.pushFloatText({
        x: drone.x,
        y: drone.y - 12,
        text: `T${drone.tier}ドローン大破! ${respawnSec}s復旧`,
        color: '#fda4af',
        life: 1.15
      });
      this.sound.playTone(105, 0.22, 'sawtooth', 0.07);
    }
  }

  private getSquadronMotion(): {
    offsetY: number;
    jitterX: number;
    jitterY: number;
    thrustUp: number;
    thrustRetreat: number;
    criticalFlash: boolean;
    shieldAlpha: number;
  } {
    if (!this.transitionKind || this.transitionTimer <= 0) {
      return {
        offsetY: 0,
        jitterX: 0,
        jitterY: 0,
        thrustUp: 0,
        thrustRetreat: 0,
        criticalFlash: false,
        shieldAlpha: 1
      };
    }

    const s = this.getUnitScale();
    const p = Math.max(0, Math.min(1, 1 - this.transitionTimer / Math.max(0.01, this.transitionDuration)));

    if (this.transitionKind === 'advance' || this.transitionKind === 'sectorWarp') {
      if (p < 0.22) {
        // Longer ignition & formation lock before blasting upward!
        const t = p / 0.22;
        return {
          offsetY: Math.sin(t * Math.PI) * 9 * s,
          jitterX: (Math.random() - 0.5) * 1.8 * s,
          jitterY: 0,
          thrustUp: 0.4 + t * 0.6,
          thrustRetreat: 0,
          criticalFlash: false,
          shieldAlpha: 1 - t * 0.4
        };
      }
      if (p < 0.78) {
        // Smooth, clearly visible afterburner flight across the entire screen upward!
        const t = (p - 0.22) / 0.56;
        const ease = t * t * (1.35 - 0.35 * t);
        return {
          offsetY: -ease * (this.height + 135 * s),
          jitterX: 0,
          jitterY: 0,
          thrustUp: 1,
          thrustRetreat: 0,
          criticalFlash: false,
          shieldAlpha: Math.max(0, 0.6 * (1 - t * 2.6))
        };
      }
      // Smooth entry glide from bottom into the next wave!
      const t = (p - 0.78) / 0.22;
      const easeOut = 1 - Math.pow(1 - t, 3);
      return {
        offsetY: (1 - easeOut) * 120 * s,
        jitterX: 0,
        jitterY: 0,
        thrustUp: (1 - easeOut) * 0.8,
        thrustRetreat: 0,
        criticalFlash: false,
        shieldAlpha: easeOut
      };
    }

    // Retreat: 1) near-explosion sparks -> 2) drop out bottom -> 3) enter from TOP of previous wave & descend to bottom!
    if (p < 0.44) {
      const amp = (0.65 + 0.35 * Math.sin(p * 38)) * 8.0 * s;
      return {
        offsetY: 0,
        jitterX: (Math.random() - 0.5) * 2 * amp,
        jitterY: (Math.random() - 0.5) * 1.4 * amp,
        thrustUp: 0,
        thrustRetreat: 0,
        criticalFlash: Math.floor(p * 38) % 2 === 0,
        shieldAlpha: 0.14
      };
    }
    if (p < 0.62) {
      // Escape downward out of the current wave's bottom edge
      const t = (p - 0.44) / 0.18;
      const ease = t * (0.4 + 0.6 * t);
      return {
        offsetY: ease * 150 * s,
        jitterX: (Math.random() - 0.5) * 5 * s * (1 - t),
        jitterY: 0,
        thrustUp: 0,
        thrustRetreat: 1,
        criticalFlash: Math.floor(p * 30) % 2 === 0,
        shieldAlpha: 0
      };
    }
    // Descend from the TOP of the previous wave all the way down to the home defense position at the bottom!
    const t = (p - 0.62) / 0.38;
    const easeOut = 1 - Math.pow(1 - t, 2.75);
    const travel = this.height + 70 * s;
    const retroBrake = t >= 0.38 ? Math.sin(((t - 0.38) / 0.62) * Math.PI) * 0.9 : 0;
    return {
      offsetY: -(1 - easeOut) * travel,
      jitterX: t < 0.35 ? (Math.random() - 0.5) * 2.5 * s * (1 - t / 0.35) : 0,
      jitterY: 0,
      thrustUp: retroBrake,
      thrustRetreat: t < 0.35 ? (1 - t / 0.35) * 0.75 : 0,
      criticalFlash: t < 0.22 && Math.floor(p * 28) % 2 === 0,
      shieldAlpha: t >= 0.72 ? (t - 0.72) / 0.28 : 0
    };
  }

  private triggerWaveRetreat(label: string): void {
    if (this.transitionKind !== null) return;
    const failedWave = this.state.wave;
    const sectorStart = (getSectorFromWave(failedWave) - 1) * 100 + 1;
    const retreatWave = Math.max(sectorStart, failedWave - 1);

    this.state.frontierWave = Math.max(this.state.frontierWave, failedWave);
    this.state.waveHold = true;

    this.bullets = [];
    this.enemyBullets = [];
    this.meteors = [];
    this.meteorSpawnRemaining = 0;
    this.resonanceZone = null;
    this.pendingOfflineReport = null;
    this.shieldRegenJamTimer = 0;
    this.commandOrderCooldown = 3.5;
    this.releaseHackedDrones();
    this.ufoPendingTimer = -1;
    this.pendingBossWave = null;
    for (const d of this.drops) d.magnetized = true;

    this.transitionKind = 'retreat';
    this.transitionDuration = WAVE_RETREAT_SECONDS;
    this.transitionTimer = WAVE_RETREAT_SECONDS;
    this.transitionNextWave = retreatWave;
    this.transitionFxTick = 0;

    this.addShake(13, 0.75);
    this.screenFlashColor = 'rgba(244, 63, 94, 0.50)';
    this.screenFlashTimer = 0.55;
    this.sound.playDefenseBreach();
    this.sound.playRetreatEscape();

    // Immediate critical sparks around base & drones
    this.spawnParticles(this.turretX, this.height - 28, '#fb923c', 22);
    this.spawnParticles(this.turretX, this.height - 28, '#ef4444', 16);
    this.pushFloatText({
      x: this.turretX,
      y: this.height - 54,
      text: 'CRITICAL DAMAGE! 緊急撤退!!',
      color: '#fda4af',
      life: 1.5
    });

    const sec = getSectorFromWave(retreatWave);
    const lw = getLocalWave(retreatWave);
    this.showOverlay(
      'breach',
      'EMERGENCY RETREAT!',
      `${label} — S${sec}-W${lw} で防衛周回へ移行（準備後に最前線へ再進撃）`,
      WAVE_RETREAT_SECONDS
    );
  }

  private damageDefenseLine(dmg: number, impactX: number, reason: string): boolean {
    const frontIdx = this.getFrontActiveLayerIndex();
    if (frontIdx === -1) {
      this.triggerWaveRetreat('防衛ライン崩壊');
      return true;
    }

    const finalDmg = Math.max(1, dmg * this.getChipMults().defenseDamageTakenMult);
    const layer = this.layers[frontIdx];
    const impactY = this.getLayerY(frontIdx);
    layer.hp = Math.max(0, layer.hp - finalDmg);
    layer.flash = 0.32;
    this.addShake(finalDmg >= 20 ? 6 : 3, 0.14);
    this.spawnParticles(impactX, impactY, '#fb7185', 9);
    this.pushFloatText({
      x: impactX,
      y: impactY - 12,
      text: `-${formatNumber(Math.round(finalDmg))} ${reason}`,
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
        this.pushFloatText({
          x: this.width / 2,
          y: impactY - 22,
          text: `T${layer.tier}防衛ライン破損！（残り ${frontIdx} 枚）`,
          color: '#fdba74',
          life: 1.25
        });
      } else {
        this.triggerWaveRetreat('防衛ライン全損');
        return true;
      }
    }
    return false;
  }

  private checkBossPhaseShift(enemy: Enemy): void {
    if (!enemy.bossTier || enemy.hp <= 0) return;
    const ratio = enemy.hp / Math.max(1, enemy.maxHp);
    const curPhase = enemy.phase ?? 1;

    if (enemy.bossTier === 'grand') {
      if (curPhase === 1 && ratio <= 0.66) {
        enemy.phase = 2;
        this.sound.playPhaseShift();
        this.addShake(8, 0.3);
        this.screenFlashColor = 'rgba(251, 146, 60, 0.25)';
        this.screenFlashTimer = 0.35;
        this.pushFloatText({
          x: enemy.x,
          y: enemy.y - enemy.h * 0.55,
          text: 'PHASE 2: コア解放!',
          color: '#fb923c',
          life: 1.4
        });
      } else if (curPhase === 2 && ratio <= 0.33) {
        enemy.phase = 3;
        this.sound.playPhaseShift();
        this.addShake(11, 0.42);
        this.screenFlashColor = 'rgba(244, 63, 94, 0.34)';
        this.screenFlashTimer = 0.45;
        this.pushFloatText({
          x: enemy.x,
          y: enemy.y - enemy.h * 0.55,
          text: 'FINAL BURST!!',
          color: '#fde047',
          life: 1.6
        });
      }
    } else if (curPhase === 1 && ratio <= 0.5) {
      enemy.phase = 2;
      this.sound.playPhaseShift();
      this.addShake(7, 0.28);
      this.screenFlashColor =
        enemy.bossTier === 'mid' ? 'rgba(245, 158, 11, 0.28)' : 'rgba(244, 63, 94, 0.24)';
      this.screenFlashTimer = 0.35;
      this.pushFloatText({
        x: enemy.x,
        y: enemy.y - enemy.h * 0.55,
        text: enemy.bossTier === 'mid' ? 'OVERDRIVE!' : 'PHASE 2!',
        color: '#fde047',
        life: 1.35
      });
    }
  }

  private damageEnemy(enemy: Enemy, dmg: number, isCrit = false, volleyId?: number): boolean {
    let finalDmg = dmg;
    // Giant Boss & Glitch Anomaly multi-hit attenuation
    if ((enemy.bossTier || enemy.anomalyKind) && volleyId !== undefined) {
      if (enemy.lastVolleyId === volleyId) {
        enemy.volleyHits = (enemy.volleyHits ?? 1) + 1;
      } else {
        enemy.lastVolleyId = volleyId;
        enemy.volleyHits = 1;
      }
      const hitNo = enemy.volleyHits;
      if (hitNo === 2) finalDmg *= 0.6;
      else if (hitNo === 3) finalDmg *= 0.4;
      else if (hitNo >= 4) finalDmg *= 0.28;
    }

    if (enemy.type === 'aegis') {
      finalDmg *= 0.8; // Front shield reduces incoming damage by 20%
    } else if (
      enemy.type === 'hacker' &&
      enemy.hackMode === 'armor' &&
      this.drones.some((d) => d.hackedBy === enemy)
    ) {
      finalDmg *= 0.7; // Armor Siphon hack (-30% incoming dmg while holding drone)
    } else if (enemy.type === 'miniBossCarrier') {
      const hasEscorts = this.enemies.some((e) => e !== enemy && !e.isBonus);
      if (hasEscorts) {
        finalDmg *= 0.65; // Escort Link Barrier (-35% dmg while escorts/minions live)
      }
    } else if (enemy.type === 'midBoss' && (enemy.shieldTimer ?? 0) > 0) {
      finalDmg *= 0.55; // Periodic Fortress Phase Shield (-45% dmg)
    }

    const chip = this.getChipMults();
    if (enemy.bossTier || enemy.anomalyKind) {
      finalDmg *= chip.bossDamageMult;
    }

    // Commander DEF Tactical Order (-18% incoming dmg, hard-capped at 40% total reduction for non-bosses)
    if (!enemy.bossTier && enemy.commandBuff === 'def') {
      finalDmg = Math.max(dmg * 0.6, finalDmg * 0.82);
    }

    enemy.hp -= finalDmg;
    enemy.hitFlash = 0.08;
    if (isCrit) {
      this.spawnParticles(enemy.x, enemy.y, '#fef08a', 6);
      if (Math.random() < 0.45 || enemy.bossTier) {
        this.pushFloatText({
          x: enemy.x + (Math.random() - 0.5) * 16,
          y: enemy.y - enemy.h * 0.5,
          text: `CRIT! ${formatNumber(Math.round(finalDmg))}`,
          color: '#fef08a',
          life: 0.58
        });
      }
    }
    if (enemy.hp > 0) {
      this.sound.playHitImpact(isCrit);
      this.checkBossPhaseShift(enemy);
      // Clone-bug anomaly duplicates itself once when dropping below 50% HP!
      if (enemy.anomalyKind === 'clone' && !enemy.anomalyCloned && enemy.hp <= enemy.maxHp * 0.5) {
        enemy.anomalyCloned = true;
        const copyX = Math.max(
          enemy.w / 2 + 24,
          Math.min(this.width - enemy.w / 2 - 24, enemy.x + (enemy.x > this.width / 2 ? -54 : 54))
        );
        const cloneEnemy: Enemy = {
          ...enemy,
          x: copyX,
          hp: Math.max(1, Math.round(enemy.hp)),
          maxHp: enemy.maxHp,
          reward: Math.max(1, Math.round(enemy.reward * 0.5)),
          anomalyCloned: true,
          hitFlash: 0.25
        };
        this.enemies.push(cloneEnemy);
        this.totalWaveEnemies += 1;
        this.spawnParticles(enemy.x, enemy.y, '#e879f9', 16);
        this.spawnParticles(copyX, enemy.y, '#22d3ee', 16);
        this.sound.playGlitchWarning();
        this.pushFloatText({
          x: copyX,
          y: enemy.y - enemy.h * 0.55,
          text: 'CLONE BUG!!',
          color: '#f0abfc',
          life: 1.25
        });
      }
      return false;
    }

    const inResonance =
      this.resonanceZone !== null &&
      enemy.x >= this.resonanceZone.x &&
      enemy.x <= this.resonanceZone.x + this.resonanceZone.w &&
      enemy.y >= this.resonanceZone.y &&
      enemy.y <= this.resonanceZone.y + this.resonanceZone.h;
    const ach = this.getAchMults();
    const resCrMult = inResonance ? 2.5 : 1;
    const gain = Math.max(
      1,
      Math.round(
        enemy.reward *
          getCreditMultiplier(this.state.upgrades.creditAmp) *
          getSectorCreditMultiplier(this.state.highestSectorCleared) *
          this.getOverclockMult() *
          ach.creditMult *
          chip.creditMult *
          resCrMult
      )
    );
    if (inResonance && this.resonanceZone && this.resonanceZone.overclockAdded < 12) {
      const addSec = Math.min(0.6, 12 - this.resonanceZone.overclockAdded);
      this.resonanceZone.overclockAdded += addSec;
      this.overclockTimer += addSec;
      if (Math.random() < 0.45) {
        this.pushFloatText({
          x: enemy.x,
          y: enemy.y - 22,
          text: 'RESONANCE ×2.5!',
          color: '#67e8f9',
          life: 0.72
        });
      }
    }
    this.state.credits += gain;
    const otherCloneAlive =
      enemy.anomalyKind === 'clone' &&
      this.enemies.some((e) => e !== enemy && e.anomalyKind === 'clone' && e.hp > 0);

    if (!enemy.isSplitChild) {
      this.state.codex.kills[enemy.type] = (this.state.codex.kills[enemy.type] ?? 0) + 1;
    }
    if (enemy.anomalyKind && !otherCloneAlive) {
      this.state.codex.anomalies[enemy.anomalyKind] = (this.state.codex.anomalies[enemy.anomalyKind] ?? 0) + 1;
    }
    if (!otherCloneAlive) {
      this.maybeDropMaterials(enemy);
    }

    const particleCount =
      enemy.bossTier === 'grand' ? 70 : enemy.bossTier === 'mid' ? 50 : enemy.bossTier === 'mini' ? 36 : 14;
    this.spawnParticles(enemy.x, enemy.y, enemy.color, particleCount);

    if (enemy.bossTier === 'grand') {
      // Twin wing chain explosion visuals!
      const wingOff = enemy.w * 0.62;
      this.spawnParticles(enemy.x - wingOff, enemy.y + 8, '#fde047', 34);
      this.spawnParticles(enemy.x + wingOff, enemy.y + 8, '#fde047', 34);
      this.addShake(15, 0.65);
      // Direct Dark Matter bounty!
      const sector = getSectorFromWave(this.state.wave);
      const dmBounty = Math.max(
        1,
        Math.round(getGrandBossDirectDarkMatter(sector, this.state.research) * this.getAchMults().dmMult * chip.dmMult)
      );
      this.state.darkMatter += dmBounty;
      this.state.totalDarkMatter += dmBounty;
      this.pushFloatText({
        x: enemy.x,
        y: enemy.y - 34,
        text: `+${formatNumber(dmBounty)} DM DIRECT BONUS!`,
        color: '#c084fc',
        life: 2.0
      });
      if (this.state.wave > this.state.gacha.runTicketClearedWave) {
        this.state.gacha.runTicketClearedWave = this.state.wave;
        this.grantCoreTickets(5, enemy.x, enemy.y - 46);
      } else if (Math.random() < 0.15) {
        this.grantCoreTickets(1, enemy.x, enemy.y - 46);
      }
      // Magnetize all drops immediately for satisfying sweep!
      for (const d of this.drops) d.magnetized = true;
    } else if (enemy.bossTier === 'mid') {
      const ocSec = Math.round(getMidBossOverclockSeconds(this.state.research) * chip.overclockDurationMult);
      this.addShake(12, 0.45);
      this.overclockTimer = Math.max(this.overclockTimer, ocSec);
      this.sound.playOverclock();
      this.pushFloatText({
        x: enemy.x,
        y: enemy.y - 28,
        text: `OVERCLOCK ${ocSec}s (火力/CR ×1.5)!`,
        color: '#fde047',
        life: 1.8
      });
      if (this.state.wave > this.state.gacha.runTicketClearedWave) {
        this.state.gacha.runTicketClearedWave = this.state.wave;
        this.grantCoreTickets(3, enemy.x, enemy.y - 42);
      } else if (Math.random() < 0.1) {
        this.grantCoreTickets(1, enemy.x, enemy.y - 42);
      }
    } else if (enemy.bossTier === 'mini') {
      this.addShake(10, 0.36);
      const miniOcSec = Math.round(getMiniBossOverclockSeconds(this.state.research) * chip.overclockDurationMult);
      if (miniOcSec > 0) {
        this.overclockTimer = Math.max(this.overclockTimer, miniOcSec);
        this.sound.playOverclock();
        this.pushFloatText({
          x: enemy.x,
          y: enemy.y - 24,
          text: `OVERCLOCK ${miniOcSec}s!`,
          color: '#fde047',
          life: 1.4
        });
      }
      if (this.state.wave > this.state.gacha.runTicketClearedWave) {
        this.state.gacha.runTicketClearedWave = this.state.wave;
        this.grantCoreTickets(1, enemy.x, enemy.y - 38);
      } else if (Math.random() < 0.05) {
        this.grantCoreTickets(1, enemy.x, enemy.y - 38);
      }
    } else if (enemy.anomalyKind) {
      if (otherCloneAlive) {
        this.addShake(5, 0.2);
        this.spawnParticles(enemy.x, enemy.y, '#e879f9', 18);
        this.pushFloatText({
          x: enemy.x,
          y: enemy.y - 24,
          text: 'CLONE 1/2 撃破! 残り1体',
          color: '#f0abfc',
          life: 1.35
        });
      } else {
        const ocSec = Math.round(10 * chip.overclockDurationMult);
        this.addShake(9, 0.34);
        this.spawnParticles(enemy.x, enemy.y, '#22d3ee', 24);
        this.spawnParticles(enemy.x, enemy.y, '#e879f9', 24);
        this.overclockTimer = Math.max(this.overclockTimer, ocSec);
        this.sound.playOverclock();
        this.pushFloatText({
          x: enemy.x,
          y: enemy.y - 26,
          text: `ANOMALY PURGED! (OC ${ocSec}s)`,
          color: '#f0abfc',
          life: 1.65
        });
        if (Math.random() < 0.25) {
          this.grantCoreTickets(1, enemy.x, enemy.y - 40);
        }
      }
    } else if (enemy.type === 'ufo') {
      this.addShake(6, 0.22);
      this.pushFloatText({
        x: enemy.x,
        y: enemy.y - 24,
        text: 'SUPPLY UFO 撃墜!',
        color: '#fde047',
        life: 1.3
      });
      if (Math.random() < 0.15) {
        this.grantCoreTickets(1, enemy.x, enemy.y - 36);
      }
    } else {
      this.addShake(2.0, 0.07);
    }

    this.pushFloatText({
      x: enemy.x,
      y: enemy.y - 8,
      text: `+${formatNumber(gain)} CR`,
      color: '#fde047',
      life: 0.85
    });
    this.sound.playExplosion(
      enemy.bossTier
        ? 'boss'
        : enemy.type === 'aegis' || enemy.type === 'commander' || enemy.type === 'hacker' || enemy.isBonus
          ? 'medium'
          : 'small'
    );
    return true;
  }

  private handleEnemyKilled(index: number): void {
    const enemy = this.enemies[index];
    this.enemies.splice(index, 1);

    if (enemy.type === 'hacker') {
      this.releaseHackedDrones(enemy, true);
    } else if (enemy.type === 'commander') {
      this.clearCommanderOrder(enemy);
    }

    if (!enemy.isBonus) {
      this.waveDefeatedCount += 1;
    }

    // Splitter spawns 2 small children on death!
    if (enemy.type === 'splitter' && !enemy.isSplitChild) {
      const children = createSplitChildren(enemy, this.state.wave, this.getUnitScale());
      for (const child of children) {
        child.x = Math.max(child.w / 2 + 18, Math.min(this.width - child.w / 2 - 18, child.x));
        this.enemies.push(child);
      }
      this.totalWaveEnemies += children.length;
      this.spawnParticles(enemy.x, enemy.y, '#facc15', 14);
      this.pushFloatText({
        x: enemy.x,
        y: enemy.y + 10,
        text: 'SPLIT ×2!',
        color: '#fde047',
        life: 0.75
      });
    }
  }

  private update(dt: number): void {
    const s = this.getUnitScale();
    const cleared = this.state.highestSectorCleared;
    this.bgTime += dt;

    if (this.overclockTimer > 0) {
      this.overclockTimer = Math.max(0, this.overclockTimer - dt);
    }

    const cadence = this.enemies.length <= 4 ? 0.26 : 0.46;
    this.animTimer += dt;
    if (this.animTimer >= cadence) {
      this.animTimer = 0;
      this.animFrame = this.animFrame === 0 ? 1 : 0;
    }

    this.achCheckTick += dt;
    if (this.achCheckTick >= 1.0) {
      this.achCheckTick = 0;
      this.checkAchievements(false);
    }

    // Regenerate outermost active defense layer (paused if jammed by Sniper shot)
    if (this.shieldRegenJamTimer > 0) {
      this.shieldRegenJamTimer = Math.max(0, this.shieldRegenJamTimer - dt);
    }
    const tdm = this.state.totalDarkMatter;
    const ach = this.getAchMults();
    const chip = this.getChipMults();
    const achDefMult = ach.defenseMult;
    const frontIdx = this.getFrontActiveLayerIndex();
    if (frontIdx >= 0 && this.shieldRegenJamTimer <= 0) {
      const frontLayer = this.layers[frontIdx];
      if (frontLayer.hp < frontLayer.maxHp) {
        frontLayer.hp = Math.min(
          frontLayer.maxHp,
          frontLayer.hp +
            getShieldRegenPerSec(this.state.upgrades.shield, frontLayer.tier, cleared, tdm) *
              achDefMult *
              chip.defenseRegenMult *
              dt
        );
      }
    }

    for (const layer of this.layers) {
      if (layer.flash > 0) layer.flash = Math.max(0, layer.flash - dt);
    }

    const isBossActive = this.pendingBossWave !== null || this.enemies.some((e) => Boolean(e.bossTier));
    const bgmMode =
      this.overclockTimer > 0
        ? 'overclock'
        : isBossActive
          ? 'boss'
          : this.state.waveHold
            ? 'chill'
            : 'normal';
    this.sound.setBgmState(bgmMode, getSectorFromWave(this.state.wave));
    let starSpeedMult = this.overclockTimer > 0 ? 9.5 : isBossActive ? 2.4 : 1;
    if (this.transitionKind === 'sectorWarp') {
      starSpeedMult = 18.0;
    } else if (this.transitionKind === 'advance') {
      const p = 1 - this.transitionTimer / Math.max(0.01, this.transitionDuration);
      starSpeedMult = p >= 0.22 && p < 0.80 ? 8.2 : 2.2;
    } else if (this.transitionKind === 'retreat') {
      const p = 1 - this.transitionTimer / Math.max(0.01, this.transitionDuration);
      if (p < 0.44) {
        starSpeedMult = 0.35;
      } else if (p < 0.62) {
        starSpeedMult = -9.2;
      } else {
        const t = (p - 0.62) / 0.38;
        starSpeedMult = -9.2 * Math.pow(1 - t, 1.8) + 0.8 * t;
      }
    }

    for (const star of this.stars) {
      star.y += star.sp * starSpeedMult * dt;
      if (star.y > this.height) {
        star.y = 0;
        star.x = Math.random() * this.width;
      } else if (star.y < 0) {
        star.y = this.height;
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
    if (this.moduleCooldown > 0) this.moduleCooldown = Math.max(0, this.moduleCooldown - dt);
    if (this.moduleProcFlash > 0) this.moduleProcFlash = Math.max(0, this.moduleProcFlash - dt);
    if (this.manualFireCooldown > 0) this.manualFireCooldown = Math.max(0, this.manualFireCooldown - dt);
    if (this.snipeCooldown > 0) this.snipeCooldown = Math.max(0, this.snipeCooldown - dt);
    if (this.beamActive > 0) this.beamActive = Math.max(0, this.beamActive - dt);
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    // Active Wave Advance / Sector Warp / Emergency Retreat kinematic sequence!
    if (this.transitionKind !== null) {
      this.transitionTimer = Math.max(0, this.transitionTimer - dt);
      this.transitionFxTick -= dt;
      const p = 1 - this.transitionTimer / Math.max(0.01, this.transitionDuration);
      const motion = this.getSquadronMotion();
      const nowSec = performance.now() / 1000;

      if (this.transitionKind === 'advance' || this.transitionKind === 'sectorWarp') {
        // Center formation smoothly as squadron blasts upward
        this.turretX += (this.width / 2 - this.turretX) * Math.min(1, dt * 5.2);
      } else if (this.transitionKind === 'retreat' && p >= 0.62) {
        // Entered previous wave space from the top: clear failed wave's enemies & align squadron as it descends to bottom!
        if (this.enemies.length > 0) {
          this.enemies = [];
        }
        this.turretX += (this.width / 2 - this.turretX) * Math.min(1, dt * 4.5);
      }

      for (let i = 0; i < this.drones.length; i++) {
        const drone = this.drones[i];
        const pos = this.getDronePosition(i, this.drones.length, nowSec);
        drone.x = pos.x;
        drone.y = pos.y;
        drone.maxHp = Math.round(
          getDroneMaxHp(this.state.upgrades.droneArmor, drone.tier, cleared, tdm) * achDefMult * chip.droneHpMult
        );
        if (drone.hitFlash > 0) drone.hitFlash = Math.max(0, drone.hitFlash - dt);
      }

      // Emit thruster exhaust or near-explosion critical sparks & smoke!
      if (this.transitionFxTick <= 0) {
        if (this.transitionKind === 'advance' || this.transitionKind === 'sectorWarp') {
          this.transitionFxTick = 0.04;
          const turretDrawY = this.height - 28 + motion.offsetY;
          if (turretDrawY > -30 && turretDrawY < this.height + 40 && motion.thrustUp > 0.2) {
            const trailColor = this.transitionKind === 'sectorWarp' ? '#f0abfc' : this.overclockTimer > 0 ? '#fde047' : '#38bdf8';
            this.particles.push({
              x: this.turretX + (Math.random() - 0.5) * 14 * s,
              y: turretDrawY + 14 * s,
              vx: (Math.random() - 0.5) * 26,
              vy: 190 + Math.random() * 110,
              life: 0.28,
              maxLife: 0.28,
              size: 3.4 * s,
              color: trailColor
            });
            for (const drone of this.drones) {
              if (drone.respawnTimer > 0) continue;
              const dy = drone.y + motion.offsetY;
              if (dy > -20 && dy < this.height + 20) {
                this.particles.push({
                  x: drone.x + (Math.random() - 0.5) * 6 * s,
                  y: dy + 10 * s,
                  vx: (Math.random() - 0.5) * 18,
                  vy: 165 + Math.random() * 90,
                  life: 0.22,
                  maxLife: 0.22,
                  size: 2.4 * s,
                  color: getTierStyle(drone.tier).frame
                });
              }
            }
          }
        } else if (this.transitionKind === 'retreat') {
          this.transitionFxTick = 0.06;
          const turretDrawY = this.height - 28 + motion.offsetY;
          if (p < 0.44) {
            // Near-explosion violent sparks, dark smoke, & micro-shakes!
            this.addShake(5.5, 0.08);
            this.spawnParticles(
              this.turretX + (Math.random() - 0.5) * 26 * s,
              turretDrawY + (Math.random() - 0.5) * 12 * s,
              Math.random() < 0.5 ? '#fb923c' : '#fde047',
              5
            );
            this.particles.push({
              x: this.turretX + (Math.random() - 0.5) * 22 * s,
              y: turretDrawY - 6 * s,
              vx: (Math.random() - 0.5) * 35,
              vy: -(40 + Math.random() * 45),
              life: 0.5,
              maxLife: 0.5,
              size: 4.6 * s,
              color: '#64748b'
            });
            for (const drone of this.drones) {
              if (drone.respawnTimer > 0 || Math.random() > 0.55) continue;
              this.spawnParticles(drone.x, drone.y, '#fb7185', 3);
            }
            if (Math.random() < 0.45) {
              this.sound.playTone(135 + Math.random() * 80, 0.07, 'sawtooth', 0.045);
            }
          } else if (p < 0.62 && turretDrawY < this.height + 50) {
            // Dropping out the bottom of the failed wave
            this.spawnParticles(this.turretX, turretDrawY - 12 * s, '#fb923c', 4);
            for (const drone of this.drones) {
              if (drone.respawnTimer > 0) continue;
              this.spawnParticles(drone.x, drone.y + motion.offsetY - 8 * s, '#fda4af', 2);
            }
          } else if (p >= 0.62 && turretDrawY > -20 && turretDrawY < this.height) {
            // Descending from top of previous wave down to bottom defense line (trailing smoke -> retro-brake jets!)
            if (p < 0.82) {
              this.particles.push({
                x: this.turretX + (Math.random() - 0.5) * 16 * s,
                y: turretDrawY - 12 * s,
                vx: (Math.random() - 0.5) * 24,
                vy: -(70 + Math.random() * 55),
                life: 0.34,
                maxLife: 0.34,
                size: 3.6 * s,
                color: p < 0.74 ? '#94a3b8' : '#38bdf8'
              });
            }
            if (motion.thrustUp > 0.2) {
              this.particles.push({
                x: this.turretX + (Math.random() - 0.5) * 14 * s,
                y: turretDrawY + 13 * s,
                vx: (Math.random() - 0.5) * 28,
                vy: 130 + Math.random() * 80,
                life: 0.22,
                maxLife: 0.22,
                size: 2.8 * s,
                color: '#38bdf8'
              });
            }
          }
        }
      }

      // Sweep any remaining drops automatically so nothing is lost during transition
      const pullTargetY = Math.max(40, Math.min(this.height - 28, this.height - 28 + motion.offsetY));
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const drop = this.drops[i];
        if (!drop) continue;
        drop.magnetized = true;
        const dx = this.turretX - drop.x;
        const dy = pullTargetY - drop.y;
        const dist = Math.hypot(dx, dy);
        if (!Number.isFinite(dist) || dist < 28 * s || p >= 0.72) {
          this.collectDrop(drop);
          this.drops.splice(i, 1);
          continue;
        }
        const pullSpeed = 760 * s;
        drop.x += (dx / dist) * pullSpeed * dt;
        drop.y += (dy / dist) * pullSpeed * dt;
      }

      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x < -16 || b.x > this.width + 16 || b.y < -16 || b.y > this.height + 16) {
          this.bullets.splice(i, 1);
        }
      }
      for (let i = this.interceptBeams.length - 1; i >= 0; i--) {
        this.interceptBeams[i].life -= dt;
        if (this.interceptBeams[i].life <= 0) this.interceptBeams.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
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

      // Finish transition and deploy into target wave!
      if (this.transitionTimer === 0) {
        while (this.drops.length > 0) {
          const d = this.drops.pop();
          if (d) this.collectDrop(d);
        }
        const finishedKind = this.transitionKind;
        const nextWave = this.transitionNextWave;
        this.transitionKind = null;
        this.bullets = [];
        this.enemyBullets = [];

        this.state.wave = nextWave;
        if (finishedKind !== 'retreat') {
          this.state.highestWave = Math.max(this.state.highestWave, nextWave);
          this.state.frontierWave = Math.max(this.state.frontierWave, nextWave);
        }

        if (finishedKind === 'retreat') {
          this.rebuildDefenseLayers(true);
          for (const d of this.drones) {
            d.respawnTimer = 0;
            d.hp = d.maxHp;
          }
          this.spawnWave(nextWave);
        } else if (finishedKind === 'sectorWarp') {
          const nextSec = getSectorFromWave(nextWave);
          const theme = getSectorTheme(nextSec);
          this.rebuildDefenseLayers(true);
          this.rebuildDroneUnits();
          this.startWave(nextWave);
          this.showOverlay(
            'warp',
            `ENTERING SECTOR ${nextSec}`,
            `${theme.name}（${theme.jpName}）到達 — 永続ボーナス強化!`,
            2.1
          );
          this.screenFlashColor = 'rgba(224, 242, 254, 0.36)';
          this.screenFlashTimer = 0.45;
        } else {
          this.startWave(nextWave);
        }
        saveGameState(this.state);
      }
      return;
    }

    // Touch long-press instant snipe trigger
    if (this.touchHoldActive && this.transitionKind === null) {
      this.touchHoldTimer += dt;
      if (this.touchHoldTimer >= this.touchSnipeHoldSec) {
        this.touchHoldActive = false;
        this.touchHoldFiredSnipe = true;
        if (this.snipeCooldown <= 0) {
          const sx = this.touchHoldX;
          const sy = this.touchHoldY;
          this.clickRings.push({ x: sx, y: sy, life: 0.42, maxLife: 0.42, color: '#22d3ee' });
          this.spawnParticles(sx, sy, '#67e8f9', 8);
          this.fireInstantSnipe({ x: sx, y: sy }, true);
          this.snipeCooldown = this.snipeCooldownMax;
        }
      }
    }

    // Delayed Supply UFO appearance during normal waves
    if (this.ufoPendingTimer > 0 && this.pendingBossWave === null) {
      this.ufoPendingTimer -= dt;
      if (this.ufoPendingTimer <= 0 && this.enemies.some((e) => !e.isBonus)) {
        const ufo = createSupplyUfo(this.state.wave, this.width, this.height, s);
        this.enemies.push(ufo);
        this.sound.playUfoAppear();
        this.pushFloatText({
          x: this.width / 2,
          y: Math.max(58, this.height * 0.13),
          text: 'SUPPLY UFO 接近!',
          color: '#fde047',
          life: 1.3
        });
      }
    }

    // Orbital Supply Events (W4+ normal waves, time-based 95-125s interval)
    if (
      this.state.wave >= 4 &&
      !isBossActive &&
      this.pendingBossWave === null &&
      this.meteorSpawnRemaining <= 0 &&
      this.meteors.length === 0 &&
      !this.resonanceZone
    ) {
      this.supplyEventTimer -= dt;
      if (this.supplyEventTimer <= 0 && this.enemies.some((e) => !e.isBonus)) {
        this.triggerSupplyEvent();
      }
    }

    if (this.meteorSpawnRemaining > 0) {
      this.meteorSpawnTick -= dt;
      if (this.meteorSpawnTick <= 0) {
        this.spawnMeteor();
        this.meteorSpawnRemaining -= 1;
        this.meteorSpawnTick = 1.05;
      }
    }

    for (let mi = this.meteors.length - 1; mi >= 0; mi--) {
      const m = this.meteors[mi];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.rot += m.rotSpeed * dt;
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
      if (m.x < -50 || m.x > this.width + 50 || m.y > this.height - 60) {
        this.meteors.splice(mi, 1);
      }
    }

    if (this.resonanceZone) {
      const rz = this.resonanceZone;
      rz.timer -= dt;
      rz.x += rz.vx * dt;
      if (rz.x < 18) {
        rz.x = 18;
        rz.vx = Math.abs(rz.vx);
      } else if (rz.x + rz.w > this.width - 18) {
        rz.x = this.width - 18 - rz.w;
        rz.vx = -Math.abs(rz.vx);
      }
      if (rz.timer <= 0) {
        if (rz.overclockAdded > 0 && Math.random() < 0.45) {
          this.grantCoreTickets(1, rz.x + rz.w / 2, rz.y + rz.h / 2);
        }
        this.resonanceZone = null;
      }
    }

    const target = this.getTargetEnemy(this.turretX);
    if (target) {
      const clampedX = Math.max(36, Math.min(this.width - 36, target.x));
      this.turretX += (clampedX - this.turretX) * Math.min(1, dt * 4.8);
    }

    this.fireCooldown -= dt;
    if (this.fireCooldown <= 0 && this.enemies.length > 0) {
      this.firePlayerVolley(null);
      this.fireCooldown = 1 / (getFireRate(this.state.upgrades.fireRate) * chip.fireRateMult);
    }

    // Auto Orbital Beam (unlocked via DM Research!)
    if (
      this.state.research.autoBeam >= 1 &&
      this.state.autoBeamEnabled &&
      this.beamCooldown <= 0 &&
      this.enemies.length > 0 &&
      this.pendingBossWave === null
    ) {
      this.triggerOrbitalBeam();
    }

    // Periodic Flagship Special Modules (Homing Missiles / Anti-Air EMP Pulse)
    const eqMod = this.state.equippedModule;
    const eqModLv = eqMod ? (this.state.modules[eqMod] ?? 0) : 0;
    if (eqMod && eqModLv > 0 && this.pendingBossWave === null && this.moduleCooldown <= 0) {
      if (eqMod === 'homing' && this.enemies.length > 0) {
        this.fireHomingMissiles();
        this.moduleCooldown = Math.max(0.6, getHomingStats(eqModLv).cooldown * chip.moduleCooldownMult);
      } else if (eqMod === 'emp' && (this.enemyBullets.length > 0 || this.enemies.length > 0)) {
        this.triggerEmpPulse();
        this.moduleCooldown = Math.max(1.2, getEmpStats(eqModLv).cooldown * chip.moduleCooldownMult);
      }
    }

    // Interceptor drones
    const now = performance.now() / 1000;
    for (let i = 0; i < this.drones.length; i++) {
      const drone = this.drones[i];
      drone.maxHp = Math.round(
        getDroneMaxHp(this.state.upgrades.droneArmor, drone.tier, cleared, tdm) * achDefMult * chip.droneHpMult
      );

      if (drone.hitFlash > 0) drone.hitFlash = Math.max(0, drone.hitFlash - dt);
      if (drone.boostTimer && drone.boostTimer > 0) {
        drone.boostTimer = Math.max(0, drone.boostTimer - dt);
      }

      // If abducted/hacked by a Hijacker enemy: pull beneath hacker and fire corrupted red shots at defense line!
      if (drone.hackedBy) {
        const hacker = drone.hackedBy;
        if (!this.enemies.includes(hacker) || hacker.hp <= 0) {
          this.releaseHackedDrones(hacker, true);
        } else {
          const holdX = hacker.x;
          const holdY = hacker.y + hacker.h * 0.55 + 16 * s;
          drone.x += (holdX - drone.x) * Math.min(1, dt * 8.5);
          drone.y += (holdY - drone.y) * Math.min(1, dt * 8.5);

          drone.hackFireTimer = (drone.hackFireTimer ?? 1.2) - dt;
          if (drone.hackFireTimer <= 0) {
            const isSpeed = drone.hackMode === 'speed';
            const isPower = drone.hackMode === 'power';
            const spd = (175 + Math.min(110, this.state.wave * 4.5)) * s * (isSpeed ? 1.45 : 1.05);
            const normalHp = getEnemyBulletHp(this.state.wave, false);
            const normalDmg = getEnemyBulletDamage(this.state.wave, false);
            this.pushEnemyBullet({
              kind: 'aimed',
              x: drone.x,
              y: drone.y + 8 * s,
              vx: (Math.random() - 0.5) * 26,
              vy: spd,
              hp: normalHp * (isPower ? 1.25 : 0.95),
              dmg: normalDmg * (isPower ? 1.55 : 1.12),
              color: isPower ? '#fb923c' : isSpeed ? '#22d3ee' : '#e879f9',
              r: (isPower ? 5.2 : 4.4) * Math.min(1.25, s),
              isBoss: false
            });
            drone.hackFireTimer = isSpeed ? 1.35 : 2.1;
          }
          continue;
        }
      }

      const pos = this.getDronePosition(i, this.drones.length, now);
      drone.x = pos.x;
      drone.y = pos.y;

      if (drone.respawnTimer > 0) {
        drone.respawnTimer = Math.max(0, drone.respawnTimer - dt);
        if (drone.respawnTimer === 0) {
          drone.hp = drone.maxHp;
          this.spawnParticles(drone.x, drone.y, getTierStyle(drone.tier).frame, 12);
          this.pushFloatText({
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
        drone.hp = Math.min(drone.maxHp, drone.hp + drone.maxHp * 0.03 * chip.droneRegenMult * dt);
      }

      const boostMult = (drone.boostTimer ?? 0) > 0 ? 1.5 : 1;
      drone.fireTimer -= dt * boostMult;
      if (drone.fireTimer <= 0 && (this.enemyBullets.length > 0 || this.enemies.length > 0)) {
        const prioIdx = this.getPriorityEnemyBulletIndex();
        if (prioIdx >= 0) {
          const eb = this.enemyBullets[prioIdx];
          const interceptDmg =
            getDroneInterceptDamage(
              this.state.upgrades.droneIntercept,
              this.state.totalDarkMatter,
              drone.tier,
              cleared
            ) *
            this.getOverclockMult() *
            ach.powerMult *
            chip.droneInterceptMult;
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
          this.damageEnemyBullet(prioIdx, interceptDmg, style.frame, '迎撃!');
          drone.fireTimer = Math.max(0.16, getDroneInterceptCooldown(this.state.research) * chip.droneInterceptCooldownMult);
        } else if (this.enemies.length > 0) {
          const t = this.enemies[i % this.enemies.length];
          const ang = Math.atan2(t.y - drone.y, t.x - drone.x);
          const dmg =
            getBulletDamage(this.state.upgrades.damage, this.state.totalDarkMatter, cleared) *
            DRONE_ATTACK_DAMAGE_RATIO *
            getDroneTierMultiplier(drone.tier) *
            this.getOverclockMult() *
            ach.powerMult *
            chip.droneAttackMult;
          this.bullets.push({
            x: drone.x,
            y: drone.y,
            vx: Math.cos(ang) * 470 * s,
            vy: Math.sin(ang) * 470 * s,
            dmg,
            color: getTierStyle(drone.tier).frame,
            r: (2.7 + Math.min(1.5, (drone.tier - 1) * 0.45)) * Math.min(1.3, s)
          });
          drone.fireTimer = Math.max(0.22, 0.68 * chip.droneAttackCooldownMult);
        }
      }
    }

    // Enemy march, formation traits, commander aura, boss specials & firing
    const nonBonusEnemies = this.enemies.filter((e) => !e.isBonus);
    const localW = getLocalWave(this.state.wave);
    const formationSpeedMult =
      this.lastFormation === 'swarm' ? 1.35 : this.lastFormation === 'vspear' ? 1.25 : 1;
    const formationDropMult = this.lastFormation === 'vspear' ? 1.45 : 1;
    // Commander Tactical Order (shared 8.5s cooldown across squad, W3+ only, non-stacking)
    const commanders = nonBonusEnemies.filter((e) => e.type === 'commander');
    if (this.state.wave >= 3 && commanders.length > 0) {
      this.commandOrderCooldown -= dt;
      if (this.commandOrderCooldown <= 0) {
        const issuer = commanders[Math.floor(Math.random() * commanders.length)];
        const candidates = nonBonusEnemies
          .filter((e) => !e.bossTier && e.type !== 'commander')
          .sort(
            (a, b) =>
              Math.hypot(a.x - issuer.x, a.y - issuer.y) - Math.hypot(b.x - issuer.x, b.y - issuer.y)
          )
          .slice(0, 6);
        if (candidates.length > 0) {
          const kinds: readonly CommandOrderKind[] = ['atk', 'def', 'spd'];
          const kind = kinds[Math.floor(Math.random() * kinds.length)];
          for (const ally of candidates) {
            ally.commandBuff = kind;
            ally.commandBuffTimer = 5.0;
            ally.commandSource = issuer;
          }
          const pulseColor = kind === 'atk' ? '#e879f9' : kind === 'def' ? '#818cf8' : '#fbbf24';
          const orderLabel =
            kind === 'atk' ? 'ATK ORDER! (火力+20%)' : kind === 'def' ? 'DEF ORDER! (装甲強化)' : 'SPD ORDER! (突撃加速)';
          if (this.shockwaves.length >= 14) this.shockwaves.shift();
          this.shockwaves.push({
            x: issuer.x,
            y: issuer.y,
            r: 14,
            maxR: 155 * s,
            color: pulseColor,
            life: 0.42,
            maxLife: 0.42
          });
          this.pushFloatText({
            x: issuer.x,
            y: issuer.y - issuer.h * 0.58,
            text: orderLabel,
            color: pulseColor,
            life: 1.25
          });
          this.sound.playTone(kind === 'atk' ? 620 : kind === 'def' ? 460 : 740, 0.12, 'triangle', 0.045);
          this.commandOrderCooldown = 8.5;
        } else {
          this.commandOrderCooldown = 3.0;
        }
      }
    }

    const anySpdOrder = nonBonusEnemies.some((e) => e.commandBuff === 'spd' && (e.commandBuffTimer ?? 0) > 0);
    const scoutCount = nonBonusEnemies.filter((e) => e.type === 'scout' && !e.isSplitChild).length;
    const scoutPaceBoost = 1 + Math.min(5, scoutCount) * 0.04;
    const marchSpeed =
      (32 + Math.min(72, localW * 1.4)) *
      s *
      formationSpeedMult *
      scoutPaceBoost *
      (anySpdOrder ? 1.15 : 1) *
      (nonBonusEnemies.length <= 3 ? 1.4 : 1);
    let hitEdge = false;
    const maxEnemyBullets = isBossActive
      ? Math.min(24, 8 + Math.floor(this.state.wave * 0.6))
      : Math.min(36, 5 + Math.floor(this.state.wave * 1.1));
    const waveFactor = Math.max(0.42, Math.pow(0.985, Math.min(80, this.state.wave - 1)));

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      if (enemy.commandBuffTimer && enemy.commandBuffTimer > 0) {
        enemy.commandBuffTimer = Math.max(0, enemy.commandBuffTimer - dt);
        if (enemy.commandBuffTimer === 0) {
          enemy.commandBuff = undefined;
          enemy.commandSource = null;
        }
      }

      // Bonus Supply UFO flies horizontally across the top and despawns off-screen
      if (enemy.isBonus) {
        enemy.x += (enemy.vx ?? 80) * dt;
        if (enemy.x < -60 * s || enemy.x > this.width + 60 * s) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // CIWS Interceptor enemy: wide point-defense dome (148*s) & rapid 0.45s intercept!
      if (enemy.type === 'interceptor') {
        enemy.interceptCooldown = Math.max(0, (enemy.interceptCooldown ?? 0.35) - dt);
        if (enemy.interceptCooldown <= 0 && this.bullets.length > 0) {
          const ciwsRange = 148 * s;
          let targetIdx = -1;
          let bestDist = ciwsRange;
          for (let bi = 0; bi < this.bullets.length; bi++) {
            const pb = this.bullets[bi];
            // Never intercept manual click snipe shots (antiAir) so manual sniping always feels reliable
            if (pb.antiAir) continue;
            if (pb.y < enemy.y - 36 * s) continue;
            const d = Math.hypot(pb.x - enemy.x, pb.y - enemy.y);
            if (d < bestDist) {
              bestDist = d;
              targetIdx = bi;
            }
          }
          if (targetIdx !== -1) {
            const pb = this.bullets[targetIdx];
            this.bullets.splice(targetIdx, 1);
            this.interceptBeams.push({
              x1: enemy.x,
              y1: enemy.y + enemy.h * 0.25,
              x2: pb.x,
              y2: pb.y,
              color: '#f43f5e',
              life: 0.11,
              maxLife: 0.11
            });
            this.spawnParticles(pb.x, pb.y, '#fda4af', 6);
            if (Math.random() < 0.35) {
              this.pushFloatText({
                x: pb.x,
                y: pb.y - 6,
                text: 'CIWS!',
                color: '#fda4af',
                life: 0.52
              });
            }
            this.sound.playTone(980, 0.035, 'square', 0.025);
            enemy.interceptCooldown = 0.45;
          }
        }
      }

      // Hijacker enemy: abducts & corrupts a friendly drone with 4 special hack modes (or shutdown)!
      if (enemy.type === 'hacker') {
        const heldDrone = this.drones.find((d) => d.hackedBy === enemy);
        if (heldDrone) {
          enemy.hackHoldTimer = Math.max(0, (enemy.hackHoldTimer ?? 10) - dt);
          if (enemy.hackHoldTimer <= 0) {
            this.releaseHackedDrones(enemy, false);
            enemy.hackCooldown = 8.5;
          }
        } else if (enemy.hackCastTimer !== undefined && enemy.hackCastTimer > 0) {
          enemy.hackCastTimer -= dt;
          const tIdx = enemy.hackTargetDroneIdx ?? -1;
          const targetDrone = this.drones[tIdx];
          if (!targetDrone || targetDrone.respawnTimer > 0 || targetDrone.hackedBy) {
            enemy.hackCastTimer = undefined;
            enemy.hackTargetDroneIdx = undefined;
            enemy.hackCooldown = 4.0;
          } else if (enemy.hackCastTimer <= 0) {
            enemy.hackCastTimer = undefined;
            enemy.hackTargetDroneIdx = undefined;
            const modes: readonly HackMode[] = ['power', 'speed', 'armor', 'shutdown'];
            const mode = modes[Math.floor(Math.random() * modes.length)];
            if (mode === 'shutdown') {
              targetDrone.hp = 0;
              targetDrone.respawnTimer = 6.0;
              this.spawnParticles(targetDrone.x, targetDrone.y, '#94a3b8', 16);
              this.pushFloatText({
                x: targetDrone.x,
                y: targetDrone.y - 12,
                text: 'SYSTEM SHUTDOWN! (6s)',
                color: '#cbd5e1',
                life: 1.35
              });
              this.sound.playGlitchWarning();
              enemy.hackCooldown = 8.0;
            } else {
              targetDrone.hackedBy = enemy;
              targetDrone.hackMode = mode;
              targetDrone.hackFireTimer = 0.9;
              enemy.hackMode = mode;
              enemy.hackHoldTimer = 10.0;
              const tag =
                mode === 'power'
                  ? '出力暴走ハック!'
                  : mode === 'speed'
                    ? '高速連射ハック!'
                    : '装甲転用ハック!';
              this.spawnParticles(targetDrone.x, targetDrone.y, '#e879f9', 18);
              this.pushFloatText({
                x: enemy.x,
                y: enemy.y - enemy.h * 0.55,
                text: `HIJACKED: ${tag}`,
                color: '#f0abfc',
                life: 1.45
              });
              this.sound.playGlitchWarning();
            }
          }
        } else {
          enemy.hackCooldown = Math.max(0, (enemy.hackCooldown ?? 4.0) - dt);
          if (enemy.hackCooldown <= 0) {
            const freeIndices: number[] = [];
            let hackedCount = 0;
            for (let di = 0; di < this.drones.length; di++) {
              const d = this.drones[di];
              if (d.hackedBy) hackedCount += 1;
              else if (d.respawnTimer <= 0) freeIndices.push(di);
            }
            const totalAlive = freeIndices.length + hackedCount;
            const maxHacked = Math.min(2, Math.max(0, totalAlive - 1));
            if (freeIndices.length > 0 && hackedCount < maxHacked) {
              const chosen = freeIndices[Math.floor(Math.random() * freeIndices.length)];
              enemy.hackTargetDroneIdx = chosen;
              enemy.hackCastTimer = 2.0;
              enemy.hackCastDuration = 2.0;
              this.sound.playSniperLock();
            } else {
              enemy.hackCooldown = 3.0;
            }
          }
        }
      }

      // Glitch Anomaly erratic behaviors (Warp teleport / Giant glitch fan volley)
      if (enemy.anomalyKind && enemy.anomalyTimer !== undefined) {
        enemy.anomalyTimer -= dt;
        if (enemy.anomalyTimer <= 0) {
          if (enemy.anomalyKind === 'warp') {
            this.spawnParticles(enemy.x, enemy.y, '#22d3ee', 12);
            const nextX = Math.max(
              enemy.w / 2 + 28,
              Math.min(this.width - enemy.w / 2 - 28, 40 + Math.random() * (this.width - 80))
            );
            const nextY = Math.max(60, Math.min(this.height * 0.42, enemy.y + (Math.random() - 0.5) * 60 * s));
            enemy.x = nextX;
            enemy.y = nextY;
            this.spawnParticles(enemy.x, enemy.y, '#e879f9', 14);
            this.pushFloatText({
              x: enemy.x,
              y: enemy.y - enemy.h * 0.55,
              text: 'GLITCH WARP!',
              color: '#67e8f9',
              life: 0.75
            });
            // Fire erratic 3-way glitch shot
            if (this.enemyBullets.length < maxEnemyBullets) {
              const targetPt = this.getAimTarget();
              const baseAng = Math.atan2(targetPt.y - enemy.y, targetPt.x - enemy.x);
              const spd = (175 + Math.min(120, this.state.wave * 4.5)) * s;
              const hp = getEnemyBulletHp(this.state.wave, false) * 1.1;
              const dmg = getEnemyBulletDamage(this.state.wave, false) * 0.9;
              for (const off of [-0.26, 0, 0.26]) {
                this.pushEnemyBullet({
                  kind: 'aimed',
                  x: enemy.x,
                  y: enemy.y + enemy.h * 0.4,
                  vx: Math.cos(baseAng + off) * spd,
                  vy: Math.sin(baseAng + off) * spd,
                  hp,
                  dmg,
                  color: '#e879f9',
                  r: 4.8 * Math.min(1.25, s),
                  isBoss: false
                });
              }
            }
            enemy.anomalyTimer = 3.1;
          } else if (enemy.anomalyKind === 'giant') {
            // Giant anomaly fires wide 5-way magenta glitch fan
            if (this.enemyBullets.length < maxEnemyBullets) {
              const spd = (165 + Math.min(115, this.state.wave * 4.2)) * s;
              const hp = getEnemyBulletHp(this.state.wave, false) * 1.3;
              const dmg = getEnemyBulletDamage(this.state.wave, false) * 1.05;
              for (const off of [-0.42, -0.21, 0, 0.21, 0.42]) {
                const ang = Math.PI / 2 + off;
                this.pushEnemyBullet({
                  kind: 'bossSpread',
                  x: enemy.x,
                  y: enemy.y + enemy.h * 0.45,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  hp,
                  dmg,
                  color: '#f0abfc',
                  r: 5.2 * Math.min(1.3, s),
                  isBoss: false
                });
              }
              this.spawnParticles(enemy.x, enemy.y + enemy.h * 0.4, '#e879f9', 10);
            }
            enemy.anomalyTimer = 3.6;
          } else {
            enemy.anomalyTimer = 4.0;
          }
        }
      }

      // Boss special ability 1: Valkyrie Assault periodic boost-step dash!
      if (enemy.type === 'miniBossAssault' && enemy.dashCooldown !== undefined) {
        enemy.dashCooldown -= dt;
        if (enemy.dashCooldown <= 0) {
          const dir = enemy.x > this.width / 2 ? -1 : 1;
          enemy.dashVx = dir * (270 + (enemy.phase === 2 ? 70 : 0)) * s;
          enemy.dashCooldown = enemy.phase === 2 ? 3.2 : 4.4;
          this.spawnParticles(enemy.x, enemy.y, '#22d3ee', 12);
          this.pushFloatText({
            x: enemy.x,
            y: enemy.y - enemy.h * 0.6,
            text: 'BOOST!',
            color: '#67e8f9',
            life: 0.75
          });
        }
      }
      if (enemy.dashVx && Math.abs(enemy.dashVx) > 4) {
        enemy.x += enemy.dashVx * dt;
        enemy.dashVx *= Math.pow(0.18, dt);
        enemy.x = Math.max(enemy.w / 2 + 20, Math.min(this.width - enemy.w / 2 - 20, enemy.x));
      }

      // Boss special ability 2: Aegis Juggernaut periodic Fortress Phase Shield (-45% dmg for 3.5s)
      if (enemy.type === 'midBoss' && enemy.shieldCooldown !== undefined) {
        if ((enemy.shieldTimer ?? 0) > 0) {
          enemy.shieldTimer = Math.max(0, (enemy.shieldTimer ?? 0) - dt);
        } else {
          enemy.shieldCooldown -= dt;
          if (enemy.shieldCooldown <= 0) {
            enemy.shieldTimer = 3.5;
            enemy.shieldCooldown = enemy.phase === 2 ? 8.5 : 10.5;
            this.sound.playTone(320, 0.2, 'triangle', 0.06);
            this.pushFloatText({
              x: enemy.x,
              y: enemy.y - enemy.h * 0.62,
              text: 'FORTRESS SHIELD!',
              color: '#fde047',
              life: 1.1
            });
          }
        }
      }

      // Boss special ability 3: Ark Leviathan Phase 2+ Gravity Pulse shockwave!
      if (enemy.type === 'grandBoss' && (enemy.phase ?? 1) >= 2 && enemy.gravityCooldown !== undefined) {
        enemy.gravityCooldown -= dt;
        if (enemy.gravityCooldown <= 0) {
          enemy.gravityCooldown = enemy.phase === 3 ? 6.0 : 8.2;
          if (this.shockwaves.length >= 14) this.shockwaves.shift();
          this.shockwaves.push({
            x: enemy.x,
            y: enemy.y,
            r: 20,
            maxR: Math.max(this.width, this.height) * 0.72,
            color: '#f43f5e',
            life: 0.55,
            maxLife: 0.55
          });
          this.addShake(6, 0.24);
          this.sound.playEmpPulse();
          this.pushFloatText({
            x: enemy.x,
            y: enemy.y + enemy.h * 0.55,
            text: 'GRAVITY PULSE!',
            color: '#fda4af',
            life: 1.15
          });
          // Minor shockwave damage to defense line
          const pulseDmg = getEnemyBulletDamage(this.state.wave, 'grand') * 0.85;
          if (this.damageDefenseLine(pulseDmg, this.width / 2, '重力波')) {
            return;
          }
        }
      }

      const speedMult = enemy.type === 'miniBossAssault' ? 1.65 : enemy.bossTier === 'grand' ? 0.65 : 1;
      enemy.x += this.fleetDir * marchSpeed * speedMult * dt;
      if (enemy.x < enemy.w / 2 + 18 || enemy.x > this.width - enemy.w / 2 - 18) {
        hitEdge = true;
      }

      if (enemy.wingAngle !== undefined) {
        enemy.wingAngle += dt * (enemy.phase === 3 ? 4.2 : enemy.phase === 2 ? 2.6 : 1.5);
      }

      // Carrier / Grand Boss Phase 2+ minion summoning (capped at 4 alive / 12 total per fight)
      if (
        enemy.summonTimer !== undefined &&
        (enemy.type === 'miniBossCarrier' || (enemy.type === 'grandBoss' && (enemy.phase ?? 1) >= 2))
      ) {
        enemy.summonTimer -= dt;
        if (enemy.summonTimer <= 0) {
          const aliveMinions = this.enemies.filter((e) => e.isSplitChild).length;
          const totalSummoned = enemy.summonsDone ?? 0;
          if (aliveMinions < 4 && totalSummoned < 12) {
            const spawned = createCarrierMinions(enemy, this.state.wave, s, this.width);
            const allowed = Math.min(spawned.length, 4 - aliveMinions, 12 - totalSummoned);
            for (let k = 0; k < allowed; k++) {
              this.enemies.push(spawned[k]);
              this.totalWaveEnemies += 1;
            }
            enemy.summonsDone = totalSummoned + allowed;
            this.spawnParticles(enemy.x, enemy.y + enemy.h * 0.4, '#e879f9', 14);
            this.sound.playTone(540, 0.08, 'triangle', 0.045);
          }
          enemy.summonTimer = (enemy.phase ?? 1) >= 2 ? 4.8 : 6.4;
        }
      }

      // Active burst volley continuation
      if (enemy.burstRemaining && enemy.burstRemaining > 0) {
        enemy.burstCooldown = (enemy.burstCooldown ?? 0) - dt;
        if (enemy.burstCooldown <= 0) {
          if (this.enemyBullets.length < maxEnemyBullets) {
            const baseSpd = (165 + Math.min(130, this.state.wave * 5.2)) * s;
            const targetPt = this.getAimTarget();
            const ang = Math.atan2(targetPt.y - enemy.y, targetPt.x - enemy.x);
            const isBoss = Boolean(enemy.bossTier);
            const hp = getEnemyBulletHp(this.state.wave, enemy.bossTier ?? false) * (isBoss ? 0.78 : 0.75);
            const dmg = getEnemyBulletDamage(this.state.wave, enemy.bossTier ?? false) * (isBoss ? 0.72 : 0.65);
            this.pushEnemyBullet({
              kind: 'burst',
              x: enemy.x,
              y: enemy.y + enemy.h * 0.44,
              vx: Math.cos(ang) * baseSpd * 1.08,
              vy: Math.sin(ang) * baseSpd * 1.08,
              hp,
              dmg,
              color: isBoss ? '#22d3ee' : '#38bdf8',
              r: (isBoss ? 5.0 : 4.2) * Math.min(1.25, s),
              isBoss
            });
          }
          enemy.burstRemaining -= 1;
          enemy.burstCooldown = 0.2;
        }
      }

      // Active sniper/midBoss telegraph countdown
      if (enemy.aimTimer !== undefined && enemy.aimTimer > 0) {
        enemy.aimTimer -= dt;
        if (enemy.aimTimer <= 0) {
          enemy.aimTimer = undefined;
          if (this.enemyBullets.length < maxEnemyBullets) {
            this.fireTelegraphedShot(enemy);
          }
        }
        continue;
      }

      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0) {
        if (this.enemyBullets.length < maxEnemyBullets) {
          this.fireEnemyShot(enemy);
        }
        let baseInterval = 5.6;
        if (enemy.bossTier === 'grand') {
          baseInterval = enemy.phase === 3 ? 1.55 : enemy.phase === 2 ? 1.7 : 1.85;
        } else if (enemy.bossTier === 'mid') {
          baseInterval = enemy.phase === 2 ? 1.5 : 1.9;
        } else if (enemy.type === 'miniBossAssault') {
          baseInterval = enemy.phase === 2 ? 1.35 : 1.8;
        } else if (enemy.type === 'miniBossCarrier') {
          baseInterval = enemy.phase === 2 ? 1.6 : 1.95;
        } else if (enemy.type === 'miniBossBuster') {
          baseInterval = enemy.phase === 2 ? 1.75 : 2.1;
        } else if (enemy.type === 'commander') {
          baseInterval = 4.2;
        } else if (enemy.type === 'sniper') {
          baseInterval = 6.2;
        } else if (enemy.type === 'aegis') {
          baseInterval = 7.4;
        } else if (enemy.type === 'interceptor') {
          baseInterval = 6.8;
        } else if (enemy.type === 'striker') {
          baseInterval = 3.6;
        } else if (enemy.type === 'scout' && !enemy.isSplitChild) {
          baseInterval = 4.6;
        } else if (enemy.isSplitChild) {
          baseInterval = 3.2;
        }
        const pincerBonus =
          this.lastFormation === 'pincer' && (enemy.type === 'sniper' || enemy.type === 'commander') ? 0.8 : 1;
        const cmdBonus = enemy.commandBuff === 'atk' || enemy.commandBuff === 'spd' ? 0.8 : 1;
        enemy.fireTimer = baseInterval * waveFactor * pincerBonus * cmdBonus * (0.76 + Math.random() * 0.48);
      }
    }

    if (hitEdge) {
      this.fleetDir *= -1;
      for (const enemy of this.enemies) {
        if (enemy.isBonus) continue;
        enemy.x = Math.max(enemy.w / 2 + 18, Math.min(this.width - enemy.w / 2 - 18, enemy.x));
        enemy.y += (enemy.bossTier ? 8 : 14 * formationDropMult) * s;
      }
    }

    const activeFrontIdx = this.getFrontActiveLayerIndex();
    const activeFrontY = this.getLayerY(Math.max(0, activeFrontIdx));
    if (this.enemies.some((enemy) => !enemy.isBonus && enemy.y + enemy.h / 2 >= activeFrontY)) {
      this.triggerWaveRetreat('防衛ライン突破');
      return;
    }

    // Enemy bullets update, cluster split, drone hits, and defense line impacts
    const droneHitRadius = 14 * s;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i];
      if (!eb) continue;
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.hitFlash > 0) eb.hitFlash = Math.max(0, eb.hitFlash - dt);

      // Cluster orb splits into 2 lighter child projectiles at mid-screen
      if (eb.kind === 'cluster' && eb.splitY !== undefined && eb.y >= eb.splitY) {
        const baseSpd = Math.hypot(eb.vx, eb.vy) * 1.18;
        this.spawnParticles(eb.x, eb.y, '#e879f9', 8);
        this.enemyBullets.splice(i, 1);
        for (const off of [-0.3, 0.3]) {
          const ang = Math.PI / 2 + off;
          this.pushEnemyBullet({
            kind: 'clusterChild',
            x: eb.x,
            y: eb.y,
            vx: Math.cos(ang) * baseSpd,
            vy: Math.sin(ang) * baseSpd,
            hp: eb.maxHp * 0.34,
            dmg: eb.dmg * 0.46,
            color: '#f0abfc',
            r: 4.0 * Math.min(1.2, s),
            isBoss: eb.isBoss
          });
        }
        continue;
      }

      let hitDrone = false;
      for (const drone of this.drones) {
        if (drone.respawnTimer > 0 || drone.hackedBy) continue;
        if (Math.hypot(eb.x - drone.x, eb.y - drone.y) < droneHitRadius + eb.r) {
          const droneDmg =
            eb.kind === 'sniper' ? Math.max(eb.dmg * 1.45, drone.maxHp * 0.35) : eb.dmg;
          this.damageDrone(drone, droneDmg);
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
        if (eb.kind === 'sniper') {
          const jamSec = Math.max(0.8, Number((3.5 * chip.regenJamMult).toFixed(1)));
          this.shieldRegenJamTimer = jamSec;
          this.pushFloatText({
            x: eb.x,
            y: curFrontY - 26,
            text: `回復阻害 ${jamSec}s!`,
            color: '#fb923c',
            life: 1.15
          });
        }
        if (this.damageDefenseLine(eb.dmg, eb.x, 'SHIELD')) {
          return;
        }
        continue;
      }

      if (eb.x < -28 || eb.x > this.width + 28 || eb.y > this.height + 28) {
        this.enemyBullets.splice(i, 1);
      }
    }

    // Material drops
    const turretY = this.height - 28;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      if (!drop) continue;
      drop.bobPhase += dt * 4;

      if (drop.magnetized) {
        const dx = this.turretX - drop.x;
        const dy = turretY - drop.y;
        const dist = Math.hypot(dx, dy);
        if (!Number.isFinite(dist) || dist < 22 * s) {
          this.collectDrop(drop);
          this.drops.splice(i, 1);
          continue;
        }
        const pullSpeed = 560 * s;
        drop.x += (dx / dist) * pullSpeed * dt;
        drop.y += (dy / dist) * pullSpeed * dt;
      } else {
        drop.vx *= 0.96;
        drop.vy = Math.min(72 * s, drop.vy + 130 * dt);
        drop.x = Math.max(20, Math.min(this.width - 20, drop.x + drop.vx * dt));
        drop.y += drop.vy * dt;

        // Quantum Magnet research: auto-pull drop once it finishes its initial pop arc!
        if (this.state.research.autoMagnet >= 1 && drop.vy > 12) {
          drop.magnetized = true;
        }

        if (drop.y >= activeFrontY - 4) {
          this.collectDrop(drop);
          this.drops.splice(i, 1);
        }
      }
    }

    // Player & Drone bullets
    const t1InterceptDmg =
      getDroneInterceptDamage(this.state.upgrades.droneIntercept, this.state.totalDarkMatter, 1, cleared) *
      this.getOverclockMult();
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

      if (this.meteors.length > 0) {
        let hitMeteor = false;
        for (let mi = this.meteors.length - 1; mi >= 0; mi--) {
          const m = this.meteors[mi];
          if (Math.hypot(b.x - m.x, b.y - m.y) < m.r + b.r + 4) {
            this.damageMeteor(mi, b.dmg);
            this.bullets.splice(i, 1);
            hitMeteor = true;
            break;
          }
        }
        if (hitMeteor) continue;
      }

      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const enemy = this.enemies[j];
        if (Math.abs(b.x - enemy.x) < enemy.w * 0.55 + b.r && Math.abs(b.y - enemy.y) < enemy.h * 0.55 + b.r) {
          const hitX = enemy.x;
          const hitY = enemy.y;
          if (this.damageEnemy(enemy, b.dmg, Boolean(b.isCrit), b.volleyId)) {
            this.handleEnemyKilled(j);
          }
          this.triggerOnHitModule(hitX, hitY, b.dmg, enemy);
          this.bullets.splice(i, 1);
          break;
        }
      }
    }

    // Homing Missiles update & detonation
    for (let i = this.homingMissiles.length - 1; i >= 0; i--) {
      const m = this.homingMissiles[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.homingMissiles.splice(i, 1);
        continue;
      }

      // Steer smoothly toward nearest enemy (or UFO!)
      if (this.enemies.length > 0) {
        let best = this.enemies[0];
        let bestDist = Math.hypot(best.x - m.x, best.y - m.y);
        for (let k = 1; k < this.enemies.length; k++) {
          const cand = this.enemies[k];
          const d = Math.hypot(cand.x - m.x, cand.y - m.y);
          if (d < bestDist) {
            bestDist = d;
            best = cand;
          }
        }
        const desiredAng = Math.atan2(best.y - m.y, best.x - m.x);
        const speed = 420 * s;
        const turn = Math.min(1, dt * 7.5);
        m.vx += (Math.cos(desiredAng) * speed - m.vx) * turn;
        m.vy += (Math.sin(desiredAng) * speed - m.vy) * turn;
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      if (Math.random() < 0.45 && this.particles.length < 260) {
        this.particles.push({
          x: m.x,
          y: m.y,
          vx: -m.vx * 0.12 + (Math.random() - 0.5) * 20,
          vy: -m.vy * 0.12 + (Math.random() - 0.5) * 20,
          life: 0.22,
          maxLife: 0.22,
          size: 2.2 * s,
          color: m.color
        });
      }

      let hit = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const enemy = this.enemies[j];
        if (Math.abs(m.x - enemy.x) < enemy.w * 0.58 + 7 && Math.abs(m.y - enemy.y) < enemy.h * 0.58 + 7) {
          this.spawnParticles(m.x, m.y, m.color, 10);
          if (this.damageEnemy(enemy, m.dmg)) {
            this.handleEnemyKilled(j);
          }
          this.homingMissiles.splice(i, 1);
          hit = true;
          break;
        }
      }
      if (hit) continue;
      if (m.x < -40 || m.x > this.width + 40 || m.y < -40 || m.y > this.height + 40) {
        this.homingMissiles.splice(i, 1);
      }
    }

    // Wave clear check (ignore bonus Supply UFO so wave never stalls waiting for it)
    const remainingCombatEnemies = this.enemies.some((e) => !e.isBonus);
    if (!remainingCombatEnemies && this.pendingBossWave === null && this.transitionKind === null) {
      const clearedWave = this.state.wave;
      const bossTier = getBossTierForWave(clearedWave);
      const clearedSector = getSectorFromWave(clearedWave);
      const nextWave = clearedWave + 1;

      // Clear stray bonus UFOs & enemy bullets, and magnetize all drops for satisfying sweep
      this.enemies = [];
      this.enemyBullets = [];
      this.ufoPendingTimer = -1;
      for (const d of this.drops) d.magnetized = true;

      // Repair 1 broken defense layer or heal front layer by 35%
      const firstBroken = this.layers.find((l) => l.hp <= 0);
      if (firstBroken) {
        firstBroken.hp = Math.round(firstBroken.maxHp * 0.6);
        firstBroken.flash = 0.25;
      } else if (this.layers.length > 0) {
        const topLayer = this.layers[this.layers.length - 1];
        topLayer.hp = Math.min(topLayer.maxHp, topLayer.hp + topLayer.maxHp * 0.35);
      }

      if (this.state.waveHold) {
        // Defense farming mode: stay on clearedWave and immediately deploy next squad without advancing
        this.sound.playWaveClear();
        this.screenFlashColor = 'rgba(56, 189, 248, 0.14)';
        this.screenFlashTimer = 0.24;
        this.pushFloatText({
          x: this.width / 2,
          y: this.height * 0.42,
          text: `防衛周回クリア! S${clearedSector}-W${getLocalWave(clearedWave)} 再展開`,
          color: '#7dd3fc',
          life: 1.15
        });
        this.startWave(clearedWave);
        saveGameState(this.state);
        return;
      }

      if (bossTier === 'grand') {
        // SECTOR CLEARED! Squadron blasts upward into hyper-warp to Sector + 1!
        this.state.highestSectorCleared = Math.max(this.state.highestSectorCleared, clearedSector);
        const nextSec = getSectorFromWave(nextWave);
        const nextTheme = getSectorTheme(nextSec);

        this.transitionKind = 'sectorWarp';
        this.transitionDuration = SECTOR_WARP_SECONDS;
        this.transitionTimer = SECTOR_WARP_SECONDS;
        this.transitionNextWave = nextWave;
        this.transitionFxTick = 0;

        this.sound.playSectorWarp();
        this.screenFlashColor = 'rgba(255, 255, 255, 0.55)';
        this.screenFlashTimer = 0.65;
        this.showOverlay(
          'warp',
          `SECTOR ${clearedSector} CLEARED!`,
          `HYPER-WARP → SECTOR ${nextSec}: ${nextTheme.name}`,
          SECTOR_WARP_SECONDS
        );
        saveGameState(this.state);
      } else {
        // Normal / Sub-Boss / Mid-Boss clear: Squadron ignites thrusters & flies upward to next wave!
        this.transitionKind = 'advance';
        this.transitionDuration = WAVE_ADVANCE_SECONDS;
        this.transitionTimer = WAVE_ADVANCE_SECONDS;
        this.transitionNextWave = nextWave;
        this.transitionFxTick = 0;

        if (bossTier) {
          this.sound.playBossDefeat();
        } else {
          this.sound.playWaveClear();
        }
        this.sound.playAdvanceThrust();
        this.screenFlashColor =
          bossTier === 'mid'
            ? 'rgba(245, 158, 11, 0.28)'
            : bossTier === 'mini'
              ? 'rgba(250, 204, 21, 0.24)'
              : 'rgba(56, 189, 248, 0.18)';
        this.screenFlashTimer = 0.38;

        const nextSec = getSectorFromWave(nextWave);
        const nextLw = getLocalWave(nextWave);
        const nextBossTier = getBossTierForWave(nextWave);
        const nextTag =
          nextBossTier === 'grand'
            ? '大ボス決戦宙域へ突入!'
            : nextBossTier === 'mid'
              ? '中ボス宙域へ突入!'
              : nextBossTier === 'mini'
                ? '小ボス宙域へ突入!'
                : `S${nextSec}-W${nextLw} へ前進!`;

        this.showOverlay(
          'clear',
          bossTier === 'mid'
            ? 'MID-BOSS DEFEATED!'
            : bossTier === 'mini'
              ? 'SUB-BOSS DEFEATED!'
              : `WAVE ${getLocalWave(clearedWave)} CLEAR!`,
          `SQUADRON ADVANCING → ${nextTag}`,
          WAVE_ADVANCE_SECONDS
        );
        saveGameState(this.state);
      }
      return;
    }

    for (let i = this.interceptBeams.length - 1; i >= 0; i--) {
      this.interceptBeams[i].life -= dt;
      if (this.interceptBeams[i].life <= 0) this.interceptBeams.splice(i, 1);
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dt;
      if (this.lightningArcs[i].life <= 0) this.lightningArcs.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.r = sw.maxR * (1 - Math.pow(1 - t, 2.2));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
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

  private drawSectorBackground(): void {
    const ctx = this.ctx;
    const sector = getSectorFromWave(this.state.wave);
    const theme = getSectorTheme(sector);
    const isWarping = this.transitionKind === 'sectorWarp';
    const isAdvancing = this.transitionKind === 'advance';

    const grad = ctx.createLinearGradient(0, 0, 0, this.height);
    grad.addColorStop(0, theme.bgTop);
    grad.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(-12, -12, this.width + 24, this.height + 24);

    // Sector-specific ambient cyber/orbital pattern
    ctx.save();
    ctx.strokeStyle = theme.gridColor;
    ctx.lineWidth = 1;
    const scroll = (this.bgTime * 22) % 48;

    if (theme.pattern === 'grid') {
      ctx.beginPath();
      for (let x = 0; x <= this.width; x += 54) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
      }
      for (let y = scroll; y <= this.height; y += 48) {
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y);
      }
      ctx.stroke();
    } else if (theme.pattern === 'nebula') {
      const glow = ctx.createRadialGradient(
        this.width * 0.5,
        this.height * 0.3,
        20,
        this.width * 0.5,
        this.height * 0.3,
        this.width * 0.6
      );
      glow.addColorStop(0, 'rgba(52, 211, 153, 0.14)');
      glow.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.beginPath();
      for (let x = 24; x < this.width; x += 48) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
      }
      ctx.stroke();
    } else if (theme.pattern === 'solar') {
      const glow = ctx.createRadialGradient(
        this.width * 0.5,
        0,
        10,
        this.width * 0.5,
        0,
        this.height * 0.75
      );
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.18)');
      glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.beginPath();
      for (let y = (this.height - scroll) % 42; y <= this.height; y += 42) {
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y);
      }
      ctx.stroke();
    } else if (theme.pattern === 'hex') {
      const pulse = 0.08 + 0.04 * Math.sin(this.bgTime * 2);
      ctx.strokeStyle = `rgba(192, 132, 252, ${pulse})`;
      const r = 34;
      const dx = r * 1.75;
      const dy = r * 1.5;
      ctx.beginPath();
      for (let row = -1; row < this.height / dy + 2; row++) {
        for (let col = -1; col < this.width / dx + 2; col++) {
          const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2);
          const cy = row * dy + (scroll % dy);
          for (let k = 0; k < 6; k++) {
            const ang = (Math.PI / 3) * k - Math.PI / 6;
            const px = cx + Math.cos(ang) * r * 0.85;
            const py = cy + Math.sin(ang) * r * 0.85;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        }
      }
      ctx.stroke();
    } else {
      ctx.beginPath();
      for (let d = -this.height; d < this.width + this.height; d += 56) {
        ctx.moveTo(d, 0);
        ctx.lineTo(d + this.height * 0.5, this.height);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(this.width * 0.5, this.height * 0.25, 90 + Math.sin(this.bgTime * 2.2) * 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Stars (stretch into streaks during sector hyper-warp, wave advance, or rainbow OVERCLOCK!)
    const isOverclock = this.overclockTimer > 0;
    const ocHue = (this.bgTime * 210) % 360;
    for (let idx = 0; idx < this.stars.length; idx++) {
      const star = this.stars[idx];
      ctx.fillStyle = isOverclock
        ? `hsla(${(ocHue + idx * 19) % 360}, 95%, 68%, ${Math.min(1, star.a + 0.28)})`
        : `rgba(${theme.starColor},${star.a})`;
      if (isWarping) {
        ctx.fillRect(star.x, star.y, star.r * 1.15, star.sp * 0.95 + 20);
      } else if (isAdvancing) {
        const p = 1 - this.transitionTimer / Math.max(0.01, this.transitionDuration);
        const streak = p >= 0.22 && p < 0.80 ? star.sp * 0.38 + 8 : star.r;
        ctx.fillRect(star.x, star.y, star.r, streak);
      } else if (this.transitionKind === 'retreat') {
        const p = 1 - this.transitionTimer / Math.max(0.01, this.transitionDuration);
        const streak = p >= 0.44 && p < 0.88 ? star.sp * 0.42 + 9 : star.r;
        ctx.fillRect(star.x, star.y, star.r, streak);
      } else if (isOverclock) {
        const streak = star.sp * 0.68 + 16;
        ctx.fillRect(star.x, star.y, star.r * 1.15, streak);
      } else {
        ctx.fillRect(star.x, star.y, star.r, star.r);
      }
    }

    // OVERCLOCK peripheral rainbow speed lines & prismatic edge aura
    if (isOverclock) {
      const pulse = 0.74 + 0.26 * Math.sin(this.bgTime * 8.5);
      const edgeW = Math.min(82, this.width * 0.14);
      const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
      leftGrad.addColorStop(0, `hsla(${ocHue}, 95%, 62%, ${0.24 * pulse})`);
      leftGrad.addColorStop(1, `hsla(${ocHue}, 95%, 62%, 0)`);
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, 0, edgeW, this.height);

      const rightHue = (ocHue + 140) % 360;
      const rightGrad = ctx.createLinearGradient(this.width, 0, this.width - edgeW, 0);
      rightGrad.addColorStop(0, `hsla(${rightHue}, 95%, 62%, ${0.24 * pulse})`);
      rightGrad.addColorStop(1, `hsla(${rightHue}, 95%, 62%, 0)`);
      ctx.fillStyle = rightGrad;
      ctx.fillRect(this.width - edgeW, 0, edgeW, this.height);

      ctx.save();
      ctx.lineWidth = 1.9;
      const lineCount = 12;
      for (let i = 0; i < lineCount; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const inset = 8 + (i % 6) * 10;
        const lx = side === 1 ? inset : this.width - inset;
        const speed = 780 + (i % 3) * 210;
        const ly = ((this.bgTime * speed + i * 97) % (this.height + 110)) - 55;
        const len = 36 + (i % 3) * 18;
        ctx.strokeStyle = `hsla(${(ocHue + i * 32) % 360}, 98%, 68%, ${0.48 * pulse})`;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly + len);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawThrusterFlame(
    cx: number,
    cy: number,
    width: number,
    length: number,
    outerColor: string,
    direction: 1 | -1
  ): void {
    const ctx = this.ctx;
    const flicker = 0.82 + Math.random() * 0.38;
    const len = length * flicker * direction;

    ctx.fillStyle = outerColor;
    ctx.beginPath();
    ctx.moveTo(cx - width, cy);
    ctx.lineTo(cx + width, cy);
    ctx.lineTo(cx, cy + len);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - width * 0.45, cy);
    ctx.lineTo(cx + width * 0.45, cy);
    ctx.lineTo(cx, cy + len * 0.62);
    ctx.closePath();
    ctx.fill();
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

    this.drawSectorBackground();
    const motion = this.getSquadronMotion();

    // Energy Resonance Zone (Supply Event)
    if (this.resonanceZone) {
      const rz = this.resonanceZone;
      const pulse = 0.5 + 0.5 * Math.sin(this.bgTime * 5.2);
      ctx.save();
      const grad = ctx.createLinearGradient(rz.x, rz.y, rz.x + rz.w, rz.y + rz.h);
      grad.addColorStop(0, `rgba(34, 211, 238, ${0.11 + pulse * 0.08})`);
      grad.addColorStop(0.5, `rgba(250, 204, 21, ${0.13 + pulse * 0.07})`);
      grad.addColorStop(1, `rgba(168, 85, 247, ${0.11 + pulse * 0.08})`);
      ctx.fillStyle = grad;
      ctx.fillRect(rz.x, rz.y, rz.w, rz.h);

      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = -this.bgTime * 36;
      ctx.strokeStyle = `rgba(103, 232, 249, ${0.65 + pulse * 0.3})`;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(rz.x, rz.y, rz.w, rz.h);
      ctx.setLineDash([]);

      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(
        `⚡ 共振域 CR×2.5 / OC+ (${Math.ceil(rz.timer)}s)`,
        rz.x + rz.w / 2,
        rz.y + 16
      );
      ctx.restore();
    }

    // Multi-layer Tiered Defense Lines
    if (motion.shieldAlpha > 0.02) {
      const frontIdx = this.getFrontActiveLayerIndex();
      for (let i = 0; i < this.layers.length; i++) {
        const layer = this.layers[i];
        const y = this.getLayerY(i);
        const style = getTierStyle(layer.tier);

        ctx.save();
        ctx.globalAlpha = motion.shieldAlpha;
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

        if (layer.tier >= 2 && layer.hp > 0) {
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'left';
          ctx.fillStyle = style.frame;
          ctx.fillText(style.label, 8, y - 3);
        }
        ctx.restore();
      }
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

    // Drone point-defense & snipe beams
    for (const beam of this.interceptBeams) {
      const alpha = Math.max(0, beam.life / beam.maxLife);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = beam.color;
      ctx.lineWidth = beam.width ?? 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      ctx.lineTo(beam.x2, beam.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Prominent click fire rings (double neon pulse + 4 radiating bursts)
    for (const ring of this.clickRings) {
      const t = 1 - ring.life / ring.maxLife;
      const alpha = Math.max(0, 1 - t);
      const col = ring.color ?? '#facc15';
      const outerR = (12 + t * 34) * Math.min(1.2, s);
      const innerR = (6 + t * 20) * Math.min(1.2, s);
      ctx.save();
      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.2 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, outerR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.78;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, innerR, 0, Math.PI * 2);
      ctx.stroke();

      // 4 crisp diagonal burst ticks
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      const tickStart = outerR + 2;
      const tickEnd = outerR + 9 * (1 - t * 0.4);
      for (let k = 0; k < 4; k++) {
        const ang = Math.PI / 4 + (Math.PI / 2) * k;
        ctx.beginPath();
        ctx.moveTo(ring.x + Math.cos(ang) * tickStart, ring.y + Math.sin(ang) * tickStart);
        ctx.lineTo(ring.x + Math.cos(ang) * tickEnd, ring.y + Math.sin(ang) * tickEnd);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Rare Mineral Meteors (Supply Event)
    for (const m of this.meteors) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot);
      const glow = ctx.createRadialGradient(0, 0, m.r * 0.2, 0, 0, m.r * 1.65);
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.5)');
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, m.r * 1.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = m.hitFlash > 0 ? '#ffffff' : '#92400e';
      ctx.strokeStyle = m.hitFlash > 0 ? '#fef08a' : '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const sides = 7;
      for (let k = 0; k < sides; k++) {
        const a = (Math.PI * 2 * k) / sides;
        const rad = m.r * (k % 2 === 0 ? 1 : 0.78);
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing mineral core
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(m.r * 0.16, -m.r * 0.12, m.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (m.hp < m.maxHp) {
        const bw = m.r * 2.1;
        const bx = m.x - bw / 2;
        const by = m.y - m.r - 8;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.fillRect(bx, by, bw, 4);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(bx, by, bw * Math.max(0, m.hp / m.maxHp), 4);
      }
    }

    // Material drops
    for (const drop of this.drops) {
      this.drawDropItem(drop, s);
    }

    // Sniper / Mid-Boss telegraph laser lines & converging reticle!
    for (const enemy of this.enemies) {
      if (enemy.aimTimer !== undefined && enemy.aimTimer > 0) {
        const progress = 1 - enemy.aimTimer / Math.max(0.01, enemy.aimDuration ?? 1.15);
        const sx = enemy.x;
        const sy = enemy.y + enemy.h * 0.45;
        const tx = enemy.aimTargetX ?? this.turretX;
        const ty = enemy.aimTargetY ?? this.height - 60;
        const isMid = enemy.type === 'midBoss';
        ctx.save();
        // Outer glow laser line
        ctx.setLineDash(progress > 0.75 ? [] : [8, 5]);
        ctx.strokeStyle = isMid
          ? `rgba(250, 204, 21, ${0.4 + progress * 0.6})`
          : progress > 0.65
            ? `rgba(244, 63, 94, ${0.5 + progress * 0.5})`
            : `rgba(251, 146, 60, ${0.35 + progress * 0.55})`;
        ctx.lineWidth = (isMid ? 3.0 : 1.6) + progress * (isMid ? 2.4 : 2.2);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        // White hot core line near firing
        if (progress > 0.55) {
          ctx.setLineDash([]);
          ctx.strokeStyle = `rgba(255, 255, 255, ${(progress - 0.55) * 1.9})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }

        // Muzzle charge orb
        const chargeR = (3 + progress * 6.5) * s;
        ctx.fillStyle = isMid ? 'rgba(250, 204, 21, 0.85)' : 'rgba(244, 63, 94, 0.85)';
        ctx.beginPath();
        ctx.arc(sx, sy, chargeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, chargeR * 0.45, 0, Math.PI * 2);
        ctx.fill();

        // Converging target lock reticle
        const retR = Math.max(7, (24 - progress * 16) * s);
        ctx.setLineDash([]);
        ctx.strokeStyle = isMid ? 'rgba(250, 204, 21, 0.9)' : 'rgba(244, 63, 94, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tx, ty, retR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(tx - retR - 4, ty);
        ctx.lineTo(tx + retR + 4, ty);
        ctx.moveTo(tx, ty - retR - 4);
        ctx.lineTo(tx, ty + retR + 4);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Enemies with 2-frame pixel-art animation & boss auras
    for (const enemy of this.enemies) {
      const sprite = ENEMY_SPRITES[enemy.type][this.animFrame];
      let px = 3.2 * s;
      if (enemy.isSplitChild) px = 2.2 * s;
      else if (enemy.type === 'ufo') px = 3.2 * s;
      else if (enemy.bossTier === 'mini') px = 5.4 * s;
      else if (enemy.bossTier === 'mid') px = 5.6 * s;
      else if (enemy.bossTier === 'grand') px = 5.8 * s;
      if (enemy.anomalyKind === 'giant') px *= 1.95;
      else if (enemy.anomalyKind) px *= 1.34;

      // Special unit visual traits (Aegis front shield arc & Commander aura)
      if (enemy.type === 'aegis') {
        ctx.save();
        const shieldR = enemy.w * 0.68;
        ctx.strokeStyle = enemy.hitFlash > 0 ? '#ffffff' : 'rgba(96, 165, 250, 0.85)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y + 2 * s, shieldR, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y + 2 * s, shieldR + 3, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();
        ctx.restore();
      } else if (enemy.type === 'commander') {
        ctx.save();
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.42)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, enemy.w * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (enemy.type === 'interceptor') {
        // Subtle dashed red CIWS point-defense zone ring (148 * s) covering nearby allies
        ctx.save();
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, 148 * s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Rotating CIWS point-defense radar ring
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.rotate(this.bgTime * 2.8);
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(20, 184, 166, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, enemy.w * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, enemy.w * 0.72, 0, Math.PI * 0.45);
        ctx.stroke();
        ctx.restore();
      } else if (enemy.type === 'hacker') {
        // Hijacker digital waveform hacking beam during cast
        if (enemy.hackCastTimer !== undefined && enemy.hackCastTimer > 0 && enemy.hackTargetDroneIdx !== undefined) {
          const td = this.drones[enemy.hackTargetDroneIdx];
          if (td && td.respawnTimer <= 0) {
            const prog = 1 - enemy.hackCastTimer / Math.max(0.01, enemy.hackCastDuration ?? 2.0);
            ctx.save();
            ctx.strokeStyle = `rgba(132, 204, 22, ${0.45 + prog * 0.55})`;
            ctx.lineWidth = 1.8 + prog * 2.0;
            ctx.beginPath();
            const steps = 10;
            for (let k = 0; k <= steps; k++) {
              const t = k / steps;
              const bx = enemy.x + (td.x - enemy.x) * t + (k > 0 && k < steps ? Math.sin(this.bgTime * 22 + k * 1.4) * 9 * s : 0);
              const by = enemy.y + enemy.h * 0.4 + (td.y - (enemy.y + enemy.h * 0.4)) * t;
              if (k === 0) ctx.moveTo(bx, by);
              else ctx.lineTo(bx, by);
            }
            ctx.stroke();
            ctx.strokeStyle = `rgba(232, 121, 249, ${0.4 + prog * 0.55})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
          }
        }
        // Armor Siphon shield ring while holding a drone in 'armor' mode
        if (enemy.hackMode === 'armor' && this.drones.some((d) => d.hackedBy === enemy)) {
          ctx.save();
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.88)';
          ctx.fillStyle = 'rgba(192, 132, 252, 0.14)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, enemy.w * 0.74, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Commander Tactical Order buff aura & overhead badge (ATK / DEF / SPD)
      if (enemy.commandBuff && (enemy.commandBuffTimer ?? 0) > 0) {
        const bCol =
          enemy.commandBuff === 'atk'
            ? '#e879f9'
            : enemy.commandBuff === 'def'
              ? '#818cf8'
              : '#fbbf24';
        ctx.save();
        ctx.strokeStyle = bCol;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, enemy.w * 0.66, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.95;
        ctx.font = `bold ${Math.round(8.5 * Math.min(1.2, s))}px Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = bCol;
        const badge = enemy.commandBuff.toUpperCase();
        ctx.fillText(badge, enemy.x, enemy.y - enemy.h * 0.56 - (enemy.hp < enemy.maxHp ? 11 : 4));
        ctx.restore();
      }

      // Boss special auras & twin wings
      if (enemy.type === 'miniBossCarrier') {
        const escorts = this.enemies.filter((e) => e !== enemy && !e.isBonus);
        if (escorts.length > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.36)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 4]);
          for (const esc of escorts) {
            ctx.beginPath();
            ctx.moveTo(enemy.x, enemy.y);
            ctx.lineTo(esc.x, esc.y);
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(216, 180, 254, 0.8)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, enemy.w * 0.62, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (enemy.bossTier === 'mid') {
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.rotate(this.bgTime * (enemy.phase === 2 ? 1.8 : 0.9));
        const shielded = (enemy.shieldTimer ?? 0) > 0;
        ctx.strokeStyle = shielded
          ? 'rgba(254, 240, 138, 0.95)'
          : enemy.phase === 2
            ? 'rgba(244, 63, 94, 0.7)'
            : 'rgba(245, 158, 11, 0.55)';
        ctx.lineWidth = shielded ? 4.0 : 2.2;
        if (shielded) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
        }
        const rad = enemy.w * (shielded ? 0.68 : 0.62);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k;
          const hx = Math.cos(ang) * rad;
          const hy = Math.sin(ang) * rad * 0.74;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        if (shielded) ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (enemy.bossTier === 'grand') {
        // Multi-ring cyber halo behind Ark Leviathan
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.strokeStyle = enemy.phase === 3 ? 'rgba(250, 204, 21, 0.62)' : 'rgba(244, 63, 94, 0.48)';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.rotate(this.bgTime * 0.8);
        ctx.beginPath();
        ctx.arc(0, 0, enemy.w * 0.58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.rotate(-this.bgTime * 1.7);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, enemy.w * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Twin floating wing turrets
        const wingOff = enemy.w * 0.62;
        const bob = Math.sin(enemy.wingAngle ?? 0) * 8 * s;
        const wColor = enemy.hitFlash > 0 ? '#ffffff' : enemy.color;
        const wCore = enemy.phase === 3 ? '#fde047' : '#38bdf8';
        this.drawSprite(GRAND_BOSS_WING_SPRITE, enemy.x - wingOff, enemy.y + 8 * s + bob, 3.6 * s, wColor, wCore);
        this.drawSprite(GRAND_BOSS_WING_SPRITE, enemy.x + wingOff, enemy.y + 8 * s - bob, 3.6 * s, wColor, wCore);
      } else if (enemy.type === 'miniBossAssault') {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
        ctx.fillRect(enemy.x - enemy.w * 0.65, enemy.y - enemy.h * 0.3, enemy.w * 1.3, enemy.h * 0.6);
      } else if (enemy.type === 'miniBossCarrier') {
        const pulse = 1 + 0.1 * Math.sin(this.bgTime * 4);
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.42)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, enemy.w * 0.52 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      } else if (enemy.type === 'ufo') {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
        ctx.beginPath();
        ctx.ellipse(enemy.x, enemy.y, enemy.w * 0.68, enemy.h * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const mainColor =
        enemy.hitFlash > 0
          ? '#ffffff'
          : enemy.bossTier === 'mid' && enemy.phase === 2
            ? '#fb7185'
            : enemy.color;
      const coreColor =
        enemy.hitFlash > 0
          ? '#ffffff'
          : enemy.bossTier === 'grand' && enemy.phase === 3
            ? '#fde047'
            : enemy.coreColor;

      if (enemy.anomalyKind) {
        // Glitch RGB chromatic aberration + jitter + scanline bars!
        const jx = (Math.random() - 0.5) * 4.5 * s;
        const jy = (Math.random() - 0.5) * 3.0 * s;
        const shift = (2.8 + Math.random() * 2.4) * s;
        ctx.save();
        ctx.globalAlpha = 0.55;
        this.drawSprite(sprite, enemy.x - shift + jx, enemy.y + jy, px, '#22d3ee', '#ffffff');
        this.drawSprite(sprite, enemy.x + shift - jx, enemy.y - jy, px, '#e879f9', '#fde047');
        ctx.globalAlpha = 1;
        this.drawSprite(sprite, enemy.x + jx * 0.4, enemy.y + jy * 0.4, px, mainColor, '#ffffff');
        // Occasional horizontal glitch slice bar
        if (Math.random() < 0.45) {
          const gy = enemy.y + (Math.random() - 0.5) * enemy.h;
          ctx.fillStyle = Math.random() < 0.5 ? 'rgba(34, 211, 238, 0.78)' : 'rgba(232, 121, 249, 0.78)';
          ctx.fillRect(enemy.x - enemy.w * 0.65, gy, enemy.w * 1.3, 2.2 * s);
        }
        // Glitch label above enemy
        ctx.font = `bold ${Math.round(9.5 * Math.min(1.2, s))}px Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = Math.sin(this.bgTime * 16) > 0 ? '#67e8f9' : '#f0abfc';
        const errTag =
          enemy.anomalyKind === 'giant'
            ? '[GIANT ERR]'
            : enemy.anomalyKind === 'warp'
              ? '[WARP ERR]'
              : '[CLONE ERR]';
        ctx.fillText(errTag, enemy.x + jx * 0.3, enemy.y - enemy.h * 0.56 - 9);
        ctx.restore();
      } else {
        this.drawSprite(sprite, enemy.x, enemy.y, px, mainColor, coreColor);
      }

      if (enemy.hp < enemy.maxHp || enemy.bossTier || enemy.type === 'ufo' || enemy.anomalyKind) {
        const bw =
          (enemy.bossTier === 'grand'
            ? 148
            : enemy.bossTier === 'mid'
              ? 120
              : enemy.bossTier === 'mini'
                ? 96
                : enemy.anomalyKind === 'giant'
                  ? 56
                  : enemy.anomalyKind
                    ? 44
                    : enemy.type === 'ufo'
                      ? 44
                      : 32) * s;
        const bh = (enemy.bossTier ? 5.5 : enemy.anomalyKind ? 4.2 : 3) * Math.min(1.25, s);
        ctx.fillStyle = 'rgba(15,23,42,0.88)';
        ctx.fillRect(enemy.x - bw / 2, enemy.y - enemy.h / 2 - 10, bw, bh);
        ctx.fillStyle = enemy.anomalyKind
          ? '#e879f9'
          : enemy.type === 'ufo'
            ? '#fde047'
            : enemy.bossTier
              ? '#fb7185'
              : '#38bdf8';
        ctx.fillRect(enemy.x - bw / 2, enemy.y - enemy.h / 2 - 10, bw * Math.max(0, enemy.hp / enemy.maxHp), bh);
      }
    }

    // Enemy attack projectiles (styled per kind)
    for (const eb of this.enemyBullets) {
      const hpRatio = Math.max(0.28, eb.hp / Math.max(1, eb.maxHp));
      const drawR = eb.r * (0.6 + 0.4 * hpRatio);

      if (eb.kind === 'heavyMissile') {
        // Big glowing missile with exhaust flame
        ctx.fillStyle = 'rgba(251, 146, 60, 0.34)';
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, drawR * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(eb.x - drawR * 0.5, eb.y - drawR * 0.9);
        ctx.lineTo(eb.x + drawR * 0.5, eb.y - drawR * 0.9);
        ctx.lineTo(eb.x, eb.y - drawR * 2.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = eb.hitFlash > 0 ? '#ffffff' : eb.color;
        ctx.beginPath();
        ctx.ellipse(eb.x, eb.y, drawR * 0.78, drawR * 1.25, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (eb.kind === 'sniper' || eb.kind === 'bossLaser') {
        const ang = Math.atan2(eb.vy, eb.vx);
        ctx.save();
        ctx.translate(eb.x, eb.y);
        ctx.rotate(ang);
        // Outer intimidating energy glow
        ctx.fillStyle = eb.kind === 'sniper' ? 'rgba(244, 63, 94, 0.38)' : 'rgba(250, 204, 21, 0.38)';
        ctx.fillRect(-drawR * 3.0, -drawR * 1.05, drawR * 5.6, drawR * 2.1);
        // Main high-power railgun lance
        ctx.fillStyle = eb.hitFlash > 0 ? '#ffffff' : eb.color;
        ctx.fillRect(-drawR * 2.6, -drawR * 0.58, drawR * 5.0, drawR * 1.16);
        // White hot core
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-drawR * 2.0, -drawR * 0.22, drawR * 4.2, drawR * 0.44);
        ctx.restore();
      } else if (eb.kind === 'cluster') {
        ctx.fillStyle = 'rgba(232, 121, 249, 0.35)';
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, drawR * 2.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = eb.hitFlash > 0 ? '#ffffff' : eb.color;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, drawR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = eb.hitFlash > 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(244, 63, 94, 0.30)';
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, drawR * 1.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = eb.hitFlash > 0 ? '#ffffff' : eb.color;
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, drawR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (eb.hp < eb.maxHp || eb.isBoss || eb.kind === 'heavyMissile' || eb.kind === 'cluster' || eb.kind === 'sniper') {
        const bw = eb.kind === 'heavyMissile' ? 26 : eb.isBoss ? 22 : 15;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(eb.x - bw / 2, eb.y - drawR - 7, bw, 2.5);
        ctx.fillStyle = eb.kind === 'heavyMissile' ? '#fde047' : '#fda4af';
        ctx.fillRect(eb.x - bw / 2, eb.y - drawR - 7, bw * Math.max(0, eb.hp / eb.maxHp), 2.5);
      }
    }

    // Tiered Floating Bit Drones (with wave-advance afterburners & critical retreat visuals!)
    for (let idx = 0; idx < this.drones.length; idx++) {
      const drone = this.drones[idx];
      const style = getTierStyle(drone.tier);
      const tierScale = 1 + Math.min(0.45, (drone.tier - 1) * 0.14);
      const dx = drone.x + (motion.jitterX ? motion.jitterX * (idx % 2 === 0 ? 0.85 : -0.85) : 0);
      const dy = drone.y + motion.offsetY + motion.jitterY * 0.8;

      if (dy < -50 || dy > this.height + 60) continue;

      if (drone.respawnTimer > 0) {
        if (this.transitionKind !== null) continue;
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(dx, dy, 12 * Math.min(1.25, s), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.font = `bold ${Math.round(11 * Math.min(1.2, s))}px Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`${Math.ceil(drone.respawnTimer)}s`, dx, dy + 4);
        continue;
      }

      if (motion.thrustUp > 0.08) {
        this.drawThrusterFlame(
          dx,
          dy + 9 * s * tierScale,
          4.2 * s * tierScale,
          24 * s * motion.thrustUp * tierScale,
          style.frame,
          1
        );
      } else if (motion.thrustRetreat > 0.08) {
        this.drawThrusterFlame(dx, dy - 8 * s * tierScale, 4.0 * s, 20 * s * motion.thrustRetreat, '#fb923c', -1);
      }

      const isHacked = Boolean(drone.hackedBy);
      const isBoosted = (drone.boostTimer ?? 0) > 0;
      if (isHacked && drone.hackedBy) {
        // Red digital tether line connecting Hijacker -> abducted drone
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(drone.hackedBy.x, drone.hackedBy.y + drone.hackedBy.h * 0.4);
        ctx.lineTo(dx, dy);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = isHacked
        ? 'rgba(244, 63, 94, 0.40)'
        : isBoosted
          ? 'rgba(250, 204, 21, 0.34)'
          : motion.criticalFlash
            ? 'rgba(244, 63, 94, 0.38)'
            : style.aura;
      ctx.beginPath();
      ctx.arc(dx, dy, 13 * s * tierScale, 0, Math.PI * 2);
      ctx.fill();

      const frameColor =
        drone.hitFlash > 0
          ? '#ffffff'
          : isHacked
            ? '#f43f5e'
            : motion.criticalFlash
              ? '#fb7185'
              : style.frame;
      const coreColor = isHacked ? '#e879f9' : motion.criticalFlash ? '#fde047' : style.core;
      this.drawSprite(DRONE_BIT_SPRITE, dx, dy, 2.5 * s * tierScale, frameColor, coreColor);

      if (isHacked) {
        const modeTag =
          drone.hackMode === 'power'
            ? '[PWR HACK]'
            : drone.hackMode === 'speed'
              ? '[SPD HACK]'
              : '[ARM HACK]';
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fda4af';
        ctx.fillText(modeTag, dx, dy + 16 * s * tierScale);
      } else if (drone.tier >= 2 && this.transitionKind === null) {
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = style.frame;
        ctx.fillText(style.label, dx, dy + 15 * s * tierScale);
      }

      if (drone.hp < drone.maxHp && this.transitionKind === null) {
        const bw = 24 * Math.min(1.2, s);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(dx - bw / 2, dy - 14 * s * tierScale, bw, 3);
        ctx.fillStyle = drone.hp / drone.maxHp > 0.4 ? '#34d399' : '#fb7185';
        ctx.fillRect(dx - bw / 2, dy - 14 * s * tierScale, bw * Math.max(0, drone.hp / drone.maxHp), 3);
      }
    }

    // Main turret (with advance afterburners & critical near-explosion retreat visuals!)
    const tx = this.turretX + motion.jitterX;
    const ty = this.height - 28 + motion.offsetY + motion.jitterY;
    if (ty > -60 && ty < this.height + 70) {
      if (motion.thrustUp > 0.08) {
        const flameCol =
          this.transitionKind === 'sectorWarp'
            ? '#e879f9'
            : this.overclockTimer > 0
              ? '#facc15'
              : '#38bdf8';
        this.drawThrusterFlame(tx - 10 * s, ty + 11 * s, 4.5 * s, 28 * s * motion.thrustUp, flameCol, 1);
        this.drawThrusterFlame(tx + 10 * s, ty + 11 * s, 4.5 * s, 28 * s * motion.thrustUp, flameCol, 1);
        this.drawThrusterFlame(tx, ty + 12 * s, 6.2 * s, 38 * s * motion.thrustUp, flameCol, 1);
      } else if (motion.thrustRetreat > 0.08) {
        this.drawThrusterFlame(tx - 9 * s, ty - 10 * s, 4.8 * s, 26 * s * motion.thrustRetreat, '#fb923c', -1);
        this.drawThrusterFlame(tx + 9 * s, ty - 10 * s, 4.8 * s, 26 * s * motion.thrustRetreat, '#fb923c', -1);
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, 24 * s, 0, Math.PI * 2);
        ctx.stroke();
      } else if (this.transitionKind === 'retreat' && this.transitionTimer > this.transitionDuration * 0.38) {
        // Near-explosion warning ring flickering around heavily damaged base!
        ctx.strokeStyle = motion.criticalFlash ? 'rgba(244, 63, 94, 0.88)' : 'rgba(251, 146, 60, 0.55)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(tx, ty, (20 + Math.random() * 6) * s, 0, Math.PI * 2);
        ctx.stroke();
      }

      const cannonStyle = getTierStyle(this.state.cannonTier);
      const ocRainbowHue = Math.floor((this.bgTime * 240) % 360);
      if (this.overclockTimer > 0 && this.transitionKind === null) {
        // OVERCLOCK rainbow thruster burn + rotating prismatic boost halo around flagship
        this.drawThrusterFlame(tx - 8 * s, ty + 11 * s, 3.2 * s, 16 * s, `hsl(${(ocRainbowHue + 60) % 360}, 95%, 64%)`, 1);
        this.drawThrusterFlame(tx + 8 * s, ty + 11 * s, 3.2 * s, 16 * s, `hsl(${(ocRainbowHue + 180) % 360}, 95%, 64%)`, 1);
        this.drawThrusterFlame(tx, ty + 12 * s, 4.6 * s, 22 * s, `hsl(${ocRainbowHue}, 98%, 68%)`, 1);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(this.bgTime * 4.6);
        ctx.setLineDash([7, 5]);
        ctx.strokeStyle = `hsla(${ocRainbowHue}, 98%, 68%, 0.88)`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 25 * s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (this.state.cannonTier >= 2 && this.transitionKind !== 'retreat') {
        ctx.fillStyle = cannonStyle.aura;
        ctx.beginPath();
        ctx.arc(tx, ty, (20 + Math.min(8, (this.state.cannonTier - 1) * 2.2)) * s, 0, Math.PI * 2);
        ctx.fill();
      }

      const isRecoveringDescent =
        this.transitionKind === 'retreat' && this.transitionTimer <= this.transitionDuration * 0.32;
      const skinColors = resolveFlagshipColors(this.state.flagshipPalette, this.state.cannonTier, this.bgTime);
      const hullSprite = FLAGSHIP_HULL_SPRITES[this.state.flagshipHull] ?? FLAGSHIP_HULL_SPRITES.aegis;
      const turretColor = motion.criticalFlash
        ? '#fb7185'
        : this.transitionKind === 'retreat' && !isRecoveringDescent
          ? '#fdba74'
          : this.overclockTimer > 0
            ? `hsl(${ocRainbowHue}, 95%, 66%)`
            : skinColors.frame;
      const turretCore = motion.criticalFlash
        ? '#fde047'
        : this.overclockTimer > 0
          ? '#ffffff'
          : skinColors.core;
      this.drawSprite(hullSprite, tx, ty, 3.8 * s, turretColor, turretCore);

      if (this.state.cannonTier >= 2 && this.transitionKind === null) {
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = cannonStyle.frame;
        ctx.fillText(cannonStyle.label, tx, ty + 18 * s);
      }
    }

    // Player / Drone bullets (manual click shots rendered as bright golden plasma lances!)
    for (const b of this.bullets) {
      if (b.antiAir) {
        const ang = Math.atan2(b.vy, b.vx);
        const len = Math.max(24, b.r * 5.8);
        const w = Math.max(4.6, b.r * 1.15);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(ang);

        // Luminous golden comet trail
        const trailGrad = ctx.createLinearGradient(-len, 0, w, 0);
        trailGrad.addColorStop(0, 'rgba(250, 204, 21, 0)');
        trailGrad.addColorStop(0.55, 'rgba(251, 146, 60, 0.42)');
        trailGrad.addColorStop(1, 'rgba(254, 240, 138, 0.92)');
        ctx.fillStyle = trailGrad;
        ctx.beginPath();
        ctx.moveTo(w * 1.4, 0);
        ctx.lineTo(-len, -w * 0.9);
        ctx.lineTo(-len * 0.72, 0);
        ctx.lineTo(-len, w * 0.9);
        ctx.closePath();
        ctx.fill();

        // Outer halo ring at nose
        ctx.fillStyle = 'rgba(250, 204, 21, 0.36)';
        ctx.beginPath();
        ctx.arc(0, 0, w * 1.65, 0, Math.PI * 2);
        ctx.fill();

        // Sharp golden diamond bolt + pure-white hot core
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(w * 2.1, 0);
        ctx.lineTo(-w * 1.5, -w * 0.85);
        ctx.lineTo(-w * 0.7, 0);
        ctx.lineTo(-w * 1.5, w * 0.85);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(w * 0.2, 0, w * 1.1, w * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Homing Missiles
    for (const m of this.homingMissiles) {
      const ang = Math.atan2(m.vy, m.vx);
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-10 * s, 0);
      ctx.lineTo(-4 * s, -2.6 * s);
      ctx.lineTo(-4 * s, 2.6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.moveTo(7 * s, 0);
      ctx.lineTo(-4 * s, -3.2 * s);
      ctx.lineTo(-4 * s, 3.2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Shockwave Rings (Plasma Nova & Anti-Air EMP Pulse)
    for (const sw of this.shockwaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * (sw.isEmp ? 0.78 : 0.72);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = (sw.isEmp ? 4.5 : 3.0) * s;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      if (!sw.isEmp) {
        ctx.globalAlpha = alpha * 0.22;
        ctx.fillStyle = sw.color;
        ctx.fill();
      }
      ctx.restore();
    }

    // Chain Lightning Arcs (jagged electric bolt!)
    for (const arc of this.lightningArcs) {
      const alpha = Math.max(0, arc.life / arc.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let p = 0; p < arc.points.length - 1; p++) {
        const a = arc.points[p];
        const b = arc.points[p + 1];
        const midX = (a.x + b.x) / 2 + (Math.random() - 0.5) * 18;
        const midY = (a.y + b.y) / 2 + (Math.random() - 0.5) * 18;
        if (p === 0) ctx.moveTo(a.x, a.y);
        ctx.lineTo(midX, midY);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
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

    // End camera shake before drawing static HUD overlays (Boss HP Bar / Flash / Warning Banners)
    ctx.restore();

    // Custom ORBITAL INVADERS SF Orbital Lock-On Reticle (replaces OS cursor on canvas)
    if (this.pointerOnCanvas && this.transitionKind === null) {
      const cx = this.pointerX;
      const cy = this.pointerY;
      const r = 21 * Math.min(1.25, s);
      const innerR = r - 6;
      const ready = this.manualFireCooldown <= 0;
      const progress = ready ? 1 : Math.max(0, Math.min(1, 1 - this.manualFireCooldown / this.manualFireCooldownMax));
      const snipeReady = this.snipeCooldown <= 0;
      const snipeProgress = snipeReady ? 1 : Math.max(0, Math.min(1, 1 - this.snipeCooldown / this.snipeCooldownMax));

      // Detect live target lock under reticle (enemy bullet or enemy ship)
      const bulletLock = this.enemyBullets.some((eb) => Math.hypot(eb.x - cx, eb.y - cy) - eb.r < 28 * s);
      const enemyLock =
        !bulletLock &&
        this.enemies.some(
          (e) => Math.abs(cx - e.x) <= e.w * 0.55 + 14 * s && Math.abs(cy - e.y) <= e.h * 0.55 + 14 * s
        );
      const isLocked = bulletLock || enemyLock;

      ctx.save();
      // Rotating outer orbital lock-on brackets
      const bracketR = r + (isLocked ? 4.5 : 8.5);
      const bracketRot = isLocked ? this.bgTime * 2.8 : this.bgTime * 0.85;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(bracketRot);
      ctx.strokeStyle = isLocked ? '#f43f5e' : snipeReady ? 'rgba(103, 232, 249, 0.72)' : 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = isLocked ? 2.4 : 1.7;
      for (let k = 0; k < 4; k++) {
        const a0 = (Math.PI / 2) * k - 0.28;
        const a1 = (Math.PI / 2) * k + 0.28;
        ctx.beginPath();
        ctx.arc(0, 0, bracketR, a0, a1);
        ctx.stroke();
      }
      ctx.restore();

      // High-contrast dark backing halo so rings stay crystal clear over bright explosions
      ctx.strokeStyle = 'rgba(4, 9, 22, 0.65)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.stroke();

      // Outer ring: Left-click golden lance charge (0.85s)
      ctx.strokeStyle = ready ? 'rgba(250, 204, 21, 0.32)' : 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      if (ready) {
        ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
        ctx.shadowBlur = 8;
      }
      ctx.strokeStyle = ready ? '#fde047' : '#f59e0b';
      ctx.lineWidth = ready ? 3.2 : 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Inner ring: Right-click instant railgun snipe charge (2.6s)
      ctx.strokeStyle = snipeReady ? 'rgba(34, 211, 238, 0.32)' : 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.stroke();

      if (snipeReady) {
        ctx.shadowColor = 'rgba(34, 211, 238, 0.9)';
        ctx.shadowBlur = 8;
      }
      ctx.strokeStyle = snipeReady ? '#67e8f9' : '#38bdf8';
      ctx.lineWidth = snipeReady ? 2.6 : 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * snipeProgress);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Crisp 4-way precision crosshair ticks
      ctx.strokeStyle = isLocked ? '#fda4af' : snipeReady ? '#67e8f9' : ready ? '#fde047' : 'rgba(203, 213, 225, 0.65)';
      ctx.lineWidth = 1.8;
      const tickIn = 5;
      const tickOut = innerR - 2;
      ctx.beginPath();
      ctx.moveTo(cx - tickOut, cy);
      ctx.lineTo(cx - tickIn, cy);
      ctx.moveTo(cx + tickIn, cy);
      ctx.lineTo(cx + tickOut, cy);
      ctx.moveTo(cx, cy - tickOut);
      ctx.lineTo(cx, cy - tickIn);
      ctx.moveTo(cx, cy + tickIn);
      ctx.lineTo(cx, cy + tickOut);
      ctx.stroke();

      // Precision SF diamond center sight
      const d = isLocked ? 3.8 : 3.0;
      ctx.fillStyle = isLocked ? '#fb7185' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx, cy - d);
      ctx.lineTo(cx + d, cy);
      ctx.lineTo(cx, cy + d);
      ctx.lineTo(cx - d, cy);
      ctx.closePath();
      ctx.fill();

      // Micro LOCK tag when aiming at a target
      if (isLocked) {
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = bulletLock ? '#fde047' : '#fda4af';
        ctx.fillText(bulletLock ? 'AA LOCK' : 'LOCK', cx, cy + bracketR + 11);
      }
      ctx.restore();
    }

    // Subtle in-canvas OVERCLOCK status badge (top-right, rainbow glow!)
    if (this.overclockTimer > 0) {
      const badgeW = 166;
      const badgeH = 26;
      const bx = this.width - badgeW - 14;
      const by = 46;
      const hue = Math.floor((this.bgTime * 220) % 360);
      ctx.save();
      ctx.fillStyle = 'rgba(10, 14, 30, 0.84)';
      ctx.fillRect(bx, by, badgeW, badgeH);
      ctx.strokeStyle = `hsl(${hue}, 95%, 65%)`;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(bx, by, badgeW, badgeH);
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = `hsl(${(hue + 35) % 360}, 98%, 72%)`;
      ctx.fillText(`⚡ OVERCLOCK ×1.5 (${Math.ceil(this.overclockTimer)}s)`, bx + badgeW / 2, by + 16.5);
      ctx.restore();
    }

    // Top Boss HP Bar with Phase markers
    const activeBoss = this.enemies.find((e) => Boolean(e.bossTier));
    if (activeBoss && activeBoss.bossTier) {
      const barW = Math.min(this.width - 120, 440 * s);
      const barH = 14;
      const bx = (this.width - barW) / 2;
      const by = 18;
      const ratio = Math.max(0, activeBoss.hp / Math.max(1, activeBoss.maxHp));
      const meta = ENEMY_META[activeBoss.type];
      const sector = getSectorFromWave(this.state.wave);
      const tierLabel =
        activeBoss.bossTier === 'grand'
          ? `GRAND BOSS (S${sector})`
          : activeBoss.bossTier === 'mid'
            ? 'MID-BOSS'
            : 'SUB-BOSS';
      const phaseTag = activeBoss.phase && activeBoss.phase >= 2 ? ` [P${activeBoss.phase}]` : '';

      ctx.fillStyle = 'rgba(7, 11, 24, 0.88)';
      ctx.fillRect(bx - 6, by - 4, barW + 12, barH + 22);
      ctx.strokeStyle = activeBoss.bossTier === 'mid' ? 'rgba(245, 158, 11, 0.72)' : 'rgba(244, 63, 94, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx - 6, by - 4, barW + 12, barH + 22);

      ctx.fillStyle = activeBoss.bossTier === 'mid' ? '#fde68a' : '#fda4af';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${tierLabel}: ${meta.name}${phaseTag}`, bx, by + 7);
      ctx.textAlign = 'right';
      ctx.fillText(`${formatNumber(Math.ceil(activeBoss.hp))} / ${formatNumber(activeBoss.maxHp)}`, bx + barW, by + 7);

      ctx.fillStyle = '#1e1b2e';
      ctx.fillRect(bx, by + 11, barW, 6);
      const hpGrad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
      if (activeBoss.bossTier === 'mid') {
        hpGrad.addColorStop(0, '#d97706');
        hpGrad.addColorStop(1, '#fbbf24');
      } else {
        hpGrad.addColorStop(0, '#e11d48');
        hpGrad.addColorStop(1, '#fb7185');
      }
      ctx.fillStyle = hpGrad;
      ctx.fillRect(bx, by + 11, barW * ratio, 6);

      // Phase tick marks
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      if (activeBoss.bossTier === 'grand') {
        ctx.fillRect(bx + barW * 0.33, by + 11, 1.5, 6);
        ctx.fillRect(bx + barW * 0.66, by + 11, 1.5, 6);
      } else {
        ctx.fillRect(bx + barW * 0.5, by + 11, 1.5, 6);
      }
    }

    // Full-screen flash overlay
    if (this.screenFlashTimer > 0 && this.screenFlashColor) {
      ctx.globalAlpha = Math.min(1, this.screenFlashTimer / 0.45);
      ctx.fillStyle = this.screenFlashColor;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1;
    }

    // Center Banner Overlay (WAVE CLEAR / DEFENSE BREACHED / BOSS WARNING / HYPER-WARP)
    if (this.overlayKind && this.overlayTimer > 0) {
      const progress = 1 - this.overlayTimer / Math.max(0.01, this.overlayDuration);
      const fade = progress < 0.12 ? progress / 0.12 : progress > 0.82 ? (1 - progress) / 0.18 : 1;
      const bandH = this.overlayKind === 'boss' || this.overlayKind === 'warp' ? 92 : 74;
      const cy = this.height * 0.46;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));

      if (this.overlayKind === 'warp') {
        const pulse = 0.78 + 0.22 * Math.sin(performance.now() / 90);
        ctx.fillStyle = `rgba(12, 34, 68, ${0.88 * pulse})`;
        ctx.fillRect(0, cy - bandH / 2, this.width, bandH);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(0, cy - bandH / 2, this.width, 4);
        ctx.fillRect(0, cy + bandH / 2 - 4, this.width, 4);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e0f2fe';
        ctx.font = `900 ${Math.round(23 * Math.min(1.3, s))}px Consolas, monospace`;
        ctx.fillText(this.overlayTitle, this.width / 2, cy - 4);
        ctx.fillStyle = '#fde047';
        ctx.font = `bold ${Math.round(13 * Math.min(1.2, s))}px "Segoe UI", sans-serif`;
        ctx.fillText(this.overlaySubtitle, this.width / 2, cy + 21);
      } else if (this.overlayKind === 'boss') {
        const blink = 0.65 + 0.35 * Math.sin(performance.now() / 75);
        ctx.fillStyle = `rgba(127, 29, 29, ${0.84 * blink})`;
        ctx.fillRect(0, cy - bandH / 2, this.width, bandH);
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(0, cy - bandH / 2, this.width, 4);
        ctx.fillRect(0, cy + bandH / 2 - 4, this.width, 4);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fecdd3';
        ctx.font = `900 ${Math.round(21 * Math.min(1.3, s))}px Consolas, monospace`;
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

    // Touch long-press snipe charge ring
    if (this.touchHoldActive && this.touchHoldTimer > 0.03 && this.transitionKind === null) {
      const progress = Math.min(1, this.touchHoldTimer / this.touchSnipeHoldSec);
      const ready = this.snipeCooldown <= 0;
      const col = ready ? '#22d3ee' : '#94a3b8';
      const baseR = (34 - progress * 14) * Math.min(1.25, s);
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.arc(this.touchHoldX, this.touchHoldY, baseR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.touchHoldX, this.touchHoldY, baseR + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private emitHud(): void {
    const activeLayers = this.layers.filter((l) => l.hp > 0).length;
    const frontIdx = this.getFrontActiveLayerIndex();
    const frontLayer = frontIdx >= 0 ? this.layers[frontIdx] : null;
    const dronesAlive = this.drones.filter((d) => d.respawnTimer <= 0).length;
    const cleared = this.state.highestSectorCleared;
    const oc = this.getOverclockMult();
    const sector = getSectorFromWave(this.state.wave);
    const localWave = getLocalWave(this.state.wave);
    const theme = getSectorTheme(sector);

    const enemyHp = {} as Record<EnemyType, number>;
    const enemyReward = {} as Record<EnemyType, number>;
    for (const et of ENEMY_TYPES) {
      enemyHp[et] = getEnemyHp(et, this.state.wave);
      enemyReward[et] = getEnemyReward(et, this.state.wave, this.state.upgrades.creditAmp, cleared);
    }

    const activeBossTier: BossTier = getBossTierForWave(this.state.wave) ?? 'mini';

    const ach = this.getAchMults();
    const chip = this.getChipMults();
    const eqMod = this.state.equippedModule;
    const eqModLv = eqMod ? (this.state.modules[eqMod] ?? 0) : 0;
    const moduleCooldownMax =
      eqMod === 'homing' && eqModLv > 0
        ? Math.max(0.6, getHomingStats(eqModLv).cooldown * chip.moduleCooldownMult)
        : eqMod === 'emp' && eqModLv > 0
          ? Math.max(1.2, getEmpStats(eqModLv).cooldown * chip.moduleCooldownMult)
          : 0;
    const modulePassiveChance =
      eqMod === 'chain' && eqModLv > 0
        ? Math.min(0.95, getChainStats(eqModLv).chance + chip.moduleProcChanceAdd)
        : eqMod === 'nova' && eqModLv > 0
          ? Math.min(0.95, getNovaStats(eqModLv).chance + chip.moduleProcChanceAdd)
          : 0;

    const rank = getCommanderRank(this.state.achievements.length);
    const activeSupplyEventLabel =
      this.meteorSpawnRemaining > 0 || this.meteors.length > 0
        ? '☄ 希少流星群'
        : this.resonanceZone
          ? `⚡ 共振域 (${Math.ceil(this.resonanceZone.timer)}s)`
          : null;

    this.onHudUpdate(
      {
        wave: this.state.wave,
        frontierWave: Math.max(this.state.wave, this.state.frontierWave),
        waveHold: this.state.waveHold,
        sector,
        localWave,
        sectorName: theme.name,
        sectorSubtitle: theme.jpName,
        sectorAccent: theme.accent,
        highestWave: this.state.highestWave,
        highestSectorCleared: cleared,
        formationName: this.currentFormationName,
        overclockTimer: this.overclockTimer,
        credits: this.state.credits,
        dps: Math.round(calculateDps(this.state, oc) * ach.powerMult * chip.flagshipPowerMult * chip.fireRateMult),
        darkMatter: this.state.darkMatter,
        totalDarkMatter: this.state.totalDarkMatter,
        dmMultiplier: getDmMultiplier(this.state.totalDarkMatter),
        autoBeamUnlocked: this.state.research.autoBeam >= 1,
        autoBeamEnabled: this.state.autoBeamEnabled,
        canAffordAnyResearch: RESEARCH_DEFS.some((def) => {
          const lv = this.state.research[def.id] ?? 0;
          return lv < def.max && this.state.darkMatter >= getResearchCost(def, lv);
        }),
        equippedModule: this.state.equippedModule,
        equippedModuleName: this.state.equippedModule
          ? (MODULE_DEFS.find((m) => m.id === this.state.equippedModule)?.name ?? '未装備')
          : '未装備',
        canAffordAnyModule: MODULE_DEFS.some((def) => {
          const lv = this.state.modules[def.id] ?? 0;
          if (lv >= def.max) return false;
          const cr = getModuleCreditCost(def, lv);
          const mats = getModuleMaterialCost(def.id, lv);
          return this.state.credits >= cr && hasEnoughMaterials(this.state.materials, mats);
        }),
        coreTickets: this.state.gacha.coreTickets,
        canPullGacha:
          canAffordGachaPull(this.state, 'ticket', 1) ||
          canAffordGachaPull(this.state, 'material', 1) ||
          canAffordGachaPull(this.state, 'dm', 1),
        sfx: this.state.sfx,
        bgm: this.state.bgm,
        bgmVolume: this.state.bgmVolume,
        materials: { ...this.state.materials },
        shieldHp: frontLayer ? frontLayer.hp : 0,
        shieldMaxHp: frontLayer
          ? frontLayer.maxHp
          : Math.round(
              getShieldMaxHp(this.state.upgrades.shield, 1, cleared, this.state.totalDarkMatter) *
                ach.defenseMult *
                chip.defenseHpMult
            ),
        frontLayerTier: frontLayer ? frontLayer.tier : 1,
        activeLayers,
        totalLayers: this.layers.length,
        defeatedCount: Math.min(this.totalWaveEnemies, this.waveDefeatedCount),
        totalWaveEnemies: Math.max(1, this.totalWaveEnemies),
        beamCooldown: this.beamCooldown,
        beamCooldownMax: Math.max(3, getBeamCooldownSeconds(this.state.research) * chip.beamCooldownMult),
        moduleCooldown: moduleCooldownMax > 0 ? Math.max(0, Math.min(moduleCooldownMax, this.moduleCooldown)) : 0,
        moduleCooldownMax,
        modulePassiveChance,
        moduleProcFlash: this.moduleProcFlash,
        pendingDarkMatter: Math.floor(
          getPendingDarkMatter(Math.max(this.state.wave, this.state.frontierWave), this.state.research) *
            ach.dmMult *
            chip.dmMult
        ),
        waveBanner: this.waveBanner,
        cannonTier: this.state.cannonTier,
        cannonMerges: this.getCannonMergeOptions(),
        droneMerges: this.getDroneMergeOptions(),
        shieldMerges: this.getShieldMergeOptions(),
        achievementsUnlockedCount: this.state.achievements.length,
        achievementsTotalCount: ACHIEVEMENT_DEFS.length,
        commanderRankTitle: rank.title,
        commanderRankColor: rank.color,
        activeSupplyEventLabel,
        tutorialProgressText: this.getTutorialProgressText(),
        status: {
          cannonTier: this.state.cannonTier,
          baseDamage: Math.round(
            getBulletDamage(
              this.state.upgrades.damage,
              this.state.totalDarkMatter,
              cleared,
              this.state.cannonTier
            ) *
              oc *
              ach.powerMult *
              chip.flagshipPowerMult
          ),
          baseFireRate: getFireRate(this.state.upgrades.fireRate) * chip.fireRateMult,
          baseShots: 1 + this.state.upgrades.multishot,
          critChance: Math.min(0.95, getCritChance(this.state.research) + chip.critChanceAdd),
          dronesAlive,
          dronesTotal: this.drones.length,
          droneTiers: [...this.state.droneTiers],
          droneInterceptDmgT1: Math.round(
            getDroneInterceptDamage(
              this.state.upgrades.droneIntercept,
              this.state.totalDarkMatter,
              1,
              cleared
            ) *
              oc *
              ach.powerMult *
              chip.droneInterceptMult
          ),
          droneInterceptCooldown: Math.max(
            0.16,
            getDroneInterceptCooldown(this.state.research) * chip.droneInterceptCooldownMult
          ),
          droneAttackDmgT1: Math.round(
            getBulletDamage(this.state.upgrades.damage, this.state.totalDarkMatter, cleared) *
              DRONE_ATTACK_DAMAGE_RATIO *
              oc *
              ach.powerMult *
              chip.droneAttackMult
          ),
          droneMaxHpT1: Math.round(
            getDroneMaxHp(this.state.upgrades.droneArmor, 1, cleared, this.state.totalDarkMatter) *
              ach.defenseMult *
              chip.droneHpMult
          ),
          droneRespawnSec: Math.max(
            1.5,
            Number((getDroneRespawnSeconds(this.state.research) * chip.droneRespawnMult).toFixed(1))
          ),
          shieldTiers: [...this.state.shieldTiers],
          shieldRegenPerSec:
            getShieldRegenPerSec(
              this.state.upgrades.shield,
              frontLayer ? frontLayer.tier : 1,
              cleared,
              this.state.totalDarkMatter
            ) *
            ach.defenseMult *
            chip.defenseRegenMult,
          creditMultiplier:
            getCreditMultiplier(this.state.upgrades.creditAmp) *
            getSectorCreditMultiplier(cleared) *
            oc *
            ach.creditMult *
            chip.creditMult,
          sectorPowerMult: getSectorPowerMultiplier(cleared),
          sectorDefenseMult: getSectorDefenseMultiplier(cleared),
          sectorCreditMult: getSectorCreditMultiplier(cleared),
          sectorDropMult: getSectorDropMultiplier(cleared),
          enemyHp,
          enemyReward,
          enemyBulletHpNormal: getEnemyBulletHp(this.state.wave, false),
          enemyBulletHpBoss: getEnemyBulletHp(this.state.wave, activeBossTier),
          enemyBulletDmgNormal: getEnemyBulletDamage(this.state.wave, false),
          enemyBulletDmgBoss: getEnemyBulletDamage(this.state.wave, activeBossTier)
        }
      },
      this.state
    );
  }
}
