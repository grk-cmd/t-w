import { useState } from 'react';
import { AdBannerCard } from '@/features/settings/edit-ad-banner';
import { MinVersionCard } from '@/features/settings/set-min-version';
import { WebDownloadCard } from '@/features/settings/set-web-download';
import { GameConfigCard } from '@/features/settings/edit-game-config';
import { BugDailyMaxCard } from '@/features/settings/set-bug-daily-max';
import { BannedWordsCard } from '@/features/settings/edit-banned-words';
import { ChatKeepDaysCard } from '@/features/settings/set-chat-keep-days';
import { RoomConfigCard } from '@/features/settings/edit-room-config';
import { useOpsConfigPort } from '@/entities/server/ops-config';
import { MaintenanceCard } from '@/features/settings/edit-maintenance';
import {
  ApiOpsCard,
  DailyLimitsCard,
  IntSettingsCard,
  RoomServerTuningCard,
} from '@/features/settings/edit-ops-config';
import { SignupFlagsCard } from '@/features/settings/toggle-signup-flags';
import { StorageOwnersCard, useStorageOwnersPort } from '@/features/settings/check-storage-owners';
import styles from './SettingsPage.module.css';

type Tab = 'settings' | 'adBanner';

// 넓은 화면은 카드를 2열로 — 대부분 짧다. 긴 글을 쓰는 카드(textarea)만 두 열을 다 쓴다(styles.wide).
function SettingsCards() {
  // API 판에만 있는 카드는 포트가 내놓는 것만 보인다(Firebase 판의 포트는 null)
  const { maintenance, intSettings } = useOpsConfigPort();
  const storageOwners = useStorageOwnersPort();
  return (
    <div className={styles.grid}>
      {maintenance && (
        <div className={styles.wide}>
          <MaintenanceCard />
        </div>
      )}
      <WebDownloadCard />
      <GameConfigCard />
      <BugDailyMaxCard />
      <ChatKeepDaysCard />
      <RoomConfigCard />
      <SignupFlagsCard />
      <div className={styles.wide}>
        <BannedWordsCard />
      </div>
      <RoomServerTuningCard />
      <DailyLimitsCard />
      <div className={styles.wide}>
        <ApiOpsCard />
      </div>
      {intSettings && (
        <div className={styles.wide}>
          <IntSettingsCard />
        </div>
      )}
      <MinVersionCard kind="room" />
      <MinVersionCard kind="app" />
      {storageOwners && <StorageOwnersCard port={storageOwners} />}
    </div>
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
