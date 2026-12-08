import { Button, Column, Heading, Row, Text } from '@umami/react-zen';
import { useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { IconLabel } from '@/components/common/IconLabel';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { TableSkeleton } from '@/components/common/LoadingSkeletons';
import { useBoardSharesQuery, useMessages } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { BoardShareCreateForm } from './BoardShareCreateForm';
import { BoardSharesTable } from './BoardSharesTable';

export function BoardShareDialog({ boardId }: { boardId: string }) {
  const { data, error, isLoading } = useBoardSharesQuery({ boardId });
  const shares = data?.data || [];
  const hasShares = shares.length > 0;

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      renderLoading={() => <TableSkeleton title rows={4} />}
    >
      <BoardShareDialogContent boardId={boardId} hasShares={hasShares} shares={shares} />
    </LoadingPanel>
  );
}

function BoardShareDialogContent({
  boardId,
  hasShares,
  shares,
}: {
  boardId: string;
  hasShares: boolean;
  shares: any[];
}) {
  const { t, labels, messages } = useMessages();
  const [isCreating, setIsCreating] = useState(false);
  const showCreateForm = isCreating;

  return (
    <Column gap="4">
      <Row justifyContent="space-between" alignItems="center">
        <Heading>{t(labels.share)}</Heading>
        {!isCreating && (
          <Button onClick={() => setIsCreating(true)}>
            <IconLabel icon={<Plus size={16} />} label={t(labels.add)} />
          </Button>
        )}
      </Row>
      {showCreateForm && (
        <BoardShareCreateForm
          boardId={boardId}
          onSave={() => setIsCreating(false)}
          onCancel={() => setIsCreating(false)}
        />
      )}
      {hasShares && <Text>{t(messages.shareUrl)}</Text>}
      {!showCreateForm && (hasShares ? <BoardSharesTable data={shares} /> : <Empty />)}
    </Column>
  );
}
