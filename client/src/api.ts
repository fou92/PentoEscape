// 서버 API 호출. 약속은 specs/001-pento-escape-game/contracts/http-api.md에 있다.
//
// 화면과 API는 같은 주소에서 제공되므로 경로만 쓴다(/api/...).
// 실패는 예외로 던지지 않고 값으로 돌려준다. 네트워크 실패와 서버의 오류 응답을 구분한다.

import type { Cell, Laser, Placement, Room } from "../../shared/src/types.ts";
import { isUuid } from "./storage.ts";

export type Stats = {
  escapedTotal: number;
  escapedToday: number;
  bestPieceCount: number | null;
};

/** 서버가 발급한 판. */
export type IssuedRun = {
  id: string;
  seed: number;
  rulesVersion: number;
  room: Room;
};

export type IssueResponse = { playerId: string; run: IssuedRun };
export type ResultResponse = { saved: true; pieceCount: number; stats: Stats };

export type ApiFailure =
  /** 요청이 서버에 닿지 못했거나 응답이 오지 않았다. */
  | { ok: false; kind: "network" }
  /** 서버가 오류로 답했다. code는 서버의 오류 코드(없으면 "UNKNOWN"). */
  | { ok: false; kind: "server"; status: number; code: string };

export type ApiResult<T> = { ok: true; value: T } | ApiFailure;

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/** 응답을 이 시간 안에 받지 못하면 연결 실패로 본다. */
const TIMEOUT_MS = 10_000;

// ---------- 응답의 모양 확인 ----------
// 서버가 준 값도 쓰기 전에 모양을 본다. 깨진 값으로 판을 시작해 화면이 멈추는 일을 막는다.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function parseCell(value: unknown, width: number, height: number): Cell | null {
  if (!isRecord(value)) return null;
  const { x, y } = value;
  if (!isCount(x) || !isCount(y) || x >= width || y >= height) return null;
  return { x, y };
}

function parseLaser(value: unknown): Laser | null {
  if (!isRecord(value)) return null;
  const { x, y, dir } = value;
  if (typeof x !== "number" || !Number.isInteger(x)) return null;
  if (typeof y !== "number" || !Number.isInteger(y)) return null;
  if (dir !== "left" && dir !== "right" && dir !== "up" && dir !== "down") return null;
  return { x, y, dir };
}

function parseRoom(value: unknown): Room | null {
  if (!isRecord(value)) return null;
  const { width, height, rows, lasers } = value;
  if (!isCount(width) || !isCount(height) || width < 1 || height < 1 || width > 10 || height > 12) return null;
  if (!Array.isArray(rows) || rows.length !== height) return null;
  const pattern = new RegExp(`^[#.]{${width}}$`);
  if (!rows.every((row) => typeof row === "string" && pattern.test(row))) return null;
  const exit = parseCell(value.exit, width, height);
  const start = parseCell(value.start, width, height);
  if (!exit || !start) return null;
  if (!Array.isArray(lasers)) return null;
  const parsedLasers: Laser[] = [];
  for (const item of lasers) {
    const laser = parseLaser(item);
    if (!laser) return null;
    parsedLasers.push(laser);
  }
  return { width, height, rows: rows as string[], exit, start, lasers: parsedLasers };
}

/** 발급된 판의 모양을 확인한다. 깨져 있으면 null. 기기에 저장해 둔 판을 읽을 때도 쓴다. */
export function parseIssuedRun(value: unknown): IssuedRun | null {
  if (!isRecord(value)) return null;
  const { id, seed, rulesVersion } = value;
  if (!isUuid(id)) return null;
  if (!isCount(seed) || seed > 4294967295) return null;
  if (!isCount(rulesVersion)) return null;
  const room = parseRoom(value.room);
  if (!room) return null;
  return { id, seed, rulesVersion, room };
}

function parseStats(value: unknown): Stats | null {
  if (!isRecord(value)) return null;
  const { escapedTotal, escapedToday, bestPieceCount } = value;
  if (!isCount(escapedTotal) || !isCount(escapedToday)) return null;
  if (bestPieceCount !== null && !isCount(bestPieceCount)) return null;
  return { escapedTotal, escapedToday, bestPieceCount };
}

function parseIssueResponse(value: unknown): IssueResponse | null {
  if (!isRecord(value) || !isUuid(value.playerId)) return null;
  const run = parseIssuedRun(value.run);
  return run ? { playerId: value.playerId, run } : null;
}

function parseResultResponse(value: unknown): ResultResponse | null {
  if (!isRecord(value) || value.saved !== true || !isCount(value.pieceCount)) return null;
  const stats = parseStats(value.stats);
  return stats ? { saved: true, pieceCount: value.pieceCount, stats } : null;
}

// ---------- 요청 ----------

async function request<T>(
  fetcher: Fetcher,
  path: string,
  init: RequestInit,
  parse: (value: unknown) => T | null,
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetcher(path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    return { ok: false, kind: "network" };
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // JSON이 아닌 응답(중간 서버의 오류 페이지 등)은 아래에서 서버 오류로 다룬다.
  }

  if (!response.ok) {
    const code = isRecord(body) && isRecord(body.error) && typeof body.error.code === "string" ? body.error.code : "UNKNOWN";
    return { ok: false, kind: "server", status: response.status, code };
  }
  const value = parse(body);
  if (value === null) return { ok: false, kind: "server", status: response.status, code: "BAD_RESPONSE" };
  return { ok: true, value };
}

function postJson(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** 새 판을 발급받는다. playerId가 없으면 서버가 새 플레이어를 만든다. */
export function issueRun(playerId: string | null, fetcher: Fetcher = fetch): Promise<ApiResult<IssueResponse>> {
  return request(fetcher, "/api/runs", postJson(playerId ? { playerId } : {}), parseIssueResponse);
}

/** 탈출한 판의 놓기 기록을 제출한다. 조각 수와 탈출 여부는 보내지 않는다(서버가 재생해서 센다). */
export function submitResult(
  runId: string,
  playerId: string,
  placements: readonly Placement[],
  fetcher: Fetcher = fetch,
): Promise<ApiResult<ResultResponse>> {
  return request(fetcher, `/api/runs/${runId}/result`, postJson({ playerId, placements }), parseResultResponse);
}

/** 내 기록을 읽는다. */
export function fetchStats(playerId: string, fetcher: Fetcher = fetch): Promise<ApiResult<Stats>> {
  return request(fetcher, `/api/players/${playerId}/stats`, { method: "GET" }, parseStats);
}
