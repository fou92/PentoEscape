// 요청으로 들어온 값의 검사.
//
// 브라우저가 보낸 값은 믿지 않는다. 형과 범위를 모두 확인하고, 확인한 필드만 담은 새 값을 돌려준다.
// 그래서 요청에 모르는 필드(예: pieceCount)가 섞여 있어도 뒤의 코드에는 전달되지 않는다.

import type { Placement, Rot, Slot } from "../../shared/src/types.ts";

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

/** 놓기 기록의 최대 길이. 가장 큰 방(10×12 = 120칸)에 5칸짜리 조각은 24개까지만 들어간다. */
export const MAX_PLACEMENTS = 24;
/** 방의 최대 가로 칸 수. x는 이보다 작아야 한다. */
const MAX_WIDTH = 10;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** 서버가 crypto.randomUUID()로 만드는 것과 같은 모양(소문자)인가. */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 판 발급 요청의 본문. playerId는 없어도 된다. */
export function parseIssueBody(body: unknown): Parsed<{ playerId: string | null }> {
  if (!isRecord(body)) return { ok: false, message: "본문은 JSON 객체여야 합니다." };
  if (body.playerId === undefined) return { ok: true, value: { playerId: null } };
  if (!isUuid(body.playerId)) return { ok: false, message: "playerId의 형식이 잘못되었습니다." };
  return { ok: true, value: { playerId: body.playerId } };
}

function parsePlacement(value: unknown): Placement | null {
  if (!isRecord(value)) return null;
  const { slot, rot, x } = value;
  if (slot !== 0 && slot !== 1 && slot !== 2) return null;
  if (rot !== 0 && rot !== 1 && rot !== 2 && rot !== 3) return null;
  if (typeof x !== "number" || !Number.isInteger(x) || x < 0 || x >= MAX_WIDTH) return null;
  return { slot: slot as Slot, rot: rot as Rot, x };
}

/** 결과 제출 요청의 본문. */
export function parseResultBody(body: unknown): Parsed<{ playerId: string; placements: Placement[] }> {
  if (!isRecord(body)) return { ok: false, message: "본문은 JSON 객체여야 합니다." };
  if (!isUuid(body.playerId)) return { ok: false, message: "playerId의 형식이 잘못되었습니다." };

  const raw = body.placements;
  if (!Array.isArray(raw)) return { ok: false, message: "placements는 배열이어야 합니다." };
  if (raw.length < 1 || raw.length > MAX_PLACEMENTS) {
    return { ok: false, message: `placements의 길이는 1~${MAX_PLACEMENTS}이어야 합니다.` };
  }

  const placements: Placement[] = [];
  for (let i = 0; i < raw.length; i++) {
    const placement = parsePlacement(raw[i]);
    if (!placement) return { ok: false, message: `placements[${i}]의 값이 잘못되었습니다.` };
    placements.push(placement);
  }
  return { ok: true, value: { playerId: body.playerId, placements } };
}
