import { describe, expect, it } from "vitest";
import { pieceAt } from "../src/bag.ts";
import { beamCells } from "../src/laser.ts";
import { landing } from "../src/placement.ts";
import { PIECE_NAMES, distinctRotations, orientation } from "../src/pieces.ts";
import { RULES_VERSION, applyPlacement, createRun, failureAfter, hasAnyMove, replay } from "../src/run.ts";
import type { Laser, Placement, RunState } from "../src/types.ts";
import { FIXTURE_ROOM, FIXTURE_SEED } from "../../client/src/game/fixtureRoom.ts";
import { blocksToArt, roomFromArt, stateFromArt } from "./helpers/room.ts";

const I = PIECE_NAMES.indexOf("I");
const T = PIECE_NAMES.indexOf("T");
const X = PIECE_NAMES.indexOf("X");
// 어느 방향으로 돌려도 3×3 자리가 필요한 조각들.
const THREE_BY_THREE = ["F", "F'", "T", "V", "W", "X", "Z", "Z'"].map((n) => PIECE_NAMES.indexOf(n));

// 인자를 고치면 예외가 나도록 값을 얼린다.
function deepFreeze<V>(value: V): V {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

const OPEN_ROOM = [
  "...E...",
  ".......",
  ".......",
  ".......",
  "S......",
  "#######",
];

describe("createRun", () => {
  it("규칙 버전은 1 이상의 정수다", () => {
    expect(Number.isInteger(RULES_VERSION)).toBe(true);
    expect(RULES_VERSION).toBeGreaterThanOrEqual(1);
  });

  it("손패 3개를 채우고 캐릭터를 처음 한 번 움직인다 (US1-1)", () => {
    const { room } = roomFromArt(OPEN_ROOM);
    const seed = 2026;
    const state = createRun(room, seed);
    expect(state.hand).toEqual([pieceAt(seed, 0), pieceAt(seed, 1), pieceAt(seed, 2)]);
    expect(state.drawn).toBe(3);
    expect(state.placed).toBe(0);
    expect(state.status).toBe("playing");
    expect(state.blocks).toHaveLength(room.width * room.height);
    expect(state.blocks.every((b) => b === -1)).toBe(true);
    // 평평한 바닥이므로 출구와 같은 열로 걸어간다.
    expect(state.character).toEqual({ x: 3, y: 4 });
  });

  it("같은 방과 시드는 같은 처음 상태를 만든다 (FR-003)", () => {
    const { room } = roomFromArt(OPEN_ROOM);
    expect(createRun(room, 5)).toEqual(createRun(room, 5));
  });
});

describe("applyPlacement", () => {
  it("놓으면 블록이 생기고, 그 자리의 손패만 다음 조각이 되며, 놓은 조각 수가 1 는다 (US1-6, US1-7)", () => {
    const { room } = roomFromArt(OPEN_ROOM);
    const seed = 2026;
    const before = deepFreeze(createRun(room, seed));
    const result = applyPlacement(room, seed, before, { slot: 1, rot: 0, x: 0 });
    if (!result.ok) throw new Error(result.reason);
    const after = result.state;
    expect(after.placed).toBe(1);
    expect(after.drawn).toBe(4);
    expect(after.hand[0]).toBe(before.hand[0]);
    expect(after.hand[1]).toBe(pieceAt(seed, 3));
    expect(after.hand[2]).toBe(before.hand[2]);
    // 새로 블록이 된 칸은 5칸이고, 놓은 조각의 종류 번호가 적힌다.
    const placedCells = after.blocks.filter((b) => b !== -1);
    expect(placedCells).toHaveLength(5);
    expect(placedCells.every((b) => b === before.hand[1])).toBe(true);
    expect(after.status).toBe("playing");
  });

  it("인자로 받은 상태를 고치지 않는다", () => {
    const { room } = roomFromArt(OPEN_ROOM);
    const frozenRoom = deepFreeze(room);
    const before = deepFreeze(createRun(frozenRoom, 7));
    const snapshot = structuredClone(before);
    expect(() => applyPlacement(frozenRoom, 7, before, { slot: 0, rot: 1, x: 0 })).not.toThrow();
    expect(before).toEqual(snapshot);
  });

  it("조각이 고정되면 캐릭터가 움직인다: 계단을 놓으면 올라간다 (US1-8)", () => {
    const { room, state } = stateFromArt(
      [
        "......E",
        ".......",
        ".......",
        ".......",
        "S......",
        "#######",
      ],
      [I, T, X],
    );
    // 가로 I를 2~6열 바닥에 놓으면 캐릭터가 그 위로 올라가 출구와 같은 열(6열)까지 간다.
    const result = applyPlacement(room, 1, deepFreeze(state), { slot: 0, rot: 1, x: 2 });
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.character).toEqual({ x: 6, y: 3 });
    expect(result.path[0]).toEqual({ x: 1, y: 4 });
    expect(result.path[result.path.length - 1]).toEqual({ x: 6, y: 3 });
    expect(result.state.status).toBe("playing");
  });

  it("캐릭터가 출구에 닿으면 escaped가 된다 (US1-11)", () => {
    const { room, state } = stateFromArt(
      [
        ".......",
        ".......",
        ".......",
        "..E....",
        "S......",
        "#######",
      ],
      [I, T, X],
    );
    const result = applyPlacement(room, 1, state, { slot: 0, rot: 1, x: 2 });
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.status).toBe("escaped");
    expect(result.state.character).toEqual(room.exit);
    expect(result.state.placed).toBe(1);
    expect(result.path).toEqual([{ x: 1, y: 4 }, { x: 2, y: 3 }]);
  });

  it("출구 칸이 블록으로 덮이면 failed / exit-covered가 된다 (US1-13)", () => {
    const { room, state } = stateFromArt(
      [
        "E......",
        ".......",
        ".......",
        ".......",
        "......S",
        "#######",
      ],
      [I, T, X],
    );
    const result = applyPlacement(room, 1, state, { slot: 0, rot: 0, x: 0 });
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.status).toBe("failed");
    expect(result.state.failReason).toBe("exit-covered");
    expect(result.state.placed).toBe(1);
  });

  it("손패 3개 모두 놓을 곳이 없으면 failed / no-moves가 된다 (US1-15)", () => {
    // 가로 I가 캐릭터 머리 위(1행)에 걸려, 조각을 놓을 수 있는 곳이 맨 윗줄과 왼쪽 끝 열만 남는다.
    // 캐릭터는 I 아래를 걸어 왼쪽 끝으로 가므로, 왼쪽 끝 열에서 비는 칸은 위의 두 칸뿐이다.
    // 손패의 나머지(T, X)와 새로 뽑히는 조각이 모두 3×3짜리면 더 놓을 수 없다.
    // 왼쪽 끝 열로 출구와 이어져 있으므로 길이 막힌 것은 아니다.
    const seed = [...Array(200).keys()].find((s) => THREE_BY_THREE.includes(pieceAt(s, 3)))!;
    const { room, state } = stateFromArt(["E.....", "......", ".....S"], [I, T, X]);
    const result = applyPlacement(room, seed, state, { slot: 0, rot: 1, x: 1 });
    if (!result.ok) throw new Error(result.reason);
    expect(blocksToArt(room, result.state.blocks)).toEqual(["......", ".BBBBB", "......"]);
    expect(result.state.character).toEqual({ x: 0, y: 2 });
    expect(result.state.status).toBe("failed");
    expect(result.state.failReason).toBe("no-moves");
    expect(hasAnyMove(room, result.state)).toBe(false);
  });

  it("손패 중 일부만 놓을 수 없으면 판이 계속된다 (Edge Case)", () => {
    const { room, state } = stateFromArt(["E.....", "......", ".....S"], [I, I, X]);
    // 남은 가로 I는 맨 윗줄에 놓을 수 있으므로 판이 계속된다.
    const result = applyPlacement(room, 3, state, { slot: 0, rot: 1, x: 1 });
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.status).toBe("playing");
    expect(hasAnyMove(room, result.state)).toBe(true);
  });

  it("놓을 수 없는 놓기는 상태를 바꾸지 않고 이유를 알린다 (US1-14)", () => {
    const { room, state } = stateFromArt(
      [
        "E......",
        ".......",
        ".......",
        "...B...",
        "S..B...",
        "#######",
      ],
      [I, T, X],
    );
    const before = deepFreeze(state);
    const snapshot = structuredClone(before);
    // 3열은 빈칸이 3칸뿐이라 세로 I가 방 위로 삐져나온다.
    expect(applyPlacement(room, 1, before, { slot: 0, rot: 0, x: 3 })).toEqual({
      ok: false,
      reason: "above-top",
    });
    // 가로 I(너비 5)는 방(너비 7)의 3열에 놓으면 오른쪽 끝을 넘는다.
    expect(applyPlacement(room, 1, before, { slot: 0, rot: 1, x: 3 })).toEqual({
      ok: false,
      reason: "out-of-range",
    });
    expect(applyPlacement(room, 1, before, { slot: 5 as never, rot: 0, x: 0 })).toEqual({
      ok: false,
      reason: "out-of-range",
    });
    expect(before).toEqual(snapshot);
  });

  it("끝난 판에는 더 놓을 수 없다", () => {
    const { room, state } = stateFromArt(OPEN_ROOM, [I, T, X]);
    for (const status of ["escaped", "failed"] as const) {
      const ended: RunState = { ...state, status };
      expect(applyPlacement(room, 1, ended, { slot: 0, rot: 1, x: 0 })).toEqual({
        ok: false,
        reason: "run-ended",
      });
    }
  });
});

describe("출구로 가는 길이 막히면 실패한다", () => {
  // 세로로 세운 I 조각(다섯 칸)의 회전.
  const UPRIGHT = distinctRotations(I).find((rot) => orientation(I, rot).width === 1)!;

  // 빈 줄이 다섯이라 세로 I가 방의 위부터 바닥까지를 막는다.
  const LOW_ROOM = [
    "......E",
    ".......",
    ".......",
    ".......",
    "S......",
    "#######",
  ];
  // 빈 줄이 여섯이라 세로 I 위로 한 칸이 남는다.
  const HIGH_ROOM = [
    "......E",
    ".......",
    ".......",
    ".......",
    ".......",
    "S......",
    "#######",
  ];

  it("놓기로 캐릭터 쪽과 출구 쪽이 갈리면 failed / path-blocked가 된다 (US1-21)", () => {
    const { room, state } = stateFromArt(LOW_ROOM, [I, T, X]);
    const result = applyPlacement(room, 1, state, { slot: 0, rot: UPRIGHT, x: 3 });
    if (!result.ok) throw new Error(result.reason);
    expect(blocksToArt(room, result.state.blocks)).toEqual([
      "...B...",
      "...B...",
      "...B...",
      "...B...",
      "...B...",
      "#######",
    ]);
    expect(result.state.status).toBe("failed");
    expect(result.state.failReason).toBe("path-blocked");
    // 판정은 캐릭터가 움직인 뒤에 한다. 캐릭터는 막힌 벽 앞까지 걸어가 있다.
    expect(result.state.character).toEqual({ x: 2, y: 4 });
    expect(result.state.placed).toBe(1);
  });

  it("길이 좁아졌을 뿐 빈칸으로 이어져 있으면 판이 계속된다 (Edge Case)", () => {
    const { room, state } = stateFromArt(HIGH_ROOM, [I, T, X]);
    const result = applyPlacement(room, 1, state, { slot: 0, rot: UPRIGHT, x: 3 });
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.status).toBe("playing");
    expect(result.state.failReason).toBeUndefined();
  });

  it("출구를 덮은 놓기는 여전히 exit-covered다", () => {
    const { room, state } = stateFromArt(LOW_ROOM, [I, T, X]);
    const result = applyPlacement(room, 1, state, { slot: 0, rot: UPRIGHT, x: 6 });
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.failReason).toBe("exit-covered");
  });

  it("길이 막힌 판에는 더 놓을 수 없고, 그 기록은 not-escaped다", () => {
    const { room, state } = stateFromArt(LOW_ROOM, [I, T, X]);
    const blocked = applyPlacement(room, 1, state, { slot: 0, rot: UPRIGHT, x: 3 });
    if (!blocked.ok) throw new Error(blocked.reason);
    expect(applyPlacement(room, 1, blocked.state, { slot: 1, rot: 0, x: 0 })).toEqual({
      ok: false,
      reason: "run-ended",
    });
  });

  it("처음부터 출구가 막혀 있는 방은 시작하자마자 실패다", () => {
    const { room } = roomFromArt([
      "..###..",
      "..#E#..",
      "..###..",
      ".......",
      "S......",
      "#######",
    ]);
    const run = createRun(room, 1);
    expect(run.status).toBe("failed");
    expect(run.failReason).toBe("path-blocked");
  });

  it("failureAfter는 그 놓기를 했을 때의 실패 이유를 미리 알려 준다 (US1-20)", () => {
    const { room, state } = stateFromArt(LOW_ROOM, [I, T, X]);
    deepFreeze(state);
    expect(failureAfter(room, 1, state, { slot: 0, rot: UPRIGHT, x: 3 })).toBe("path-blocked");
    expect(failureAfter(room, 1, state, { slot: 0, rot: UPRIGHT, x: 6 })).toBe("exit-covered");
    // 실패하지 않는 놓기와 놓을 수 없는 놓기는 null이다.
    expect(failureAfter(room, 1, state, { slot: 0, rot: UPRIGHT, x: 0 })).toBeNull();
    expect(failureAfter(room, 1, state, { slot: 0, rot: UPRIGHT, x: 9 })).toBeNull();
  });

  it("failureAfter의 결과는 모든 놓기에서 applyPlacement의 failReason과 같다", () => {
    const { room, state } = stateFromArt(LOW_ROOM, [I, T, X]);
    for (const slot of [0, 1, 2] as const) {
      for (const rot of [0, 1, 2, 3] as const) {
        for (let x = 0; x < room.width; x++) {
          const placement: Placement = { slot, rot, x };
          const result = applyPlacement(room, 1, state, placement);
          const expected = result.ok && result.state.status === "failed" ? result.state.failReason : null;
          expect(failureAfter(room, 1, state, placement), JSON.stringify(placement)).toBe(expected ?? null);
        }
      }
    }
  });
});

describe("레이저가 있는 판 (User Story 4)", () => {
  const UPRIGHT = distinctRotations(I).find((rot) => orientation(I, rot).width === 1)!;
  const FLAT = distinctRotations(I).find((rot) => orientation(I, rot).width === 5)!;

  // 평평한 바닥에 빈 줄이 일곱. 세로 I(다섯 칸)를 세워도 위로 두 칸이 남아 길이 막히지 않는다.
  const ROOM = [
    "......E",
    ".......",
    ".......",
    ".......",
    ".......",
    ".......",
    "S......",
    "#######",
  ];
  // 바닥의 (3, 7) 벽 칸에서 위로 쏘는 레이저. 3열 전체가 광선이다.
  const COLUMN_3: Laser = { x: 3, y: 7, dir: "up" };
  const columnBeam = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ x: 3, y: from + i }));

  it("판을 시작하면 캐릭터는 광선 앞에서 멈추고 판은 계속된다 (US4-2)", () => {
    const { room } = roomFromArt(ROOM, [COLUMN_3]);
    const run = createRun(room, 1);
    expect(run.character).toEqual({ x: 2, y: 6 });
    // 광선에 가로막혀 있어도 길이 막힌 것은 아니다. 조각으로 끊을 수 있다.
    expect(run.status).toBe("playing");
    expect(beamCells(room, run)).toEqual(columnBeam(0, 6));
  });

  it("레이저가 없는 같은 방에서는 출구 열까지 걸어간다 (비교 기준)", () => {
    const { room } = roomFromArt(ROOM);
    expect(createRun(room, 1).character).toEqual({ x: 6, y: 6 });
  });

  it("조각을 광선 위에 놓으면 블록 뒤쪽 광선이 사라지고 캐릭터가 지나간다 (US4-3, US4-4)", () => {
    const { room, state } = stateFromArt(ROOM, [I, T, X], [COLUMN_3]);
    // 가로로 눕힌 I를 바닥의 1~5열에 놓는다. (3, 6)이 블록이 되어 광선이 발사기 바로 앞에서 막힌다.
    const result = applyPlacement(room, 1, state, { slot: 0, rot: FLAT, x: 1 });
    if (!result.ok) throw new Error(result.reason);
    expect(beamCells(room, result.state)).toEqual([]);
    // 캐릭터는 블록 위로 올라 전에 광선이 있던 (3, 5)를 지나, 블록 위에서 출구와 가장 가까운 칸까지 간다.
    expect(result.path).toContainEqual({ x: 3, y: 5 });
    expect(result.state.character).toEqual({ x: 5, y: 5 });
    expect(result.state.status).toBe("playing");
  });

  it("블록이 광선 중간에 걸치면 발사기 쪽 광선은 남는다 (US4-3)", () => {
    // (2, 4)에 턱이 있어 가로 I가 2~6열의 3줄에 걸친다. 광선은 그 아래 (3, 4)~(3, 6)에만 남는다.
    const art = [
      "......E",
      ".......",
      ".......",
      ".......",
      "..#....",
      ".......",
      "S......",
      "#######",
    ];
    const { room, state } = stateFromArt(art, [I, T, X], [COLUMN_3]);
    const result = applyPlacement(room, 1, state, { slot: 0, rot: FLAT, x: 2 });
    if (!result.ok) throw new Error(result.reason);
    expect(blocksToArt(room, result.state.blocks)[3]).toBe("..BBBBB");
    expect(beamCells(room, result.state)).toEqual(columnBeam(4, 6));
    // 남은 광선 때문에 캐릭터는 여전히 3열을 넘지 못한다.
    expect(result.state.character.x).toBeLessThan(3);
  });

  it("광선은 조각이 떨어지는 것을 막지 않는다", () => {
    // 2줄을 가로지르는 광선. 조각은 광선을 지나 바닥에 닿는다.
    const horizontal: Laser = { x: -1, y: 2, dir: "right" };
    const withLaser = stateFromArt(ROOM, [I, T, X], [horizontal]);
    const without = stateFromArt(ROOM, [I, T, X]);
    for (const slot of [0, 1, 2] as const) {
      for (const rot of [0, 1, 2, 3] as const) {
        for (let x = 0; x < withLaser.room.width; x++) {
          const placement: Placement = { slot, rot, x };
          expect(landing(withLaser.room, withLaser.state, placement), JSON.stringify(placement)).toEqual(
            landing(without.room, without.state, placement),
          );
        }
      }
    }
    expect(hasAnyMove(withLaser.room, withLaser.state)).toBe(true);
    // 세로 I는 광선을 지나 바닥까지 떨어지고, 걸친 칸 (5, 2)부터 광선이 끊긴다.
    const result = applyPlacement(withLaser.room, 1, withLaser.state, { slot: 0, rot: UPRIGHT, x: 5 });
    if (!result.ok) throw new Error(result.reason);
    expect(beamCells(withLaser.room, result.state)).toEqual([0, 1, 2, 3, 4].map((x) => ({ x, y: 2 })));
  });

  it("광선이 가로막고 있어도 길 막힘으로 실패하지 않는다", () => {
    const { room, state } = stateFromArt(ROOM, [I, T, X], [COLUMN_3]);
    // 광선과 상관없는 자리(0열)에 세로 I를 놓는다. 캐릭터는 여전히 광선 앞에 있다.
    const result = applyPlacement(room, 1, state, { slot: 0, rot: UPRIGHT, x: 0 });
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.status).toBe("playing");
    expect(failureAfter(room, 1, state, { slot: 0, rot: UPRIGHT, x: 0 })).toBeNull();
  });

  it("광선을 지나가야만 탈출하는 기록은 not-escaped이고, 레이저가 없는 같은 방에서는 escaped다", () => {
    // 출구가 바닥 줄의 오른쪽 끝에 있다. (2, 6)의 턱은 한 칸 높이라 캐릭터가 넘는다.
    // 그래서 레이저가 없으면 시작하자마자 탈출하는 방이고, 4열에 광선이 있으면 턱 위에서 멈춘다.
    const art = [
      ".......",
      ".......",
      ".......",
      ".......",
      ".......",
      ".......",
      "S.#...E",
      "#######",
    ];
    const plain = roomFromArt(art).room;
    const laser = roomFromArt(art, [{ x: 4, y: 7, dir: "up" }]).room;
    expect(createRun(plain, 1).status).toBe("escaped");
    const run = createRun(laser, 1);
    expect(run.status).toBe("playing");
    expect(run.character).toEqual({ x: 2, y: 5 });

    // 광선과 상관없는 0열에 조각을 놓는 기록: 광선이 그대로라 탈출하지 못한다.
    const seed = 1;
    const far: Placement[] = [];
    for (const rot of [0, 1, 2, 3] as const) {
      const candidate: Placement = { slot: 0, rot, x: 0 };
      const result = applyPlacement(laser, seed, run, candidate);
      if (result.ok && result.state.status === "playing") {
        far.push(candidate);
        break;
      }
    }
    expect(far).toHaveLength(1);
    expect(replay(laser, seed, far).status).toBe("not-escaped");
  });
});

describe("replay", () => {
  // 캐릭터는 판이 시작되면 출구 바로 아래(5열)로 걸어간다.
  // 가로 I를 0~4열 바닥에 놓으면 4열에 올라선 뒤 오른쪽의 출구 칸으로 들어간다.
  const { room } = roomFromArt([
    "..........",
    "..........",
    "..........",
    ".....E....",
    "S.........",
    "##########",
  ]);
  // 처음 손패의 0번이 X, 1번이 I인 시드를 고른다.
  const seed = [...Array(20000).keys()].find((s) => pieceAt(s, 0) === X && pieceAt(s, 1) === I)!;
  const winning: Placement = { slot: 1, rot: 1, x: 0 };
  // 탈출과 상관없는 놓기: X를 오른쪽 끝에 놓는다. 캐릭터가 오를 수 없는 모양이다.
  const filler: Placement = { slot: 0, rot: 0, x: 7 };

  it("테스트에 쓸 시드가 있다", () => {
    expect(seed).toBeTypeOf("number");
  });

  it("탈출하는 기록은 escaped이고 조각 수는 재생해서 센 값이다 (FR-016)", () => {
    expect(replay(room, seed, [winning])).toEqual({ status: "escaped", pieceCount: 1 });
    expect(replay(room, seed, [filler, winning])).toEqual({ status: "escaped", pieceCount: 2 });
  });

  it("같은 기록을 두 번 재생하면 결과가 같다 (FR-003)", () => {
    expect(replay(room, seed, [filler, winning])).toEqual(replay(room, seed, [filler, winning]));
  });

  it("createRun 뒤 applyPlacement를 차례로 부른 결과와 같다", () => {
    let state = createRun(room, seed);
    for (const placement of [filler, winning]) {
      const result = applyPlacement(room, seed, state, placement);
      if (!result.ok) throw new Error(result.reason);
      state = result.state;
    }
    expect(state.status).toBe("escaped");
    expect(replay(room, seed, [filler, winning])).toEqual({
      status: "escaped",
      pieceCount: state.placed,
    });
  });

  it("끝까지 탈출하지 못한 기록은 not-escaped다", () => {
    expect(replay(room, seed, [filler])).toEqual({
      status: "not-escaped",
      at: 1,
      reason: "not-finished",
    });
    expect(replay(room, seed, [])).toEqual({
      status: "not-escaped",
      at: 0,
      reason: "not-finished",
    });
  });

  it("탈출한 뒤에 놓기가 더 있으면 not-escaped다 (마지막 놓기에서 탈출해야 한다)", () => {
    expect(replay(room, seed, [winning, filler])).toEqual({
      status: "not-escaped",
      at: 1,
      reason: "run-ended",
    });
  });

  it("놓을 수 없는 놓기가 섞여 있으면 not-escaped다", () => {
    const outside: Placement = { slot: 0, rot: 0, x: 99 };
    expect(replay(room, seed, [outside, winning])).toEqual({
      status: "not-escaped",
      at: 0,
      reason: "out-of-range",
    });
  });

  it("출구를 덮어 실패한 기록은 not-escaped다", () => {
    // 가로 I를 1~5열에 놓으면 캐릭터 머리 위(출구 칸)에 걸려 출구가 덮인다.
    expect(replay(room, seed, [{ slot: 1, rot: 1, x: 1 }])).toEqual({
      status: "not-escaped",
      at: 0,
      reason: "exit-covered",
    });
  });

  it("형식이 깨진 기록에도 예외를 던지지 않는다", () => {
    const broken = [{ slot: "a", rot: null, x: {} }] as unknown as Placement[];
    expect(replay(room, seed, broken).status).toBe("not-escaped");
    expect(replay(room, seed, [null] as unknown as Placement[]).status).toBe("not-escaped");
    expect(replay(room, seed, "기록" as unknown as Placement[]).status).toBe("not-escaped");
  });
});

describe("정해 둔 방·시드·기록의 결과 (고정값)", () => {
  // 화면의 준비된 방(client/src/game/fixtureRoom.ts)과 그 풀이.
  // 규칙이나 난수, 조각 데이터가 조금이라도 달라지면 이 테스트가 깨진다.
  // 일부러 규칙을 바꿨다면 RULES_VERSION을 올리고 이 값을 새로 구한다.
  const SOLUTION: Placement[] = [
    { slot: 2, rot: 0, x: 4 },
    { slot: 2, rot: 1, x: 2 },
    { slot: 0, rot: 3, x: 4 },
  ];

  it("조각이 나오는 순서가 고정값과 같다", () => {
    const first8 = Array.from({ length: 8 }, (_, n) => pieceAt(FIXTURE_SEED, n));
    expect(first8).toEqual([3, 11, 13, 17, 4, 2, 10, 12]);
  });

  it("처음 상태가 고정값과 같다", () => {
    const state = createRun(FIXTURE_ROOM, FIXTURE_SEED);
    expect(state.character).toEqual({ x: 7, y: 7 });
    expect(state.hand).toEqual([3, 11, 13]);
    expect(state.status).toBe("playing");
  });

  it("풀이를 한 수씩 적용한 상태가 고정값과 같다", () => {
    let state = createRun(FIXTURE_ROOM, FIXTURE_SEED);
    const seen: { character: unknown; hand: number[]; status: string; art: string[] }[] = [];
    for (const placement of SOLUTION) {
      const result = applyPlacement(FIXTURE_ROOM, FIXTURE_SEED, state, placement);
      if (!result.ok) throw new Error(result.reason);
      state = result.state;
      seen.push({
        character: state.character,
        hand: state.hand,
        status: state.status,
        art: blocksToArt(FIXTURE_ROOM, state.blocks),
      });
    }
    expect(seen).toEqual([
      {
        character: { x: 5, y: 5 },
        hand: [3, 11, 17],
        status: "playing",
        art: [
          "........",
          "........",
          "........",
          "........",
          "........",
          "##......",
          ".....B..",
          "....BBB.",
          "###..B.#",
        ],
      },
      {
        character: { x: 2, y: 3 },
        hand: [3, 11, 4],
        status: "playing",
        art: [
          "........",
          "........",
          "........",
          "........",
          "..B.....",
          "##BBB...",
          "....BB..",
          "....BBB.",
          "###..B.#",
        ],
      },
      {
        character: { x: 6, y: 3 },
        hand: [2, 11, 4],
        status: "escaped",
        art: [
          "........",
          "........",
          "........",
          ".......B",
          "..B.BBBB",
          "##BBB...",
          "....BB..",
          "....BBB.",
          "###..B.#",
        ],
      },
    ]);
  });

  it("풀이를 재생하면 조각 3개로 탈출한다", () => {
    expect(replay(FIXTURE_ROOM, FIXTURE_SEED, SOLUTION)).toEqual({ status: "escaped", pieceCount: 3 });
  });
});
