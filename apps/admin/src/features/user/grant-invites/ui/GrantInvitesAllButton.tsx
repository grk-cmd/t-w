import { useState } from 'react';
import { useEnv, withProdMark } from '@/shared/api';
import { errorMessage, kstMinuteLabel } from '@/shared/lib';
import { GRANT_BEFORE_READY, grantAllLabel, grantAllTarget, type InviteTarget } from '../model/grantInvites';
import { useCountAllTargets, useGrantInvitesAll } from '../model/useGrantInvites';
import { CountStepper, InviteDialog } from './InviteDialog';
import styles from './InviteDialog.module.css';

// 사용자 수만큼 쓰는 일이라 한 번 더 손으로 적게 한다.
const CONFIRM_WORD = '전체 지급';

export function GrantInvitesAllButton() {
  const env = useEnv();
  // 대상 수는 단추를 눌렀을 때만 받는다 — 화면을 열기만 해서 받지 않게.
  const countAll = useCountAllTargets();
  // null = 못 읽음(대상 0명과 다르다) — 이때는 지급을 막는다.
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const grant = useGrantInvitesAll();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(1);
  const [typed, setTyped] = useState('');
  // «이 시각 이전 가입자만» 칸(서울 시각) — 비우면 전체. 틀린 값이면 target 이 null 이라 단추를 막는다.
  const [before, setBefore] = useState('');
  const beforeTarget = grantAllTarget(before);
  // 창을 연 순간의 지급 대상 — 창이 떠 있는 동안 칸이 바뀌어도 확인한 대로 보낸다.
  const [target, setTarget] = useState<InviteTarget>({ kind: 'all' });
  const joinedBefore = target.kind === 'all' ? target.joinedBefore : undefined;

  const show = async () => {
    if (!beforeTarget) return;
    setTarget(beforeTarget);
    setCount(1);
    setTyped('');
    grant.reset();
    setLoadError(null);
    setLoading(true);
    try {
      setTotal(await countAll());
    } catch (e) {
      setTotal(null);
      setLoadError(e);
    } finally {
      setLoading(false);
    }
    setOpen(true);
  };

  const r = grant.data;
  const running = grant.isPending;

  return (
    <>
      <div className={styles.revokeRow}>
        <label className={styles.since}>
          <small className="soft">
            {GRANT_BEFORE_READY
              ? '이 시각 이전 가입자만(KST · 비우면 전체)'
              : '이 시각 이전 가입자만 — 서버 준비 중이라 아직 쓸 수 없어요'}
          </small>
          <input
            type="datetime-local"
            value={before}
            disabled={!GRANT_BEFORE_READY || loading || running}
            onChange={(e) => setBefore(e.target.value)}
          />
        </label>
        <button type="button" className="btn" disabled={loading || !beforeTarget} onClick={() => void show()}>
          {loading ? '대상 읽는 중…' : '전체 초대권 지급'}
        </button>
      </div>
      <InviteDialog
        open={open}
        title={withProdMark(
          env,
          joinedBefore ? '가입 시각 이전 사용자에게 초대권 지급' : '전체 사용자에게 초대권 지급',
        )}
        locked={running}
        onClose={() => setOpen(false)}
      >
        {joinedBefore ? (
          <p>
            <b>{kstMinuteLabel(joinedBefore)} 이전</b> 가입자에게만 줘요. 그 시각부터 가입한 사람은
            그대로예요(가입자 전체 {total === null ? '못 읽음' : `${total}명`} 중 서버가 골라요).{' '}
            <span className="soft">· 초대 정보가 없는 계정 · 이미 999장인 계정은 빼고 줘요</span>
          </p>
        ) : (
          <p>
            대상 <b>{total === null ? '못 읽음' : `${total}명`}</b>{' '}
            <span className="soft">· 초대 정보가 없는 계정 · 이미 999장인 계정은 빼고 줘요</span>
          </p>
        )}
        <CountStepper value={count} onChange={setCount} />
        {!r && (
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
        {grant.progress && (
          <>
            <progress
              className={styles.progress}
              value={grant.progress.done}
              max={grant.progress.total || 1}
            />
            <small className="soft">
              {grant.progress.done} / {grant.progress.total}명 처리
            </small>
          </>
        )}
        {r && (
          <p className="msg">
            {r.stopped ? '멈춤 · ' : '완료 · '}
            {r.granted}명 지급{r.skipped === null ? '' : ` · ${r.skipped}명 건너뜀`}
            {r.failed ? ` · ${r.failed}명 실패` : ''}
          </p>
        )}
        {!!loadError && <p className="msg err">{errorMessage(loadError, '대상 사용자를 읽지 못했어요')}</p>}
        {grant.error && (
          <p className="msg err">{errorMessage(grant.error, '전체 지급을 시작하지 못했어요')}</p>
        )}
        <div className={styles.actions}>
          {running ? (
            <button type="button" className="btn" onClick={grant.stop}>
              멈추기
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              닫기
            </button>
          )}
          {!r && (
            <button
              type="button"
              className="btn primary"
              disabled={running || total === null || total === 0 || typed.trim() !== CONFIRM_WORD}
              onClick={() => grant.mutate({ target, count })}
            >
              {grantAllLabel(total, count, running, joinedBefore)}
            </button>
          )}
        </div>
      </InviteDialog>
    </>
  );
}
