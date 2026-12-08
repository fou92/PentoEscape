// 밖에서 온 값의 모양 확인. 서버의 응답과 기기 저장소에서 읽은 값에 쓴다.
// 깨진 값으로 판을 시작해 화면이 멈추는 일을 막는다. 모양이 맞지 않으면 null을 돌려준다.

import type { Cell, Laser, Placement, Room } from "../../shared/src/types.ts";

/** 서버가 발급한 판. */
export type IssuedRun = {
  id: string;
  seed: number;
  rulesVersion: number;
  room: Room;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 0 이상의 정수. */
export function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function parseCell(value: unknown, width: number, height: number): Cell | null {
  if (!isRecord(value)) return null;
  const { x, y } = value;
  if (!isCount(x) || !isCount(y) || x >= width || y >= height) return null;
  return { x, y };
}

// 발사기는 방 안이거나 방 바로 바깥(한 칸)에 있다.
function parseLaser(value: unknown, width: number, height: number): Laser | null {
  if (!isRecord(value)) return null;
  const { x, y, dir } = value;
  if (typeof x !== "number" || !Number.isInteger(x) || x < -1 || x > width) return null;
  if (typeof y !== "number" || !Number.isInteger(y) || y < -1 || y > height) return null;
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
    const laser = parseLaser(item, width, height);
    if (!laser) return null;
    parsedLasers.push(laser);
  }
  return { width, height, rows: rows as string[], exit, start, lasers: parsedLasers };
}

/** 발급된 판. */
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

/** 놓기 기록. 각 놓기의 자리(0~2), 회전(0~3), 열(0 이상 방 너비 미만)을 본다. */
export function parsePlacements(value: unknown, roomWidth: number): Placement[] | null {
  if (!Array.isArray(value)) return null;
  const placements: Placement[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const { slot, rot, x } = item;
    if (slot !== 0 && slot !== 1 && slot !== 2) return null;
    if (rot !== 0 && rot !== 1 && rot !== 2 && rot !== 3) return null;
    if (!isCount(x) || x >= roomWidth) return null;
    placements.push({ slot, rot, x });
  }
  return placements;
}
