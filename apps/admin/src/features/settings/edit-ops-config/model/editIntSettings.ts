import { useMutation } from '@tanstack/react-query';
import { useOpsConfigPort, useRefreshOpsConfig, type IntSetting } from '@/entities/server/ops-config';
import { refreshOnConflict } from '@/shared/api';

type Check<T> = { ok: true; next: T } | { ok: false; error: string };

/** 바뀐 field 하나 — 확인 창 · 결과 글에 쓴다. */
export interface IntChange {
  label: string;
  from: number;
  to: number;
}

export interface IntSettingSave {
  /** 서버에 보낼 값: 정수 하나짜리 키는 숫자, 아니면 모든 field 를 담은 객체(서버는 field 가 정확히 같아야 받는다). */
  value: number | Record<string, number>;
  changes: IntChange[];
}

/** 범위는 보지 않는다(서버가 본다). 정수 모양만 본다. */
const INT_RE = /^-?[0-9]+$/;

/**
 * 입력 → 보낼 값. 손대지 않은 field 는 지금 값, 비운 field 는 그 field 의 기본값.
 * 정수가 아니면 거절하고, 바뀐 것이 없으면 «지금 값과 같음».
 */
export function checkIntSetting(
  setting: IntSetting,
  drafts: Partial<Record<string, string>>,
): Check<IntSettingSave> {
  const next: Record<string, number> = {};
  const changes: IntChange[] = [];
  for (const f of setting.fields) {
    const text = drafts[f.name]?.trim();
    let v = f.value;
    if (text === '') v = f.def;
    else if (text !== undefined) {
      if (!INT_RE.test(text) || !Number.isSafeInteger(Number(text)))
        return { ok: false, error: `${f.label}: 정수로 적어 주세요 (빈 칸 = 기본값 ${f.def})` };
      v = Number(text);
    }
    next[f.name] = v;
    if (v !== f.value) changes.push({ label: f.label, from: f.value, to: v });
  }
  if (!changes.length) return { ok: false, error: '지금 값과 같음' };
  return { ok: true, next: { value: setting.single ? next.value : next, changes } };
}

const applyText = (setting: IntSetting) =>
  setting.restart ? '다음 재시작부터 적용돼요.' : '서버가 다음에 설정을 읽은 뒤부터 적용돼요.';

export const intSettingConfirmText = (setting: IntSetting, changes: readonly IntChange[]) =>
  `«${setting.label}» 값을 바꿔요.\n${changes.map((c) => `${c.label} ${c.from} → ${c.to}`).join('\n')}\n${applyText(setting)}`;

export const intSettingResetText = (setting: IntSetting) =>
  `«${setting.label}» 값을 기본값으로 되돌려요.\n${setting.fields
    .map((f) => `${f.label} ${f.value} → ${f.def}`)
    .join('\n')}\n${applyText(setting)}`;

export function useSaveIntSetting() {
  const { intSettings } = useOpsConfigPort();
  const refresh = useRefreshOpsConfig();
  return useMutation({
    mutationFn: ({ from, value }: { from: IntSetting; value: IntSettingSave['value'] }) =>
      (intSettings as NonNullable<typeof intSettings>).save(from, value),
    onSuccess: refresh,
    onError: refreshOnConflict(refresh),
  });
}

export function useResetIntSetting() {
  const { intSettings } = useOpsConfigPort();
  const refresh = useRefreshOpsConfig();
  return useMutation({
    mutationFn: (from: IntSetting) => (intSettings as NonNullable<typeof intSettings>).reset(from),
    onSuccess: refresh,
    onError: refreshOnConflict(refresh),
  });
}
