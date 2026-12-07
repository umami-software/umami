import { useDateParameters, useMessages } from '@/components/hooks';
import { MessageSquare } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { AnnotationsModal } from './AnnotationsModal';

export function AnnotationsButton({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { startAt, endAt } = useDateParameters();

  return (
    <DialogButton
      icon={<MessageSquare />}
      label={t(labels.notes)}
      title={null}
      variant="outline"
      size="sm"
      width="800px"
      height="600px"
    >
      {({ close }) => (
        <AnnotationsModal websiteId={websiteId} range={{ startAt, endAt }} onClose={close} />
      )}
    </DialogButton>
  );
}
