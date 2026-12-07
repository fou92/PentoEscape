-- 펜토 이스케이프의 첫 스키마. 설명은 specs/001-pento-escape-game/data-model.md 2절에 있다.
--
-- SQLite(D1)에는 JSON 전용 형과 시각 전용 형이 없다.
-- JSON은 TEXT 열에 문자열로 넣고, 시각은 INTEGER 열에 1970-01-01 00:00 UTC부터의 밀리초로 넣는다.

-- 플레이어. 닉네임이나 개인정보 열은 없다.
CREATE TABLE players (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

-- 풀이가 확인된 방의 풀. 개발 PC의 방 생성 스크립트만 행을 만들고, 서버는 읽기만 한다.
CREATE TABLE rooms (
  id INTEGER PRIMARY KEY,
  seed INTEGER NOT NULL CHECK (seed BETWEEN 0 AND 4294967295),
  rules_version INTEGER NOT NULL,
  layout TEXT NOT NULL,
  shape_hash TEXT NOT NULL,
  has_laser INTEGER NOT NULL CHECK (has_laser IN (0, 1)),
  solution TEXT NOT NULL,
  solution_length INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (seed, rules_version),
  UNIQUE (shape_hash, rules_version)
);

-- 판. 발급하면 issued, 재생으로 탈출이 확인되면 escaped가 된다.
CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players (id),
  room_id INTEGER NOT NULL REFERENCES rooms (id),
  status TEXT NOT NULL CHECK (status IN ('issued', 'escaped')),
  issued_at INTEGER NOT NULL,
  escaped_at INTEGER,
  piece_count INTEGER,
  placements TEXT,
  CHECK (
    status <> 'escaped'
    OR (escaped_at IS NOT NULL AND piece_count IS NOT NULL AND placements IS NOT NULL)
  )
);

-- 내 기록 질의와 "이 플레이어가 받은 방" 질의에 쓴다.
CREATE INDEX runs_player_status ON runs (player_id, status);
