import { BUG_SIGNAL, BUG_SIGNALS, type BugSignal } from '@/entities/bug-board';
import styles from './StatusBoard.module.css';

/** 신호 고르기 — 지금 신호 버튼은 눌린 채로. */
export function SignalButtons({
  value,
  disabled,
  onPick,
}: {
  value: BugSignal;
  disabled: boolean;
  onPick: (signal: BugSignal) => void;
}) {
  return (
    <div className={styles.buttons} role="group" aria-label="신호">
      {BUG_SIGNALS.map((s) => (
        <button
          key={s}
          type="button"
          className={s === value ? 'btn primary' : 'btn'}
          aria-pressed={s === value}
          disabled={disabled}
          onClick={() => s !== value && onPick(s)}
        >
          <span className={`${styles.dot} ${styles[s]}`} aria-hidden="true" />
          {BUG_SIGNAL[s]}
        </button>
      ))}
    </div>
  );
}
