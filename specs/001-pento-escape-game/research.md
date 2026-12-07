# Research: 펜토 이스케이프

**Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

plan 단계에서 정해야 했던 기술 항목과 그 결정이다. 각 항목은 결정, 근거, 검토한 대안 순으로 적는다.
직접 확인한 것과 아직 확인하지 않은 것을 구분해 적었다.

> 같은 날 배포처를 Render + Neon에서 Cloudflare(Workers + D1)로 바꿨다. R7, R8, R9, R11이 그에 따라
> 다시 쓰였다. 바꾼 이유는 R9와 `docs/devlog.md`에 있다.

## R1. 언어와 실행 방식

- **Decision**: 화면, 서버, 규칙 모듈을 모두 TypeScript로 작성한다. 화면은 Vite가, 서버(Worker)는
  Cloudflare의 도구 Wrangler가 묶어서 배포한다. 방을 만들어 푸는 스크립트는 개발 PC의 Node가 `.ts`
  파일을 직접 실행한다.
- **Rationale**: 원칙 II가 "화면과 서버가 같은 규칙 모듈을 사용한다"를 요구한다. 언어가 같으면 규칙
  파일 하나를 화면, 서버, 방 생성 스크립트 세 곳에서 그대로 가져다 쓸 수 있다.
- **확인한 것**: 이 PC의 Node 26.13.1에서 `.ts` 파일이 다른 `.ts` 파일을 `./shared.ts`처럼 확장자를
  붙여 import하고 실행되는 것을 직접 돌려 확인했다.
- **제약**: Node가 `.ts`를 직접 실행하려면 지우기만 하면 되는 문법만 써야 한다(enum, namespace,
  생성자 매개변수 속성 금지). import에는 `.ts` 확장자를 붙인다. tsconfig의 `erasableSyntaxOnly`,
  `verbatimModuleSyntax`, `allowImportingTsExtensions`로 이를 강제한다.
- **Alternatives considered**: 서버를 Python 등 다른 언어로(규칙을 두 번 구현해야 하고 두 구현이
  어긋날 수 있어 기각).

## R2. 저장소 구조

- **Decision**: 저장소 하나, `package.json` 하나에 폴더 셋(`shared/`, `server/`, `client/`)을 둔다.
  `shared/`는 외부 의존성이 없는 규칙 모듈이고 `server/`와 `client/`가 상대 경로로 가져다 쓴다.
- **Rationale**: npm workspaces로 패키지를 셋으로 나누면 공유 패키지의 빌드와 연결 설정이 필요해진다.
  1인 프로젝트에는 폴더 구분만으로 충분하다(원칙 V).
- **Alternatives considered**: npm workspaces(설정이 늘어남), 화면과 서버를 저장소 둘로 분리(규칙
  모듈 공유가 어려워짐).

## R3. 발급하는 판이 항상 탈출 가능함을 보장하는 방법 (가장 큰 과제)

- **Decision**: "확인된 방 풀" 방식으로 한다.
  1. 개발 PC에서 도는 생성 스크립트가 시드에서 방을 만든다.
  2. 자동 풀이가 그 방을 풀어 본다. 풀이는 빔 탐색(각 단계에서 가능한 모든 놓기를 해 보고, 캐릭터가
     출구에 가까운 상태 상위 N개만 남겨 다음 단계로 가는 탐색)이다.
  3. 풀이를 찾은 방만, 찾은 풀이(놓기 기록)와 함께 DB의 `rooms` 테이블에 올린다. 풀이를 찾지 못한
     방은 버린다.
  4. 서버는 `rooms`에 있는 방만 발급한다. 서버는 방을 만들지 않는다.
- **Rationale**:
  - 풀이가 "탈출할 수 있다"는 증거로 DB에 남는다. 서버가 제출 기록을 확인할 때 쓰는 재생 함수로 이
    풀이를 다시 재생하면 언제든 재확인할 수 있다(원칙 IV, FR-004, SC-004).
  - 탈출 가능 여부만 알면 되므로 가장 짧은 풀이를 찾을 필요가 없다. 전수 탐색은 한 수에 가능한
    놓기가 100개 안팎이라 깊이 8이면 불가능하지만, 빔 탐색은 폭 × 놓기 수 × 깊이만큼만 본다.
  - 방을 만들어 푸는 일은 방 하나에 수십 ms의 계산이 든다. Cloudflare 무료 플랜은 요청 하나에 CPU
    10ms만 허용하므로 서버에서는 할 수 없고, 미리 해 두어야 한다(R9).
- **실험으로 확인한 것** ([research/spike-solver.mjs](./research/spike-solver.mjs), 이 PC, Node 26.13.1):

  | 조건 | 시드 수 | 풀이를 찾은 비율 | 방 하나당 시간(중앙값 / 90% / 최대) |
  |---|---|---|---|
  | 빔 폭 60, 레이저 방 30% | 1000 | 47.7% (477개) | 15ms / 46ms / 140ms |
  | 빔 폭 200, 레이저 방 30% | 300 | 48.7% | 중앙값 29ms |
  | 빔 폭 60, 레이저 없음 | 300 | 53.0% | 중앙값 16ms |

  - 찾은 풀이 477개를 모두 처음부터 다시 재생했고 477개 모두 탈출했다.
  - 풀이 길이(조각 수) 분포: 1개 1, 2개 25, 3개 130, 4개 181, 5개 102, 6개 33, 7개 4, 8개 1.
  - 풀이를 찾은 477개 방의 모양은 모두 서로 달랐다.
  - 레이저가 있는 방 311개 중 133개(43%)에서 풀이를 찾았다.
  - 1000개를 푸는 데 걸린 시간은 합쳐 약 20초였다. 풀이 길이 3 이상만 받으면 확인된 방 하나를
    얻는 데 평균 약 45ms가 든다. 방 1000개짜리 풀은 1분 안에 만들 수 있다.
  - 풀이 하나를 재생하는 데는 평균 0.01ms, 최대 0.06ms가 걸렸다.
- **구현한 뒤 다시 잰 값** (2026-12-07, `shared/src/generator.ts`와 `solver.ts`, 레이저 없음, 빔 폭 60):
  방 200개를 얻는 데 시드 420개를 시도했다. 풀이를 찾은 비율 51.0%, 그중 조각 3개 미만이라 버린 방
  14개, 시드 하나당 40ms, 확인된 방 하나당 84ms였다. 풀이 길이 분포는 3개 67, 4개 71, 5개 44, 6개 15,
  7개 3이다. 실험 코드보다 방 하나당 시간이 긴 것은 규칙 모듈이 칸별 배열을 매번 새로 만들고, 놓을
  때마다 "손패를 놓을 곳이 있는지"도 확인하기 때문이다.
- **실험이 말해 주지 않는 것**:
  - 풀지 못한 방(약 52%)이 정말 탈출 불가능한 방인지, 풀이가 못 찾은 것인지는 구분하지 않았다. 빔
    폭을 60에서 200으로 늘려도 비율이 거의 같았으므로 대부분은 구조적으로 풀기 어려운 방으로
    추정하지만 확인한 것은 아니다. 어느 쪽이든 그 방은 버리므로 발급되는 판의 보장에는 영향이 없다.
  - 풀이 길이는 "이만큼이면 탈출할 수 있다"는 상한이다. 사람이 실제로 쓰는 조각 수와 한 판에 걸리는
    시간(SC-003)은 구현 뒤 직접 플레이해서 재야 한다.
  - 실험의 방 생성기는 임시로 만든 것이다. 구현 단계의 생성기에서 비율과 시간을 다시 잰다.
  - 재생 시간은 Node에서 잰 값이고, 실험 코드에는 "손패 3개 모두 놓을 곳이 없음" 검사가 없다.
    Workers에서의 실제 CPU 시간은 배포 뒤에 확인한다.
- **Alternatives considered**:
  - 풀이에서 거꾸로 방을 만들기(먼저 계단을 놓고 그 모양에 맞춰 방을 만듦): 항상 풀리지만 방 모양이
    풀이에 끌려가 비슷해지고, 가방 순서와 맞추기 어렵다.
  - 발급할 때마다 서버에서 만들고 풀기: CPU 10ms 제한 때문에 무료 플랜에서는 불가능하다.
  - 전수 탐색(BFS): 상태 수가 너무 많아 불가능.
  - 사람이 만든 고정 방: "매번 다른 방"(FR-005)에 맞지 않는다.

## R4. 무작위와 시드

- **Decision**: 시드는 32비트 부호 없는 정수다. 난수는 mulberry32(정수 연산만 쓰는 짧은 의사 난수
  함수)로 만든다. 방 만들기와 조각 순서는 같은 시드에서 서로 다른 난수 흐름을 쓴다. 섞기는
  피셔-예이츠 방식이다.
- **Rationale**: `Math.random()`은 시드를 줄 수 없어 원칙 II에 맞지 않는다. mulberry32는 10줄 안팎이라
  설명할 수 있고, `Math.imul`과 비트 연산만 써서 브라우저와 서버에서 결과가 같다. 흐름을 나누면 방
  생성기를 고쳐도 조각 순서가 바뀌지 않는다.
- **조각 순서**: n번째로 나오는 조각은 `pieceAt(seed, n)`으로 정한다. n을 18로 나눈 몫이 가방 번호,
  나머지가 그 가방 안의 순서다.
- **Alternatives considered**: `seedrandom` 같은 라이브러리(의존성이 늘고 내부를 설명하기 어려움),
  서버가 조각 순서 전체를 내려보내기(판이 길어지면 끝이 없음).

## R5. 방을 클라이언트에 주는 방식과 규칙 버전

- **Decision**: 서버는 판을 발급할 때 시드와 함께 방의 배치(벽, 출구, 시작 위치, 레이저)를 내려준다.
  방 배치는 생성 때 `rooms`에 저장해 둔 것이다. 클라이언트는 방을 스스로 만들지 않으며 생성기와
  풀이 코드는 화면 번들에도 서버 번들에도 들어가지 않는다. 조각 순서는 클라이언트와 서버가 각자
  시드에서 계산한다.
- **Rationale**: 방 배치를 저장해 두면 나중에 생성기를 고쳐도 이미 확인한 방은 그대로다. 번들도
  작아진다. 방은 여전히 시드에서 나온 것이므로 FR-002를 지킨다.
- **규칙 버전**: 규칙 모듈에 `RULES_VERSION` 상수를 둔다. 규칙(놓기, 이동, 조각 순서)을 바꾸면 이
  값을 올린다. `rooms`의 각 행은 확인받은 규칙 버전을 갖고, 서버는 현재 버전의 방만 발급한다. 기기에
  남은 판의 버전이 화면 코드의 버전과 다르면 그 판은 버리고 새 판을 받는다.
- **Alternatives considered**: 시드만 내려보내고 클라이언트가 방을 만들기(가장 순수하지만 생성기를
  고칠 때마다 저장된 방이 모두 무효가 됨).

## R6. 프런트엔드

- **Decision**: React 19 + Vite 8. 방은 SVG로 그린다. 입력은 Pointer Events(마우스와 터치를 한
  종류의 이벤트로 받고 `pointerType`으로 구분)와 `keydown`으로 받는다. 상태는 `useReducer` 하나로
  관리하고 규칙 모듈의 함수를 그대로 호출한다.
- **Rationale**: 격자가 최대 10×12칸이라 SVG로 충분하고, SVG는 창 크기에 맞춰 통째로 늘고 줄어
  "작은 창에서도 스크롤 없이 한 화면"(Edge Case)을 맞추기 쉽다. 마우스는 "움직이면 열 지정, 클릭하면
  드롭"이고 터치는 "누르면 열 지정"이라 동작이 다른데, `pointerType`으로 한 곳에서 가를 수 있다.
- **연출과 규칙의 분리**: 캐릭터가 걷는 연출은 CSS 전환으로만 한다. 규칙 상태는 입력 즉시 바뀌므로
  연출이 끝나기 전에 다음 입력이 와도 결과가 같다(원칙 II, Edge Case).
- **Alternatives considered**: Canvas(직접 그리기와 좌표 계산이 늘어남), Phaser 같은 게임 엔진(이
  규모에 과하고 설명할 범위가 커짐), 프레임워크 없이 DOM 직접 조작(화면 종류가 여럿이라 상태와 화면을
  맞추는 코드를 직접 써야 함).

## R7. 서버

- **Decision**: Cloudflare Worker 하나다. 웹 프레임워크 없이 Workers의 기본 형태인
  `fetch(request, env)` 처리 함수로 작성하고, 경로 4개는 직접 쓴 분기로 나눈다. 요청 검증도 직접
  작성한다.
- **Rationale**:
  - 엔드포인트가 4개뿐이라 라우터가 할 일이 거의 없다.
  - 처리 함수가 웹 표준 `Request`를 받아 `Response`를 돌려주는 순수한 모양이면 Workers와 Node 양쪽에서
    같은 함수를 부를 수 있다. 테스트에서 서버를 띄우지 않고 함수를 직접 호출할 수 있다(R11).
  - 요청마다 실행되는 코드가 작을수록 CPU 10ms 제한에서 여유가 크다.
  - "요청을 받아 응답을 만든다"는 서버의 기본 동작이 프레임워크에 가려지지 않아 설명하기 쉽다
    (원칙 V).
- **Alternatives considered**:
  - Express: Cloudflare 공식 문서에 Workers에서 돌리는 방법이 있다(`nodejs_compat`와
    `httpServerHandler`). 다만 Node 호환 계층 위에서 돌아 CPU 여유를 재 보지 못했고, 처리 함수가
    Workers 전용 모듈에 묶여 Node에서 직접 호출하는 테스트가 어려워진다. 개발자가 Express를 쓰고
    싶다면 바꿀 수 있는 결정이다.
  - Hono: Workers에 잘 맞는 가벼운 프레임워크다. 경로 4개에는 필요하지 않다고 판단했다.

## R8. DB

- **Decision**: Cloudflare D1(SQLite). 테이블은 `players`, `rooms`, `runs` 셋이다
  ([data-model.md](./data-model.md)). 스키마는 D1 마이그레이션 파일로 관리한다. 로컬 개발과 테스트는
  Wrangler가 띄우는 로컬 D1을 쓴다.
- **Rationale**:
  - D1은 Worker에 바인딩으로 연결되어 접속 주소와 비밀번호가 없다. 관리할 비밀 값이 없어진다.
  - 서버와 마찬가지로 잠들지 않는다(R9).
  - 관계가 분명한 데이터(플레이어 1 — N 판 N — 1 방)이고, "한 판은 한 번만 저장"을 조건부 UPDATE
    한 문장으로 보장할 수 있다. SQLite로 충분하다.
  - 로컬 D1은 Wrangler에 들어 있어 Docker가 필요 없다.
- **조사한 사실** (2026-12-07 웹 검색): 무료 플랜의 D1은 하루 500만 행 읽기, 10만 행 쓰기, DB 하나에
  500MB까지다. 한도를 넘으면 그날 UTC 0시까지 질의가 실패한다.
- **한도 계산**: 판 하나를 발급할 때 `rooms`를 훑으므로 방 풀에 방이 1000개 있으면 약 1000행을 읽는다. 하루 약
  4000판까지 발급할 수 있다. 과제 규모에는 충분하다.
- **SQLite라서 달라지는 것**: JSON은 TEXT 열에 문자열로 넣는다. 시각은 정수(1970년부터의 밀리초)로
  넣는다. "오늘(한국 시간)"의 시작과 끝은 서버 코드가 계산해 질의에 넘긴다(한국은 UTC+9이고 서머타임이
  없다).
- **Alternatives considered**:
  - Neon PostgreSQL을 Worker에서 쓰기: 가능하지만 Neon은 5분 쉬면 멈췄다 켜지고, 접속 주소라는 비밀
    값이 생긴다.
  - Workers KV: 키-값 저장소라 "오늘 탈출한 판 수" 같은 집계와 조건부 갱신에 맞지 않는다.

## R9. 배포

- **Decision**: Cloudflare Workers 하나에 화면과 API를 함께 올린다. 화면의 빌드 결과(`client/dist`)는
  Workers의 정적 파일(Static Assets)로 제공하고, `/api/*` 요청만 Worker 코드가 처리한다. 주소는
  하나(`*.workers.dev`)다.
- **Rationale**:
  - 이 게임은 큐를 기다릴 때 바로 켜져야 한다. 처음에 고른 Render 무료 웹 서비스는 15분간 요청이
    없으면 잠들고 깨어나는 데 1분가량 걸린다. Workers는 계속 떠 있는 프로세스가 아니라 요청이 올
    때마다 가벼운 실행 환경에서 코드를 돌리는 구조라 이런 대기가 없다.
  - 화면과 API의 출처가 같아 CORS가 필요 없다.
  - 배포 단위가 하나, 배포 명령이 하나다.
- **조사한 사실** (2026-12-07 웹 검색, 배포 직전에 공식 페이지에서 다시 확인할 것):
  - Workers 무료 플랜: 하루 요청 10만 건, 요청 하나에 CPU 10ms. CPU 시간은 코드가 실제로 계산한
    시간만 세며 DB 응답을 기다리는 시간은 세지 않는다. CPU를 넘기면 오류 1102, 하루 요청을 넘기면
    429가 돌아간다.
  - 정적 파일 요청은 무료이고 횟수 제한이 없다. Worker 코드를 거치지 않는다.
  - `run_worker_first`에 경로 패턴을 주면 그 경로만 Worker 코드가 먼저 처리한다(Wrangler 4.20 이상).
    `not_found_handling`을 `single-page-application`으로 두면 나머지 경로는 `index.html`을 돌려준다.
- **CPU 10ms 제한에 대한 판단**: 서버가 하는 계산은 제출 기록 재생뿐이다. 실험에서 재생 한 번은
  평균 0.01ms였다(R3). 방을 만들고 푸는 무거운 계산은 서버에서 하지 않는다.
- **남는 한계**:
  - 하루 한도(요청 10만 건, D1 쓰기 10만 행)를 넘으면 그날은 API가 실패한다. 화면은 계속 뜨고, 하던
    판은 끝까지 할 수 있지만(FR-021) 새 판과 결과 저장은 안 된다.
  - Workers의 첫 요청 지연이 실제로 얼마인지는 재 보지 않았다. 배포 뒤에 잰다.
- **Alternatives considered**:
  - Render 정적 사이트 + Render 무료 웹 서비스 + Neon: 처음 고른 구성이다. 서버가 잠드는 문제를
    "화면 분리 + 다음 판 미리 받기"로 줄이려 했지만 처음 접속한 사람은 여전히 1분을 기다릴 수 있었다.
    개발자의 제안으로 Cloudflare를 조사한 뒤 바꿨다.
  - Cloudflare Pages + Functions: 같은 일을 할 수 있지만 Cloudflare가 새 프로젝트에는 Workers의 정적
    파일 기능을 권한다.
  - 유료 호스팅: 잠들지 않지만 비용이 든다.
- **Sources**: [Workers — Limits](https://developers.cloudflare.com/workers/platform/limits),
  [Workers — Pricing](https://developers.cloudflare.com/workers/platform/pricing/),
  [Static Assets — Billing and limitations](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations),
  [Static Assets — Single Page Application routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/),
  [D1 — Pricing](https://developers.cloudflare.com/d1/platform/pricing/),
  [D1 free tier limit enforcement](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/),
  [D1 — Migrations](https://developers.cloudflare.com/d1/platform/migrations/),
  [Deploy an Express app on Workers](https://developers.cloudflare.com/workers/tutorials/deploy-an-express-app/index.md),
  [Render — Deploy for Free](https://render.com/docs/free)

## R10. 플레이어 식별과 기기 저장

- **Decision**: 플레이어 식별 값은 서버가 처음 판을 발급할 때 만든 무작위 UUID이고, 브라우저의
  `localStorage`에 둔다. 진행 중인 판은 "발급받은 판 + 지금까지의 놓기 기록"만 저장하고, 다시
  접속하면 그 기록을 처음부터 재생해 상태를 되살린다.
- **Rationale**: 개인정보 없이 "같은 기기의 같은 브라우저 = 같은 플레이어"(FR-014)를 만족한다. 상태
  전체가 아니라 놓기 기록을 저장하면, 이어 한 판과 한 번에 한 판이 같은 경로로 만들어지므로 결과가
  같다는 것(US3 시나리오 2)이 구조로 보장된다. 서버에 제출하는 것도 같은 놓기 기록이다.
- **Alternatives considered**: 쿠키(요청 본문에 넣는 쪽이 동작이 눈에 보여 설명하기 쉬움), 진행
  상태를 서버에 저장(네트워크 없이 끝까지 플레이한다는 FR-021과 맞지 않음).

## R11. 테스트

- **Decision**: Vitest 하나로 세 계층을 테스트한다. 모두 Node에서 돈다.
  - 규칙 모듈: 스펙의 규칙과 인수 시나리오마다 단위 테스트. 생성기와 풀이는 "여러 시드에서 찾은
    풀이를 재생하면 모두 탈출한다"를 테스트한다.
  - 서버: Wrangler의 `getPlatformProxy()`로 로컬 D1 바인딩을 얻어, 서버의 처리 함수에 `Request`를
    직접 넘기고 `Response`를 확인한다. 실제 SQLite에 질의가 실행된다. SC-007의 잘못된 제출 사례를
    모두 포함한다.
  - 화면: 입력 처리(마우스 열 → 조각 위치, 나중 입력 우선)와 기기 저장·복원을 테스트한다. 화면
    모양은 브라우저에서 직접 확인한다.
- **Rationale**: Vite와 설정을 공유하고 TypeScript를 그대로 실행한다. 서버의 처리 함수가 웹 표준
  `Request`/`Response`만 쓰므로(R7) 서버를 띄우지 않고도 테스트할 수 있다.
- **확인한 것 (2026-12-07, T007)**: Wrangler 4.171.0과 Vitest 5.1.2에서 `getPlatformProxy({ persist: false })`가
  D1 바인딩을 준다. `server/tests/d1-smoke.test.ts`가 테이블 만들기, 행 넣기, 읽기, 바뀐 행 수 확인을
  통과했다. `persist: false`라서 테스트의 DB는 메모리에만 있고 개발용 로컬 DB를 건드리지 않는다.
  예비로 두었던 `@cloudflare/vitest-pool-workers`는 쓰지 않는다.
- **Alternatives considered**: Jest(TypeScript와 ESM 설정이 더 필요), D1을 흉내 낸 가짜 객체로
  테스트(SQL이 실제로 실행되지 않아 검증의 의미가 줄어듦), Playwright 같은 브라우저 자동 테스트(지금
  규모에는 과함. 배포 뒤 확인은 [quickstart.md](./quickstart.md)의 절차로 사람이 한다).

## 아직 확인하지 않은 것

- ~~도구 조합이 동작하는지~~ → 2026-12-07에 설치해 확인했다(TypeScript 7.0.2, Vite 8.4.1, Vitest 5.1.2,
  Wrangler 4.171.0, React 19.3.1). 달라진 점은 tsconfig를 둘로 나눈 것이다. Workers 런타임 형과 브라우저
  DOM 형이 `Request`, `Response` 같은 이름을 함께 정의해 한 설정에 둘 수 없어서, 루트 `tsconfig.json`은
  화면과 규칙 모듈을, `server/tsconfig.json`은 서버와 규칙 모듈을 검사한다.
- Workers에서 제출 기록 재생의 실제 CPU 시간, 첫 요청 지연.
- D1의 위치를 아시아로 지정하는 방법과 한국에서의 응답 시간.
- Vite 개발 서버와 `wrangler dev`를 함께 쓰는 개발 구성(Vite가 `/api`를 Wrangler로 넘김)이 매끄러운지.
  Cloudflare의 Vite 플러그인을 쓰는 방법도 있다. (두 서버가 각각 뜨는 것까지는 확인했다. 화면이 `/api`를
  부르는 것은 US2에서 확인한다.)
- 휴대폰 브라우저에서의 터치 조작감과 화면 크기.
- 한 판의 실제 플레이 시간(SC-003)과 처음 보는 사람의 탈출 시간(SC-002).
