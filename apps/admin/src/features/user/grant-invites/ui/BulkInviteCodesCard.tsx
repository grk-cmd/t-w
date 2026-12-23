import { useEffect, useMemo, useRef, useState } from 'react';
import { useEnv, withProdMark } from '@/shared/api';
import { errorMessage, usePaging } from '@/shared/lib';
import { downloadBytes, readSheetFile, writeXlsx, type Grid } from '@/shared/sheet';
import { Pager, useToast } from '@/shared/ui';
import {
  attachCodes,
  CODE_HEAD,
  CODE_SHEET_MAX_ROWS,
  CODE_TEMPLATE,
  codeFileName,
  codeResultGrid,
  mapCodeSheet,
  rowsToMake,
  type CodeRow,
  type CodeRowStatus,
  type CodeSheet,
} from '../model/codeSheet';
import { useCreateManyInviteCodes } from '../model/useGrantInvites';
import styles from './BulkInviteCodesCard.module.css';

const LABEL: Record<CodeRowStatus, string> = {
  make: '만들 줄',
  has: '코드 있음',
  noemail: '✗ 이메일 없음',
  bademail: '✗ 이메일 모양 아님',
  dup: '✗ 같은 이메일',
};

/** 결과 파일 — 원본 줄에 «초대 코드» 칸을 붙여 내려받는다. */
async function download(file: { name: string; grid: Grid }, sheet: CodeSheet, rows: readonly CodeRow[]) {
  downloadBytes(
    await writeXlsx(codeResultGrid(file.grid, sheet, rows), '초대 코드'),
    codeFileName(file.name),
  );
}

type Phase = 'idle' | 'reading' | 'preview' | 'running' | 'done';
const IDLE_INFO = '.xlsx · .csv';

// 엑셀(이메일 · 닉네임)을 올리면 줄마다 한 명짜리 초대 코드를 만들어 «초대 코드» 칸을 붙인 파일로 돌려준다.
export function BulkInviteCodesCard() {
  const env = useEnv();
  const toast = useToast();
  const create = useCreateManyInviteCodes();
  const fileInput = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>('idle');
  const [info, setInfo] = useState(IDLE_INFO);
  const [file, setFile] = useState<{ name: string; grid: Grid } | null>(null);
  const [dupFirst, setDupFirst] = useState(true);
  const [failed, setFailed] = useState('');
  const [saved, setSaved] = useState(false);

  const sheet = useMemo(() => (file ? mapCodeSheet(file.grid, { dupFirst }) : null), [file, dupFirst]);
  // 만든 코드는 «만들 줄» 에 앞에서부터 붙는다 — 멈추거나 실패해도 받은 만큼은 줄에 남는다.
  const rows = useMemo(() => (sheet ? attachCodes(sheet.rows, create.codes) : []), [sheet, create.codes]);
  const todo = sheet ? rowsToMake(sheet.rows).length : 0;
  const left = rowsToMake(rows).length;
  const skipped = rows.filter((r) => r.st !== 'make' && r.st !== 'has').length;
  const paging = usePaging(rows, 'bulkInviteCodes');
  const busy = phase === 'reading' || phase === 'running';

  // 만든 코드를 아직 파일로 못 받았다 — 이 동안 창을 닫으면 «어느 이메일에 어느 코드» 짝을 잃는다.
  const unsaved = create.codes.length > 0 && !saved;
  useEffect(() => {
    if (phase !== 'running' && !unsaved) return;
    const ask = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = ''; // 옛 브라우저는 이 값이 있어야 묻는다
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [phase, unsaved]);

  // 관리자 안에서 다른 페이지로 옮기면 이 카드가 사라진다(만들기는 훅이 멈춘다) — 아직 못 받은 코드를 결과 파일로 내려 준다.
  // 진행 중이던 묶음은 떠난 뒤에 끝나므로, 만들기가 끝나기를 기다렸다가 그때까지 만든 코드 전부로 쓴다.
  const latest = useRef({ file, sheet, saved });
  useEffect(() => {
    latest.current = { file, sheet, saved };
  });
  const running = useRef<Promise<unknown> | null>(null);
  const { made } = create;
  useEffect(
    () => () => {
      const last = latest.current;
      const finish = () => {
        if (last.saved || !last.file || !last.sheet || !made.current.length) return;
        void download(last.file, last.sheet, attachCodes(last.sheet.rows, made.current)).catch(() => {});
      };
      if (running.current) void running.current.then(finish, finish);
      else finish();
    },
    [made],
  );

  const reset = () => {
    setPhase('idle');
    setFile(null);
    setInfo(IDLE_INFO);
    setFailed('');
    setSaved(false);
    create.reset();
    paging.setPage(1);
  };

  const load = async (picked: File) => {
    reset();
    setPhase('reading');
    setInfo(`${picked.name} · 읽는 중…`);
    let grid: Grid;
    try {
      grid = await readSheetFile(picked);
    } catch (e) {
      setPhase('idle');
      setInfo(`⚠ ${(e as Error).message || '파일을 읽지 못했어요'}`);
      return;
    }
    const mapped = mapCodeSheet(grid, { dupFirst });
    if (!mapped) {
      setPhase('idle');
      setInfo(`⚠ ${picked.name} · 이메일 열을 찾지 못했어요(첫 줄에 «이메일» 을 적어 주세요)`);
      return;
    }
    if (!mapped.rows.length) {
      setPhase('idle');
      setInfo(`⚠ ${picked.name} · 코드를 만들 줄이 없어요`);
      return;
    }
    setFile({ name: picked.name, grid });
    setInfo(`${picked.name} · ${mapped.rows.length}줄`);
    setPhase('preview');
  };

  const run = async () => {
    if (!todo) return;
    if (!confirm(withProdMark(env, `초대 코드 ${todo}개를 만들까요?\n한 번 만든 코드는 되돌릴 수 없어요.`)))
      return;
    setFailed('');
    setPhase('running');
    try {
      const pending = create.mutateAsync(todo);
      running.current = pending;
      const r = await pending;
      toast(
        r.stopped
          ? `멈췄어요 · ${r.codes.length}개까지 만들었어요`
          : `초대 코드 ${r.codes.length}개를 만들었어요`,
      );
    } catch (e) {
      // 도중에 끊겼다 — 그때까지 만든 코드는 줄에 붙어 있다(결과 파일로 받은 뒤 그 파일을 다시 올리면 이어서 만든다).
      setFailed(errorMessage(e, '코드를 만들지 못했어요'));
    }
    running.current = null;
    setPhase('done');
  };

  const save = async () => {
    if (!file || !sheet) return;
    try {
      await download(file, sheet, rows);
      setSaved(true);
    } catch {
      toast('결과 파일을 만들지 못했어요');
    }
  };

  const saveTemplate = async () => {
    try {
      downloadBytes(await writeXlsx(CODE_TEMPLATE, '초대 코드'), '초대코드_일괄발급_양식.xlsx');
    } catch {
      toast('양식 파일을 만들지 못했어요');
    }
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>엑셀로 초대 코드 일괄 발급</h2>
        <button type="button" className="btn" onClick={saveTemplate}>
          양식 받기
        </button>
      </div>
      <p className="soft">
        이메일 · 닉네임이 적힌 엑셀을 올리면 줄마다 한 명짜리 코드를 만들어 «{CODE_HEAD}» 칸을 붙인 파일로
        돌려줘요(초대권을 깎지 않음 · 메일은 보내지 않아요).
      </p>
      <div className="field">
        <span className={styles.file}>{info}</span>
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx,.csv"
          hidden
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = '';
            if (picked) void load(picked);
          }}
        />
        <button
          type="button"
          className="btn"
          disabled={busy}
          title={`첫 시트 · 첫 줄에 «이메일» · «닉네임» · 최대 ${CODE_SHEET_MAX_ROWS}줄. «${CODE_HEAD}» 칸이 이미 찬 줄은 건너뛰어요`}
          onClick={() => fileInput.current?.click()}
        >
          파일 고르기
        </button>
      </div>

      {sheet && phase !== 'idle' && phase !== 'reading' && (
        <div className={styles.summary}>
          <span className={`${styles.chip} ${styles.go}`}>
            {phase === 'preview' ? `만들 코드 ${todo}` : `만든 코드 ${create.codes.length} / ${todo}`}
          </span>
          {rows.some((r) => r.st === 'has') && phase === 'preview' && (
            <span className={`${styles.chip} ${styles.ok}`}>
              이미 코드 있음 {rows.filter((r) => r.st === 'has').length}
            </span>
          )}
          {skipped > 0 && <span className={`${styles.chip} ${styles.err}`}>건너뜀 {skipped}</span>}
          {phase === 'done' && left > 0 && (
            <span className={`${styles.chip} ${styles.warn}`}>아직 못 만든 줄 {left}</span>
          )}
        </div>
      )}

      {phase === 'preview' && (
        <label className={styles.option}>
          <input type="checkbox" checked={dupFirst} onChange={(e) => setDupFirst(e.target.checked)} />
          같은 이메일은 첫 줄만
        </label>
      )}

      {phase === 'running' && (
        <div className={styles.progress}>
          <span>
            만드는 중… <b>{create.codes.length}</b> / {todo}
          </span>
          <progress max={todo || 1} value={create.codes.length} />
        </div>
      )}

      {failed && (
        <p className="msg err">
          {failed} — {create.codes.length}개까지 만들었어요. 결과 파일을 받아 그 파일을 다시 올리면 남은 줄만
          이어서 만들어요.
        </p>
      )}

      {rows.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>줄</th>
                <th>이메일</th>
                <th>닉네임</th>
                <th>{CODE_HEAD}</th>
              </tr>
            </thead>
            <tbody>
              {paging.items.map((r) => (
                <tr key={r.line} className={r.st === 'make' || r.st === 'has' ? undefined : styles.dim}>
                  <td>{r.line}</td>
                  <td>{r.email || <span className="soft">비어 있음</span>}</td>
                  <td>{r.name}</td>
                  <td>
                    {r.code ? (
                      <code className="key">{r.code}</code>
                    ) : (
                      <span className="soft">
                        {r.st === 'dup' ? `${LABEL.dup} (${r.dupOf}줄)` : LABEL[r.st]}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager paging={paging} />

      {phase === 'preview' && (
        <div className="field">
          <button type="button" className="btn primary" disabled={!todo} onClick={run}>
            {todo}개 만들기
          </button>
          <button type="button" className="btn" onClick={reset}>
            취소
          </button>
        </div>
      )}
      {phase === 'running' && (
        <div className="field">
          <button type="button" className="btn" onClick={create.stop}>
            멈추기
          </button>
        </div>
      )}
      {phase === 'done' && (
        <div className="field">
          <button
            type="button"
            className="btn primary"
            title={`원본 줄 그대로 · 이메일 · 닉네임 옆에 «${CODE_HEAD}» 칸을 붙여요`}
            onClick={save}
          >
            결과 파일 받기
          </button>
          <button type="button" className="btn" onClick={reset}>
            새 파일
          </button>
        </div>
      )}
      {sheet?.cut && phase === 'preview' && (
        <small className="warn">앞 {CODE_SHEET_MAX_ROWS}줄만 읽었어요.</small>
      )}
    </section>
  );
}
