import { describe, expect, it } from "vitest";
import { generateRoom, shapeHash } from "../src/generator.ts";
import { createRun } from "../src/run.ts";
import type { Room } from "../src/types.ts";

// 시드 1~300으로 만든 방. 조건을 못 맞춘 시드(null)는 뺀다.
const rooms: { seed: number; room: Room }[] = [];
for (let seed = 1; seed <= 300; seed++) {
  const room = generateRoom(seed);
  if (room) rooms.push({ seed, room });
}

describe("방 만들기", () => {
  it("같은 시드는 같은 방을 만든다", () => {
    for (const seed of [0, 1, 2, 77, 20261207, 4294967295]) {
      expect(generateRoom(seed)).toEqual(generateRoom(seed));
    }
  });

  it("시드가 다르면 대부분 다른 방이 나온다", () => {
    expect(rooms.length).toBeGreaterThan(250);
    const shapes = new Set(rooms.map(({ room }) => shapeHash(room)));
    expect(shapes.size).toBeGreaterThan(rooms.length * 0.95);
  });

  it("크기는 가로 6~10, 세로 8~12이고 rows의 모양이 맞다", () => {
    const widths = new Set<number>();
    const heights = new Set<number>();
    for (const { room } of rooms) {
      expect(room.width).toBeGreaterThanOrEqual(6);
      expect(room.width).toBeLessThanOrEqual(10);
      expect(room.height).toBeGreaterThanOrEqual(8);
      expect(room.height).toBeLessThanOrEqual(12);
      expect(room.rows).toHaveLength(room.height);
      for (const row of room.rows) expect(row).toMatch(new RegExp(`^[#.]{${room.width}}$`));
      widths.add(room.width);
      heights.add(room.height);
    }
    // 모든 크기가 한 번씩은 나온다.
    expect([...widths].sort((a, b) => a - b)).toEqual([6, 7, 8, 9, 10]);
    expect([...heights].sort((a, b) => a - b)).toEqual([8, 9, 10, 11, 12]);
  });

  it("출구는 위쪽 1/3 안의 빈칸이다", () => {
    for (const { room } of rooms) {
      const { x, y } = room.exit;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(room.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(Math.max(1, Math.floor(room.height / 3)));
      expect(room.rows[y][x]).toBe(".");
    }
  });

  it("시작 칸은 빈칸이고 발밑이 벽이나 바닥이며 출구보다 3칸 이상 아래다", () => {
    for (const { room } of rooms) {
      const { x, y } = room.start;
      expect(room.rows[y][x]).toBe(".");
      const onFloor = y === room.height - 1;
      expect(onFloor || room.rows[y + 1][x] === "#").toBe(true);
      expect(y - room.exit.y).toBeGreaterThanOrEqual(3);
    }
  });

  it("조각 없이 탈출되는 방은 나오지 않는다", () => {
    for (const { seed, room } of rooms) {
      expect(createRun(room, seed).status).not.toBe("escaped");
    }
  });

  it("이 단계에서는 레이저가 없다", () => {
    for (const { room } of rooms) expect(room.lasers).toEqual([]);
  });
});

describe("방 모양 문자열", () => {
  const base = generateRoom(1)!;
  const copy = (): Room => structuredClone(base);

  it("모양이 같으면 같다", () => {
    expect(shapeHash(copy())).toBe(shapeHash(base));
  });

  it("벽, 출구, 시작 칸, 크기, 레이저 중 하나라도 다르면 다르다", () => {
    const hashes = new Set([shapeHash(base)]);

    const wall = copy();
    const flipped = wall.rows[0][0] === "#" ? "." : "#";
    wall.rows[0] = flipped + wall.rows[0].slice(1);
    hashes.add(shapeHash(wall));

    const exit = copy();
    exit.exit = { x: (base.exit.x + 1) % base.width, y: base.exit.y };
    hashes.add(shapeHash(exit));

    const start = copy();
    start.start = { x: (base.start.x + 1) % base.width, y: base.start.y };
    hashes.add(shapeHash(start));

    const size = copy();
    size.height += 1;
    size.rows = [".".repeat(size.width), ...size.rows];
    hashes.add(shapeHash(size));

    const laser = copy();
    laser.lasers = [{ x: -1, y: 3, dir: "right" }];
    hashes.add(shapeHash(laser));

    expect(hashes.size).toBe(6);
  });

  it("레이저를 적은 순서가 달라도 같다", () => {
    const a = copy();
    a.lasers = [
      { x: -1, y: 3, dir: "right" },
      { x: 2, y: base.height, dir: "up" },
    ];
    const b = copy();
    b.lasers = [...a.lasers].reverse();
    expect(shapeHash(a)).toBe(shapeHash(b));
  });
});
