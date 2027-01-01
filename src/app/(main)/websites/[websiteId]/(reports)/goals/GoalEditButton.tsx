import { useMessages } from '@/components/hooks';
import { SavedDefinitionEditButton } from '@/components/input/SavedDefinitionEditButton';
import { GoalEditForm } from './GoalEditForm';

/** The menu to edit or delete a saved goal. */
export function GoalEditButton({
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
      type="goal"
      title={t(labels.goal)}
      minWidth="400px"
      minHeight="300px"
      onDelete={onDelete}
    >
      {({ close }) => <GoalEditForm id={id} websiteId={websiteId} onClose={close} />}
    </SavedDefinitionEditButton>
  );
}
