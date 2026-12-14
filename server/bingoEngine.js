import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const HISTORY_DIR = path.join(__dirname, 'data');
const HISTORY_FILE = path.join(HISTORY_DIR, 'card_history.json');

export const COLUMNS = ['B', 'I', 'N', 'G', 'O'];

export const COLUMN_RANGES = [
  { letter: 'B', min: 1, max: 15 },
  { letter: 'I', min: 16, max: 30 },
  { letter: 'N', min: 31, max: 45 },
  { letter: 'G', min: 46, max: 60 },
  { letter: 'O', min: 61, max: 75 }
];

export const MIN_CARDS_PER_PLAYER = 1;
export const MAX_CARDS_PER_PLAYER = 10;

export const PATTERNS = {
  line: {
    id: 'line',
    name: 'Una Línea',
    description: 'Horizontal, vertical o diagonal',
    isSuperBingo: false
  },
  two_lines: {
    id: 'two_lines',
    name: 'Dos Líneas',
    description: 'Cualquier combinación de 2 líneas',
    isSuperBingo: false
  },
  four_corners: {
    id: 'four_corners',
    name: '4 Esquinas',
    description: 'Las cuatro esquinas del cartón',
    isSuperBingo: false
  },
  letter_x: {
    id: 'letter_x',
    name: 'Letra X',
    description: 'Ambas diagonales completas',
    isSuperBingo: false
  },
  full_house: {
    id: 'full_house',
    name: 'Cartón Lleno',
    description: 'Todas las casillas del cartón',
    isSuperBingo: false
  },
  super_bingo: {
    id: 'super_bingo',
    name: 'SUPER BINGO (Premio Mayor)',
    description: 'Cartón lleno completo — Premio Mayor (1 solo ganador)',
    isSuperBingo: true
  }
};

// Persistent cross-date card signatures so no future date ever repeats a card from a prior date
const historicalSignatures = new Set();

function loadHistoricalSignatures() {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
      if (Array.isArray(parsed?.signatures)) {
        for (const sig of parsed.signatures) {
          historicalSignatures.add(sig);
        }
      }
    }
  } catch {
    // Start fresh if history file is unreadable
  }
}

let saveTimer = null;
function scheduleSaveHistory() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(HISTORY_DIR)) {
        fs.mkdirSync(HISTORY_DIR, { recursive: true });
      }
      // Keep up to the most recent 25,000 unique card signatures (~1.8 MB max)
      const list = Array.from(historicalSignatures);
      const trimmed = list.length > 25000 ? list.slice(list.length - 25000) : list;
      fs.writeFileSync(
        HISTORY_FILE,
        JSON.stringify({ updatedAt: new Date().toISOString(), signatures: trimmed }),
        'utf8'
      );
    } catch {
      // Ignore disk write errors gracefully
    }
  }, 300);
}

loadHistoricalSignatures();

// Cryptographically secure Fisher-Yates shuffle
export function cryptoShuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getBallInfo(number) {
  const colIndex = Math.min(4, Math.floor((number - 1) / 15));
  const letter = COLUMNS[colIndex];
  return {
    number,
    letter,
    label: `${letter}-${number}`
  };
}

export function createShuffledDeck() {
  const deck = Array.from({ length: 75 }, (_, i) => i + 1);
  return cryptoShuffle(deck);
}

function pickUniqueNumbersCrypto(min, max, count) {
  const pool = [];
  for (let n = min; n <= max; n++) pool.push(n);
  return cryptoShuffle(pool).slice(0, count);
}

export function formatCardSerial(serial) {
  return String(serial).padStart(4, '0');
}

export function generateUniqueCard(existingSignatures, cardIndex, idPrefix, meta = {}) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const columns = COLUMN_RANGES.map(({ min, max }) => pickUniqueNumbersCrypto(min, max, 5));
    // Transpose to 5x5 rows[r][c], center [2][2] = 0 (FREE - Rosa Blanca)
    const grid = Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => (r === 2 && c === 2 ? 0 : columns[c][r]))
    );
    const orderedSignature = grid.flat().join(',');
    // Also check unordered set of numbers so two cards don't even have the exact same 24 numbers in a different order
    const unorderedSignature = grid
      .flat()
      .filter((n) => n !== 0)
      .sort((a, b) => a - b)
      .join(',');

    if (
      !existingSignatures.has(orderedSignature) &&
      !existingSignatures.has(`S:${unorderedSignature}`) &&
      !historicalSignatures.has(orderedSignature)
    ) {
      existingSignatures.add(orderedSignature);
      existingSignatures.add(`S:${unorderedSignature}`);
      historicalSignatures.add(orderedSignature);
      scheduleSaveHistory();

      const serial = meta.serial ?? cardIndex;
      return {
        id: `${idPrefix}-C${cardIndex}-${serial}`,
        number: cardIndex,
        serial,
        serialFormatted: formatCardSerial(serial),
        gameDate: meta.gameDate || new Date().toISOString().slice(0, 10),
        roomCode: meta.roomCode || '',
        playerName: meta.playerName || '',
        grid
      };
    }
  }
  throw new Error('No fue posible generar un cartón único.');
}

function getAllLines() {
  const lines = [];
  for (let r = 0; r < 5; r++) {
    lines.push([0, 1, 2, 3, 4].map((c) => [r, c]));
  }
  for (let c = 0; c < 5; c++) {
    lines.push([0, 1, 2, 3, 4].map((r) => [r, c]));
  }
  lines.push([0, 1, 2, 3, 4].map((i) => [i, i]));
  lines.push([0, 1, 2, 3, 4].map((i) => [i, 4 - i]));
  return lines;
}

const ALL_LINES = getAllLines();

function isCellMatched(grid, r, c, drawnSet) {
  const val = grid[r][c];
  return val === 0 || drawnSet.has(val);
}

export function validateCardWin(card, drawnSet, patternId) {
  const { grid } = card;

  if (patternId === 'four_corners') {
    const corners = [
      [0, 0],
      [0, 4],
      [4, 0],
      [4, 4]
    ];
    const ok = corners.every(([r, c]) => isCellMatched(grid, r, c, drawnSet));
    return { isWin: ok, winningCells: ok ? corners : [] };
  }

  if (patternId === 'letter_x') {
    const cells = [];
    for (let i = 0; i < 5; i++) {
      cells.push([i, i]);
      if (i !== 2) cells.push([i, 4 - i]);
    }
    const ok = cells.every(([r, c]) => isCellMatched(grid, r, c, drawnSet));
    return { isWin: ok, winningCells: ok ? cells : [] };
  }

  if (patternId === 'full_house' || patternId === 'super_bingo') {
    const cells = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        cells.push([r, c]);
      }
    }
    const ok = cells.every(([r, c]) => isCellMatched(grid, r, c, drawnSet));
    return { isWin: ok, winningCells: ok ? cells : [] };
  }

  const completedLines = ALL_LINES.filter((line) =>
    line.every(([r, c]) => isCellMatched(grid, r, c, drawnSet))
  );

  if (patternId === 'two_lines') {
    if (completedLines.length >= 2) {
      const seen = new Set();
      const winningCells = [];
      for (const line of completedLines.slice(0, 2)) {
        for (const [r, c] of line) {
          const key = `${r},${c}`;
          if (!seen.has(key)) {
            seen.add(key);
            winningCells.push([r, c]);
          }
        }
      }
      return { isWin: true, winningCells };
    }
    return { isWin: false, winningCells: [] };
  }

  if (completedLines.length >= 1) {
    return { isWin: true, winningCells: completedLines[0] };
  }
  return { isWin: false, winningCells: [] };
}
