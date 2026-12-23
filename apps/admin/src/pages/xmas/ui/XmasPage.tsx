import { useState } from 'react';
import { useXmasReports } from '@/entities/seasonal/xmas-event';
import { Tabs } from '@/shared/ui';
import { XmasLetterList } from '@/widgets/xmas/letter-list';
import { XmasReportList } from '@/widgets/xmas/report-list';

type Tab = 'letters' | 'reports';

/** 크리스마스 이벤트(일회성 · 이슈 #1097) — 맡긴 편지 확인 · 반송 / 장식 · 받은 편지 신고 처리. 이벤트가 끝나면 이 화면을 지운다. */
export function XmasPage() {
  const [tab, setTab] = useState<Tab>('letters');
  const { data: reports } = useXmasReports();
  return (
    <>
      <Tabs
        items={[
          { id: 'letters', label: '맡긴 편지' },
          { id: 'reports', label: '신고', badge: reports?.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'letters' && <XmasLetterList />}
      {tab === 'reports' && <XmasReportList />}
    </>
  );
}
