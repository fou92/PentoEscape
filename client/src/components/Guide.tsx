import { useEffect, useRef } from "react";

type Props = {
  /** 터치 기기면 터치 조작으로 안내한다. */
  touch: boolean;
  /** 닫았을 때. 버튼, Esc 키 모두 여기로 온다. */
  onClose: () => void;
};

type Part = string | { key: string };
/** 한 가지 조작과 그 방법들. 방법 하나는 줄이 바뀌어도 중간에서 끊기지 않는다. */
type Row = { action: string; ways: Part[][] };

const key = (name: string) => ({ key: name });

const KEYBOARD: Row[] = [
  { action: "위치", ways: [["마우스를 방 위에서 움직이기"], [key("A"), key("D"), "로 한 칸씩"]] },
  { action: "회전", ways: [[key("W"), "시계 방향"], [key("Q"), "반시계 방향"], ["또는 마우스 휠"]] },
  { action: "드롭", ways: [[key("Space"), "또는 클릭"]] },
  { action: "조각 고르기", ways: [[key("1"), key("2"), key("3"), "또는 손패 클릭"]] },
];

const TOUCH: Row[] = [
  { action: "위치", ways: [["방에서 놓을 열을 탭"], ["◀ ▶ 버튼으로 한 칸씩"]] },
  { action: "회전", ways: [["⟲ ⟳ 버튼"]] },
  { action: "드롭", ways: [["드롭 버튼"]] },
  { action: "조각 고르기", ways: [["손패의 조각을 탭"]] },
];

// 처음 온 플레이어의 첫 판에서 목표와 조작을 알려 준다(FR-022).
// 브라우저의 모달 대화 상자(<dialog>)를 쓴다. 열려 있는 동안 뒤의 화면은 눌리지 않고, Esc로 닫힌다.
export function Guide({ touch, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    // 개발 모드(StrictMode)는 이 효과를 두 번 돌린다. 이미 열려 있으면 다시 열지 않는다.
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const rows = touch ? TOUCH : KEYBOARD;

  return (
    <dialog ref={dialogRef} className="guide" aria-labelledby="guide-title" onClose={onClose}>
      <h2 id="guide-title">캐릭터를 출구로 보내세요</h2>
      <p>
        조각을 쌓아 <strong>한 칸 높이의 계단</strong>을 만들면 캐릭터가 스스로 올라갑니다. 캐릭터가{" "}
        <span className="guide-exit">출구</span>에 닿으면 탈출입니다.
      </p>
      <p>출구를 조각으로 덮으면 실패합니다.</p>

      <dl className="guide-controls">
        {rows.map((row) => (
          <div key={row.action} className="guide-row">
            <dt>{row.action}</dt>
            <dd>
              {row.ways.map((way, i) => (
                <span key={i} className="guide-way">
                  {way.map((part, j) =>
                    typeof part === "string" ? <span key={j}>{part}</span> : <kbd key={j}>{part.key}</kbd>,
                  )}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>

      <form method="dialog" className="overlay-actions">
        <button type="submit" className="button button-primary" autoFocus>
          시작
        </button>
      </form>
    </dialog>
  );
}
