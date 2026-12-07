import { describe, expect, it } from "vitest";
import { createRng } from "../src/rng.ts";

function take(seed: number, count: number): number[] {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng.next());
}

describe("시드 난수", () => {
  it("같은 시드는 같은 수열을 낸다", () => {
    expect(take(12345, 50)).toEqual(take(12345, 50));
  });

  it("다른 시드는 다른 수열을 낸다", () => {
    expect(take(1, 10)).not.toEqual(take(2, 10));
  });

  it("정해 둔 시드의 처음 값이 고정값과 같다", () => {
    // 브라우저와 서버의 엔진이 달라도 같은 값이 나와야 한다. 이 값이 바뀌면 판이 달라진다.
    expect(take(0, 4)).toEqual([1144304738, 1416247, 958946056, 627933444]);
    expect(take(1, 4)).toEqual([2693262067, 11749833, 2265367787, 4213581821]);
    expect(take(20261207, 4)).toEqual([595711210, 3596335481, 3650387067, 2860819474]);
    expect(take(4294967295, 4)).toEqual([3850105811, 813802916, 3073704848, 4054706436]);
  });

  it("next는 32비트 부호 없는 정수를 낸다", () => {
    for (const value of take(7, 1000)) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(4294967295);
    }
  });

  it("int(n)은 0 이상 n 미만의 정수를 내고 모든 값이 나온다", () => {
    const rng = createRng(99);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const value = rng.int(6);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(6);
      seen.add(value);
    }
    expect(seen.size).toBe(6);
  });

  it("섞기 결과는 원래 원소를 한 번씩 담고 원래 배열을 고치지 않는다", () => {
    const original = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const copy = [...original];
    const shuffled = createRng(5).shuffle(original);
    expect(original).toEqual(copy);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(copy);
  });

  it("같은 시드의 섞기는 같은 순서를 낸다", () => {
    const items = ["a", "b", "c", "d", "e", "f"];
    expect(createRng(3).shuffle(items)).toEqual(createRng(3).shuffle(items));
  });
});
