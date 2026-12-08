# 펜토 이스케이프 (Pento Escape)

게임의 매칭 큐를 기다리는 동안 하는 퍼즐 게임. 펜토미노 조각을 골라 쌓아 캐릭터를 출구로 보낸다.
로그인 없이 바로 시작하고, 판마다 방이 다르다.

- 배포 주소: <https://pento-escape.fishofuranium92.workers.dev>
- 구성: 화면(React) + 서버(Cloudflare Workers) + DB(Cloudflare D1). Worker 하나가 화면과 `/api`를 함께 내보낸다.

## 로컬 실행

Node 24 이상이 필요하다.

```text
npm install
npm run db:migrate:local      # 로컬 DB에 테이블 만들기
npm run rooms:generate -- 200 # 방 만들기
npm run rooms:load:local      # 로컬 DB에 넣기
npm run dev:api               # 서버 (http://localhost:8787)
npm run dev:web               # 화면 (http://localhost:5173)
npm test                      # 자동 테스트
```

배포와 검증 절차는 [quickstart.md](specs/001-pento-escape-game/quickstart.md)에 있다.

## 문서

- 스펙, 계획, 태스크: [specs/001-pento-escape-game/](specs/001-pento-escape-game/)
- 개발 기록: [docs/devlog.md](docs/devlog.md)
