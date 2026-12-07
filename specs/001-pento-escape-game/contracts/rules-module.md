# Contract: 규칙 모듈 (`shared/`)

**Date**: 2026-12-07 | **Data model**: [../data-model.md](../data-model.md)

화면과 서버가 함께 쓰는 규칙 모듈이 밖으로 내놓는 함수들이다. 스펙의 "게임 규칙 정의"가 이
모듈의 기준이며, 여기에는 함수의 모양과 지켜야 할 성질만 적는다.

## 모듈 전체가 지키는 성질

- **순수 함수**: 모든 함수는 인자만으로 결과를 정한다. 시계, `Math.random()`, 전역 상태, DOM, 네트워크,
  DB를 쓰지 않는다. 인자로 받은 값을 고치지 않고 새 값을 돌려준다.
- **결정적**: 같은 인자에는 언제 어디서 실행해도 같은 결과가 나온다(원칙 II, FR-003).
- **의존성 없음**: 외부 패키지를 import하지 않는다. 브라우저와 Node에서 같은 파일을 그대로 쓴다.
- **버전**: `RULES_VERSION`(정수)을 내놓는다. 아래 "화면과 서버가 함께 쓰는 함수"의 결과가 달라지는
  변경을 하면 값을 올린다.

## 화면과 서버가 함께 쓰는 함수

| 함수 | 하는 일 |
|---|---|
| `orientation(type, rot)` | 조각 종류와 회전에 해당하는 칸 목록, 너비, 높이를 돌려준다 |
| `pieceAt(seed, n)` | 그 시드의 판에서 n번째(0부터)로 나오는 조각 종류. 18개마다 18종이 한 번씩 나온다 |
| `createRun(room, seed)` | 판의 처음 상태(RunState). 손패 3개를 채우고 캐릭터를 처음 한 번 움직인 상태다 |
| `landing(room, state, placement)` | 그 놓기로 조각이 멈출 칸들과 출구를 덮는지 여부. 놓을 수 없으면 `null` |
| `applyPlacement(room, seed, state, placement)` | 놓기 한 번을 적용한 다음 상태. 놓을 수 없으면 상태를 바꾸지 않고 그 사실을 알린다 |
| `clampX(room, type, rot, x)` | 조각이 방의 좌우 끝을 넘지 않도록 열을 고친 값 |
| `beamCells(room, state)` | 지금 광선이 지나는 칸들 |
| `replay(room, seed, placements)` | 놓기 기록을 처음부터 적용한 결과 |
| `hasAnyMove(room, state)` | 손패의 조각 중 하나라도 놓을 수 있는 자리가 있는지 (실패 판정에 쓴다) |
| `distinctRotations(type)` | 모양이 서로 다른 회전만 담은 목록 (X는 1개, I는 2개) |

### `applyPlacement`의 결과

```text
{ ok: true,  state: RunState, path: {x, y}[] }   // path는 캐릭터가 지나간 칸들(연출용)
{ ok: false, reason: "out-of-range" | "above-top" | "run-ended" }
```

- `path`는 화면의 걷는 연출에만 쓴다. 상태는 `state`에 이미 반영되어 있다.
- `ok: false`일 때 판의 상태, 손패, 놓은 조각 수는 그대로다(US1 시나리오 14).

### `replay`의 결과

```text
{ status: "escaped", pieceCount: number }
{ status: "not-escaped", at: number, reason: string }
```

- `"escaped"`는 기록의 **마지막** 놓기에서 탈출한 경우뿐이다. 중간에 탈출하고도 놓기가 더 있거나,
  놓을 수 없는 놓기가 섞여 있거나, 판이 실패로 끝났거나, 끝까지 탈출하지 못했으면 `"not-escaped"`다.
- `reason`은 `applyPlacement`의 거부 이유(`out-of-range`, `above-top`, `run-ended`), 실패 이유
  (`exit-covered`, `no-moves`), `not-finished`(끝까지 탈출하지 못함), `invalid-log`(기록이 배열이 아님)
  중 하나다. 탈출한 뒤에 놓기가 더 있으면 그 놓기에서 `run-ended`가 된다.
- 형식이 깨진 기록을 받아도 예외를 던지지 않고 `"not-escaped"`를 돌려준다.
- 서버의 결과 확인(FR-016)과 방 풀의 풀이 확인(FR-004)이 모두 이 함수를 쓴다.

### 지켜야 할 관계

- `replay(room, seed, log)`의 결과는 `createRun` 뒤 `applyPlacement`를 차례로 부른 결과와 같다.
- `landing`이 돌려준 칸들은 같은 놓기로 `applyPlacement`를 했을 때 새로 블록이 되는 칸들과 같다.
- `landing`이 `null`이면 `applyPlacement`는 `ok: false`다.

## 방 생성 스크립트만 쓰는 함수

개발 PC에서 방 풀을 만들 때만 쓴다. 서버(Worker)는 요청 하나에 CPU 10ms만 쓸 수 있어 이 함수들을
부르지 않는다.

| 함수 | 하는 일 |
|---|---|
| `generateRoom(seed, options)` | 시드에서 방을 만든다. 조건(출구와 시작 위치)을 못 맞추거나 조각 없이 탈출되는 방이면 `null` |
| `solve(room, seed, options)` | 빔 탐색으로 풀이(놓기 기록)를 찾는다. 못 찾으면 `null` |
| `shapeHash(room)` | 방 모양을 나타내는 문자열. 크기, 벽, 출구, 시작 칸, 레이저를 그대로 이어 붙인 값이라 모양이 다르면 반드시 다르다 |

- `options`에는 레이저를 넣을지(`generateRoom`), 빔 폭과 최대 깊이(`solve`)가 들어간다.
- `solve`가 돌려준 풀이는 `replay`로 재생하면 반드시 `"escaped"`여야 한다. 방을 풀에 넣기 전에 이
  확인을 실제로 한다.
- `solve`가 `null`이라고 그 방이 탈출 불가능하다는 뜻은 아니다. 확인하지 못했다는 뜻이며, 그 방은
  쓰지 않는다.
- 이 함수들은 화면 코드와 서버 코드에서 import하지 않는다(두 번들에 넣지 않는다).

## 테스트로 확인할 것

| 대상 | 확인 내용 | 스펙 |
|---|---|---|
| 조각 | 18종이 모두 다르고 각 5칸이며 변끼리 이어져 있다. 4번 회전하면 처음 모양이다 | 규칙 정의 |
| 가방 | 어떤 시드에서도 `pieceAt(seed, 18k)`부터 18개에 18종이 한 번씩 나온다 | 규칙 정의 |
| 놓기 | 벽·블록·캐릭터 위에서 멈춘다. 방 위로 삐져나오면 놓이지 않는다 | US1-6, US1-14 |
| 손패 | 놓은 자리만 다음 조각으로 바뀐다 | US1-7 |
| 이동 | 한 칸 오르기, 두 칸 이상 못 오름, 머리 위가 막히면 못 오름, 떨어짐, 계단 끝까지 한 번에 감 | US1-8~10 |
| 목적지 | 가장 높은 칸, 동률일 때 출구와 가까운 칸 → 걸음 수가 적은 칸 → 왼쪽 칸 | 규칙 정의 |
| 탈출 | 걸어 들어갈 때와 떨어지며 지날 때 모두 탈출한다 | US1-11 |
| 실패 | 출구가 덮이면 실패, 손패 3개 모두 놓을 곳이 없으면 실패 | US1-13, US1-15 |
| 레이저 | 광선 칸에 못 들어감, 떨어지는 길에 광선이 있으면 그쪽으로 안 감, 블록 뒤 광선은 사라짐 | US4-2~5 |
| 재생 | 같은 기록을 두 번 재생하면 결과가 같다. 잘못된 기록은 `"not-escaped"`다 | FR-003, FR-016 |
| 풀이 | 여러 시드에서 `solve`가 찾은 풀이를 `replay`하면 모두 `"escaped"`다 | FR-004 |
