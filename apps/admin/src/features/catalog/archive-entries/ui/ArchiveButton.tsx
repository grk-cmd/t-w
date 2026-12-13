import { KIND_LABEL, type CatalogEntry } from '@/entities/catalog';
import { useEnv, withProdMark } from '@/shared/api';
import { errorMessage } from '@/shared/lib';
import { useToast } from '@/shared/ui';
import type { ArchiveAction } from '../api';
import { useArchive, useCanArchive } from '../model/useArchive';

interface Props {
  action: ArchiveAction;
  entries: CatalogEntry[];
  /** 줄 하나의 단추면 true. */
  single?: boolean;
  onDone?: () => void;
}

const TEXT: Record<ArchiveAction, { verb: string; ask: string; done: string; fail: string }> = {
  ARCHIVE: {
    verb: '단종(숨기기)',
    ask: '를 단종할까요? 모든 사용자에게서 사라지고 행은 남아요. 단종 해제로 다시 진열할 수 있어요.',
    done: '단종했어요',
    fail: '단종하지 못했어요',
  },
  UNARCHIVE: {
    verb: '단종 해제',
    ask: '를 단종 해제할까요? 다시 진열되어 모든 사용자에게 보여요.',
    done: '단종 해제했어요',
    fail: '단종 해제하지 못했어요',
  },
};

export function ArchiveButton({ action, entries, single, onDone }: Props) {
  const toast = useToast();
  const env = useEnv();
  const run = useArchive();
  const can = useCanArchive();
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
