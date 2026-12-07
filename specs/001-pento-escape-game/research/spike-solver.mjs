// 조사용 실험 코드 (제품 코드가 아니다. 구현 단계에서 규칙 모듈을 새로 작성한다.)
//
// 목적: "무작위로 만든 방이 탈출 가능한지 자동 풀이로 확인하는 일"이 현실적인 비용으로 되는지 잰다.
// 실행: node specs/001-pento-escape-game/research/spike-solver.mjs [시드 수] [빔 폭] [레이저 비율]
// 결과는 research.md의 R3에 옮겨 적었다.

const N_SEEDS = Number(process.argv[2] ?? 300);
const BEAM_WIDTH = Number(process.argv[3] ?? 60);
const LASER_RATE = Number(process.argv[4] ?? 0.3);
const MAX_DEPTH = 16;

// ---------- 난수 (mulberry32) ----------
function createRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n) => Math.floor(next() * n), range: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)) };
}

// ---------- 조각 18종 ----------
const BASE = {
  F: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]],
  I: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
  L: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]],
  N: [[1, 0], [1, 1], [0, 2], [1, 2], [0, 3]],
  P: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]],
  T: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]],
  U: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
  V: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],
  W: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]],
  X: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
  Y: [[1, 0], [0, 1], [1, 1], [1, 2], [1, 3]],
  Z: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]],
};
const mirror = (cells) => {
  const mx = Math.max(...cells.map((c) => c[0]));
  return cells.map(([x, y]) => [mx - x, y]);
};
const rotateCw = (cells) => {
  const h = Math.max(...cells.map((c) => c[1])) + 1;
  return cells.map(([x, y]) => [h - 1 - y, x]);
};
const TYPES = [];
for (const [name, cells] of Object.entries(BASE)) {
  TYPES.push({ name, cells });
  if ('FLNPYZ'.includes(name)) TYPES.push({ name: name + "'", cells: mirror(cells) });
}
// 종류마다 회전 4방향의 칸 목록을 미리 만든다.
const ORIENT = TYPES.map((t) => {
  const out = [];
  let c = t.cells;
  for (let r = 0; r < 4; r++) {
    out.push({ cells: c, w: Math.max(...c.map((p) => p[0])) + 1, h: Math.max(...c.map((p) => p[1])) + 1 });
    c = rotateCw(c);
  }
  // 풀이에서는 모양이 같은 회전을 한 번만 본다.
  const seen = new Set();
  const distinct = [];
  out.forEach((o, r) => {
    const key = o.cells.map((p) => p.join(',')).sort().join(';');
    if (!seen.has(key)) { seen.add(key); distinct.push(r); }
  });
  return { rots: out, distinct };
});

// ---------- 방 만들기 ----------
const EMPTY = 0, WALL = 1, BLOCK = 2;
function generateRoom(seed) {
  const r = createRng(seed);
  const W = r.range(6, 10), H = r.range(8, 12);
  const g = new Uint8Array(W * H);
  const set = (x, y) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y * W + x] = WALL; };
  // 바닥의 높낮이
  let f = r.int(2);
  for (let x = 0; x < W; x++) {
    if (r.next() < 0.4) f = Math.max(0, Math.min(2, f + (r.next() < 0.5 ? -1 : 1)));
    for (let k = 0; k < f; k++) set(x, H - 1 - k);
  }
  // 옆벽에서 튀어나온 턱
  const ledges = r.int(3);
  for (let i = 0; i < ledges; i++) {
    const left = r.next() < 0.5, y = r.range(2, H - 4), len = r.range(1, Math.max(1, Math.floor(W / 3)));
    for (let k = 0; k < len; k++) set(left ? k : W - 1 - k, y);
  }
  // 방 안에 떠 있는 벽
  const floats = r.int(3);
  for (let i = 0; i < floats; i++) {
    const x = r.range(1, W - 2), y = r.range(2, H - 3), len = r.range(1, 2);
    for (let k = 0; k < len; k++) set(x + k, y);
  }
  // 위쪽 모서리가 막힌 윤곽
  if (r.next() < 0.5) {
    const left = r.next() < 0.5, w = r.range(1, 2), h = r.range(1, 3);
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) set(left ? dx : W - 1 - dx, dy);
  }
  // 출구: 위쪽 1/3 안의 빈칸
  let exit = null;
  for (let t = 0; t < 30 && !exit; t++) {
    const x = r.int(W), y = r.int(Math.max(1, Math.floor(H / 3)));
    if (g[y * W + x] === EMPTY) exit = { x, y };
  }
  // 시작 위치: 어느 열의 바닥 위
  let start = null;
  for (let t = 0; t < 30 && !start && exit; t++) {
    const x = r.int(W);
    let y = H - 1;
    while (y >= 0 && g[y * W + x] !== EMPTY) y--;
    if (y >= 0 && y - exit.y >= 3) start = { x, y };
  }
  // 레이저
  const lasers = [];
  if (exit && start && r.next() < LASER_RATE) {
    for (let t = 0; t < 30 && lasers.length < 1; t++) {
      const horizontal = r.next() < 0.5;
      if (horizontal) {
        const y = r.range(1, H - 2), left = r.next() < 0.5;
        lasers.push({ x: left ? -1 : W, y, dx: left ? 1 : -1, dy: 0 });
      } else {
        const x = r.int(W);
        lasers.push({ x, y: H, dx: 0, dy: -1 });
      }
    }
  }
  return { W, H, grid: g, exit, start, lasers };
}

// ---------- 규칙 ----------
function beamMask(room, grid) {
  const { W, H } = room;
  const m = new Uint8Array(W * H);
  for (const l of room.lasers) {
    let x = l.x + l.dx, y = l.y + l.dy;
    // 발사기가 붙은 벽을 지나 처음 빈칸부터 광선이 시작된다.
    while (x >= 0 && x < W && y >= 0 && y < H && grid[y * W + x] === WALL) { x += l.dx; y += l.dy; }
    while (x >= 0 && x < W && y >= 0 && y < H && grid[y * W + x] === EMPTY) { m[y * W + x] = 1; x += l.dx; y += l.dy; }
  }
  return m;
}

// 조각을 떨어뜨린다. 놓을 수 없으면 null, 놓이면 조각이 차지한 칸의 인덱스 목록.
function dropCells(room, grid, o, x, cx, cy) {
  const { W, H } = room;
  const ok = (p) => {
    for (const [dx, dy] of o.cells) {
      const yy = p + dy, xx = x + dx;
      if (yy < 0) continue;
      if (yy >= H || grid[yy * W + xx] !== EMPTY || (xx === cx && yy === cy)) return false;
    }
    return true;
  };
  let p = -o.h;
  while (ok(p + 1)) p++;
  if (p < 0) return null;
  return o.cells.map(([dx, dy]) => (p + dy) * W + (x + dx));
}

// 캐릭터가 갈 곳을 정한다.
function moveCharacter(room, grid, beam, sx, sy) {
  const { W, H, exit } = room;
  const pass = (x, y) => x >= 0 && x < W && y >= 0 && y < H && grid[y * W + x] === EMPTY && !beam[y * W + x];
  const isExit = (x, y) => x === exit.x && y === exit.y;
  const dist = new Int16Array(W * H).fill(-1);
  dist[sy * W + sx] = 0;
  const queue = [[sx, sy]];
  let best = { x: sx, y: sy, d: 0 };
  const better = (a, b) => {
    if (a.y !== b.y) return a.y < b.y;
    const da = Math.abs(a.x - exit.x), db = Math.abs(b.x - exit.x);
    if (da !== db) return da < db;
    if (a.d !== b.d) return a.d < b.d;
    return a.x < b.x;
  };
  for (let qi = 0; qi < queue.length; qi++) {
    const [x, y] = queue[qi];
    const d = dist[y * W + x];
    for (const dir of [-1, 1]) {
      const nx = x + dir;
      let ny = -1;
      if (pass(nx, y)) {
        ny = y;
        if (isExit(nx, ny)) return { escaped: true };
        let blocked = false;
        while (ny + 1 < H && grid[(ny + 1) * W + nx] === EMPTY) {
          if (beam[(ny + 1) * W + nx]) { blocked = true; break; }
          ny++;
          if (isExit(nx, ny)) return { escaped: true };
        }
        if (blocked) continue;
      } else {
        const sideSolid = nx >= 0 && nx < W && grid[y * W + nx] !== EMPTY;
        if (!(sideSolid && pass(x, y - 1) && pass(nx, y - 1))) continue;
        ny = y - 1;
        if (isExit(nx, ny)) return { escaped: true };
      }
      if (dist[ny * W + nx] !== -1) continue;
      dist[ny * W + nx] = d + 1;
      queue.push([nx, ny]);
      const cand = { x: nx, y: ny, d: d + 1 };
      if (better(cand, best)) best = cand;
    }
  }
  return { escaped: false, x: best.x, y: best.y };
}

// ---------- 판 상태와 한 수 ----------
function bagSequence(seed, count) {
  const r = createRng((seed ^ 0x9e3779b9) >>> 0);
  const seq = [];
  while (seq.length < count) {
    const bag = TYPES.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) { const j = r.int(i + 1); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    seq.push(...bag);
  }
  return seq;
}

function initialState(room, seq) {
  const grid = room.grid.slice();
  const beam = beamMask(room, grid);
  if (beam[room.start.y * room.W + room.start.x]) return null;
  const m = moveCharacter(room, grid, beam, room.start.x, room.start.y);
  if (m.escaped) return null; // 시작하자마자 탈출되는 방은 쓰지 않는다.
  return { grid, cx: m.x, cy: m.y, hand: [seq[0], seq[1], seq[2]], next: 3, log: [] };
}

// 한 수를 적용한다. 결과: null(놓을 수 없음) | {failed} | {escaped, state} | {state}
function applyMove(room, seq, s, slot, rot, x) {
  const o = ORIENT[s.hand[slot]].rots[rot];
  const cells = dropCells(room, s.grid, o, x, s.cx, s.cy);
  if (!cells) return null;
  const grid = s.grid.slice();
  for (const i of cells) grid[i] = BLOCK;
  if (grid[room.exit.y * room.W + room.exit.x] !== EMPTY) return { failed: true };
  const hand = s.hand.slice();
  hand[slot] = seq[s.next];
  const log = [...s.log, { slot, rot, x }];
  const m = moveCharacter(room, grid, beamMask(room, grid), s.cx, s.cy);
  if (m.escaped) return { escaped: true, state: { grid, hand, next: s.next + 1, log } };
  return { state: { grid, cx: m.x, cy: m.y, hand, next: s.next + 1, log } };
}

// ---------- 풀이 (빔 탐색) ----------
function solve(room, seed) {
  const seq = bagSequence(seed, 18 * 3);
  const s0 = initialState(room, seq);
  if (!s0) return { solved: false, reason: 'bad-start' };
  const score = (s) => 10 * Math.abs(s.cy - room.exit.y) + Math.abs(s.cx - room.exit.x);
  let beam = [s0];
  let evaluated = 0;
  for (let depth = 1; depth <= MAX_DEPTH; depth++) {
    const next = [];
    const seen = new Set();
    for (const s of beam) {
      const triedTypes = new Set();
      for (let slot = 0; slot < 3; slot++) {
        if (triedTypes.has(s.hand[slot])) continue;
        triedTypes.add(s.hand[slot]);
        const T = ORIENT[s.hand[slot]];
        for (const rot of T.distinct) {
          for (let x = 0; x + T.rots[rot].w <= room.W; x++) {
            const res = applyMove(room, seq, s, slot, rot, x);
            evaluated++;
            if (!res || res.failed) continue;
            if (res.escaped) return { solved: true, length: depth, log: res.state.log, evaluated };
            const key = res.state.grid.join('') + '|' + res.state.cx + ',' + res.state.cy + '|' + res.state.hand.join(',');
            if (seen.has(key)) continue;
            seen.add(key);
            next.push(res.state);
          }
        }
      }
    }
    if (next.length === 0) return { solved: false, reason: 'dead-end', evaluated };
    next.sort((a, b) => score(a) - score(b));
    beam = next.slice(0, BEAM_WIDTH);
  }
  return { solved: false, reason: 'depth', evaluated };
}

// 풀이를 처음부터 다시 재생해 정말 탈출하는지 확인한다(서버의 재생 확인과 같은 일).
function replay(room, seed, log) {
  const seq = bagSequence(seed, 18 * 3);
  let s = initialState(room, seq);
  for (let i = 0; i < log.length; i++) {
    const { slot, rot, x } = log[i];
    const res = applyMove(room, seq, s, slot, rot, x);
    if (!res || res.failed) return false;
    if (res.escaped) return i === log.length - 1;
    s = res.state;
  }
  return false;
}

// ---------- 측정 ----------
const lengths = {};
const reasons = {};
let solved = 0, generated = 0, replayOk = 0, laserRooms = 0, laserSolved = 0;
const times = [];
const replayTimes = [];
const shapes = new Set();
for (let seed = 1; seed <= N_SEEDS; seed++) {
  const room = generateRoom(seed);
  if (!room.exit || !room.start) { reasons['no-exit-or-start'] = (reasons['no-exit-or-start'] ?? 0) + 1; continue; }
  generated++;
  if (room.lasers.length) laserRooms++;
  const t0 = performance.now();
  const res = solve(room, seed);
  times.push(performance.now() - t0);
  if (res.solved) {
    solved++;
    if (room.lasers.length) laserSolved++;
    lengths[res.length] = (lengths[res.length] ?? 0) + 1;
    const r0 = performance.now();
    let ok = false;
    for (let k = 0; k < 100; k++) ok = replay(room, seed, res.log); // 재생 한 번의 비용을 재려고 100번 돌린다.
    replayTimes.push((performance.now() - r0) / 100);
    if (ok) replayOk++;
    shapes.add(room.W + 'x' + room.H + ':' + room.grid.join('') + ':' + room.exit.x + ',' + room.exit.y);
  } else {
    reasons[res.reason] = (reasons[res.reason] ?? 0) + 1;
  }
}
times.sort((a, b) => a - b);
const pct = (p) => times[Math.min(times.length - 1, Math.floor(times.length * p))].toFixed(0);
console.log(JSON.stringify({
  seeds: N_SEEDS, beamWidth: BEAM_WIDTH, laserRate: LASER_RATE, generated, solved,
  solvedRate: +(solved / N_SEEDS).toFixed(3), replayOk, distinctShapes: shapes.size,
  laserRooms, laserSolved, lengths, unsolvedReasons: reasons,
  msPerSeed: { median: pct(0.5), p90: pct(0.9), max: pct(1) },
  totalSec: +(times.reduce((a, b) => a + b, 0) / 1000).toFixed(1),
  replayMs: {
    mean: +(replayTimes.reduce((a, b) => a + b, 0) / Math.max(1, replayTimes.length)).toFixed(4),
    max: +Math.max(0, ...replayTimes).toFixed(4),
  },
}, null, 2));
