// 펜토미노 18종. 회전만 되고 뒤집기는 없으므로 거울상이 다른 모양은 별개의 조각이다.
// 코드에 고정된 데이터이며 화면과 서버가 같은 정의를 쓴다.

import type { PieceType, Rot } from "./types.ts";

/** 조각의 한 칸. [dx, dy]. 가장 왼쪽 칸이 dx = 0, 가장 위 칸이 dy = 0이다. */
export type PieceCell = readonly [number, number];

/** 한 조각을 한 방향으로 돌린 모양. */
export type Orientation = {
  cells: readonly PieceCell[];
  width: number;
  height: number;
};

// 기본 12종의 회전 0 모양. 'X'가 칸이다.
const BASE_SHAPES: Record<string, string[]> = {
  F: [".XX", "XX.", ".X."],
  I: ["X", "X", "X", "X", "X"],
  L: ["X.", "X.", "X.", "XX"],
  N: [".X", ".X", "XX", "X."],
  P: ["XX", "XX", "X."],
  T: ["XXX", ".X.", ".X."],
  U: ["X.X", "XXX"],
  V: ["X..", "X..", "XXX"],
  W: ["X..", "XX.", ".XX"],
  X: [".X.", "XXX", ".X."],
  Y: [".X", "XX", ".X", ".X"],
  Z: ["XX.", ".X.", ".XX"],
};

// 좌우로 뒤집으면 회전으로는 만들 수 없는 다른 모양이 되는 6종.
const HAS_MIRROR = ["F", "L", "N", "P", "Y", "Z"];

function cellsFromShape(shape: string[]): PieceCell[] {
  const cells: PieceCell[] = [];
  shape.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      if (row[dx] === "X") cells.push([dx, dy]);
    }
  });
  return cells;
}

function sizeOf(cells: readonly PieceCell[]): { width: number; height: number } {
  return {
    width: Math.max(...cells.map(([dx]) => dx)) + 1,
    height: Math.max(...cells.map(([, dy]) => dy)) + 1,
  };
}

function mirror(cells: readonly PieceCell[]): PieceCell[] {
  const { width } = sizeOf(cells);
  return cells.map(([dx, dy]) => [width - 1 - dx, dy] as const);
}

// 시계 방향 90도 회전. 화면 좌표(y가 아래로 커짐)에서 (x, y) → (높이 − 1 − y, x).
// 이렇게 돌린 결과는 다시 가장 왼쪽이 0, 가장 위가 0이다.
function rotateCw(cells: readonly PieceCell[]): PieceCell[] {
  const { height } = sizeOf(cells);
  return cells.map(([dx, dy]) => [height - 1 - dy, dx] as const);
}

function shapeKey(cells: readonly PieceCell[]): string {
  return cells
    .map(([dx, dy]) => `${dx},${dy}`)
    .sort()
    .join(";");
}

const names: string[] = [];
const orientations: Orientation[][] = [];
const distinct: Rot[][] = [];

function addPiece(name: string, rot0: PieceCell[]): void {
  const rots: Orientation[] = [];
  let cells = rot0;
  for (let r = 0; r < 4; r++) {
    rots.push({ cells, ...sizeOf(cells) });
    cells = rotateCw(cells);
  }
  const seen = new Set<string>();
  const unique: Rot[] = [];
  rots.forEach((o, r) => {
    const k = shapeKey(o.cells);
    if (!seen.has(k)) {
      seen.add(k);
      unique.push(r as Rot);
    }
  });
  names.push(name);
  orientations.push(rots);
  distinct.push(unique);
}

for (const [name, shape] of Object.entries(BASE_SHAPES)) {
  const cells = cellsFromShape(shape);
  addPiece(name, cells);
  if (HAS_MIRROR.includes(name)) addPiece(`${name}'`, mirror(cells));
}

/** 조각 종류의 수(18). */
export const PIECE_COUNT = names.length;

/** 종류 번호 순서의 이름: F, F', I, L, L', N, N', P, P', T, U, V, W, X, Y, Y', Z, Z'. */
export const PIECE_NAMES: readonly string[] = names;

/** 조각 종류와 회전에 해당하는 칸 목록, 너비, 높이. */
export function orientation(type: PieceType, rot: Rot): Orientation {
  return orientations[type][rot];
}

/** 모양이 서로 다른 회전만 담은 목록. 예: X는 [0], I는 [0, 1]. */
export function distinctRotations(type: PieceType): readonly Rot[] {
  return distinct[type];
}
