type Props = {
  title: string;
  text?: string;
  /** 버튼이 있으면 그 이름과 눌렀을 때 할 일. */
  action?: { label: string; onClick: () => void };
};

// 판이 없을 때 방 자리에 보여 주는 안내: 판을 받는 중, 연결 실패, 새로 고침 안내.
export function Notice({ title, text, action }: Props) {
  return (
    <div className="notice" role="status">
      <div className="overlay-card">
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        {action && (
          <div className="overlay-actions">
            <button type="button" className="button button-primary" onClick={action.onClick}>
              {action.label}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
