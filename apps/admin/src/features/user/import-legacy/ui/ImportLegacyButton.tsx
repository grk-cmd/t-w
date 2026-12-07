import { useState } from 'react';
import { useEnv, withProdMark } from '@/shared/api';
import { ADMIN_MEMO_MAX, formatDate } from '@/shared/lib';
import { PersonName, useModalDialog, useToast } from '@/shared/ui';
import {
  importErrorText,
  importState,
  loginText,
  STATE_TEXT,
  type LegacyAccount,
} from '../model/importLegacy';
import { useImportLegacy, type ImportLegacyCalls } from '../model/useImportLegacy';
import styles from './ImportLegacy.module.css';

interface Props {
  /** 옮긴 뒤 — 목록을 다시 읽고 그 사람의 상세를 여는 데 쓴다. */
  onImported: (userCode: string) => void;
}

const day = (ms: number | null) => (ms === null ? '기록 없음' : formatDate(ms));

function Legacy({ code, a }: { code: string; a: LegacyAccount }) {
  return (
    <dl className={styles.who}>
      <dt>이름</dt>
      <dd>
        <PersonName name={a.name} />
      </dd>
      <dt>친구 코드</dt>
      <dd>
        <code className="key">{a.friendCode ?? '—'}</code>
      </dd>
      <dt>사용자 코드</dt>
      <dd>
        <code className="key">{code}</code>
      </dd>
      <dt>가입</dt>
      <dd>{day(a.joinedAt)}</dd>
      <dt>마지막 접속</dt>
      <dd>{day(a.lastSeenAt)}</dd>
      <dt>로그인 수단</dt>
      <dd>{loginText(a)}</dd>
    </dl>
  );
}

function Body({ calls: { preview, run } }: { calls: ImportLegacyCalls }) {
  const env = useEnv();
  const [input, setInput] = useState('');
  // 미리 본 코드 — 옮기기는 입력칸이 아니라 확인한 이 코드로만 보낸다.
  const [looked, setLooked] = useState('');
  const [memo, setMemo] = useState('');
  const p = preview.data;
  const state = p ? importState(p) : null;

  const look = () => {
    const code = input.trim();
    run.reset();
    setLooked(code);
    preview.mutate(code);
  };
  const edit = (next: string) => {
    setInput(next);
    // 코드를 고치면 앞 미리 보기는 다른 사람 것이다 — 지운다.
    preview.reset();
    run.reset();
  };

  return (
    <>
      <p className="soft">
        서버로 옮길 때 빠진 옛 계정(옮기기 전부터 접속하지 않던 사람)을 한 명씩 옮겨요. 서버가 옛 DB 에서 직접
        읽어 옮기고, 이미 서버에 있는 계정은 덮어쓰지 않아요.
      </p>
      <form
        className={styles.line}
        onSubmit={(e) => {
          e.preventDefault();
          look();
        }}
      >
        <input
          type="text"
          aria-label="사용자 코드"
          placeholder="사용자 코드(u…)"
          autoComplete="off"
          value={input}
          // 옮기는 중엔 고치지 못한다 — 고치면 진행 중인 옮기기의 결과를 잃는다
          disabled={run.isPending}
          onChange={(e) => edit(e.target.value)}
        />
        <button type="submit" className="btn" disabled={!input.trim() || preview.isPending || run.isPending}>
          {preview.isPending ? '확인 중…' : '옛 DB 에서 찾기'}
        </button>
      </form>
      {preview.error && (
        <p className="msg err">{importErrorText(preview.error, '옛 계정을 확인하지 못했어요')}</p>
      )}
      {state && state !== 'ready' && <p className="msg">{STATE_TEXT[state]}</p>}
      {state === 'ready' && p?.legacy && (
        <>
          <Legacy code={looked} a={p.legacy} />
          <form
            className={styles.confirm}
            onSubmit={(e) => {
              e.preventDefault();
              run.mutate({ code: looked, memo });
            }}
          >
            <label>
              메모(왜 옮기나 — 작업 기록에 남아요)
              <input
                type="text"
                aria-label="메모"
                placeholder="B-1207-1 · 오픈채팅 12/7 · 비밀번호 문의"
                autoComplete="off"
                required
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
              />
              {/* 글자 수 힌트 — 서버 한도(1~60자)를 막지 않고 알려 주기만 한다. */}
              <small className="soft">
                {memo.length}/{ADMIN_MEMO_MAX}
              </small>
            </label>
            <button type="submit" className="btn" disabled={!memo.trim() || run.isPending}>
              {run.isPending ? '옮기는 중…' : withProdMark(env, '서버로 옮기기')}
            </button>
          </form>
        </>
      )}
      {run.error && <p className="msg err">{importErrorText(run.error, '옛 계정을 옮기지 못했어요')}</p>}
    </>
  );
}

export function ImportLegacyButton({ onImported }: Props) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  // 옮긴 뒤 할 일은 요청 쪽(useMutation)에 건다 — 창 안쪽이 다시 그려지거나 사라져도 서버가 옮긴 결과를 잃지 않는다.
  const calls = useImportLegacy((userCode) => {
    toast('옛 계정을 서버로 옮겼어요 — 작업 기록에 남겼어요');
    close();
    onImported(userCode);
  });
  const moving = calls.run.isPending;
  const { dialogProps } = useModalDialog({ open, onClose: close, locked: moving });
  // 열 때마다 새로 — 지난번 미리 보기 · 실패 글이 남지 않게(메모 · 입력칸은 Body 가 새로 생기며 비워진다).
  const show = () => {
    calls.preview.reset();
    calls.run.reset();
    setOpen(true);
  };

  return (
    <>
      <button type="button" className="btn" onClick={show}>
        옛 계정 옮기기
      </button>
      <dialog {...dialogProps} className={styles.dialog} aria-label="옛 계정 옮기기">
        <div className={styles.head}>
          <h2>옛 계정 옮기기</h2>
          <button type="button" className="btn" disabled={moving} onClick={close}>
            닫기
          </button>
        </div>
        {open && <Body calls={calls} />}
      </dialog>
    </>
  );
}
