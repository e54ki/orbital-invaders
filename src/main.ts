import './style.css';
import {
  MATERIAL_IDS,
  MATERIAL_META,
  UPGRADE_CATEGORIES,
  UPGRADE_DEFS,
  calculateBulkUpgrade,
  formatNumber,
  formatTierSummary,
  getDroneTierMultiplier,
  getShieldTierMultiplier,
  getTierStyle
} from './config';
import { OrbitalInvadersGame } from './game';
import { DRONE_BIT_SPRITE, ENEMY_SPRITES, type SpriteGrid } from './sprites';
import type { BuyMode, EnemyType, GameState, HudSnapshot, MaterialId, MergeOption, OfflineRewardReport, UpgradeCategory, UpgradeId } from './types';

type CategoryFilter = UpgradeCategory | 'all';

function mustGetEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

const canvas = mustGetEl<HTMLCanvasElement>('game-canvas');
const canvasWrap = mustGetEl<HTMLElement>('canvas-wrap');
const waveBannerEl = mustGetEl<HTMLElement>('wave-banner');
const uiWave = mustGetEl<HTMLElement>('ui-wave');
const uiCredits = mustGetEl<HTMLElement>('ui-credits');
const uiDps = mustGetEl<HTMLElement>('ui-dps');
const uiDmWrap = mustGetEl<HTMLElement>('ui-dm-wrap');
const uiDm = mustGetEl<HTMLElement>('ui-dm');
const uiDmMult = mustGetEl<HTMLElement>('ui-dm-mult');
const uiMatAlloy = mustGetEl<HTMLElement>('ui-mat-alloy');
const uiMatQuantum = mustGetEl<HTMLElement>('ui-mat-quantum');
const uiMatPlasma = mustGetEl<HTMLElement>('ui-mat-plasma');
const stBase = mustGetEl<HTMLElement>('st-base');
const stDrone = mustGetEl<HTMLElement>('st-drone');
const stEnemy = mustGetEl<HTMLElement>('st-enemy');
const stEBullet = mustGetEl<HTMLElement>('st-ebullet');
const uiShieldText = mustGetEl<HTMLElement>('ui-shield-text');
const uiShieldBar = mustGetEl<HTMLElement>('ui-shield-bar');
const uiWaveCount = mustGetEl<HTMLElement>('ui-wave-count');
const uiWaveBar = mustGetEl<HTMLElement>('ui-wave-bar');
const uiPrestigeDesc = mustGetEl<HTMLElement>('ui-prestige-desc');
const btnBeam = mustGetEl<HTMLButtonElement>('btn-beam');
const btnPrestige = mustGetEl<HTMLButtonElement>('btn-prestige');
const btnStatsModal = mustGetEl<HTMLButtonElement>('btn-stats-modal');
const btnCloseStats = mustGetEl<HTMLButtonElement>('btn-close-stats');
const btnCodex = mustGetEl<HTMLButtonElement>('btn-codex');
const btnCloseCodex = mustGetEl<HTMLButtonElement>('btn-close-codex');
const btnSfx = mustGetEl<HTMLButtonElement>('btn-sfx');
const btnReset = mustGetEl<HTMLButtonElement>('btn-reset');
const categoryTabsEl = mustGetEl<HTMLElement>('category-tabs');
const buyModeGroupEl = mustGetEl<HTMLElement>('buy-mode-group');
const upgradeListEl = mustGetEl<HTMLElement>('upgrade-list');
const statsModalEl = mustGetEl<HTMLElement>('stats-modal');
const statsModalBodyEl = mustGetEl<HTMLElement>('stats-modal-body');
const codexModalEl = mustGetEl<HTMLElement>('codex-modal');
const codexModalBodyEl = mustGetEl<HTMLElement>('codex-modal-body');
const offlineModalEl = mustGetEl<HTMLElement>('offline-modal');
const offlineSubEl = mustGetEl<HTMLElement>('offline-sub');
const offlineBodyEl = mustGetEl<HTMLElement>('offline-body');
const btnCloseOffline = mustGetEl<HTMLButtonElement>('btn-close-offline');

let activeCategory: CategoryFilter = 'all';
let buyMode: BuyMode = 1;
let isStatsOpen = false;
let isCodexOpen = false;
let latestHud: HudSnapshot | null = null;
let latestState: GameState | null = null;
let lastCodexSignature = '';

const categorySections = {} as Record<UpgradeCategory, HTMLElement>;
const mergeContainers = {} as Partial<Record<UpgradeCategory, HTMLElement>>;
const upgradeButtons = {} as Record<UpgradeId, HTMLButtonElement>;

for (const cat of UPGRADE_CATEGORIES) {
  const section = document.createElement('div');
  section.className = 'upg-group';
  section.dataset.group = cat.id;

  const heading = document.createElement('div');
  heading.className = 'upg-group-title';
  heading.textContent = cat.label;
  section.appendChild(heading);

  const itemsWrap = document.createElement('div');
  itemsWrap.className = 'upg-group-items';
  section.appendChild(itemsWrap);

  for (const def of UPGRADE_DEFS.filter((u) => u.category === cat.id)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'upg-btn';
    btn.innerHTML = `
      <div class="upg-main">
        <div class="upg-name">${def.name}<span data-lv class="upg-lv"></span></div>
        <div data-desc class="upg-desc"></div>
        <div data-mats class="upg-mats hidden"></div>
      </div>
      <div class="upg-cost-wrap">
        <div data-cost class="upg-cost"></div>
        <div data-buy-count class="upg-cost-count hidden"></div>
      </div>
    `;
    itemsWrap.appendChild(btn);
    upgradeButtons[def.id] = btn;
  }

  if (cat.id === 'drone' || cat.id === 'defense') {
    const mergeWrap = document.createElement('div');
    mergeWrap.className = 'merge-wrap';
    itemsWrap.appendChild(mergeWrap);
    mergeContainers[cat.id] = mergeWrap;
  }

  upgradeListEl.appendChild(section);
  categorySections[cat.id] = section;
}

const tabButtons = Array.from(categoryTabsEl.querySelectorAll<HTMLButtonElement>('.cat-tab'));

function applyCategoryFilter(): void {
  for (const btn of tabButtons) {
    btn.classList.toggle('is-active', btn.dataset.cat === activeCategory);
  }
  for (const cat of UPGRADE_CATEGORIES) {
    const section = categorySections[cat.id];
    const visible = activeCategory === 'all' || activeCategory === cat.id;
    section.classList.toggle('hidden', !visible);
  }
}

for (const btn of tabButtons) {
  btn.addEventListener('click', () => {
    const cat = btn.dataset.cat as CategoryFilter;
    if (!cat) return;
    activeCategory = cat;
    applyCategoryFilter();
  });
}

const buyModeButtons = Array.from(buyModeGroupEl.querySelectorAll<HTMLButtonElement>('.buy-mode-btn'));

function applyBuyMode(next: BuyMode): void {
  buyMode = next;
  for (const btn of buyModeButtons) {
    btn.classList.toggle('is-active', btn.dataset.buy === String(next));
  }
  if (latestHud && latestState) {
    renderHud(latestHud, latestState);
  }
}

for (const btn of buyModeButtons) {
  btn.addEventListener('click', () => {
    const raw = btn.dataset.buy;
    if (raw === 'max') applyBuyMode('max');
    else if (raw === '10') applyBuyMode(10);
    else if (raw === '100') applyBuyMode(100);
    else applyBuyMode(1);
  });
}

function renderStatsModal(hud: HudSnapshot): void {
  const st = hud.status;
  const hitsNormal = Math.max(1, Math.ceil(st.enemyBulletHpNormal / Math.max(1, st.droneInterceptDmgT1)));
  const hitsBoss = Math.max(1, Math.ceil(st.enemyBulletHpBoss / Math.max(1, st.droneInterceptDmgT1)));

  statsModalBodyEl.innerHTML = `
    <div class="data-card">
      <div class="data-card-title">基地</div>
      <div class="data-row"><span>1発威力</span><strong>${formatNumber(st.baseDamage)}</strong></div>
      <div class="data-row"><span>連射速度 / 同時発射</span><strong>${st.baseFireRate.toFixed(1)} 発/秒 × ${st.baseShots} 連射</strong></div>
      <div class="data-row"><span>推定 DPS</span><strong>${formatNumber(hud.dps)}</strong></div>
      <div class="data-row"><span>獲得CR倍率 / DM倍率</span><strong>x${st.creditMultiplier.toFixed(2)} / x${hud.dmMultiplier.toFixed(2)}</strong></div>
    </div>

    <div class="data-card">
      <div class="data-card-title">迎撃ドローン（浮遊ビット型・基本迎撃）</div>
      <div class="data-row"><span>稼働機数 / Tier構成</span><strong>${st.dronesAlive}/${st.dronesTotal}機 (${formatTierSummary(st.droneTiers, '機')})</strong></div>
      <div class="data-row"><span>T1対弾防空出力 / 連射</span><strong>${formatNumber(st.droneInterceptDmgT1)} / 0.36秒間隔</strong></div>
      <div class="data-row"><span>T1耐久HP / 復帰時間</span><strong>HP ${formatNumber(st.droneMaxHpT1)} / ${st.droneRespawnSec}秒</strong></div>
      <div class="data-row"><span>上位統合ボーナス</span><strong>6機統合で 性能・HP ×7.2倍</strong></div>
    </div>

    <div class="data-card">
      <div class="data-card-title">防衛ライン</div>
      <div class="data-row"><span>残存枚数 / Tier構成</span><strong>${hud.activeLayers}/${hud.totalLayers}枚 (${formatTierSummary(st.shieldTiers, '枚')})</strong></div>
      <div class="data-row"><span>最前線層 (T${hud.frontLayerTier}) HP</span><strong>${formatNumber(Math.ceil(hud.shieldHp))} / ${formatNumber(hud.shieldMaxHp)}</strong></div>
      <div class="data-row"><span>最前線 自動回復速度</span><strong>+${st.shieldRegenPerSec.toFixed(1)} HP/秒</strong></div>
      <div class="data-row"><span>上位統合ボーナス</span><strong>5枚統合で 耐久・回復 ×6.2倍</strong></div>
    </div>

    <div class="data-card">
      <div class="data-card-title">敵艦隊（Wave ${hud.wave}）</div>
      <div class="data-row"><span>スカウト（前衛）</span><strong>HP ${formatNumber(st.enemyHp.scout)} / +${formatNumber(st.enemyReward.scout)} CR</strong></div>
      <div class="data-row"><span>ストライカー（中衛）</span><strong>HP ${formatNumber(st.enemyHp.striker)} / +${formatNumber(st.enemyReward.striker)} CR</strong></div>
      <div class="data-row"><span>コマンダー（後衛）</span><strong>HP ${formatNumber(st.enemyHp.commander)} / +${formatNumber(st.enemyReward.commander)} CR</strong></div>
      <div class="data-row"><span>ボス（5Wave毎・3種確定）</span><strong>HP ${formatNumber(st.enemyHp.boss)} / +${formatNumber(st.enemyReward.boss)} CR</strong></div>
    </div>

    <div class="data-card data-card-wide">
      <div class="data-card-title">敵弾（Wave ${hud.wave}）</div>
      <div class="data-row"><span>通常弾（耐久 / 威力 / T1撃墜目安）</span><strong>HP ${formatNumber(st.enemyBulletHpNormal)} / 威力 ${formatNumber(st.enemyBulletDmgNormal)} / T1約 ${hitsNormal} 発</strong></div>
      <div class="data-row"><span>ボス弾（耐久 / 威力 / T1撃墜目安）</span><strong>HP ${formatNumber(st.enemyBulletHpBoss)} / 威力 ${formatNumber(st.enemyBulletDmgBoss)} / T1約 ${hitsBoss} 発</strong></div>
    </div>
  `;
}

function renderSpriteSvg(grid: SpriteGrid, primaryColor: string, secondaryColor?: string, locked = false): string {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 1;
  const rects: string[] = [];
  for (let r = 0; r < rows; r++) {
    const line = grid[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      if (ch === '0') continue;
      const fill = locked ? '#334155' : ch === '2' && secondaryColor ? secondaryColor : primaryColor;
      rects.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="${fill}" />`);
    }
  }
  return `<svg class="codex-svg" viewBox="0 0 ${cols} ${rows}" shape-rendering="crispEdges" aria-hidden="true">${rects.join('')}</svg>`;
}

const CODEX_ENEMIES: readonly {
  type: EnemyType;
  name: string;
  role: string;
  color: string;
  drops: string;
  note: string;
}[] = [
  {
    type: 'scout',
    name: 'スカウト',
    role: '前衛・偵察機',
    color: '#34d399',
    drops: '装甲片',
    note: '編隊の最前列に展開する軽量機。数は多いが撃破しやすい。'
  },
  {
    type: 'striker',
    name: 'ストライカー',
    role: '中衛・攻撃機',
    color: '#fbbf24',
    drops: '装甲片 / 量子コア',
    note: '中列から安定した火力を投射する主力アタッカー。'
  },
  {
    type: 'commander',
    name: 'コマンダー',
    role: '後衛・指揮官機',
    color: '#f472b6',
    drops: '装甲片 / 量子コア / プラズマ',
    note: '高耐久の上位機。プラズマ結晶を稀にドロップする。'
  },
  {
    type: 'boss',
    name: 'ドレッドノート',
    role: '5Wave毎・大型ボス',
    color: '#fb7185',
    drops: '全3種素材（確定ドロップ）',
    note: '高耐久かつ強力なボス弾を放つ指揮母艦。撃破で希少素材を大量獲得。'
  }
];

const CODEX_MATERIAL_NOTES: Record<MaterialId, { source: string; usage: string }> = {
  alloy: { source: 'すべての敵機・ボス', usage: '防衛ライン増設・各上位統合' },
  quantum: { source: 'ストライカー・コマンダー・ボス', usage: '防衛ライン増設・各上位統合' },
  plasma: { source: 'コマンダー（レア）・ボス（確定）', usage: '防衛ライン増設・高Tier統合' }
};

function renderCodexModal(hud: HudSnapshot, state: GameState): void {
  const codex = state.codex;
  const sig = JSON.stringify({
    k: codex.kills,
    m: codex.materialsFound,
    d: codex.maxDroneTier,
    s: codex.maxShieldTier,
    w: hud.wave,
    hw: hud.highestWave
  });
  if (sig === lastCodexSignature) return;
  lastCodexSignature = sig;

  const totalKills = CODEX_ENEMIES.reduce((sum, e) => sum + (codex.kills[e.type] ?? 0), 0);

  const enemyCards = CODEX_ENEMIES.map((e) => {
    const kills = codex.kills[e.type] ?? 0;
    const unlocked = kills > 0;
    const svg = renderSpriteSvg(ENEMY_SPRITES[e.type][0], e.color, undefined, !unlocked);
    return `
      <div class="codex-card ${unlocked ? '' : 'codex-locked'}">
        <div class="codex-icon">${svg}</div>
        <div class="codex-info">
          <div class="codex-head-row">
            <strong>${unlocked ? e.name : '???'}</strong>
            <span class="codex-badge">${unlocked ? `撃破 ${formatNumber(kills)}` : '未遭遇'}</span>
          </div>
          <div class="codex-role">${unlocked ? e.role : '撃破でデータ解放'}</div>
          <div class="codex-note">${unlocked ? e.note : 'この敵機を1体撃破すると詳細が記録されます。'}</div>
          <div class="codex-meta">
            <span>現Wave HP: ${formatNumber(hud.status.enemyHp[e.type])}</span>
            <span>ドロップ: ${unlocked ? e.drops : '???'}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const materialCards = MATERIAL_IDS.map((mid) => {
    const meta = MATERIAL_META[mid];
    const info = CODEX_MATERIAL_NOTES[mid];
    const found = codex.materialsFound[mid] ?? 0;
    const unlocked = found > 0;
    return `
      <div class="codex-card codex-mat-card ${unlocked ? '' : 'codex-locked'}">
        <div class="codex-mat-gem" style="--mat-color:${unlocked ? meta.color : '#475569'}"></div>
        <div class="codex-info">
          <div class="codex-head-row">
            <strong>${unlocked ? meta.name : '未発見の素材'}</strong>
            <span class="codex-badge">累計 ${formatNumber(found)}</span>
          </div>
          <div class="codex-note">入手元: ${unlocked ? info.source : '???'}</div>
          <div class="codex-note">用途: ${info.usage}</div>
        </div>
      </div>
    `;
  }).join('');

  const droneTiersMax = Math.max(5, codex.maxDroneTier);
  const droneTierCards = Array.from({ length: droneTiersMax }, (_, idx) => {
    const tier = idx + 1;
    const unlocked = codex.maxDroneTier >= tier;
    const style = getTierStyle(tier);
    const mult = getDroneTierMultiplier(tier);
    const svg = renderSpriteSvg(DRONE_BIT_SPRITE, style.frame, style.core, !unlocked);
    return `
      <div class="codex-tier-chip ${unlocked ? '' : 'codex-locked'}" style="--tier-color:${unlocked ? style.frame : '#334155'}">
        <div class="codex-tier-icon">${svg}</div>
        <div class="codex-tier-label">T${tier}</div>
        <div class="codex-tier-mult">${unlocked ? `×${formatNumber(mult)}` : '未解放'}</div>
      </div>
    `;
  }).join('');

  const shieldTiersMax = Math.max(5, codex.maxShieldTier);
  const shieldTierCards = Array.from({ length: shieldTiersMax }, (_, idx) => {
    const tier = idx + 1;
    const unlocked = codex.maxShieldTier >= tier;
    const style = getTierStyle(tier);
    const mult = getShieldTierMultiplier(tier);
    return `
      <div class="codex-tier-chip ${unlocked ? '' : 'codex-locked'}" style="--tier-color:${unlocked ? style.frame : '#334155'}">
        <div class="codex-shield-bar" style="background:${unlocked ? style.frame : '#334155'}"></div>
        <div class="codex-tier-label">T${tier}</div>
        <div class="codex-tier-mult">${unlocked ? `×${formatNumber(mult)}` : '未解放'}</div>
      </div>
    `;
  }).join('');

  codexModalBodyEl.innerHTML = `
    <div class="codex-summary">
      <span>最高到達: <strong>Wave ${hud.highestWave}</strong></span>
      <span>累計撃破: <strong>${formatNumber(totalKills)} 機</strong></span>
      <span>ドローン最高Tier: <strong>${codex.maxDroneTier > 0 ? `T${codex.maxDroneTier}` : '未配備'}</strong></span>
      <span>防衛ライン最高Tier: <strong>T${codex.maxShieldTier}</strong></span>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">敵艦隊データ</div>
      <div class="codex-grid">${enemyCards}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">ドロップ素材</div>
      <div class="codex-mat-grid">${materialCards}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">解放済みTier（迎撃ドローン：6機統合で×7.2倍）</div>
      <div class="codex-tier-row">${droneTierCards}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">解放済みTier（防衛ライン：5枚統合で×6.2倍）</div>
      <div class="codex-tier-row">${shieldTierCards}</div>
    </div>
  `;
}

function setStatsOpen(open: boolean): void {
  if (open && isCodexOpen) setCodexOpen(false);
  isStatsOpen = open;
  statsModalEl.classList.toggle('hidden', !open);
  btnStatsModal.classList.toggle('is-active', open);
  if (open && latestHud) {
    renderStatsModal(latestHud);
  }
}

function setCodexOpen(open: boolean): void {
  if (open && isStatsOpen) setStatsOpen(false);
  isCodexOpen = open;
  codexModalEl.classList.toggle('hidden', !open);
  btnCodex.classList.toggle('is-active', open);
  if (open && latestHud && latestState) {
    lastCodexSignature = '';
    renderCodexModal(latestHud, latestState);
  }
}

btnStatsModal.addEventListener('click', () => setStatsOpen(!isStatsOpen));
btnCloseStats.addEventListener('click', () => setStatsOpen(false));
statsModalEl.addEventListener('click', (e) => {
  if (e.target === statsModalEl) setStatsOpen(false);
});

btnCodex.addEventListener('click', () => setCodexOpen(!isCodexOpen));
btnCloseCodex.addEventListener('click', () => setCodexOpen(false));
codexModalEl.addEventListener('click', (e) => {
  if (e.target === codexModalEl) setCodexOpen(false);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (isStatsOpen) setStatsOpen(false);
    if (isCodexOpen) setCodexOpen(false);
  }
});

function renderMergeButtons(
  container: HTMLElement | undefined,
  options: MergeOption[],
  hud: HudSnapshot,
  onMerge: (fromTier: number) => void
): void {
  if (!container) return;

  const activeKeys = new Set(options.map((opt) => `${opt.kind}-${opt.fromTier}`));
  for (const existing of Array.from(container.querySelectorAll<HTMLButtonElement>('[data-merge-key]'))) {
    const key = existing.dataset.mergeKey;
    if (!key || !activeKeys.has(key)) {
      existing.remove();
    }
  }

  for (const opt of options) {
    const key = `${opt.kind}-${opt.fromTier}`;
    const nextStyle = getTierStyle(opt.toTier);
    const unitLabel = opt.kind === 'drone' ? '機' : '枚';
    const title = opt.kind === 'drone' ? 'ドローン上位統合' : '防衛ライン上位統合';
    const bonusText = opt.kind === 'drone' ? '性能・HP ×7.2倍' : '耐久・回復 ×6.2倍';

    let btn = container.querySelector<HTMLButtonElement>(`[data-merge-key="${key}"]`);
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'upg-btn merge-btn';
      btn.dataset.mergeKey = key;
      btn.style.setProperty('--tier-color', nextStyle.frame);
      btn.innerHTML = `
        <div class="upg-main">
          <div class="upg-name">${title} <span class="merge-badge">T${opt.fromTier}×${opt.needCount} → T${opt.toTier}×1</span></div>
          <div class="upg-desc">${bonusText}（T${opt.fromTier}枠が空いて再増設可能）</div>
          <div data-merge-mats class="upg-mats"></div>
        </div>
        <div class="upg-cost"><span data-merge-cr></span><div data-merge-sub class="merge-sub"></div></div>
      `;
      const tier = opt.fromTier;
      btn.addEventListener('click', () => onMerge(tier));
      container.appendChild(btn);
    }

    btn.disabled = !opt.canMerge;

    const crEl = btn.querySelector<HTMLElement>('[data-merge-cr]');
    const subEl = btn.querySelector<HTMLElement>('[data-merge-sub]');
    const matsEl = btn.querySelector<HTMLElement>('[data-merge-mats]');

    const crText = `${formatNumber(opt.creditCost)} CR`;
    const subText = `保有 ${opt.haveCount}${unitLabel}`;
    if (crEl && crEl.textContent !== crText) crEl.textContent = crText;
    if (subEl && subEl.textContent !== subText) subEl.textContent = subText;

    if (matsEl) {
      const matsHtml = MATERIAL_IDS.map((mid) => {
        const have = hud.materials[mid];
        const need = opt.materialCost[mid];
        const ok = have >= need;
        const meta = MATERIAL_META[mid];
        return `<span class="req-pill ${ok ? 'ok' : 'lack'}" style="--mat-color:${meta.color}">${meta.shortName} ${have}/${need}</span>`;
      }).join('');
      if (matsEl.innerHTML !== matsHtml) {
        matsEl.innerHTML = matsHtml;
      }
    }
  }
}

function renderHud(hud: HudSnapshot, state: GameState): void {
  latestHud = hud;
  latestState = state;
  waveBannerEl.textContent = hud.waveBanner;
  uiWave.textContent = String(hud.wave);
  uiCredits.textContent = formatNumber(hud.credits);
  uiDps.textContent = formatNumber(hud.dps);
  btnSfx.textContent = hud.sfx ? '音: ON' : '音: OFF';

  uiMatAlloy.textContent = formatNumber(hud.materials.alloy);
  uiMatQuantum.textContent = formatNumber(hud.materials.quantum);
  uiMatPlasma.textContent = formatNumber(hud.materials.plasma);

  const st = hud.status;
  stBase.textContent = `威力 ${formatNumber(st.baseDamage)} / ${st.baseFireRate.toFixed(1)}発s`;
  stDrone.textContent = `${st.dronesAlive}/${st.dronesTotal}機 (${formatTierSummary(st.droneTiers, '機')})`;
  stEnemy.textContent = `${formatNumber(st.enemyHp.scout)} / ${formatNumber(st.enemyHp.striker)} / ${formatNumber(st.enemyHp.commander)} (ボス${formatNumber(st.enemyHp.boss)})`;
  stEBullet.textContent = `HP ${formatNumber(st.enemyBulletHpNormal)} (ボス${formatNumber(st.enemyBulletHpBoss)}) / 威力 ${formatNumber(st.enemyBulletDmgNormal)}`;

  if (isStatsOpen) {
    renderStatsModal(hud);
  }
  if (isCodexOpen) {
    renderCodexModal(hud, state);
  }

  uiDmWrap.classList.toggle('hidden', hud.darkMatter <= 0);
  if (hud.darkMatter > 0) {
    uiDm.textContent = formatNumber(hud.darkMatter);
    uiDmMult.textContent = `x${hud.dmMultiplier.toFixed(2)}`;
  }

  const shieldPct = hud.shieldMaxHp > 0 ? Math.max(0, Math.min(100, (hud.shieldHp / hud.shieldMaxHp) * 100)) : 0;
  uiShieldText.textContent = `残 ${hud.activeLayers}/${hud.totalLayers}枚 [T${hud.frontLayerTier}] (${formatNumber(Math.ceil(hud.shieldHp))}/${formatNumber(hud.shieldMaxHp)})`;
  uiShieldBar.style.width = `${shieldPct}%`;
  uiShieldBar.classList.toggle('shield-low', hud.activeLayers <= 1 && shieldPct <= 35);

  uiWaveCount.textContent = `${hud.defeatedCount} / ${hud.totalWaveEnemies}`;
  uiWaveBar.style.width = `${hud.totalWaveEnemies ? (hud.defeatedCount / hud.totalWaveEnemies) * 100 : 0}%`;

  btnBeam.disabled = hud.beamCooldown > 0;
  btnBeam.textContent = hud.beamCooldown > 0 ? `軌道レーザー (${Math.ceil(hud.beamCooldown)}s)` : '軌道レーザー発射';

  const affordableByCat: Record<UpgradeCategory, boolean> = {
    base: false,
    drone: hud.droneMerges.some((m) => m.canMerge),
    defense: hud.shieldMerges.some((m) => m.canMerge),
    other: false
  };

  for (const def of UPGRADE_DEFS) {
    const btn = upgradeButtons[def.id];
    const lv =
      def.id === 'drones'
        ? (state.droneTiers[0] ?? 0)
        : def.id === 'shieldLayers'
          ? (state.shieldTiers[0] ?? 0)
          : state.upgrades[def.id];
    const isMax = lv >= def.max;
    const isLocked = def.unlockWave !== undefined && hud.highestWave < def.unlockWave;
    const plan =
      !isLocked && !isMax
        ? calculateBulkUpgrade(def, lv, state.credits, hud.materials, buyMode)
        : { count: 0, creditCost: 0, materialCost: null, canBuy: false };
    const matReq = !isLocked && !isMax ? plan.materialCost : null;
    const canBuy = !isLocked && !isMax && plan.canBuy;

    if (canBuy) {
      affordableByCat[def.category] = true;
    }

    const lvEl = btn.querySelector('[data-lv]');
    const descEl = btn.querySelector('[data-desc]');
    const matsEl = btn.querySelector('[data-mats]');
    const costEl = btn.querySelector('[data-cost]');
    const buyCountEl = btn.querySelector('[data-buy-count]');

    if (lvEl) {
      if (isLocked) lvEl.textContent = `Wave ${def.unlockWave}解放`;
      else if (def.id === 'drones' || def.id === 'shieldLayers') lvEl.textContent = isMax ? '統合可能!' : `${lv}/${def.max}`;
      else lvEl.textContent = isMax ? 'MAX' : `Lv.${lv}`;
    }
    if (descEl) descEl.textContent = isLocked ? `Wave ${def.unlockWave} 到達で解放` : def.describe(lv, state);
    if (costEl) {
      if (isLocked) costEl.textContent = 'LOCKED';
      else if (isMax) costEl.textContent = def.id === 'drones' || def.id === 'shieldLayers' ? '統合待ち' : '完了';
      else costEl.textContent = `${formatNumber(plan.creditCost)} CR`;
    }
    if (buyCountEl) {
      const showCount = !isLocked && !isMax && (buyMode !== 1 || plan.count > 1);
      buyCountEl.classList.toggle('hidden', !showCount);
      if (showCount) {
        const countLabel =
          buyMode === 'max' && !plan.canBuy
            ? '+1 (不足)'
            : `+${plan.count}`;
        if (buyCountEl.textContent !== countLabel) buyCountEl.textContent = countLabel;
      }
    }

    if (matsEl) {
      if (matReq) {
        matsEl.classList.remove('hidden');
        const nextHtml = MATERIAL_IDS.map((mid) => {
          const have = hud.materials[mid];
          const need = matReq[mid];
          const ok = have >= need;
          const meta = MATERIAL_META[mid];
          return `<span class="req-pill ${ok ? 'ok' : 'lack'}" style="--mat-color:${meta.color}">${meta.shortName} ${have}/${need}</span>`;
        }).join('');
        if (matsEl.innerHTML !== nextHtml) {
          matsEl.innerHTML = nextHtml;
        }
      } else {
        matsEl.classList.add('hidden');
      }
    }

    btn.disabled = !canBuy;
  }

  renderMergeButtons(mergeContainers.drone, hud.droneMerges, hud, (fromTier) => game.mergeDrones(fromTier));
  renderMergeButtons(mergeContainers.defense, hud.shieldMerges, hud, (fromTier) => game.mergeShieldLayers(fromTier));

  for (const tab of tabButtons) {
    const cat = tab.dataset.cat as CategoryFilter;
    if (cat === 'all') {
      tab.classList.toggle('has-ready', Object.values(affordableByCat).some(Boolean));
    } else {
      tab.classList.toggle('has-ready', affordableByCat[cat]);
    }
  }

  btnPrestige.disabled = hud.pendingDarkMatter <= 0;
  btnPrestige.textContent = `+${formatNumber(hud.pendingDarkMatter)} DM`;
  uiPrestigeDesc.textContent =
    hud.pendingDarkMatter > 0 ? `全火力 +${hud.pendingDarkMatter * 25}% で周回` : 'Wave 5 到達で解放';
}

function formatDurationJa(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}時間 ${m}分`;
  if (m > 0) return `${m}分 ${s}秒`;
  return `${s}秒`;
}

function showOfflineModal(report: OfflineRewardReport): void {
  const cappedNote = report.elapsedSec > report.cappedSec ? '（最大24時間分まで集計）' : '';
  offlineSubEl.textContent = `不在時間：${formatDurationJa(report.cappedSec)}${cappedNote}`;
  offlineBodyEl.innerHTML = `
    <div class="data-row"><span>推定迎撃数</span><strong>${formatNumber(report.estimatedKills)} 機</strong></div>
    <div class="data-row"><span>獲得クレジット</span><strong class="stat-credits">+${formatNumber(report.creditsEarned)} CR</strong></div>
    <div class="data-row"><span>回収：チタン装甲片</span><strong style="color:#93c5fd">+${formatNumber(report.materialsEarned.alloy)}</strong></div>
    <div class="data-row"><span>回収：量子コア</span><strong style="color:#d8b4fe">+${formatNumber(report.materialsEarned.quantum)}</strong></div>
    <div class="data-row"><span>回収：プラズマ結晶</span><strong style="color:#fdba74">+${formatNumber(report.materialsEarned.plasma)}</strong></div>
  `;
  offlineModalEl.classList.remove('hidden');
}

btnCloseOffline.addEventListener('click', () => offlineModalEl.classList.add('hidden'));
offlineModalEl.addEventListener('click', (e) => {
  if (e.target === offlineModalEl) offlineModalEl.classList.add('hidden');
});

const game = new OrbitalInvadersGame(canvas, canvasWrap, renderHud, showOfflineModal);

for (const def of UPGRADE_DEFS) {
  upgradeButtons[def.id].addEventListener('click', () => game.purchaseUpgrade(def.id, buyMode));
}

canvas.addEventListener('pointermove', (e) => game.handleCanvasPointerMove(e.clientX, e.clientY));
canvas.addEventListener('pointerdown', (e) => game.handleCanvasClick(e.clientX, e.clientY));
btnBeam.addEventListener('click', () => game.triggerOrbitalBeam());
btnPrestige.addEventListener('click', () => game.prestige());
btnSfx.addEventListener('click', () => game.toggleSfx());
btnReset.addEventListener('click', () => game.reset());

applyCategoryFilter();
game.start();
