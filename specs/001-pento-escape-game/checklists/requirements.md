# Specification Quality Checklist: 펜토 이스케이프 — 펜토미노 밀기 탈출 퍼즐

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-07
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- 스펙에 "서버"와 "클라이언트"라는 말이 나온다. 과제가 프런트엔드 + 서버 + DB 구성을 요구하고
  "기록은 서버가 검증한다"가 사용자에게 보이는 동작(조작 기록 거부)이므로 구현 세부가 아니라
  요구사항으로 판단했다. 언어, 프레임워크, DB 종류, API 형태는 적지 않았다.
- 2026-12-07에 게임 방식이 바뀌어 스펙을 전면 재작성했고, 이 체크리스트도 새 스펙 기준으로 다시
  확인했다.
- 같은 날 세 번째 개정에서 랭킹과 닉네임을 빼고, 특정 출구 칸, 무작위 방 모양, 레이저를 반영했다.
  이 체크리스트도 그 스펙 기준으로 다시 확인했다.
- 개발자가 직접 정한 것: 큐 대기용이라는 목적, 가방 룰과 손패 3개(고르지 않은 2개는 남음), 한 칸
  높이만 걸어서 오름, 방 모양까지 무작위인 판, 특정 출구 칸, 레이저, 랭킹 없음, 조작
  키(A/D/W/Q/Space), 캐릭터 자동 이동, 드롭할 때만 낙하.
- 초안 작성자가 기본값으로 정해 개발자 확인이 필요한 것:
  1. 레이저의 동작: 캐릭터가 지나갈 수 없는 칸이 되고, 조각으로 막으면 끊긴다. 캐릭터가 죽거나
     판이 실패하지는 않는다. 켜졌다 꺼지지 않는다.
  2. 출구 칸이 블록으로 덮이면 그 판은 실패한다.
  3. 출구에 갈 수 없을 때 캐릭터는 갈 수 있는 가장 높은 칸으로 간다.
  4. 랭킹을 뺀 뒤 서버와 DB의 역할을 "무작위 방 발급"과 "탈출 결과 저장, 내 기록"으로 잡았다.
  5. 조각 위치를 마우스로 지정하도록 바꾸면서(개발자 결정) 마우스 클릭도 드롭으로 동작하게 한 것,
     터치에서는 열을 눌러 위치를 정하게 한 것.
  6. 가방을 거울상 포함 18종으로 둔 것, 놓인 조각은 고정되는 것, 되돌리기가 없는 것, 방 크기
     범위(가로 6~10, 세로 8~12), 손패 선택 키 1·2·3.
  7. plan 단계에서 더한 것: 출구에 닿는 판정(떨어지며 지나가도 탈출), 계단 오르기 판정, 놓는 열의
     기준. (다음 판 미리 받기와 SC-001·SC-006의 범위 축소는 배포처를 Cloudflare로 바꾸면서 다시
     뺐다.)
- 인수 시나리오는 아직 실제 구현으로 실행해 본 것이 아니다. 이 체크리스트는 스펙 문서의 품질만
  확인한 것이다.
