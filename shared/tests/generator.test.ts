import { describe, expect, it } from "vitest";
import { generateRoom, shapeHash } from "../src/generator.ts";
import { emptyBlocks } from "../src/grid.ts";
import { laserBeam } from "../src/laser.ts";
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

  it("크기는 가로 8~10, 세로 10~12이고 rows의 모양이 맞다", () => {
    const widths = new Set<number>();
    const heights = new Set<number>();
    for (const { room } of rooms) {
      expect(room.width).toBeGreaterThanOrEqual(8);
      expect(room.width).toBeLessThanOrEqual(10);
      expect(room.height).toBeGreaterThanOrEqual(10);
      expect(room.height).toBeLessThanOrEqual(12);
      expect(room.rows).toHaveLength(room.height);
      for (const row of room.rows) expect(row).toMatch(new RegExp(`^[#.]{${room.width}}$`));
      widths.add(room.width);
      heights.add(room.height);
    }
    // 모든 크기가 한 번씩은 나온다.
    expect([...widths].sort((a, b) => a - b)).toEqual([8, 9, 10]);
    expect([...heights].sort((a, b) => a - b)).toEqual([10, 11, 12]);
  });

  it("출구는 맨 위 2줄 안의 빈칸이다", () => {
    for (const { room } of rooms) {
      const { x, y } = room.exit;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(room.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(2);
      expect(room.rows[y][x]).toBe(".");
    }
  });

  it("시작 칸은 빈칸이고 발밑이 벽이나 바닥이며 출구보다 6칸 이상 아래다", () => {
    for (const { room } of rooms) {
      const { x, y } = room.start;
      expect(room.rows[y][x]).toBe(".");
      const onFloor = y === room.height - 1;
      expect(onFloor || room.rows[y + 1][x] === "#").toBe(true);
      expect(y - room.exit.y).toBeGreaterThanOrEqual(6);
    }
  });

  it("조각 없이 탈출되는 방은 나오지 않는다", () => {
    for (const { seed, room } of rooms) {
      expect(createRun(room, seed).status).not.toBe("escaped");
    }
  });

  it("레이저 옵션을 주지 않으면 레이저가 없다", () => {
    for (const { room } of rooms) expect(room.lasers).toEqual([]);
  });
});

describe("레이저가 있는 방 만들기 (User Story 4)", () => {
  // 시드 1~1000을 레이저 옵션으로 만든 방.
  const made: { seed: number; room: Room }[] = [];
  for (let seed = 1; seed <= 1000; seed++) {
    const room = generateRoom(seed, { lasers: true });
    if (room) made.push({ seed, room });
  }
  const laserRooms = made.filter(({ room }) => room.lasers.length > 0);

  it("같은 시드는 같은 방을 만든다", () => {
    for (const seed of [0, 1, 2, 77, 20261207, 4294967295]) {
      expect(generateRoom(seed, { lasers: true })).toEqual(generateRoom(seed, { lasers: true }));
    }
  });

  it("방의 50%쯤에 레이저가 1~2개 있다", () => {
    const share = laserRooms.length / made.length;
    expect(share).toBeGreaterThan(0.42);
    expect(share).toBeLessThan(0.58);
    const twoLasers = laserRooms.filter(({ room }) => room.lasers.length === 2);
    expect(twoLasers.length).toBeGreaterThan(20);
    for (const { room } of laserRooms) {
      expect(room.lasers.length).toBeGreaterThanOrEqual(1);
      expect(room.lasers.length).toBeLessThanOrEqual(2);
    }
  });

  it("가로 광선과 세로 광선이 모두 나온다", () => {
    const dirs = new Set(laserRooms.flatMap(({ room }) => room.lasers.map((l) => l.dir)));
    expect([...dirs].sort()).toEqual(["left", "right", "up"]);
  });

  it("발사기는 방 안의 벽 칸이거나 방 바로 바깥에 있고, 바로 다음 칸은 빈칸이다", () => {
    for (const { seed, room } of laserRooms) {
      for (const { x, y, dir } of room.lasers) {
        const inside = x >= 0 && x < room.width && y >= 0 && y < room.height;
        if (inside) {
          expect(room.rows[y][x], `시드 ${seed}`).toBe("#");
        } else if (dir === "right") {
          expect(x).toBe(-1);
        } else if (dir === "left") {
          expect(x).toBe(room.width);
        } else {
          expect(y).toBe(room.height);
        }
        const nx = x + (dir === "right" ? 1 : dir === "left" ? -1 : 0);
        const ny = y + (dir === "up" ? -1 : 0);
        expect(room.rows[ny][nx], `시드 ${seed}`).toBe(".");
      }
    }
  });

  it("광선은 2칸 이상이고 시작 칸과 출구 칸을 지나지 않는다", () => {
    for (const { seed, room } of laserRooms) {
      for (const laser of room.lasers) {
        const beam = laserBeam(room, emptyBlocks(room), laser);
        expect(beam.length, `시드 ${seed}`).toBeGreaterThanOrEqual(2);
        expect(beam).not.toContainEqual(room.start);
        expect(beam).not.toContainEqual(room.exit);
      }
    }
  });

  it("가로 광선은 출구와 시작 칸 사이의 줄에, 세로 광선은 두 칸 사이의 열에 있다", () => {
    for (const { seed, room } of laserRooms) {
      for (const { x, y, dir } of room.lasers) {
        if (dir === "up") {
          expect(x, `시드 ${seed}`).toBeGreaterThan(Math.min(room.start.x, room.exit.x));
          expect(x, `시드 ${seed}`).toBeLessThan(Math.max(room.start.x, room.exit.x));
        } else {
          expect(y, `시드 ${seed}`).toBeGreaterThan(room.exit.y);
          expect(y, `시드 ${seed}`).toBeLessThan(room.start.y);
        }
      }
    }
  });

  it("조각 없이 탈출되는 방은 나오지 않는다", () => {
    // 처음부터 실패인 방(출구가 벽에 둘러싸인 방 등)은 나올 수 있다. 그런 방은 풀이가 없어 풀에 들어가지 않는다.
    for (const { seed, room } of made) {
      expect(createRun(room, seed).status).not.toBe("escaped");
    }
  });

  it("레이저를 두지 않은 방은 옵션 없이 만든 방과 같다", () => {
    let compared = 0;
    for (const { seed, room } of made) {
      if (room.lasers.length > 0) continue;
      expect(room).toEqual(generateRoom(seed));
      compared++;
    }
    expect(compared).toBeGreaterThan(400);
  });

  it("레이저를 둔 방은 레이저만 빼면 옵션 없이 만든 방과 같거나, 옵션 없이는 조각 없이 탈출되어 버려진 방이다", () => {
    for (const { seed, room } of laserRooms) {
      const plain = generateRoom(seed);
      if (plain) expect({ ...room, lasers: [] }).toEqual(plain);
    }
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
