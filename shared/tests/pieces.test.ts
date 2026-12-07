import { describe, expect, it } from "vitest";
import { PIECE_COUNT, PIECE_NAMES, distinctRotations, orientation } from "../src/pieces.ts";
import type { Rot } from "../src/types.ts";

const ROTS: Rot[] = [0, 1, 2, 3];

// 칸 목록을 순서와 무관하게 비교할 수 있는 문자열로 바꾼다.
function key(cells: readonly (readonly [number, number])[]): string {
  return cells
    .map(([dx, dy]) => `${dx},${dy}`)
    .sort()
    .join(";");
}

describe("조각 18종", () => {
  it("조각은 18종이고 이름이 서로 다르다", () => {
    expect(PIECE_COUNT).toBe(18);
    expect(PIECE_NAMES).toHaveLength(18);
    expect(new Set(PIECE_NAMES).size).toBe(18);
  });

  it("각 조각은 서로 다른 5칸이고 변끼리 이어져 있다", () => {
    for (let type = 0; type < PIECE_COUNT; type++) {
      for (const rot of ROTS) {
        const { cells } = orientation(type, rot);
        expect(cells).toHaveLength(5);
        expect(new Set(cells.map(([dx, dy]) => `${dx},${dy}`)).size).toBe(5);

        // 첫 칸에서 변으로 이웃한 칸을 따라가면 5칸 모두에 닿아야 한다.
        const remaining = new Set(cells.map(([dx, dy]) => `${dx},${dy}`));
        const stack = [cells[0]];
        remaining.delete(`${cells[0][0]},${cells[0][1]}`);
        while (stack.length > 0) {
          const [x, y] = stack.pop()!;
          for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
            if (remaining.delete(`${nx},${ny}`)) stack.push([nx, ny]);
          }
        }
        expect(remaining.size).toBe(0);
      }
    }
  });

  it("18종은 회전해도 서로 겹치지 않는다", () => {
    const owner = new Map<string, number>();
    for (let type = 0; type < PIECE_COUNT; type++) {
      for (const rot of ROTS) {
        const k = key(orientation(type, rot).cells);
        const other = owner.get(k);
        expect(other === undefined || other === type).toBe(true);
        owner.set(k, type);
      }
    }
  });

  it("4번 회전하면 처음 모양이다", () => {
    // rot은 0~3뿐이므로, 한 번 돌리는 규칙 (x, y) → (높이 − 1 − y, x)를 네 번 적용해 확인한다.
    for (let type = 0; type < PIECE_COUNT; type++) {
      let cells: (readonly [number, number])[] = [...orientation(type, 0).cells];
      for (const rot of ROTS) {
        expect(key(cells)).toBe(key(orientation(type, rot).cells));
        const height = Math.max(...cells.map(([, dy]) => dy)) + 1;
        cells = cells.map(([dx, dy]) => [height - 1 - dy, dx] as const);
      }
      expect(key(cells)).toBe(key(orientation(type, 0).cells));
    }
  });

  it("시계 방향 회전이다: 세로로 선 L의 발이 왼쪽 아래로 간다", () => {
    // L (rot 0)      시계 방향으로 한 번
    // X.             XXXX
    // X.             X...
    // X.
    // XX
    const l = PIECE_NAMES.indexOf("L");
    expect(key(orientation(l, 0).cells)).toBe(key([[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]]));
    expect(key(orientation(l, 1).cells)).toBe(key([[0, 0], [1, 0], [2, 0], [3, 0], [0, 1]]));
  });

  it("모든 회전의 칸 목록은 가장 왼쪽 dx와 가장 위 dy가 0이고 너비·높이가 맞다", () => {
    for (let type = 0; type < PIECE_COUNT; type++) {
      for (const rot of ROTS) {
        const { cells, width, height } = orientation(type, rot);
        expect(Math.min(...cells.map(([dx]) => dx))).toBe(0);
        expect(Math.min(...cells.map(([, dy]) => dy))).toBe(0);
        expect(Math.max(...cells.map(([dx]) => dx)) + 1).toBe(width);
        expect(Math.max(...cells.map(([, dy]) => dy)) + 1).toBe(height);
      }
    }
  });

  it("거울상 조각은 원래 조각을 좌우로 뒤집은 모양이다", () => {
    for (const name of ["F", "L", "N", "P", "Y", "Z"]) {
      const base = orientation(PIECE_NAMES.indexOf(name), 0);
      const mirrored = orientation(PIECE_NAMES.indexOf(`${name}'`), 0);
      const flipped = base.cells.map(([dx, dy]) => [base.width - 1 - dx, dy] as const);
      expect(key(mirrored.cells)).toBe(key(flipped));
    }
  });

  it("distinctRotations는 모양이 서로 다른 회전만 한 번씩 담는다", () => {
    const count = (name: string) => distinctRotations(PIECE_NAMES.indexOf(name)).length;
    expect(count("X")).toBe(1);
    expect(count("I")).toBe(2);
    expect(count("Z")).toBe(2);
    expect(count("T")).toBe(4);
    expect(count("L")).toBe(4);
    for (let type = 0; type < PIECE_COUNT; type++) {
      const rots = distinctRotations(type);
      const keys = rots.map((rot) => key(orientation(type, rot).cells));
      expect(new Set(keys).size).toBe(rots.length);
      // 빠진 회전은 담긴 회전 중 하나와 모양이 같다.
      for (const rot of ROTS) expect(keys).toContain(key(orientation(type, rot).cells));
    }
  });
});
