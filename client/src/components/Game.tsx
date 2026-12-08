import { useEffect, useReducer, useRef } from "react";
import { upcomingPieces } from "../../../shared/src/bag.ts";
import { beamCells } from "../../../shared/src/laser.ts";
import { landing } from "../../../shared/src/placement.ts";
import { applyPlacement } from "../../../shared/src/run.ts";
import type { FailReason, Placement, RunStatus } from "../../../shared/src/types.ts";
import { actionForKey, createWheelRotator } from "../game/input.ts";
import { createGame, currentPlacement, gameReducer, resumeGame } from "../game/reducer.ts";
import type { GameState } from "../game/reducer.ts";
import type { IssuedRun } from "../parse.ts";
import { Board } from "./Board.tsx";
import type { MovePreview } from "./Board.tsx";
import { Guide } from "./Guide.tsx";
import { Hand } from "./Hand.tsx";
import { Hud } from "./Hud.tsx";
import type { StatsView } from "./Hud.tsx";
import { ResultOverlay } from "./ResultOverlay.tsx";
import type { SaveState } from "./ResultOverlay.tsx";
import { TouchControls } from "./TouchControls.tsx";

/** 화면에 미리 보여 주는 다음 조각의 수. */
const NEXT_PREVIEW_COUNT = 3;

/** 지금 자리에 놓으면 판이 실패로 끝날 때의 경고(FR-009). */
const FAIL_WARNING: Record<FailReason, string> = {
  "exit-covered": "이대로 놓으면 출구가 덮여 실패합니다.",
  "path-blocked": "이대로 놓으면 출구로 가는 길이 막혀 실패합니다.",
  "no-moves": "이대로 놓으면 다음 조각을 놓을 곳이 없어 실패합니다.",
};

// 방 아래에 한 줄로 보여 주는 안내. 놓을 수 없음(FR-011), 놓으면 실패한다는 경고(FR-009),
// 탈출 미리보기, 레이저 광선의 뜻(FR-024)이 여기에 나온다.
function statusLine(
  game: GameState,
  fail: FailReason | null,
  willEscape: boolean,
): { text: string; tone: "info" | "warn" | "good" } {
  if (game.run.status !== "playing") return { text: "", tone: "info" };
  if (game.notice === "cannot-place") {
    return { text: "여기에는 놓을 수 없습니다. 조각이 방 위로 넘칩니다.", tone: "warn" };
  }
  const preview = landing(game.room, game.run, currentPlacement(game));
  if (!preview) return { text: "이 자리에는 놓을 수 없습니다.", tone: "warn" };
  if (fail) return { text: FAIL_WARNING[fail], tone: "warn" };
  if (willEscape) return { text: "이대로 놓으면 캐릭터가 출구로 탈출합니다!", tone: "good" };
  // 광선이 남아 있는 동안에는 광선의 뜻을 알려 준다(FR-024).
  if (game.room.lasers.length > 0 && beamCells(game.room, game.run).length > 0) {
    return { text: "레이저는 캐릭터가 못 지나갑니다. 조각으로 막으세요.", tone: "info" };
  }
  return { text: "한 칸 높이의 계단을 쌓아 캐릭터를 출구로 보내세요.", tone: "info" };
}

type Props = {
  /** 서버가 발급한 판. 판이 바뀌면 이 컴포넌트를 새로 만든다(key로 run.id를 준다). */
  run: IssuedRun;
  /** 이어 하는 판이면 떠나기 전까지의 놓기 기록. 새로 받은 판이면 빈 배열. */
  initialPlacements: readonly Placement[];
  stats: StatsView;
  save: SaveState;
  /** 첫 판 안내를 보여 줄지. */
  guide: boolean;
  /**
   * 판을 시작했을 때와 조각을 놓을 때마다 지금까지의 놓기 기록과 판의 상태를 알린다.
   * 기기에 저장하고 탈출 결과를 제출하는 일은 App이 한다.
   */
  onProgress: (placements: Placement[], status: RunStatus) => void;
  onNewRun: () => void;
  onRetrySave: () => void;
  onCloseGuide: () => void;
};

/** 터치가 주된 입력인 기기인가. 키 이름을 숨기는 CSS(@media (hover: none))와 같은 기준이다. */
function isTouchDevice(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(hover: none)").matches;
}

// 판 하나를 플레이하는 화면. 규칙 계산은 모두 shared/의 규칙 모듈이 한다.
export function Game({
  run,
  initialPlacements,
  stats,
  save,
  guide,
  onProgress,
  onNewRun,
  onRetrySave,
  onCloseGuide,
}: Props) {
  const [game, dispatch] = useReducer(
    gameReducer,
    undefined,
    () => resumeGame(run.room, run.seed, initialPlacements) ?? createGame(run.room, run.seed),
  );
  const playing = game.run.status === "playing";
  const showGuide = guide && playing;

  // 안내가 열려 있는 동안에는 키와 휠 입력을 받지 않는다.
  const guideOpenRef = useRef(showGuide);
  guideOpenRef.current = showGuide;
  const playingRef = useRef(playing);
  playingRef.current = playing;

  // 지금 자리에 놓았을 때의 결과(실패 여부, 캐릭터 예상 이동 위치·경로). 규칙 모듈로 미리 적용해 본다.
  const after = playing ? applyPlacement(game.room, game.seed, game.run, currentPlacement(game)) : null;
  const fail = after?.ok && after.state.status === "failed" ? (after.state.failReason ?? null) : null;
  const movePreview: MovePreview | null =
    after?.ok && after.state.status !== "failed" && after.path.length > 0
      ? {
          destination: after.state.character,
          path: after.path,
          escaped: after.state.status === "escaped",
        }
      : null;
  const nextPieces = upcomingPieces(game.seed, game.run.drawn, NEXT_PREVIEW_COUNT);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // 브라우저 단축키(Ctrl+W 등)는 건드리지 않는다.
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (guideOpenRef.current) return;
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

  // 마우스 휠: 아래로 굴리면 시계 방향, 위로 굴리면 반시계 방향으로 회전한다.
  useEffect(() => {
    const rotation = createWheelRotator();
    const onWheel = (event: WheelEvent) => {
      // Ctrl과 함께 굴리는 것은 브라우저의 확대·축소다. 건드리지 않는다.
      if (event.ctrlKey || event.metaKey) return;
      if (guideOpenRef.current || !playingRef.current) return;
      event.preventDefault(); // 회전하는 동안 페이지가 스크롤되지 않게 한다.
      const dir = rotation(event.deltaY, event.deltaMode, event.timeStamp);
      if (dir !== 0) dispatch({ type: "rotate", dir });
    };
    // preventDefault를 부르려면 passive가 아니어야 한다(브라우저는 창의 wheel을 기본으로 passive로 건다).
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, []);

  // 놓기 기록은 조각을 놓을 때만 바뀐다. 판을 시작했을 때도 한 번 불린다.
  useEffect(() => {
    onProgress(game.placements, game.run.status);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.placements]);

  const status = statusLine(game, fail, movePreview?.escaped ?? false);

  return (
    <>
      <Hud placed={game.run.placed} stats={stats} onNewRun={onNewRun} />

      <main className="stage">
        <Board
          game={game}
          fail={fail}
          movePreview={movePreview}
          onPointColumn={(column, force) => dispatch({ type: "pointColumn", column, force })}
          onDrop={() => dispatch({ type: "drop" })}
        />
        <ResultOverlay run={game.run} save={save} stats={stats} onNewRun={onNewRun} onRetrySave={onRetrySave} />
      </main>

      <p
        className={
          status.tone === "warn"
            ? "status status-warn"
            : status.tone === "good"
              ? "status status-good"
              : "status"
        }
        aria-live="polite"
      >
        {status.text}
      </p>

      <Hand
        hand={game.run.hand}
        rots={game.rots}
        next={nextPieces}
        selected={game.slot}
        disabled={!playing || showGuide}
        onSelect={(slot) => dispatch({ type: "selectSlot", slot })}
      />

      <TouchControls disabled={!playing || showGuide} onAction={dispatch} />

      {showGuide && <Guide touch={isTouchDevice()} onClose={onCloseGuide} />}
    </>
  );
}
