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

/** 휠을 이만큼(픽셀) 굴리면 한 번 회전한다. 마우스 휠 한 칸은 보통 100이다. */
const WHEEL_STEP = 50;
/** 이 시간(ms) 동안 휠 입력이 없으면 모으던 값을 버린다. */
const WHEEL_IDLE_MS = 250;
/** 줄 단위(deltaMode 1)와 쪽 단위(deltaMode 2)로 알려 주는 브라우저의 값을 픽셀로 바꾸는 배수. */
const WHEEL_LINE_PX = 40;
const WHEEL_PAGE_PX = 400;

/**
 * 휠 입력을 회전으로 바꾸는 함수를 만든다.
 * 돌려준 함수에 휠 이벤트의 deltaY, deltaMode와 시각(ms)을 넣으면 회전 방향을 돌려준다:
 * 1은 시계 방향(아래로 굴림), -1은 반시계 방향(위로 굴림), 0은 아직 회전하지 않음.
 *
 * 마우스 휠은 한 칸에 이벤트 하나가 오지만, 터치패드는 작은 값이 연달아 온다.
 * 그래서 값을 모아 두었다가 WHEEL_STEP을 넘을 때마다 한 번 회전한다.
 */
export function createWheelRotator(): (deltaY: number, deltaMode: number, time: number) => -1 | 0 | 1 {
  let sum = 0;
  let last = Number.NEGATIVE_INFINITY;
  return (deltaY, deltaMode, time) => {
    const pixels = deltaMode === 1 ? deltaY * WHEEL_LINE_PX : deltaMode === 2 ? deltaY * WHEEL_PAGE_PX : deltaY;
    // 한동안 쉬었거나 방향이 바뀌었으면 새로 모은다.
    if (time - last > WHEEL_IDLE_MS || Math.sign(pixels) !== Math.sign(sum)) sum = 0;
    last = time;
    sum += pixels;
    if (Math.abs(sum) < WHEEL_STEP) return 0;
    const dir = sum > 0 ? 1 : -1;
    sum = 0;
    return dir;
  };
}

/**
 * 방 좌표(칸 하나의 너비가 1, 방의 왼쪽 끝이 0)의 x에서 열 번호를 구한다.
 * 방 밖이면 가장 가까운 열로 고친다.
 */
export function columnFromX(x: number, roomWidth: number): number {
  return Math.min(Math.max(Math.floor(x), 0), roomWidth - 1);
}
