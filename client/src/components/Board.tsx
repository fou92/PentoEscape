import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { laserBeam } from "../../../shared/src/laser.ts";
import { orientation } from "../../../shared/src/pieces.ts";
import { landing } from "../../../shared/src/placement.ts";
import type { Cell, FailReason, Laser, LaserDir } from "../../../shared/src/types.ts";
import { columnFromX } from "../game/input.ts";
import { currentPlacement } from "../game/reducer.ts";
import type { GameState } from "../game/reducer.ts";
import { pieceColor } from "./pieceColor.ts";

// 방 위에 조각이 대기하는 공간의 높이(칸). 가장 긴 조각(세로 I)이 5칸이다.
const HEADROOM = 5;
// 캐릭터가 한 칸을 걷는 연출의 시간(밀리초).
const STEP_MS = 70;

export type MovePreview = {
  destination: Cell;
  path: readonly Cell[];
  escaped: boolean;
};

type Props = {
  game: GameState;
  /** 지금 자리에 놓으면 판이 실패로 끝나는 경우 그 이유. */
  fail: FailReason | null;
  /** 지금 자리에 놓았을 때 캐릭터가 이동할 예상 위치와 경로. 제자리이거나 실패하면 null. */
  movePreview: MovePreview | null;
  /** 포인터가 가리키는 열이 정해졌다. force는 같은 열이어도 다시 맞춘다(터치). */
  onPointColumn: (column: number, force: boolean) => void;
  onDrop: () => void;
};

// 캐릭터가 path를 따라 걷는 연출. 규칙 상태(final)와는 무관하게 화면에 그릴 위치만 정한다.
// 걷는 도중에 다음 조각이 놓이면 새 경로로 바로 넘어간다.
function useWalk(path: Cell[], final: Cell): Cell {
  const [shown, setShown] = useState(final);
  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (path.length === 0 || reduceMotion) {
      setShown(final);
      return;
    }
    let i = 0;
    setShown(path[0]);
    const timer = setInterval(() => {
      i++;
      if (i >= path.length) {
        clearInterval(timer);
        setShown(final);
      } else {
        setShown(path[i]);
      }
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [path, final.x, final.y]);
  return shown;
}

const LASER_STEP: Record<LaserDir, readonly [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

// 레이저 하나를 그릴 때 쓰는 좌표. 길이의 단위는 칸이다.
function laserShape(laser: Laser, beam: readonly Cell[], outside: boolean) {
  const [dx, dy] = LASER_STEP[laser.dir];
  // 발사기 칸과 광선의 첫 칸이 맞닿는 변의 가운데. 광선은 여기서 나온다.
  const x0 = laser.x + 0.5 + dx * 0.5;
  const y0 = laser.y + 0.5 + dy * 0.5;
  // 광선의 끝: 마지막 광선 칸의 먼 쪽 변.
  const x1 = x0 + dx * beam.length;
  const y1 = y0 + dy * beam.length;
  // 발사구: 맞닿는 변에 붙은 작은 사각형. 벽 칸의 발사기는 벽 쪽에 걸쳐 그리고,
  // 방 바깥의 발사기는 그릴 자리가 없으므로 방의 테두리 안쪽에 붙여 그린다.
  const along = outside ? 0.3 : 0.44; // 광선 방향의 길이
  const across = 0.5; // 광선에 수직인 방향의 길이
  const shift = outside ? along / 2 + 0.04 : -0.08;
  const cx = x0 + dx * shift;
  const cy = y0 + dy * shift;
  const nozzle =
    dx !== 0
      ? { x: cx - along / 2, y: cy - across / 2, width: along, height: across }
      : { x: cx - across / 2, y: cy - along / 2, width: across, height: along };
  return { x0, y0, x1, y1, nozzle };
}

function CellRect({ x, y, className, fill }: { x: number; y: number; className: string; fill?: string }) {
  return <rect className={className} x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} rx={0.12} fill={fill} />;
}

export function Board({ game, fail, movePreview, onPointColumn, onDrop }: Props) {
  const { room, run } = game;
  const svgRef = useRef<SVGSVGElement>(null);
  const playing = run.status === "playing";

  const placement = currentPlacement(game);
  const type = run.hand[placement.slot];
  const shape = orientation(type, placement.rot);
  // 드롭하면 조각이 멈출 자리. 놓을 수 없으면 null.
  const preview = playing ? landing(room, run, placement) : null;
  const character = useWalk(game.path, run.character);

  // 포인터의 화면 좌표를 방의 열로 바꾼다. SVG가 창 크기에 맞춰 늘고 줄어도 맞도록
  // 브라우저가 계산해 둔 변환 행렬(getScreenCTM)을 거꾸로 적용한다.
  const columnAt = (event: PointerEvent<SVGSVGElement>): number | null => {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return columnFromX(point.x, room.width);
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    // 마우스는 움직이는 것만으로 열을 정한다. 터치는 누를 때만 정한다.
    if (event.pointerType !== "mouse") return;
    const column = columnAt(event);
    if (column !== null) onPointColumn(column, false);
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const column = columnAt(event);
    if (column === null) return;
    if (event.pointerType === "mouse") {
      if (event.button !== 0) return;
      onPointColumn(column, false);
      onDrop(); // 마우스 클릭은 드롭이다.
    } else {
      onPointColumn(column, true); // 터치는 열만 정한다. 드롭은 화면 버튼으로 한다.
    }
  };

  const blockCells: { x: number; y: number; type: number }[] = [];
  const wallCells: Cell[] = [];
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      if (room.rows[y][x] === "#") wallCells.push({ x, y });
      const block = run.blocks[y * room.width + x];
      if (block >= 0) blockCells.push({ x, y, type: block });
    }
  }

  // 광선은 고정된 블록으로만 정해진다. 미리보기 자리로는 바꾸지 않는다.
  const lasers = room.lasers.map((laser) => {
    const beam = laserBeam(room, run.blocks, laser);
    const outside = laser.x < 0 || laser.x >= room.width || laser.y < 0 || laser.y >= room.height;
    return { beam, ...laserShape(laser, beam, outside) };
  });
  const beamCount = new Set(lasers.flatMap(({ beam }) => beam.map((c) => c.y * room.width + c.x))).size;

  const color = pieceColor(type);
  // 놓으면 실패하는 자리는 미리보기를 경고 색으로 그린다. 출구를 덮는 경우에는 출구에도 표시한다.
  const warn = preview !== null && fail !== null;
  const exitWarn = preview?.coversExit ?? false;
  const guideBottom = preview ? Math.max(...preview.cells.map((c) => c.y)) + 1 : 0;

  return (
    <svg
      ref={svgRef}
      className="board"
      viewBox={`0 0 ${room.width} ${room.height + HEADROOM}`}
      role="img"
      aria-label={`방. 가로 ${room.width}칸, 세로 ${room.height}칸. 놓은 조각 ${run.placed}개.${
        room.lasers.length > 0 ? ` 레이저 광선 ${beamCount}칸.` : ""
      }`}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
    >
      {/* 조각이 대기하는 방 위쪽 공간 */}
      <rect className="board-headroom" x={0} y={0} width={room.width} height={HEADROOM} />

      {playing && (
        <g>
          {/* 조각이 떨어질 열을 알려 주는 띠 */}
          {preview && (
            <rect
              className="board-guide"
              x={placement.x}
              y={0}
              width={shape.width}
              height={HEADROOM + guideBottom}
            />
          )}
          {/* 방 위에서 대기하는 조각. 아랫줄을 방의 위쪽 끝에 맞춘다. */}
          {shape.cells.map(([dx, dy]) => (
            <CellRect
              key={`w${dx},${dy}`}
              className={preview ? "cell-waiting" : "cell-waiting cell-blocked"}
              x={placement.x + dx}
              y={HEADROOM - shape.height + dy}
              fill={color}
            />
          ))}
        </g>
      )}

      <g transform={`translate(0 ${HEADROOM})`}>
        <rect className="board-room" x={0} y={0} width={room.width} height={room.height} />

        {/* 칸을 세기 쉽게 하는 옅은 격자 */}
        {Array.from({ length: room.width - 1 }, (_, i) => (
          <line key={`v${i}`} className="board-grid" x1={i + 1} y1={0} x2={i + 1} y2={room.height} />
        ))}
        {Array.from({ length: room.height - 1 }, (_, i) => (
          <line key={`h${i}`} className="board-grid" x1={0} y1={i + 1} x2={room.width} y2={i + 1} />
        ))}

        {wallCells.map((c) => (
          <rect key={`#${c.x},${c.y}`} className="cell-wall" x={c.x} y={c.y} width={1} height={1} />
        ))}

        {/* 출구 */}
        <g className={exitWarn ? "exit exit-warn" : "exit"} transform={`translate(${room.exit.x} ${room.exit.y})`}>
          <rect x={0.08} y={0.08} width={0.84} height={0.84} rx={0.14} />
          <text x={0.5} y={0.53}>
            출구
          </text>
        </g>

        {blockCells.map((c) => (
          <CellRect key={`b${c.x},${c.y}`} className="cell-block" x={c.x} y={c.y} fill={pieceColor(c.type)} />
        ))}

        {/* 레이저 광선: 지나는 칸을 옅게 칠하고 가운데에 선을 긋는다. 블록에 막히면 그 앞까지만 그린다. */}
        {lasers.map(({ beam, x0, y0, x1, y1 }, i) => (
          <g key={`beam${i}`} className="laser-beam">
            {beam.map((c) => (
              <rect key={`${c.x},${c.y}`} className="laser-cell" x={c.x} y={c.y} width={1} height={1} />
            ))}
            {beam.length > 0 && (
              <>
                <line className="laser-glow" x1={x0} y1={y0} x2={x1} y2={y1} />
                <line className="laser-core" x1={x0} y1={y0} x2={x1} y2={y1} />
              </>
            )}
          </g>
        ))}

        {/* 드롭하면 멈출 자리 */}
        {preview?.cells.map((c) => (
          <CellRect
            key={`p${c.x},${c.y}`}
            className={warn ? "cell-preview cell-preview-warn" : "cell-preview"}
            x={c.x}
            y={c.y}
          />
        ))}
        {exitWarn && (
          <g className="exit-alert" transform={`translate(${room.exit.x} ${room.exit.y})`}>
            <circle cx={0.5} cy={0.5} r={0.3} />
            <text x={0.5} y={0.53}>
              !
            </text>
          </g>
        )}

        {/* 지금 자리에 놓았을 때 캐릭터가 이동할 예상 경로와 위치(FR-009). */}
        {movePreview && (
          <g className={movePreview.escaped ? "move-preview move-preview-escape" : "move-preview"}>
            <polyline
              className="move-preview-path"
              points={[run.character, ...movePreview.path].map((c) => `${c.x + 0.5},${c.y + 0.5}`).join(" ")}
            />
            <g transform={`translate(${movePreview.destination.x} ${movePreview.destination.y})`}>
              <circle className="character-preview-body" cx={0.5} cy={0.54} r={0.35} />
              <circle className="character-preview-eye" cx={0.38} cy={0.48} r={0.05} />
              <circle className="character-preview-eye" cx={0.62} cy={0.48} r={0.05} />
            </g>
          </g>
        )}

        {/* 캐릭터. 위치는 CSS 전환으로 부드럽게 옮긴다. */}
        <g
          className={run.status === "escaped" ? "character character-escaped" : "character"}
          style={{ transform: `translate(${character.x}px, ${character.y}px)` }}
        >
          <circle className="character-body" cx={0.5} cy={0.54} r={0.36} />
          <circle className="character-eye" cx={0.38} cy={0.48} r={0.055} />
          <circle className="character-eye" cx={0.62} cy={0.48} r={0.055} />
        </g>

        {/* 방의 테두리: 옆과 바닥은 막혀 있고 위는 열려 있다. */}
        <path className="board-frame" d={`M0 0 V${room.height} H${room.width} V0`} />
        <line className="board-top" x1={0} y1={0} x2={room.width} y2={0} />

        {/* 레이저 발사구. 광선이 발사기 바로 앞에서 막히면 꺼진 모양으로 그린다. */}
        {lasers.map(({ beam, nozzle }, i) => (
          <rect
            key={`nozzle${i}`}
            className={beam.length > 0 ? "laser-nozzle" : "laser-nozzle laser-nozzle-off"}
            {...nozzle}
            rx={0.08}
          />
        ))}
      </g>
    </svg>
  );
}
