// 기기 저장소(브라우저 localStorage)에 두는 값.
//
// 저장소 객체를 인자로 받는다. 화면에서는 browserStore()가 준 것을, 테스트에서는 가짜를 넣는다.
// 저장소는 막혀 있거나(사생활 보호 모드) 꽉 차 있을 수 있다. 그럴 때 예외로 게임이 멈추지 않도록
// 읽기는 "없음"으로, 쓰기는 조용히 넘긴다.

export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PLAYER_ID_KEY = "pento.playerId";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** 브라우저의 localStorage. 쓸 수 없으면 null. */
export function browserStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** 서버가 발급한 플레이어 식별 값. 없거나 모양이 깨져 있으면 null. */
export function loadPlayerId(store: KeyValueStore | null): string | null {
  if (!store) return null;
  try {
    const value = store.getItem(PLAYER_ID_KEY);
    return isUuid(value) ? value : null;
  } catch {
    return null;
  }
}

export function savePlayerId(store: KeyValueStore | null, playerId: string): void {
  if (!store || !isUuid(playerId)) return;
  try {
    store.setItem(PLAYER_ID_KEY, playerId);
  } catch {
    // 저장하지 못해도 이번 접속에서는 계속 플레이할 수 있다.
  }
}
