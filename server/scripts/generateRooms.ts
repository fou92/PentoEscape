// 방 풀 만들기. 개발 PC에서 Node로 실행한다.
//
//   npm run rooms:generate -- 200
//
// 무작위 시드로 방을 만들고, 자동 풀이가 풀이를 찾고, 그 풀이를 재생해 탈출을 다시 확인한 방만
// server/.generated/rooms.sql에 INSERT문으로 쓴다. 이 파일을 D1에 넣는 것은 rooms:load:* 가 한다.

import { randomInt } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { generateRoom, shapeHash } from "../../shared/src/generator.ts";
import { RULES_VERSION, replay } from "../../shared/src/run.ts";
import { solve } from "../../shared/src/solver.ts";

/** 풀에 넣는 방의 풀이 길이 하한. 너무 쉬운 방을 뺀다. */
const MIN_SOLUTION_LENGTH = 5;
/** 한 번에 시도하는 시드 수의 상한. 조건이 잘못되어 끝나지 않는 일을 막는다. */
const MAX_TRIES_PER_ROOM = 200;

const OUT_FILE = resolve(import.meta.dirname, "../.generated/rooms.sql");

function sqlText(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function main(): void {
  const wanted = Number(process.argv[2] ?? 200);
  if (!Number.isInteger(wanted) || wanted < 1 || wanted > 5000) {
    console.error("만들 방의 수는 1~5000의 정수로 준다. 예: npm run rooms:generate -- 200");
    process.exit(1);
  }

  const startedAt = Date.now();
  const seeds = new Set<number>();
  const shapes = new Set<string>();
  const lengths = new Map<number, number>();
  const lines: string[] = [
    `-- 방 풀 (규칙 버전 ${RULES_VERSION}). server/scripts/generateRooms.ts가 만든 파일이다.`,
  ];

  let tried = 0;
  let noRoom = 0;
  let unsolved = 0;
  let tooShort = 0;
  let duplicate = 0;
  // 레이저 방: 만든 수, 풀이를 찾은 수, 풀에 넣은 수.
  let laserMade = 0;
  let laserSolved = 0;
  let laserKept = 0;

  while (shapes.size < wanted) {
    if (tried >= wanted * MAX_TRIES_PER_ROOM) {
      console.error(`시드 ${tried}개를 시도했지만 방 ${shapes.size}개만 만들었다. 생성기의 조건을 확인한다.`);
      process.exit(1);
    }
    const seed = randomInt(0, 2 ** 32);
    if (seeds.has(seed)) continue;
    seeds.add(seed);
    tried++;

    const room = generateRoom(seed, { lasers: true });
    if (!room) {
      noRoom++;
      continue;
    }
    const hasLaser = room.lasers.length > 0;
    if (hasLaser) laserMade++;
    const solution = solve(room, seed);
    if (!solution) {
      unsolved++;
      continue;
    }
    if (hasLaser) laserSolved++;
    // 풀이를 처음부터 재생해 정말 탈출하는지 확인한다. 서버가 결과를 확인할 때와 같은 함수다.
    const check = replay(room, seed, solution);
    if (check.status !== "escaped") {
      throw new Error(`시드 ${seed}: 풀이를 재생했는데 탈출하지 않는다. 규칙 모듈에 버그가 있다.`);
    }
    if (solution.length < MIN_SOLUTION_LENGTH) {
      tooShort++;
      continue;
    }
    const hash = shapeHash(room);
    if (shapes.has(hash)) {
      duplicate++;
      continue;
    }
    shapes.add(hash);
    if (hasLaser) laserKept++;
    lengths.set(solution.length, (lengths.get(solution.length) ?? 0) + 1);

    lines.push(
      "INSERT OR IGNORE INTO rooms (seed, rules_version, layout, shape_hash, has_laser, solution, solution_length, created_at) VALUES (" +
        [
          seed,
          RULES_VERSION,
          sqlText(JSON.stringify(room)),
          sqlText(hash),
          room.lasers.length > 0 ? 1 : 0,
          sqlText(JSON.stringify(solution)),
          solution.length,
          startedAt,
        ].join(", ") +
        ");",
    );
  }

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, lines.join("\n") + "\n", "utf8");

  const elapsed = Date.now() - startedAt;
  const solved = tried - noRoom - unsolved;
  console.log(`규칙 버전           ${RULES_VERSION}`);
  console.log(`만든 방             ${shapes.size}개`);
  console.log(`시도한 시드         ${tried}개`);
  console.log(`풀이를 찾은 비율    ${((solved / tried) * 100).toFixed(1)}% (${solved}/${tried})`);
  console.log(`  방을 못 만듦      ${noRoom}`);
  console.log(`  풀이를 못 찾음    ${unsolved}`);
  console.log(`  풀이가 너무 짧음  ${tooShort} (${MIN_SOLUTION_LENGTH}개 미만)`);
  console.log(`  모양이 겹침       ${duplicate}`);
  console.log(`레이저 방           ${laserKept}개 (만든 방의 ${((laserKept / shapes.size) * 100).toFixed(1)}%)`);
  console.log(
    `  풀이를 찾은 비율  ${laserMade === 0 ? "-" : ((laserSolved / laserMade) * 100).toFixed(1) + "%"} (${laserSolved}/${laserMade})`,
  );
  console.log(`걸린 시간           ${(elapsed / 1000).toFixed(1)}초 (시드 하나당 ${(elapsed / tried).toFixed(0)}ms, 방 하나당 ${(elapsed / shapes.size).toFixed(0)}ms)`);
  console.log("풀이 길이 분포");
  for (const length of [...lengths.keys()].sort((a, b) => a - b)) {
    console.log(`  조각 ${String(length).padStart(2)}개  ${lengths.get(length)}`);
  }
  console.log(`쓴 파일             ${OUT_FILE}`);
}

main();
