export type EnemyType = 'scout' | 'striker' | 'commander' | 'boss';

export type MaterialId = 'alloy' | 'quantum' | 'plasma';

export type MaterialInventory = Record<MaterialId, number>;

export type UpgradeCategory = 'base' | 'drone' | 'defense' | 'other';

export type BuyMode = 1 | 10 | 100 | 'max';

export type UpgradeId =
  | 'damage'
  | 'fireRate'
  | 'multishot'
  | 'drones'
  | 'droneIntercept'
  | 'droneArmor'
  | 'shield'
  | 'shieldLayers'
  | 'creditAmp';

export interface UpgradeLevels {
  damage: number;
  fireRate: number;
  multishot: number;
  drones: number;
  droneIntercept: number;
  droneArmor: number;
  shield: number;
  shieldLayers: number;
  creditAmp: number;
}

export interface CodexData {
  kills: Record<EnemyType, number>;
  materialsFound: Record<MaterialId, number>;
  maxDroneTier: number;
  maxShieldTier: number;
}

export interface GameState {
  codex: CodexData;
  credits: number;
  wave: number;
  highestWave: number;
  darkMatter: number;
  sfx: boolean;
  materials: MaterialInventory;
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
  materialCost?: (currentLevel: number) => MaterialInventory;
  describe: (level: number, state: GameState) => string;
}

export interface MergeOption {
  kind: 'drone' | 'shield';
  fromTier: number; // 1-based (e.g. 1 means Tier 1 -> Tier 2)
  toTier: number;
  haveCount: number;
  needCount: number;
  creditCost: number;
  materialCost: MaterialInventory;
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
  hitFlash: number;
  fireTimer: number;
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
}

export interface EnemyBullet {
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
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface CombatStatusSummary {
  baseDamage: number;
  baseFireRate: number;
  baseShots: number;
  dronesAlive: number;
  dronesTotal: number;
  droneTiers: number[];
  droneInterceptDmgT1: number;
  droneAttackDmgT1: number;
  droneMaxHpT1: number;
  droneRespawnSec: number;
  shieldTiers: number[];
  shieldRegenPerSec: number;
  creditMultiplier: number;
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
}

export interface HudSnapshot {
  wave: number;
  highestWave: number;
  credits: number;
  dps: number;
  darkMatter: number;
  dmMultiplier: number;
  sfx: boolean;
  materials: MaterialInventory;
  shieldHp: number;
  shieldMaxHp: number;
  frontLayerTier: number;
  activeLayers: number;
  totalLayers: number;
  defeatedCount: number;
  totalWaveEnemies: number;
  beamCooldown: number;
  pendingDarkMatter: number;
  waveBanner: string;
  droneMerges: MergeOption[];
  shieldMerges: MergeOption[];
  status: CombatStatusSummary;
}
