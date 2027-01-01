import { BUG_LOG_KIND, logSizeText, type BugLog } from '@/entities/bug-board';
import { errorMessage, formatDate } from '@/shared/lib';
import { useToast } from '@/shared/ui';
import { useDownloadLog } from '../model/useDownloadLog';
import styles from './LogRow.module.css';

/** 🩺 글쓴이가 보낸 기록 한 줄 — 종류 · 크기 · 기록된 때 · 올린 때 · 내려받기. */
export function LogRow({ postId, log }: { postId: string; log: BugLog }) {
  const toast = useToast();
  const download = useDownloadLog(postId, log);

  const onClick = () =>
    download.mutate(undefined, { onError: (e) => toast(errorMessage(e, '기록 받기 실패')) });

  return (
    <div className={styles.row}>
      <div>
        <p>
          🩺 {BUG_LOG_KIND[log.kind]} · {logSizeText(log.size)}
        </p>
        <small className="soft">
          기록된 때 {formatDate(log.from)} ~ {formatDate(log.to)}
          <br />
          올린 때 {formatDate(log.ts)}
        </small>
      </div>
      <button type="button" className="btn" disabled={download.isPending} onClick={onClick}>
        {download.isPending ? '받는 중…' : '내려받기'}
      </button>
    </div>
  );
}
