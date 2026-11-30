import { DRONE_TIER_CAP, SHIELD_TIER_CAP } from './config';
import type { CodexData, GameState } from './types';

const STORAGE_KEY = 'orbital_invaders_project_v1';

export function createDefaultCodex(): CodexData {
  return {
    kills: { scout: 0, striker: 0, commander: 0, boss: 0 },
    materialsFound: { alloy: 0, quantum: 0, plasma: 0 },
    maxDroneTier: 0,
    maxShieldTier: 1
  };
}

export function createDefaultState(): GameState {
  return {
    codex: createDefaultCodex(),
    credits: 0,
    wave: 1,
    highestWave: 1,
    darkMatter: 0,
    sfx: false,
    materials: {
      alloy: 0,
      quantum: 0,
      plasma: 0
    },
    droneTiers: [0],
    shieldTiers: [1],
    upgrades: {
      damage: 1,
      fireRate: 1,
      multishot: 0,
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
  const arr = Array.isArray(tiers) && tiers.length > 0 ? tiers.map((n) => Math.max(0, Math.floor(n))) : [fallbackT1];
  while (arr.length > 1 && arr[arr.length - 1] === 0) {
    arr.pop();
  }
  const sum = arr.reduce((a, b) => a + b, 0);
  if (sum < minTotal) {
    arr[0] = (arr[0] ?? 0) + (minTotal - sum);
  }
  return arr;
}

function highestOwnedTier(tiers: number[]): number {
  for (let i = tiers.length - 1; i >= 0; i--) {
    if ((tiers[i] ?? 0) > 0) return i + 1;
  }
  return 0;
}

export function loadGameState(): GameState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const base = createDefaultState();
    const upgrades = { ...base.upgrades, ...(parsed.upgrades ?? {}) };

    const droneTiers = normalizeTiers(parsed.droneTiers, Math.min(DRONE_TIER_CAP, upgrades.drones), 0);
    const shieldTiers = normalizeTiers(parsed.shieldTiers, Math.min(SHIELD_TIER_CAP, Math.max(1, upgrades.shieldLayers)), 1);

    upgrades.drones = droneTiers[0] ?? 0;
    upgrades.shieldLayers = shieldTiers[0] ?? 0;

    const parsedCodex = parsed.codex;
    const codex: CodexData = {
      kills: { ...base.codex.kills, ...(parsedCodex?.kills ?? {}) },
      materialsFound: { ...base.codex.materialsFound, ...(parsedCodex?.materialsFound ?? {}) },
      maxDroneTier: Math.max(parsedCodex?.maxDroneTier ?? 0, highestOwnedTier(droneTiers)),
      maxShieldTier: Math.max(parsedCodex?.maxShieldTier ?? 1, highestOwnedTier(shieldTiers))
    };

    return {
      ...base,
      ...parsed,
      codex,
      materials: {
        ...base.materials,
        ...(parsed.materials ?? {})
      },
      droneTiers,
      shieldTiers,
      upgrades
    };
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
