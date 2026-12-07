import { useEffect, useReducer } from "react";
import { landing } from "../../shared/src/placement.ts";
import { Board } from "./components/Board.tsx";
import { Hand } from "./components/Hand.tsx";
import { Hud } from "./components/Hud.tsx";
import { ResultOverlay } from "./components/ResultOverlay.tsx";
import { TouchControls } from "./components/TouchControls.tsx";
import { FIXTURE_ROOM, FIXTURE_SEED } from "./game/fixtureRoom.ts";
import { actionForKey } from "./game/input.ts";
import { createGame, currentPlacement, gameReducer } from "./game/reducer.ts";
import type { GameState } from "./game/reducer.ts";

// 방 아래에 한 줄로 보여 주는 안내. 놓을 수 없음(FR-011)과 출구 덮임 경고(FR-009)가 여기에 나온다.
function statusLine(game: GameState): { text: string; tone: "info" | "warn" } {
  if (game.run.status !== "playing") return { text: "", tone: "info" };
  if (game.notice === "cannot-place") {
    return { text: "여기에는 놓을 수 없습니다. 조각이 방 위로 넘칩니다.", tone: "warn" };
  }
  const preview = landing(game.room, game.run, currentPlacement(game));
  if (!preview) return { text: "이 자리에는 놓을 수 없습니다.", tone: "warn" };
  if (preview.coversExit) return { text: "이대로 놓으면 출구가 덮여 실패합니다.", tone: "warn" };
  return { text: "한 칸 높이의 계단을 쌓아 캐릭터를 출구로 보내세요.", tone: "info" };
}

export function App() {
  // 지금은 준비된 방 하나로 판을 시작한다. 서버가 판을 발급하는 것은 User Story 2에서 잇는다.
  const [game, dispatch] = useReducer(gameReducer, undefined, () => createGame(FIXTURE_ROOM, FIXTURE_SEED));
  const playing = game.run.status === "playing";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // 브라우저 단축키(Ctrl+W 등)는 건드리지 않는다.
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const action = actionForKey(event.code);
      if (!action) return;
      if (action.type === "drop") {
        // 버튼에 포커스를 두고 Space를 누른 것은 그 버튼을 누른 것이다. 드롭으로 받지 않는다.
        if (event.target instanceof Element && event.target.closest("button, a, input")) return;
        event.preventDefault(); // Space가 페이지를 스크롤하지 않게 한다.
        if (event.repeat) return; // 누르고 있어도 한 번만 놓는다.
      }
      dispatch(action);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const startNewRun = () => dispatch({ type: "start", room: FIXTURE_ROOM, seed: FIXTURE_SEED });
  const status = statusLine(game);

  return (
    <div className="app">
      <Hud placed={game.run.placed} onNewRun={startNewRun} />

      <main className="stage">
        <Board
          game={game}
          onPointColumn={(column, force) => dispatch({ type: "pointColumn", column, force })}
          onDrop={() => dispatch({ type: "drop" })}
        />
        <ResultOverlay run={game.run} onNewRun={startNewRun} />
      </main>

      <p className={status.tone === "warn" ? "status status-warn" : "status"} aria-live="polite">
        {status.text}
      </p>

      <Hand
        hand={game.run.hand}
        rots={game.rots}
        selected={game.slot}
        disabled={!playing}
        onSelect={(slot) => dispatch({ type: "selectSlot", slot })}
      />

      <TouchControls disabled={!playing} onAction={dispatch} />
    </div>
  );
}
