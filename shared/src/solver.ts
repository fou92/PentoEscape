// 자동 풀이. 개발 PC의 방 생성 스크립트만 쓴다(화면과 서버는 import하지 않는다).
//
// 규칙은 run.ts의 createRun과 applyPlacement만 쓴다. 여기에 규칙을 따로 구현하지 않으므로,
// 풀이가 탈출이라고 본 판은 화면과 서버에서도 탈출이다.

import { distinctRotations, orientation } from "./pieces.ts";
import { applyPlacement, createRun } from "./run.ts";
import type { Placement, Room, RunState, Slot } from "./types.ts";

export type SolveOptions = {
  /** 단계마다 남기는 상태의 수. 기본 60. */
  beamWidth?: number;
  /** 풀이의 최대 길이(조각 수). 기본 16. */
  maxDepth?: number;
};

type Node = { state: RunState; log: Placement[] };

const SLOTS: readonly Slot[] = [0, 1, 2];

/**
 * 빔 탐색으로 풀이(탈출에 이르는 놓기 기록)를 찾는다. 못 찾으면 null이다.
 * null은 "탈출할 수 없다"가 아니라 "확인하지 못했다"는 뜻이다. 그런 방은 쓰지 않는다.
 * 같은 방과 시드에는 언제나 같은 풀이를 낸다.
 */
export function solve(room: Room, seed: number, options: SolveOptions = {}): Placement[] | null {
  const beamWidth = options.beamWidth ?? 60;
  const maxDepth = options.maxDepth ?? 16;

  const first = createRun(room, seed);
  if (first.status !== "playing") return null;

  // 낮을수록 좋다: 캐릭터가 출구와 같은 높이에 가까울수록, 그다음 같은 열에 가까울수록.
  const score = (s: RunState): number =>
    10 * Math.abs(s.character.y - room.exit.y) + Math.abs(s.character.x - room.exit.x);

  let beam: Node[] = [{ state: first, log: [] }];
  for (let depth = 1; depth <= maxDepth; depth++) {
    const next: Node[] = [];
    const seen = new Set<string>();

    for (const node of beam) {
      const tried = new Set<number>();
      for (const slot of SLOTS) {
        // 손패에 같은 종류가 둘이면 한 번만 본다.
        const type = node.state.hand[slot];
        if (tried.has(type)) continue;
        tried.add(type);

        for (const rot of distinctRotations(type)) {
          const maxX = room.width - orientation(type, rot).width;
          for (let x = 0; x <= maxX; x++) {
            const placement: Placement = { slot, rot, x };
            const result = applyPlacement(room, seed, node.state, placement);
            if (!result.ok) continue;
            const state = result.state;
            if (state.status === "escaped") return [...node.log, placement];
            if (state.status === "failed") continue;

            // 블록, 캐릭터, 손패가 같은 상태는 한 번만 남긴다.
            const key = `${state.blocks.join(",")}|${state.character.x},${state.character.y}|${[...state.hand].sort().join(",")}`;
            if (seen.has(key)) continue;
            seen.add(key);
            next.push({ state, log: [...node.log, placement] });
          }
        }
      }
    }

    if (next.length === 0) return null;
    // Array.prototype.sort는 순서를 보존하는 정렬이라 점수가 같으면 먼저 찾은 것이 앞에 남는다.
    next.sort((a, b) => score(a.state) - score(b.state));
    beam = next.slice(0, beamWidth);
  }
  return null;
}
