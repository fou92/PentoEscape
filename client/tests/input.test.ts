import { describe, expect, it } from "vitest";
import { actionForKey, columnFromX, createWheelRotator } from "../src/game/input.ts";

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

describe("마우스 휠로 회전 (US1-19)", () => {
  // deltaMode: 0은 픽셀, 1은 줄 단위다.
  const PIXEL = 0;
  const LINE = 1;

  it("아래로 한 칸 굴리면 시계 방향으로 한 번 돈다", () => {
    const wheel = createWheelRotator();
    expect(wheel(100, PIXEL, 0)).toBe(1);
  });

  it("위로 한 칸 굴리면 반시계 방향으로 한 번 돈다", () => {
    const wheel = createWheelRotator();
    expect(wheel(-100, PIXEL, 0)).toBe(-1);
  });

  it("여러 칸을 연달아 굴리면 칸마다 한 번씩 돈다", () => {
    const wheel = createWheelRotator();
    expect([wheel(100, PIXEL, 0), wheel(100, PIXEL, 20), wheel(100, PIXEL, 40)]).toEqual([1, 1, 1]);
  });

  it("줄 단위로 알려 주는 브라우저의 한 칸도 한 번으로 센다", () => {
    const wheel = createWheelRotator();
    expect(wheel(3, LINE, 0)).toBe(1);
    expect(wheel(-3, LINE, 500)).toBe(-1);
  });

  it("잘게 쪼개져 오는 입력(터치패드)은 모아서 한 번으로 센다", () => {
    const wheel = createWheelRotator();
    const turns = [10, 10, 10, 10, 10, 10, 10, 10].map((delta, i) => wheel(delta, PIXEL, i * 16));
    expect(turns).toEqual([0, 0, 0, 0, 1, 0, 0, 0]);
  });

  it("방향이 바뀌면 모으던 값을 버린다", () => {
    const wheel = createWheelRotator();
    expect(wheel(40, PIXEL, 0)).toBe(0);
    expect(wheel(-40, PIXEL, 16)).toBe(0);
    expect(wheel(-10, PIXEL, 32)).toBe(-1);
  });

  it("한동안 쉬면 모으던 값을 버린다", () => {
    const wheel = createWheelRotator();
    expect(wheel(40, PIXEL, 0)).toBe(0);
    expect(wheel(40, PIXEL, 1000)).toBe(0);
    expect(wheel(10, PIXEL, 1016)).toBe(1);
  });

  it("움직임이 없는 입력은 회전이 아니다", () => {
    const wheel = createWheelRotator();
    expect(wheel(0, PIXEL, 0)).toBe(0);
  });
});
