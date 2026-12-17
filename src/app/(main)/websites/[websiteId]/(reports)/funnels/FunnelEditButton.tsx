import { useMessages } from '@/components/hooks';
import { SavedDefinitionEditButton } from '@/components/input/SavedDefinitionEditButton';
import { FunnelEditForm } from './FunnelEditForm';

/** The menu to edit or delete a saved funnel. */
export function FunnelEditButton({
  websiteId,
  id,
  name,
  onDelete,
}: {
  websiteId: string;
  id: string;
  name: string;
  onDelete?: () => void;
}) {
  const { t, labels } = useMessages();

  return (
    <SavedDefinitionEditButton
      websiteId={websiteId}
      id={id}
      name={name}
      type="funnel"
      title={t(labels.funnel)}
      width="700px"
      height="600px"
      onDelete={onDelete}
    >
      {({ close }) => <FunnelEditForm id={id} websiteId={websiteId} onClose={close} />}
    </SavedDefinitionEditButton>
  );
}
