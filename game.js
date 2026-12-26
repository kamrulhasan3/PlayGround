/* ==========================================================================
   Pip's Big Day — a tiny platform adventure
   Hand-rolled canvas platformer. No engine, no dependencies.
   Logical render space: 960 × 540 (15 rows of 36px tiles).
   ========================================================================== */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Constants & small helpers
  // ---------------------------------------------------------------------------
  const VIEW_W = 960;
  const VIEW_H = 540;
  const TILE = 36;
  const ROWS = 15;
  const RENDER_SCALE = 1600 / VIEW_W;
  const TAU = Math.PI * 2;

  const PHYS = {
    gravityHold: 1900,
    gravityRelease: 3100,
    gravityDown: 2350,
    jumpSpeed: 800,
    maxFall: 980,
    walkSpeed: 205,
    runSpeed: 330,
    accelGround: 2600,
    accelAir: 1900,
    frictionGround: 2900,
    frictionAir: 550,
    coyote: 0.1,
    jumpBuffer: 0.12,
    stompBounce: 540,
    stompBounceHeld: 730,
    enemyGravity: 2200,
    powerupSpeed: 76,
  };

  const SMALL = { w: 26, h: 34 };
  const BIG = { w: 30, h: 50 };
  const SOLID_CHARS = new Set(['#', 'B', 'Q', 'M', 'U', 'S', 'P']);
  const INK = '#18233f';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const approach = (v, target, step) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOutQuad = (t) => {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  };
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const hash = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  const rectsOverlap = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  const mod = (n, m) => ((n % m) + m) % m;

  function rrPath(c, x, y, w, h, r) {
    const q = Math.min(typeof r === 'number' ? r : 0, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.moveTo(x + q, y);
    c.arcTo(x + w, y, x + w, y + h, q);
    c.arcTo(x + w, y + h, x, y + h, q);
    c.arcTo(x, y + h, x, y, q);
    c.arcTo(x, y, x + w, y, q);
    c.closePath();
  }

  function fillRR(c, x, y, w, h, r, fill, stroke, lw = 2) {
    rrPath(c, x, y, w, h, r);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke();
    }
  }

  function circle(c, x, y, r, fill, stroke, lw = 2) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke();
    }
  }

  function starPath(c, x, y, outer, inner, points = 5, rotation = -Math.PI / 2) {
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = rotation + (i * Math.PI) / points;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  }

  // ---------------------------------------------------------------------------
  // Themes
  // ---------------------------------------------------------------------------
  const THEMES = {
    meadow: {
      key: 'meadow',
      sky: [[0, '#45aeea'], [0.56, '#96dbfa'], [1, '#e8fbff']],
      sun: { x: 750, y: 112, r: 46, glow: 'rgba(255,238,152,0.62)', color: '#fff1a6', edge: '#ffd978', moon: false },
      cloud: { fill: '#ffffff', shade: '#c5e8f8', alpha: 0.94 },
      farHillBack: '#a8e3d0',
      farHill: '#8bd8c3',
      midHill: '#58bd88',
      tree: '#3d9f75',
      treeDark: '#2d8061',
      treeTrunk: '#7a513b',
      hills: {
        jagged: false, farFactor: 0.12, farBase: 464, farAmp: 86, farFreq: 0.0058, farPhase: 0.5,
        midFactor: 0.27, midBase: 502, midAmp: 66, midFreq: 0.0092, midPhase: 2.2, treeGap: 106, treeKind: 'round',
      },
      grass: '#55c76b', grassLight: '#98ea82', grassDark: '#2f9854',
      dirt: '#b96f46', dirtDark: '#965233', dirtLight: '#d68d60',
      brick: '#d77c51', brickDark: '#994a2d', brickLight: '#f1a375',
      stone: '#94a7c2', stoneDark: '#596b8d', stoneLight: '#c8d5e8',
      pipe: '#34b96f', pipeLight: '#88eea7', pipeDark: '#16784a',
      plank: '#d49a5b', plankDark: '#8f5931', plankLight: '#f3bc76',
      spike: '#c3cee0', spikeDark: '#4b5977',
      used: '#b98a62', usedDark: '#805f40', usedLight: '#dcb38c',
      gold: '#ffc83d', goldLight: '#ffe680', goldDark: '#a45a16',
      flag: '#ef4b3f',
      castle: { wall: '#fff0d2', shade: '#e4c79d', roof: '#e95845', roofDark: '#b2382e', door: '#6f3d2a', window: '#ffd66b' },
      stars: 0,
      ambient: 'petal',
    },
    sunset: {
      key: 'sunset',
      sky: [[0, '#f26f6b'], [0.5, '#ffa56d'], [1, '#ffe2a6']],
      sun: { x: 742, y: 238, r: 82, glow: 'rgba(255,214,130,0.58)', color: '#ffeeb0', edge: '#ffb45e', moon: false },
      cloud: { fill: '#ffe4d1', shade: '#f0a391', alpha: 0.8 },
      farHillBack: '#eb9c9b',
      farHill: '#c96e85',
      midHill: '#8e4a78',
      tree: '#74386b',
      treeDark: '#5c2b5d',
      treeTrunk: '#48294f',
      hills: {
        jagged: true, farFactor: 0.11, farBase: 468, farAmp: 158, farFreq: 0.0039, farPhase: 0.7,
        midFactor: 0.27, midBase: 504, midAmp: 64, midFreq: 0.0086, midPhase: 1.5, treeGap: 118, treeKind: 'round',
      },
      grass: '#dfb64f', grassLight: '#f6d874', grassDark: '#b0852c',
      dirt: '#9b5a4a', dirtDark: '#7b423b', dirtLight: '#bd7a61',
      brick: '#c96b58', brickDark: '#8a3c37', brickLight: '#ea9c7e',
      stone: '#b29bb8', stoneDark: '#75618e', stoneLight: '#d8c3dc',
      pipe: '#d98b3e', pipeLight: '#f7c278', pipeDark: '#96511f',
      plank: '#b9784f', plankDark: '#7e4a33', plankLight: '#dba078',
      spike: '#d6c4da', spikeDark: '#625176',
      used: '#a77d70', usedDark: '#735149', usedLight: '#cba598',
      gold: '#ffd15c', goldLight: '#fff0a8', goldDark: '#a25a1e',
      flag: '#fff1c9',
      castle: { wall: '#ffe4c2', shade: '#e6b690', roof: '#b8445c', roofDark: '#872d45', door: '#5c3347', window: '#ffe08a' },
      stars: 0,
      ambient: 'leaf',
    },
    night: {
      key: 'night',
      sky: [[0, '#0d1538'], [0.52, '#282c6b'], [1, '#65458f']],
      sun: { x: 772, y: 108, r: 45, glow: 'rgba(206,198,255,0.4)', color: '#fff2c9', edge: '#f2dca0', moon: true },
      cloud: { fill: '#605ba4', shade: '#3b3979', alpha: 0.55 },
      farHillBack: '#3b408a',
      farHill: '#2c3271',
      midHill: '#21275b',
      tree: '#1a2150',
      treeDark: '#13183e',
      treeTrunk: '#121637',
      hills: {
        jagged: true, farFactor: 0.11, farBase: 470, farAmp: 148, farFreq: 0.0038, farPhase: 2.1,
        midFactor: 0.27, midBase: 504, midAmp: 62, midFreq: 0.008, midPhase: 0.9, treeGap: 98, treeKind: 'pine',
      },
      grass: '#3ca891', grassLight: '#74dab7', grassDark: '#1f7975',
      dirt: '#4b437a', dirtDark: '#332c5c', dirtLight: '#6e61a2',
      brick: '#7a6bb0', brickDark: '#463b78', brickLight: '#a99cd9',
      stone: '#6d78b5', stoneDark: '#3e477f', stoneLight: '#a6b1e8',
      pipe: '#8a58c6', pipeLight: '#c99af5', pipeDark: '#4f2d86',
      plank: '#8b6bb0', plankDark: '#58407e', plankLight: '#b696da',
      spike: '#bbc6f0', spikeDark: '#3f4883',
      used: '#5e5b98', usedDark: '#3a376b', usedLight: '#8885c4',
      gold: '#ffd35a', goldLight: '#fff4b0', goldDark: '#9d5a24',
      flag: '#ffc857',
      castle: { wall: '#5b5b9b', shade: '#3f4079', roof: '#e06c9f', roofDark: '#9d3e77', door: '#1c1d47', window: '#ffe08a' },
      stars: 1,
      ambient: 'firefly',
    },
  };

  // ---------------------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  const ui = {
    score: $('score'), coins: $('coins'), world: $('world'), time: $('time'), lives: $('lives'),
    timeStat: $('timeStat'), pauseBtn: $('pauseBtn'), soundBtn: $('soundBtn'),
    titleOverlay: $('titleOverlay'), pauseOverlay: $('pauseOverlay'), resultOverlay: $('resultOverlay'),
    startBtn: $('startBtn'), resumeBtn: $('resumeBtn'), restartBtn: $('restartBtn'), quitBtn: $('quitBtn'),
    resultBadge: $('resultBadge'), resultEyebrow: $('resultEyebrow'), resultTitle: $('resultTitle'),
    resultSub: $('resultSub'), resultStats: $('resultStats'), resultPrimary: $('resultPrimary'),
    resultSecondary: $('resultSecondary'), toast: $('toast'),
    touchButtons: Array.from(document.querySelectorAll('.touch-btn')),
  };

  // ---------------------------------------------------------------------------
  // Sound: tiny synthesised bleeps, no audio files
  // ---------------------------------------------------------------------------
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    init() {
      if (this.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.75;
        this.master.connect(this.ctx.destination);
      } catch (_) {
        this.ctx = null;
      }
    },
    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },
    tone(freq, dur, opts = {}) {
      if (this.muted || !this.ctx) return;
      try {
        const t0 = this.ctx.currentTime + (opts.delay || 0);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = opts.type || 'square';
        osc.frequency.setValueAtTime(freq, t0);
        if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
        const vol = opts.vol ?? 0.04;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.04);
      } catch (_) { /* audio is a nicety, never a blocker */ }
    },
    seq(notes, opts = {}) {
      notes.forEach((n, i) => {
        const freq = Array.isArray(n) ? n[0] : n;
        const extra = Array.isArray(n) ? n[1] : 0;
        this.tone(freq, opts.dur || 0.14, {
          type: opts.type || 'square', vol: opts.vol ?? 0.04, delay: (opts.delay || 0) + i * (opts.step || 0.08) + extra,
        });
      });
    },
  };

  const sfx = {
    jump() { audio.tone(300, 0.16, { type: 'square', vol: 0.032, slideTo: 580 }); audio.tone(600, 0.1, { type: 'triangle', vol: 0.026, delay: 0.02, slideTo: 920 }); },
    coin() { audio.tone(988, 0.07, { vol: 0.032 }); audio.tone(1319, 0.15, { vol: 0.032, delay: 0.07 }); },
    stomp() { audio.tone(190, 0.1, { type: 'triangle', vol: 0.085, slideTo: 70 }); audio.tone(240, 0.05, { vol: 0.025, slideTo: 100 }); },
    bump() { audio.tone(140, 0.09, { type: 'triangle', vol: 0.075, slideTo: 85 }); },
    brick() { audio.tone(230, 0.12, { vol: 0.035, slideTo: 70 }); audio.tone(100, 0.14, { type: 'triangle', vol: 0.08, slideTo: 55 }); },
    powerupSpawn() { audio.seq([392, 523, 659], { step: 0.055, dur: 0.11, vol: 0.03 }); },
    powerup() { audio.seq([523, 659, 784, 1047, 1319], { step: 0.07, dur: 0.13, vol: 0.04 }); },
    hurt() { audio.tone(520, 0.26, { type: 'sawtooth', vol: 0.036, slideTo: 150 }); },
    die() { audio.seq([659, 523, 415, 311, 233], { step: 0.11, dur: 0.16, vol: 0.038 }); },
    win() {
      audio.seq([523, 659, 784, 1047, 784, 1047, 1319], { step: 0.115, dur: 0.2, vol: 0.036 });
      audio.seq([262, 330, 392, 523, 392, 523, 659], { step: 0.115, dur: 0.22, vol: 0.03, type: 'triangle' });
    },
    checkpoint() { audio.tone(660, 0.1, { vol: 0.034 }); audio.tone(880, 0.18, { vol: 0.034, delay: 0.09 }); },
    pause() { audio.tone(440, 0.08, { type: 'triangle', vol: 0.055 }); },
    select() { audio.tone(660, 0.07, { vol: 0.032 }); audio.tone(990, 0.1, { vol: 0.032, delay: 0.06 }); },
    oneUp() { audio.seq([523, 659, 784, 1319], { step: 0.09, dur: 0.15, vol: 0.038 }); },
  };

  // ---------------------------------------------------------------------------
  // Game state
  // ---------------------------------------------------------------------------
  const state = {
    mode: 'title', // title | playing | paused | dead | win | gameover
    levelIndex: 0,
    level: null,
    player: null,
    score: 0,
    coins: 0,
    lives: 3,
    timeLeft: 0,
    levelCoins: 0,
    levelStartScore: 0,
    levelStartCoins: 0,
    checkpoint: null,
    cameraX: 0,
    shake: 0,
    time: 0,
    particles: [],
    ambient: [],
    deadTimer: 0,
    deadDuration: 1.15,
    deadCause: 'hit',
    win: null,
    result: null,
    titleBob: 0,
  };

  const input = { left: false, right: false, jump: false, run: false };
  let toastTimer = 0;

  function getLevels() {
    return window.PIP_LEVELS || [];
  }

  // ---------------------------------------------------------------------------
  // Level parsing
  // ---------------------------------------------------------------------------
  function makeEnemy(col, row, runner) {
    const size = runner ? 24 : 28;
    return {
      kind: 'enemy',
      type: runner ? 'runner' : 'grumble',
      x: col * TILE + (TILE - size) / 2,
      y: (row + 1) * TILE - size,
      w: size, h: size, vx: 0, vy: 0,
      dir: -1, speed: runner ? 76 : 42,
      onGround: false, squashT: 0, walkT: (col * 0.73) % 6, remove: false,
    };
  }

  function makePowerup(col, row) {
    // Pop out on top of the block, then wander toward the player who woke it.
    const towardPlayer = state.player && state.player.x + state.player.w / 2 < col * TILE + TILE / 2 ? -1 : 1;
    return {
      kind: 'powerup',
      x: col * TILE + 5, y: row * TILE - 27,
      w: 26, h: 26, vx: 0, vy: -280, dir: towardPlayer,
      onGround: false, age: 0, walkT: 0, remove: false,
    };
  }

  function parseLevel(def, index) {
    const width = def.map[0].length;
    const grid = def.map.map((row) => (row + ' '.repeat(width)).slice(0, width).split(''));
    const level = {
      def, index, width, widthPx: width * TILE, grid,
      coins: [], enemies: [], powerups: [], checkpoints: [], pipes: [], bumps: new Map(),
      start: { cx: 3 * TILE + TILE / 2, feetY: 13 * TILE },
      goal: null, totalCoinBlocks: 0, totalCoins: 0,
    };

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < width; c++) {
        const ch = grid[r][c];
        if (ch === '@') {
          level.start = { cx: c * TILE + TILE / 2, feetY: (r + 1) * TILE };
          grid[r][c] = ' ';
        } else if (ch === 'o') {
          level.coins.push({ x: c * TILE + 8, y: r * TILE + 8, w: 20, h: 20, taken: false, phase: c * 0.73 + r * 0.41 });
          grid[r][c] = ' ';
        } else if (ch === 'e' || ch === 'r') {
          level.enemies.push(makeEnemy(c, r, ch === 'r'));
          grid[r][c] = ' ';
        } else if (ch === 'C') {
          level.checkpoints.push({ x: c * TILE + TILE / 2, feetY: (r + 1) * TILE, col: c, active: false, phase: (c * 0.5) % 3 });
          grid[r][c] = ' ';
        } else if (ch === 'G') {
          level.goal = { x: c * TILE + TILE / 2, baseY: (r + 1) * TILE, col: c, poleTop: (r + 1) * TILE - 7 * TILE };
          grid[r][c] = ' ';
        } else if (ch === 'Q') {
          level.totalCoinBlocks++;
        }
      }
    }
    if (!level.goal) {
      const col = Math.max(4, width - 8);
      level.goal = { x: col * TILE + TILE / 2, baseY: 13 * TILE, col, poleTop: 13 * TILE - 7 * TILE };
    }
    level.totalCoins = level.coins.length + level.totalCoinBlocks;

    // Pipes are stored as rectangles so they can be drawn as one smooth object.
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < width; c++) {
        if (grid[r][c] !== 'P') continue;
        const topEdge = r === 0 || grid[r - 1][c] !== 'P';
        const leftEdge = c === 0 || grid[r][c - 1] !== 'P';
        if (!topEdge || !leftEdge) continue;
        let pw = 0;
        while (c + pw < width && grid[r][c + pw] === 'P') pw++;
        let ph = 1;
        while (r + ph < ROWS && grid[r + ph][c] === 'P') ph++;
        level.pipes.push({ x: c * TILE, y: r * TILE, w: pw * TILE, h: ph * TILE });
      }
    }
    return level;
  }

  function createPlayer(cx, feetY, big = false) {
    const size = big ? BIG : SMALL;
    return {
      x: cx - size.w / 2, y: feetY - size.h, w: size.w, h: size.h,
      vx: 0, vy: 0, facing: 1, big,
      onGround: true, coyote: 0, jumpBuf: 0,
      invuln: 0, walkPhase: 0, blinkT: 1.8, landSquash: 0, jumpStretch: 0,
      growQueued: false, visible: true, rot: 0, prevBottom: feetY, prevVy: 0, moving: false,
    };
  }

  function initAmbient(themeKey) {
    const seedBase = themeKey === 'meadow' ? 11.3 : themeKey === 'sunset' ? 47.9 : 83.1;
    state.ambient = Array.from({ length: 16 }, (_, i) => ({
      x: hash(seedBase + i * 2.17) * (VIEW_W + 80) - 40,
      y: hash(seedBase + i * 5.31 + 9) * (VIEW_H + 60) - 20,
      size: 0.65 + hash(seedBase + i * 7.7) * 0.8,
      speedX: (hash(seedBase + i * 3.9) - 0.5) * 18,
      speedY: 8 + hash(seedBase + i * 1.3) * 18,
      phase: hash(seedBase + i * 4.4) * TAU,
      spin: (hash(seedBase + i * 8.8) - 0.5) * 1.6,
    }));
  }

  function loadLevel(index, opts = {}) {
    const defs = getLevels();
    state.levelIndex = clamp(index, 0, defs.length - 1);
    const def = defs[state.levelIndex];
    state.level = parseLevel(def, state.levelIndex);
    state.timeLeft = def.time;
    state.levelCoins = 0;
    state.checkpoint = null;
    state.cameraX = 0;
    state.shake = 0;
    state.particles = [];
    state.win = null;
    state.deadTimer = 0;
    state.result = null;
    state.levelStartScore = state.score;
    state.levelStartCoins = state.coins;
    state.player = createPlayer(state.level.start.cx, state.level.start.feetY, false);
    initAmbient(def.theme);
    if (opts.centerCamera) {
      state.cameraX = clamp(state.player.x + state.player.w / 2 - VIEW_W * 0.42, 0, Math.max(0, state.level.widthPx - VIEW_W));
      state.player.prevBottom = state.player.y + state.player.h;
    }
    updateHUD(true);
  }

  // ---------------------------------------------------------------------------
  // HUD, overlays and toasts
  // ---------------------------------------------------------------------------
  function updateHUD(force = false) {
    const defs = getLevels();
    const def = defs[state.levelIndex] || { number: '1-1', time: 180 };
    const scoreText = padScore(state.score);
    const coinsText = String(state.coins).padStart(2, '0');
    const timeText = String(Math.max(0, Math.ceil(state.timeLeft)));
    const filled = clamp(state.lives, 0, 3);
    const livesText = '♥'.repeat(filled) + '♡'.repeat(Math.max(0, 3 - filled));
    if (force || ui.score.textContent !== scoreText) ui.score.textContent = scoreText;
    if (force || ui.coins.textContent !== coinsText) ui.coins.textContent = coinsText;
    if (force || ui.world.textContent !== def.number) ui.world.textContent = def.number;
    if (force || ui.time.textContent !== timeText) ui.time.textContent = timeText;
    if (force || ui.lives.textContent !== livesText) {
      ui.lives.textContent = livesText;
      ui.lives.setAttribute('aria-label', `${state.lives} ${state.lives === 1 ? 'life' : 'lives'}`);
    }
    ui.timeStat.classList.toggle('is-low', state.mode === 'playing' && state.timeLeft <= 30);
  }

  let lastPauseDisabled = null;
  let lastPauseClass = null;
  function updateHUDButtons() {
    const canPause = state.mode === 'playing' || state.mode === 'paused';
    const disabled = !canPause;
    if (lastPauseDisabled !== disabled) {
      ui.pauseBtn.disabled = disabled;
      lastPauseDisabled = disabled;
    }
    const pausedClass = state.mode === 'paused';
    if (lastPauseClass !== pausedClass) {
      ui.pauseBtn.classList.toggle('is-paused', pausedClass);
      ui.pauseBtn.setAttribute('aria-label', pausedClass ? 'Resume game' : 'Pause game');
      ui.pauseBtn.title = pausedClass ? 'Resume (P)' : 'Pause (P)';
      lastPauseClass = pausedClass;
    }
  }

  function setOverlay(el, show) {
    el.classList.toggle('hidden', !show);
    el.setAttribute('aria-hidden', show ? 'false' : 'true');
  }

  function showToast(title, subtitle) {
    window.clearTimeout(toastTimer);
    ui.toast.replaceChildren();
    const strong = document.createElement('strong');
    strong.textContent = title;
    const span = document.createElement('span');
    span.textContent = subtitle;
    ui.toast.append(strong, span);
    ui.toast.classList.add('show');
    toastTimer = window.setTimeout(() => ui.toast.classList.remove('show'), 2600);
  }

  function hideToast() {
    window.clearTimeout(toastTimer);
    ui.toast.classList.remove('show');
  }

  function clearInputs() {
    input.left = input.right = input.jump = input.run = false;
    ui.touchButtons.forEach((b) => b.classList.remove('is-down'));
  }

  function syncSoundButton() {
    ui.soundBtn.classList.toggle('is-muted', audio.muted);
    ui.soundBtn.setAttribute('aria-label', audio.muted ? 'Unmute sound' : 'Mute sound');
    ui.soundBtn.title = audio.muted ? 'Sound off (M)' : 'Sound on (M)';
  }

  function toggleMute() {
    audio.muted = !audio.muted;
    if (!audio.muted) {
      audio.unlock();
      sfx.select();
    }
    try { window.localStorage.setItem('pip-muted', audio.muted ? '1' : '0'); } catch (_) { /* ignore */ }
    syncSoundButton();
  }

  // ---------------------------------------------------------------------------
  // Game flow
  // ---------------------------------------------------------------------------
  function enterTitle() {
    clearInputs();
    hideToast();
    state.mode = 'title';
    state.score = 0;
    state.coins = 0;
    state.lives = 3;
    state.checkpoint = null;
    state.result = null;
    state.win = null;
    loadLevel(0);
    setOverlay(ui.titleOverlay, true);
    setOverlay(ui.pauseOverlay, false);
    setOverlay(ui.resultOverlay, false);
    updateHUD(true);
    updateHUDButtons();
  }

  function startGame() {
    audio.unlock();
    clearInputs();
    hideToast();
    state.score = 0;
    state.coins = 0;
    state.lives = 3;
    state.checkpoint = null;
    state.result = null;
    state.mode = 'playing';
    setOverlay(ui.titleOverlay, false);
    setOverlay(ui.pauseOverlay, false);
    setOverlay(ui.resultOverlay, false);
    loadLevel(0, { centerCamera: true });
    const def = state.level.def;
    showToast(`World ${def.number} · ${def.name}`, def.hint);
    sfx.select();
    updateHUDButtons();
  }

  function nextLevel() {
    clearInputs();
    hideToast();
    const next = state.levelIndex + 1;
    if (next >= getLevels().length) {
      startGame();
      return;
    }
    state.mode = 'playing';
    state.checkpoint = null;
    state.result = null;
    setOverlay(ui.resultOverlay, false);
    loadLevel(next, { centerCamera: true });
    const def = state.level.def;
    showToast(`World ${def.number} · ${def.name}`, def.hint);
    sfx.select();
    updateHUDButtons();
  }

  function restartLevel() {
    clearInputs();
    hideToast();
    setOverlay(ui.pauseOverlay, false);
    setOverlay(ui.resultOverlay, false);
    state.score = state.levelStartScore;
    state.coins = state.levelStartCoins;
    state.checkpoint = null;
    state.result = null;
    state.mode = 'playing';
    loadLevel(state.levelIndex, { centerCamera: true });
    const def = state.level.def;
    showToast(`World ${def.number} · ${def.name}`, 'Fresh start. You’ve got this.');
    updateHUDButtons();
  }

  function pauseGame() {
    if (state.mode !== 'playing') return;
    state.mode = 'paused';
    clearInputs();
    setOverlay(ui.pauseOverlay, true);
    sfx.pause();
    updateHUDButtons();
    window.setTimeout(() => {
      if (state.mode === 'paused') ui.resumeBtn.focus({ preventScroll: true });
    }, 40);
  }

  function resumeGame() {
    if (state.mode !== 'paused') return;
    state.mode = 'playing';
    clearInputs();
    setOverlay(ui.pauseOverlay, false);
    sfx.select();
    updateHUDButtons();
    canvas.focus({ preventScroll: true });
  }

  function togglePause() {
    if (state.mode === 'playing') pauseGame();
    else if (state.mode === 'paused') resumeGame();
  }

  function triggerResultPrimary() {
    if (!state.result) return;
    sfx.select();
    const action = state.result.primaryAction;
    if (action === 'nextLevel') nextLevel();
    else if (action === 'restartGame') startGame();
    else if (action === 'retry') {
      state.mode = 'title';
      startGame();
    }
  }

  function showResult(data) {
    state.result = data;
    ui.resultBadge.textContent = data.badge || '★';
    ui.resultBadge.classList.toggle('is-sad', Boolean(data.sad));
    ui.resultEyebrow.textContent = data.eyebrow;
    ui.resultTitle.textContent = data.title;
    ui.resultSub.textContent = data.sub;
    ui.resultPrimary.textContent = data.primary;
    ui.resultSecondary.textContent = data.secondary || 'Back to title';
    ui.resultStats.replaceChildren();
    (data.stats || []).forEach(([label, value]) => {
      const cell = document.createElement('div');
      cell.className = 'result-stat';
      const span = document.createElement('span');
      span.textContent = label;
      const strong = document.createElement('strong');
      strong.textContent = value;
      cell.append(span, strong);
      ui.resultStats.append(cell);
    });
    setOverlay(ui.resultOverlay, true);
    updateHUDButtons();
    window.setTimeout(() => {
      if (state.result === data) ui.resultPrimary.focus({ preventScroll: true });
    }, 80);
  }

  function showCourseClear() {
    const def = state.level.def;
    const win = state.win;
    const isFinal = state.levelIndex >= getLevels().length - 1;
    if (isFinal) {
      showResult({
        type: 'victory',
        badge: '★',
        eyebrow: 'Adventure complete',
        title: 'You Did It, Pip!',
        sub: 'All three worlds are saved. Time for a well-earned nap.',
        stats: [['Score', padScore(state.score)], ['Coins', String(state.coins)], ['Flag bonus', `+${win.flagBonus + win.timeBonus}`]],
        primary: 'Play Again',
        secondary: 'Back to title',
        primaryAction: 'restartGame',
      });
    } else {
      showResult({
        type: 'clear',
        badge: '★',
        eyebrow: `World ${def.number} clear`,
        title: 'Course Clear!',
        sub: `${def.name} · ${state.levelCoins} ${state.levelCoins === 1 ? 'coin' : 'coins'} pocketed`,
        stats: [['Flag bonus', `+${win.flagBonus}`], ['Time bonus', `+${win.timeBonus}`], ['Score', padScore(state.score)]],
        primary: 'Next Level →',
        secondary: 'Back to title',
        primaryAction: 'nextLevel',
      });
    }
  }

  function showGameOver() {
    const def = state.level.def;
    showResult({
      type: 'gameover',
      badge: '!',
      sad: true,
      eyebrow: 'Game over',
      title: 'Out of Lives',
      sub: `${def.name} got the better of Pip this time.`,
      stats: [['Score', padScore(state.score)], ['Coins', String(state.coins)], ['World', def.number]],
      primary: 'Try Again',
      secondary: 'Back to title',
      primaryAction: 'retry',
    });
  }

  // ---------------------------------------------------------------------------
  // Collision helpers
  // ---------------------------------------------------------------------------
  function tileAt(lvl, c, r) {
    if (c < 0 || c >= lvl.width || r < 0 || r >= ROWS) return ' ';
    return lvl.grid[r][c];
  }

  function isSolidAt(lvl, c, r) {
    if (c < 0 || c >= lvl.width) return true; // invisible side walls
    if (r < 0 || r >= ROWS) return false;
    return SOLID_CHARS.has(lvl.grid[r][c]);
  }

  function isWalkable(lvl, c, r) {
    if (c < 0 || c >= lvl.width) return true;
    if (r < 0 || r >= ROWS) return false;
    const ch = lvl.grid[r][c];
    return SOLID_CHARS.has(ch) || ch === '=';
  }

  function bodyBlocked(lvl, x, y, w, h) {
    const c0 = Math.floor(x / TILE);
    const c1 = Math.floor((x + w - 0.01) / TILE);
    const r0 = Math.floor(y / TILE);
    const r1 = Math.floor((y + h - 0.01) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (isSolidAt(lvl, c, r)) return true;
      }
    }
    return false;
  }

  // Axis-separated tile collision. Returns head-bump info and whether a wall was hit.
  function moveBody(b, dt, lvl, opts = {}) {
    let hitWall = false;

    // Horizontal sweep
    b.x += b.vx * dt;
    if (b.x < 0) { b.x = 0; if (b.vx < 0) b.vx = 0; hitWall = true; }
    if (b.x + b.w > lvl.widthPx) { b.x = lvl.widthPx - b.w; if (b.vx > 0) b.vx = 0; hitWall = true; }
    if (b.vx !== 0) {
      const r0 = Math.floor((b.y + 0.5) / TILE);
      const r1 = Math.floor((b.y + b.h - 0.5) / TILE);
      const c0 = Math.floor(b.x / TILE);
      const c1 = Math.floor((b.x + b.w - 0.01) / TILE);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (!isSolidAt(lvl, c, r)) continue;
          if (b.vx > 0) b.x = c * TILE - b.w - 0.001;
          else b.x = (c + 1) * TILE + 0.001;
          b.vx = 0;
          hitWall = true;
          break;
        }
        if (hitWall) break;
      }
    }

    // Vertical sweep
    const prevBottom = b.y + b.h;
    b.y += b.vy * dt;
    let grounded = false;
    let headTile = null;
    const c0 = Math.floor((b.x + 0.5) / TILE);
    const c1 = Math.floor((b.x + b.w - 0.5) / TILE);

    if (b.vy >= 0) {
      const r0 = Math.floor(b.y / TILE);
      const r1 = Math.floor((b.y + b.h - 0.001) / TILE);
      outerDown: for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (c < 0 || c >= lvl.width || r < 0 || r >= ROWS) continue;
          const ch = lvl.grid[r][c];
          const solid = SOLID_CHARS.has(ch);
          const plank = ch === '=' && !opts.ignoreSemisolid && prevBottom <= r * TILE + 0.75;
          if (!solid && !plank) continue;
          b.y = r * TILE - b.h;
          b.vy = 0;
          grounded = true;
          break outerDown;
        }
      }
    } else {
      const r0 = Math.floor(b.y / TILE);
      const r1 = Math.floor((b.y + b.h - 0.001) / TILE);
      const hits = [];
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (!isSolidAt(lvl, c, r)) continue;
          if (c < 0 || c >= lvl.width || r < 0 || r >= ROWS) continue;
          hits.push({ c, r, ch: lvl.grid[r][c] });
        }
      }
      if (hits.length) {
        // Hit-test only tiles the body's top edge could actually touch.
        const topRow = Math.floor(b.y / TILE);
        const valid = hits.filter((h) => h.r === topRow);
        const chosenList = valid.length ? valid : hits;
        const center = b.x + b.w / 2;
        chosenList.sort((a, c) => Math.abs(a.c * TILE + TILE / 2 - center) - Math.abs(c.c * TILE + TILE / 2 - center));
        const chosen = chosenList[0];
        if (b.y < (chosen.r + 1) * TILE) {
          b.y = (chosen.r + 1) * TILE + 0.001;
          b.vy = 0;
          headTile = chosen;
        }
      }
    }
    b.onGround = grounded;
    return { headTile, hitWall };
  }

  // ---------------------------------------------------------------------------
  // Player actions
  // ---------------------------------------------------------------------------
  function addFloat(x, y, text, color = '#ffffff', size = 16) {
    if (state.particles.length > 420) return;
    state.particles.push({
      kind: 'text', x, y, vx: 0, vy: -46, gravity: 0, life: 0.85, maxLife: 0.85,
      text, color, size, rot: 0, vrot: 0,
    });
  }

  function addCoin(x, y, value, fromBlock = false) {
    state.coins += 1;
    state.levelCoins += 1;
    state.score += value;
    if (state.coins > 0 && state.coins % 100 === 0) {
      if (state.lives < 3) {
        state.lives += 1;
        sfx.oneUp();
        addFloat(x, y - 24, '1-UP', '#a5f3cf', 19);
      } else {
        state.score += 1000;
      }
    }
    addFloat(x, y - 16, `+${value}`, '#fff0a8', fromBlock ? 17 : 15);
    spawnSparks(x, y, { count: fromBlock ? 8 : 6, color: '#ffe27a', speed: 115, life: 0.36, size: 3.2, gravity: 120 });
    updateHUD(true);
  }

  function spawnSparks(x, y, opts = {}) {
    const count = opts.count ?? 8;
    const color = opts.color || '#ffe27a';
    const speed = opts.speed ?? 140;
    const life = opts.life ?? 0.42;
    const size = opts.size ?? 4;
    const gravity = opts.gravity ?? 220;
    for (let i = 0; i < count; i++) {
      if (state.particles.length > 420) break;
      const a = rand(0, TAU);
      const sp = speed * rand(0.35, 1);
      state.particles.push({
        kind: opts.kind || 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.lift || 0),
        gravity, life: life * rand(0.65, 1.15), maxLife: life, size: size * rand(0.7, 1.25),
        color: Array.isArray(color) ? pick(color) : color, rot: rand(0, TAU), vrot: rand(-6, 6),
      });
    }
  }

  function spawnDust(x, y, count = 5, dir = 1, strength = 1) {
    for (let i = 0; i < count; i++) {
      if (state.particles.length > 420) break;
      state.particles.push({
        kind: 'dust', x: x + rand(-8, 8), y: y - rand(0, 4),
        vx: rand(10, 70) * dir * strength + rand(-22, 22), vy: -rand(8, 46) * strength,
        gravity: -18, life: rand(0.26, 0.46), maxLife: 0.46, size: rand(3.2, 6.4), color: '#fff4de',
        rot: 0, vrot: 0, grow: true,
      });
    }
  }

  function spawnBrickDebris(x, y, theme) {
    const colors = [theme.brick, theme.brickLight, theme.brickDark];
    for (let i = 0; i < 7; i++) {
      if (state.particles.length > 420) break;
      state.particles.push({
        kind: 'debris', x: x + rand(-10, 10), y: y + rand(-10, 10),
        vx: rand(-160, 160), vy: rand(-380, -170), gravity: 1750,
        life: rand(0.6, 0.9), maxLife: 0.9, size: rand(5, 8.5), color: pick(colors),
        rot: rand(0, TAU), vrot: rand(-10, 10),
      });
    }
  }

  function spawnConfetti(x, y, count = 26) {
    const colors = ['#ffc83d', '#ef4b3f', '#42d3a4', '#62c6ff', '#fff3d6', '#ff9bc2'];
    for (let i = 0; i < count; i++) {
      if (state.particles.length > 460) break;
      state.particles.push({
        kind: 'confetti', x: x + rand(-30, 30), y: y + rand(-12, 12),
        vx: rand(-270, 270), vy: rand(-540, -160), gravity: 780,
        life: rand(1.15, 2.05), maxLife: 2.05, w: rand(5, 8.5), h: rand(8, 12.5),
        color: pick(colors), rot: rand(0, TAU), vrot: rand(-11, 11), drag: 0.55, sway: rand(1.5, 4),
        phase: rand(0, TAU),
      });
    }
  }

  function tryGrowPlayer(p, lvl) {
    if (p.big) return true;
    const cx = p.x + p.w / 2;
    const feet = p.y + p.h;
    for (const dx of [0, 4, -4, 8, -8]) {
      const nx = cx - BIG.w / 2 + dx;
      const ny = feet - BIG.h;
      if (!bodyBlocked(lvl, nx + 2, ny + 1, BIG.w - 4, BIG.h - 2)) {
        p.x = nx; p.y = ny; p.w = BIG.w; p.h = BIG.h; p.big = true;
        p.growQueued = false;
        p.landSquash = 0;
        p.jumpStretch = 1.2;
        return true;
      }
    }
    p.growQueued = true;
    return false;
  }

  function shrinkPlayer(p) {
    if (!p.big) return;
    const cx = p.x + p.w / 2;
    const feet = p.y + p.h;
    p.big = false;
    p.w = SMALL.w; p.h = SMALL.h;
    p.x = cx - p.w / 2;
    p.y = feet - p.h;
  }

  function hurtPlayer(sourceX) {
    if (state.mode !== 'playing') return;
    const p = state.player;
    if (p.invuln > 0) return;
    if (p.big) {
      shrinkPlayer(p);
      p.invuln = 1.8;
      p.vy = -430;
      p.vx = (p.x + p.w / 2 < sourceX ? -1 : 1) * 235;
      p.onGround = false;
      p.growQueued = false;
      state.shake = Math.max(state.shake, 9);
      spawnSparks(p.x + p.w / 2, p.y + p.h / 2, { count: 12, color: ['#fff3d6', '#ffc83d', '#ff8f7c'], speed: 190, life: 0.45, size: 4.6, gravity: 320 });
      addFloat(p.x + p.w / 2, p.y - 10, 'Oof!', '#ffffff', 18);
      sfx.hurt();
      updateHUD(true);
    } else {
      killPlayer('hit', sourceX);
    }
  }

  function killPlayer(cause, sourceX) {
    if (state.mode !== 'playing') return;
    const p = state.player;
    clearInputs();
    state.mode = 'dead';
    state.deadCause = cause;
    state.deadTimer = 0;
    state.deadDuration = cause === 'pit' ? 0.85 : 1.15;
    state.lives = Math.max(0, state.lives - 1);
    p.vx = 0;
    p.jumpBuf = 0;
    p.invuln = 0;
    p.growQueued = false;
    if (cause === 'pit') {
      p.visible = false;
    } else {
      p.visible = true;
      p.vy = -560;
      p.onGround = false;
      p.rot = 0;
      addFloat(p.x + p.w / 2, p.y - 10, cause === 'time' ? 'Time up!' : 'Ouch!', '#ffb7ab', 20);
      spawnSparks(p.x + p.w / 2, p.y + p.h / 2, { count: 12, color: ['#fff3d6', '#ffb7ab', '#ffc83d'], speed: 170, life: 0.5, size: 5, gravity: 260 });
    }
    state.shake = Math.max(state.shake, 8);
    sfx.die();
    updateHUD(true);
    updateHUDButtons();
  }

  function finishDeath() {
    if (state.lives > 0) {
      respawnPlayer();
    } else {
      state.mode = 'gameover';
      updateHUDButtons();
      showGameOver();
    }
  }

  function respawnPlayer() {
    const lvl = state.level;
    const cp = state.checkpoint;
    const cx = cp ? cp.x : lvl.start.cx;
    const feetY = cp ? cp.feetY : lvl.start.feetY;
    state.player = createPlayer(cx, feetY, false);
    state.player.invuln = 1.5;
    state.player.blinkT = 1.4;
    if (state.timeLeft < 60) state.timeLeft = 60;
    state.mode = 'playing';
    state.shake = 0;
    state.deadTimer = 0;
    clearInputs();
    state.cameraX = clamp(cx - VIEW_W * 0.42, 0, Math.max(0, lvl.widthPx - VIEW_W));
    state.player.prevBottom = state.player.y + state.player.h;
    spawnSparks(cx, feetY - 24, { count: 16, color: ['#fff3c4', '#ffe27a', '#ffffff'], speed: 185, life: 0.55, size: 5, gravity: -40, lift: 60 });
    updateHUD(true);
    updateHUDButtons();
  }

  function bumpBlock(lvl, c, r, dur = 0.2) {
    lvl.bumps.set(`${c},${r}`, { t: 0, dur });
  }

  function bumpOffset(lvl, c, r) {
    const b = lvl.bumps.get(`${c},${r}`);
    if (!b) return 0;
    return -Math.sin(Math.PI * clamp(b.t / b.dur, 0, 1)) * 9;
  }

  function handleHeadBump(hit, lvl, p) {
    const { c, r, ch } = hit;
    const theme = THEMES[lvl.def.theme] || THEMES.meadow;
    if (ch === 'B') {
      if (p.big) {
        lvl.grid[r][c] = ' ';
        state.score += 50;
        addFloat(c * TILE + 18, r * TILE - 2, '+50', '#ffe9c4', 15);
        spawnBrickDebris(c * TILE + 18, r * TILE + 16, theme);
        state.shake = Math.max(state.shake, 7);
        sfx.brick();
        updateHUD(true);
      } else {
        bumpBlock(lvl, c, r, 0.2);
        state.shake = Math.max(state.shake, 2);
        sfx.bump();
      }
    } else if (ch === 'Q' || ch === 'M') {
      lvl.grid[r][c] = 'U';
      bumpBlock(lvl, c, r, 0.24);
      if (ch === 'Q') {
        addCoin(c * TILE + 18, r * TILE - 6, 50, true);
        state.particles.push({
          kind: 'coinpop', x: c * TILE + 18, y: r * TILE - 10, vx: rand(-12, 12), vy: -450,
          gravity: 1550, life: 0.58, maxLife: 0.58, rot: 0, vrot: 0, phase: (c + r) * 0.7, size: 9,
        });
        sfx.coin();
      } else {
        lvl.powerups.push(makePowerup(c, r));
        sfx.powerupSpawn();
      }
      state.shake = Math.max(state.shake, 3);
      spawnSparks(c * TILE + 18, r * TILE + 2, { count: 6, color: '#ffe27a', speed: 95, life: 0.32, size: 3.2, gravity: 40 });
    } else if (ch === 'U') {
      bumpBlock(lvl, c, r, 0.14);
      sfx.bump();
    }
  }

  // ---------------------------------------------------------------------------
  // Update: player, enemies, power-ups, pickups
  // ---------------------------------------------------------------------------
  function updateCamera(dt, lvl, p) {
    const maxCam = Math.max(0, lvl.widthPx - VIEW_W);
    const look = clamp(p.vx * 0.16, -40, 58);
    const target = clamp(p.x + p.w / 2 - VIEW_W * 0.42 + look, 0, maxCam);
    state.cameraX += (target - state.cameraX) * (1 - Math.exp(-6.5 * dt));
    if (Math.abs(target - state.cameraX) < 0.04) state.cameraX = target;
  }

  function updatePlayer(dt, lvl, p) {
    const wasOnGround = p.onGround;
    if (wasOnGround) p.coyote = PHYS.coyote;
    else p.coyote = Math.max(0, p.coyote - dt);
    p.jumpBuf = Math.max(0, p.jumpBuf - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.landSquash = Math.max(0, p.landSquash - dt);
    p.jumpStretch = Math.max(0, p.jumpStretch - dt * 5);
    p.blinkT -= dt;
    if (p.blinkT < -0.12) p.blinkT = rand(1.9, 4.2);

    // Horizontal steering
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const maxSpeed = input.run ? PHYS.runSpeed : PHYS.walkSpeed;
    if (dir !== 0) {
      p.facing = dir;
      const accel = p.onGround ? PHYS.accelGround : PHYS.accelAir * (Math.sign(p.vx) !== dir && p.vx !== 0 ? 1.5 : 1);
      p.vx = approach(p.vx, dir * maxSpeed, accel * dt);
    } else {
      p.vx = approach(p.vx, 0, (p.onGround ? PHYS.frictionGround : PHYS.frictionAir) * dt);
    }

    // Jump (buffered + coyote time)
    if (p.jumpBuf > 0 && p.coyote > 0) {
      p.vy = -PHYS.jumpSpeed;
      p.jumpBuf = 0;
      p.coyote = 0;
      p.onGround = false;
      p.landSquash = 0;
      p.jumpStretch = 1;
      spawnDust(p.x + p.w / 2, p.y + p.h, 5, -p.facing, 0.85);
      sfx.jump();
    }

    // Gravity with variable jump height
    const g = p.vy < 0 ? (input.jump ? PHYS.gravityHold : PHYS.gravityRelease) : PHYS.gravityDown;
    p.vy = Math.min(PHYS.maxFall, p.vy + g * dt);

    p.prevBottom = p.y + p.h;
    p.prevVy = p.vy;
    const res = moveBody(p, dt, lvl);
    if (res.headTile) handleHeadBump(res.headTile, lvl, p);

    if (p.onGround) {
      if (!wasOnGround && p.prevVy > 270) {
        spawnDust(p.x + p.w / 2, p.y + p.h, clamp(3 + Math.floor(p.prevVy / 190), 3, 9), 1, 0.9);
        p.landSquash = 0.15;
        if (p.prevVy > 700) state.shake = Math.max(state.shake, 2.5);
      }
      p.coyote = PHYS.coyote;
    }

    const speedRatio = Math.abs(p.vx) / PHYS.runSpeed;
    p.moving = Math.abs(p.vx) > 18;
    p.walkPhase += dt * (p.onGround ? speedRatio * 15 + (p.moving ? 2 : 0) : 0);

    if (p.growQueued && tryGrowPlayer(p, lvl)) {
      spawnSparks(p.x + p.w / 2, p.y + p.h / 2, { count: 12, color: ['#ffe27a', '#fff4c2', '#ffb44d'], speed: 160, life: 0.45, size: 4.6, gravity: -60 });
    }

    // Fell in a pit
    if (p.y > VIEW_H + 64) {
      killPlayer('pit');
      return;
    }

    // Spikes
    const fx = p.x + 5;
    const fw = p.w - 10;
    const fy = p.y + p.h - 12;
    const fh = 12;
    const c0 = Math.floor(fx / TILE);
    const c1 = Math.floor((fx + fw) / TILE);
    const r0 = Math.floor(fy / TILE);
    const r1 = Math.floor((fy + fh) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (tileAt(lvl, c, r) !== '^') continue;
        if (rectsOverlap(fx, fy, fw, fh, c * TILE + 5, r * TILE + 15, TILE - 10, TILE - 15)) {
          hurtPlayer(c * TILE + TILE / 2);
          if (state.mode !== 'playing') return;
        }
      }
    }

    // Coins
    for (const coin of lvl.coins) {
      if (coin.taken) continue;
      if (!rectsOverlap(p.x - 2, p.y - 2, p.w + 4, p.h + 4, coin.x, coin.y, coin.w, coin.h)) continue;
      if (Math.abs(coin.x - (p.x + p.w / 2)) > 130) continue;
      coin.taken = true;
      addCoin(coin.x + 10, coin.y + 10, 10, false);
      sfx.coin();
    }

    // Checkpoints
    for (const cp of lvl.checkpoints) {
      if (cp.active) continue;
      if (p.x + p.w / 2 >= cp.x - 4) {
        cp.active = true;
        state.checkpoint = cp;
        spawnSparks(cp.x, cp.feetY - 76, { count: 12, color: ['#ffe27a', '#fff5c7', '#ffb44d'], speed: 140, life: 0.5, size: 4.2, gravity: -50, lift: 40 });
        addFloat(cp.x, cp.feetY - 100, 'Checkpoint!', '#fff4c2', 16);
        sfx.checkpoint();
      }
    }

    // Goal flag
    if (lvl.goal && p.x + p.w >= lvl.goal.x - 2) {
      startWin();
    }
  }

  function updateEnemies(dt, lvl, p) {
    for (const e of lvl.enemies) {
      if (e.remove) continue;
      if (e.squashT > 0) {
        e.squashT -= dt;
        if (e.squashT <= 0) e.remove = true;
        continue;
      }
      if (e.x > state.cameraX + VIEW_W + 320) continue; // wake up as the camera approaches

      e.vy = Math.min(PHYS.maxFall, e.vy + PHYS.enemyGravity * dt);
      e.vx = e.dir * e.speed;
      const res = moveBody(e, dt, lvl);
      if (res.hitWall) e.dir *= -1;
      if (e.onGround) {
        const aheadX = e.dir > 0 ? e.x + e.w + 4 : e.x - 4;
        if (!isWalkable(lvl, Math.floor(aheadX / TILE), Math.floor((e.y + e.h + 4) / TILE))) e.dir *= -1;
      }
      e.walkT += dt * (e.type === 'runner' ? 11 : 7);
      if (e.y > VIEW_H + 80) { e.remove = true; continue; }

      if (state.mode !== 'playing' || !p.visible) continue;
      if (!rectsOverlap(p.x + 2, p.y + 2, p.w - 4, p.h - 2, e.x + 3, e.y + 2, e.w - 6, e.h - 4)) continue;

      const stomping = p.vy > 40 && p.prevBottom <= e.y + e.h * 0.58;
      if (stomping) {
        e.squashT = 0.38;
        e.vx = 0;
        e.vy = 0;
        state.score += 100;
        addFloat(e.x + e.w / 2, e.y - 8, '+100', '#fff0a8', 16);
        spawnSparks(e.x + e.w / 2, e.y + e.h / 2, {
          count: 9, color: e.type === 'runner' ? ['#ffd0b8', '#ff9d82', '#fff1e4'] : ['#e2c8ff', '#b58af0', '#fff1ff'],
          speed: 150, life: 0.38, size: 4, gravity: 260,
        });
        p.y = e.y - p.h;
        p.vy = input.jump ? -PHYS.stompBounceHeld : -PHYS.stompBounce;
        p.onGround = false;
        p.coyote = 0;
        p.jumpBuf = 0;
        p.landSquash = 0;
        p.jumpStretch = 0.9;
        state.shake = Math.max(state.shake, 3.5);
        sfx.stomp();
        updateHUD(true);
      } else if (p.invuln <= 0) {
        hurtPlayer(e.x + e.w / 2);
        if (state.mode !== 'playing') return;
      }
    }
    if (lvl.enemies.some((e) => e.remove)) lvl.enemies = lvl.enemies.filter((e) => !e.remove);
  }

  function updatePowerups(dt, lvl, p) {
    for (const u of lvl.powerups) {
      if (u.remove) continue;
      u.age += dt;
      if (u.age > 28) { u.remove = true; continue; }
      u.vy = Math.min(PHYS.maxFall, u.vy + 2000 * dt);
      u.vx = u.dir * PHYS.powerupSpeed;
      const res = moveBody(u, dt, lvl);
      if (res.hitWall) u.dir *= -1;
      u.walkT += dt * 8;
      if (u.y > VIEW_H + 80) { u.remove = true; continue; }
      if (state.mode !== 'playing') continue;
      if (!rectsOverlap(p.x - 2, p.y - 2, p.w + 4, p.h + 4, u.x, u.y, u.w, u.h)) continue;

      u.remove = true;
      const wasBig = p.big;
      let gained = 0;
      if (wasBig) {
        gained = 1000;
        p.invuln = Math.max(p.invuln, 1);
      } else {
        gained = 500;
        tryGrowPlayer(p, lvl);
        p.invuln = Math.max(p.invuln, 1.2);
      }
      state.score += gained;
      addFloat(u.x + u.w / 2, u.y - 12, `+${gained}`, '#fff2b0', 18);
      spawnSparks(u.x + u.w / 2, u.y + u.h / 2, { count: 16, color: ['#ffe27a', '#fff4c2', '#ffb44d', '#ff9d6e'], speed: 205, life: 0.55, size: 5, gravity: -70 });
      state.shake = Math.max(state.shake, 3.5);
      sfx.powerup();
      updateHUD(true);
    }
    if (lvl.powerups.some((u) => u.remove)) lvl.powerups = lvl.powerups.filter((u) => !u.remove);
  }

  function startWin() {
    if (state.mode !== 'playing') return;
    const p = state.player;
    const lvl = state.level;
    const g = lvl.goal;
    clearInputs();
    const timeBonus = Math.floor(state.timeLeft) * 10;
    const flagBonus = 1000;
    state.score += timeBonus + flagBonus;
    state.mode = 'win';
    state.win = {
      t: 0,
      startX: p.x, startY: p.y,
      targetX: g.x - p.w / 2,
      targetFeetY: g.baseY,
      flagStartY: g.poleTop + 20,
      flagEndY: g.baseY - 62,
      timeBonus, flagBonus, overlayShown: false, burstT: 0,
    };
    p.x = g.x - p.w / 2;
    p.vx = 0; p.vy = 0; p.facing = 1; p.invuln = 0; p.growQueued = false; p.onGround = true;
    state.shake = Math.max(state.shake, 4);
    sfx.win();
    spawnConfetti(g.x, g.poleTop + 30, 24);
    spawnSparks(g.x, g.poleTop + 40, { count: 12, color: ['#ffe27a', '#fff5c7', '#ffb44d'], speed: 190, life: 0.6, size: 5, gravity: 160 });
    updateHUD(true);
    updateHUDButtons();
  }

  function updateWin(dt) {
    const win = state.win;
    const lvl = state.level;
    const p = state.player;
    win.t += dt;
    const slide = easeInOutQuad(clamp(win.t / 0.62, 0, 1));
    const standY = win.targetFeetY - p.h;
    p.y = lerp(win.startY, standY, slide);
    p.x = lerp(win.startX, win.targetX, easeOutCubic(clamp(win.t / 0.26, 0, 1)));
    p.walkPhase += dt * 10;

    // A little victory hop and step aside after reaching the bottom
    if (win.t > 0.72) {
      const ht = (win.t - 0.72) / 0.42;
      if (ht < 1) {
        p.y = standY - Math.sin(Math.PI * clamp(ht, 0, 1)) * 22;
      } else {
        p.y = standY;
      }
      const step = clamp((win.t - 0.78) / 0.32, 0, 1);
      p.x = win.targetX + easeOutCubic(step) * 34;
      p.facing = 1;
    } else {
      p.facing = -1;
    }

    win.burstT += dt;
    if (win.burstT > 0.28 && win.t < 1.3) {
      win.burstT = 0;
      spawnConfetti(lvl.goal.x + rand(-60, 120), lvl.goal.poleTop + rand(40, 110), 10);
    }
    updateParticles(dt);
    updateBumps(dt);
    if (!win.overlayShown && win.t >= 1.08) {
      win.overlayShown = true;
      showCourseClear();
    }
  }

  function updateBumps(dt) {
    const lvl = state.level;
    if (!lvl) return;
    for (const [key, b] of lvl.bumps) {
      b.t += dt;
      if (b.t >= b.dur) lvl.bumps.delete(key);
    }
  }

  function updateParticles(dt) {
    const list = state.particles;
    for (const p of list) {
      p.life -= dt;
      if (p.kind === 'text') {
        p.y += p.vy * dt;
        p.vy *= 1 - 2.2 * dt;
        continue;
      }
      if (p.drag) {
        p.vx *= 1 - p.drag * dt;
        if (p.kind === 'confetti') p.x += Math.sin((p.maxLife - p.life) * p.sway + p.phase) * 28 * dt;
      }
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.vrot) p.rot += p.vrot * dt;
      if (p.grow) p.size += dt * 14;
    }
    if (list.some((p) => p.life <= 0)) {
      state.particles = list.filter((p) => p.life > 0);
    }
  }

  function updatePlaying(dt) {
    const lvl = state.level;
    const p = state.player;

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      killPlayer('time');
      updateParticles(dt);
      return;
    }

    updatePlayer(dt, lvl, p);
    if (state.mode !== 'playing') { updateParticles(dt); updateBumps(dt); return; }

    updateEnemies(dt, lvl, p);
    if (state.mode !== 'playing') { updateParticles(dt); updateBumps(dt); return; }

    updatePowerups(dt, lvl, p);
    if (state.mode !== 'playing') { updateParticles(dt); updateBumps(dt); return; }

    updateCamera(dt, lvl, p);
    updateParticles(dt);
    updateBumps(dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  }

  function updateDead(dt) {
    state.deadTimer += dt;
    const p = state.player;
    if (p.visible) {
      p.vy = Math.min(PHYS.maxFall, p.vy + PHYS.gravityDown * dt);
      p.y += p.vy * dt;
      p.rot += dt * (p.facing >= 0 ? 2.4 : -2.4);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 24);
    updateParticles(dt);
    updateBumps(dt);
    if (state.deadTimer >= state.deadDuration) finishDeath();
  }

  function update(dt) {
    if (state.mode === 'playing') updatePlaying(dt);
    else if (state.mode === 'dead') updateDead(dt);
    else if (state.mode === 'win') updateWin(dt);
    else if (state.mode === 'gameover') updateParticles(dt);
    if (state.mode !== 'paused' && state.shake > 0) state.shake = Math.max(0, state.shake - dt * 10);
  }

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------
  function setControl(ctrl, value) {
    input[ctrl] = value;
    if (ctrl === 'jump' && value && state.mode === 'playing' && state.player) {
      state.player.jumpBuf = PHYS.jumpBuffer;
    }
  }

  const KEY_CONTROLS = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', KeyZ: 'jump',
    ShiftLeft: 'run', ShiftRight: 'run', KeyX: 'run',
  };

  function onKeyDown(e) {
    const ctrl = KEY_CONTROLS[e.code];
    const handled = ctrl || e.code === 'Enter' || e.code === 'KeyP' || e.code === 'Escape' || e.code === 'KeyM';
    if (!handled) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (e.repeat) return;

    if (e.code === 'KeyM') { toggleMute(); return; }

    if (state.mode === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') startGame();
      return;
    }
    if (state.mode === 'gameover' || state.mode === 'win') {
      if (e.code === 'Enter' && state.result) triggerResultPrimary();
      return;
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state.mode === 'playing' || state.mode === 'paused') togglePause();
      return;
    }
    if (state.mode === 'paused') {
      if (e.code === 'Enter') resumeGame();
      return;
    }
    if (state.mode !== 'playing') return;
    if (ctrl) setControl(ctrl, true);
  }

  function onKeyUp(e) {
    const ctrl = KEY_CONTROLS[e.code];
    if (!ctrl) return;
    e.preventDefault();
    setControl(ctrl, false);
  }

  // Touch controls
  ui.touchButtons.forEach((btn) => {
    const ctrl = btn.dataset.control;
    const press = (e) => {
      e.preventDefault();
      if (state.mode !== 'playing') return;
      try { btn.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      btn.classList.add('is-down');
      setControl(ctrl, true);
    };
    const release = (e) => {
      if (e) e.preventDefault();
      btn.classList.remove('is-down');
      setControl(ctrl, false);
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', () => { btn.classList.remove('is-down'); setControl(ctrl, false); });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  // ---------------------------------------------------------------------------
  // Rendering (defined below in this file's render section)
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Rendering — backdrop
  // ---------------------------------------------------------------------------
  const CLOUDS = Array.from({ length: 8 }, (_, i) => ({
    x: hash(i * 7.13 + 2.2) * (VIEW_W + 460),
    y: 40 + hash(i * 3.71 + 8.4) * 150,
    s: 0.62 + hash(i * 5.57 + 1.9) * 0.9,
    speed: 2.6 + hash(i * 9.11 + 4.4) * 5.4,
    factor: 0.05 + hash(i * 2.93 + 6.5) * 0.07,
  }));

  function drawCloud(x, y, s, fill, shade, alpha) {
    const puffs = [[-48, 8, 23], [-15, -7, 31], [23, -1, 26], [52, 10, 19]];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = shade;
    for (const [dx, dy, r] of puffs) { ctx.beginPath(); ctx.arc(dx, dy + 6, r, 0, TAU); ctx.fill(); }
    fillRR(ctx, -70, 8, 140, 26, 13, shade);
    ctx.fillStyle = fill;
    for (const [dx, dy, r] of puffs) { ctx.beginPath(); ctx.arc(dx, dy, r, 0, TAU); ctx.fill(); }
    fillRR(ctx, -70, 4, 140, 25, 12.5, fill);
    ctx.restore();
  }

  function hillY(cfg, wx, phaseShift = 0) {
    const u = wx * cfg.freq + cfg.phase + phaseShift;
    if (cfg.jagged) {
      const n = Math.abs(Math.sin(u));
      const n2 = 0.5 + 0.5 * Math.sin(u * 2.37 + 1.7);
      const peak = Math.pow(n, 0.82) * 0.82 + n2 * 0.18;
      return cfg.base - cfg.amp * (0.18 + 0.82 * peak);
    }
    return cfg.base - cfg.amp * (0.5 + 0.34 * Math.sin(u) + 0.16 * Math.sin(u * 2.3 + 1.7));
  }

  function drawTree(x, baseY, s, kind, theme) {
    if (kind === 'pine') {
      fillRR(ctx, x - 3.4 * s, baseY - 18 * s, 6.8 * s, 22 * s, 2, theme.treeTrunk);
      for (let i = 0; i < 3; i++) {
        const top = baseY - (70 - i * 15) * s;
        const bottom = baseY - (38 - i * 15) * s;
        const half = (13 + i * 5) * s;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + half, bottom);
        ctx.quadraticCurveTo(x, bottom + 5 * s, x - half, bottom);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? theme.tree : theme.treeDark;
        ctx.fill();
      }
      return;
    }
    fillRR(ctx, x - 3.2 * s, baseY - 31 * s, 6.4 * s, 34 * s, 2.4, theme.treeTrunk);
    circle(ctx, x + 4 * s, baseY - 47 * s, 21 * s, theme.treeDark);
    circle(ctx, x - 15 * s, baseY - 37 * s, 15 * s, theme.treeDark);
    circle(ctx, x + 17 * s, baseY - 38 * s, 15 * s, theme.treeDark);
    circle(ctx, x - 2 * s, baseY - 48 * s, 21 * s, theme.tree);
    circle(ctx, x - 17 * s, baseY - 37 * s, 14 * s, theme.tree);
    circle(ctx, x + 15 * s, baseY - 39 * s, 14 * s, theme.tree);
    circle(ctx, x - 7 * s, baseY - 55 * s, 8 * s, 'rgba(255,255,255,0.075)');
    circle(ctx, x + 9 * s, baseY - 49 * s, 5 * s, 'rgba(255,255,255,0.055)');
  }

  function paintHill(cfg, factor, color, cam, opts = {}) {
    const offset = cam * factor;
    const phaseShift = opts.phaseShift || 0;
    const step = 10;
    ctx.beginPath();
    ctx.moveTo(-step, VIEW_H + 10);
    for (let sx = -step; sx <= VIEW_W + step; sx += step) {
      const y = hillY(cfg, offset + sx, phaseShift);
      ctx.lineTo(sx, y);
    }
    ctx.lineTo(VIEW_W + step, VIEW_H + 10);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();

    if (opts.ridge) {
      ctx.beginPath();
      for (let sx = -step; sx <= VIEW_W + step; sx += step) {
        const y = hillY(cfg, offset + sx, phaseShift);
        if (sx === -step) ctx.moveTo(sx, y);
        else ctx.lineTo(sx, y);
      }
      ctx.strokeStyle = opts.ridge;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (opts.trees) {
      const gap = cfg.treeGap;
      const start = Math.floor((offset - 140) / gap);
      const end = Math.ceil((offset + VIEW_W + 140) / gap);
      for (let i = start; i <= end; i++) {
        const skip = hash(i * 5.17 + 3.3);
        if (skip < 0.16) continue;
        const wx = i * gap + (hash(i * 13.7 + 2.1) - 0.5) * gap * 0.62;
        const sx = wx - offset;
        const top = hillY(cfg, wx, phaseShift) + 8;
        const s = 0.72 + hash(i * 5.3 + 4) * 0.5;
        drawTree(sx, top, s, opts.treeKind, opts.theme);
      }
    }
  }

  function drawStars(cam, time) {
    for (let i = 0; i < 74; i++) {
      const bx = hash(i * 3.17 + 5.3) * VIEW_W;
      const x = mod(bx - cam * 0.028, VIEW_W);
      const y = 8 + hash(i * 7.21 + 1.3) * 312;
      const tw = 0.5 + 0.5 * Math.sin(time * (0.8 + hash(i * 1.7) * 1.9) + i * 2.1);
      const r = 0.7 + hash(i * 9.3 + 2) * 1.35;
      ctx.globalAlpha = 0.28 + tw * 0.62;
      ctx.fillStyle = i % 7 === 0 ? '#ffe8bd' : i % 5 === 0 ? '#c4d4ff' : '#fff6e0';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      if (i % 11 === 0 && tw > 0.55) {
        ctx.globalAlpha = (tw - 0.55) * 1.5;
        ctx.strokeStyle = '#fff2cf';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - r * 3.6, y); ctx.lineTo(x + r * 3.6, y);
        ctx.moveTo(x, y - r * 3.6); ctx.lineTo(x, y + r * 3.6);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // a soft shooting star every few seconds
    const cycle = mod(time, 9.5);
    if (cycle < 0.75) {
      const k = cycle / 0.75;
      const sx = 690 - k * 210 + mod(Math.floor(time / 9.5) * 131, 240);
      const sy = 54 + k * 86;
      const grad = ctx.createLinearGradient(sx, sy, sx + 64, sy - 26);
      grad.addColorStop(0, 'rgba(255,244,214,0.9)');
      grad.addColorStop(1, 'rgba(255,244,214,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.globalAlpha = Math.sin(Math.PI * k);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 64, sy - 26);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawSun(theme, cam, time) {
    const s = theme.sun;
    const x = s.x - cam * 0.03;
    const y = s.y;
    const glowR = s.r * 3.8;
    const glow = ctx.createRadialGradient(x, y, s.r * 0.35, x, y, glowR);
    glow.addColorStop(0, s.glow);
    glow.addColorStop(0.55, s.glow.replace(/[\d.]+\)$/, '0.18)'));
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, TAU);
    ctx.fill();

    if (s.moon) {
      // halo ring
      ctx.strokeStyle = 'rgba(255,241,200,0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, s.r + 9 + Math.sin(time * 1.2) * 1.5, 0, TAU);
      ctx.stroke();
    }

    const disc = ctx.createRadialGradient(x - s.r * 0.32, y - s.r * 0.34, s.r * 0.08, x, y, s.r);
    disc.addColorStop(0, '#fffceb');
    disc.addColorStop(0.52, s.color);
    disc.addColorStop(1, s.edge);
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(x, y, s.r, 0, TAU);
    ctx.fill();

    if (s.moon) {
      ctx.fillStyle = 'rgba(184,166,132,0.24)';
      for (const [dx, dy, r] of [[-0.32, -0.16, 0.18], [0.24, -0.3, 0.11], [0.3, 0.24, 0.2], [-0.18, 0.38, 0.1], [-0.52, 0.22, 0.07]]) {
        ctx.beginPath();
        ctx.arc(x + dx * s.r, y + dy * s.r, r * s.r, 0, TAU);
        ctx.fill();
      }
    } else {
      // tiny sparkle in the sun's eye
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(x - s.r * 0.34, y - s.r * 0.36, s.r * 0.18, 0, TAU);
      ctx.fill();
    }
  }

  function drawBackground(theme, cam, time) {
    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    for (const [stop, color] of theme.sky) sky.addColorStop(stop, color);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (theme.stars) drawStars(cam, time);
    drawSun(theme, cam, time);

    // Wide glow near the horizon
    const horizon = ctx.createLinearGradient(0, 300, 0, VIEW_H);
    if (theme.key === 'sunset') {
      horizon.addColorStop(0, 'rgba(255,222,160,0)');
      horizon.addColorStop(0.55, 'rgba(255,206,140,0.22)');
      horizon.addColorStop(1, 'rgba(120,64,110,0.14)');
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 300, VIEW_W, VIEW_H - 300);
    } else if (theme.key === 'night') {
      horizon.addColorStop(0, 'rgba(190,170,255,0)');
      horizon.addColorStop(0.6, 'rgba(190,150,235,0.15)');
      horizon.addColorStop(1, 'rgba(12,16,48,0.25)');
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 300, VIEW_W, VIEW_H - 300);
    } else {
      horizon.addColorStop(0, 'rgba(255,255,255,0)');
      horizon.addColorStop(0.72, 'rgba(255,255,255,0.2)');
      horizon.addColorStop(1, 'rgba(150,220,240,0.08)');
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 300, VIEW_W, VIEW_H - 300);
    }

    // Parallax clouds
    const wrap = VIEW_W + 460;
    for (const cl of CLOUDS) {
      const x = mod(cl.x - cam * cl.factor - time * cl.speed, wrap) - 180;
      drawCloud(x, cl.y, cl.s, theme.cloud.fill, theme.cloud.shade, theme.cloud.alpha);
    }

    const h = theme.hills;
    if (h.jagged) {
      // Back, lighter mountain range
      const backCfg = {
        jagged: true, base: h.farBase - 6, amp: h.farAmp * 0.84, freq: h.farFreq * 1.12, phase: h.farPhase + 1.25,
      };
      paintHill(backCfg, h.farFactor * 0.7, theme.farHillBack, cam, {});
    }
    paintHill(h, h.farFactor, theme.farHill, cam, {
      ridge: h.jagged ? (theme.key === 'night' ? 'rgba(178,186,255,0.2)' : 'rgba(255,232,196,0.4)') : null,
    });
    paintHill(h, h.midFactor, theme.midHill, cam, {
      trees: true, treeKind: h.treeKind, theme,
    });
  }

  function drawAmbient(theme, time) {
    ctx.save();
    for (const a of state.ambient) {
      if (theme.ambient === 'petal') {
        const x = mod(a.x + time * a.speedX + Math.sin(time * 0.7 + a.phase) * 22, VIEW_W + 80) - 40;
        const y = mod(a.y + time * a.speedY * 0.82, VIEW_H + 60) - 30;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * a.spin + a.phase);
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#fffaf0';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.4 * a.size, 2.2 * a.size, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (theme.ambient === 'leaf') {
        const x = mod(a.x - time * (a.speedX - 10), VIEW_W + 80) - 40;
        const y = mod(a.y + time * a.speedY * 1.05, VIEW_H + 60) - 30;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(time * 1.1 + a.phase) * 1.2 + a.phase);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = a.size > 1 ? '#ffb26b' : '#ffd36b';
        ctx.beginPath();
        ctx.ellipse(0, 0, 5 * a.size, 2.5 * a.size, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,58,40,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-4 * a.size, 0);
        ctx.lineTo(4.5 * a.size, 0);
        ctx.stroke();
        ctx.restore();
      } else {
        const x = mod(a.x + time * a.speedX * 0.55 + Math.sin(time * 0.6 + a.phase) * 14, VIEW_W + 80) - 40;
        const y = mod(a.y + Math.sin(time * 0.8 + a.phase) * 24, VIEW_H + 60) - 30;
        const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.1 + a.phase * 2));
        const R = 15 * a.size;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, R);
        glow.addColorStop(0, `rgba(255,244,170,${0.5 * pulse})`);
        glow.addColorStop(1, 'rgba(255,244,170,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, R, 0, TAU);
        ctx.fill();
        ctx.fillStyle = `rgba(255,250,205,${0.55 + 0.4 * pulse})`;
        ctx.beginPath();
        ctx.arc(x, y, 2.1 * a.size, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Rendering — world pieces
  // ---------------------------------------------------------------------------
  function drawCastle(lvl, g, theme, time) {
    const c = theme.castle;
    const ink = '#22304f';
    const W = 5 * TILE;
    const x = clamp(g.col * TILE + 5 * TILE, 0, Math.max(0, lvl.widthPx - W));
    const baseY = g.baseY;
    const cx = x + W / 2;

    ctx.save();
    // ground shadow
    ctx.fillStyle = 'rgba(10,20,40,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 1, W * 0.55, 9, 0, 0, TAU);
    ctx.fill();

    // Keep
    fillRR(ctx, x + 24, baseY - 74, W - 48, 74, 5, c.wall, ink, 2.5);
    // merlons along the keep top
    for (let i = 0; i < 5; i++) {
      fillRR(ctx, x + 31 + i * 25, baseY - 86, 15, 15, 3, c.wall, ink, 2.3);
    }
    // brick hints
    ctx.strokeStyle = 'rgba(34,48,79,0.13)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x + 35 + i * 7, baseY - 58 + i * 9);
      ctx.lineTo(x + 48 + i * 7, baseY - 58 + i * 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + W - 49 - i * 7, baseY - 58 + i * 9);
      ctx.lineTo(x + W - 36 - i * 7, baseY - 58 + i * 9);
      ctx.stroke();
    }
    // little keep windows
    for (const wx of [x + 49, x + W - 49]) {
      fillRR(ctx, wx - 5, baseY - 54, 10, 17, 5, c.window, c.shade, 1.8);
    }

    // Gate
    const doorW = 36;
    const doorTop = baseY - 41;
    ctx.beginPath();
    ctx.moveTo(cx - doorW / 2, baseY);
    ctx.lineTo(cx - doorW / 2, doorTop + doorW / 2);
    ctx.arc(cx, doorTop + doorW / 2, doorW / 2, Math.PI, 0);
    ctx.lineTo(cx + doorW / 2, baseY);
    ctx.closePath();
    ctx.fillStyle = c.door;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // door planks
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, doorTop + 4);
    ctx.lineTo(cx, baseY - 3);
    ctx.stroke();
    circle(ctx, cx + 8, baseY - 18, 1.9, c.window);

    // Side towers
    const tower = (tx, top, w, h, roofH, pennant) => {
      fillRR(ctx, tx - w / 2, top, w, h, 4, c.wall, ink, 2.5);
      // window
      fillRR(ctx, tx - 5, top + 22, 10, 18, 5, c.window, c.shade, 1.8);
      // roof
      ctx.beginPath();
      ctx.moveTo(tx - w / 2 - 8, top + 3);
      ctx.lineTo(tx + w / 2 + 8, top + 3);
      ctx.lineTo(tx, top - roofH);
      ctx.closePath();
      ctx.fillStyle = c.roof;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // roof highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tx - 5, top - 4);
      ctx.lineTo(tx - 1, top - roofH + 10);
      ctx.stroke();
      // finial
      ctx.fillStyle = c.roofDark;
      ctx.fillRect(tx - 1.6, top - roofH - 15, 3.2, 15);
      circle(ctx, tx, top - roofH - 17, 4, c.window, ink, 1.8);
      if (pennant) {
        const wave = Math.sin(time * 4.2) * 2.2;
        ctx.beginPath();
        ctx.moveTo(tx + 1, top - roofH - 30);
        ctx.lineTo(tx + 25, top - roofH - 25 + wave);
        ctx.lineTo(tx + 1, top - roofH - 19);
        ctx.closePath();
        ctx.fillStyle = theme.flag;
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    };
    tower(x + 30, baseY - 112, 32, 112, 40, false);
    tower(x + W - 30, baseY - 112, 32, 112, 40, false);
    // Central tower (in front of the keep)
    tower(cx, baseY - 148, 48, 78, 52, true);
    // soften the join between the central tower and keep
    fillRR(ctx, cx - 30, baseY - 76, 60, 10, 4, c.wall, ink, 2.3);
    ctx.restore();
  }

  function drawGoal(g, theme, time) {
    const flagY = state.win
      ? lerp(state.win.flagStartY, state.win.flagEndY, easeInOutQuad(clamp(state.win.t / 0.62, 0, 1)))
      : g.poleTop + 20;
    const mid = g.poleTop + 126;

    // ground shadow & base
    ctx.fillStyle = 'rgba(10,20,40,0.2)';
    ctx.beginPath();
    ctx.ellipse(g.x, g.baseY - 1, 22, 5, 0, 0, TAU);
    ctx.fill();
    fillRR(ctx, g.x - 17, g.baseY - 13, 34, 13, 4, theme.stone, theme.stoneDark, 2.4);
    fillRR(ctx, g.x - 12, g.baseY - 10, 24, 3.2, 1.6, 'rgba(255,255,255,0.25)');

    // pole
    const poleGrad = ctx.createLinearGradient(g.x - 4, 0, g.x + 4, 0);
    poleGrad.addColorStop(0, '#fff8e8');
    poleGrad.addColorStop(0.48, '#dfe6ef');
    poleGrad.addColorStop(1, '#8f9db6');
    fillRR(ctx, g.x - 3.5, g.poleTop + 4, 7, g.baseY - g.poleTop - 17, 3.5, poleGrad, '#3c4b68', 1.9);
    // rivet rings on the pole
    ctx.fillStyle = 'rgba(50,66,96,0.28)';
    for (const yy of [g.poleTop + 52, mid, g.baseY - 46]) ctx.fillRect(g.x - 3.5, yy, 7, 2.4);

    // finial ball
    const ballGrad = ctx.createRadialGradient(g.x - 2.5, g.poleTop - 2, 1, g.x, g.poleTop + 1, 9);
    ballGrad.addColorStop(0, '#fff8c8');
    ballGrad.addColorStop(0.55, theme.gold);
    ballGrad.addColorStop(1, theme.goldDark);
    circle(ctx, g.x, g.poleTop + 1, 8.4, ballGrad, '#5d3c16', 2.1);

    // Pennant flag
    const wave = Math.sin(time * 5.2) * 3.2;
    const wave2 = Math.sin(time * 5.2 + 1.5) * 2.8;
    const fx = g.x + 3.5;
    ctx.beginPath();
    ctx.moveTo(fx, flagY);
    ctx.quadraticCurveTo(fx + 18, flagY - 2 + wave * 0.5, fx + 46, flagY + 5 + wave);
    ctx.quadraticCurveTo(fx + 36, flagY + 15 + wave2, fx + 49, flagY + 27 + wave2);
    ctx.quadraticCurveTo(fx + 22, flagY + 29 - wave * 0.4, fx, flagY + 34);
    ctx.closePath();
    ctx.fillStyle = theme.flag;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // star emblem
    starPath(ctx, fx + 21, flagY + 17 + wave2 * 0.35, 7.4, 3.3, 5);
    ctx.fillStyle = theme.key === 'sunset' ? '#b8445c' : '#fff6de';
    ctx.fill();
    // flag highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx + 4, flagY + 5);
    ctx.quadraticCurveTo(fx + 16, flagY + 3, fx + 28, flagY + 7 + wave * 0.6);
    ctx.stroke();
  }

  function drawPipe(pipe, theme) {
    const { x, y, w, h } = pipe;
    const capH = 23;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, theme.pipeDark);
    grad.addColorStop(0.14, theme.pipe);
    grad.addColorStop(0.33, theme.pipeLight);
    grad.addColorStop(0.55, theme.pipe);
    grad.addColorStop(0.84, theme.pipeDark);
    grad.addColorStop(1, theme.pipeDark);

    // body
    const bx = x + 4.5;
    const bw = w - 9;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx, y + capH - 2);
    ctx.lineTo(bx + bw, y + capH - 2);
    ctx.lineTo(bx + bw, y + h);
    ctx.lineTo(bx, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = theme.pipeDark;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    // body sheen
    ctx.strokeStyle = 'rgba(255,255,255,0.33)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.3, y + capH + 8);
    ctx.lineTo(x + w * 0.3, y + h - 12);
    ctx.stroke();
    // rivets
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x + w * 0.24, y + capH + 10, 3, 3);
    ctx.fillRect(x + w * 0.24, y + capH + 22, 3, 3);

    // top cap
    fillRR(ctx, x, y, w, capH, 8, grad, theme.pipeDark, 3);
    fillRR(ctx, x + 8, y + 4.5, w - 16, 5, 2.5, 'rgba(255,255,255,0.42)');
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x + 6, y + capH - 5, w - 12, 2.5);
  }

  function drawDirtTexture(x, y, c, r, theme, top) {
    // a few deterministic pebbles / dashes
    for (let i = 0; i < 3; i++) {
      const h1 = hash(c * 31.7 + r * 17.3 + i * 4.1);
      const h2 = hash(c * 11.3 + r * 29.1 + i * 7.9 + 3);
      const px = x + 5 + h1 * (TILE - 12);
      const py = y + (top ? 19 : 6) + h2 * (top ? 13 : 24);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(60,28,16,0.15)' : 'rgba(255,224,190,0.15)';
      ctx.beginPath();
      ctx.ellipse(px, py, 2.2 + h2 * 2.2, 1.4 + h1 * 1.2, i * 0.9, 0, TAU);
      ctx.fill();
    }
  }

  function drawGroundTile(lvl, c, r, x, y, theme, time) {
    const above = r > 0 ? lvl.grid[r - 1][c] : ' ';
    const top = above !== '#';
    ctx.fillStyle = theme.dirt;
    ctx.fillRect(x, y, TILE + 0.6, TILE + (r === ROWS - 1 ? 0.6 : 0.6));

    // darker left/right rims on exposed sides
    const leftEdge = c === 0 || lvl.grid[r][c - 1] !== '#';
    const rightEdge = c === lvl.width - 1 || lvl.grid[r][c + 1] !== '#';
    if (leftEdge) {
      ctx.fillStyle = 'rgba(30,16,14,0.14)';
      ctx.fillRect(x, y, 4, TILE);
    }
    if (rightEdge) {
      ctx.fillStyle = 'rgba(30,16,14,0.14)';
      ctx.fillRect(x + TILE - 4, y, 4, TILE);
    }
    drawDirtTexture(x, y, c, r, theme, top);

    if (!top) return;

    const lEdge = c === 0 || lvl.grid[r][c - 1] !== '#';
    const rEdge = c === lvl.width - 1 || lvl.grid[r][c + 1] !== '#';
    // grass blades poking above the cap
    for (let i = 0; i < 2; i++) {
      const hb = hash(c * 7.13 + i * 9.7 + r * 0.5);
      const bx = x + 6 + hb * (TILE - 12);
      const bh = 4 + hash(c * 3.3 + i * 5.1) * 5;
      ctx.fillStyle = i === 0 ? theme.grass : theme.grassLight;
      ctx.beginPath();
      ctx.moveTo(bx - 2.2, y + 2);
      ctx.lineTo(bx + (hb > 0.5 ? 2 : -2), y - bh);
      ctx.lineTo(bx + 2.2, y + 2);
      ctx.closePath();
      ctx.fill();
    }

    // Grass cap with a wavy underside
    const tl = lEdge ? 9 : 0;
    const tr = rEdge ? 9 : 0;
    ctx.beginPath();
    ctx.moveTo(x, y + tl);
    if (tl) ctx.quadraticCurveTo(x, y, x + tl, y);
    else ctx.lineTo(x, y);
    ctx.lineTo(x + TILE - tr, y);
    if (tr) ctx.quadraticCurveTo(x + TILE, y, x + TILE, y + tr);
    else ctx.lineTo(x + TILE, y);
    ctx.lineTo(x + TILE, y + 11);
    ctx.bezierCurveTo(x + TILE - 6, y + 18, x + TILE - 13, y + 10, x + TILE * 0.56, y + 14.5);
    ctx.bezierCurveTo(x + TILE * 0.36, y + 17.5, x + 12, y + 10, x + 6, y + 14);
    ctx.quadraticCurveTo(x + 1.5, y + 16, x, y + 12);
    ctx.closePath();
    ctx.fillStyle = theme.grass;
    ctx.fill();

    // light top band
    ctx.fillStyle = theme.grassLight;
    ctx.globalAlpha = 0.72;
    rrPath(ctx, x + 2 + tl * 0.35, y + 2.2, TILE - 4 - (tl + tr) * 0.35, 3.4, 1.7);
    ctx.fill();
    ctx.globalAlpha = 1;

    // deep shading under the grass
    ctx.strokeStyle = theme.grassDark;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 16);
    ctx.quadraticCurveTo(x + TILE * 0.5, y + 21, x + TILE - 5, y + 16);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // occasional little flower
    const fh = hash(c * 13.1 + r * 7.7 + 0.6);
    if (fh > 0.83) {
      const fx = x + 9 + hash(c * 5.3 + 2.1) * (TILE - 18);
      const stemTop = y - 8 - hash(c * 2.7) * 4;
      ctx.strokeStyle = theme.grassDark;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(fx, y + 1);
      ctx.quadraticCurveTo(fx + 2, stemTop + 4, fx, stemTop);
      ctx.stroke();
      const petal = fh > 0.92 ? '#ffd76b' : '#fff8ec';
      const bob = Math.sin(time * 2 + c) * 0.6;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * TAU + 0.3;
        circle(ctx, fx + Math.cos(a) * 3 + bob, stemTop + Math.sin(a) * 3, 2.2, petal);
      }
      circle(ctx, fx + bob, stemTop, 2, fh > 0.92 ? '#e66c4f' : '#ffc83d');
    }
  }

  function drawBrickTile(x, y, off, theme) {
    fillRR(ctx, x + 1.2, y + 1.2 - off, TILE - 2.4, TILE - 2.4, 5.5, theme.brick, theme.brickDark, 2.3);
    // top highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 6.2 - off);
    ctx.lineTo(x + TILE - 7, y + 6.2 - off);
    ctx.stroke();
    // mortar lines
    ctx.strokeStyle = 'rgba(70,26,15,0.55)';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 13.5 - off); ctx.lineTo(x + TILE - 4, y + 13.5 - off);
    ctx.moveTo(x + 4, y + 24.2 - off); ctx.lineTo(x + TILE - 4, y + 24.2 - off);
    ctx.moveTo(x + TILE * 0.5, y + 5 - off); ctx.lineTo(x + TILE * 0.5, y + 13.5 - off);
    ctx.moveTo(x + TILE * 0.3, y + 13.5 - off); ctx.lineTo(x + TILE * 0.3, y + 24.2 - off);
    ctx.moveTo(x + TILE * 0.7, y + 13.5 - off); ctx.lineTo(x + TILE * 0.7, y + 24.2 - off);
    ctx.moveTo(x + TILE * 0.5, y + 24.2 - off); ctx.lineTo(x + TILE * 0.5, y + TILE - 4 - off);
    ctx.stroke();
  }

  function drawQuestionTile(x, y, off, theme, time, c, r) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.4 + c * 0.8 + r * 0.5);
    const grad = ctx.createLinearGradient(x, y - off, x, y + TILE - off);
    grad.addColorStop(0, theme.goldLight);
    grad.addColorStop(0.45, theme.gold);
    grad.addColorStop(1, '#e9a52e');
    fillRR(ctx, x + 1.2, y + 1.2 - off, TILE - 2.4, TILE - 2.4, 6, grad, theme.goldDark, 2.5);
    // inner bevel
    ctx.strokeStyle = `rgba(255,255,255,${0.38 + pulse * 0.16})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 6 - off);
    ctx.lineTo(x + TILE - 7, y + 6 - off);
    ctx.stroke();
    // corner studs
    ctx.fillStyle = theme.goldDark;
    for (const [dx, dy] of [[7, 7], [TILE - 7, 7], [7, TILE - 7], [TILE - 7, TILE - 7]]) {
      circle(ctx, x + dx, y + dy - off, 1.7, theme.goldDark);
    }
    // question mark
    ctx.save();
    ctx.translate(x + TILE / 2, y + TILE / 2 + 1 - off);
    ctx.scale(1 + pulse * 0.045, 1 + pulse * 0.045);
    ctx.font = '28px "Lilita One", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = theme.goldDark;
    ctx.lineWidth = 5.5;
    ctx.strokeText('?', 0, 0);
    ctx.fillStyle = '#fffaf0';
    ctx.fillText('?', 0, 0);
    ctx.restore();
    if (pulse > 0.7) {
      const a = (pulse - 0.7) / 0.3;
      ctx.strokeStyle = `rgba(255,255,255,${a * 0.85})`;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      const sx = x + TILE - 4;
      const sy = y + 4 - off;
      ctx.beginPath();
      ctx.moveTo(sx - 4, sy); ctx.lineTo(sx + 4, sy);
      ctx.moveTo(sx, sy - 4); ctx.lineTo(sx, sy + 4);
      ctx.stroke();
    }
  }

  function drawUsedTile(x, y, off, theme) {
    fillRR(ctx, x + 1.2, y + 1.2 - off, TILE - 2.4, TILE - 2.4, 5.5, theme.used, theme.usedDark, 2.4);
    fillRR(ctx, x + 6, y + 6 - off, TILE - 12, TILE - 12, 4, 'rgba(0,0,0,0.12)');
    ctx.strokeStyle = `rgba(255,255,255,0.22)`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + 6.5, y + 6.2 - off);
    ctx.lineTo(x + TILE - 7, y + 6.2 - off);
    ctx.stroke();
    for (const [dx, dy] of [[7, 7], [TILE - 7, 7], [7, TILE - 7], [TILE - 7, TILE - 7]]) {
      circle(ctx, x + dx, y + dy - off, 1.6, theme.usedDark);
    }
  }

  function drawStoneTile(x, y, theme, c, r) {
    fillRR(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5.5, theme.stone, theme.stoneDark, 2.4);
    // bevel highlight
    ctx.strokeStyle = theme.stoneLight;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 6);
    ctx.lineTo(x + TILE - 8, y + 6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20,30,58,0.2)';
    ctx.beginPath();
    ctx.moveTo(x + 6, y + TILE - 6.5);
    ctx.lineTo(x + TILE - 6.5, y + TILE - 6.5);
    ctx.lineTo(x + TILE - 6.5, y + 8);
    ctx.stroke();
    // occasional little crack/rivet detail
    if (hash(c * 4.1 + r * 6.7) > 0.55) {
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      circle(ctx, x + 10.5, y + 11.5, 1.5, 'rgba(255,255,255,0.22)');
      circle(ctx, x + TILE - 10.5, y + TILE - 11.5, 1.5, 'rgba(20,30,58,0.22)');
    }
  }

  function drawPlankTile(x, y, theme, c, r, time) {
    fillRR(ctx, x + 1, y + 1, TILE - 2, 14, 5, theme.plank, theme.plankDark, 2.2);
    ctx.fillStyle = theme.plankLight;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.ellipse(x + TILE / 2 - 5, y + 5, TILE * 0.28, 1.6, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    // grain
    ctx.strokeStyle = 'rgba(70,38,20,0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + 11, y + 9.5);
    ctx.quadraticCurveTo(x + TILE * 0.5, y + 7.5, x + TILE - 10, y + 9.8);
    ctx.stroke();
    // rivets
    circle(ctx, x + 6.5, y + 8, 1.7, theme.plankDark);
    circle(ctx, x + TILE - 6.5, y + 8, 1.7, theme.plankDark);
    // tiny leaf / vine tassels underneath, purely decorative
    if (r < ROWS - 1 && lvlAt(c, r + 1) === ' ') {
      const sway = Math.sin(time * 2.2 + c * 1.3) * 2;
      ctx.strokeStyle = theme.grassDark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 14.5);
      ctx.quadraticCurveTo(x + 6 + sway, y + 20, x + 9 + sway, y + 24);
      ctx.stroke();
      ctx.fillStyle = theme.grass;
      ctx.beginPath();
      ctx.ellipse(x + 9 + sway, y + 23, 3.6, 1.9, -0.6, 0, TAU);
      ctx.fill();
    }
  }

  let activeLevelForDraw = null;
  function lvlAt(c, r) {
    if (!activeLevelForDraw) return ' ';
    return tileAt(activeLevelForDraw, c, r);
  }

  function drawSpikeTile(x, y, theme) {
    // base plate
    fillRR(ctx, x + 1, y + TILE - 7, TILE - 2, 6, 2.5, theme.spikeDark);
    const xs = [x + 6.5, x + 18, x + 29.5];
    for (const tx of xs) {
      const tipY = y + 11;
      ctx.beginPath();
      ctx.moveTo(tx, tipY);
      ctx.lineTo(tx + 6.6, y + TILE - 5);
      ctx.lineTo(tx - 6.6, y + TILE - 5);
      ctx.closePath();
      const grad = ctx.createLinearGradient(tx - 6, 0, tx + 6, 0);
      grad.addColorStop(0, theme.spike);
      grad.addColorStop(0.5, '#ffffff');
      grad.addColorStop(1, theme.spikeDark);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = theme.spikeDark;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // glint
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(tx - 1.6, tipY + 5);
      ctx.lineTo(tx - 2.8, y + TILE - 9);
      ctx.stroke();
    }
  }

  function drawTiles(lvl, theme, cam, time) {
    activeLevelForDraw = lvl;
    const c0 = Math.max(0, Math.floor((cam - TILE) / TILE));
    const c1 = Math.min(lvl.width - 1, Math.floor((cam + VIEW_W + TILE) / TILE));
    for (let r = 0; r < ROWS; r++) {
      for (let c = c0; c <= c1; c++) {
        const ch = lvl.grid[r][c];
        if (ch === ' ' || ch === 'P') continue;
        const x = c * TILE;
        const y = r * TILE;
        if (ch === '#') drawGroundTile(lvl, c, r, x, y, theme, time);
        else if (ch === 'B') drawBrickTile(x, y, bumpOffset(lvl, c, r), theme);
        else if (ch === 'Q' || ch === 'M') drawQuestionTile(x, y, bumpOffset(lvl, c, r), theme, time, c, r);
        else if (ch === 'U') drawUsedTile(x, y, bumpOffset(lvl, c, r), theme);
        else if (ch === 'S') drawStoneTile(x, y, theme, c, r);
        else if (ch === '=') drawPlankTile(x, y, theme, c, r, time);
        else if (ch === '^') drawSpikeTile(x, y, theme);
      }
    }
  }

  function drawPipes(lvl, theme, cam) {
    for (const pipe of lvl.pipes) {
      if (pipe.x + pipe.w < cam - 40 || pipe.x > cam + VIEW_W + 40) continue;
      drawPipe(pipe, theme);
    }
  }

  function drawCheckpoints(lvl, theme, time) {
    for (const cp of lvl.checkpoints) {
      if (cp.x < state.cameraX - 80 || cp.x > state.cameraX + VIEW_W + 80) continue;
      const topY = cp.feetY - 92;
      ctx.fillStyle = 'rgba(10,20,40,0.18)';
      ctx.beginPath();
      ctx.ellipse(cp.x, cp.feetY - 1, 17, 4.5, 0, 0, TAU);
      ctx.fill();
      // little stone base
      fillRR(ctx, cp.x - 10, cp.feetY - 8, 20, 8, 3.5, theme.stone, theme.stoneDark, 2);
      // pole
      const grad = ctx.createLinearGradient(cp.x - 3, 0, cp.x + 3, 0);
      grad.addColorStop(0, '#fff8ea');
      grad.addColorStop(1, cp.active ? '#ffd66a' : '#b9c1d0');
      fillRR(ctx, cp.x - 2.6, topY, 5.2, 86, 2.6, grad, '#3f4d6b', 1.7);
      // topper
      circle(ctx, cp.x, topY, 5.2, cp.active ? theme.gold : '#cfd5df', '#3f4d6b', 1.8);
      // pennant
      const wave = Math.sin(time * (cp.active ? 5 : 2) + cp.phase) * (cp.active ? 2.6 : 1);
      const px = cp.x + 2.5;
      const py = topY + 9;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + 14, py - 2 + wave, px + 28, py + 3 + wave);
      ctx.quadraticCurveTo(px + 15, py + 8, px + 28, py + 15 + wave);
      ctx.quadraticCurveTo(px + 14, py + 16, px, py + 20);
      ctx.closePath();
      ctx.fillStyle = cp.active ? '#ffc83d' : '#d7d3ca';
      ctx.globalAlpha = cp.active ? 1 : 0.72;
      ctx.fill();
      ctx.strokeStyle = '#3d4b68';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (cp.active) {
        const glow = 0.45 + 0.35 * Math.sin(time * 5 + cp.phase);
        starPath(ctx, cp.x, topY - 13, 5.5, 2.4, 4, time * 1.5);
        ctx.fillStyle = `rgba(255,231,140,${glow})`;
        ctx.fill();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering — collectibles, enemies, particles, Pip
  // ---------------------------------------------------------------------------
  function drawCoin(cx, cy, scale, phase, time, theme) {
    const spin = Math.cos(time * 3.6 + phase);
    const sx = Math.max(0.2, Math.abs(spin));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale * sx, scale);
    circle(ctx, 0, 0.7, 11.2, theme.goldDark);
    circle(ctx, 0, 0, 10.4, theme.gold);
    circle(ctx, 0, -0.2, 7.6, theme.goldLight);
    ctx.strokeStyle = 'rgba(164,90,22,0.5)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, 5.6, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.beginPath();
    ctx.ellipse(-3.7, -3.5, 1.5, 3.2, -0.55, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(3.2, 4, 1, 1.7, 0.65, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawPowerup(u, theme, time) {
    const cx = u.x + u.w / 2;
    const cy = u.y + u.h / 2 + (u.onGround ? Math.sin(time * 4.6 + u.walkT) * 1.4 : 0);
    const pulse = 0.5 + 0.5 * Math.sin(time * 5 + u.walkT);
    ctx.save();
    ctx.translate(cx, cy);
    // aura
    const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 32);
    glow.addColorStop(0, `rgba(255,222,110,${0.34 + pulse * 0.16})`);
    glow.addColorStop(1, 'rgba(255,222,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, TAU);
    ctx.fill();
    // sparkle rays
    for (let i = 0; i < 4; i++) {
      const a = time * 1.4 + (i * TAU) / 4;
      const r = 19 + pulse * 3;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r * 0.85;
      ctx.fillStyle = `rgba(255,246,190,${0.5 + pulse * 0.35})`;
      starPath(ctx, sx, sy, 3.2, 1.0, 4, a);
      ctx.fill();
    }
    ctx.rotate(Math.sin(u.walkT) * 0.07);
    // little feet
    fillRR(ctx, -8, 10, 7, 5, 2.4, '#c27026', '#6e3a16', 1.8);
    fillRR(ctx, 1, 10, 7, 5, 2.4, '#c27026', '#6e3a16', 1.8);
    // berry body
    const body = ctx.createRadialGradient(-4, -5, 1.5, 0, 0, 14.5);
    body.addColorStop(0, '#fff7b8');
    body.addColorStop(0.42, '#ffc63f');
    body.addColorStop(1, '#f28a2e');
    circle(ctx, 0, -1, 12.8, body, '#773c18', 2.4);
    // leaf and stem
    ctx.strokeStyle = '#5e341b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0.5, -12.4);
    ctx.quadraticCurveTo(1.5, -15.5, 3.4, -16.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(7.2, -13.6, 6, 3.1, -0.48, 0, TAU);
    ctx.fillStyle = '#5fc973';
    ctx.fill();
    ctx.strokeStyle = '#226b42';
    ctx.lineWidth = 1.9;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(3.5, -13.7);
    ctx.lineTo(10.2, -14.8);
    ctx.stroke();
    // face
    ctx.fillStyle = '#4c2a1c';
    ctx.beginPath();
    ctx.ellipse(-4.4, -1.2, 1.5, 2.3, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(4.2, -1.2, 1.5, 2.3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    circle(ctx, -4.9, -2.0, 0.65, 'rgba(255,255,255,0.85)');
    circle(ctx, 3.7, -2.0, 0.65, 'rgba(255,255,255,0.85)');
    ctx.fillStyle = 'rgba(240,105,92,0.45)';
    ctx.beginPath();
    ctx.ellipse(-7.4, 2.9, 2.2, 1.4, 0, 0, TAU);
    ctx.ellipse(7.0, 2.9, 2.2, 1.4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#4c2a1c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 3.2, 2.8, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.stroke();
    // shine
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -1, 9.2, -2.65, -1.78);
    ctx.stroke();
    ctx.restore();
  }

  function drawEnemy(e, theme, time) {
    const cx = e.x + e.w / 2;
    const feet = e.y + e.h;
    const runner = e.type === 'runner';
    const cMain = runner ? '#e9584a' : '#8e63cf';
    const cLight = runner ? '#ff9a80' : '#b894ef';
    const cDark = runner ? '#9d2e2b' : '#5a3a94';
    const cFoot = runner ? '#68201f' : '#3f2b6d';

    if (e.squashT > 0) {
      const k = clamp(e.squashT / 0.38, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 2.4);
      ctx.fillStyle = 'rgba(10,20,38,0.16)';
      ctx.beginPath();
      ctx.ellipse(cx, feet, e.w * 0.6, 3.5, 0, 0, TAU);
      ctx.fill();
      fillRR(ctx, cx - e.w * 0.62, feet - 10, e.w * 1.24, 10, 4.5, cMain, INK, 2.2);
      // dazed x eyes
      ctx.strokeStyle = '#fff7ef';
      ctx.lineWidth = 1.8;
      for (const dx of [-5, 5]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx - 2.2, feet - 7);
        ctx.lineTo(cx + dx + 2.2, feet - 2.2);
        ctx.moveTo(cx + dx + 2.2, feet - 7);
        ctx.lineTo(cx + dx - 2.2, feet - 2.2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    const walk = Math.sin(e.walkT);
    const wobble = walk * 0.075;
    const hop = Math.abs(walk) * 1.8;
    ctx.save();
    // shadow
    ctx.fillStyle = 'rgba(10,20,38,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, feet + 1.5, e.w * 0.48, 3.4, 0, 0, TAU);
    ctx.fill();
    // feet alternate
    const liftL = Math.max(0, Math.sin(e.walkT)) * 3.2;
    const liftR = Math.max(0, -Math.sin(e.walkT)) * 3.2;
    fillRR(ctx, cx - e.w * 0.4, feet - 5.6 - liftL, e.w * 0.36, 6.2, 2.8, cFoot, INK, 2);
    fillRR(ctx, cx + e.w * 0.04, feet - 5.6 - liftR, e.w * 0.36, 6.2, 2.8, cFoot, INK, 2);

    ctx.translate(cx, feet - e.h * 0.5 - 1.5 - hop);
    ctx.rotate(wobble);
    const bw = e.w * 0.99;
    const bh = e.h * 0.9;
    // body
    fillRR(ctx, -bw / 2, -bh / 2, bw, bh + 2, Math.min(12, bw * 0.4), cMain, INK, 2.4);
    // top-left highlight
    ctx.fillStyle = cLight;
    ctx.beginPath();
    ctx.ellipse(-bw * 0.18, -bh * 0.28, bw * 0.24, bh * 0.13, -0.45, 0, TAU);
    ctx.fill();
    // belly shade
    ctx.fillStyle = 'rgba(20,10,40,0.14)';
    ctx.beginPath();
    ctx.ellipse(0, bh * 0.36, bw * 0.3, bh * 0.15, 0, 0, TAU);
    ctx.fill();
    // eyes
    const look = e.dir * 1.1;
    const eyeY = -bh * 0.1;
    const eyeDx = Math.max(4.6, bw * 0.22);
    for (const side of [-1, 1]) {
      const ex = side * eyeDx;
      ctx.fillStyle = '#fff9f0';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 3.3, 3.9, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(ex + look, eyeY + 0.5, 1.55, 2.2, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + look - 0.5, eyeY - 0.6, 0.62, 0, TAU);
      ctx.fill();
      // grumpy eyebrow
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - side * 3.9, eyeY - 5.7);
      ctx.lineTo(ex + side * 3.5, eyeY - 3.4);
      ctx.stroke();
    }
    // little fangs & frown
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-3.6, bh * 0.27);
    ctx.quadraticCurveTo(0, bh * 0.19, 3.6, bh * 0.27);
    ctx.stroke();
    ctx.fillStyle = '#fff9f0';
    ctx.beginPath();
    ctx.moveTo(-2.6, bh * 0.25);
    ctx.lineTo(-2.0, bh * 0.25 + 3.1);
    ctx.lineTo(-1.0, bh * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1.0, bh * 0.24);
    ctx.lineTo(2.0, bh * 0.25 + 3.1);
    ctx.lineTo(2.6, bh * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Pip himself. Local coordinates: origin at the feet, facing right.
  function drawHeroSprite(c, cx, feetY, o) {
    const big = !!o.big;
    const extraScale = o.scale || 1;
    const S = (big ? 1.38 : 1) * extraScale;
    const facing = o.facing < 0 ? -1 : 1;
    const squash = clamp(o.squash || 0, 0, 1.2);
    const stretch = clamp(o.stretch || 0, 0, 1.3);
    const onGround = !!o.onGround;

    if (o.shadow !== false) {
      const k = onGround ? 1 : 0.72;
      c.save();
      c.fillStyle = 'rgba(9,20,38,0.2)';
      c.beginPath();
      c.ellipse(cx, feetY + 3, (big ? 18 : 14) * extraScale * k, 4.1 * extraScale * k, 0, 0, TAU);
      c.fill();
      c.restore();
    }

    c.save();
    c.translate(cx, feetY);
    c.scale(facing * S * (1 + squash * 0.09 - stretch * 0.035), S * (1 - squash * 0.12 + stretch * 0.055));

    let bob = 0;
    const moving = onGround && Math.abs(o.vx) > 18;
    if (onGround) {
      if (moving) bob = -Math.abs(Math.sin(o.walkPhase)) * 1.6;
      else bob = Math.sin((o.time || 0) * 2.3) * 0.55;
    }
    c.translate(0, bob);

    const sw = moving ? Math.sin(o.walkPhase) : 0;
    let frontLegA, backLegA, frontArmA, backArmA;
    if (!onGround) {
      const rising = (o.vy || 0) < -60;
      frontLegA = rising ? -0.62 : -0.3;
      backLegA = rising ? 0.55 : 0.64;
      frontArmA = rising ? -2.15 : -1.55;
      backArmA = rising ? 1.95 : 1.35;
    } else if (moving) {
      frontLegA = -sw * 0.9;
      backLegA = sw * 0.9;
      frontArmA = sw * 0.82 + 0.08;
      backArmA = -sw * 0.82 - 0.08;
    } else {
      frontLegA = 0;
      backLegA = 0;
      frontArmA = 0.16;
      backArmA = -0.16;
    }
    if (o.waving) {
      frontArmA = -2.12 + Math.sin((o.time || 0) * 7.2) * 0.26;
      backArmA = 0.22;
      frontLegA = -0.05;
      backLegA = 0.05;
    }

    const drawArm = (angle, isFront) => {
      c.save();
      c.translate(isFront ? 5.2 : -4.6, -18.8);
      c.rotate(angle);
      c.strokeStyle = INK;
      c.lineWidth = 8.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, 8.6);
      c.stroke();
      c.strokeStyle = o.dizzy ? '#efe0c6' : '#fff0d1';
      c.lineWidth = 4.8;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, 8.6);
      c.stroke();
      circle(c, 0, 10.2, 4.3, o.dizzy ? '#efe0c6' : '#fff6e6', INK, 2.2);
      c.restore();
    };

    const drawLeg = (angle, isFront) => {
      c.save();
      c.translate(isFront ? 4.2 : -3.6, -11.5);
      c.rotate(angle);
      fillRR(c, -4.2, -0.5, 8.4, 8, 3, isFront ? '#2f7fc1' : '#245d97', INK, 2.2);
      fillRR(c, -4.8, 5.3, 13.2, 6.3, 3, isFront ? '#6f3c2b' : '#5b3024', INK, 2.2);
      c.fillStyle = 'rgba(255,255,255,0.16)';
      rrPath(c, -1.2, 6.6, 7, 1.7, 0.85);
      c.fill();
      c.restore();
    };

    // back arm
    drawArm(backArmA, false);

    // scarf tail flowing behind
    const trail = clamp(Math.abs(o.vx || 0) / PHYS.runSpeed, 0, 1);
    const wave = Math.sin((o.time || 0) * 8.5 + o.walkPhase * 1.4) * (1.4 + trail * 2.2 + (onGround ? 0 : 1.2));
    const drop = onGround ? (moving ? 2.5 : 4.5) : -4;
    c.beginPath();
    c.moveTo(-4.0, -21.8);
    c.quadraticCurveTo(-14 - trail * 6, -25.5 + wave * 0.25, -26 - trail * 7, -21.5 + drop + wave);
    c.quadraticCurveTo(-16 - trail * 4, -18.4 + drop * 0.4 + wave * 0.4, -4.6, -16.4);
    c.closePath();
    c.fillStyle = '#ffcf4a';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.1;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.36)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-8.5, -19.8);
    c.quadraticCurveTo(-15 - trail * 5, -21 + wave * 0.2, -21.5 - trail * 6, -19.6 + drop * 0.8 + wave * 0.9);
    c.stroke();

    // back leg
    drawLeg(backLegA, false);

    // shirt
    fillRR(c, -9.2, -22.3, 18.4, 14.2, 6, '#fff0d1', INK, 2.3);
    // overalls bottom
    c.beginPath();
    c.moveTo(-9.6, -15.8);
    c.quadraticCurveTo(0, -17.2, 9.6, -15.8);
    c.lineTo(9.2, -8.4);
    c.quadraticCurveTo(0, -5.8, -9.2, -8.4);
    c.closePath();
    c.fillStyle = '#2f7fc1';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.3;
    c.stroke();
    // overalls bib
    fillRR(c, -6.2, -22.2, 12.4, 8.8, 2.8, '#2f7fc1', INK, 2.1);
    // gold buttons
    circle(c, -4.1, -19.2, 1.85, '#ffd166', '#8a5a1f', 1);
    circle(c, 4.1, -19.2, 1.85, '#ffd166', '#8a5a1f', 1);
    // pocket
    c.strokeStyle = 'rgba(15,40,80,0.3)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(0, -11.4, 3.4, 0, Math.PI);
    c.stroke();

    // front leg
    drawLeg(frontLegA, true);

    // scarf collar
    fillRR(c, -9.4, -21.2, 18.8, 6.2, 3.1, '#ffcf4a', INK, 2.2);
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(-5.5, -19.2);
    c.lineTo(4.5, -19.2);
    c.stroke();

    // ------ head ------
    c.save();
    c.translate(1.2, -28.4);
    circle(c, 0, 0, 11.3, '#ffd1a3', INK, 2.4);
    // ear
    circle(c, -9.8, 1.6, 3.2, '#ffd1a3', INK, 2.0);
    circle(c, -9.8, 1.8, 1.4, 'rgba(214,120,84,0.5)');
    // cheek
    c.fillStyle = 'rgba(242,104,92,0.38)';
    c.beginPath();
    c.ellipse(0.6, 4.8, 2.5, 1.55, 0, 0, TAU);
    c.fill();
    // freckles
    c.fillStyle = 'rgba(160,84,52,0.55)';
    circle(c, 1.0, 2.8, 0.6, 'rgba(160,84,52,0.55)');
    circle(c, 2.7, 3.2, 0.55, 'rgba(160,84,52,0.55)');
    // nose
    circle(c, 11.2, 3.0, 2.75, '#ffd1a3', INK, 2.0);
    // mouth
    if (o.dizzy) {
      c.fillStyle = '#8d3338';
      c.beginPath();
      c.ellipse(7.0, 5.6, 2.1, 2.6, 0, 0, TAU);
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 1.7;
      c.stroke();
    } else {
      c.strokeStyle = INK;
      c.lineWidth = 1.8;
      c.beginPath();
      c.arc(7.0, 5.1, 2.65, 0.16 * Math.PI, 0.84 * Math.PI);
      c.stroke();
      if (o.waving) {
        c.fillStyle = 'rgba(141,51,56,0.8)';
        c.beginPath();
        c.ellipse(7.3, 6.3, 1.7, 1.15, 0, 0, TAU);
        c.fill();
      }
    }
    // eyes
    for (const ex of [3.4, 8.3]) {
      if (o.dizzy) {
        c.strokeStyle = INK;
        c.lineWidth = 1.9;
        c.beginPath();
        c.moveTo(ex - 1.8, 1.2 - 1.8);
        c.lineTo(ex + 1.8, 1.2 + 1.8);
        c.moveTo(ex + 1.8, 1.2 - 1.8);
        c.lineTo(ex - 1.8, 1.2 + 1.8);
        c.stroke();
      } else if (o.blink) {
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(ex - 1.6, 1.4);
        c.lineTo(ex + 1.6, 1.4);
        c.stroke();
      } else {
        c.fillStyle = INK;
        c.beginPath();
        c.ellipse(ex, 1.2, 1.45, 2.05, 0, 0, TAU);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,0.9)';
        circle(c, ex - 0.45, 0.45, 0.58, 'rgba(255,255,255,0.9)');
      }
    }
    // cap dome
    c.beginPath();
    c.moveTo(-12.0, -2.4);
    c.bezierCurveTo(-12.4, -9.6, -5.8, -14.5, 1.0, -14.3);
    c.bezierCurveTo(8.2, -14.1, 13.6, -9.9, 14.0, -3.5);
    c.quadraticCurveTo(2.8, -6.7, -12.0, -2.4);
    c.closePath();
    c.fillStyle = '#ef4b3f';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    c.stroke();
    // cap highlight
    c.strokeStyle = 'rgba(255,255,255,0.38)';
    c.lineWidth = 2.1;
    c.beginPath();
    c.moveTo(-7.5, -10.0);
    c.quadraticCurveTo(0, -12.8, 6.5, -10.4);
    c.stroke();
    // cap badge
    circle(c, 0.3, -8.6, 3.35, '#ffd166', '#8a4a1f', 1.7);
    starPath(c, 0.3, -8.6, 2.1, 0.9, 5);
    c.fillStyle = '#fff6da';
    c.fill();
    // brim
    c.beginPath();
    c.moveTo(1.8, -6.6);
    c.quadraticCurveTo(13.4, -8.6, 19.9, -4.0);
    c.quadraticCurveTo(18.9, -1.8, 13.0, -2.1);
    c.quadraticCurveTo(6.8, -2.4, 0.8, -4.8);
    c.closePath();
    c.fillStyle = '#d93a31';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.2;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.28)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(4.5, -6.2);
    c.quadraticCurveTo(12.0, -7.2, 16.8, -4.4);
    c.stroke();
    c.restore();

    // front arm (in front of the body)
    drawArm(frontArmA, true);

    c.restore();
  }

  function drawPlayerSprite(p, theme, time) {
    const blink = p.invuln > 0 && Math.floor(time * 20) % 2 === 0;
    const dead = state.mode === 'dead';
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    if (dead) {
      ctx.translate(p.x + p.w / 2, p.y + p.h / 2);
      ctx.rotate(p.rot * 0.42);
      ctx.translate(-p.w / 2, -p.h / 2);
      drawHeroSprite(ctx, p.w / 2, p.h, {
        big: p.big, facing: p.facing, onGround: false, vx: 0, vy: 0, walkPhase: 0, time,
        squash: 0, stretch: 0, dizzy: true, shadow: false,
      });
    } else {
      drawHeroSprite(ctx, p.x + p.w / 2, p.y + p.h, {
        big: p.big, facing: p.facing, onGround: p.onGround, vx: p.vx, vy: p.vy, walkPhase: p.walkPhase,
        time, squash: p.landSquash / 0.15, stretch: p.jumpStretch, blink: p.blinkT < 0, shadow: true,
      });
    }
    ctx.restore();
  }

  function drawTitleMascot(theme, time) {
    if (window.innerWidth <= 820) return;
    const x = 808 + Math.sin(time * 0.7) * 5;
    const y = 468;
    const coins = [[-102, 332, 0.4], [-56, 298, 1.2], [64, 306, 2.1], [108, 342, 2.9]];
    for (const [dx, cy, ph] of coins) {
      const bob = Math.sin(time * 2.4 + ph) * 5;
      // soft twinkle halo
      const halo = ctx.createRadialGradient(x + dx, cy + bob, 2, x + dx, cy + bob, 24);
      halo.addColorStop(0, 'rgba(255,236,150,0.42)');
      halo.addColorStop(1, 'rgba(255,236,150,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x + dx, cy + bob, 24, 0, TAU);
      ctx.fill();
      drawCoin(x + dx, cy + bob, 1.18, ph, time, theme);
    }
    // tiny motion dashes
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = time * 1.7 + i * 2.1;
      const r = 86 + Math.sin(time * 3 + i) * 5;
      const sx = x + Math.cos(a) * r;
      const sy = 362 + Math.sin(a) * r * 0.55;
      ctx.beginPath();
      ctx.arc(sx, sy, 8, a, a + 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 30, 6.5, 0, 0, TAU);
    ctx.fill();
    drawHeroSprite(ctx, x, y, {
      big: false, facing: -1, onGround: true, vx: 0, vy: 0, walkPhase: 0, time,
      squash: 0, stretch: 0, shadow: false, waving: true, blink: false, scale: 1.75,
    });
  }

  function drawParticles(theme, front) {
    const list = state.particles;
    for (const p of list) {
      const behind = p.kind === 'dust' || p.kind === 'coinpop';
      if (front === behind) continue;
      const a = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'dust') {
        ctx.save();
        ctx.globalAlpha = a * 0.55;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.25 + (1 - a) * 0.9), 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'coinpop') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.globalAlpha = Math.min(1, a * 2.4);
        drawCoin(0, 0, 0.95, p.phase, state.time, theme);
        ctx.restore();
      } else if (p.kind === 'spark') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, a * 1.5);
        starPath(ctx, 0, 0, p.size * 1.4, p.size * 0.42, 4, 0);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'debris') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, a * 1.8);
        fillRR(ctx, -p.size / 2, -p.size / 2, p.size, p.size, 1.8, p.color, 'rgba(58,30,18,0.55)', 1.2);
        ctx.restore();
      } else if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(p.rot * 1.4 + p.phase)));
        ctx.globalAlpha = Math.min(1, a * 2);
        fillRR(ctx, -p.w / 2, -p.h / 2, p.w, p.h, 1.6, p.color);
        ctx.restore();
      } else if (p.kind === 'text') {
        ctx.save();
        ctx.globalAlpha = Math.min(1, a * 1.8);
        const scale = 1 + (1 - a) * 0.12;
        ctx.translate(p.x, p.y);
        ctx.scale(scale, scale);
        ctx.font = `${p.size}px "Lilita One", "Arial Black", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(15,28,52,0.86)';
        ctx.lineWidth = 4.6;
        ctx.strokeText(p.text, 0, 0);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, 0, 0);
        ctx.restore();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Main render pass
  // ---------------------------------------------------------------------------
  function render() {
    const lvl = state.level;
    if (!lvl) return;
    const theme = THEMES[lvl.def.theme] || THEMES.meadow;
    const time = state.time;
    const cam = state.cameraX;

    ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';

    // Screen shake (frozen while paused)
    let shakeX = 0, shakeY = 0;
    if (state.shake > 0.05 && state.mode !== 'paused') {
      shakeX = (Math.random() - 0.5) * 2 * state.shake;
      shakeY = (Math.random() - 0.5) * 2 * state.shake;
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // ----- backdrop (screen space, parallax) -----
    drawBackground(theme, cam, time);
    drawAmbient(theme, time);

    // ----- world (world space) -----
    const camX = Math.round(cam);
    ctx.save();
    ctx.translate(-camX, 0);

    // Castle and flag sit behind terrain & characters
    drawCastle(lvl, lvl.goal, theme, time);
    drawGoal(lvl.goal, theme, time);

    drawTiles(lvl, theme, cam, time);
    drawPipes(lvl, theme, cam);
    drawCheckpoints(lvl, theme, time);

    // Coins
    const viewL = camX - 48;
    const viewR = camX + VIEW_W + 48;
    for (const coin of lvl.coins) {
      if (coin.taken) continue;
      const cx = coin.x + 10;
      if (cx < viewL || cx > viewR) continue;
      const bob = Math.sin(time * 3.1 + coin.phase) * 2.8;
      drawCoin(cx, coin.y + 10 + bob, 1, coin.phase, time, theme);
    }

    // Power-ups wander the level until someone grabs them
    for (const u of lvl.powerups) {
      if (u.x + u.w < viewL || u.x > viewR) continue;
      drawPowerup(u, theme, time);
    }

    // Grumbles
    for (const e of lvl.enemies) {
      if (e.x + e.w < viewL || e.x > viewR) continue;
      drawEnemy(e, theme, time);
    }

    // Dust & popped coins sit just behind Pip
    drawParticles(theme, false);

    // Pip (the waving mascot stands in for him on the title screen)
    if (state.mode !== 'title' && state.player && state.player.visible) {
      drawPlayerSprite(state.player, theme, time);
    }

    // Sparkles, floating numbers and confetti in front
    drawParticles(theme, true);

    ctx.restore();

    // ----- title-screen mascot (screen space, on the right) -----
    if (state.mode === 'title') {
      drawTitleMascot(theme, time);
    }

    ctx.restore();

    // Soft cinematic edge shading
    const edge = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    edge.addColorStop(0, 'rgba(7,16,36,0.2)');
    edge.addColorStop(0.12, 'rgba(7,16,36,0)');
    edge.addColorStop(0.88, 'rgba(7,16,36,0)');
    edge.addColorStop(1, 'rgba(7,16,36,0.24)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }



  // ---------------------------------------------------------------------------
  // Main loop & wiring
  // ---------------------------------------------------------------------------
  let lastFrame = 0;
  let accumulator = 0;
  const FIXED_STEP = 1 / 120;
  // Catch up to a quarter second per frame so slow devices (or software
  // rendering) still run at real speed. Physics is sub-stepped, so it stays stable.
  const MAX_CATCHUP = 0.25;
  const MAX_STEPS = 32;

  function frame(now) {
    window.requestAnimationFrame(frame);
    if (!lastFrame) lastFrame = now;
    let rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (!Number.isFinite(rawDt) || rawDt < 0) rawDt = 0;
    rawDt = Math.min(rawDt, MAX_CATCHUP);
    if (state.mode !== 'paused') state.time += rawDt;
    state.titleBob += rawDt;

    accumulator += rawDt;
    let steps = 0;
    while (accumulator >= FIXED_STEP && steps < MAX_STEPS) {
      update(FIXED_STEP);
      accumulator -= FIXED_STEP;
      steps++;
    }
    if (steps >= MAX_STEPS) accumulator = 0;

    render();
    updateHUD(false);
    updateHUDButtons();
  }

  function bindUi() {
    ui.startBtn.addEventListener('click', startGame);
    ui.pauseBtn.addEventListener('click', () => {
      audio.unlock();
      togglePause();
    });
    ui.soundBtn.addEventListener('click', () => {
      toggleMute();
    });
    ui.resumeBtn.addEventListener('click', () => { audio.unlock(); resumeGame(); });
    ui.restartBtn.addEventListener('click', () => { audio.unlock(); restartLevel(); });
    ui.quitBtn.addEventListener('click', () => { audio.unlock(); enterTitle(); });
    ui.resultPrimary.addEventListener('click', () => { audio.unlock(); triggerResultPrimary(); });
    ui.resultSecondary.addEventListener('click', () => { audio.unlock(); enterTitle(); });

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp, { passive: false });
    window.addEventListener('blur', () => { if (state.mode === 'playing') pauseGame(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.mode === 'playing') pauseGame();
    });
  }

  function init() {
    try { audio.muted = window.localStorage.getItem('pip-muted') === '1'; } catch (_) { audio.muted = false; }
    syncSoundButton();
    bindUi();
    canvas.setAttribute('tabindex', '-1');
    enterTitle();
    window.requestAnimationFrame(frame);
  }

  init();
})();
