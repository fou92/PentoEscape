// 요청 하나를 받아 응답 하나를 돌려준다.
//
// Request, Response, URL만 쓰는 순수한 함수라서 테스트에서 Request를 직접 넘겨 부를 수 있다.
// now는 현재 시각(밀리초)을 주는 함수다. 테스트에서 시계를 바꿔 끼우려고 인자로 받는다.

import { error } from "./http.ts";
import { health } from "./routes/health.ts";
import { playerStats } from "./routes/playerStats.ts";
import { issueRun, submitResult } from "./routes/runs.ts";

/** 요청 본문의 최대 크기(바이트). */
export const MAX_BODY_BYTES = 10 * 1024;

type Body = { ok: true; value: unknown } | { ok: false; response: Response };

// 본문을 읽어 JSON으로 푼다. 크기 제한을 넘으면 끝까지 읽지 않고 그만둔다.
async function readJsonBody(request: Request): Promise<Body> {
  const tooLarge = (): Body => ({
    ok: false,
    response: error(413, "BODY_TOO_LARGE", "요청 본문이 너무 큽니다."),
  });
  const invalid = (): Body => ({
    ok: false,
    response: error(400, "INVALID_BODY", "본문이 올바른 JSON이 아닙니다."),
  });

  // Content-Length가 있으면 읽기 전에 거른다. 없거나 거짓이어도 아래에서 실제 크기를 센다.
  const declared = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return tooLarge();
  if (!request.body) return invalid();

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return tooLarge();
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return invalid();
  }
}

async function route(request: Request, env: Env, now: number): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method;
  const methodNotAllowed = () => error(405, "METHOD_NOT_ALLOWED", "이 경로에서 쓸 수 없는 메서드입니다.");

  if (pathname === "/api/health") {
    if (method !== "GET") return methodNotAllowed();
    return health(env);
  }

  if (pathname === "/api/runs") {
    if (method !== "POST") return methodNotAllowed();
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    return issueRun(env, body.value, now);
  }

  const result = /^\/api\/runs\/([^/]+)\/result$/.exec(pathname);
  if (result) {
    if (method !== "POST") return methodNotAllowed();
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    return submitResult(env, result[1], body.value, now);
  }

  const stats = /^\/api\/players\/([^/]+)\/stats$/.exec(pathname);
  if (stats) {
    if (method !== "GET") return methodNotAllowed();
    return playerStats(env, stats[1], now);
  }

  return error(404, "NOT_FOUND", "없는 경로입니다.");
}

export async function handle(request: Request, env: Env, now: () => number = Date.now): Promise<Response> {
  try {
    return await route(request, env, now());
  } catch (cause) {
    // 자세한 내용은 서버 로그에만 남긴다. 응답에는 내부 정보(스택, SQL)를 넣지 않는다.
    console.error("처리하지 못한 오류", cause);
    return error(500, "INTERNAL", "서버에서 문제가 생겼습니다.");
  }
}
