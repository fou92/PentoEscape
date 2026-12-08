import type { Cell, Laser, PieceType, Room, RunState } from "../../src/types.ts";

// 글자 그림에서 방을 만드는 테스트용 함수.
//   '#' 벽   '.' 빈칸   'E' 출구   'S' 캐릭터 시작   'B' 미리 놓인 블록
// 규칙 테스트를 읽기 쉽게 하려고 실제 방(6~10 × 8~12)보다 작은 방도 만들 수 있다.
// 레이저 발사기는 그림에 넣지 않고 둘째 인자로 준다(방 바깥에도 둘 수 있어서다).
export function roomFromArt(art: string[], lasers: Laser[] = []): { room: Room; blocks: number[] } {
  const height = art.length;
  const width = art[0].length;
  let exit: Cell | null = null;
  let start: Cell | null = null;
  const blocks = new Array<number>(width * height).fill(-1);
  const rows = art.map((line, y) => {
    if (line.length !== width) throw new Error(`줄 ${y}의 길이가 다르다`);
    let row = "";
    for (let x = 0; x < width; x++) {
      const ch = line[x];
      if (ch === "E") exit = { x, y };
      if (ch === "S") start = { x, y };
      if (ch === "B") blocks[y * width + x] = 0;
      if (!"#.ESB".includes(ch)) throw new Error(`모르는 글자: ${ch}`);
      row += ch === "#" ? "#" : ".";
    }
    return row;
  });
  if (!exit) throw new Error("출구(E)가 없다");
  if (!start) throw new Error("시작(S)이 없다");
  return { room: { width, height, rows, exit, start, lasers }, blocks };
}

// 테스트에서 원하는 상태를 바로 만든다. 캐릭터는 시작 칸에 그대로 둔다(자동 이동 없음).
export function stateFromArt(
  art: string[],
  hand: [PieceType, PieceType, PieceType] = [0, 1, 2],
  lasers: Laser[] = [],
): { room: Room; state: RunState } {
  const { room, blocks } = roomFromArt(art, lasers);
  const state: RunState = {
    blocks,
    character: { ...room.start },
    hand,
    drawn: 3,
    placed: 0,
    status: "playing",
  };
  return { room, state };
}

// 블록을 글자 그림으로 되돌린다. 실패한 테스트를 읽기 쉽게 한다.
//   '#' 벽   'B' 블록   '.' 빈칸
export function blocksToArt(room: Room, blocks: readonly number[]): string[] {
  return room.rows.map((row, y) => {
    let line = "";
    for (let x = 0; x < room.width; x++) {
      line += row[x] === "#" ? "#" : blocks[y * room.width + x] >= 0 ? "B" : ".";
    }
    return line;
  });
}
