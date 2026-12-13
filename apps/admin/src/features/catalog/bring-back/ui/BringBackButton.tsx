import { KIND_LABEL, type CatalogEntry } from '@/entities/catalog';
import { useEnv, withProdMark } from '@/shared/api';
import { errorMessage } from '@/shared/lib';
import { useToast } from '@/shared/ui';
import type { BringBackAction } from '../api';
import { useBringBack, useCanBringBack } from '../model/useBringBack';

interface Props {
  action: BringBackAction;
  entries: CatalogEntry[];
  /** 줄 하나의 단추면 true. */
  single?: boolean;
  onDone?: () => void;
}

const TEXT: Record<BringBackAction, { verb: string; ask: string; done: string; fail: string }> = {
  RESTORE: {
    verb: '되살리기',
    ask: '를 되살릴까요? 초안으로 돌아가요.',
    done: '되살렸어요',
    fail: '되살리지 못했어요',
  },
  UNARCHIVE: {
    verb: '단종 해제',
    ask: '를 단종 해제할까요? 다시 진열되어 모든 사용자에게 보여요.',
    done: '단종 해제했어요',
    fail: '단종 해제하지 못했어요',
  },
};

export function BringBackButton({ action, entries, single, onDone }: Props) {
  const toast = useToast();
  const env = useEnv();
  const run = useBringBack();
  const can = useCanBringBack();
  if (!can) return null;
  const t = TEXT[action];

  const onClick = async () => {
    if (!entries.length) return;
    const what = single
      ? `«${entries[0].name || entries[0].id}»`
      : `선택한 ${KIND_LABEL[entries[0].kind]} ${entries.length}개`;
    if (!confirm(withProdMark(env, `${what} ${t.ask}`))) return;
    try {
      const r = await run.mutateAsync({ action, entries });
      toast(
        `${r.done}개 ${t.done}` +
          (r.failed.length ? ` · ${r.failed.length}개는 안 됐어요(${r.failed[0].reason})` : ''),
      );
      onDone?.();
    } catch (e) {
      toast(errorMessage(e, `${t.fail}. 바뀐 항목은 없어요`));
    }
  };

  return (
    <button type="button" className="btn" disabled={!entries.length || run.isPending} onClick={onClick}>
      {run.isPending ? `${t.verb} 중…` : single ? t.verb : `선택 ${t.verb} (${entries.length})`}
    </button>
  );
}
