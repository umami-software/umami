import { Button, Icon, Menu, MenuContent, MenuTrigger } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';
import { Globe } from '@/components/icons';
import { LanguageMenu } from '@/components/input/LanguageMenu';

export function LanguageButton() {
  const { t, labels } = useMessages();

  return (
    <Menu>
      <MenuTrigger render={<Button variant="ghost" aria-label={t(labels.language)} />}>
        <Icon>
          <Globe />
        </Icon>
      </MenuTrigger>
      <MenuContent side="top" align="start" style={{ width: 'auto' }}>
        <LanguageMenu />
      </MenuContent>
    </Menu>
  );
}
