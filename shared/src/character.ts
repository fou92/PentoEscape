// 캐릭터의 이동. 플레이어가 조작하지 않으며, 판을 시작할 때와 조각이 고정될 때마다 한 번씩 부른다.

import { cellIndex, isBlock, isEmpty, isWall } from "./grid.ts";
import type { Cell, Room } from "./types.ts";

export type MoveResult = {
  /** 출구 칸에 닿았는가. */
  escaped: boolean;
  /** 이동이 끝난 뒤의 위치. 탈출했으면 출구 칸. */
  position: Cell;
  /** 지나간 칸들(처음 있던 칸은 빼고, 들어간 순서대로). 화면의 걷는 연출에만 쓴다. */
  path: Cell[];
};

// 너비 우선 탐색에서 "캐릭터가 서 있을 수 있는 칸" 하나.
type Node = {
  x: number;
  y: number;
  /** 처음 칸에서 여기까지의 걸음 수. */
  steps: number;
  /** 바로 앞 칸의 번호(nodes 배열의 자리). 처음 칸은 -1. */
  parent: number;
  /** 앞 칸에서 한 걸음으로 여기에 올 때 들어간 칸들. */
  entered: Cell[];
};

/**
 * 캐릭터가 갈 곳을 정한다.
 * beam[cellIndex]가 true인 칸은 광선이 지나는 칸으로, 캐릭터가 들어갈 수 없다.
 */
export function moveCharacter(
  room: Room,
  blocks: readonly number[],
  beam: readonly boolean[],
  from: Cell,
): MoveResult {
  const { exit } = room;
  const isExit = (x: number, y: number): boolean => x === exit.x && y === exit.y;
  // 캐릭터가 들어갈 수 있는 칸: 방 안이고, 벽·블록이 아니고, 광선이 지나지 않는다.
  const canEnter = (x: number, y: number): boolean =>
    isEmpty(room, blocks, x, y) && !beam[cellIndex(room, x, y)];

  // (x, y)에서 dir(-1 왼쪽, +1 오른쪽)로 한 걸음. 갈 수 없으면 null.
  const takeStep = (x: number, y: number, dir: number): { entered: Cell[]; escaped: boolean } | null => {
    const nx = x + dir;

    // 규칙 1. 옆 칸이 빈칸이면 그 칸으로 가고, 발밑이 비어 있으면 받쳐질 때까지 떨어진다.
    if (canEnter(nx, y)) {
      const entered: Cell[] = [{ x: nx, y }];
      if (isExit(nx, y)) return { entered, escaped: true };
      let ny = y;
      while (isEmpty(room, blocks, nx, ny + 1)) {
        // 떨어지는 길에 광선이 있으면 그 방향으로는 가지 않는다.
        if (beam[cellIndex(room, nx, ny + 1)]) return null;
        ny++;
        entered.push({ x: nx, y: ny });
        // 떨어지는 도중에 지나가도 출구 칸에 닿는 순간 탈출한다.
        if (isExit(nx, ny)) return { entered, escaped: true };
      }
      return { entered, escaped: false };
    }

    // 규칙 2. 옆 칸이 벽이나 블록이고, 머리 위 칸과 옆 칸의 위 칸이 모두 비어 있으면 한 칸 올라선다.
    // 옆 칸의 바로 위 칸으로 곧바로 옮겨지며, 그 칸에만 들어간 것으로 본다.
    const sideIsSolid = isWall(room, nx, y) || isBlock(room, blocks, nx, y);
    if (sideIsSolid && canEnter(x, y - 1) && canEnter(nx, y - 1)) {
      return { entered: [{ x: nx, y: y - 1 }], escaped: isExit(nx, y - 1) };
    }

    // 규칙 3. 그 밖의 경우에는 그 방향으로 갈 수 없다.
    return null;
  };

  const nodes: Node[] = [{ x: from.x, y: from.y, steps: 0, parent: -1, entered: [] }];
  const visited = new Set<number>([cellIndex(room, from.x, from.y)]);

  // 처음 칸부터 nodes[index]까지 지나간 칸들.
  const pathTo = (index: number): Cell[] => {
    const segments: Cell[][] = [];
    for (let i = index; i !== -1; i = nodes[i].parent) segments.push(nodes[i].entered);
    return segments.reverse().flat();
  };

  // 목적지로 a가 b보다 나은가: 더 높은 칸 → 출구와 가로로 가까운 칸 → 걸음 수가 적은 칸 → 왼쪽 칸.
  const isBetter = (a: Node, b: Node): boolean => {
    if (a.y !== b.y) return a.y < b.y;
    const distanceA = Math.abs(a.x - exit.x);
    const distanceB = Math.abs(b.x - exit.x);
    if (distanceA !== distanceB) return distanceA < distanceB;
    if (a.steps !== b.steps) return a.steps < b.steps;
    return a.x < b.x;
  };

  let best = 0;
  // 너비 우선 탐색: 걸음 수가 적은 칸부터 차례로 본다. nodes는 탐색 중에 늘어난다.
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    for (const dir of [-1, 1]) {
      const step = takeStep(node.x, node.y, dir);
      if (!step) continue;
      if (step.escaped) {
        return { escaped: true, position: { ...exit }, path: [...pathTo(i), ...step.entered] };
      }
      const end = step.entered[step.entered.length - 1];
      const key = cellIndex(room, end.x, end.y);
      if (visited.has(key)) continue;
      visited.add(key);
      nodes.push({ x: end.x, y: end.y, steps: node.steps + 1, parent: i, entered: step.entered });
      if (isBetter(nodes[nodes.length - 1], nodes[best])) best = nodes.length - 1;
    }
  }

  // 출구에 갈 수 없으면 갈 수 있는 칸 가운데 가장 나은 칸으로 간다(지금 칸이 그 칸이면 그대로).
  return {
    escaped: false,
    position: { x: nodes[best].x, y: nodes[best].y },
    path: pathTo(best),
  };
}

/**
 * from 칸에서 빈칸을 상하좌우로 따라가 출구 칸에 닿을 수 있는가.
 *
 * 캐릭터의 걸음(옆으로 가기, 떨어지기, 한 칸 올라서기)은 모두 상하좌우로 이어진 빈칸 사이에서만
 * 일어나고, 블록은 한 번 놓이면 사라지지 않는다. 그래서 false면 앞으로 어떤 조각을 놓아도 탈출할 수
 * 없다. 이때 판을 실패로 끝낸다(run.ts).
 * true라고 해서 탈출할 수 있다는 뜻은 아니다. 빈칸은 이어져 있어도 계단을 쌓을 방법이 없을 수 있다.
 *
 * 광선은 보지 않는다. 광선은 조각으로 끊을 수 있어 나중에 길이 다시 열린다.
 */
export function exitConnected(room: Room, blocks: readonly number[], from: Cell): boolean {
  const { exit } = room;
  const seen = new Set<number>([cellIndex(room, from.x, from.y)]);
  const stack: Cell[] = [from];
  while (stack.length > 0) {
    const { x, y } = stack.pop()!;
    if (x === exit.x && y === exit.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isEmpty(room, blocks, nx, ny)) continue;
      const key = cellIndex(room, nx, ny);
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push({ x: nx, y: ny });
    }
  }
  return false;
}
