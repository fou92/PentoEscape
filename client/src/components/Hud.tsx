import type { Stats } from "../api.ts";

/** 내 기록의 표시 상태. 아직 읽는 중이거나 읽지 못했을 수 있다. */
export type StatsView = Stats | "loading" | "unavailable";

type Props = {
  placed: number;
  stats: StatsView;
  onNewRun: () => void;
  /** 새 판을 받는 중에는 버튼을 누를 수 없다. */
  busy?: boolean;
};

/** 내 기록 한 줄. 이 플레이어 자신의 숫자만 보여 준다(랭킹이나 다른 플레이어의 정보는 없다). */
export function statsText(stats: StatsView): string {
  if (stats === "loading") return "내 기록을 불러오는 중…";
  if (stats === "unavailable") return "내 기록을 불러오지 못했습니다";
  const best = stats.bestPieceCount === null ? "–" : `${stats.bestPieceCount}개`;
  return `탈출 ${stats.escapedTotal}판 · 오늘 ${stats.escapedToday}판 · 최소 조각 ${best}`;
}

// 항상 보이는 정보: 내 기록, 놓은 조각 수, 새 판 버튼.
export function Hud({ placed, stats, onNewRun, busy = false }: Props) {
  return (
    <header className="hud">
      <div className="hud-main">
        <h1 className="hud-title">펜토 이스케이프</h1>
        <p className="hud-stats">{statsText(stats)}</p>
      </div>
      <p className="hud-count">
        놓은 조각 <strong>{placed}</strong>
      </p>
      <button
        type="button"
        className="button"
        disabled={busy}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onNewRun}
      >
        새 판
      </button>
    </header>
  );
}
