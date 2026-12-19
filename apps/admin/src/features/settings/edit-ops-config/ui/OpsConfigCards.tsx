import { useState, type FormEvent } from 'react';
import {
  API_CORS_MAX,
  LOG_LEVELS,
  LOG_TARGETS,
  useCorsOrigins,
  useLogLevels,
  useOpsConfigPort,
  type LogLevel,
  sectionOfKey,
  type LogTarget,
  type SettingSection,
} from '@/entities/server/ops-config';
import { useEnv, withProdMark } from '@/shared/api';
import { errorMessage } from '@/shared/lib';
import {
  checkCorsInput,
  checkLogLevels,
  corsConfirmText,
  logLevelConfirmText,
  useSaveCorsOrigins,
  useSaveLogLevels,
} from '../model/editOpsConfig';
import { IntGroupForm } from './IntGroupForm';
import styles from './OpsConfig.module.css';

type Message = { text: string; error: boolean } | null;

/** config/apiCors — API 관리자 경로의 브라우저 허용 출처(줄마다 하나). 공개 GET · 앱 경로는 모든 출처라 여기와 상관없다. */
function CorsForm() {
  const env = useEnv();
  const { data: from, error, isPending } = useCorsOrigins();
  const saved = from?.value ?? [];
  const save = useSaveCorsOrigins();
  const [draft, setDraft] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const text = draft ?? saved.join('\n');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!from) return;
    const r = checkCorsInput(saved, text);
    if (!r.ok) return setMessage({ text: r.error, error: true });
    if (!confirm(withProdMark(env, corsConfirmText(r.next)))) return;
    save.mutate(
      { from, next: r.next },
      {
        onSuccess: () => {
          setDraft(null);
          setMessage({ text: `저장 · 출처 ${r.next.length}개 · 5초 안 적용`, error: false });
        },
        onError: (err) => setMessage({ text: errorMessage(err, '저장 실패'), error: true }),
      },
    );
  };

  if (error) return <p className="msg err">{errorMessage(error, '불러오기 실패')}</p>;
  return (
    <form onSubmit={submit}>
      <h3 className={styles.sub}>CORS 허용 출처</h3>
      <div className={styles.row}>
        <textarea
          className={styles.list}
          aria-label="CORS 허용 출처 — 줄마다 하나"
          placeholder={isPending ? '' : '비어 있음 → 서버 env 목록\nhttps://together-working.web.app'}
          disabled={isPending}
          value={isPending ? '' : text}
          onChange={(e) => setDraft(e.target.value)}
        />
      </div>
      <div className={styles.row}>
        <button
          type="submit"
          className="btn primary"
          disabled={save.isPending || isPending || draft === null}
        >
          {save.isPending ? '저장 중…' : '저장'}
        </button>
        <small className={`soft ${styles.hint}`}>
          줄마다 https://호스트 하나 · {API_CORS_MAX}개까지 · 와일드카드 · 포트 · 경로 안 됨 · 비우면 서버 env
          목록 · 관리자 경로만(공개 GET · 앱 경로는 모든 출처) · 로컬 http://localhost 는 env 로만
        </small>
      </div>
      {message && <p className={message.error ? 'msg err' : 'msg'}>{message.text}</p>}
    </form>
  );
}

/** config/logLevel/{api,realtime} — 빈 값 = 서버 기본(info). */
function LogLevelForm() {
  const env = useEnv();
  const { data: from, error, isPending } = useLogLevels();
  const saved = from?.value ?? {};
  const save = useSaveLogLevels();
  const [drafts, setDrafts] = useState<Partial<Record<LogTarget, LogLevel | ''>>>({});
  const [message, setMessage] = useState<Message>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!from) return;
    const r = checkLogLevels(saved, drafts);
    if (!r.ok) return setMessage({ text: r.error, error: true });
    if (!confirm(withProdMark(env, logLevelConfirmText(saved, r.next)))) return;
    save.mutate(
      { from, updates: r.next },
      {
        onSuccess: () => {
          setDrafts({});
          setMessage({ text: '저장 · API 20초 안 · 방 서버 다음 설정 읽기 뒤', error: false });
        },
        onError: (err) => setMessage({ text: errorMessage(err, '저장 실패'), error: true }),
      },
    );
  };

  if (error) return <p className="msg err">{errorMessage(error, '불러오기 실패')}</p>;
  return (
    <form onSubmit={submit}>
      <h3 className={styles.sub}>로그 수준</h3>
      {LOG_TARGETS.map(({ key, label }) => (
        <div key={key} className={styles.row}>
          <label htmlFor={`logLevel-${key}`} className={styles.label}>
            {label}
          </label>
          <span className={styles.count}>
            <select
              id={`logLevel-${key}`}
              disabled={isPending}
              value={drafts[key] ?? saved[key] ?? ''}
              onChange={(e) => setDrafts({ ...drafts, [key]: e.target.value as LogLevel | '' })}
            >
              <option value="">기본(info)</option>
              {LOG_LEVELS.map((lv) => (
                <option key={lv} value={lv}>
                  {lv}
                </option>
              ))}
            </select>
          </span>
        </div>
      ))}
      <div className={styles.row}>
        <button
          type="submit"
          className="btn primary"
          disabled={save.isPending || isPending || !Object.keys(drafts).length}
        >
          {save.isPending ? '저장 중…' : '저장'}
        </button>
        <small className={`soft ${styles.hint}`}>
          error · warn 이면 info 줄([stats] · [config] 등)을 숨기고 오류만 · 문제를 볼 때만 debug
        </small>
      </div>
      {message && <p className={message.error ? 'msg err' : 'msg'}>{message.text}</p>}
    </form>
  );
}

/** API 서버가 읽는 칸 — CORS · 공개 캐시 · 로그 수준. 쓰는 곳은 이 화면뿐, 읽는 곳은 t-w-server(봇 계정 · 방 서버). */
export function ApiOpsCard() {
  const { groups } = useOpsConfigPort();
  return (
    <section className="card">
      <h2>서버 운영 설정</h2>
      <p className="soft">서버(API · 방 서버)가 다시 시작하지 않고 읽는 값이에요. 앱은 읽지 않아요.</p>
      <CorsForm />
      <IntGroupForm
        title="공개 캐시 초"
        group={groups.apiCache}
        action="settings.apiCache"
        apply="5초 안 · 다음 응답부터(이미 받은 캐시는 그 시간까지)"
      />
      <LogLevelForm />
    </section>
  );
}

/** 방 서버가 읽는 한 프레임 크기 상한(config/roomServer/frame · 서버 키 room.frame). */
export function RoomFrameCard() {
  const { groups } = useOpsConfigPort();
  return (
    <section className="card">
      <h2>방 서버 프레임 상한</h2>
      <IntGroupForm
        title="방 서버 프레임 상한"
        group={groups.roomFrame}
        action="roomServer.frame"
        apply="방 서버가 다음에 설정을 읽은 뒤 프레임부터"
        showTitle={false}
      />
    </section>
  );
}

/** 방 서버가 읽는 타이밍(config/roomServer/timing · 서버 키 room.timing). */
export function RoomTimingCard() {
  const { groups } = useOpsConfigPort();
  return (
    <section className="card">
      <h2>방 서버 타이밍</h2>
      <IntGroupForm
        title="방 서버 타이밍"
        group={groups.roomTiming}
        action="roomServer.timing"
        apply="방 서버가 다음에 설정을 읽은 뒤 바퀴부터(되살리기 창은 다음 재시작부터)"
        showTitle={false}
      />
    </section>
  );
}

/**
 * 하루 한도 중 이 구역에 놓인 키(가입 → 가입 · 초대, 웹박수 · 선물 → 친구 · 선물 · 방명록).
 * 키 하나 = 저장 한 번. 서버 설정 키가 있는 API 판에만 보인다(Firebase 판은 묶음이 null).
 */
export function DailyLimitsCard({ section }: { section: SettingSection }) {
  const { groups } = useOpsConfigPort();
  const shown = groups.dailyLimits?.filter((g) => sectionOfKey(g.path) === section) ?? [];
  if (!shown.length) return null;
  return (
    <section className="card">
      <h2>하루 한도</h2>
      <p className="soft">앱이 하루에 받는 횟수예요. 서버를 다시 띄우지 않고 바뀌어요.</p>
      {shown.map((group) => (
        <IntGroupForm
          key={group.path}
          title={group.fields[0].label}
          group={group}
          action="settings.apiCache" // API 판은 서버가 기록을 남겨 이 값을 쓰지 않는다
          apply="다음 요청부터"
        />
      ))}
    </section>
  );
}

/** 신규 가입 상한(하루가 아닌 전체 수) — API 판에만 있다(Firebase 판은 묶음이 null). */
export function PersonalSignupMaxCard() {
  const { groups } = useOpsConfigPort();
  const group = groups.personalSignupMax;
  if (!group) return null;
  return (
    <section className="card">
      <h2>{group.fields[0].label}</h2>
      <p className="soft">
        신규 가입 상한은 하루가 아니라 전체 수예요. 초대 코드 종류와 상관없이 새 가입을 모두 세요. 다 차면 새 가입과
        개인 초대장 만들기가 막혀요(지금 수는 ✉️ 초대장 화면).
      </p>
      <IntGroupForm
        title={group.fields[0].label}
        group={group}
        action="settings.apiCache" // API 판은 서버가 기록을 남겨 이 값을 쓰지 않는다
        apply="다음 요청부터"
        showTitle={false}
      />
    </section>
  );
}
