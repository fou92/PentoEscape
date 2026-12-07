// 응답을 만드는 작은 함수들. 모든 응답의 본문은 JSON이다.

export type ErrorCode =
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "BODY_TOO_LARGE"
  | "INVALID_BODY"
  | "INVALID_ID"
  | "NO_ROOM"
  | "RUN_NOT_FOUND"
  | "ALREADY_SAVED"
  | "RULES_VERSION_MISMATCH"
  | "NOT_ESCAPED"
  | "INTERNAL";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    // 판과 내 기록은 요청마다 달라진다. 브라우저나 중간 서버가 저장해 두고 다시 쓰지 않게 한다.
    headers: { "Cache-Control": "no-store" },
  });
}

/** 오류 응답. 형식은 { "error": { "code", "message" } }로 모두 같다. */
export function error(status: number, code: ErrorCode, message: string): Response {
  return json({ error: { code, message } }, status);
}
