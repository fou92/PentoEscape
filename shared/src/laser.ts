// 레이저의 광선. 광선이 지나는 칸은 캐릭터가 들어갈 수 없다(character.ts).
//
// 광선은 방의 벽과 놓인 블록만으로 정해진다. 블록은 사라지지 않으므로 광선은 짧아지기만 한다.

import { cellIndex, isEmpty } from "./grid.ts";
import type { Cell, Laser, LaserDir, Room, RunState } from "./types.ts";

const STEP: Record<LaserDir, readonly [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

/**
 * 레이저 하나의 광선이 지나는 칸들. 발사기에서 가까운 순서다.
 * 발사기 바로 다음 칸부터 시작해 벽, 블록, 방의 끝 앞까지 이어진다.
 * 바로 다음 칸이 막혀 있으면 빈 배열이다.
 */
export function laserBeam(room: Room, blocks: readonly number[], laser: Laser): Cell[] {
  // 형이 맞지 않는 값(밖에서 온 방)이 들어와도 멈추지 않도록 모르는 방향은 광선이 없는 것으로 본다.
  const step = STEP[laser.dir] as readonly [number, number] | undefined;
  if (!step) return [];
  const [dx, dy] = step;
  const cells: Cell[] = [];
  let x = laser.x + dx;
  let y = laser.y + dy;
  while (isEmpty(room, blocks, x, y)) {
    cells.push({ x, y });
    x += dx;
    y += dy;
  }
  return cells;
}

/**
 * 칸마다 광선이 지나는지를 담은 배열. 길이 width × height, 자리는 cellIndex와 같다.
 * 캐릭터 이동(moveCharacter)에 넘긴다.
 */
export function beamMask(room: Room, blocks: readonly number[]): boolean[] {
  const mask = new Array<boolean>(room.width * room.height).fill(false);
  for (const laser of room.lasers) {
    for (const cell of laserBeam(room, blocks, laser)) mask[cellIndex(room, cell.x, cell.y)] = true;
  }
  return mask;
}

/** 지금 광선이 지나는 칸들. 여러 광선이 겹치는 칸은 한 번만 담는다. */
export function beamCells(room: Room, state: Pick<RunState, "blocks">): Cell[] {
  const mask = beamMask(room, state.blocks);
  const cells: Cell[] = [];
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      if (mask[cellIndex(room, x, y)]) cells.push({ x, y });
    }
  }
  return cells;
}
