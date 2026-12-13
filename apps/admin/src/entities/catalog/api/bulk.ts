// API 판 일괄 진열 바꾸기 — `POST /v2/admin/catalog/listings/bulk { action, items: [{ kind, id, version }] }`
// → 보낸 순서대로 줄마다 `{ kind, id, ok, code? }`. 물건마다 따로 처리해 하나가 안 돼도 나머지는 남는다(안 된 까닭은 `code`).
// 한 번에 받는 100개 상한에 맞춰 100개씩 나눠 보낸다. 바뀐 줄은 번호 · 상태가 바뀌어 받아 둔 목록을 다시 받아야 한다.
import { BULK_SEND_MAX, chunks } from '@/shared/lib';
import {
  portCall,
  rowCodeText,
  wireArray,
  wireBool,
  wireError,
  wireNullableString,
  wireObject,
  wireOmittable,
  wireString,
  type Api,
} from '@/shared/api';
import type { CatalogEntry } from '../model/entry';
import { CATALOG_BASE, ITEM_KIND } from './server';

/** 단종 · 초안 삭제 · 삭제 되살리기 · 단종 해제. */
export type ListingBulkAction = 'ARCHIVE' | 'DELETE' | 'RESTORE' | 'UNARCHIVE';

export interface ListingBulkResult {
  /** 동작마다 된 줄 수. */
  done: Record<ListingBulkAction, number>;
  /** 안 된 줄과 까닭(나머지는 이미 처리됐다). */
  failed: { id: string; reason: string }[];
}

/** 줄 하나 — 안 된 줄은 까닭 `code` 가 있고, 된 줄에는 없다. */
function toRow(w: unknown): { kind: string; id: string; ok: boolean; code: string | null } {
  const o = wireObject(w, '일괄 결과 줄');
  const ok = wireBool(o.ok, '일괄 결과 줄의 ok');
  const code = wireOmittable(o, 'code', (v) => wireNullableString(v, '일괄 결과 줄의 code'));
  if (ok && code !== null) throw wireError('일괄 결과 줄의 code', '된 줄에는 없음');
  if (!ok && code === null) throw wireError('일괄 결과 줄의 code', '안 된 줄의 까닭');
  return {
    kind: wireString(o.kind, '일괄 결과 줄의 kind'),
    id: wireString(o.id, '일괄 결과 줄의 id'),
    ok,
    code,
  };
}

/** 한 묶음 — 보낸 순서대로 줄마다 결과. 어긋나면 약속과 다른 응답. */
async function send(
  api: Api | null,
  action: ListingBulkAction,
  batch: readonly CatalogEntry[],
  failText: string,
) {
  const items = batch.map((e) => ({ kind: ITEM_KIND[e.kind], id: e.id, version: e.version }));
  const rows = wireArray(
    await portCall(
      api,
      (a) => a.send<unknown>('POST', `${CATALOG_BASE}/listings/bulk`, { body: { action, items } }),
      failText,
    ),
    '일괄 결과',
  ).map(toRow);
  if (rows.length !== items.length || rows.some((r, i) => r.kind !== items[i].kind || r.id !== items[i].id))
    throw wireError('일괄 결과', '보낸 순서대로 한 줄씩');
  return rows;
}

/**
 * 동작마다 고른 줄을 100개씩 나눠 차례로 보낸다(앞 동작부터). 첫 요청이 안 되면 아무것도 안 바뀌었으니 그대로 던지고,
 * 앞 요청이 됐으면 남은 줄 전부를 그 원인으로 «안 됨» 에 넣고 멈춘다(다른 동작으로 바꿔 보내지 않는다).
 */
export async function runListingBulk(
  api: Api | null,
  jobs: readonly { action: ListingBulkAction; entries: readonly CatalogEntry[] }[],
  failText: string,
): Promise<ListingBulkResult> {
  const done: Record<ListingBulkAction, number> = { ARCHIVE: 0, DELETE: 0, RESTORE: 0, UNARCHIVE: 0 };
  const failed: { id: string; reason: string }[] = [];
  const batches = jobs.flatMap((j) =>
    chunks(j.entries, BULK_SEND_MAX).map((batch) => ({ action: j.action, batch })),
  );
  for (const [i, { action, batch }] of batches.entries()) {
    try {
      for (const r of await send(api, action, batch, failText)) {
        if (r.ok) done[action] += 1;
        else failed.push({ id: r.id, reason: rowCodeText(r.code ?? '') });
      }
    } catch (error) {
      if (i === 0) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      for (const e of batches.slice(i).flatMap((b) => b.batch)) failed.push({ id: e.id, reason });
      break;
    }
  }
  return { done, failed };
}
