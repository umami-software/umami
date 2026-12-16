import { Column, Heading, Row, Text } from '@umami/react-zen';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useBoardQuery, useBoardSharesQuery, useMessages, useNavigation } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { getBoardEntityType } from '@/lib/boards';
import { BoardShareCreateForm } from './BoardShareCreateForm';
import { BoardSharesTable } from './BoardSharesTable';

export function BoardShareDialog({ boardId }: { boardId: string }) {
  const { t, labels, messages } = useMessages();
  const { teamId } = useNavigation();
  const { data: board } = useBoardQuery(boardId);
  const { data, error, isLoading } = useBoardSharesQuery({ boardId });
  const shares = data?.data || [];
  const entityType = getBoardEntityType(board);

  return (
    <Column gap="2">
      <Row justifyContent="space-between" alignItems="center" gap="3">
        <Column gap="1">
          <Heading size="base">{t(labels.share)}</Heading>
          {shares.length > 0 && <Text color="muted">{t(messages.shareUrl)}</Text>}
        </Column>
        <DialogButton
          icon={<Plus size={16} />}
          label={t(labels.add)}
          title={t(labels.share)}
          variant="outline"
          width="600px"
        >
          {({ close }) => (
            <BoardShareCreateForm boardId={boardId} onSave={close} onCancel={close} />
          )}
        </DialogButton>
      </Row>
      {error ? (
        <ErrorMessage />
      ) : (
        <BoardSharesTable
          data={shares}
          entityType={entityType}
          teamId={board?.teamId ?? teamId}
          loading={isLoading}
          loadingRows={3}
        />
      )}
    </Column>
  );
}
