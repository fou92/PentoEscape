// 시드에서 방을 만든다. 개발 PC의 방 생성 스크립트만 쓴다(화면과 서버는 import하지 않는다).
//
// 여기서 만든 방이 탈출 가능한지는 이 파일이 보장하지 않는다. solver.ts의 풀이로 따로 확인한다.

import { moveCharacter } from "./character.ts";
import { emptyBlocks } from "./grid.ts";
import { createRng } from "./rng.ts";
import type { Cell, Room } from "./types.ts";

export type GenerateOptions = {
  /** 레이저를 넣을지. User Story 4에서 쓴다. 지금은 값과 상관없이 레이저가 없다. */
  lasers?: boolean;
};

/** 출구나 시작 칸을 고를 때 무작위로 찔러 보는 횟수. */
const PICK_TRIES = 30;

/**
 * 시드에서 방을 만든다. 같은 시드는 언제나 같은 방을 만든다.
 * 출구와 시작 칸의 조건을 못 맞추거나, 조각 없이도 탈출되는 방이면 null이다.
 */
export function generateRoom(seed: number, _options: GenerateOptions = {}): Room | null {
  const rng = createRng(seed);
  const range = (lo: number, hi: number): number => lo + rng.int(hi - lo + 1);
  const chance = (p: number): boolean => rng.next() / 4294967296 < p;

  const width = range(6, 10);
  const height = range(8, 12);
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

  // 옆벽에서 튀어나온 턱
  const ledges = rng.int(3);
  for (let i = 0; i < ledges; i++) {
    const fromLeft = chance(0.5);
    const y = range(2, height - 4);
    const length = range(1, Math.max(1, Math.floor(width / 3)));
    for (let k = 0; k < length; k++) setWall(fromLeft ? k : width - 1 - k, y);
  }

  // 방 안에 떠 있는 벽
  const floats = rng.int(3);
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

  // 출구: 위쪽 1/3 안의 빈칸
  let exit: Cell | null = null;
  for (let t = 0; t < PICK_TRIES && !exit; t++) {
    const x = rng.int(width);
    const y = rng.int(Math.max(1, Math.floor(height / 3)));
    if (isOpen(x, y)) exit = { x, y };
  }
  if (!exit) return null;

  // 시작 칸: 어느 열의 바닥 위. 출구보다 3칸 이상 아래여야 한다.
  let start: Cell | null = null;
  for (let t = 0; t < PICK_TRIES && !start; t++) {
    const x = rng.int(width);
    let y = height - 1;
    while (y >= 0 && !isOpen(x, y)) y--;
    if (y >= 0 && y - exit.y >= 3) start = { x, y };
  }
  if (!start) return null;

  const rows: string[] = [];
  for (let y = 0; y < height; y++) {
    let row = "";
    for (let x = 0; x < width; x++) row += isOpen(x, y) ? "." : "#";
    rows.push(row);
  }
  const room: Room = { width, height, rows, exit, start, lasers: [] };

  // 조각을 하나도 놓지 않고 탈출되는 방은 쓰지 않는다.
  const noBeam = new Array<boolean>(width * height).fill(false);
  if (moveCharacter(room, emptyBlocks(room), noBeam, start).escaped) return null;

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
