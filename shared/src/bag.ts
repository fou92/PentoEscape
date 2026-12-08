// 가방 룰: 18종을 한 번씩 담은 가방을 섞어 차례로 꺼내고, 비면 새 가방을 섞는다.

import { PIECE_COUNT } from "./pieces.ts";
import { createRng } from "./rng.ts";
import type { PieceType } from "./types.ts";

// 판의 시드와 가방 번호를 섞어 그 가방만의 난수 시드를 만든다.
// 방을 만드는 난수(createRng(seed))와 다른 흐름이 되도록 값을 한 번 뒤섞는다.
function bagSeed(seed: number, bag: number): number {
  let h = (seed ^ Math.imul(bag + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * 그 시드의 판에서 n번째(0부터)로 나오는 조각 종류.
 * n을 18로 나눈 몫이 가방 번호, 나머지가 가방 안의 순서다.
 * 앞의 조각을 꺼냈는지와 무관하게 n만으로 정해지므로 어느 시점의 조각이든 바로 알 수 있다.
 */
export function pieceAt(seed: number, n: number): PieceType {
  const bag = Math.floor(n / PIECE_COUNT);
  const position = n % PIECE_COUNT;
  const types = Array.from({ length: PIECE_COUNT }, (_, i) => i);
  return createRng(bagSeed(seed, bag)).shuffle(types)[position];
}

/** 현재 drawn 이후 가방에서 순서대로 나올 다음 조각 count개. 화면의 다음 조각 미리보기에 쓴다. */
export function upcomingPieces(seed: number, drawn: number, count: number): PieceType[] {
  const next: PieceType[] = [];
  for (let i = 0; i < count; i++) next.push(pieceAt(seed, drawn + i));
  return next;
}
