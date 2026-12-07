// 시드에서 나오는 난수. Math.random()을 쓰지 않는다.
//
// mulberry32: 32비트 정수 하나를 상태로 갖는 작은 난수 생성기다.
// Math.imul(32비트 정수 곱셈)과 비트 연산만 써서, 브라우저와 서버의 엔진이 달라도 같은 값이 나온다.

export type Rng = {
  /** 다음 난수. 0 이상 4294967295 이하의 정수. */
  next(): number;
  /** 0 이상 n 미만의 정수. */
  int(n: number): number;
  /** 배열을 섞은 새 배열. 원래 배열은 고치지 않는다(피셔-예이츠). */
  shuffle<T>(items: readonly T[]): T[];
};

export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };

  // 2^32으로 나누어 0 이상 1 미만으로 만든 뒤 n을 곱한다.
  // 2^32으로 나누는 것은 오차 없는 연산이라 엔진에 따라 달라지지 않는다.
  const int = (n: number): number => Math.floor((next() / 4294967296) * n);

  const shuffle = <T>(items: readonly T[]): T[] => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = int(i + 1);
      const tmp = result[i];
      result[i] = result[j];
      result[j] = tmp;
    }
    return result;
  };

  return { next, int, shuffle };
}
