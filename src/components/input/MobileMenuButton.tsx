import { Button, Drawer, DrawerContent, DrawerTrigger, Icon } from '@umami/react-zen';
import { type ComponentProps, type CSSProperties, type ReactNode, useState } from 'react';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { Menu } from '@/components/icons';

export interface MobileMenuRenderProps {
  close: () => void;
}

export interface MobileMenuButtonProps
  extends Omit<ComponentProps<typeof DrawerContent>, 'children' | 'style'> {
  style?: CSSProperties;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode | ((props: MobileMenuRenderProps) => ReactNode);
}

export function MobileMenuButton({
  children,
  open: controlledOpen,
  onOpenChange,
  style,
  ...props
}: MobileMenuButtonProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isOpen = controlledOpen ?? uncontrolledOpen;
  const handleOpenChange = (open: boolean) => {
    if (controlledOpen === undefined) {
      setUncontrolledOpen(open);
    }
    onOpenChange?.(open);
  };

  return (
    <Drawer side="left" showCloseButton open={isOpen} onOpenChange={handleOpenChange}>
      <DrawerTrigger render={<Button variant="outline" />}>
        <Icon>
          <Menu />
        </Icon>
      </DrawerTrigger>
      <DrawerContent
        {...props}
        style={{ width: '24rem', maxWidth: '100dvw', padding: 0, overflow: 'hidden', ...style }}
      >
        <OverlayScrollArea style={{ flex: '1 1 auto', minHeight: 0 }}>
          {/* Matches DrawerContent's own flex column and gap. */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-4)',
              padding: 24,
            }}
          >
            {typeof children === 'function'
              ? children({ close: () => handleOpenChange(false) })
              : children}
          </div>
        </OverlayScrollArea>
      </DrawerContent>
    </Drawer>
  );
}
