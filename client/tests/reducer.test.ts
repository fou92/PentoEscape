import { describe, expect, it } from "vitest";
import { orientation } from "../../shared/src/pieces.ts";
import { pieceAt } from "../../shared/src/bag.ts";
import { FIXTURE_ROOM, FIXTURE_SEED } from "../src/game/fixtureRoom.ts";
import { createGame, currentPlacement, gameReducer } from "../src/game/reducer.ts";
import type { GameAction, GameState } from "../src/game/reducer.ts";

// 준비된 방은 가로 8칸이고, 처음 손패는 L(너비 2), V(너비 3), X(너비 3)다.
const room = FIXTURE_ROOM;
const seed = FIXTURE_SEED;

function play(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce(gameReducer, state);
}

// A·D를 눌러 조각을 원하는 열로 옮긴다.
function moveTo(state: GameState, x: number): GameState {
  let s = state;
  for (let i = 0; i < 20 && s.x !== x; i++) {
    s = gameReducer(s, { type: "nudge", dir: s.x < x ? 1 : -1 });
  }
  return s;
}

const start = () => createGame(room, seed);

describe("화면 상태: 시작", () => {
  it("첫 손패를 고른 채로 시작하고 놓기 기록은 비어 있다", () => {
    const s = start();
    expect(s.slot).toBe(0);
    expect(s.rots).toEqual([0, 0, 0]);
    expect(s.placements).toEqual([]);
    expect(s.run.placed).toBe(0);
    expect(s.notice).toBeNull();
    expect(currentPlacement(s)).toEqual({ slot: 0, rot: 0, x: s.x });
    // 조각은 방 안에 있다.
    expect(s.x).toBeGreaterThanOrEqual(0);
    expect(s.x + orientation(s.run.hand[0], 0).width).toBeLessThanOrEqual(room.width);
  });
});

describe("마우스로 열 정하기", () => {
  it("마우스가 가리킨 열로 조각이 온다 (US1-16)", () => {
    // L은 너비 2라서 가리킨 열이 곧 조각의 왼쪽 열이다.
    expect(play(start(), { type: "pointColumn", column: 5 }).x).toBe(5);
    expect(play(start(), { type: "pointColumn", column: 0 }).x).toBe(0);
  });

  it("너비 3인 조각은 가운데 칸이 가리킨 열에 온다", () => {
    const s = play(start(), { type: "selectSlot", slot: 1 }, { type: "pointColumn", column: 4 });
    expect(s.x).toBe(3);
  });

  it("끝을 넘는 열을 가리키면 방 안쪽으로 밀린다", () => {
    // 너비 2인 L은 6열까지만 갈 수 있다.
    expect(play(start(), { type: "pointColumn", column: 7 }).x).toBe(6);
    const v = play(start(), { type: "selectSlot", slot: 1 }, { type: "pointColumn", column: 0 });
    expect(v.x).toBe(0);
  });

  it("마우스 뒤 D 한 번은 정확히 한 칸 가고, 마우스가 다른 열로 가기 전까지 유지된다 (US1-17)", () => {
    let s = play(start(), { type: "pointColumn", column: 2 }, { type: "nudge", dir: 1 });
    expect(s.x).toBe(3);
    // 같은 열 안에서 마우스가 조금 움직여도 그대로다.
    s = play(s, { type: "pointColumn", column: 2 });
    expect(s.x).toBe(3);
    // 마우스가 다른 열로 가면 다시 마우스를 따른다.
    s = play(s, { type: "pointColumn", column: 5 });
    expect(s.x).toBe(5);
  });

  it("터치로 같은 열을 다시 누르면(force) 그 열로 돌아온다", () => {
    const s = play(
      start(),
      { type: "pointColumn", column: 2 },
      { type: "nudge", dir: 1 },
      { type: "pointColumn", column: 2, force: true },
    );
    expect(s.x).toBe(2);
  });
});

describe("키보드", () => {
  it("A·D는 한 칸씩 옮기고 끝에서 멈춘다 (US1-3)", () => {
    let s = moveTo(start(), 3);
    s = play(s, { type: "nudge", dir: -1 });
    expect(s.x).toBe(2);
    s = play(s, { type: "nudge", dir: 1 }, { type: "nudge", dir: 1 });
    expect(s.x).toBe(4);
    for (let i = 0; i < 20; i++) s = play(s, { type: "nudge", dir: -1 });
    expect(s.x).toBe(0);
    for (let i = 0; i < 20; i++) s = play(s, { type: "nudge", dir: 1 });
    expect(s.x).toBe(room.width - 2);
  });

  it("W는 시계 방향, Q는 반시계 방향으로 돌린다 (US1-4)", () => {
    let s = play(start(), { type: "rotate", dir: 1 });
    expect(s.rots).toEqual([1, 0, 0]);
    s = play(s, { type: "rotate", dir: -1 }, { type: "rotate", dir: -1 });
    expect(s.rots).toEqual([3, 0, 0]);
    s = play(s, { type: "rotate", dir: 1 });
    expect(s.rots).toEqual([0, 0, 0]);
  });

  it("회전해서 끝을 넘으면 방 안쪽으로 밀린다", () => {
    // 세로 L(너비 2)을 오른쪽 끝(6열)에 두고 돌리면 너비 4가 되어 4열로 밀린다.
    let s = moveTo(start(), 6);
    s = play(s, { type: "rotate", dir: 1 });
    expect(s.x).toBe(4);
  });

  it("마우스로 정한 뒤 회전하면 마우스 열 기준으로 다시 맞춘다", () => {
    // 3열을 가리킨 채 L을 눕히면(너비 4) 두 번째 칸이 3열에 오도록 x = 2가 된다.
    const s = play(start(), { type: "pointColumn", column: 3 }, { type: "rotate", dir: 1 });
    expect(s.x).toBe(2);
  });

  it("1·2·3이 손패 선택을 바꾸고, 조각마다 회전을 따로 기억한다 (US1-2)", () => {
    let s = play(start(), { type: "rotate", dir: 1 }, { type: "selectSlot", slot: 2 });
    expect(s.slot).toBe(2);
    expect(currentPlacement(s).rot).toBe(0);
    s = play(s, { type: "selectSlot", slot: 0 });
    expect(currentPlacement(s).rot).toBe(1);
  });
});

describe("드롭", () => {
  it("놓기 기록에 {slot, rot, x}를 더하고 판을 진행한다 (US1-6, US1-7)", () => {
    const before = moveTo(play(start(), { type: "selectSlot", slot: 1 }, { type: "rotate", dir: 1 }), 2);
    const after = play(before, { type: "drop" });
    expect(after.placements).toEqual([{ slot: 1, rot: 1, x: 2 }]);
    expect(after.run.placed).toBe(1);
    expect(after.run.hand[0]).toBe(before.run.hand[0]);
    expect(after.run.hand[1]).toBe(pieceAt(seed, 3));
    expect(after.run.hand[2]).toBe(before.run.hand[2]);
    // 새 조각은 돌리지 않은 방향으로 나온다.
    expect(after.rots[1]).toBe(0);
    expect(after.notice).toBeNull();
  });

  it("인자로 받은 상태를 고치지 않는다", () => {
    const before = start();
    const snapshot = structuredClone(before);
    play(before, { type: "drop" });
    expect(before).toEqual(snapshot);
  });

  it("놓을 수 없는 드롭은 판을 바꾸지 않고 알림을 세운다 (FR-011, US1-14)", () => {
    // 세로 L을 0열에 놓으면 왼쪽 턱 위가 한 줄만 남는다. 다음 조각(높이 3)은 그 위에 놓을 수 없다.
    const first = play(moveTo(start(), 0), { type: "drop" });
    expect(first.run.placed).toBe(1);
    const second = play(moveTo(first, 0), { type: "drop" });
    expect(second.notice).toBe("cannot-place");
    expect(second.run).toEqual(first.run);
    expect(second.placements).toEqual(first.placements);
    // 알림은 다음 입력에서 사라진다.
    expect(play(second, { type: "nudge", dir: 1 }).notice).toBeNull();
  });

  it("입력을 연달아 넣어도 순서대로 처리되고, 탈출하면 놓기 기록이 풀이와 같다", () => {
    // 준비된 방의 풀이(shared/tests/run.test.ts의 고정값과 같다)를 입력으로 넣는다.
    let s = start();
    s = moveTo(play(s, { type: "selectSlot", slot: 2 }), 4);
    s = play(s, { type: "drop" });
    s = moveTo(play(s, { type: "rotate", dir: 1 }), 2);
    s = play(s, { type: "drop" });
    s = moveTo(play(s, { type: "selectSlot", slot: 0 }, { type: "rotate", dir: -1 }), 4);
    s = play(s, { type: "drop" });
    expect(s.placements).toEqual([
      { slot: 2, rot: 0, x: 4 },
      { slot: 2, rot: 1, x: 2 },
      { slot: 0, rot: 3, x: 4 },
    ]);
    expect(s.run.status).toBe("escaped");
    expect(s.run.placed).toBe(3);
    expect(s.path[s.path.length - 1]).toEqual(room.exit);
  });

  it("끝난 판에서는 조작이 무시된다", () => {
    let s = start();
    s = play(moveTo(play(s, { type: "selectSlot", slot: 2 }), 4), { type: "drop" });
    s = play(moveTo(play(s, { type: "rotate", dir: 1 }), 2), { type: "drop" });
    s = play(moveTo(play(s, { type: "selectSlot", slot: 0 }, { type: "rotate", dir: -1 }), 4), { type: "drop" });
    const after = play(s, { type: "drop" }, { type: "nudge", dir: 1 }, { type: "rotate", dir: 1 }, { type: "selectSlot", slot: 1 });
    expect(after).toEqual(s);
  });
});

describe("새 판", () => {
  it("start는 주어진 방과 시드로 처음부터 다시 시작한다", () => {
    const played = play(start(), { type: "drop" });
    const again = play(played, { type: "start", room, seed });
    expect(again).toEqual(start());
  });
});
