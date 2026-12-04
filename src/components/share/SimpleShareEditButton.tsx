import { useMessages } from '@/components/hooks';
import { Edit } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { SimpleShareEditForm } from './SimpleShareEditForm';

export function SimpleShareEditButton({
  shareId,
  teamId,
}: {
  shareId: string;
  teamId?: string | null;
}) {
  const { t, labels } = useMessages();

  return (
    <DialogButton
      icon={<Edit />}
      aria-label={t(labels.edit)}
      title={t(labels.share)}
      variant="quiet"
      width="600px"
    >
      {({ close }) => <SimpleShareEditForm shareId={shareId} teamId={teamId} onClose={close} />}
    </DialogButton>
  );
}
