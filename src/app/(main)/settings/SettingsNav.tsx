import { Column, Row } from '@umami/react-zen';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { useMessages, useNavigation, useSettingsNavItems } from '@/components/hooks';
import { ArrowLeft } from '@/components/icons';

export function SettingsNav({ onItemClick }: { onItemClick?: () => void }) {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();
  const { items, selectedKey } = useSettingsNavItems();
  const workspaceTeamMatch = pathname.match(/^\/teams\/([^/]+)/);
  const homeUrl = workspaceTeamMatch ? `/teams/${workspaceTeamMatch[1]}/websites` : '/websites';

  return (
    <Column gap="2">
      <Link href={homeUrl} role="button" onClick={onItemClick}>
        <Row
          tabIndex={0}
          alignItems="center"
          hover={{ backgroundColor: 'hover' }}
          borderRadius
          minHeight="9"
        >
          <IconLabel icon={<ArrowLeft />} label={t(labels.websites)} padding />
        </Row>
      </Link>
      {items.map(({ items: sectionItems }, index) => (
        <Column key={index} gap="1" marginBottom="1">
          {sectionItems.map(({ id, path, label, icon }) => {
            const isSelected = selectedKey === id;
            return (
              <Link key={id} href={path} role="button" onClick={onItemClick}>
                <Row
                  tabIndex={0}
                  alignItems="center"
                  hover={{ backgroundColor: 'hover' }}
                  backgroundColor={isSelected ? 'selected' : undefined}
                  borderRadius
                  minHeight="9"
                >
                  <IconLabel
                    icon={icon}
                    label={label}
                    weight={isSelected ? 'bold' : undefined}
                    padding
                  />
                </Row>
              </Link>
            );
          })}
        </Column>
      ))}
    </Column>
  );
}
