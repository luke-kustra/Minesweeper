/**
 * Minesweeper — client-side game
 * Saves state to localStorage so the game can be resumed after closing the tab.
 */

// ── Constants ──────────────────────────────────────────────────────────────

const STORAGE_KEY = "minesweeper_state";

const DIFFICULTIES = {
  easy:   { rows: 9,  cols: 9,  mines: 10 },
  medium: { rows: 16, cols: 16, mines: 40 },
  hard:   { rows: 16, cols: 30, mines: 99 },
};

// Cell states
const S = {
  HIDDEN:     "hidden",
  FLAGGED:    "flagged",
  QUESTION:   "question",
  REVEALED:   "revealed",
  MINE:       "mine",
  MINE_HIT:   "mine-hit",
  WRONG_FLAG: "wrong-flag",
};

// Game phases
const PHASE = {
  IDLE:    "idle",    // board created, no click yet
  PLAYING: "playing",
  WON:     "won",
  LOST:    "lost",
};

// ── State ──────────────────────────────────────────────────────────────────

let state = null; // the single source of truth

// ── DOM refs ───────────────────────────────────────────────────────────────

const boardEl      = document.getElementById("board");
const minesCountEl = document.getElementById("mines-count");
const timerEl      = document.getElementById("timer");
const resetBtn     = document.getElementById("reset-btn");
const newGameBtn   = document.getElementById("new-game");
const diffSelect   = document.getElementById("difficulty");
const messageEl    = document.getElementById("message-text");

// ── Timer ──────────────────────────────────────────────────────────────────

let timerInterval = null;

function startTimer() {
  if (timerInterval) return;
  timerInterval = setInterval(() => {
    if (state.phase !== PHASE.PLAYING) {
      clearInterval(timerInterval);
      timerInterval = null;
      return;
    }
    state.elapsed = Math.min(state.elapsed + 1, 999);
    renderTimer();
    saveState();
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

function renderTimer() {
  timerEl.textContent = String(state.elapsed).padStart(3, "0");
}

// ── Game initialisation ────────────────────────────────────────────────────

/**
 * Build a fresh game state for the chosen difficulty.
 * Mines are NOT placed yet (they're placed on first click to guarantee
 * the first cell is always safe).
 */
function createState(difficulty) {
  const { rows, cols, mines } = DIFFICULTIES[difficulty];
  const cells = Array.from({ length: rows * cols }, () => ({
    state:    S.HIDDEN,
    isMine:   false,
    adjCount: 0,
  }));
  return {
    difficulty,
    rows,
    cols,
    mines,
    cells,
    phase:        PHASE.IDLE,
    flagsPlaced:  0,
    elapsed:      0,
    revealedCount: 0,
  };
}

function placeMines(safeIndex) {
  const { rows, cols, mines, cells } = state;
  const total = rows * cols;

  // Build a pool of candidate indices, excluding the safe cell and its neighbours
  const safeSet = new Set(neighbours(safeIndex).concat(safeIndex));
  const pool = [];
  for (let i = 0; i < total; i++) {
    if (!safeSet.has(i)) pool.push(i);
  }

  // Fisher-Yates shuffle, take first `mines` entries
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  for (let m = 0; m < mines; m++) {
    cells[pool[m]].isMine = true;
  }

  // Compute adjacency counts
  for (let i = 0; i < total; i++) {
    if (cells[i].isMine) continue;
    cells[i].adjCount = neighbours(i).filter(n => cells[n].isMine).length;
  }
}

// ── Neighbour utility ──────────────────────────────────────────────────────

function neighbours(index) {
  const { rows, cols } = state;
  const row = Math.floor(index / cols);
  const col = index % cols;
  const result = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < rows && c >= 0 && c < cols) {
        result.push(r * cols + c);
      }
    }
  }
  return result;
}

// ── Reveal logic ───────────────────────────────────────────────────────────

function revealCell(index) {
  const cell = state.cells[index];

  // First click: place mines, start timer
  if (state.phase === PHASE.IDLE) {
    placeMines(index);
    state.phase = PHASE.PLAYING;
    startTimer();
  }

  if (state.phase !== PHASE.PLAYING) return;
  if (cell.state !== S.HIDDEN) return;

  if (cell.isMine) {
    cell.state = S.MINE_HIT;
    endGame(false);
    return;
  }

  // BFS flood-fill for empty cells
  const queue = [index];
  const visited = new Set();
  while (queue.length > 0) {
    const idx = queue.shift();
    if (visited.has(idx)) continue;
    visited.add(idx);
    const c = state.cells[idx];
    if (c.state !== S.HIDDEN) continue;
    c.state = S.REVEALED;
    state.revealedCount++;
    if (c.adjCount === 0) {
      neighbours(idx).forEach(n => {
        if (!visited.has(n) && state.cells[n].state === S.HIDDEN) {
          queue.push(n);
        }
      });
    }
  }

  checkWin();
}

function chordReveal(index) {
  // Chord: if revealed cell's adjCount equals number of flagged neighbours, reveal remaining hidden neighbours
  if (state.phase !== PHASE.PLAYING) return;
  const cell = state.cells[index];
  if (cell.state !== S.REVEALED || cell.adjCount === 0) return;

  const ns = neighbours(index);
  const flagged = ns.filter(n => state.cells[n].state === S.FLAGGED).length;
  if (flagged !== cell.adjCount) return;

  ns.forEach(n => {
    if (state.cells[n].state === S.HIDDEN) revealCell(n);
  });
}

function toggleFlag(index) {
  if (state.phase !== PHASE.PLAYING && state.phase !== PHASE.IDLE) return;
  const cell = state.cells[index];
  if (cell.state === S.HIDDEN) {
    cell.state = S.FLAGGED;
    state.flagsPlaced++;
  } else if (cell.state === S.FLAGGED) {
    cell.state = S.QUESTION;
    state.flagsPlaced--;
  } else if (cell.state === S.QUESTION) {
    cell.state = S.HIDDEN;
  }
  renderMinesCount();
  renderCell(index);
  saveState();
}

// ── Win / Lose ─────────────────────────────────────────────────────────────

function checkWin() {
  const { rows, cols, mines, revealedCount } = state;
  const safeCells = rows * cols - mines;
  if (revealedCount === safeCells) {
    endGame(true);
  }
}

function endGame(won) {
  state.phase = won ? PHASE.WON : PHASE.LOST;
  stopTimer();

  if (won) {
    // Auto-flag remaining mines
    state.cells.forEach(cell => {
      if (cell.isMine && cell.state !== S.FLAGGED) {
        cell.state = S.FLAGGED;
        state.flagsPlaced++;
      }
    });
    resetBtn.textContent = "😎";
    messageEl.textContent = `You win! Time: ${state.elapsed}s`;
  } else {
    // Reveal all mines; mark wrong flags
    state.cells.forEach(cell => {
      if (cell.isMine && cell.state === S.HIDDEN) cell.state = S.MINE;
      if (!cell.isMine && cell.state === S.FLAGGED) cell.state = S.WRONG_FLAG;
    });
    resetBtn.textContent = "😵";
    messageEl.textContent = "Game over! You hit a mine.";
  }

  renderBoard();
  renderMinesCount();
  saveState();
}

// ── Rendering ──────────────────────────────────────────────────────────────

function renderBoard() {
  boardEl.innerHTML = "";
  boardEl.style.gridTemplateColumns = `repeat(${state.cols}, var(--cell-size))`;

  state.cells.forEach((cell, index) => {
    const el = document.createElement("button");
    el.type = "button";
    el.classList.add("cell");
    applyCellAttributes(el, cell, index);
    boardEl.appendChild(el);
  });
}

function applyCellAttributes(el, cell, index) {
  el.dataset.index = index;
  el.dataset.state = cell.state;

  if (cell.state === S.REVEALED) {
    el.dataset.count = cell.adjCount;
    el.textContent = cell.adjCount > 0 ? cell.adjCount : "";
    el.setAttribute("aria-label", `revealed, ${cell.adjCount} adjacent mines`);
  } else {
    delete el.dataset.count;
    el.textContent = "";
    const row = Math.floor(index / state.cols) + 1;
    const col = (index % state.cols) + 1;
    el.setAttribute("aria-label", `cell row ${row} column ${col}, ${cell.state}`);
  }

  const done = state.phase === PHASE.WON || state.phase === PHASE.LOST;
  el.disabled = done && cell.state !== S.MINE_HIT;
}

function renderCell(index) {
  const el = boardEl.children[index];
  if (!el) return;
  applyCellAttributes(el, state.cells[index], index);
}

function renderMinesCount() {
  const remaining = state.mines - state.flagsPlaced;
  minesCountEl.textContent = String(Math.max(-99, remaining)).padStart(3, "0");
}

function renderAll() {
  renderBoard();
  renderMinesCount();
  renderTimer();
  messageEl.textContent = "";

  if (state.phase === PHASE.WON) {
    resetBtn.textContent = "😎";
    messageEl.textContent = `You win! Time: ${state.elapsed}s`;
  } else if (state.phase === PHASE.LOST) {
    resetBtn.textContent = "😵";
    messageEl.textContent = "Game over! You hit a mine.";
  } else {
    resetBtn.textContent = "🙂";
  }

  // Resume timer if mid-game
  if (state.phase === PHASE.PLAYING) startTimer();
}

// ── Event wiring ───────────────────────────────────────────────────────────

// Board listeners are attached once at startup (event delegation)
boardEl.addEventListener("click", onCellClick);
boardEl.addEventListener("contextmenu", onCellRightClick);

function onCellClick(event) {
  const el = event.target.closest(".cell");
  if (!el) return;
  const index = Number(el.dataset.index);
  const cell = state.cells[index];

  if (cell.state === S.REVEALED) {
    chordReveal(index);
  } else {
    revealCell(index);
  }

  renderBoard();
  renderMinesCount();
  saveState();
}

function onCellRightClick(event) {
  event.preventDefault();
  const el = event.target.closest(".cell");
  if (!el) return;
  const index = Number(el.dataset.index);
  toggleFlag(index);
}

resetBtn.addEventListener("click", () => {
  stopTimer();
  state = createState(state.difficulty);
  diffSelect.value = state.difficulty;
  renderAll();
  saveState();
});

newGameBtn.addEventListener("click", () => {
  stopTimer();
  state = createState(diffSelect.value);
  renderAll();
  saveState();
});

diffSelect.addEventListener("change", () => {
  stopTimer();
  state = createState(diffSelect.value);
  renderAll();
  saveState();
});

// ── Persistence ────────────────────────────────────────────────────────────

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    // quota exceeded or private mode — silently ignore
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    // Validate that the shape is roughly correct
    if (!s || !s.cells || !s.phase || !DIFFICULTIES[s.difficulty]) return null;
    return s;
  } catch (e) {
    return null;
  }
}

// ── Boot ───────────────────────────────────────────────────────────────────

function init() {
  const saved = loadState();
  if (saved) {
    state = saved;
    diffSelect.value = state.difficulty;
  } else {
    state = createState(diffSelect.value);
  }
  renderAll();
}

init();
