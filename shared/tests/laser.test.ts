import { describe, expect, it } from "vitest";
import { pieceAt } from "../src/bag.ts";
import { generateRoom } from "../src/generator.ts";
import { cellIndex, emptyBlocks } from "../src/grid.ts";
import { beamCells, beamMask, laserBeam } from "../src/laser.ts";
import { orientation } from "../src/pieces.ts";
import { dropPiece } from "../src/placement.ts";
import { createRng } from "../src/rng.ts";
import type { Laser, Rot } from "../src/types.ts";
import { roomFromArt } from "./helpers/room.ts";

const at = (x: number, y: number) => ({ x, y });

// 글자 그림의 방에서 레이저 하나의 광선을 구한다. 'B'는 놓인 블록이다.
function beam(art: string[], laser: Laser) {
  const { room, blocks } = roomFromArt(art, [laser]);
  return laserBeam(room, blocks, laser);
}

describe("광선이 지나는 칸 (laserBeam)", () => {
  const OPEN = [
    "E.....",
    "......",
    "......",
    "S.....",
    "######",
  ];

  it("방 왼쪽 바깥의 발사기는 그 줄을 오른쪽 끝까지 쏜다", () => {
    expect(beam(OPEN, { x: -1, y: 1, dir: "right" })).toEqual([at(0, 1), at(1, 1), at(2, 1), at(3, 1), at(4, 1), at(5, 1)]);
  });

  it("방 오른쪽 바깥의 발사기는 왼쪽으로 쏘며, 칸은 발사기에서 가까운 순서다", () => {
    expect(beam(OPEN, { x: 6, y: 2, dir: "left" })).toEqual([at(5, 2), at(4, 2), at(3, 2), at(2, 2), at(1, 2), at(0, 2)]);
  });

  it("바닥 벽에 있는 발사기는 위로 방의 위쪽 끝까지 쏜다", () => {
    expect(beam(OPEN, { x: 4, y: 4, dir: "up" })).toEqual([at(4, 3), at(4, 2), at(4, 1), at(4, 0)]);
  });

  it("방 아래 바깥(y = height)의 발사기도 위로 쏜다", () => {
    const art = [
      "E....",
      ".....",
      "S#...",
      "##...",
    ];
    expect(beam(art, { x: 3, y: 4, dir: "up" })).toEqual([at(3, 3), at(3, 2), at(3, 1), at(3, 0)]);
  });

  it("벽 칸의 발사기는 아래로도 쏜다", () => {
    const art = [
      "E..#..",
      "......",
      "......",
      "S.....",
      "######",
    ];
    expect(beam(art, { x: 3, y: 0, dir: "down" })).toEqual([at(3, 1), at(3, 2), at(3, 3)]);
  });

  it("벽을 만나면 그 앞에서 멈춘다", () => {
    const art = [
      "E.....",
      "....#.",
      "......",
      "S.....",
      "######",
    ];
    expect(beam(art, { x: -1, y: 1, dir: "right" })).toEqual([at(0, 1), at(1, 1), at(2, 1), at(3, 1)]);
  });

  it("벽이 끝나는 칸에 있는 발사기는 그다음 빈칸부터 쏜다", () => {
    const art = [
      "E.....",
      "##....",
      "......",
      "S.....",
      "######",
    ];
    expect(beam(art, { x: 1, y: 1, dir: "right" })).toEqual([at(2, 1), at(3, 1), at(4, 1), at(5, 1)]);
  });

  it("광선 위에 블록이 놓이면 블록 앞까지만 광선이고 그 뒤쪽은 광선이 아니다 (US4-3)", () => {
    const art = [
      "E.....",
      "...B..",
      "......",
      "S.....",
      "######",
    ];
    expect(beam(art, { x: -1, y: 1, dir: "right" })).toEqual([at(0, 1), at(1, 1), at(2, 1)]);
    expect(beam(art, { x: 6, y: 1, dir: "left" })).toEqual([at(5, 1), at(4, 1)]);
  });

  it("발사기 바로 다음 칸이 블록이나 벽이면 광선이 없다", () => {
    const blocked = [
      "E.....",
      "B.....",
      "......",
      "S.....",
      "######",
    ];
    expect(beam(blocked, { x: -1, y: 1, dir: "right" })).toEqual([]);
    const walled = [
      "E.....",
      "#.....",
      "......",
      "S.....",
      "######",
    ];
    expect(beam(walled, { x: -1, y: 1, dir: "right" })).toEqual([]);
  });

  it("출구 칸과 캐릭터가 있는 칸은 광선을 막지 않는다", () => {
    expect(beam(OPEN, { x: -1, y: 0, dir: "right" })).toHaveLength(6);
    expect(beam(OPEN, { x: -1, y: 3, dir: "right" })).toHaveLength(6);
  });

  it("방향 값이 잘못된 레이저는 광선이 없다 (밖에서 온 값에도 멈추지 않는다)", () => {
    expect(beam(OPEN, { x: -1, y: 1, dir: "north" } as unknown as Laser)).toEqual([]);
  });
});

describe("beamCells와 beamMask", () => {
  const ART = [
    "E.....",
    "......",
    "......",
    "S.....",
    "######",
  ];
  const CROSS: Laser[] = [
    { x: -1, y: 1, dir: "right" },
    { x: 4, y: 4, dir: "up" },
  ];

  it("레이저가 없는 방에는 광선이 없다", () => {
    const { room, blocks } = roomFromArt(ART);
    expect(beamCells(room, { blocks })).toEqual([]);
    expect(beamMask(room, blocks).every((b) => b === false)).toBe(true);
  });

  it("여러 광선의 칸을 모두 담고, 겹치는 칸은 한 번만 담는다", () => {
    const { room, blocks } = roomFromArt(ART, CROSS);
    const cells = beamCells(room, { blocks });
    // 가로 6칸 + 세로 4칸 − 겹치는 (4, 1) 한 칸
    expect(cells).toHaveLength(9);
    expect(new Set(cells.map((c) => `${c.x},${c.y}`)).size).toBe(9);
    expect(cells).toContainEqual(at(4, 1));
  });

  it("beamMask는 beamCells의 칸만 true다", () => {
    const { room, blocks } = roomFromArt(ART, CROSS);
    const mask = beamMask(room, blocks);
    expect(mask).toHaveLength(room.width * room.height);
    const cells = beamCells(room, { blocks });
    expect(mask.filter(Boolean)).toHaveLength(cells.length);
    for (const c of cells) expect(mask[cellIndex(room, c.x, c.y)]).toBe(true);
  });
});

describe("블록이 늘면 광선은 줄기만 한다", () => {
  // 캐릭터가 광선 안에 놓이는 일이 없다는 것의 근거다.
  it("무작위로 조각을 놓아도 새로 광선이 되는 칸은 없다", () => {
    let laserRooms = 0;
    let shrunk = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const room = generateRoom(seed, { lasers: true });
      if (!room || room.lasers.length === 0) continue;
      laserRooms++;
      const rng = createRng(seed);
      const blocks = emptyBlocks(room);
      let before = beamMask(room, blocks);
      for (let n = 0; n < 12; n++) {
        const type = pieceAt(seed, n);
        const rot = rng.int(4) as Rot;
        const x = rng.int(room.width - orientation(type, rot).width + 1);
        const drop = dropPiece(room, blocks, room.start, type, rot, x);
        if (!drop.ok) continue;
        for (const cell of drop.cells) blocks[cellIndex(room, cell.x, cell.y)] = type;
        const after = beamMask(room, blocks);
        for (let i = 0; i < after.length; i++) {
          if (after[i]) expect(before[i], `시드 ${seed}, ${n}번째 조각, 칸 ${i}`).toBe(true);
        }
        if (after.filter(Boolean).length < before.filter(Boolean).length) shrunk++;
        before = after;
      }
    }
    // 레이저 방과 광선이 실제로 짧아진 경우가 충분히 나와야 이 테스트가 의미가 있다.
    expect(laserRooms).toBeGreaterThan(30);
    expect(shrunk).toBeGreaterThan(30);
  });
});
