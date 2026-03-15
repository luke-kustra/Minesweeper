# Minesweeper

A classic Minesweeper game implemented as a client-side web application using only HTML, CSS, and vanilla JavaScript.

## How to Play

- **Left-click** a cell to reveal it.
- **Right-click** a cell to cycle through: flag 🚩 → question mark ❓ → hidden.
- **Left-click a revealed number** to chord-reveal: if the correct number of flags surround it, all remaining hidden neighbours are automatically revealed.
- Reveal every non-mine cell to win. Click a mine and you lose.

## Difficulty Levels

| Level  | Grid   | Mines |
|--------|--------|-------|
| Easy   | 9×9    | 10    |
| Medium | 16×16  | 40    |
| Hard   | 16×30  | 99    |

## Features

- The first click is always safe — mines are placed after the first reveal.
- Timer counts elapsed seconds (capped at 999).
- Mine counter shows mines remaining (mines minus flags placed).
- Game state is saved to `localStorage` automatically; close the tab and reopen to resume.
- Fully keyboard-accessible (Tab to navigate cells, Enter/Space to reveal, right-click still needed for flags on desktop).

## Technical Notes

- Single HTML page (`index.html`) with external `style.css` and `game.js` (ES module).
- No third-party libraries — only standard browser APIs.
- No inline styles or inline event handlers.
- State persisted via the Web Storage API (`localStorage`).
