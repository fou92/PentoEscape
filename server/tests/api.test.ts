import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RULES_VERSION } from "../../shared/src/run.ts";
import { handle, MAX_BODY_BYTES } from "../src/handler.ts";
import { kstDayStart } from "../src/stats.ts";
import {
  applySchema,
  clearTables,
  createTestEnv,
  insertRooms,
  makeLaserTestRoom,
  makeTestRooms,
} from "./helpers/testEnv.ts";
import type { TestRoom } from "./helpers/testEnv.ts";

// 서버의 handle()에 Request를 직접 넘겨 확인한다. DB는 로컬 D1(메모리)이고 실제 스키마 파일을 적용한다.
// 표의 대응: specs/001-pento-escape-game/contracts/http-api.md "인수 시나리오와의 대응"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ZERO_STATS = { escapedTotal: 0, escapedToday: 0, bestPieceCount: null };

// 2026-12-07 12:00 (한국 시간)
const NOON = Date.UTC(2026, 11, 7, 3, 0, 0);

let env: Env;
let dispose: () => Promise<void>;
let pool: TestRoom[];
let clock = NOON;

type Reply = { status: number; body: any; headers: Headers };

async function call(method: string, path: string, body?: unknown, rawBody?: string): Promise<Reply> {
  const init: RequestInit = { method };
  if (rawBody !== undefined) init.body = rawBody;
  else if (body !== undefined) init.body = JSON.stringify(body);
  if (init.body !== undefined) init.headers = { "Content-Type": "application/json" };
  // 요청마다 시계를 1ms씩 보낸다. 발급 시각이 서로 달라야 "가장 오래된 방"을 가릴 수 있다.
  clock += 1;
  const response = await handle(new Request(`http://test.local${path}`, init), env, () => clock);
  return { status: response.status, body: await response.json(), headers: response.headers };
}

const issue = (playerId?: string) => call("POST", "/api/runs", playerId ? { playerId } : {});
const submit = (runId: string, body: unknown) => call("POST", `/api/runs/${runId}/result`, body);
const stats = (playerId: string) => call("GET", `/api/players/${playerId}/stats`);

// 발급받은 방의 풀이를 시험용 방 목록에서 찾는다.
function solutionFor(run: { seed: number }) {
  const found = pool.find((r) => r.seed === run.seed);
  if (!found) throw new Error("발급된 방이 시험용 방 목록에 없다");
  return found.solution;
}

// 판을 하나 받아 풀이를 그대로 제출한다.
async function escapeOnce(playerId?: string) {
  const issued = await issue(playerId);
  expect(issued.status).toBe(201);
  const solution = solutionFor(issued.body.run);
  const saved = await submit(issued.body.run.id, { playerId: issued.body.playerId, placements: solution });
  return { issued: issued.body, solution, saved };
}

beforeAll(async () => {
  ({ env, dispose } = await createTestEnv());
  await applySchema(env.DB);
  pool = makeTestRooms(3);
});

afterAll(async () => {
  await dispose();
});

beforeEach(async () => {
  clock = NOON;
  await clearTables(env.DB);
  await insertRooms(env.DB, pool);
});

describe("POST /api/runs — 새 판 발급", () => {
  it("playerId 없이 발급하면 새 플레이어가 생기고 판이 시작된다 (US2-1)", async () => {
    const { status, body } = await issue();
    expect(status).toBe(201);
    expect(body.playerId).toMatch(UUID);
    expect(body.run.id).toMatch(UUID);
    expect(body.run.rulesVersion).toBe(RULES_VERSION);
    expect(Object.keys(body).sort()).toEqual(["playerId", "run"]);
    expect(Object.keys(body.run).sort()).toEqual(["id", "room", "rulesVersion", "seed"]);

    // 방은 풀에 넣은 방 그대로다.
    const source = pool.find((r) => r.seed === body.run.seed);
    expect(body.run.room).toEqual(source?.room);

    const player = await env.DB.prepare("SELECT id, created_at FROM players").all();
    expect(player.results).toEqual([{ id: body.playerId, created_at: clock }]);
    const run = await env.DB.prepare("SELECT id, player_id, status, issued_at, piece_count FROM runs").all();
    expect(run.results).toEqual([
      { id: body.run.id, player_id: body.playerId, status: "issued", issued_at: clock, piece_count: null },
    ]);
  });

  it("풀이는 응답에 넣지 않는다", async () => {
    const { body } = await issue();
    expect(JSON.stringify(body)).not.toContain("solution");
  });

  it("아는 playerId로 발급하면 그 플레이어의 판이 된다", async () => {
    const first = await issue();
    const second = await issue(first.body.playerId);
    expect(second.status).toBe(201);
    expect(second.body.playerId).toBe(first.body.playerId);
    const players = await env.DB.prepare("SELECT COUNT(*) AS n FROM players").first<{ n: number }>();
    expect(players?.n).toBe(1);
  });

  it("서버가 모르는 playerId면 새 플레이어를 만들고, 보내온 값은 쓰지 않는다", async () => {
    const unknown = "11111111-2222-4333-8444-555555555555";
    const { status, body } = await issue(unknown);
    expect(status).toBe(201);
    expect(body.playerId).toMatch(UUID);
    expect(body.playerId).not.toBe(unknown);
  });

  it("연달아 발급한 방이 서로 다르다 (US2-2, FR-005)", async () => {
    const first = await issue();
    const playerId = first.body.playerId;
    const second = await issue(playerId);
    const third = await issue(playerId);
    const seeds = [first, second, third].map((r) => r.body.run.seed);
    expect(new Set(seeds).size).toBe(3);
    const layouts = [first, second, third].map((r) => JSON.stringify(r.body.run.room));
    expect(new Set(layouts).size).toBe(3);
  });

  it("풀의 방을 모두 받으면 받은 지 가장 오래된 방을 다시 준다", async () => {
    const first = await issue();
    const playerId = first.body.playerId;
    const second = await issue(playerId);
    await issue(playerId);
    const fourth = await issue(playerId);
    const fifth = await issue(playerId);
    expect(fourth.status).toBe(201);
    expect(fourth.body.run.seed).toBe(first.body.run.seed);
    expect(fifth.body.run.seed).toBe(second.body.run.seed);
    // 같은 방이어도 판은 새 판이다.
    expect(fourth.body.run.id).not.toBe(first.body.run.id);
  });

  it("다른 플레이어가 받은 방은 내 차례에 영향을 주지 않는다", async () => {
    const other = await issue();
    await issue(other.body.playerId);
    await issue(other.body.playerId);
    const mine = await issue();
    const playerId = mine.body.playerId;
    const seeds = [mine, await issue(playerId), await issue(playerId)].map((r) => r.body.run.seed);
    expect(new Set(seeds).size).toBe(3);
  });

  it("방이 없으면 503 NO_ROOM이고 플레이어도 만들지 않는다", async () => {
    await clearTables(env.DB);
    const { status, body } = await issue();
    expect(status).toBe(503);
    expect(body.error.code).toBe("NO_ROOM");
    const players = await env.DB.prepare("SELECT COUNT(*) AS n FROM players").first<{ n: number }>();
    expect(players?.n).toBe(0);
  });

  it("다른 규칙 버전의 방만 있으면 503 NO_ROOM이다", async () => {
    await clearTables(env.DB);
    await insertRooms(env.DB, pool, RULES_VERSION + 1);
    const { status, body } = await issue();
    expect(status).toBe(503);
    expect(body.error.code).toBe("NO_ROOM");
  });

  it.each([
    ["UUID가 아닌 playerId", JSON.stringify({ playerId: "me" })],
    ["본문이 배열", "[]"],
    ["깨진 JSON", "{ playerId: "],
    ["빈 본문", ""],
  ])("400 INVALID_BODY: %s", async (_name, raw) => {
    const { status, body } = await call("POST", "/api/runs", undefined, raw);
    expect(status).toBe(400);
    expect(body.error.code).toBe("INVALID_BODY");
    expect(typeof body.error.message).toBe("string");
    const runs = await env.DB.prepare("SELECT COUNT(*) AS n FROM runs").first<{ n: number }>();
    expect(runs?.n).toBe(0);
  });
});

describe("POST /api/runs/:runId/result — 탈출 결과 제출", () => {
  it("풀이를 그대로 제출하면 저장되고, 조각 수는 서버가 센 값이다 (US2-4)", async () => {
    const { issued, solution, saved } = await escapeOnce();
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({
      saved: true,
      pieceCount: solution.length,
      stats: { escapedTotal: 1, escapedToday: 1, bestPieceCount: solution.length },
    });

    const row = await env.DB.prepare("SELECT status, escaped_at, piece_count, placements FROM runs WHERE id = ?")
      .bind(issued.run.id)
      .first();
    expect(row).toEqual({
      status: "escaped",
      escaped_at: clock,
      piece_count: solution.length,
      placements: JSON.stringify(solution),
    });
  });

  it("탈출할 때마다 내 기록이 1씩 늘고, 가장 적게 쓴 조각 수가 남는다 (US2-5)", async () => {
    const first = await escapeOnce();
    const playerId = first.issued.playerId;
    const second = await escapeOnce(playerId);
    const third = await escapeOnce(playerId);
    expect(second.saved.body.stats.escapedTotal).toBe(2);
    expect(third.saved.body.stats.escapedTotal).toBe(3);
    expect(third.saved.body.stats.escapedToday).toBe(3);
    const best = Math.min(first.solution.length, second.solution.length, third.solution.length);
    expect(third.saved.body.stats.bestPieceCount).toBe(best);
    expect((await stats(playerId)).body).toEqual(third.saved.body.stats);
  });

  it("본문에 조각 수를 속여 넣어도 무시한다 (SC-007)", async () => {
    const issued = await issue();
    const solution = solutionFor(issued.body.run);
    const saved = await submit(issued.body.run.id, {
      playerId: issued.body.playerId,
      placements: solution,
      pieceCount: 1,
      escaped: true,
      stats: { escapedTotal: 999 },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.pieceCount).toBe(solution.length);
    expect(saved.body.stats).toEqual({ escapedTotal: 1, escapedToday: 1, bestPieceCount: solution.length });
  });

  it("탈출에 이르지 않는 기록은 422 NOT_ESCAPED이고 아무것도 저장하지 않는다 (US2-7)", async () => {
    const issued = await issue();
    const { playerId, run } = issued.body;
    const solution = solutionFor(run);

    // 풀이의 앞부분만: 끝까지 탈출하지 못한다.
    const partial = await submit(run.id, { playerId, placements: solution.slice(0, -1) });
    expect(partial.status).toBe(422);
    expect(partial.body.error.code).toBe("NOT_ESCAPED");

    // 풀이 뒤에 놓기를 하나 더: 탈출한 뒤에는 놓을 수 없다.
    const extra = await submit(run.id, { playerId, placements: [...solution, solution[0]] });
    expect(extra.status).toBe(422);
    expect(extra.body.error.code).toBe("NOT_ESCAPED");

    // 방 밖으로 나가는 열
    const outside = await submit(run.id, { playerId, placements: [{ slot: 0, rot: 0, x: 9 }, ...solution] });
    expect(outside.status).toBe(422);

    expect((await stats(playerId)).body).toEqual(ZERO_STATS);
    const row = await env.DB.prepare("SELECT status, piece_count FROM runs WHERE id = ?").bind(run.id).first();
    expect(row).toEqual({ status: "issued", piece_count: null });

    // 거부된 뒤에도 올바른 기록은 받는다.
    const ok = await submit(run.id, { playerId, placements: solution });
    expect(ok.status).toBe(200);
  });

  it("같은 판을 다시 제출하면 409 ALREADY_SAVED이고 내 기록은 그대로다 (US2-8)", async () => {
    const { issued, solution, saved } = await escapeOnce();
    const again = await submit(issued.run.id, { playerId: issued.playerId, placements: solution });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("ALREADY_SAVED");
    expect((await stats(issued.playerId)).body).toEqual(saved.body.stats);
  });

  it("같은 제출이 동시에 두 번 와도 한 번만 저장된다", async () => {
    const issued = await issue();
    const { playerId, run } = issued.body;
    const body = { playerId, placements: solutionFor(run) };
    const replies = await Promise.all([submit(run.id, body), submit(run.id, body)]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await stats(playerId)).body.escapedTotal).toBe(1);
  });

  it("없는 판과 남의 판은 똑같이 404 RUN_NOT_FOUND다 (US2-8)", async () => {
    const mine = await issue();
    const other = await issue();
    const solution = solutionFor(mine.body.run);

    const missing = await submit(crypto.randomUUID(), { playerId: mine.body.playerId, placements: solution });
    const notMine = await submit(mine.body.run.id, { playerId: other.body.playerId, placements: solution });
    const notUuid = await submit("1", { playerId: mine.body.playerId, placements: solution });

    for (const reply of [missing, notMine, notUuid]) {
      expect(reply.status).toBe(404);
      expect(reply.body.error.code).toBe("RUN_NOT_FOUND");
    }
    expect(notMine.body).toEqual(missing.body);
    expect((await stats(mine.body.playerId)).body).toEqual(ZERO_STATS);
    expect((await stats(other.body.playerId)).body).toEqual(ZERO_STATS);
  });

  it("규칙 버전이 다른 방의 판은 422 RULES_VERSION_MISMATCH다", async () => {
    const issued = await issue();
    const { playerId, run } = issued.body;
    await env.DB.prepare("UPDATE rooms SET rules_version = ? WHERE seed = ?")
      .bind(RULES_VERSION + 1, run.seed)
      .run();
    const reply = await submit(run.id, { playerId, placements: solutionFor(run) });
    expect(reply.status).toBe(422);
    expect(reply.body.error.code).toBe("RULES_VERSION_MISMATCH");
    expect((await stats(playerId)).body).toEqual(ZERO_STATS);
  });

  it.each([
    ["placements가 배열이 아님", (playerId: string) => ({ playerId, placements: "x" })],
    ["빈 placements", (playerId: string) => ({ playerId, placements: [] })],
    ["rot 9", (playerId: string) => ({ playerId, placements: [{ slot: 0, rot: 9, x: 0 }] })],
    ["playerId 없음", () => ({ placements: [{ slot: 0, rot: 0, x: 0 }] })],
  ])("400 INVALID_BODY: %s", async (_name, makeBody) => {
    const issued = await issue();
    const reply = await submit(issued.body.run.id, makeBody(issued.body.playerId));
    expect(reply.status).toBe(400);
    expect(reply.body.error.code).toBe("INVALID_BODY");
    expect((await stats(issued.body.playerId)).body).toEqual(ZERO_STATS);
  });
});

describe("레이저가 있는 판 (User Story 4)", () => {
  const laserRoom = makeLaserTestRoom();

  // 풀에 레이저 방 하나만 둔다. 발급되는 방은 언제나 이 방이다.
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM rooms").run();
    await insertRooms(env.DB, [laserRoom]);
  });

  it("발급된 방에 레이저가 들어 있고, DB의 has_laser는 1이다", async () => {
    const { status, body } = await issue();
    expect(status).toBe(201);
    expect(body.run.room.lasers).toEqual(laserRoom.room.lasers);
    expect(body.run.room.lasers.length).toBeGreaterThanOrEqual(1);
    const row = await env.DB.prepare("SELECT has_laser FROM rooms WHERE seed = ?").bind(laserRoom.seed).first();
    expect(row).toEqual({ has_laser: 1 });
  });

  it("풀이를 제출하면 다른 판과 똑같이 저장된다", async () => {
    const issued = await issue();
    const { playerId, run } = issued.body;
    const saved = await submit(run.id, { playerId, placements: laserRoom.solution });
    expect(saved.status).toBe(200);
    expect(saved.body.pieceCount).toBe(laserRoom.solution.length);
    expect(saved.body.stats).toEqual({
      escapedTotal: 1,
      escapedToday: 1,
      bestPieceCount: laserRoom.solution.length,
    });
  });

  it("광선을 지나가야만 탈출하는 기록은 422 NOT_ESCAPED다 (서버도 레이저 규칙으로 확인한다)", async () => {
    const issued = await issue();
    const { playerId, run } = issued.body;
    const cheated = await submit(run.id, { playerId, placements: laserRoom.solutionWithoutLaser });
    expect(cheated.status).toBe(422);
    expect(cheated.body.error.code).toBe("NOT_ESCAPED");
    expect((await stats(playerId)).body).toEqual(ZERO_STATS);
  });
});

describe("GET /api/players/:playerId/stats — 내 기록", () => {
  it("발급만 받고 제출하지 않은 판은 반영되지 않는다 (Edge Case)", async () => {
    const issued = await issue();
    await issue(issued.body.playerId);
    const reply = await stats(issued.body.playerId);
    expect(reply.status).toBe(200);
    expect(reply.body).toEqual(ZERO_STATS);
  });

  it("모르는 playerId에도 200과 0으로 채운 값을 준다", async () => {
    const reply = await stats(crypto.randomUUID());
    expect(reply.status).toBe(200);
    expect(reply.body).toEqual(ZERO_STATS);
  });

  it("UUID 형식이 아니면 400 INVALID_ID다", async () => {
    const reply = await stats("me");
    expect(reply.status).toBe(400);
    expect(reply.body.error.code).toBe("INVALID_ID");
  });

  it("남의 기록은 내 기록에 섞이지 않는다", async () => {
    const mine = await escapeOnce();
    const other = await escapeOnce();
    expect((await stats(mine.issued.playerId)).body.escapedTotal).toBe(1);
    expect((await stats(other.issued.playerId)).body.escapedTotal).toBe(1);
  });

  it("한국 시간 자정을 넘기면 오늘 탈출한 판 수가 0부터 다시 센다", async () => {
    // 한국 시간 12월 7일 23:59:50
    clock = Date.UTC(2026, 11, 7, 14, 59, 50);
    const first = await escapeOnce();
    const playerId = first.issued.playerId;
    expect(first.saved.body.stats).toMatchObject({ escapedTotal: 1, escapedToday: 1 });

    // 한국 시간 12월 8일 00:00:00
    clock = Date.UTC(2026, 11, 7, 15, 0, 0) - 1;
    expect((await stats(playerId)).body).toMatchObject({ escapedTotal: 1, escapedToday: 0 });

    const second = await escapeOnce(playerId);
    expect(second.saved.body.stats).toMatchObject({ escapedTotal: 2, escapedToday: 1 });
  });

  it("kstDayStart는 한국 시간 0시를 준다", () => {
    const midnight = Date.UTC(2026, 11, 6, 15, 0, 0); // 한국 시간 12월 7일 00:00
    expect(kstDayStart(midnight)).toBe(midnight);
    expect(kstDayStart(midnight - 1)).toBe(midnight - 24 * 60 * 60 * 1000);
    expect(kstDayStart(midnight + 1)).toBe(midnight);
    expect(kstDayStart(NOON)).toBe(midnight);
    expect(kstDayStart(midnight + 24 * 60 * 60 * 1000 - 1)).toBe(midnight);
  });
});

describe("GET /api/health — 상태 확인", () => {
  it("DB에 닿으면 규칙 버전과 방 수를 준다", async () => {
    const reply = await call("GET", "/api/health");
    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({ ok: true, db: true, rulesVersion: RULES_VERSION, roomPool: pool.length });
  });

  it("방 수는 현재 규칙 버전에서 풀이 길이 하한 이상인 방만 센다", async () => {
    await clearTables(env.DB);
    await insertRooms(env.DB, pool.slice(0, 1));
    await insertRooms(env.DB, pool.slice(1, 2), RULES_VERSION + 1);
    // 풀이 길이가 하한(5) 미만인 예전 쉬운 방은 발급도 되지 않고 방 수에도 세지 않는다.
    const shortRoom = { ...pool[2], solution: pool[2].solution.slice(0, 3) };
    await insertRooms(env.DB, [shortRoom]);
    expect((await call("GET", "/api/health")).body.roomPool).toBe(1);
    const issued = await issue();
    expect(issued.status).toBe(201);
    expect(issued.body.run.seed).toBe(pool[0].seed);
  });
});

describe("공통 규칙", () => {
  it("없는 경로는 404 NOT_FOUND다", async () => {
    for (const path of ["/api", "/api/", "/api/nope", "/api/runs/1", "/api/runs/1/result/x", "/api/players/1"]) {
      const reply = await call("GET", path);
      expect(reply.status, path).toBe(404);
      expect(reply.body.error.code).toBe("NOT_FOUND");
    }
  });

  it("경로는 맞지만 메서드가 다르면 405 METHOD_NOT_ALLOWED다", async () => {
    const id = crypto.randomUUID();
    const cases: [string, string][] = [
      ["GET", "/api/runs"],
      ["DELETE", "/api/runs"],
      ["GET", `/api/runs/${id}/result`],
      ["POST", `/api/players/${id}/stats`],
      ["POST", "/api/health"],
    ];
    for (const [method, path] of cases) {
      const reply = await call(method, path, method === "GET" ? undefined : {});
      expect(reply.status, `${method} ${path}`).toBe(405);
      expect(reply.body.error.code).toBe("METHOD_NOT_ALLOWED");
    }
  });

  it("본문이 10KB를 넘으면 413 BODY_TOO_LARGE다", async () => {
    const issued = await issue();
    const big = JSON.stringify({ playerId: issued.body.playerId, placements: [], pad: "x".repeat(MAX_BODY_BYTES) });
    for (const path of ["/api/runs", `/api/runs/${issued.body.run.id}/result`]) {
      const reply = await call("POST", path, undefined, big);
      expect(reply.status).toBe(413);
      expect(reply.body.error.code).toBe("BODY_TOO_LARGE");
    }
  });

  it("10KB 이하의 본문은 크기 때문에 거부되지 않는다", async () => {
    const pad = "x".repeat(MAX_BODY_BYTES - 20);
    const raw = JSON.stringify({ pad });
    expect(new TextEncoder().encode(raw).length).toBeLessThanOrEqual(MAX_BODY_BYTES);
    const reply = await call("POST", "/api/runs", undefined, raw);
    expect(reply.status).toBe(201);
  });

  it("응답은 JSON이고 저장해 두고 다시 쓰지 않게 한다", async () => {
    const reply = await issue();
    expect(reply.headers.get("Content-Type")).toContain("application/json");
    expect(reply.headers.get("Cache-Control")).toBe("no-store");
    // 다른 출처의 요청을 허용하는 헤더는 보내지 않는다.
    expect(reply.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});

describe("DB에 닿지 않을 때", () => {
  // 어떤 질의든 실패하는 가짜 DB
  const brokenEnv = {
    DB: {
      prepare() {
        throw new Error("SECRET-SQL-DETAIL: no such table rooms");
      },
    },
  } as unknown as Env;

  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    logged = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    logged.mockRestore();
  });

  it("상태 확인은 503과 ok: false를 준다", async () => {
    const response = await handle(new Request("http://test.local/api/health"), brokenEnv);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, db: false });
  });

  it("다른 요청은 500 INTERNAL이고 내부 정보를 응답에 넣지 않는다", async () => {
    const response = await handle(
      new Request("http://test.local/api/runs", { method: "POST", body: "{}" }),
      brokenEnv,
    );
    expect(response.status).toBe(500);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("INTERNAL");
    expect(text).not.toContain("SECRET");
    expect(text).not.toContain("rooms");
    // 자세한 내용은 서버 로그에 남는다.
    expect(logged).toHaveBeenCalled();
  });
});
