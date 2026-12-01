import type {
  BossTier,
  BuyMode,
  EnemyType,
  FormationId,
  GameState,
  MaterialId,
  MaterialInventory,
  ModuleDef,
  ModuleId,
  ResearchDef,
  ResearchId,
  ResearchLevels,
  UpgradeCategory,
  UpgradeDef
} from './types';

export const BEAM_COOLDOWN_SECONDS = 14;
export const PRESTIGE_UNLOCK_WAVE = 10;
export const SHIELD_LAYERS_UNLOCK_WAVE = 3;
export const DRONE_RESPAWN_SECONDS = 12;
export const OFFLINE_MIN_SECONDS = 30;
export const OFFLINE_MAX_SECONDS = 8 * 60 * 60;
export const WAVES_PER_SECTOR = 100;
export const MID_BOSS_OVERCLOCK_SECONDS = 30;
export const MID_BOSS_OVERCLOCK_MULT = 1.5;
export const WAVE_ADVANCE_SECONDS = 2.75;
export const SECTOR_WARP_SECONDS = 3.6;
export const WAVE_RETREAT_SECONDS = 3.25;

// Drone combat tuning
export const DRONE_ATTACK_DAMAGE_RATIO = 0.45;
export const DRONE_INTERCEPT_COOLDOWN = 0.44;
export const DRONE_INTERCEPT_MIN_Y_RATIO = 0.28;
export const DRONE_T1_BASE_CREDIT_COST = 45;

// Merge rules: 6 multishot additions (7-way) -> Cannon Tier+1; 6 drones -> Drone Tier+1; 5 defense layers -> Shield Tier+1
export const CANNON_MULTISHOT_CAP = 6;
export const DRONE_TIER_CAP = 6;
export const SHIELD_TIER_CAP = 5;

export const MATERIAL_IDS: readonly MaterialId[] = ['alloy', 'quantum', 'plasma', 'chrono', 'starcore'];

export function createEmptyMaterials(): MaterialInventory {
  return { alloy: 0, quantum: 0, plasma: 0, chrono: 0, starcore: 0 };
}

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
  },
  chrono: {
    id: 'chrono',
    name: 'クロノ結晶',
    shortName: 'クロノ',
    color: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.45)'
  },
  starcore: {
    id: 'starcore',
    name: '星核フラグメント',
    shortName: '星核',
    color: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.50)'
  }
};

export interface SectorTheme {
  id: number;
  name: string;
  jpName: string;
  bgTop: string;
  bgBottom: string;
  gridColor: string;
  accent: string;
  starColor: string;
  pattern: 'grid' | 'nebula' | 'solar' | 'hex' | 'singularity';
}

const BASE_SECTOR_THEMES: readonly Omit<SectorTheme, 'id'>[] = [
  {
    name: 'ORBITAL FRONTIER',
    jpName: '軌道前線宙域',
    bgTop: '#050816',
    bgBottom: '#0f172a',
    gridColor: 'rgba(56, 189, 248, 0.08)',
    accent: '#38bdf8',
    starColor: '226,232,240',
    pattern: 'grid'
  },
  {
    name: 'EMERALD NEBULA',
    jpName: '翠玉星雲帯',
    bgTop: '#03120e',
    bgBottom: '#0a221c',
    gridColor: 'rgba(52, 211, 153, 0.10)',
    accent: '#34d399',
    starColor: '167,243,208',
    pattern: 'nebula'
  },
  {
    name: 'HELIOS BELT',
    jpName: 'ヘリオス恒星帯',
    bgTop: '#160904',
    bgBottom: '#291208',
    gridColor: 'rgba(251, 191, 36, 0.10)',
    accent: '#fbbf24',
    starColor: '254,240,138',
    pattern: 'solar'
  },
  {
    name: 'VOID HORIZON',
    jpName: '虚無地平域',
    bgTop: '#0d0618',
    bgBottom: '#1e1033',
    gridColor: 'rgba(192, 132, 252, 0.11)',
    accent: '#c084fc',
    starColor: '233,213,255',
    pattern: 'hex'
  },
  {
    name: 'OMEGA CORE',
    jpName: 'オメガ中枢宙域',
    bgTop: '#14040a',
    bgBottom: '#270914',
    gridColor: 'rgba(251, 113, 133, 0.12)',
    accent: '#fb7185',
    starColor: '254,205,211',
    pattern: 'singularity'
  }
];

function toRoman(num: number): string {
  const table: readonly [number, string][] = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I']
  ];
  let n = Math.max(1, Math.floor(num));
  let out = '';
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function getSectorFromWave(globalWave: number): number {
  return Math.floor(Math.max(0, globalWave - 1) / WAVES_PER_SECTOR) + 1;
}

export function getLocalWave(globalWave: number): number {
  return ((Math.max(1, globalWave) - 1) % WAVES_PER_SECTOR) + 1;
}

export function getSectorTheme(sector: number): SectorTheme {
  const s = Math.max(1, Math.floor(sector));
  const idx = (s - 1) % BASE_SECTOR_THEMES.length;
  const loop = Math.floor((s - 1) / BASE_SECTOR_THEMES.length);
  const base = BASE_SECTOR_THEMES[idx];
  if (loop === 0) {
    return { id: s, ...base };
  }
  const suffix = toRoman(loop + 1);
  return {
    id: s,
    ...base,
    name: `DEEP ${base.name} ${suffix}`,
    jpName: `深層・${base.jpName} ${suffix}`
  };
}

export function getBossTierForWave(globalWave: number): BossTier | null {
  const local = getLocalWave(globalWave);
  if (local === 100) return 'grand';
  if (local === 50) return 'mid';
  if (local % 10 === 0) return 'mini';
  return null;
}

export function getMiniBossTypeForWave(globalWave: number): 'miniBossAssault' | 'miniBossCarrier' | 'miniBossBuster' {
  const local = getLocalWave(globalWave);
  const slot = Math.floor(local / 10); // 1,2,3,4,6,7,8,9
  const index = (slot > 5 ? slot - 2 : slot - 1) % 3;
  if (index === 0) return 'miniBossAssault';
  if (index === 1) return 'miniBossCarrier';
  return 'miniBossBuster';
}

export interface FormationMeta {
  id: FormationId;
  name: string;
  enName: string;
  trait: string;
  unlockWave: number;
}

export const FORMATION_META: Record<FormationId, FormationMeta> = {
  grid: { id: 'grid', name: '標準陣形', enName: 'STANDARD GRID', trait: 'バランス編隊', unlockWave: 1 },
  vspear: { id: 'vspear', name: 'V字突撃', enName: 'V-SPEAR ASSAULT', trait: '強襲降下×1.45', unlockWave: 2 },
  pincer: { id: 'pincer', name: '両翼包囲', enName: 'TWIN PINCER', trait: '挟撃連射×1.25', unlockWave: 3 },
  swarm: { id: 'swarm', name: '大群スウォーム', enName: 'SWARM RUSH', trait: '大群＆高速×1.35', unlockWave: 3 },
  phalanx: { id: 'phalanx', name: '護衛ファランクス', enName: 'AEGIS PHALANX', trait: '重盾壁HP×1.25', unlockWave: 4 },
  miniBoss: { id: 'miniBoss', name: '小ボス艦隊', enName: 'SUB-BOSS FLEET', trait: '特殊ボス戦', unlockWave: 10 },
  midBoss: { id: 'midBoss', name: '中ボス要塞艦隊', enName: 'MID-BOSS FORTRESS', trait: '要塞障壁戦', unlockWave: 50 },
  grandBoss: { id: 'grandBoss', name: 'セクター旗艦決戦', enName: 'SECTOR RULER', trait: '3段階決戦', unlockWave: 100 }
};

export interface EnemyMeta {
  type: EnemyType;
  name: string;
  enName: string;
  role: string;
  color: string;
  coreColor?: string;
  baseHp: number;
  baseReward: number;
  drops: string;
  note: string;
  isBoss?: boolean;
  bossTier?: BossTier;
}

export const ENEMY_TYPES: readonly EnemyType[] = [
  'scout',
  'striker',
  'commander',
  'aegis',
  'splitter',
  'sniper',
  'interceptor',
  'hacker',
  'ufo',
  'miniBossAssault',
  'miniBossCarrier',
  'miniBossBuster',
  'midBoss',
  'grandBoss'
];

export const ENEMY_META: Record<EnemyType, EnemyMeta> = {
  scout: {
    type: 'scout',
    name: 'スカウト',
    enName: 'SCOUT',
    role: '前衛・突撃偵察機',
    color: '#34d399',
    baseHp: 20,
    baseReward: 5,
    drops: '装甲片',
    note: '前衛で編隊の進軍速度を押し上げる（最大+20%）軽量突撃機。放置すると防衛ラインへ急接近する。'
  },
  striker: {
    type: 'striker',
    name: 'ストライカー',
    enName: 'STRIKER',
    role: '中衛・連射主力機',
    color: '#38bdf8',
    baseHp: 34,
    baseReward: 8,
    drops: '装甲片 / 量子コア',
    note: 'Wave4から2連バースト弾・狙い撃ち弾を高回転で浴びせる中衛の主力アタッカー。'
  },
  commander: {
    type: 'commander',
    name: 'コマンダー',
    enName: 'COMMANDER',
    role: '後衛・戦術指揮官機',
    color: '#a855f7',
    baseHp: 38,
    baseReward: 15,
    drops: '装甲片 / 量子コア / プラズマ / クロノ / 星核(極稀)',
    note: 'Wave3から3種の戦術号令（攻撃ATK/装甲DEF/突撃SPD）を周期発令し配下を強化。発令元を倒すと指揮崩壊で全バフ即解除！'
  },
  aegis: {
    type: 'aegis',
    name: 'イージス艦',
    enName: 'AEGIS GUARD',
    role: '前衛・超重装甲盾役（W4〜）',
    color: '#60a5fa',
    coreColor: '#e0f2fe',
    baseHp: 95,
    baseReward: 18,
    drops: '装甲片（高率）/ 量子コア',
    note: '前面シールドで通常弾ダメージを20%軽減する超重装甲の盾役。圧倒的HPで後衛を守る。'
  },
  splitter: {
    type: 'splitter',
    name: 'スプリッター',
    enName: 'SPLITTER',
    role: '中衛・分裂機（W6〜）',
    color: '#facc15',
    coreColor: '#f97316',
    baseHp: 22,
    baseReward: 7,
    drops: '装甲片 / 量子コア / クロノ',
    note: '撃破すると高速射撃する小型子機2体へ分裂。放置すると弾幕が一気に膨らむ変則機。'
  },
  sniper: {
    type: 'sniper',
    name: 'スナイパー',
    enName: 'SNIPER',
    role: '後衛・対ドローン超高速狙撃艦（W7〜）',
    color: '#fb923c',
    coreColor: '#fef08a',
    baseHp: 18,
    baseReward: 16,
    drops: '量子コア / プラズマ / クロノ / 星核(稀)',
    note: '稼働ドローンを100%優先ロックし超音速レールガンで狙撃。ドローン不在時は防衛ラインの回復を3.5秒停止させる。'
  },
  interceptor: {
    type: 'interceptor',
    name: 'CIWS迎撃艦',
    enName: 'CIWS INTERCEPTOR',
    role: '中衛・広域対弾迎撃艦（W8〜）',
    color: '#14b8a6',
    coreColor: '#f43f5e',
    baseHp: 46,
    baseReward: 17,
    drops: '量子コア / クロノ / 装甲片',
    note: '周囲の味方を包括する広域防空ドームを展開し、高回転で味方通常弾を撃墜。右クリ即着スナイプや軌道レーザーが有効。'
  },
  hacker: {
    type: 'hacker',
    name: 'ハイジャッカー',
    enName: 'HIJACKER',
    role: '後衛・電子戦ハッキング艦（W9〜）',
    color: '#84cc16',
    coreColor: '#e879f9',
    baseHp: 36,
    baseReward: 19,
    drops: '量子コア / クロノ / プラズマ / 星核(極稀)',
    note: 'ドローンを拉致＆敵砲台化する電子戦艦。出力暴走・高速連射・装甲転用・強制停止の4種ハッキングを操る。撃破でドローン救出！'
  },
  ufo: {
    type: 'ufo',
    name: '輸送UFO',
    enName: 'SUPPLY UFO',
    role: 'レア・ボーナス輸送機（W3〜）',
    color: '#fde047',
    coreColor: '#38bdf8',
    baseHp: 48,
    baseReward: 65,
    drops: '量子・プラズマ・クロノ確定＋星核(高率/W10〜確定)',
    note: '攻撃せず画面上部を高速横断するレア艦。撃墜すると大量CRと希少素材を確定ドロップ。'
  },
  miniBossAssault: {
    type: 'miniBossAssault',
    name: 'ヴァルキリー・アサルト',
    enName: 'VALKYRIE ASSAULT',
    role: '小ボス・強襲型（10W輪番）',
    color: '#22d3ee',
    coreColor: '#fde047',
    baseHp: 950,
    baseReward: 210,
    drops: '全5種素材（クロノ・星核も確定ドロップ）',
    note: '【特殊効果：高速ステップ機動】定期的にブースト急加速して照準を翻弄。HP50%以下で連射＆拡散弾が激化。',
    isBoss: true,
    bossTier: 'mini'
  },
  miniBossCarrier: {
    type: 'miniBossCarrier',
    name: 'ハイヴ・キャリア',
    enName: 'HIVE CARRIER',
    role: '小ボス・空母型（10W輪番）',
    color: '#a855f7',
    coreColor: '#f472b6',
    baseHp: 900,
    baseReward: 205,
    drops: '全5種素材（クロノ・星核も確定ドロップ）',
    note: '【特殊効果：護衛リンク障壁】護衛機・艦載機が生存中は本体被ダメージ35%軽減！取り巻き一掃が攻略の鍵。',
    isBoss: true,
    bossTier: 'mini'
  },
  miniBossBuster: {
    type: 'miniBossBuster',
    name: 'ドレッドノート・バスター',
    enName: 'DREADNOUGHT BUSTER',
    role: '小ボス・重砲型（10W輪番）',
    color: '#fb7185',
    coreColor: '#fb923c',
    baseHp: 1150,
    baseReward: 230,
    drops: '全5種素材（クロノ・星核も確定ドロップ）',
    note: '【特殊効果：重装甲＆重砲斉射】圧倒的耐久から高威力重ミサイルとクラスター弾を浴びせる要塞砲撃艦。',
    isBoss: true,
    bossTier: 'mini'
  },
  midBoss: {
    type: 'midBoss',
    name: 'イージス・ジャガーノート',
    enName: 'AEGIS JUGGERNAUT',
    role: '中ボス・要塞関門（50W）',
    color: '#f59e0b',
    coreColor: '#fef08a',
    baseHp: 3200,
    baseReward: 620,
    drops: '希少素材 大量確定＋30秒OVERCLOCK',
    note: '【特殊効果：周期フェーズ障壁】定期的に黄金の要塞障壁（被ダメ45%軽減）を展開。HP50%以下で赤熱OVERDRIVE。',
    isBoss: true,
    bossTier: 'mid'
  },
  grandBoss: {
    type: 'grandBoss',
    name: 'アーク・リヴァイアサン',
    enName: 'ARK LEVIATHAN',
    role: '大ボス・セクター支配者（100W）',
    color: '#f43f5e',
    coreColor: '#f8fafc',
    baseHp: 8000,
    baseReward: 1500,
    drops: '大量素材＋DM直ドロップ＋次セクター解放',
    note: '【特殊効果：重力パルス＆3段階進化】Phase2から防衛ラインを揺るがす重力衝撃波を放ち、Phase3で決戦バースト！',
    isBoss: true,
    bossTier: 'grand'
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

// Permanent Sector Clear Bonuses (persist across Prestige!)
export function getSectorPowerMultiplier(clearedSectors: number): number {
  return Math.pow(3.2, Math.max(0, clearedSectors));
}

export function getSectorDefenseMultiplier(clearedSectors: number): number {
  return Math.pow(2.6, Math.max(0, clearedSectors));
}

export function getSectorCreditMultiplier(clearedSectors: number): number {
  return Math.pow(2.2, Math.max(0, clearedSectors));
}

export function getSectorDropMultiplier(clearedSectors: number): number {
  return 1 + Math.max(0, clearedSectors) * 0.4;
}

// Each merged Tier is strictly stronger than the merged components (+α bonus, tuned so merging doesn't trivialize 20+ waves)
export function getDroneTierMultiplier(tier: number): number {
  return Math.pow(5.2, Math.max(0, tier - 1));
}

export function getCannonTierMultiplier(tier: number): number {
  return Math.pow(5.2, Math.max(0, tier - 1));
}

export function getCannonMergeRequiredWave(fromTier: number): number {
  if (fromTier <= 1) return 10;
  if (fromTier === 2) return 25;
  if (fromTier === 3) return 45;
  return 70 + (fromTier - 4) * 25;
}

export function getCannonMergeCreditCost(fromTier: number, discountMult = 1): number {
  return Math.max(1, Math.floor(3000 * Math.pow(7.3, fromTier - 1) * discountMult));
}

export function getCannonMergeMaterialCost(fromTier: number, discountMult = 1): MaterialInventory {
  const s = Math.max(0, fromTier - 1);
  return {
    alloy: Math.max(1, Math.round(25 * Math.pow(3.0, s) * discountMult)),
    quantum: Math.max(1, Math.round(10 * Math.pow(2.9, s) * discountMult)),
    plasma: Math.max(1, Math.round(4 * Math.pow(3.0, s) * discountMult)),
    chrono: fromTier >= 2 ? Math.max(1, Math.round(4 * Math.pow(2.8, fromTier - 2) * discountMult)) : 0,
    starcore: fromTier >= 3 ? Math.max(1, Math.round(3 * Math.pow(2.4, fromTier - 3) * discountMult)) : 0
  };
}

const CANNON_MULTISHOT_RECIPES: readonly MaterialInventory[] = [
  { alloy: 0, quantum: 0, plasma: 0, chrono: 0, starcore: 0 }, // -> 2連射 (CRのみ)
  { alloy: 0, quantum: 0, plasma: 0, chrono: 0, starcore: 0 }, // -> 3連射 (CRのみ)
  { alloy: 0, quantum: 0, plasma: 0, chrono: 0, starcore: 0 }, // -> 4連射 (CRのみ)
  { alloy: 8, quantum: 2, plasma: 0, chrono: 0, starcore: 0 }, // -> 5連射
  { alloy: 18, quantum: 5, plasma: 1, chrono: 0, starcore: 0 }, // -> 6連射
  { alloy: 32, quantum: 9, plasma: 3, chrono: 0, starcore: 0 } // -> 7連射
];

export function getCannonMultishotMaterialCost(currentLevel: number, state: GameState): MaterialInventory {
  const idx = Math.max(0, Math.min(CANNON_MULTISHOT_RECIPES.length - 1, currentLevel));
  const base = CANNON_MULTISHOT_RECIPES[idx];
  const tier = Math.max(1, state.cannonTier ?? 1);
  if (base.alloy === 0 && base.quantum === 0 && base.plasma === 0) {
    return createEmptyMaterials();
  }
  const factor = Math.pow(1.8, tier - 1);
  return {
    alloy: Math.round(base.alloy * factor),
    quantum: Math.round(base.quantum * factor),
    plasma: Math.round(base.plasma * factor),
    chrono: tier >= 3 && idx >= 4 ? Math.max(1, Math.round((idx - 3) * Math.pow(1.6, tier - 3))) : 0,
    starcore: 0
  };
}

export function getCannonMultishotCreditMultiplier(state: GameState): number {
  return Math.pow(5.0, Math.max(0, (state.cannonTier ?? 1) - 1));
}

export function getShieldTierMultiplier(tier: number): number {
  return Math.pow(4.8, Math.max(0, tier - 1));
}

export function getDroneMergeCreditCost(fromTier: number, discountMult = 1): number {
  return Math.max(1, Math.floor(1200 * Math.pow(6.5, fromTier - 1) * discountMult));
}

export function getDroneMergeMaterialCost(fromTier: number, discountMult = 1): MaterialInventory {
  const scale = Math.pow(3.2, fromTier - 1) * discountMult;
  return {
    alloy: Math.max(1, Math.round(20 * scale)),
    quantum: Math.max(1, Math.round(7 * scale)),
    plasma: Math.max(1, Math.round(3 * scale)),
    chrono: fromTier >= 2 ? Math.max(1, Math.round(2 * Math.pow(2.4, fromTier - 2) * discountMult)) : 0,
    starcore: fromTier >= 3 ? Math.max(1, Math.round(1 * Math.pow(2.2, fromTier - 3) * discountMult)) : 0
  };
}

export function getShieldMergeCreditCost(fromTier: number, discountMult = 1): number {
  return Math.max(1, Math.floor(2400 * Math.pow(6.8, fromTier - 1) * discountMult));
}

export function getShieldMergeMaterialCost(fromTier: number, discountMult = 1): MaterialInventory {
  const scale = Math.pow(3.2, fromTier - 1) * discountMult;
  return {
    alloy: Math.max(1, Math.round(28 * scale)),
    quantum: Math.max(1, Math.round(9 * scale)),
    plasma: Math.max(1, Math.round(4 * scale)),
    chrono: fromTier >= 2 ? Math.max(1, Math.round(2 * Math.pow(2.4, fromTier - 2) * discountMult)) : 0,
    starcore: fromTier >= 3 ? Math.max(1, Math.round(1 * Math.pow(2.2, fromTier - 3) * discountMult)) : 0
  };
}

export interface CategoryMeta {
  id: UpgradeCategory;
  label: string;
}

export const UPGRADE_CATEGORIES: readonly CategoryMeta[] = [
  { id: 'base', label: '旗艦' },
  { id: 'drone', label: 'ドローン' },
  { id: 'defense', label: '防衛ライン' },
  { id: 'other', label: 'その他' }
];

// Two-stage scaling for 100-wave sectors + endless sector progression
function getScalingFactors(globalWave: number): { early: number; late: number; sectorIdx: number } {
  const gw = Math.max(1, globalWave);
  const early = Math.min(gw - 1, 24);
  const late = Math.max(0, gw - 25);
  const sectorIdx = getSectorFromWave(gw) - 1;
  return { early, late, sectorIdx };
}

export function getEnemyHpScale(globalWave: number): number {
  const { early, late, sectorIdx } = getScalingFactors(globalWave);
  return Math.pow(1.36, early) * Math.pow(1.135, late) * Math.pow(2.4, sectorIdx);
}

export function getEnemyRewardScale(globalWave: number): number {
  const { early, late, sectorIdx } = getScalingFactors(globalWave);
  return Math.pow(1.18, early) * Math.pow(1.085, late) * Math.pow(1.85, sectorIdx);
}

export function getEnemyHp(type: EnemyType, globalWave: number): number {
  return Math.max(1, Math.round(ENEMY_META[type].baseHp * getEnemyHpScale(globalWave)));
}

export function getEnemyReward(
  type: EnemyType,
  globalWave: number,
  creditAmpLevel: number,
  clearedSectors = 0
): number {
  const raw = ENEMY_META[type].baseReward * getEnemyRewardScale(globalWave);
  return Math.max(
    1,
    Math.round(raw * getCreditMultiplier(creditAmpLevel) * getSectorCreditMultiplier(clearedSectors))
  );
}

export function getTotalOwnedDrones(droneTiers: readonly number[]): number {
  return droneTiers.reduce((sum, count) => sum + Math.max(0, count), 0);
}

export function getHighestOwnedTier(tiers: readonly number[]): number {
  for (let i = tiers.length - 1; i >= 0; i--) {
    if ((tiers[i] ?? 0) > 0) return i + 1;
  }
  return 0;
}

export function getDronePurchaseProgress(state: GameState): number {
  const totalOwned = getTotalOwnedDrones(state.droneTiers);
  const highestTier = getHighestOwnedTier(state.droneTiers);
  return Math.max(0, totalOwned + Math.max(0, highestTier - 1) * 3);
}

export function getDroneTier1CreditMultiplier(state: GameState): number {
  const highestTier = getHighestOwnedTier(state.droneTiers);
  return Math.pow(4.5, Math.max(0, highestTier - 1));
}

const DRONE_T1_RECIPES: readonly MaterialInventory[] = [
  { alloy: 0, quantum: 0, plasma: 0, chrono: 0, starcore: 0 },
  { alloy: 3, quantum: 0, plasma: 0, chrono: 0, starcore: 0 },
  { alloy: 7, quantum: 2, plasma: 0, chrono: 0, starcore: 0 },
  { alloy: 12, quantum: 4, plasma: 0, chrono: 0, starcore: 0 },
  { alloy: 19, quantum: 7, plasma: 1, chrono: 0, starcore: 0 },
  { alloy: 30, quantum: 12, plasma: 3, chrono: 1, starcore: 0 }
];

export function getDroneTier1MaterialCost(nextT1Index: number, state: GameState): MaterialInventory {
  const idx = Math.max(0, Math.min(DRONE_T1_RECIPES.length - 1, nextT1Index));
  const base = DRONE_T1_RECIPES[idx];
  const highestTier = getHighestOwnedTier(state.droneTiers);
  const tierFactor = Math.pow(1.6, Math.max(0, highestTier - 1));
  if (highestTier >= 2) {
    return {
      alloy: Math.max(2, Math.round((base.alloy + 2) * tierFactor)),
      quantum: Math.max(1, Math.round((base.quantum + 1) * tierFactor)),
      plasma: Math.round(base.plasma * tierFactor),
      chrono: Math.round(base.chrono * tierFactor),
      starcore: 0
    };
  }
  return { ...base };
}

// First T1 shield layer requires no plasma so players are never RNG-locked before Wave 10 mini-boss
const SHIELD_T1_RECIPES: readonly MaterialInventory[] = [
  { alloy: 6, quantum: 3, plasma: 0, chrono: 0, starcore: 0 },
  { alloy: 14, quantum: 7, plasma: 1, chrono: 0, starcore: 0 },
  { alloy: 24, quantum: 14, plasma: 4, chrono: 1, starcore: 0 },
  { alloy: 36, quantum: 22, plasma: 8, chrono: 2, starcore: 0 }
];

export function getShieldLayerMaterialCost(t1Count: number, state: GameState): MaterialInventory {
  const idx = Math.max(0, Math.min(SHIELD_T1_RECIPES.length - 1, t1Count - 1));
  const base = SHIELD_T1_RECIPES[idx];
  const highestTier = getHighestOwnedTier(state.shieldTiers);
  const tierFactor = Math.pow(1.7, Math.max(0, highestTier - 1));
  return {
    alloy: Math.round(base.alloy * tierFactor),
    quantum: Math.round(base.quantum * tierFactor),
    plasma: Math.round(base.plasma * tierFactor),
    chrono: Math.round(base.chrono * tierFactor),
    starcore: 0
  };
}

export function getShieldTier1CreditMultiplier(state: GameState): number {
  const highestTier = getHighestOwnedTier(state.shieldTiers);
  return Math.pow(4.2, Math.max(0, highestTier - 1));
}

export function hasEnoughMaterials(inv: MaterialInventory, req: MaterialInventory): boolean {
  return MATERIAL_IDS.every((id) => inv[id] >= req[id]);
}

export function getDmMultiplier(darkMatter: number): number {
  return 1 + darkMatter * 0.25;
}

export function getBulletDamage(
  level: number,
  darkMatter: number,
  clearedSectors = 0,
  cannonTier = 1
): number {
  return (
    (8 + (level - 1) * 1.8) *
    Math.pow(1.06, level - 1) *
    getDmMultiplier(darkMatter) *
    getSectorPowerMultiplier(clearedSectors) *
    getCannonTierMultiplier(cannonTier)
  );
}

export function getFireRate(level: number): number {
  return 1.8 + (level - 1) * 0.25;
}

export function getManualLeftStats(level: number): { dmgMult: number; cooldown: number } {
  const lv = Math.max(0, Math.floor(level));
  return {
    dmgMult: 1.6 + lv * 0.04,
    cooldown: Math.max(0.6, 0.85 - lv * 0.01)
  };
}

export function getManualRightStats(level: number): { dmgMult: number; cooldown: number } {
  const lv = Math.max(0, Math.floor(level));
  return {
    dmgMult: 1.4 + lv * 0.12,
    cooldown: Math.max(1.6, 2.6 - lv * 0.04)
  };
}

export function getDroneInterceptDamage(
  level: number,
  darkMatter: number,
  tier = 1,
  clearedSectors = 0
): number {
  const dmScale = Math.pow(getDmMultiplier(darkMatter), 0.78);
  const sectorScale = Math.pow(2.6, Math.max(0, clearedSectors));
  const base = (10 + (level - 1) * 2.2) * Math.pow(1.055, level - 1) * dmScale * sectorScale;
  return Math.round(base * getDroneTierMultiplier(tier));
}

export function getDroneMaxHp(level: number, tier = 1, clearedSectors = 0, totalDarkMatter = 0): number {
  const dmDefScale = Math.pow(getDmMultiplier(totalDarkMatter), 0.38);
  const base =
    (45 + (level - 1) * 10 * Math.pow(1.05, level - 1)) * getSectorDefenseMultiplier(clearedSectors) * dmDefScale;
  return Math.round(base * getDroneTierMultiplier(tier));
}

export function getEnemyBulletHp(globalWave: number, isBossOrTier: boolean | BossTier | null): number {
  const { early, late, sectorIdx } = getScalingFactors(globalWave);
  const scale = Math.pow(1.235, early) * Math.pow(1.11, late) * Math.pow(2.2, sectorIdx);
  let base = 34;
  if (isBossOrTier === true || isBossOrTier === 'mini') base = 72;
  else if (isBossOrTier === 'mid') base = 96;
  else if (isBossOrTier === 'grand') base = 122;
  return Math.max(1, Math.round(base * scale));
}

export function getEnemyBulletDamage(globalWave: number, isBossOrTier: boolean | BossTier | null): number {
  const { early, late, sectorIdx } = getScalingFactors(globalWave);
  const scale = Math.pow(1.18, early) * Math.pow(1.085, late) * Math.pow(1.5, sectorIdx);
  let base = 11;
  if (isBossOrTier === true || isBossOrTier === 'mini') base = 18;
  else if (isBossOrTier === 'mid') base = 21;
  else if (isBossOrTier === 'grand') base = 24;
  return Math.max(1, Math.round(base * scale));
}

export function getShieldMaxHp(level: number, tier = 1, clearedSectors = 0, totalDarkMatter = 0): number {
  const dmDefScale = Math.pow(getDmMultiplier(totalDarkMatter), 0.38);
  const base =
    (100 + (level - 1) * 20 * Math.pow(1.055, level - 1)) * getSectorDefenseMultiplier(clearedSectors) * dmDefScale;
  return Math.round(base * getShieldTierMultiplier(tier));
}

export function getShieldRegenPerSec(level: number, tier = 1, clearedSectors = 0, totalDarkMatter = 0): number {
  const dmDefScale = Math.pow(getDmMultiplier(totalDarkMatter), 0.38);
  const base =
    (3 + (level - 1) * 0.65 * Math.pow(1.045, level - 1)) * getSectorDefenseMultiplier(clearedSectors) * dmDefScale;
  return base * getShieldTierMultiplier(tier);
}

export function getCreditMultiplier(level: number): number {
  return 1 + level * 0.25;
}

export function getUpgradeCost(def: UpgradeDef, currentLevel: number, state?: GameState): number {
  const steps = Math.max(0, currentLevel - def.initialLevel);
  const mult = def.costMultiplier && state ? def.costMultiplier(state) : 1;
  return Math.floor(def.baseCost * mult * Math.pow(def.scale, steps));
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
  state: GameState,
  mode: BuyMode
): BulkPurchasePlan {
  const { credits, materials } = state;
  const remaining = Math.max(0, def.max - currentLevel);
  if (remaining <= 0) {
    return { count: 0, creditCost: 0, materialCost: null, canBuy: false };
  }

  if (mode === 'max') {
    let count = 0;
    let totalCr = 0;
    const totalMat = createEmptyMaterials();

    for (let i = 0; i < remaining; i++) {
      const lv = currentLevel + i;
      const nextCr = getUpgradeCost(def, lv, state);
      if (totalCr + nextCr > credits) break;

      if (def.materialCost) {
        const req = def.materialCost(lv, state);
        if (MATERIAL_IDS.some((id) => totalMat[id] + req[id] > materials[id])) {
          break;
        }
        for (const id of MATERIAL_IDS) {
          totalMat[id] += req[id];
        }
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
      creditCost: getUpgradeCost(def, currentLevel, state),
      materialCost: def.materialCost ? { ...def.materialCost(currentLevel, state) } : null,
      canBuy: false
    };
  }

  const target = Math.min(mode, remaining);
  let totalCr = 0;
  const totalMat = createEmptyMaterials();

  for (let i = 0; i < target; i++) {
    const lv = currentLevel + i;
    totalCr += getUpgradeCost(def, lv, state);
    if (def.materialCost) {
      const req = def.materialCost(lv, state);
      for (const id of MATERIAL_IDS) {
        totalMat[id] += req[id];
      }
    }
  }

  const matCost = def.materialCost ? totalMat : null;
  const canBuy = credits >= totalCr && (!matCost || hasEnoughMaterials(materials, matCost));
  return { count: target, creditCost: totalCr, materialCost: matCost, canBuy };
}

export function getPendingDarkMatter(globalWave: number, research?: ResearchLevels): number {
  if (globalWave < PRESTIGE_UNLOCK_WAVE) return 0;
  const sector = getSectorFromWave(globalWave);
  const raw = Math.max(1, Math.floor(Math.pow(globalWave - 6, 1.42) * Math.pow(1.8, sector - 1)));
  return Math.max(1, Math.round(raw * getDmGainMultiplier(research)));
}

export function getGrandBossDirectDarkMatter(sector: number, research?: ResearchLevels): number {
  const raw = Math.max(15, Math.round(25 * Math.pow(2.4, Math.max(0, sector - 1))));
  return Math.max(15, Math.round(raw * getDmGainMultiplier(research)));
}

export function calculateDps(state: GameState, overclockMult = 1): number {
  const critAvg = 1 + getCritChance(state.research) * 1.5; // +150% bonus damage on crit (2.5x)
  const cannonDmg =
    getBulletDamage(state.upgrades.damage, state.totalDarkMatter, state.highestSectorCleared, state.cannonTier) *
    overclockMult *
    critAvg;
  const baseDroneRefDmg =
    getBulletDamage(state.upgrades.damage, state.totalDarkMatter, state.highestSectorCleared, 1) * overclockMult;
  const mainDps = cannonDmg * getFireRate(state.upgrades.fireRate) * (1 + state.upgrades.multishot * 0.85);
  let droneWeight = 0;
  for (let i = 0; i < state.droneTiers.length; i++) {
    droneWeight += state.droneTiers[i] * getDroneTierMultiplier(i + 1);
  }
  const droneDps = droneWeight * baseDroneRefDmg * DRONE_ATTACK_DAMAGE_RATIO;
  return mainDps + droneDps;
}

// --- Dark Matter Research Lab ---
export const RESEARCH_IDS: readonly ResearchId[] = [
  'autoBeam',
  'autoMagnet',
  'startCredits',
  'critCannon',
  'droneAi',
  'dmExtractor',
  'mergeDiscount',
  'overclockExt',
  'startTier'
];

// --- Flagship Special Weapon Modules ---
export const MODULE_IDS: readonly ModuleId[] = ['homing', 'chain', 'nova', 'emp'];

export function getModuleCreditCost(def: ModuleDef, currentLevel: number): number {
  return Math.max(100, Math.round(def.baseCost * Math.pow(def.scale, Math.max(0, currentLevel))));
}

export function getModuleMaterialCost(id: ModuleId, currentLevel: number): MaterialInventory {
  const step = Math.max(0, currentLevel);
  const scale = Math.pow(1.85, step);
  if (id === 'homing') {
    return {
      alloy: Math.round(12 * scale),
      quantum: Math.round(3 * scale),
      plasma: step >= 2 ? Math.max(1, Math.round(1 * Math.pow(1.75, step - 2))) : 0,
      chrono: step >= 4 ? Math.max(1, Math.round(1.2 * Math.pow(1.7, step - 4))) : 0,
      starcore: step >= 6 ? Math.max(1, Math.round(1 * Math.pow(1.65, step - 6))) : 0
    };
  }
  if (id === 'chain') {
    return {
      alloy: Math.round(28 * scale),
      quantum: Math.round(10 * scale),
      plasma: Math.max(1, Math.round(3 * scale)),
      chrono: Math.max(1, Math.round(1.2 * Math.pow(1.75, step))),
      starcore: step >= 3 ? Math.max(1, Math.round(1 * Math.pow(1.65, step - 3))) : 0
    };
  }
  if (id === 'emp') {
    return {
      alloy: Math.round(40 * scale),
      quantum: Math.round(15 * scale),
      plasma: Math.max(1, Math.round(6 * scale)),
      chrono: Math.max(1, Math.round(3 * Math.pow(1.75, step))),
      starcore: step >= 2 ? Math.max(1, Math.round(1 * Math.pow(1.65, step - 2))) : 0
    };
  }
  // nova (strongest AoE module — requires starcore to unlock!)
  return {
    alloy: Math.round(60 * scale),
    quantum: Math.round(22 * scale),
    plasma: Math.max(1, Math.round(10 * scale)),
    chrono: Math.max(1, Math.round(5 * Math.pow(1.75, step))),
    starcore: Math.max(1, Math.round(2 * Math.pow(1.7, step)))
  };
}

export function getHomingStats(lv: number): { count: number; dmgMult: number; cooldown: number } {
  const l = Math.max(1, lv);
  return {
    count: Math.min(4, 2 + Math.floor((l - 1) / 4)),
    dmgMult: 0.45 + (l - 1) * 0.055,
    cooldown: Math.max(4.2, 6.5 - (l - 1) * 0.25)
  };
}

export function getChainStats(lv: number): { chance: number; jumps: number; dmgMult: number } {
  const l = Math.max(1, lv);
  return {
    chance: Math.min(0.22, 0.08 + (l - 1) * 0.015),
    jumps: l >= 6 ? 3 : 2,
    dmgMult: 0.25 + (l - 1) * 0.033
  };
}

export function getNovaStats(lv: number): { chance: number; radius: number; dmgMult: number } {
  const l = Math.max(1, lv);
  return {
    chance: Math.min(0.2, 0.08 + (l - 1) * 0.013),
    radius: 48 + (l - 1) * 3.5,
    dmgMult: 0.3 + (l - 1) * 0.038
  };
}

export function getEmpStats(lv: number): { cooldown: number; bulletDmgMult: number; enemyDmgMult: number; maxRadiusRatio: number } {
  const l = Math.max(1, lv);
  return {
    cooldown: Math.max(6.4, 10.0 - (l - 1) * 0.4),
    bulletDmgMult: 1.1 + (l - 1) * 0.16,
    enemyDmgMult: 0.35 + (l - 1) * 0.065,
    maxRadiusRatio: Math.min(0.68, 0.45 + (l - 1) * 0.025)
  };
}

export const MODULE_DEFS: readonly ModuleDef[] = [
  {
    id: 'homing',
    name: 'ホーミングミサイル',
    tag: '追尾連装',
    color: '#38bdf8',
    baseCost: 900,
    scale: 3.1,
    max: 10,
    describe: (lv) => {
      const st = getHomingStats(Math.max(1, lv));
      return `${st.cooldown.toFixed(1)}秒ごとに追尾ミサイル×${st.count}発（旗艦威力×${st.dmgMult.toFixed(2)}）を自動射出`;
    }
  },
  {
    id: 'chain',
    name: '連鎖ライトニング',
    tag: '電撃連鎖',
    color: '#a855f7',
    baseCost: 8000,
    scale: 3.2,
    max: 10,
    describe: (lv) => {
      const st = getChainStats(Math.max(1, lv));
      return `旗艦砲撃の命中時 ${Math.round(st.chance * 100)}%で最大${st.jumps}体へ電撃連鎖（威力×${st.dmgMult.toFixed(2)}）`;
    }
  },
  {
    id: 'emp',
    name: '対空EMPパルス',
    tag: '弾幕掃討',
    color: '#34d399',
    baseCost: 18000,
    scale: 3.2,
    max: 10,
    describe: (lv) => {
      const st = getEmpStats(Math.max(1, lv));
      return `${st.cooldown.toFixed(1)}秒ごとに電磁波パルスを展開し敵弾を一斉削り（最高Tierドローン防空×${st.bulletDmgMult.toFixed(1)}）`;
    }
  },
  {
    id: 'nova',
    name: '着弾爆発プラズマ',
    tag: '範囲爆撃',
    color: '#fb923c',
    baseCost: 45000,
    scale: 3.3,
    max: 10,
    describe: (lv) => {
      const st = getNovaStats(Math.max(1, lv));
      return `旗艦砲撃の命中時 ${Math.round(st.chance * 100)}%で半径${st.radius}pxの範囲爆発（威力×${st.dmgMult.toFixed(2)}）`;
    }
  }
];

export function getResearchCost(def: ResearchDef, currentLevel: number): number {
  return Math.max(1, Math.round(def.baseCost * Math.pow(def.scale, Math.max(0, currentLevel))));
}

export function getBeamCooldownSeconds(research?: ResearchLevels): number {
  const lv = research?.autoBeam ?? 0;
  const reduction = Math.max(0, lv - 1) * 1.5;
  return Math.max(6, BEAM_COOLDOWN_SECONDS - reduction);
}

export function getResearchDropBonus(research?: ResearchLevels): number {
  const lv = research?.autoMagnet ?? 0;
  return lv <= 1 ? 1 : 1 + (lv - 1) * 0.15;
}

export function getStartCredits(research?: ResearchLevels): number {
  const lv = research?.startCredits ?? 0;
  if (lv <= 0) return 0;
  return Math.round(150 * Math.pow(4, lv - 1));
}

export function getCritChance(research?: ResearchLevels): number {
  const lv = research?.critCannon ?? 0;
  return Math.min(0.5, lv * 0.06);
}

export function getDroneInterceptCooldown(research?: ResearchLevels): number {
  const lv = research?.droneAi ?? 0;
  return Math.max(0.24, DRONE_INTERCEPT_COOLDOWN - lv * 0.025);
}

export function getDroneRespawnSeconds(research?: ResearchLevels): number {
  const lv = research?.droneAi ?? 0;
  return Math.max(4, DRONE_RESPAWN_SECONDS - lv * 1);
}

export function getDmGainMultiplier(research?: ResearchLevels): number {
  const lv = research?.dmExtractor ?? 0;
  return 1 + lv * 0.2;
}

export function getMergeDiscountMultiplier(research?: ResearchLevels): number {
  const lv = research?.mergeDiscount ?? 0;
  return Math.max(0.5, 1 - lv * 0.08);
}

export function getMidBossOverclockSeconds(research?: ResearchLevels): number {
  const lv = research?.overclockExt ?? 0;
  return MID_BOSS_OVERCLOCK_SECONDS + lv * 10;
}

export function getMiniBossOverclockSeconds(research?: ResearchLevels): number {
  const lv = research?.overclockExt ?? 0;
  if (lv <= 0) return 0;
  return 10 + (lv - 1) * 2;
}

export function getStartTier(research?: ResearchLevels): number {
  return 1 + (research?.startTier ?? 0);
}

export const RESEARCH_DEFS: readonly ResearchDef[] = [
  {
    id: 'autoBeam',
    name: 'オート軌道レーザー',
    tag: '自動化',
    baseCost: 5,
    scale: 2.8,
    max: 5,
    describe: (lv) =>
      lv === 0
        ? 'Lv.1で軌道レーザーを自動発射（ON/OFF切替可）'
        : `自動発射解放済 / CD ${getBeamCooldownSeconds({ autoBeam: lv } as ResearchLevels).toFixed(1)}s（次Lvで-1.5s）`
  },
  {
    id: 'autoMagnet',
    name: 'クォンタム・マグネット',
    tag: '自動化',
    baseCost: 8,
    scale: 2.8,
    max: 5,
    describe: (lv) =>
      lv === 0
        ? 'Lv.1でドロップ素材を自動吸引回収'
        : `自動回収解放済 / 素材獲得量 ×${getResearchDropBonus({ autoMagnet: lv } as ResearchLevels).toFixed(2)}`
  },
  {
    id: 'startCredits',
    name: 'ワープ起動資金',
    tag: '周回快適',
    baseCost: 6,
    scale: 2.2,
    max: 10,
    describe: (lv) =>
      lv === 0
        ? '転生直後から初期クレジットを持って開始'
        : `転生時 初期CR +${formatNumber(getStartCredits({ startCredits: lv } as ResearchLevels))} CR`
  },
  {
    id: 'critCannon',
    name: 'クリティカル・キャノン',
    tag: '火力',
    baseCost: 12,
    scale: 2.6,
    max: 5,
    describe: (lv) =>
      lv === 0
        ? '旗艦砲撃にクリティカル発生（威力 2.5倍）'
        : `クリティカル発生率 ${Math.round(getCritChance({ critCannon: lv } as ResearchLevels) * 100)}%（威力 2.5倍）`
  },
  {
    id: 'droneAi',
    name: '防空AIチューニング',
    tag: '防空',
    baseCost: 18,
    scale: 2.5,
    max: 6,
    describe: (lv) =>
      `ドローン迎撃間隔 ${getDroneInterceptCooldown({ droneAi: lv } as ResearchLevels).toFixed(3)}s / 復旧 ${getDroneRespawnSeconds({ droneAi: lv } as ResearchLevels)}s`
  },
  {
    id: 'dmExtractor',
    name: 'ダークマター抽出炉',
    tag: '経済',
    baseCost: 20,
    scale: 2.1,
    max: 15,
    describe: (lv) => `転生・大ボスDM獲得量 ×${getDmGainMultiplier({ dmExtractor: lv } as ResearchLevels).toFixed(2)}`
  },
  {
    id: 'mergeDiscount',
    name: '統合コア最適化',
    tag: '経済',
    baseCost: 25,
    scale: 2.7,
    max: 5,
    describe: (lv) =>
      `全上位統合コスト（CR・素材） -${Math.round((1 - getMergeDiscountMultiplier({ mergeDiscount: lv } as ResearchLevels)) * 100)}%`
  },
  {
    id: 'overclockExt',
    name: 'オーバークロック拡張',
    tag: '戦闘',
    baseCost: 30,
    scale: 2.6,
    max: 5,
    describe: (lv) =>
      lv === 0
        ? '小ボス撃破時にもOVERCLOCK発動＆中ボス時間延長'
        : `小ボス撃破 ${getMiniBossOverclockSeconds({ overclockExt: lv } as ResearchLevels)}s / 中ボス ${getMidBossOverclockSeconds({ overclockExt: lv } as ResearchLevels)}s`
  },
  {
    id: 'startTier',
    name: '初期配備ティア昇格',
    tag: 'スタートTier',
    baseCost: 300,
    scale: 8.5,
    max: 4,
    describe: (lv) => {
      const t = getStartTier({ startTier: lv } as ResearchLevels);
      return lv === 0
        ? '転生直後から旗艦・ドローン・防衛ラインをT2配備で開始（購入時も即昇格）'
        : `転生時 初期配備 T${t}（旗艦T${t}・ドローンT${t}×1・防衛ラインT${t}×1）`;
    }
  }
];

export function formatTierSummary(tiers: readonly number[], unit: string): string {
  const parts: string[] = [];
  for (let i = tiers.length - 1; i >= 0; i--) {
    if (tiers[i] > 0) parts.push(`T${i + 1}×${tiers[i]}`);
  }
  return parts.length > 0 ? parts.join(' / ') : `0${unit}`;
}

const NUMBER_SUFFIXES: readonly [number, string][] = [
  [1e33, 'Dc'],
  [1e30, 'No'],
  [1e27, 'Oc'],
  [1e24, 'Sp'],
  [1e21, 'Sx'],
  [1e18, 'Qi'],
  [1e15, 'Qa'],
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K']
];

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  for (const [threshold, suffix] of NUMBER_SUFFIXES) {
    if (abs >= threshold) {
      const decimals = threshold === 1e3 ? 1 : 2;
      return `${sign}${(abs / threshold).toFixed(decimals)}${suffix}`;
    }
  }
  return `${sign}${Math.floor(abs).toLocaleString()}`;
}

export const UPGRADE_DEFS: readonly UpgradeDef[] = [
  // 旗艦
  {
    id: 'damage',
    category: 'base',
    name: 'プラズマ砲強化',
    baseCost: 18,
    scale: 1.38,
    max: 999,
    initialLevel: 1,
    describe: (lv, state) =>
      `旗艦威力 ${formatNumber(Math.round(getBulletDamage(lv, state.totalDarkMatter, state.highestSectorCleared, state.cannonTier)))} (T${state.cannonTier})`
  },
  {
    id: 'fireRate',
    category: 'base',
    name: '連射リアクター',
    baseCost: 28,
    scale: 1.36,
    max: 150,
    initialLevel: 1,
    describe: (lv) => `${getFireRate(lv).toFixed(1)} 発/秒`
  },
  {
    id: 'multishot',
    category: 'base',
    name: 'マルチレーザー',
    baseCost: 120,
    scale: 2.8,
    max: CANNON_MULTISHOT_CAP,
    initialLevel: 0,
    costMultiplier: (state) => getCannonMultishotCreditMultiplier(state),
    materialCost: (lv, state) => getCannonMultishotMaterialCost(lv, state),
    describe: (lv, state) =>
      lv >= CANNON_MULTISHOT_CAP
        ? `同時 ${1 + lv} 連射（W${getCannonMergeRequiredWave(state.cannonTier)}到達でT${state.cannonTier + 1}へ統合可能!）`
        : `T${state.cannonTier} 同時 ${1 + lv} 連射（7連射＋W${getCannonMergeRequiredWave(state.cannonTier)}でT${state.cannonTier + 1}統合）`
  },
  {
    id: 'manualCannon',
    category: 'base',
    name: '手動照準ブースター',
    baseCost: 95,
    scale: 1.45,
    max: 25,
    initialLevel: 0,
    describe: (lv) => {
      const l = getManualLeftStats(lv);
      const r = getManualRightStats(lv);
      return `左: ×${l.dmgMult.toFixed(2)} (${l.cooldown.toFixed(2)}s) / 右即着: ×${r.dmgMult.toFixed(2)} (${r.cooldown.toFixed(2)}s)`;
    }
  },

  // ドローン（Tier 1 増設 + 基本強化）
  {
    id: 'drones',
    category: 'drone',
    name: '迎撃ドローン増設 (T1)',
    baseCost: DRONE_T1_BASE_CREDIT_COST,
    scale: 2.35,
    max: DRONE_TIER_CAP,
    initialLevel: 0,
    costMultiplier: (state) => getDroneTier1CreditMultiplier(state),
    materialCost: (t1Count, state) => getDroneTier1MaterialCost(t1Count, state),
    describe: (_lv, state) => {
      const t1 = state.droneTiers[0] ?? 0;
      const highestTier = getHighestOwnedTier(state.droneTiers);
      return highestTier >= 2
        ? `T1配備 ${t1}/${DRONE_TIER_CAP}機（T${highestTier}運用中・増設コスト増）`
        : `T1配備 ${t1}/${DRONE_TIER_CAP}機（6機でT2へ統合可能）`;
    }
  },
  {
    id: 'droneIntercept',
    category: 'drone',
    name: 'ドローン防空出力',
    baseCost: 55,
    scale: 1.45,
    max: 300,
    initialLevel: 1,
    describe: (lv, state) =>
      `T1基準 対弾ダメージ ${formatNumber(getDroneInterceptDamage(lv, state.totalDarkMatter, 1, state.highestSectorCleared))}`
  },
  {
    id: 'droneArmor',
    category: 'drone',
    name: 'ドローン装甲強化',
    baseCost: 50,
    scale: 1.42,
    max: 300,
    initialLevel: 1,
    describe: (lv, state) =>
      `T1基準 耐久 HP ${formatNumber(getDroneMaxHp(lv, 1, state.highestSectorCleared, state.totalDarkMatter))}`
  },

  // 防衛ライン（Tier 1 増設 + 基本耐久強化）
  {
    id: 'shield',
    category: 'defense',
    name: '防衛ライン耐久強化',
    baseCost: 50,
    scale: 1.42,
    max: 300,
    initialLevel: 1,
    describe: (lv, state) =>
      `T1基準 1層HP ${formatNumber(getShieldMaxHp(lv, 1, state.highestSectorCleared, state.totalDarkMatter))} / 回復 +${formatNumber(getShieldRegenPerSec(lv, 1, state.highestSectorCleared, state.totalDarkMatter))}/s`
  },
  {
    id: 'shieldLayers',
    category: 'defense',
    name: '防衛ライン増設 (T1)',
    baseCost: 420,
    scale: 2.35,
    max: SHIELD_TIER_CAP,
    initialLevel: 1,
    unlockWave: SHIELD_LAYERS_UNLOCK_WAVE,
    costMultiplier: (state) => getShieldTier1CreditMultiplier(state),
    materialCost: (t1Count, state) => getShieldLayerMaterialCost(Math.max(1, t1Count), state),
    describe: (_lv, state) => {
      const t1 = state.shieldTiers[0] ?? 0;
      const highestTier = getHighestOwnedTier(state.shieldTiers);
      return highestTier >= 2
        ? `T1配備 ${t1}/${SHIELD_TIER_CAP}枚（T${highestTier}運用中・増設コスト増）`
        : `T1配備 ${t1}/${SHIELD_TIER_CAP}枚（5枚でT2へ統合可能）`;
    }
  },

  // その他
  {
    id: 'creditAmp',
    category: 'other',
    name: '資源サルベージ',
    baseCost: 70,
    scale: 1.65,
    max: 300,
    initialLevel: 0,
    describe: (lv) => `獲得 CR x${getCreditMultiplier(lv).toFixed(2)}`
  }
];
