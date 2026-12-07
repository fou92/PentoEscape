// 키보드와 포인터 입력을 화면 상태의 액션으로 바꾼다.

import type { GameAction } from "./reducer.ts";

// event.code는 키에 찍힌 글자가 아니라 키의 물리적 위치를 알려 준다.
// 그래서 한글 입력 상태(ㅁ, ㅇ, ㅈ, ㅂ이 입력되는 상태)에서도 A·D·W·Q로 동작한다.
const KEY_ACTIONS: Record<string, GameAction> = {
  KeyA: { type: "nudge", dir: -1 },
  KeyD: { type: "nudge", dir: 1 },
  KeyW: { type: "rotate", dir: 1 },
  KeyQ: { type: "rotate", dir: -1 },
  Space: { type: "drop" },
  Digit1: { type: "selectSlot", slot: 0 },
  Digit2: { type: "selectSlot", slot: 1 },
  Digit3: { type: "selectSlot", slot: 2 },
};

/** 키에 해당하는 조작. 조작 키가 아니면 null. */
export function actionForKey(code: string): GameAction | null {
  return KEY_ACTIONS[code] ?? null;
}

/**
 * 방 좌표(칸 하나의 너비가 1, 방의 왼쪽 끝이 0)의 x에서 열 번호를 구한다.
 * 방 밖이면 가장 가까운 열로 고친다.
 */
export function columnFromX(x: number, roomWidth: number): number {
  return Math.min(Math.max(Math.floor(x), 0), roomWidth - 1);
}
