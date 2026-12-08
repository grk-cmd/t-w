import { useState } from 'react';
import { useEnv, withProdMark } from '@/shared/api';
import { errorMessage, kstMinuteLabel } from '@/shared/lib';
import {
  REVOKE_SINCE_DEFAULT,
  revokeAllLabel,
  revokeAllTarget,
  type GrantScope,
  type RevokeTarget,
} from '../model/grantInvites';
import { useCountAllTargets, useRevokeInvites } from '../model/useGrantInvites';
import { InviteDialog } from './InviteDialog';
import styles from './InviteDialog.module.css';

// 되돌릴 수 없는 일이라 전체 회수는 한 번 더 손으로 적게 한다. 선택 회수는 고른 사람이 화면에 보이니 묻지 않는다.
const CONFIRM_WORD = '전체 회수';

interface Props {
  scope: GrantScope;
  uids: string[];
  /** 대상 수를 누를 때 센다(전체). 못 읽으면 던진다. */
  countAll?: () => Promise<number>;
  /** 회수를 마치고 창을 닫을 때 — 선택 회수는 선택을 비운다. */
  onDone?: () => void;
}

function RevokeInvitesButton({ scope, uids, countAll, onDone }: Props) {
  const env = useEnv();
  const revoke = useRevokeInvites();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  // 창을 연 순간의 대상 — 도는 중에 선택이 바뀌어도 진행 표시가 흔들리지 않게.
  const [targets, setTargets] = useState<string[]>([]);
  // 전체 대상 수 — null = 못 읽음(대상 0명과 다르다), 이때는 회수를 막는다.
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  // 전체 회수의 «이 시각 이후 가입자만» 칸(서울 시각) — 비우면 전체. 틀린 값이면 target 이 null 이라 단추를 막는다.
  const [since, setSince] = useState(REVOKE_SINCE_DEFAULT);
  const sinceTarget = revokeAllTarget(since);
  // 창을 연 순간의 전체 회수 대상 — 창이 떠 있는 동안 칸이 바뀌어도 확인한 대로 보낸다.
  const [allTarget, setAllTarget] = useState<RevokeTarget>({ kind: 'all' });
  const all = scope === 'all';
  const joinedSince = all && allTarget.kind === 'all' ? allTarget.joinedSince : undefined;

  const show = async () => {
    if (all) {
      if (!sinceTarget) return;
      setAllTarget(sinceTarget);
    }
    setTyped('');
    revoke.reset();
    setLoadError(null);
    if (countAll) {
      setLoading(true);
      try {
        setTotal(await countAll());
      } catch (e) {
        setTotal(null);
        setLoadError(e);
      } finally {
        setLoading(false);
      }
    } else {
      setTargets(uids);
      setTotal(uids.length);
    }
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    if (revoke.data) onDone?.();
  };

  const r = revoke.data;
  const running = revoke.isPending;
  const ready = !running && total !== null && total !== 0 && (!all || typed.trim() === CONFIRM_WORD);

  return (
    <>
      <div className={styles.revokeRow}>
        {all && (
          <label className={styles.since}>
            <small className="soft">이 시각 이후 가입자만(KST · 비우면 전체)</small>
            <input
              type="datetime-local"
              value={since}
              disabled={loading || running}
              onChange={(e) => setSince(e.target.value)}
            />
          </label>
        )}
        <button
          type="button"
          className={all ? 'btn danger' : 'btn'}
          disabled={loading || (!countAll && !uids.length) || (all && !sinceTarget)}
          onClick={() => void show()}
        >
          {all ? (loading ? '대상 읽는 중…' : '전체 초대권 회수') : `선택 초대권 회수 (${uids.length})`}
        </button>
      </div>
      <InviteDialog
        open={open}
        title={withProdMark(
          env,
          joinedSince
            ? '가입 시각 이후 사용자 초대권 회수'
            : all
              ? '전체 사용자 초대권 회수'
              : `선택한 ${total}명 초대권 회수`,
        )}
        locked={running}
        onClose={close}
      >
        {joinedSince ? (
          <p>
            <b>{kstMinuteLabel(joinedSince)} 이후</b> 가입자의 남은 초대권을 <b>0장</b>으로 바꿔요. 그 전에
            가입한 사람은 그대로예요(가입자 전체 {total === null ? '못 읽음' : `${total}명`} 중 서버가
            골라요).
          </p>
        ) : (
          <p>
            {all && <b>가입 시각을 고르지 않아 전체 회수예요. </b>}
            대상 <b>{total === null ? '못 읽음' : `${total}명`}</b>의 남은 초대권을 <b>0장</b>으로 바꿔요.
          </p>
        )}
        <ul className={styles.rules}>
          <li>
            <span className="soft">1장 이상</span>0장으로
          </li>
          <li>
            <span className="soft">0장 · 정보 없음</span>건너뜀
          </li>
          <li>
            <span className="soft">마이너스</span>그대로 둠 (빚은 지우지 않아요)
          </li>
        </ul>
        <p className="soft">
          <small>
            이미 만든 초대 코드는 그대로 쓸 수 있어요. 되돌리기는 없어서, 다시 주려면 초대권 지급을 써요.
          </small>
        </p>
        {all && !r && (
          <div className="field">
            <input
              type="text"
              placeholder={`«${CONFIRM_WORD}» 입력`}
              value={typed}
              disabled={running}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
        )}
        {revoke.progress && (
          <>
            <progress
              className={styles.progress}
              value={revoke.progress.done}
              max={revoke.progress.total || 1}
            />
            <small className="soft">
              {revoke.progress.done} / {revoke.progress.total}명 처리
            </small>
          </>
        )}
        {r && (
          <p className="msg">
            {r.stopped ? '멈춤 · ' : '완료 · '}
            대상 {r.total}명 중 {r.revoked}명에게서 {r.taken}장 회수 · {r.skipped}명 건너뜀
            {r.failed ? ` · ${r.failed}명 실패` : ''}
          </p>
        )}
        {!!loadError && <p className="msg err">{errorMessage(loadError, '대상 사용자를 읽지 못했어요')}</p>}
        {revoke.error && <p className="msg err">{errorMessage(revoke.error, '회수를 시작하지 못했어요')}</p>}
        <div className={styles.actions}>
          {running ? (
            <button type="button" className="btn" onClick={revoke.stop}>
              멈추기
            </button>
          ) : (
            <button type="button" className="btn" onClick={close}>
              닫기
            </button>
          )}
          {!r && (
            <button
              type="button"
              className={`btn ${styles.dangerFill}`}
              disabled={!ready}
              onClick={() => revoke.mutate({ target: all ? allTarget : { kind: 'picked', uids: targets } })}
            >
              {revokeAllLabel(total, running, joinedSince)}
            </button>
          )}
        </div>
      </InviteDialog>
    </>
  );
}

const NO_UIDS: string[] = [];

export function RevokeInvitesAllButton() {
  return <RevokeInvitesButton scope="all" uids={NO_UIDS} countAll={useCountAllTargets()} />;
}

export function RevokeInvitesSelectedButton({ uids, onDone }: { uids: string[]; onDone: () => void }) {
  return <RevokeInvitesButton scope="selected" uids={uids} onDone={onDone} />;
}
