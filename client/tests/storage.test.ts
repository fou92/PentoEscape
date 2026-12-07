import { describe, expect, it } from "vitest";
import { isUuid, loadPlayerId, savePlayerId } from "../src/storage.ts";
import type { KeyValueStore } from "../src/storage.ts";

const PLAYER = "0b0f7a3e-6f0d-4c58-9d0a-3d2a4c1e9b11";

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
