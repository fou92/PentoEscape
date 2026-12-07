import type { RunState } from "../../../shared/src/types.ts";

type Props = {
  run: RunState;
  onNewRun: () => void;
};

const FAIL_TEXT = {
  "exit-covered": "출구가 블록으로 덮였습니다.",
  "no-moves": "손패의 조각을 놓을 곳이 없습니다.",
};

// 판이 끝났을 때 방 위에 겹쳐 보여 주는 화면. 탈출과 실패 모두에서 새 판을 시작할 수 있다.
export function ResultOverlay({ run, onNewRun }: Props) {
  if (run.status === "playing") return null;
  const escaped = run.status === "escaped";
  return (
    <div className="overlay" role="status">
      <div className={escaped ? "overlay-card overlay-escaped" : "overlay-card overlay-failed"}>
        <h2>{escaped ? "탈출!" : "실패"}</h2>
        <p>
          {escaped
            ? `조각 ${run.placed}개로 탈출했습니다.`
            : FAIL_TEXT[run.failReason ?? "no-moves"]}
        </p>
        <button type="button" className="button button-primary" onClick={onNewRun}>
          새 판
        </button>
      </div>
    </div>
  );
}
