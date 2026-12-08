# Data Model: 펜토 이스케이프

**Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

데이터는 세 곳에 있다: 규칙 모듈이 다루는 값(메모리), 서버 DB, 브라우저의 기기 저장소.

## 1. 규칙 모듈의 값 (`shared/`)

좌표는 화면과 같다. `x`는 왼쪽에서 0부터, `y`는 맨 윗줄에서 0부터 아래로 커진다. "더 높다"는 `y`가
더 작다는 뜻이다.

### Room (방)

| 필드 | 형 | 설명 |
|---|---|---|
| `width` | 정수 8~10 (규칙·검증 허용 1~10) | 가로 칸 수 |
| `height` | 정수 10~12 (규칙·검증 허용 1~12) | 세로 칸 수 |
| `rows` | 문자열 배열 | 길이 `height`. 각 문자열의 길이는 `width`. `#`는 벽, `.`는 빈칸. `rows[0]`이 맨 윗줄 |
| `exit` | `{x, y}` | 출구 칸. 빈칸이어야 한다 |
| `start` | `{x, y}` | 캐릭터 시작 칸. 빈칸이고 발밑이 벽이나 바닥이어야 한다 |
| `lasers` | Laser 배열 | 레이저가 없는 방은 빈 배열 |

**Laser**: `{x, y, dir}`. `x, y`는 발사기가 있는 자리로, 방 안의 벽 칸이거나 방 바로 바깥(왼쪽 `x = -1`,
오른쪽 `x = width`, 바닥 `y = height`)이다. `dir`은 `"left" | "right" | "up" | "down"`. 광선은 발사기에서
`dir` 방향의 바로 다음 칸부터 시작해 벽이나 블록 앞까지 이어진다. 바로 다음 칸이 벽이나 블록이면 광선은
없다. 서버가 발급하는 방의 발사기는 바로 다음 칸이 빈칸인 자리에만 있다.

**검증 규칙**: 시작 칸은 광선이 지나지 않는다. 시작 상태에서 캐릭터는 출구에 갈 수 없다(조각을
하나도 놓지 않고 탈출되는 방은 쓰지 않는다).

**생성기가 레이저를 두는 자리** (`generateRoom`에 레이저 옵션을 준 경우, 방의 50%에 1~2개):

- 가로 광선: 출구보다 아래이고 시작 칸보다 위인 줄에서, 왼쪽이나 오른쪽 끝에서 쏜다. 그 줄의 끝이 벽이면
  벽이 끝나는 칸에, 빈칸이면 방 바로 바깥에 발사기를 둔다.
- 세로 광선: 시작 칸의 열과 출구의 열 사이에 있는 열에서, 바닥에서 위로 쏜다. 그 열의 바닥이 벽이면 벽의
  맨 위 칸에, 빈칸이면 방 바로 아래에 발사기를 둔다.
- 광선은 2칸 이상이어야 하고 시작 칸을 지나지 않아야 한다. 이렇게 고르면 광선은 출구 칸도 지나지 않는다.
- 레이저 방 중 25%는 첫 번째 광선과 직교하는 방향(가로+세로)에 두 번째 발사기를 둔다.
- 이 조건은 "캐릭터가 출구로 가려면 광선이 있는 줄이나 열을 건너야 한다"가 되도록 고른 것이다. 실제로
  탈출할 수 있는지는 다른 방과 마찬가지로 자동 풀이가 확인한다(FR-025).

### PieceType (조각 종류)

- 18종이며 `0`~`17`의 번호로 가리킨다. 이름은 F, F', I, L, L', N, N', P, P', T, U, V, W, X, Y, Y',
  Z, Z'.
- 각 종류는 회전 0~3(시계 방향으로 90도씩 돌린 횟수)마다 칸 목록 `[dx, dy][]`을 가진다. 칸 목록은
  가장 왼쪽 칸이 `dx = 0`, 가장 위 칸이 `dy = 0`이 되도록 맞춘다.
- 코드에 고정된 데이터이며 DB에 저장하지 않는다.

### Placement (놓기 한 번)

| 필드 | 형 | 설명 |
|---|---|---|
| `slot` | 0, 1, 2 | 손패의 자리 |
| `rot` | 0, 1, 2, 3 | 회전 |
| `x` | 정수 | 회전한 조각의 가장 왼쪽 칸이 놓이는 열. `0 ≤ x ≤ width − 조각 너비` |

놓기 기록(Placement Log)은 Placement의 배열이다. 길이는 1~24. 가장 큰 방(10×12 = 120칸)에 5칸짜리
조각이 최대 24개 들어가므로 그보다 긴 기록은 있을 수 없다.

### RunState (판의 상태)

| 필드 | 형 | 설명 |
|---|---|---|
| `blocks` | 칸별 값 | 조각이 고정되어 블록이 된 칸 |
| `character` | `{x, y}` | 캐릭터 위치 |
| `hand` | PieceType 3개 | 손패 |
| `drawn` | 정수 | 지금까지 가방에서 꺼낸 조각 수 (다음 조각은 `pieceAt(seed, drawn)`) |
| `placed` | 정수 | 놓은 조각 수 |
| `status` | `"playing" \| "escaped" \| "failed"` | |
| `failReason` | `"exit-covered" \| "path-blocked" \| "no-moves"` | `failed`일 때만 |

**상태 전이**

```text
playing --놓기: 캐릭터가 출구에 닿음--------------> escaped
playing --놓기: 출구 칸이 블록으로 덮임-----------> failed (exit-covered)
playing --놓기 뒤: 출구로 가는 길이 막힘---------> failed (path-blocked)
playing --놓기 뒤: 손패 3개 모두 놓을 곳이 없음---> failed (no-moves)
playing --놓기: 그 밖의 경우---------------------> playing
playing --놓을 수 없는 자리에 드롭---------------> playing (아무것도 바뀌지 않음)
```

`escaped`와 `failed`에서는 더 놓을 수 없다. RunState는 저장하지 않는 값이며, 언제나 "방 + 시드 +
놓기 기록"을 재생해 만든다.

## 2. 서버 DB (Cloudflare D1, SQLite)

```text
players 1 ───< runs >─── 1 rooms
```

SQLite에는 JSON 전용 형과 시각 전용 형이 없다. JSON은 TEXT 열에 문자열로 넣고, 시각은 INTEGER 열에
1970-01-01 00:00 UTC부터의 밀리초로 넣는다. 스키마는 `server/migrations/0001_init.sql`에 둔다.

### players

| 열 | 형 | 제약 | 설명 |
|---|---|---|---|
| `id` | TEXT | PK | 서버가 `crypto.randomUUID()`로 만든 값. 기기에 저장되는 식별 정보 |
| `created_at` | INTEGER | NOT NULL | 만든 시각(밀리초) |

닉네임이나 개인정보 열은 없다(FR-006, 원칙의 제약).

### rooms (확인된 방의 풀)

| 열 | 형 | 제약 | 설명 |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `seed` | INTEGER | NOT NULL, 0 ~ 4294967295 | 이 방과 조각 순서를 정하는 시드 |
| `rules_version` | INTEGER | NOT NULL | 풀이를 확인한 규칙 버전 |
| `layout` | TEXT | NOT NULL | Room 값을 JSON 문자열로 |
| `shape_hash` | TEXT | NOT NULL | 방 모양(크기, 벽, 출구, 시작, 레이저)을 나타내는 문자열 |
| `has_laser` | INTEGER | NOT NULL, 0 또는 1 | |
| `solution` | TEXT | NOT NULL | 자동 풀이가 찾은 놓기 기록(JSON 문자열). 탈출 가능하다는 증거 |
| `solution_length` | INTEGER | NOT NULL | `solution`의 길이 |
| `created_at` | INTEGER | NOT NULL | 만든 시각(밀리초) |

- UNIQUE (`seed`, `rules_version`)
- UNIQUE (`shape_hash`, `rules_version`): 풀 안에 같은 모양의 방이 없다(FR-005, SC-005).
- 풀에 넣는 조건: 풀이를 찾았고, `solution`을 재생하면 탈출하며, `solution_length`가 5 이상이다
  (2026-12-09 플레이테스트에서 하한 3은 한 판이 약 10초로 너무 짧아 5로 상향했다).
- 서버가 방을 고를 때도 `solution_length >= 5` 조건을 걸어 예전 판 기록 때문에 지우지 못한 쉬운 방이
  다시 발급되지 않게 한다.
- 이 테이블의 행은 개발 PC의 방 생성 스크립트만 만든다. 서버는 읽기만 한다.
- 풀의 크기는 규칙 버전마다 1000개를 목표로 한다.

### runs (판)

| 열 | 형 | 제약 | 설명 |
|---|---|---|---|
| `id` | TEXT | PK | 서버가 `crypto.randomUUID()`로 만든 판 식별 값 |
| `player_id` | TEXT | NOT NULL, FK → players | |
| `room_id` | INTEGER | NOT NULL, FK → rooms | |
| `status` | TEXT | NOT NULL, `'issued'` 또는 `'escaped'` | |
| `issued_at` | INTEGER | NOT NULL | 발급한 시각(밀리초) |
| `escaped_at` | INTEGER | NULL 가능 | 결과를 저장한 시각(밀리초) |
| `piece_count` | INTEGER | NULL 가능 | 서버가 재생해서 센 조각 수 |
| `placements` | TEXT | NULL 가능 | 제출된 놓기 기록(JSON 문자열) |

- CHECK: `status = 'escaped'`이면 `escaped_at`, `piece_count`, `placements`가 모두 NULL이 아니다.
- 색인: (`player_id`, `status`). 내 기록 질의와 "이 플레이어가 받은 방" 질의에 쓴다.

**상태 전이**

```text
(없음) --POST /api/runs--> issued --재생으로 탈출 확인--> escaped
```

- `issued → escaped`는 `UPDATE ... WHERE id = ? AND status = 'issued'` 한 문장으로 한다. 바뀐 행이
  없으면 이미 저장된 판이다(FR-017의 중복 제출 거부).
- 그만두거나 실패한 판은 `issued`로 남고 내 기록에 반영되지 않는다(Edge Case).

### 내 기록 (저장하지 않고 질의로 계산)

| 값 | 계산 |
|---|---|
| 탈출한 판 수 | 그 플레이어의 `status = 'escaped'`인 판의 수 |
| 오늘 탈출한 판 수 | 그중 `escaped_at`이 한국 시간으로 오늘 0시 이상, 내일 0시 미만인 판의 수 |
| 가장 적게 쓴 조각 수 | 그중 `piece_count`의 최솟값. 탈출한 판이 없으면 없음(null) |

한국 시간의 오늘 0시와 내일 0시는 서버 코드가 밀리초 값으로 계산해 질의에 넘긴다. 한국 시간은 UTC보다
9시간 빠르고 서머타임이 없으므로 덧셈과 나눗셈으로 구할 수 있다.

### 판을 발급할 때 방을 고르는 규칙

1. 현재 `rules_version`의 방 가운데 이 플레이어가 받은 적 없는 방을 무작위로 하나 고른다.
2. 그런 방이 없으면(풀의 방을 모두 받았으면) 이 플레이어가 받은 지 가장 오래된 방을 준다.
3. 현재 `rules_version`의 방이 하나도 없으면 발급하지 않고 `503 NO_ROOM`으로 답한다.

풀에 방이 1000개 있고 `shape_hash`가 UNIQUE이므로, 한 플레이어가 연달아 받는 판은 방 모양이 서로
다르다(FR-005). 같은 방을 다시 받는 것은 1000판을 받은 뒤다.

## 3. 기기 저장소 (브라우저 localStorage)

| 키 | 값 | 설명 |
|---|---|---|
| `pento.playerId` | uuid 문자열 | 서버가 발급한 플레이어 식별 값 (FR-014) |
| `pento.currentRun` | `{run, placements}` | 진행 중인 판. `run`은 서버가 준 발급 응답, `placements`는 지금까지의 놓기 기록 (FR-020) |
| `pento.pendingResult` | `{runId, placements}` | 탈출했지만 아직 저장하지 못한 결과. 다시 보내기에 쓴다 |
| `pento.guideSeen` | `"1"` | 첫 판 안내를 본 뒤 생긴다 (FR-022) |

- `run`에는 `rulesVersion`이 들어 있다. 화면 코드의 `RULES_VERSION`과 다르면 `currentRun`을 버리고 새
  판을 받는다.
- 저장된 값을 읽을 때는 형식을 확인하고, 깨져 있으면 버린다. `currentRun`은 놓기 기록을 처음부터 다시
  적용해 보고, 적용할 수 없거나 이미 끝난 판이면 버린다.
- `currentRun`은 판을 받았을 때와 조각을 놓을 때마다 쓴다. 판이 끝나면 지우고, 새 판을 받으면 그 판으로
  바뀐다. 새 판을 받지 못하면(연결 실패) 하던 판이 남아 있어 다음 접속에서 이어진다.
- `pendingResult`는 탈출한 순간, 서버에 보내기 전에 쓴다(응답 전에 탭이 닫혀도 잃지 않게). 저장에
  성공하거나 서버가 `4xx`로 답하면(이미 저장됨, 받지 않는 결과) 지운다. 서버에 닿지 못했거나 `5xx`면
  남겨 두고, 다음 접속과 다음 판 발급 때 다시 보낸다.
- `pendingResult`는 하나만 둔다. 저장하지 못한 결과가 있는 채로 다른 판을 또 탈출하고 그것도 저장하지
  못하면 앞의 결과는 덮어써진다.
