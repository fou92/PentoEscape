// 규칙 모듈이 다루는 값의 형.
//
// 좌표: x는 왼쪽에서 0부터, y는 맨 윗줄에서 0부터 아래로 커진다(화면과 같다).
// 그래서 "더 높다"는 y가 더 작다는 뜻이다.

/** 방 안의 한 칸. */
export type Cell = { x: number; y: number };

export type LaserDir = "left" | "right" | "up" | "down";

/**
 * 레이저 발사기. x, y는 발사기가 있는 자리로, 방 안의 벽 칸이거나
 * 방 바로 바깥(왼쪽 x = -1, 오른쪽 x = width, 바닥 y = height)이다.
 */
export type Laser = { x: number; y: number; dir: LaserDir };

/** 한 판의 무대. */
export type Room = {
  /** 가로 칸 수. 서버가 발급하는 방은 6~10. */
  width: number;
  /** 세로 칸 수. 서버가 발급하는 방은 8~12. */
  height: number;
  /** 길이 height. 각 문자열의 길이는 width. '#'는 벽, '.'는 빈칸. rows[0]이 맨 윗줄. */
  rows: string[];
  /** 출구 칸. 빈칸이어야 한다. */
  exit: Cell;
  /** 캐릭터 시작 칸. 빈칸이고 발밑이 벽이나 바닥이어야 한다. */
  start: Cell;
  /** 레이저가 없는 방은 빈 배열. */
  lasers: Laser[];
};

/** 조각 종류. 0~17의 번호. */
export type PieceType = number;

export type Slot = 0 | 1 | 2;
export type Rot = 0 | 1 | 2 | 3;

/** 놓기 한 번. */
export type Placement = {
  /** 손패의 자리. */
  slot: Slot;
  /** 시계 방향으로 90도씩 돌린 횟수. */
  rot: Rot;
  /** 회전한 조각의 가장 왼쪽 칸이 놓이는 열. 0 ≤ x ≤ width − 조각 너비. */
  x: number;
};

export type RunStatus = "playing" | "escaped" | "failed";
/**
 * 판이 실패로 끝난 이유.
 * - exit-covered: 출구 칸이 블록으로 덮였다.
 * - path-blocked: 캐릭터가 있는 빈 공간과 출구가 벽과 블록으로 완전히 갈렸다.
 * - no-moves: 손패의 조각 3개 모두 놓을 곳이 없다.
 */
export type FailReason = "exit-covered" | "path-blocked" | "no-moves";

/** 판의 상태. 저장하지 않는 값이며 언제나 "방 + 시드 + 놓기 기록"을 재생해 만든다. */
export type RunState = {
  /**
   * 조각이 고정되어 블록이 된 칸. 길이 width × height.
   * blocks[y * width + x]는 그 칸에 고정된 조각의 종류 번호이고, 블록이 없으면 -1이다.
   */
  blocks: number[];
  /** 캐릭터 위치. */
  character: Cell;
  /** 손패 3개. */
  hand: [PieceType, PieceType, PieceType];
  /** 지금까지 가방에서 꺼낸 조각 수. 다음 조각은 pieceAt(seed, drawn). */
  drawn: number;
  /** 놓은 조각 수. */
  placed: number;
  status: RunStatus;
  /** status가 "failed"일 때만 있다. */
  failReason?: FailReason;
};
