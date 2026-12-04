import { Button, Column, Heading, Row, Text } from '@umami/react-zen';
import { useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { IconLabel } from '@/components/common/IconLabel';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useBoard, useBoardQuery, useBoardSharesQuery, useMessages } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { BoardShareCreateForm } from './BoardShareCreateForm';
import { BoardSharesTable } from './BoardSharesTable';

export function BoardShareDialog({ boardId }: { boardId: string }) {
  const contextBoard = useBoard()?.board;
  const matchingBoard = contextBoard?.id === boardId ? contextBoard : undefined;
  const {
    data: fetchedBoard,
    isLoading: isBoardLoading,
    error: boardError,
  } = useBoardQuery(boardId, {
    enabled: !matchingBoard && !!boardId && boardId !== 'create',
    placeholderData: undefined,
  });
  const board = matchingBoard || (fetchedBoard?.id === boardId ? fetchedBoard : undefined);
  const { data, error, isLoading } = useBoardSharesQuery({ boardId });
  const shares = data?.data || [];
  const hasShares = shares.length > 0;

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading || isBoardLoading}
      error={error || (!board && boardError)}
      isEmpty={!board}
    >
      <BoardShareDialogContent
        boardId={boardId}
        teamId={board?.teamId}
        hasShares={hasShares}
        shares={shares}
      />
    </LoadingPanel>
  );
}

function BoardShareDialogContent({
  boardId,
  hasShares,
  shares,
  teamId,
}: {
  boardId: string;
  hasShares: boolean;
  shares: any[];
  teamId?: string | null;
}) {
  const { t, labels, messages } = useMessages();
  const [isCreating, setIsCreating] = useState(false);
  const showCreateForm = isCreating;

  return (
    <Column gap="4">
      <Row justifyContent="space-between" alignItems="center">
        <Heading>{t(labels.share)}</Heading>
        {!isCreating && (
          <Button variant="primary" onPress={() => setIsCreating(true)}>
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
      {!showCreateForm &&
        (hasShares ? <BoardSharesTable data={shares} teamId={teamId} /> : <Empty />)}
    </Column>
  );
}
