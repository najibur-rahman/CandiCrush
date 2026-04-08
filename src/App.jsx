import { useState, useEffect, useCallback, useRef } from "react";

// ============================================================
// STEP 1: CONSTANTS & LEVEL DATA
// ============================================================
const CANDY_TYPES = [
  { id: 1, color: "#e74c3c", name: "red",    emoji: "🔴" },
  { id: 2, color: "#3498db", name: "blue",   emoji: "🔵" },
  { id: 3, color: "#2ecc71", name: "green",  emoji: "🟢" },
  { id: 4, color: "#f39c12", name: "orange", emoji: "🟠" },
  { id: 5, color: "#9b59b6", name: "purple", emoji: "🟣" },
  { id: 6, color: "#e91e8c", name: "pink",   emoji: "🩷" },
];

const SPECIAL = { STRIPED_H: "stripedH", STRIPED_V: "stripedV", WRAPPED: "wrapped", BOMB: "bomb" };

const GRID_SIZE = 9;
const CELL_SIZE = 48;

// Generate 500 levels
function generateLevels() {
  const levels = [];
  for (let i = 1; i <= 500; i++) {
    const tier = i <= 100 ? 0 : i <= 250 ? 1 : i <= 400 ? 2 : 3;
    const baseScore = 3000 + tier * 2000;
    const moves = Math.max(10, 30 - Math.floor(i / 20));
    const goalTypes = ["score", "score", "jelly", "score", "ingredients"];
    const goalType = goalTypes[i % goalTypes.length];
    levels.push({
      id: i,
      moves,
      goal: goalType === "score"
        ? { type: "score", target: baseScore + i * 200 }
        : goalType === "jelly"
        ? { type: "jelly", target: Math.min(5 + Math.floor(i / 10), 36) }
        : { type: "ingredients", target: Math.min(2 + Math.floor(i / 50), 8) },
      availableCandies: i <= 50 ? [1,2,3,4] : i <= 150 ? [1,2,3,4,5] : [1,2,3,4,5,6],
      starThresholds: [baseScore + i * 100, baseScore + i * 200, baseScore + i * 400],
      jellyTiles: goalType === "jelly"
        ? Array.from({ length: Math.min(5 + Math.floor(i / 10), 36) }, () => [
            Math.floor(Math.random() * GRID_SIZE),
            Math.floor(Math.random() * GRID_SIZE),
          ])
        : [],
    });
  }
  return levels;
}

const ALL_LEVELS = generateLevels();

// ============================================================
// STEP 2: BOARD UTILITIES
// ============================================================
function randomCandy(availableCandies) {
  const id = availableCandies[Math.floor(Math.random() * availableCandies.length)];
  return { id, special: null, key: Math.random().toString(36).slice(2) };
}

function createBoard(level) {
  let board;
  do {
    board = Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => randomCandy(level.availableCandies))
    );
  } while (findMatches(board).length > 0);
  return board;
}

function findMatches(board) {
  const matched = new Set();
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE - 2; c++) {
      const id = board[r][c]?.id;
      if (id && id === board[r][c+1]?.id && id === board[r][c+2]?.id) {
        let len = 2;
        while (c + len + 1 < GRID_SIZE && board[r][c + len + 1]?.id === id) len++;
        for (let k = 0; k <= len; k++) matched.add(`${r},${c+k}`);
      }
    }
  }
  for (let c = 0; c < GRID_SIZE; c++) {
    for (let r = 0; r < GRID_SIZE - 2; r++) {
      const id = board[r][c]?.id;
      if (id && id === board[r+1][c]?.id && id === board[r+2][c]?.id) {
        let len = 2;
        while (r + len + 1 < GRID_SIZE && board[r + len + 1][c]?.id === id) len++;
        for (let k = 0; k <= len; k++) matched.add(`${r+k},${c}`);
      }
    }
  }
  return [...matched].map(k => k.split(",").map(Number));
}

function applyMatches(board, matches, availableCandies) {
  const newBoard = board.map(row => row.map(c => ({ ...c })));
  const specialCreations = [];

  // Group matches by position for special candy creation
  const matchSet = new Set(matches.map(([r,c]) => `${r},${c}`));

  // Detect specials before clearing
  matches.forEach(([r, c]) => {
    const candy = newBoard[r][c];
    if (!candy) return;

    // Check horizontal run length
    let hLen = 1, hStart = c;
    while (hStart > 0 && matchSet.has(`${r},${hStart-1}`) && newBoard[r][hStart-1]?.id === candy.id) hStart--;
    let hEnd = c;
    while (hEnd < GRID_SIZE-1 && matchSet.has(`${r},${hEnd+1}`) && newBoard[r][hEnd+1]?.id === candy.id) hEnd++;
    hLen = hEnd - hStart + 1;

    let vLen = 1, vStart = r;
    while (vStart > 0 && matchSet.has(`${vStart-1},${c}`) && newBoard[vStart-1][c]?.id === candy.id) vStart--;
    let vEnd = r;
    while (vEnd < GRID_SIZE-1 && matchSet.has(`${vEnd+1},${c}`) && newBoard[vEnd+1][c]?.id === candy.id) vEnd++;
    vLen = vEnd - vStart + 1;

    if (hLen >= 5 || vLen >= 5) {
      specialCreations.push({ r, c, special: SPECIAL.BOMB, id: candy.id });
    } else if (hLen === 4) {
      specialCreations.push({ r: r, c: Math.floor((hStart+hEnd)/2), special: SPECIAL.STRIPED_H, id: candy.id });
    } else if (vLen === 4) {
      specialCreations.push({ r: Math.floor((vStart+vEnd)/2), c, special: SPECIAL.STRIPED_V, id: candy.id });
    } else if (hLen >= 3 && vLen >= 3) {
      specialCreations.push({ r, c, special: SPECIAL.WRAPPED, id: candy.id });
    }
  });

  // Clear matched cells
  matches.forEach(([r, c]) => { newBoard[r][c] = null; });

  // Place special candies
  specialCreations.forEach(({ r, c, special, id }) => {
    newBoard[r][c] = { id, special, key: Math.random().toString(36).slice(2) };
  });

  // Drop candies down
  for (let c = 0; c < GRID_SIZE; c++) {
    let empty = GRID_SIZE - 1;
    for (let r = GRID_SIZE - 1; r >= 0; r--) {
      if (newBoard[r][c]) {
        newBoard[empty][c] = newBoard[r][c];
        if (empty !== r) newBoard[r][c] = null;
        empty--;
      }
    }
    for (let r = empty; r >= 0; r--) {
      newBoard[r][c] = randomCandy(availableCandies);
    }
  }

  return newBoard;
}

function swapCandies(board, r1, c1, r2, c2) {
  const newBoard = board.map(row => [...row]);
  [newBoard[r1][c1], newBoard[r2][c2]] = [newBoard[r2][c2], newBoard[r1][c1]];
  return newBoard;
}

function isAdjacent(r1, c1, r2, c2) {
  return (Math.abs(r1 - r2) + Math.abs(c1 - c2)) === 1;
}

function hasPossibleMoves(board) {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const neighbors = [[r-1,c],[r+1,c],[r,c-1],[r,c+1]];
      for (const [nr, nc] of neighbors) {
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
        const swapped = swapCandies(board, r, c, nr, nc);
        if (findMatches(swapped).length > 0) return true;
      }
    }
  }
  return false;
}

function activateSpecial(board, r, c, availableCandies) {
  const candy = board[r][c];
  if (!candy?.special) return null;
  const toRemove = new Set();

  if (candy.special === SPECIAL.STRIPED_H) {
    for (let col = 0; col < GRID_SIZE; col++) toRemove.add(`${r},${col}`);
  } else if (candy.special === SPECIAL.STRIPED_V) {
    for (let row = 0; row < GRID_SIZE; row++) toRemove.add(`${row},${c}`);
  } else if (candy.special === SPECIAL.WRAPPED) {
    for (let dr = -2; dr <= 2; dr++)
      for (let dc = -2; dc <= 2; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) toRemove.add(`${nr},${nc}`);
      }
  } else if (candy.special === SPECIAL.BOMB) {
    const targetId = board[r][c].id;
    for (let row = 0; row < GRID_SIZE; row++)
      for (let col = 0; col < GRID_SIZE; col++)
        if (board[row][col]?.id === targetId) toRemove.add(`${row},${col}`);
  }

  return [...toRemove].map(k => k.split(",").map(Number));
}

// ============================================================
// STEP 3: CANDY COMPONENT
// ============================================================
function CandyCell({ candy, isSelected, isMatched, isHint, onClick, onDragStart, onDrop, row, col }) {
  const type = CANDY_TYPES.find(t => t.id === candy?.id);
  if (!candy || !type) return (
    <div
      style={{ width: CELL_SIZE, height: CELL_SIZE, background: "rgba(0,0,0,0.15)", borderRadius: 8 }}
      onDragOver={e => e.preventDefault()}
      onDrop={() => onDrop(row, col)}
    />
  );

  const specialStyles = {
    [SPECIAL.STRIPED_H]: { background: `repeating-linear-gradient(90deg, ${type.color}, ${type.color} 6px, #fff3 6px, #fff3 8px)` },
    [SPECIAL.STRIPED_V]: { background: `repeating-linear-gradient(0deg, ${type.color}, ${type.color} 6px, #fff3 6px, #fff3 8px)` },
    [SPECIAL.WRAPPED]: { background: type.color, boxShadow: `0 0 0 3px #fff, 0 0 0 5px ${type.color}` },
    [SPECIAL.BOMB]: { background: `radial-gradient(circle at 40% 40%, #fff8, ${type.color})` },
  };

  const baseStyle = candy.special ? specialStyles[candy.special] : { background: type.color };

  return (
    <div
      draggable
      onClick={() => onClick(row, col)}
      onDragStart={() => onDragStart(row, col)}
      onDragOver={e => e.preventDefault()}
      onDrop={() => onDrop(row, col)}
      style={{
        width: CELL_SIZE,
        height: CELL_SIZE,
        borderRadius: 10,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 22,
        userSelect: "none",
        transition: "transform 0.1s, box-shadow 0.1s",
        transform: isSelected ? "scale(1.15)" : isHint ? "scale(1.08)" : "scale(1)",
        boxShadow: isSelected
          ? "0 0 0 3px #fff, 0 0 0 5px #f1c40f"
          : isHint
          ? "0 0 0 3px #fff, 0 0 0 5px #2ecc71"
          : isMatched
          ? "0 0 20px #fff"
          : "0 2px 8px rgba(0,0,0,0.3)",
        opacity: isMatched ? 0.3 : 1,
        position: "relative",
        zIndex: isSelected ? 10 : 1,
        ...baseStyle,
      }}
    >
      <span style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.5))", fontSize: 20 }}>
        {candy.special === SPECIAL.BOMB ? "💣"
          : candy.special === SPECIAL.WRAPPED ? "🎁"
          : candy.special === SPECIAL.STRIPED_H ? "➡️"
          : candy.special === SPECIAL.STRIPED_V ? "⬇️"
          : type.emoji}
      </span>
    </div>
  );
}

// ============================================================
// STEP 4: BOARD COMPONENT
// ============================================================
function Board({ board, selected, matchedCells, hintCells, onCellClick, onDragStart, onDrop, jellyTiles }) {
  const jellySet = new Set((jellyTiles || []).map(([r,c]) => `${r},${c}`));
  const matchedSet = new Set((matchedCells || []).map(([r,c]) => `${r},${c}`));
  const hintSet = new Set((hintCells || []).map(([r,c]) => `${r},${c}`));

  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: `repeat(${GRID_SIZE}, ${CELL_SIZE}px)`,
      gap: 4,
      background: "rgba(255,255,255,0.1)",
      padding: 10,
      borderRadius: 16,
      boxShadow: "0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.2)",
    }}>
      {board.map((row, r) =>
        row.map((candy, c) => {
          const key = `${r},${c}`;
          return (
            <div key={key} style={{ position: "relative" }}>
              {jellySet.has(key) && (
                <div style={{
                  position: "absolute", inset: 0, borderRadius: 10,
                  background: "rgba(0,200,255,0.3)", border: "2px solid rgba(0,200,255,0.6)",
                  zIndex: 0, pointerEvents: "none"
                }} />
              )}
              <CandyCell
                candy={candy}
                row={r} col={c}
                isSelected={selected?.[0] === r && selected?.[1] === c}
                isMatched={matchedSet.has(key)}
                isHint={hintSet.has(key)}
                onClick={onCellClick}
                onDragStart={onDragStart}
                onDrop={onDrop}
              />
            </div>
          );
        })
      )}
    </div>
  );
}

// ============================================================
// STEP 5: HUD COMPONENT
// ============================================================
function HUD({ score, moves, goal, stars, lives, level }) {
  const progress = goal.type === "score"
    ? Math.min(score / goal.target, 1)
    : 0;

  return (
    <div style={{
      display: "flex", flexDirection: "column", gap: 8,
      background: "rgba(255,255,255,0.1)", borderRadius: 12, padding: "10px 14px",
      backdropFilter: "blur(4px)", border: "1px solid rgba(255,255,255,0.15)"
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", marginBottom: 2 }}>LEVEL</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#f1c40f" }}>{level}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", marginBottom: 2 }}>SCORE</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#fff" }}>{score.toLocaleString()}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", marginBottom: 2 }}>MOVES</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: moves <= 5 ? "#e74c3c" : "#fff" }}>{moves}</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", marginBottom: 2 }}>LIVES</div>
          <div style={{ fontSize: 18 }}>{"❤️".repeat(lives)}{"🖤".repeat(Math.max(0, 5 - lives))}</div>
        </div>
      </div>
      {/* Stars */}
      <div style={{ display: "flex", justifyContent: "center", gap: 4 }}>
        {[0,1,2].map(i => (
          <span key={i} style={{ fontSize: 20, opacity: i < stars ? 1 : 0.3 }}>⭐</span>
        ))}
      </div>
      {/* Progress bar */}
      {goal.type === "score" && (
        <div>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", marginBottom: 4 }}>
            Goal: {goal.target.toLocaleString()}
          </div>
          <div style={{ background: "rgba(0,0,0,0.3)", borderRadius: 6, height: 10, overflow: "hidden" }}>
            <div style={{
              width: `${progress * 100}%`, height: "100%",
              background: "linear-gradient(90deg, #f1c40f, #e67e22)",
              borderRadius: 6, transition: "width 0.3s"
            }} />
          </div>
        </div>
      )}
      {goal.type === "jelly" && (
        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)" }}>
          Jelly left: {goal.current ?? goal.target} / {goal.target}
        </div>
      )}
    </div>
  );
}

// ============================================================
// STEP 6: LEVEL MAP COMPONENT
// ============================================================
function LevelMap({ progress, onSelectLevel, onBack }) {
  const [page, setPage] = useState(0);
  const perPage = 50;
  const start = page * perPage;
  const end = Math.min(start + perPage, 500);

  return (
    <div style={{
      minHeight: "100vh", background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)",
      padding: 20, color: "#fff"
    }}>
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <button onClick={onBack} style={{
            background: "rgba(255,255,255,0.15)", border: "none", borderRadius: 8,
            color: "#fff", padding: "6px 12px", cursor: "pointer", fontSize: 14
          }}>← Back</button>
          <h2 style={{ margin: 0, fontSize: 20 }}>🍬 Level Map</h2>
          <div style={{ marginLeft: "auto", fontSize: 13, color: "rgba(255,255,255,0.6)" }}>
            Levels {start + 1}–{end}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8, marginBottom: 16 }}>
          {Array.from({ length: end - start }, (_, i) => {
            const lvl = start + i + 1;
            const p = progress[lvl];
            const unlocked = lvl === 1 || progress[lvl - 1]?.completed;
            const stars = p?.stars ?? 0;
            return (
              <button key={lvl} onClick={() => unlocked && onSelectLevel(lvl)} style={{
                background: unlocked
                  ? stars > 0 ? "rgba(241,196,15,0.25)" : "rgba(255,255,255,0.1)"
                  : "rgba(0,0,0,0.3)",
                border: `1px solid ${stars > 0 ? "#f1c40f88" : "rgba(255,255,255,0.1)"}`,
                borderRadius: 10, padding: "8px 4px", cursor: unlocked ? "pointer" : "default",
                color: unlocked ? "#fff" : "rgba(255,255,255,0.3)", textAlign: "center",
                transition: "transform 0.1s",
              }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{lvl}</div>
                <div style={{ fontSize: 10, marginTop: 2 }}>
                  {!unlocked ? "🔒" : stars > 0 ? "⭐".repeat(stars) : "▷"}
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", justifyContent: "center", gap: 8 }}>
          <button onClick={() => setPage(p => Math.max(0, p-1))} disabled={page === 0}
            style={{ background: "rgba(255,255,255,0.1)", border: "none", borderRadius: 8,
              color: "#fff", padding: "8px 16px", cursor: "pointer", opacity: page === 0 ? 0.4 : 1 }}>
            ← Prev
          </button>
          <span style={{ padding: "8px 12px", fontSize: 13, color: "rgba(255,255,255,0.7)" }}>
            Page {page + 1} / 10
          </span>
          <button onClick={() => setPage(p => Math.min(9, p+1))} disabled={page === 9}
            style={{ background: "rgba(255,255,255,0.1)", border: "none", borderRadius: 8,
              color: "#fff", padding: "8px 16px", cursor: "pointer", opacity: page === 9 ? 0.4 : 1 }}>
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// STEP 7: MODAL COMPONENTS
// ============================================================
function Modal({ children }) {
  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)",
      display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100
    }}>
      <div style={{
        background: "linear-gradient(135deg, #1a1a2e, #16213e)",
        border: "1px solid rgba(255,255,255,0.2)",
        borderRadius: 20, padding: 32, minWidth: 280, textAlign: "center", color: "#fff",
        boxShadow: "0 20px 60px rgba(0,0,0,0.5)"
      }}>
        {children}
      </div>
    </div>
  );
}

function LevelStartModal({ level, levelData, onStart, onBack }) {
  return (
    <Modal>
      <div style={{ fontSize: 40, marginBottom: 8 }}>🍬</div>
      <h2 style={{ margin: "0 0 4px", fontSize: 24 }}>Level {level}</h2>
      <div style={{ color: "rgba(255,255,255,0.6)", marginBottom: 16, fontSize: 14 }}>
        {levelData.goal.type === "score" && `Score ${levelData.goal.target.toLocaleString()} pts`}
        {levelData.goal.type === "jelly" && `Clear ${levelData.goal.target} jelly tiles`}
        {levelData.goal.type === "ingredients" && `Collect ${levelData.goal.target} ingredients`}
      </div>
      <div style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", marginBottom: 20 }}>
        {levelData.moves} moves
      </div>
      <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
        <button onClick={onBack} style={{
          background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)",
          color: "#fff", borderRadius: 10, padding: "10px 20px", cursor: "pointer", fontSize: 14
        }}>← Map</button>
        <button onClick={onStart} style={{
          background: "linear-gradient(135deg, #f1c40f, #e67e22)",
          border: "none", color: "#000", borderRadius: 10, padding: "10px 24px",
          cursor: "pointer", fontWeight: 700, fontSize: 15
        }}>Play! 🎮</button>
      </div>
    </Modal>
  );
}

function LevelCompleteModal({ level, score, stars, onNext, onRetry, onMap }) {
  return (
    <Modal>
      <div style={{ fontSize: 48, marginBottom: 8 }}>🎉</div>
      <h2 style={{ margin: "0 0 8px", color: "#f1c40f" }}>Level Complete!</h2>
      <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 12 }}>{score.toLocaleString()}</div>
      <div style={{ fontSize: 32, marginBottom: 20 }}>{"⭐".repeat(stars)}{"☆".repeat(3 - stars)}</div>
      <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
        <button onClick={onMap} style={{
          background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)",
          color: "#fff", borderRadius: 10, padding: "10px 16px", cursor: "pointer", fontSize: 13
        }}>🗺️ Map</button>
        <button onClick={onRetry} style={{
          background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)",
          color: "#fff", borderRadius: 10, padding: "10px 16px", cursor: "pointer", fontSize: 13
        }}>🔄 Retry</button>
        {level < 500 && (
          <button onClick={onNext} style={{
            background: "linear-gradient(135deg, #2ecc71, #27ae60)",
            border: "none", color: "#fff", borderRadius: 10, padding: "10px 20px",
            cursor: "pointer", fontWeight: 700, fontSize: 14
          }}>Next ▶</button>
        )}
      </div>
    </Modal>
  );
}

function LevelFailModal({ onRetry, onMap, lives }) {
  return (
    <Modal>
      <div style={{ fontSize: 48, marginBottom: 8 }}>😢</div>
      <h2 style={{ margin: "0 0 8px", color: "#e74c3c" }}>Out of Moves!</h2>
      <div style={{ color: "rgba(255,255,255,0.6)", marginBottom: 8, fontSize: 14 }}>
        Lives remaining: {"❤️".repeat(lives)}
      </div>
      {lives === 0 && (
        <div style={{ color: "#e74c3c", fontSize: 13, marginBottom: 12 }}>No lives left! Wait to regenerate.</div>
      )}
      <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 16 }}>
        <button onClick={onMap} style={{
          background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)",
          color: "#fff", borderRadius: 10, padding: "10px 16px", cursor: "pointer", fontSize: 13
        }}>🗺️ Map</button>
        <button onClick={onRetry} disabled={lives === 0} style={{
          background: lives > 0 ? "linear-gradient(135deg, #e74c3c, #c0392b)" : "rgba(255,255,255,0.1)",
          border: "none", color: "#fff", borderRadius: 10, padding: "10px 20px",
          cursor: lives > 0 ? "pointer" : "default", fontWeight: 700, fontSize: 14,
          opacity: lives === 0 ? 0.5 : 1
        }}>Try Again</button>
      </div>
    </Modal>
  );
}

// ============================================================
// STEP 8: BOOSTER BAR
// ============================================================
function BoosterBar({ boosters, onUseBooster, activeBooster }) {
  const items = [
    { id: "hammer", emoji: "🔨", name: "Hammer", desc: "Remove 1 candy" },
    { id: "shuffle", emoji: "🔀", name: "Shuffle", desc: "Shuffle board" },
    { id: "extraMoves", emoji: "⚡", name: "+5 Moves", desc: "Add 5 moves" },
  ];
  return (
    <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
      {items.map(b => (
        <button key={b.id} onClick={() => onUseBooster(b.id)}
          title={`${b.name}: ${b.desc}`}
          style={{
            background: activeBooster === b.id ? "rgba(241,196,15,0.3)" : "rgba(255,255,255,0.1)",
            border: `1px solid ${activeBooster === b.id ? "#f1c40f" : "rgba(255,255,255,0.15)"}`,
            borderRadius: 10, padding: "6px 10px", cursor: "pointer", color: "#fff",
            fontSize: 13, display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
            opacity: boosters[b.id] === 0 ? 0.4 : 1,
          }}>
          <span style={{ fontSize: 18 }}>{b.emoji}</span>
          <span style={{ fontSize: 10, color: "rgba(255,255,255,0.7)" }}>{boosters[b.id] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}

// ============================================================
// STEP 9: MAIN GAME SCREEN
// ============================================================
function GameScreen({ levelId, onComplete, onFail, onBack, lives, onLoseLife }) {
  const levelData = ALL_LEVELS[levelId - 1];
  const [board, setBoard] = useState(() => createBoard(levelData));
  const [selected, setSelected] = useState(null);
  const [matchedCells, setMatchedCells] = useState([]);
  const [score, setScore] = useState(0);
  const [moves, setMoves] = useState(levelData.moves);
  const [phase, setPhase] = useState("idle"); // idle, animating, complete, fail
  const [hintCells, setHintCells] = useState([]);
  const [hintTimeout, setHintTimeout] = useState(null);
  const [boosters, setBoosters] = useState({ hammer: 2, shuffle: 1, extraMoves: 1 });
  const [activeBooster, setActiveBooster] = useState(null);
  const [jellyTiles, setJellyTiles] = useState(levelData.jellyTiles || []);
  const [showStart, setShowStart] = useState(true);
  const [showComplete, setShowComplete] = useState(false);
  const [showFail, setShowFail] = useState(false);
  const [stars, setStars] = useState(0);
  const dragSrc = useRef(null);

  const calcStars = useCallback((s) => {
    const [t1, t2, t3] = levelData.starThresholds;
    if (s >= t3) return 3;
    if (s >= t2) return 2;
    if (s >= t1) return 1;
    return 0;
  }, [levelData]);

  const processMatches = useCallback((currentBoard, addScore = 0) => {
    const matches = findMatches(currentBoard);
    if (matches.length === 0) {
      setPhase("idle");
      if (!hasPossibleMoves(currentBoard)) {
        // Shuffle
        setBoard(createBoard(levelData));
      }
      return;
    }

    setMatchedCells(matches);
    const pts = matches.length * 30 + addScore;
    const newScore = score + pts;
    setScore(newScore);

    // Activate specials in matched cells
    let extraRemovals = [];
    matches.forEach(([r, c]) => {
      if (currentBoard[r][c]?.special) {
        const sp = activateSpecial(currentBoard, r, c, levelData.availableCandies);
        if (sp) extraRemovals = [...extraRemovals, ...sp];
      }
    });

    const allMatches = [...matches, ...extraRemovals];

    // Update jelly tiles
    if (levelData.goal.type === "jelly") {
      setJellyTiles(prev => prev.filter(([jr, jc]) => !allMatches.some(([mr, mc]) => mr === jr && mc === jc)));
    }

    setTimeout(() => {
      setMatchedCells([]);
      const newBoard = applyMatches(currentBoard, allMatches, levelData.availableCandies);
      setBoard(newBoard);
      setTimeout(() => processMatches(newBoard, 0), 200);
    }, 350);
  }, [score, levelData]);

  const checkGoal = useCallback((currentScore, currentJelly, currentMoves) => {
    const { goal } = levelData;
    if (goal.type === "score" && currentScore >= goal.target) return true;
    if (goal.type === "jelly" && currentJelly.length === 0) return true;
    if (currentMoves === 0) return false;
    return null;
  }, [levelData]);

  useEffect(() => {
    if (phase !== "idle" || showStart) return;
    const result = checkGoal(score, jellyTiles, moves);
    if (result === true) {
      const s = calcStars(score);
      setStars(s);
      setTimeout(() => setShowComplete(true), 400);
      setPhase("complete");
    } else if (result === false && moves === 0) {
      setTimeout(() => { onLoseLife(); setShowFail(true); }, 400);
      setPhase("fail");
    }
  }, [score, moves, jellyTiles, phase, showStart]);

  // Show hint after 5 seconds idle
  useEffect(() => {
    if (phase !== "idle" || showStart) return;
    const t = setTimeout(() => {
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const neighbors = [[r-1,c],[r+1,c],[r,c-1],[r,c+1]];
          for (const [nr, nc] of neighbors) {
            if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
            const swapped = swapCandies(board, r, c, nr, nc);
            if (findMatches(swapped).length > 0) {
              setHintCells([[r,c],[nr,nc]]);
              setTimeout(() => setHintCells([]), 1500);
              return;
            }
          }
        }
      }
    }, 5000);
    setHintTimeout(t);
    return () => clearTimeout(t);
  }, [board, phase, showStart]);

  const handleCellClick = useCallback((r, c) => {
    if (phase !== "idle" || showStart) return;

    // Booster: hammer
    if (activeBooster === "hammer") {
      const newBoard = board.map(row => [...row]);
      newBoard[r][c] = null;
      setActiveBooster(null);
      setBoosters(b => ({ ...b, hammer: b.hammer - 1 }));
      const filled = applyMatches(newBoard, [], levelData.availableCandies);
      setBoard(filled);
      setTimeout(() => processMatches(filled), 200);
      return;
    }

    if (!selected) {
      setSelected([r, c]);
      return;
    }
    const [sr, sc] = selected;
    if (sr === r && sc === c) { setSelected(null); return; }
    if (!isAdjacent(sr, sc, r, c)) { setSelected([r, c]); return; }

    const swapped = swapCandies(board, sr, sc, r, c);
    const matches = findMatches(swapped);
    if (matches.length === 0 && !board[sr][sc]?.special && !board[r][c]?.special) {
      setSelected(null);
      return;
    }

    setSelected(null);
    setMoves(m => m - 1);
    setPhase("animating");
    setBoard(swapped);
    setTimeout(() => processMatches(swapped), 100);
  }, [board, selected, phase, activeBooster, processMatches, levelData, showStart]);

  const handleDragStart = (r, c) => { dragSrc.current = [r, c]; };
  const handleDrop = (r, c) => {
    if (!dragSrc.current) return;
    const [sr, sc] = dragSrc.current;
    dragSrc.current = null;
    handleCellClick(sr, sc);
    handleCellClick(r, c);
  };

  const handleBooster = (id) => {
    if (boosters[id] === 0) return;
    if (id === "shuffle") {
      setBoosters(b => ({ ...b, shuffle: b.shuffle - 1 }));
      setBoard(createBoard(levelData));
      return;
    }
    if (id === "extraMoves") {
      setBoosters(b => ({ ...b, extraMoves: b.extraMoves - 1 }));
      setMoves(m => m + 5);
      return;
    }
    setActiveBooster(prev => prev === id ? null : id);
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)",
      display: "flex", flexDirection: "column", alignItems: "center",
      padding: "12px 8px", gap: 10, color: "#fff",
    }}>
      {/* Header */}
      <div style={{ width: "100%", maxWidth: 520, display: "flex", alignItems: "center", gap: 8 }}>
        <button onClick={onBack} style={{
          background: "rgba(255,255,255,0.1)", border: "none", color: "#fff",
          borderRadius: 8, padding: "6px 10px", cursor: "pointer", fontSize: 13
        }}>← Map</button>
        <div style={{ flex: 1 }}>
          <HUD score={score} moves={moves} goal={levelData.goal} stars={calcStars(score)} lives={lives} level={levelId} />
        </div>
      </div>

      {/* Board */}
      <Board
        board={board}
        selected={selected}
        matchedCells={matchedCells}
        hintCells={hintCells}
        jellyTiles={jellyTiles}
        onCellClick={handleCellClick}
        onDragStart={handleDragStart}
        onDrop={handleDrop}
      />

      {/* Boosters */}
      <BoosterBar boosters={boosters} onUseBooster={handleBooster} activeBooster={activeBooster} />

      {activeBooster && (
        <div style={{
          background: "rgba(241,196,15,0.2)", border: "1px solid #f1c40f",
          borderRadius: 8, padding: "6px 14px", fontSize: 13, color: "#f1c40f"
        }}>
          {activeBooster === "hammer" ? "🔨 Tap a candy to remove it" : ""}
        </div>
      )}

      {/* Modals */}
      {showStart && (
        <LevelStartModal
          level={levelId}
          levelData={levelData}
          onStart={() => setShowStart(false)}
          onBack={onBack}
        />
      )}
      {showComplete && (
        <LevelCompleteModal
          level={levelId}
          score={score}
          stars={stars}
          onNext={() => onComplete(levelId, stars, score)}
          onRetry={() => { setShowComplete(false); onComplete(levelId, stars, score, true); }}
          onMap={onBack}
        />
      )}
      {showFail && (
        <LevelFailModal
          lives={lives}
          onRetry={() => { setShowFail(false); onFail(true); }}
          onMap={() => { setShowFail(false); onFail(false); }}
        />
      )}
    </div>
  );
}

// ============================================================
// STEP 10: HOME SCREEN
// ============================================================
function HomeScreen({ onPlay, onMap, progress, lives }) {
  const totalCompleted = Object.values(progress).filter(p => p?.completed).length;

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)",
      display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center", padding: 20, color: "#fff", textAlign: "center"
    }}>
      {/* Animated title */}
      <div style={{ marginBottom: 8 }}>
        {"🍬🍭🍫🍡🍰".split("").map((e, i) => (
          <span key={i} style={{
            fontSize: 36, display: "inline-block",
            animation: `bounce${i} 1s ease-in-out ${i * 0.15}s infinite alternate`
          }}>{e}</span>
        ))}
      </div>
      <style>{`
        @keyframes bounce0{from{transform:translateY(0)}to{transform:translateY(-10px)}}
        @keyframes bounce1{from{transform:translateY(0)}to{transform:translateY(-12px)}}
        @keyframes bounce2{from{transform:translateY(0)}to{transform:translateY(-8px)}}
        @keyframes bounce3{from{transform:translateY(0)}to{transform:translateY(-14px)}}
        @keyframes bounce4{from{transform:translateY(0)}to{transform:translateY(-10px)}}
      `}</style>

      <h1 style={{ fontSize: 40, fontWeight: 900, margin: "8px 0 4px",
        background: "linear-gradient(135deg, #f1c40f, #e67e22)", WebkitBackgroundClip: "text",
        WebkitTextFillColor: "transparent" }}>
        Candy Crush
      </h1>
      <p style={{ color: "rgba(255,255,255,0.6)", marginBottom: 24, fontSize: 14 }}>
        Match candies, beat 500 levels!
      </p>

      <div style={{
        background: "rgba(255,255,255,0.08)", borderRadius: 14, padding: "16px 24px",
        marginBottom: 24, display: "flex", gap: 24
      }}>
        <div>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", marginBottom: 4 }}>COMPLETED</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: "#f1c40f" }}>{totalCompleted}/500</div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", marginBottom: 4 }}>LIVES</div>
          <div style={{ fontSize: 22 }}>{"❤️".repeat(lives)}{"🖤".repeat(5 - lives)}</div>
        </div>
      </div>

      <button onClick={onPlay} style={{
        background: "linear-gradient(135deg, #f1c40f, #e67e22)",
        border: "none", borderRadius: 50, padding: "16px 48px", fontSize: 20,
        fontWeight: 800, cursor: "pointer", color: "#000", marginBottom: 12,
        boxShadow: "0 8px 24px rgba(241,196,15,0.4)",
        transform: "scale(1)", transition: "transform 0.1s",
      }}
        onMouseEnter={e => e.target.style.transform = "scale(1.05)"}
        onMouseLeave={e => e.target.style.transform = "scale(1)"}
      >
        ▶ Play
      </button>
      <button onClick={onMap} style={{
        background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)",
        borderRadius: 50, padding: "12px 32px", fontSize: 15, cursor: "pointer", color: "#fff"
      }}>
        🗺️ Level Map
      </button>
    </div>
  );
}

// ============================================================
// STEP 11: ROOT APP — STATE MACHINE
// ============================================================
export default function App() {
  const [screen, setScreen] = useState("home"); // home | map | game
  const [currentLevel, setCurrentLevel] = useState(1);
  const [lives, setLives] = useState(5);

  // Load/save progress from localStorage
  const [progress, setProgress] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("candyCrushProgress") || "{}");
    } catch { return {}; }
  });

  const saveProgress = (p) => {
    setProgress(p);
    try { localStorage.setItem("candyCrushProgress", JSON.stringify(p)); } catch {}
  };

  const getNextUnlockedLevel = () => {
    for (let i = 1; i <= 500; i++) {
      if (i === 1 || progress[i - 1]?.completed) {
        if (!progress[i]?.completed) return i;
      }
    }
    return 500;
  };

  const handlePlay = () => {
    setCurrentLevel(getNextUnlockedLevel());
    setScreen("game");
  };

  const handleSelectLevel = (lvl) => {
    setCurrentLevel(lvl);
    setScreen("game");
  };

  const handleLevelComplete = (lvl, stars, score, retry = false) => {
    const newProgress = {
      ...progress,
      [lvl]: {
        completed: true,
        stars: Math.max(progress[lvl]?.stars ?? 0, stars),
        score: Math.max(progress[lvl]?.score ?? 0, score),
      }
    };
    saveProgress(newProgress);
    if (retry) {
      setScreen("game");
    } else if (lvl < 500) {
      setCurrentLevel(lvl + 1);
      setScreen("game");
    } else {
      setScreen("home");
    }
  };

  const handleLoseLife = () => {
    setLives(l => Math.max(0, l - 1));
  };

  const handleLevelFail = (retry) => {
    if (retry && lives > 0) {
      setScreen("game");
    } else {
      setScreen("home");
    }
  };

  // Life regeneration (1 per 30 seconds for demo; normally 30 min)
  useEffect(() => {
    if (lives >= 5) return;
    const t = setInterval(() => {
      setLives(l => Math.min(5, l + 1));
    }, 30000);
    return () => clearInterval(t);
  }, [lives]);

  if (screen === "home") return (
    <HomeScreen
      onPlay={handlePlay}
      onMap={() => setScreen("map")}
      progress={progress}
      lives={lives}
    />
  );

  if (screen === "map") return (
    <LevelMap
      progress={progress}
      onSelectLevel={handleSelectLevel}
      onBack={() => setScreen("home")}
    />
  );

  if (screen === "game") return (
    <GameScreen
      key={currentLevel}
      levelId={currentLevel}
      lives={lives}
      onComplete={handleLevelComplete}
      onFail={handleLevelFail}
      onLoseLife={handleLoseLife}
      onBack={() => setScreen("map")}
    />
  );
}
