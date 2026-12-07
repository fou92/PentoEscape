// 조각 떨어뜨리기.

import { isEmpty } from "./grid.ts";
import { orientation } from "./pieces.ts";
import type { Cell, PieceType, Placement, Room, Rot, RunState } from "./types.ts";

export type DropResult =
  | { ok: true; cells: Cell[] }
  | { ok: false; reason: "out-of-range" | "above-top" };

/** 놓기의 값(손패 자리, 회전)이 쓸 수 있는 값인가. 열은 dropPiece가 확인한다. */
export function isValidSlotAndRot(placement: Placement): boolean {
  if (typeof placement !== "object" || placement === null) return false;
  const { slot, rot } = placement;
  return (slot === 0 || slot === 1 || slot === 2) && (rot === 0 || rot === 1 || rot === 2 || rot === 3);
}

/**
 * 조각을 x열에서 떨어뜨렸을 때 멈추는 칸들.
 * 조각은 방 위에서 수직으로 내려와 벽, 블록, 캐릭터, 방의 바닥 경계에 닿기 직전에 멈춘다.
 */
export function dropPiece(
  room: Room,
  blocks: readonly number[],
  character: Cell,
  type: PieceType,
  rot: Rot,
  x: number,
): DropResult {
  const shape = orientation(type, rot);
  if (!Number.isInteger(x) || x < 0 || x + shape.width > room.width) {
    return { ok: false, reason: "out-of-range" };
  }

  // 조각의 맨 윗줄이 top행에 있을 때 겹치는 것이 없는가.
  // 방 위(y < 0)는 열려 있으므로 항상 비어 있는 것으로 본다.
  const fits = (top: number): boolean =>
    shape.cells.every(([dx, dy]) => {
      const cx = x + dx;
      const cy = top + dy;
      if (cy < 0) return true;
      if (cx === character.x && cy === character.y) return false;
      return isEmpty(room, blocks, cx, cy);
    });

  // 조각 전체가 방 위에 있는 자리에서 시작해, 한 줄 아래가 비어 있는 동안 내린다.
  let top = -shape.height;
  while (fits(top + 1)) top++;

  // 멈춘 자리에서 조각의 일부라도 방 위에 있으면 놓을 수 없다.
  if (top < 0) return { ok: false, reason: "above-top" };

  return { ok: true, cells: shape.cells.map(([dx, dy]) => ({ x: x + dx, y: top + dy })) };
}

/** 미리보기용: 그 놓기로 조각이 멈출 칸들과 출구를 덮는지 여부. 놓을 수 없으면 null. */
export function landing(
  room: Room,
  state: RunState,
  placement: Placement,
): { cells: Cell[]; coversExit: boolean } | null {
  if (state.status !== "playing" || !isValidSlotAndRot(placement)) return null;
  const type = state.hand[placement.slot];
  const drop = dropPiece(room, state.blocks, state.character, type, placement.rot, placement.x);
  if (!drop.ok) return null;
  const coversExit = drop.cells.some((c) => c.x === room.exit.x && c.y === room.exit.y);
  return { cells: drop.cells, coversExit };
}

/** 조각이 방의 좌우 끝을 넘지 않도록 열을 고친 값. */
export function clampX(room: Room, type: PieceType, rot: Rot, x: number): number {
  const maxX = room.width - orientation(type, rot).width;
  return Math.min(Math.max(x, 0), maxX);
}
