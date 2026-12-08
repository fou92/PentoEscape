import { useCallback, useEffect, useRef, useState } from "react";
import { RULES_VERSION } from "../../shared/src/run.ts";
import type { Placement, RunStatus } from "../../shared/src/types.ts";
import { fetchStats, isRetryable, issueRun, submitResult } from "./api.ts";
import { Game } from "./components/Game.tsx";
import { Hud } from "./components/Hud.tsx";
import type { StatsView } from "./components/Hud.tsx";
import { Notice } from "./components/Notice.tsx";
import type { SaveState } from "./components/ResultOverlay.tsx";
import type { IssuedRun } from "./parse.ts";
import {
  browserStore,
  clearCurrentRun,
  clearPendingResult,
  loadCurrentRun,
  loadGuideSeen,
  loadPendingResult,
  loadPlayerId,
  saveCurrentRun,
  saveGuideSeen,
  savePendingResult,
  savePlayerId,
} from "./storage.ts";

// 판을 받아 오는 과정의 상태.
type Session =
  | { phase: "loading" }
  /** 판을 받지 못했다. 다시 시도할 수 있다. */
  | { phase: "error"; kind: "network" | "no-room" | "server" }
  /** 서버의 규칙 버전이 이 화면의 것과 다르다. 새로 고침해야 한다. */
  | { phase: "outdated" }
  /** placements는 이어 하는 판이면 떠나기 전까지의 놓기 기록, 새로 받은 판이면 빈 배열이다. */
  | { phase: "ready"; run: IssuedRun; placements: Placement[] };

const NO_STATS = { escapedTotal: 0, escapedToday: 0, bestPieceCount: null };

const ERROR_TEXT = {
  network: { title: "서버에 연결하지 못했습니다", text: "인터넷 연결을 확인한 뒤 다시 시도해 주세요." },
  "no-room": { title: "지금 받을 수 있는 방이 없습니다", text: "잠시 뒤에 다시 시도해 주세요." },
  server: { title: "서버에서 문제가 생겼습니다", text: "잠시 뒤에 다시 시도해 주세요." },
};

/** 기기에 남아 있는 판이 있으면 서버에 묻지 않고 그 판으로 시작한다(FR-020). */
function initialSession(): Session {
  const store = browserStore();
  // 플레이어 식별 값이 없으면 그 판의 결과를 제출할 수 없다. 새 판을 받는다.
  const saved = loadPlayerId(store) ? loadCurrentRun(store, RULES_VERSION) : null;
  return saved ? { phase: "ready", run: saved.run, placements: saved.placements } : { phase: "loading" };
}

// 서버와 기기 저장소를 오가는 일을 맡는다: 판 발급, 이어 하기, 탈출 결과 제출, 내 기록.
// 닉네임이나 로그인은 없다. 서버가 처음 발급한 식별 값을 기기에 저장해 두고 다음 접속에 보낸다.
export function App() {
  const [session, setSession] = useState<Session>(initialSession);
  const [stats, setStats] = useState<StatsView>("loading");
  const [save, setSave] = useState<SaveState>("idle");
  const [guide, setGuide] = useState(() => !loadGuideSeen(browserStore()));

  const storeRef = useRef(browserStore());
  const playerIdRef = useRef<string | null>(loadPlayerId(storeRef.current));
  const statsRef = useRef<StatsView>("loading");
  /** 가장 최근에 보낸 발급 요청의 번호. 늦게 도착한 예전 응답을 버리는 데 쓴다. */
  const requestRef = useRef(0);
  /** 지금 화면에 있는 판. */
  const runRef = useRef<IssuedRun | null>(session.phase === "ready" ? session.run : null);
  /** 화면에 있는 판이 탈출했으면 그 놓기 기록. 한 판에 한 번만 제출하고, 실패하면 다시 보내는 데 쓴다. */
  const escapedRef = useRef<{ runId: string; placements: Placement[] } | null>(null);
  /** 기기에 남은 결과를 다시 보내는 중인가. */
  const flushingRef = useRef(false);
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

  // 지난 접속에서 저장하지 못한 결과가 기기에 남아 있으면 다시 보낸다.
  const flushPending = useCallback(async () => {
    const store = storeRef.current;
    const playerId = playerIdRef.current;
    const pending = loadPendingResult(store);
    if (!playerId || !pending || flushingRef.current) return;
    // 화면에 있는 판의 결과는 submit이 맡는다.
    if (escapedRef.current?.runId === pending.runId) return;

    flushingRef.current = true;
    const result = await submitResult(pending.runId, playerId, pending.placements);
    flushingRef.current = false;

    if (result.ok) {
      clearPendingResult(store, pending.runId);
      if (playerIdRef.current === playerId) showStats(result.value.stats);
      return;
    }
    // 이미 저장됐거나(409) 서버가 받지 않는 결과(404, 422)는 다시 보내도 같다. 지운다.
    // 서버에 닿지 못했으면 남겨 두고 다음 기회에 다시 보낸다.
    if (!isRetryable(result)) clearPendingResult(store, pending.runId);
  }, [showStats]);

  const startRun = useCallback(async () => {
    const request = ++requestRef.current;
    runRef.current = null;
    escapedRef.current = null;
    setSession({ phase: "loading" });
    setSave("idle");

    const sentPlayerId = playerIdRef.current;
    const result = await issueRun(sentPlayerId);
    if (request !== requestRef.current) return;

    if (!result.ok) {
      const kind = result.kind === "network" ? "network" : result.code === "NO_ROOM" ? "no-room" : "server";
      setSession({ phase: "error", kind });
      // 내 기록도 읽지 못한 채다. "불러오는 중"으로 남겨 두지 않는다. 다음에 판을 받으면 다시 읽는다.
      if (statsRef.current === "loading") showStats("unavailable");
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

    // 기기에 남아 있던 예전 판은 Game이 새 판을 알려 올 때(handleProgress) 새 판으로 바뀐다.
    runRef.current = run;
    setSession({ phase: "ready", run, placements: [] });

    if (playerId !== sentPlayerId) {
      // 서버가 새 플레이어를 만들었다. 기록은 비어 있다.
      showStats(NO_STATS);
    } else if (typeof statsRef.current !== "object") {
      void loadStats(playerId);
    }
    // 서버에 닿았으니, 남아 있는 결과가 있으면 지금 다시 보낸다.
    void flushPending();
  }, [flushPending, loadStats, showStats]);

  const submit = useCallback(
    async (runId: string, placements: Placement[]) => {
      const store = storeRef.current;
      const playerId = playerIdRef.current;
      if (!playerId) return;
      setSave("saving");
      const result = await submitResult(runId, playerId, placements);
      const stillThisRun = runRef.current?.id === runId;

      if (result.ok) {
        clearPendingResult(store, runId);
        showStats(result.value.stats);
        if (stillThisRun) setSave("saved");
        return;
      }
      if (result.kind === "server" && result.code === "ALREADY_SAVED") {
        // 앞서 보낸 제출이 서버에는 닿았고 응답만 못 받은 경우다. 저장은 되어 있다.
        clearPendingResult(store, runId);
        if (stillThisRun) setSave("saved");
        const fresh = await fetchStats(playerId);
        if (fresh.ok) showStats(fresh.value);
        return;
      }
      // 다시 보낼 수 있는 실패면 결과를 기기에 남겨 둔다. 아니면 지운다.
      const retryable = isRetryable(result);
      if (!retryable) clearPendingResult(store, runId);
      if (stillThisRun) setSave(retryable ? "failed" : "rejected");
    },
    [showStats],
  );

  // Game이 판을 시작했을 때와 조각을 놓을 때마다 부른다.
  const handleProgress = useCallback(
    (placements: Placement[], status: RunStatus) => {
      const store = storeRef.current;
      const run = runRef.current;
      if (!run) return;

      if (status === "playing") {
        // 탭을 닫아도 이어 할 수 있게 놓을 때마다 저장한다(FR-020).
        saveCurrentRun(store, run, placements);
        return;
      }

      // 끝난 판은 이어 할 것이 없다.
      clearCurrentRun(store);
      if (status !== "escaped" || escapedRef.current?.runId === run.id) return; // 한 판에 한 번만 제출한다.
      escapedRef.current = { runId: run.id, placements };
      // 응답을 받기 전에 탭이 닫혀도 결과를 잃지 않게, 보내기 전에 먼저 남긴다. 저장되면 지운다.
      savePendingResult(store, run.id, placements);
      void submit(run.id, placements);
    },
    [submit],
  );

  const retrySave = useCallback(() => {
    const escaped = escapedRef.current;
    if (escaped) void submit(escaped.runId, escaped.placements);
  }, [submit]);

  const closeGuide = useCallback(() => {
    saveGuideSeen(storeRef.current);
    setGuide(false);
  }, []);

  // 접속했을 때 한 번: 이어 할 판이 없으면 새 판을 받고, 남아 있는 결과가 있으면 다시 보낸다.
  useEffect(() => {
    // 개발 모드(StrictMode)는 이 효과를 두 번 돌린다. 판을 두 번 받지 않게 한 번만 시작한다.
    if (startedRef.current) return;
    startedRef.current = true;

    const playerId = playerIdRef.current;
    if (runRef.current && playerId) {
      // 이어 하는 판은 서버 호출 없이 시작됐다. 내 기록만 읽어 온다.
      void loadStats(playerId);
      void flushPending();
    } else {
      // 새 판을 받은 뒤 startRun이 남은 결과를 다시 보낸다.
      void startRun();
    }
  }, [flushPending, loadStats, startRun]);

  if (session.phase === "ready") {
    return (
      <div className="app">
        <Game
          key={session.run.id}
          run={session.run}
          initialPlacements={session.placements}
          stats={stats}
          save={save}
          guide={guide}
          onProgress={handleProgress}
          onNewRun={startRun}
          onRetrySave={retrySave}
          onCloseGuide={closeGuide}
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
