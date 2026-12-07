// 준비된 방 하나. 서버가 판을 발급하기 전(User Story 1)의 화면 개발과 확인에 쓴다.
// 탈출할 수 있는 방이며, 그 풀이는 shared/tests/run.test.ts의 고정값 테스트가 재생해 확인한다.

import type { Room } from "../../../shared/src/types.ts";

export const FIXTURE_SEED = 20261207;

export const FIXTURE_ROOM: Room = {
  width: 8,
  height: 9,
  rows: [
    "........",
    "........",
    "........",
    "........",
    "........",
    "##......",
    "........",
    "........",
    "###....#",
  ],
  exit: { x: 6, y: 3 },
  start: { x: 3, y: 8 },
  lasers: [],
};
