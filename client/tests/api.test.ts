import { describe, expect, it } from "vitest";
import { fetchStats, isRetryable, issueRun, submitResult } from "../src/api.ts";
import { parseIssuedRun } from "../src/parse.ts";
import { FIXTURE_ROOM, FIXTURE_SEED } from "../src/game/fixtureRoom.ts";

const PLAYER = "0b0f7a3e-6f0d-4c58-9d0a-3d2a4c1e9b11";
const RUN = "5a1c2c0e-2a57-4e0b-8f5c-0e6b0f3c9d21";
const run = { id: RUN, seed: FIXTURE_SEED, rulesVersion: 1, room: FIXTURE_ROOM };
const stats = { escapedTotal: 14, escapedToday: 3, bestPieceCount: 2 };

type Call = { path: string; init?: RequestInit };

// 정해 둔 응답을 돌려주는 가짜 fetch. 받은 요청을 calls에 적어 둔다.
function fakeFetch(status: number, body: unknown) {
  const calls: Call[] = [];
  const fetcher = async (path: string, init?: RequestInit) => {
    calls.push({ path, init });
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return new Response(text, { status });
  };
  return { fetcher, calls };
}

const failingFetch = async (): Promise<Response> => {
  throw new TypeError("Failed to fetch");
};

describe("판 발급", () => {
  it("playerId가 없으면 빈 객체를, 있으면 playerId를 보낸다", async () => {
    const first = fakeFetch(201, { playerId: PLAYER, run });
    expect(await issueRun(null, first.fetcher)).toEqual({ ok: true, value: { playerId: PLAYER, run } });
    expect(first.calls[0].path).toBe("/api/runs");
    expect(first.calls[0].init?.method).toBe("POST");
    expect(first.calls[0].init?.body).toBe("{}");

    const second = fakeFetch(201, { playerId: PLAYER, run });
    await issueRun(PLAYER, second.fetcher);
    expect(JSON.parse(String(second.calls[0].init?.body))).toEqual({ playerId: PLAYER });
  });

  it("네트워크 실패와 서버의 오류 응답을 구분한다", async () => {
    expect(await issueRun(null, failingFetch)).toEqual({ ok: false, kind: "network" });

    const noRoom = fakeFetch(503, { error: { code: "NO_ROOM", message: "방이 없습니다." } });
    expect(await issueRun(null, noRoom.fetcher)).toEqual({ ok: false, kind: "server", status: 503, code: "NO_ROOM" });
  });

  it("JSON이 아닌 오류 응답은 코드 UNKNOWN으로 돌려준다", async () => {
    const gateway = fakeFetch(502, "<html>Bad Gateway</html>");
    expect(await issueRun(null, gateway.fetcher)).toEqual({ ok: false, kind: "server", status: 502, code: "UNKNOWN" });
  });

  it("모양이 깨진 응답으로는 판을 시작하지 않는다", async () => {
    const broken = [
      {},
      { playerId: PLAYER },
      { playerId: "me", run },
      { playerId: PLAYER, run: { ...run, id: "1" } },
      { playerId: PLAYER, run: { ...run, seed: -1 } },
      { playerId: PLAYER, run: { ...run, room: { ...FIXTURE_ROOM, rows: FIXTURE_ROOM.rows.slice(1) } } },
      { playerId: PLAYER, run: { ...run, room: { ...FIXTURE_ROOM, exit: { x: 99, y: 0 } } } },
      { playerId: PLAYER, run: { ...run, room: { ...FIXTURE_ROOM, lasers: [{ x: 0, y: 0, dir: "north" }] } } },
      // 발사기가 방에서 한 칸보다 멀리 떨어져 있다.
      { playerId: PLAYER, run: { ...run, room: { ...FIXTURE_ROOM, lasers: [{ x: -2, y: 0, dir: "right" }] } } },
      { playerId: PLAYER, run: { ...run, room: { ...FIXTURE_ROOM, lasers: [{ x: 0, y: 99, dir: "up" }] } } },
    ];
    for (const body of broken) {
      const { fetcher } = fakeFetch(201, body);
      expect(await issueRun(null, fetcher)).toEqual({ ok: false, kind: "server", status: 201, code: "BAD_RESPONSE" });
    }
  });
});

describe("발급된 판의 모양 확인", () => {
  it("올바른 판은 그대로 돌려준다", () => {
    expect(parseIssuedRun(run)).toEqual(run);
  });

  it("레이저가 있는 판도 그대로 돌려준다. 발사기는 방 안이나 방 바로 바깥에 있다 (US4)", () => {
    const lasers = [
      { x: -1, y: 2, dir: "right" },
      { x: FIXTURE_ROOM.width, y: 3, dir: "left" },
      { x: 4, y: FIXTURE_ROOM.height, dir: "up" },
      { x: 0, y: 0, dir: "down" },
    ];
    const laserRun = { ...run, room: { ...FIXTURE_ROOM, lasers } };
    expect(parseIssuedRun(laserRun)).toEqual(laserRun);
  });

  it("모르는 필드는 버린다", () => {
    expect(parseIssuedRun({ ...run, solution: [{ slot: 0, rot: 0, x: 0 }] })).toEqual(run);
  });

  it("깨진 값은 null이다", () => {
    expect(parseIssuedRun(null)).toBeNull();
    expect(parseIssuedRun("run")).toBeNull();
    expect(parseIssuedRun({ ...run, rulesVersion: "1" })).toBeNull();
    expect(parseIssuedRun({ ...run, room: { ...FIXTURE_ROOM, width: 7 } })).toBeNull();
    expect(parseIssuedRun({ ...run, room: { ...FIXTURE_ROOM, start: null } })).toBeNull();
  });
});

describe("결과 제출", () => {
  const placements = [{ slot: 2, rot: 0, x: 4 } as const];

  it("playerId와 놓기 기록만 보낸다 (조각 수와 탈출 여부는 보내지 않는다)", async () => {
    const { fetcher, calls } = fakeFetch(200, { saved: true, pieceCount: 1, stats });
    const result = await submitResult(RUN, PLAYER, placements, fetcher);
    expect(result).toEqual({ ok: true, value: { saved: true, pieceCount: 1, stats } });
    expect(calls[0].path).toBe(`/api/runs/${RUN}/result`);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ playerId: PLAYER, placements });
  });

  it("거부되면 서버의 오류 코드를 돌려준다", async () => {
    const { fetcher } = fakeFetch(422, { error: { code: "NOT_ESCAPED", message: "" } });
    expect(await submitResult(RUN, PLAYER, placements, fetcher)).toEqual({
      ok: false,
      kind: "server",
      status: 422,
      code: "NOT_ESCAPED",
    });
  });

  it("네트워크가 끊겨 있으면 network 실패다", async () => {
    expect(await submitResult(RUN, PLAYER, placements, failingFetch)).toEqual({ ok: false, kind: "network" });
  });
});

describe("다시 보낼 수 있는 실패인가", () => {
  it("서버에 닿지 못했거나 5xx면 다시 보낼 수 있다", () => {
    expect(isRetryable({ ok: false, kind: "network" })).toBe(true);
    expect(isRetryable({ ok: false, kind: "server", status: 500, code: "INTERNAL" })).toBe(true);
    expect(isRetryable({ ok: false, kind: "server", status: 502, code: "UNKNOWN" })).toBe(true);
    expect(isRetryable({ ok: false, kind: "server", status: 503, code: "UNKNOWN" })).toBe(true);
  });

  it("4xx는 다시 보내도 같은 답이므로 다시 보내지 않는다", () => {
    for (const [status, code] of [
      [400, "INVALID_BODY"],
      [404, "RUN_NOT_FOUND"],
      [409, "ALREADY_SAVED"],
      [422, "NOT_ESCAPED"],
      [422, "RULES_VERSION_MISMATCH"],
    ] as const) {
      expect(isRetryable({ ok: false, kind: "server", status, code })).toBe(false);
    }
  });
});

describe("내 기록 조회", () => {
  it("숫자 셋을 돌려준다", async () => {
    const { fetcher, calls } = fakeFetch(200, stats);
    expect(await fetchStats(PLAYER, fetcher)).toEqual({ ok: true, value: stats });
    expect(calls[0].path).toBe(`/api/players/${PLAYER}/stats`);
    expect(calls[0].init?.method).toBe("GET");
  });

  it("탈출한 판이 없으면 bestPieceCount는 null이다", async () => {
    const empty = { escapedTotal: 0, escapedToday: 0, bestPieceCount: null };
    expect(await fetchStats(PLAYER, fakeFetch(200, empty).fetcher)).toEqual({ ok: true, value: empty });
  });

  it("모양이 깨진 응답은 실패다", async () => {
    const { fetcher } = fakeFetch(200, { escapedTotal: "14" });
    expect((await fetchStats(PLAYER, fetcher)).ok).toBe(false);
  });
});
