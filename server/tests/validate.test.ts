import { describe, expect, it } from "vitest";
import { isUuid, parseIssueBody, parseResultBody } from "../src/validate.ts";

const PLAYER = "0b0f7a3e-6f0d-4c58-9d0a-3d2a4c1e9b11";
const placement = { slot: 0, rot: 1, x: 3 };

describe("UUID 형식 검사", () => {
  it("서버가 만드는 모양(소문자 8-4-4-4-12)만 받는다", () => {
    expect(isUuid(PLAYER)).toBe(true);
    expect(isUuid(crypto.randomUUID())).toBe(true);
  });

  it.each([
    ["빈 문자열", ""],
    ["대문자", PLAYER.toUpperCase()],
    ["한 글자 모자람", PLAYER.slice(1)],
    ["붙임표 없음", PLAYER.replaceAll("-", "")],
    ["앞뒤에 다른 글자", ` ${PLAYER}`],
    ["줄바꿈이 붙음", `${PLAYER}\n`],
    ["16진수가 아닌 글자", PLAYER.replace("0b0f", "zzzz")],
    ["숫자", 123],
    ["null", null],
    ["없음", undefined],
    ["객체", { id: PLAYER }],
  ])("거부: %s", (_name, value) => {
    expect(isUuid(value)).toBe(false);
  });
});

describe("판 발급 요청의 본문", () => {
  it("playerId가 없으면 null로 받는다", () => {
    expect(parseIssueBody({})).toEqual({ ok: true, value: { playerId: null } });
  });

  it("playerId가 UUID이면 받는다", () => {
    expect(parseIssueBody({ playerId: PLAYER })).toEqual({ ok: true, value: { playerId: PLAYER } });
  });

  it("모르는 필드는 버린다", () => {
    expect(parseIssueBody({ playerId: PLAYER, admin: true, seed: 1 })).toEqual({
      ok: true,
      value: { playerId: PLAYER },
    });
  });

  it.each([
    ["UUID가 아닌 playerId", { playerId: "abc" }],
    ["숫자 playerId", { playerId: 1 }],
    ["null playerId", { playerId: null }],
    ["본문이 배열", []],
    ["본문이 문자열", "x"],
    ["본문이 null", null],
    ["본문이 숫자", 3],
  ])("거부: %s", (_name, body) => {
    expect(parseIssueBody(body).ok).toBe(false);
  });
});

describe("결과 제출 요청의 본문", () => {
  const valid = (placements: unknown) => ({ playerId: PLAYER, placements });

  it("올바른 본문을 받는다", () => {
    const body = valid([placement, { slot: 2, rot: 3, x: 9 }, { slot: 1, rot: 0, x: 0 }]);
    expect(parseResultBody(body)).toEqual({ ok: true, value: body });
  });

  it("길이 1과 24를 받는다", () => {
    expect(parseResultBody(valid([placement])).ok).toBe(true);
    expect(parseResultBody(valid(new Array(24).fill(placement))).ok).toBe(true);
  });

  it("모르는 필드는 버린다 (본문에 넣은 조각 수와 탈출 여부는 읽지 않는다)", () => {
    const parsed = parseResultBody({
      playerId: PLAYER,
      placements: [{ ...placement, y: 5, forced: true }],
      pieceCount: 1,
      escaped: true,
    });
    expect(parsed).toEqual({ ok: true, value: { playerId: PLAYER, placements: [placement] } });
  });

  it.each([
    ["placements가 없음", { playerId: PLAYER }],
    ["placements가 객체", valid({ 0: placement, length: 1 })],
    ["placements가 문자열", valid("[]")],
    ["길이 0", valid([])],
    ["길이 25", valid(new Array(25).fill(placement))],
    ["slot 3", valid([{ ...placement, slot: 3 }])],
    ["slot -1", valid([{ ...placement, slot: -1 }])],
    ["slot이 문자열", valid([{ ...placement, slot: "0" }])],
    ["rot 9", valid([{ ...placement, rot: 9 }])],
    ["rot 4", valid([{ ...placement, rot: 4 }])],
    ["rot 1.5", valid([{ ...placement, rot: 1.5 }])],
    ["x가 소수", valid([{ ...placement, x: 2.5 }])],
    ["x가 음수", valid([{ ...placement, x: -1 }])],
    ["x가 10", valid([{ ...placement, x: 10 }])],
    ["x가 문자열", valid([{ ...placement, x: "3" }])],
    ["x가 NaN", valid([{ ...placement, x: Number.NaN }])],
    ["x가 없음", valid([{ slot: 0, rot: 0 }])],
    ["항목이 null", valid([null])],
    ["항목이 배열", valid([[0, 1, 3]])],
    ["중간 항목 하나만 잘못됨", valid([placement, { ...placement, rot: 9 }, placement])],
    ["playerId가 없음", { placements: [placement] }],
    ["playerId가 UUID가 아님", { playerId: "me", placements: [placement] }],
    ["본문이 배열", [placement]],
    ["본문이 null", null],
  ])("거부: %s", (_name, body) => {
    expect(parseResultBody(body).ok).toBe(false);
  });
});
