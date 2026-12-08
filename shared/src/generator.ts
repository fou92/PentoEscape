// 시드에서 방을 만든다. 개발 PC의 방 생성 스크립트만 쓴다(화면과 서버는 import하지 않는다).
//
// 여기서 만든 방이 탈출 가능한지는 이 파일이 보장하지 않는다. solver.ts의 풀이로 따로 확인한다.

import { moveCharacter } from "./character.ts";
import { emptyBlocks } from "./grid.ts";
import { beamMask, laserBeam } from "./laser.ts";
import { createRng } from "./rng.ts";
import type { Cell, Laser, Room } from "./types.ts";

export type GenerateOptions = {
  /** true면 방의 일부(LASER_RATE)에 레이저 1~2개를 둔다. 기본은 레이저 없음. */
  lasers?: boolean;
};

/** 출구나 시작 칸을 고를 때 무작위로 찔러 보는 횟수. */
const PICK_TRIES = 30;
/** 레이저 옵션을 줬을 때 레이저를 두는 방의 비율. */
const LASER_RATE = 0.5;
/** 레이저 방 가운데 직교 방향의 두 번째 레이저를 추가로 두는 비율. */
const SECOND_LASER_RATE = 0.25;
/** 광선의 최소 길이(칸). 이보다 짧은 자리에는 레이저를 두지 않는다. */
const MIN_BEAM_LENGTH = 2;

/**
 * 레이저를 둘 수 있는 자리를 모두 구한다. 캐릭터가 출구로 가려면 건너야 하는 줄이나 열만 고른다.
 * - 가로: 출구보다 아래이고 시작 칸보다 위인 줄. 왼쪽 끝이나 오른쪽 끝에서 쏜다.
 * - 세로: 시작 칸의 열과 출구의 열 사이의 열. 바닥에서 위로 쏜다.
 * 발사기는 그 줄(열)의 끝이 벽이면 벽이 끝나는 칸에, 빈칸이면 방 바로 바깥에 둔다.
 */
function laserCandidates(room: Room): { horizontal: Laser[]; vertical: Laser[] } {
  const { width, height, exit, start } = room;
  const isWallAt = (x: number, y: number): boolean => room.rows[y][x] === "#";
  const blocks = emptyBlocks(room);
  const longEnough = (laser: Laser): boolean => laserBeam(room, blocks, laser).length >= MIN_BEAM_LENGTH;

  const horizontal: Laser[] = [];
  for (let y = exit.y + 1; y < start.y; y++) {
    // 왼쪽 끝에서 이어지는 벽의 칸 수. 0이면 발사기는 방 바깥(x = -1)이다.
    let left = 0;
    while (left < width && isWallAt(left, y)) left++;
    const fromLeft: Laser = { x: left - 1, y, dir: "right" };
    if (longEnough(fromLeft)) horizontal.push(fromLeft);

    let right = 0;
    while (right < width && isWallAt(width - 1 - right, y)) right++;
    const fromRight: Laser = { x: width - right, y, dir: "left" };
    if (longEnough(fromRight)) horizontal.push(fromRight);
  }

  const vertical: Laser[] = [];
  for (let x = Math.min(start.x, exit.x) + 1; x < Math.max(start.x, exit.x); x++) {
    // 바닥에서 이어지는 벽의 칸 수. 0이면 발사기는 방 바로 아래(y = height)다.
    let floor = 0;
    while (floor < height && isWallAt(x, height - 1 - floor)) floor++;
    const fromFloor: Laser = { x, y: height - floor, dir: "up" };
    if (longEnough(fromFloor)) vertical.push(fromFloor);
  }

  return { horizontal, vertical };
}

/**
 * 시드에서 방을 만든다. 같은 시드는 언제나 같은 방을 만든다.
 * 출구와 시작 칸의 조건을 못 맞추거나, 조각 없이도 탈출되는 방이면 null이다.
 */
export function generateRoom(seed: number, options: GenerateOptions = {}): Room | null {
  const rng = createRng(seed);
  const range = (lo: number, hi: number): number => lo + rng.int(hi - lo + 1);
  const chance = (p: number): boolean => rng.next() / 4294967296 < p;

  const width = range(8, 10);
  const height = range(10, 12);
  const wall: boolean[] = new Array<boolean>(width * height).fill(false);
  const setWall = (x: number, y: number): void => {
    if (x >= 0 && x < width && y >= 0 && y < height) wall[y * width + x] = true;
  };
  const isOpen = (x: number, y: number): boolean => !wall[y * width + x];

  // 바닥의 높낮이: 열마다 바닥에서 0~2칸을 벽으로 채운다. 옆 열과는 한 칸씩만 달라진다.
  let floor = rng.int(2);
  for (let x = 0; x < width; x++) {
    if (chance(0.4)) floor = Math.max(0, Math.min(2, floor + (chance(0.5) ? -1 : 1)));
    for (let k = 0; k < floor; k++) setWall(x, height - 1 - k);
  }

  // 옆벽에서 튀어나온 턱 (1~2개)
  const ledges = range(1, 2);
  for (let i = 0; i < ledges; i++) {
    const fromLeft = chance(0.5);
    const y = range(2, height - 4);
    const length = range(1, Math.max(1, Math.floor(width / 3)));
    for (let k = 0; k < length; k++) setWall(fromLeft ? k : width - 1 - k, y);
  }

  // 방 안에 떠 있는 벽 (1~2개)
  const floats = range(1, 2);
  for (let i = 0; i < floats; i++) {
    const x = range(1, width - 2);
    const y = range(2, height - 3);
    const length = range(1, 2);
    for (let k = 0; k < length; k++) setWall(x + k, y);
  }

  // 위쪽 모서리가 막힌 윤곽
  if (chance(0.5)) {
    const fromLeft = chance(0.5);
    const w = range(1, 2);
    const h = range(1, 3);
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < h; dy++) setWall(fromLeft ? dx : width - 1 - dx, dy);
    }
  }

  // 출구: 맨 위 2줄 안의 빈칸
  let exit: Cell | null = null;
  for (let t = 0; t < PICK_TRIES && !exit; t++) {
    const x = rng.int(width);
    const y = rng.int(2);
    if (isOpen(x, y)) exit = { x, y };
  }
  if (!exit) return null;

  // 시작 칸: 어느 열의 바닥 위. 출구보다 6칸 이상 아래여야 한다.
  let start: Cell | null = null;
  for (let t = 0; t < PICK_TRIES && !start; t++) {
    const x = rng.int(width);
    let y = height - 1;
    while (y >= 0 && !isOpen(x, y)) y--;
    if (y >= 0 && y - exit.y >= 6) start = { x, y };
  }
  if (!start) return null;

  const rows: string[] = [];
  for (let y = 0; y < height; y++) {
    let row = "";
    for (let x = 0; x < width; x++) row += isOpen(x, y) ? "." : "#";
    rows.push(row);
  }
  const room: Room = { width, height, rows, exit, start, lasers: [] };

  // 레이저. 난수는 벽, 출구, 시작 칸을 다 정한 뒤에 쓴다.
  // 그래서 레이저를 두지 않은 방은 옵션 없이 만든 방과 같다.
  if (options.lasers && chance(LASER_RATE)) {
    const { horizontal, vertical } = laserCandidates(room);
    // 가로와 세로를 반반으로 고르되, 한쪽에 둘 자리가 없으면 다른 쪽에서 고른다.
    const preferHorizontal = chance(0.5);
    const first = preferHorizontal ? horizontal : vertical;
    const second = preferHorizontal ? vertical : horizontal;
    const from = first.length > 0 ? first : second;
    if (from.length > 0) {
      room.lasers.push(from[rng.int(from.length)]);
      // 레이저 방의 일부에는 직교 방향의 두 번째 레이저를 둔다.
      if (chance(SECOND_LASER_RATE)) {
        const other = from === horizontal ? vertical : horizontal;
        if (other.length > 0) room.lasers.push(other[rng.int(other.length)]);
      }
    }
  }

  // 조각을 하나도 놓지 않고 탈출되는 방은 쓰지 않는다.
  const blocks = emptyBlocks(room);
  if (moveCharacter(room, blocks, beamMask(room, blocks), start).escaped) return null;

  return room;
}

/**
 * 방 모양을 나타내는 문자열. 크기, 벽, 출구, 시작 칸, 레이저가 모두 같으면 같은 값이다.
 * 방 풀 안에 같은 모양의 방이 들어가지 않게 하는 데 쓴다.
 */
export function shapeHash(room: Room): string {
  const lasers = room.lasers
    .map((l) => `${l.x},${l.y},${l.dir}`)
    .sort()
    .join(";");
  return [
    `${room.width}x${room.height}`,
    room.rows.join("/"),
    `e${room.exit.x},${room.exit.y}`,
    `s${room.start.x},${room.start.y}`,
    `l${lasers}`,
  ].join("|");
}
