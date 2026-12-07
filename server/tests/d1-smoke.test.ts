import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestEnv } from "./helpers/testEnv.ts";

// 도구 확인용: 테스트 안에서 로컬 D1에 실제로 질의가 되는지 본다.
describe("로컬 D1", () => {
  let env: Env;
  let dispose: () => Promise<void>;

  beforeAll(async () => {
    ({ env, dispose } = await createTestEnv());
  });

  afterAll(async () => {
    await dispose();
  });

  it("테이블을 만들고 행을 넣고 읽는다", async () => {
    await env.DB.exec("CREATE TABLE smoke (id INTEGER PRIMARY KEY, name TEXT NOT NULL)");
    const inserted = await env.DB.prepare("INSERT INTO smoke (name) VALUES (?)").bind("펜토").run();
    expect(inserted.meta.changes).toBe(1);

    const row = await env.DB.prepare("SELECT id, name FROM smoke WHERE name = ?")
      .bind("펜토")
      .first<{ id: number; name: string }>();
    expect(row).toEqual({ id: 1, name: "펜토" });
  });

  it("조건에 맞는 행이 없으면 바뀐 행 수가 0이다", async () => {
    const updated = await env.DB.prepare("UPDATE smoke SET name = ? WHERE id = ?").bind("x", 999).run();
    expect(updated.meta.changes).toBe(0);
  });
});
