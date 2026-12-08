import { describe, expect, it } from "vitest";
import { pieceAt } from "../src/bag.ts";
import { exitConnected, moveCharacter } from "../src/character.ts";
import { generateRoom } from "../src/generator.ts";
import { cellIndex, emptyBlocks } from "../src/grid.ts";
import { orientation } from "../src/pieces.ts";
import { dropPiece } from "../src/placement.ts";
import { createRng } from "../src/rng.ts";
import type { Rot } from "../src/types.ts";
import { roomFromArt } from "./helpers/room.ts";

// 글자 그림의 방에서 캐릭터를 시작 칸(S)부터 한 번 움직인다. 레이저는 없다.
function move(art: string[]) {
  const { room, blocks } = roomFromArt(art);
  const beam = new Array<boolean>(room.width * room.height).fill(false);
  return moveCharacter(room, blocks, beam, room.start);
}

const at = (x: number, y: number) => ({ x, y });

describe("캐릭터의 한 걸음", () => {
  it("옆에 한 칸 높이의 블록이 있으면 올라선다 (US1-8)", () => {
    const result = move([
      "......",
      ".....E",
      "......",
      "SB....",
      "######",
    ]);
    expect(result.escaped).toBe(false);
    expect(result.position).toEqual(at(1, 2));
    // 계단을 오를 때는 올라선 칸에만 들어간다(머리 위 칸을 거치지 않는다).
    expect(result.path).toEqual([at(1, 2)]);
  });

  it("벽도 한 칸 높이면 올라선다", () => {
    const result = move([
      "......",
      ".....E",
      "......",
      "S#....",
      "######",
    ]);
    expect(result.position).toEqual(at(1, 2));
  });

  it("두 칸 이상 높이는 오르지 못한다 (US1-9)", () => {
    const result = move([
      "......",
      ".....E",
      ".B....",
      "SB....",
      "######",
    ]);
    expect(result.position).toEqual(at(0, 3));
    expect(result.path).toEqual([]);
  });

  it("머리 위가 막혀 있으면 오르지 못한다", () => {
    const result = move([
      "......",
      ".....E",
      "B.....",
      "SB....",
      "######",
    ]);
    expect(result.position).toEqual(at(0, 3));
  });

  it("발밑이 비면 받쳐질 때까지 떨어지고, 계단이 이어지면 한 번에 끝까지 간다 (US1-10)", () => {
    // 가장 높은 칸(4열 1행)에 가려면 먼저 턱에서 떨어진 뒤 계단 세 단을 올라야 한다.
    const result = move([
      ".......",
      "......E",
      "S...B..",
      "#..BB..",
      "#.BBB..",
      "#######",
    ]);
    expect(result.escaped).toBe(false);
    expect(result.position).toEqual(at(4, 1));
    expect(result.path).toEqual([at(1, 2), at(1, 3), at(1, 4), at(2, 3), at(3, 2), at(4, 1)]);
  });

  it("방의 맨 아래 줄에서는 방의 바닥 경계가 발밑을 받친다", () => {
    const result = move([
      "....E.",
      "......",
      "S.....",
    ]);
    expect(result.position).toEqual(at(4, 2));
  });

  it("방의 좌우 끝 밖으로는 나가지 못한다", () => {
    const result = move([
      "E.....",
      "......",
      "S.....",
    ]);
    expect(result.position).toEqual(at(0, 2));
    expect(result.path).toEqual([]);
  });

  it("사방이 막히면 움직이지 않는다 (Edge Case)", () => {
    const result = move([
      "..E...",
      "B.B...",
      "BSB...",
      "######",
    ]);
    expect(result.escaped).toBe(false);
    expect(result.position).toEqual(at(1, 2));
    expect(result.path).toEqual([]);
  });
});

describe("목적지 고르기 (출구에 갈 수 없을 때)", () => {
  it("갈 수 있는 칸 가운데 가장 높은 칸으로 간다", () => {
    const result = move([
      "E......",
      ".......",
      ".......",
      "S....B.",
      "#######",
    ]);
    expect(result.position).toEqual(at(5, 2));
  });

  it("높이가 같으면 출구와 가로로 가까운 칸으로 간다", () => {
    // 양쪽 블록 위(0열, 6열)가 같은 높이다. 출구(4열)에 가까운 쪽은 걸음 수가 더 많은 6열이다.
    const result = move([
      "....E..",
      ".......",
      ".......",
      "B.S...B",
      "#######",
    ]);
    expect(result.position).toEqual(at(6, 2));
  });

  it("평평한 바닥에서는 출구와 같은 열로 간다", () => {
    const result = move([
      "....E..",
      ".......",
      ".......",
      "S......",
      "#######",
    ]);
    expect(result.position).toEqual(at(4, 3));
    expect(result.path).toEqual([at(1, 3), at(2, 3), at(3, 3), at(4, 3)]);
  });

  it("출구와의 거리도 같으면 걸음 수가 적은 칸으로 간다", () => {
    // 0열까지 2걸음, 6열까지 4걸음. 출구(3열)와의 거리는 둘 다 3이다.
    const result = move([
      "...E...",
      ".......",
      ".......",
      "B.S...B",
      "#######",
    ]);
    expect(result.position).toEqual(at(0, 2));
  });

  it("걸음 수까지 같으면 더 왼쪽 칸으로 간다", () => {
    const result = move([
      "...E...",
      ".......",
      ".......",
      "B..S..B",
      "#######",
    ]);
    expect(result.position).toEqual(at(0, 2));
  });

  it("지금 있는 칸이 이미 그 칸이면 움직이지 않는다", () => {
    const result = move([
      "...E...",
      ".......",
      "...S...",
      "...#...",
      "#######",
    ]);
    expect(result.position).toEqual(at(3, 2));
    expect(result.path).toEqual([]);
  });
});

describe("탈출", () => {
  it("걸어서 출구 칸에 들어가면 탈출이다 (US1-11)", () => {
    const result = move([
      "......",
      "......",
      "S.E...",
      "######",
    ]);
    expect(result.escaped).toBe(true);
    expect(result.position).toEqual(at(2, 2));
    expect(result.path).toEqual([at(1, 2), at(2, 2)]);
  });

  it("계단을 올라선 칸이 출구이면 탈출이다", () => {
    const result = move([
      "......",
      ".E....",
      "SB....",
      "######",
    ]);
    expect(result.escaped).toBe(true);
    expect(result.position).toEqual(at(1, 1));
  });

  it("떨어지는 도중에 출구를 지나도 탈출이다", () => {
    const result = move([
      "S.....",
      "#.....",
      "#E....",
      "#.....",
      "#.....",
      "######",
    ]);
    expect(result.escaped).toBe(true);
    expect(result.position).toEqual(at(1, 2));
    expect(result.path).toEqual([at(1, 0), at(1, 1), at(1, 2)]);
  });

  it("출구에 갈 수 있으면 더 높은 칸이 있어도 출구로 간다", () => {
    const result = move([
      "......",
      "......",
      "....B.",
      "S.E.B.",
      "######",
    ]);
    expect(result.escaped).toBe(true);
    expect(result.position).toEqual(at(2, 3));
  });

  it("출구가 머리 바로 위에 있으면 옆 블록에 올라선 뒤 돌아 들어가 탈출한다", () => {
    // 계단을 오를 때 머리 위 칸을 거치지 않으므로 올라서는 걸음만으로는 탈출이 아니다.
    // 올라선 뒤 왼쪽으로 한 걸음 가면 출구 칸에 들어간다.
    const result = move([
      "......",
      "E.....",
      "SB....",
      "######",
    ]);
    expect(result.escaped).toBe(true);
    expect(result.path).toEqual([at(1, 1), at(0, 1)]);
  });

  it("출구가 블록으로 덮여 있으면 들어갈 수 없다", () => {
    const { room, blocks } = roomFromArt([
      "......",
      "......",
      "S.E...",
      "######",
    ]);
    blocks[room.exit.y * room.width + room.exit.x] = 0;
    const beam = new Array<boolean>(room.width * room.height).fill(false);
    const result = moveCharacter(room, blocks, beam, room.start);
    expect(result.escaped).toBe(false);
  });
});

describe("출구로 가는 길이 이어져 있는가 (exitConnected)", () => {
  const connected = (art: string[]) => {
    const { room, blocks } = roomFromArt(art);
    return exitConnected(room, blocks, room.start);
  };

  it("빈칸으로 이어져 있으면 true다", () => {
    expect(
      connected([
        "....E",
        ".....",
        "S....",
        "#####",
      ]),
    ).toBe(true);
  });

  it("돌아가는 길 하나만 남아 있어도 true다", () => {
    expect(
      connected([
        "..B.E",
        "..B..",
        "S.B..",
        "..B..",
        ".....",
        "#####",
      ]),
    ).toBe(true);
  });

  it("벽으로 갈려 있으면 false다", () => {
    expect(
      connected([
        "..#.E",
        "..#..",
        "S.#..",
        "#####",
      ]),
    ).toBe(false);
  });

  it("블록으로 갈려 있으면 false다", () => {
    expect(
      connected([
        "..B.E",
        "..B..",
        "S.B..",
        "#####",
      ]),
    ).toBe(false);
  });

  it("벽과 블록이 섞여 갈라도 false다", () => {
    expect(
      connected([
        "..#.E",
        "..B..",
        "S.B..",
        "#####",
      ]),
    ).toBe(false);
  });

  it("출구가 둘러싸여 있으면 false다", () => {
    expect(
      connected([
        ".BBB.",
        ".BEB.",
        ".BBB.",
        "S....",
        "#####",
      ]),
    ).toBe(false);
  });

  it("캐릭터가 사방으로 갇혀 있으면 false다 (Edge Case)", () => {
    expect(
      connected([
        "....E",
        ".B...",
        "BSB..",
        "#####",
      ]),
    ).toBe(false);
  });

  it("대각선으로만 닿는 칸은 이어진 것이 아니다", () => {
    expect(
      connected([
        "#E",
        "S#",
      ]),
    ).toBe(false);
  });

  // 길 막힘을 실패로 끝내도 되는 근거: 한 번 막히면 그 뒤로는 어떤 조각을 놓아도 탈출하지 못한다.
  // 판의 실패 판정(run.ts)을 거치지 않고 조각 놓기와 캐릭터 이동만으로 무작위 판을 진행해 확인한다.
  it("길이 막힌 뒤에는 조각을 더 놓아도 탈출하지 못한다", { timeout: 60_000 }, () => {
    let blockedRuns = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const room = generateRoom(seed);
      if (!room) continue;
      const rng = createRng(seed);
      const noBeam = new Array<boolean>(room.width * room.height).fill(false);
      const blocks = emptyBlocks(room);
      let character = moveCharacter(room, blocks, noBeam, room.start).position;
      let blocked = false;

      for (let n = 0; n < 24; n++) {
        const type = pieceAt(seed, n);
        const rot = rng.int(4) as Rot;
        const x = rng.int(room.width - orientation(type, rot).width + 1);
        const drop = dropPiece(room, blocks, character, type, rot, x);
        if (!drop.ok) continue;
        for (const cell of drop.cells) blocks[cellIndex(room, cell.x, cell.y)] = type;
        if (blocks[cellIndex(room, room.exit.x, room.exit.y)] >= 0) break; // 출구가 덮였다.

        const move = moveCharacter(room, blocks, noBeam, character);
        if (blocked) expect(move.escaped, `시드 ${seed}, ${n}번째 조각`).toBe(false);
        if (move.escaped) break;
        character = move.position;
        if (!exitConnected(room, blocks, character)) blocked = true;
      }
      if (blocked) blockedRuns++;
    }
    // 무작위로 놓으면 길이 막히는 판이 충분히 나와야 이 테스트가 의미가 있다.
    expect(blockedRuns).toBeGreaterThan(20);
  });
});
