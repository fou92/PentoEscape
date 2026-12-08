# 펜토 이스케이프 (Pento Escape)

게임의 매칭 큐를 기다리는 동안 로그인·닉네임 없이 바로 켜서 즐기는 무작위 펜토미노 탈출 퍼즐 웹 게임입니다.
손패 3개 중 조각을 골라 쌓아 한 칸 높이의 계단을 만들고, 스스로 걷는 캐릭터를 출구로 보냅니다.

- **배포 주소**: <https://pento-escape.fishofuranium92.workers.dev>
- **기술 구성**: React 19 + Vite 8 + SVG (화면) / Cloudflare Workers (서버) / Cloudflare D1 (DB) / 공용 TypeScript 규칙 모듈 (`shared/`)
  - Worker 하나가 정적 화면(`client/dist`)과 `/api/*`를 같은 주소에서 함께 제공합니다.

## 주요 기능

- **즉시 시작 & 무음**: 로그인·닉네임 없이 바로 시작하며, 매칭 알림음을 가리지 않도록 소리를 내지 않습니다.
- **직관적인 조작과 미리보기**: 마우스 열 지정·클릭 드롭, `A·D` 미세 이동, `W·Q`·마우스 휠 회전, `Space` 드롭, 모바일 터치 조작 지원. 착지 위치, 실패 사전 경고, **캐릭터 예상 이동 경로·도착 위치**, **다음 조각 3개**를 미리 보여 줍니다.
- **검증된 무작위 방 풀 & 레이저**: 시드 기반 방 생성과 빔 탐색 자동 풀이로 탈출 가능함이 확인된 방(풀이 5~9조각, 레이저 1~2개 포함)만 발급합니다.
- **서버 권위 검증**: 탈출 시 놓기 기록을 서버가 동일한 규칙 모듈로 재생 검증해 저장하고, 개인 기록(총 탈출, 오늘 탈출, 최소 조각)을 보여 줍니다.
- **자동 이어 하기**: 진행 기록을 브라우저 `localStorage`에 저장해 큐가 잡혀 탭을 닫았다 돌아와도 그대로 이어 할 수 있습니다.

## 폴더 구조

```text
shared/   # 화면·서버·생성 스크립트가 함께 쓰는 결정적 규칙 모듈 (외부 의존성 없음)
server/   # Cloudflare Workers API, D1 마이그레이션, 방 풀 생성·검증 스크립트
client/   # React + Vite + SVG 게임 화면, 입력 처리, localStorage 이어 하기
specs/    # Spec Kit 문서 (spec, plan, research, data-model, contracts, tasks, quickstart)
docs/     # 기획(prd), 스터디(study), 회고(retrospective), 개발 기록(devlog), 발표 자료
```

## 로컬 실행

Node 24 이상이 필요합니다.

```text
npm install
npm run db:migrate:local      # 로컬 D1에 테이블 만들기
npm run rooms:generate -- 200 # 확인된 방 풀 만들기
npm run rooms:load:local      # 로컬 D1에 넣기
npm run rooms:verify:local    # 저장된 방 풀이 전수 재확인
npm run dev:api               # 서버 (http://localhost:8787)
npm run dev:web               # 화면 (http://localhost:5173)
npm run typecheck             # 타입 검사
npm test                      # 자동 테스트 (shared + server + client)
npm run deploy                # 화면 빌드 + Cloudflare Workers 배포
```

배포와 검증 절차는 [quickstart.md](specs/001-pento-escape-game/quickstart.md)에 있습니다.

## 문서

- 기획 문서 (PRD): [docs/prd.md](docs/prd.md)
- 개발 스펙 · 설계 문서: [specs/001-pento-escape-game/](specs/001-pento-escape-game/)
- 스터디 문서: [docs/study.md](docs/study.md)
- 회고 문서: [docs/retrospective.md](docs/retrospective.md)
- 개발 기록: [docs/devlog.md](docs/devlog.md)
