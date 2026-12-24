'use client';
import { useQueryClient } from '@tanstack/react-query';
import { ConfirmationForm } from '@/components/common/ConfirmationForm';
import { useDeleteQuery, useMessages } from '@/components/hooks';
import { Trash } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';

export function ReplayDeleteButton({
  websiteId,
  replayId,
  onDelete,
}: {
  websiteId: string;
  replayId: string;
  onDelete?: () => void;
}) {
  const queryClient = useQueryClient();
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutateAsync, isPending, error, touch } = useDeleteQuery(
    `/websites/${websiteId}/replays/${replayId}`,
  );

  const handleConfirm = async (close: () => void) => {
    await mutateAsync(null, {
      onSuccess: async () => {
        touch('replays');
        await queryClient.invalidateQueries({ queryKey: ['session-replays'] });

        close();
        onDelete?.();
        queryClient.removeQueries({ queryKey: ['replay', { websiteId, replayId }] });
      },
    });
  };

  return (
    <DialogButton
      aria-label={t(labels.delete)}
      data-test="button-delete-replay"
      icon={<Trash />}
      title={t(labels.confirm)}
      tooltip={t(labels.delete)}
      variant="ghost"
      size="icon-sm"
      width="400px"
    >
      {({ close }) => (
        <ConfirmationForm
          message={t(messages.confirmDelete, { target: t(labels.replay) })}
          isLoading={isPending}
          error={getErrorMessage(error)}
          onConfirm={handleConfirm.bind(null, close)}
          onClose={close}
          buttonLabel={t(labels.delete)}
          buttonVariant="destructive"
        />
      )}
    </DialogButton>
  );
}
