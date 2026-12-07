// GET /api/players/:playerId/stats — 내 기록.

import { error, json } from "../http.ts";
import { readStats } from "../stats.ts";
import { isUuid } from "../validate.ts";

export async function playerStats(env: Env, playerId: string, now: number): Promise<Response> {
  if (!isUuid(playerId)) return error(400, "INVALID_ID", "playerId의 형식이 잘못되었습니다.");
  // 모르는 playerId에도 0으로 채운 값을 준다. 그런 플레이어가 있는지 알려 주지 않는다.
  return json(await readStats(env.DB, playerId, now));
}
