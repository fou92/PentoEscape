import type { GameAction } from "../game/reducer.ts";

type Props = {
  disabled: boolean;
  onAction: (action: GameAction) => void;
};

const BUTTONS: { label: string; hint: string; name: string; action: GameAction; primary?: boolean }[] = [
  { label: "⟲", hint: "Q", name: "반시계 방향으로 회전", action: { type: "rotate", dir: -1 } },
  { label: "◀", hint: "A", name: "왼쪽으로 한 칸", action: { type: "nudge", dir: -1 } },
  { label: "드롭", hint: "Space", name: "드롭", action: { type: "drop" }, primary: true },
  { label: "▶", hint: "D", name: "오른쪽으로 한 칸", action: { type: "nudge", dir: 1 } },
  { label: "⟳", hint: "W", name: "시계 방향으로 회전", action: { type: "rotate", dir: 1 } },
];

// 화면 버튼. 터치만으로 회전, 한 칸 이동, 드롭을 할 수 있게 한다. 마우스로 눌러도 된다.
export function TouchControls({ disabled, onAction }: Props) {
  return (
    <div className="controls" role="group" aria-label="조작">
      {BUTTONS.map((button) => (
        <button
          key={button.name}
          type="button"
          className={button.primary ? "control control-primary" : "control"}
          aria-label={button.name}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onAction(button.action)}
        >
          <span className="control-label" aria-hidden="true">
            {button.label}
          </span>
          <span className="control-hint" aria-hidden="true">
            {button.hint}
          </span>
        </button>
      ))}
    </div>
  );
}
