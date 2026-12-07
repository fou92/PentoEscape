import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getPlatformProxy } from "wrangler";
import { generateRoom, shapeHash } from "../../../shared/src/generator.ts";
import { RULES_VERSION } from "../../../shared/src/run.ts";
import { solve } from "../../../shared/src/solver.ts";
import type { Placement, Room } from "../../../shared/src/types.ts";

// 테스트에서 쓸 로컬 D1을 얻는다.
// wrangler의 getPlatformProxy는 wrangler.jsonc의 바인딩(env.DB)을 Node 안에서 흉내 낸다.
// persist: false라서 DB는 메모리에만 있고, 개발용 로컬 DB(.wrangler/)를 건드리지 않는다.
export async function createTestEnv(): Promise<{ env: Env; dispose: () => Promise<void> }> {
  const proxy = await getPlatformProxy<Env>({ persist: false });
  return { env: proxy.env, dispose: proxy.dispose };
}

const MIGRATION = resolve(import.meta.dirname, "../../migrations/0001_init.sql");

/** 실제 스키마 파일(server/migrations/0001_init.sql)을 그대로 적용한다. */
export async function applySchema(db: D1Database): Promise<void> {
  const sql = readFileSync(MIGRATION, "utf8")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
  const statements = sql
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
  await db.batch(statements.map((statement) => db.prepare(statement)));
}

export type TestRoom = { seed: number; room: Room; solution: Placement[] };

/** 풀이가 있는 시험용 방 n개. 시드 1부터 차례로 만들어 풀이가 3개 이상인 방만 고른다. */
export function makeTestRooms(n: number): TestRoom[] {
  const rooms: TestRoom[] = [];
  for (let seed = 1; rooms.length < n && seed < 1000; seed++) {
    const room = generateRoom(seed);
    if (!room) continue;
    const solution = solve(room, seed);
    if (!solution || solution.length < 3) continue;
    rooms.push({ seed, room, solution });
  }
  if (rooms.length < n) throw new Error("시험용 방을 다 만들지 못했다");
  return rooms;
}

/** 방을 rooms 테이블에 넣는다. */
export async function insertRooms(
  db: D1Database,
  rooms: readonly TestRoom[],
  rulesVersion: number = RULES_VERSION,
): Promise<void> {
  await db.batch(
    rooms.map(({ seed, room, solution }) =>
      db
        .prepare(
          `INSERT INTO rooms (seed, rules_version, layout, shape_hash, has_laser, solution, solution_length, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          seed,
          rulesVersion,
          JSON.stringify(room),
          shapeHash(room),
          room.lasers.length > 0 ? 1 : 0,
          JSON.stringify(solution),
          solution.length,
          0,
        ),
    ),
  );
}

/** 테이블의 행을 모두 지운다. 테스트마다 빈 DB에서 시작하려고 쓴다. */
export async function clearTables(db: D1Database): Promise<void> {
  await db.batch([db.prepare("DELETE FROM runs"), db.prepare("DELETE FROM players"), db.prepare("DELETE FROM rooms")]);
}
