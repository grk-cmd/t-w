import type { ReactNode } from 'react';
import styles from './Tabs.module.css';

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  /** 탭 글자 옆 숫자 배지(대기 건수 등). 0 · null 이면 안 보인다. */
  badge?: number | null | undefined;
}

interface Props<T extends string> {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
}

/** 한 화면 안의 여러 면 — 디자인 시스템 «Tabs»(위만 둥근 폴더 탭 · 켜진 탭은 아래 선을 지워 이어져 보임). */
export function Tabs<T extends string>({ items, value, onChange }: Props<T>) {
  return (
    <div className={styles.tabs} role="tablist">
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          className={styles.tab}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {(t.badge ?? 0) > 0 && <span className={styles.badge}>{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}
