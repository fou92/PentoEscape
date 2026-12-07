import { orientation } from "../../../shared/src/pieces.ts";
import type { Rot, Slot } from "../../../shared/src/types.ts";
import { pieceColor } from "./pieceColor.ts";

type Props = {
  hand: readonly number[];
  rots: readonly Rot[];
  selected: Slot;
  disabled: boolean;
  onSelect: (slot: Slot) => void;
};

const SLOTS: Slot[] = [0, 1, 2];

// 손패의 조각 3개. 누르거나 1·2·3 키로 고른다.
export function Hand({ hand, rots, selected, disabled, onSelect }: Props) {
  return (
    <div className="hand" role="group" aria-label="손패">
      {SLOTS.map((slot) => {
        const shape = orientation(hand[slot], rots[slot]);
        // 조각을 5×5 칸의 가운데에 그린다.
        const offsetX = (5 - shape.width) / 2;
        const offsetY = (5 - shape.height) / 2;
        return (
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
            <svg viewBox="0 0 5 5" aria-hidden="true">
              {shape.cells.map(([dx, dy]) => (
                <rect
                  key={`${dx},${dy}`}
                  x={offsetX + dx + 0.05}
                  y={offsetY + dy + 0.05}
                  width={0.9}
                  height={0.9}
                  rx={0.14}
                  fill={pieceColor(hand[slot])}
                />
              ))}
            </svg>
          </button>
        );
      })}
    </div>
  );
}
