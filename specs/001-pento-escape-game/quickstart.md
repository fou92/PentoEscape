# Quickstart: 실행과 검증 안내

**Date**: 2026-12-07 | **Plan**: [plan.md](./plan.md)

구현이 끝났을 때 이 기능이 처음부터 끝까지 동작함을 확인하는 절차다. 로컬 실행, 테스트, 방 풀
명령은 User Story 2에서, `npm run deploy`는 첫 배포 단계에서 만들었다.

배포 주소: <https://pento-escape.fishofuranium92.workers.dev>

## 준비물

- Node 24 이상 (개발 PC: 26.13.1), npm
- 배포할 때만: Cloudflare 계정과 `npx wrangler login` (개발자가 직접 한다)

Docker와 환경 변수 파일은 필요 없다. 로컬 DB는 Wrangler가 프로젝트 폴더 안에 만든다. D1은 Worker에
바인딩으로 연결되므로 접속 주소나 비밀번호가 없다.

## 로컬에서 실행

```text
npm install
npm run db:migrate:local         # 로컬 D1에 테이블 만들기
npm run rooms:generate -- 200    # 방 200개를 만들어 확인하고 INSERT문 파일로 쓰기 (찾은 비율과 시간을 출력)
npm run rooms:load:local         # 그 파일을 로컬 D1에 넣기
npm run dev:api                  # 터미널 1: wrangler dev (API, 로컬 D1)
npm run dev:web                  # 터미널 2: Vite 개발 서버 (화면)
```

Vite 개발 서버의 주소(`http://localhost:5173`)를 브라우저로 연다. 화면의 `/api` 요청은 Vite가
`wrangler dev`(`http://localhost:8787`)로 넘긴다.

- `npm run build`를 한 뒤에는 `http://localhost:8787`에서도 화면이 뜬다. 배포했을 때와 같은 모양(Worker
  하나가 화면과 API를 함께 낸다)이다.
- 두 주소는 브라우저에게 서로 다른 출처라서 기기 저장소가 따로다. 주소를 바꾸면 다른 플레이어가 된다.
- `wrangler dev`를 끈 채 Vite 주소에서 요청하면 Vite가 `502`로 답한다. 화면에는 "서버에서 문제가
  생겼습니다"가 나온다. "서버에 연결하지 못했습니다"(네트워크 실패)는 `8787` 주소에서 서버를 꺼야
  볼 수 있다.

## 자동 테스트

```text
npm run typecheck   # 타입 검사 (화면·규칙 모듈, 서버를 차례로)
npm test            # 규칙 모듈, 서버 API, 화면 입력·저장 테스트
```

- 규칙 모듈 테스트가 확인하는 내용: [contracts/rules-module.md](./contracts/rules-module.md)의 표
- 서버 API 테스트가 확인하는 내용: [contracts/http-api.md](./contracts/http-api.md)의 "인수 시나리오와의
  대응"
- 서버 API 테스트는 로컬 D1에 실제로 질의한다. 테스트가 시작할 때 테이블을 만들고 시험용 방을 넣는다.
- `wrangler.jsonc`의 바인딩을 바꾸면 `npm run types`로 `server/worker-configuration.d.ts`를 다시 만든다.

## 직접 확인하는 시나리오

자동 테스트로 볼 수 없는 것을 브라우저에서 확인한다. 각 항목은 스펙의 인수 시나리오에 대응한다.

| # | 하는 일 | 기대 결과 | 스펙 |
|---|---|---|---|
| V1 | 주소를 처음 연다 | 닉네임·로그인 없이 방, 출구, 캐릭터, 손패 3개, 조각 수 0이 보인다. 첫 판 안내가 나온다 | US1-1, US2-1, US3-4 |
| V2 | 마우스를 방 위에서 움직인다 | 조각과 멈출 자리 표시가 마우스의 열로 따라온다 | US1-16 |
| V3 | D를 한 번 누른다 | 정확히 한 칸 오른쪽으로 가고, 마우스를 움직이기 전까지 그대로다 | US1-17 |
| V4 | W, Q, 1·2·3을 누르고 마우스 휠을 굴린다 | 회전하고 손패 선택이 바뀐다. 휠 한 칸에 90도 돈다 | US1-2, US1-4, US1-19 |
| V5 | Space 또는 클릭으로 놓는다 | 표시된 자리에 고정되고 조각 수가 1 늘며 그 손패 자리만 새 조각이 된다 | US1-6, US1-7, US1-18 |
| V6 | 출구를 덮는 자리에 조각을 가져간다 | 경고가 보인다. 그대로 놓으면 실패 화면이 나온다 | US1-12, US1-13 |
| V7 | 계단을 쌓아 탈출한다 | 탈출 화면에 조각 수와 저장 결과, 갱신된 내 기록이 보인다 | US1-11, US2-4, US2-5 |
| V8 | 새 판을 20번 연달아 시작한다 | 방 모양이 같은 판이 없다 | SC-005 |
| V9 | 조각을 몇 개 놓고 탭을 닫았다가 다시 연다 | 떠나기 전 상태 그대로다. 이어서 탈출하면 결과가 저장된다 | US3-1, US3-2 |
| V10 | 판을 시작한 뒤 네트워크를 끊고 끝까지 플레이한다 | 탈출까지 된다. 저장 실패 안내와 다시 보내기 버튼이 나오고, 네트워크를 켠 뒤 누르면 저장된다 | US3-3, Edge Case |
| V11 | 네트워크를 끊은 채 새 판을 시작한다 | 연결 실패 안내와 다시 시도 버튼이 나온다 | Edge Case |
| V12 | 브라우저 창을 작게 줄이고, 휴대폰으로도 연다 | 방 전체, 손패, 버튼이 스크롤 없이 한 화면에 보인다. 터치로 모든 조작이 된다 | FR-008, Edge Case |
| V13 | 소리가 나는지 확인한다 | 아무 소리도 나지 않는다 | FR-013 |
| V14 | 레이저가 있는 판을 플레이한다 (US4 뒤) | 광선이 보이고, 캐릭터가 넘지 못하며, 조각으로 막으면 뒤쪽 광선이 사라지고 지나간다 | US4-1~4 |

## 잘못된 제출 확인 (SC-007)

자동 테스트에 들어 있지만 배포한 서버에도 한 번 직접 보낸다. 요청 형식은
[contracts/http-api.md](./contracts/http-api.md)를 따른다.

| 보내는 것 | 기대 응답 |
|---|---|
| 탈출에 이르지 않는 놓기 기록 | `422 NOT_ESCAPED` |
| 본문에 `pieceCount`를 작게 넣은 제출 | 저장되더라도 응답의 `pieceCount`는 서버가 센 값 |
| `placements`가 배열이 아니거나 `rot`이 9인 제출 | `400 INVALID_BODY` |
| 발급된 적 없는 `runId` | `404 RUN_NOT_FOUND` |
| 이미 저장된 판을 다시 제출 | `409 ALREADY_SAVED` |

각 요청 뒤 `GET /api/players/:playerId/stats`의 숫자가 바뀌지 않았는지 확인한다.

## 방 풀 확인 (SC-004)

- `npm run rooms:generate`는 방을 파일에 쓰기 전에 풀이를 재생해 탈출을 확인한다.
- `npm run rooms:verify:local`과 `npm run rooms:verify:remote`는 D1의 `rooms`를 모두 읽어 저장된
  `solution`을 `replay`로 재생하고, 전부 탈출하는지와 몇 개를 확인했는지 출력한다. 배포 DB에 방을
  올린 뒤 한 번 돌린다.

## 배포

```text
npx wrangler d1 create pento-escape --location apac   # 처음 한 번. 출력된 database_id를 wrangler.jsonc에 적는다
npm run db:migrate:remote             # 배포 D1에 테이블 만들기
npm run rooms:generate -- 1000        # 방 1000개 만들기
npm run rooms:load:remote             # 배포 D1에 넣기
npm run rooms:verify:remote           # 올라간 방의 풀이를 다시 확인
npm run deploy                        # 화면 빌드 + wrangler deploy
```

- `database_id`는 비밀 값이 아니어서 저장소에 올려도 된다.
- `database_id`를 적거나 바꾸면 로컬 D1 파일이 새로 만들어져 비어 있다. `npm run db:migrate:local`과
  `npm run rooms:load:local`을 다시 한다.
- 규칙 버전을 올린 뒤에는 방 풀을 다시 만들어 올리고 나서 배포한다. 순서가 바뀌면 새 버전의 방이
  없어 `503 NO_ROOM`이 나온다.

## 배포 뒤 확인 (원칙 IV, SC-010)

개발 환경 밖의 네트워크에 있는 PC와 휴대폰에서 각각 한다. 결과(날짜, 기기, 통과 여부, 문제와
해결)를 `docs/devlog.md`에 적는다.

1. `GET <배포 주소>/api/health`가 `ok: true`, `db: true`이고 `roomPool`이 0보다 크다.
2. 배포 주소를 연다 → 새 판이 시작된다 (새 판 받기).
3. 조각을 놓아 탈출한다 (플레이 → 탈출).
4. 탈출 화면에 저장 성공이 표시된다 (결과 저장). 브라우저에서 한 플레이를 서버가 재생해 받아들였다는
   뜻이므로, 화면과 서버의 규칙 결과가 같다는 확인이기도 하다.
5. 내 기록의 숫자가 1 늘어 있다. 페이지를 새로 고쳐도 그대로다 (내 기록 표시).
6. 한 시간 넘게 아무도 쓰지 않은 뒤 다시 연다 → 기다림 없이 새 판이 시작된다. 걸린 시간을 잰다.
7. 위 "잘못된 제출 확인"을 배포 서버에 보낸다.
8. Cloudflare 대시보드에서 결과 제출 요청의 CPU 시간이 10ms보다 충분히 작은지 본다.

## 재서 기록할 값

| 값 | 기준 | 재는 방법 |
|---|---|---|
| 접속부터 첫 조각을 놓을 수 있을 때까지 | 5초 (SC-001) | 처음 접속과 한 시간 쉰 뒤의 접속에서 각각 잰다 |
| 처음 보는 사람의 첫 탈출 시간 | 3분 (SC-002) | 다른 사람에게 설명 없이 시켜 본다 |
| 한 판의 길이 | 1~3분 (SC-003) | 여러 판을 해 보고 잰다 |
| 탈출 뒤 내 기록이 바뀔 때까지 | 3초 (SC-006) | 탈출 화면에서 잰다 |
| 결과 제출 요청의 CPU 시간 | 10ms 미만 (무료 플랜 제한) | Cloudflare 대시보드 |
| 방 풀 생성에서 풀이를 찾은 비율과 방 하나당 시간 | 참고값 (실험: 47%, 45ms. 구현 뒤 로컬: 51%, 84ms) | 생성 스크립트의 출력 |
