// D1에 들어 있는 방 풀을 다시 확인한다. 개발 PC에서 Node로 실행한다.
//
//   npm run rooms:verify:local     로컬 D1
//   npm run rooms:verify:remote    배포 D1
//
// 현재 규칙 버전의 방을 모두 읽어, 저장된 풀이를 재생해 탈출하는지 본다(SC-004).
// 하나라도 실패하면 0이 아닌 코드로 끝난다.

import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { RULES_VERSION, replay } from "../../shared/src/run.ts";
import type { Placement, Room } from "../../shared/src/types.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const WRANGLER = resolve(ROOT, "node_modules/wrangler/bin/wrangler.js");
const DATABASE = "pento-escape";

type Row = { id: number; seed: number; layout: string; solution: string; solution_length: number };

function readRooms(target: "--local" | "--remote"): Row[] {
  const sql = `SELECT id, seed, layout, solution, solution_length FROM rooms WHERE rules_version = ${RULES_VERSION} ORDER BY id`;
  // npx를 거치지 않고 wrangler의 실행 파일을 Node로 바로 부른다(Windows에서도 같은 방식으로 된다).
  const output = execFileSync(
    process.execPath,
    [WRANGLER, "d1", "execute", DATABASE, target, "--json", "--command", sql],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] },
  );
  const parsed: unknown = JSON.parse(output);
  const first = Array.isArray(parsed) ? parsed[0] : parsed;
  const results = (first as { results?: unknown }).results;
  if (!Array.isArray(results)) throw new Error("wrangler의 출력에서 결과를 찾지 못했다.");
  return results as Row[];
}

function main(): void {
  const target = process.argv[2];
  if (target !== "--local" && target !== "--remote") {
    console.error("--local 또는 --remote를 준다.");
    process.exit(1);
  }

  const rows = readRooms(target);
  const failed: number[] = [];
  for (const row of rows) {
    let ok = false;
    try {
      const room = JSON.parse(row.layout) as Room;
      const solution = JSON.parse(row.solution) as Placement[];
      const result = replay(room, row.seed, solution);
      ok = result.status === "escaped" && result.pieceCount === row.solution_length;
    } catch {
      ok = false;
    }
    if (!ok) failed.push(row.id);
  }

  console.log(`대상                ${target === "--local" ? "로컬 D1" : "배포 D1"} (규칙 버전 ${RULES_VERSION})`);
  console.log(`확인한 방           ${rows.length}개`);
  console.log(`탈출이 확인된 방    ${rows.length - failed.length}개`);
  if (failed.length > 0) {
    console.error(`실패한 방의 id      ${failed.join(", ")}`);
    process.exit(1);
  }
  if (rows.length === 0) {
    console.error("현재 규칙 버전의 방이 하나도 없다.");
    process.exit(1);
  }
}

main();
