import { Button, Icon, Menu, MenuContent, MenuTrigger } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { Ellipsis } from '@/components/icons';

/** An ellipsis button that opens a dropdown of `MenuItem` children. */
export function MenuButton({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return (
    <Menu>
      <MenuTrigger render={<Button variant="ghost" aria-label="menu" disabled={disabled} />}>
        <Icon>
          <Ellipsis />
        </Icon>
      </MenuTrigger>
      <MenuContent side="bottom" align="start" style={{ width: 'auto', minWidth: '140px' }}>
        {children}
      </MenuContent>
    </Menu>
  );
}
