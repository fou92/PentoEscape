// 판을 발급할 때 방을 고르는 규칙.

import type { Room } from "../../shared/src/types.ts";

export type PooledRoom = { id: number; seed: number; room: Room };

type Row = { id: number; seed: number; layout: string };

function fromRow(row: Row): PooledRoom {
  // layout은 방 생성 스크립트가 넣은 값이다. 요청에서 온 값이 아니므로 여기서 다시 검사하지 않는다.
  return { id: row.id, seed: row.seed, room: JSON.parse(row.layout) as Room };
}

/** 발급 대상이 되는 방의 풀이 길이 하한. 예전 판 기록 때문에 지우지 못한 쉬운 방은 발급하지 않는다. */
export const MIN_SOLUTION_LENGTH = 5;

/**
 * 이 플레이어에게 줄 방을 고른다.
 * 1. 현재 규칙 버전의 방(풀이 길이 하한 이상) 가운데 이 플레이어가 받은 적 없는 방을 무작위로 하나.
 * 2. 그런 방이 없으면 이 플레이어가 받은 지 가장 오래된 방.
 * 3. 조건에 맞는 방이 하나도 없으면 null.
 */
export async function pickRoom(
  db: D1Database,
  playerId: string,
  rulesVersion: number,
): Promise<PooledRoom | null> {
  const unseen = await db
    .prepare(
      `SELECT id, seed, layout FROM rooms
       WHERE rules_version = ?
         AND solution_length >= ?
         AND id NOT IN (SELECT room_id FROM runs WHERE player_id = ?)
       ORDER BY RANDOM()
       LIMIT 1`,
    )
    .bind(rulesVersion, MIN_SOLUTION_LENGTH, playerId)
    .first<Row>();
  if (unseen) return fromRow(unseen);

  // 풀의 방을 모두 받았다. 방마다 마지막으로 받은 시각을 보고 그것이 가장 이른 방을 준다.
  const oldest = await db
    .prepare(
      `SELECT rooms.id AS id, rooms.seed AS seed, rooms.layout AS layout
       FROM rooms JOIN runs ON runs.room_id = rooms.id
       WHERE rooms.rules_version = ? AND rooms.solution_length >= ? AND runs.player_id = ?
       GROUP BY rooms.id
       ORDER BY MAX(runs.issued_at) ASC, rooms.id ASC
       LIMIT 1`,
    )
    .bind(rulesVersion, MIN_SOLUTION_LENGTH, playerId)
    .first<Row>();
  return oldest ? fromRow(oldest) : null;
}

/** 현재 규칙 버전에서 발급 가능한 방 수. */
export async function countRooms(db: D1Database, rulesVersion: number): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM rooms WHERE rules_version = ? AND solution_length >= ?")
    .bind(rulesVersion, MIN_SOLUTION_LENGTH)
    .first<{ n: number }>();
  return row?.n ?? 0;
}
