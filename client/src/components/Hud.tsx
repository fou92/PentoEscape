type Props = {
  placed: number;
  onNewRun: () => void;
};

// 항상 보이는 정보: 놓은 조각 수와 새 판 버튼.
export function Hud({ placed, onNewRun }: Props) {
  return (
    <header className="hud">
      <h1 className="hud-title">펜토 이스케이프</h1>
      <p className="hud-count">
        놓은 조각 <strong>{placed}</strong>
      </p>
      <button type="button" className="button" onMouseDown={(event) => event.preventDefault()} onClick={onNewRun}>
        새 판
      </button>
    </header>
  );
}
