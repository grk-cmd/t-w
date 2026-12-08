import { useState, type ReactNode } from 'react';
import { AdBannerCard } from '@/features/settings/edit-ad-banner';
import { MinVersionCard } from '@/features/settings/set-min-version';
import { WebDownloadCard } from '@/features/settings/set-web-download';
import { GameConfigCard } from '@/features/settings/edit-game-config';
import { BugDailyMaxCard } from '@/features/settings/set-bug-daily-max';
import { BannedWordsCard } from '@/features/settings/edit-banned-words';
import { ChatKeepDaysCard } from '@/features/settings/set-chat-keep-days';
import { RoomConfigCard } from '@/features/settings/edit-room-config';
import {
  sectionOfKey,
  SETTING_SECTIONS,
  useIntSettings,
  useOpsConfigPort,
  type IntKeySection,
  type SettingSection,
} from '@/entities/server/ops-config';
import { MaintenanceCard } from '@/features/settings/edit-maintenance';
import {
  ApiOpsCard,
  DailyLimitsCard,
  IntSettingsCard,
  PersonalSignupMaxCard,
  RoomFrameCard,
  RoomTimingCard,
} from '@/features/settings/edit-ops-config';
import { SignupFlagsCard } from '@/features/settings/toggle-signup-flags';
import { StorageOwnersCard, useStorageOwnersPort } from '@/features/settings/check-storage-owners';
import styles from './SettingsPage.module.css';

type Tab = 'settings' | 'adBanner';

/** 구역 제목. 목차 순서는 SETTING_SECTIONS, 본문도 같은 순서로 그린다. */
const SECTION_TITLES: Readonly<Record<SettingSection, string>> = {
  room: '🚪 방',
  signup: '✉️ 가입 · 초대',
  social: '🎁 친구 · 선물 · 방명록',
  focus: '🎯 집중 · 일정',
  bug: '🐞 제보',
  app: '📱 앱',
  ops: '🛠️ 서버 운영',
};

const sectionId = (s: SettingSection) => `settings-${s}`;

/**
 * 정수 설정 목록(운영 값)에 이 구역 카드가 보일 수 있나 — 불러오는 중 · 실패도 «보임»(카드가 그 상태를 그린다).
 * Firebase 판은 목록이 없다(포트가 null · 쿼리가 꺼져 늘 pending 이라 먼저 거른다).
 */
function useIntSettingsShown(): (section: IntKeySection) => boolean {
  const { intSettings } = useOpsConfigPort();
  const { data, error, isPending } = useIntSettings();
  return (section) =>
    intSettings !== null && (isPending || !!error || !!data?.some((s) => sectionOfKey(s.key) === section));
}

function Section({ id, children }: { id: SettingSection; children: ReactNode }) {
  return (
    <section id={sectionId(id)} className={styles.section} aria-labelledby={`${sectionId(id)}-title`}>
      <h2 id={`${sectionId(id)}-title`} className={styles.sectionTitle}>
        {SECTION_TITLES[id]}
      </h2>
      <div className={styles.grid}>{children}</div>
    </section>
  );
}

/** 해시 주소(#/settings)를 라우터가 쓰므로 목차는 링크가 아니라 스크롤 버튼이다. */
function Toc({ sections }: { sections: readonly SettingSection[] }) {
  return (
    <nav className={styles.toc} aria-label="설정 목차">
      {sections.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => document.getElementById(sectionId(s))?.scrollIntoView({ block: 'start' })}
        >
          {SECTION_TITLES[s]}
        </button>
      ))}
    </nav>
  );
}

// 기능별 구역. 넓은 화면은 카드를 2열로 — 대부분 짧다. 긴 글 · 여러 묶음을 쓰는 카드만 두 열을 다 쓴다(styles.wide).
function SettingsCards() {
  // API 판에만 있는 카드는 포트가 내놓는 것만 보인다(Firebase 판의 포트는 null)
  const { maintenance, intSettings, groups } = useOpsConfigPort();
  const storageOwners = useStorageOwnersPort();
  const intShown = useIntSettingsShown();
  const dailyIn = (s: SettingSection) => !!groups.dailyLimits?.some((g) => sectionOfKey(g.path) === s);

  // 늘 있는 카드가 없는 구역은 그 구역의 API 판 카드가 있을 때만 보인다.
  const visible: Record<SettingSection, boolean> = {
    room: true,
    signup: true,
    social: dailyIn('social') || intShown('social'),
    focus: intShown('focus'),
    bug: true,
    app: true,
    ops: true,
  };
  const shown = SETTING_SECTIONS.filter((s) => visible[s]);
  const ints = (s: IntKeySection) =>
    intSettings && (
      <div className={styles.wide}>
        <IntSettingsCard section={s} />
      </div>
    );

  return (
    <>
      <Toc sections={shown} />
      <Section id="room">
        <RoomConfigCard />
        <MinVersionCard kind="room" />
        <RoomTimingCard />
        <RoomFrameCard />
        <ChatKeepDaysCard />
        <div className={styles.wide}>
          <BannedWordsCard />
        </div>
        {ints('room')}
      </Section>
      <Section id="signup">
        <SignupFlagsCard />
        <DailyLimitsCard section="signup" />
        <PersonalSignupMaxCard />
        <p className={`soft ${styles.wide} ${styles.pointer}`}>
          새 가입자에게 주는 초대권 · 모든 유저 초대권은 <a href="#/invites">✉️ 초대장</a> 화면에서 고쳐요.
        </p>
        {ints('signup')}
      </Section>
      {visible.social && (
        <Section id="social">
          <DailyLimitsCard section="social" />
          {ints('social')}
        </Section>
      )}
      {visible.focus && <Section id="focus">{ints('focus')}</Section>}
      <Section id="bug">
        <BugDailyMaxCard />
        {ints('bug')}
      </Section>
      <Section id="app">
        <MinVersionCard kind="app" />
        <WebDownloadCard />
        <GameConfigCard />
        <p className={`soft ${styles.wide} ${styles.pointer}`}>
          런처 광고 배너는 위 «광고 배너» 탭에서 고쳐요.
        </p>
        {ints('app')}
      </Section>
      <Section id="ops">
        {maintenance && (
          <div className={styles.wide}>
            <MaintenanceCard />
          </div>
        )}
        <div className={styles.wide}>
          <ApiOpsCard />
        </div>
        {storageOwners && <StorageOwnersCard port={storageOwners} />}
        {ints('ops')}
        {ints('other')}
      </Section>
    </>
  );
}

export function SettingsPage() {
  const [tab, setTab] = useState<Tab>('settings');
  return (
    <>
      <div className={styles.tabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'settings'}
          className={tab === 'settings' ? styles.on : undefined}
          onClick={() => setTab('settings')}
        >
          설정
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'adBanner'}
          className={tab === 'adBanner' ? styles.on : undefined}
          onClick={() => setTab('adBanner')}
        >
          광고 배너
        </button>
      </div>
      {/* 두 탭을 다 그려 두고 하나만 숨긴다 — 탭을 오가도 쓰던 칸(저장 전 값)이 남는다(한 화면이던 때처럼). */}
      <div role="tabpanel" hidden={tab !== 'settings'}>
        <SettingsCards />
      </div>
      <div role="tabpanel" hidden={tab !== 'adBanner'}>
        <AdBannerCard />
      </div>
    </>
  );
}
