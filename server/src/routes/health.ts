// GET /api/health — 상태 확인. 배포가 제대로 되었는지 보는 데 쓴다.

import { RULES_VERSION } from "../../../shared/src/run.ts";
import { json } from "../http.ts";
import { countRooms } from "../rooms.ts";

export async function health(env: Env): Promise<Response> {
  try {
    const roomPool = await countRooms(env.DB, RULES_VERSION);
    return json({ ok: true, db: true, rulesVersion: RULES_VERSION, roomPool });
  } catch (cause) {
    console.error("health: DB 질의 실패", cause);
    return json({ ok: false, db: false }, 503);
  }
}
