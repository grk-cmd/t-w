import { useState } from 'react';
import {
  BUG_ANS_MAX,
  BUG_KAKAO_MAX,
  BUG_STATUS,
  BUG_STATUSES,
  isOpen,
  type AnswerInput,
  type BugItem,
  type BugStatus,
  type BugVis,
} from '@/entities/bug-board';
import { errorMessage } from '@/shared/lib';
import { useToast } from '@/shared/ui';
import { askLogsHint } from '../model/answerPost';
import { useAnswerPost } from '../model/useAnswerPost';
import styles from './AnswerForm.module.css';

/** 답변 등록 — 글쓴이 우편함 알림까지 한 번에. 비공개 글엔 비공개 답변만. */
export function AnswerForm({ item, label }: { item: BugItem; label: string }) {
  const toast = useToast();
  const answer = useAnswerPost(item, label);
  const [text, setText] = useState('');
  const [kakao, setKakao] = useState('');
  const [vis, setVis] = useState<BugVis>(item.vis);
  const [status, setStatus] = useState<BugStatus | ''>('');
  const [askImages, setAskImages] = useState(false);
  const [askLogs, setAskLogs] = useState(false);
  const resolved = !isOpen(status || item.status);
  const prvOnly = item.vis === 'prv';

  const onSubmit = () => {
    const input: AnswerInput = {
      text,
      kakao,
      vis: prvOnly ? 'prv' : vis,
      ...(status ? { status } : {}),
      ...(answer.canAskImages && askImages ? { askImages: true } : {}),
      ...(answer.canAskLogs && askLogs && !resolved ? { askLogs: true } : {}),
    };
    const bad = answer.check(input);
    if (bad) return toast(bad);
    answer.mutate(input, {
      onSuccess: (r) => {
        if (!r.ok) return toast(r.reason);
        setText('');
        setKakao('');
        setStatus('');
        setAskImages(false);
        setAskLogs(false);
        toast('답변 등록 · 알림 발송');
      },
      onError: (e) => toast(errorMessage(e, '답변 등록 실패')),
    });
  };

  return (
    <div className={styles.form}>
      <textarea
        className={styles.text}
        rows={4}
        maxLength={BUG_ANS_MAX}
        placeholder="답변 내용"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <input
        type="text"
        maxLength={BUG_KAKAO_MAX}
        placeholder="오픈카톡 링크 (선택) — https://open.kakao.com/…"
        value={kakao}
        onChange={(e) => setKakao(e.target.value)}
      />
      {answer.canAskImages && (
        <label className={styles.ask}>
          <input type="checkbox" checked={askImages} onChange={(e) => setAskImages(e.target.checked)} />
          📎 사진 첨부 요청 <small className="soft">글쓴이가 다음 답글에 사진을 붙일 수 있어요</small>
        </label>
      )}
      {answer.canAskLogs && !item.notice && (
        <label className={styles.ask}>
          <input
            type="checkbox"
            checked={askLogs && !resolved}
            disabled={resolved}
            onChange={(e) => setAskLogs(e.target.checked)}
          />
          🩺 진단 기록 요청 <small className="soft">{askLogsHint(resolved, item.logsConsent)}</small>
        </label>
      )}
      <div className={styles.row}>
        <label>
          <input
            type="radio"
            name={`vis-${item.id}`}
            checked={!prvOnly && vis === 'pub'}
            disabled={prvOnly}
            onChange={() => setVis('pub')}
          />
          공개 답변
        </label>
        <label>
          <input
            type="radio"
            name={`vis-${item.id}`}
            checked={prvOnly || vis === 'prv'}
            onChange={() => setVis('prv')}
          />
          비공개 답변
        </label>
        {prvOnly && <small className="soft">비공개 글 — 비공개 답변만</small>}
        <select
          className={styles.status}
          aria-label="답변과 함께 바꿀 상태"
          value={status}
          onChange={(e) => setStatus(e.target.value as BugStatus | '')}
        >
          <option value="">상태 유지 ({BUG_STATUS[item.status]})</option>
          {BUG_STATUSES.filter((st) => st !== item.status).map((st) => (
            <option key={st} value={st}>
              → {BUG_STATUS[st]}
            </option>
          ))}
        </select>
        <button type="button" className="btn primary" disabled={answer.isPending} onClick={onSubmit}>
          {answer.isPending ? '등록 중…' : '답변 등록'}
        </button>
      </div>
    </div>
  );
}
