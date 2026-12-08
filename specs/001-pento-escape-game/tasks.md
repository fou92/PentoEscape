---

description: "펜토 이스케이프 구현 태스크 목록"
---

# Tasks: 펜토 이스케이프 — 펜토미노를 쌓아 탈출하는 퍼즐

**Input**: Design documents from `/specs/001-pento-escape-game/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: 포함한다. 원칙 IV가 "규칙 모듈의 모든 규칙에는 자동 테스트가 있어야 한다"를 요구한다. 테스트
태스크는 같은 대상의 구현 태스크보다 먼저 하고, 구현 전에 실패하는 것을 확인한다.

**Organization**: 사용자 스토리별로 묶었다. 각 스토리는 그 단계가 끝나면 따로 확인할 수 있다.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 다른 파일을 다루고, 끝나지 않은 태스크에 기대지 않아 함께 진행할 수 있다
- **[Story]**: 그 태스크가 속한 사용자 스토리 (US1~US5)
- 설명에는 다루는 파일의 경로를 적는다

## Path Conventions

저장소 루트 기준이다. 규칙 모듈은 `shared/`, 서버(Worker)는 `server/`, 화면은 `client/`에 둔다
([plan.md](./plan.md)의 Project Structure). 모든 `.ts` import에는 `.ts` 확장자를 붙이고, enum,
namespace, 생성자 매개변수 속성은 쓰지 않는다([research.md](./research.md) R1).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: 도구를 설치하고, 조사 단계에서 돌려 보지 못한 도구 조합이 실제로 동작하는지 확인한다.

- [X] T001 `package.json`을 만든다. `"type": "module"`, 의존성은 `react`, `react-dom`, 개발 의존성은 `typescript`, `vite`, `@vitejs/plugin-react`, `vitest`, `wrangler`, `@types/react`, `@types/react-dom`만 둔다. 스크립트: `dev:api`(wrangler dev), `dev:web`(vite), `build`(vite build), `typecheck`(tsc --noEmit), `test`(vitest run). `npm install`이 끝나는지 확인한다
- [X] T002 `tsconfig.json`을 만든다. `strict`, `noEmit`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `jsx: react-jsx`를 켜고 `shared/`, `server/`, `client/`를 포함한다. Workers 형(`D1Database` 등)은 `npx wrangler types`가 만든 파일로 넣는다
- [X] T003 [P] `.gitignore`를 만든다: `node_modules/`, `client/dist/`, `.wrangler/`, `server/.generated/`, `.dev.vars`
- [X] T004 `vite.config.ts`를 만든다. `root`는 `client`, 빌드 결과는 `client/dist`, 개발 서버는 `/api` 요청을 `http://localhost:8787`(wrangler dev)로 넘긴다. Vitest가 `shared/tests`, `server/tests`, `client/tests`의 `*.test.ts`를 Node 환경에서 돌리게 한다
- [X] T005 `wrangler.jsonc`를 만든다. `name: "pento-escape"`, `main: "server/src/index.ts"`, 오늘 날짜의 `compatibility_date`, `assets`는 `directory: "./client/dist"`, `not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*"]`, `d1_databases`는 바인딩 `DB`, 이름 `pento-escape`, `migrations_dir: "server/migrations"`
- [X] T006 빈 뼈대를 만든다: `client/index.html`, 제목만 그리는 `client/src/main.tsx`, 모든 요청에 `404`와 `{ "error": { "code": "NOT_FOUND", ... } }`를 돌려주는 `server/src/index.ts`. `npm run typecheck`, `npm run build`, `npm run dev:api`, `npm run dev:web`이 모두 되는지 확인한다(`client/dist`가 없어 `dev:api`가 실패하면 먼저 빌드하도록 스크립트를 고친다)
- [X] T007 테스트에서 로컬 D1을 쓰는 방식을 확인한다. `server/tests/helpers/testEnv.ts`에서 wrangler의 `getPlatformProxy()`로 `env.DB`를 얻고, `server/tests/d1-smoke.test.ts`에서 임시 테이블을 만들어 행을 넣고 읽는다. 동작하지 않으면 `@cloudflare/vitest-pool-workers`로 바꾸고 [research.md](./research.md) R11을 고친다. 어느 쪽이 됐는지와 설치된 도구 버전을 `docs/devlog.md`에 적는다

**Checkpoint**: `npm run typecheck`와 `npm test`가 통과하고, 테스트 안에서 로컬 D1에 질의가 된다.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 모든 스토리가 쓰는 형, 난수, 조각 데이터.

**⚠️ CRITICAL**: 이 단계가 끝나야 스토리 작업을 시작할 수 있다.

- [X] T008 `shared/src/types.ts`에 [data-model.md](./data-model.md) 1절의 형을 정의한다. `Room`(`width` 정수 6~10, `height` 정수 8~12, `rows`는 길이 `height`의 문자열 배열이고 각 문자열은 길이 `width`이며 `#`는 벽, `.`는 빈칸, `exit`와 `start`는 `{x, y}`, `lasers`는 `Laser` 배열), `Laser`(`{x, y, dir}`, `dir`은 `"left" | "right" | "up" | "down"`), `Placement`(`slot` 0·1·2, `rot` 0·1·2·3, `x` 정수), `RunState`(`blocks`, `character`, `hand` 3개, `drawn`, `placed`, `status`는 `"playing" | "escaped" | "failed"`, `failReason`은 `"exit-covered" | "no-moves"`). 좌표는 `x`가 왼쪽에서 0부터, `y`가 맨 윗줄에서 0부터라는 주석을 단다
- [X] T009 [P] `shared/tests/rng.test.ts`를 쓴다: 같은 시드는 같은 수열을 낸다, 다른 시드는 다른 수열을 낸다, 정해 둔 시드의 처음 값 몇 개가 고정값과 같다(엔진이 달라도 같은 결과임을 지키는 기준), 섞기 결과가 원래 원소를 한 번씩 담는다
- [X] T010 [P] `shared/tests/pieces.test.ts`를 쓴다: 조각은 18종이다, 각 조각은 5칸이고 변끼리 이어져 있다, 18종은 회전해도 서로 겹치지 않는다, 4번 회전하면 처음 모양이다, 모든 회전의 칸 목록은 가장 왼쪽 `dx`와 가장 위 `dy`가 0이다
- [X] T011 [P] `shared/src/rng.ts`를 구현한다: 32비트 부호 없는 정수 시드를 받는 mulberry32(`Math.imul`과 비트 연산만 사용), `int(n)`, 피셔-예이츠 섞기. `Math.random()`을 쓰지 않는다
- [X] T012 [P] `shared/src/pieces.ts`를 구현한다: 18종(F, F', I, L, L', N, N', P, P', T, U, V, W, X, Y, Y', Z, Z')의 칸 목록과 `orientation(type, rot)`(칸 목록, 너비, 높이). 회전은 시계 방향이고 화면 좌표(`y`가 아래로 커짐) 기준이다
- [X] T013 [P] `shared/tests/helpers/room.ts`에 글자 그림에서 `Room`을 만드는 테스트용 함수를 쓴다(`#` 벽, `.` 빈칸, `E` 출구, `S` 시작, 블록을 미리 놓을 수 있는 `B`). 이후 규칙 테스트가 이 함수를 쓴다

**Checkpoint**: 난수와 조각 테스트가 통과한다.

---

## Phase 3: User Story 1 - 조각을 골라 쌓아 캐릭터를 출구로 보낸다 (Priority: P1) 🎯 MVP

**Goal**: 준비된 방 하나에서 마우스·키보드·터치로 조각을 골라 쌓고, 캐릭터가 규칙대로 움직여 탈출하거나
실패하는 한 판을 끝까지 할 수 있다. 서버는 아직 쓰지 않는다.

**Independent Test**: `npm run dev:web`으로 화면을 열어 준비된 방에서 [spec.md](./spec.md) User Story 1의
인수 시나리오 18개를 확인한다. 규칙은 `npm test`로 확인한다.

### Tests for User Story 1 ⚠️

> 구현보다 먼저 쓰고, 실패하는 것을 확인한다. 확인할 내용은 [contracts/rules-module.md](./contracts/rules-module.md)의 "테스트로 확인할 것" 표를 따른다.

- [X] T014 [P] [US1] `shared/tests/bag.test.ts`: 여러 시드에서 `pieceAt(seed, 18k)`부터 18개에 18종이 한 번씩 나온다, 같은 시드와 같은 n은 항상 같은 조각이다, 시드가 다르면 순서가 다르다
- [X] T015 [P] [US1] `shared/tests/placement.test.ts`: 조각이 벽·블록·캐릭터 위에서 멈춘다(US1-6), 조각의 일부가 방 위로 삐져나오면 `landing`이 `null`이다(US1-14), 튀어나온 벽 아래 칸에는 떨어지지 않는다(Edge Case), `clampX`가 좌우 끝을 넘는 열을 안쪽으로 고친다, `landing`이 출구를 덮는지 알려 준다(US1-12)
- [X] T016 [P] [US1] `shared/tests/character.test.ts`: 한 칸 높이는 오른다(US1-8), 두 칸 이상은 못 오른다(US1-9), 머리 위나 옆 칸의 위가 막히면 못 오른다, 발밑이 비면 받쳐질 때까지 떨어진다, 계단이 이어지면 한 번에 끝까지 간다(US1-10), 출구에 못 갈 때 목적지는 가장 높은 칸이고 동률이면 출구와 가로로 가까운 칸 → 걸음 수가 적은 칸 → 왼쪽 칸 순이다, 걸어서 출구에 들어가면 탈출이다, 떨어지는 도중 출구를 지나도 탈출이다, 계단을 오를 때는 올라선 칸만 들어간 것으로 본다, 사방이 막히면 움직이지 않는다
- [X] T017 [P] [US1] `shared/tests/run.test.ts`: `createRun`이 손패 3개를 채우고 캐릭터를 처음 한 번 움직인다(US1-1), 놓으면 그 자리만 다음 조각이 되고 `placed`가 1 는다(US1-6, US1-7), 출구에 닿으면 `escaped`(US1-11), 출구가 덮이면 `failed`/`exit-covered`(US1-13), 손패 3개 모두 놓을 곳이 없으면 `failed`/`no-moves`(US1-15), 일부만 놓을 수 없으면 계속된다, 놓을 수 없는 놓기는 상태를 바꾸지 않고 `ok: false`와 이유를 준다(US1-14), 끝난 판에는 `run-ended`, `replay`는 `applyPlacement`를 차례로 부른 결과와 같다, `replay`는 마지막 놓기에서 탈출한 기록만 `escaped`로 본다, 정해 둔 방·시드·기록의 결과가 고정값과 같다

### Implementation for User Story 1

- [X] T018 [P] [US1] `shared/src/bag.ts`에 `pieceAt(seed, n)`을 구현한다. n을 18로 나눈 몫이 가방 번호, 나머지가 가방 안의 순서다. 가방마다 시드에서 따로 만든 난수로 18종을 섞는다. 방 만들기와 다른 난수 흐름을 쓴다([research.md](./research.md) R4)
- [X] T019 [P] [US1] `shared/src/placement.ts`에 조각 떨어뜨리기, `landing(room, state, placement)`, `clampX(room, type, rot, x)`를 구현한다. 조각은 방 위에서 수직으로 내려와 벽·블록·캐릭터 칸에 닿기 직전에 멈춘다. 멈춘 자리에서 칸 하나라도 `y < 0`이면 놓을 수 없다. `x`는 `0 ≤ x ≤ width − 조각 너비`여야 한다
- [X] T020 [US1] `shared/src/character.ts`에 캐릭터 이동을 구현한다. [spec.md](./spec.md) "캐릭터의 이동"의 걸음 규칙 1~3으로 갈 수 있는 칸을 너비 우선 탐색하고, 출구에 닿으면 탈출, 아니면 목적지 선택 규칙으로 고른다. 연출용으로 지나간 칸들(`path`)도 돌려준다
- [X] T021 [US1] `shared/src/run.ts`에 `RULES_VERSION = 1`, `createRun`, `applyPlacement`, `replay`를 구현한다. 결과의 모양은 [contracts/rules-module.md](./contracts/rules-module.md)를 따른다. 인자를 고치지 않고 새 값을 돌려준다(T018~T020에 기댄다)
- [X] T022 [P] [US1] `client/tests/reducer.test.ts`를 쓴다: 마우스가 가리킨 열로 조각이 온다(US1-16), 마우스 뒤 D 한 번은 정확히 한 칸 가고 마우스가 다시 움직이기 전까지 유지된다(US1-17), A·D는 끝에서 멈춘다(US1-3), W·Q가 회전하고 끝을 넘으면 안쪽으로 밀린다(US1-4), 1·2·3이 손패 선택을 바꾼다(US1-2), 드롭이 놓기 기록에 `{slot, rot, x}`를 더한다, 놓을 수 없는 드롭은 상태를 바꾸지 않고 알림을 세운다(FR-011), 입력을 연달아 넣어도 순서대로 처리된다
- [X] T023 [P] [US1] `client/src/game/fixtureRoom.ts`에 준비된 방 하나와 시드를 둔다. 서버가 생기기 전 화면 개발과 US1 확인에 쓴다. 탈출할 수 있는 방이어야 하며, 그 풀이를 `shared/tests/run.test.ts`의 고정값 테스트에서 재생한다
- [X] T024 [US1] `client/src/game/reducer.ts`를 구현한다. 화면 상태는 방, 시드, 놓기 기록, `RunState`, 고른 손패 자리, 회전, 열, 마지막 입력이 마우스인지 여부, 알림이다. 마우스 열은 조각 너비의 가운데 칸(`floor((너비 − 1) / 2)`)이 그 열에 오도록 `x`로 바꾼 뒤 `clampX`한다. 회전 뒤에는 마지막 입력이 마우스였으면 마우스 열에서 다시 계산하고, 아니면 `x`를 유지한 채 `clampX`한다. 규칙 계산은 `shared/src/run.ts`만 부른다
- [X] T025 [US1] `client/src/game/input.ts`를 구현한다. 키보드는 한글 입력 상태에서도 되도록 `event.code`(`KeyA`, `KeyD`, `KeyW`, `KeyQ`, `Space`, `Digit1~3`)로 받고 Space의 페이지 스크롤을 막는다. 포인터 좌표를 방의 열로 바꾸는 함수를 둔다. `pointerType`이 `mouse`이면 움직임이 열 지정, 누름이 드롭이다. `touch`이면 누름이 열 지정이고 드롭은 하지 않는다(FR-007, FR-008)
- [X] T026 [P] [US1] `client/src/components/Board.tsx`: SVG로 벽, 블록, 출구, 캐릭터, 방 위에서 대기하는 조각, 멈출 자리 미리보기를 그린다(FR-009). 미리보기가 출구를 덮으면 경고를 함께 표시한다(US1-12). `viewBox`로 창 크기에 맞춰 통째로 늘고 준다. 캐릭터는 `path`를 따라 걷는 연출을 CSS 전환으로 하되 규칙 상태와는 무관하다
- [X] T027 [P] [US1] `client/src/components/Hand.tsx`: 손패 3개를 그리고 고른 조각을 표시한다. 누르면 그 조각을 고른다(FR-010)
- [X] T028 [P] [US1] `client/src/components/Hud.tsx`: 놓은 조각 수와 새 판 버튼을 항상 보여 준다(FR-010)
- [X] T029 [P] [US1] `client/src/components/TouchControls.tsx`: 역방향 회전, 정방향 회전, 왼쪽 한 칸, 오른쪽 한 칸, 드롭 버튼(FR-008)
- [X] T030 [P] [US1] `client/src/components/ResultOverlay.tsx`: 탈출 화면(이번 판의 조각 수)과 실패 화면(이유)을 보여 주고, 두 화면 모두에 새 판 버튼을 둔다(FR-012)
- [X] T031 [US1] `client/src/App.tsx`와 `client/src/main.tsx`에서 reducer, 입력, 컴포넌트를 잇는다. 지금은 `fixtureRoom.ts`의 방으로 판을 시작하고 새 판도 같은 방을 다시 시작한다. 소리는 내지 않는다(FR-013)
- [X] T032 [US1] `client/src/styles.css`: 방 전체, 손패, 조작 버튼이 좁은 창과 휴대폰 화면에서 스크롤 없이 한 화면에 들어오게 한다(Edge Case). 터치 버튼은 손가락으로 누를 수 있는 크기로 한다
- [ ] T033 [US1] 브라우저에서 [spec.md](./spec.md) User Story 1의 인수 시나리오 1~18을 하나씩 확인하고, 통과 여부와 고친 문제를 `docs/devlog.md`에 적는다. 한 판에 걸린 시간도 재서 적는다(SC-003의 첫 측정)

**Checkpoint**: 서버 없이 한 판을 끝까지 할 수 있다. 규칙 테스트가 모두 통과한다. 여기까지가 MVP다.

---

## Phase 4: User Story 2 - 매번 다른 방을 받아 플레이하고 결과를 남긴다 (Priority: P2)

**Goal**: 서버가 확인된 방을 발급하고, 탈출 기록을 재생으로 확인해 저장하며, 내 기록을 보여 준다.

**Independent Test**: 로컬에서 새 판을 여러 번 시작해 방이 매번 다른지, 탈출 뒤 내 기록이 늘어나는지
보고, `npm test`의 API 테스트로 잘못된 제출이 거부되는지 확인한다.

### Tests for User Story 2 ⚠️

- [X] T034 [P] [US2] `shared/tests/generator.test.ts`: 같은 시드는 같은 방을 만든다, 만든 방은 `width` 6~10과 `height` 8~12이고 `rows`의 모양이 맞다, 출구는 빈칸이다, 시작 칸은 빈칸이고 발밑이 벽이나 바닥이다, 시작 상태에서 조각 없이 탈출되는 방은 나오지 않는다, `shapeHash`는 모양이 같으면 같고 다르면 다르다
- [X] T035 [P] [US2] `shared/tests/solver.test.ts`: 시드 200개에서 `solve`가 찾은 풀이를 `replay`하면 모두 `escaped`다(FR-004), 출구가 벽으로 완전히 둘러싸인 방에서는 `null`이다, 같은 방과 시드에는 같은 풀이를 낸다
- [X] T036 [P] [US2] `server/tests/validate.test.ts`: UUID 형식 검사, `placements`가 배열이 아닌 경우, 길이 0과 25, `slot` 3, `rot` 9, `x`가 소수·음수·10 이상인 경우, 알 수 없는 필드가 섞인 경우를 다룬다
- [X] T037 [US2] `server/tests/api.test.ts`를 쓴다. `server/tests/helpers/testEnv.ts`로 로컬 D1을 얻어 스키마를 적용하고 시험용 방(풀이 포함)을 넣은 뒤, `handle(request, env)`에 `Request`를 직접 넘긴다. [contracts/http-api.md](./contracts/http-api.md)의 "인수 시나리오와의 대응" 표 전부와 다음을 확인한다: `playerId` 없이 발급하면 새 플레이어가 생긴다(US2-1), 연달아 발급한 방이 서로 다르다(US2-2), 풀의 방을 모두 받으면 가장 오래된 방을 다시 준다, 방이 없으면 `503 NO_ROOM`, 풀이 그대로 제출하면 `200`과 서버가 센 `pieceCount`(US2-4), `stats`가 1씩 는다(US2-5), 탈출하지 않는 기록은 `422 NOT_ESCAPED`(US2-7), 같은 판 재제출은 `409 ALREADY_SAVED`, 없는 판과 남의 판은 `404 RUN_NOT_FOUND`(US2-8), 본문에 `pieceCount`를 넣어도 무시된다(SC-007), 10KB 초과는 `413`, 없는 경로는 `404`, 다른 메서드는 `405`, 한국 시간 자정 전후로 `escapedToday`가 갈린다(시계를 주입해 확인), 거부된 제출 뒤에는 `stats`가 그대로다, 발급만 받고 제출하지 않은 판은 `stats`에 반영되지 않는다(Edge Case)

### Implementation for User Story 2

- [X] T038 [US2] `shared/src/generator.ts`에 `generateRoom(seed, options)`와 `shapeHash(room)`을 구현한다. 바닥의 높낮이, 옆벽의 턱, 방 안의 벽, 위쪽 모서리 윤곽을 시드에서 정한다([research/spike-solver.mjs](./research/spike-solver.mjs)의 방식을 출발점으로 삼되 새로 쓴다). 출구는 위쪽 1/3의 빈칸, 시작 칸은 바닥 위이고 출구보다 3칸 이상 아래다. 조건을 못 맞추면 `null`이다. 이 단계에서는 `lasers`를 빈 배열로 둔다
- [X] T039 [US2] `shared/src/solver.ts`에 `solve(room, seed, options)`를 구현한다. 빔 탐색이며 기본 빔 폭 60, 최대 깊이 16이다. 각 단계에서 손패 × 서로 다른 회전 × 열의 모든 놓기를 `applyPlacement`로 적용하고, 출구를 덮거나 놓을 수 없는 수는 버리고, 캐릭터와 출구의 세로 거리 × 10 + 가로 거리가 작은 상태를 남긴다. 규칙은 `shared/src/run.ts`만 쓰고 따로 구현하지 않는다
- [X] T040 [US2] `server/migrations/0001_init.sql`을 [data-model.md](./data-model.md) 2절대로 쓴다. `players`(`id` TEXT PK, `created_at` INTEGER NOT NULL), `rooms`(`id` INTEGER PK, `seed` INTEGER NOT NULL이고 0 ~ 4294967295, `rules_version` INTEGER NOT NULL, `layout` TEXT NOT NULL, `shape_hash` TEXT NOT NULL, `has_laser` INTEGER NOT NULL이고 0 또는 1, `solution` TEXT NOT NULL, `solution_length` INTEGER NOT NULL, `created_at` INTEGER NOT NULL, UNIQUE(`seed`, `rules_version`), UNIQUE(`shape_hash`, `rules_version`)), `runs`(`id` TEXT PK, `player_id` TEXT NOT NULL FK → players, `room_id` INTEGER NOT NULL FK → rooms, `status` TEXT NOT NULL이고 `'issued'` 또는 `'escaped'`, `issued_at` INTEGER NOT NULL, `escaped_at`·`piece_count`·`placements`는 NULL 가능, CHECK: `status = 'escaped'`이면 셋 모두 NULL이 아님, 색인(`player_id`, `status`)). `package.json`에 `db:migrate:local`과 `db:migrate:remote`를 더한다
- [X] T041 [US2] `server/scripts/generateRooms.ts`를 쓴다. Node에서 실행하며 개수를 인자로 받는다. 무작위 시드로 방 만들기 → 풀이 → `replay`로 탈출 재확인 → `solution_length`가 3 이상인 방만 `server/.generated/rooms.sql`에 `INSERT OR IGNORE`문으로 쓴다. 시도한 시드 수, 풀이를 찾은 비율, 방 하나당 시간, 풀이 길이 분포를 출력한다. `package.json`에 `rooms:generate`, `rooms:load:local`, `rooms:load:remote`(`wrangler d1 execute pento-escape --file`)를 더한다
- [X] T042 [US2] `server/scripts/verifyRooms.ts`를 쓴다. `wrangler d1 execute --json`으로 현재 규칙 버전의 `rooms`를 모두 읽어 `solution`을 `replay`로 재생하고, 확인한 수와 실패한 방의 `id`를 출력하며 실패가 있으면 0이 아닌 코드로 끝난다(SC-004). `package.json`에 `rooms:verify:local`과 `rooms:verify:remote`를 더한다
- [X] T043 [P] [US2] `server/src/validate.ts`를 구현한다: UUID 검사, 발급 요청 본문 검사, 결과 제출 본문 검사(`placements` 길이 1~24, `slot` ∈ {0,1,2}, `rot` ∈ {0,1,2,3}, `x`는 0 이상 10 미만의 정수). 검사한 필드만 담은 새 값을 돌려준다
- [X] T044 [P] [US2] `server/src/rooms.ts`에 방 고르는 규칙을 구현한다: 현재 `rules_version`의 방 중 이 플레이어가 받은 적 없는 방을 무작위로 하나, 없으면 이 플레이어가 받은 지 가장 오래된 방, 현재 버전의 방이 하나도 없으면 없음
- [X] T045 [P] [US2] `server/src/stats.ts`에 내 기록 질의를 구현한다. 탈출한 판 수, 한국 시간 오늘 0시 이상 내일 0시 미만에 탈출한 판 수, `piece_count`의 최솟값(없으면 `null`). 오늘의 시작은 주어진 현재 시각(밀리초)에서 `floor((now + 9시간) / 하루) × 하루 − 9시간`으로 구한다
- [X] T046 [US2] `server/src/routes/runs.ts`에 `POST /api/runs`(플레이어가 없으면 `crypto.randomUUID()`로 만들기, 방 고르기, `runs`에 `issued` 행 넣기, `201` 응답)와 `POST /api/runs/:runId/result`를 구현한다. 결과 제출은 [contracts/http-api.md](./contracts/http-api.md)의 "서버의 처리 순서" 6단계를 그대로 따르고, 저장은 `UPDATE runs SET ... WHERE id = ? AND status = 'issued'`의 바뀐 행 수로 판정한다. 응답에 `solution`을 넣지 않는다
- [X] T047 [P] [US2] `server/src/routes/playerStats.ts`에 `GET /api/players/:playerId/stats`를 구현한다. 모르는 `playerId`에도 `200`과 0으로 채운 값을 준다. UUID 형식이 아니면 `400 INVALID_ID`
- [X] T048 [P] [US2] `server/src/routes/health.ts`에 `GET /api/health`를 구현한다: `ok`, `db`, `rulesVersion`, `roomPool`(현재 규칙 버전의 방 수). DB에 닿지 않으면 `503`
- [X] T049 [US2] `server/src/handler.ts`에 `handle(request, env, now = Date.now)`를 구현하고 `server/src/index.ts`가 `export default { fetch }`로 이를 부르게 한다. 경로와 메서드로 분기하고(`404 NOT_FOUND`, `405 METHOD_NOT_ALLOWED`), 본문 10KB 제한(`413 BODY_TOO_LARGE`), JSON 파싱 실패(`400 INVALID_BODY`), 잡히지 않은 오류(`500 INTERNAL`, 내부 정보 없이)를 처리한다. 오류 형식은 `{ "error": { "code", "message" } }`다. `Request`/`Response`/`URL` 외의 Workers 전용 API를 쓰지 않는다
- [X] T050 [P] [US2] `client/src/storage.ts`에 `pento.playerId` 읽기·쓰기를 구현한다. 저장소 객체를 인자로 받아 테스트에서 가짜를 넣을 수 있게 하고, UUID 형식이 아니면 버린다(FR-014)
- [X] T051 [P] [US2] `client/src/api.ts`에 판 발급, 결과 제출, 내 기록 조회를 구현한다. 경로는 같은 주소의 `/api/...`다. 네트워크 실패와 서버의 오류 응답을 구분해 돌려준다
- [X] T052 [US2] `client/src/App.tsx`와 `client/src/game/reducer.ts`를 서버와 잇는다. 접속하면 닉네임·로그인 없이 판을 발급받아 시작한다(US2-1). 새 판 버튼은 새 판을 발급받는다(US2-2). 발급에 실패하면 연결 실패 안내와 다시 시도 버튼을 보여 준다(Edge Case). 발급 응답의 `rulesVersion`이 화면의 `RULES_VERSION`과 다르면 판을 시작하지 않고 새로 고침을 안내한다. 탈출하면 놓기 기록을 자동으로 제출한다(US2-4, FR-015). `fixtureRoom.ts`는 테스트에서만 쓴다
- [X] T053 [US2] `client/src/components/ResultOverlay.tsx`와 `client/src/components/Hud.tsx`에 저장 결과(저장 중, 성공, 실패)와 내 기록(탈출한 판 수, 오늘 탈출한 판 수, 가장 적게 쓴 조각 수)을 표시한다(US2-5, FR-018). 랭킹이나 다른 플레이어의 정보는 넣지 않는다(FR-019)
- [X] T054 [US2] 로컬에서 끝까지 확인한다: `npm run db:migrate:local` → `npm run rooms:generate -- 200` → `npm run rooms:load:local` → `npm run rooms:verify:local` → 개발 서버에서 [quickstart.md](./quickstart.md)의 V1, V7, V8. 생성 스크립트가 출력한 비율·시간과 확인 결과를 `docs/devlog.md`에 적는다. 비율이 실험값(47%)보다 크게 낮으면 생성기의 조건을 고친다

**Checkpoint**: 로컬에서 새 판 받기 → 플레이 → 탈출 → 결과 저장 → 내 기록 표시가 된다. API 테스트가 통과한다.

---

## Phase 5: 첫 배포

**Purpose**: 과제의 필수 조건인 외부 접속 가능한 배포를 일찍 확보하고, 배포에서만 드러나는 문제를 먼저
만난다([plan.md](./plan.md) 구현 순서 5단계).

- [X] T055 Cloudflare에 D1을 만든다. **개발자가 직접 할 일**: Cloudflare 계정 만들기와 `npx wrangler login`. 그 뒤 `npx wrangler d1 create pento-escape`(위치는 아시아로 지정)를 실행하고 출력된 `database_id`를 `wrangler.jsonc`에 적는다
- [X] T056 배포 D1을 채운다: `npm run db:migrate:remote` → `npm run rooms:generate -- 1000` → `npm run rooms:load:remote` → `npm run rooms:verify:remote`. 확인된 방의 수를 `docs/devlog.md`에 적는다
- [X] T057 `package.json`에 `deploy`(`vite build` 뒤 `wrangler deploy`)를 더하고 배포한다. 배포 주소를 `docs/devlog.md`와 `README.md`에 적는다
- [ ] T058 [quickstart.md](./quickstart.md)의 "배포 뒤 확인" 1~8을 개발 환경 밖의 네트워크에 있는 PC와 휴대폰에서 각각 한다(SC-010). 결과 제출 요청의 CPU 시간, 접속부터 첫 조각까지의 시간(SC-001), 탈출 뒤 내 기록이 바뀔 때까지의 시간(SC-006)을 재서 날짜, 기기, 통과 여부, 문제와 해결과 함께 `docs/devlog.md`에 적는다

**Checkpoint**: 배포 주소에서 핵심 흐름이 끝까지 된다. 이 시점부터 과제의 배포 조건을 만족한다.

---

## Phase 6: User Story 3 - 큐가 잡히면 떠났다가 돌아와서 이어 한다 (Priority: P3)

**Goal**: 하던 판이 기기에 남아 다시 접속하면 그대로 이어지고, 저장하지 못한 결과는 다시 보낼 수 있으며,
처음 온 플레이어는 조작과 목표를 안내받는다.

**Independent Test**: 판을 진행하다 탭을 닫고 다시 열어 상태가 같은지, 네트워크를 끊고 끝까지 한 뒤 다시
보내기가 되는지, 기기 저장소를 비운 뒤 접속해 안내가 나오는지 확인한다.

### Tests for User Story 3 ⚠️

- [X] T059 [P] [US3] `client/tests/storage.test.ts`: `pento.currentRun`(`{run, placements}`)을 저장하고 읽으면 같은 값이다, 읽은 기록을 `replay`한 상태가 떠나기 전 상태와 같다(US3-1), 형식이 깨진 값은 버린다, `run.rulesVersion`이 화면의 `RULES_VERSION`과 다르면 버린다, `pento.pendingResult`(`{runId, placements}`)와 `pento.guideSeen`(`"1"`)을 저장하고 읽는다, 저장소가 꽉 차거나 막혀 예외가 나도 게임은 계속된다

### Implementation for User Story 3

- [X] T060 [US3] `client/src/storage.ts`에 `pento.currentRun`, `pento.pendingResult`, `pento.guideSeen`의 읽기·쓰기·지우기와 형식 검사를 더한다([data-model.md](./data-model.md) 3절)
- [X] T061 [US3] `client/src/App.tsx`와 `client/src/game/reducer.ts`: 판을 발급받을 때와 조각을 놓을 때마다 `pento.currentRun`을 저장한다. 접속했을 때 저장된 판이 있으면 서버에 묻지 않고 놓기 기록을 재생해 이어 간다(US3-1, FR-020). 판이 끝나거나 새 판을 시작하면 지운다. 판을 시작한 뒤에는 서버 호출 없이 끝까지 진행된다(US3-3, FR-021)
- [X] T062 [US3] `client/src/App.tsx`와 `client/src/components/ResultOverlay.tsx`: 결과 제출에 실패하면 `pento.pendingResult`에 남기고 실패 안내와 다시 보내기 버튼을 보여 준다(Edge Case). 다음에 접속했을 때 남아 있으면 자동으로 한 번 다시 보낸다. 저장에 성공하거나 `409`, `404`, `422`를 받으면 지운다. 제출하지 못한 상태에서도 새 판을 시작할 수 있다
- [X] T063 [P] [US3] `client/src/components/Guide.tsx`: `pento.guideSeen`이 없으면 첫 판에서 조작(마우스로 위치 지정, A·D 한 칸 이동, W·Q 회전, Space 드롭, 손패 선택)과 목표(캐릭터를 출구로)를 안내하고, 닫으면 `pento.guideSeen`을 남긴다(US3-4, FR-022). 터치 기기에서는 터치 조작으로 안내한다
- [X] T064 [US3] 브라우저에서 User Story 3의 인수 시나리오 1~4와 [quickstart.md](./quickstart.md)의 V9, V10, V11을 확인하고(SC-008), 배포한 뒤 배포 주소에서도 V9를 확인한다. 결과를 `docs/devlog.md`에 적는다

**Checkpoint**: 탭을 닫았다 열어도 판이 이어지고, 끊긴 상태에서 탈출한 판도 나중에 저장된다.

---

## Phase 6.5: 추가 요구 - 길 막힘 실패와 휠 회전 (2026-12-08)

**Goal**: 출구로 가는 길이 완전히 막힌 판을 실패로 끝내고, 마우스 휠로 조각을 회전한다. 개발자가 플레이해
보고 요청한 변경이다. [spec.md](./spec.md)의 규칙(회전, 실패 조건), US1 시나리오 19~21, Edge Cases,
FR-007, FR-009를 먼저 고쳤다.

**Independent Test**: 조각으로 캐릭터나 출구를 둘러싸 실패 화면이 나오는지, 그 자리에 가져갔을 때 경고가
나오는지, 휠 한 칸에 조각이 90도 도는지 확인한다. 방 풀의 저장된 풀이가 모두 그대로 탈출되는지 다시
확인한다.

- [X] T086 [P] `shared/tests/character.test.ts`와 `shared/tests/run.test.ts`: `exitConnected`(이어져 있음, 벽으로 갈림, 블록으로 갈림, 대각선으로만 닿는 칸은 이어진 것이 아님), 놓기로 캐릭터를 가두면 `failed`/`path-blocked`(US1-21), 출구를 덮으면 여전히 `exit-covered`, 길이 좁아졌을 뿐이면 `playing`, `failureAfter`가 `applyPlacement`의 `failReason`과 같음(US1-20), 무작위로 진행한 판(시드 1~300)에서 길이 막힌 뒤에는 어떤 놓기로도 탈출하지 못함
- [X] T087 `shared/src/character.ts`에 `exitConnected(room, blocks, from)`를, `shared/src/run.ts`의 `settle`에 길 막힘 판정을, `failureAfter`를 구현한다. `shared/src/types.ts`의 `FailReason`에 `"path-blocked"`를 더한다. 판정 순서와 `RULES_VERSION`을 올리지 않는 이유는 [contracts/rules-module.md](./contracts/rules-module.md)에 있다
- [X] T088 [P] `client/tests/input.test.ts`: 휠 한 칸(아래)은 시계 방향 한 번, 위는 반시계 방향 한 번, 잘게 쪼개진 입력은 모아서 한 번, 방향이 바뀌거나 한동안 쉬면 모은 값을 버림, 줄 단위 입력(deltaMode 1)도 한 칸으로 셈
- [X] T089 `client/src/game/input.ts`에 휠 입력을 회전으로 바꾸는 함수를 더하고 `client/src/components/Game.tsx`에서 창의 `wheel` 이벤트에 잇는다(US1-19, FR-007). Ctrl과 함께 굴린 것(브라우저 확대)과 안내가 열려 있을 때는 받지 않는다
- [X] T090 화면 문구: `client/src/components/Game.tsx`의 안내 한 줄에 놓으면 실패하는 이유별 경고(FR-009), `client/src/components/Board.tsx`의 미리보기 경고 색, `client/src/components/ResultOverlay.tsx`의 길 막힘 실패 문구, `client/src/components/Guide.tsx`의 회전 안내에 마우스 휠
- [X] T091 `npm run rooms:verify:local`과 `npm run rooms:verify:remote`로 저장된 풀이가 새 판정에서도 모두 탈출하는지 확인하고, 브라우저에서 US1 시나리오 19~21을 확인한다. 결과를 `docs/devlog.md`에 적는다

**Checkpoint**: 길이 막힌 판이 실패로 끝나고, 휠로 회전된다. 저장된 방과 서버의 판정은 그대로다.

---

## Phase 7: User Story 4 - 레이저가 있는 방을 플레이한다 (Priority: P4)

**Goal**: 일부 판에 레이저가 나오고, 캐릭터는 광선을 넘지 못하며, 조각으로 광선을 막아 길을 연다.

**Independent Test**: 레이저가 있는 방에서 캐릭터가 광선 앞에서 멈추는지, 조각으로 막으면 지나가는지,
그 판의 결과 저장이 다른 판과 같게 되는지 확인한다.

### Tests for User Story 4 ⚠️

- [X] T065 [P] [US4] `shared/tests/laser.test.ts`: 광선은 발사기에서 방향대로 처음 만나는 빈칸부터 벽이나 블록 앞까지다, 가로와 세로 방향 모두 된다, 방 바깥(`x = -1`, `x = width`, `y = height`)의 발사기도 된다, 광선 위에 블록이 놓이면 그 뒤쪽 칸은 광선이 아니다(US4-3)
- [X] T066 [P] [US4] `shared/tests/character.test.ts`에 레이저 경우를 더한다: 광선 칸으로는 걷지 못한다(US4-2), 머리 위나 올라설 칸에 광선이 있으면 오르지 못한다, 떨어지는 길에 광선이 있으면 그 방향으로 가지 않는다(US4-5), 광선을 블록으로 막으면 지나간다(US4-4), 광선은 조각이 떨어지는 것을 막지 않는다

### Implementation for User Story 4

- [X] T067 [US4] `shared/src/laser.ts`에 `beamCells(room, state)`를 구현한다. 화면이 광선을 그릴 때 쓰는 `laserBeam(room, blocks, laser)`와 캐릭터 이동에 넘기는 `beamMask(room, blocks)`도 여기에 둔다
- [X] T068 [US4] `shared/src/character.ts`와 `shared/src/run.ts`에 레이저를 반영한다. 조각이 고정될 때마다 광선을 다시 계산하고, 캐릭터는 광선 칸을 지나갈 수 없는 칸으로 본다. `RULES_VERSION`을 2로 올린다
- [X] T069 [US4] `shared/src/generator.ts`에 레이저 옵션을 더한다. 방의 30%에 발사기 하나를 벽이나 방 바깥 경계에 둔다. 두는 자리의 조건은 [data-model.md](./data-model.md)의 "생성기가 레이저를 두는 자리"를 따른다. 시작 칸은 광선이 지나지 않아야 한다. `shared/tests/generator.test.ts`에 이 조건의 테스트를 더한다. `server/scripts/generateRooms.ts`가 `has_laser`를 채우게 한다
- [X] T070 [US4] `client/src/components/Board.tsx`에 발사기와 광선이 지나는 칸을 그린다. 블록에 막혀 짧아지면 바로 바뀐다(US4-1, FR-024). 미리보기 단계에서는 광선을 바꾸지 않는다. 광선이 남아 있는 동안 `client/src/components/Game.tsx`의 안내 한 줄에 광선의 뜻을 알린다. `client/src/parse.ts`는 발사기가 방 안이나 방 바로 바깥에 있는지 확인한다
- [X] T071 [US4] 새 규칙 버전의 방 풀을 만들어 로컬에 넣고 확인한다(`rooms:generate -- 1000` → `rooms:load:local` → `rooms:verify:local`). 레이저 방의 수와 풀이를 찾은 비율을 `docs/devlog.md`에 적는다(FR-025)
- [X] T072 [US4] 배포한다. 순서는 `rooms:load:remote` → `rooms:verify:remote` → `npm run deploy`다(순서가 바뀌면 새 버전의 방이 없어 `503 NO_ROOM`이 난다). 배포 주소에서 User Story 4의 인수 시나리오 1~5와 [quickstart.md](./quickstart.md)의 V14, 레이저 판의 결과 저장을 확인하고 `docs/devlog.md`에 적는다

**Checkpoint**: 레이저가 있는 판이 발급되고, 규칙대로 동작하며, 결과가 저장된다.

---

## Phase 7.5: 추가 요구 - 다음 조각 미리보기, 캐릭터 이동 미리보기, 방 난이도 상향 (2026-12-09)

**Goal**: 플레이테스트 피드백 반영. 다음 조각 3개 미리보기, 조각을 놓았을 때 캐릭터가 이동할 예상 위치·경로
미리보기, 방 난이도 상향(방 크기 8~10×10~12, 출구 맨 위 2줄, 높이 차 6 이상, 장애물 1~2개, 레이저 50%/1~2개,
풀이 길이 5개 이상). [spec.md](./spec.md)와 [data-model.md](./data-model.md)를 먼저 고쳤다.

- [X] T092 [P] `shared/src/bag.ts`에 `upcomingPieces(seed, drawn, count)`를 더하고 `shared/tests/bag.test.ts`에 테스트를 쓴다
- [X] T093 `shared/src/generator.ts`의 방 크기(8~10×10~12), 출구 위치(위 2줄), 시작 높이 차(6칸 이상), 턱·떠 있는 벽(각 1~2개), 레이저(50%, 1~2개)를 조정하고 `shared/tests/generator.test.ts`를 맞춘다
- [X] T094 `client/src/components/Hand.tsx`, `Game.tsx`, `styles.css`에 다음 조각 3개 미리보기를 더한다(US1-22, FR-010)
- [X] T095 `client/src/components/Board.tsx`, `Game.tsx`, `styles.css`에 조각을 놓았을 때 캐릭터가 이동할 예상 위치와 경로 미리보기를 더한다(US1-23, FR-009)
- [X] T096 `server/scripts/generateRooms.ts`, `server/src/rooms.ts`, `server/tests/helpers/testEnv.ts`의 풀이 길이 하한을 5로 올리고, 기존 미참조 쉬운 방을 정리한 뒤 새 방 풀을 만들어 로컬·배포 D1에 반영·검증한다(T079)
- [X] T097 배포 후 동작을 확인하고 변경 내용과 측정 결과를 `docs/devlog.md`에 적는다

---

## Phase 8: User Story 5 - 포탈이 있는 방을 플레이한다 (Priority: P5, 선택 확장)

**Goal**: 일부 판에 짝을 이루는 포탈이 나오고 캐릭터가 포탈을 거쳐 이동한다.

**⚠️ 선택**: Phase 7까지 배포를 마친 뒤 일정이 남을 때만 한다. 하지 않기로 하면 이 단계 전체를 건너뛰고
그 결정을 `docs/devlog.md`에 적는다.

**Independent Test**: 포탈이 있는 판에서 캐릭터가 포탈을 거쳐 이동하는지, 덮인 포탈은 작동하지 않는지
확인한다.

- [ ] T073 [US5] 코드보다 먼저 설계 문서를 고친다(원칙 I): `specs/001-pento-escape-game/data-model.md`의 `Room`에 포탈 쌍을 더하고, `specs/001-pento-escape-game/contracts/rules-module.md`의 테스트 표에 포탈을 더한다. 떨어지는 도중 포탈을 지날 때의 동작처럼 [spec.md](./spec.md)에 없는 세부는 스펙에 먼저 적는다
- [ ] T074 [P] [US5] `shared/tests/portal.test.ts`: 포탈 칸에 들어가면 짝 포탈 칸으로 옮겨진 것까지 포함해 갈 수 있는 칸을 따진다(US5-1), 한쪽이 블록으로 덮이면 순간 이동하지 않는다(US5-2), 조각은 순간 이동하지 않고 포탈 칸을 빈칸처럼 차지한다(US5-3)
- [ ] T075 [US5] `shared/src/character.ts`에 포탈 이동을 구현하고 `shared/src/types.ts`의 `Room`에 포탈을 더한다(FR-026, FR-027). `shared/src/run.ts`의 `RULES_VERSION`을 3으로 올린다
- [ ] T076 [US5] `shared/src/generator.ts`에 포탈 옵션을 더하고 `client/src/components/Board.tsx`에 포탈을 그린다
- [ ] T077 [US5] 방 풀을 다시 만들어 올리고 배포한 뒤(T072와 같은 순서) User Story 5의 인수 시나리오 1~3을 확인하고 `docs/devlog.md`에 적는다

**Checkpoint**: 포탈이 있는 판이 발급되고 규칙대로 동작한다.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: 측정, 조정, 그리고 과제 제출물.

- [ ] T078 [quickstart.md](./quickstart.md)의 "재서 기록할 값"을 모두 잰다: SC-001(접속 → 첫 조각), SC-002(처음 보는 사람의 첫 탈출, 다른 사람에게 설명 없이 시켜 본다), SC-003(한 판의 길이), SC-006, SC-009(입력 반응). 기준에 안 맞는 항목과 조치를 `docs/devlog.md`에 적는다
- [X] T079 SC-002나 SC-003이 기준에서 벗어나면 `server/scripts/generateRooms.ts`의 `solution_length` 하한·상한이나 `shared/src/generator.ts`의 방 크기를 고친다. 바꾸는 값이 [spec.md](./spec.md)의 Assumptions와 다르면 스펙을 먼저 고친다. 방 풀을 다시 만들어 올린다
- [ ] T080 [quickstart.md](./quickstart.md)의 "직접 확인하는 시나리오" V1~V14와 "잘못된 제출 확인"을 배포 주소에서 처음부터 끝까지 다시 하고, [quickstart.md](./quickstart.md)의 명령이 실제 스크립트 이름과 같은지 맞춘다
- [X] T081 [P] `README.md`를 쓴다: 무엇을 하는 서비스인지, 배포 주소, 로컬 실행 방법, 폴더 구조, 문서 위치
- [X] T082 [P] 기획 문서 `docs/prd.md`를 쓴다: 문제(큐 대기 시간), 대상 사용자, 핵심 기능과 범위, 범위에서 뺀 것(랭킹, 닉네임)과 이유. [spec.md](./spec.md)와 `docs/devlog.md`의 내용에서 가져온다
- [X] T083 [P] 스터디 문서 `docs/study.md`를 쓴다. 항목마다 "몰랐던 것 → 공부한 자료·방법 → 적용과 결과" 형식이다. `docs/devlog.md`의 "스터디 문서에 옮길 후보"와 구현 중 막혔던 문제에서 가져온다
- [X] T084 회고 문서 `docs/retrospective.md`를 쓴다: 스펙이 바뀐 지점과 이유, 막혔던 문제와 해결, 측정 결과, 다시 한다면 다르게 할 것. `docs/devlog.md`를 근거로 한다
- [X] T085 발표 자료 `docs/presentation.pptx`를 만든다. 순서는 문제와 기획 → 설계와 스펙 → 배포 서비스 시연 → 변경과 회고다. T082~T084가 끝난 뒤에 한다

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: 바로 시작한다.
- **Foundational (Phase 2)**: Setup 뒤. 모든 스토리가 여기에 기댄다.
- **US1 (Phase 3)**: Foundational 뒤. 다른 스토리에 기대지 않는다.
- **US2 (Phase 4)**: US1의 규칙 모듈(T018~T021)과 화면(T024, T031)에 기댄다. 서버가 같은 규칙으로 재생하고, 화면이 이미 있어야 잇기 때문이다.
- **첫 배포 (Phase 5)**: US2 뒤. T055는 개발자의 Cloudflare 계정이 있어야 한다.
- **US3 (Phase 6)**: US2 뒤(이어 할 판과 다시 보낼 결과가 서버 연동에서 나온다). 첫 배포와는 순서가 바뀌어도 된다.
- **US4 (Phase 7)**: US2 뒤. US3과는 서로 기대지 않는다.
- **US5 (Phase 8)**: US4 뒤, 선택.
- **Polish (Phase 9)**: 하기로 한 스토리가 모두 끝난 뒤. T081~T083은 그 전에 써 두어도 된다.

### User Story Dependencies

```text
Setup → Foundational → US1 → US2 → 첫 배포 → US3 ─┐
                                          └→ US4 ─┴→ (US5) → Polish
```

스토리들이 서로 완전히 독립이 아닌 이유: 게임 규칙(US1)이 모든 것의 바탕이고, 서버 연동(US2)이 있어야
이어 할 대상(US3)과 레이저 방의 발급(US4)이 생긴다. 대신 각 스토리는 그 단계가 끝난 시점에 따로 확인할
수 있다.

### Within Each User Story

- 테스트 태스크를 먼저 쓰고 실패를 확인한 뒤 구현한다.
- 규칙 모듈 → 서버 → 화면 → 직접 확인 순이다.
- 각 단계의 마지막 태스크(직접 확인)가 끝나야 그 스토리를 완료로 본다(원칙 IV).

### Parallel Opportunities

- Phase 2: T009~T013은 서로 다른 파일이다.
- Phase 3: 테스트 T014~T017, 구현 T018·T019, 컴포넌트 T026~T030.
- Phase 4: 테스트 T034~T036, 서버 조각 T043~T045와 T047·T048, 화면 조각 T050·T051.
- Phase 9: 문서 T081~T083.

1인 개발이므로 실제로는 순서대로 한다. [P]는 "이 묶음은 순서를 바꿔도 된다"는 뜻으로 읽으면 된다.

---

## Parallel Example: User Story 1

```text
# 규칙 테스트를 먼저 한꺼번에 쓴다:
T014 shared/tests/bag.test.ts
T015 shared/tests/placement.test.ts
T016 shared/tests/character.test.ts
T017 shared/tests/run.test.ts

# 화면 컴포넌트는 reducer(T024)가 끝난 뒤 어떤 순서로든 만든다:
T026 client/src/components/Board.tsx
T027 client/src/components/Hand.tsx
T028 client/src/components/Hud.tsx
T029 client/src/components/TouchControls.tsx
T030 client/src/components/ResultOverlay.tsx
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 Setup → Phase 2 Foundational
2. Phase 3 User Story 1
3. **멈추고 확인**: T033에서 인수 시나리오 18개를 직접 확인한다. 이 시점에 게임 자체가 재미있는지, 한 판
   길이가 맞는지 본다. 규칙을 바꿔야 하면 서버를 만들기 전인 지금이 가장 싸다.

### Incremental Delivery

1. US1 → 서버 없이 플레이 가능 (MVP)
2. US2 → 매번 다른 방, 결과 저장 → **첫 배포** (과제의 배포 조건 충족)
3. US3 → 이어 하기 → 배포
4. US4 → 레이저 → 배포
5. US5는 일정이 남을 때만
6. Polish → 측정, 문서, 발표 자료

각 배포 뒤에는 [quickstart.md](./quickstart.md)의 "배포 뒤 확인"을 다시 한다.

### 요구사항과 태스크의 대응

| 요구사항 | 태스크 |
|---|---|
| FR-001 규칙 적용 | T014~T021 |
| FR-002 서버가 판 발급, 시드로 결정 | T038, T044, T046 |
| FR-003 같은 시드·같은 입력은 같은 결과 | T009, T011, T017, T021 |
| FR-004 발급하는 판은 탈출 가능 확인 | T035, T039, T041, T042, T056 |
| FR-005 연속으로 받는 방은 모양이 다름 | T037, T040, T044 |
| FR-006 닉네임·로그인 없이 시작 | T046, T052 |
| FR-007 마우스·키보드 조작 | T022, T024, T025 |
| FR-008 터치 조작 | T025, T029, T032 |
| FR-009 미리보기와 출구 덮임 경고 | T015, T019, T026 |
| FR-010 항상 표시하는 정보 | T026, T027, T028 |
| FR-011 놓을 수 없음 알림 | T022, T024 |
| FR-012 탈출·실패 화면 | T030 |
| FR-013 기본 무음 | T031 |
| FR-014 같은 브라우저는 같은 플레이어 | T050, T052 |
| FR-015 놓기 기록 제출 | T051, T052 |
| FR-016 서버 재생 확인, 조각 수는 서버가 계산 | T037, T046 |
| FR-017 잘못된 제출 거부 | T036, T037, T043, T046, T049 |
| FR-018 내 기록 | T045, T047, T053 |
| FR-019 랭킹 없음 | T053 |
| FR-020 기기에 판 보존 | T059, T060, T061 |
| FR-021 네트워크 없이 끝까지 | T061, T062 |
| FR-022 첫 판 안내 | T063 |
| FR-023~025 레이저 | T065~T072 |
| FR-026~027 포탈 (선택) | T073~T077 |
| SC-001~SC-010 | T033, T054, T058, T064, T078, T080 |

---

## Notes

- 태스크 하나를 끝내면 체크하고, 태스크나 논리적 묶음 단위로 작게 커밋한다. 커밋 메시지에 스토리나
  요구사항 번호를 적는다(원칙의 워크플로).
- 구현 중 동작을 바꿔야 하면 코드보다 [spec.md](./spec.md)를 먼저 고치고 이유를 `docs/devlog.md`에
  적는다(원칙 I).
- 같은 놓기 기록의 탈출 여부나 조각 수가 달라질 수 있는 변경을 하면 `RULES_VERSION`을 올리고 방 풀을
  다시 만든다. 기준은 [contracts/rules-module.md](./contracts/rules-module.md)의 "버전"에 있다.
- 막힌 문제와 해결은 그날 `docs/devlog.md`에 적는다. 회고와 스터디 문서의 근거가 된다.
- 개발자가 설명할 수 없는 코드는 넣지 않는다(원칙 V). 태스크를 끝낼 때마다 그 코드가 무엇을 왜 하는지
  말로 설명해 본다.
