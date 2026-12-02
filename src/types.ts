export type EnemyType =
  | 'scout'
  | 'striker'
  | 'commander'
  | 'aegis'
  | 'splitter'
  | 'sniper'
  | 'interceptor'
  | 'hacker'
  | 'ufo'
  | 'miniBossAssault'
  | 'miniBossCarrier'
  | 'miniBossBuster'
  | 'midBoss'
  | 'grandBoss';

export type BossTier = 'mini' | 'mid' | 'grand';

export type AnomalyKind = 'warp' | 'giant' | 'clone';

export type HackMode = 'power' | 'speed' | 'armor' | 'shutdown';

export type CommandOrderKind = 'atk' | 'def' | 'spd';

export type AchievementBonusKind = 'power' | 'credit' | 'drop' | 'dm' | 'defense';

export type SupplyEventKind = 'meteor' | 'goldUfo' | 'resonance';

export interface AchievementStats {
  totalPrestiges: number;
  totalRescues: number;
  maxBeamVaporized: number;
  totalSupplyEvents: number;
  totalMeteorsDestroyed: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  bonusKind: AchievementBonusKind;
  bonusValue: number;
  check: (state: GameState) => boolean;
}

export interface MeteorEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  reward: number;
  rot: number;
  rotSpeed: number;
  hitFlash: number;
}

export interface ResonanceZone {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  timer: number;
  duration: number;
  overclockAdded: number;
}

export type FormationId =
  | 'grid'
  | 'vspear'
  | 'pincer'
  | 'swarm'
  | 'phalanx'
  | 'miniBoss'
  | 'midBoss'
  | 'grandBoss';

export type EnemyBulletKind =
  | 'standard'
  | 'aimed'
  | 'burst'
  | 'cluster'
  | 'clusterChild'
  | 'sniper'
  | 'heavyMissile'
  | 'bossSpread'
  | 'bossLaser'
  | 'bossRain';

export type MaterialId = 'alloy' | 'quantum' | 'plasma' | 'chrono' | 'starcore';

export type MaterialInventory = Record<MaterialId, number>;

export type UpgradeCategory = 'base' | 'drone' | 'defense' | 'other';

export type BuyMode = 1 | 10 | 100 | 'max';

export type UpgradeId =
  | 'damage'
  | 'fireRate'
  | 'multishot'
  | 'manualCannon'
  | 'drones'
  | 'droneIntercept'
  | 'droneArmor'
  | 'shield'
  | 'shieldLayers'
  | 'creditAmp';

export type ModuleId = 'homing' | 'chain' | 'nova' | 'emp';

export type ModuleLevels = Record<ModuleId, number>;

export interface ModuleDef {
  id: ModuleId;
  name: string;
  tag: string;
  color: string;
  baseCost: number;
  scale: number;
  max: number;
  describe: (level: number) => string;
}

export type ResearchId =
  | 'autoBeam'
  | 'autoMagnet'
  | 'startCredits'
  | 'critCannon'
  | 'droneAi'
  | 'dmExtractor'
  | 'mergeDiscount'
  | 'overclockExt'
  | 'startTier';

export type ResearchLevels = Record<ResearchId, number>;

export interface ResearchDef {
  id: ResearchId;
  name: string;
  tag: string;
  baseCost: number;
  scale: number;
  max: number;
  describe: (level: number) => string;
}

export interface UpgradeLevels {
  damage: number;
  fireRate: number;
  multishot: number;
  manualCannon: number;
  drones: number;
  droneIntercept: number;
  droneArmor: number;
  shield: number;
  shieldLayers: number;
  creditAmp: number;
}

export interface CodexData {
  kills: Record<EnemyType, number>;
  anomalies: Record<AnomalyKind, number>;
  materialsFound: Record<MaterialId, number>;
  maxCannonTier: number;
  maxDroneTier: number;
  maxShieldTier: number;
}

export type FlagshipHullId = 'aegis' | 'viper' | 'twin' | 'cyber' | 'valkyrie' | 'sovereign';

export type FlagshipPaletteId =
  | 'tier'
  | 'cobalt'
  | 'crimson'
  | 'emerald'
  | 'amethyst'
  | 'solar'
  | 'stealth'
  | 'prism';

export type ChipSlot = 'flagship' | 'drone' | 'defense';

export type ChipRarity = 'N' | 'R' | 'SR' | 'SSR';

export type ChipId =
  | 'fs_n_power'
  | 'fs_r_rapid'
  | 'fs_r_beam'
  | 'fs_sr_crit'
  | 'fs_sr_module'
  | 'fs_ssr_omega'
  | 'dr_n_intercept'
  | 'dr_r_armor'
  | 'dr_r_assault'
  | 'dr_sr_ciws'
  | 'dr_sr_salvage'
  | 'dr_ssr_aegis'
  | 'df_n_hull'
  | 'df_r_regen'
  | 'df_r_credit'
  | 'df_sr_fortress'
  | 'df_sr_overclock'
  | 'df_ssr_bastion';

export type GachaPayMethod = 'ticket' | 'material' | 'dm';

export interface ChipDef {
  id: ChipId;
  slot: ChipSlot;
  rarity: ChipRarity;
  name: string;
  shortTag: string;
  describe: (star: number) => string;
}

export interface GachaState {
  coreTickets: number;
  coreCrystals: number;
  pity: number;
  totalPulls: number;
  chips: Partial<Record<ChipId, number>>; // 1..5 star level
  equippedChips: Record<ChipSlot, ChipId | null>;
  runTicketClearedWave: number;
  welcomeBonusGranted: boolean;
}

export interface ChipRollResult {
  chipId: ChipId;
  rarity: ChipRarity;
  slot: ChipSlot;
  isNew: boolean;
  newStar: number;
  crystalsGained: number;
  wasPity: boolean;
  overclockUpgrade: boolean;
}

export interface ChipBonusSummary {
  ownedCount: number;
  // Flagship
  flagshipPowerMult: number;
  fireRateMult: number;
  beamDamageMult: number;
  beamCooldownMult: number;
  critChanceAdd: number;
  critMultAdd: number;
  modulePowerMult: number;
  moduleCooldownMult: number;
  moduleProcChanceAdd: number;
  bossDamageMult: number;
  // Drone
  droneInterceptMult: number;
  droneHpMult: number;
  droneRespawnMult: number;
  droneAttackMult: number;
  droneAttackCooldownMult: number;
  droneInterceptCooldownMult: number;
  droneRegenMult: number;
  // Defense
  defenseHpMult: number;
  defenseRegenMult: number;
  defenseDamageTakenMult: number;
  regenJamMult: number;
  // Economy / utility
  creditMult: number;
  dropMult: number;
  grabRadiusMult: number;
  dmMult: number;
  overclockDurationMult: number;
}

export interface GameState {
  commanderName: string;
  flagshipHull: FlagshipHullId;
  flagshipPalette: FlagshipPaletteId;
  tutorialStep: number; // 0..5 active, 6 = completed
  tutorialSkipped: boolean;
  codex: CodexData;
  gacha: GachaState;
  achievements: string[];
  achievementStats: AchievementStats;
  credits: number;
  wave: number;
  highestWave: number;
  frontierWave: number;
  waveHold: boolean;
  highestSectorCleared: number;
  darkMatter: number;
  totalDarkMatter: number;
  research: ResearchLevels;
  equippedModule: ModuleId | null;
  modules: ModuleLevels;
  autoBeamEnabled: boolean;
  sfx: boolean;
  bgm: boolean;
  bgmVolume: number;
  materials: MaterialInventory;
  // Cannon (Multi-laser) tier (1-based)
  cannonTier: number;
  // Index 0 = Tier 1 count, Index 1 = Tier 2 count, ...
  droneTiers: number[];
  shieldTiers: number[];
  upgrades: UpgradeLevels;
  lastSaved: number;
}

export interface UpgradeDef {
  id: UpgradeId;
  category: UpgradeCategory;
  name: string;
  baseCost: number;
  scale: number;
  max: number;
  initialLevel: number;
  unlockWave?: number;
  costMultiplier?: (state: GameState) => number;
  materialCost?: (currentLevel: number, state: GameState) => MaterialInventory;
  describe: (level: number, state: GameState) => string;
}

export interface MergeOption {
  kind: 'cannon' | 'drone' | 'shield';
  fromTier: number; // 1-based (e.g. 1 means Tier 1 -> Tier 2)
  toTier: number;
  haveCount: number;
  needCount: number;
  creditCost: number;
  materialCost: MaterialInventory;
  requiredWave?: number;
  currentWave?: number;
  canMerge: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface Star {
  x: number;
  y: number;
  r: number;
  sp: number;
  a: number;
}

export interface Enemy {
  type: EnemyType;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  reward: number;
  color: string;
  coreColor?: string;
  hitFlash: number;
  fireTimer: number;
  bossTier?: BossTier;
  isSplitChild?: boolean;
  isBonus?: boolean;
  vx?: number;
  aimTimer?: number;
  aimDuration?: number;
  aimTargetX?: number;
  aimTargetY?: number;
  burstRemaining?: number;
  burstCooldown?: number;
  burstKind?: EnemyBulletKind;
  attackStep?: number;
  summonTimer?: number;
  summonsDone?: number;
  phase?: number;
  wingAngle?: number;
  shieldTimer?: number;
  shieldCooldown?: number;
  dashCooldown?: number;
  dashVx?: number;
  gravityCooldown?: number;
  lastVolleyId?: number;
  volleyHits?: number;
  anomalyKind?: AnomalyKind;
  anomalyTimer?: number;
  anomalyCloned?: boolean;
  interceptCooldown?: number;
  hackCooldown?: number;
  hackCastTimer?: number;
  hackCastDuration?: number;
  hackTargetDroneIdx?: number;
  hackMode?: HackMode;
  hackHoldTimer?: number;
  commandBuff?: CommandOrderKind;
  commandBuffTimer?: number;
  commandSource?: Enemy | null;
}

export interface DroneUnit {
  tier: number; // 1-based
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  respawnTimer: number;
  fireTimer: number;
  hitFlash: number;
  hackedBy?: Enemy | null;
  hackMode?: HackMode;
  hackFireTimer?: number;
  boostTimer?: number;
}

export interface DefenseLayer {
  tier: number; // 1-based
  hp: number;
  maxHp: number;
  flash: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  color: string;
  r: number;
  antiAir?: boolean;
  isCrit?: boolean;
  volleyId?: number;
}

export interface EnemyBullet {
  kind: EnemyBulletKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  color: string;
  r: number;
  isBoss: boolean;
  splitY?: number;
  priorityBonus?: number;
}

export interface DropItem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  material: MaterialId;
  amount: number;
  bobPhase: number;
  magnetized: boolean;
}

export interface InterceptBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
  width?: number;
}

export interface HomingMissile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  color: string;
}

export interface LightningArc {
  points: Point[];
  color: string;
  life: number;
  maxLife: number;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
  isEmp?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface ClickRing {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color?: string;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface CombatStatusSummary {
  cannonTier: number;
  baseDamage: number;
  baseFireRate: number;
  baseShots: number;
  critChance: number;
  dronesAlive: number;
  dronesTotal: number;
  droneTiers: number[];
  droneInterceptDmgT1: number;
  droneInterceptCooldown: number;
  droneAttackDmgT1: number;
  droneMaxHpT1: number;
  droneRespawnSec: number;
  shieldTiers: number[];
  shieldRegenPerSec: number;
  creditMultiplier: number;
  sectorPowerMult: number;
  sectorDefenseMult: number;
  sectorCreditMult: number;
  sectorDropMult: number;
  enemyHp: Record<EnemyType, number>;
  enemyReward: Record<EnemyType, number>;
  enemyBulletHpNormal: number;
  enemyBulletHpBoss: number;
  enemyBulletDmgNormal: number;
  enemyBulletDmgBoss: number;
}

export interface OfflineRewardReport {
  elapsedSec: number;
  cappedSec: number;
  estimatedKills: number;
  creditsEarned: number;
  materialsEarned: MaterialInventory;
  ticketsEarned?: number;
}

export interface HudSnapshot {
  wave: number;
  frontierWave: number;
  waveHold: boolean;
  sector: number;
  localWave: number;
  sectorName: string;
  sectorSubtitle: string;
  sectorAccent: string;
  highestWave: number;
  highestSectorCleared: number;
  formationName: string;
  overclockTimer: number;
  credits: number;
  dps: number;
  darkMatter: number;
  totalDarkMatter: number;
  dmMultiplier: number;
  autoBeamUnlocked: boolean;
  autoBeamEnabled: boolean;
  canAffordAnyResearch: boolean;
  equippedModule: ModuleId | null;
  equippedModuleName: string;
  canAffordAnyModule: boolean;
  sfx: boolean;
  bgm: boolean;
  bgmVolume: number;
  materials: MaterialInventory;
  shieldHp: number;
  shieldMaxHp: number;
  frontLayerTier: number;
  activeLayers: number;
  totalLayers: number;
  defeatedCount: number;
  totalWaveEnemies: number;
  beamCooldown: number;
  beamCooldownMax: number;
  moduleCooldown: number;
  moduleCooldownMax: number;
  modulePassiveChance: number;
  moduleProcFlash: number;
  achievementsUnlockedCount: number;
  achievementsTotalCount: number;
  commanderRankTitle: string;
  commanderRankColor: string;
  activeSupplyEventLabel: string | null;
  tutorialProgressText: string;
  coreTickets: number;
  canPullGacha: boolean;
  pendingDarkMatter: number;
  waveBanner: string;
  cannonTier: number;
  cannonMerges: MergeOption[];
  droneMerges: MergeOption[];
  shieldMerges: MergeOption[];
  status: CombatStatusSummary;
}
