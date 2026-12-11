import { useMessages } from '@/components/hooks';
import { Edit } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import type { BoardEntityType } from '@/lib/boards';
import { SimpleShareEditForm } from './SimpleShareEditForm';

export function SimpleShareEditButton({
  shareId,
  entityType,
  teamId,
}: {
  shareId: string;
  entityType?: BoardEntityType;
  teamId?: string;
}) {
  const { t, labels } = useMessages();

  return (
    <DialogButton
      icon={<Edit />}
      title={t(labels.share)}
      aria-label={t(labels.edit)}
      tooltip={t(labels.edit)}
      variant="ghost"
      width="600px"
    >
      {({ close }) => (
        <SimpleShareEditForm
          shareId={shareId}
          entityType={entityType}
          teamId={teamId}
          onClose={close}
        />
      )}
    </DialogButton>
  );
}
