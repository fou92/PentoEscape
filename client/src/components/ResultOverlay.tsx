import type { FailReason, RunState } from "../../../shared/src/types.ts";
import { statsText } from "./Hud.tsx";
import type { StatsView } from "./Hud.tsx";

/**
 * 탈출 결과의 저장 상태.
 * - failed: 서버에 닿지 못했다. 다시 보내면 될 수 있다.
 * - rejected: 서버가 받지 않았다. 다시 보내도 같다.
 */
export type SaveState = "idle" | "saving" | "saved" | "failed" | "rejected";

type Props = {
  run: RunState;
  save: SaveState;
  stats: StatsView;
  onNewRun: () => void;
  onRetrySave: () => void;
};

const FAIL_TEXT: Record<FailReason, string> = {
  "exit-covered": "출구가 블록으로 덮였습니다.",
  "path-blocked": "출구로 가는 길이 막혔습니다.",
  "no-moves": "손패의 조각을 놓을 곳이 없습니다.",
};

const SAVE_TEXT: Record<SaveState, string> = {
  idle: "",
  saving: "결과를 저장하는 중…",
  saved: "결과를 저장했습니다.",
  failed: "결과를 저장하지 못했습니다. 연결을 확인해 주세요.",
  rejected: "서버가 이 결과를 받지 않았습니다.",
};

// 판이 끝났을 때 방 위에 겹쳐 보여 주는 화면. 탈출과 실패 모두에서 새 판을 시작할 수 있다.
export function ResultOverlay({ run, save, stats, onNewRun, onRetrySave }: Props) {
  if (run.status === "playing") return null;
  const escaped = run.status === "escaped";
  const saveFailed = save === "failed" || save === "rejected";
  return (
    <div className="overlay" role="status">
      <div className={escaped ? "overlay-card overlay-escaped" : "overlay-card overlay-failed"}>
        <h2>{escaped ? "탈출!" : "실패"}</h2>
        <p>
          {escaped
            ? `조각 ${run.placed}개로 탈출했습니다.`
            : FAIL_TEXT[run.failReason ?? "no-moves"]}
        </p>

        {escaped && (
          <p className={saveFailed ? "overlay-save overlay-save-failed" : "overlay-save"}>{SAVE_TEXT[save]}</p>
        )}
        {escaped && save === "saved" && <p className="overlay-stats">{statsText(stats)}</p>}

        <div className="overlay-actions">
          {escaped && save === "failed" && (
            <button type="button" className="button" onClick={onRetrySave}>
              다시 보내기
            </button>
          )}
          <button type="button" className="button button-primary" onClick={onNewRun}>
            새 판
          </button>
        </div>
      </div>
    </div>
  );
}
