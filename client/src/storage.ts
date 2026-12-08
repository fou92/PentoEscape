// 기기 저장소(브라우저 localStorage)에 두는 값. 키와 값의 모양은 data-model.md 3절에 있다.
//
// 저장소 객체를 인자로 받는다. 화면에서는 browserStore()가 준 것을, 테스트에서는 가짜를 넣는다.
// 저장소는 막혀 있거나(사생활 보호 모드) 꽉 차 있을 수 있다. 그럴 때 예외로 게임이 멈추지 않도록
// 읽기는 "없음"으로, 쓰기는 조용히 넘긴다.
// 읽은 값은 모양을 확인하고, 깨져 있으면 버리고 저장소에서도 지운다.

import type { Placement } from "../../shared/src/types.ts";
import { resumeGame } from "./game/reducer.ts";
import { isRecord, isUuid, parseIssuedRun, parsePlacements } from "./parse.ts";
import type { IssuedRun } from "./parse.ts";

export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** 진행 중인 판: 서버가 발급한 판과 지금까지의 놓기 기록. */
export type SavedRun = { run: IssuedRun; placements: Placement[] };

/** 탈출했지만 아직 서버에 저장하지 못한 결과. */
export type PendingResult = { runId: string; placements: Placement[] };

const PLAYER_ID_KEY = "pento.playerId";
const CURRENT_RUN_KEY = "pento.currentRun";
const PENDING_RESULT_KEY = "pento.pendingResult";
const GUIDE_SEEN_KEY = "pento.guideSeen";

/** 놓기 기록의 열 번호 상한. 방의 최대 너비다. */
const MAX_ROOM_WIDTH = 10;

/** 브라우저의 localStorage. 쓸 수 없으면 null. */
export function browserStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(store: KeyValueStore | null, key: string): string | null {
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

function write(store: KeyValueStore | null, key: string, value: string): void {
  if (!store) return;
  try {
    store.setItem(key, value);
  } catch {
    // 저장하지 못해도 이번 접속에서는 계속 플레이할 수 있다.
  }
}

function remove(store: KeyValueStore | null, key: string): void {
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // 지우지 못해도 다음에 읽을 때 다시 확인한다.
  }
}

/** JSON으로 저장된 값을 읽어 parse로 확인한다. 값이 있는데 깨져 있으면 지운다. */
function readJson<T>(store: KeyValueStore | null, key: string, parse: (value: unknown) => T | null): T | null {
  const text = read(store, key);
  if (text === null) return null;
  let parsed: T | null = null;
  try {
    parsed = parse(JSON.parse(text));
  } catch {
    // JSON이 아니다.
  }
  if (parsed === null) remove(store, key);
  return parsed;
}

// ---------- 플레이어 식별 값 ----------

/** 서버가 발급한 플레이어 식별 값. 없거나 모양이 깨져 있으면 null. */
export function loadPlayerId(store: KeyValueStore | null): string | null {
  const value = read(store, PLAYER_ID_KEY);
  return isUuid(value) ? value : null;
}

export function savePlayerId(store: KeyValueStore | null, playerId: string): void {
  if (isUuid(playerId)) write(store, PLAYER_ID_KEY, playerId);
}

// ---------- 진행 중인 판 ----------

/**
 * 이어 할 판. 없으면 null.
 * 모양이 깨졌거나, 규칙 버전이 화면의 것과 다르거나, 놓기 기록을 적용할 수 없거나,
 * 이미 끝난 판이면 버린다.
 */
export function loadCurrentRun(store: KeyValueStore | null, rulesVersion: number): SavedRun | null {
  return readJson(store, CURRENT_RUN_KEY, (value) => {
    if (!isRecord(value)) return null;
    const run = parseIssuedRun(value.run);
    if (!run || run.rulesVersion !== rulesVersion) return null;
    const placements = parsePlacements(value.placements, run.room.width);
    if (!placements) return null;
    const game = resumeGame(run.room, run.seed, placements);
    if (!game || game.run.status !== "playing") return null;
    return { run, placements };
  });
}

export function saveCurrentRun(store: KeyValueStore | null, run: IssuedRun, placements: readonly Placement[]): void {
  write(store, CURRENT_RUN_KEY, JSON.stringify({ run, placements }));
}

export function clearCurrentRun(store: KeyValueStore | null): void {
  remove(store, CURRENT_RUN_KEY);
}

// ---------- 저장하지 못한 결과 ----------

/** 다시 보낼 결과. 없으면 null. 탈출 여부는 서버가 재생해서 판정하므로 여기서는 모양만 본다. */
export function loadPendingResult(store: KeyValueStore | null): PendingResult | null {
  return readJson(store, PENDING_RESULT_KEY, (value) => {
    if (!isRecord(value) || !isUuid(value.runId)) return null;
    const placements = parsePlacements(value.placements, MAX_ROOM_WIDTH);
    if (!placements || placements.length === 0) return null;
    return { runId: value.runId, placements };
  });
}

export function savePendingResult(store: KeyValueStore | null, runId: string, placements: readonly Placement[]): void {
  write(store, PENDING_RESULT_KEY, JSON.stringify({ runId, placements }));
}

/** runId의 결과가 남아 있으면 지운다. 그사이 다른 판의 결과로 바뀌었으면 두어야 하므로 판을 확인한다. */
export function clearPendingResult(store: KeyValueStore | null, runId: string): void {
  const text = read(store, PENDING_RESULT_KEY);
  if (text === null) return;
  let stored: unknown = null;
  try {
    stored = JSON.parse(text);
  } catch {
    // 깨진 값은 지운다.
  }
  if (isRecord(stored) && stored.runId !== runId && isUuid(stored.runId)) return;
  remove(store, PENDING_RESULT_KEY);
}

// ---------- 첫 판 안내 ----------

export function loadGuideSeen(store: KeyValueStore | null): boolean {
  return read(store, GUIDE_SEEN_KEY) === "1";
}

export function saveGuideSeen(store: KeyValueStore | null): void {
  write(store, GUIDE_SEEN_KEY, "1");
}
