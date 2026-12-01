import {
  ENEMY_META,
  FORMATION_META,
  getBossTierForWave,
  getEnemyHpScale,
  getEnemyRewardScale,
  getLocalWave,
  getMiniBossTypeForWave,
  getSectorFromWave,
  getSectorTheme
} from './config';
import type { AnomalyKind, Enemy, EnemyType, FormationId } from './types';

export interface WaveSpawnResult {
  formationId: FormationId;
  formationName: string;
  enemies: Enemy[];
  bannerText: string;
  shouldSpawnUfo: boolean;
  anomalyKind?: AnomalyKind;
}

function makeEnemy(
  type: EnemyType,
  x: number,
  y: number,
  scale: number,
  globalWave: number,
  opts?: {
    hpMult?: number;
    rewardMult?: number;
    fireTimer?: number;
    isSplitChild?: boolean;
    isBonus?: boolean;
    vx?: number;
  }
): Enemy {
  const meta = ENEMY_META[type];
  const hpScale = getEnemyHpScale(globalWave);
  const rewardScale = getEnemyRewardScale(globalWave);
  const hp = Math.max(1, Math.round(meta.baseHp * hpScale * (opts?.hpMult ?? 1)));
  const reward = Math.max(1, Math.round(meta.baseReward * rewardScale * (opts?.rewardMult ?? 1)));

  let w = 28 * scale;
  let h = 24 * scale;
  if (opts?.isSplitChild) {
    w = 20 * scale;
    h = 18 * scale;
  } else if (type === 'ufo') {
    w = 42 * scale;
    h = 20 * scale;
  } else if (type === 'aegis') {
    w = 31 * scale;
    h = 26 * scale;
  } else if (type === 'sniper') {
    w = 27 * scale;
    h = 27 * scale;
  } else if (type === 'interceptor') {
    w = 29 * scale;
    h = 25 * scale;
  } else if (type === 'hacker') {
    w = 29 * scale;
    h = 26 * scale;
  } else if (meta.bossTier === 'mini') {
    w = 88 * scale;
    h = 54 * scale;
  } else if (meta.bossTier === 'mid') {
    w = 114 * scale;
    h = 68 * scale;
  } else if (meta.bossTier === 'grand') {
    w = 152 * scale;
    h = 82 * scale;
  }

  let color = meta.color;
  let coreColor = meta.coreColor;
  const sector = getSectorFromWave(globalWave);
  if (meta.bossTier === 'grand' && sector >= 2) {
    const theme = getSectorTheme(sector);
    color = theme.accent;
    coreColor = '#f8fafc';
  }

  return {
    type,
    x,
    y,
    w,
    h,
    hp,
    maxHp: hp,
    reward,
    color,
    coreColor,
    hitFlash: 0,
    fireTimer: opts?.fireTimer ?? 2.2 + Math.random() * 5.2,
    bossTier: meta.bossTier,
    isSplitChild: opts?.isSplitChild,
    isBonus: opts?.isBonus,
    vx: opts?.vx,
    attackStep: 0,
    phase: meta.isBoss ? 1 : undefined,
    summonTimer: type === 'miniBossCarrier' ? 4.8 : type === 'grandBoss' ? 6.0 : undefined,
    summonsDone: 0,
    wingAngle: 0,
    shieldTimer: 0,
    shieldCooldown: type === 'midBoss' ? 7.5 : undefined,
    dashCooldown: type === 'miniBossAssault' ? 4.2 : undefined,
    dashVx: 0,
    gravityCooldown: type === 'grandBoss' ? 8.0 : undefined,
    interceptCooldown: type === 'interceptor' ? 0.35 + Math.random() * 0.25 : undefined,
    hackCooldown: type === 'hacker' ? 3.2 + Math.random() * 2.2 : undefined
  };
}

export function pickNormalFormation(globalWave: number, lastFormation: FormationId | null): FormationId {
  if (globalWave === 1) return 'grid';
  const candidates: FormationId[] = ['grid'];
  if (globalWave >= 2) candidates.push('vspear');
  if (globalWave >= 3) candidates.push('pincer', 'swarm');
  if (globalWave >= 4) candidates.push('phalanx');

  const pool = candidates.length > 1 ? candidates.filter((f) => f !== lastFormation) : candidates;
  // Mild deterministic variety with random spice so waves feel lively
  return pool[Math.floor(Math.random() * pool.length)];
}

export function createSupplyUfo(globalWave: number, width: number, height: number, scale: number): Enemy {
  const fromLeft = Math.random() < 0.5;
  const y = Math.max(44, height * 0.095);
  const speed = (width / (11.5 + Math.random() * 2.5)) * (fromLeft ? 1 : -1);
  return makeEnemy('ufo', fromLeft ? -26 * scale : width + 26 * scale, y, scale, globalWave, {
    fireTimer: 999,
    isBonus: true,
    vx: speed
  });
}

export function createGoldenUfoConvoy(globalWave: number, width: number, height: number, scale: number): Enemy[] {
  const fromLeft = Math.random() < 0.5;
  const baseY = Math.max(46, height * 0.105);
  const speed = (width / (14.8 + Math.random() * 1.2)) * (fromLeft ? 1 : -1);
  const gap = 82 * scale;
  return [0, 1, 2].map((idx) => {
    const startX = fromLeft ? -28 * scale - idx * gap : width + 28 * scale + idx * gap;
    const e = makeEnemy('ufo', startX, baseY + (idx % 2) * 12 * scale, scale, globalWave, {
      hpMult: 0.72,
      rewardMult: 44 / 65,
      fireTimer: 999,
      isBonus: true,
      vx: speed
    });
    e.color = '#facc15';
    e.coreColor = '#fef08a';
    return e;
  });
}

export function createSplitChildren(parent: Enemy, globalWave: number, scale: number): Enemy[] {
  const offset = 18 * scale;
  return [-1, 1].map((dir) =>
    makeEnemy('splitter', parent.x + dir * offset, parent.y + 8 * scale, scale, globalWave, {
      hpMult: 0.34,
      rewardMult: 0.35,
      fireTimer: 1.15 + Math.random() * 1.1,
      isSplitChild: true
    })
  );
}

export function createCarrierMinions(boss: Enemy, globalWave: number, scale: number, width: number): Enemy[] {
  const offsets = [-34 * scale, 34 * scale];
  return offsets.map((dx) => {
    const x = Math.max(30, Math.min(width - 30, boss.x + dx));
    const y = boss.y + boss.h * 0.52 + 12 * scale;
    return makeEnemy('scout', x, y, scale, globalWave, {
      hpMult: 0.85,
      rewardMult: 0.75,
      fireTimer: 2.0 + Math.random() * 1.8,
      isSplitChild: true
    });
  });
}

export function buildWaveSpawn(
  globalWave: number,
  width: number,
  height: number,
  scale: number,
  lastFormation: FormationId | null
): WaveSpawnResult {
  const sector = getSectorFromWave(globalWave);
  const localWave = getLocalWave(globalWave);
  const bossTier = getBossTierForWave(globalWave);

  if (bossTier === 'grand') {
    const enemies: Enemy[] = [];
    const boss = makeEnemy('grandBoss', width / 2, Math.max(96, height * 0.19), scale, globalWave, {
      fireTimer: 1.5
    });
    enemies.push(boss);

    const escortTypes: EnemyType[] = ['sniper', 'hacker', 'aegis', 'aegis', 'interceptor', 'sniper'];
    const span = Math.min(width - 110, 560 * scale);
    const startX = (width - span) / 2;
    const escortY = Math.max(176, height * 0.34);
    escortTypes.forEach((et, idx) => {
      const arcOffset = Math.abs(idx - (escortTypes.length - 1) / 2) * 10 * scale;
      enemies.push(
        makeEnemy(et, startX + (span / (escortTypes.length - 1)) * idx, escortY + arcOffset, scale, globalWave, {
          hpMult: 1.25,
          rewardMult: 1.35,
          fireTimer: 2.4 + Math.random() * 2.8
        })
      );
    });

    const mk = sector >= 2 ? ` MK-${sector}` : '';
    return {
      formationId: 'grandBoss',
      formationName: FORMATION_META.grandBoss.name,
      enemies,
      bannerText: `SECTOR ${sector} GRAND BOSS — ${ENEMY_META.grandBoss.name}${mk}`,
      shouldSpawnUfo: false
    };
  }

  if (bossTier === 'mid') {
    const enemies: Enemy[] = [];
    const boss = makeEnemy('midBoss', width / 2, Math.max(92, height * 0.19), scale, globalWave, {
      fireTimer: 1.55
    });
    enemies.push(boss);

    const escortTypes: EnemyType[] = ['aegis', 'interceptor', 'sniper', 'aegis'];
    const span = Math.min(width - 130, 480 * scale);
    const startX = (width - span) / 2;
    const escortY = Math.max(168, height * 0.33);
    escortTypes.forEach((et, idx) => {
      enemies.push(
        makeEnemy(et, startX + (span / (escortTypes.length - 1)) * idx, escortY, scale, globalWave, {
          hpMult: 1.2,
          rewardMult: 1.3,
          fireTimer: 2.2 + Math.random() * 2.8
        })
      );
    });

    return {
      formationId: 'midBoss',
      formationName: FORMATION_META.midBoss.name,
      enemies,
      bannerText: `MID-BOSS W${localWave} — ${ENEMY_META.midBoss.name}`,
      shouldSpawnUfo: false
    };
  }

  if (bossTier === 'mini') {
    const miniType = getMiniBossTypeForWave(globalWave);
    const enemies: Enemy[] = [];
    const boss = makeEnemy(miniType, width / 2, Math.max(90, height * 0.19), scale, globalWave, {
      fireTimer: 1.45
    });
    enemies.push(boss);

    let escortTypes: EnemyType[];
    if (miniType === 'miniBossAssault') {
      escortTypes = ['aegis', 'commander', 'commander', 'aegis'];
    } else if (miniType === 'miniBossCarrier') {
      escortTypes = ['splitter', 'commander', 'commander', 'splitter'];
    } else {
      escortTypes = ['aegis', 'sniper', 'sniper', 'aegis'];
    }
    // Respect early unlock feel only for Sector 1 Wave 10+ (all unlocked by W7)
    const span = Math.min(width - 140, 460 * scale);
    const startX = (width - span) / 2;
    const escortY = Math.max(162, height * 0.33);
    escortTypes.forEach((et, idx) => {
      enemies.push(
        makeEnemy(et, startX + (span / (escortTypes.length - 1)) * idx, escortY, scale, globalWave, {
          hpMult: 1.05,
          rewardMult: 1.2,
          fireTimer: 2.0 + Math.random() * 3.0
        })
      );
    });

    return {
      formationId: 'miniBoss',
      formationName: FORMATION_META.miniBoss.name,
      enemies,
      bannerText: `SUB-BOSS W${localWave} — ${ENEMY_META[miniType].name}`,
      shouldSpawnUfo: false
    };
  }

  // Normal waves with 5 formations
  const formationId = pickNormalFormation(globalWave, lastFormation);
  const enemies: Enemy[] = [];
  const startY = Math.max(62, height * 0.125);
  const usableW = Math.max(240, width - 130);
  const tierDepth = Math.min(3, Math.floor((globalWave - 1) / 4));

  if (formationId === 'vspear') {
    const cols = Math.min(7, 5 + Math.floor(tierDepth * 0.8)); // odd-ish symmetric spear
    const oddCols = cols % 2 === 0 ? cols + 1 : cols;
    const rows = Math.min(4, 3 + (globalWave >= 7 ? 1 : 0));
    const spacingX = Math.min(76 * scale, usableW / Math.max(1, oddCols - 1));
    const spacingY = Math.min(44 * scale, (height * 0.28) / Math.max(1, rows));
    const startX = (width - spacingX * (oddCols - 1)) / 2;
    const mid = (oddCols - 1) / 2;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < oddCols; c++) {
        const distFromCenter = Math.abs(c - mid);
        if (r === rows - 1 && distFromCenter > 1) continue; // sharp spear tip
        let type: EnemyType = 'scout';
        if (r === 0) {
          if (globalWave >= 9 && distFromCenter === 0) type = 'hacker';
          else type = globalWave >= 7 && distFromCenter >= mid - 0.5 ? 'sniper' : 'commander';
        } else if (r === rows - 1 && distFromCenter === 0 && globalWave >= 4) {
          type = 'aegis';
        } else if (r === 1) {
          if (globalWave >= 8 && distFromCenter === 2) type = 'interceptor';
          else type = globalWave >= 6 && distFromCenter === 1 ? 'splitter' : 'striker';
        }
        const yOffset = (mid - distFromCenter) * 18 * scale;
        enemies.push(
          makeEnemy(type, startX + c * spacingX, startY + r * spacingY + yOffset, scale, globalWave, {
            hpMult: 0.92
          })
        );
      }
    }
  } else if (formationId === 'pincer') {
    const sideCols = Math.min(4, 3 + (globalWave >= 8 ? 1 : 0));
    const rows = Math.min(4, 3 + (globalWave >= 6 ? 1 : 0));
    const wingSpan = Math.min(usableW * 0.36, (sideCols - 1) * 58 * scale);
    const spacingX = sideCols > 1 ? wingSpan / (sideCols - 1) : 0;
    const spacingY = Math.min(48 * scale, (height * 0.32) / Math.max(1, rows));
    const leftStart = Math.max(66, width * 0.11);
    const rightStart = width - leftStart - wingSpan;

    for (const side of [0, 1]) {
      const baseX = side === 0 ? leftStart : rightStart;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < sideCols; c++) {
          let type: EnemyType = 'scout';
          if (r === 0) {
            const isOuter = (side === 0 && c === 0) || (side === 1 && c === sideCols - 1);
            const isInner = (side === 0 && c === sideCols - 1) || (side === 1 && c === 0);
            if (globalWave >= 9 && isInner) type = 'hacker';
            else type = globalWave >= 7 && isOuter ? 'sniper' : 'commander';
          } else if (r === 1) {
            if (globalWave >= 8 && c === 0) type = 'interceptor';
            else type = globalWave >= 6 && c === 1 ? 'splitter' : 'striker';
          } else if (r === rows - 1 && globalWave >= 4 && ((side === 0 && c === sideCols - 1) || (side === 1 && c === 0))) {
            type = 'aegis';
          }
          enemies.push(makeEnemy(type, baseX + c * spacingX, startY + r * spacingY, scale, globalWave));
        }
      }
    }
  } else if (formationId === 'swarm') {
    const cols = Math.min(11, 7 + Math.floor(globalWave / 3));
    const rows = Math.min(5, 3 + (globalWave >= 6 ? 1 : 0) + (globalWave >= 18 ? 1 : 0));
    const spacingX = Math.min(54 * scale, usableW / Math.max(1, cols - 1));
    const spacingY = Math.min(36 * scale, (height * 0.33) / Math.max(1, rows));
    const startX = (width - spacingX * (cols - 1)) / 2;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let type: EnemyType = 'scout';
        if (r === 0 && globalWave >= 6 && c % 3 === 1) {
          type = 'splitter';
        } else if (r === 1 && c % 2 === 0) {
          type = 'striker';
        }
        const stagger = (r % 2) * (spacingX * 0.22);
        enemies.push(
          makeEnemy(type, Math.min(width - 42, startX + c * spacingX + stagger), startY + r * spacingY, scale, globalWave, {
            hpMult: 0.72,
            rewardMult: 0.76,
            fireTimer: 2.5 + Math.random() * 5.2
          })
        );
      }
    }
  } else if (formationId === 'phalanx') {
    const cols = Math.min(6, 4 + Math.floor(globalWave / 6));
    const spacingX = Math.min(86 * scale, usableW / Math.max(1, cols - 1));
    const spacingY = Math.min(52 * scale, height * 0.11);
    const startX = (width - spacingX * (cols - 1)) / 2;

    // Back row: Commander, Sniper & Hijacker (W9+)
    for (let c = 0; c < cols; c++) {
      const type: EnemyType =
        globalWave >= 7 && (c === 0 || c === cols - 1)
          ? 'sniper'
          : globalWave >= 9 && c === Math.floor(cols / 2)
            ? 'hacker'
            : 'commander';
      enemies.push(makeEnemy(type, startX + c * spacingX, startY, scale, globalWave, { hpMult: 0.96 }));
    }
    // Mid row: Striker, Splitter & CIWS Interceptor (W8+)
    for (let c = 0; c < cols; c++) {
      const type: EnemyType =
        globalWave >= 8 && (c === 0 || c === cols - 1)
          ? 'interceptor'
          : globalWave >= 6 && c % 2 === 1
            ? 'splitter'
            : 'striker';
      enemies.push(makeEnemy(type, startX + c * spacingX, startY + spacingY, scale, globalWave, { hpMult: 0.96 }));
    }
    // Front wall: Reinforced Aegis Guards (HP x1.25)!
    for (let c = 0; c < cols; c++) {
      enemies.push(
        makeEnemy('aegis', startX + c * spacingX, startY + spacingY * 2, scale, globalWave, {
          hpMult: 1.25,
          fireTimer: 5.0 + Math.random() * 4.2
        })
      );
    }
  } else {
    // Standard Grid
    const cols = Math.min(8, 5 + Math.floor(globalWave / 3));
    const rows = Math.min(4, 3 + Math.floor(globalWave / 6));
    const spacingX = Math.min(80 * scale, usableW / Math.max(1, cols - 1));
    const spacingY = Math.min(50 * scale, (height * 0.34) / Math.max(1, rows));
    const startX = (width - spacingX * (cols - 1)) / 2;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let type: EnemyType;
        if (r === 0) {
          if (globalWave >= 7 && (c === 0 || c === cols - 1)) type = 'sniper';
          else if (globalWave >= 9 && c === Math.floor(cols / 2)) type = 'hacker';
          else type = 'commander';
        } else if (r === 1) {
          if (globalWave >= 8 && (c === 1 || c === cols - 2)) type = 'interceptor';
          else type = globalWave >= 6 && c === Math.floor(cols / 2) ? 'splitter' : 'striker';
        } else if (r === rows - 1 && globalWave >= 4 && (c === 1 || c === cols - 2)) {
          type = 'aegis';
        } else {
          type = 'scout';
        }
        enemies.push(makeEnemy(type, startX + c * spacingX, startY + r * spacingY, scale, globalWave));
      }
    }
  }

  // Rare Glitch Anomaly mutation on normal waves (W5+, 12% chance per wave, max 1; exclude Aegis so no sub-boss-tier HP spike)
  let anomalyKind: AnomalyKind | undefined;
  if (globalWave >= 5 && enemies.length > 0 && Math.random() < 0.12) {
    const kinds: readonly AnomalyKind[] = ['warp', 'giant', 'clone'];
    anomalyKind = kinds[Math.floor(Math.random() * kinds.length)];
    const nonAegis = enemies.filter((e) => e.type !== 'aegis');
    const pool = nonAegis.length > 0 ? nonAegis : enemies;
    const target = pool[Math.floor(Math.random() * pool.length)];
    target.anomalyKind = anomalyKind;
    target.anomalyCloned = false;
    if (anomalyKind === 'giant') {
      target.w *= 1.95;
      target.h *= 1.95;
      target.hp = Math.round(target.hp * 5.2);
      target.maxHp = target.hp;
      target.reward = Math.round(target.reward * 10);
      target.anomalyTimer = 2.6;
    } else if (anomalyKind === 'warp') {
      target.w *= 1.32;
      target.h *= 1.32;
      target.hp = Math.round(target.hp * 4.8);
      target.maxHp = target.hp;
      target.reward = Math.round(target.reward * 9);
      target.anomalyTimer = 2.8;
    } else {
      // clone bug type
      target.w *= 1.35;
      target.h *= 1.35;
      target.hp = Math.round(target.hp * 4.2);
      target.maxHp = target.hp;
      target.reward = Math.round(target.reward * 8);
      target.anomalyTimer = 3.0;
    }
  }

  const fMeta = FORMATION_META[formationId];
  const anomalyTag =
    anomalyKind === 'giant'
      ? ' ⚠ 巨大暴走体検出!'
      : anomalyKind === 'warp'
        ? ' ⚠ ワープ異常体検出!'
        : anomalyKind === 'clone'
          ? ' ⚠ 分裂バグ体検出!'
          : '';
  return {
    formationId,
    formationName: `${fMeta.name} (${fMeta.trait})`,
    enemies,
    bannerText: `S${sector} W${localWave} — ${fMeta.name} [${fMeta.trait}]${anomalyTag}`,
    shouldSpawnUfo: globalWave >= 3 && Math.random() < 0.3,
    anomalyKind
  };
}
