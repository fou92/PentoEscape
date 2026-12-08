// 판의 진행: 시작, 놓기 한 번, 놓기 기록 재생.
// 화면과 서버가 이 파일의 함수만으로 판을 진행한다.

import { pieceAt } from "./bag.ts";
import { exitConnected, moveCharacter } from "./character.ts";
import { cellIndex, emptyBlocks } from "./grid.ts";
import { beamMask } from "./laser.ts";
import { distinctRotations, orientation } from "./pieces.ts";
import { dropPiece, isValidSlotAndRot } from "./placement.ts";
import type { Cell, FailReason, Placement, Room, RunState } from "./types.ts";

/**
 * 규칙 버전. 같은 방, 시드, 놓기 기록의 탈출 여부나 조각 수가 달라질 수 있는 변경을 하면 올린다.
 * 서버는 이 버전으로 확인한 방만 발급하고, 화면은 버전이 다른 판을 시작하지 않는다.
 * 탈출 판정을 바꾸지 않는 변경(탈출할 수 없게 된 판을 더 일찍 실패로 끝내는 길 막힘 판정)은 올리지 않는다.
 *
 * 1: 처음 규칙.
 * 2: 레이저(User Story 4). 레이저가 없는 방의 결과는 1과 같지만, 레이저를 모르는 화면이 레이저 방을
 *    받으면 광선을 지나가 버리므로 버전을 올려 그런 화면이 판을 시작하지 못하게 한다.
 */
export const RULES_VERSION = 2;

export type ApplyResult =
  | { ok: true; state: RunState; path: Cell[] }
  | { ok: false; reason: "out-of-range" | "above-top" | "run-ended" };

export type ReplayResult =
  | { status: "escaped"; pieceCount: number }
  | { status: "not-escaped"; at: number; reason: string };

/** 손패의 조각 중 어느 하나라도 놓을 수 있는 자리가 있는가. */
export function hasAnyMove(room: Room, state: RunState): boolean {
  for (const type of new Set(state.hand)) {
    for (const rot of distinctRotations(type)) {
      const maxX = room.width - orientation(type, rot).width;
      for (let x = 0; x <= maxX; x++) {
        if (dropPiece(room, state.blocks, state.character, type, rot, x).ok) return true;
      }
    }
  }
  return false;
}

// 캐릭터를 한 번 움직이고 탈출·실패를 판정한다. 판을 시작할 때와 조각이 고정된 뒤에 부른다.
function settle(room: Room, state: RunState): { state: RunState; path: Cell[] } {
  // 광선은 조각이 고정될 때마다 지금의 블록으로 다시 구한다. 블록에 막힌 뒤쪽 광선은 없다.
  const move = moveCharacter(room, state.blocks, beamMask(room, state.blocks), state.character);
  const moved: RunState = { ...state, character: move.position };
  if (move.escaped) {
    return { state: { ...moved, status: "escaped" }, path: move.path };
  }
  // 출구로 가는 길이 완전히 막혔으면 더 해도 탈출할 수 없다.
  if (!exitConnected(room, moved.blocks, moved.character)) {
    return { state: { ...moved, status: "failed", failReason: "path-blocked" }, path: move.path };
  }
  if (!hasAnyMove(room, moved)) {
    return { state: { ...moved, status: "failed", failReason: "no-moves" }, path: move.path };
  }
  return { state: moved, path: move.path };
}

/** 판의 처음 상태. 손패 3개를 채우고 캐릭터를 처음 한 번 움직인 상태다. */
export function createRun(room: Room, seed: number): RunState {
  const initial: RunState = {
    blocks: emptyBlocks(room),
    character: { ...room.start },
    hand: [pieceAt(seed, 0), pieceAt(seed, 1), pieceAt(seed, 2)],
    drawn: 3,
    placed: 0,
    status: "playing",
  };
  return settle(room, initial).state;
}

/**
 * 놓기 한 번을 적용한 다음 상태. 인자로 받은 state는 고치지 않는다.
 * 놓을 수 없으면 ok: false와 이유를 돌려주며, 이때 판은 그대로다.
 */
export function applyPlacement(
  room: Room,
  seed: number,
  state: RunState,
  placement: Placement,
): ApplyResult {
  if (state.status !== "playing") return { ok: false, reason: "run-ended" };
  if (!isValidSlotAndRot(placement)) return { ok: false, reason: "out-of-range" };

  const type = state.hand[placement.slot];
  const drop = dropPiece(room, state.blocks, state.character, type, placement.rot, placement.x);
  if (!drop.ok) return { ok: false, reason: drop.reason };

  // 조각을 블록으로 고정한다.
  const blocks = [...state.blocks];
  for (const cell of drop.cells) blocks[cellIndex(room, cell.x, cell.y)] = type;

  // 놓은 자리의 손패만 가방의 다음 조각으로 채운다.
  const hand: RunState["hand"] = [...state.hand];
  hand[placement.slot] = pieceAt(seed, state.drawn);

  const placed: RunState = {
    blocks,
    character: { ...state.character },
    hand,
    drawn: state.drawn + 1,
    placed: state.placed + 1,
    status: "playing",
  };

  // 출구 칸이 블록으로 덮이면 그 판은 실패다.
  if (blocks[cellIndex(room, room.exit.x, room.exit.y)] >= 0) {
    return { ok: true, state: { ...placed, status: "failed", failReason: "exit-covered" }, path: [] };
  }

  return { ok: true, ...settle(room, placed) };
}

/**
 * 미리보기용: 그 놓기를 하면 판이 실패로 끝나는가. 끝나면 그 이유, 아니면 null.
 * 놓을 수 없는 놓기도 null이다(판이 그대로이므로).
 */
export function failureAfter(room: Room, seed: number, state: RunState, placement: Placement): FailReason | null {
  const result = applyPlacement(room, seed, state, placement);
  if (!result.ok || result.state.status !== "failed") return null;
  return result.state.failReason ?? null;
}

/**
 * 놓기 기록을 처음부터 적용한 결과.
 * 기록의 마지막 놓기에서 탈출한 경우에만 "escaped"다.
 * 서버의 결과 확인과 방 풀의 풀이 확인이 모두 이 함수를 쓴다.
 */
export function replay(room: Room, seed: number, placements: readonly Placement[]): ReplayResult {
  if (!Array.isArray(placements)) return { status: "not-escaped", at: 0, reason: "invalid-log" };

  let state = createRun(room, seed);
  for (let i = 0; i < placements.length; i++) {
    const result = applyPlacement(room, seed, state, placements[i]);
    if (!result.ok) return { status: "not-escaped", at: i, reason: result.reason };
    state = result.state;
    if (state.status === "failed") {
      const reason: FailReason = state.failReason ?? "no-moves";
      return { status: "not-escaped", at: i, reason };
    }
    if (state.status === "escaped" && i === placements.length - 1) {
      return { status: "escaped", pieceCount: state.placed };
    }
    // 탈출했는데 놓기가 더 남아 있으면 다음 차례에 "run-ended"로 거부된다.
  }
  return { status: "not-escaped", at: placements.length, reason: "not-finished" };
}
