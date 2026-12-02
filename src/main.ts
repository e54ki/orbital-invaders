/// <reference types="vite/client" />
import './style.css';
import {
  ACHIEVEMENT_DEFS,
  BONUS_KIND_LABELS,
  COMMANDER_RANKS,
  getAchievementMultipliers,
  getCommanderRank
} from './achievements';
import {
  ENEMY_META,
  ENEMY_TYPES,
  MATERIAL_IDS,
  MATERIAL_META,
  MODULE_DEFS,
  PRESTIGE_UNLOCK_WAVE,
  RESEARCH_DEFS,
  UPGRADE_CATEGORIES,
  UPGRADE_DEFS,
  calculateBulkUpgrade,
  formatNumber,
  formatTierSummary,
  getCannonTierMultiplier,
  getDroneTierMultiplier,
  getModuleCreditCost,
  getModuleMaterialCost,
  getResearchCost,
  getSectorFromWave,
  getSectorTheme,
  getShieldTierMultiplier,
  getTierStyle
} from './config';
import {
  CHIP_DEFS,
  CHIP_DEF_MAP,
  CHIP_SLOT_LABELS,
  CRYSTAL_EXCHANGE_SR,
  CRYSTAL_EXCHANGE_SSR,
  GACHA_DM_COST_1,
  GACHA_DM_COST_10,
  GACHA_MAT_COST_1,
  GACHA_MAT_COST_10,
  GACHA_PITY_MAX,
  RARITY_COLOR,
  canAffordGachaPull,
  getChipBonuses,
  getChipOwnedCount
} from './gacha';
import { OrbitalInvadersGame } from './game';
import {
  FLAGSHIP_HULL_DEFS,
  FLAGSHIP_PALETTE_DEFS,
  resolveFlagshipColors
} from './flagshipSkins';
import {
  DRONE_BIT_SPRITE,
  ENEMY_SPRITES,
  FLAGSHIP_HULL_SPRITES,
  TURRET_SPRITE,
  type SpriteGrid
} from './sprites';
import { applyImportedGameState, exportSaveCode, parseImportSaveCode } from './storage';
import { TitleBackgroundRenderer } from './titleScreen';
import type {
  AchievementDef,
  BuyMode,
  ChipId,
  ChipRarity,
  ChipRollResult,
  ChipSlot,
  GachaPayMethod,
  GameState,
  HudSnapshot,
  MaterialId,
  MergeOption,
  ModuleId,
  OfflineRewardReport,
  ResearchId,
  UpgradeCategory,
  UpgradeId
} from './types';

type CategoryFilter = UpgradeCategory | 'all';

function mustGetEl<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as unknown as T;
}

const canvas = mustGetEl<HTMLCanvasElement>('game-canvas');
const canvasWrap = mustGetEl<HTMLElement>('canvas-wrap');
const waveBannerEl = mustGetEl<HTMLElement>('wave-banner');
const uiSectorPill = mustGetEl<HTMLElement>('ui-sector-pill');
const uiWave = mustGetEl<HTMLElement>('ui-wave');
const uiTotalWave = mustGetEl<HTMLElement>('ui-total-wave');
const uiHoldPill = mustGetEl<HTMLButtonElement>('ui-hold-pill');
const uiSupplyPill = mustGetEl<HTMLElement>('ui-supply-pill');
const uiOcWrap = mustGetEl<HTMLElement>('ui-oc-wrap');
const uiOc = mustGetEl<HTMLElement>('ui-oc');
const uiCredits = mustGetEl<HTMLElement>('ui-credits');
const uiDps = mustGetEl<HTMLElement>('ui-dps');
const uiDmWrap = mustGetEl<HTMLElement>('ui-dm-wrap');
const uiDm = mustGetEl<HTMLElement>('ui-dm');
const uiDmMult = mustGetEl<HTMLElement>('ui-dm-mult');
const uiMatAlloy = mustGetEl<HTMLElement>('ui-mat-alloy');
const uiMatQuantum = mustGetEl<HTMLElement>('ui-mat-quantum');
const uiMatPlasma = mustGetEl<HTMLElement>('ui-mat-plasma');
const uiMatChrono = mustGetEl<HTMLElement>('ui-mat-chrono');
const uiMatStarcore = mustGetEl<HTMLElement>('ui-mat-starcore');
const stBase = mustGetEl<HTMLElement>('st-base');
const stDrone = mustGetEl<HTMLElement>('st-drone');
const stEnemy = mustGetEl<HTMLElement>('st-enemy');
const stEBullet = mustGetEl<HTMLElement>('st-ebullet');
const uiShieldText = mustGetEl<HTMLElement>('ui-shield-text');
const uiShieldBar = mustGetEl<HTMLElement>('ui-shield-bar');
const uiWaveCount = mustGetEl<HTMLElement>('ui-wave-count');
const uiWaveBar = mustGetEl<HTMLElement>('ui-wave-bar');
const uiBeamText = mustGetEl<HTMLElement>('ui-beam-text');
const uiBeamRingWrap = mustGetEl<HTMLElement>('ui-beam-ring-wrap');
const uiBeamRing = mustGetEl<SVGCircleElement>('ui-beam-ring');
const uiModGaugeWrap = mustGetEl<HTMLElement>('ui-mod-gauge-wrap');
const uiModLabel = mustGetEl<HTMLElement>('ui-mod-label');
const uiModText = mustGetEl<HTMLElement>('ui-mod-text');
const uiModRing = mustGetEl<SVGCircleElement>('ui-mod-ring');
const RADIAL_CIRCUMFERENCE = 2 * Math.PI * 19;
const uiPrestigeDesc = mustGetEl<HTMLElement>('ui-prestige-desc');
const btnBeam = mustGetEl<HTMLButtonElement>('btn-beam');
const btnFrontier = mustGetEl<HTMLButtonElement>('btn-frontier');
const btnPrestige = mustGetEl<HTMLButtonElement>('btn-prestige');
const btnStatsModal = mustGetEl<HTMLButtonElement>('btn-stats-modal');
const btnCloseStats = mustGetEl<HTMLButtonElement>('btn-close-stats');
const btnCodex = mustGetEl<HTMLButtonElement>('btn-codex');
const btnCloseCodex = mustGetEl<HTMLButtonElement>('btn-close-codex');
const btnDmLab = mustGetEl<HTMLButtonElement>('btn-dm-lab');
const btnCloseDm = mustGetEl<HTMLButtonElement>('btn-close-dm');
const btnModules = mustGetEl<HTMLButtonElement>('btn-modules');
const btnCloseModules = mustGetEl<HTMLButtonElement>('btn-close-modules');
const btnAchievements = mustGetEl<HTMLButtonElement>('btn-achievements');
const btnCloseAch = mustGetEl<HTMLButtonElement>('btn-close-ach');
const achModalEl = mustGetEl<HTMLElement>('ach-modal');
const achRankBannerEl = mustGetEl<HTMLElement>('ach-rank-banner');
const achBonusSummaryEl = mustGetEl<HTMLElement>('ach-bonus-summary');
const achGridEl = mustGetEl<HTMLElement>('ach-grid');
const achToastEl = mustGetEl<HTMLElement>('achievement-toast');
const btnSettings = mustGetEl<HTMLButtonElement>('btn-settings');
const btnCloseSettings = mustGetEl<HTMLButtonElement>('btn-close-settings');
const settingsModalEl = mustGetEl<HTMLElement>('settings-modal');
const btnModalSfx = mustGetEl<HTMLButtonElement>('btn-modal-sfx');
const btnModalBgm = mustGetEl<HTMLButtonElement>('btn-modal-bgm');
const btnModalReset = mustGetEl<HTMLButtonElement>('btn-modal-reset');
const btnExportCopy = mustGetEl<HTMLButtonElement>('btn-export-copy');
const btnExportFile = mustGetEl<HTMLButtonElement>('btn-export-file');
const exportFeedbackEl = mustGetEl<HTMLElement>('export-feedback');
const importCodeInput = mustGetEl<HTMLTextAreaElement>('import-code-input');
const btnImportCheck = mustGetEl<HTMLButtonElement>('btn-import-check');
const btnImportFile = mustGetEl<HTMLButtonElement>('btn-import-file');
const importFileInput = mustGetEl<HTMLInputElement>('import-file-input');
const importErrorEl = mustGetEl<HTMLElement>('import-error');
const importPreviewEl = mustGetEl<HTMLElement>('import-preview');
const importCompareEl = mustGetEl<HTMLElement>('import-compare');
const importWarnEl = mustGetEl<HTMLElement>('import-warn');
const btnImportApply = mustGetEl<HTMLButtonElement>('btn-import-apply');
const btnImportCancel = mustGetEl<HTMLButtonElement>('btn-import-cancel');
const dockAch = mustGetEl<HTMLButtonElement>('dock-ach');
const dockModules = mustGetEl<HTMLButtonElement>('dock-modules');
const dockDm = mustGetEl<HTMLButtonElement>('dock-dm');
const dockCodex = mustGetEl<HTMLButtonElement>('dock-codex');
const dockStats = mustGetEl<HTMLButtonElement>('dock-stats');
const dockUpgrades = mustGetEl<HTMLButtonElement>('dock-upgrades');
const sideCardEl = mustGetEl<HTMLElement>('side-card');
const btnCloseDrawer = mustGetEl<HTMLButtonElement>('btn-close-drawer');
const tabBtnModules = mustGetEl<HTMLButtonElement>('tab-btn-modules');
const tabBtnGacha = mustGetEl<HTMLButtonElement>('tab-btn-gacha');
const tabBtnChips = mustGetEl<HTMLButtonElement>('tab-btn-chips');
const tabBtnSkins = mustGetEl<HTMLButtonElement>('tab-btn-skins');
const tabPanelModules = mustGetEl<HTMLElement>('tab-panel-modules');
const tabPanelGacha = mustGetEl<HTMLElement>('tab-panel-gacha');
const tabPanelChips = mustGetEl<HTMLElement>('tab-panel-chips');
const tabPanelSkins = mustGetEl<HTMLElement>('tab-panel-skins');
const gachaStatusBar = mustGetEl<HTMLElement>('gacha-status-bar');
const gachaBannerBox = mustGetEl<HTMLElement>('gacha-banner-box');
const gachaPullGrid = mustGetEl<HTMLElement>('gacha-pull-grid');
const gachaExchangeGrid = mustGetEl<HTMLElement>('gacha-exchange-grid');
const chipsBonusSummary = mustGetEl<HTMLElement>('chips-bonus-summary');
const chipsSlotsRow = mustGetEl<HTMLElement>('chips-slots-row');
const chipsFilterRow = mustGetEl<HTMLElement>('chips-filter-row');
const chipsGrid = mustGetEl<HTMLElement>('chips-grid');
const gachaRevealModal = mustGetEl<HTMLElement>('gacha-reveal-modal');
const gachaRevealStage = mustGetEl<HTMLElement>('gacha-reveal-stage');
const gachaRevealResults = mustGetEl<HTMLElement>('gacha-reveal-results');
const btnGachaSkip = mustGetEl<HTMLButtonElement>('btn-gacha-skip');
const btnGachaClose = mustGetEl<HTMLButtonElement>('btn-gacha-close');
const skinPreviewBox = mustGetEl<HTMLElement>('skin-preview-box');
const skinHullGrid = mustGetEl<HTMLElement>('skin-hull-grid');
const skinPaletteGrid = mustGetEl<HTMLElement>('skin-palette-grid');
const inputCommanderName = mustGetEl<HTMLInputElement>('input-commander-name');
const btnSaveCommanderName = mustGetEl<HTMLButtonElement>('btn-save-commander-name');
const commanderNameFeedbackEl = mustGetEl<HTMLElement>('commander-name-feedback');
const titleScreenEl = mustGetEl<HTMLElement>('title-screen');
const titleCanvasEl = mustGetEl<HTMLCanvasElement>('title-canvas');
const titleEmblemEl = mustGetEl<HTMLElement>('title-emblem');
const titleCommanderCardEl = mustGetEl<HTMLElement>('title-commander-card');
const titleSetupPanelEl = mustGetEl<HTMLElement>('title-setup-panel');
const setupCommanderNameInput = mustGetEl<HTMLInputElement>('setup-commander-name');
const setupHullOptionsEl = mustGetEl<HTMLElement>('setup-hull-options');
const setupPaletteOptionsEl = mustGetEl<HTMLElement>('setup-palette-options');
const btnSetupLaunch = mustGetEl<HTMLButtonElement>('btn-setup-launch');
const btnSetupBack = mustGetEl<HTMLButtonElement>('btn-setup-back');
const titleActionsEl = mustGetEl<HTMLElement>('title-actions');
const btnTitleLaunch = mustGetEl<HTMLButtonElement>('btn-title-launch');
const btnTitleTransfer = mustGetEl<HTMLButtonElement>('btn-title-transfer');
const titleLaunchMainEl = mustGetEl<HTMLElement>('title-launch-main');
const titleLaunchSubEl = mustGetEl<HTMLElement>('title-launch-sub');
const btnTitleSettings = mustGetEl<HTMLButtonElement>('btn-title-settings');
const btnTitleSfx = mustGetEl<HTMLButtonElement>('btn-title-sfx');
const btnTitleBgm = mustGetEl<HTMLButtonElement>('btn-title-bgm');
const chkSkipTitle = mustGetEl<HTMLInputElement>('chk-skip-title');
const btnBackTitle = mustGetEl<HTMLButtonElement>('btn-back-title');
const btnRestartTutorial = mustGetEl<HTMLButtonElement>('btn-restart-tutorial');
const tutorialBannerEl = mustGetEl<HTMLElement>('tutorial-banner');
const tutStepBadgeEl = mustGetEl<HTMLElement>('tut-step-badge');
const tutProgressBadgeEl = mustGetEl<HTMLElement>('tut-progress-badge');
const tutRewardBadgeEl = mustGetEl<HTMLElement>('tut-reward-badge');
const tutTextEl = mustGetEl<HTMLElement>('tut-text');
const btnTutSkip = mustGetEl<HTMLButtonElement>('btn-tut-skip');
const canvasHintEl = mustGetEl<HTMLElement>('canvas-hint');

const SKIP_TITLE_KEY = 'orbital_invaders_skip_title';
const titleRenderer = new TitleBackgroundRenderer(titleCanvasEl);
let isTitleOpen = false;
let isTitleSetupOpen = false;
let isFirstPlayMode = false;
let isLaunchingFromTitle = false;
const btnSfx = mustGetEl<HTMLButtonElement>('btn-sfx');
const btnBgm = mustGetEl<HTMLButtonElement>('btn-bgm');
const categoryTabsEl = mustGetEl<HTMLElement>('category-tabs');
const buyModeGroupEl = mustGetEl<HTMLElement>('buy-mode-group');
const upgradeListEl = mustGetEl<HTMLElement>('upgrade-list');
const moduleModalEl = mustGetEl<HTMLElement>('module-modal');
const moduleModalSummaryEl = mustGetEl<HTMLElement>('module-modal-summary');
const moduleGridEl = mustGetEl<HTMLElement>('module-grid');
const dmModalEl = mustGetEl<HTMLElement>('dm-modal');
const dmModalSummaryEl = mustGetEl<HTMLElement>('dm-modal-summary');
const dmResearchGridEl = mustGetEl<HTMLElement>('dm-research-grid');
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
let isDmOpen = false;
let isModulesOpen = false;
let isAchOpen = false;
let isSettingsOpen = false;
let isDrawerOpen = false;
let activeModuleTab: 'modules' | 'gacha' | 'chips' | 'skins' = 'modules';
let activeChipFilter: 'all' | ChipSlot = 'all';
let lastSkinSignature = '';
let lastGachaSignature = '';
let lastChipsSignature = '';
let isGachaRevealOpen = false;
let gachaRevealTimer: number | null = null;
let pendingGachaResults: ChipRollResult[] = [];
let pendingImportState: GameState | null = null;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
let latestHud: HudSnapshot | null = null;
let latestState: GameState | null = null;
let lastCodexSignature = '';
let lastAchSignature = '';
const achToastQueue: AchievementDef[] = [];
let achToastTimer: number | null = null;
const researchButtons = {} as Record<ResearchId, HTMLButtonElement>;
const moduleUi = {} as Record<
  ModuleId,
  {
    card: HTMLElement;
    lvEl: HTMLElement;
    descEl: HTMLElement;
    matsEl: HTMLElement;
    equipBtn: HTMLButtonElement;
    upgBtn: HTMLButtonElement;
  }
>;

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

  if (cat.id === 'base' || cat.id === 'drone' || cat.id === 'defense') {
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
  if (next !== 1) {
    game.notifyTutorialBulkToggle();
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
  const modDef = hud.equippedModule ? MODULE_DEFS.find((m) => m.id === hud.equippedModule) : undefined;
  const modLv = hud.equippedModule ? (latestState?.modules[hud.equippedModule] ?? 0) : 0;
  const modSummary =
    modDef && modLv > 0 ? `${modDef.name} Lv.${modLv}（${modDef.describe(modLv)}）` : '未装備（兵装メニューから解放）';

  statsModalBodyEl.innerHTML = `
    <div class="data-card">
      <div class="data-card-title">旗艦 & セクター永続ボーナス</div>
      <div class="data-row"><span>現在宙域 / 陣形</span><strong>S${hud.sector}: ${hud.sectorName} (${hud.formationName})</strong></div>
      <div class="data-row"><span>進行状態 / 今周回最前線</span><strong>${hud.waveHold ? '防衛周回中' : '自動進撃中'} / 最前線 W${hud.frontierWave}</strong></div>
      <div class="data-row"><span>旗艦プラズマ砲 Tier</span><strong>T${st.cannonTier}（威力 ×${formatNumber(getCannonTierMultiplier(st.cannonTier))} / 7連射統合で×5.2倍）</strong></div>
      <div class="data-row"><span>装備中の特殊兵装</span><strong>${modSummary}</strong></div>
      <div class="data-row"><span>1発威力 / 連射</span><strong>${formatNumber(st.baseDamage)} / ${st.baseFireRate.toFixed(1)}発s × ${st.baseShots}</strong></div>
      <div class="data-row"><span>クリティカル率</span><strong>${Math.round(st.critChance * 100)}%（発生時 2.5倍）</strong></div>
      <div class="data-row"><span>推定 DPS</span><strong>${formatNumber(hud.dps)}</strong></div>
      <div class="data-row"><span>獲得CR倍率 / DM倍率</span><strong>x${st.creditMultiplier.toFixed(2)} / x${hud.dmMultiplier.toFixed(2)}（累計 ${formatNumber(hud.totalDarkMatter)} DM）</strong></div>
      <div class="data-row"><span>セクター制覇 (${hud.highestSectorCleared}済)</span><strong>火力×${formatNumber(st.sectorPowerMult)} / 防衛×${formatNumber(st.sectorDefenseMult)} / 素材×${st.sectorDropMult.toFixed(1)}</strong></div>
    </div>

    <div class="data-card">
      <div class="data-card-title">迎撃ドローン（浮遊ビット型・基本迎撃）</div>
      <div class="data-row"><span>稼働機数 / Tier構成</span><strong>${st.dronesAlive}/${st.dronesTotal}機 (${formatTierSummary(st.droneTiers, '機')})</strong></div>
      <div class="data-row"><span>T1対弾防空出力 / 連射</span><strong>${formatNumber(st.droneInterceptDmgT1)} / ${st.droneInterceptCooldown.toFixed(3)}秒間隔</strong></div>
      <div class="data-row"><span>T1耐久HP / 復帰時間</span><strong>HP ${formatNumber(st.droneMaxHpT1)} / ${st.droneRespawnSec}秒</strong></div>
      <div class="data-row"><span>上位統合ボーナス</span><strong>6機統合で 性能・HP ×5.2倍</strong></div>
    </div>

    <div class="data-card">
      <div class="data-card-title">防衛ライン</div>
      <div class="data-row"><span>残存枚数 / Tier構成</span><strong>${hud.activeLayers}/${hud.totalLayers}枚 (${formatTierSummary(st.shieldTiers, '枚')})</strong></div>
      <div class="data-row"><span>最前線層 (T${hud.frontLayerTier}) HP</span><strong>${formatNumber(Math.ceil(hud.shieldHp))} / ${formatNumber(hud.shieldMaxHp)}</strong></div>
      <div class="data-row"><span>最前線 自動回復速度</span><strong>+${formatNumber(st.shieldRegenPerSec)} HP/秒</strong></div>
      <div class="data-row"><span>上位統合ボーナス</span><strong>5枚統合で 耐久・回復 ×4.8倍</strong></div>
    </div>

    <div class="data-card">
      <div class="data-card-title">敵艦隊（S${hud.sector}-W${hud.localWave} / 通算W${hud.wave}）</div>
      <div class="data-row"><span>スカウト / ストライカー / コマンダー</span><strong>${formatNumber(st.enemyHp.scout)} / ${formatNumber(st.enemyHp.striker)} / ${formatNumber(st.enemyHp.commander)}</strong></div>
      <div class="data-row"><span>イージス / スプリッター / スナイパー / CIWS / ハイジャッカー</span><strong>${formatNumber(st.enemyHp.aegis)} / ${formatNumber(st.enemyHp.splitter)} / ${formatNumber(st.enemyHp.sniper)} / ${formatNumber(st.enemyHp.interceptor)} / ${formatNumber(st.enemyHp.hacker)}</strong></div>
      <div class="data-row"><span>輸送UFO（レアボーナス）</span><strong>HP ${formatNumber(st.enemyHp.ufo)} / +${formatNumber(st.enemyReward.ufo)} CR</strong></div>
      <div class="data-row"><span>小ボス(10W) / 中ボス(50W) / 大ボス(100W)</span><strong>${formatNumber(st.enemyHp.miniBossBuster)} / ${formatNumber(st.enemyHp.midBoss)} / ${formatNumber(st.enemyHp.grandBoss)}</strong></div>
    </div>

    <div class="data-card data-card-wide">
      <div class="data-card-title">敵弾（Wave ${hud.wave}）</div>
      <div class="data-row"><span>通常弾（耐久 / 威力 / T1撃墜目安）</span><strong>HP ${formatNumber(st.enemyBulletHpNormal)} / 威力 ${formatNumber(st.enemyBulletDmgNormal)} / T1約 ${hitsNormal} 発</strong></div>
      <div class="data-row"><span>ボス弾（耐久 / 威力 / T1撃墜目安）</span><strong>HP ${formatNumber(st.enemyBulletHpBoss)} / 威力 ${formatNumber(st.enemyBulletDmgBoss)} / T1約 ${hitsBoss} 発</strong></div>
      <div class="data-row"><span>特殊弾ギミック</span><strong>狙い撃ち・2連バースト・分裂クラスター・超高威力レールガン・重ミサイル（ドローン優先迎撃）</strong></div>
      <div class="data-row"><span>敵・ボス固有特性</span><strong>イージス20%軽減 / コマンダー戦術号令(ATK/DEF/SPD・撃破で指揮崩壊) / ハイジャッカー4種ハック / ボス多弾減衰</strong></div>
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

const CODEX_MATERIAL_NOTES: Record<MaterialId, { source: string; usage: string }> = {
  alloy: { source: 'すべての敵機・イージス艦（高率）・ボス', usage: 'ドローン・防衛ライン増設・兵装強化・各上位統合' },
  quantum: { source: 'ストライカー・スプリッター・スナイパー・UFO・ボス', usage: 'ドローン・防衛ライン増設・兵装強化・各上位統合' },
  plasma: { source: 'コマンダー・スナイパー・UFO（確定）・ボス（確定）', usage: '上位増設・兵装強化・高Tier統合' },
  chrono: { source: 'スプリッター・スナイパー・コマンダー・UFO（確定）・ボス（確定）', usage: '特殊兵装の中〜高Lv強化・T3以上の上位統合・終盤増設' },
  starcore: { source: '輸送UFO・小/中/大ボス（確定）・スナイパー/高Waveコマンダー（極稀）', usage: '特殊兵装の終盤強化（Lv.5〜10）・T4以上の上位統合' }
};

function renderCodexModal(hud: HudSnapshot, state: GameState): void {
  const codex = state.codex;
  const sig = JSON.stringify({
    k: codex.kills,
    a: codex.anomalies,
    m: codex.materialsFound,
    c: codex.maxCannonTier,
    d: codex.maxDroneTier,
    s: codex.maxShieldTier,
    sc: state.highestSectorCleared,
    w: hud.wave,
    hw: hud.highestWave
  });
  if (sig === lastCodexSignature) return;
  lastCodexSignature = sig;

  const totalKills = ENEMY_TYPES.reduce((sum, type) => sum + (codex.kills[type] ?? 0), 0);
  const normalEnemies = ENEMY_TYPES.filter((t) => !ENEMY_META[t].isBoss);
  const bossEnemies = ENEMY_TYPES.filter((t) => Boolean(ENEMY_META[t].isBoss));

  const buildEnemyCards = (list: typeof ENEMY_TYPES) =>
    list
      .map((type) => {
        const meta = ENEMY_META[type];
        const kills = codex.kills[type] ?? 0;
        const unlocked = kills > 0;
        const svg = renderSpriteSvg(ENEMY_SPRITES[type][0], meta.color, meta.coreColor, !unlocked);
        return `
          <div class="codex-card ${unlocked ? '' : 'codex-locked'}">
            <div class="codex-icon">${svg}</div>
            <div class="codex-info">
              <div class="codex-head-row">
                <strong>${unlocked ? meta.name : '???'}</strong>
                <span class="codex-badge">${unlocked ? `撃破 ${formatNumber(kills)}` : '未遭遇'}</span>
              </div>
              <div class="codex-role">${unlocked ? meta.role : '撃破でデータ解放'}</div>
              <div class="codex-note">${unlocked ? meta.note : 'この敵機を1体撃破すると詳細が記録されます。'}</div>
              <div class="codex-meta">
                <span>現Wave HP: ${formatNumber(hud.status.enemyHp[type])}</span>
                <span>ドロップ: ${unlocked ? meta.drops : '???'}</span>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

  const sectorCount = Math.max(5, Math.max(hud.sector, state.highestSectorCleared + 1));
  const sectorChips = Array.from({ length: sectorCount }, (_, idx) => {
    const sec = idx + 1;
    const theme = getSectorTheme(sec);
    const cleared = state.highestSectorCleared >= sec;
    const reached = getSectorFromWave(hud.highestWave) >= sec;
    return `
      <div class="codex-sector-chip ${reached ? '' : 'codex-locked'}" style="--sec-color:${reached ? theme.accent : '#334155'}">
        <div class="codex-sector-head">
          <span>SECTOR ${sec}</span>
          <span class="codex-badge">${cleared ? '制覇済' : reached ? '到達' : '未到達'}</span>
        </div>
        <div class="codex-sector-name">${reached ? theme.name : 'UNKNOWN SECTOR'}</div>
        <div class="codex-sector-jp">${reached ? theme.jpName : '大ボス撃破で解放'}</div>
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

  const cannonTiersMax = Math.max(5, codex.maxCannonTier);
  const cannonTierCards = Array.from({ length: cannonTiersMax }, (_, idx) => {
    const tier = idx + 1;
    const unlocked = codex.maxCannonTier >= tier;
    const style = getTierStyle(tier);
    const mult = getCannonTierMultiplier(tier);
    const svg = renderSpriteSvg(TURRET_SPRITE, style.frame, style.core, !unlocked);
    return `
      <div class="codex-tier-chip ${unlocked ? '' : 'codex-locked'}" style="--tier-color:${unlocked ? style.frame : '#334155'}">
        <div class="codex-tier-icon">${svg}</div>
        <div class="codex-tier-label">T${tier}</div>
        <div class="codex-tier-mult">${unlocked ? `×${formatNumber(mult)}` : '未解放'}</div>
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

  const anomalyMeta = [
    { kind: 'warp' as const, tag: '[WARP ERR]', name: 'ワープ異常体', desc: '瞬間移動＋3方向グリッチ弾 / CR×9＋OC 10s' },
    { kind: 'giant' as const, tag: '[GIANT ERR]', name: '巨大暴走体', desc: '大型化＆5方向弾幕 / 全5種素材＋CR×10＋OC 10s' },
    { kind: 'clone' as const, tag: '[CLONE ERR]', name: '分裂バグ体', desc: 'HP50%で分身複製 / 希少素材＋CR×8＋OC 10s' }
  ];
  const anomalyChips = anomalyMeta
    .map((am) => {
      const count = codex.anomalies?.[am.kind] ?? 0;
      const unlocked = count > 0;
      return `
        <div class="codex-anomaly-chip ${unlocked ? '' : 'codex-locked'}">
          <div class="codex-sector-head">
            <span class="codex-anomaly-tag">${am.tag}</span>
            <span class="codex-badge">${unlocked ? `討伐 ${formatNumber(count)}` : '未遭遇'}</span>
          </div>
          <div class="codex-sector-name">${unlocked ? am.name : 'UNKNOWN ANOMALY'}</div>
          <div class="codex-sector-jp">${unlocked ? am.desc : 'W5以降の通常Waveで12%出現'}</div>
        </div>
      `;
    })
    .join('');

  codexModalBodyEl.innerHTML = `
    <div class="codex-summary">
      <span>最高到達: <strong>S${getSectorFromWave(hud.highestWave)} / W${hud.highestWave}</strong></span>
      <span>セクター制覇: <strong>${state.highestSectorCleared}</strong></span>
      <span>累計撃破: <strong>${formatNumber(totalKills)} 機</strong></span>
      <span>旗艦最高Tier: <strong>T${codex.maxCannonTier}</strong></span>
      <span>ドローン最高Tier: <strong>${codex.maxDroneTier > 0 ? `T${codex.maxDroneTier}` : '未配備'}</strong></span>
      <span>防衛ライン最高Tier: <strong>T${codex.maxShieldTier}</strong></span>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">宙域セクター制覇記録（100W大ボス撃破で次セクター＆永続ボーナス）</div>
      <div class="codex-sector-grid">${sectorChips}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">グリッチ異常個体（アノマリー）討伐記録（W5〜通常Waveで出現）</div>
      <div class="codex-anomaly-grid">${anomalyChips}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">通常敵＆レア艦隊データ</div>
      <div class="codex-grid">${buildEnemyCards(normalEnemies)}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">ボス艦隊データ（小ボス10W / 中ボス50W / 大ボス100W）</div>
      <div class="codex-grid">${buildEnemyCards(bossEnemies)}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">ドロップ素材</div>
      <div class="codex-mat-grid">${materialCards}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">解放済みTier（旗艦マルチレーザー：7連射統合で威力×5.2倍）</div>
      <div class="codex-tier-row">${cannonTierCards}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">解放済みTier（迎撃ドローン：6機統合で×5.2倍）</div>
      <div class="codex-tier-row">${droneTierCards}</div>
    </div>

    <div class="codex-section">
      <div class="codex-section-title">解放済みTier（防衛ライン：5枚統合で×4.8倍）</div>
      <div class="codex-tier-row">${shieldTierCards}</div>
    </div>
  `;
}

for (const def of RESEARCH_DEFS) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'upg-btn dm-res-btn';
  btn.innerHTML = `
    <div class="upg-main">
      <div class="upg-name">
        <span class="dm-tag">${def.tag}</span> ${def.name}
        <span data-rlv class="upg-lv"></span>
      </div>
      <div data-rdesc class="upg-desc"></div>
    </div>
    <div class="upg-cost-wrap">
      <div data-rcost class="upg-cost stat-dm"></div>
    </div>
  `;
  dmResearchGridEl.appendChild(btn);
  researchButtons[def.id] = btn;
}

function renderDmModal(hud: HudSnapshot, state: GameState): void {
  dmModalSummaryEl.innerHTML = `
    <span>使用可能 DM: <strong class="stat-dm">${formatNumber(hud.darkMatter)}</strong></span>
    <span>累計獲得 DM: <strong class="stat-dm">${formatNumber(hud.totalDarkMatter)}</strong>（火力 ×${hud.dmMultiplier.toFixed(2)} 維持）</span>
    ${
      hud.autoBeamUnlocked
        ? `<button id="btn-toggle-autobeam" type="button" class="btn-ghost dm-auto-toggle ${hud.autoBeamEnabled ? 'is-active' : ''}">オートレーザー: ${hud.autoBeamEnabled ? 'ON' : 'OFF'}</button>`
        : '<span>オート軌道レーザー: <strong>未解放</strong></span>'
    }
  `;
  const toggleBtn = document.getElementById('btn-toggle-autobeam');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => game.toggleAutoBeam());
  }

  for (const def of RESEARCH_DEFS) {
    const btn = researchButtons[def.id];
    const lv = state.research[def.id] ?? 0;
    const isMax = lv >= def.max;
    const cost = getResearchCost(def, lv);
    const canBuy = !isMax && hud.darkMatter >= cost;

    const lvEl = btn.querySelector('[data-rlv]');
    const descEl = btn.querySelector('[data-rdesc]');
    const costEl = btn.querySelector('[data-rcost]');

    if (lvEl) lvEl.textContent = isMax ? 'MAX' : `Lv.${lv}/${def.max}`;
    if (descEl) descEl.textContent = def.describe(lv);
    if (costEl) costEl.textContent = isMax ? '研究完了' : `${formatNumber(cost)} DM`;
    btn.disabled = !canBuy;
  }
}

for (const def of MODULE_DEFS) {
  const card = document.createElement('div');
  card.className = 'module-card';
  card.style.setProperty('--mod-accent', def.color);
  card.innerHTML = `
    <div class="module-card-head">
      <div class="module-name-wrap">
        <span class="module-tag">${def.tag}</span>
        <span>${def.name}</span>
      </div>
      <span data-mlv class="module-lv"></span>
    </div>
    <div data-mdesc class="module-desc"></div>
    <div data-mmats class="upg-mats hidden"></div>
    <div class="module-actions">
      <button data-mequip type="button" class="btn-ghost module-equip-btn">装備する</button>
      <button data-mupg type="button" class="btn-ghost module-upg-btn">強化</button>
    </div>
  `;
  moduleGridEl.appendChild(card);
  moduleUi[def.id] = {
    card,
    lvEl: card.querySelector<HTMLElement>('[data-mlv]')!,
    descEl: card.querySelector<HTMLElement>('[data-mdesc]')!,
    matsEl: card.querySelector<HTMLElement>('[data-mmats]')!,
    equipBtn: card.querySelector<HTMLButtonElement>('[data-mequip]')!,
    upgBtn: card.querySelector<HTMLButtonElement>('[data-mupg]')!
  };
}

function renderModuleModal(hud: HudSnapshot, state: GameState): void {
  const unlockedCount = MODULE_DEFS.filter((d) => (state.modules[d.id] ?? 0) > 0).length;
  moduleModalSummaryEl.innerHTML = `
    <span>装備中: <strong>${hud.equippedModuleName}</strong></span>
    <span>解放済: <strong>${unlockedCount}/${MODULE_DEFS.length} 種</strong></span>
    <span>所持CR: <strong class="stat-credits">${formatNumber(hud.credits)}</strong></span>
    <span>装甲片: <strong style="color:#93c5fd">${formatNumber(hud.materials.alloy)}</strong></span>
    <span>量子コア: <strong style="color:#d8b4fe">${formatNumber(hud.materials.quantum)}</strong></span>
    <span>プラズマ: <strong style="color:#fdba74">${formatNumber(hud.materials.plasma)}</strong></span>
    <span>クロノ: <strong style="color:#67e8f9">${formatNumber(hud.materials.chrono)}</strong></span>
    <span>星核: <strong style="color:#fda4af">${formatNumber(hud.materials.starcore)}</strong></span>
  `;

  for (const def of MODULE_DEFS) {
    const ui = moduleUi[def.id];
    const lv = state.modules[def.id] ?? 0;
    const isUnlocked = lv > 0;
    const isEquipped = state.equippedModule === def.id;
    const isMax = lv >= def.max;

    ui.card.classList.toggle('is-equipped', isEquipped);
    ui.lvEl.textContent = !isUnlocked ? '未解放' : isMax ? 'MAX' : `Lv.${lv}/${def.max}`;
    ui.descEl.textContent = def.describe(lv);

    ui.equipBtn.classList.toggle('is-equipped', isEquipped);
    ui.equipBtn.disabled = !isUnlocked || isEquipped;
    ui.equipBtn.textContent = isEquipped ? '装備中' : isUnlocked ? '装備する' : '未解放';

    if (isMax) {
      ui.upgBtn.disabled = true;
      ui.upgBtn.textContent = '最大強化';
      ui.matsEl.classList.add('hidden');
    } else {
      const crCost = getModuleCreditCost(def, lv);
      const matCost = getModuleMaterialCost(def.id, lv);
      const canMat = MATERIAL_IDS.every((mid) => hud.materials[mid] >= matCost[mid]);
      const canBuy = hud.credits >= crCost && canMat;

      ui.upgBtn.disabled = !canBuy;
      ui.upgBtn.textContent = `${isUnlocked ? '強化' : '解放'} (${formatNumber(crCost)} CR)`;

      const reqMids = MATERIAL_IDS.filter((mid) => matCost[mid] > 0);
      if (reqMids.length > 0) {
        ui.matsEl.classList.remove('hidden');
        const nextHtml = reqMids
          .map((mid) => {
            const have = hud.materials[mid];
            const need = matCost[mid];
            const ok = have >= need;
            const meta = MATERIAL_META[mid];
            return `<span class="req-pill ${ok ? 'ok' : 'lack'}" style="--mat-color:${meta.color}">${meta.shortName} ${have}/${need}</span>`;
          })
          .join('');
        if (ui.matsEl.innerHTML !== nextHtml) {
          ui.matsEl.innerHTML = nextHtml;
        }
      } else {
        ui.matsEl.classList.add('hidden');
      }
    }
  }
}

const BONUS_KIND_COLORS: Record<AchievementDef['bonusKind'], string> = {
  power: '#fb7185',
  credit: '#facc15',
  drop: '#38bdf8',
  dm: '#c084fc',
  defense: '#34d399'
};

function renderAchModal(state: GameState): void {
  const sig = JSON.stringify({
    name: state.commanderName,
    a: state.achievements,
    hw: state.highestWave,
    sc: state.highestSectorCleared,
    st: state.achievementStats,
    c: state.codex.maxCannonTier,
    d: state.codex.maxDroneTier,
    s: state.codex.maxShieldTier,
    dm: state.totalDarkMatter
  });
  if (sig === lastAchSignature) return;
  lastAchSignature = sig;

  const unlockedSet = new Set(state.achievements);
  const count = state.achievements.length;
  const total = ACHIEVEMENT_DEFS.length;
  const rank = getCommanderRank(count);
  const nextRank = COMMANDER_RANKS.find((r) => r.level === rank.level + 1) ?? null;
  const mults = getAchievementMultipliers(state.achievements);

  const pctToNext =
    rank.nextCount !== null
      ? Math.max(0, Math.min(100, ((count - rank.minCount) / Math.max(1, rank.nextCount - rank.minCount)) * 100))
      : 100;

  achRankBannerEl.innerHTML = `
    <div class="ach-rank-main">
      <div class="tcc-commander-row">
        <span class="tcc-commander-name">${escapeHtml(state.commanderName)}</span>
        <button type="button" class="btn-inline-edit" data-open-name-edit>✎ 司令官名変更</button>
      </div>
      <div class="ach-rank-badge" style="--rank-color:${rank.color}">${rank.enTitle}</div>
      <div class="ach-rank-title" style="color:${rank.color}">${rank.title}</div>
      <div class="ach-rank-sub">
        ${
          rank.nextCount !== null && nextRank
            ? `次の昇格「${nextRank.title}」まであと <strong>${rank.nextCount - count}</strong> 勲章`
            : '最高位「伝説の星間元帥」に到達！'
        }
      </div>
    </div>
    <div class="ach-rank-progress">
      <div class="ach-rank-count"><strong>${count}</strong> / ${total}</div>
      <div class="progress-bar"><div class="progress-fill ach-rank-fill" style="width:${pctToNext}%;background:${rank.color}"></div></div>
    </div>
  `;
  achRankBannerEl.querySelector('[data-open-name-edit]')?.addEventListener('click', () => {
    setSettingsOpen(true);
    inputCommanderName.focus();
  });

  achBonusSummaryEl.innerHTML = `
    <span>全火力: <strong>+${Math.round((mults.powerMult - 1) * 100)}%</strong></span>
    <span>獲得CR: <strong>+${Math.round((mults.creditMult - 1) * 100)}%</strong></span>
    <span>素材ドロップ: <strong>+${Math.round((mults.dropMult - 1) * 100)}%</strong></span>
    <span>転生DM: <strong>+${Math.round((mults.dmMult - 1) * 100)}%</strong></span>
    <span>防衛・装甲: <strong>+${Math.round((mults.defenseMult - 1) * 100)}%</strong></span>
  `;

  achGridEl.innerHTML = ACHIEVEMENT_DEFS.map((def) => {
    const unlocked = unlockedSet.has(def.id);
    const kindLabel = BONUS_KIND_LABELS[def.bonusKind];
    const kindColor = BONUS_KIND_COLORS[def.bonusKind];
    return `
      <div class="ach-card ${unlocked ? 'is-unlocked' : ''}" style="--ach-color:${kindColor}">
        <div class="ach-card-head">
          <span class="ach-card-title">${unlocked ? '🎖 ' : '🔒 '}${def.name}</span>
          <span class="ach-bonus-pill">${kindLabel} +${Math.round(def.bonusValue * 100)}%</span>
        </div>
        <div class="ach-card-desc">${def.desc}</div>
        <div class="ach-card-foot">
          <span class="ach-prog">${unlocked ? '獲得済み' : '未達成'}</span>
          <span class="ach-status">${unlocked ? 'UNLOCKED' : 'LOCKED'}</span>
        </div>
      </div>
    `;
  }).join('');
}

function showAchievementToast(def: AchievementDef): void {
  achToastQueue.push(def);
  if (achToastTimer !== null) return;
  const pump = (): void => {
    const next = achToastQueue.shift();
    if (!next) {
      achToastEl.classList.add('hidden');
      achToastTimer = null;
      return;
    }
    const kindLabel = BONUS_KIND_LABELS[next.bonusKind];
    const kindColor = BONUS_KIND_COLORS[next.bonusKind];
    achToastEl.innerHTML = `
      <div class="ach-toast-icon">🎖</div>
      <div class="ach-toast-body">
        <div class="ach-toast-kicker">戦功達成！</div>
        <div class="ach-toast-title">${next.name}</div>
        <div class="ach-toast-bonus" style="color:${kindColor}">${kindLabel} +${Math.round(next.bonusValue * 100)}%（永続）</div>
      </div>
    `;
    achToastEl.classList.remove('hidden');
    achToastTimer = window.setTimeout(() => {
      achToastEl.classList.add('hidden');
      window.setTimeout(pump, 260);
    }, 3600);
  };
  pump();
}

function setDrawerOpen(open: boolean): void {
  if (open) {
    if (isStatsOpen) setStatsOpen(false);
    if (isCodexOpen) setCodexOpen(false);
    if (isDmOpen) setDmOpen(false);
    if (isModulesOpen) setModulesOpen(false);
    if (isAchOpen) setAchOpen(false);
    if (isSettingsOpen) setSettingsOpen(false);
  }
  isDrawerOpen = open;
  sideCardEl.classList.toggle('is-drawer-open', open);
  dockUpgrades.classList.toggle('is-active', open);
}

function setModuleTab(tab: 'modules' | 'gacha' | 'chips' | 'skins'): void {
  activeModuleTab = tab;
  tabBtnModules.classList.toggle('is-active', tab === 'modules');
  tabBtnGacha.classList.toggle('is-active', tab === 'gacha');
  tabBtnChips.classList.toggle('is-active', tab === 'chips');
  tabBtnSkins.classList.toggle('is-active', tab === 'skins');
  tabPanelModules.classList.toggle('hidden', tab !== 'modules');
  tabPanelGacha.classList.toggle('hidden', tab !== 'gacha');
  tabPanelChips.classList.toggle('hidden', tab !== 'chips');
  tabPanelSkins.classList.toggle('hidden', tab !== 'skins');
  if (tab === 'skins' && latestState) {
    lastSkinSignature = '';
    renderSkinTab(latestState);
  } else if (tab === 'gacha' && latestHud && latestState) {
    lastGachaSignature = '';
    renderGachaTab(latestHud, latestState);
  } else if (tab === 'chips' && latestState) {
    lastChipsSignature = '';
    renderChipsTab(latestState);
  }
}

const RARITY_ORDER: Record<ChipRarity, number> = { SSR: 4, SR: 3, R: 2, N: 1 };

function formatStars(star: number): string {
  if (star <= 0) return '未所持';
  return '★'.repeat(star) + '☆'.repeat(Math.max(0, 5 - star));
}

function renderGachaTab(hud: HudSnapshot, state: GameState): void {
  const g = state.gacha;
  const ownedCount = getChipOwnedCount(g);
  const sig = JSON.stringify({
    tk: g.coreTickets,
    cr: g.coreCrystals,
    pt: g.pity,
    tp: g.totalPulls,
    oc: ownedCount,
    ch: g.chips,
    dm: state.darkMatter,
    m: hud.materials
  });
  if (sig === lastGachaSignature) return;
  lastGachaSignature = sig;

  const pityRemain = Math.max(1, GACHA_PITY_MAX - g.pity);
  const pityPct = Math.min(100, (g.pity / GACHA_PITY_MAX) * 100);

  gachaStatusBar.innerHTML = `
    <span>🎟 補給券: <strong style="color:#facc15">${formatNumber(g.coreTickets)} 枚</strong></span>
    <span>💎 コア結晶: <strong style="color:#c084fc">${formatNumber(g.coreCrystals)}</strong></span>
    <span>✦ 所持DM: <strong class="stat-dm">${formatNumber(state.darkMatter)}</strong></span>
    <span>🧩 チップ図鑑: <strong>${ownedCount}/${CHIP_DEFS.length}</strong></span>
    <span>累計ガチャ: <strong>${formatNumber(g.totalPulls)} 回</strong></span>
  `;

  gachaBannerBox.innerHTML = `
    <div class="gacha-banner-head">
      <div>
        <div class="gacha-banner-kicker">ORBITAL CORE CAPSULE</div>
        <div class="gacha-banner-title">軌道コア・カプセル（全18種 戦術AIチップ）</div>
        <div class="gacha-banner-rates">
          排出率: <strong style="color:#facc15">SSR 3%</strong> / <strong style="color:#c084fc">SR 15%</strong> / <strong style="color:#38bdf8">R 37%</strong> / <span>N 45%</span>
          （10連10枠目は <strong>SR以上確定</strong>・重複で★1→★5限界突破）
        </div>
      </div>
      <div class="gacha-pity-box">
        <div class="gacha-pity-label">SSR確定天井まで あと <strong>${pityRemain}</strong> 回</div>
        <div class="progress-bar"><div class="progress-fill gacha-pity-fill" style="width:${pityPct}%"></div></div>
        <div class="gacha-pity-sub">天井時は未所持SSRを優先排出</div>
      </div>
    </div>
  `;

  const canTk1 = canAffordGachaPull(state, 'ticket', 1);
  const canTk10 = canAffordGachaPull(state, 'ticket', 10);
  const canMat1 = canAffordGachaPull(state, 'material', 1);
  const canMat10 = canAffordGachaPull(state, 'material', 10);
  const canDm1 = canAffordGachaPull(state, 'dm', 1);
  const canDm10 = canAffordGachaPull(state, 'dm', 10);

  gachaPullGrid.innerHTML = `
    <div class="gacha-pay-card is-ticket">
      <div class="gacha-pay-title">🎟 コア補給券で引く</div>
      <div class="gacha-pay-desc">ボス・UFO・流星群・共振域・異常体・放置報酬で獲得</div>
      <div class="gacha-pay-btns">
        <button type="button" class="btn-primary gacha-pull-btn" data-gacha-method="ticket" data-gacha-count="1" ${canTk1 ? '' : 'disabled'}>
          <span>1回引く</span><small>補給券 ×1</small>
        </button>
        <button type="button" class="btn-primary gacha-pull-btn is-ten" data-gacha-method="ticket" data-gacha-count="10" ${canTk10 ? '' : 'disabled'}>
          <span>10連引く</span><small>補給券 ×10 (SR+確定)</small>
        </button>
      </div>
    </div>

    <div class="gacha-pay-card is-material">
      <div class="gacha-pay-title">🔩 余剰素材でカプセル製造</div>
      <div class="gacha-pay-desc">1回: 装甲${GACHA_MAT_COST_1.alloy} / 量子${GACHA_MAT_COST_1.quantum} / プラズマ${GACHA_MAT_COST_1.plasma} / クロノ${GACHA_MAT_COST_1.chrono}（10連は10%OFF）</div>
      <div class="gacha-pay-btns">
        <button type="button" class="btn-ghost gacha-pull-btn" data-gacha-method="material" data-gacha-count="1" ${canMat1 ? '' : 'disabled'}>
          <span>1回製造</span><small>素材セット ×1</small>
        </button>
        <button type="button" class="btn-ghost gacha-pull-btn is-ten" data-gacha-method="material" data-gacha-count="10" ${canMat10 ? '' : 'disabled'}>
          <span>10連製造</span><small>装甲${GACHA_MAT_COST_10.alloy}/量子${GACHA_MAT_COST_10.quantum}/プ${GACHA_MAT_COST_10.plasma}/ク${GACHA_MAT_COST_10.chrono}</small>
        </button>
      </div>
    </div>

    <div class="gacha-pay-card is-dm">
      <div class="gacha-pay-title">✦ ダークマターで即時展開</div>
      <div class="gacha-pay-desc">所持DMのみ消費（累計DM火力倍率は下がりません・10連10%OFF）</div>
      <div class="gacha-pay-btns">
        <button type="button" class="btn-ghost gacha-pull-btn" data-gacha-method="dm" data-gacha-count="1" ${canDm1 ? '' : 'disabled'}>
          <span>1回引く</span><small>${GACHA_DM_COST_1} DM</small>
        </button>
        <button type="button" class="btn-ghost gacha-pull-btn is-ten" data-gacha-method="dm" data-gacha-count="10" ${canDm10 ? '' : 'disabled'}>
          <span>10連引く</span><small>${GACHA_DM_COST_10} DM (SR+確定)</small>
        </button>
      </div>
    </div>
  `;

  const exchangeList = CHIP_DEFS.filter((d) => d.rarity === 'SSR' || d.rarity === 'SR').sort(
    (a, b) => RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity]
  );
  gachaExchangeGrid.innerHTML = exchangeList
    .map((def) => {
      const star = g.chips[def.id] ?? 0;
      const cost = def.rarity === 'SSR' ? CRYSTAL_EXCHANGE_SSR : CRYSTAL_EXCHANGE_SR;
      const isMax = star >= 5;
      const canBuy = !isMax && g.coreCrystals >= cost;
      const color = RARITY_COLOR[def.rarity];
      return `
        <div class="gacha-ex-card rarity-${def.rarity}" style="--rarity-color:${color}">
          <div class="gacha-ex-head">
            <span class="rarity-pill">${def.rarity}</span>
            <span class="chip-slot-pill">${CHIP_SLOT_LABELS[def.slot]}</span>
            <span class="chip-star-text">${formatStars(star)}</span>
          </div>
          <div class="gacha-ex-name">${def.name}</div>
          <div class="gacha-ex-desc">${def.describe(Math.max(1, star))}</div>
          <button type="button" class="btn-ghost gacha-ex-btn" data-exchange-chip="${def.id}" ${canBuy ? '' : 'disabled'}>
            ${isMax ? '★5 完凸済み' : `💎 ${cost} で交換`}
          </button>
        </div>
      `;
    })
    .join('');
}

function showGachaRevealResults(): void {
  if (gachaRevealTimer !== null) {
    window.clearTimeout(gachaRevealTimer);
    gachaRevealTimer = null;
  }
  gachaRevealStage.classList.add('hidden');
  gachaRevealResults.classList.remove('hidden');
  btnGachaSkip.classList.add('hidden');
  btnGachaClose.classList.remove('hidden');

  const isSingle = pendingGachaResults.length === 1;
  gachaRevealResults.classList.toggle('is-single', isSingle);
  gachaRevealResults.innerHTML = pendingGachaResults
    .map((r, idx) => {
      const def = CHIP_DEF_MAP[r.chipId];
      const color = RARITY_COLOR[r.rarity];
      const statusBadge = r.isNew
        ? '<span class="reveal-tag is-new">NEW!</span>'
        : r.crystalsGained > 0
          ? `<span class="reveal-tag is-crystal">💎 +${r.crystalsGained}結晶</span>`
          : `<span class="reveal-tag is-up">★${Math.max(1, r.newStar - 1)}→★${r.newStar}</span>`;
      const extraTag = r.wasPity
        ? '<span class="reveal-tag is-pity">天井確定</span>'
        : r.overclockUpgrade
          ? '<span class="reveal-tag is-oc">⚡昇格!</span>'
          : '';
      return `
        <div class="reveal-card rarity-${r.rarity}" style="--rarity-color:${color};animation-delay:${idx * 45}ms">
          <div class="reveal-card-top">
            <span class="rarity-pill">${r.rarity}</span>
            <span class="chip-slot-pill">${CHIP_SLOT_LABELS[def.slot]}</span>
          </div>
          <div class="reveal-card-name">${def.name}</div>
          <div class="reveal-card-tags">${statusBadge}${extraTag}</div>
          <div class="reveal-card-desc">${def.describe(r.newStar)}</div>
        </div>
      `;
    })
    .join('');
}

function openGachaReveal(results: ChipRollResult[]): void {
  pendingGachaResults = results;
  isGachaRevealOpen = true;
  gachaRevealModal.classList.remove('hidden');
  gachaRevealStage.classList.remove('hidden');
  gachaRevealResults.classList.add('hidden');
  btnGachaSkip.classList.remove('hidden');
  btnGachaClose.classList.add('hidden');

  const best = results.reduce<ChipRarity>(
    (acc, r) => (RARITY_ORDER[r.rarity] > RARITY_ORDER[acc] ? r.rarity : acc),
    'N'
  );
  const hasUpgrade = results.some((r) => r.overclockUpgrade);
  const beamColor = RARITY_COLOR[best];
  const label =
    best === 'SSR'
      ? '✦ GOLDEN SIGNAL DETECTED — SSR!! ✦'
      : best === 'SR'
        ? '⚡ HIGH-ENERGY CORE — SR! ⚡'
        : best === 'R'
          ? '◆ TACTICAL CORE DEPLOYED — R'
          : '● ORBITAL CORE CAPSULE OPEN';

  gachaRevealStage.innerHTML = `
    <div class="capsule-beam" style="--beam-color:${beamColor}"></div>
    <div class="capsule-pod" style="--beam-color:${beamColor}"></div>
    <div class="capsule-label" style="color:${beamColor}">${label}</div>
    ${hasUpgrade ? '<div class="capsule-upgrade-flash">⚡ OVERCLOCK UPGRADE!! ⚡</div>' : ''}
  `;

  if (gachaRevealTimer !== null) window.clearTimeout(gachaRevealTimer);
  gachaRevealTimer = window.setTimeout(() => {
    showGachaRevealResults();
  }, best === 'SSR' ? 1250 : 950);
}

function closeGachaReveal(): void {
  if (gachaRevealTimer !== null) {
    window.clearTimeout(gachaRevealTimer);
    gachaRevealTimer = null;
  }
  isGachaRevealOpen = false;
  gachaRevealModal.classList.add('hidden');
}

function renderChipsTab(state: GameState): void {
  const g = state.gacha;
  const sig = JSON.stringify({
    ch: g.chips,
    eq: g.equippedChips,
    f: activeChipFilter
  });
  if (sig === lastChipsSignature) return;
  lastChipsSignature = sig;

  const ownedCount = getChipOwnedCount(g);
  const bonuses = getChipBonuses(g);
  const basePct = ownedCount;
  const m6 = ownedCount >= 6;
  const m12 = ownedCount >= 12;
  const m18 = ownedCount >= 18;

  chipsBonusSummary.innerHTML = `
    <span>所持種類: <strong>${ownedCount}/${CHIP_DEFS.length}</strong>（全項目 +${basePct}%）</span>
    <span>6種報酬: <strong class="${m6 ? 'stat-credits' : ''}">${m6 ? '✓ 達成 (+3% 火力/CR)' : '未達成'}</strong></span>
    <span>12種報酬: <strong class="${m12 ? 'stat-credits' : ''}">${m12 ? '✓ 達成 (+5% 防衛/Drop)' : '未達成'}</strong></span>
    <span>18種報酬: <strong class="${m18 ? 'stat-credits' : ''}">${m18 ? '✓ 達成 (+5% 攻防 / +8% DM)' : '未達成'}</strong></span>
    <span>総合火力補正: <strong>×${bonuses.flagshipPowerMult.toFixed(2)}</strong></span>
  `;

  const slots: ChipSlot[] = ['flagship', 'drone', 'defense'];
  chipsSlotsRow.innerHTML = slots
    .map((slot) => {
      const eqId = g.equippedChips[slot];
      const def = eqId ? CHIP_DEF_MAP[eqId] : null;
      const star = eqId ? (g.chips[eqId] ?? 1) : 0;
      const color = def ? RARITY_COLOR[def.rarity] : '#475569';
      return `
        <div class="chip-slot-card ${def ? `rarity-${def.rarity}` : 'is-empty'}" style="--rarity-color:${color}">
          <div class="chip-slot-head">
            <span class="chip-slot-title">${CHIP_SLOT_LABELS[slot]}スロット</span>
            ${def ? `<span class="rarity-pill">${def.rarity}</span>` : '<span class="chip-empty-tag">空き</span>'}
          </div>
          ${
            def
              ? `
                <div class="chip-slot-name">${def.name} <span class="chip-star-text">${formatStars(star)}</span></div>
                <div class="chip-slot-desc">${def.describe(star)}</div>
                <button type="button" class="btn-ghost chip-unequip-btn" data-unequip-slot="${slot}">外す</button>
              `
              : '<div class="chip-slot-desc">下の所持チップから1つ装備できます</div>'
          }
        </div>
      `;
    })
    .join('');

  const filtered = CHIP_DEFS.filter((d) => activeChipFilter === 'all' || d.slot === activeChipFilter).sort((a, b) => {
    const ownedA = (g.chips[a.id] ?? 0) > 0 ? 1 : 0;
    const ownedB = (g.chips[b.id] ?? 0) > 0 ? 1 : 0;
    if (ownedA !== ownedB) return ownedB - ownedA;
    return RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
  });

  chipsGrid.innerHTML = filtered
    .map((def) => {
      const star = g.chips[def.id] ?? 0;
      const owned = star > 0;
      const equipped = g.equippedChips[def.slot] === def.id;
      const color = RARITY_COLOR[def.rarity];
      return `
        <div class="chip-card rarity-${def.rarity} ${owned ? '' : 'is-locked'} ${equipped ? 'is-equipped' : ''}" style="--rarity-color:${color}">
          <div class="chip-card-head">
            <span class="rarity-pill">${def.rarity}</span>
            <span class="chip-slot-pill">${CHIP_SLOT_LABELS[def.slot]}</span>
            <span class="chip-star-text">${formatStars(star)}</span>
          </div>
          <div class="chip-card-name">${def.name}</div>
          <div class="chip-card-desc">${def.describe(Math.max(1, star))}</div>
          <button type="button" class="btn-ghost chip-equip-btn ${equipped ? 'is-equipped' : ''}" data-equip-chip="${def.id}" ${!owned || equipped ? 'disabled' : ''}>
            ${equipped ? '★ 装備中' : owned ? '装備する' : '未所持'}
          </button>
        </div>
      `;
    })
    .join('');
}

function renderSkinTab(state: GameState): void {
  const sig = JSON.stringify({
    h: state.flagshipHull,
    p: state.flagshipPalette,
    t: state.cannonTier,
    hw: state.highestWave,
    sc: state.highestSectorCleared,
    a: state.achievements.length,
    pr: state.achievementStats.totalPrestiges,
    dm: state.totalDarkMatter,
    ufo: state.codex.kills.ufo ?? 0
  });
  if (sig === lastSkinSignature) return;
  lastSkinSignature = sig;

  const colors = resolveFlagshipColors(state.flagshipPalette, state.cannonTier, performance.now() / 1000);
  const activeHullDef = FLAGSHIP_HULL_DEFS.find((h) => h.id === state.flagshipHull) ?? FLAGSHIP_HULL_DEFS[0];
  const activePalDef = FLAGSHIP_PALETTE_DEFS.find((p) => p.id === state.flagshipPalette) ?? FLAGSHIP_PALETTE_DEFS[0];
  const activeSprite = FLAGSHIP_HULL_SPRITES[state.flagshipHull] ?? FLAGSHIP_HULL_SPRITES.aegis;

  skinPreviewBox.innerHTML = `
    <div class="skin-preview-sprite" style="--preview-glow:${colors.frame}">
      ${renderSpriteSvg(activeSprite, colors.frame, colors.core, false)}
    </div>
    <div class="skin-preview-info">
      <div class="skin-preview-title">${activeHullDef.name} × ${activePalDef.name}</div>
      <div class="skin-preview-sub">${activeHullDef.desc}</div>
      <div class="skin-preview-sub">戦闘中の旗艦・レーザー・タイトル画面に即時反映されます</div>
    </div>
  `;

  skinHullGrid.innerHTML = FLAGSHIP_HULL_DEFS.map((def) => {
    const unlocked = def.isUnlocked(state);
    const selected = state.flagshipHull === def.id;
    const svg = renderSpriteSvg(FLAGSHIP_HULL_SPRITES[def.id], colors.frame, colors.core, !unlocked);
    return `
      <button type="button" class="skin-card ${selected ? 'is-selected' : ''}" data-hull-id="${def.id}" ${unlocked ? '' : 'disabled'}>
        <div class="skin-card-head">
          <div class="skin-mini-icon">${svg}</div>
          <div class="skin-card-name">${unlocked ? def.name : '???'}</div>
        </div>
        <div class="skin-card-desc">${unlocked ? def.desc : `解放条件: ${def.unlockText}`}</div>
        <div class="skin-card-foot">${selected ? '★ 装備中' : unlocked ? 'クリックで変更' : `🔒 ${def.unlockText}`}</div>
      </button>
    `;
  }).join('');

  skinPaletteGrid.innerHTML = FLAGSHIP_PALETTE_DEFS.map((def) => {
    const unlocked = def.isUnlocked(state);
    const selected = state.flagshipPalette === def.id;
    const swatchBg =
      def.id === 'prism'
        ? 'linear-gradient(135deg, #f43f5e, #facc15, #34d399, #38bdf8, #a855f7)'
        : `linear-gradient(135deg, ${def.frame} 55%, ${def.core} 100%)`;
    return `
      <button type="button" class="skin-card ${selected ? 'is-selected' : ''}" data-palette-id="${def.id}" ${unlocked ? '' : 'disabled'}>
        <div class="skin-card-head">
          <div class="skin-swatch" style="background:${unlocked ? swatchBg : '#334155'}"></div>
          <div class="skin-card-name">${unlocked ? def.name : '???'}</div>
        </div>
        <div class="skin-card-desc">${unlocked ? def.desc : `解放条件: ${def.unlockText}`}</div>
        <div class="skin-card-foot">${selected ? '★ 装備中' : unlocked ? 'クリックで変更' : `🔒 ${def.unlockText}`}</div>
      </button>
    `;
  }).join('');
}

function setStatsOpen(open: boolean): void {
  if (open && isDrawerOpen) setDrawerOpen(false);
  if (open && isCodexOpen) setCodexOpen(false);
  if (open && isDmOpen) setDmOpen(false);
  if (open && isModulesOpen) setModulesOpen(false);
  if (open && isAchOpen) setAchOpen(false);
  if (open && isSettingsOpen) setSettingsOpen(false);
  isStatsOpen = open;
  statsModalEl.classList.toggle('hidden', !open);
  btnStatsModal.classList.toggle('is-active', open);
  dockStats.classList.toggle('is-active', open);
  if (open && latestHud) {
    renderStatsModal(latestHud);
  }
}

function setCodexOpen(open: boolean): void {
  if (open && isDrawerOpen) setDrawerOpen(false);
  if (open && isStatsOpen) setStatsOpen(false);
  if (open && isDmOpen) setDmOpen(false);
  if (open && isModulesOpen) setModulesOpen(false);
  if (open && isAchOpen) setAchOpen(false);
  if (open && isSettingsOpen) setSettingsOpen(false);
  isCodexOpen = open;
  codexModalEl.classList.toggle('hidden', !open);
  btnCodex.classList.toggle('is-active', open);
  dockCodex.classList.toggle('is-active', open);
  if (open && latestHud && latestState) {
    lastCodexSignature = '';
    renderCodexModal(latestHud, latestState);
  }
}

function setDmOpen(open: boolean): void {
  if (open && isDrawerOpen) setDrawerOpen(false);
  if (open && isStatsOpen) setStatsOpen(false);
  if (open && isCodexOpen) setCodexOpen(false);
  if (open && isModulesOpen) setModulesOpen(false);
  if (open && isAchOpen) setAchOpen(false);
  if (open && isSettingsOpen) setSettingsOpen(false);
  isDmOpen = open;
  dmModalEl.classList.toggle('hidden', !open);
  btnDmLab.classList.toggle('is-active', open);
  dockDm.classList.toggle('is-active', open);
  if (open && latestHud && latestState) {
    renderDmModal(latestHud, latestState);
  }
}

function setModulesOpen(open: boolean): void {
  if (open && isDrawerOpen) setDrawerOpen(false);
  if (open && isStatsOpen) setStatsOpen(false);
  if (open && isCodexOpen) setCodexOpen(false);
  if (open && isDmOpen) setDmOpen(false);
  if (open && isAchOpen) setAchOpen(false);
  if (open && isSettingsOpen) setSettingsOpen(false);
  isModulesOpen = open;
  moduleModalEl.classList.toggle('hidden', !open);
  btnModules.classList.toggle('is-active', open);
  dockModules.classList.toggle('is-active', open);
  if (open && latestHud && latestState) {
    renderModuleModal(latestHud, latestState);
    if (activeModuleTab === 'skins') {
      lastSkinSignature = '';
      renderSkinTab(latestState);
    } else if (activeModuleTab === 'gacha') {
      lastGachaSignature = '';
      renderGachaTab(latestHud, latestState);
    } else if (activeModuleTab === 'chips') {
      lastChipsSignature = '';
      renderChipsTab(latestState);
    }
  }
}

function setAchOpen(open: boolean): void {
  if (open && isDrawerOpen) setDrawerOpen(false);
  if (open && isStatsOpen) setStatsOpen(false);
  if (open && isCodexOpen) setCodexOpen(false);
  if (open && isDmOpen) setDmOpen(false);
  if (open && isModulesOpen) setModulesOpen(false);
  if (open && isSettingsOpen) setSettingsOpen(false);
  isAchOpen = open;
  achModalEl.classList.toggle('hidden', !open);
  btnAchievements.classList.toggle('is-active', open);
  dockAch.classList.toggle('is-active', open);
  if (open && latestState) {
    lastAchSignature = '';
    renderAchModal(latestState);
  }
}

function clearImportPreview(): void {
  pendingImportState = null;
  importPreviewEl.classList.add('hidden');
  importErrorEl.classList.add('hidden');
  importWarnEl.classList.add('hidden');
}

function setSettingsOpen(open: boolean): void {
  if (open && isDrawerOpen) setDrawerOpen(false);
  if (open && isStatsOpen) setStatsOpen(false);
  if (open && isCodexOpen) setCodexOpen(false);
  if (open && isDmOpen) setDmOpen(false);
  if (open && isModulesOpen) setModulesOpen(false);
  if (open && isAchOpen) setAchOpen(false);
  isSettingsOpen = open;
  settingsModalEl.classList.toggle('hidden', !open);
  btnSettings.classList.toggle('is-active', open);
  if (open) {
    inputCommanderName.value = game.getStateSnapshot().commanderName;
    commanderNameFeedbackEl.classList.add('hidden');
  } else {
    exportFeedbackEl.classList.add('hidden');
    commanderNameFeedbackEl.classList.add('hidden');
    clearImportPreview();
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

btnDmLab.addEventListener('click', () => setDmOpen(!isDmOpen));
btnCloseDm.addEventListener('click', () => setDmOpen(false));
dmModalEl.addEventListener('click', (e) => {
  if (e.target === dmModalEl) setDmOpen(false);
});

btnModules.addEventListener('click', () => setModulesOpen(!isModulesOpen));
btnCloseModules.addEventListener('click', () => setModulesOpen(false));
moduleModalEl.addEventListener('click', (e) => {
  if (e.target === moduleModalEl) setModulesOpen(false);
});

btnAchievements.addEventListener('click', () => setAchOpen(!isAchOpen));
btnCloseAch.addEventListener('click', () => setAchOpen(false));
achModalEl.addEventListener('click', (e) => {
  if (e.target === achModalEl) setAchOpen(false);
});

btnSettings.addEventListener('click', () => setSettingsOpen(!isSettingsOpen));
btnCloseSettings.addEventListener('click', () => setSettingsOpen(false));
settingsModalEl.addEventListener('click', (e) => {
  if (e.target === settingsModalEl) setSettingsOpen(false);
});

dockUpgrades.addEventListener('click', () => setDrawerOpen(!isDrawerOpen));
btnCloseDrawer.addEventListener('click', () => setDrawerOpen(false));
dockAch.addEventListener('click', () => setAchOpen(!isAchOpen));
dockModules.addEventListener('click', () => setModulesOpen(!isModulesOpen));
dockDm.addEventListener('click', () => setDmOpen(!isDmOpen));
dockCodex.addEventListener('click', () => setCodexOpen(!isCodexOpen));
dockStats.addEventListener('click', () => setStatsOpen(!isStatsOpen));

tabBtnModules.addEventListener('click', () => setModuleTab('modules'));
tabBtnGacha.addEventListener('click', () => setModuleTab('gacha'));
tabBtnChips.addEventListener('click', () => setModuleTab('chips'));
tabBtnSkins.addEventListener('click', () => setModuleTab('skins'));

gachaPullGrid.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-gacha-method]');
  if (!btn || btn.disabled) return;
  const method = btn.dataset.gachaMethod as GachaPayMethod | undefined;
  const count = btn.dataset.gachaCount === '10' ? 10 : 1;
  if (!method) return;
  const results = game.pullGacha(method, count);
  if (results && results.length > 0) {
    lastGachaSignature = '';
    lastChipsSignature = '';
    openGachaReveal(results);
  }
});

gachaExchangeGrid.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-exchange-chip]');
  if (!btn || btn.disabled) return;
  const chipId = btn.dataset.exchangeChip as ChipId | undefined;
  if (!chipId) return;
  const prevStar = latestState?.gacha.chips[chipId] ?? 0;
  const ok = game.exchangeChip(chipId);
  if (ok) {
    lastGachaSignature = '';
    lastChipsSignature = '';
    const def = CHIP_DEF_MAP[chipId];
    const newStar = Math.min(5, prevStar + 1);
    openGachaReveal([
      {
        chipId,
        rarity: def.rarity,
        slot: def.slot,
        isNew: prevStar === 0,
        newStar,
        crystalsGained: 0,
        wasPity: false,
        overclockUpgrade: false
      }
    ]);
  }
});

chipsSlotsRow.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-unequip-slot]');
  const slot = btn?.dataset.unequipSlot as ChipSlot | undefined;
  if (!slot) return;
  game.unequipChip(slot);
  lastChipsSignature = '';
  if (latestState) renderChipsTab(latestState);
});

chipsFilterRow.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-chip-filter]');
  const filter = btn?.dataset.chipFilter as 'all' | ChipSlot | undefined;
  if (!filter) return;
  activeChipFilter = filter;
  chipsFilterRow.querySelectorAll<HTMLButtonElement>('[data-chip-filter]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.chipFilter === filter);
  });
  lastChipsSignature = '';
  if (latestState) renderChipsTab(latestState);
});

chipsGrid.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-equip-chip]');
  if (!btn || btn.disabled) return;
  const chipId = btn.dataset.equipChip as ChipId | undefined;
  if (!chipId) return;
  game.equipChip(chipId);
  lastChipsSignature = '';
  if (latestState) renderChipsTab(latestState);
});

btnGachaSkip.addEventListener('click', () => showGachaRevealResults());
btnGachaClose.addEventListener('click', () => closeGachaReveal());
gachaRevealModal.addEventListener('click', (e) => {
  if (e.target === gachaRevealModal && btnGachaClose && !btnGachaClose.classList.contains('hidden')) {
    closeGachaReveal();
  }
});
skinHullGrid.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-hull-id]');
  if (!btn || btn.disabled) return;
  const id = btn.dataset.hullId as GameState['flagshipHull'] | undefined;
  if (id) {
    game.setFlagshipHull(id);
    lastSkinSignature = '';
    if (latestState) renderSkinTab(latestState);
  }
});
skinPaletteGrid.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-palette-id]');
  if (!btn || btn.disabled) return;
  const id = btn.dataset.paletteId as GameState['flagshipPalette'] | undefined;
  if (id) {
    game.setFlagshipPalette(id);
    lastSkinSignature = '';
    if (latestState) renderSkinTab(latestState);
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (isGachaRevealOpen) {
      closeGachaReveal();
      return;
    }
    if (isDrawerOpen) setDrawerOpen(false);
    if (isStatsOpen) setStatsOpen(false);
    if (isCodexOpen) setCodexOpen(false);
    if (isDmOpen) setDmOpen(false);
    if (isModulesOpen) setModulesOpen(false);
    if (isAchOpen) setAchOpen(false);
    if (isSettingsOpen) setSettingsOpen(false);
    return;
  }
  const anyModalOpen = isStatsOpen || isCodexOpen || isDmOpen || isModulesOpen || isAchOpen || isSettingsOpen;
  if (isTitleOpen) {
    if (isTitleSetupOpen || document.activeElement === setupCommanderNameInput) return;
    if (!anyModalOpen && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      e.preventDefault();
      if (isFirstPlayMode) {
        openNewFleetSetup();
      } else {
        launchFromTitle();
      }
    }
    return;
  }
  if (anyModalOpen) return;
  if (e.code === 'Space' && !e.repeat) {
    e.preventDefault();
    game.triggerOrbitalBeam();
  } else if ((e.key === 'f' || e.key === 'F') && latestHud?.waveHold) {
    game.advanceToFrontier();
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
    const unitLabel = opt.kind === 'cannon' ? '連射' : opt.kind === 'drone' ? '機' : '枚';
    const title =
      opt.kind === 'cannon'
        ? 'マルチレーザー上位統合'
        : opt.kind === 'drone'
          ? 'ドローン上位統合'
          : '防衛ライン上位統合';
    const bonusText =
      opt.kind === 'cannon'
        ? '単発威力 ×5.2倍'
        : opt.kind === 'drone'
          ? '性能・HP ×5.2倍'
          : '耐久・回復 ×4.8倍';
    const subDesc =
      opt.kind === 'cannon'
        ? `${bonusText}（連射数が1に戻り再び7連射まで増設可能）`
        : `${bonusText}（T${opt.fromTier}枠が空いて再増設可能）`;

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
          <div class="upg-desc">${subDesc}</div>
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
      const wavePill =
        opt.requiredWave !== undefined
          ? (() => {
              const curW = opt.currentWave ?? hud.wave;
              const ok = curW >= opt.requiredWave;
              return `<span class="req-pill ${ok ? 'ok' : 'lack'}" style="--mat-color:#facc15">W${opt.requiredWave}到達 (現在W${curW})</span>`;
            })()
          : '';
      const matsHtml =
        wavePill +
        MATERIAL_IDS.filter((mid) => opt.materialCost[mid] > 0)
          .map((mid) => {
            const have = hud.materials[mid];
            const need = opt.materialCost[mid];
            const ok = have >= need;
            const meta = MATERIAL_META[mid];
            return `<span class="req-pill ${ok ? 'ok' : 'lack'}" style="--mat-color:${meta.color}">${meta.shortName} ${have}/${need}</span>`;
          })
          .join('');
      if (matsEl.innerHTML !== matsHtml) {
        matsEl.innerHTML = matsHtml;
      }
    }
  }
}

const TUTORIAL_STEPS = [
  {
    badge: 'TUTORIAL 1/6 (W1)',
    reward: '報酬 +120 CR',
    pc: '自動砲撃で進行中！左クリックで援護砲撃(3回)＆右パネルの「プラズマ砲」か「連射」を強化しよう',
    mobile: '自動砲撃で進行中！画面タップで援護砲撃(3回)＆下部「🔧強化」からプラズマ砲を強化しよう'
  },
  {
    badge: 'TUTORIAL 2/6 (W2)',
    reward: '報酬 +200 CR / 装甲片×4',
    pc: '敵弾を迎撃する「迎撃ドローン増設」を1機配備しよう（落下素材はカーソル通過で回収！）',
    mobile: '敵弾を迎撃する「迎撃ドローン増設」を1機配備しよう（落下素材は指でなぞって回収！）'
  },
  {
    badge: 'TUTORIAL 3/6 (W3)',
    reward: '報酬 +300 CR / 装甲片×4 / 量子×2',
    pc: '敵編隊が増えてきた！[Space] または「軌道レーザー発射」で敵弾ごと一気に薙ぎ払おう',
    mobile: '敵編隊が増えてきた！下部の「軌道レーザー発射」ボタンで一気に薙ぎ払おう'
  },
  {
    badge: 'TUTORIAL 4/6 (W4)',
    reward: '報酬 +500 CR / 装甲片×4 / 量子×2',
    pc: '戦力を拡張しよう！「マルチレーザー(2連射)」または「防衛ライン増設(2枚目)」を配備（右クリ即着弾も強力！）',
    mobile: '戦力を拡張しよう！「マルチレーザー」または「防衛ライン増設」を配備（長押しで即着弾スナイプ！）'
  },
  {
    badge: 'TUTORIAL 5/6 (W5)',
    reward: '報酬 +800 CR / 装甲片×4 / 量子×1',
    pc: '放置快適テク：上部「進行: 自動」で防衛周回、または右上の強化倍率「+10 / MAX」を試してみよう',
    mobile: '放置快適テク：上部「進行: 自動」で防衛周回、または「🔧強化」の倍率「+10 / MAX」を試してみよう'
  },
  {
    badge: 'TUTORIAL 6/6 (W6〜W10)',
    reward: '卒業報酬 +1,000 CR / 豪華素材',
    pc: '最終演習：報酬で旗艦・ドローン・防衛ラインを育てて Wave 10 小ボスを撃破し「ワープ転生」を解放しよう！',
    mobile: '最終演習：報酬で旗艦・ドローン・防衛ラインを育てて Wave 10 小ボスを撃破しよう！'
  }
] as const;

function renderTutorialBanner(hud: HudSnapshot, state: GameState): void {
  const active = !state.tutorialSkipped && state.tutorialStep < TUTORIAL_STEPS.length;
  const step = state.tutorialStep;
  tutorialBannerEl.classList.toggle('hidden', !active);
  canvasHintEl.classList.toggle('hidden', active);

  // Mobile dock highlight
  dockUpgrades.classList.toggle('tut-pulse', active && (step === 0 || step === 1 || step === 3 || step === 4));
  // Action controls highlight
  btnBeam.classList.toggle('tut-pulse', active && (step === 2 || (step === 5 && hud.wave === 10 && hud.beamCooldown <= 0)));
  uiHoldPill.classList.toggle('tut-pulse', active && step === 4);

  // PC & Mobile individual upgrade buttons / tabs / bulk buy mode highlights
  const needsBaseUpg = active && step === 0 && !(state.upgrades.damage > 1 || state.upgrades.fireRate > 1);
  upgradeButtons.damage.classList.toggle('tut-pulse', needsBaseUpg);
  upgradeButtons.fireRate.classList.toggle('tut-pulse', needsBaseUpg);
  upgradeButtons.drones.classList.toggle('tut-pulse', active && step === 1);
  upgradeButtons.multishot.classList.toggle('tut-pulse', active && step === 3);
  upgradeButtons.shieldLayers.classList.toggle('tut-pulse', active && step === 3);

  for (const tab of tabButtons) {
    const cat = tab.dataset.cat;
    const pulseTab =
      active &&
      ((step === 1 && cat === 'drone' && activeCategory !== 'all' && activeCategory !== 'drone') ||
        (step === 3 &&
          (cat === 'base' || cat === 'defense') &&
          activeCategory !== 'all' &&
          activeCategory !== 'base' &&
          activeCategory !== 'defense'));
    tab.classList.toggle('tut-pulse', pulseTab);
  }
  for (const bBtn of buyModeButtons) {
    const isBulk = bBtn.dataset.buy === '10' || bBtn.dataset.buy === 'max';
    bBtn.classList.toggle('tut-pulse', active && step === 4 && isBulk);
  }

  if (!active) return;
  const def = TUTORIAL_STEPS[step];
  const isTouchUi =
    window.innerWidth <= 720 ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  tutStepBadgeEl.textContent = def.badge;
  tutProgressBadgeEl.textContent = hud.tutorialProgressText;
  tutRewardBadgeEl.textContent = def.reward;
  tutTextEl.textContent = isTouchUi ? def.mobile : def.pc;
}

function renderHud(hud: HudSnapshot, state: GameState): void {
  latestHud = hud;
  latestState = state;
  renderTutorialBanner(hud, state);
  waveBannerEl.textContent = hud.waveBanner;
  waveBannerEl.style.borderColor = hud.sectorAccent;

  uiSectorPill.textContent = `S${hud.sector}: ${hud.sectorName}`;
  uiSectorPill.title = hud.sectorSubtitle;
  uiSectorPill.style.setProperty('--sec-accent', hud.sectorAccent);

  uiWave.textContent = String(hud.localWave);
  uiTotalWave.textContent = hud.sector > 1 ? `/100 (W${hud.wave})` : '/100';
  uiHoldPill.classList.toggle('is-holding', hud.waveHold);
  uiHoldPill.textContent = hud.waveHold ? '防衛周回中' : '進行: 自動';
  btnFrontier.classList.toggle('hidden', !hud.waveHold);
  if (hud.waveHold) {
    btnFrontier.textContent =
      hud.frontierWave > hud.wave ? `最前線へ再進撃 (W${hud.frontierWave})` : '自動進撃を再開';
  }

  const ocActive = hud.overclockTimer > 0;
  uiOcWrap.classList.toggle('hidden', !ocActive);
  if (ocActive) {
    uiOc.textContent = `${Math.ceil(hud.overclockTimer)}s`;
  }

  uiCredits.textContent = formatNumber(hud.credits);
  uiDps.textContent = formatNumber(hud.dps);
  btnSfx.textContent = hud.sfx ? 'SE: ON' : 'SE: OFF';
  btnSfx.classList.toggle('is-active', hud.sfx);
  btnModalSfx.textContent = btnSfx.textContent;
  btnModalSfx.classList.toggle('is-active', hud.sfx);
  btnTitleSfx.textContent = btnSfx.textContent;
  btnTitleSfx.classList.toggle('is-active', hud.sfx);
  btnBgm.textContent = !hud.bgm
    ? 'BGM: OFF'
    : hud.bgmVolume < 0.5
      ? 'BGM: 小'
      : hud.bgmVolume < 0.85
        ? 'BGM: 中'
        : 'BGM: 大';
  btnBgm.classList.toggle('is-active', hud.bgm);
  btnModalBgm.textContent = btnBgm.textContent;
  btnModalBgm.classList.toggle('is-active', hud.bgm);
  btnTitleBgm.textContent = btnBgm.textContent;
  btnTitleBgm.classList.toggle('is-active', hud.bgm);

  uiMatAlloy.textContent = formatNumber(hud.materials.alloy);
  uiMatQuantum.textContent = formatNumber(hud.materials.quantum);
  uiMatPlasma.textContent = formatNumber(hud.materials.plasma);
  uiMatChrono.textContent = formatNumber(hud.materials.chrono);
  uiMatStarcore.textContent = formatNumber(hud.materials.starcore);

  const st = hud.status;
  stBase.textContent = `T${st.cannonTier} 威力 ${formatNumber(st.baseDamage)} / ${hud.equippedModuleName}`;
  stDrone.textContent = `${st.dronesAlive}/${st.dronesTotal}機 (${formatTierSummary(st.droneTiers, '機')})`;
  stEnemy.textContent = `${formatNumber(st.enemyHp.scout)} / ${formatNumber(st.enemyHp.aegis)} / 小ボス${formatNumber(st.enemyHp.miniBossBuster)}`;
  stEBullet.textContent = `HP ${formatNumber(st.enemyBulletHpNormal)} (ボス${formatNumber(st.enemyBulletHpBoss)}) / 威力 ${formatNumber(st.enemyBulletDmgNormal)}`;

  if (isStatsOpen) {
    renderStatsModal(hud);
  }
  if (isCodexOpen) {
    renderCodexModal(hud, state);
  }
  if (isDmOpen) {
    renderDmModal(hud, state);
  }
  if (isModulesOpen) {
    renderModuleModal(hud, state);
    if (activeModuleTab === 'skins') {
      renderSkinTab(state);
    } else if (activeModuleTab === 'gacha') {
      renderGachaTab(hud, state);
    } else if (activeModuleTab === 'chips') {
      renderChipsTab(state);
    }
  }
  if (isAchOpen) {
    renderAchModal(state);
  }

  btnAchievements.textContent = `戦功 ${hud.achievementsUnlockedCount}/${hud.achievementsTotalCount}`;
  btnAchievements.title = `艦隊司令ランク: ${hud.commanderRankTitle}`;
  if (hud.activeSupplyEventLabel) {
    uiSupplyPill.textContent = hud.activeSupplyEventLabel;
    uiSupplyPill.classList.remove('hidden');
  } else {
    uiSupplyPill.classList.add('hidden');
  }

  btnDmLab.classList.toggle('has-ready', hud.canAffordAnyResearch);
  btnModules.classList.toggle('has-ready', hud.canAffordAnyModule || hud.coreTickets >= 1);
  dockDm.classList.toggle('has-ready', hud.canAffordAnyResearch);
  dockModules.classList.toggle('has-ready', hud.canAffordAnyModule || hud.coreTickets >= 1);
  tabBtnGacha.classList.toggle('has-ready', hud.coreTickets >= 1);

  uiDmWrap.classList.toggle('hidden', hud.totalDarkMatter <= 0 && hud.darkMatter <= 0);
  if (hud.totalDarkMatter > 0 || hud.darkMatter > 0) {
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
  const autoTag = hud.autoBeamUnlocked && hud.autoBeamEnabled ? ' [AUTO]' : '';
  btnBeam.textContent =
    hud.beamCooldown > 0
      ? `軌道レーザー (${Math.ceil(hud.beamCooldown)}s)${autoTag}`
      : `軌道レーザー発射${autoTag}`;

  const beamRatio =
    hud.beamCooldownMax > 0
      ? Math.max(0, Math.min(1, 1 - hud.beamCooldown / hud.beamCooldownMax))
      : 1;
  uiBeamRing.style.strokeDasharray = `${RADIAL_CIRCUMFERENCE.toFixed(2)}`;
  uiBeamRing.style.strokeDashoffset = `${(RADIAL_CIRCUMFERENCE * (1 - beamRatio)).toFixed(2)}`;
  uiBeamRingWrap.classList.toggle('is-ready', hud.beamCooldown <= 0);
  uiBeamText.textContent = hud.beamCooldown > 0 ? `${hud.beamCooldown.toFixed(1)}s` : 'RDY';

  const isCooldownMod = hud.moduleCooldownMax > 0;
  const isPassiveMod = !isCooldownMod && hud.modulePassiveChance > 0;
  const showModGauge = isCooldownMod || isPassiveMod;
  uiModGaugeWrap.classList.toggle('hidden', !showModGauge);
  if (showModGauge) {
    uiModRing.style.strokeDasharray = `${RADIAL_CIRCUMFERENCE.toFixed(2)}`;
    uiModGaugeWrap.classList.toggle('mod-emp', hud.equippedModule === 'emp');
    uiModGaugeWrap.classList.toggle('mod-homing', hud.equippedModule === 'homing');
    uiModGaugeWrap.classList.toggle('mod-chain', hud.equippedModule === 'chain');
    uiModGaugeWrap.classList.toggle('mod-nova', hud.equippedModule === 'nova');
    if (isCooldownMod) {
      const modRatio = Math.max(0, Math.min(1, 1 - hud.moduleCooldown / hud.moduleCooldownMax));
      uiModLabel.textContent = hud.equippedModule === 'emp' ? 'EMPパルス' : 'ホーミング';
      uiModRing.style.strokeDashoffset = `${(RADIAL_CIRCUMFERENCE * (1 - modRatio)).toFixed(2)}`;
      uiModGaugeWrap.classList.toggle('is-ready', hud.moduleCooldown <= 0.15);
      uiModGaugeWrap.classList.remove('is-proc');
      uiModText.textContent = hud.moduleCooldown > 0.05 ? `${hud.moduleCooldown.toFixed(1)}s` : 'RDY';
    } else {
      uiModLabel.textContent = hud.equippedModule === 'chain' ? '連鎖電撃' : '爆発プラズマ';
      uiModRing.style.strokeDashoffset = '0';
      uiModGaugeWrap.classList.remove('is-ready');
      uiModGaugeWrap.classList.toggle('is-proc', hud.moduleProcFlash > 0);
      uiModText.textContent = `${Math.round(hud.modulePassiveChance * 100)}%`;
    }
  }

  const affordableByCat: Record<UpgradeCategory, boolean> = {
    base: hud.cannonMerges.some((m) => m.canMerge),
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
        ? calculateBulkUpgrade(def, lv, state, buyMode)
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
      else if (def.id === 'multishot') lvEl.textContent = isMax ? '統合可能!' : `T${state.cannonTier} ${1 + lv}/${1 + def.max}`;
      else if (def.id === 'drones' || def.id === 'shieldLayers') lvEl.textContent = isMax ? '統合可能!' : `${lv}/${def.max}`;
      else lvEl.textContent = isMax ? 'MAX' : `Lv.${lv}`;
    }
    if (descEl) descEl.textContent = isLocked ? `Wave ${def.unlockWave} 到達で解放` : def.describe(lv, state);
    if (costEl) {
      if (isLocked) costEl.textContent = 'LOCKED';
      else if (isMax)
        costEl.textContent =
          def.id === 'multishot' || def.id === 'drones' || def.id === 'shieldLayers' ? '統合待ち' : '完了';
      else costEl.textContent = `${formatNumber(plan.creditCost)} CR`;
    }
    if (buyCountEl) {
      const showCount = !isLocked && !isMax && (buyMode !== 1 || plan.count > 1);
      buyCountEl.classList.toggle('hidden', !showCount);
      if (showCount) {
        const countLabel = buyMode === 'max' && !plan.canBuy ? '+1 (不足)' : `+${plan.count}`;
        if (buyCountEl.textContent !== countLabel) buyCountEl.textContent = countLabel;
      }
    }

    if (matsEl) {
      const requiredMids = matReq ? MATERIAL_IDS.filter((mid) => matReq[mid] > 0) : [];
      if (matReq && requiredMids.length > 0) {
        matsEl.classList.remove('hidden');
        const nextHtml = requiredMids
          .map((mid) => {
            const have = hud.materials[mid];
            const need = matReq[mid];
            const ok = have >= need;
            const meta = MATERIAL_META[mid];
            return `<span class="req-pill ${ok ? 'ok' : 'lack'}" style="--mat-color:${meta.color}">${meta.shortName} ${have}/${need}</span>`;
          })
          .join('');
        if (matsEl.innerHTML !== nextHtml) {
          matsEl.innerHTML = nextHtml;
        }
      } else {
        matsEl.classList.add('hidden');
      }
    }

    btn.disabled = !canBuy;
  }

  renderMergeButtons(mergeContainers.base, hud.cannonMerges, hud, () => game.mergeCannon());
  renderMergeButtons(mergeContainers.drone, hud.droneMerges, hud, (fromTier) => game.mergeDrones(fromTier));
  renderMergeButtons(mergeContainers.defense, hud.shieldMerges, hud, (fromTier) => game.mergeShieldLayers(fromTier));

  const anyAffordableUpgrade = Object.values(affordableByCat).some(Boolean);
  dockUpgrades.classList.toggle('has-ready', anyAffordableUpgrade);
  for (const tab of tabButtons) {
    const cat = tab.dataset.cat as CategoryFilter;
    if (cat === 'all') {
      tab.classList.toggle('has-ready', anyAffordableUpgrade);
    } else {
      tab.classList.toggle('has-ready', affordableByCat[cat]);
    }
  }

  btnPrestige.disabled = hud.pendingDarkMatter <= 0;
  btnPrestige.textContent = `+${formatNumber(hud.pendingDarkMatter)} DM`;
  uiPrestigeDesc.textContent =
    hud.pendingDarkMatter > 0
      ? `全火力 +${formatNumber(hud.pendingDarkMatter * 25)}% で周回`
      : `Wave ${PRESTIGE_UNLOCK_WAVE}（小ボス）到達で解放`;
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
  const cappedNote = report.elapsedSec > report.cappedSec ? '（最大8時間分まで集計）' : '';
  const name = game.getStateSnapshot().commanderName;
  offlineSubEl.textContent = `${name} 司令官 — 不在時間：${formatDurationJa(report.cappedSec)}${cappedNote}`;
  offlineBodyEl.innerHTML = `
    <div class="data-row"><span>推定迎撃数</span><strong>${formatNumber(report.estimatedKills)} 機</strong></div>
    <div class="data-row"><span>獲得クレジット</span><strong class="stat-credits">+${formatNumber(report.creditsEarned)} CR</strong></div>
    <div class="data-row"><span>回収：チタン装甲片</span><strong style="color:#93c5fd">+${formatNumber(report.materialsEarned.alloy)}</strong></div>
    <div class="data-row"><span>回収：量子コア</span><strong style="color:#d8b4fe">+${formatNumber(report.materialsEarned.quantum)}</strong></div>
    <div class="data-row"><span>回収：プラズマ結晶</span><strong style="color:#fdba74">+${formatNumber(report.materialsEarned.plasma)}</strong></div>
    <div class="data-row"><span>回収：クロノ結晶</span><strong style="color:#67e8f9">+${formatNumber(report.materialsEarned.chrono)}</strong></div>
    <div class="data-row"><span>回収：星核フラグメント</span><strong style="color:#fda4af">+${formatNumber(report.materialsEarned.starcore)}</strong></div>
    ${
      (report.ticketsEarned ?? 0) > 0
        ? `<div class="data-row"><span>回収：コア補給券</span><strong style="color:#facc15">+${formatNumber(report.ticketsEarned ?? 0)} 枚</strong></div>`
        : ''
    }
  `;
  offlineModalEl.classList.remove('hidden');
}

btnCloseOffline.addEventListener('click', () => offlineModalEl.classList.add('hidden'));
offlineModalEl.addEventListener('click', (e) => {
  if (e.target === offlineModalEl) offlineModalEl.classList.add('hidden');
});

const game = new OrbitalInvadersGame(canvas, canvasWrap, renderHud, showOfflineModal, showAchievementToast);

for (const def of UPGRADE_DEFS) {
  upgradeButtons[def.id].addEventListener('click', () => game.purchaseUpgrade(def.id, buyMode));
}
for (const def of RESEARCH_DEFS) {
  researchButtons[def.id].addEventListener('click', () => game.purchaseResearch(def.id));
}
for (const def of MODULE_DEFS) {
  moduleUi[def.id].equipBtn.addEventListener('click', () => game.equipModule(def.id));
  moduleUi[def.id].upgBtn.addEventListener('click', () => game.upgradeModule(def.id));
}

canvas.addEventListener('pointermove', (e) =>
  game.handleCanvasPointerMove(e.clientX, e.clientY, e.pointerType === 'touch')
);
canvas.addEventListener('pointerleave', () => game.handleCanvasPointerLeave());
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    canvas.setPointerCapture(e.pointerId);
    game.handleCanvasTouchStart(e.clientX, e.clientY);
  } else if (e.button === 0 || e.button === 2) {
    game.handleCanvasClick(e.clientX, e.clientY, e.button);
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') {
    game.handleCanvasTouchEnd();
  }
});
canvas.addEventListener('pointercancel', (e) => {
  if (e.pointerType === 'touch') {
    game.handleCanvasPointerLeave();
  }
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
btnBeam.addEventListener('click', () => game.triggerOrbitalBeam());
btnFrontier.addEventListener('click', () => game.advanceToFrontier());
uiHoldPill.addEventListener('click', () => game.toggleWaveHold());
btnPrestige.addEventListener('click', () => game.prestige());
btnSfx.addEventListener('click', () => game.toggleSfx());
btnBgm.addEventListener('click', () => game.cycleBgm());
btnModalSfx.addEventListener('click', () => game.toggleSfx());
btnModalBgm.addEventListener('click', () => game.cycleBgm());
btnModalReset.addEventListener('click', () => {
  if (!window.confirm('セーブデータをすべて初期化してタイトル画面へ戻りますか？\n（この操作は取り消せません）')) {
    return;
  }
  game.reset();
  setSettingsOpen(false);
  openTitleScreen();
});

// Save Export & Import handlers
btnExportCopy.addEventListener('click', async () => {
  const code = exportSaveCode(game.getStateSnapshot());
  exportFeedbackEl.classList.remove('hidden');
  try {
    await navigator.clipboard.writeText(code);
    exportFeedbackEl.textContent = '✓ 引き継ぎコードをクリップボードにコピーしました！';
  } catch {
    importCodeInput.value = code;
    importCodeInput.focus();
    importCodeInput.select();
    exportFeedbackEl.textContent = '自動コピーできない環境のため、下の欄に出力しました（全選択済み・コピーしてください）。';
  }
});

btnExportFile.addEventListener('click', () => {
  const snap = game.getStateSnapshot();
  const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `orbital-invaders-save-${stamp}.json`;
  a.click();
  URL.revokeObjectURL(url);
  exportFeedbackEl.classList.remove('hidden');
  exportFeedbackEl.textContent = '✓ JSONバックアップファイルを保存しました。';
});

function showImportCandidate(rawText: string): void {
  clearImportPreview();
  const result = parseImportSaveCode(rawText);
  if (!result.ok) {
    importErrorEl.textContent = result.error;
    importErrorEl.classList.remove('hidden');
    return;
  }
  const next = result.state;
  const cur = game.getStateSnapshot();
  pendingImportState = next;
  const savedLabel = result.savedAt ? new Date(result.savedAt).toLocaleString('ja-JP') : '不明';

  importCompareEl.innerHTML = `
    <div class="import-col">
      <strong>現在の端末データ（${escapeHtml(cur.commanderName)}）</strong>
      <span>最高到達: W${cur.highestWave} (現在 W${cur.wave})</span>
      <span>累計DM: ${formatNumber(cur.totalDarkMatter)} / CR: ${formatNumber(cur.credits)}</span>
      <span>戦功: ${cur.achievements.length} / ${ACHIEVEMENT_DEFS.length}</span>
    </div>
    <div class="import-col">
      <strong>読み込むデータ（${escapeHtml(next.commanderName)}）</strong>
      <span>最高到達: W${next.highestWave} (現在 W${next.wave})</span>
      <span>累計DM: ${formatNumber(next.totalDarkMatter)} / CR: ${formatNumber(next.credits)}</span>
      <span>戦功: ${next.achievements.length} / ${ACHIEVEMENT_DEFS.length}（保存: ${savedLabel}）</span>
    </div>
  `;

  const isLower =
    next.highestWave < cur.highestWave ||
    next.totalDarkMatter < cur.totalDarkMatter ||
    next.achievements.length < cur.achievements.length;
  importWarnEl.classList.toggle('hidden', !isLower);
  importPreviewEl.classList.remove('hidden');
}

btnImportCheck.addEventListener('click', () => showImportCandidate(importCodeInput.value));
btnImportFile.addEventListener('click', () => importFileInput.click());
importFileInput.addEventListener('change', () => {
  const file = importFileInput.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const text = typeof reader.result === 'string' ? reader.result : '';
    importCodeInput.value = text;
    showImportCandidate(text);
  };
  reader.readAsText(file);
  importFileInput.value = '';
});

btnImportCancel.addEventListener('click', () => clearImportPreview());
btnImportApply.addEventListener('click', () => {
  if (!pendingImportState) return;
  applyImportedGameState(pendingImportState);
  window.location.reload();
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore SW registration failures on restricted origins
    });
  });
}

const unlockOnce = (): void => {
  game.unlockAudio();
  window.removeEventListener('pointerdown', unlockOnce);
  window.removeEventListener('keydown', unlockOnce);
};
window.addEventListener('pointerdown', unlockOnce, { passive: true });
window.addEventListener('keydown', unlockOnce, { passive: true });

function getSkipTitlePref(): boolean {
  try {
    return localStorage.getItem(SKIP_TITLE_KEY) === '1';
  } catch {
    return false;
  }
}

function setSkipTitlePref(skip: boolean): void {
  try {
    localStorage.setItem(SKIP_TITLE_KEY, skip ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function hasExistingProgress(state: GameState): boolean {
  const totalKills = Object.values(state.codex.kills).reduce((a, b) => a + (b ?? 0), 0);
  return (
    state.highestWave > 1 ||
    state.credits > 0 ||
    state.totalDarkMatter > 0 ||
    state.achievements.length > 0 ||
    totalKills > 0 ||
    state.upgrades.damage > 1 ||
    state.upgrades.fireRate > 1 ||
    state.upgrades.multishot > 0 ||
    state.commanderName !== 'COMMANDER'
  );
}

function renderTitleSetupOptions(): void {
  const state = game.getStateSnapshot();
  const colors = resolveFlagshipColors(state.flagshipPalette, state.cannonTier, performance.now() / 1000);
  const hullSprite = FLAGSHIP_HULL_SPRITES[state.flagshipHull] ?? FLAGSHIP_HULL_SPRITES.aegis;
  titleEmblemEl.innerHTML = renderSpriteSvg(hullSprite, colors.frame, colors.core, false);

  const unlockedHulls = FLAGSHIP_HULL_DEFS.filter((h) => h.isUnlocked(state));
  setupHullOptionsEl.innerHTML = unlockedHulls
    .map((h) => {
      const sel = state.flagshipHull === h.id;
      const svg = renderSpriteSvg(FLAGSHIP_HULL_SPRITES[h.id], colors.frame, colors.core, false);
      return `
        <button type="button" class="setup-chip ${sel ? 'is-selected' : ''}" data-setup-hull="${h.id}">
          <span class="skin-mini-icon">${svg}</span>
          <span>${h.name}</span>
        </button>
      `;
    })
    .join('');

  const unlockedPalettes = FLAGSHIP_PALETTE_DEFS.filter((p) => p.isUnlocked(state));
  setupPaletteOptionsEl.innerHTML = unlockedPalettes
    .map((p) => {
      const sel = state.flagshipPalette === p.id;
      const swatch = `linear-gradient(135deg, ${p.frame} 55%, ${p.core} 100%)`;
      return `
        <button type="button" class="setup-chip ${sel ? 'is-selected' : ''}" data-setup-palette="${p.id}">
          <span class="setup-swatch" style="background:${swatch}"></span>
          <span>${p.name}</span>
        </button>
      `;
    })
    .join('');
}

function openNewFleetSetup(): void {
  const state = game.getStateSnapshot();
  isTitleSetupOpen = true;
  titleActionsEl.classList.add('hidden');
  titleSetupPanelEl.classList.remove('hidden');
  setupCommanderNameInput.value = state.commanderName === 'COMMANDER' ? '' : state.commanderName;
  renderTitleSetupOptions();
}

function closeNewFleetSetup(): void {
  isTitleSetupOpen = false;
  titleSetupPanelEl.classList.add('hidden');
  titleActionsEl.classList.remove('hidden');
}

function openTitleScreen(): void {
  const state = game.getStateSnapshot();
  const sector = getSectorFromWave(state.wave);
  const localWave = ((Math.max(1, state.wave) - 1) % 100) + 1;
  const theme = getSectorTheme(sector);
  const skinColors = resolveFlagshipColors(state.flagshipPalette, state.cannonTier, performance.now() / 1000);
  const hullSprite = FLAGSHIP_HULL_SPRITES[state.flagshipHull] ?? FLAGSHIP_HULL_SPRITES.aegis;
  const continuing = hasExistingProgress(state);
  const hasOffline = game.hasPendingOfflineReward();

  game.stop();
  isTitleOpen = true;
  isTitleSetupOpen = false;
  isFirstPlayMode = !continuing;
  isLaunchingFromTitle = false;
  titleScreenEl.classList.remove('hidden', 'is-warping');
  titleSetupPanelEl.classList.add('hidden');
  titleActionsEl.classList.remove('hidden');
  btnBackTitle.classList.add('hidden');

  titleEmblemEl.innerHTML = renderSpriteSvg(hullSprite, skinColors.frame, skinColors.core, false);

  if (continuing) {
    const rank = getCommanderRank(state.achievements.length);
    titleLaunchMainEl.textContent = '▶ 作戦再開';
    titleLaunchSubEl.textContent = hasOffline
      ? 'CONTINUE — 不在防衛レポートを受取'
      : 'CONTINUE — PRESS ENTER / SPACE';
    btnTitleTransfer.classList.add('hidden');
    titleCommanderCardEl.classList.remove('hidden');
    titleCommanderCardEl.innerHTML = `
      <div class="tcc-head">
        <div>
          <div class="tcc-commander-row">
            <span class="tcc-commander-name">${escapeHtml(state.commanderName)}</span>
            <button type="button" class="btn-inline-edit" data-title-edit-name>✎ 名前変更</button>
          </div>
          <div class="tcc-rank-en" style="color:${rank.color}">${rank.enTitle} / ${rank.title}</div>
        </div>
        ${hasOffline ? '<span class="tcc-offline-pill">📡 防衛レポート受信中</span>' : ''}
      </div>
      <div class="tcc-stats">
        <span>現在戦線 <strong>S${sector} W${localWave}</strong> <small style="color:${theme.accent}">(${theme.name})</small></span>
        <span>最高到達 <strong>W${state.highestWave}</strong></span>
        <span>戦功 <strong>${state.achievements.length}/${ACHIEVEMENT_DEFS.length}</strong></span>
        <span>累計DM <strong>${formatNumber(state.totalDarkMatter)}</strong></span>
      </div>
    `;
    titleCommanderCardEl.querySelector('[data-title-edit-name]')?.addEventListener('click', () => {
      setSettingsOpen(true);
      inputCommanderName.focus();
    });
  } else {
    titleLaunchMainEl.textContent = '▶ 新規で始める';
    titleLaunchSubEl.textContent = 'NEW GAME — 司令官名・旗艦をカスタム';
    btnTitleTransfer.classList.remove('hidden');
    titleCommanderCardEl.classList.add('hidden');
  }

  titleRenderer.start(state);
  game.setTitleBgmPreview(true);
}

function launchFromTitle(): void {
  if (!isTitleOpen || isLaunchingFromTitle) return;
  isLaunchingFromTitle = true;
  game.unlockAudio();
  game.playLaunchWarp();
  game.setTitleBgmPreview(false);
  titleScreenEl.classList.add('is-warping');

  titleRenderer.triggerWarp(() => {
    isTitleOpen = false;
    isTitleSetupOpen = false;
    isLaunchingFromTitle = false;
    titleScreenEl.classList.add('hidden');
    titleScreenEl.classList.remove('is-warping');
    btnBackTitle.classList.remove('hidden');
    game.start();
    game.consumePendingOfflineReward();
  });
}

btnTitleLaunch.addEventListener('click', () => {
  if (isFirstPlayMode) {
    openNewFleetSetup();
  } else {
    launchFromTitle();
  }
});
btnTitleTransfer.addEventListener('click', () => {
  setSettingsOpen(true);
  importCodeInput.focus();
});
setupHullOptionsEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-setup-hull]');
  const id = btn?.dataset.setupHull as GameState['flagshipHull'] | undefined;
  if (!id) return;
  game.setFlagshipHull(id);
  renderTitleSetupOptions();
  titleRenderer.start(game.getStateSnapshot());
});
setupPaletteOptionsEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-setup-palette]');
  const id = btn?.dataset.setupPalette as GameState['flagshipPalette'] | undefined;
  if (!id) return;
  game.setFlagshipPalette(id);
  renderTitleSetupOptions();
  titleRenderer.start(game.getStateSnapshot());
});
btnSetupLaunch.addEventListener('click', () => {
  game.setCommanderName(setupCommanderNameInput.value);
  launchFromTitle();
});
btnSetupBack.addEventListener('click', () => closeNewFleetSetup());
btnTitleSettings.addEventListener('click', () => setSettingsOpen(true));
btnTitleSfx.addEventListener('click', () => {
  game.unlockAudio();
  game.toggleSfx();
});
btnTitleBgm.addEventListener('click', () => {
  game.unlockAudio();
  game.cycleBgm();
  if (isTitleOpen) game.setTitleBgmPreview(true);
});

btnSaveCommanderName.addEventListener('click', () => {
  game.setCommanderName(inputCommanderName.value);
  const savedName = game.getStateSnapshot().commanderName;
  inputCommanderName.value = savedName;
  commanderNameFeedbackEl.textContent = `✓ 司令官名を「${savedName}」に更新しました！`;
  commanderNameFeedbackEl.classList.remove('hidden');
  if (isTitleOpen) {
    openTitleScreen();
  }
});
inputCommanderName.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    btnSaveCommanderName.click();
  }
});

chkSkipTitle.checked = getSkipTitlePref();
chkSkipTitle.addEventListener('change', () => setSkipTitlePref(chkSkipTitle.checked));
btnBackTitle.addEventListener('click', () => {
  setSettingsOpen(false);
  openTitleScreen();
});
btnTutSkip.addEventListener('click', () => game.skipTutorial());
btnRestartTutorial.addEventListener('click', () => {
  game.restartTutorial();
  setSettingsOpen(false);
});

applyCategoryFilter();
if (getSkipTitlePref()) {
  btnBackTitle.classList.remove('hidden');
  game.start();
  game.consumePendingOfflineReward();
} else {
  openTitleScreen();
}
