import { useState } from 'react';
import { BOARD_BODY_MAX, BUG_TITLE_MAX, type BoardInput } from '@/entities/bug-board';
import { useToast } from '@/shared/ui';
import { checkBoard } from '../model/statusBoard';
import { SignalButtons } from './SignalButtons';
import styles from './StatusBoard.module.css';

/** 현황판에 보일 제목 · 내용 · 신호 적기. */
export function BoardForm({
  first,
  isPrivate,
  isNew,
  busy,
  stale,
  onSave,
  onCancel,
}: {
  first: BoardInput;
  isPrivate: boolean;
  isNew: boolean;
  busy: boolean;
  stale: boolean;
  onSave: (input: BoardInput) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [input, setInput] = useState(first);

  const save = () => {
    const bad = checkBoard(input);
    if (bad) return toast(bad);
    onSave(input);
  };

  return (
    <div className={styles.form}>
      {isPrivate && (
        <p className="soft">🔒 비공개 제보예요. 현황판은 모두가 보니 누구인지 알 수 있는 내용은 빼 주세요.</p>
      )}
      <label className={styles.field}>
        <span className="soft">제목 ({BUG_TITLE_MAX}자)</span>
        <input
          type="text"
          maxLength={BUG_TITLE_MAX}
          value={input.title}
          onChange={(e) => setInput({ ...input, title: e.target.value })}
        />
      </label>
      <label className={styles.field}>
        <span className="soft">내용 ({BOARD_BODY_MAX}자)</span>
        <textarea
          rows={5}
          maxLength={BOARD_BODY_MAX}
          value={input.body}
          onChange={(e) => setInput({ ...input, body: e.target.value })}
        />
      </label>
      <span className="soft">신호</span>
      <SignalButtons
        value={input.signal}
        disabled={busy}
        onPick={(signal) => setInput({ ...input, signal })}
      />
      {stale && (
        <p className="msg err">
          그 사이 다른 곳에서 현황판을 바꿨어요. 취소하면 바뀐 내용이 보여요. 적은 글은 먼저 복사해 두세요.
        </p>
      )}
      <div className={styles.buttons}>
        <button type="button" className="btn primary" disabled={busy || stale} onClick={save}>
          {busy ? '저장 중…' : isNew ? '현황판에 올리기' : '저장'}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={onCancel}>
          취소
        </button>
      </div>
    </div>
  );
}
