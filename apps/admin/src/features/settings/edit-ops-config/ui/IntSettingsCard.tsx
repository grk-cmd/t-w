import { useState, type FormEvent } from 'react';
import {
  differsFromDefault,
  sectionOfKey,
  useIntSettings,
  type IntKeySection,
  type IntSetting,
} from '@/entities/server/ops-config';
import { isPortError, useEnv, withProdMark } from '@/shared/api';
import { errorMessage } from '@/shared/lib';
import {
  checkIntSetting,
  intSettingConfirmText,
  intSettingResetText,
  useResetIntSetting,
  useSaveIntSetting,
} from '../model/editIntSettings';
import styles from './OpsConfig.module.css';

type Message = { text: string; error: boolean } | null;

/** 서버 오류는 포트가 고른 글(범위가 틀리면 서버 message · 409 는 «다른 곳에서 바꾼 내용을 받아왔어요»). */
const failText = (err: unknown, fallback: string) =>
  isPortError(err) ? err.message : errorMessage(err, fallback);

/** 키 하나: field 마다 입력 · 기본값, 저장은 값 통째로, 되돌리기는 저장한 값을 비운다. */
function IntSettingForm({ setting }: { setting: IntSetting }) {
  const env = useEnv();
  const save = useSaveIntSetting();
  const reset = useResetIntSetting();
  const [drafts, setDrafts] = useState<Partial<Record<string, string>>>({});
  const [message, setMessage] = useState<Message>(null);
  const busy = save.isPending || reset.isPending;
  const changed = differsFromDefault(setting);
  const id = (name: string) => `int-setting-${setting.key}-${name}`;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = checkIntSetting(setting, drafts);
    if (!r.ok) return setMessage({ text: r.error, error: true });
    if (!confirm(withProdMark(env, intSettingConfirmText(setting, r.next.changes)))) return;
    save.mutate(
      { from: setting, value: r.next.value },
      {
        onSuccess: () => {
          setDrafts({});
          setMessage({ text: setting.restart ? '저장 · 다음 재시작부터' : '저장', error: false });
        },
        onError: (err) => setMessage({ text: failText(err, '저장 실패'), error: true }),
      },
    );
  };

  const onReset = () => {
    if (!confirm(withProdMark(env, intSettingResetText(setting)))) return;
    reset.mutate(setting, {
      onSuccess: () => {
        setDrafts({});
        setMessage({ text: '기본값으로 되돌림', error: false });
      },
      onError: (err) => setMessage({ text: failText(err, '되돌리기 실패'), error: true }),
    });
  };

  return (
    <form onSubmit={submit}>
      <h3 className={styles.sub}>
        {setting.label} <small className="soft">{setting.key}</small>
        {setting.restart && <b className={styles.note}> · 다음 재시작부터</b>}
      </h3>
      {setting.fields.map((f) => (
        <div key={f.name} className={styles.row}>
          <label htmlFor={id(f.name)} className={styles.label}>
            {setting.single ? '값' : f.label}
          </label>
          <span className={styles.count}>
            <input
              id={id(f.name)}
              type="text"
              inputMode="numeric"
              placeholder={String(f.def)}
              value={drafts[f.name] ?? String(f.value)}
              onChange={(e) => setDrafts({ ...drafts, [f.name]: e.target.value })}
            />
            {f.unit}
          </span>
          <small className="soft">기본 {f.def}</small>
        </div>
      ))}
      <div className={styles.row}>
        <button type="submit" className="btn primary" disabled={busy || !Object.keys(drafts).length}>
          {save.isPending ? '저장 중…' : '저장'}
        </button>
        <button type="button" className="btn" disabled={busy || !changed} onClick={onReset}>
          {reset.isPending ? '되돌리는 중…' : '기본값으로'}
        </button>
        <small className={`soft ${styles.hint}`}>
          {changed ? '기본값과 다름' : '기본값 그대로'} · 빈 칸 = 그 항목의 기본값 · 범위 밖이면 서버가 범위를
          알려 줘요
        </small>
      </div>
      {message && <p className={message.error ? 'msg err' : 'msg'}>{message.text}</p>}
    </form>
  );
}

/**
 * 서버 키 표의 정수 설정 중 전용 카드가 없는 것 가운데 이 구역에 놓인 키(키 표 순서). 구역은 `sectionOfKey` 표 한 곳이 정하고,
 * 표에 없는 키는 «기타»(`other`)에 나온다 — 서버에 키가 생기면 이 화면 코드 없이 나타난다. 이 구역에 키가 없으면 그리지 않는다.
 * API 판에만 있다(Firebase 판은 포트가 null 이라 부르는 쪽이 그리지 않는다).
 */
export function IntSettingsCard({ section }: { section: IntKeySection }) {
  const { data, error, isPending } = useIntSettings();
  const shown = data?.filter((s) => sectionOfKey(s.key) === section) ?? [];
  if (!error && !isPending && !shown.length) return null;
  return (
    <section className="card">
      <h2>{section === 'other' ? '기타 운영 값' : '운영 값'}</h2>
      <p className="soft">
        {section === 'other'
          ? '어느 구역에도 넣지 않은 서버 정수 설정이에요. 서버에 새 키가 생기면 여기 먼저 나와요.'
          : '서버가 정한 상한 · 시간 값이에요. 배포 없이 바꿔요.'}
      </p>
      {error ? (
        <p className="msg err">{failText(error, '불러오기 실패')}</p>
      ) : isPending ? (
        <p className="soft">불러오는 중…</p>
      ) : (
        shown.map((s) => <IntSettingForm key={s.key} setting={s} />)
      )}
    </section>
  );
}
