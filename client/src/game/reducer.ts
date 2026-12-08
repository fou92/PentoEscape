// 화면 상태와 입력 처리.
// 규칙 계산은 shared/src의 함수만 부른다. 여기서는 "지금 고른 조각을 어디에 어떤 방향으로 들고 있는가"와
// 놓기 기록만 관리한다.

import { orientation } from "../../../shared/src/pieces.ts";
import { clampX } from "../../../shared/src/placement.ts";
import { applyPlacement, createRun } from "../../../shared/src/run.ts";
import type { Cell, Placement, Room, Rot, RunState, Slot } from "../../../shared/src/types.ts";

export type GameState = {
  room: Room;
  seed: number;
  /** 이 판에서 지금까지 놓은 기록. 탈출하면 서버에 보낸다. */
  placements: Placement[];
  /** 규칙 모듈이 계산한 판의 상태. */
  run: RunState;
  /** 고른 손패 자리. */
  slot: Slot;
  /** 손패 자리마다의 회전. 조각마다 따로 기억한다. */
  rots: [Rot, Rot, Rot];
  /** 고른 조각의 가장 왼쪽 칸이 있는 열. */
  x: number;
  /** 마우스(또는 터치)가 마지막으로 가리킨 열. 아직 없으면 null. */
  pointerColumn: number | null;
  /** 조각의 위치를 마지막으로 정한 입력. */
  lastInput: "pointer" | "keys";
  /** 놓을 수 없는 자리에 드롭했을 때 세우는 알림. 다음 입력에서 지운다. */
  notice: "cannot-place" | null;
  /** 마지막 놓기에서 캐릭터가 지나간 칸들. 걷는 연출에만 쓴다. */
  path: Cell[];
};

export type GameAction =
  /** 마우스가 방의 어느 열 위에 있다. force는 같은 열이어도 그 열로 다시 맞춘다(터치). */
  | { type: "pointColumn"; column: number; force?: boolean }
  /** A·D: 한 칸 옮기기. */
  | { type: "nudge"; dir: -1 | 1 }
  /** W(+1, 시계 방향)·Q(-1, 반시계 방향): 회전. */
  | { type: "rotate"; dir: -1 | 1 }
  /** 1·2·3: 손패 선택. */
  | { type: "selectSlot"; slot: Slot }
  /** Space 또는 클릭: 드롭. */
  | { type: "drop" }
  /** 새 판 시작. */
  | { type: "start"; room: Room; seed: number };

/** 가리킨 열에 조각 너비의 가운데 칸이 오도록 한 조각의 왼쪽 열. */
export function xForColumn(room: Room, type: number, rot: Rot, column: number): number {
  const { width } = orientation(type, rot);
  return clampX(room, type, rot, column - Math.floor((width - 1) / 2));
}

/** 지금 드롭하면 기록될 놓기. */
export function currentPlacement(state: GameState): Placement {
  return { slot: state.slot, rot: state.rots[state.slot], x: state.x };
}

export function createGame(room: Room, seed: number): GameState {
  const run = createRun(room, seed);
  const width = orientation(run.hand[0], 0).width;
  return {
    room,
    seed,
    placements: [],
    run,
    slot: 0,
    rots: [0, 0, 0],
    // 처음에는 방의 가운데에 둔다.
    x: clampX(room, run.hand[0], 0, Math.floor((room.width - width) / 2)),
    pointerColumn: null,
    lastInput: "keys",
    notice: null,
    path: [],
  };
}

// 고른 조각이나 회전이 바뀐 뒤 x를 다시 맞춘다.
// 마지막 입력이 마우스였으면 마우스 열 기준으로, 아니면 지금 x를 유지하되 방 안으로 민다.
function refit(state: GameState): GameState {
  const type = state.run.hand[state.slot];
  const rot = state.rots[state.slot];
  const x =
    state.lastInput === "pointer" && state.pointerColumn !== null
      ? xForColumn(state.room, type, rot, state.pointerColumn)
      : clampX(state.room, type, rot, state.x);
  return { ...state, x };
}

/**
 * 놓기 기록을 처음부터 다시 적용해 그 시점의 화면 상태를 만든다. 떠났다가 돌아온 판을 이어 할 때 쓴다.
 * 상태를 통째로 저장하지 않고 기록을 다시 적용하므로, 이어 한 판과 한 번에 한 판이 같은 경로로 만들어진다.
 * 적용할 수 없는 기록이면 null이다.
 */
export function resumeGame(room: Room, seed: number, placements: readonly Placement[]): GameState | null {
  let run = createRun(room, seed);
  for (const placement of placements) {
    const result = applyPlacement(room, seed, run, placement);
    if (!result.ok) return null;
    run = result.state;
  }
  // 걷는 연출 없이(path는 빈 채로) 캐릭터를 마지막 위치에 둔다.
  return refit({ ...createGame(room, seed), placements: [...placements], run });
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.type === "start") return createGame(action.room, action.seed);

  // 끝난 판에서는 새 판 시작 말고는 받지 않는다.
  if (state.run.status !== "playing") return state;

  switch (action.type) {
    case "pointColumn": {
      // 같은 열 안에서 마우스가 조금 움직인 것은 무시한다.
      // 그래야 A·D로 한 칸 옮긴 것이 마우스가 다른 열로 가기 전까지 유지된다.
      if (!action.force && action.column === state.pointerColumn) return state;
      return refit({
        ...state,
        pointerColumn: action.column,
        lastInput: "pointer",
        notice: null,
      });
    }

    case "nudge": {
      const type = state.run.hand[state.slot];
      const x = clampX(state.room, type, state.rots[state.slot], state.x + action.dir);
      return { ...state, x, lastInput: "keys", notice: null };
    }

    case "rotate": {
      const rots: GameState["rots"] = [...state.rots];
      rots[state.slot] = ((rots[state.slot] + action.dir + 4) % 4) as Rot;
      return refit({ ...state, rots, notice: null });
    }

    case "selectSlot":
      return refit({ ...state, slot: action.slot, notice: null });

    case "drop": {
      const placement = currentPlacement(state);
      const result = applyPlacement(state.room, state.seed, state.run, placement);
      if (!result.ok) return { ...state, notice: "cannot-place" };
      const rots: GameState["rots"] = [...state.rots];
      rots[state.slot] = 0; // 그 자리에 새로 온 조각은 돌리지 않은 방향으로 나온다.
      return refit({
        ...state,
        placements: [...state.placements, placement],
        run: result.state,
        rots,
        notice: null,
        path: result.path,
      });
    }
  }
}
