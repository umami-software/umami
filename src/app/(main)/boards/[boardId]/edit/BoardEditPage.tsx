'use client';
import { Column, Heading } from '@umami/react-zen';
import { BoardShareDialog } from '@/app/(main)/boards/[boardId]/BoardShareDialog';
import { BoardEditForm } from '@/app/(main)/boards/BoardEditForm';
import { SECTION_GAP } from '@/components/common/GridRow';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { PageBody } from '@/components/common/PageBody';
import { PageHeader } from '@/components/common/PageHeader';
import { useBoardQuery, useMessages, useNavigation } from '@/components/hooks';
import { ArrowLeft, LayoutDashboard } from '@/components/icons';

export function BoardEditPage({ boardId }: { boardId: string }) {
  const { data: board } = useBoardQuery(boardId);
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();

  return (
    <PageBody>
      <Column margin="2" width="100%" maxWidth="960px" style={{ marginInline: 'auto' }}>
        <Column marginTop="6">
          <Link href={renderUrl(`/boards/${boardId}`)}>
            <IconLabel icon={<ArrowLeft />} label="Board" />
          </Link>
        </Column>
        <PageHeader
          title={board?.name || t(labels.untitled)}
          description={board?.description}
          icon={<LayoutDashboard />}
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
