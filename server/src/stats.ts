// 내 기록. 따로 저장하지 않고 runs를 질의해 계산한다.

export type Stats = {
  /** 지금까지 탈출한 판 수. */
  escapedTotal: number;
  /** 한국 시간으로 오늘 탈출한 판 수. */
  escapedToday: number;
  /** 가장 적게 쓴 조각 수. 탈출한 판이 없으면 null. */
  bestPieceCount: number | null;
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** 한국 시간은 UTC보다 9시간 빠르고 서머타임이 없다. */
const KST_OFFSET = 9 * HOUR;

/** 주어진 시각이 속한 한국 시간 하루의 0시(밀리초). */
export function kstDayStart(now: number): number {
  return Math.floor((now + KST_OFFSET) / DAY) * DAY - KST_OFFSET;
}

/** 모르는 플레이어여도 0으로 채운 값을 돌려준다. */
export async function readStats(db: D1Database, playerId: string, now: number): Promise<Stats> {
  const todayStart = kstDayStart(now);
  const row = await db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(CASE WHEN escaped_at >= ? AND escaped_at < ? THEN 1 ELSE 0 END), 0) AS today,
         MIN(piece_count) AS best
       FROM runs
       WHERE player_id = ? AND status = 'escaped'`,
    )
    .bind(todayStart, todayStart + DAY, playerId)
    .first<{ total: number; today: number; best: number | null }>();
  return {
    escapedTotal: row?.total ?? 0,
    escapedToday: row?.today ?? 0,
    bestPieceCount: row?.best ?? null,
  };
}
