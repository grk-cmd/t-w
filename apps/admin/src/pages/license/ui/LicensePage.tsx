import { useState } from 'react';
import { usePendingCount } from '@/entities/license-request';
import { BulkGrantCard } from '@/features/license/bulk-grant';
import { GrantByCodeCard } from '@/features/license/grant-by-code';
import { SecretRoomCard } from '@/features/license/grant-secret-room';
import { IssueKeyCard } from '@/features/license/issue-key';
import { Tabs } from '@/shared/ui';
import { LicenseList } from '@/widgets/license-list';
import { LicenseStats } from '@/widgets/license-stats';
import { RequestList } from '@/widgets/request-list';

type Tab = 'licenses' | 'requests' | 'bulk' | 'secret';

export function LicensePage() {
  const [tab, setTab] = useState<Tab>('licenses');
  // 대기 건수를 탭에 보여야 해서 «발급된 키» 탭을 보고 있어도 요청을 지켜본다.
  const pending = usePendingCount();

  return (
    <>
      <LicenseStats />
      <div className="grid2">
        <IssueKeyCard />
        <GrantByCodeCard />
      </div>

      <Tabs
        items={[
          { id: 'licenses', label: '발급된 키' },
          { id: 'requests', label: '대기 중인 요청', badge: pending },
          { id: 'bulk', label: '일괄 발급' },
          { id: 'secret', label: '시크릿룸' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'licenses' && <LicenseList />}
      {tab === 'requests' && <RequestList />}
      {/* 탭을 떠나면 내린다 — 입력한 발급 열쇠가 화면에 남아 있지 않게. */}
      {tab === 'secret' && <SecretRoomCard />}
      {/* 탭을 옮겨도 진행 중인 발급 · 미리보기가 사라지지 않게 숨기기만 한다. */}
      <div hidden={tab !== 'bulk'}>
        <BulkGrantCard />
      </div>
    </>
  );
}
