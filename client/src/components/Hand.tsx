import { orientation } from "../../../shared/src/pieces.ts";
import type { Rot, Slot } from "../../../shared/src/types.ts";
import { pieceColor } from "./pieceColor.ts";

type Props = {
  hand: readonly number[];
  rots: readonly Rot[];
  /** 가방에서 순서대로 나올 다음 조각들(미리보기). */
  next: readonly number[];
  selected: Slot;
  disabled: boolean;
  onSelect: (slot: Slot) => void;
};

const SLOTS: Slot[] = [0, 1, 2];

function PieceIcon({ type, rot }: { type: number; rot: Rot }) {
  const shape = orientation(type, rot);
  // 조각을 5×5 칸의 가운데에 그린다.
  const offsetX = (5 - shape.width) / 2;
  const offsetY = (5 - shape.height) / 2;
  return (
    <svg viewBox="0 0 5 5" aria-hidden="true">
      {shape.cells.map(([dx, dy]) => (
        <rect
          key={`${dx},${dy}`}
          x={offsetX + dx + 0.05}
          y={offsetY + dy + 0.05}
          width={0.9}
          height={0.9}
          rx={0.14}
          fill={pieceColor(type)}
        />
      ))}
    </svg>
  );
}

// 손패 3개와 다음에 나올 조각 미리보기. 손패는 누르거나 1·2·3 키로 고른다.
export function Hand({ hand, rots, next, selected, disabled, onSelect }: Props) {
  return (
    <div className="hand-area">
      <div className="next-strip" role="group" aria-label="다음에 나올 조각">
        <span className="next-label">다음</span>
        <div className="next-list">
          {next.map((type, i) => (
            <span
              key={i}
              className={i === 0 ? "next-item next-item-first" : "next-item"}
              aria-label={`다음 ${i + 1}번째 조각`}
            >
              <PieceIcon type={type} rot={0} />
            </span>
          ))}
        </div>
      </div>

      <div className="hand" role="group" aria-label="손패">
        {SLOTS.map((slot) => (
          <button
            key={slot}
            type="button"
            className={slot === selected ? "hand-slot hand-slot-selected" : "hand-slot"}
            aria-pressed={slot === selected}
            aria-label={`손패 ${slot + 1}번 조각`}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(slot)}
          >
            <span className="hand-key" aria-hidden="true">
              {slot + 1}
            </span>
            <PieceIcon type={hand[slot]} rot={rots[slot]} />
          </button>
        ))}
      </div>
    </div>
  );
}
