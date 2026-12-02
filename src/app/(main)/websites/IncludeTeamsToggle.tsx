import { Switch } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';

export function IncludeTeamsToggle({
  isSelected,
  onChange,
}: {
  isSelected: boolean;
  onChange: (value: boolean) => void;
}) {
  const { t, labels } = useMessages();

  return (
    <Switch
      isSelected={isSelected}
      onChange={value => onChange(value)}
      label={t(labels.includeTeamWebsites)}
      data-test="switch-include-team-websites"
    />
  );
}
