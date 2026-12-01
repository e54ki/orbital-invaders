import type { AchievementBonusKind, AchievementDef, GameState } from './types';

export interface CommanderRankInfo {
  level: number;
  title: string;
  enTitle: string;
  color: string;
  minCount: number;
  nextCount: number | null;
}

export const COMMANDER_RANKS: readonly CommanderRankInfo[] = [
  { level: 1, title: '見習い軌道士官', enTitle: 'ENSIGN', color: '#94a3b8', minCount: 0, nextCount: 4 },
  { level: 2, title: '軌道防衛少尉', enTitle: 'LIEUTENANT', color: '#38bdf8', minCount: 4, nextCount: 8 },
  { level: 3, title: '戦術艦長', enTitle: 'COMMANDER', color: '#34d399', minCount: 8, nextCount: 13 },
  { level: 4, title: '軌道艦隊代将', enTitle: 'COMMODORE', color: '#a855f7', minCount: 13, nextCount: 18 },
  { level: 5, title: '星域提督', enTitle: 'ADMIRAL', color: '#fb923c', minCount: 18, nextCount: 24 },
  { level: 6, title: '銀河総司令官', enTitle: 'FLEET ADMIRAL', color: '#fb7185', minCount: 24, nextCount: 30 },
  { level: 7, title: '伝説の星間元帥', enTitle: 'GRAND MARSHAL', color: '#facc15', minCount: 30, nextCount: null }
];

export function getCommanderRank(unlockedCount: number): CommanderRankInfo {
  let current = COMMANDER_RANKS[0];
  for (const r of COMMANDER_RANKS) {
    if (unlockedCount >= r.minCount) current = r;
  }
  return current;
}

function sumKills(state: GameState): number {
  return Object.values(state.codex.kills).reduce((acc, v) => acc + (v ?? 0), 0);
}

function sumMaterialsFound(state: GameState): number {
  return Object.values(state.codex.materialsFound).reduce((acc, v) => acc + (v ?? 0), 0);
}

function countUnlockedModules(state: GameState): number {
  return Object.values(state.modules).filter((lv) => (lv ?? 0) > 0).length;
}

function totalResearchLevels(state: GameState): number {
  return Object.values(state.research).reduce((acc, v) => acc + (v ?? 0), 0);
}

export const ACHIEVEMENT_DEFS: readonly AchievementDef[] = [
  // --- 全火力 +3% × 6 = +18% ---
  {
    id: 'kill_100',
    name: '初陣の迎撃手',
    desc: '敵機を累計 100 機撃破する',
    bonusKind: 'power',
    bonusValue: 0.03,
    check: (s) => sumKills(s) >= 100
  },
  {
    id: 'kill_1000',
    name: '軌道掃討エース',
    desc: '敵機を累計 1,000 機撃破する',
    bonusKind: 'power',
    bonusValue: 0.03,
    check: (s) => sumKills(s) >= 1000
  },
  {
    id: 'kill_5000',
    name: '星域の死神',
    desc: '敵機を累計 5,000 機撃破する',
    bonusKind: 'power',
    bonusValue: 0.03,
    check: (s) => sumKills(s) >= 5000
  },
  {
    id: 'cannon_t2',
    name: 'マルチレーザー統合',
    desc: '旗艦プラズマ砲を Tier 2 へ昇格させる',
    bonusKind: 'power',
    bonusValue: 0.03,
    check: (s) => s.codex.maxCannonTier >= 2
  },
  {
    id: 'module_all',
    name: 'フルアーマー旗艦',
    desc: '特殊兵装モジュールを全4種解放する',
    bonusKind: 'power',
    bonusValue: 0.03,
    check: (s) => countUnlockedModules(s) >= 4
  },
  {
    id: 'anomaly_all',
    name: 'エラーバスター',
    desc: 'グリッチ異常個体（ワープ/巨大/分裂）全3種を撃破する',
    bonusKind: 'power',
    bonusValue: 0.03,
    check: (s) =>
      (s.codex.anomalies.warp ?? 0) > 0 &&
      (s.codex.anomalies.giant ?? 0) > 0 &&
      (s.codex.anomalies.clone ?? 0) > 0
  },

  // --- 獲得CR +4% × 6 = +24% ---
  {
    id: 'wave_5',
    name: '前線突破',
    desc: 'Wave 5 に到達する',
    bonusKind: 'credit',
    bonusValue: 0.04,
    check: (s) => s.highestWave >= 5
  },
  {
    id: 'wave_20',
    name: '深宙航路開拓',
    desc: 'Wave 20 に到達する',
    bonusKind: 'credit',
    bonusValue: 0.04,
    check: (s) => s.highestWave >= 20
  },
  {
    id: 'wave_50',
    name: '要塞関門到達',
    desc: 'Wave 50（中ボス宙域）に到達する',
    bonusKind: 'credit',
    bonusValue: 0.04,
    check: (s) => s.highestWave >= 50
  },
  {
    id: 'ufo_5',
    name: '輸送船ハンター',
    desc: '輸送UFOを累計 5 機撃墜する',
    bonusKind: 'credit',
    bonusValue: 0.04,
    check: (s) => (s.codex.kills.ufo ?? 0) >= 5
  },
  {
    id: 'supply_event_1',
    name: '幸運の軌道航路',
    desc: '軌道サプライイベントに初めて遭遇する',
    bonusKind: 'credit',
    bonusValue: 0.04,
    check: (s) => (s.achievementStats?.totalSupplyEvents ?? 0) >= 1
  },
  {
    id: 'supply_event_10',
    name: '宇宙のトレジャーハンター',
    desc: '軌道サプライイベントに累計 10 回遭遇する',
    bonusKind: 'credit',
    bonusValue: 0.04,
    check: (s) => (s.achievementStats?.totalSupplyEvents ?? 0) >= 10
  },

  // --- 素材ドロップ +3% × 6 = +18% ---
  {
    id: 'mat_100',
    name: 'サルベージ開始',
    desc: 'ドロップ素材を累計 100 個回収する',
    bonusKind: 'drop',
    bonusValue: 0.03,
    check: (s) => sumMaterialsFound(s) >= 100
  },
  {
    id: 'mat_1000',
    name: '軌道採掘マスター',
    desc: 'ドロップ素材を累計 1,000 個回収する',
    bonusKind: 'drop',
    bonusValue: 0.03,
    check: (s) => sumMaterialsFound(s) >= 1000
  },
  {
    id: 'starcore_1',
    name: '星核の発見者',
    desc: '希少素材「星核フラグメント」を初めて入手する',
    bonusKind: 'drop',
    bonusValue: 0.03,
    check: (s) => (s.codex.materialsFound.starcore ?? 0) >= 1
  },
  {
    id: 'meteor_20',
    name: 'メテオ・クラッシャー',
    desc: '希少流星群の隕石を累計 20 個破壊する',
    bonusKind: 'drop',
    bonusValue: 0.03,
    check: (s) => (s.achievementStats?.totalMeteorsDestroyed ?? 0) >= 20
  },
  {
    id: 'module_1',
    name: '特殊兵装の実戦投入',
    desc: 'いずれかの特殊兵装モジュールを解放する',
    bonusKind: 'drop',
    bonusValue: 0.03,
    check: (s) => countUnlockedModules(s) >= 1
  },
  {
    id: 'special_enemies',
    name: '対特殊戦エキスパート',
    desc: 'スナイパー・CIWS迎撃艦・ハイジャッカーをすべて撃破する',
    bonusKind: 'drop',
    bonusValue: 0.03,
    check: (s) =>
      (s.codex.kills.sniper ?? 0) > 0 &&
      (s.codex.kills.interceptor ?? 0) > 0 &&
      (s.codex.kills.hacker ?? 0) > 0
  },

  // --- DM獲得 +3% × 6 = +18% ---
  {
    id: 'miniboss_1',
    name: '初小ボス撃破',
    desc: '10W小ボスを初めて撃破する',
    bonusKind: 'dm',
    bonusValue: 0.03,
    check: (s) =>
      (s.codex.kills.miniBossAssault ?? 0) +
        (s.codex.kills.miniBossCarrier ?? 0) +
        (s.codex.kills.miniBossBuster ?? 0) >=
      1
  },
  {
    id: 'prestige_1',
    name: '初めてのワープ転生',
    desc: 'ワープ転生を 1 回実行する',
    bonusKind: 'dm',
    bonusValue: 0.03,
    check: (s) => (s.achievementStats?.totalPrestiges ?? 0) >= 1 || s.totalDarkMatter > 0
  },
  {
    id: 'dm_50',
    name: '暗黒物質の収集者',
    desc: '累計ダークマターを 50 DM 獲得する',
    bonusKind: 'dm',
    bonusValue: 0.03,
    check: (s) => s.totalDarkMatter >= 50
  },
  {
    id: 'research_5',
    name: '軌道研究所の主任',
    desc: 'DM研究を合計 Lv.5 以上進める',
    bonusKind: 'dm',
    bonusValue: 0.03,
    check: (s) => totalResearchLevels(s) >= 5
  },
  {
    id: 'midboss_1',
    name: '要塞破壊者',
    desc: '50W中ボス「イージス・ジャガーノート」を撃破する',
    bonusKind: 'dm',
    bonusValue: 0.03,
    check: (s) => (s.codex.kills.midBoss ?? 0) >= 1
  },
  {
    id: 'sector_1',
    name: 'セクター制覇者',
    desc: '100W大ボスを撃破してセクター1を制覇する',
    bonusKind: 'dm',
    bonusValue: 0.03,
    check: (s) => s.highestSectorCleared >= 1
  },

  // --- 防衛耐久 +4% × 6 = +24% ---
  {
    id: 'drone_t2',
    name: 'ドローン上位統合',
    desc: '迎撃ドローンを Tier 2 へ昇格させる',
    bonusKind: 'defense',
    bonusValue: 0.04,
    check: (s) => s.codex.maxDroneTier >= 2
  },
  {
    id: 'drone_t3',
    name: '絶対防空網',
    desc: '迎撃ドローンを Tier 3 へ昇格させる',
    bonusKind: 'defense',
    bonusValue: 0.04,
    check: (s) => s.codex.maxDroneTier >= 3
  },
  {
    id: 'shield_t2',
    name: '多重障壁統合',
    desc: '防衛ラインを Tier 2 へ昇格させる',
    bonusKind: 'defense',
    bonusValue: 0.04,
    check: (s) => s.codex.maxShieldTier >= 2
  },
  {
    id: 'beam_vaporize_8',
    name: '弾幕蒸発レーザー',
    desc: '1回の軌道レーザーで敵弾を 8 発以上まとめて蒸発させる',
    bonusKind: 'defense',
    bonusValue: 0.04,
    check: (s) => (s.achievementStats?.maxBeamVaporized ?? 0) >= 8
  },
  {
    id: 'rescue_1',
    name: 'ドローン救出作戦',
    desc: 'ハイジャッカーを撃破して拉致ドローンを救出する',
    bonusKind: 'defense',
    bonusValue: 0.04,
    check: (s) => (s.achievementStats?.totalRescues ?? 0) >= 1
  },
  {
    id: 'rescue_10',
    name: '電子戦カウンターマスター',
    desc: 'ハイジャッカーからドローンを累計 10 回救出する',
    bonusKind: 'defense',
    bonusValue: 0.04,
    check: (s) => (s.achievementStats?.totalRescues ?? 0) >= 10
  }
];

export interface AchievementMultipliers {
  powerMult: number;
  creditMult: number;
  dropMult: number;
  dmMult: number;
  defenseMult: number;
}

export const BONUS_KIND_LABELS: Record<AchievementBonusKind, string> = {
  power: '全火力',
  credit: '獲得CR',
  drop: '素材泥率',
  dm: 'DM獲得',
  defense: '防衛耐久'
};

export function getAchievementMultipliers(unlockedIds: readonly string[] | undefined): AchievementMultipliers {
  const out: AchievementMultipliers = {
    powerMult: 1,
    creditMult: 1,
    dropMult: 1,
    dmMult: 1,
    defenseMult: 1
  };
  if (!unlockedIds || unlockedIds.length === 0) return out;
  const set = new Set(unlockedIds);
  for (const def of ACHIEVEMENT_DEFS) {
    if (!set.has(def.id)) continue;
    if (def.bonusKind === 'power') out.powerMult += def.bonusValue;
    else if (def.bonusKind === 'credit') out.creditMult += def.bonusValue;
    else if (def.bonusKind === 'drop') out.dropMult += def.bonusValue;
    else if (def.bonusKind === 'dm') out.dmMult += def.bonusValue;
    else if (def.bonusKind === 'defense') out.defenseMult += def.bonusValue;
  }
  return out;
}
