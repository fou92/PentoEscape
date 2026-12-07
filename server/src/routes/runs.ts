// 판 발급과 탈출 결과 제출.

import { RULES_VERSION, replay } from "../../../shared/src/run.ts";
import type { Room } from "../../../shared/src/types.ts";
import { error, json } from "../http.ts";
import { pickRoom } from "../rooms.ts";
import { readStats } from "../stats.ts";
import { isUuid, parseIssueBody, parseResultBody } from "../validate.ts";

/** POST /api/runs — 새 판 발급. */
export async function issueRun(env: Env, body: unknown, now: number): Promise<Response> {
  const parsed = parseIssueBody(body);
  if (!parsed.ok) return error(400, "INVALID_BODY", parsed.message);

  // 보내온 playerId를 서버가 알면 그 플레이어로, 없거나 모르는 값이면 새 플레이어로 한다.
  // 새 식별 값은 언제나 서버가 만든다. 브라우저가 보낸 값을 그대로 새 플레이어의 값으로 쓰지 않는다.
  let playerId = parsed.value.playerId;
  let isNewPlayer = true;
  if (playerId !== null) {
    const known = await env.DB.prepare("SELECT id FROM players WHERE id = ?").bind(playerId).first();
    isNewPlayer = known === null;
  }
  if (playerId === null || isNewPlayer) playerId = crypto.randomUUID();

  const picked = await pickRoom(env.DB, playerId, RULES_VERSION);
  if (!picked) return error(503, "NO_ROOM", "지금 발급할 수 있는 방이 없습니다.");

  // 플레이어와 판을 한 묶음으로 넣는다. D1의 batch는 하나라도 실패하면 모두 되돌린다.
  const runId = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [];
  if (isNewPlayer) {
    statements.push(env.DB.prepare("INSERT INTO players (id, created_at) VALUES (?, ?)").bind(playerId, now));
  }
  statements.push(
    env.DB.prepare(
      "INSERT INTO runs (id, player_id, room_id, status, issued_at) VALUES (?, ?, ?, 'issued', ?)",
    ).bind(runId, playerId, picked.id, now),
  );
  await env.DB.batch(statements);

  // 풀이(solution)는 응답에 넣지 않는다.
  return json(
    { playerId, run: { id: runId, seed: picked.seed, rulesVersion: RULES_VERSION, room: picked.room } },
    201,
  );
}

type RunRow = {
  player_id: string;
  status: string;
  seed: number;
  rules_version: number;
  layout: string;
};

/** POST /api/runs/:runId/result — 탈출 결과 제출. */
export async function submitResult(env: Env, runId: string, body: unknown, now: number): Promise<Response> {
  // 1. 형식 확인
  const parsed = parseResultBody(body);
  if (!parsed.ok) return error(400, "INVALID_BODY", parsed.message);
  const { playerId, placements } = parsed.value;

  // 2. 판을 찾고 이 플레이어의 판인지 확인한다. 없는 판과 남의 판을 구분해 알려 주지 않는다.
  const notFound = () => error(404, "RUN_NOT_FOUND", "그런 판이 없습니다.");
  if (!isUuid(runId)) return notFound();
  const run = await env.DB.prepare(
    `SELECT runs.player_id AS player_id, runs.status AS status,
            rooms.seed AS seed, rooms.rules_version AS rules_version, rooms.layout AS layout
     FROM runs JOIN rooms ON rooms.id = runs.room_id
     WHERE runs.id = ?`,
  )
    .bind(runId)
    .first<RunRow>();
  if (!run || run.player_id !== playerId) return notFound();

  // 3. 이미 저장된 판
  const alreadySaved = () => error(409, "ALREADY_SAVED", "이미 결과가 저장된 판입니다.");
  if (run.status === "escaped") return alreadySaved();

  // 4. 지금의 규칙으로 확인할 수 없는 판
  if (run.rules_version !== RULES_VERSION) {
    return error(422, "RULES_VERSION_MISMATCH", "게임이 업데이트되어 이 판의 결과는 저장할 수 없습니다.");
  }

  // 5. 방, 시드, 놓기 기록을 규칙 모듈로 처음부터 재생한다. 조각 수는 이 결과에서만 얻는다.
  const room = JSON.parse(run.layout) as Room;
  const result = replay(room, run.seed, placements);
  if (result.status !== "escaped") {
    return error(422, "NOT_ESCAPED", "이 놓기 기록으로는 탈출하지 못합니다.");
  }

  // 6. issued인 판만 escaped로 바꾼다. 같은 제출이 동시에 두 번 와도 한 번만 바뀐다.
  const updated = await env.DB.prepare(
    `UPDATE runs SET status = 'escaped', escaped_at = ?, piece_count = ?, placements = ?
     WHERE id = ? AND status = 'issued'`,
  )
    .bind(now, result.pieceCount, JSON.stringify(placements), runId)
    .run();
  if (updated.meta.changes === 0) return alreadySaved();

  const stats = await readStats(env.DB, playerId, now);
  return json({ saved: true, pieceCount: result.pieceCount, stats });
}
