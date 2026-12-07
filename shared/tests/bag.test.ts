import { describe, expect, it } from "vitest";
import { pieceAt } from "../src/bag.ts";
import { PIECE_COUNT } from "../src/pieces.ts";

const SEEDS = [0, 1, 2, 17, 12345, 20261207, 4294967295];

function sequence(seed: number, from: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => pieceAt(seed, from + i));
}

describe("가방 룰", () => {
  it("어떤 시드에서도 18개마다 18종이 한 번씩 나온다", () => {
    for (const seed of SEEDS) {
      for (let bag = 0; bag < 5; bag++) {
        const pieces = sequence(seed, bag * 18, 18);
        expect([...pieces].sort((a, b) => a - b)).toEqual(
          Array.from({ length: PIECE_COUNT }, (_, i) => i),
        );
      }
    }
  });

  it("같은 시드와 같은 n은 항상 같은 조각이다(부르는 순서와 무관)", () => {
    const forward = sequence(777, 0, 40);
    const backward = Array.from({ length: 40 }, (_, i) => pieceAt(777, 39 - i)).reverse();
    expect(backward).toEqual(forward);
  });

  it("시드가 다르면 순서가 다르다", () => {
    const orders = new Set(SEEDS.map((seed) => sequence(seed, 0, 18).join(",")));
    expect(orders.size).toBe(SEEDS.length);
  });

  it("같은 시드에서도 가방마다 순서가 다르다", () => {
    expect(sequence(42, 0, 18)).not.toEqual(sequence(42, 18, 18));
  });

  it("조각 번호는 0 이상 17 이하의 정수다", () => {
    for (const piece of sequence(9, 0, 100)) {
      expect(Number.isInteger(piece)).toBe(true);
      expect(piece).toBeGreaterThanOrEqual(0);
      expect(piece).toBeLessThan(PIECE_COUNT);
    }
  });
});
