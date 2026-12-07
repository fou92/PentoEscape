import { useCallback, useEffect, useRef, useState } from "react";
import { RULES_VERSION } from "../../shared/src/run.ts";
import type { Placement } from "../../shared/src/types.ts";
import { fetchStats, issueRun, submitResult } from "./api.ts";
import type { IssuedRun } from "./api.ts";
import { Game } from "./components/Game.tsx";
import { Hud } from "./components/Hud.tsx";
import type { StatsView } from "./components/Hud.tsx";
import { Notice } from "./components/Notice.tsx";
import type { SaveState } from "./components/ResultOverlay.tsx";
import { browserStore, loadPlayerId, savePlayerId } from "./storage.ts";

// 판을 받아 오는 과정의 상태.
type Session =
  | { phase: "loading" }
  /** 판을 받지 못했다. 다시 시도할 수 있다. */
  | { phase: "error"; kind: "network" | "no-room" | "server" }
  /** 서버의 규칙 버전이 이 화면의 것과 다르다. 새로 고침해야 한다. */
  | { phase: "outdated" }
  | { phase: "ready"; run: IssuedRun };

const NO_STATS = { escapedTotal: 0, escapedToday: 0, bestPieceCount: null };

const ERROR_TEXT = {
  network: { title: "서버에 연결하지 못했습니다", text: "인터넷 연결을 확인한 뒤 다시 시도해 주세요." },
  "no-room": { title: "지금 받을 수 있는 방이 없습니다", text: "잠시 뒤에 다시 시도해 주세요." },
  server: { title: "서버에서 문제가 생겼습니다", text: "잠시 뒤에 다시 시도해 주세요." },
};

// 서버와 주고받는 일을 맡는다: 판 발급, 탈출 결과 제출, 내 기록.
// 닉네임이나 로그인은 없다. 서버가 처음 발급한 식별 값을 기기에 저장해 두고 다음 접속에 보낸다.
export function App() {
  const [session, setSession] = useState<Session>({ phase: "loading" });
  const [stats, setStats] = useState<StatsView>("loading");
  const [save, setSave] = useState<SaveState>("idle");

  const storeRef = useRef(browserStore());
  const playerIdRef = useRef<string | null>(loadPlayerId(storeRef.current));
  const statsRef = useRef<StatsView>("loading");
  /** 가장 최근에 보낸 발급 요청의 번호. 늦게 도착한 예전 응답을 버리는 데 쓴다. */
  const requestRef = useRef(0);
  /** 지금 화면에 있는 판. */
  const runIdRef = useRef<string | null>(null);
  /** 탈출한 판과 그 놓기 기록. 저장에 실패했을 때 다시 보내려고 둔다. */
  const escapedRef = useRef<{ runId: string; placements: Placement[] } | null>(null);
  const startedRef = useRef(false);

  const showStats = useCallback((next: StatsView) => {
    statsRef.current = next;
    setStats(next);
  }, []);

  const loadStats = useCallback(
    async (playerId: string) => {
      const result = await fetchStats(playerId);
      if (playerIdRef.current !== playerId) return;
      // 그사이 결과 저장이 먼저 끝나 숫자가 이미 있으면 덮어쓰지 않는다.
      if (typeof statsRef.current === "object") return;
      showStats(result.ok ? result.value : "unavailable");
    },
    [showStats],
  );

  const startRun = useCallback(async () => {
    const request = ++requestRef.current;
    runIdRef.current = null;
    escapedRef.current = null;
    setSession({ phase: "loading" });
    setSave("idle");

    const sentPlayerId = playerIdRef.current;
    const result = await issueRun(sentPlayerId);
    if (request !== requestRef.current) return;

    if (!result.ok) {
      const kind = result.kind === "network" ? "network" : result.code === "NO_ROOM" ? "no-room" : "server";
      setSession({ phase: "error", kind });
      return;
    }

    const { playerId, run } = result.value;
    playerIdRef.current = playerId;
    savePlayerId(storeRef.current, playerId);

    // 규칙이 다른 판을 시작하면 화면의 결과와 서버의 재생 결과가 어긋난다. 시작하지 않는다.
    if (run.rulesVersion !== RULES_VERSION) {
      setSession({ phase: "outdated" });
      return;
    }

    runIdRef.current = run.id;
    setSession({ phase: "ready", run });

    if (playerId !== sentPlayerId) {
      // 서버가 새 플레이어를 만들었다. 기록은 비어 있다.
      showStats(NO_STATS);
    } else if (typeof statsRef.current !== "object") {
      void loadStats(playerId);
    }
  }, [loadStats, showStats]);

  const submit = useCallback(
    async (runId: string, placements: Placement[]) => {
      const playerId = playerIdRef.current;
      if (!playerId) return;
      setSave("saving");
      const result = await submitResult(runId, playerId, placements);
      const stillThisRun = runIdRef.current === runId;

      if (result.ok) {
        showStats(result.value.stats);
        if (stillThisRun) setSave("saved");
        return;
      }
      if (result.kind === "server" && result.code === "ALREADY_SAVED") {
        // 앞서 보낸 제출이 서버에는 닿았고 응답만 못 받은 경우다. 저장은 되어 있다.
        if (stillThisRun) setSave("saved");
        const fresh = await fetchStats(playerId);
        if (fresh.ok) showStats(fresh.value);
        return;
      }
      if (!stillThisRun) return;
      // 서버에 닿지 못했거나 서버 쪽 문제(5xx)면 다시 보낼 수 있다. 4xx는 다시 보내도 같다.
      const retryable = result.kind === "network" || result.status >= 500;
      setSave(retryable ? "failed" : "rejected");
    },
    [showStats],
  );

  const handleEscaped = useCallback(
    (placements: Placement[]) => {
      const runId = runIdRef.current;
      if (!runId || escapedRef.current?.runId === runId) return; // 한 판에 한 번만 제출한다.
      escapedRef.current = { runId, placements };
      void submit(runId, placements);
    },
    [submit],
  );

  const retrySave = useCallback(() => {
    const escaped = escapedRef.current;
    if (escaped) void submit(escaped.runId, escaped.placements);
  }, [submit]);

  // 접속하면 바로 첫 판을 받는다.
  useEffect(() => {
    // 개발 모드(StrictMode)는 이 효과를 두 번 돌린다. 판을 두 번 받지 않게 한 번만 시작한다.
    if (startedRef.current) return;
    startedRef.current = true;
    void startRun();
  }, [startRun]);

  if (session.phase === "ready") {
    return (
      <div className="app">
        <Game
          key={session.run.id}
          run={session.run}
          stats={stats}
          save={save}
          onEscaped={handleEscaped}
          onNewRun={startRun}
          onRetrySave={retrySave}
        />
      </div>
    );
  }

  return (
    <div className="app app-idle">
      <Hud placed={0} stats={stats} onNewRun={startRun} busy={session.phase !== "error"} />
      <main className="stage">
        {session.phase === "loading" && <Notice title="새 판을 받는 중…" />}
        {session.phase === "error" && (
          <Notice {...ERROR_TEXT[session.kind]} action={{ label: "다시 시도", onClick: startRun }} />
        )}
        {session.phase === "outdated" && (
          <Notice
            title="게임이 업데이트되었습니다"
            text="새 버전으로 플레이하려면 새로 고침해 주세요."
            action={{ label: "새로 고침", onClick: () => window.location.reload() }}
          />
        )}
      </main>
    </div>
  );
}
