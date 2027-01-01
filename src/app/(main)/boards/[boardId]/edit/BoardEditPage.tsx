'use client';
import { Column, Heading } from '@umami/react-zen';
import { BoardShareDialog } from '@/app/(main)/boards/[boardId]/BoardShareDialog';
import { BoardEditForm } from '@/app/(main)/boards/BoardEditForm';
import { SECTION_GAP } from '@/components/common/GridRow';
import { PageBody } from '@/components/common/PageBody';
import { PageHeader } from '@/components/common/PageHeader';
import { useBoardQuery, useMessages, useNavigation } from '@/components/hooks';
import { LayoutDashboard } from '@/components/icons';

export function BoardEditPage({ boardId }: { boardId: string }) {
  const { data: board } = useBoardQuery(boardId);
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();

  return (
    <PageBody>
      <Column margin="2" width="100%" maxWidth="960px" style={{ marginInline: 'auto' }}>
        <PageHeader
          title={board?.name || t(labels.untitled)}
          description={board?.description}
          icon={<LayoutDashboard />}
          titleHref={renderUrl(`/boards/${boardId}`, false)}
        />
        <Column gap={SECTION_GAP}>
          <Column gap="2">
            <Heading size="base">{t(labels.details)}</Heading>
            <BoardEditForm boardId={boardId} />
          </Column>
          <BoardShareDialog boardId={boardId} />
        </Column>
      </Column>
    </PageBody>
  );
}
