import type {
  BuyMode,
  EnemyType,
  GameState,
  MaterialId,
  MaterialInventory,
  UpgradeCategory,
  UpgradeDef
} from './types';

export const BEAM_COOLDOWN_SECONDS = 14;
export const PRESTIGE_UNLOCK_WAVE = 5;
export const SHIELD_LAYERS_UNLOCK_WAVE = 3;
export const DRONE_RESPAWN_SECONDS = 12;
export const OFFLINE_MIN_SECONDS = 30;
export const OFFLINE_MAX_SECONDS = 24 * 60 * 60;

// Merge rules: 6 drones of Tier N -> 1 drone of Tier N+1; 5 defense layers of Tier N -> 1 layer of Tier N+1
export const DRONE_TIER_CAP = 6;
export const SHIELD_TIER_CAP = 5;

export const MATERIAL_IDS: readonly MaterialId[] = ['alloy', 'quantum', 'plasma'];

export interface MaterialMeta {
  id: MaterialId;
  name: string;
  shortName: string;
  color: string;
  glow: string;
}

export const MATERIAL_META: Record<MaterialId, MaterialMeta> = {
  alloy: {
    id: 'alloy',
    name: 'チタン装甲片',
    shortName: '装甲片',
    color: '#60a5fa',
    glow: 'rgba(96, 165, 250, 0.35)'
  },
  quantum: {
    id: 'quantum',
    name: '量子コア',
    shortName: '量子コア',
    color: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.38)'
  },
  plasma: {
    id: 'plasma',
    name: 'プラズマ結晶',
    shortName: 'プラズマ',
    color: '#fb923c',
    glow: 'rgba(251, 146, 60, 0.42)'
  }
};

export interface TierStyle {
  frame: string;
  core: string;
  aura: string;
  line: string;
  label: string;
}

const TIER_STYLES: readonly TierStyle[] = [
  { frame: '#38bdf8', core: '#facc15', aura: 'rgba(56, 189, 248, 0.22)', line: 'rgba(56, 189, 248, 0.82)', label: 'T1' },
  { frame: '#34d399', core: '#fde047', aura: 'rgba(52, 211, 153, 0.25)', line: 'rgba(52, 211, 153, 0.88)', label: 'T2' },
  { frame: '#facc15', core: '#f97316', aura: 'rgba(250, 204, 21, 0.26)', line: 'rgba(250, 204, 21, 0.90)', label: 'T3' },
  { frame: '#c084fc', core: '#38bdf8', aura: 'rgba(192, 132, 252, 0.28)', line: 'rgba(192, 132, 252, 0.92)', label: 'T4' },
  { frame: '#fb7185', core: '#fef08a', aura: 'rgba(251, 113, 133, 0.30)', line: 'rgba(251, 113, 133, 0.94)', label: 'T5' }
];

export function getTierStyle(tier: number): TierStyle {
  const idx = Math.max(0, Math.min(TIER_STYLES.length - 1, tier - 1));
  return { ...TIER_STYLES[idx], label: `T${tier}` };
}

// Each merged Tier is strictly stronger than the merged components (+α bonus!)
// Drone: 6x Tier N -> 1x Tier N+1 with 7.2x power & HP
export function getDroneTierMultiplier(tier: number): number {
  return Math.pow(7.2, Math.max(0, tier - 1));
}

// Shield Layer: 5x Tier N -> 1x Tier N+1 with 6.2x HP & regen
export function getShieldTierMultiplier(tier: number): number {
  return Math.pow(6.2, Math.max(0, tier - 1));
}

export function getDroneMergeCreditCost(fromTier: number): number {
  return Math.floor(600 * Math.pow(5.5, fromTier - 1));
}

export function getDroneMergeMaterialCost(fromTier: number): MaterialInventory {
  const scale = Math.pow(3, fromTier - 1);
  return {
    alloy: Math.round(4 * scale),
    quantum: Math.round(3 * scale),
    plasma: Math.round(1 * scale)
  };
}

export function getShieldMergeCreditCost(fromTier: number): number {
  return Math.floor(1500 * Math.pow(6, fromTier - 1));
}

export function getShieldMergeMaterialCost(fromTier: number): MaterialInventory {
  const scale = Math.pow(3, fromTier - 1);
  return {
    alloy: Math.round(6 * scale),
    quantum: Math.round(4 * scale),
    plasma: Math.round(2 * scale)
  };
}

export interface CategoryMeta {
  id: UpgradeCategory;
  label: string;
}

export const UPGRADE_CATEGORIES: readonly CategoryMeta[] = [
  { id: 'base', label: '基地' },
  { id: 'drone', label: 'ドローン' },
  { id: 'defense', label: '防衛ライン' },
  { id: 'other', label: 'その他' }
];

const ENEMY_BASE_STATS: Record<EnemyType, { hp: number; reward: number }> = {
  scout: { hp: 12, reward: 4 },
  striker: { hp: 18, reward: 6 },
  commander: { hp: 28, reward: 9 },
  boss: { hp: 280, reward: 95 }
};

export function getEnemyHp(type: EnemyType, wave: number): number {
  const hpScale = Math.pow(1.4, wave - 1);
  return Math.round(ENEMY_BASE_STATS[type].hp * hpScale);
}

export function getEnemyReward(type: EnemyType, wave: number, creditAmpLevel: number): number {
  const rewardScale = Math.pow(1.28, wave - 1);
  const raw = Math.round(ENEMY_BASE_STATS[type].reward * rewardScale);
  return Math.max(1, Math.round(raw * getCreditMultiplier(creditAmpLevel)));
}

const SHIELD_T1_RECIPES: readonly MaterialInventory[] = [
  { alloy: 3, quantum: 2, plasma: 1 },
  { alloy: 6, quantum: 4, plasma: 2 },
  { alloy: 12, quantum: 7, plasma: 4 },
  { alloy: 20, quantum: 12, plasma: 7 }
];

export function getShieldLayerMaterialCost(t1Count: number): MaterialInventory {
  const idx = Math.max(0, Math.min(SHIELD_T1_RECIPES.length - 1, t1Count - 1));
  return SHIELD_T1_RECIPES[idx];
}

export function hasEnoughMaterials(inv: MaterialInventory, req: MaterialInventory): boolean {
  return inv.alloy >= req.alloy && inv.quantum >= req.quantum && inv.plasma >= req.plasma;
}

export function getDmMultiplier(darkMatter: number): number {
  return 1 + darkMatter * 0.25;
}

export function getBulletDamage(level: number, darkMatter: number): number {
  return (8 + (level - 1) * 6) * Math.pow(1.12, level - 1) * getDmMultiplier(darkMatter);
}

export function getFireRate(level: number): number {
  return 1.8 + (level - 1) * 0.45;
}

export function getDroneInterceptDamage(level: number, darkMatter: number, tier = 1): number {
  const base = (10 + (level - 1) * 7) * Math.pow(1.1, level - 1) * getDmMultiplier(darkMatter);
  return Math.round(base * getDroneTierMultiplier(tier));
}

export function getDroneMaxHp(level: number, tier = 1): number {
  const base = 45 + (level - 1) * 28 * Math.pow(1.08, level - 1);
  return Math.round(base * getDroneTierMultiplier(tier));
}

export function getEnemyBulletHp(wave: number, isBoss: boolean): number {
  const base = isBoss ? 55 : 26;
  return Math.round(base * Math.pow(1.3, wave - 1));
}

export function getEnemyBulletDamage(wave: number, isBoss: boolean): number {
  const base = isBoss ? 16 : 10;
  return Math.round(base * Math.pow(1.28, wave - 1));
}

export function getShieldMaxHp(level: number, tier = 1): number {
  const base = 100 + (level - 1) * 50 * Math.pow(1.09, level - 1);
  return Math.round(base * getShieldTierMultiplier(tier));
}

export function getShieldRegenPerSec(level: number, tier = 1): number {
  return (3 + (level - 1) * 1.6) * getShieldTierMultiplier(tier);
}

export function getCreditMultiplier(level: number): number {
  return 1 + level * 0.35;
}

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  const steps = Math.max(0, currentLevel - def.initialLevel);
  return Math.floor(def.baseCost * Math.pow(def.scale, steps));
}

export interface BulkPurchasePlan {
  count: number;
  creditCost: number;
  materialCost: MaterialInventory | null;
  canBuy: boolean;
}

export function calculateBulkUpgrade(
  def: UpgradeDef,
  currentLevel: number,
  credits: number,
  materials: MaterialInventory,
  mode: BuyMode
): BulkPurchasePlan {
  const remaining = Math.max(0, def.max - currentLevel);
  if (remaining <= 0) {
    return { count: 0, creditCost: 0, materialCost: null, canBuy: false };
  }

  if (mode === 'max') {
    let count = 0;
    let totalCr = 0;
    const totalMat: MaterialInventory = { alloy: 0, quantum: 0, plasma: 0 };

    for (let i = 0; i < remaining; i++) {
      const lv = currentLevel + i;
      const nextCr = getUpgradeCost(def, lv);
      if (totalCr + nextCr > credits) break;

      if (def.materialCost) {
        const req = def.materialCost(lv);
        if (
          totalMat.alloy + req.alloy > materials.alloy ||
          totalMat.quantum + req.quantum > materials.quantum ||
          totalMat.plasma + req.plasma > materials.plasma
        ) {
          break;
        }
        totalMat.alloy += req.alloy;
        totalMat.quantum += req.quantum;
        totalMat.plasma += req.plasma;
      }

      totalCr += nextCr;
      count += 1;
    }

    if (count > 0) {
      return {
        count,
        creditCost: totalCr,
        materialCost: def.materialCost ? totalMat : null,
        canBuy: true
      };
    }

    return {
      count: 1,
      creditCost: getUpgradeCost(def, currentLevel),
      materialCost: def.materialCost ? { ...def.materialCost(currentLevel) } : null,
      canBuy: false
    };
  }

  const target = Math.min(mode, remaining);
  let totalCr = 0;
  const totalMat: MaterialInventory = { alloy: 0, quantum: 0, plasma: 0 };

  for (let i = 0; i < target; i++) {
    const lv = currentLevel + i;
    totalCr += getUpgradeCost(def, lv);
    if (def.materialCost) {
      const req = def.materialCost(lv);
      totalMat.alloy += req.alloy;
      totalMat.quantum += req.quantum;
      totalMat.plasma += req.plasma;
    }
  }

  const matCost = def.materialCost ? totalMat : null;
  const canBuy = credits >= totalCr && (!matCost || hasEnoughMaterials(materials, matCost));
  return { count: target, creditCost: totalCr, materialCost: matCost, canBuy };
}

export function getPendingDarkMatter(wave: number): number {
  if (wave < PRESTIGE_UNLOCK_WAVE) return 0;
  return Math.floor(Math.pow(wave - 3, 1.35));
}

export function calculateDps(state: GameState): number {
  const dmg = getBulletDamage(state.upgrades.damage, state.darkMatter);
  const mainDps = dmg * getFireRate(state.upgrades.fireRate) * (1 + state.upgrades.multishot * 0.85);
  let droneWeight = 0;
  for (let i = 0; i < state.droneTiers.length; i++) {
    droneWeight += state.droneTiers[i] * getDroneTierMultiplier(i + 1);
  }
  const droneDps = droneWeight * dmg * 0.45;
  return mainDps + droneDps;
}

export function formatTierSummary(tiers: readonly number[], unit: string): string {
  const parts: string[] = [];
  for (let i = tiers.length - 1; i >= 0; i--) {
    if (tiers[i] > 0) parts.push(`T${i + 1}×${tiers[i]}`);
  }
  return parts.length > 0 ? parts.join(' / ') : `0${unit}`;
}

export function formatNumber(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return Math.floor(n).toLocaleString();
}

export const UPGRADE_DEFS: readonly UpgradeDef[] = [
  // 基地
  {
    id: 'damage',
    category: 'base',
    name: 'プラズマ砲強化',
    baseCost: 15,
    scale: 1.48,
    max: 999,
    initialLevel: 1,
    describe: (lv, state) => `基地威力 ${Math.round(getBulletDamage(lv, state.darkMatter))}`
  },
  {
    id: 'fireRate',
    category: 'base',
    name: '連射リアクター',
    baseCost: 25,
    scale: 1.55,
    max: 60,
    initialLevel: 1,
    describe: (lv) => `${getFireRate(lv).toFixed(1)} 発/秒`
  },
  {
    id: 'multishot',
    category: 'base',
    name: 'マルチレーザー',
    baseCost: 120,
    scale: 2.8,
    max: 6,
    initialLevel: 0,
    describe: (lv) => `同時 ${1 + lv} 連射`
  },

  // ドローン（Tier 1 増設 + 基本強化）
  {
    id: 'drones',
    category: 'drone',
    name: '迎撃ドローン増設 (T1)',
    baseCost: 45,
    scale: 1.85,
    max: DRONE_TIER_CAP,
    initialLevel: 0,
    describe: (_lv, state) => {
      const t1 = state.droneTiers[0] ?? 0;
      return `T1配備 ${t1}/${DRONE_TIER_CAP}機（6機でT2へ統合可能）`;
    }
  },
  {
    id: 'droneIntercept',
    category: 'drone',
    name: 'ドローン防空出力',
    baseCost: 40,
    scale: 1.55,
    max: 99,
    initialLevel: 1,
    describe: (lv, state) => `T1基準 対弾ダメージ ${getDroneInterceptDamage(lv, state.darkMatter, 1)}`
  },
  {
    id: 'droneArmor',
    category: 'drone',
    name: 'ドローン装甲強化',
    baseCost: 50,
    scale: 1.58,
    max: 99,
    initialLevel: 1,
    describe: (lv) => `T1基準 耐久 HP ${getDroneMaxHp(lv, 1)}`
  },

  // 防衛ライン（Tier 1 増設 + 基本耐久強化）
  {
    id: 'shield',
    category: 'defense',
    name: '防衛ライン耐久強化',
    baseCost: 35,
    scale: 1.52,
    max: 99,
    initialLevel: 1,
    describe: (lv) => `T1基準 1層HP ${getShieldMaxHp(lv, 1)} / 回復 +${getShieldRegenPerSec(lv, 1).toFixed(1)}/s`
  },
  {
    id: 'shieldLayers',
    category: 'defense',
    name: '防衛ライン増設 (T1)',
    baseCost: 700,
    scale: 3.0,
    max: SHIELD_TIER_CAP,
    initialLevel: 0,
    unlockWave: SHIELD_LAYERS_UNLOCK_WAVE,
    materialCost: (t1Count) => getShieldLayerMaterialCost(Math.max(1, t1Count)),
    describe: (_lv, state) => {
      const t1 = state.shieldTiers[0] ?? 0;
      return `T1配備 ${t1}/${SHIELD_TIER_CAP}枚（5枚でT2へ統合可能）`;
    }
  },

  // その他
  {
    id: 'creditAmp',
    category: 'other',
    name: '資源サルベージ',
    baseCost: 60,
    scale: 1.65,
    max: 99,
    initialLevel: 0,
    describe: (lv) => `獲得 CR x${getCreditMultiplier(lv).toFixed(2)}`
  }
];
