import { describe, expect, it } from "vitest";
import { PIECE_NAMES } from "../src/pieces.ts";
import { clampX, landing } from "../src/placement.ts";
import type { Cell } from "../src/types.ts";
import { stateFromArt } from "./helpers/room.ts";

const I = PIECE_NAMES.indexOf("I");
const U = PIECE_NAMES.indexOf("U");
const X = PIECE_NAMES.indexOf("X");

// 칸 목록을 순서와 무관하게 비교한다.
function sorted(cells: Cell[]): string[] {
  return cells.map((c) => `${c.x},${c.y}`).sort();
}

describe("조각 떨어뜨리기", () => {
  it("벽(바닥) 위에서 멈춘다 (US1-6)", () => {
    const { room, state } = stateFromArt(
      [
        "E.....",
        "......",
        "......",
        "......",
        "S.....",
        "######",
      ],
      [I, U, X],
    );
    // I를 눕혀(rot 1, 너비 5) 1열에 놓는다.
    const result = landing(room, state, { slot: 0, rot: 1, x: 1 });
    expect(sorted(result!.cells)).toEqual(["1,4", "2,4", "3,4", "4,4", "5,4"]);
    expect(result!.coversExit).toBe(false);
  });

  it("방의 맨 아래 줄이 빈칸이면 방의 바닥 경계에서 멈춘다", () => {
    const { room, state } = stateFromArt(["E.....", "......", "S....."], [I, U, X]);
    const result = landing(room, state, { slot: 0, rot: 1, x: 1 });
    expect(sorted(result!.cells)).toEqual(["1,2", "2,2", "3,2", "4,2", "5,2"]);
  });

  it("블록 위에서 멈춘다", () => {
    const { room, state } = stateFromArt(
      [
        "E.....",
        "......",
        "......",
        "......",
        "S..B..",
        "######",
      ],
      [I, U, X],
    );
    const result = landing(room, state, { slot: 0, rot: 1, x: 1 });
    expect(sorted(result!.cells)).toEqual(["1,3", "2,3", "3,3", "4,3", "5,3"]);
  });

  it("캐릭터 위에서 멈춘다 (Edge Case)", () => {
    const { room, state } = stateFromArt(
      [
        "E.....",
        "......",
        "......",
        "......",
        "S.....",
        "######",
      ],
      [I, U, X],
    );
    const result = landing(room, state, { slot: 0, rot: 1, x: 0 });
    expect(sorted(result!.cells)).toEqual(["0,3", "1,3", "2,3", "3,3", "4,3"]);
  });

  it("조각의 모양대로 걸린다: U는 가운데가 빈 채로 블록에 걸친다", () => {
    const { room, state } = stateFromArt(
      [
        "E.....",
        "......",
        "......",
        "...B..",
        "S..B..",
        "######",
      ],
      [I, U, X],
    );
    // U (rot 0)은 "X.X / XXX". 2열에 놓으면 아랫줄 가운데(3열)가 블록 꼭대기에 걸린다.
    const result = landing(room, state, { slot: 1, rot: 0, x: 2 });
    expect(sorted(result!.cells)).toEqual(["2,1", "2,2", "3,2", "4,1", "4,2"]);
  });

  it("멈춘 자리에서 조각의 일부가 방 위로 삐져나오면 null이다 (US1-14)", () => {
    const { room, state } = stateFromArt(
      [
        "E.....",
        "......",
        "......",
        "......",
        "S..B..",
        "######",
      ],
      [I, U, X],
    );
    // 3열은 빈칸이 4칸뿐이라 세로 I(5칸)가 들어가지 않는다.
    expect(landing(room, state, { slot: 0, rot: 0, x: 3 })).toBeNull();
    // 옆 열은 5칸이 비어 있어 꼭 맞게 들어간다.
    expect(sorted(landing(room, state, { slot: 0, rot: 0, x: 2 })!.cells)).toEqual([
      "2,0",
      "2,1",
      "2,2",
      "2,3",
      "2,4",
    ]);
  });

  it("튀어나온 벽 아래 칸에는 떨어지지 않는다 (Edge Case)", () => {
    const { room, state } = stateFromArt(
      [
        "E.....",
        "......",
        "......",
        "..##..",
        "......",
        "S.....",
        "######",
      ],
      [I, U, X],
    );
    // 가로 I를 1열에 놓으면 튀어나온 벽(3행의 2~3열) 위에 걸린다.
    const result = landing(room, state, { slot: 0, rot: 1, x: 1 });
    expect(sorted(result!.cells)).toEqual(["1,2", "2,2", "3,2", "4,2", "5,2"]);
    // 벽 아래의 칸(2~3열의 4~5행)에는 어떤 놓기로도 닿지 않는다.
    for (const slot of [0, 1, 2] as const) {
      for (const rot of [0, 1, 2, 3] as const) {
        for (let x = 0; x < room.width; x++) {
          const cells = landing(room, state, { slot, rot, x })?.cells ?? [];
          for (const c of cells) {
            expect((c.x === 2 || c.x === 3) && c.y > 3).toBe(false);
          }
        }
      }
    }
  });

  it("출구를 덮는 자리인지 알려 준다 (US1-12)", () => {
    const { room, state } = stateFromArt(
      [
        "E.....",
        "......",
        "......",
        "......",
        ".....S",
        "######",
      ],
      [I, U, X],
    );
    expect(landing(room, state, { slot: 0, rot: 0, x: 0 })!.coversExit).toBe(true);
    expect(landing(room, state, { slot: 0, rot: 0, x: 1 })!.coversExit).toBe(false);
  });

  it("열이 범위를 벗어나거나 정수가 아니면 null이다", () => {
    const { room, state } = stateFromArt(["E.....", "......", "......", "S....."], [I, U, X]);
    // 가로 I의 너비는 5, 방의 너비는 6이므로 x는 0이나 1만 된다.
    expect(landing(room, state, { slot: 0, rot: 1, x: -1 })).toBeNull();
    expect(landing(room, state, { slot: 0, rot: 1, x: 2 })).toBeNull();
    expect(landing(room, state, { slot: 0, rot: 1, x: 0.5 })).toBeNull();
    expect(landing(room, state, { slot: 0, rot: 1, x: 1 })).not.toBeNull();
  });

  it("손패 자리나 회전 값이 잘못되면 null이다", () => {
    const { room, state } = stateFromArt(["E.....", "......", "......", "S....."], [I, U, X]);
    expect(landing(room, state, { slot: 3 as never, rot: 1, x: 0 })).toBeNull();
    expect(landing(room, state, { slot: 0, rot: 4 as never, x: 0 })).toBeNull();
    expect(landing(room, state, { slot: 0, rot: 1.5 as never, x: 0 })).toBeNull();
  });

  it("끝난 판에서는 null이다", () => {
    const { room, state } = stateFromArt(["E.....", "......", "......", "S....."], [I, U, X]);
    expect(landing(room, { ...state, status: "escaped" }, { slot: 0, rot: 1, x: 0 })).toBeNull();
  });
});

describe("clampX", () => {
  it("좌우 끝을 넘는 열을 방 안쪽으로 고친다", () => {
    const { room } = stateFromArt(["E.....", "......", "S....."]);
    // 가로 I(너비 5)는 0~1열, 세로 I(너비 1)는 0~5열에 놓을 수 있다.
    expect(clampX(room, I, 1, -3)).toBe(0);
    expect(clampX(room, I, 1, 4)).toBe(1);
    expect(clampX(room, I, 1, 1)).toBe(1);
    expect(clampX(room, I, 0, 9)).toBe(5);
    expect(clampX(room, I, 0, 3)).toBe(3);
  });
});
