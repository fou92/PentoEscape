# Implementation Plan: 펜토 이스케이프 — 펜토미노를 쌓아 탈출하는 퍼즐

**Branch**: `001-pento-escape-game` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-pento-escape-game/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

게임 매칭 큐를 기다리는 동안 하는 1인용 퍼즐이다. 손패의 펜토미노 3개 중 하나를 골라 방 안에 쌓고,
스스로 걷는 캐릭터가 한 칸 높이의 계단을 밟아 출구 칸에 닿으면 탈출한다. 방은 판마다 무작위다.

기술 접근은 세 가지로 요약된다.

1. **규칙 모듈 하나를 화면과 서버가 함께 쓴다.** 규칙은 "상태 + 놓기 한 번 → 다음 상태"인 순수
   함수이고 무작위는 시드에서만 나온다. 화면은 이 함수로 게임을 진행하고, 서버는 같은 함수로 제출된
   놓기 기록을 재생해 탈출을 확인한다.
2. **확인된 방만 발급한다.** 개발 PC에서 생성기가 만든 방을 자동 풀이(빔 탐색)로 풀어 보고, 풀이를
   찾은 방만 풀이와 함께 DB에 올린다. 서버는 그 풀에서만 판을 발급한다.
3. **잠들지 않는 곳에 올린다.** Cloudflare Workers 하나가 화면 파일과 API를 한 주소에서 제공하고,
   DB는 Cloudflare D1을 쓴다. 큐 대기 중에 열어도 바로 시작된다.

결정의 근거와 실험 수치는 [research.md](./research.md)에 있다.

## Technical Context

**Language/Version**: TypeScript 7 (화면, 서버, 규칙 모듈 공통). 개발 PC는 Node 26.13.1.

**Primary Dependencies**: 화면 React 19 + Vite 8. 서버는 Cloudflare Workers(웹 프레임워크 없음)이고
개발·배포 도구는 Wrangler. 규칙 모듈은 의존성 없음.

**Storage**: Cloudflare D1(SQLite). 테이블 `players`, `rooms`, `runs`. 기기에는 브라우저 localStorage.

**Testing**: Vitest 5. 규칙 모듈 단위 테스트, 로컬 D1에 붙는 서버 API 테스트, 화면의 입력과 기기 저장
테스트.

**Target Platform**: 최신 데스크톱·모바일 브라우저. 서버는 Cloudflare Workers 실행 환경.

**Project Type**: 웹 애플리케이션 (프런트엔드 + 서버 + DB).

**Performance Goals**: 입력 후 0.1초 안에 반응(SC-009). 규칙 계산은 화면에서 즉시 한다. 접속 후 5초
안에 첫 조각을 놓을 수 있고(SC-001), 탈출 뒤 3초 안에 내 기록이 바뀐다(SC-006).

**Constraints**: 무료 플랜에서 요청 하나에 CPU 10ms, 하루 요청 10만 건, D1 하루 500만 행 읽기와 10만
행 쓰기. 판을 시작한 뒤에는 네트워크 없이 끝까지 플레이(FR-021). 기본 무음(FR-013). 개인정보 없음.
좁은 창과 휴대폰 화면에서 스크롤 없이 한 화면.

**Scale/Scope**: 수업 과제 규모. 하루 수백 판 이하, 방 풀 1000개, 화면 1개(게임 화면 안에 결과와
안내가 겹쳐 나옴), API 4개, 테이블 3개.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` v1.2.0 기준이다.

| 원칙 | 이 계획이 지키는 방법 | 판정 |
|---|---|---|
| I. 스펙 우선 | plan 중 드러난 세부(출구에 닿는 판정, 계단 오르기의 판정, 놓는 열의 기준)를 코드보다 먼저 스펙에 반영하고 `docs/devlog.md`에 이유를 적었다 | 통과 |
| II. 결정적 게임 규칙 | 규칙 모듈은 순수 함수이고 난수는 시드를 받는 mulberry32뿐이다. 연출은 규칙 상태와 분리한다. 화면과 서버가 `shared/`의 같은 파일을 쓴다 | 통과 |
| III. 서버 권위 검증 | 결과는 서버가 `replay`로 재생해 탈출을 확인한 때만 저장한다. 조각 수는 서버가 센다. 요청 본문은 형과 범위를 확인한다. 판은 서버가 `rooms`에서 골라 발급하고, 발급하지 않은 판과 남의 판의 제출은 `404`로 거부한다 | 통과 |
| IV. 검증 가능한 완료 | 규칙마다 단위 테스트를 둔다([contracts/rules-module.md](./contracts/rules-module.md)의 표). `rooms`에는 풀이를 재생해 탈출을 확인한 방만 올리며, 올라간 방을 다시 확인하는 스크립트를 둔다. 배포 뒤 확인 절차는 [quickstart.md](./quickstart.md)에 있다 | 통과 |
| V. 작게, 설명 가능하게 | 스토리 순서(P1→P4)대로 만든다. 의존성은 React, Vite, Vitest, TypeScript, Wrangler뿐이다. 서버 프레임워크, ORM, 검증 라이브러리, 게임 엔진, 상태 관리 라이브러리를 쓰지 않는다 | 통과 |

**기술·배포 제약**

| 제약 | 이 계획 | 판정 |
|---|---|---|
| 3계층 | 화면(Workers 정적 파일) + 서버(Worker 코드) + DB(D1) | 통과 |
| 화면과 서버가 같은 언어 | 모두 TypeScript | 통과 |
| 외부 URL, 데스크톱·모바일 | `*.workers.dev` 공개 주소. SVG 화면과 터치 조작 | 통과 |
| 닉네임·로그인 없음, 개인정보 없음 | 서버가 만든 무작위 UUID만 쓴다 | 통과 |
| 비밀 값은 환경 변수 | D1은 바인딩으로 연결되어 접속 주소와 비밀번호가 없다. 저장소에 올라가는 비밀 값이 없다 | 통과 |

**Phase 1 설계 뒤 재확인 (2026-12-07)**: 데이터 모델과 계약을 쓴 뒤, 그리고 배포처를 Cloudflare로
바꾼 뒤 다시 대조했다. 위반은 없다.

## Project Structure

### Documentation (this feature)

```text
specs/001-pento-escape-game/
├── plan.md              # 이 문서
├── spec.md              # 기능 스펙
├── research.md          # Phase 0: 기술 결정과 근거
├── research/
│   └── spike-solver.mjs # 자동 풀이 비용을 잰 실험 코드 (제품 코드 아님)
├── data-model.md        # Phase 1: 데이터 모델
├── quickstart.md        # Phase 1: 실행과 검증 안내
├── contracts/
│   ├── http-api.md      # 화면 ↔ 서버 API
│   └── rules-module.md  # 규칙 모듈이 내놓는 함수
├── checklists/
│   └── requirements.md  # 스펙 품질 체크리스트
└── tasks.md             # Phase 2: /speckit-tasks가 만든다 (아직 없음)
```

### Source Code (repository root)

```text
shared/                      # 규칙 모듈. 외부 의존성 없음. 화면, 서버, 방 생성 스크립트가 함께 쓴다
├── src/
│   ├── types.ts             # Room, Placement, RunState 등
│   ├── grid.ts              # 칸 다루기: 방 안인지, 벽·블록·빈칸인지 (구현 중 추가)
│   ├── rng.ts               # 시드 난수 (mulberry32), 섞기
│   ├── pieces.ts            # 조각 18종과 회전
│   ├── bag.ts               # pieceAt: 가방 룰의 조각 순서
│   ├── placement.ts         # 조각 떨어뜨리기, landing, clampX
│   ├── character.ts         # 캐릭터 이동과 목적지 선택
│   ├── laser.ts             # 광선이 지나는 칸 (US4)
│   ├── run.ts               # createRun, applyPlacement, replay, RULES_VERSION
│   ├── generator.ts         # generateRoom, shapeHash (방 생성 스크립트만 사용)
│   └── solver.ts            # solve: 빔 탐색 (방 생성 스크립트만 사용)
└── tests/                   # 규칙별 단위 테스트

server/
├── src/
│   ├── index.ts             # Worker 시작점: export default { fetch }
│   ├── handler.ts           # handle(request, env): 경로 분기, 본문 크기 제한, 오류 처리
│   ├── http.ts              # JSON 응답과 오류 응답 만들기 (구현 중 추가)
│   ├── validate.ts          # 요청 본문 검증
│   ├── rooms.ts             # 이 플레이어에게 줄 방 고르기
│   ├── stats.ts             # 내 기록 질의 (한국 시간의 오늘 계산 포함)
│   └── routes/
│       ├── runs.ts          # POST /api/runs, POST /api/runs/:runId/result
│       ├── playerStats.ts   # GET /api/players/:playerId/stats
│       └── health.ts        # GET /api/health
├── tsconfig.json            # 서버용 타입 검사 설정 (Workers 형, DOM 형 없음. 구현 중 추가)
├── worker-configuration.d.ts# `npm run types`(wrangler types)가 만든 Env와 Workers 형
├── migrations/
│   └── 0001_init.sql        # players, rooms, runs
├── scripts/                 # 개발 PC의 Node에서 실행
│   ├── generateRooms.ts     # 방 만들기 → 풀이 → 재생 확인 → INSERT문 파일로 쓰기
│   └── verifyRooms.ts       # DB의 방을 읽어 풀이를 다시 재생해 확인
└── tests/                   # 로컬 D1에 붙는 API 테스트

client/
├── index.html
├── src/
│   ├── main.tsx
│   ├── App.tsx              # 서버·기기 저장소와 주고받기: 판 발급, 이어 하기, 결과 제출과 다시 보내기, 내 기록
│   ├── game/
│   │   ├── reducer.ts       # 입력 → 상태 (규칙 모듈 호출)
│   │   ├── fixtureRoom.ts   # 준비된 방 하나 (US1 확인과 테스트용)
│   │   └── input.ts         # 키보드, 마우스, 터치 입력을 동작으로 바꾸기
│   ├── components/
│   │   ├── Game.tsx         # 판 하나의 화면과 진행 (useReducer). 판마다 새로 만든다 (구현 중 추가)
│   │   ├── Notice.tsx       # 판이 없을 때의 안내: 받는 중, 연결 실패, 새로 고침 (구현 중 추가)
│   │   ├── Board.tsx        # SVG 방: 벽, 블록, 출구, 캐릭터, 미리보기, 광선
│   │   ├── Hand.tsx         # 손패 3개
│   │   ├── Hud.tsx          # 놓은 조각 수, 내 기록, 새 판
│   │   ├── TouchControls.tsx# 회전, 한 칸 이동, 드롭 버튼
│   │   ├── ResultOverlay.tsx# 탈출·실패 화면, 저장 결과, 다시 보내기
│   │   └── Guide.tsx        # 첫 판 안내
│   ├── api.ts               # 서버 호출
│   ├── parse.ts             # 서버 응답과 기기 저장소 값의 모양 확인 (구현 중 추가)
│   ├── storage.ts           # localStorage 읽기·쓰기
│   └── styles.css
└── tests/                   # 입력 처리, 기기 저장·복원 테스트

docs/
├── devlog.md                # 개발 기록 (회고의 근거)
└── study.md                 # 스터디 기록 (아직 없음)

package.json                 # 하나만 둔다: 스크립트와 의존성
tsconfig.json                # 화면과 규칙 모듈의 타입 검사 설정 (DOM 형)
vite.config.ts               # 개발 서버가 /api 요청을 wrangler dev로 넘긴다
wrangler.jsonc               # Worker 설정: 시작점, 정적 파일 폴더, D1 바인딩
```

**Structure Decision**: 웹 애플리케이션 구조다. 템플릿의 `backend/`와 `frontend/` 대신 `server/`와
`client/`를 쓰고, 둘이 함께 쓰는 규칙 모듈을 `shared/`로 따로 두었다. 원칙 II가 요구하는 "하나의 규칙
모듈"을 폴더 구조에서 바로 볼 수 있게 하기 위해서다. 패키지는 나누지 않고 `package.json` 하나를
쓴다([research.md](./research.md) R2).

## 요청이 처리되는 길

```text
브라우저 ──GET /, /assets/*──> Workers 정적 파일 (client/dist)     … Worker 코드를 거치지 않음
브라우저 ──/api/*───────────> Worker 코드 (server/src) ──> D1
개발 PC  ──방 생성 스크립트──> INSERT문 파일 ──wrangler d1 execute──> D1의 rooms
```

- 화면과 API의 출처가 같아 CORS 설정이 없다.
- 서버는 방을 만들지 않는다. 방을 만들고 푸는 계산은 CPU 10ms 제한에 들지 않으므로 개발 PC에서 미리
  해서 올린다.

## 구현 순서

스토리 우선순위를 따른다. 각 단계는 그 자체로 동작하고 확인할 수 있는 상태로 끝낸다(원칙 V).

| 단계 | 내용 | 끝났다는 기준 |
|---|---|---|
| 0. 뼈대 | 저장소 설정, TypeScript·Vite·Vitest·Wrangler, 로컬 D1, 빈 Worker와 빈 화면. [research.md](./research.md)의 "아직 확인하지 않은 것" 중 도구 조합을 여기서 확인한다 | 테스트와 개발 서버가 돈다. 테스트에서 로컬 D1에 질의가 된다 |
| 1. 규칙 모듈 (US1) | 조각, 가방, 놓기, 캐릭터 이동, 탈출·실패, 재생 | 규칙 테스트가 모두 통과한다 |
| 2. 화면 (US1) | 준비된 방 하나로 플레이: 마우스·키보드·터치, 미리보기, 탈출·실패 화면 | US1의 인수 시나리오 18개를 브라우저에서 확인한다 |
| 3. 방 생성과 풀이 (US2) | 생성기, 빔 탐색, 방 풀을 만들어 로컬 D1에 올리기 | 풀의 모든 방이 풀이 재생으로 탈출한다 |
| 4. 서버와 DB (US2) | 판 발급, 결과 제출과 재생 확인, 내 기록 | US2의 인수 시나리오와 SC-007의 거부 사례가 API 테스트로 통과한다 |
| 5. 첫 배포 | Cloudflare에 올리고 배포 주소에서 핵심 흐름 확인 | [quickstart.md](./quickstart.md)의 배포 뒤 확인을 통과한다 |
| 6. 이어 하기 (US3) | 기기 저장과 복원, 다시 보내기, 첫 판 안내 | US3의 인수 시나리오를 확인한다 |
| 7. 레이저 (US4) | 규칙, 화면 표시, 생성기에 레이저 추가, 규칙 버전 올리고 방 풀 다시 만들기 | US4의 인수 시나리오를 확인한다 |
| 8. 포탈 (US5, 선택) | 7단계까지 배포한 뒤 일정이 남을 때만 | US5의 인수 시나리오를 확인한다 |

5단계를 이어 하기와 레이저보다 앞에 둔 이유: 배포에서 생기는 문제(Workers의 CPU 제한, D1 설정, 정적
파일 경로)를 일찍 만나기 위해서다. 과제의 필수 조건인 "외부에서 접속 가능한 배포"를 먼저 확보한다.

배포에는 Cloudflare 계정이 필요하다. 계정 만들기와 `wrangler login`은 개발자가 직접 한다.

## 위험과 대응

| 위험 | 대응 |
|---|---|
| 풀이가 찾는 방의 비율이 실제 생성기에서 크게 낮아진다 | 실험에서는 47%였다. 생성 스크립트가 비율과 시간을 출력하게 해서 3단계에서 다시 잰다. 낮으면 생성기의 조건을 완화한다 |
| 풀이는 찾았지만 사람에게는 너무 어렵거나 너무 쉽다 | `solution_length`로 방을 거른다. 2단계에서 직접 플레이해 SC-002, SC-003을 재고 하한·상한과 방 크기를 조정한다 |
| 제출 기록 재생이 Workers의 CPU 10ms를 넘는다 | 실험에서 재생은 평균 0.01ms였다. 놓기 기록의 길이를 24로 제한한다. 5단계에서 실제 CPU 시간을 확인한다 |
| 무료 플랜의 하루 한도를 넘는다 | 과제 규모에서는 가능성이 낮다. 넘으면 API만 실패하고 화면과 하던 판은 유지된다. 화면은 저장 실패 안내와 다시 보내기를 보여 준다 |
| 규칙을 고치면 저장된 방과 기기에 남은 판이 맞지 않게 된다 | `RULES_VERSION`을 올리고 방 풀을 다시 만들어 올린다. 기기의 판은 버전이 다르면 버린다 |
| 한 플레이어가 방 풀의 방을 모두 받는다 | 받은 지 가장 오래된 방을 다시 준다. 방 풀에 방이 1000개 있어 연달아 같은 방을 받는 일은 없다(FR-005) |
| 테스트에서 로컬 D1 바인딩을 얻는 방식이 동작하지 않는다 | 0단계에서 확인한다. 안 되면 Cloudflare의 Vitest 연동으로 바꾼다([research.md](./research.md) R11) |
| 브라우저와 Workers에서 규칙 결과가 달라진다 | 난수와 규칙에 정수 연산만 쓴다. 같은 시드와 기록의 결과를 고정값과 비교하는 테스트를 둔다. 브라우저에서 탈출한 판을 서버가 받아들이는지가 배포 뒤 확인에 들어 있다 |

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

원칙 위반이 없어 적을 항목이 없다.
