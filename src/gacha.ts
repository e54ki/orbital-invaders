import { hasEnoughMaterials } from './config';
import type {
  ChipBonusSummary,
  ChipDef,
  ChipId,
  ChipRarity,
  ChipRollResult,
  ChipSlot,
  GachaPayMethod,
  GachaState,
  GameState,
  MaterialInventory
} from './types';

export const GACHA_PITY_MAX = 30;
export const GACHA_MAX_STAR = 5;
export const GACHA_DM_COST_1 = 15;
export const GACHA_DM_COST_10 = 135;
export const CRYSTAL_EXCHANGE_SSR = 120;
export const CRYSTAL_EXCHANGE_SR = 40;

export const GACHA_MAT_COST_1: MaterialInventory = {
  alloy: 40,
  quantum: 15,
  plasma: 5,
  chrono: 2,
  starcore: 0
};

export const GACHA_MAT_COST_10: MaterialInventory = {
  alloy: 360,
  quantum: 135,
  plasma: 45,
  chrono: 18,
  starcore: 0
};

export const DUPE_CRYSTALS: Record<ChipRarity, number> = {
  N: 1,
  R: 3,
  SR: 10,
  SSR: 40
};

export const RARITY_COLOR: Record<ChipRarity, string> = {
  N: '#94a3b8',
  R: '#34d399',
  SR: '#c084fc',
  SSR: '#facc15'
};

export const CHIP_SLOT_LABELS: Record<ChipSlot, string> = {
  flagship: '旗艦',
  drone: '迎撃ドローン',
  defense: '防衛ライン'
};

function valByStar(star: number, base: number, step: number): number {
  const s = Math.max(1, Math.min(GACHA_MAX_STAR, Math.floor(star)));
  return base + (s - 1) * step;
}

export const CHIP_DEFS: readonly ChipDef[] = [
  // Flagship slot (6)
  {
    id: 'fs_n_power',
    slot: 'flagship',
    rarity: 'N',
    name: '標準照準コア',
    shortTag: '旗艦火力',
    describe: (s) => `旗艦の全砲撃ダメージ +${valByStar(s, 12, 6)}%`
  },
  {
    id: 'fs_r_rapid',
    slot: 'flagship',
    rarity: 'R',
    name: '高速装填AI',
    shortTag: '連射加速',
    describe: (s) => `旗艦の連射速度 +${valByStar(s, 10, 5)}%`
  },
  {
    id: 'fs_r_beam',
    slot: 'flagship',
    rarity: 'R',
    name: '軌道収束演算器',
    shortTag: 'レーザー特化',
    describe: (s) => `軌道レーザー威力 +${valByStar(s, 25, 10)}% / CD -${valByStar(s, 8, 4)}%`
  },
  {
    id: 'fs_sr_crit',
    slot: 'flagship',
    rarity: 'SR',
    name: '弱点解析プローブ',
    shortTag: 'クリティカル',
    describe: (s) => `クリティカル率 +${valByStar(s, 6, 2)}% / 倍率 +${(0.3 + (s - 1) * 0.15).toFixed(2)}`
  },
  {
    id: 'fs_sr_module',
    slot: 'flagship',
    rarity: 'SR',
    name: '兵装オーバーロード',
    shortTag: '特殊兵装',
    describe: (s) =>
      `特殊兵装の威力 +${valByStar(s, 25, 10)}% / CD -${valByStar(s, 10, 4)}%（連鎖・爆発は発動率 +${valByStar(s, 4, 2)}%）`
  },
  {
    id: 'fs_ssr_omega',
    slot: 'flagship',
    rarity: 'SSR',
    name: 'オメガ戦術統括コア',
    shortTag: '旗艦SSR',
    describe: (s) => `旗艦の全砲撃ダメージ +${valByStar(s, 28, 10)}% / ボス・異常個体へ追加 +${valByStar(s, 25, 10)}%`
  },

  // Drone slot (6)
  {
    id: 'dr_n_intercept',
    slot: 'drone',
    rarity: 'N',
    name: '標準防空チップ',
    shortTag: '防空出力',
    describe: (s) => `迎撃ドローンの対弾ダメージ +${valByStar(s, 15, 7)}%`
  },
  {
    id: 'dr_r_armor',
    slot: 'drone',
    rarity: 'R',
    name: 'ナノ修復装甲AI',
    shortTag: '耐久＆復旧',
    describe: (s) => `迎撃ドローン最大HP +${valByStar(s, 20, 10)}% / 大破復旧時間 -${valByStar(s, 12, 6)}%`
  },
  {
    id: 'dr_r_assault',
    slot: 'drone',
    rarity: 'R',
    name: '随伴攻撃アルゴリズム',
    shortTag: '対敵支援',
    describe: (s) => `迎撃ドローンの対敵攻撃威力 +${valByStar(s, 25, 13)}% / 攻撃間隔 -${valByStar(s, 8, 4)}%`
  },
  {
    id: 'dr_sr_ciws',
    slot: 'drone',
    rarity: 'SR',
    name: '超高速予測迎撃AI',
    shortTag: '超防空',
    describe: (s) => `迎撃ドローン迎撃間隔 -${valByStar(s, 12, 4)}% / 対弾ダメージ +${valByStar(s, 18, 8)}%`
  },
  {
    id: 'dr_sr_salvage',
    slot: 'drone',
    rarity: 'SR',
    name: '自動サルベージAI',
    shortTag: '素材収集',
    describe: (s) => `全5種素材のドロップ量 +${valByStar(s, 15, 7)}% / 吸引範囲 +${valByStar(s, 40, 20)}%`
  },
  {
    id: 'dr_ssr_aegis',
    slot: 'drone',
    rarity: 'SSR',
    name: 'セラフィム防空統括AI',
    shortTag: 'ドローンSSR',
    describe: (s) =>
      `迎撃ドローンの対弾・攻撃・最大HP +${valByStar(s, 25, 10)}% / 自己修復速度 ×${(2.0 + (s - 1) * 0.25).toFixed(2)}`
  },

  // Defense line slot (6)
  {
    id: 'df_n_hull',
    slot: 'defense',
    rarity: 'N',
    name: '標準障壁セル',
    shortTag: '防衛HP',
    describe: (s) => `防衛ライン最大HP +${valByStar(s, 15, 7)}%`
  },
  {
    id: 'df_r_regen',
    slot: 'defense',
    rarity: 'R',
    name: '自己再生マトリクス',
    shortTag: '自動修復',
    describe: (s) => `防衛ライン回復速度 +${valByStar(s, 22, 12)}% / 回復阻害時間 -${valByStar(s, 15, 10)}%`
  },
  {
    id: 'df_r_credit',
    slot: 'defense',
    rarity: 'R',
    name: '資源還元プロトコル',
    shortTag: 'CR稼ぎ',
    describe: (s) => `獲得クレジット +${valByStar(s, 18, 9)}%（敵・隕石・オフライン含む）`
  },
  {
    id: 'df_sr_fortress',
    slot: 'defense',
    rarity: 'SR',
    name: '位相偏向フィールド',
    shortTag: 'ダメ軽減',
    describe: (s) => `防衛ライン被ダメージ -${valByStar(s, 10, 4)}% / 最大HP +${valByStar(s, 12, 6)}%`
  },
  {
    id: 'df_sr_overclock',
    slot: 'defense',
    rarity: 'SR',
    name: '共振リアクター制御',
    shortTag: 'DM＆OC',
    describe: (s) => `獲得DM +${valByStar(s, 12, 6)}% / OVERCLOCK時間 +${valByStar(s, 15, 7)}%`
  },
  {
    id: 'df_ssr_bastion',
    slot: 'defense',
    rarity: 'SSR',
    name: 'イージス絶対防衛核',
    shortTag: '防衛SSR',
    describe: (s) =>
      `防衛ラインHP＆回復 +${valByStar(s, 25, 10)}% / 被ダメ -${valByStar(s, 12, 4)}% / 獲得CR +${valByStar(s, 15, 7)}%`
  }
];

export const CHIP_DEF_MAP: Record<ChipId, ChipDef> = CHIP_DEFS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<ChipId, ChipDef>
);

export const CHIP_IDS: readonly ChipId[] = CHIP_DEFS.map((c) => c.id);

export function createDefaultGachaState(): GachaState {
  return {
    coreTickets: 0,
    coreCrystals: 0,
    pity: 0,
    totalPulls: 0,
    chips: {},
    equippedChips: {
      flagship: null,
      drone: null,
      defense: null
    },
    runTicketClearedWave: 0,
    welcomeBonusGranted: false
  };
}

export function normalizeGachaState(raw?: Partial<GachaState>): GachaState {
  const base = createDefaultGachaState();
  if (!raw || typeof raw !== 'object') return base;

  const chips: Partial<Record<ChipId, number>> = {};
  const rawChips = (raw.chips ?? {}) as Record<string, number>;
  for (const id of CHIP_IDS) {
    const v = rawChips[id];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
      chips[id] = Math.min(GACHA_MAX_STAR, Math.floor(v));
    }
  }

  const rawEq = (raw.equippedChips ?? {}) as Partial<Record<ChipSlot, string | null>>;
  const equippedChips: Record<ChipSlot, ChipId | null> = {
    flagship: null,
    drone: null,
    defense: null
  };
  for (const slot of ['flagship', 'drone', 'defense'] as const) {
    const cid = rawEq[slot] as ChipId | null | undefined;
    if (cid && CHIP_DEF_MAP[cid] && CHIP_DEF_MAP[cid].slot === slot && (chips[cid] ?? 0) >= 1) {
      equippedChips[slot] = cid;
    }
  }

  return {
    coreTickets: Math.max(0, Math.floor(raw.coreTickets ?? 0)),
    coreCrystals: Math.max(0, Math.floor(raw.coreCrystals ?? 0)),
    pity: Math.max(0, Math.min(GACHA_PITY_MAX - 1, Math.floor(raw.pity ?? 0))),
    totalPulls: Math.max(0, Math.floor(raw.totalPulls ?? 0)),
    chips,
    equippedChips,
    runTicketClearedWave: Math.max(0, Math.floor(raw.runTicketClearedWave ?? 0)),
    welcomeBonusGranted: Boolean(raw.welcomeBonusGranted)
  };
}

export function getChipOwnedCount(gacha: GachaState): number {
  let n = 0;
  for (const id of CHIP_IDS) {
    if ((gacha.chips[id] ?? 0) >= 1) n += 1;
  }
  return n;
}

export function getChipBonuses(gacha: GachaState): ChipBonusSummary {
  const ownedCount = getChipOwnedCount(gacha);
  // Collection bonuses: +1% per chip + 6/12/18 milestones
  const colPower = ownedCount * 0.01 + (ownedCount >= 6 ? 0.03 : 0) + (ownedCount >= 18 ? 0.05 : 0);
  const colDefense = ownedCount * 0.01 + (ownedCount >= 12 ? 0.05 : 0) + (ownedCount >= 18 ? 0.05 : 0);
  const colCredit = ownedCount * 0.01 + (ownedCount >= 6 ? 0.03 : 0);
  const colDrop = ownedCount * 0.01 + (ownedCount >= 12 ? 0.05 : 0);
  const colDm = ownedCount >= 18 ? 0.08 : 0;

  let flagshipPowerMult = 1 + colPower;
  let fireRateMult = 1;
  let beamDamageMult = 1;
  let beamCooldownMult = 1;
  let critChanceAdd = 0;
  let critMultAdd = 0;
  let modulePowerMult = 1;
  let moduleCooldownMult = 1;
  let moduleProcChanceAdd = 0;
  let bossDamageMult = 1;

  let droneInterceptMult = 1 + colPower;
  let droneHpMult = 1 + colDefense;
  let droneRespawnMult = 1;
  let droneAttackMult = 1 + colPower;
  let droneAttackCooldownMult = 1;
  let droneInterceptCooldownMult = 1;
  let droneRegenMult = 1;

  let defenseHpMult = 1 + colDefense;
  let defenseRegenMult = 1 + colDefense;
  let defenseDamageTakenMult = 1;
  let regenJamMult = 1;

  let creditMult = 1 + colCredit;
  let dropMult = 1 + colDrop;
  let grabRadiusMult = 1;
  let dmMult = 1 + colDm;
  let overclockDurationMult = 1;

  const fsId = gacha.equippedChips.flagship;
  const fsStar = fsId ? (gacha.chips[fsId] ?? 0) : 0;
  if (fsId && fsStar >= 1) {
    if (fsId === 'fs_n_power') flagshipPowerMult *= 1 + valByStar(fsStar, 12, 6) / 100;
    else if (fsId === 'fs_r_rapid') fireRateMult *= 1 + valByStar(fsStar, 10, 5) / 100;
    else if (fsId === 'fs_r_beam') {
      beamDamageMult *= 1 + valByStar(fsStar, 25, 10) / 100;
      beamCooldownMult *= 1 - valByStar(fsStar, 8, 4) / 100;
    } else if (fsId === 'fs_sr_crit') {
      critChanceAdd += valByStar(fsStar, 6, 2) / 100;
      critMultAdd += 0.3 + (fsStar - 1) * 0.15;
    } else if (fsId === 'fs_sr_module') {
      modulePowerMult *= 1 + valByStar(fsStar, 25, 10) / 100;
      moduleCooldownMult *= 1 - valByStar(fsStar, 10, 4) / 100;
      moduleProcChanceAdd += valByStar(fsStar, 4, 2) / 100;
    } else if (fsId === 'fs_ssr_omega') {
      flagshipPowerMult *= 1 + valByStar(fsStar, 28, 10) / 100;
      bossDamageMult *= 1 + valByStar(fsStar, 25, 10) / 100;
    }
  }

  const drId = gacha.equippedChips.drone;
  const drStar = drId ? (gacha.chips[drId] ?? 0) : 0;
  if (drId && drStar >= 1) {
    if (drId === 'dr_n_intercept') droneInterceptMult *= 1 + valByStar(drStar, 15, 7) / 100;
    else if (drId === 'dr_r_armor') {
      droneHpMult *= 1 + valByStar(drStar, 20, 10) / 100;
      droneRespawnMult *= 1 - valByStar(drStar, 12, 6) / 100;
    } else if (drId === 'dr_r_assault') {
      droneAttackMult *= 1 + valByStar(drStar, 25, 13) / 100;
      droneAttackCooldownMult *= 1 - valByStar(drStar, 8, 4) / 100;
    } else if (drId === 'dr_sr_ciws') {
      droneInterceptCooldownMult *= 1 - valByStar(drStar, 12, 4) / 100;
      droneInterceptMult *= 1 + valByStar(drStar, 18, 8) / 100;
    } else if (drId === 'dr_sr_salvage') {
      dropMult *= 1 + valByStar(drStar, 15, 7) / 100;
      grabRadiusMult *= 1 + valByStar(drStar, 40, 20) / 100;
    } else if (drId === 'dr_ssr_aegis') {
      const m = 1 + valByStar(drStar, 25, 10) / 100;
      droneInterceptMult *= m;
      droneAttackMult *= m;
      droneHpMult *= m;
      droneRegenMult *= 2.0 + (drStar - 1) * 0.25;
    }
  }

  const dfId = gacha.equippedChips.defense;
  const dfStar = dfId ? (gacha.chips[dfId] ?? 0) : 0;
  if (dfId && dfStar >= 1) {
    if (dfId === 'df_n_hull') defenseHpMult *= 1 + valByStar(dfStar, 15, 7) / 100;
    else if (dfId === 'df_r_regen') {
      defenseRegenMult *= 1 + valByStar(dfStar, 22, 12) / 100;
      regenJamMult *= 1 - valByStar(dfStar, 15, 10) / 100;
    } else if (dfId === 'df_r_credit') creditMult *= 1 + valByStar(dfStar, 18, 9) / 100;
    else if (dfId === 'df_sr_fortress') {
      defenseDamageTakenMult *= 1 - valByStar(dfStar, 10, 4) / 100;
      defenseHpMult *= 1 + valByStar(dfStar, 12, 6) / 100;
    } else if (dfId === 'df_sr_overclock') {
      dmMult *= 1 + valByStar(dfStar, 12, 6) / 100;
      overclockDurationMult *= 1 + valByStar(dfStar, 15, 7) / 100;
    } else if (dfId === 'df_ssr_bastion') {
      const m = 1 + valByStar(dfStar, 25, 10) / 100;
      defenseHpMult *= m;
      defenseRegenMult *= m;
      defenseDamageTakenMult *= 1 - valByStar(dfStar, 12, 4) / 100;
      creditMult *= 1 + valByStar(dfStar, 15, 7) / 100;
    }
  }

  return {
    ownedCount,
    flagshipPowerMult,
    fireRateMult,
    beamDamageMult,
    beamCooldownMult,
    critChanceAdd,
    critMultAdd,
    modulePowerMult,
    moduleCooldownMult,
    moduleProcChanceAdd,
    bossDamageMult,
    droneInterceptMult,
    droneHpMult,
    droneRespawnMult,
    droneAttackMult,
    droneAttackCooldownMult,
    droneInterceptCooldownMult,
    droneRegenMult,
    defenseHpMult,
    defenseRegenMult,
    defenseDamageTakenMult,
    regenJamMult,
    creditMult,
    dropMult,
    grabRadiusMult,
    dmMult,
    overclockDurationMult
  };
}

export function canAffordGachaPull(state: GameState, method: GachaPayMethod, count: 1 | 10): boolean {
  if (method === 'ticket') return state.gacha.coreTickets >= count;
  if (method === 'material') {
    return hasEnoughMaterials(state.materials, count === 10 ? GACHA_MAT_COST_10 : GACHA_MAT_COST_1);
  }
  return state.darkMatter >= (count === 10 ? GACHA_DM_COST_10 : GACHA_DM_COST_1);
}

function pickChipByRarity(rarity: ChipRarity, gacha: GachaState, preferUnowned = false): ChipDef {
  const pool = CHIP_DEFS.filter((c) => c.rarity === rarity);
  if (preferUnowned) {
    const unowned = pool.filter((c) => (gacha.chips[c.id] ?? 0) === 0);
    if (unowned.length > 0) {
      return unowned[Math.floor(Math.random() * unowned.length)];
    }
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function grantChipToState(gacha: GachaState, chipId: ChipId): { isNew: boolean; newStar: number; crystalsGained: number } {
  const def = CHIP_DEF_MAP[chipId];
  const prev = gacha.chips[chipId] ?? 0;
  if (prev === 0) {
    gacha.chips[chipId] = 1;
    // Auto-equip if that slot is currently empty!
    if (gacha.equippedChips[def.slot] === null) {
      gacha.equippedChips[def.slot] = chipId;
    }
    return { isNew: true, newStar: 1, crystalsGained: 0 };
  }
  if (prev < GACHA_MAX_STAR) {
    gacha.chips[chipId] = prev + 1;
    return { isNew: false, newStar: prev + 1, crystalsGained: 0 };
  }
  const crystals = DUPE_CRYSTALS[def.rarity];
  gacha.coreCrystals += crystals;
  return { isNew: false, newStar: GACHA_MAX_STAR, crystalsGained: crystals };
}

export function executeGachaPull(state: GameState, method: GachaPayMethod, count: 1 | 10): ChipRollResult[] {
  if (!canAffordGachaPull(state, method, count)) return [];

  if (method === 'ticket') {
    state.gacha.coreTickets -= count;
  } else if (method === 'material') {
    const cost = count === 10 ? GACHA_MAT_COST_10 : GACHA_MAT_COST_1;
    state.materials.alloy -= cost.alloy;
    state.materials.quantum -= cost.quantum;
    state.materials.plasma -= cost.plasma;
    state.materials.chrono -= cost.chrono;
    state.materials.starcore -= cost.starcore;
  } else {
    // Only spend available DM; never reduce totalDarkMatter
    state.darkMatter -= count === 10 ? GACHA_DM_COST_10 : GACHA_DM_COST_1;
  }

  const results: ChipRollResult[] = [];
  for (let i = 0; i < count; i++) {
    state.gacha.pity += 1;
    state.gacha.totalPulls += 1;

    const isTenthSlot = count === 10 && i === 9;
    let rarity: ChipRarity;
    let wasPity = false;

    if (state.gacha.pity >= GACHA_PITY_MAX) {
      rarity = 'SSR';
      wasPity = true;
    } else if (isTenthSlot) {
      rarity = Math.random() < 0.06 ? 'SSR' : 'SR';
    } else {
      const r = Math.random();
      if (r < 0.03) rarity = 'SSR';
      else if (r < 0.18) rarity = 'SR';
      else if (r < 0.55) rarity = 'R';
      else rarity = 'N';
    }

    if (rarity === 'SSR') {
      state.gacha.pity = 0;
    }

    const picked = pickChipByRarity(rarity, state.gacha, wasPity);
    const granted = grantChipToState(state.gacha, picked.id);
    const overclockUpgrade =
      (rarity === 'SSR' && Math.random() < 0.55) || (rarity === 'SR' && Math.random() < 0.25);

    results.push({
      chipId: picked.id,
      rarity,
      slot: picked.slot,
      isNew: granted.isNew,
      newStar: granted.newStar,
      crystalsGained: granted.crystalsGained,
      wasPity,
      overclockUpgrade
    });
  }

  return results;
}

export function exchangeChipWithCrystals(state: GameState, chipId: ChipId): boolean {
  const def = CHIP_DEF_MAP[chipId];
  if (!def) return false;
  if (def.rarity !== 'SSR' && def.rarity !== 'SR') return false;
  const cost = def.rarity === 'SSR' ? CRYSTAL_EXCHANGE_SSR : CRYSTAL_EXCHANGE_SR;
  if (state.gacha.coreCrystals < cost) return false;
  if ((state.gacha.chips[chipId] ?? 0) >= GACHA_MAX_STAR) return false;

  state.gacha.coreCrystals -= cost;
  grantChipToState(state.gacha, chipId);
  return true;
}
