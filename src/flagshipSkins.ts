import { getTierStyle } from './config';
import type { FlagshipHullId, FlagshipPaletteId, GameState } from './types';

export interface FlagshipHullDef {
  id: FlagshipHullId;
  name: string;
  desc: string;
  unlockText: string;
  isUnlocked: (state: GameState) => boolean;
}

export interface FlagshipPaletteDef {
  id: FlagshipPaletteId;
  name: string;
  desc: string;
  unlockText: string;
  frame: string;
  core: string;
  laser: string;
  isUnlocked: (state: GameState) => boolean;
}

export const FLAGSHIP_HULL_IDS: readonly FlagshipHullId[] = [
  'aegis',
  'viper',
  'twin',
  'cyber',
  'valkyrie',
  'sovereign'
];

export const FLAGSHIP_PALETTE_IDS: readonly FlagshipPaletteId[] = [
  'tier',
  'cobalt',
  'crimson',
  'emerald',
  'amethyst',
  'solar',
  'stealth',
  'prism'
];

export const FLAGSHIP_HULL_DEFS: readonly FlagshipHullDef[] = [
  {
    id: 'aegis',
    name: 'イージス標準型',
    desc: 'バランスの取れた軌道防衛艦隊の制式旗艦',
    unlockText: '初期解放',
    isUnlocked: () => true
  },
  {
    id: 'viper',
    name: 'ヴァイパー三角翼',
    desc: '鋭角デルタウィングを備えた高速迎撃機フォルム',
    unlockText: '初期解放',
    isUnlocked: () => true
  },
  {
    id: 'twin',
    name: 'ヘヴィ・ツイン砲',
    desc: '左右に双門バレルを構える重装甲ディフェンダー',
    unlockText: 'Wave 10 到達',
    isUnlocked: (s) => s.highestWave >= 10
  },
  {
    id: 'cyber',
    name: 'サイバー・ウィング',
    desc: '前進翼と浮遊サイドフィンを持つ次世代試作機',
    unlockText: '戦功 8個達成',
    isUnlocked: (s) => s.achievements.length >= 8
  },
  {
    id: 'valkyrie',
    name: 'ヴァルキリー戦艦',
    desc: '広翼と二重エネルギーコアを搭載したエース旗艦',
    unlockText: 'ワープ転生 1回以上',
    isUnlocked: (s) => s.achievementStats.totalPrestiges >= 1 || s.totalDarkMatter > 0
  },
  {
    id: 'sovereign',
    name: 'ソヴリン星間旗艦',
    desc: '星域を統べる王冠シルエットの伝説級フラッグシップ',
    unlockText: 'Sector 1制覇 or 戦功 24個',
    isUnlocked: (s) => s.highestSectorCleared >= 1 || s.achievements.length >= 24
  }
];

export const FLAGSHIP_PALETTE_DEFS: readonly FlagshipPaletteDef[] = [
  {
    id: 'tier',
    name: 'Tier連動 (AUTO)',
    desc: '旗艦Tierの昇格に合わせて装甲・レーザー色が進化',
    unlockText: '初期解放',
    frame: '#38bdf8',
    core: '#e0f2fe',
    laser: '#38bdf8',
    isUnlocked: () => true
  },
  {
    id: 'cobalt',
    name: 'コバルト・イージス',
    desc: '鮮烈なシアンブルーとアイスホワイトの制式塗装',
    unlockText: '初期解放',
    frame: '#38bdf8',
    core: '#f0f9ff',
    laser: '#22d3ee',
    isUnlocked: () => true
  },
  {
    id: 'crimson',
    name: 'クリムゾン・エース',
    desc: '紅蓮の装甲に黄金コアが映えるエース専用機カラー',
    unlockText: '初期解放',
    frame: '#f43f5e',
    core: '#fde047',
    laser: '#fb7185',
    isUnlocked: () => true
  },
  {
    id: 'emerald',
    name: 'エメラルド・ファントム',
    desc: '高出力プラズマを思わせる翠緑のステルス塗装',
    unlockText: 'Wave 5 到達',
    frame: '#10b981',
    core: '#d9f99d',
    laser: '#34d399',
    isUnlocked: (s) => s.highestWave >= 5
  },
  {
    id: 'amethyst',
    name: 'ヴォイド・アメジスト',
    desc: '深淵パープルとネオンマゼンタの量子塗装',
    unlockText: '戦功 4個達成',
    frame: '#a855f7',
    core: '#f5d0fe',
    laser: '#e879f9',
    isUnlocked: (s) => s.achievements.length >= 4
  },
  {
    id: 'solar',
    name: 'ヘリオス・ゴールド',
    desc: '太陽光を纏う黄金装甲と白熱コアの栄誉カラー',
    unlockText: 'Wave 50 到達',
    frame: '#facc15',
    core: '#ffffff',
    laser: '#fde047',
    isUnlocked: (s) => s.highestWave >= 50
  },
  {
    id: 'stealth',
    name: 'ステルス・オブシディアン',
    desc: '漆黒のガンメタ装甲に深紅バイザーが光る隠密仕様',
    unlockText: '輸送UFO 5機撃墜',
    isUnlocked: (s) => (s.codex.kills.ufo ?? 0) >= 5,
    frame: '#64748b',
    core: '#fb7185',
    laser: '#f43f5e'
  },
  {
    id: 'prism',
    name: 'アストラル・プリズム',
    desc: '時間経過で七色に輝き続ける星間プリズム塗装',
    unlockText: '戦功 18個 or 転生 3回',
    frame: '#38bdf8',
    core: '#fef08a',
    laser: '#c084fc',
    isUnlocked: (s) => s.achievements.length >= 18 || s.achievementStats.totalPrestiges >= 3
  }
];

export function resolveFlagshipColors(
  paletteId: FlagshipPaletteId,
  cannonTier: number,
  timeSec = 0
): { frame: string; core: string; laser: string } {
  if (paletteId === 'tier') {
    const st = getTierStyle(cannonTier);
    return { frame: st.frame, core: st.core, laser: st.frame };
  }
  if (paletteId === 'prism') {
    const h1 = Math.floor((timeSec * 55) % 360);
    const h2 = (h1 + 50) % 360;
    return {
      frame: `hsl(${h1}, 92%, 64%)`,
      core: '#ffffff',
      laser: `hsl(${h2}, 96%, 68%)`
    };
  }
  const def = FLAGSHIP_PALETTE_DEFS.find((p) => p.id === paletteId) ?? FLAGSHIP_PALETTE_DEFS[0];
  return { frame: def.frame, core: def.core, laser: def.laser };
}

export function sanitizeCommanderName(raw: string): string {
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 16);
  return cleaned || 'COMMANDER';
}
