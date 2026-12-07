# Contract: HTTP API

**Date**: 2026-12-07 | **Data model**: [../data-model.md](../data-model.md)

화면(브라우저)과 서버(Cloudflare Worker) 사이의 약속이다. 모든 요청과 응답의 본문은
JSON(`Content-Type: application/json`)이다. 경로는 모두 `/api`로 시작한다.

## 공통 규칙

- 화면과 API는 같은 주소에서 제공된다. 다른 출처의 요청을 허용하는 CORS 헤더는 보내지 않는다.
- `/api`로 시작하지만 아래에 없는 경로는 `404 NOT_FOUND`, 경로는 맞지만 메서드가 다르면
  `405 METHOD_NOT_ALLOWED`.
- 요청 본문은 10KB를 넘을 수 없다. 넘으면 `413 BODY_TOO_LARGE`.
- `POST` 요청의 본문은 JSON 객체여야 한다. 비어 있거나, JSON이 아니거나, 객체가 아니면
  `400 INVALID_BODY`. 보낼 값이 없을 때는 `{}`를 보낸다.
- 본문에 이 문서에 없는 필드가 있어도 오류는 아니다. 서버는 그 필드를 읽지 않는다.
- UUID는 서버가 만드는 모양(소문자 16진수, 8-4-4-4-12)만 받는다.
- 모든 응답에 `Cache-Control: no-store`를 붙인다. 판과 내 기록은 요청마다 달라진다.
- 서버는 본문의 모든 값을 형과 범위까지 확인한다(원칙 III). 확인에 실패하면 `400`과 아래 형식의
  오류를 돌려준다.
- 오류 응답의 형식: `{ "error": { "code": "<코드>", "message": "<사람이 읽는 설명>" } }`
- 서버 내부 오류는 `500`, 코드 `INTERNAL`. 내부 정보(스택, SQL)는 응답에 넣지 않는다.

## POST /api/runs — 새 판 발급

FR-002, FR-004, FR-005, FR-006, FR-014

**요청**

```json
{ "playerId": "0b0f7a3e-6f0d-4c58-9d0a-3d2a4c1e9b11" }
```

- `playerId`는 생략할 수 있다. 없거나 서버가 모르는 값이면 서버가 새 플레이어를 만든다.
- 있을 때는 UUID 형식이어야 한다. 아니면 `400 INVALID_BODY`.

**응답 `201`**

```json
{
  "playerId": "0b0f7a3e-6f0d-4c58-9d0a-3d2a4c1e9b11",
  "run": {
    "id": "5a1c2c0e-2a57-4e0b-8f5c-0e6b0f3c9d21",
    "seed": 2891336453,
    "rulesVersion": 1,
    "room": {
      "width": 7,
      "height": 9,
      "rows": [".......", ".......", "#......", ".......", ".......", "......#", ".......", "..#....", "###...."],
      "exit": { "x": 0, "y": 1 },
      "start": { "x": 4, "y": 8 },
      "lasers": []
    }
  }
}
```

- `room`은 [data-model.md](../data-model.md)의 Room이다.
- 발급되는 방은 풀이가 확인된 방이다. 이 플레이어가 받은 적 없는 방을 주며, 풀의 방을 모두 받은
  뒤에는 받은 지 가장 오래된 방을 준다([data-model.md](../data-model.md)의 방 고르는 규칙).
- 풀이(`solution`)는 응답에 넣지 않는다.
- 새 플레이어의 `playerId`는 언제나 서버가 만든다. 요청에 든 값이 서버가 모르는 값이면 그 값을 쓰지
  않고 새 값을 돌려준다. 화면은 응답의 `playerId`를 저장한다.
- `503 NO_ROOM`일 때는 플레이어도 만들지 않는다.

**오류**: `400 INVALID_BODY`, `503 NO_ROOM`(현재 규칙 버전의 방이 풀에 없음. 방 풀을 올리지 않은
배포에서만 나온다).

## POST /api/runs/:runId/result — 탈출 결과 제출

FR-015, FR-016, FR-017, FR-018

**요청**

```json
{
  "playerId": "0b0f7a3e-6f0d-4c58-9d0a-3d2a4c1e9b11",
  "placements": [
    { "slot": 0, "rot": 1, "x": 3 },
    { "slot": 2, "rot": 0, "x": 1 }
  ]
}
```

- `placements`는 길이 1~24의 배열. 각 항목은 `slot` ∈ {0,1,2}, `rot` ∈ {0,1,2,3}, `x`는 0 이상
  10 미만의 정수. 길이의 상한은 서버가 한 요청에서 하는 계산의 양을 묶어 두는 역할도 한다.
- 조각 수와 탈출 여부는 보내지 않는다. 보내도 서버는 읽지 않는다.

**서버의 처리 순서**

1. 형식을 확인한다. 실패하면 `400 INVALID_BODY`.
2. `runId`의 판을 찾고 `playerId`가 그 판의 플레이어인지 확인한다. 아니면 `404 RUN_NOT_FOUND`
   (남의 판인지 없는 판인지 구분해 알려 주지 않는다). `runId`가 UUID 형식이 아닐 때도 같다.
3. 판이 이미 `escaped`이면 `409 ALREADY_SAVED`.
4. 그 판의 방이 현재 규칙 버전이 아니면 `422 RULES_VERSION_MISMATCH`.
5. 방, 시드, `placements`를 규칙 모듈로 처음부터 재생한다.
   - 놓을 수 없는 놓기가 있거나, 마지막 놓기 전에 판이 끝나거나, 마지막 놓기 뒤에도 탈출하지
     못했으면 `422 NOT_ESCAPED`.
6. 조건부 UPDATE로 `issued → escaped`로 바꾸며 조각 수와 기록을 저장한다. 바뀐 행이 없으면(동시에
   온 중복 제출) `409 ALREADY_SAVED`.

**응답 `200`**

```json
{
  "saved": true,
  "pieceCount": 2,
  "stats": { "escapedTotal": 14, "escapedToday": 3, "bestPieceCount": 2 }
}
```

- `pieceCount`는 서버가 재생해서 센 값이다.
- `stats`는 이번 판을 반영한 내 기록이다.

**오류**: `400 INVALID_BODY`, `404 RUN_NOT_FOUND`, `409 ALREADY_SAVED`, `422 NOT_ESCAPED`,
`422 RULES_VERSION_MISMATCH`. 어느 오류에서도 아무것도 저장되지 않는다.

## GET /api/players/:playerId/stats — 내 기록

FR-018

**응답 `200`**

```json
{ "escapedTotal": 14, "escapedToday": 3, "bestPieceCount": 2 }
```

- `escapedToday`는 한국 시간 기준 오늘이다.
- 탈출한 판이 없으면 `bestPieceCount`는 `null`이고 나머지는 `0`이다.
- 서버가 모르는 `playerId`여도 `200`과 0으로 채운 값을 돌려준다(플레이어가 있는지 알려 주지 않는다).

**오류**: `400 INVALID_ID`(UUID 형식이 아님).

## GET /api/health — 상태 확인

배포가 제대로 되었는지 확인하는 데 쓴다.

**응답 `200`**

```json
{ "ok": true, "db": true, "rulesVersion": 1, "roomPool": 1000 }
```

- `db`는 DB에 질의가 되는지, `roomPool`은 현재 규칙 버전의 확인된 방 수다.
- DB에 닿지 않으면 `503`과 `{ "ok": false, "db": false }`.

## 인수 시나리오와의 대응

| 스펙 | 확인 방법 |
|---|---|
| US2-1 닉네임·로그인 없이 시작 | `playerId` 없이 `POST /api/runs` → `201`과 새 `playerId` |
| US2-2 이전 판과 다른 방 | 같은 `playerId`로 연달아 발급 → `room`이 서로 다름 |
| US2-4, US2-5 결과 저장과 내 기록 | 탈출 기록 제출 → `200`, `stats`가 1씩 늘어남 |
| US2-7 탈출하지 않는 기록 | 제출 → `422 NOT_ESCAPED`, `stats` 그대로 |
| US2-8 중복·미발급 판 | 같은 판 재제출 → `409`, 없는 `runId` → `404` |
| SC-007 조각 수를 속인 제출 | 본문에 `pieceCount`를 넣어 보내도 응답의 `pieceCount`는 재생한 값 |
