import { useEffect, useReducer } from "react";
import { landing } from "../../../shared/src/placement.ts";
import type { Placement } from "../../../shared/src/types.ts";
import type { IssuedRun } from "../api.ts";
import { actionForKey } from "../game/input.ts";
import { createGame, currentPlacement, gameReducer } from "../game/reducer.ts";
import type { GameState } from "../game/reducer.ts";
import { Board } from "./Board.tsx";
import { Hand } from "./Hand.tsx";
import { Hud } from "./Hud.tsx";
import type { StatsView } from "./Hud.tsx";
import { ResultOverlay } from "./ResultOverlay.tsx";
import type { SaveState } from "./ResultOverlay.tsx";
import { TouchControls } from "./TouchControls.tsx";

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

type Props = {
  /** 서버가 발급한 판. 판이 바뀌면 이 컴포넌트를 새로 만든다(key로 run.id를 준다). */
  run: IssuedRun;
  stats: StatsView;
  save: SaveState;
  /** 탈출했을 때 그 판의 놓기 기록과 함께 한 번 부른다. */
  onEscaped: (placements: Placement[]) => void;
  onNewRun: () => void;
  onRetrySave: () => void;
};

// 판 하나를 플레이하는 화면. 규칙 계산은 모두 shared/의 규칙 모듈이 한다.
export function Game({ run, stats, save, onEscaped, onNewRun, onRetrySave }: Props) {
  const [game, dispatch] = useReducer(gameReducer, undefined, () => createGame(run.room, run.seed));
  const playing = game.run.status === "playing";
  const escaped = game.run.status === "escaped";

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

  // 탈출하면 놓기 기록을 넘긴다. 서버에 제출하는 일은 App이 한다.
  useEffect(() => {
    if (escaped) onEscaped(game.placements);
    // 탈출한 순간에만 부른다. 그 뒤 game.placements는 바뀌지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escaped]);

  const status = statusLine(game);

  return (
    <>
      <Hud placed={game.run.placed} stats={stats} onNewRun={onNewRun} />

      <main className="stage">
        <Board
          game={game}
          onPointColumn={(column, force) => dispatch({ type: "pointColumn", column, force })}
          onDrop={() => dispatch({ type: "drop" })}
        />
        <ResultOverlay run={game.run} save={save} stats={stats} onNewRun={onNewRun} onRetrySave={onRetrySave} />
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
    </>
  );
}
