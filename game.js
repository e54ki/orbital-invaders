(() => {
  const STORAGE_KEY = 'orbital_invaders_project_v1';
  const canvasWrap = document.getElementById('canvas-wrap');
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  let W = 900;
  let H = 600;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const SPRITES = {
    scout: [
      '001000100',
      '000101000',
      '001111100',
      '011010110',
      '111111111',
      '101111101',
      '101000101',
      '000111000'
    ],
    striker: [
      '000111000',
      '011111110',
      '111111111',
      '110111011',
      '111111111',
      '001101100',
      '011010110',
      '110000011'
    ],
    commander: [
      '00011000',
      '00111100',
      '01111110',
      '11011011',
      '11111111',
      '01011010',
      '10000001',
      '01000010'
    ],
    boss: [
      '00001111110000',
      '00111111111100',
      '01111111111110',
      '11011011011011',
      '11111111111111',
      '01110111101110',
      '00100100100100',
      '01000000000010'
    ],
    turret: [
      '000010000',
      '000111000',
      '001111100',
      '011111110',
      '111111111',
      '111010111'
    ]
  };

  const UPGRADE_DEFS = [
    { id: 'damage', name: 'プラズマ砲強化', desc: (lv) => `1発威力 ${Math.round(getBulletDamage(lv))}`, baseCost: 15, scale: 1.48, max: 99 },
    { id: 'fireRate', name: '連射リアクター', desc: (lv) => `${getFireRate(lv).toFixed(1)} 発/秒`, baseCost: 25, scale: 1.55, max: 30 },
    { id: 'drones', name: '迎撃ドローン', desc: (lv) => `自律迎撃機 ${lv} / 6 機`, baseCost: 45, scale: 2.15, max: 6 },
    { id: 'multishot', name: 'マルチレーザー', desc: (lv) => `同時 ${1 + lv} 連射`, baseCost: 120, scale: 2.8, max: 4 },
    { id: 'creditAmp', name: '資源サルベージ', desc: (lv) => `獲得 CR x${getCreditMult(lv).toFixed(2)}`, baseCost: 60, scale: 1.65, max: 30 }
  ];

  const defaultState = () => ({
    credits: 0,
    wave: 1,
    highestWave: 1,
    darkMatter: 0,
    sfx: false,
    upgrades: { damage: 1, fireRate: 1, drones: 0, multishot: 0, creditAmp: 0 },
    lastSaved: Date.now()
  });

  let state = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return { ...base, ...parsed, upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) } };
    } catch {
      return defaultState();
    }
  })();

  const saveState = () => {
    try {
      state.lastSaved = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  };

  const getDmMultiplier = () => 1 + state.darkMatter * 0.25;
  const getBulletDamage = (lv = state.upgrades.damage) => (8 + (lv - 1) * 6) * Math.pow(1.12, lv - 1) * getDmMultiplier();
  const getFireRate = (lv = state.upgrades.fireRate) => 1.8 + (lv - 1) * 0.45;
  const getCreditMult = (lv = state.upgrades.creditAmp) => 1 + lv * 0.35;
  const getUpgradeCost = (def) => Math.floor(def.baseCost * Math.pow(def.scale, state.upgrades[def.id] - (def.id === 'damage' || def.id === 'fireRate' ? 1 : 0)));
  const getPendingDarkMatter = () => (state.wave < 5 ? 0 : Math.floor(Math.pow(state.wave - 3, 1.35)));
  const calcDps = () => getBulletDamage() * getFireRate() * (1 + state.upgrades.multishot * 0.85) + state.upgrades.drones * getBulletDamage() * 0.65 * 1.4;
  const fmt = (n) => {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return Math.floor(n).toLocaleString();
  };

  let audioCtx = null;
  function playTone(freq, dur, type = 'square', vol = 0.04) {
    if (!state.sfx) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), audioCtx.currentTime + dur);
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch {}
  }

  let stars = [];
  function initStars() {
    const count = Math.max(70, Math.floor((W * H) / 7000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.8 + 0.5,
      sp: Math.random() * 22 + 10,
      a: Math.random() * 0.65 + 0.25
    }));
  }

  let enemies = [];
  let totalWaveEnemies = 0;
  let bullets = [];
  let particles = [];
  let floatTexts = [];
  let turretX = W / 2;
  let fireCooldown = 0;
  let droneTimers = [];
  let fleetDir = 1;
  let beamCooldown = 0;
  let beamActive = 0;
  let beamX = W / 2;
  let shieldFlash = 0;
  const BEAM_CD_MAX = 14;

  function getUnitScale() {
    return Math.max(1, Math.min(1.65, Math.min(W / 640, H / 440)));
  }

  function resizeCanvas() {
    const rect = canvasWrap.getBoundingClientRect();
    const newW = Math.max(360, Math.floor(rect.width));
    const newH = Math.max(300, Math.floor(rect.height));
    if (newW === W && newH === H && canvas.width > 0) return;

    const scaleX = W > 0 ? newW / W : 1;
    const scaleY = H > 0 ? newH / H : 1;
    W = newW;
    H = newH;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    turretX = Math.max(30, Math.min(W - 30, turretX * scaleX));
    for (const e of enemies) {
      e.x = Math.max(e.w / 2 + 16, Math.min(W - e.w / 2 - 16, e.x * scaleX));
      e.y = Math.max(40, Math.min(H - 80, e.y * scaleY));
    }
    initStars();
  }

  function spawnWave(waveNum) {
    enemies = [];
    fleetDir = 1;
    const isBoss = waveNum % 5 === 0;
    const hpScale = Math.pow(1.38, waveNum - 1);
    const rewardScale = Math.pow(1.28, waveNum - 1);
    const s = getUnitScale();

    if (isBoss) {
      const bossHp = Math.round(280 * hpScale);
      enemies.push({
        type: 'boss',
        x: W / 2,
        y: Math.max(76, H * 0.16),
        w: 84 * s,
        h: 48 * s,
        hp: bossHp,
        maxHp: bossHp,
        reward: Math.round(95 * rewardScale),
        color: '#f43f5e',
        hitFlash: 0
      });
      const escortCount = 4;
      const span = Math.min(W - 140, 460 * s);
      const startX = (W - span) / 2;
      for (let i = 0; i < escortCount; i++) {
        const hp = Math.round(32 * hpScale);
        enemies.push({
          type: 'commander',
          x: startX + (span / (escortCount - 1)) * i,
          y: Math.max(148, H * 0.30),
          w: 28 * s,
          h: 26 * s,
          hp,
          maxHp: hp,
          reward: Math.round(14 * rewardScale),
          color: '#a855f7',
          hitFlash: 0
        });
      }
    } else {
      const cols = Math.min(8, 5 + Math.floor(waveNum / 3));
      const rows = Math.min(4, 3 + Math.floor(waveNum / 6));
      const spacingX = Math.min(82 * s, (W - 140) / Math.max(1, cols - 1));
      const spacingY = Math.min(54 * s, (H * 0.36) / Math.max(1, rows));
      const startX = (W - spacingX * (cols - 1)) / 2;
      const startY = Math.max(66, H * 0.13);

      for (let r = 0; r < rows; r++) {
        const type = r === 0 ? 'commander' : r === 1 ? 'striker' : 'scout';
        const color = r === 0 ? '#a855f7' : r === 1 ? '#38bdf8' : '#34d399';
        const baseHp = r === 0 ? 28 : r === 1 ? 18 : 12;
        const baseReward = r === 0 ? 9 : r === 1 ? 6 : 4;
        for (let c = 0; c < cols; c++) {
          const hp = Math.round(baseHp * hpScale);
          enemies.push({
            type,
            x: startX + c * spacingX,
            y: startY + r * spacingY,
            w: 28 * s,
            h: 24 * s,
            hp,
            maxHp: hp,
            reward: Math.round(baseReward * rewardScale),
            color,
            hitFlash: 0
          });
        }
      }
    }
    totalWaveEnemies = enemies.length;
    document.getElementById('wave-banner').textContent = isBoss ? `BOSS WAVE ${waveNum}` : `SECTOR ${waveNum}`;
  }

  function getTargetEnemy(fromX) {
    if (!enemies.length) return null;
    let best = enemies[0];
    for (const e of enemies) {
      if (e.y > best.y + 12 || (Math.abs(e.y - best.y) <= 12 && Math.abs(e.x - fromX) < Math.abs(best.x - fromX))) {
        best = e;
      }
    }
    return best;
  }

  function firePlayerVolley(manualTarget = null) {
    const shots = 1 + state.upgrades.multishot;
    const dmg = getBulletDamage() * (manualTarget !== null ? 1.5 : 1);
    const spread = shots === 1 ? 0 : 0.12;
    const originY = H - 40;
    let baseAngle = -Math.PI / 2;

    if (manualTarget !== null) {
      const ty = Math.min(originY - 12, manualTarget.y);
      baseAngle = Math.atan2(ty - originY, manualTarget.x - turretX);
    } else {
      const target = getTargetEnemy(turretX);
      if (target) baseAngle = Math.atan2(target.y - originY, target.x - turretX);
    }

    const s = getUnitScale();
    for (let i = 0; i < shots; i++) {
      const ang = baseAngle + (i - (shots - 1) / 2) * spread;
      const speed = (manualTarget !== null ? 560 : 480) * s;
      bullets.push({
        x: turretX,
        y: originY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        dmg,
        color: manualTarget !== null ? '#facc15' : '#38bdf8',
        r: (manualTarget !== null ? 4.4 : 3.2) * Math.min(1.3, s)
      });
    }
    playTone(manualTarget !== null ? 740 : 540, 0.06, 'triangle', 0.03);
  }

  function damageEnemy(enemy, dmg) {
    enemy.hp -= dmg;
    enemy.hitFlash = 0.08;
    if (enemy.hp <= 0) {
      const gain = Math.max(1, Math.round(enemy.reward * getCreditMult()));
      state.credits += gain;
      for (let i = 0; i < (enemy.type === 'boss' ? 32 : 14); i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = Math.random() * 125 + 35;
        particles.push({
          x: enemy.x,
          y: enemy.y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          size: Math.random() * 3.2 + 1.8,
          color: enemy.color
        });
      }
      floatTexts.push({ x: enemy.x, y: enemy.y - 8, text: `+${fmt(gain)} CR`, color: '#fde047', life: 0.8 });
      playTone(enemy.type === 'boss' ? 180 : 320, enemy.type === 'boss' ? 0.22 : 0.09, 'sawtooth', 0.045);
      return true;
    }
    return false;
  }

  const upgradeListEl = document.getElementById('upgrade-list');
  const upgradeButtons = {};
  for (const def of UPGRADE_DEFS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'upg-btn';
    btn.innerHTML = `<div><div class="upg-name">${def.name}<span data-lv class="upg-lv"></span></div><div data-desc class="upg-desc"></div></div><div data-cost class="upg-cost"></div>`;
    btn.addEventListener('click', () => {
      if (state.upgrades[def.id] >= def.max) return;
      const cost = getUpgradeCost(def);
      if (state.credits < cost) return;
      state.credits -= cost;
      state.upgrades[def.id] += 1;
      playTone(880, 0.1, 'sine', 0.05);
      saveState();
      refreshUI();
    });
    upgradeListEl.appendChild(btn);
    upgradeButtons[def.id] = btn;
  }

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    firePlayerVolley({ x, y });
  });

  document.getElementById('btn-beam').addEventListener('click', () => {
    if (beamCooldown > 0 || !enemies.length) return;
    const target = getTargetEnemy(turretX);
    beamX = target ? target.x : W / 2;
    beamActive = 0.6;
    beamCooldown = BEAM_CD_MAX;
    const beamDmg = getBulletDamage() * 9;
    const halfWidth = 38 * getUnitScale();
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (Math.abs(enemies[i].x - beamX) < enemies[i].w * 0.9 + halfWidth) {
        if (damageEnemy(enemies[i], beamDmg)) enemies.splice(i, 1);
      }
    }
    playTone(140, 0.35, 'sawtooth', 0.06);
    refreshUI();
  });

  document.getElementById('btn-prestige').addEventListener('click', () => {
    const gain = getPendingDarkMatter();
    if (gain <= 0) return;
    state.darkMatter += gain;
    state.credits = 0;
    state.wave = 1;
    state.upgrades = { damage: 1, fireRate: 1, drones: 0, multishot: 0, creditAmp: 0 };
    bullets = [];
    spawnWave(1);
    playTone(660, 0.25, 'sine', 0.06);
    saveState();
    refreshUI();
  });

  document.getElementById('btn-sfx').addEventListener('click', () => {
    state.sfx = !state.sfx;
    if (state.sfx) playTone(520, 0.08, 'sine', 0.04);
    saveState();
    refreshUI();
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    state = defaultState();
    bullets = [];
    particles = [];
    floatTexts = [];
    spawnWave(1);
    saveState();
    refreshUI();
  });

  function refreshUI() {
    document.getElementById('ui-wave').textContent = state.wave;
    document.getElementById('ui-credits').textContent = fmt(state.credits);
    document.getElementById('ui-dps').textContent = fmt(calcDps());
    document.getElementById('btn-sfx').textContent = state.sfx ? '音: ON' : '音: OFF';

    const dmWrap = document.getElementById('ui-dm-wrap');
    dmWrap.classList.toggle('hidden', state.darkMatter <= 0);
    if (state.darkMatter > 0) {
      document.getElementById('ui-dm').textContent = fmt(state.darkMatter);
      document.getElementById('ui-dm-mult').textContent = `x${getDmMultiplier().toFixed(2)}`;
    }

    const defeated = Math.max(0, totalWaveEnemies - enemies.length);
    document.getElementById('ui-wave-count').textContent = `${defeated} / ${totalWaveEnemies}`;
    document.getElementById('ui-wave-bar').style.width = `${totalWaveEnemies ? (defeated / totalWaveEnemies) * 100 : 0}%`;

    const beamBtn = document.getElementById('btn-beam');
    beamBtn.disabled = beamCooldown > 0;
    beamBtn.textContent = beamCooldown > 0 ? `軌道レーザー (${Math.ceil(beamCooldown)}s)` : '軌道レーザー発射';

    for (const def of UPGRADE_DEFS) {
      const btn = upgradeButtons[def.id];
      const lv = state.upgrades[def.id];
      const isMax = lv >= def.max;
      const cost = getUpgradeCost(def);
      btn.querySelector('[data-lv]').textContent = isMax ? 'MAX' : `Lv.${lv}`;
      btn.querySelector('[data-desc]').textContent = def.desc(lv);
      btn.querySelector('[data-cost]').textContent = isMax ? '完了' : `${fmt(cost)} CR`;
      btn.disabled = isMax || state.credits < cost;
    }

    const pendingDm = getPendingDarkMatter();
    const pBtn = document.getElementById('btn-prestige');
    pBtn.disabled = pendingDm <= 0;
    pBtn.textContent = `+${fmt(pendingDm)} DM`;
    document.getElementById('ui-prestige-desc').textContent = pendingDm > 0 ? `全火力 +${pendingDm * 25}% で周回` : 'Wave 5 到達で解放';
  }

  function drawSprite(grid, cx, cy, px, color) {
    const startX = cx - (grid[0].length * px) / 2;
    const startY = cy - (grid.length * px) / 2;
    ctx.fillStyle = color;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[0].length; c++) {
        if (grid[r][c] === '1') {
          ctx.fillRect(Math.round(startX + c * px), Math.round(startY + r * px), Math.ceil(px), Math.ceil(px));
        }
      }
    }
  }

  function update(dt) {
    const s = getUnitScale();
    for (const st of stars) {
      st.y += st.sp * dt;
      if (st.y > H) {
        st.y = 0;
        st.x = Math.random() * W;
      }
    }

    if (beamCooldown > 0) beamCooldown = Math.max(0, beamCooldown - dt);
    if (beamActive > 0) beamActive = Math.max(0, beamActive - dt);
    if (shieldFlash > 0) shieldFlash = Math.max(0, shieldFlash - dt);

    const target = getTargetEnemy(turretX);
    if (target) turretX += (Math.max(36, Math.min(W - 36, target.x)) - turretX) * Math.min(1, dt * 4.5);

    fireCooldown -= dt;
    if (fireCooldown <= 0 && enemies.length) {
      firePlayerVolley(null);
      fireCooldown = 1 / getFireRate();
    }

    const now = performance.now() / 1000;
    while (droneTimers.length < state.upgrades.drones) droneTimers.push(Math.random() * 0.5);
    for (let i = 0; i < state.upgrades.drones; i++) {
      droneTimers[i] -= dt;
      if (droneTimers[i] <= 0 && enemies.length) {
        const side = i % 2 === 0 ? -1 : 1;
        const tier = Math.floor(i / 2) + 1;
        const dx = Math.max(24, Math.min(W - 24, turretX + side * (34 + tier * 26) * s + Math.sin(now * 2.5 + i) * 7));
        const dy = H - 62 - tier * 11 * s;
        const t = enemies[i % enemies.length];
        const ang = Math.atan2(t.y - dy, t.x - dx);
        bullets.push({
          x: dx,
          y: dy,
          vx: Math.cos(ang) * 440 * s,
          vy: Math.sin(ang) * 440 * s,
          dmg: getBulletDamage() * 0.65,
          color: '#34d399',
          r: 2.8 * Math.min(1.3, s)
        });
        droneTimers[i] = 0.72;
      }
    }

    const marchSpeed = (32 + Math.min(68, state.wave * 3.2)) * s * (enemies.length <= 3 ? 1.45 : 1);
    let hitEdge = false;
    for (const e of enemies) {
      e.x += fleetDir * marchSpeed * dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.x < e.w / 2 + 18 || e.x > W - e.w / 2 - 18) hitEdge = true;
    }
    if (hitEdge) {
      fleetDir *= -1;
      for (const e of enemies) {
        e.x = Math.max(e.w / 2 + 18, Math.min(W - e.w / 2 - 18, e.x));
        e.y += (e.type === 'boss' ? 10 : 15) * s;
      }
    }

    const shieldLineY = H - 56;
    if (enemies.some((e) => e.y + e.h / 2 >= shieldLineY)) {
      shieldFlash = 0.45;
      spawnWave(state.wave);
      return;
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -16 || b.x > W + 16 || b.y < -16 || b.y > H + 16) {
        bullets.splice(i, 1);
        continue;
      }
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (Math.abs(b.x - e.x) < e.w * 0.55 + b.r && Math.abs(b.y - e.y) < e.h * 0.55 + b.r) {
          if (damageEnemy(e, b.dmg)) enemies.splice(j, 1);
          bullets.splice(i, 1);
          break;
        }
      }
    }

    if (enemies.length === 0) {
      state.wave += 1;
      state.highestWave = Math.max(state.highestWave, state.wave);
      spawnWave(state.wave);
      saveState();
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.y -= 34 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatTexts.splice(i, 1);
    }
  }

  function draw() {
    const s = getUnitScale();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#050816');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    for (const st of stars) {
      ctx.fillStyle = `rgba(226,232,240,${st.a})`;
      ctx.fillRect(st.x, st.y, st.r, st.r);
    }

    const shieldLineY = H - 56;
    ctx.strokeStyle = shieldFlash > 0 ? 'rgba(244,63,94,0.9)' : 'rgba(56,189,248,0.28)';
    ctx.lineWidth = shieldFlash > 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(0, shieldLineY);
    ctx.lineTo(W, shieldLineY);
    ctx.stroke();

    if (beamActive > 0) {
      const alpha = Math.min(1, beamActive / 0.6);
      const outer = 38 * s;
      const inner = 9 * s;
      ctx.fillStyle = `rgba(56,189,248,${alpha * 0.28})`;
      ctx.fillRect(beamX - outer, 0, outer * 2, H - 36);
      ctx.fillStyle = `rgba(224,242,254,${alpha * 0.92})`;
      ctx.fillRect(beamX - inner, 0, inner * 2, H - 36);
    }

    for (const e of enemies) {
      const px = (e.type === 'boss' ? 5.8 : 3.2) * s;
      drawSprite(SPRITES[e.type], e.x, e.y, px, e.hitFlash > 0 ? '#ffffff' : e.color);
      if (e.hp < e.maxHp || e.type === 'boss') {
        const bw = (e.type === 'boss' ? 104 : 32) * s;
        const bh = (e.type === 'boss' ? 5.5 : 3) * Math.min(1.25, s);
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(e.x - bw / 2, e.y - e.h / 2 - 10, bw, bh);
        ctx.fillStyle = e.type === 'boss' ? '#fb7185' : '#38bdf8';
        ctx.fillRect(e.x - bw / 2, e.y - e.h / 2 - 10, bw * Math.max(0, e.hp / e.maxHp), bh);
      }
    }

    const now = performance.now() / 1000;
    for (let i = 0; i < state.upgrades.drones; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = Math.floor(i / 2) + 1;
      const dx = Math.max(24, Math.min(W - 24, turretX + side * (34 + tier * 26) * s + Math.sin(now * 2.5 + i) * 7));
      const dy = H - 62 - tier * 11 * s;
      const dr = 6 * s;
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.moveTo(dx, dy - dr);
      ctx.lineTo(dx + dr * 0.85, dy + dr * 0.7);
      ctx.lineTo(dx - dr * 0.85, dy + dr * 0.7);
      ctx.closePath();
      ctx.fill();
    }

    drawSprite(SPRITES.turret, turretX, H - 28, 3.8 * s, '#38bdf8');

    for (const b of bullets) {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.font = `bold ${Math.round(13 * Math.min(1.25, s))}px Consolas, monospace`;
    ctx.textAlign = 'center';
    for (const ft of floatTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / 0.8);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  resizeCanvas();
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => resizeCanvas()).observe(canvasWrap);
  }
  window.addEventListener('resize', resizeCanvas);

  spawnWave(state.wave);
  refreshUI();
  let lastTime = performance.now();
  let uiTick = 0;
  let saveTick = 0;

  (function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    uiTick += dt;
    saveTick += dt;
    if (uiTick >= 0.12) {
      refreshUI();
      uiTick = 0;
    }
    if (saveTick >= 5) {
      saveState();
      saveTick = 0;
    }
    requestAnimationFrame(loop);
  })(performance.now());
})();
