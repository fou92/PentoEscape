import { describe, expect, it } from "vitest";
import { FIXTURE_ROOM, FIXTURE_SEED } from "../../client/src/game/fixtureRoom.ts";
import { generateRoom } from "../src/generator.ts";
import { replay } from "../src/run.ts";
import { solve } from "../src/solver.ts";
import { roomFromArt } from "./helpers/room.ts";

describe("자동 풀이", () => {
  it("시드 200개에서 찾은 풀이를 재생하면 모두 탈출이다 (FR-004)", { timeout: 120_000 }, () => {
    let solved = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const room = generateRoom(seed);
      if (!room) continue;
      const solution = solve(room, seed);
      if (!solution) continue;
      solved++;
      expect(solution.length).toBeGreaterThanOrEqual(1);
      expect(solution.length).toBeLessThanOrEqual(16);
      expect(replay(room, seed, solution)).toEqual({ status: "escaped", pieceCount: solution.length });
    }
    // 풀이를 찾는 비율이 크게 떨어지면 방 풀을 만드는 시간이 길어진다. 실험값은 절반쯤이다.
    expect(solved).toBeGreaterThan(60);
  });

  it("출구가 벽으로 완전히 둘러싸인 방에서는 null이다", () => {
    const { room } = roomFromArt([
      "..###..",
      "..#E#..",
      "..###..",
      ".......",
      ".......",
      ".......",
      ".......",
      "S......",
    ]);
    expect(solve(room, 7)).toBeNull();
  });

  it("같은 방과 시드에는 같은 풀이를 낸다", () => {
    const first = solve(FIXTURE_ROOM, FIXTURE_SEED);
    expect(first).not.toBeNull();
    expect(solve(FIXTURE_ROOM, FIXTURE_SEED)).toEqual(first);
    expect(replay(FIXTURE_ROOM, FIXTURE_SEED, first!).status).toBe("escaped");
  });

  it("최대 깊이 안에 풀이가 없으면 null이다", () => {
    // 준비된 방은 조각 하나로는 탈출할 수 없다.
    expect(solve(FIXTURE_ROOM, FIXTURE_SEED, { maxDepth: 1 })).toBeNull();
  });

  it("인자로 받은 방을 고치지 않는다", () => {
    const before = structuredClone(FIXTURE_ROOM);
    solve(FIXTURE_ROOM, FIXTURE_SEED);
    expect(FIXTURE_ROOM).toEqual(before);
  });
});
