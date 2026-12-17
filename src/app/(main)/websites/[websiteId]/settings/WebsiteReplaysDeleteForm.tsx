import { useQueryClient } from '@tanstack/react-query';
import { TypeConfirmationForm } from '@/components/common/TypeConfirmationForm';
import { useDeleteQuery, useMessages } from '@/components/hooks';

const CONFIRM_VALUE = 'DELETE';

export function WebsiteReplaysDeleteForm({
  websiteId,
  onSave,
  onClose,
}: {
  websiteId: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const queryClient = useQueryClient();
  const { t, labels } = useMessages();
  const { mutateAsync, isPending, error, touch } = useDeleteQuery(`/websites/${websiteId}/replays`);

  const handleConfirm = async () => {
    await mutateAsync(null, {
      onSuccess: async () => {
        touch('replays');
        await queryClient.invalidateQueries({ queryKey: ['session-replays'] });
        queryClient.removeQueries({ queryKey: ['replay', { websiteId }] });

        onSave?.();
        onClose?.();
      },
    });
  };

  return (
    <TypeConfirmationForm
      confirmationValue={CONFIRM_VALUE}
      onConfirm={handleConfirm}
      onClose={onClose}
      isLoading={isPending}
      error={error}
      buttonLabel={t(labels.delete)}
      buttonVariant="destructive"
    />
  );
}
