import {
  DRONE_TIER_CAP,
  ENEMY_TYPES,
  MATERIAL_IDS,
  MODULE_IDS,
  RESEARCH_IDS,
  SHIELD_TIER_CAP,
  WAVES_PER_SECTOR,
  createEmptyMaterials
} from './config';
import { FLAGSHIP_HULL_IDS, FLAGSHIP_PALETTE_IDS, sanitizeCommanderName } from './flagshipSkins';
import { createDefaultGachaState, normalizeGachaState } from './gacha';
import type {
  AnomalyKind,
  CodexData,
  EnemyType,
  FlagshipHullId,
  FlagshipPaletteId,
  GameState,
  MaterialInventory,
  ModuleId,
  ModuleLevels,
  ResearchLevels
} from './types';

const STORAGE_KEY = 'orbital_invaders_project_v1';

export function createDefaultResearch(): ResearchLevels {
  const research = {} as ResearchLevels;
  for (const id of RESEARCH_IDS) {
    research[id] = 0;
  }
  return research;
}

export function createDefaultModules(): ModuleLevels {
  return {
    homing: 0,
    chain: 0,
    nova: 0,
    emp: 0
  };
}

export function createDefaultKills(): Record<EnemyType, number> {
  const kills = {} as Record<EnemyType, number>;
  for (const type of ENEMY_TYPES) {
    kills[type] = 0;
  }
  return kills;
}

export function createDefaultAnomalies(): Record<AnomalyKind, number> {
  return { warp: 0, giant: 0, clone: 0 };
}

export function createDefaultCodex(): CodexData {
  return {
    kills: createDefaultKills(),
    anomalies: createDefaultAnomalies(),
    materialsFound: createEmptyMaterials(),
    maxCannonTier: 1,
    maxDroneTier: 0,
    maxShieldTier: 1
  };
}

export function createDefaultAchievementStats() {
  return {
    totalPrestiges: 0,
    totalRescues: 0,
    maxBeamVaporized: 0,
    totalSupplyEvents: 0,
    totalMeteorsDestroyed: 0
  };
}

export function createDefaultState(): GameState {
  return {
    commanderName: 'COMMANDER',
    flagshipHull: 'aegis',
    flagshipPalette: 'tier',
    tutorialStep: 0,
    tutorialSkipped: false,
    codex: createDefaultCodex(),
    gacha: createDefaultGachaState(),
    achievements: [],
    achievementStats: createDefaultAchievementStats(),
    credits: 0,
    wave: 1,
    highestWave: 1,
    frontierWave: 1,
    waveHold: false,
    highestSectorCleared: 0,
    darkMatter: 0,
    totalDarkMatter: 0,
    research: createDefaultResearch(),
    equippedModule: null,
    modules: createDefaultModules(),
    autoBeamEnabled: true,
    sfx: false,
    bgm: false,
    bgmVolume: 0.65,
    materials: createEmptyMaterials(),
    cannonTier: 1,
    droneTiers: [0],
    shieldTiers: [1],
    upgrades: {
      damage: 1,
      fireRate: 1,
      multishot: 0,
      manualCannon: 0,
      drones: 0,
      droneIntercept: 1,
      droneArmor: 1,
      shield: 1,
      shieldLayers: 1,
      creditAmp: 0
    },
    lastSaved: Date.now()
  };
}

function normalizeTiers(tiers: number[] | undefined, fallbackT1: number, minTotal: number): number[] {
  const arr =
    Array.isArray(tiers) && tiers.length > 0 ? tiers.map((n) => Math.max(0, Math.floor(n))) : [fallbackT1];
  while (arr.length > 1 && arr[arr.length - 1] === 0) {
    arr.pop();
  }
  const sum = arr.reduce((a, b) => a + b, 0);
  if (sum < minTotal) {
    arr[0] = (arr[0] ?? 0) + (minTotal - sum);
  }
  return arr;
}

function normalizeMaterials(raw?: Partial<Record<string, number>>): MaterialInventory {
  const out = createEmptyMaterials();
  if (!raw) return out;
  for (const id of MATERIAL_IDS) {
    const val = raw[id];
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[id] = Math.max(0, Math.floor(val));
    }
  }
  return out;
}

function highestOwnedTier(tiers: number[]): number {
  for (let i = tiers.length - 1; i >= 0; i--) {
    if ((tiers[i] ?? 0) > 0) return i + 1;
  }
  return 0;
}

const SAVE_CODE_PREFIX = 'OI1:';

export function normalizeGameState(rawParsed: unknown): GameState {
  if (!rawParsed || typeof rawParsed !== 'object') {
    return createDefaultState();
  }
  const parsed = rawParsed as Partial<GameState> & {
    codex?: Partial<CodexData> & { kills?: Record<string, number> };
  };
  const base = createDefaultState();
  const upgrades = { ...base.upgrades, ...(parsed.upgrades ?? {}) };

  const droneTiers = normalizeTiers(parsed.droneTiers, Math.min(DRONE_TIER_CAP, upgrades.drones), 0);
  const shieldTiers = normalizeTiers(parsed.shieldTiers, Math.min(SHIELD_TIER_CAP, Math.max(1, upgrades.shieldLayers)), 1);

  upgrades.drones = droneTiers[0] ?? 0;
  upgrades.shieldLayers = shieldTiers[0] ?? 0;

  const parsedCodex = parsed.codex;
  const mergedKills = createDefaultKills();
  const rawKills: Record<string, number> = parsedCodex?.kills ?? {};
  for (const type of ENEMY_TYPES) {
    const val = rawKills[type];
    if (typeof val === 'number' && Number.isFinite(val)) {
      mergedKills[type] = Math.max(0, Math.floor(val));
    }
  }
  // Migrate legacy 'boss' kills into Dreadnought Buster if present and not yet migrated
  const legacyBossKills = rawKills['boss'];
  if (typeof legacyBossKills === 'number' && legacyBossKills > 0 && mergedKills.miniBossBuster === 0) {
    mergedKills.miniBossBuster = Math.floor(legacyBossKills);
  }

  const mergedAnomalies = createDefaultAnomalies();
  const rawAnomalies = (parsedCodex?.anomalies ?? {}) as Record<string, number>;
  for (const kind of ['warp', 'giant', 'clone'] as const) {
    const val = rawAnomalies[kind];
    if (typeof val === 'number' && Number.isFinite(val)) {
      mergedAnomalies[kind] = Math.max(0, Math.floor(val));
    }
  }

  const cannonTier = Math.max(1, Math.floor(parsed.cannonTier ?? 1));
  const codex: CodexData = {
    kills: mergedKills,
    anomalies: mergedAnomalies,
    materialsFound: normalizeMaterials(parsedCodex?.materialsFound),
    maxCannonTier: Math.max(parsedCodex?.maxCannonTier ?? 1, cannonTier),
    maxDroneTier: Math.max(parsedCodex?.maxDroneTier ?? 0, highestOwnedTier(droneTiers)),
    maxShieldTier: Math.max(parsedCodex?.maxShieldTier ?? 1, highestOwnedTier(shieldTiers))
  };

  const wave = Math.max(1, Math.floor(parsed.wave ?? 1));
  const highestWave = Math.max(wave, Math.floor(parsed.highestWave ?? wave));
  const frontierWave = Math.max(wave, Math.floor(parsed.frontierWave ?? wave));
  const waveHold = Boolean(parsed.waveHold);
  const inferredCleared = Math.floor(Math.max(0, highestWave - 1) / WAVES_PER_SECTOR);
  const highestSectorCleared = Math.max(
    inferredCleared,
    Math.floor(parsed.highestSectorCleared ?? 0)
  );

  const darkMatter = Math.max(0, Math.floor(parsed.darkMatter ?? 0));
  const totalDarkMatter = Math.max(darkMatter, Math.floor(parsed.totalDarkMatter ?? darkMatter));
  const research = createDefaultResearch();
  const rawResearch = (parsed.research ?? {}) as Record<string, number>;
  for (const id of RESEARCH_IDS) {
    const val = rawResearch[id];
    if (typeof val === 'number' && Number.isFinite(val)) {
      research[id] = Math.max(0, Math.floor(val));
    }
  }
  const modules = createDefaultModules();
  const rawModules = (parsed.modules ?? {}) as Record<string, number>;
  for (const id of MODULE_IDS) {
    const val = rawModules[id];
    if (typeof val === 'number' && Number.isFinite(val)) {
      modules[id] = Math.max(0, Math.floor(val));
    }
  }
  const rawEq = parsed.equippedModule as ModuleId | null | undefined;
  const equippedModule: ModuleId | null =
    rawEq && MODULE_IDS.includes(rawEq) && (modules[rawEq] ?? 0) > 0
      ? rawEq
      : (MODULE_IDS.find((id) => (modules[id] ?? 0) > 0) ?? null);
  const autoBeamEnabled = parsed.autoBeamEnabled !== false;
  const bgm = Boolean(parsed.bgm);
  const bgmVolume =
    typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume)
      ? Math.max(0.1, Math.min(1, parsed.bgmVolume))
      : 0.65;

  const achievements = Array.isArray(parsed.achievements)
    ? Array.from(new Set(parsed.achievements.filter((id): id is string => typeof id === 'string')))
    : [];
  const rawStats = parsed.achievementStats ?? ({} as Partial<GameState['achievementStats']>);
  const achievementStats = {
    totalPrestiges: Math.max(0, Math.floor(rawStats.totalPrestiges ?? 0)),
    totalRescues: Math.max(0, Math.floor(rawStats.totalRescues ?? 0)),
    maxBeamVaporized: Math.max(0, Math.floor(rawStats.maxBeamVaporized ?? 0)),
    totalSupplyEvents: Math.max(0, Math.floor(rawStats.totalSupplyEvents ?? 0)),
    totalMeteorsDestroyed: Math.max(0, Math.floor(rawStats.totalMeteorsDestroyed ?? 0))
  };

  const commanderName =
    typeof parsed.commanderName === 'string' ? sanitizeCommanderName(parsed.commanderName) : 'COMMANDER';
  const rawHull = parsed.flagshipHull as FlagshipHullId | undefined;
  const flagshipHull: FlagshipHullId = rawHull && FLAGSHIP_HULL_IDS.includes(rawHull) ? rawHull : 'aegis';
  const rawPal = parsed.flagshipPalette as FlagshipPaletteId | undefined;
  const flagshipPalette: FlagshipPaletteId =
    rawPal && FLAGSHIP_PALETTE_IDS.includes(rawPal) ? rawPal : 'tier';
  const alreadyVeteran =
    highestWave >= 11 || totalDarkMatter > 0 || achievementStats.totalPrestiges > 0;
  const tutorialStep =
    typeof parsed.tutorialStep === 'number' && Number.isFinite(parsed.tutorialStep)
      ? Math.max(0, Math.min(6, Math.floor(parsed.tutorialStep)))
      : alreadyVeteran
        ? 6
        : 0;
  const tutorialSkipped = Boolean(parsed.tutorialSkipped);
  const gacha = normalizeGachaState(parsed.gacha);
  if (alreadyVeteran && !gacha.welcomeBonusGranted) {
    gacha.coreTickets += 10;
    gacha.welcomeBonusGranted = true;
  }

  return {
    ...base,
    ...parsed,
    commanderName,
    flagshipHull,
    flagshipPalette,
    tutorialStep,
    tutorialSkipped,
    gacha,
    achievements,
    achievementStats,
    wave,
    highestWave,
    frontierWave,
    waveHold,
    highestSectorCleared,
    darkMatter,
    totalDarkMatter,
    research,
    equippedModule,
    modules,
    autoBeamEnabled,
    bgm,
    bgmVolume,
    cannonTier,
    codex,
    materials: normalizeMaterials(parsed.materials),
    droneTiers,
    shieldTiers,
    upgrades
  };
}

export function loadGameState(): GameState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return normalizeGameState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

export function saveGameState(state: GameState): void {
  try {
    state.lastSaved = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or disabled storage errors
  }
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function exportSaveCode(state: GameState): string {
  const snapshot: GameState = { ...state, lastSaved: Date.now() };
  return SAVE_CODE_PREFIX + encodeBase64Utf8(JSON.stringify(snapshot));
}

export type ParseImportResult =
  | { ok: true; state: GameState; savedAt: number | null }
  | { ok: false; error: string };

export function parseImportSaveCode(rawInput: string): ParseImportResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: '引き継ぎコードまたはJSONを入力してください。' };
  }
  try {
    let jsonText = trimmed;
    if (trimmed.startsWith(SAVE_CODE_PREFIX)) {
      const payload = trimmed.slice(SAVE_CODE_PREFIX.length).replace(/\s+/g, '');
      jsonText = decodeBase64Utf8(payload);
    } else if (!trimmed.startsWith('{')) {
      return { ok: false, error: '形式が正しくありません（OI1: で始まるコード、またはJSONファイルが必要です）。' };
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'セーブデータの構造が不正です。' };
    }
    if (typeof parsed.wave !== 'number' || typeof parsed.credits !== 'number' || !parsed.upgrades || typeof parsed.upgrades !== 'object') {
      return { ok: false, error: 'ORBITAL INVADERS のセーブデータではないか、破損しています。' };
    }
    const savedAt = typeof parsed.lastSaved === 'number' && Number.isFinite(parsed.lastSaved) ? parsed.lastSaved : null;
    const normalized = normalizeGameState(parsed);
    return { ok: true, state: normalized, savedAt };
  } catch {
    return { ok: false, error: 'コードの読み取りに失敗しました。途中切れや文字欠けがないか確認してください。' };
  }
}

export function applyImportedGameState(state: GameState): void {
  const toSave: GameState = {
    ...state,
    lastSaved: Date.now()
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
}
