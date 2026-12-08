import type { ReactNode } from 'react';
import styles from './StatusLine.module.css';

/**
 * 보여 줄 것이 없거나 아직 받는 중일 때의 한 줄(«없음» · «불러오는 중…»). 회색 글자만 — 칸처럼 보이는 바탕을 두지 않는다.
 * 디자인 시스템 «EmptyState» 의 관리자 화면용 작은 꼴.
 */
export function EmptyLine({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}

/**
 * 데이터를 못 받았을 때의 한 줄(«API 없음» · «불러오지 못했어요»). 모든 화면이 같은 빨간 글자 한 줄로 쓴다.
 * 이 줄을 보이는 곳은 그 데이터로 채우는 폼을 함께 숨긴다 — 못 받은 값 위에 저장하지 않게.
 */
export function ErrorLine({ children }: { children: ReactNode }) {
  return <p className={styles.error}>{children}</p>;
}
