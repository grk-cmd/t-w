import { useState } from 'react';
import {
  BUG_SIGNAL,
  type BoardEntry,
  type BoardInput,
  type BugContent,
  type BugItem,
} from '@/entities/bug-board';
import { useEnv, withProdMark } from '@/shared/api';
import { errorMessage, formatDate } from '@/shared/lib';
import { useToast } from '@/shared/ui';
import { canPost, firstInput, isStale } from '../model/statusBoard';
import { useStatusBoard } from '../model/useStatusBoard';
import { BoardForm } from './BoardForm';
import { SignalButtons } from './SignalButtons';
import styles from './StatusBoard.module.css';

/** 채택해서 현황판에 올리고, 올린 뒤에는 신호 바꾸기 · 수정 · 내리기. */
export function StatusBoard({
  item,
  content,
  board,
  label,
}: {
  item: BugItem;
  content: BugContent | null;
  board: BoardEntry | null;
  label: string;
}) {
  const env = useEnv();
  const toast = useToast();
  const { put, remove } = useStatusBoard(item, label);
  // 적는 중이면 폼을 열 때 본 글
  const [editing, setEditing] = useState<{ base: BoardEntry | null } | null>(null);
  const busy = put.isPending || remove.isPending;

  const save = (base: BoardEntry | null, input: BoardInput, done: string) =>
    put.mutate(
      { base, input },
      {
        onSuccess: () => {
          toast(done);
          setEditing(null);
        },
        onError: (e) => toast(errorMessage(e, '현황판 저장 실패')),
      },
    );

  const onRemove = (base: BoardEntry) => {
    if (!confirm(withProdMark(env, `${label} 제보를 현황판에서 내릴까요? 적은 제목 · 내용은 지워져요.`)))
      return;
    remove.mutate(base, {
      onSuccess: () => toast('현황판에서 내렸어요'),
      onError: (e) => toast(errorMessage(e, '현황판에서 내리기 실패')),
    });
  };

  if (editing) {
    const { base } = editing;
    return (
      <BoardForm
        first={firstInput(item, content, base)}
        isPrivate={item.vis === 'prv'}
        isNew={!base}
        busy={busy}
        // 내 저장 결과가 먼저 다시 와도 «다른 곳에서 바꿈» 으로 보지 않게 — 저장 중 겹침은 서버가 409 로 알린다
        stale={!busy && isStale(base, board)}
        onSave={(input) => save(base, input, base ? '현황판 글을 고쳤어요' : '현황판에 올렸어요')}
        onCancel={() => setEditing(null)}
      />
    );
  }
  if (!board) {
    return canPost(item) ? (
      <>
        <p className="soft">아직 현황판에 없는 제보</p>
        <button type="button" className="btn primary" onClick={() => setEditing({ base: null })}>
          채택
        </button>
      </>
    ) : (
      <p className="soft">수정 완료 · 재현 안 됨 제보는 현황판에 올리지 않아요</p>
    );
  }
  return (
    <div className={styles.form}>
      <strong>{board.title}</strong>
      <p className={styles.text}>{board.body}</p>
      <p className="soft">현황판에 올라가 있음 · {formatDate(board.postedAt)}부터</p>
      <span className="soft">신호</span>
      <SignalButtons
        value={board.signal}
        disabled={busy}
        onPick={(signal) =>
          save(board, { title: board.title, body: board.body, signal }, `신호 변경: ${BUG_SIGNAL[signal]}`)
        }
      />
      <div className={styles.buttons}>
        <button type="button" className="btn" disabled={busy} onClick={() => setEditing({ base: board })}>
          수정
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => onRemove(board)}>
          내리기
        </button>
      </div>
      <small className="soft">
        업데이트를 내보낸 뒤 상태를 «수정 완료»로 바꾸면 현황판에서 저절로 내려가요.
      </small>
    </div>
  );
}
