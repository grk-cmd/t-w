import { useState } from 'react';
import {
  BUG_CATS,
  BUG_STATUS,
  bugAuthorName,
  bugNoLabel,
  BugNoText,
  isStaffPost,
  needsAuthorLookup,
  StatusChip,
  useBugNo,
  useBugPost,
  type BugPost,
} from '@/entities/bug-board';
import { useUserName } from '@/entities/user';
import { ReportTodoButton, ReportTodos } from '@/features/admin-todo/edit-todo';
import { AnswerForm } from '@/features/bug-board/answer-post';
import { StatusButtons } from '@/features/bug-board/change-status';
import { DeleteAnswerButton } from '@/features/bug-board/delete-answer';
import { DeletePostButton } from '@/features/bug-board/delete-post';
import { LogRow } from '@/features/bug-board/download-log';
import { EditAnswerForm } from '@/features/bug-board/edit-answer';
import { EditPostForm } from '@/features/bug-board/edit-post';
import { StatusBoard } from '@/features/bug-board/status-board';
import { errorMessage, formatDate } from '@/shared/lib';
import { useModalDialog } from '@/shared/ui';
import styles from './BugPostDetail.module.css';

function Body({ post, onClose }: { post: BugPost; onClose: () => void }) {
  const { item, content, answers, board } = post;
  const bugNo = useBugNo(item);
  // 비공개 글은 목록 칸 이름이 «익명» 이라 글쓴이 코드로 닉네임 한 칸만 읽는다
  const nick = useUserName(item.code ?? '', needsAuthorLookup(item));
  // 작업 기록 · 확인 문구용 — 임시 번호면 «(임시)» 까지.
  const no = bugNoLabel(bugNo);
  const [editing, setEditing] = useState(false);
  // 고치는 중인 운영자 답변 — 한 번에 하나만.
  const [editingAns, setEditingAns] = useState<string | null>(null);

  return (
    <>
      <div className={styles.head}>
        <div className={styles.headText}>
          <h2>{content?.title || '(제목 없음)'}</h2>
          <p className="soft">
            <BugNoText value={bugNo} /> · {bugAuthorName(item, nick.data)}
            {isStaffPost(item) && <span title="운영진 글"> 🛡</span>} <span className="key">{item.code}</span>{' '}
            · {formatDate(item.ts)}
          </p>
        </div>
      </div>
      <div className={styles.badges}>
        <StatusChip status={item.status} />
        <span className={styles.badge}>{BUG_CATS[item.cat] ?? item.cat}</span>
        <span className={styles.badge}>
          {item.notice ? '📌 공지' : item.vis === 'pub' ? '공개' : '🔒 비공개'}
        </span>
        {item.vis === 'pub' && <span className={styles.badge}>👍 {item.likeN ?? 0}</span>}
        <span className={styles.badge}>답변 {item.ansN ?? 0}</span>
        {item.logsConsent !== undefined && !item.notice && (
          <span className={styles.badge}>🩺 진단 기록 {item.logsConsent ? '동의함' : '동의 안 함'}</span>
        )}
      </div>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h3>내용</h3>
          {!editing && (
            <button type="button" className="btn" onClick={() => setEditing(true)}>
              수정
            </button>
          )}
        </div>
        {editing ? (
          <EditPostForm item={item} content={content} label={no} onDone={() => setEditing(false)} />
        ) : content ? (
          <>
            <p className={styles.text}>{content.body}</p>
            {content.env && <p className="soft">환경 · {content.env}</p>}
          </>
        ) : (
          <p className="soft">내용 없음</p>
        )}
      </section>

      <section className={styles.section}>
        <h3>상태 변경</h3>
        <StatusButtons item={item} label={no} />
      </section>

      {board !== undefined && !item.notice && (
        <section className={styles.section}>
          <h3>📋 현황판</h3>
          <StatusBoard item={item} content={content} board={board} label={no} />
        </section>
      )}

      <section className={styles.section}>
        <h3>할 일</h3>
        <ReportTodos reportId={item.id} />
      </section>

      <section className={styles.section}>
        <h3>답변 · 답글 {answers.length}</h3>
        {answers.length === 0 && <p className="soft">답변 없음</p>}
        {answers.map((a) => {
          const key = `${a.byAuthor ? 'rep' : 'ans'}-${a.vis}-${a.id}`;
          return (
            <div key={key} className={a.byAuthor ? `${styles.answer} ${styles.authorAnswer}` : styles.answer}>
              <div className={styles.sectionHead}>
                <small className="soft">
                  {a.byAuthor ? '✍ 글쓴이 답글' : a.vis === 'pub' ? '공개' : '🔒 비공개'} ·{' '}
                  {formatDate(a.ts)}
                  {a.st && <> · 상태 → {BUG_STATUS[a.st]}</>}
                  {a.askImages && <> · 📎 사진 요청</>}
                  {a.askLogs && <> · 🩺 진단 기록 요청</>}
                </small>
                {!a.byAuthor && editingAns !== key && (
                  <span className={styles.answerActions}>
                    <button type="button" className="btn" onClick={() => setEditingAns(key)}>
                      수정
                    </button>
                    <DeleteAnswerButton postId={item.id} answer={a} label={no} />
                  </span>
                )}
              </div>
              {editingAns === key ? (
                <EditAnswerForm post={item} answer={a} label={no} onDone={() => setEditingAns(null)} />
              ) : (
                <>
                  <p className={styles.text}>{a.text}</p>
                  {a.kakao && (
                    <a href={a.kakao} target="_blank" rel="noreferrer">
                      💬 {a.kakao}
                    </a>
                  )}
                  {a.images && (
                    <div className={styles.images}>
                      {a.images.map((url, i) => (
                        <a key={url} href={url} target="_blank" rel="noreferrer" title="새 탭에서 원본 보기">
                          <img
                            src={url}
                            alt={`첨부 사진 ${i + 1}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                  {a.imagesExpired && <p className="soft">📎 보관 기간이 지나 사진을 지웠어요</p>}
                  {a.logs && (
                    <div className={styles.logs}>
                      {a.logs.map((log) => (
                        <LogRow key={log.id} postId={item.id} log={log} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </section>

      <section className={styles.section}>
        <h3>답변 등록</h3>
        <AnswerForm key={item.id} item={item} label={no} />
      </section>

      <section className={styles.section}>
        <h3>삭제</h3>
        <p className="soft">번호는 다시 쓰이지 않음 · 이미 보낸 우편함 알림은 남음</p>
        <DeletePostButton item={item} label={no} onDone={onClose} />
      </section>
    </>
  );
}

/** 오른쪽 패널 — 내용 · 답변(운영자 답변은 수정 · 삭제) · 상태 변경 · 답변 등록. 여는 동안만 그 글을 읽는다. */
export function BugPostDetail({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, error, isLoading } = useBugPost(id);
  const open = !!id;
  const { dialogProps } = useModalDialog({ open, onClose });

  return (
    <dialog {...dialogProps} className={styles.panel}>
      <div className={styles.close}>
        <button type="button" className="btn" onClick={onClose}>
          닫기
        </button>
        {open && data && (
          <ReportTodoButton key={data.item.id} item={data.item} title={data.content?.title ?? ''} />
        )}
      </div>
      {open && isLoading && <p className={`soft ${styles.pad}`}>불러오는 중…</p>}
      {open && error && (
        <p className={`msg err ${styles.pad}`}>{errorMessage(error, '제보 불러오기 실패')}</p>
      )}
      {open && !isLoading && !error && data === null && <p className={`soft ${styles.pad}`}>글 없음</p>}
      {open && data && <Body key={data.item.id} post={data} onClose={onClose} />}
    </dialog>
  );
}
