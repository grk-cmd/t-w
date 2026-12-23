import { describe, expect, it } from 'vitest';
import { INT_KEY_LABELS } from '@/entities/server/ops-config';

// 서버 키 표(t-w-server api/.../ops/domain/SettingKey.kt)의 정수 키 사본: 키 → field 이름(정수 하나짜리 키는 null).
// 이름표가 서버에 없는 키 · field 를 가리키면 화면에 영영 안 나오는 이름표가 되므로 여기서 막는다.
// 서버에 키를 더하거나 이름을 바꾸면 이 사본도 같은 PR 에서 고친다.
const SERVER_INT_KEYS: Readonly<Record<string, readonly string[] | null>> = {
  'room.closeFinish': ['afterSec', 'maxAttempts'],
  'room.chatStoreRetry': ['count', 'intervalMs'],
  'audit.keepYears': null,
  'schedule.spanMaxDays': null,
  'schedule.queryMaxDays': null,
  'schedule.pageMax': null,
  'social.friendMax': null,
  'gift.limits': ['recipientCap', 'boxKeep', 'starMax', 'sentKeep'],
  'guestbook.limits': ['keep', 'clapImageMaxKb'],
  'focus.rankingSize': null,
  'focus.graceSec': null,
  'focus.sendStepSec': ['default', 'secretRoom'],
  'myhome.limits': ['stickerMax'],
  'gacha.rules': ['levelsPerDraw', 'dupesForColor', 'dupesNoColor', 'grantMax'],
  'catalog.limits': [
    'imageMaxKb',
    'modelMaxKb',
    'faceImageMaxKb',
    'maxAssets',
    'desks',
    'deskProps',
    'gachaPerCategory',
    'givenPerCategory',
    'productsPerModel',
  ],
  'chat.limits': ['keepLines', 'noticeMaxPerRoom', 'publicPurgeDelayMin'],
  'chat.rate': ['lines', 'windowMs'],
  'chat.spam': ['emojiRunMax', 'sameRunMax', 'sameCoolSec', 'focusPollSec'],
  'notice.limits': ['announceSec', 'pinnedMax'],
  'realtime.rules': [
    'claimWindowMs',
    'inviteTtlMs',
    'emptiedRetries',
    'emptiedRetryMs',
    'photoPosPerSec',
    'seenFlushMs',
  ],
  'room.photoDailyMax': null,
  'user.limits': ['deviceMax', 'passwordMin', 'recentLoginMin'],
  'license.premiumCacheSec': null,
  'report.limits': ['minReporters', 'keepYears'],
  'bug.limits': ['replyGapSec', 'doneKeepDays'],
  'metrics.keepDays': ['ipRows', 'userRows'],
  'outbox.retry': ['maxAttempts', 'keepDays'],
  'api.pollSec': ['logLevel', 'publicNodes'],
  'api.rateLimits': [
    'inviteCheckCapacity',
    'inviteCheckPerMin',
    'mobileStateCapacity',
    'mobileStatePerMin',
    'signupCapacity',
    'signupPerMin',
    'visitsCapacity',
    'visitsPerMin',
  ],
  'api.clientBackoffSec': null,
  'room.play': ['dailyPlayMax', 'bonkDailyMax', 'flyMinLevel', 'flyCoolSec', 'rouletteCoolMs'],
  'room.away': ['autoAwayMin', 'autoExitHours'],
  'license.secretExpiryWarnDays': null,
  'xmas.limits': ['letterMax', 'hangCooldownMs'],
};

describe('이름표 ↔ 서버 키 표 사본', () => {
  it('이름표의 키는 모두 서버 키 표에 있다', () => {
    const missing = Object.keys(INT_KEY_LABELS).filter((k) => !(k in SERVER_INT_KEYS));
    expect(missing).toEqual([]);
  });

  it('정수 하나짜리 키는 field 이름표가 없고, field 키의 이름표는 서버 field 와 같은 이름이다', () => {
    const wrong: string[] = [];
    for (const [key, label] of Object.entries(INT_KEY_LABELS)) {
      const fields = SERVER_INT_KEYS[key];
      if (fields === undefined) continue;
      if (fields === null) {
        if (label.fields) wrong.push(`${key}: 정수 하나짜리 키에 field 이름표`);
        continue;
      }
      if (!label.fields) {
        wrong.push(`${key}: field 이름표 없음`);
        continue;
      }
      for (const f of Object.keys(label.fields)) if (!fields.includes(f)) wrong.push(`${key}.${f}`);
      for (const f of fields) if (!(f in label.fields)) wrong.push(`${key}.${f} 이름표 빠짐`);
    }
    expect(wrong).toEqual([]);
  });
});
