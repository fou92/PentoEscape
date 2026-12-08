# 스터디 문서: 펜토 이스케이프 (Pento Escape)

구현 과정에서 몰랐거나 판단이 필요했던 주제를 **"무엇을 몰랐는지 → 공부한 자료·방법 → 서비스 적용과 결과"** 형식으로 정리한 문서입니다. 전체 실험 수치와 날짜별 진행 기록은 [devlog.md](./devlog.md)와 [research.md](../specs/001-pento-escape-game/research.md)에 있습니다.

---

## 1. 스펙 주도 개발(SDD)의 절차와 장단점

### 무엇을 몰랐는지
- 이전에는 아이디어가 떠오르면 바로 코드를 짜거나 AI에게 기능을 한 번에 구현해 달라고 요청하는 방식만 써 봤습니다.
- **스펙 주도 개발(Spec-Driven Development)**이 정확히 어떤 단계로 흘러가는지, 구현 도중 아이디어나 플레이 감각이 바뀌었을 때 스펙과 코드를 어떻게 맞춰야 하는지, 그리고 이 방식이 실제로 어떤 장점과 단점을 가지는지 몰랐습니다.

### 공부한 자료 · 방법
- 수업의 기말 프로젝트 안내 및 Spec Kit 워크플로(`constitution → specify → plan → tasks → implement`)를 살펴보고, 프로젝트 전 과정에 직접 적용해 보았습니다.
- 각 단계 산출물의 역할을 구분해 작성했습니다:
  1. **Constitution**([.specify/memory/constitution.md](../.specify/memory/constitution.md)): 프로젝트 전체에서 어기지 않을 원칙(스펙 우선, 결정적 규칙, 서버 권위 검증, 검증 가능한 완료, 설명 가능성)
  2. **Spec**([spec.md](../specs/001-pento-escape-game/spec.md)): "무엇을 만들고 언제 완료인지"를 인수 시나리오(Given-When-Then)와 요구사항(FR/SC)으로 정의
  3. **Plan / Research / Data Model / Contracts**: 기술 스택, DB 스키마, API 계약, 규칙 모듈 인터페이스를 구현 전에 확정
  4. **Tasks**([tasks.md](../specs/001-pento-escape-game/tasks.md)): 테스트 → 구현 → 확인 순의 작은 작업 단위 분해

### 서비스 구현 적용과 결과
- 프로젝트 도중 큰 방향 전환과 플레이테스트 수정이 여러 차례 있었습니다(고정 소코반 → 무작위 쌓기, Render → Cloudflare 전환, 길 막힘 실패·휠 회전 추가, 다음 조각·캐릭터 이동 미리보기 및 난이도 상향).
- 그때마다 **코드를 먼저 고치지 않고 스펙·계약 문서를 먼저 갱신한 뒤** 테스트와 구현을 따라가게 했습니다.
- **체감한 장점**:
  - 기능마다 "어떻게 동작하면 끝인지(인수 시나리오)"가 미리 적혀 있어 AI가 스펙에 없는 기능을 임의로 덧붙이는 일을 막고, 테스트 항목과 시연 기준이 자연스럽게 일치했습니다.
  - 발표와 회고에서 "왜 이 기능을 넣었거나 뺐는지"를 스펙과 `devlog.md`로 명확히 근거를 댈 수 있었습니다.
- **체감한 단점**:
  - 마우스 휠 회전이나 미리보기 UI 같은 비교적 작은 개선에도 스펙 → 데이터 모델 → 계약 → 태스크 → 코드 → 기록 순서를 밟아야 해 초기·수정 시 문서 관리 비용이 큽니다.
  - 직접 플레이해 보기 전에는 종이 위 스펙만으로 "한 판이 10초 만에 끝나서 너무 쉽다" 같은 체감 문제를 예측하기 어렵다는 한계도 확인했습니다. 그래서 MVP 이후 실제 플레이테스트와 스펙 수정을 반복하는 루프가 꼭 필요했습니다.

---

## 2. 무료 호스팅 슬립 문제와 서버리스(Cloudflare Workers + D1) 구조

### 무엇을 몰랐는지
- 처음에는 흔히 쓰는 구성인 Render 무료 웹 서비스(Express) + Neon(PostgreSQL)을 계획했습니다.
- 그런데 Render 무료 서버는 15분간 요청이 없으면 잠들고(슬립), 깨어나는 데 약 1분이 걸립니다. "매칭 큐를 기다릴 때 바로 켜져야 하는 게임"에서 1분 대기는 치명적이었습니다.
- Cloudflare Workers 같은 서버리스 환경이 왜 잠들지 않는지, 대신 어떤 제약이 생기는지, 정적 파일과 API를 한 곳에서 내보내면 CORS가 왜 사라지는지 잘 몰랐습니다.

### 공부한 자료 · 방법
- Cloudflare 공식 문서([Workers Limits](https://developers.cloudflare.com/workers/platform/limits), [Static Assets SPA Routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/), [D1 Pricing & Migrations](https://developers.cloudflare.com/d1/platform/pricing/))와 [Render Free Tier 문서](https://render.com/docs/free)를 비교 조사해 [research.md](../specs/001-pento-escape-game/research.md) R7~R9에 정리했습니다.
- 핵심 개념:
  - **상시 프로세스 vs 서버리스(V8 Isolate)**: Render는 컨테이너를 띄웠다 끄므로 재기동에 수십 초가 들지만, Workers는 가벼운 V8 격리 환경에서 요청마다 즉시 코드를 실행해 수 ms 안에 시작합니다.
  - **대가(CPU 10ms 제한)**: 무료 플랜에서는 요청 하나당 실제 CPU 연산 시간이 10ms로 제한됩니다(DB 응답을 기다리는 I/O 시간은 제외).
  - **동일 출처(Same-Origin)와 CORS**: 화면과 API의 도메인·포트가 다르면 브라우저가 교차 출처 요청을 막아 CORS 설정이 필요하지만, Worker의 `assets`와 `run_worker_first: ["/api/*"]`로 한 도메인에서 둘을 함께 서빙하면 출처가 같아져 CORS가 필요 없습니다.

### 서비스 구현 적용과 결과
- `wrangler.jsonc`에서 `client/dist`를 정적 자산으로, `/api/*`만 Worker 코드([server/src/index.ts](../server/src/index.ts))로 라우팅하고, DB는 환경 변수 비밀번호 없이 바인딩되는 D1(SQLite)을 연결했습니다.
- 서버 프레임워크(Express) 없이 웹 표준 `Request`/`Response`만으로 4개 경로를 처리해 번들 크기를 `24.25 KiB(gzip 7.43 KiB)`, Worker 시작 시간을 `2ms`로 줄였습니다.
- 배포 후 `wrangler tail`로 측정한 결과 제출 요청의 CPU 시간은 **3ms**(10ms 제한 이내), 첫 접속 후 판 표시까지 **1.8초**(목표 5초 이내)를 달성했습니다.
- 한편 `/cdn-cgi/trace`를 통해 개발 PC가 시애틀(`SEA`) 노드로 붙어 APAC D1과 왕복하면서 응답이 0.5~0.8초 걸린다는 점도 실측을 통해 이해했습니다.

---

## 3. 결정적 규칙 모듈, 시드 난수(`mulberry32`), 서버 권위 검증

### 무엇을 몰랐는지
- 방 모양과 조각 순서가 매번 무작위인데, 클라이언트가 "조각 3개로 탈출했습니다"라고 보낸 결과를 서버가 어떻게 믿고 검증하는지 몰랐습니다.
- 자바스크립트의 `Math.random()`은 왜 서버 검증에 쓸 수 없는지, 브라우저와 서버에서 항상 똑같은 난수를 만들려면 어떻게 해야 하는지도 몰랐습니다.

### 공부한 자료 · 방법
- 시드 기반 의사 난수(PRNG) 중 구현이 짧고 32비트 정수 연산(`Math.imul`, 비트 시프트)만 사용하는 **mulberry32** 알고리즘과 피셔-예이츠(Fisher-Yates) 셔플을 조사했습니다([research.md](../specs/001-pento-escape-game/research.md) R4).
- 화면과 서버가 같은 언어(TypeScript)를 쓰면 규칙 모듈을 하나의 폴더(`shared/`)로 공유해 두 구현이 어긋나는 문제를 원천 차단할 수 있다는 구조를 정리했습니다.

### 서비스 구현 적용과 결과
- [shared/src/rng.ts](../shared/src/rng.ts)에 `mulberry32`를, [shared/src/bag.ts](../shared/src/bag.ts)에 `pieceAt(seed, n)`(18종 가방 룰)과 `upcomingPieces`를 구현하고 `Math.random()`을 전혀 쓰지 않았습니다.
- [shared/src/run.ts](../shared/src/run.ts)의 `createRun`, `applyPlacement`, `replay`를 화면(`client/`)과 서버(`server/`)가 그대로 import해 사용합니다.
- 클라이언트는 탈출 시 조각 수가 아니라 **놓기 기록(`placements`)**만 서버에 전송합니다. 서버는 요청 본문에 `pieceCount`가 들어와도 무시하고([server/src/validate.ts](../server/src/validate.ts)), `replay()`로 처음부터 재생해 탈출을 확인한 뒤 서버가 직접 센 조각 수만 DB에 저장합니다.
- 결과: 자동 테스트(43개 API 테스트)와 배포 서버 직접 요청에서 미탈출 기록(`422`), 조각 수 위조(무시 후 서버 계산값 저장), 레이저 무시 기록(`422`), 남의 판 제출(`404`)이 모두 정확히 차단되었습니다.

---

## 4. 무작위 방의 탈출 가능성 보장과 빔 탐색(Beam Search) 방 풀

### 무엇을 몰랐는지
- 방의 벽·턱·출구·레이저를 무작위로 만들면 아예 탈출할 수 없는 방이 섞일 수 있습니다.
- 모든 경우를 다 탐색(BFS)하면 왜 안 되는지, 대안인 **빔 탐색(Beam Search)**은 어떻게 동작하는지, 그리고 Workers의 10ms CPU 제한 때문에 방을 어디서 만들어야 하는지 몰랐습니다.

### 공부한 자료 · 방법
- 상태 공간 크기 추정: 손패 3개 × 회전 최대 4개 × 열 최대 10개 ≈ 한 수당 최대 ~100가지 분기. 깊이 6만 되어도 전수 탐색은 $100^6$ 규모로 불가능합니다.
- 각 깊이에서 "캐릭터와 출구의 거리(`10 × 세로 거리 + 가로 거리`)"가 좋은 상위 $N$개(빔 폭 60)만 남겨 다음 깊이로 넘기는 빔 탐색을 임시 실험 스크립트([spike-solver.mjs](../specs/001-pento-escape-game/research/spike-solver.mjs))로 직접 구현해 시드 1,000개를 돌려 봤습니다.

### 서비스 구현 적용과 결과
- 실험에서 빔 폭 60으로 시드 1,000개 중 47.7%에서 풀이를 찾았고(방당 중앙값 15ms), 찾은 풀이를 `replay()`로 재생했을 때 100% 탈출했습니다.
- 방 생성·풀이는 수십~수백 ms가 걸려 Workers(10ms 제한)에서는 실행할 수 없으므로, **개발 PC에서 미리 방을 생성 → 빔 탐색 풀이 → `replay()` 재검증 후 SQL로 추출해 D1 `rooms` 테이블에 적재하는 "확인된 방 풀" 방식**을 채택했습니다([server/scripts/generateRooms.ts](../server/scripts/generateRooms.ts), [verifyRooms.ts](../server/scripts/verifyRooms.ts)).
- 플레이테스트에서 "한 판이 10초로 너무 짧다"는 피드백을 반영해 방 크기(`8~10 × 10~12`), 레이저(50%, 1~2개), 풀이 길이 하한(`5개 이상`)을 상향해 500개를 새로 생성했고, `rooms:verify:remote`로 배포 D1 전체 방(682/682)의 탈출 가능성을 재확인했습니다.

---

## 5. 중복 저장 방지(조건부 `UPDATE`)와 HTTP 상태 코드 · 멱등성

### 무엇을 몰랐는지
- 사용자가 탈출한 순간 네트워크 지연으로 같은 결과 제출 요청이 동시에 두 번 서버에 도착하면, `SELECT`로 확인한 뒤 `UPDATE`하는 방식에서는 두 요청이 동시에 통과해 기록이 중복 처리될 수 있습니다.
- 또한 서버 오류를 무조건 `400`이나 `500`으로 뭉뚱그리지 않고 HTTP 상태 코드를 나눠야 하는 이유와, 클라이언트가 어떤 오류일 때 재전송("다시 보내기")을 해야 하는지 몰랐습니다.

### 공부한 자료 · 방법
- MDN HTTP 상태 코드 문서와 SQLite의 원자적 조건부 갱신(`UPDATE ... WHERE status = 'issued'`의 변경 행 수 `meta.changes`)을 학습해 API 계약([http-api.md](../specs/001-pento-escape-game/contracts/http-api.md))을 설계했습니다.

### 서비스 구현 적용과 결과
- [server/src/routes/runs.ts](../server/src/routes/runs.ts)에서 `UPDATE runs SET status = 'escaped', ... WHERE id = ? AND status = 'issued'` 한 문장으로 상태 전이를 처리하고, 바뀐 행 수가 0이면 `409 ALREADY_SAVED`를 반환하도록 구현했습니다.
- API 상태 코드를 의미별로 분리했습니다: `400`(형식 오류), `404`(없는 판·남의 판), `409`(이미 저장됨), `413`(본문 10KB 초과), `422`(규칙상 미탈출·버전 불일치), `503`(방 풀 비어 있음·DB 장애).
- 배포 D1에 같은 탈출 결과를 동시에 2번 전송한 테스트에서 `200` 1건과 `409` 1건이 반환되고 탈출 수는 1만 증가함을 확인했습니다.
- 클라이언트([client/src/App.tsx](../client/src/App.tsx))는 네트워크 오류·`5xx`일 때만 결과를 `localStorage`에 남겨 재전송하고, `409`를 받으면 "앞서 보낸 요청이 이미 저장됐다"고 판단해 정상 저장 상태로 처리합니다.

---

## 6. `localStorage` 입력 로그 복원과 규칙 버전(`RULES_VERSION`) 관리

### 무엇을 몰랐는지
- 큐가 잡혀 탭을 닫았다 돌아왔을 때 이어 하기를 구현하려면 게임 보드 상태 전체(블록 배열, 캐릭터 위치, 손패 등)를 저장해야 한다고 생각했습니다.
- 또한 레이저 같은 규칙 변경을 배포할 때, 기존에 열려 있던 브라우저 탭이나 DB에 저장된 예전 방과 규칙이 어긋나면 어떤 문제가 생기는지 몰랐습니다.

### 공부한 자료 · 방법
- MDN `localStorage` 문서와 이벤트 소싱(상태 전체가 아닌 입력 기록 저장 후 재생) 아이디어를 참고해 [data-model.md](../specs/001-pento-escape-game/data-model.md) 3절과 [rules-module.md](../specs/001-pento-escape-game/contracts/rules-module.md)를 설계했습니다.

### 서비스 구현 적용과 결과
- 기기 저장소(`pento.currentRun`)에 보드 상태 전체 대신 `{ run, placements }`만 저장하고, 재접속 시 `resumeGame()`으로 놓기 기록을 처음부터 재생해 상태를 복원합니다. 서버 제출에 쓰는 데이터와 똑같아 **이어 푼 판과 한 번에 푼 판의 결과가 구조적으로 100% 일치**합니다.
- 저장소에서 읽은 값과 서버 응답 모두 [client/src/parse.ts](../client/src/parse.ts)로 모양을 검사해 손상된 값으로 화면이 멈추는 일을 막았습니다.
- 규칙 모듈에 `RULES_VERSION`을 두어, 레이저 추가 시 버전을 `1 → 2`로 올렸습니다. 배포 순서도 **새 버전 방 풀 적재(`rooms:load:remote`) → 검증(`rooms:verify:remote`) → Worker 배포(`wrangler deploy`)** 순을 지켜 배포 중간에 `503 NO_ROOM`이 나지 않도록 했고, 예전 버전의 `pento.currentRun`은 안전하게 폐기 후 새 판을 받도록 처리했습니다.
- 반대로 "길 막힘 실패"나 "다음 조각·이동 미리보기"처럼 탈출 판정을 바꾸지 않는 변경은 `RULES_VERSION`을 올리지 않아도 기존 방 풀과 이어 하기가 깨지지 않는다는 기준도 정리했습니다.
