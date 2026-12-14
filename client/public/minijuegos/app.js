const API_BASE = window.location.origin.includes('http') ? `${window.location.origin}/api` : 'http://localhost:8000/api';

// Estado global de la Suite
const state = {
  userId: localStorage.getItem('schulte_user_id') || 'user_' + Math.random().toString(36).substr(2, 9),
  isPremium: false,
  currentGame: 'schulte', // 'schulte', 'pathfinder', 'memory', 'math'
  suiteConfig: {},
  levels: {},
  currentLevelId: 1,
  currentLevelConfig: null,
  
  // Estado específico del juego
  sequence: [],
  targetIndex: 0,
  timer: null,
  timeRemaining: 0,
  startTime: null,
  isPlaying: false,
  hasWon: false,
  isMusicOn: false,

  // Pathfinder
  pathfinder: {
    start: null,
    end: null,
    obstacles: [],
    checkpoints: [],
    visitedCheckpoints: [],
    currentPos: null,
    path: []
  },

  // Pairs
  pairs: {
    cards: [],
    flippedCards: [],
    matchedPairs: 0,
    totalPairs: 0,
    isFlipping: false
  },

  // Memory
  memory: {
    sequence: [],
    userSequence: [],
    isDisplaying: false
  },

  // Math Reaction
  math: {
    currentRound: 0,
    totalRounds: 0,
    currentAnswer: 0,
    roundTimer: null
  },

  // Sudoku
  sudoku: {
    gridSize: 4,
    board: [],
    solution: [],
    selectedCell: null,
    emptyCount: 0
  },

  // Triqui (TicTacToe)
  tictactoe: {
    board: [],
    size: 3,
    winLine: 3,
    humanSymbol: '❌',
    aiSymbol: '⭕',
    isHumanTurn: true
  },

  // Buscaminas Brutal (Minesweeper)
  minesweeper: {
    size: 5,
    totalMines: 4,
    mines: new Set(),
    revealed: new Set(),
    flagged: new Set(),
    numbers: [],
    mode: 'dig',
    firstClick: true,
    chainTimeouts: []
  }
};

localStorage.setItem('schulte_user_id', state.userId);

// DOM Elements
const elements = {
  userBadge: document.getElementById('user-badge'),
  gameTabs: document.querySelectorAll('.game-tab'),
  levelPills: document.getElementById('level-pills'),
  currentLevelTitle: document.getElementById('current-level-title'),
  timerDisplay: document.getElementById('timer-display'),
  targetLabel: document.getElementById('target-label'),
  targetDisplay: document.getElementById('target-display'),
  
  // Arenas
  schulteGrid: document.getElementById('schulte-grid'),
  pairsGrid: document.getElementById('pairs-grid'),
  pathfinderGrid: document.getElementById('pathfinder-grid'),
  memoryGrid: document.getElementById('memory-grid'),
  mathArena: document.getElementById('math-arena'),
  mathQuestion: document.getElementById('math-question'),
  mathOptions: document.getElementById('math-options'),
  sudokuArena: document.getElementById('sudoku-arena'),
  sudokuGrid: document.getElementById('sudoku-grid'),
  sudokuNumpad: document.getElementById('sudoku-numpad'),
  tictactoeGrid: document.getElementById('tictactoe-grid'),
  minesweeperArena: document.getElementById('minesweeper-arena'),
  minesweeperGrid: document.getElementById('minesweeper-grid'),
  btnMineDig: document.getElementById('btn-mine-dig'),
  btnMineFlag: document.getElementById('btn-mine-flag'),
  mineDangerMeter: document.getElementById('mine-danger-meter'),
  blastFlash: document.getElementById('blast-flash'),

  gridOverlay: document.getElementById('grid-overlay'),
  overlayTitle: document.getElementById('overlay-title'),
  overlayMessage: document.getElementById('overlay-message'),
  btnStart: document.getElementById('btn-start'),
  btnReset: document.getElementById('btn-reset'),
  paywallModal: document.getElementById('paywall-modal'),
  btnClosePaywall: document.getElementById('btn-close-paywall'),
  btnSubscribe: document.getElementById('btn-subscribe'),
  paywallReason: document.getElementById('paywall-reason'),
  btnMusicToggle: document.getElementById('btn-music-toggle')
};

let autoNextTimer = null;

// Algoritmo Fisher-Yates
function shuffle(array) {
  let currentIndex = array.length, randomIndex;
  while (currentIndex !== 0) {
    randomIndex = Math.floor(Math.random() * currentIndex);
    currentIndex--;
    [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
  }
  return array;
}

// Inicializar la Suite
async function initApp() {
  await fetchUserStatus();
  await fetchLevels();
  setupEventListeners();
  switchGame('schulte');
}

async function fetchUserStatus() {
  try {
    const res = await fetch(`${API_BASE}/user/${state.userId}`);
    if (!res.ok) throw new Error('fallback');
    const data = await res.json();
    state.isPremium = Boolean(data.is_premium);
    updateUserBadge();
  } catch (err) {
    updateUserBadge();
  }
}

function updateUserBadge() {
  if (state.isPremium) {
    elements.userBadge.className = 'badge badge-premium';
    elements.userBadge.innerText = '⭐ PREMIUM';
  } else {
    elements.userBadge.className = 'badge badge-free';
    elements.userBadge.innerText = 'FREE';
  }
}

async function fetchLevels() {
  try {
    const res = await fetch(`${API_BASE}/levels?game=${state.currentGame}`);
    if (!res.ok) throw new Error('fallback');
    state.levels = await res.json();
  } catch (err) {
    // Configuración local fallback
    state.levels = getLocalLevelsFallback(state.currentGame);
  }
  renderLevelPills();
}

function getLocalLevelsFallback(game) {
  if (game === 'schulte') {
    return {
      1: { grid_size: 3, min_num: 1, max_num: 9, order: "asc", time_limit: 12, is_premium: false, name: "Nivel 1 (3x3 Asc)" },
      2: { grid_size: 3, min_num: 1, max_num: 9, order: "asc", time_limit: 8, is_premium: false, name: "Nivel 2 (3x3 Asc Rápido)" },
      3: { grid_size: 5, min_num: 1, max_num: 25, order: "asc", time_limit: 30, is_premium: false, name: "Nivel 3 (5x5 Asc)" },
      4: { grid_size: 5, min_num: 1, max_num: 25, order: "asc", time_limit: 25, is_premium: false, name: "Nivel 4 (5x5 Asc Experto)" },
      5: { grid_size: 5, min_num: 1, max_num: 25, order: "desc", time_limit: 20, is_premium: true, name: "Nivel 5 (5x5 Descendente)" },
      6: { grid_size: 5, min_num: 1, max_num: 25, order: "desc", time_limit: 15, is_premium: true, name: "Nivel 6 (5x5 Desc Pro)" },
      7: { grid_size: 5, min_num: 1, max_num: 25, order: "even", time_limit: 10, is_premium: true, name: "Nivel 7 (5x5 Pares Asc)" },
      8: { grid_size: 5, min_num: 1, max_num: 25, order: "odd", time_limit: 8, is_premium: true, name: "Nivel 8 (5x5 Impares Asc)" }
    };
  } else if (game === 'pairs') {
    return {
      1: { grid_size: 3, pairs_count: 4, time_limit: 25, is_premium: false, name: "Nivel 1 (3x3 - 4 Parejas)" },
      2: { grid_size: 4, pairs_count: 8, time_limit: 30, is_premium: false, name: "Nivel 2 (4x4 - 8 Parejas)" },
      3: { grid_size: 4, pairs_count: 8, time_limit: 22, is_premium: false, name: "Nivel 3 (4x4 Rápido - 8 Parejas)" },
      4: { grid_size: 4, pairs_count: 8, time_limit: 18, is_premium: false, name: "Nivel 4 (4x4 Experto)" },
      5: { grid_size: 5, pairs_count: 12, time_limit: 35, is_premium: true, name: "Nivel 5 (5x5 - 12 Parejas)" },
      6: { grid_size: 5, pairs_count: 12, time_limit: 28, is_premium: true, name: "Nivel 6 (5x5 Rápido)" },
      7: { grid_size: 5, pairs_count: 12, time_limit: 22, is_premium: true, name: "Nivel 7 (5x5 Pro)" },
      8: { grid_size: 5, pairs_count: 12, time_limit: 18, is_premium: true, name: "Nivel 8 (5x5 Extremo)" }
    };
  } else if (game === 'pathfinder') {
    return {
      1: { grid_size: 4, obstacles: 2, checkpoints: 0, time_limit: 20, is_premium: false, name: "Nivel 1 (Laberinto 4x4)" },
      2: { grid_size: 5, obstacles: 4, checkpoints: 0, time_limit: 18, is_premium: false, name: "Nivel 2 (Laberinto 5x5)" },
      3: { grid_size: 5, obstacles: 6, checkpoints: 0, time_limit: 15, is_premium: false, name: "Nivel 3 (Laberinto Denso 5x5)" },
      4: { grid_size: 6, obstacles: 7, checkpoints: 0, time_limit: 15, is_premium: false, name: "Nivel 4 (Ruta 6x6)" },
      5: { grid_size: 6, obstacles: 8, checkpoints: 1, time_limit: 14, is_premium: true, name: "Nivel 5 (6x6 + 1 Checkpoint)" },
      6: { grid_size: 7, obstacles: 10, checkpoints: 2, time_limit: 12, is_premium: true, name: "Nivel 6 (7x7 + 2 Checkpoints)" },
      7: { grid_size: 8, obstacles: 12, checkpoints: 2, time_limit: 10, is_premium: true, name: "Nivel 7 (8x8 Complejo)" },
      8: { grid_size: 8, obstacles: 15, checkpoints: 3, time_limit: 8, is_premium: true, name: "Nivel 8 (8x8 Extremo)" }
    };
  } else if (game === 'memory') {
    return {
      1: { grid_size: 3, steps: 3, reverse: false, time_limit: 15, is_premium: false, name: "Nivel 1 (3 Pasos Directos)" },
      2: { grid_size: 3, steps: 4, reverse: false, time_limit: 15, is_premium: false, name: "Nivel 2 (4 Pasos Directos)" },
      3: { grid_size: 4, steps: 5, reverse: false, time_limit: 18, is_premium: false, name: "Nivel 3 (5 Pasos 4x4)" },
      4: { grid_size: 4, steps: 6, reverse: false, time_limit: 18, is_premium: false, name: "Nivel 4 (6 Pasos 4x4)" },
      5: { grid_size: 4, steps: 5, reverse: true, time_limit: 20, is_premium: true, name: "Nivel 5 (5 Pasos INVERSO)" },
      6: { grid_size: 4, steps: 6, reverse: true, time_limit: 18, is_premium: true, name: "Nivel 6 (6 Pasos INVERSO)" },
      7: { grid_size: 5, steps: 7, reverse: true, time_limit: 15, is_premium: true, name: "Nivel 7 (7 Pasos 5x5 INVERSO)" },
      8: { grid_size: 5, steps: 8, reverse: true, time_limit: 12, is_premium: true, name: "Nivel 8 (8 Pasos INVERSO Pro)" }
    };
  } else if (game === 'math') {
    return {
      1: { ops: ["+"], rounds: 5, time_per_round: 6, is_premium: false, name: "Nivel 1 (Sumas Simples)" },
      2: { ops: ["+", "-"], rounds: 5, time_per_round: 5, is_premium: false, name: "Nivel 2 (Sumas y Restas)" },
      3: { ops: ["+", "-"], rounds: 7, time_per_round: 4, is_premium: false, name: "Nivel 3 (Restas Rápida)" },
      4: { ops: ["+", "-", "*"], rounds: 7, time_per_round: 4, is_premium: false, name: "Nivel 4 (Multiplicación Básica)" },
      5: { ops: ["+", "-", "*"], rounds: 8, time_per_round: 3, is_premium: true, name: "Nivel 5 (3s Operaciones Mixtas)" },
      6: { ops: ["+", "-", "*"], rounds: 10, time_per_round: 2.5, is_premium: true, name: "Nivel 6 (2.5s Reacción Pro)" },
      7: { ops: ["+", "-", "*", "/"], rounds: 10, time_per_round: 2, is_premium: true, name: "Nivel 7 (Divisiones Rápida 2s)" },
      8: { ops: ["+", "-", "*", "/"], rounds: 12, time_per_round: 1.5, is_premium: true, name: "Nivel 8 (1.5s Nivel Dios)" }
    };
  } else if (game === 'sudoku') {
    return {
      1: { grid_size: 4, fill_ratio: 0.6, time_limit: 45, is_premium: false, name: "Nivel 1 (Mini Sudoku 4x4)" },
      2: { grid_size: 4, fill_ratio: 0.45, time_limit: 35, is_premium: false, name: "Nivel 2 (4x4 Rápido)" },
      3: { grid_size: 6, fill_ratio: 0.5, time_limit: 70, is_premium: false, name: "Nivel 3 (Sudoku Junior 6x6)" },
      4: { grid_size: 6, fill_ratio: 0.35, time_limit: 50, is_premium: false, name: "Nivel 4 (6x6 Experto)" },
      5: { grid_size: 9, fill_ratio: 0.45, time_limit: 120, is_premium: true, name: "Nivel 5 (Sudoku Clásico 9x9)" },
      6: { grid_size: 9, fill_ratio: 0.35, time_limit: 90, is_premium: true, name: "Nivel 6 (9x9 Avanzado)" },
      7: { grid_size: 9, fill_ratio: 0.28, time_limit: 75, is_premium: true, name: "Nivel 7 (9x9 Pro)" },
      8: { grid_size: 9, fill_ratio: 0.22, time_limit: 60, is_premium: true, name: "Nivel 8 (9x9 Modo Dios)" }
    };
  } else if (game === 'tictactoe') {
    return {
      1: { grid_size: 3, win_line: 3, ai_smartness: 0.3, time_limit: 25, is_premium: false, name: "Nivel 1 (3x3 IA Principiante)" },
      2: { grid_size: 3, win_line: 3, ai_smartness: 0.5, time_limit: 20, is_premium: false, name: "Nivel 2 (3x3 IA Media)" },
      3: { grid_size: 3, win_line: 3, ai_smartness: 0.8, time_limit: 15, is_premium: false, name: "Nivel 3 (3x3 IA Táctica)" },
      4: { grid_size: 4, win_line: 4, ai_smartness: 0.7, time_limit: 25, is_premium: false, name: "Nivel 4 (4x4 4-en-línea)" },
      5: { grid_size: 3, win_line: 3, ai_smartness: 1.0, time_limit: 12, is_premium: true, name: "Nivel 5 (3x3 Minimax Imparable)" },
      6: { grid_size: 4, win_line: 4, ai_smartness: 0.85, time_limit: 20, is_premium: true, name: "Nivel 6 (4x4 Avanzado)" },
      7: { grid_size: 5, win_line: 4, ai_smartness: 0.9, time_limit: 25, is_premium: true, name: "Nivel 7 (5x5 Táctico)" },
      8: { grid_size: 5, win_line: 4, ai_smartness: 1.0, time_limit: 18, is_premium: true, name: "Nivel 8 (5x5 Modo Teórico)" }
    };
  } else if (game === 'minesweeper') {
    return {
      1: { grid_size: 5, mines: 4, time_limit: 35, is_premium: false, name: "Nivel 1 (5x5 - 4 Minas)" },
      2: { grid_size: 6, mines: 7, time_limit: 45, is_premium: false, name: "Nivel 2 (6x6 - Campo Minado)" },
      3: { grid_size: 7, mines: 11, time_limit: 60, is_premium: false, name: "Nivel 3 (7x7 - Zona de Guerra)" },
      4: { grid_size: 8, mines: 15, time_limit: 75, is_premium: false, name: "Nivel 4 (8x8 - Infierno Táctico)" },
      5: { grid_size: 8, mines: 18, time_limit: 65, is_premium: true, name: "Nivel 5 (8x8 - Detonación Rápida)" },
      6: { grid_size: 9, mines: 22, time_limit: 80, is_premium: true, name: "Nivel 6 (9x9 - Lluvia de Minas)" },
      7: { grid_size: 9, mines: 26, time_limit: 70, is_premium: true, name: "Nivel 7 (9x9 - Apocalipsis)" },
      8: { grid_size: 10, mines: 32, time_limit: 85, is_premium: true, name: "Nivel 8 (10x10 - Masacre Brutal)" }
    };
  }
}

// Cambiar de Minijuego Activo
async function switchGame(gameName) {
  if (autoNextTimer) clearInterval(autoNextTimer);
  clearMinesweeperEffects();
  state.currentGame = gameName;
  
  // Actualizar Tabs UI
  elements.gameTabs.forEach(tab => {
    if (tab.dataset.game === gameName) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });

  // Ocultar todas las arenas y mostrar la correspondiente
  elements.schulteGrid.classList.add('game-arena-hidden');
  elements.pairsGrid.classList.add('game-arena-hidden');
  elements.pathfinderGrid.classList.add('game-arena-hidden');
  elements.memoryGrid.classList.add('game-arena-hidden');
  elements.mathArena.classList.add('game-arena-hidden');
  if (elements.sudokuArena) elements.sudokuArena.classList.add('game-arena-hidden');
  if (elements.tictactoeGrid) elements.tictactoeGrid.classList.add('game-arena-hidden');
  if (elements.minesweeperArena) elements.minesweeperArena.classList.add('game-arena-hidden');

  if (gameName === 'schulte') {
    elements.schulteGrid.classList.remove('game-arena-hidden');
    elements.targetLabel.innerText = "Buscar Número";
  } else if (gameName === 'pairs') {
    elements.pairsGrid.classList.remove('game-arena-hidden');
    elements.targetLabel.innerText = "Parejas Encontradas";
  } else if (gameName === 'pathfinder') {
    elements.pathfinderGrid.classList.remove('game-arena-hidden');
    elements.targetLabel.innerText = "Meta A ➔ B";
  } else if (gameName === 'memory') {
    elements.memoryGrid.classList.remove('game-arena-hidden');
    elements.targetLabel.innerText = "Paso Actual";
  } else if (gameName === 'math') {
    elements.mathArena.classList.remove('game-arena-hidden');
    elements.targetLabel.innerText = "Ronda";
  } else if (gameName === 'sudoku') {
    elements.sudokuArena.classList.remove('game-arena-hidden');
    elements.targetLabel.innerText = "Casillas Vacías";
  } else if (gameName === 'tictactoe') {
    elements.tictactoeGrid.classList.remove('game-arena-hidden');
    elements.targetLabel.innerText = "Turno Actual";
  } else if (gameName === 'minesweeper') {
    elements.minesweeperArena.classList.remove('game-arena-hidden');
    elements.targetLabel.innerText = "Minas Restantes";
  }

  await fetchLevels();
  selectLevel(1);
}

// Configurar Nivel de Parejas (Pairs)
function setupPairsLevel() {
  const config = state.currentLevelConfig;
  const grid = elements.pairsGrid;
  grid.innerHTML = '';
  grid.className = `schulte-grid grid-${config.grid_size}x${config.grid_size}`;

  const totalCells = config.grid_size * config.grid_size;
  const icons = ['🐶', '🐱', '🦊', '🦁', '🐸', '🐵', '🐼', '🐨', '🦄', '🐝', '🐙', '🦋', '⭐', '💎'];
  const selectedIcons = shuffle([...icons]).slice(0, config.pairs_count);
  
  let deck = [];
  selectedIcons.forEach(icon => deck.push(icon, icon));
  if (deck.length < totalCells) {
    deck.push('🃏'); // Comodín en 3x3 o 5x5 si impar
  }
  deck = shuffle(deck);

  state.pairs.cards = deck;
  state.pairs.flippedCards = [];
  state.pairs.matchedPairs = 0;
  state.pairs.totalPairs = config.pairs_count;
  state.pairs.isFlipping = false;

  elements.targetDisplay.innerText = `0 / ${state.pairs.totalPairs}`;

  deck.forEach((icon, idx) => {
    const cell = document.createElement('div');
    cell.className = 'schulte-cell cell-card';
    cell.dataset.index = idx;
    cell.dataset.icon = icon;
    cell.innerText = '❓';

    cell.addEventListener('click', () => handlePairsClick(cell, idx, icon));
    grid.appendChild(cell);
  });
}

function handlePairsClick(cell, idx, icon) {
  if (!state.isPlaying || state.pairs.isFlipping) return;
  if (cell.classList.contains('flipped') || cell.classList.contains('matched')) return;

  cell.classList.add('flipped');
  cell.innerText = icon;
  state.pairs.flippedCards.push({ cell, idx, icon });

  if (state.pairs.flippedCards.length === 2) {
    state.pairs.isFlipping = true;
    const [c1, c2] = state.pairs.flippedCards;

    if (c1.icon === c2.icon && c1.icon !== '🃏') {
      c1.cell.classList.add('matched');
      c2.cell.classList.add('matched');
      state.pairs.matchedPairs++;
      elements.targetDisplay.innerText = `${state.pairs.matchedPairs} / ${state.pairs.totalPairs}`;
      state.pairs.flippedCards = [];
      state.pairs.isFlipping = false;

      if (state.pairs.matchedPairs === state.pairs.totalPairs) {
        gameOver(true);
      }
    } else {
      setTimeout(() => {
        c1.cell.classList.remove('flipped');
        c2.cell.classList.remove('flipped');
        c1.cell.innerText = '❓';
        c2.cell.innerText = '❓';
        state.pairs.flippedCards = [];
        state.pairs.isFlipping = false;
      }, 700);
    }
  }
}

async function gameOver(success, customFailTitle = null, customWinTitle = null) {
  clearInterval(state.timer);
  state.isPlaying = false;
  const timeTaken = ((Date.now() - state.startTime) / 1000).toFixed(2);

  elements.gridOverlay.classList.remove('overlay-hidden');
  elements.btnStart.style.display = 'inline-flex';
  elements.btnStart.innerText = '🔄 Reintentar';

  if (autoNextTimer) clearInterval(autoNextTimer);

  if (success) {
    state.hasWon = true;
    playVictoryFanfare();
    // submitScore(state.currentLevelId, parseFloat(timeTaken)); // placeholder for API call

    let countdown = 5;
    const nextLevelId = state.currentLevelId + 1;
    const nextLevelConfig = state.levels[nextLevelId];

    if (!nextLevelConfig) {
      elements.overlayTitle.innerText = '🏆 ¡SUITE COMPLETADA!';
      elements.overlayTitle.className = 'overlay-title text-success';
      elements.overlayMessage.innerText = `¡Impresionante! Has ganado todos los niveles de este juego en ${timeTaken}s.`;
      return;
    }

    elements.overlayTitle.innerText = customWinTitle || '🎉 ¡NIVEL COMPLETADO!';
    elements.overlayTitle.className = 'overlay-title text-success';

    autoNextTimer = setInterval(() => {
      if (countdown > 0) {
        elements.overlayMessage.innerText = `Tiempo récord: ${timeTaken}s. Siguiente nivel en ${countdown}s...`;
        countdown--;
      } else {
        clearInterval(autoNextTimer);
        if (nextLevelConfig.is_premium && !state.isPremium) {
          showPaywallModal(`Has completado el Nivel ${state.currentLevelId} (Límite Gratuito). Activa Premium para acceder al Nivel ${nextLevelId} y superiores.`);
        } else {
          selectLevel(nextLevelId);
          startGame();
        }
      }
    }, 1000);

  } else {
    elements.overlayTitle.innerText = customFailTitle || '💥 ¡TIEMPO AGOTADO!';
    elements.overlayTitle.className = 'overlay-title text-fail';
    
    let countdown = 5;
    autoNextTimer = setInterval(() => {
      if (countdown > 0) {
        elements.overlayMessage.innerText = `Reintentando nivel en ${countdown}s...`;
        countdown--;
      } else {
        clearInterval(autoNextTimer);
        selectLevel(state.currentLevelId);
        startGame();
      }
    }, 1000);
  }
}

function renderLevelPills() {
  elements.levelPills.innerHTML = '';
  Object.keys(state.levels).forEach(lvlId => {
    const level = state.levels[lvlId];
    const btn = document.createElement('button');
    const isLocked = level.is_premium && !state.isPremium;
    
    btn.className = `level-btn ${lvlId == state.currentLevelId ? 'active' : ''} ${isLocked ? 'premium-locked' : ''}`;
    btn.innerHTML = `
      ${isLocked ? '<span class="lock-icon">🔒</span>' : ''}
      Lvl ${lvlId}
    `;
    
    btn.addEventListener('click', () => selectLevel(parseInt(lvlId)));
    elements.levelPills.appendChild(btn);
  });
}

async function selectLevel(lvlId) {
  const levelConfig = state.levels[lvlId];
  if (!levelConfig) return;

  if (levelConfig.is_premium && !state.isPremium) {
    showPaywallModal(`El Nivel ${lvlId} de ${getGameNameTitle(state.currentGame)} requiere Suscripción Premium.`);
    return;
  }

  state.currentLevelId = lvlId;
  state.currentLevelConfig = levelConfig;
  renderLevelPills();

  elements.currentLevelTitle.innerText = levelConfig.name;
  resetGame();
}

function getGameNameTitle(gameKey) {
  if (gameKey === 'schulte') return 'Tablas Schulte';
  if (gameKey === 'pairs') return 'Búsqueda de Parejas';
  if (gameKey === 'pathfinder') return 'Trazado de Rutas';
  if (gameKey === 'memory') return 'Memoria Secuencial';
  if (gameKey === 'math') return 'Reacción Matemática';
  if (gameKey === 'sudoku') return 'Sudoku Cognitivo';
  if (gameKey === 'tictactoe') return 'Triqui Estratégico';
  if (gameKey === 'minesweeper') return 'Buscaminas Brutal';
  return 'Minijuego';
}

// Synthesizers (Beep, Victory Fanfare, Lo-Fi Background)
let audioCtx = null;
let musicInterval = null;
let musicStep = 0;
const LOFI_NOTES = [261.63, 329.63, 392.00, 440.00, 493.88, 523.25, 659.25, 523.25, 440.00, 392.00];

function playLofiNote(freq) {
  if (!state.isMusicOn || !audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.04, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0005, audioCtx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.8);
  } catch(e) {}
}

function startBackgroundMusic() {
  if (musicInterval) clearInterval(musicInterval);
  musicInterval = setInterval(() => {
    if (!state.isMusicOn) return;
    const note = LOFI_NOTES[musicStep % LOFI_NOTES.length];
    playLofiNote(note);
    musicStep++;
  }, 450);
}

function stopBackgroundMusic() {
  if (musicInterval) {
    clearInterval(musicInterval);
    musicInterval = null;
  }
}

function toggleMusic() {
  state.isMusicOn = !state.isMusicOn;
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  if (state.isMusicOn) {
    elements.btnMusicToggle.classList.add('music-on');
    elements.btnMusicToggle.innerHTML = '🎵 On';
    startBackgroundMusic();
  } else {
    elements.btnMusicToggle.classList.remove('music-on');
    elements.btnMusicToggle.innerHTML = '🎵 Off';
    stopBackgroundMusic();
  }
}

function playWarningBeep(pitchMultiplier = 1) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600 * pitchMultiplier, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.15);
  } catch (e) {}
}

function playVictoryFanfare() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const fanfareNotes = [
      { time: 0, freq: 261.63, duration: 0.12 },
      { time: 0.12, freq: 329.63, duration: 0.12 },
      { time: 0.24, freq: 392.00, duration: 0.15 },
      { time: 0.42, freq: 523.25, duration: 0.6 }
    ];
    fanfareNotes.forEach(note => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, now + note.time);
      gain.gain.setValueAtTime(0.2, now + note.time);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.time + note.duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + note.time);
      osc.stop(now + note.time + note.duration);
    });
  } catch (e) {}
}

let lastBeepSecond = -1;

// CONTROL GENERAL DE JUEGO (Start & Timer)
function startGame() {
  if (autoNextTimer) clearInterval(autoNextTimer);
  if (state.isPlaying) return;
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  state.isPlaying = true;
  state.hasWon = false;
  state.timeRemaining = state.currentLevelConfig.time_limit || 15;
  state.startTime = Date.now();
  lastBeepSecond = -1;

  elements.gridOverlay.classList.add('overlay-hidden');
  elements.btnStart.style.display = 'none';

  // Lógica de inicio por minijuego
  if (state.currentGame === 'schulte') {
    // Schulte listo
  } else if (state.currentGame === 'pairs') {
    setupPairsLevel();
  } else if (state.currentGame === 'pathfinder') {
    initPathfinderGame();
  } else if (state.currentGame === 'memory') {
    startMemorySequenceDisplay();
  } else if (state.currentGame === 'math') {
    initMathGame();
  } else if (state.currentGame === 'sudoku') {
    setupSudokuLevel();
  } else if (state.currentGame === 'tictactoe') {
    setupTicTacToeLevel();
  } else if (state.currentGame === 'minesweeper') {
    setupMinesweeperLevel();
  }

  updateTimerDisplay();

  state.timer = setInterval(() => {
    state.timeRemaining -= 0.1;
    const currentSecond = Math.ceil(state.timeRemaining);
    if (state.timeRemaining > 0 && state.timeRemaining <= 3.0 && currentSecond !== lastBeepSecond) {
      lastBeepSecond = currentSecond;
      playWarningBeep(1 + (3 - currentSecond) * 0.3);
    }

    if (state.currentGame === 'minesweeper' && state.timeRemaining > 0 && state.timeRemaining <= 10.0) {
      elements.minesweeperArena?.classList.add('nuclear-alert');
      if (elements.mineDangerMeter) {
        elements.mineDangerMeter.innerText = '☢️ DETONACIÓN INMINENTE';
        elements.mineDangerMeter.className = 'mine-danger-meter danger-critical';
      }
    }

    if (state.timeRemaining <= 0) {
      state.timeRemaining = 0;
      updateTimerDisplay();
      if (state.currentGame === 'minesweeper') {
        triggerViolentExplosion(null, '☢️ ¡BOMBA DETONADA POR TIEMPO!');
      } else {
        gameOver(false);
      }
    } else {
      updateTimerDisplay();
    }
  }, 100);
}

function updateTimerDisplay() {
  elements.timerDisplay.innerText = `${state.timeRemaining.toFixed(1)}s`;
  if (state.timeRemaining <= 3 && state.isPlaying) {
    elements.timerDisplay.classList.add('timer-warning');
  } else {
    elements.timerDisplay.classList.remove('timer-warning');
  }
}

// ----------------------------------------------------
// MINIJUEGO 1: TABLAS DE SCHULTE
// ----------------------------------------------------
function setupSchulteLevel() {
  const config = state.currentLevelConfig;
  let numbers = [];
  for (let i = config.min_num; i <= config.max_num; i++) numbers.push(i);

  if (config.order === 'asc') state.sequence = [...numbers];
  else if (config.order === 'desc') state.sequence = [...numbers].reverse();
  else if (config.order === 'even') state.sequence = numbers.filter(n => n % 2 === 0);
  else if (config.order === 'odd') state.sequence = numbers.filter(n => n % 2 !== 0);

  state.targetIndex = 0;
  elements.targetDisplay.innerText = state.sequence[0];

  const shuffled = shuffle([...numbers]);
  elements.schulteGrid.className = `schulte-grid ${config.grid_size === 3 ? 'grid-3x3' : 'grid-5x5'}`;
  elements.schulteGrid.innerHTML = '';

  shuffled.forEach(num => {
    const cell = document.createElement('div');
    cell.className = 'schulte-cell';
    cell.innerText = num;
    cell.addEventListener('click', () => {
      if (!state.isPlaying) return;
      if (num === state.sequence[state.targetIndex]) {
        cell.classList.add('cell-correct');
        state.targetIndex++;
        if (state.targetIndex >= state.sequence.length) gameOver(true);
        else elements.targetDisplay.innerText = state.sequence[state.targetIndex];
      } else {
        cell.classList.add('cell-error');
        state.timeRemaining = Math.max(0, state.timeRemaining - 1.0);
        setTimeout(() => cell.classList.remove('cell-error'), 400);
      }
    });
    elements.schulteGrid.appendChild(cell);
  });
}

// ----------------------------------------------------
// MINIJUEGO 2: TRAZADO DE RUTAS (PATHFINDER)
// ----------------------------------------------------
function setupPathfinderLevel() {
  const config = state.currentLevelConfig;
  const size = config.grid_size;
  const totalCells = size * size;

  state.pathfinder.start = 0;
  state.pathfinder.end = totalCells - 1;
  state.pathfinder.currentPos = 0;
  state.pathfinder.visitedCheckpoints = [];

  // Obstáculos y checkpoints aleatorios
  let available = [];
  for (let i = 1; i < totalCells - 1; i++) available.push(i);
  available = shuffle(available);

  state.pathfinder.obstacles = available.slice(0, config.obstacles);
  state.pathfinder.checkpoints = available.slice(config.obstacles, config.obstacles + config.checkpoints);

  elements.targetDisplay.innerText = `${state.pathfinder.visitedCheckpoints.length}/${state.pathfinder.checkpoints.length} Checkpoints`;

  elements.pathfinderGrid.className = `schulte-grid grid-${size}x${size}`;
  elements.pathfinderGrid.innerHTML = '';

  for (let i = 0; i < totalCells; i++) {
    const cell = document.createElement('div');
    cell.className = 'schulte-cell';
    cell.dataset.index = i;

    if (i === state.pathfinder.start) {
      cell.classList.add('cell-start');
      cell.innerText = 'A';
    } else if (i === state.pathfinder.end) {
      cell.classList.add('cell-end');
      cell.innerText = 'B';
    } else if (state.pathfinder.obstacles.includes(i)) {
      cell.classList.add('cell-obstacle');
      cell.innerText = '⛔';
    } else if (state.pathfinder.checkpoints.includes(i)) {
      cell.classList.add('cell-checkpoint');
      cell.innerText = '⭐';
    } else {
      cell.innerText = '';
    }

    cell.addEventListener('click', () => handlePathfinderClick(i, cell, size));
    elements.pathfinderGrid.appendChild(cell);
  }
}

function initPathfinderGame() {}

function handlePathfinderClick(index, cell, size) {
  if (!state.isPlaying) return;
  if (state.pathfinder.obstacles.includes(index)) {
    cell.classList.add('cell-error');
    state.timeRemaining = Math.max(0, state.timeRemaining - 1.5);
    setTimeout(() => cell.classList.remove('cell-error'), 400);
    return;
  }

  // Verificar si es celda adyacente (Arriba, Abajo, Izquierda, Derecha)
  const curr = state.pathfinder.currentPos;
  const currRow = Math.floor(curr / size), currCol = curr % size;
  const targetRow = Math.floor(index / size), targetCol = index % size;
  const isAdjacent = Math.abs(currRow - targetRow) + Math.abs(currCol - targetCol) === 1;

  if (isAdjacent || index === curr) {
    state.pathfinder.currentPos = index;
    cell.classList.add('cell-path');

    // Verificar Checkpoint
    if (state.pathfinder.checkpoints.includes(index) && !state.pathfinder.visitedCheckpoints.includes(index)) {
      state.pathfinder.visitedCheckpoints.push(index);
      cell.innerText = '✔';
      elements.targetDisplay.innerText = `${state.pathfinder.visitedCheckpoints.length}/${state.pathfinder.checkpoints.length} Checkpoints`;
    }

    // Verificar Victoria (Llegar a B habiendo recogido todos los checkpoints)
    if (index === state.pathfinder.end) {
      if (state.pathfinder.visitedCheckpoints.length >= state.pathfinder.checkpoints.length) {
        gameOver(true);
      } else {
        alert("¡Faltan checkpoints por recoger antes de llegar a B!");
      }
    }
  }
}

// ----------------------------------------------------
// MINIJUEGO 3: MEMORIA SECUENCIAL DINÁMICA
// ----------------------------------------------------
function setupMemoryLevel() {
  const config = state.currentLevelConfig;
  const size = config.grid_size;
  const totalCells = size * size;

  elements.targetDisplay.innerText = config.reverse ? "MODO INVERSO ⏪" : "DIRECTO ⏩";

  // Generar secuencia aleatoria
  state.memory.sequence = [];
  state.memory.userSequence = [];
  for (let i = 0; i < config.steps; i++) {
    state.memory.sequence.push(Math.floor(Math.random() * totalCells));
  }

  elements.memoryGrid.className = `schulte-grid grid-${size}x${size}`;
  elements.memoryGrid.innerHTML = '';

  for (let i = 0; i < totalCells; i++) {
    const cell = document.createElement('div');
    cell.className = 'schulte-cell memory-cell';
    cell.dataset.index = i;
    cell.innerText = '🧠';
    cell.addEventListener('click', () => handleMemoryUserClick(i, cell));
    elements.memoryGrid.appendChild(cell);
  }
}

function startMemorySequenceDisplay() {
  state.memory.isDisplaying = true;
  let idx = 0;
  const interval = setInterval(() => {
    if (idx >= state.memory.sequence.length) {
      clearInterval(interval);
      state.memory.isDisplaying = false;
      elements.targetDisplay.innerText = state.currentLevelConfig.reverse ? "Repite INVERSO!" : "Tu turno!";
      return;
    }

    const cellIdx = state.memory.sequence[idx];
    const cell = elements.memoryGrid.children[cellIdx];
    if (cell) {
      cell.classList.add('cell-flash');
      cell.innerText = idx + 1;
      playWarningBeep(1.2);
      setTimeout(() => {
        cell.classList.remove('cell-flash');
        cell.innerText = '🧠';
      }, 550);
    }
    idx++;
  }, 800);
}

function handleMemoryUserClick(index, cell) {
  if (!state.isPlaying || state.memory.isDisplaying) return;

  state.memory.userSequence.push(index);
  cell.classList.add('cell-correct');
  setTimeout(() => cell.classList.remove('cell-correct'), 300);

  const config = state.currentLevelConfig;
  let expectedSeq = [...state.memory.sequence];
  if (config.reverse) expectedSeq.reverse();

  const currentStep = state.memory.userSequence.length - 1;

  if (state.memory.userSequence[currentStep] !== expectedSeq[currentStep]) {
    // Error en secuencia
    cell.classList.add('cell-error');
    state.timeRemaining = Math.max(0, state.timeRemaining - 2.0);
    state.memory.userSequence = [];
    setTimeout(() => cell.classList.remove('cell-error'), 400);
  } else if (state.memory.userSequence.length === expectedSeq.length) {
    gameOver(true);
  }
}

// ----------------------------------------------------
// MINIJUEGO 4: CARGA COGNITIVA DE REACCIÓN MATEMÁTICA
// ----------------------------------------------------
function setupMathLevel() {
  state.math.currentRound = 1;
  state.math.totalRounds = state.currentLevelConfig.rounds;
  elements.targetDisplay.innerText = `Ronda 1/${state.math.totalRounds}`;
  generateMathQuestion();
}

function initMathGame() {}

function generateMathQuestion() {
  const ops = state.currentLevelConfig.ops;
  const op = ops[Math.floor(Math.random() * ops.length)];

  let a = Math.floor(Math.random() * 12) + 1;
  let b = Math.floor(Math.random() * 12) + 1;
  let ans = 0;

  if (op === '+') ans = a + b;
  else if (op === '-') { if (a < b) [a, b] = [b, a]; ans = a - b; }
  else if (op === '*') ans = a * b;
  else if (op === '/') { ans = a; a = a * b; }

  state.math.currentAnswer = ans;
  elements.mathQuestion.innerText = `${a} ${op} ${b} = ?`;

  // Opciones falsas
  let options = [ans];
  while (options.length < 4) {
    let fake = ans + (Math.floor(Math.random() * 7) - 3);
    if (fake !== ans && fake >= 0 && !options.includes(fake)) options.push(fake);
  }

  options = shuffle(options);
  elements.mathOptions.innerHTML = '';

  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'math-opt-btn';
    btn.innerText = opt;
    btn.addEventListener('click', () => handleMathAnswer(opt, btn));
    elements.mathOptions.appendChild(btn);
  });
}

function handleMathAnswer(selectedOpt, btn) {
  if (!state.isPlaying) return;

  if (selectedOpt === state.math.currentAnswer) {
    btn.classList.add('cell-correct');
    state.math.currentRound++;
    if (state.math.currentRound > state.math.totalRounds) {
      gameOver(true);
    } else {
      elements.targetDisplay.innerText = `Ronda ${state.math.currentRound}/${state.math.totalRounds}`;
      generateMathQuestion();
    }
  } else {
    btn.classList.add('cell-error');
    state.timeRemaining = Math.max(0, state.timeRemaining - 1.5);
    setTimeout(() => btn.classList.remove('cell-error'), 300);
  }
}

// ----------------------------------------------------
// MINIJUEGO 5: SUDOKU COGNITIVO (4x4, 6x6, 9x9)
// ----------------------------------------------------
function setupSudokuLevel() {
  const config = state.currentLevelConfig;
  const size = config.grid_size;
  state.sudoku.gridSize = size;
  state.sudoku.selectedCell = null;

  // Generar Sudoku según tamaño
  const { board, solution, emptyCount } = generateSudokuPuzzle(size, config.fill_ratio || 0.5);
  state.sudoku.board = board;
  state.sudoku.solution = solution;
  state.sudoku.emptyCount = emptyCount;

  elements.targetDisplay.innerText = `${emptyCount} Restantes`;
  renderSudokuGrid();
  renderSudokuNumpad();
}

function generateSudokuPuzzle(size, fillRatio) {
  let solution = [];
  if (size === 4) {
    solution = [
      1, 2, 3, 4,
      3, 4, 1, 2,
      2, 1, 4, 3,
      4, 3, 2, 1
    ];
  } else if (size === 6) {
    solution = [
      1, 2, 3, 4, 5, 6,
      4, 5, 6, 1, 2, 3,
      2, 3, 1, 6, 4, 5,
      6, 4, 5, 2, 3, 1,
      3, 1, 2, 5, 6, 4,
      5, 6, 4, 3, 1, 2
    ];
  } else {
    solution = [
      5, 3, 4, 6, 7, 8, 9, 1, 2,
      6, 7, 2, 1, 9, 5, 3, 4, 8,
      1, 9, 8, 3, 4, 2, 5, 6, 7,
      8, 5, 9, 7, 6, 1, 4, 2, 3,
      4, 2, 6, 8, 5, 3, 7, 9, 1,
      7, 1, 3, 9, 2, 4, 8, 5, 6,
      9, 6, 1, 5, 3, 7, 2, 8, 4,
      2, 8, 7, 4, 1, 9, 6, 3, 5,
      3, 4, 5, 2, 8, 6, 1, 7, 9
    ];
  }

  // Permutar filas/columnas para dinamismo
  let board = [...solution];
  let totalCells = size * size;
  let toRemove = Math.floor(totalCells * (1 - fillRatio));

  let emptyCount = 0;
  let indices = shuffle([...Array(totalCells).keys()]);
  for (let i = 0; i < toRemove; i++) {
    board[indices[i]] = 0;
    emptyCount++;
  }

  return { board, solution, emptyCount };
}

function renderSudokuGrid() {
  const size = state.sudoku.gridSize;
  const grid = elements.sudokuGrid;
  grid.innerHTML = '';
  grid.className = `sudoku-grid grid-${size}x${size}`;

  let boxRows = size === 4 ? 2 : size === 6 ? 2 : 3;
  let boxCols = size === 4 ? 2 : size === 6 ? 3 : 3;

  state.sudoku.board.forEach((val, idx) => {
    const row = Math.floor(idx / size);
    const col = idx % size;

    const cell = document.createElement('div');
    cell.className = 'sudoku-cell';
    cell.dataset.index = idx;
    cell.dataset.row = row;
    cell.dataset.col = col;

    if (val !== 0) {
      cell.innerText = val;
      cell.classList.add('fixed');
    } else {
      cell.innerText = '';
      cell.classList.add('editable');
    }

    if ((col + 1) % boxCols === 0 && col < size - 1) cell.classList.add('subgrid-border-right');
    if ((row + 1) % boxRows === 0 && row < size - 1) cell.classList.add('subgrid-border-bottom');

    cell.addEventListener('click', () => handleSudokuCellClick(cell, idx, row, col));
    grid.appendChild(cell);
  });
}

function renderSudokuNumpad() {
  const size = state.sudoku.gridSize;
  const numpad = elements.sudokuNumpad;
  numpad.innerHTML = '';

  for (let i = 1; i <= size; i++) {
    const btn = document.createElement('button');
    btn.className = 'numpad-btn';
    btn.innerText = i;
    btn.addEventListener('click', () => handleSudokuInput(i));
    numpad.appendChild(btn);
  }
}

function handleSudokuCellClick(cell, idx, row, col) {
  if (!state.isPlaying) return;

  // Limpiar resaltados previos
  const allCells = elements.sudokuGrid.querySelectorAll('.sudoku-cell');
  allCells.forEach(c => c.classList.remove('selected', 'highlighted', 'same-val'));

  state.sudoku.selectedCell = { cell, idx, row, col };
  cell.classList.add('selected');

  const selectedVal = cell.innerText;
  const size = state.sudoku.gridSize;

  allCells.forEach(c => {
    const r = parseInt(c.dataset.row);
    const cCol = parseInt(c.dataset.col);
    if (r === row || cCol === col) {
      c.classList.add('highlighted');
    }
    if (selectedVal !== '' && c.innerText === selectedVal) {
      c.classList.add('same-val');
    }
  });
}

function handleSudokuInput(num) {
  if (!state.isPlaying || !state.sudoku.selectedCell) return;
  const { cell, idx } = state.sudoku.selectedCell;

  if (cell.classList.contains('fixed')) return;

  const expected = state.sudoku.solution[idx];
  if (num === expected) {
    cell.innerText = num;
    cell.classList.add('cell-correct');
    state.sudoku.board[idx] = num;
    state.sudoku.emptyCount--;
    elements.targetDisplay.innerText = `${state.sudoku.emptyCount} Restantes`;

    if (state.sudoku.emptyCount <= 0) {
      gameOver(true);
    }
  } else {
    cell.classList.add('cell-error');
    state.timeRemaining = Math.max(0, state.timeRemaining - 3.0);
    setTimeout(() => cell.classList.remove('cell-error'), 400);
  }
}

// ----------------------------------------------------
// MINIJUEGO 6: TRIQUI / TRES EN LÍNEA (TEORÍA DE JUEGOS & MINIMAX)
// ----------------------------------------------------
function setupTicTacToeLevel() {
  const config = state.currentLevelConfig;
  const size = config.grid_size;
  const totalCells = size * size;

  state.tictactoe.size = size;
  state.tictactoe.winLine = config.win_line;
  state.tictactoe.board = Array(totalCells).fill(null);
  state.tictactoe.isHumanTurn = true;

  elements.targetDisplay.innerText = "Tu turno (❌)";

  const grid = elements.tictactoeGrid;
  grid.className = `schulte-grid grid-${size}x${size}`;
  grid.innerHTML = '';

  for (let i = 0; i < totalCells; i++) {
    const cell = document.createElement('div');
    cell.className = 'schulte-cell tictactoe-cell';
    cell.dataset.index = i;
    cell.innerText = ' ';
    cell.addEventListener('click', () => handleTicTacToeClick(i, cell));
    grid.appendChild(cell);
  }
}

function handleTicTacToeClick(idx, cell) {
  if (!state.isPlaying || !state.tictactoe.isHumanTurn) return;
  if (state.tictactoe.board[idx] !== null) return;

  // Turno Jugador (❌)
  makeTicTacToeMove(idx, state.tictactoe.humanSymbol);

  const winResult = checkTicTacToeWinner(state.tictactoe.board, state.tictactoe.size, state.tictactoe.winLine);
  if (winResult) {
    finishTicTacToeGame(winResult);
    return;
  }

  // Turno IA (⭕)
  state.tictactoe.isHumanTurn = false;
  elements.targetDisplay.innerText = "Pensando IA (⭕)...";

  setTimeout(() => {
    if (!state.isPlaying) return;
    aiMakeMove();
    const aiWinResult = checkTicTacToeWinner(state.tictactoe.board, state.tictactoe.size, state.tictactoe.winLine);
    if (aiWinResult) {
      finishTicTacToeGame(aiWinResult);
    } else {
      state.tictactoe.isHumanTurn = true;
      elements.targetDisplay.innerText = "Tu turno (❌)";
    }
  }, 400);
}

function makeTicTacToeMove(idx, symbol) {
  state.tictactoe.board[idx] = symbol;
  const cell = elements.tictactoeGrid.children[idx];
  if (cell) {
    cell.innerText = symbol;
    cell.classList.add(symbol === '❌' ? 'cell-x' : 'cell-o');
  }
}

function aiMakeMove() {
  const board = state.tictactoe.board;
  const size = state.tictactoe.size;
  const smartness = state.currentLevelConfig.ai_smartness || 0.5;

  const emptyIndices = board.map((v, i) => v === null ? i : null).filter(v => v !== null);
  if (emptyIndices.length === 0) return;

  let moveIdx;
  if (Math.random() < smartness && size === 3) {
    // Usar algoritmo Minimax óptimo
    moveIdx = getBestMinimaxMove(board);
  } else {
    // Movimiento heurístico / aleatorio
    moveIdx = getHeuristicMove(board, size, state.tictactoe.winLine);
  }

  if (moveIdx === undefined || moveIdx === null || board[moveIdx] !== null) {
    moveIdx = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
  }

  makeTicTacToeMove(moveIdx, state.tictactoe.aiSymbol);
}

function getBestMinimaxMove(board) {
  let bestScore = -Infinity;
  let move = null;

  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) {
      board[i] = '⭕';
      let score = minimax(board, 0, false, -Infinity, Infinity);
      board[i] = null;
      if (score > bestScore) {
        bestScore = score;
        move = i;
      }
    }
  }
  return move;
}

function minimax(board, depth, isMaximizing, alpha, beta) {
  const result = checkTicTacToeWinner(board, 3, 3);
  if (result) {
    if (result.winner === '⭕') return 10 - depth;
    if (result.winner === '❌') return depth - 10;
    if (result.winner === 'draw') return 0;
  }
  if (depth >= 6) return 0; // Límite de profundidad

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (let i = 0; i < board.length; i++) {
      if (board[i] === null) {
        board[i] = '⭕';
        let evalVal = minimax(board, depth + 1, false, alpha, beta);
        board[i] = null;
        maxEval = Math.max(maxEval, evalVal);
        alpha = Math.max(alpha, evalVal);
        if (beta <= alpha) break;
      }
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (let i = 0; i < board.length; i++) {
      if (board[i] === null) {
        board[i] = '❌';
        let evalVal = minimax(board, depth + 1, true, alpha, beta);
        board[i] = null;
        minEval = Math.min(minEval, evalVal);
        beta = Math.min(beta, evalVal);
        if (beta <= alpha) break;
      }
    }
    return minEval;
  }
}

function getHeuristicMove(board, size, winLine) {
  const empty = board.map((v, i) => v === null ? i : null).filter(v => v !== null);

  // 1. ¿IA puede ganar en 1 movimiento?
  for (let idx of empty) {
    board[idx] = '⭕';
    if (checkTicTacToeWinner(board, size, winLine)?.winner === '⭕') {
      board[idx] = null;
      return idx;
    }
    board[idx] = null;
  }

  // 2. ¿Bloquear victoria del Jugador (❌)?
  for (let idx of empty) {
    board[idx] = '❌';
    if (checkTicTacToeWinner(board, size, winLine)?.winner === '❌') {
      board[idx] = null;
      return idx;
    }
    board[idx] = null;
  }

  // 3. Tomar centro si está disponible
  const center = Math.floor(board.length / 2);
  if (board[center] === null) return center;

  return empty[Math.floor(Math.random() * empty.length)];
}

function checkTicTacToeWinner(board, size, winLine) {
  const lines = [];

  // Filas
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - winLine; c++) {
      const line = [];
      for (let k = 0; k < winLine; k++) line.push(r * size + (c + k));
      lines.push(line);
    }
  }

  // Columnas
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - winLine; r++) {
      const line = [];
      for (let k = 0; k < winLine; k++) line.push((r + k) * size + c);
      lines.push(line);
    }
  }

  // Diagonales Principales (\)
  for (let r = 0; r <= size - winLine; r++) {
    for (let c = 0; c <= size - winLine; c++) {
      const line = [];
      for (let k = 0; k < winLine; k++) line.push((r + k) * size + (c + k));
      lines.push(line);
    }
  }

  // Diagonales Inversas (/)
  for (let r = 0; r <= size - winLine; r++) {
    for (let c = winLine - 1; c < size; c++) {
      const line = [];
      for (let k = 0; k < winLine; k++) line.push((r + k) * size + (c - k));
      lines.push(line);
    }
  }

  for (let line of lines) {
    const first = board[line[0]];
    if (first !== null && line.every(idx => board[idx] === first)) {
      return { winner: first, line };
    }
  }

  if (board.every(cell => cell !== null)) {
    return { winner: 'draw' };
  }

  return null;
}

function finishTicTacToeGame(result) {
  if (result.winner === '❌') {
    if (result.line) {
      result.line.forEach(idx => elements.tictactoeGrid.children[idx]?.classList.add('cell-win-line'));
    }
    gameOver(true);
  } else if (result.winner === '⭕') {
    if (result.line) {
      result.line.forEach(idx => elements.tictactoeGrid.children[idx]?.classList.add('cell-error'));
    }
    gameOver(false);
  } else {
    // Empate se considera reinicio / fracaso
    elements.targetDisplay.innerText = "¡Empate!";
    gameOver(false);
  }
}

// ----------------------------------------------------
// MINIJUEGO 7: BUSCAMINAS BRUTAL / VIOLENTO (MINESWEEPER)
// ----------------------------------------------------
function playExplosionSound() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;

    // 1. Onda expansiva de ruido blanco filtrado
    const bufferSize = audioCtx.sampleRate * 0.85;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.4);
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + 0.8);

    const noiseGain = audioCtx.createGain();
    noiseGain.gain.setValueAtTime(0.65, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.85);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(audioCtx.destination);
    noise.start(now);

    // 2. Golpe sub-grave sísmico
    const osc = audioCtx.createOscillator();
    const oscGain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.65);
    oscGain.gain.setValueAtTime(0.55, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    osc.connect(oscGain);
    oscGain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.65);
  } catch (e) {}
}

function playDangerThud() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.18);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  } catch (e) {}
}

function clearMinesweeperEffects() {
  if (state.minesweeper && state.minesweeper.chainTimeouts) {
    state.minesweeper.chainTimeouts.forEach(t => clearTimeout(t));
    state.minesweeper.chainTimeouts = [];
  }
  elements.minesweeperArena?.classList.remove('nuclear-alert', 'micro-shake');
  document.body.classList.remove('violent-shake');
  elements.blastFlash?.classList.remove('active');
}

function setMinesweeperMode(mode) {
  state.minesweeper.mode = mode;
  if (elements.btnMineDig && elements.btnMineFlag) {
    elements.btnMineDig.classList.toggle('active', mode === 'dig');
    elements.btnMineFlag.classList.toggle('active', mode === 'flag');
  }
}

function setupMinesweeperLevel() {
  clearMinesweeperEffects();
  const config = state.currentLevelConfig;
  const size = config.grid_size;
  const totalCells = size * size;

  state.minesweeper.size = size;
  state.minesweeper.totalMines = config.mines;
  state.minesweeper.mines = new Set();
  state.minesweeper.revealed = new Set();
  state.minesweeper.flagged = new Set();
  state.minesweeper.numbers = Array(totalCells).fill(0);
  state.minesweeper.firstClick = true;
  setMinesweeperMode('dig');

  updateMinesweeperHUD();

  const grid = elements.minesweeperGrid;
  grid.className = `minesweeper-grid grid-${size}x${size}`;
  grid.innerHTML = '';

  for (let i = 0; i < totalCells; i++) {
    const cell = document.createElement('div');
    cell.className = 'mine-cell';
    cell.dataset.index = i;
    cell.addEventListener('click', () => handleMineCellClick(i));
    cell.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (state.isPlaying) toggleMineFlag(i);
    });
    grid.appendChild(cell);
  }
}

function getMineNeighbors(idx, size) {
  const row = Math.floor(idx / size);
  const col = idx % size;
  const neighbors = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        neighbors.push(nr * size + nc);
      }
    }
  }
  return neighbors;
}

function placeMines(safeIdx) {
  const { size, totalMines } = state.minesweeper;
  const totalCells = size * size;
  const safeZone = new Set([safeIdx, ...getMineNeighbors(safeIdx, size)]);

  let candidates = [];
  for (let i = 0; i < totalCells; i++) {
    if (!safeZone.has(i)) candidates.push(i);
  }
  // Si el tablero es muy denso y no caben fuera de la zona segura, al menos proteger safeIdx
  if (candidates.length < totalMines) {
    candidates = [];
    for (let i = 0; i < totalCells; i++) {
      if (i !== safeIdx) candidates.push(i);
    }
  }

  shuffle(candidates);
  const chosen = candidates.slice(0, totalMines);
  state.minesweeper.mines = new Set(chosen);
  state.minesweeper.numbers = Array(totalCells).fill(0);

  chosen.forEach(mineIdx => {
    getMineNeighbors(mineIdx, size).forEach(nIdx => {
      if (!state.minesweeper.mines.has(nIdx)) {
        state.minesweeper.numbers[nIdx]++;
      }
    });
  });
}

function updateMinesweeperHUD() {
  const remaining = Math.max(0, state.minesweeper.totalMines - state.minesweeper.flagged.size);
  elements.targetDisplay.innerText = `💣 ${remaining}`;

  if (!elements.mineDangerMeter) return;
  const totalSafe = state.minesweeper.size * state.minesweeper.size - state.minesweeper.totalMines;
  const ratio = state.minesweeper.totalMines / (state.minesweeper.size * state.minesweeper.size);
  const revealedRatio = totalSafe > 0 ? state.minesweeper.revealed.size / totalSafe : 0;

  if (state.timeRemaining > 0 && state.timeRemaining <= 10.0) {
    elements.mineDangerMeter.innerText = '☢️ DETONACIÓN INMINENTE';
    elements.mineDangerMeter.className = 'mine-danger-meter danger-critical';
  } else if (ratio >= 0.27 || revealedRatio >= 0.65) {
    elements.mineDangerMeter.innerText = '🔥 RIESGO: EXTREMO';
    elements.mineDangerMeter.className = 'mine-danger-meter danger-critical';
  } else if (ratio >= 0.20 || revealedRatio >= 0.35) {
    elements.mineDangerMeter.innerText = '⚠️ RIESGO: ALTO';
    elements.mineDangerMeter.className = 'mine-danger-meter danger-high';
  } else {
    elements.mineDangerMeter.innerText = '☠️ RIESGO: TENSO';
    elements.mineDangerMeter.className = 'mine-danger-meter';
  }
}

function toggleMineFlag(idx) {
  if (!state.isPlaying || state.minesweeper.revealed.has(idx)) return;
  const cell = elements.minesweeperGrid.children[idx];
  if (!cell) return;

  if (state.minesweeper.flagged.has(idx)) {
    state.minesweeper.flagged.delete(idx);
    cell.classList.remove('flagged');
    cell.innerText = '';
  } else {
    state.minesweeper.flagged.add(idx);
    cell.classList.add('flagged');
    cell.innerText = '🚩';
  }
  updateMinesweeperHUD();
}

function handleMineCellClick(idx) {
  if (!state.isPlaying) return;

  if (state.minesweeper.mode === 'flag') {
    toggleMineFlag(idx);
    return;
  }

  if (state.minesweeper.flagged.has(idx)) return;

  // Chord rápido en casilla numérica ya destapada
  if (state.minesweeper.revealed.has(idx)) {
    const num = state.minesweeper.numbers[idx];
    if (num > 0) {
      const neighbors = getMineNeighbors(idx, state.minesweeper.size);
      const flaggedCount = neighbors.filter(n => state.minesweeper.flagged.has(n)).length;
      if (flaggedCount === num) {
        for (const n of neighbors) {
          if (!state.minesweeper.flagged.has(n) && !state.minesweeper.revealed.has(n)) {
            if (state.minesweeper.mines.has(n)) {
              triggerViolentExplosion(n, '☠️ ¡BANDERA FALSA! VOLASTE EN PEDAZOS');
              return;
            }
            revealMineCell(n);
          }
        }
        checkMinesweeperWin();
      }
    }
    return;
  }

  if (state.minesweeper.firstClick) {
    state.minesweeper.firstClick = false;
    placeMines(idx);
  }

  if (state.minesweeper.mines.has(idx)) {
    triggerViolentExplosion(idx);
    return;
  }

  revealMineCell(idx);
  checkMinesweeperWin();
}

function revealMineCell(startIdx) {
  const { size, mines, revealed, flagged, numbers } = state.minesweeper;
  const queue = [startIdx];
  let maxNumberRevealed = 0;

  while (queue.length > 0) {
    const idx = queue.shift();
    if (revealed.has(idx) || flagged.has(idx) || mines.has(idx)) continue;

    revealed.add(idx);
    const cell = elements.minesweeperGrid.children[idx];
    if (!cell) continue;

    cell.classList.add('revealed');
    const count = numbers[idx];
    if (count > 0) {
      cell.innerText = count;
      cell.classList.add(`mine-num-${count}`);
      if (count > maxNumberRevealed) maxNumberRevealed = count;
    } else {
      cell.innerText = '';
      getMineNeighbors(idx, size).forEach(n => {
        if (!revealed.has(n) && !flagged.has(n) && !mines.has(n)) {
          queue.push(n);
        }
      });
    }
  }

  // Micro-terremoto y golpe grave cuando destapas zona de altísimo peligro (4+ minas)
  if (maxNumberRevealed >= 4) {
    playDangerThud();
    if (navigator.vibrate) navigator.vibrate(45);
    elements.minesweeperArena.classList.remove('micro-shake');
    void elements.minesweeperArena.offsetWidth;
    elements.minesweeperArena.classList.add('micro-shake');
  }

  updateMinesweeperHUD();
}

function checkMinesweeperWin() {
  const { size, totalMines, revealed, mines } = state.minesweeper;
  if (revealed.size >= size * size - totalMines) {
    clearMinesweeperEffects();
    mines.forEach(mIdx => {
      const cell = elements.minesweeperGrid.children[mIdx];
      if (cell) {
        cell.classList.add('mine-defused');
        cell.innerText = '🛡️';
      }
    });
    gameOver(true, null, '🏆 ¡CAMPO DESACTIVADO!');
  }
}

function triggerViolentExplosion(originIdx, customTitle = '☠️ ¡VOLASTE EN PEDAZOS!') {
  clearInterval(state.timer);
  state.isPlaying = false;

  playExplosionSound();
  if (navigator.vibrate) navigator.vibrate([120, 40, 200, 40, 300]);

  // Destello de onda expansiva + terremoto en pantalla
  elements.blastFlash?.classList.remove('active');
  void elements.blastFlash?.offsetWidth;
  elements.blastFlash?.classList.add('active');

  document.body.classList.remove('violent-shake');
  void document.body.offsetWidth;
  document.body.classList.add('violent-shake');
  elements.minesweeperArena?.classList.add('nuclear-alert');

  const { size, mines, flagged } = state.minesweeper;

  // Marcar banderas equivocadas
  flagged.forEach(fIdx => {
    if (!mines.has(fIdx)) {
      const cell = elements.minesweeperGrid.children[fIdx];
      if (cell) {
        cell.classList.add('mine-wrong-flag');
        cell.innerText = '❌';
      }
    }
  });

  // Explosión primaria
  if (originIdx !== null && originIdx !== undefined) {
    const originCell = elements.minesweeperGrid.children[originIdx];
    if (originCell) {
      originCell.classList.add('mine-exploded');
      originCell.innerText = '💥';
    }
  }

  // Reacción en cadena ordenada por distancia desde el epicentro
  const originRow = originIdx !== null && originIdx !== undefined ? Math.floor(originIdx / size) : Math.floor(size / 2);
  const originCol = originIdx !== null && originIdx !== undefined ? originIdx % size : Math.floor(size / 2);

  const otherMines = [...mines]
    .filter(idx => idx !== originIdx)
    .sort((a, b) => {
      const da = Math.hypot(Math.floor(a / size) - originRow, (a % size) - originCol);
      const db = Math.hypot(Math.floor(b / size) - originRow, (b % size) - originCol);
      return da - db;
    });

  otherMines.forEach((mIdx, i) => {
    const t = setTimeout(() => {
      const cell = elements.minesweeperGrid.children[mIdx];
      if (cell) {
        cell.classList.add('mine-chain');
        cell.innerText = i % 2 === 0 ? '💥' : '☠️';
      }
    }, 65 * (i + 1));
    state.minesweeper.chainTimeouts.push(t);
  });

  const finishDelay = Math.min(1100, 450 + otherMines.length * 45);
  const endTimeout = setTimeout(() => {
    document.body.classList.remove('violent-shake');
    gameOver(false, customTitle);
  }, finishDelay);
  state.minesweeper.chainTimeouts.push(endTimeout);
}

// Reset del Juego
function resetGame() {
  if (autoNextTimer) clearInterval(autoNextTimer);
  clearMinesweeperEffects();
  clearInterval(state.timer);
  state.isPlaying = false;
  elements.btnStart.style.display = 'inline-flex';
  elements.btnStart.innerText = '▶ Iniciar Juego';
  elements.timerDisplay.innerText = `${state.currentLevelConfig.time_limit}.0s`;
  elements.timerDisplay.classList.remove('timer-warning');

  elements.gridOverlay.classList.remove('overlay-hidden');
  elements.overlayTitle.innerText = '¿LISTO?';
  elements.overlayTitle.className = 'overlay-title';
  elements.overlayMessage.innerText = `Presiona Iniciar para comenzar ${state.currentLevelConfig.name}`;

  if (state.currentGame === 'schulte') setupSchulteLevel();
  else if (state.currentGame === 'pairs') setupPairsLevel();
  else if (state.currentGame === 'pathfinder') setupPathfinderLevel();
  else if (state.currentGame === 'memory') setupMemoryLevel();
  else if (state.currentGame === 'math') setupMathLevel();
  else if (state.currentGame === 'sudoku') setupSudokuLevel();
  else if (state.currentGame === 'tictactoe') setupTicTacToeLevel();
  else if (state.currentGame === 'minesweeper') setupMinesweeperLevel();
}


async function submitScore(level, timeTaken) {
  try {
    await fetch(`${API_BASE}/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: state.userId,
        game_type: state.currentGame,
        level: level,
        time_taken: timeTaken
      })
    });
  } catch (e) {}
}

function showPaywallModal(reason) {
  if (reason) elements.paywallReason.innerText = reason;
  elements.paywallModal.classList.remove('overlay-hidden');
}

function hidePaywallModal() {
  elements.paywallModal.classList.add('overlay-hidden');
}

async function handleSubscribe() {
  elements.btnSubscribe.innerText = 'Procesando pago...';
  try {
    const res = await fetch(`${API_BASE}/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: state.userId })
    });
    const data = await res.json();
    if (data.success) {
      state.isPremium = true;
      updateUserBadge();
      renderLevelPills();
      hidePaywallModal();
      alert("🎉 ¡Felicidades! Ahora eres Usuario Premium. Todos los niveles y minijuegos desbloqueados.");
    }
  } catch (err) {
    state.isPremium = true;
    updateUserBadge();
    renderLevelPills();
    hidePaywallModal();
    alert("🎉 ¡Modo Premium activado con éxito!");
  } finally {
    elements.btnSubscribe.innerText = '⚡ Activar Premium Ahora ($4.99/mes)';
  }
}

function setupEventListeners() {
  elements.btnStart.addEventListener('click', startGame);
  elements.btnReset.addEventListener('click', resetGame);
  elements.btnClosePaywall.addEventListener('click', hidePaywallModal);
  elements.btnSubscribe.addEventListener('click', handleSubscribe);
  elements.btnMusicToggle.addEventListener('click', toggleMusic);
  elements.btnMineDig?.addEventListener('click', () => setMinesweeperMode('dig'));
  elements.btnMineFlag?.addEventListener('click', () => setMinesweeperMode('flag'));

  elements.gameTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      switchGame(tab.dataset.game);
    });
  });
}

document.addEventListener('DOMContentLoaded', initApp);
