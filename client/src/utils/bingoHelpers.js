export const COLUMNS = ['B', 'I', 'N', 'G', 'O'];

export const COLUMN_STYLES = {
  B: { bg: 'bg-sky-500', text: 'text-sky-400', badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  I: { bg: 'bg-rose-500', text: 'text-rose-400', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  N: { bg: 'bg-emerald-500', text: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  G: { bg: 'bg-amber-500', text: 'text-amber-400', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  O: { bg: 'bg-violet-500', text: 'text-violet-400', badge: 'bg-violet-500/20 text-violet-300 border-violet-500/40' }
};

export const PATTERNS = [
  { id: 'line', name: 'Una Línea', description: 'Horizontal, vertical o diagonal' },
  { id: 'two_lines', name: 'Dos Líneas', description: 'Cualquier combinación de 2 líneas' },
  { id: 'four_corners', name: '4 Esquinas', description: 'Las cuatro esquinas del cartón' },
  { id: 'letter_x', name: 'Letra X', description: 'Ambas diagonales completas' },
  { id: 'full_house', name: 'Cartón Lleno', description: 'Todas las casillas del cartón' },
  {
    id: 'super_bingo',
    name: '🏆 SUPER BINGO (Premio Mayor)',
    description: 'Cartón lleno completo — Premio Mayor'
  }
];

export function getPatternLabel(patternId) {
  return PATTERNS.find((p) => p.id === patternId)?.name || 'Una Línea';
}

function getAllLines() {
  const lines = [];
  for (let r = 0; r < 5; r++) lines.push([0, 1, 2, 3, 4].map((c) => [r, c]));
  for (let c = 0; c < 5; c++) lines.push([0, 1, 2, 3, 4].map((r) => [r, c]));
  lines.push([0, 1, 2, 3, 4].map((i) => [i, i]));
  lines.push([0, 1, 2, 3, 4].map((i) => [i, 4 - i]));
  return lines;
}

const ALL_LINES = getAllLines();

export function evaluateCardProgress(card, markedSet, patternId) {
  const { grid } = card;
  const isMarked = (r, c) => grid[r][c] === 0 || markedSet.has(grid[r][c]);

  if (patternId === 'four_corners') {
    const corners = [[0, 0], [0, 4], [4, 0], [4, 4]];
    const missing = corners.filter(([r, c]) => !isMarked(r, c)).length;
    return { missing, isReady: missing === 0 };
  }

  if (patternId === 'letter_x') {
    const cells = [];
    for (let i = 0; i < 5; i++) {
      cells.push([i, i]);
      if (i !== 2) cells.push([i, 4 - i]);
    }
    const missing = cells.filter(([r, c]) => !isMarked(r, c)).length;
    return { missing, isReady: missing === 0 };
  }

  if (patternId === 'full_house' || patternId === 'super_bingo') {
    let missing = 0;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (!isMarked(r, c)) missing++;
      }
    }
    return { missing, isReady: missing === 0 };
  }

  const lineMissingCounts = ALL_LINES.map((line) =>
    line.filter(([r, c]) => !isMarked(r, c)).length
  ).sort((a, b) => a - b);

  if (patternId === 'two_lines') {
    const missing = lineMissingCounts[0] + lineMissingCounts[1];
    return { missing, isReady: lineMissingCounts[0] === 0 && lineMissingCounts[1] === 0 };
  }

  return { missing: lineMissingCounts[0], isReady: lineMissingCounts[0] === 0 };
}

export function speakBall(ball, { onStart, onEnd } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !ball) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(`${ball.letter}, ${ball.number}`);
    utterance.lang = 'es-ES';
    utterance.rate = 1.05;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onEnd?.();
    };
    utterance.onstart = () => onStart?.();
    utterance.onend = finish;
    utterance.onerror = finish;
    onStart?.();
    window.speechSynthesis.speak(utterance);
    // Safety fallback in case browser skips onend
    setTimeout(finish, 3200);
  } catch {
    onEnd?.();
  }
}
