import { describe, expect, it } from "vitest";
import { RULES_VERSION } from "../../shared/src/run.ts";
import { solve } from "../../shared/src/solver.ts";
import type { Placement } from "../../shared/src/types.ts";
import { FIXTURE_ROOM, FIXTURE_SEED } from "../src/game/fixtureRoom.ts";
import { createGame, gameReducer, resumeGame } from "../src/game/reducer.ts";
import type { GameState } from "../src/game/reducer.ts";
import { isUuid } from "../src/parse.ts";
import type { IssuedRun } from "../src/parse.ts";
import {
  clearCurrentRun,
  clearPendingResult,
  loadCurrentRun,
  loadGuideSeen,
  loadPendingResult,
  loadPlayerId,
  saveCurrentRun,
  saveGuideSeen,
  savePendingResult,
  savePlayerId,
} from "../src/storage.ts";
import type { KeyValueStore } from "../src/storage.ts";

const PLAYER = "0b0f7a3e-6f0d-4c58-9d0a-3d2a4c1e9b11";
const RUN_ID = "6f1c2f52-3c8e-4c56-9a4b-0d6b8f2a7e10";
const OTHER_RUN_ID = "a3b1d2c4-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

const RUN: IssuedRun = { id: RUN_ID, seed: FIXTURE_SEED, rulesVersion: RULES_VERSION, room: FIXTURE_ROOM };

/** 준비된 방을 탈출하는 놓기 기록. */
const SOLUTION: Placement[] = (() => {
  const found = solve(FIXTURE_ROOM, FIXTURE_SEED);
  if (!found || found.length < 2) throw new Error("준비된 방의 풀이를 찾지 못했다");
  return found;
})();

/** 탈출 직전까지의 기록. 이 판은 아직 진행 중이다. */
const PARTIAL = SOLUTION.slice(0, -1);

// 브라우저의 localStorage를 흉내 내는 가짜 저장소.
function fakeStore(initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

// 읽기와 쓰기가 모두 예외를 던지는 저장소(사생활 보호 모드, 용량 초과).
const brokenStore: KeyValueStore = {
  getItem() {
    throw new Error("SecurityError");
  },
  setItem() {
    throw new Error("QuotaExceededError");
  },
  removeItem() {
    throw new Error("SecurityError");
  },
};

/** 화면에서 한 것처럼 놓기 기록대로 조작한 상태. */
function play(placements: readonly Placement[]): GameState {
  let game = createGame(FIXTURE_ROOM, FIXTURE_SEED);
  for (const placement of placements) {
    game = gameReducer(game, { type: "selectSlot", slot: placement.slot });
    for (let i = 0; i < placement.rot; i++) game = gameReducer(game, { type: "rotate", dir: 1 });
    for (let i = 0; i < FIXTURE_ROOM.width; i++) game = gameReducer(game, { type: "nudge", dir: -1 });
    for (let i = 0; i < placement.x; i++) game = gameReducer(game, { type: "nudge", dir: 1 });
    game = gameReducer(game, { type: "drop" });
  }
  return game;
}

describe("플레이어 식별 값 (FR-014)", () => {
  it("저장한 값을 다시 읽는다", () => {
    const store = fakeStore();
    savePlayerId(store, PLAYER);
    expect(store.data.get("pento.playerId")).toBe(PLAYER);
    expect(loadPlayerId(store)).toBe(PLAYER);
  });

  it("저장된 값이 없으면 null이다", () => {
    expect(loadPlayerId(fakeStore())).toBeNull();
  });

  it("UUID 모양이 아닌 값은 버린다", () => {
    for (const bad of ["", "me", PLAYER.toUpperCase(), `${PLAYER} `, "null", "{}"]) {
      expect(loadPlayerId(fakeStore({ "pento.playerId": bad }))).toBeNull();
    }
  });

  it("UUID 모양이 아닌 값은 저장하지 않는다", () => {
    const store = fakeStore();
    savePlayerId(store, "not-a-uuid");
    expect(store.data.size).toBe(0);
  });

  it("저장소가 없거나 예외를 던져도 게임은 계속된다", () => {
    expect(loadPlayerId(null)).toBeNull();
    expect(() => savePlayerId(null, PLAYER)).not.toThrow();
    expect(loadPlayerId(brokenStore)).toBeNull();
    expect(() => savePlayerId(brokenStore, PLAYER)).not.toThrow();
  });

  it("isUuid는 소문자 8-4-4-4-12만 받는다", () => {
    expect(isUuid(PLAYER)).toBe(true);
    expect(isUuid(PLAYER.slice(1))).toBe(false);
    expect(isUuid(null)).toBe(false);
    expect(isUuid(1)).toBe(false);
  });
});

describe("진행 중인 판 pento.currentRun (FR-020)", () => {
  it("저장하고 읽으면 같은 값이다", () => {
    const store = fakeStore();
    saveCurrentRun(store, RUN, PARTIAL);
    expect(JSON.parse(store.data.get("pento.currentRun") ?? "")).toEqual({ run: RUN, placements: PARTIAL });
    expect(loadCurrentRun(store, RULES_VERSION)).toEqual({ run: RUN, placements: PARTIAL });
  });

  it("막 받은 판(놓은 조각 없음)도 저장하고 읽는다", () => {
    const store = fakeStore();
    saveCurrentRun(store, RUN, []);
    expect(loadCurrentRun(store, RULES_VERSION)).toEqual({ run: RUN, placements: [] });
  });

  it("읽은 기록을 다시 적용한 상태가 떠나기 전 상태와 같다 (US3-1)", () => {
    const before = play(PARTIAL);
    expect(before.run.status).toBe("playing");
    expect(before.placements).toEqual(PARTIAL);

    const store = fakeStore();
    saveCurrentRun(store, RUN, before.placements);
    const saved = loadCurrentRun(store, RULES_VERSION);
    if (!saved) throw new Error("저장한 판을 읽지 못했다");
    const after = resumeGame(saved.run.room, saved.run.seed, saved.placements);

    // 방, 블록 배치, 캐릭터 위치, 손패, 놓은 조각 수가 모두 run에 들어 있다.
    expect(after?.run).toEqual(before.run);
    expect(after?.placements).toEqual(before.placements);
    expect(after?.room).toEqual(before.room);
  });

  it("이어 한 판을 끝까지 하면 한 번에 한 판과 같은 기록이 된다 (US3-2)", () => {
    const resumed = resumeGame(FIXTURE_ROOM, FIXTURE_SEED, PARTIAL);
    if (!resumed) throw new Error("이어 할 수 없다");
    const last = SOLUTION[SOLUTION.length - 1];
    let game = gameReducer(resumed, { type: "selectSlot", slot: last.slot });
    for (let i = 0; i < last.rot; i++) game = gameReducer(game, { type: "rotate", dir: 1 });
    for (let i = 0; i < FIXTURE_ROOM.width; i++) game = gameReducer(game, { type: "nudge", dir: -1 });
    for (let i = 0; i < last.x; i++) game = gameReducer(game, { type: "nudge", dir: 1 });
    game = gameReducer(game, { type: "drop" });

    expect(game.run.status).toBe("escaped");
    expect(game.placements).toEqual(SOLUTION);
    expect(game.run).toEqual(play(SOLUTION).run);
  });

  it("저장된 값이 없으면 null이다", () => {
    expect(loadCurrentRun(fakeStore(), RULES_VERSION)).toBeNull();
  });

  it("형식이 깨진 값은 버리고 저장소에서도 지운다", () => {
    const bad: unknown[] = [
      "not json {",
      null,
      [],
      {},
      { run: RUN },
      { placements: PARTIAL },
      { run: { ...RUN, id: "x" }, placements: [] },
      { run: { ...RUN, seed: -1 }, placements: [] },
      { run: { ...RUN, room: { ...FIXTURE_ROOM, rows: ["#"] } }, placements: [] },
      { run: RUN, placements: "x" },
      { run: RUN, placements: [{ slot: 3, rot: 0, x: 0 }] },
      { run: RUN, placements: [{ slot: 0, rot: 4, x: 0 }] },
      { run: RUN, placements: [{ slot: 0, rot: 0, x: 1.5 }] },
      { run: RUN, placements: [{ slot: 0, rot: 0, x: FIXTURE_ROOM.width }] },
      { run: RUN, placements: [{ slot: 0, rot: 0 }] },
    ];
    for (const value of bad) {
      const text = typeof value === "string" ? value : JSON.stringify(value);
      const store = fakeStore({ "pento.currentRun": text });
      expect(loadCurrentRun(store, RULES_VERSION), text).toBeNull();
      expect(store.data.has("pento.currentRun"), text).toBe(false);
    }
  });

  it("이미 끝난 판이나 적용할 수 없는 기록은 버린다", () => {
    // 탈출한 판: 이어 할 것이 없다.
    const finished = fakeStore({ "pento.currentRun": JSON.stringify({ run: RUN, placements: SOLUTION }) });
    expect(loadCurrentRun(finished, RULES_VERSION)).toBeNull();
    expect(finished.data.size).toBe(0);

    // 탈출 뒤에 놓기가 더 있다: 규칙상 있을 수 없는 기록이다.
    const extra = [...SOLUTION, SOLUTION[0]];
    const impossible = fakeStore({ "pento.currentRun": JSON.stringify({ run: RUN, placements: extra }) });
    expect(loadCurrentRun(impossible, RULES_VERSION)).toBeNull();
  });

  it("규칙 버전이 화면의 것과 다르면 버린다", () => {
    const store = fakeStore();
    saveCurrentRun(store, RUN, PARTIAL);
    expect(loadCurrentRun(store, RULES_VERSION + 1)).toBeNull();
    expect(store.data.has("pento.currentRun")).toBe(false);
  });

  it("지우면 없어진다", () => {
    const store = fakeStore();
    saveCurrentRun(store, RUN, PARTIAL);
    clearCurrentRun(store);
    expect(store.data.has("pento.currentRun")).toBe(false);
    expect(loadCurrentRun(store, RULES_VERSION)).toBeNull();
  });
});

describe("저장하지 못한 결과 pento.pendingResult", () => {
  it("저장하고 읽으면 같은 값이다", () => {
    const store = fakeStore();
    savePendingResult(store, RUN_ID, SOLUTION);
    expect(JSON.parse(store.data.get("pento.pendingResult") ?? "")).toEqual({ runId: RUN_ID, placements: SOLUTION });
    expect(loadPendingResult(store)).toEqual({ runId: RUN_ID, placements: SOLUTION });
  });

  it("형식이 깨진 값은 버리고 저장소에서도 지운다", () => {
    const bad: unknown[] = [
      "{{",
      null,
      {},
      { runId: "x", placements: SOLUTION },
      { runId: RUN_ID },
      { runId: RUN_ID, placements: [] },
      { runId: RUN_ID, placements: [{ slot: 0, rot: 9, x: 0 }] },
    ];
    for (const value of bad) {
      const text = typeof value === "string" ? value : JSON.stringify(value);
      const store = fakeStore({ "pento.pendingResult": text });
      expect(loadPendingResult(store), text).toBeNull();
      expect(store.data.has("pento.pendingResult"), text).toBe(false);
    }
  });

  it("같은 판의 결과일 때만 지운다", () => {
    const store = fakeStore();
    savePendingResult(store, RUN_ID, SOLUTION);
    clearPendingResult(store, OTHER_RUN_ID);
    expect(loadPendingResult(store)).not.toBeNull();
    clearPendingResult(store, RUN_ID);
    expect(loadPendingResult(store)).toBeNull();
  });
});

describe("첫 판 안내를 봤는지 pento.guideSeen (FR-022)", () => {
  it("처음에는 보지 않은 상태다", () => {
    expect(loadGuideSeen(fakeStore())).toBe(false);
  });

  it("남기면 본 상태가 된다", () => {
    const store = fakeStore();
    saveGuideSeen(store);
    expect(store.data.get("pento.guideSeen")).toBe("1");
    expect(loadGuideSeen(store)).toBe(true);
  });
});

describe("저장소를 쓸 수 없을 때", () => {
  it("저장소가 없거나 꽉 차거나 막혀 예외가 나도 게임은 계속된다", () => {
    for (const store of [null, brokenStore]) {
      expect(loadCurrentRun(store, RULES_VERSION)).toBeNull();
      expect(loadPendingResult(store)).toBeNull();
      expect(loadGuideSeen(store)).toBe(false);
      expect(() => saveCurrentRun(store, RUN, PARTIAL)).not.toThrow();
      expect(() => clearCurrentRun(store)).not.toThrow();
      expect(() => savePendingResult(store, RUN_ID, SOLUTION)).not.toThrow();
      expect(() => clearPendingResult(store, RUN_ID)).not.toThrow();
      expect(() => saveGuideSeen(store)).not.toThrow();
    }
  });
});
