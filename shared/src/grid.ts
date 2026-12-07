// 방의 칸을 다루는 작은 함수들. 좌표는 types.ts의 설명과 같다.

import type { Room } from "./types.ts";

/** (x, y)가 방 안인가. */
export function isInside(room: Room, x: number, y: number): boolean {
  return x >= 0 && x < room.width && y >= 0 && y < room.height;
}

/** 칸별 배열(blocks, 광선 표시)에서 (x, y)의 자리. */
export function cellIndex(room: Room, x: number, y: number): number {
  return y * room.width + x;
}

/** (x, y)가 방 안의 벽 칸인가. */
export function isWall(room: Room, x: number, y: number): boolean {
  return isInside(room, x, y) && room.rows[y][x] === "#";
}

/** (x, y)가 방 안의 블록 칸인가. */
export function isBlock(room: Room, blocks: readonly number[], x: number, y: number): boolean {
  return isInside(room, x, y) && blocks[cellIndex(room, x, y)] >= 0;
}

/** (x, y)가 방 안이고 벽도 블록도 아닌가. */
export function isEmpty(room: Room, blocks: readonly number[], x: number, y: number): boolean {
  return isInside(room, x, y) && room.rows[y][x] !== "#" && blocks[cellIndex(room, x, y)] < 0;
}

/** 블록이 하나도 없는 칸별 배열. */
export function emptyBlocks(room: Room): number[] {
  return new Array<number>(room.width * room.height).fill(-1);
}
