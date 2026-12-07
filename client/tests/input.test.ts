import { describe, expect, it } from "vitest";
import { actionForKey, columnFromX } from "../src/game/input.ts";

describe("키보드 입력", () => {
  it("키의 물리적 위치(event.code)로 조작을 정한다 (FR-007)", () => {
    expect(actionForKey("KeyA")).toEqual({ type: "nudge", dir: -1 });
    expect(actionForKey("KeyD")).toEqual({ type: "nudge", dir: 1 });
    expect(actionForKey("KeyW")).toEqual({ type: "rotate", dir: 1 });
    expect(actionForKey("KeyQ")).toEqual({ type: "rotate", dir: -1 });
    expect(actionForKey("Space")).toEqual({ type: "drop" });
    expect(actionForKey("Digit1")).toEqual({ type: "selectSlot", slot: 0 });
    expect(actionForKey("Digit2")).toEqual({ type: "selectSlot", slot: 1 });
    expect(actionForKey("Digit3")).toEqual({ type: "selectSlot", slot: 2 });
  });

  it("다른 키는 아무 조작도 아니다", () => {
    expect(actionForKey("KeyS")).toBeNull();
    expect(actionForKey("Enter")).toBeNull();
    expect(actionForKey("Digit4")).toBeNull();
  });
});

describe("포인터 좌표를 열로 바꾸기", () => {
  it("칸 하나의 너비가 1인 좌표에서 열 번호를 구한다", () => {
    expect(columnFromX(0, 8)).toBe(0);
    expect(columnFromX(0.99, 8)).toBe(0);
    expect(columnFromX(1, 8)).toBe(1);
    expect(columnFromX(7.5, 8)).toBe(7);
  });

  it("방 밖의 좌표는 가장 가까운 열로 고친다", () => {
    expect(columnFromX(-2, 8)).toBe(0);
    expect(columnFromX(8, 8)).toBe(7);
    expect(columnFromX(30, 8)).toBe(7);
  });
});
